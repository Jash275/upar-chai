import { wave, wrapDelta } from './geometry';
import { MAKKHI, PLAYER, SHOT, STEP } from './tuning';
import type { Player } from './player';

export type EnemyKind = 'makkhi';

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
}

export interface Shot {
  id: number;
  x: number;
  y: number;
  prevY: number;
}

export function stepEnemy(e: Enemy): void {
  e.prevX = e.x;
  e.prevY = e.y;
  e.phase += STEP / MAKKHI.period;
  e.x = e.homeX + wave(e.phase) * MAKKHI.loopX;
  e.y = e.homeY + wave(e.phase * 2) * MAKKHI.loopY;
}

export function touches(p: Player, e: Enemy): 'stomp' | 'hit' | null {
  const r = MAKKHI.radius;
  if (Math.abs(wrapDelta(p.x, e.x)) >= PLAYER.hitW / 2 + r) return null;
  // Came down from above its middle: always a stomp, even when fast enough to skip past it.
  if (p.vy < 0 && p.prevY >= e.prevY && p.y <= e.y + r) return 'stomp';
  return p.y < e.y + r && p.y + PLAYER.hitH > e.y - r ? 'hit' : null;
}

export function shotHits(s: Shot, e: Enemy): boolean {
  const r = MAKKHI.radius + SHOT.radius;
  return Math.abs(wrapDelta(s.x, e.x)) < r && s.prevY - r < e.y && s.y + r > e.y;
}
