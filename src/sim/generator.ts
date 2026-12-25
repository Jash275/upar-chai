import { Director } from './director';
import { makeEnemy, type Enemy, type EnemyKind } from './enemies';
import type { LessonId } from './events';
import { boxAt, COIN_SIZE, bellowsBox, ENEMY_SIZE, enemyBox, overlap, PICKUP_SIZE, platformBox, type Box } from './footprint';
import { clamp, lerp, wrapDelta, wrapX } from './geometry';
import type { Step } from './patterns';
import type { Firefly, Pickup, PickupKind } from './pickups';
import { isFragile, type Platform, type PlatformKind } from './platforms';
import { peakHeight, reachAt } from './reach';
import { between, makeRng, type Rng } from './rng';
import { FIELD_W, GAP, GEN, TOAD, BAT, LESSON, MOTH, WISP, PICKUP, PLATFORM, PX_PER_M, RAINCLOUD, SWING, PIPE, ZONES, zoneIndexAt, type Thing } from './tuning';

/** A painted prompt in the world, for the first run. */
export interface Lesson {
  id: LessonId;
  y: number;
  done: boolean;
}

export interface Level {
  platforms: Platform[];
  enemies: Enemy[];
  fireflies: Firefly[];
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
  moth: { clearance: MOTH.clearance, below: 0 },
  pipe: { clearance: PIPE.clearance, below: 0 },
  wisp: { clearance: WISP.clearance, below: WISP.tail },
};

/** True when nobody hangs where the player would stand on this platform. */
export function safeLanding(p: Platform, e: Enemy): boolean {
  const hang = HANGS[e.kind];
  return !hang || p.homeY > e.homeY + 40 + p.reachY || p.homeY < e.homeY - hang.below - 80 - p.reachY || Math.abs(wrapDelta(e.homeX, p.homeX)) - p.reach >= hang.clearance;
}

/** Weighted choice. roll is 0 to 1. */
function pick(entries: [string, number][], roll: number): string | undefined {
  let left = roll * entries.reduce((sum, [, w]) => sum + w, 0);
  return entries.find(([, w]) => (left -= w) < 0)?.[0];
}

/** One step of the climb, kept until everything around it has been placed. */
interface Stage {
  step: Step;
  from: Platform;
  next: Platform;
  metres: number;
  hard: number;
  first: boolean;
  /** What the player had met when this step was planned. */
  met: ReadonlySet<Thing>;
  /** Where the pickup goes, and the rolls that decide what it is. */
  prize?: { at?: Spot; luck: number; choice: number };
  /** The detour platform of a risk step. */
  side?: Platform;
}

interface Spot {
  x: number;
  y: number;
}

/**
 * Who gives way to whom. Each layer is laid over the whole neighbourhood before the next one
 * starts, so nothing is ever put where something more important still has to go.
 */
const LAYERS = ['main', 'foes', 'pickups', 'spares', 'coins'] as const;
type Layer = (typeof LAYERS)[number];
/** How far above its own step each layer needs the one before it to be finished, in px. */
const LOOK: Record<Layer, number> = { main: 0, foes: 1150, pickups: 680, spares: 300, coins: 570 };
/** Clear space around everything. */
const SPARE = 8;
/** How far up and down a thing looks for a free place, in px. Set so that a tower holds as many enemies and spare platforms as its chances ask for, no more and no fewer. */
const SEARCH = { foe: 0, spare: 12 };
/** Used spots are looked up by height, in rows this tall. */
const ROW = 128;

interface Taken {
  box: Box;
  layer: number;
  /** The platform this is, or stands on. */
  on?: number;
}

/** 0, 1, -1, 2, -2 ... times the step. */
const outward = (step: number, most: number): number[] => {
  const list = [0];
  for (let d = step; d <= most; d += step) list.push(d, -d);
  return list;
};
const COIN_NUDGES: Spot[] = outward(14, 84).flatMap((x) => outward(14, 70).map((y) => ({ x, y }))).sort((a, b) => a.x * a.x + a.y * a.y - b.x * b.x - b.y * b.y);

