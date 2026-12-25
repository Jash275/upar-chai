import { wrapDelta } from './geometry';
import { BISCUIT, PICKUP, PLAYER } from './tuning';
import type { Player } from './player';

export type PickupKind = 'chhatri' | 'rocket' | 'saucer' | 'adrak' | 'kettle';

export interface Biscuit {
  id: number;
  x: number;
  y: number;
}

export interface Pickup extends Biscuit {
  kind: PickupKind;
}

/** Swept: a rocket moves 12 px per step, but this also covers any faster move later. */
export function collects(p: Player, item: Biscuit | Pickup): boolean {
  const r = 'kind' in item ? PICKUP.radius : BISCUIT.radius;
  const low = Math.min(p.y, p.prevY);
  const high = Math.max(p.y, p.prevY) + PLAYER.hitH;
  return Math.abs(wrapDelta(p.x, item.x)) < PLAYER.hitW / 2 + r && item.y > low - r && item.y < high + r;
}
