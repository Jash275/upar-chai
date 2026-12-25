import { clamp, wave, wrapDelta } from './geometry';
import { FIELD_W, TOAD, BAT, MOTH, WISP, PLAYER, SHOT, STEP, RAINCLOUD, PIPE } from './tuning';
import type { Player } from './player';

export type EnemyKind = 'moth' | 'toad' | 'bat' | 'wisp' | 'pipe' | 'raincloud';

export interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  homeX: number;
  homeY: number;
  phase: number;
  /** wait: harmless or resting, warn: about to act, act: swooping, sparking or striking. */
  state: 'wait' | 'warn' | 'act';
  /** Seconds left in this state. */
  left: number;
  /** Bat: which way it flies. */
  dir: number;
}

export interface Shot {
  id: number;
  x: number;
  y: number;
  vx: number;
  prevX: number;
  prevY: number;
}

const RADIUS = { moth: MOTH.radius, toad: TOAD.radius, bat: BAT.radius, wisp: WISP.radius, pipe: 0, raincloud: 0 };

/** Can be shot, stomped, or smashed by the firework. The others you time or dodge. */
export const isShootable = (kind: EnemyKind): boolean => RADIUS[kind] > 0;

export const makeEnemy = (id: number, kind: EnemyKind, x: number, y: number, phase: number, dir = 1): Enemy => ({
  id, kind, x, y, prevX: x, prevY: y, homeX: x, homeY: y, phase, dir, state: 'wait', left: kind === 'raincloud' ? RAINCLOUD.wait / 2 : 0,
});

const enter = (e: Enemy, state: Enemy['state'], seconds: number): void => {
  e.state = state;
  e.left = seconds;
};

/** Moves an enemy one step. Returns true when it should be forgotten. */
export function stepEnemy(e: Enemy, p: Player): boolean {
  e.prevX = e.x;
  e.prevY = e.y;
  e.left = Math.max(0, e.left - STEP);
  switch (e.kind) {
    case 'moth':
      e.phase += STEP / MOTH.period;
      e.x = e.homeX + wave(e.phase) * MOTH.loopX;
      e.y = e.homeY + wave(e.phase * 2) * MOTH.loopY;
      return false;
    case 'wisp':
      e.phase += STEP / WISP.period;
      e.x = e.homeX + wave(e.phase) * WISP.drift;
      return false;
    case 'bat':
      if (e.state === 'wait' && e.y - p.y < BAT.sight && p.y < e.y) enter(e, 'warn', BAT.warn);
      else if (e.state === 'warn' && e.left === 0) enter(e, 'act', 0);
      else if (e.state === 'act') {
        e.x += e.dir * BAT.speed * STEP;
        const t = clamp((e.x - e.homeX) / (e.dir * (FIELD_W - 2 * BAT.edge)), 0, 1);
        e.y = e.homeY - BAT.dip * 4 * t * (1 - t);
      }
      return e.x < -60 || e.x > FIELD_W + 60;
    case 'pipe': {
      const cycle = PIPE.off + PIPE.warn + PIPE.on;
      e.phase = (e.phase + STEP / cycle) % 1;
      const t = e.phase * cycle;
      e.state = t < PIPE.off ? 'wait' : t < PIPE.off + PIPE.warn ? 'warn' : 'act';
      return false;
    }
    case 'raincloud': {
      const below = p.y < e.y && p.y > e.y - RAINCLOUD.length;
      if (e.state === 'wait') {
        // Follows the player while it gathers, then commits to one line.
        if (below) e.x = clamp(e.x + clamp(p.x - e.x, -1, 1) * RAINCLOUD.drift * STEP, RAINCLOUD.width, FIELD_W - RAINCLOUD.width);
        if (e.left === 0 && below) enter(e, 'warn', RAINCLOUD.warn);
      } else if (e.left === 0) {
        if (e.state === 'warn') enter(e, 'act', RAINCLOUD.pour);
        else enter(e, 'wait', RAINCLOUD.wait);
      }
      return false;
    }
    case 'toad':
      return false;
  }
}

export function touches(p: Player, e: Enemy): 'stomp' | 'hit' | null {
  const dx = Math.abs(wrapDelta(p.x, e.x));
  const half = PLAYER.hitW / 2;
  const overlapsY = (low: number, high: number) => p.y < high && p.y + PLAYER.hitH > low;
  if (e.kind === 'pipe') return e.state === 'act' && dx < PIPE.width / 2 + half && overlapsY(e.y - PIPE.height / 2, e.y + PIPE.height / 2) ? 'hit' : null;
  if (e.kind === 'raincloud') return e.state === 'act' && dx < RAINCLOUD.width / 2 + half && overlapsY(e.y - RAINCLOUD.length, e.y) ? 'hit' : null;

  const r = RADIUS[e.kind];
  if (e.x < 0 || e.x > FIELD_W) return null; // off the edge: must not reach round to the other side
  // Came down from above its middle: always a stomp, even when fast enough to skip past it.
  if (dx < half + r && p.vy < 0 && p.prevY >= e.prevY && p.y <= e.y + r) return 'stomp';
  if (e.kind === 'wisp') return dx < half + 2 && overlapsY(e.y - WISP.tail, e.y - r) ? 'hit' : null;
  return dx < half + r && overlapsY(e.y - r, e.y + r) ? 'hit' : null;
}

export function shotHits(s: Shot, e: Enemy): boolean {
  if (!isShootable(e.kind)) return false;
  const r = RADIUS[e.kind] + SHOT.radius;
  return Math.abs(wrapDelta(s.x, e.x)) < r && s.prevY - r < e.y && s.y + r > e.y;
}
