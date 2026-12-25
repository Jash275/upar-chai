import { makePlayer, movePlayer } from './player';
import { PLAYER } from './tuning';

let table: number[] | undefined;

/** reach[h] = how far sideways a bounce from a standstill can land on something h px higher. */
function measure(): number[] {
  const p = makePlayer(0);
  p.x = 0;
  p.vy = PLAYER.bounce;
  const out: number[] = [];
  let peak = 0;
  while (p.vy > 0) {
    movePlayer(p, 1);
    peak = Math.max(peak, p.y);
  }
  let h = Math.floor(peak);
  while (h >= 0) {
    movePlayer(p, 1);
    for (; h >= 0 && p.y <= h; h--) out[h] = p.x;
  }
  return out;
}

export const peakHeight = (): number => (table ??= measure()).length - 1;

export function reachAt(gap: number): number {
  table ??= measure();
  return table[Math.ceil(Math.max(0, gap))] ?? 0;
}
