import { shotHits, stepEnemy, touches, type Enemy, type Shot } from './enemies';
import type { DeathCause, SimEvent } from './events';
import { Generator } from './generator';
import { collects, type Biscuit } from './pickups';
import { landsOn, stepPlatform, type Platform } from './platforms';
import { makePlayer, movePlayer, wrapPlayer, type Player } from './player';
import { CAMERA, GEN, PLATFORM, PLAYER, PX_PER_M, SHOT, STEP, zoneIndexAt } from './tuning';

export interface InputState {
  /** -1 left to 1 right. */
  move: number;
  shoot: boolean;
}

/**
 * One run. A new run is a new World, so nothing can leak from the last one.
 * Same seed and same inputs give the same run.
 */
export class World {
  readonly platforms: Platform[] = [];
  readonly enemies: Enemy[] = [];
  readonly biscuits: Biscuit[] = [];
  readonly shots: Shot[] = [];
  /** Filled by step(). Whoever draws the world reads it and empties it. */
  readonly events: SimEvent[] = [];
  readonly player: Player;
  time = 0;
  /** Bottom of the screen. Only ever goes up. */
  camY: number;
  prevCamY: number;
  topY: number;
  biscuitCount = 0;
  zone: number;
  over: DeathCause | null = null;

  private readonly generator: Generator;
  private nextShotId = 1;

  /** startMetres is for tests and tools, real runs start at 0. */
  constructor(readonly seed: number, startMetres = 0) {
    const y = startMetres * PX_PER_M;
    this.player = makePlayer(y);
    this.topY = y;
    this.camY = this.prevCamY = y - CAMERA.startBelow;
    this.zone = zoneIndexAt(startMetres);
    this.generator = new Generator(seed, this, y);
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
    for (const q of this.platforms) stepPlatform(q);
    for (const e of this.enemies) stepEnemy(e);
    movePlayer(p, this.over ? 0 : input.move);
    this.stepShots();
    if (this.over) {
      wrapPlayer(p);
      return;
    }

    p.safe = Math.max(0, p.safe - STEP);
    p.cooldown = Math.max(0, p.cooldown - STEP);
    this.meetEnemies();
    this.land();
    wrapPlayer(p);
    if (input.shoot && p.cooldown === 0 && !this.over) this.shoot();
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
    cull(this.platforms, (q) => q.y < floor);
    cull(this.enemies, (e) => e.homeY < floor);
    cull(this.biscuits, (b) => b.y < floor);
  }

  private land(): void {
    const p = this.player;
    // The highest platform crossed in this step is the one the feet met first.
    let best: Platform | undefined;
    for (const q of this.platforms) if (landsOn(p, q) && (!best || q.y > best.y)) best = q;
    if (!best) return;
    p.y = best.y;
    p.vy = PLAYER.bounce;
    this.events.push({ type: 'landed', platform: best.kind, id: best.id, x: p.x, y: p.y });
    if (best.kind === 'patra') {
      best.broken = true;
      this.events.push({ type: 'broke', id: best.id, x: best.x, y: best.y });
    }
  }

  private meetEnemies(): void {
    const p = this.player;
    for (const e of [...this.enemies]) {
      const touch = touches(p, e);
      if (touch === 'stomp') {
        remove(this.enemies, e);
        p.vy = PLAYER.bounce;
        this.events.push({ type: 'stomped', enemy: e.kind, x: e.x, y: e.y });
      } else if (touch === 'hit' && p.safe === 0) {
        p.chai--;
        p.safe = PLAYER.safeTime;
        p.vy = Math.max(p.vy, PLAYER.hitKnock);
        this.events.push({ type: 'hit', enemy: e.kind, chai: p.chai, x: p.x, y: p.y });
        if (p.chai === 0) return this.end(e.kind);
      }
    }
  }

  private shoot(): void {
    const p = this.player;
    const y = p.y + PLAYER.hitH;
    p.cooldown = SHOT.cooldown;
    this.shots.push({ id: this.nextShotId++, x: p.x, y, prevY: y });
    this.events.push({ type: 'shot', x: p.x, y });
  }

  private stepShots(): void {
    for (const s of this.shots) {
      s.prevY = s.y;
      s.y += SHOT.speed * STEP;
    }
    cull(this.shots, (s) => {
      const e = this.enemies.find((foe) => shotHits(s, foe));
      if (e) {
        remove(this.enemies, e);
        this.events.push({ type: 'shotDown', enemy: e.kind, x: e.x, y: e.y });
      }
      return !!e || s.y > this.camY + SHOT.cullAbove; // relative to the camera, never absolute
    });
  }

  private collect(): void {
    cull(this.biscuits, (b) => {
      if (!collects(this.player, b)) return false;
      this.biscuitCount++;
      this.events.push({ type: 'biscuit', x: b.x, y: b.y });
      return true;
    });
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
  for (const item of list) if (!gone(item)) list[n++] = item;
  list.length = n;
}

function remove<T>(list: T[], item: T): void {
  const i = list.indexOf(item);
  if (i >= 0) list.splice(i, 1);
}