export class Generator {
  /** Separate streams, so changing one system does not reshuffle the others. */
  private readonly level: Rng;
  private readonly extras: Rng;
  private readonly foes: Rng;
  private readonly prizes: Rng;
  private readonly treats: Rng;
  private readonly director: Director;
  private queue: Step[] = [];
  private met: ReadonlySet<Thing> = new Set();
  private nextId = 1;
  private last: Platform;
  /** Steps whose layers are not all laid yet, and how many of them each layer has done. */
  private readonly stages: Stage[] = [];
  private readonly done: Record<Layer, number> = { main: 0, foes: 0, pickups: 0, spares: 0, coins: 0 };
  /** Every spot in use near the steps still being filled. */
  private readonly taken = new Map<number, Taken[]>();
  private platforms: { p: Platform; layer: number }[] = [];
  private hanging: { e: Enemy; layer: number }[] = [];

  constructor(seed: number, private readonly out: Level, startY: number, lessons: boolean, private readonly flameLeft: () => number) {
    this.level = makeRng(seed, 'level');
    this.extras = makeRng(seed, 'spares');
    this.foes = makeRng(seed, 'enemies');
    this.prizes = makeRng(seed, 'pickups');
    this.treats = makeRng(seed, 'coins');
    this.director = new Director(makeRng(seed, 'director'), startY / PX_PER_M, lessons);
    this.last = this.platform('hearth', FIELD_W / 2, startY, PLATFORM.startW);
    this.last.main = true;
    this.addPlatform(this.last, 0);
  }

  /** Everything up to this height is final afterwards. */
  fillTo(y: number): void {
    this.lay(LAYERS.length - 1, y);
    // Forget what no unfinished step can reach any more.
    const { coins } = this.done;
    if (coins < 8) return;
    this.stages.splice(0, coins);
    for (const layer of LAYERS) this.done[layer] -= coins;
    const floor = this.stages[0].from.homeY - 900;
    for (const row of this.taken.keys()) if ((row + 1) * ROW < floor) this.taken.delete(row);
    this.platforms = this.platforms.filter(({ p }) => p.homeY > floor);
    this.hanging = this.hanging.filter(({ e }) => e.homeY > floor);
  }

  /** Finishes one layer for every step up to y, after the layers above it in rank. */
  private lay(layer: number, y: number): void {
    const name = LAYERS[layer];
    if (layer === 0) {
      while (this.last.homeY <= y) this.addStage();
      return;
    }
    this.lay(layer - 1, y + LOOK[name]);
    for (; this.done[name] < this.stages.length && this.stages[this.done[name]].from.homeY <= y; this.done[name]++) {
      const stage = this.stages[this.done[name]];
      if (name === 'foes') this.layFoes(stage);
      else if (name === 'pickups') this.layPickup(stage);
      else if (name === 'spares') this.laySpares(stage);
      else this.layCoins(stage);
    }
  }

  // ---- What is where

  /** Free for this layer: nothing of the same or a higher rank is there. on: the platform it stands on. */
  private free(box: Box, layer: number, on?: number): boolean {
    if (box.l < 0 || box.r > FIELD_W) return false;
    for (let row = Math.floor((box.b - SPARE) / ROW); row <= Math.floor((box.t + SPARE) / ROW); row++) {
      for (const t of this.taken.get(row) ?? []) if (t.layer <= layer && (on === undefined || t.on !== on) && overlap(box, t.box, SPARE)) return false;
    }
    return true;
  }

  private take(box: Box, layer: number, on?: number): void {
    for (let row = Math.floor(box.b / ROW); row <= Math.floor(box.t / ROW); row++) {
      const list = this.taken.get(row);
      if (list) list.push({ box, layer, on });
      else this.taken.set(row, [{ box, layer, on }]);
    }
  }

