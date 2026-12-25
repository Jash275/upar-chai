import type { Enemy } from './enemies';
import { clamp, lerp, wrapDelta, wrapX } from './geometry';
import type { Biscuit } from './pickups';
import type { Platform, PlatformKind } from './platforms';
import { peakHeight, reachAt } from './reach';
import { between, makeRng, type Rng } from './rng';
import { FIELD_W, GEN, MAKKHI, PLATFORM, PX_PER_M, ZONES, zoneIndexAt } from './tuning';

export interface Level {
  platforms: Platform[];
  enemies: Enemy[];
  biscuits: Biscuit[];
}

/** Sideways distance to plan for when both platforms are at their worst position. */
export const worstDistance = (a: Platform, b: Platform): number =>
  Math.min(FIELD_W / 2, Math.abs(wrapDelta(a.homeX, b.homeX)) + a.reach + b.reach);

/** True when two platforms, anywhere on their rails, keep the minimum spacing. */
export function spaced(a: Platform, b: Platform): boolean {
  if (Math.abs(a.y - b.y) >= PLATFORM.spaceY) return true;
  // Platforms never cross the screen edge, so plain distance is right here.
  return Math.abs(a.homeX - b.homeX) - a.reach - b.reach >= (a.w + b.w) / 2 + PLATFORM.spaceX;
}

export class Generator {
  private readonly level: Rng;
  private readonly foes: Rng;
  private readonly treats: Rng;
  private nextId = 1;
  private last: Platform;
  /** Platforms near the top, checked for spacing. */
  private recent: Platform[];

  constructor(seed: number, private readonly out: Level, startY: number) {
    this.level = makeRng(seed, 'level');
    this.foes = makeRng(seed, 'enemies');
    this.treats = makeRng(seed, 'pickups');
    this.last = this.platform('counter', FIELD_W / 2, startY, PLATFORM.startW, 0);
    this.last.main = true;
    this.recent = [this.last];
    out.platforms.push(this.last);
  }

  fillTo(y: number): void {
    while (this.last.y < y) this.addStage();
  }

  private platform(kind: PlatformKind, x: number, y: number, w: number, reach: number): Platform {
    return {
      id: this.nextId++, kind, x, y, prevX: x, prevY: y, w, homeX: x, reach,
      phase: reach > 0 ? this.level() : 0, main: false, broken: false, vy: 0,
    };
  }

  /** One main-path platform plus whatever hangs around it. */
  private addStage(): void {
    const from = this.last;
    const metres = from.y / PX_PER_M;
    const hard = clamp(metres / GEN.hardAt, 0, 1);
    const zone = ZONES[zoneIndexAt(metres)];
    const r = this.level;

    const first = from.kind === 'counter';
    const [lo, hi] = first ? GEN.gapFirst : [0, 1].map((i) => lerp(GEN.gapEasy[i], GEN.gapHard[i], hard));
    const gap = Math.min(between(r, lo, hi), peakHeight() * GEN.peakShare);
    const y = from.y + gap;
    const w = Math.round(lerp(PLATFORM.widthEasy, PLATFORM.widthHard, hard) * between(r, 0.92, 1.08));

    const roll = r();
    let kind: PlatformKind = 'chajja';
    if (roll < zone.patra) kind = from.kind === 'patra' ? 'chajja' : 'patra';
    else if (roll < zone.patra + zone.trolley) kind = 'trolley';

    const limit = GEN.reachShare * reachAt(gap);
    const next = this.placeMain(kind, y, w, from, limit);
    next.main = true;
    this.recent = this.recent.filter((p) => p.y > y - 400);
    this.add(next);

    if (r() < lerp(GEN.extraEasy, GEN.extraHard, hard) && !first) this.addExtra(from.y + gap * between(r, 0.2, 0.9), w);
    this.addMakkhi(from, next, metres, hard);
    this.addBiscuits(from, next);
    this.last = next;
  }

  private placeMain(kind: PlatformKind, y: number, w: number, from: Platform, limit: number): Platform {
    const reach = kind === 'trolley' ? between(this.level, ...PLATFORM.trolleyReach) : 0;
    for (let i = 0; i < 24; i++) {
      const p = this.platform(kind, between(this.level, w / 2 + reach, FIELD_W - w / 2 - reach), y, w, reach);
      if (worstDistance(from, p) <= limit && this.recent.every((q) => spaced(p, q))) return p;
    }
    // Straight above the last one is always reachable, and the vertical gap always clears spaceY.
    return this.platform('chajja', clamp(from.homeX, w / 2, FIELD_W - w / 2), y, w, 0);
  }

  private add(p: Platform): void {
    this.recent.push(p);
    this.out.platforms.push(p);
  }

  /** Optional platforms are dropped when there is no room, never squeezed in. */
  private addExtra(y: number, w: number): void {
    for (let i = 0; i < 6; i++) {
      const p = this.platform('chajja', between(this.level, w / 2, FIELD_W - w / 2), y, w, 0);
      if (this.recent.every((q) => spaced(p, q))) return this.add(p);
    }
  }

  private addMakkhi(from: Platform, to: Platform, metres: number, hard: number): void {
    const r = this.foes;
    const chance = lerp(GEN.enemyEasy, GEN.enemyHard, hard);
    const wanted = r() < chance;
    const x = between(r, 45, FIELD_W - 45);
    const phase = r();
    if (!wanted || metres < GEN.enemyFrom) return;
    const y = (from.y + to.y) / 2 + 40;
    // Stay clear of both landings, so the main route is never blocked.
    const clear = (p: Platform) => Math.abs(wrapDelta(x, p.homeX)) - p.reach >= MAKKHI.clearance;
    if (!clear(from) || !clear(to)) return;
    this.out.enemies.push({ id: this.nextId++, kind: 'makkhi', x, y, prevX: x, prevY: y, homeX: x, homeY: y, phase });
  }

  /** Up to three biscuits along the way to the next platform: a guiding line. */
  private addBiscuits(from: Platform, to: Platform): void {
    if (this.treats() >= GEN.biscuitChance || from.kind === 'counter') return;
    const dx = wrapDelta(from.homeX, to.homeX);
    // Fewer when the platforms are close, so biscuits never sit on each other.
    const n = clamp(Math.floor((Math.abs(dx) + to.y - from.y) / 60), 1, 3);
    for (let i = 1; i <= n; i++) {
      const t = i / (n + 1);
      this.out.biscuits.push({
        id: this.nextId++,
        x: wrapX(from.homeX + dx * t),
        y: lerp(from.y, to.y, t) + 55 + 120 * t * (1 - t),
      });
    }
  }
}
