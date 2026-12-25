import { Director } from './director';
import { makeEnemy, type Enemy, type EnemyKind } from './enemies';
import type { LessonId } from './events';
import { clamp, lerp, wrapDelta, wrapX } from './geometry';
import type { Step } from './patterns';
import type { Biscuit, Pickup, PickupKind } from './pickups';
import { isFragile, type Platform, type PlatformKind } from './platforms';
import { peakHeight, reachAt } from './reach';
import { between, makeRng, type Rng } from './rng';
import { FIELD_W, GAP, GEN, KABOOTAR, KAUWA, LESSON, MAKKHI, PATANG, PICKUP, PLATFORM, PX_PER_M, STORM, SWING, WIRE, ZONES, zoneIndexAt } from './tuning';

/** A painted prompt in the world, for the first run. */
export interface Lesson {
  id: LessonId;
  y: number;
  done: boolean;
}

export interface Level {
  platforms: Platform[];
  enemies: Enemy[];
  biscuits: Biscuit[];
  pickups: Pickup[];
  lessons: Lesson[];
}

/** Sideways distance to plan for when both platforms are at their worst position. */
export const worstDistance = (a: Platform, b: Platform): number =>
  Math.min(FIELD_W / 2, Math.abs(wrapDelta(a.homeX, b.homeX)) + a.reach + b.reach);

/** The same for height: the lower one at its lowest, the upper one at its highest. */
export const worstGap = (a: Platform, b: Platform): number => b.homeY + b.reachY - (a.homeY - a.reachY);

/** True when two platforms, anywhere on their travel, keep the minimum spacing. */
export function spaced(a: Platform, b: Platform): boolean {
  if (Math.abs(a.homeY - b.homeY) - a.reachY - b.reachY >= PLATFORM.spaceY) return true;
  // Platforms never cross the screen edge, so plain distance is right here.
  return Math.abs(a.homeX - b.homeX) - a.reach - b.reach >= (a.w + b.w) / 2 + PLATFORM.spaceX;
}

const within = (r: Rng, [lo, hi]: readonly [number, number], [a, b]: readonly [number, number]) => between(r, lerp(lo, hi, a), lerp(lo, hi, b));

/** Enemies that hang in one place, and how far a landing must stay from them. */
const HANGS: Partial<Record<EnemyKind, { clearance: number; below: number }>> = {
  makkhi: { clearance: MAKKHI.clearance, below: 0 },
  wire: { clearance: WIRE.clearance, below: 0 },
  patang: { clearance: PATANG.clearance, below: PATANG.string },
};

/** True when nobody hangs where the player would stand on this platform. */
export const safeLanding = (p: Platform, enemies: Enemy[]): boolean =>
  enemies.every((e) => {
    const hang = HANGS[e.kind];
    return !hang || p.homeY > e.homeY + 40 + p.reachY || p.homeY < e.homeY - hang.below - 80 - p.reachY || Math.abs(wrapDelta(e.homeX, p.homeX)) - p.reach >= hang.clearance;
  });

/** Weighted choice. roll is 0 to 1. */
function pick(entries: [string, number][], roll: number): string | undefined {
  let left = roll * entries.reduce((sum, [, w]) => sum + w, 0);
  return entries.find(([, w]) => (left -= w) < 0)?.[0];
}

export class Generator {
  /** Separate streams, so changing one system does not reshuffle the others. */
  private readonly level: Rng;
  private readonly foes: Rng;
  private readonly treats: Rng;
  private readonly director: Director;
  private queue: Step[] = [];
  private nextId = 1;
  private last: Platform;
  /** Platforms near the top, checked for spacing. */
  private recent: Platform[];

  constructor(seed: number, private readonly out: Level, startY: number, lessons: boolean, private readonly chaiLeft: () => number) {
    this.level = makeRng(seed, 'level');
    this.foes = makeRng(seed, 'enemies');
    this.treats = makeRng(seed, 'pickups');
    this.director = new Director(makeRng(seed, 'director'), startY / PX_PER_M, lessons);
    this.last = this.platform('counter', FIELD_W / 2, startY, PLATFORM.startW);
    this.last.main = true;
    this.recent = [this.last];
    out.platforms.push(this.last);
  }

  fillTo(y: number): void {
    while (this.last.homeY < y) {
      if (!this.queue.length) this.queue = [...this.director.next(this.last.homeY / PX_PER_M).steps];
      this.addStage(this.queue.shift()!);
    }
  }

  private platform(kind: PlatformKind, x: number, y: number, w: number, reach = 0, reachY = 0, phase = 0): Platform {
    return {
      id: this.nextId++, kind, x, y, prevX: x, prevY: y, w, homeX: x, homeY: y, reach, reachY, phase,
      cooker: false, main: false, broken: false, vy: 0, gone: 0,
    };
  }