  private platform(kind: PlatformKind, x: number, y: number, w: number, reach = 0, reachY = 0, phase = 0): Platform {
    return {
      id: this.nextId++, kind, x, y, prevX: x, prevY: y, w, homeX: x, homeY: y, reach, reachY, phase,
      bellows: false, main: false, broken: false, vy: 0, gone: 0,
    };
  }

  private fits(p: Platform, layer: number): boolean {
    const box = platformBox(p);
    // The rope pegs may poke past the edge, the platform itself never does.
    const inside = { ...box, l: Math.max(0, box.l), r: Math.min(FIELD_W, box.r) };
    return (
      this.free(inside, layer) &&
      (!p.bellows || this.free(bellowsBox(p), layer, p.id)) &&
      this.platforms.every((q) => q.layer > layer || spaced(p, q.p)) &&
      this.hanging.every((h) => h.layer > layer || safeLanding(p, h.e))
    );
  }

  private addPlatform(p: Platform, layer: number): void {
    this.platforms.push({ p, layer });
    this.take(platformBox(p), layer, p.id);
    if (p.bellows) this.take(bellowsBox(p), layer, p.id);
    this.out.platforms.push(p);
  }

  private addEnemy(e: Enemy, layer: number, on?: number): void {
    this.hanging.push({ e, layer });
    this.take(enemyBox(e), layer, on);
    this.out.enemies.push(e);
  }

  // ---- The main path

  private addStage(): void {
    if (!this.queue.length) {
      this.queue = [...this.director.next(this.last.homeY / PX_PER_M).steps];
      this.met = new Set(this.director.met);
    }
    const step = this.queue.shift()!;
    const from = this.last;
    const metres = from.homeY / PX_PER_M;
    const hard = clamp(metres / GEN.hardAt, 0, 1);
    const first = from.kind === 'hearth';
    const next = this.placeMain(step, from, hard, metres, first);
    next.main = true;
    this.addPlatform(next, 0);
    const stage = { step, from, next, metres, hard, first, met: this.met };
    this.stages.push(stage);
    this.last = next;
    // The first meeting with an enemy must happen, so it takes its place before the path goes on.
    if (step.meet) this.addFoe(step.foe!, stage, 0);
    if (step.lesson === 'shoot') {
      const half = MOTH.loopX + ENEMY_SIZE.moth.half;
      this.addEnemy(makeEnemy(this.nextId++, 'moth', clamp(next.homeX, half, FIELD_W - half), next.homeY + LESSON.mothAbove, 0), 0);
    }
    if (step.lesson === 'stomp') this.addToad(lerp(from.homeY, next.homeY, 0.5), next.w, 0);
    if (step.lesson) this.out.lessons.push({ id: step.lesson, y: next.homeY, done: false });
  }

  private kindFor(step: Step, from: Platform, metres: number): PlatformKind {
    let kind: PlatformKind = step.kind ?? 'ledge';
    if (!step.kind) {
      let roll = this.level();
      for (const [k, share] of Object.entries(ZONES[zoneIndexAt(metres)].mix) as [Exclude<PlatformKind, 'hearth' | 'ledge'>, number][]) {
        roll -= share;
        if (roll < 0) {
          if (this.director.met.has(k)) kind = k;
          break;
        }
      }
    }
    return isFragile(kind) && isFragile(from.kind) ? 'ledge' : kind;
  }

