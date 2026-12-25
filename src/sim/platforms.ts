import { wave, wrapDelta } from './geometry';
import { PLATFORM, PLAYER, STEP } from './tuning';
import type { Player } from './player';

export type PlatformKind = 'counter' | 'chajja' | 'patra' | 'trolley';

export interface Platform {
  id: number;
  kind: PlatformKind;
  /** Centre and top. */
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  w: number;
  /** Trolley: centre and half length of its rail, and where it is in its cycle. */
  homeX: number;
  reach: number;
  phase: number;
  /** On the guaranteed route. */
  main: boolean;
  broken: boolean;
  vy: number;
}

export function stepPlatform(p: Platform): void {
  p.prevX = p.x;
  p.prevY = p.y;
  if (p.broken) {
    p.vy -= PLAYER.gravity * STEP;
    p.y += p.vy * STEP;
  } else if (p.kind === 'trolley') {
    // wave() has slope 8 per period at its fastest, so this keeps top speed near trolleySpeed.
    p.phase += (PLATFORM.trolleySpeed / (8 * p.reach)) * STEP;
    p.x = p.homeX + wave(p.phase) * p.reach;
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