  /** One main-path platform plus whatever hangs around it. */
  private addStage(step: Step): void {
    const from = this.last;
    const metres = from.homeY / PX_PER_M;
    const hard = clamp(metres / GEN.hardAt, 0, 1);
    const first = from.kind === 'counter';
    const next = this.placeMain(step, from, hard, metres, first);
    next.main = true;
    next.cooker = step.cooker ?? false;
    this.recent = this.recent.filter((p) => p.homeY > next.homeY - 400);
    this.add(next);

    if (step.foe) this.addFoe(step.foe, from, next, next.w);
    if (step.treat === 'risk') this.addSide(from, next, next.w, true);
    if (!step.calm && !first) {
      if (this.level() < lerp(GEN.extraEasy, GEN.extraHard, hard)) this.addExtra(lerp(from.homeY, next.homeY, between(this.level, 0.2, 0.9)), next.w);
      if (!step.foe) this.addRandomFoe(from, next, metres, hard);
    }
    if (step.treat === 'line' || (!step.treat && !first && this.treats() < GEN.biscuitChance)) this.addLine(from, next);
    if (step.treat === 'pickup') this.addPickup(next);
    if (step.lesson) this.addLesson(step.lesson, from, next);
    this.last = next;
  }

  private kindFor(step: Step, from: Platform, metres: number): PlatformKind {
    let kind: PlatformKind = step.kind ?? 'chajja';
    if (!step.kind) {
      let roll = this.level();
      for (const [k, share] of Object.entries(ZONES[zoneIndexAt(metres)].mix) as [Exclude<PlatformKind, 'counter' | 'chajja'>, number][]) {
        roll -= share;
        if (roll < 0) {
          if (this.director.met.has(k)) kind = k;
          break;
        }
      }
    }
    return isFragile(kind) && isFragile(from.kind) ? 'chajja' : kind;
  }

  private placeMain(step: Step, from: Platform, hard: number, metres: number, first: boolean): Platform {
    const r = this.level;
    const kind = this.kindFor(step, from, metres);
    const reach = kind === 'trolley' ? between(r, ...PLATFORM.trolleyReach) : 0;
    const reachY = kind === 'lift' ? between(r, ...PLATFORM.liftReach) : 0;
    const range = first ? GEN.gapFirst : ([lerp(GEN.gapEasy[0], GEN.gapHard[0], hard), lerp(GEN.gapEasy[1], GEN.gapHard[1], hard)] as const);
    const travel = reachY + from.reachY;
    const most = peakHeight() * GEN.peakShare - travel;
    const gap = clamp(within(r, range, GAP[step.gap ?? 'mid']), Math.min(most, PLATFORM.spaceY + travel), most);
    const y = from.homeY + gap;
    const lesson = step.x !== undefined;
    const w = lesson ? LESSON.width : Math.round(lerp(PLATFORM.widthEasy, PLATFORM.widthHard, hard) * between(r, 0.92, 1.08) * (step.wide ? PLATFORM.restWidth : 1));
    const limit = GEN.reachShare * reachAt(gap + travel);
    const phase = step.cross ? from.phase + 0.5 : r();
    if (lesson) return this.platform(kind, [0, LESSON.left, LESSON.edge, LESSON.farEdge][step.x!], y, w);

    const [near, far] = SWING[step.swing ?? 'any'];
    for (let i = 0; i < 40; i++) {
      const p = this.platform(kind, between(r, w / 2 + reach, FIELD_W - w / 2 - reach), y, w, reach, reachY, phase);
      const d = worstDistance(from, p);
      // Relax the wanted swing after a while, never the limit.
      const wanted = i > 24 || (d >= near * limit && d <= Math.max(far * limit, from.reach + reach + 30));
      if (wanted && d <= limit && this.fits(p)) return p;
    }
    // Straight above the last one is always reachable, and the vertical gap always clears spaceY.
    return this.platform('chajja', clamp(from.homeX, w / 2, FIELD_W - w / 2), y, w);
  }

  private fits(p: Platform): boolean {
    return this.recent.every((q) => spaced(p, q)) && safeLanding(p, this.out.enemies);
  }

  private add(p: Platform): void {
    this.recent.push(p);
    this.out.platforms.push(p);
  }

  /** Optional platforms are dropped when there is no room, never squeezed in. */
  private addExtra(y: number, w: number): Platform | undefined {
    for (let i = 0; i < 8; i++) {
      const p = this.platform('chajja', between(this.level, w / 2, FIELD_W - w / 2), y, w);
      if (!this.fits(p)) continue;
      this.add(p);
      return p;
    }
    return undefined;
  }

  /** A detour: biscuits above a side platform, sometimes guarded. */
  private addSide(from: Platform, next: Platform, w: number, guarded: boolean): Platform | undefined {
    const side = this.addExtra(lerp(from.homeY, next.homeY, 0.55), w);
    if (!side) return undefined;
    for (let i = 0; i < 4; i++) this.out.biscuits.push({ id: this.nextId++, x: side.homeX, y: side.homeY + 80 + i * 34 });
    if (guarded && this.director.met.has('kabootar') && this.foes() < 0.6) this.sit(side);
    return side;
  }

