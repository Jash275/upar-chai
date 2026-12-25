import { FIELD_H, FIELD_W } from '../sim/tuning';

export interface Layout {
  /** CSS px per game unit. */
  scale: number;
  /** Visible size in game units. */
  w: number;
  h: number;
  /** Width of the tower wall on each side of the playfield, in units. */
  side: number;
}

/** The playfield always fits. Spare height shows more of the climb, spare width shows more tower. */
export function layoutFor(cssW: number, cssH: number): Layout {
  const scale = Math.min(cssW / FIELD_W, cssH / FIELD_H);
  const w = cssW / scale;
  return { scale, w, h: cssH / scale, side: (w - FIELD_W) / 2 };
}
