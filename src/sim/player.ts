import { clamp, wrapX } from './geometry';
import { FIELD_W, PLAYER, STEP } from './tuning';

export interface Player {
  /** x is the centre, y is the feet. */
  x: number;
  y: number;
  vx: number;
  vy: number;
  prevX: number;
  prevY: number;
  chai: number;
  safe: number;
  cooldown: number;
}

export const makePlayer = (y: number): Player => ({
  x: FIELD_W / 2, y, vx: 0, vy: 0, prevX: FIELD_W / 2, prevY: y, chai: PLAYER.maxChai, safe: 0, cooldown: 0,
});

/** One fixed step of steering and gravity, without wrapping. Also used to measure reach. */
export function movePlayer(p: Player, move: number): void {
  p.prevX = p.x;
  p.prevY = p.y;
  const target = clamp(move, -1, 1) * PLAYER.maxVx;
  const speedingUp = target !== 0 && (Math.sign(target) !== Math.sign(p.vx) || Math.abs(target) > Math.abs(p.vx));
  const rate = (speedingUp ? PLAYER.accel : PLAYER.drag) * STEP;
  p.vx += clamp(target - p.vx, -rate, rate);
  p.x += p.vx * STEP;
  const vy = Math.max(p.vy - PLAYER.gravity * STEP, -PLAYER.maxFall);
  p.y += ((p.vy + vy) / 2) * STEP; // trapezoid: the peak matches v^2 / 2g exactly
  p.vy = vy;
}

/** Keep x on the field. prevX moves too, so interpolation never streaks across the screen. */
export function wrapPlayer(p: Player): void {
  const x = wrapX(p.x);
  p.prevX += x - p.x;
  p.x = x;
}
