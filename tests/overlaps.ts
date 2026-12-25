import { boxAt, COIN_SIZE, cookerBox, enemyBox, overlap, PICKUP_SIZE, platformBox, type Box } from '../src/sim/footprint';
import type { Level } from '../src/sim/generator';
import { KABOOTAR, PICKUP } from '../src/sim/tuning';

interface Item {
  what: string;
  box: Box;
  /** The platform it stands on, or is. */
  on?: number;
}

/** Everything drawn in a level, with the platform it belongs to. */
function items({ platforms, enemies, pickups, biscuits }: Level): Item[] {
  const under = (x: number, y: number) => platforms.find((p) => Math.abs(p.homeY - y) < 0.01 && Math.abs(p.homeX - x) <= p.w / 2)?.id;
  return [
    ...platforms.map((p) => ({ what: p.kind, box: platformBox(p), on: p.id })),
    ...platforms.filter((p) => p.cooker).map((p) => ({ what: 'cooker', box: cookerBox(p), on: p.id })),
    ...enemies.map((e) => ({ what: e.kind, box: enemyBox(e), on: e.kind === 'kabootar' ? under(e.homeX, e.homeY - KABOOTAR.radius) : undefined })),
    ...pickups.map((k) => ({ what: 'pickup', box: boxAt(PICKUP_SIZE, k.x, k.y), on: under(k.x, k.y - PICKUP.hover) })),
    ...biscuits.map((b) => ({ what: 'coin', box: boxAt(COIN_SIZE, b.x, b.y) })),
  ].sort((a, b) => a.box.b - b.box.b);
}

/** Every pair that shares a spot, except a thing and the platform it stands on. */
export function overlaps(level: Level, spare = 0): string[] {
  const all = items(level);
  const found: string[] = [];
  all.forEach((a, i) => {
    for (let j = i + 1; j < all.length && all[j].box.b < a.box.t + spare; j++) {
      const b = all[j];
      const own = a.on !== undefined && a.on === b.on;
      if (!own && overlap(a.box, b.box, spare)) found.push(`${[a.what, b.what].sort().join(' + ')} at ${Math.round(b.box.b / 10)} m`);
    }
  });
  return found;
}