  private placeMain(step: Step, from: Platform, hard: number, metres: number, first: boolean): Platform {
    const r = this.level;
    const kind = this.kindFor(step, from, metres);
    const reach = kind === 'cart' ? between(r, ...PLATFORM.cartReach) : 0;
    const reachY = kind === 'lift' ? between(r, ...PLATFORM.liftReach) : 0;
    const range = first ? GEN.gapFirst : ([lerp(GEN.gapEasy[0], GEN.gapHard[0], hard), lerp(GEN.gapEasy[1], GEN.gapHard[1], hard)] as const);
    const travel = reachY + from.reachY;
    const most = peakHeight() * GEN.peakShare - travel;
    const wantedGap = clamp(within(r, range, GAP[step.gap ?? 'mid']), Math.min(most, PLATFORM.spaceY + travel), most);
    const lesson = step.x !== undefined;
    const w = lesson ? LESSON.width : Math.round(lerp(PLATFORM.widthEasy, PLATFORM.widthHard, hard) * between(r, 0.92, 1.08) * (step.wide ? PLATFORM.restWidth : 1));
    const phase = step.cross ? from.phase + 0.5 : r();
    const make = (k: PlatformKind, x: number, gap: number) => {
      const p = this.platform(k, x, from.homeY + gap, w, k === kind ? reach : 0, k === kind ? reachY : 0, phase);
      p.bellows = step.bellows ?? false; // decided first, so its height counts
      return p;
    };
    if (lesson) return make(kind, [0, LESSON.left, LESSON.edge, LESSON.farEdge][step.x!], wantedGap);

    const [near, far] = SWING[step.swing ?? 'any'];
    const limitAt = (gap: number) => GEN.reachShare * reachAt(gap + travel);
    for (let i = 0; i < 40; i++) {
      const p = make(kind, between(r, w / 2 + reach, FIELD_W - w / 2 - reach), wantedGap);
      const d = worstDistance(from, p);
      const limit = limitAt(wantedGap);
      // Relax the wanted swing after a while, never the limit.
      const wanted = i > 24 || (d >= near * limit && d <= Math.max(far * limit, from.reach + reach + 30));
      if (wanted && d <= limit && this.fits(p, 0)) return p;
    }
    // No luck: look at every position, at this height first and then higher.
    for (const k of kind === 'ledge' ? [kind] : [kind, 'ledge' as const]) {
      for (let gap = wantedGap; gap <= most; gap += 6) {
        for (const dx of outward(12, FIELD_W / 2)) {
          const p = make(k, from.homeX + dx, gap);
          if (p.homeX - w / 2 - p.reach < 0 || p.homeX + w / 2 + p.reach > FIELD_W) continue;
          if (worstDistance(from, p) <= limitAt(gap) && this.fits(p, 0)) return p;
        }
      }
    }
    throw new Error(`no room for a ${kind} above ${Math.round(metres)} m`);
  }

  // ---- Enemies

  private layFoes(s: Stage): void {
    const { step } = s;
    if (step.foe && !step.meet) this.addFoe(step.foe, s, 1);
    else if (!step.calm && !s.first) this.addRandomFoe(s);
  }

  private addRandomFoe(s: Stage): void {
    const more = clamp((s.metres - GEN.hardAt) / (GEN.endlessAt - GEN.hardAt), 0, 1);
    const chance = lerp(lerp(GEN.foeEasy, GEN.foeHard, s.hard), GEN.foeEndless, more);
    const wanted = this.foes() < chance;
    const roll = this.foes();
    if (!wanted) return;
    const kind = pick(Object.entries(GEN.foeWeights).filter(([k]) => s.met.has(k as EnemyKind)), roll);
    if (kind) this.addFoe(kind as EnemyKind, s, 1);
  }

