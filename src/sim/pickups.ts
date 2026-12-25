import { wrapDelta } from './geometry';
import { FIREFLY, PICKUP, PLAYER } from './tuning';
import type { Player } from './player';

export type PickupKind = 'skylantern' | 'firework' | 'shield' | 'triple' | 'oil';

export interface Firefly {
  id: number;
  x: number;
  y: number;
}

export interface Pickup extends Firefly {
  kind: PickupKind;
}

/** Swept: a firework moves 12 px per step, but this also covers any faster move later. */
export function collects(p: Player, item: Firefly | Pickup): boolean {
  const r = 'kind' in item ? PICKUP.radius : FIREFLY.radius;
  const low = Math.min(p.y, p.prevY);
  const high = Math.max(p.y, p.prevY) + PLAYER.hitH;
  return Math.abs(wrapDelta(p.x, item.x)) < PLAYER.hitW / 2 + r && item.y > low - r && item.y < high + r;
}
