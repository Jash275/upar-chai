import { isShootable, shotHits, stepEnemy, touches, type Enemy, type Shot } from './enemies';
import type { DeathCause, LessonId, SimEvent } from './events';
import { Generator, type Lesson } from './generator';
import { wave, wrapX } from './geometry';
import { collects, type Firefly, type Pickup } from './pickups';
import { isFragile, landsOn, stepPlatform, type Platform } from './platforms';
import { makePlayer, movePlayer, wrapPlayer, type Player } from './player';
import { TRIPLE, CAMERA, SKYLANTERN, GEN, PLATFORM, PLAYER, PX_PER_M, FIREWORK, SHOT, STEP, STREAK, WIND, ZONES, zoneIndexAt } from './tuning';

export interface InputState {
  /** -1 left to 1 right. */
  move: number;
  shoot: boolean;
}

export interface RunOptions {
  /** For tests and tools, real runs start at 0. */
  startMetres?: number;
  /** Begin with the first-run lessons. */
  lessons?: boolean;
}

/**
 * One run. A new run is a new World, so nothing can leak from the last one.
 * Same seed and same inputs give the same run.
 */
export class World {
  readonly platforms: Platform[] = [];
  readonly enemies: Enemy[] = [];
  readonly fireflies: Firefly[] = [];
  readonly pickups: Pickup[] = [];
  readonly lessons: Lesson[] = [];
  readonly shots: Shot[] = [];
  /** Filled by step(). Whoever draws the world reads it and empties it. */
  readonly events: SimEvent[] = [];
  readonly player: Player;
  time = 0;
  /** Bottom of the screen. Only ever goes up. */
  camY: number;
  prevCamY: number;
  topY: number;
  fireflyCount = 0;
  /** Landings in a row that each reached a new highest platform. */
  streak = 0;
  zone: number;
  wind = 0;
  over: DeathCause | null = null;

  private readonly generator: Generator;
  private nextShotId = 1;
  private lastPlatform = 0;
  private highestLanding: number;

  constructor(readonly seed: number, { startMetres = 0, lessons = false }: RunOptions = {}) {
    const y = startMetres * PX_PER_M;
    this.player = makePlayer(y);
    this.topY = this.highestLanding = y;
    this.camY = this.prevCamY = y - CAMERA.startBelow;
    this.zone = zoneIndexAt(startMetres);
    this.generator = new Generator(seed, this, y, lessons, () => this.player.flame);
    this.generator.fillTo(this.camY + GEN.ahead);
  }

  /** Score: metres above the start line. */
  get height(): number {
    return Math.floor(this.topY / PX_PER_M);
  }

  step(input: InputState): void {
    const p = this.player;
    this.time += STEP;
    this.prevCamY = this.camY;
    this.wind = ZONES[this.zone].id === 'storm' ? wave(this.time / WIND.period) * WIND.speed : 0;
    for (const q of this.platforms) stepPlatform(q);
    this.stepEnemies();
    movePlayer(p, this.over ? 0 : input.move, this.over ? 0 : this.wind);
    if (!this.over && Math.abs(p.vx) > PLAYER.maxVx / 2) this.learn('move');
    this.stepShots();
    if (this.over) {
      wrapPlayer(p);
      return;
    }

    this.stepTimers();
    this.meetEnemies();
    if (this.over) return;
    this.land();
    if (wrapPlayer(p)) {
      this.events.push({ type: 'wrapped' });
      this.learn('wrap');
    }
    if (input.shoot && p.cooldown === 0) this.shoot();
    this.collect();

    this.topY = Math.max(this.topY, p.y);
    this.camY = Math.max(this.camY, p.y - CAMERA.anchor);
    const zone = zoneIndexAt(this.topY / PX_PER_M);
    if (zone !== this.zone) {
      this.zone = zone;
      this.events.push({ type: 'zoneEntered', index: zone });
    }
    if (p.y < this.camY - CAMERA.deathBelow) this.end('fall');

    this.generator.fillTo(this.camY + GEN.ahead);
    const floor = this.camY - PLATFORM.cullBelow;
    cull(this.platforms, (q) => q.y < floor || (q.kind === 'smoke' && q.gone > 1));
    cull(this.enemies, (e) => e.homeY < floor);
    cull(this.fireflies, (b) => b.y < floor);
    cull(this.pickups, (b) => b.y < floor);
    // A lesson that went off the bottom was skipped. That is fine, it will not nag.
    cull(this.lessons, (l) => l.y < floor);
  }

  private stepTimers(): void {
    const p = this.player;
    p.safe = Math.max(0, p.safe - STEP);
    p.cooldown = Math.max(0, p.cooldown - STEP);
    for (const power of ['skylantern', 'firework', 'triple'] as const) {
      if (p[power] === 0) continue;
      p[power] = Math.max(0, p[power] - STEP);
      if (p[power] > 0) continue;
      if (power === 'firework') {
        // Enough speed left to steer over any spot, so the main path is always in reach.
        p.vy = FIREWORK.exit;
        p.safe = Math.max(p.safe, FIREWORK.safe);
      }
      this.events.push({ type: 'powerEnded', pickup: power });
    }
  }

  private land(): void {
    const p = this.player;
    // The highest platform crossed in this step is the one the feet met first.
    let best: Platform | undefined;
    for (const q of this.platforms) if (landsOn(p, q) && (!best || q.y > best.y)) best = q;
    if (!best) return;
    p.y = best.y;
    p.vy = best.bellows ? PLAYER.bellows : PLAYER.bounce;
    this.events.push({ type: 'landed', platform: best.kind, id: best.id, bellows: best.bellows, x: p.x, y: p.y });
    if (best.bellows) this.learn('bellows');
    if (isFragile(best.kind)) {
      best.broken = true;
      this.events.push({ type: 'broke', platform: best.kind, id: best.id, x: best.x, y: best.y });
    }
    this.countStreak(best);
  }