  private sit(on: Platform): void {
    this.out.enemies.push(makeEnemy(this.nextId++, 'kabootar', on.homeX, on.homeY + KABOOTAR.radius, this.foes()));
  }

  private addRandomFoe(from: Platform, next: Platform, metres: number, hard: number): void {
    const more = clamp((metres - GEN.hardAt) / (GEN.endlessAt - GEN.hardAt), 0, 1);
    const chance = lerp(lerp(GEN.foeEasy, GEN.foeHard, hard), GEN.foeEndless, more);
    const wanted = this.foes() < chance;
    const roll = this.foes();
    if (!wanted) return;
    const known = Object.entries(GEN.foeWeights).filter(([k]) => this.director.met.has(k as EnemyKind));
    const kind = pick(known, roll);
    if (kind) this.addFoe(kind as EnemyKind, from, next, next.w);
  }

  private addFoe(kind: EnemyKind, from: Platform, next: Platform, w: number): void {
    const r = this.foes;
    const phase = r();
    const middle = lerp(from.homeY, next.homeY, 0.5);
    const put = (x: number, y: number, dir?: number) => this.out.enemies.push(makeEnemy(this.nextId++, kind, x, y, phase, dir));
    switch (kind) {
      case 'kabootar': {
        const side = this.addExtra(middle, w);
        if (side) this.sit(side);
        return;
      }
      case 'kauwa': {
        const dir = r() < 0.5 ? 1 : -1;
        return void put(dir > 0 ? KAUWA.edge : FIELD_W - KAUWA.edge, next.homeY + KAUWA.above + KAUWA.dip, dir);
      }
      case 'storm':
        return void put(between(r, STORM.width, FIELD_W - STORM.width), next.homeY + STORM.above);
      case 'makkhi':
        return this.putClear(MAKKHI.loopX + MAKKHI.radius, middle + 40, from, next, put, kind);
      case 'wire':
        return this.putClear(WIRE.width / 2, middle + 20, from, next, put, kind);
      case 'patang':
        return this.putClear(PATANG.drift + PATANG.radius, next.homeY + PATANG.above, from, next, put, kind);
    }
  }

  /** Stay clear of every landing nearby, so no route is ever blocked. No room: no enemy. */
  private putClear(half: number, y: number, from: Platform, next: Platform, put: (x: number, y: number) => void, kind: EnemyKind): void {
    for (let i = 0; i < 12; i++) {
      const x = between(this.foes, half, FIELD_W - half);
      const clear = (p: Platform) => Math.abs(wrapDelta(x, p.homeX)) - p.reach >= HANGS[kind]!.clearance;
      if (clear(from) && clear(next) && this.recent.every((p) => safeLanding(p, [makeEnemy(0, kind, x, y, 0)]))) return put(x, y);
    }
  }

  /** Biscuits along the way to the next platform: a guiding line. Fewer when it is close. */
  private addLine(from: Platform, to: Platform): void {
    const dx = wrapDelta(from.homeX, to.homeX);
    const n = clamp(Math.floor((Math.abs(dx) + to.homeY - from.homeY) / 60), 1, 3);
    for (let i = 1; i <= n; i++) {
      const t = i / (n + 1);
      this.out.biscuits.push({ id: this.nextId++, x: wrapX(from.homeX + dx * t), y: lerp(from.homeY, to.homeY, t) + 55 + 120 * t * (1 - t) });
    }
  }

  /** Kettles depend on how much chai is left, so only the prize changes, never the tower. */
  private addPickup(on: Platform): void {
    const [luck, choice] = [this.treats(), this.treats()];
    let kind: PickupKind | undefined;
    if (luck < PICKUP.kettle[this.chaiLeft()]) kind = 'kettle';
    else {
      const name = pick(Object.entries(PICKUP.weights), choice);
      if (name !== 'none') kind = name as PickupKind;
    }
    if (kind) this.out.pickups.push({ id: this.nextId++, kind, x: on.homeX, y: on.homeY + PICKUP.hover });
    else for (const dx of [-30, 0, 30]) this.out.biscuits.push({ id: this.nextId++, x: on.homeX + dx, y: on.homeY + PICKUP.hover });
  }

  private addLesson(id: LessonId, from: Platform, on: Platform): void {
    this.out.lessons.push({ id, y: on.homeY, done: false });
    if (id === 'shoot') this.out.enemies.push(makeEnemy(this.nextId++, 'makkhi', on.homeX, on.homeY + LESSON.flyAbove, 0));
    if (id === 'stomp') this.sit(this.addExtra(lerp(from.homeY, on.homeY, 0.5), on.w) ?? on);
  }
}