  /** On layer 0 it is a first meeting: it looks further for a place, and has to find one. */
  private addFoe(kind: EnemyKind, { from, next }: Stage, layer: 0 | 1): void {
    const must = layer === 0;
    const r = must ? this.level : this.foes;
    const phase = r();
    const middle = lerp(from.homeY, next.homeY, 0.5);
    const { half } = ENEMY_SIZE[kind];
    // Tried in order until one is free: the height it wants, then nearby ones.
    const heights = must ? [...outward(12, 240), ...outward(12, 360).filter((d) => d > 240)] : outward(12, SEARCH.foe);
    const clear = (e: Enemy) => {
      const hang = HANGS[kind];
      const room = (p: Platform) => Math.abs(wrapDelta(e.homeX, p.homeX)) - p.reach >= hang!.clearance;
      return this.free(enemyBox(e), layer) && (!hang || (room(from) && room(next)) || must) && this.platforms.every((q) => q.layer > layer || safeLanding(q.p, e));
    };
    const tries = must ? 40 : 12;
    const start = must ? r() : 0;
    const search = (y: number, lo: number, hi: number) => {
      for (const dy of heights) {
        for (let i = 0; i < tries; i++) {
          const x = must ? lo + ((start + i / tries) % 1) * (hi - lo) : between(r, lo, hi);
          const e = makeEnemy(0, kind, x, y + dy, phase);
          if (clear(e)) return this.addEnemy({ ...e, id: this.nextId++ }, layer);
        }
      }
      if (must) throw new Error(`no room to meet the ${kind} at ${Math.round(y / PX_PER_M)} m`);
    };
    switch (kind) {
      case 'toad':
        return this.addToad(middle, next.w, layer);
      case 'bat': {
        const dir = r() < 0.5 ? 1 : -1;
        for (const dy of heights) {
          for (const d of [dir, -dir]) {
            const e = makeEnemy(0, kind, d > 0 ? BAT.edge : FIELD_W - BAT.edge, next.homeY + BAT.above + BAT.dip + dy, phase, d);
            if (clear(e)) return this.addEnemy({ ...e, id: this.nextId++ }, layer);
          }
        }
        if (must) throw new Error(`no room to meet the ${kind} at ${Math.round(next.homeY / PX_PER_M)} m`);
        return;
      }
      case 'raincloud':
        return search(next.homeY + RAINCLOUD.above, half, FIELD_W - half);
      case 'moth':
        return search(middle + 40, MOTH.loopX + half, FIELD_W - MOTH.loopX - half);
      case 'pipe':
        return search(middle + 20, half, FIELD_W - half);
      case 'wisp':
        return search(next.homeY + WISP.above, WISP.drift + half, FIELD_W - WISP.drift - half);
    }
  }

  /** A toad brings its own platform, next to the path and never on it. */
  private addToad(y: number, w: number, layer: 0 | 1): void {
    const r = layer === 0 ? this.level : this.foes;
    const phase = r();
    for (const dy of outward(12, layer === 0 ? 240 : 72)) {
      for (let i = 0; i < 8; i++) {
        const p = this.platform('ledge', between(r, w / 2, FIELD_W - w / 2), y + dy, w);
        if (this.sit(p, phase, layer)) return;
      }
    }
    if (layer === 0) throw new Error(`no room to meet the toad at ${Math.round(y / PX_PER_M)} m`);
  }

  private sit(p: Platform, phase: number, layer: number): boolean {
    const e = makeEnemy(this.nextId++, 'toad', p.homeX, p.homeY + TOAD.radius, phase);
    if (!this.fits(p, layer) || !this.free(enemyBox(e), layer, p.id)) return false;
    this.addPlatform(p, layer);
    this.addEnemy(e, layer, p.id);
    return true;
  }

  // ---- Pickups

  /** Only the place is decided here. What it is depends on the player, and must not move the tower. */
  private layPickup(s: Stage): void {
    if (s.step.treat !== 'pickup') return;
    const { next } = s;
    s.prize = { luck: this.prizes(), choice: this.prizes() };
    const spots = [
      // Standing on its platform, or floating close by.
      ...outward(8, next.w / 2 - 8).map((dx) => ({ x: next.homeX + dx, y: next.homeY + PICKUP.hover, on: next.id })),
      ...outward(16, 80).flatMap((dy) => outward(20, 160).map((dx) => ({ x: next.homeX + dx, y: next.homeY + 90 + dy, on: undefined }))),
    ];
    const at = spots.find((p) => this.free(boxAt(PICKUP_SIZE, p.x, p.y), 2, p.on));
    if (!at) return;
    s.prize.at = { x: at.x, y: at.y };
    this.take(boxAt(PICKUP_SIZE, at.x, at.y), 2, at.on);
  }