  /** Bouncing again on the same platform changes nothing: waiting for a cart is not a mistake. */
  private countStreak(on: Platform): void {
    if (on.id === this.lastPlatform || on.kind === 'hearth') return;
    this.lastPlatform = on.id;
    if (on.homeY <= this.highestLanding) {
      this.streak = 0;
      return;
    }
    this.highestLanding = on.homeY;
    this.streak++;
    const bonus = STREAK[this.streak];
    if (!bonus) return;
    this.fireflyCount += bonus;
    this.events.push({ type: 'streak', count: this.streak, bonus, x: this.player.x, y: this.player.y });
  }

  private stepEnemies(): void {
    cull(this.enemies, (e) => {
      const before = e.state;
      const gone = stepEnemy(e, this.player);
      if (e.state !== before && Math.abs(e.y - this.player.y) < CAMERA.anchor * 2) {
        if (e.state === 'warn') this.events.push({ type: 'warned', enemy: e.kind, x: e.x, y: e.y });
        else if (e.state === 'act' && e.kind === 'raincloud') this.events.push({ type: 'struck', x: e.x, y: e.y });
      }
      return gone;
    });
  }

  private meetEnemies(): void {
    const p = this.player;
    cull(this.enemies, (e) => {
      if (this.over) return false;
      const touch = touches(p, e);
      if (!touch) return false;
      if (p.firework > 0) {
        if (!isShootable(e.kind)) return false;
        this.events.push({ type: 'smashed', enemy: e.kind, x: e.x, y: e.y });
        return true;
      }
      if (touch === 'stomp') {
        p.vy = PLAYER.bounce;
        this.events.push({ type: 'stomped', enemy: e.kind, x: e.x, y: e.y });
        this.learn('stomp');
        return true;
      }
      if (p.safe > 0) return false;
      this.hurt(e);
      return e.kind === 'raincloud'; // rained out: one raincloud never hits twice
    });
  }

  private hurt(e: Enemy): void {
    const p = this.player;
    p.safe = PLAYER.safeTime;
    if (p.shield) {
      p.shield = false;
      this.events.push({ type: 'blocked', enemy: e.kind, x: p.x, y: p.y });
      return;
    }
    p.flame--;
    p.vy = Math.max(p.vy, PLAYER.hitKnock);
    this.streak = 0;
    this.events.push({ type: 'hit', enemy: e.kind, flame: p.flame, x: p.x, y: p.y });
    if (p.flame === 0) this.end(e.kind);
  }

  private shoot(): void {
    const p = this.player;
    const y = p.y + PLAYER.hitH;
    const triple = p.triple > 0;
    p.cooldown = SHOT.cooldown;
    for (const side of triple ? [-1, 0, 1] : [0]) {
      this.shots.push({ id: this.nextShotId++, x: p.x, y, vx: side * TRIPLE.spread, prevX: p.x, prevY: y });
    }
    this.events.push({ type: 'shot', triple, x: p.x, y });
  }

  private stepShots(): void {
    for (const s of this.shots) {
      s.prevY = s.y;
      s.y += SHOT.speed * STEP;
      const x = s.x + s.vx * STEP;
      s.x = wrapX(x);
      s.prevX = s.x - s.vx * STEP;
    }
    cull(this.shots, (s) => {
      const i = this.enemies.findIndex((e) => shotHits(s, e));
      if (i >= 0) {
        const [e] = this.enemies.splice(i, 1);
        this.events.push({ type: 'shotDown', enemy: e.kind, x: e.x, y: e.y });
        this.learn('shoot');
      }
      return i >= 0 || s.y > this.camY + SHOT.cullAbove; // relative to the camera, never absolute
    });
  }

  private collect(): void {
    const p = this.player;
    cull(this.fireflies, (b) => {
      if (!collects(p, b)) return false;
      this.fireflyCount++;
      this.events.push({ type: 'firefly', x: b.x, y: b.y });
      return true;
    });
    cull(this.pickups, (item) => {
      // Not during a firework: a second one in flight would make the burst endless.
      if (p.firework > 0 || !collects(p, item)) return false;
      if (item.kind === 'oil') p.flame = Math.min(PLAYER.maxFlame, p.flame + 1);
      else if (item.kind === 'shield') p.shield = true;
      else if (item.kind === 'triple') p.triple = TRIPLE.time;
      else if (item.kind === 'firework') p.firework = FIREWORK.time;
      else {
        p.skylantern = SKYLANTERN.time;
        p.vy = Math.max(p.vy, SKYLANTERN.boost);
      }
      this.events.push({ type: 'pickup', pickup: item.kind, x: item.x, y: item.y });
      return true;
    });
  }

  private learn(id: LessonId): void {
    for (const l of this.lessons) {
      if (l.id !== id || l.done) continue;
      l.done = true;
      this.events.push({ type: 'learned', lesson: id });
    }
  }

  private end(cause: DeathCause): void {
    if (this.over) return;
    this.over = cause;
    this.events.push({ type: 'runOver', cause });
  }
}

/** Remove matching items in place, keeping order and allocating nothing. */
function cull<T>(list: T[], gone: (item: T) => boolean): void {
  let n = 0;
  for (let i = 0; i < list.length; i++) if (!gone(list[i])) list[n++] = list[i];
  list.length = n;
}
