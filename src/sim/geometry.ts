import { FIELD_W } from './tuning';

export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Shortest signed distance from a to b on a field that wraps at its edges. */
export function wrapDelta(a: number, b: number): number {
  let d = (b - a) % FIELD_W;
  if (d > FIELD_W / 2) d -= FIELD_W;
  if (d < -FIELD_W / 2) d += FIELD_W;
  return d;
}

export const wrapX = (x: number): number => ((x % FIELD_W) + FIELD_W) % FIELD_W;

/** Sine-like wave from parabolas, period 1. Math.sin may differ between browsers, this cannot. */
export function wave(t: number): number {
  const p = t - Math.floor(t);
  return p < 0.5 ? 16 * p * (0.5 - p) : -16 * (p - 0.5) * (1 - p);
}