  // ---- Spare platforms

  /** Dropped when there is no room, never squeezed in. */
  private laySpares(s: Stage): void {
    const { step, from, next } = s;
    const r = this.extras;
    if (step.treat === 'risk') {
      const guarded = s.met.has('toad') && r() < 0.6;
      s.side = this.addSpare(lerp(from.homeY, next.homeY, 0.55), next.w, guarded);
    }
    if (!step.calm && !s.first && r() < lerp(GEN.extraEasy, GEN.extraHard, s.hard)) this.addSpare(lerp(from.homeY, next.homeY, between(r, 0.2, 0.9)), next.w, false);
  }

  private addSpare(y: number, w: number, guarded: boolean): Platform | undefined {
    const phase = this.extras();
    for (const guard of guarded ? [true, false] : [false]) {
      for (const dy of outward(12, SEARCH.spare)) {
        for (let i = 0; i < 14; i++) {
          const p = this.platform('ledge', between(this.extras, w / 2, FIELD_W - w / 2), y + dy, w);
          if (guard) {
            if (this.sit(p, phase, 3)) return p;
          } else if (this.fits(p, 3)) {
            this.addPlatform(p, 3);
            return p;
          }
        }
      }
    }
    return undefined;
  }

  // ---- Coins

  private layCoins(s: Stage): void {
    const { step, from, next, side } = s;
    if (side) for (let i = 0; i < 4; i++) this.addCoin(side.homeX, side.homeY + 80 + i * 47);
    if (step.treat === 'line' || (!step.treat && !s.first && this.treats() < GEN.fireflyChance)) this.addLine(from, next);
    if (s.prize) this.addPrize(s.prize, next);
  }

  /** Takes the wanted spot or a free one close by. ghost: only keep the place. */
  private addCoin(x: number, y: number, ghost = false): void {
    for (const d of COIN_NUDGES) {
      const at = { x: x + d.x, y: y + d.y };
      const box = boxAt(COIN_SIZE, at.x, at.y);
      if (!this.free(box, 4)) continue;
      this.take(box, 4);
      if (!ghost) this.out.fireflies.push({ id: this.nextId++, ...at });
      return;
    }
  }

  /** Coins along the way to the next platform: a guiding line. Fewer when it is close. */
  private addLine(from: Platform, to: Platform): void {
    const dx = wrapDelta(from.homeX, to.homeX);
    const n = clamp(Math.floor((Math.abs(dx) + to.homeY - from.homeY) / 60), 1, 3);
    const edge = COIN_SIZE.half;
    for (let i = 1; i <= n; i++) {
      const t = i / (n + 1);
      this.addCoin(clamp(wrapX(from.homeX + dx * t), edge, FIELD_W - edge), lerp(from.homeY, to.homeY, t) + 55 + 120 * t * (1 - t));
    }
  }

  /** Oils depend on how much flame is left, so only the prize changes, never the tower. */
  private addPrize({ at, luck, choice }: NonNullable<Stage['prize']>, on: Platform): void {
    let kind: PickupKind | undefined;
    if (luck < PICKUP.oil[this.flameLeft()]) kind = 'oil';
    else {
      const name = pick(Object.entries(PICKUP.weights), choice);
      if (name !== 'none') kind = name as PickupKind;
    }
    const mid = at ?? { x: on.homeX, y: on.homeY + PICKUP.hover };
    if (kind && at) this.out.pickups.push({ id: this.nextId++, kind, ...at });
    if (!kind && at) this.out.fireflies.push({ id: this.nextId++, ...at });
    // The coins of an empty rest spot keep their places either way.
    for (const dx of [-56, 56]) this.addCoin(clamp(mid.x + dx, COIN_SIZE.half, FIELD_W - COIN_SIZE.half), mid.y, kind !== undefined);
  }
}
