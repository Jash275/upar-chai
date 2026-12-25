import { wrapDelta } from './geometry';
import { BISCUIT, PLAYER } from './tuning';
import type { Player } from './player';

export interface Biscuit {
  id: number;
  x: number;
  y: number;
}

export function collects(p: Player, b: Biscuit): boolean {
  return (
    Math.abs(wrapDelta(p.x, b.x)) < PLAYER.hitW / 2 + BISCUIT.radius &&
    Math.abs(p.y + PLAYER.hitH / 2 - b.y) < PLAYER.hitH / 2 + BISCUIT.radius
  );
}
