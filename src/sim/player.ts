import { clamp, wrapX } from './geometry';
import { CHHATRI, FIELD_W, PLAYER, ROCKET, STEP } from './tuning';

export interface Player {
  /** x is the centre, y is the feet. */
  x: number;
  y: number;
  vx: number;
  vy: number;
  prevX: number;
  prevY: number;
  chai: number;
  /** Seconds left of each effect. */
  safe: number;
  cooldown: number;
  chhatri: number;
  rocket: number;
  adrak: number;
  saucer: boolean;
}

export const makePlayer = (y: number): Player => ({
  x: FIELD_W / 2, y, vx: 0, vy: 0, prevX: FIELD_W / 2, prevY: y, chai: PLAYER.maxChai,
  safe: 0, cooldown: 0, chhatri: 0, rocket: 0, adrak: 0, saucer: false,
});

/** One fixed step of steering and gravity, without wrapping. Also used to measure reach. */
export function movePlayer(p: Player, move: number, wind = 0): void {
  p.prevX = p.x;
  p.prevY = p.y;
  const target = clamp(move, -1, 1) * PLAYER.maxVx;
  const speedingUp = target !== 0 && (Math.sign(target) !== Math.sign(p.vx) || Math.abs(target) > Math.abs(p.vx));
  const rate = (speedingUp ? PLAYER.accel : PLAYER.drag) * STEP;
  p.vx += clamp(target - p.vx, -rate, rate);
  p.x += (p.vx + wind) * STEP;
  if (p.rocket > 0) {
    p.vy = ROCKET.speed;
    p.y += p.vy * STEP;
    return;
  }
  const floating = p.chhatri > 0;
  const gravity = PLAYER.gravity * (floating ? CHHATRI.gravity : 1);
  const vy = Math.max(p.vy - gravity * STEP, -(floating ? CHHATRI.maxFall : PLAYER.maxFall));
  p.y += ((p.vy + vy) / 2) * STEP; // trapezoid: the peak matches v^2 / 2g exactly
  p.vy = vy;
}

/** Keep x on the field. prevX moves too, so interpolation never streaks. True when it wrapped. */
export function wrapPlayer(p: Player): boolean {
  const x = wrapX(p.x);
  if (x === p.x) return false;
  p.prevX += x - p.x;
  p.x = x;
  return true;
}
