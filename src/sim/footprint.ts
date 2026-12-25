import type { Enemy, EnemyKind } from './enemies';
import type { Platform, PlatformKind } from './platforms';
import { FIELD_W, BAT, MOTH, WISP } from './tuning';

/** A rectangle in the world, y up. */
export interface Box {
  l: number;
  r: number;
  b: number;
  t: number;
}

/** Drawn size around the point an object is placed by, in px, idle bobbing included. */
export interface Size {
  half: number;
  up: number;
  down: number;
}

/** Platforms are placed by the middle of their top. half is what sticks out past their width. */
export const PLATFORM_SIZE: Record<PlatformKind, Size> = {
  hearth: { half: 60, up: 80, down: 360 },
  // Down to the end of the lantern that hangs below.
  ledge: { half: 0, up: 1, down: 44 },
  banner: { half: 10, up: 8, down: 44 },
  cracked: { half: 0, up: 3, down: 44 },
  cart: { half: 3, up: 1, down: 44 }, // with its rail
  lift: { half: 0, up: 22, down: 44 }, // with its chains
  smoke: { half: 8, up: 10, down: 34 },
};
/** Stands on a platform. */
export const BELLOWS_SIZE: Size = { half: 37, up: 60, down: 0 };

export const ENEMY_SIZE: Record<EnemyKind, Size> = {
  moth: { half: 37, up: 34, down: 28 },
  toad: { half: 35, up: 41, down: 18 },
  bat: { half: 40, up: 37, down: 29 },
  wisp: { half: 33, up: 33, down: 133 },
  pipe: { half: 67, up: 23, down: 27 },
  raincloud: { half: 61, up: 52, down: 16 },
};
/** One size for every pickup, so what a spot offers never changes what fits around it. */
export const PICKUP_SIZE: Size = { half: 32, up: 46, down: 32 };
export const COIN_SIZE: Size = { half: 20, up: 19, down: 19 };

export const boxAt = (s: Size, x: number, y: number): Box => ({ l: x - s.half, r: x + s.half, b: y - s.down, t: y + s.up });

/** The whole area a platform covers on its travel. */
export function platformBox(p: Platform): Box {
  const s = PLATFORM_SIZE[p.kind];
  const half = p.w / 2 + p.reach + s.half;
  return { l: p.homeX - half, r: p.homeX + half, b: p.homeY - p.reachY - s.down, t: p.homeY + p.reachY + s.up };
}

export const bellowsBox = (p: Platform): Box => boxAt(BELLOWS_SIZE, p.homeX, p.homeY);

/** The whole idle path of an enemy. The bat and the raincloud leave theirs only to attack. */
export function enemyBox(e: Enemy): Box {
  const box = boxAt(ENEMY_SIZE[e.kind], e.homeX, e.homeY);
  const dx = e.kind === 'moth' ? MOTH.loopX : e.kind === 'wisp' ? WISP.drift : 0;
  const dy = e.kind === 'moth' ? MOTH.loopY : 0;
  if (e.kind === 'bat') return { ...box, l: e.homeX === BAT.edge ? 0 : box.l, r: e.homeX === BAT.edge ? box.r : FIELD_W }; // its perch reaches the wall
  return { l: box.l - dx, r: box.r + dx, b: box.b - dy, t: box.t + dy };
}

export const overlap = (a: Box, b: Box, spare = 0): boolean => a.l < b.r + spare && b.l < a.r + spare && a.b < b.t + spare && b.b < a.t + spare;
