import { wave, wrapDelta } from './geometry';
import { PLATFORM, PLAYER, STEP } from './tuning';
import type { Player } from './player';

export type PlatformKind = 'counter' | 'chajja' | 'dori' | 'patra' | 'trolley' | 'lift' | 'cloud';

export interface Platform {
  id: number;
  kind: PlatformKind;
  /** Centre and top. */
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  w: number;
  /** Middle of its travel, how far it goes each way, and where it is in its cycle. */
  homeX: number;
  homeY: number;
  reach: number;
  reachY: number;
  phase: number;
  cooker: boolean;
  /** On the guaranteed route. */
  main: boolean;
  broken: boolean;
  vy: number;
  /** Seconds since it broke. */
  gone: number;
}

/** Holds one bounce only. */
export const isFragile = (kind: PlatformKind): boolean => kind === 'patra' || kind === 'cloud';

export function stepPlatform(p: Platform): void {
  p.prevX = p.x;
  p.prevY = p.y;
  if (p.broken) {
    p.gone += STEP;
    if (p.kind === 'cloud') return;
    p.vy -= PLAYER.gravity * STEP;
    p.y += p.vy * STEP;
    return;
  }
  // wave() has slope 8 per period at its fastest, so these keep top speed near the tuned value.
  if (p.reach > 0) {
    p.phase += (PLATFORM.trolleySpeed / (8 * p.reach)) * STEP;
    p.x = p.homeX + wave(p.phase) * p.reach;
  } else if (p.reachY > 0) {
    p.phase += (PLATFORM.liftSpeed / (8 * p.reachY)) * STEP;
    p.y = p.homeY + wave(p.phase) * p.reachY;
  }
}

/** Swept one-way landing: the feet crossed the top between the previous step and this one. */
export function landsOn(player: Player, p: Platform): boolean {
  return (
    !p.broken &&
    player.vy <= 0 &&
    player.prevY >= p.prevY &&
    player.y <= p.y &&
    Math.abs(wrapDelta(player.x, p.x)) < p.w / 2 + PLAYER.hitW / 2 + PLAYER.landForgive
  );
}
