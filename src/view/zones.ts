import { clamp } from '../sim/geometry';
import { ZONES, zoneIndexAt, type ZoneId } from '../sim/tuning';

/** The air of each zone: colour at the top and bottom of the screen. Always darker than anything you can touch. */
export const AIR: Record<ZoneId, [top: number, bottom: number]> = {
  cellar: [0x1b1328, 0x2c1b29],
  library: [0x0d1f1d, 0x14302a],
  clockwork: [0x0a1a21, 0x113039],
  belfry: [0x191a33, 0x2a2438],
  storm: [0x15233a, 0x263c58],
  aurora: [0x0b1130, 0x182850],
  stars: [0x05060f, 0x0f1128],
};

const BLEND_METRES = 60;

/** Which two zones we are between, and how far across, 0 to 1. */
export function zoneBlend(metres: number): { from: number; to: number; t: number } {
  const to = zoneIndexAt(metres + BLEND_METRES / 2);
  const t = clamp((metres - ZONES[to].from) / BLEND_METRES + 0.5, 0, 1);
  return { from: Math.max(0, to - 1), to, t: to === 0 ? 1 : t };
}

export const mix = (a: number, b: number, t: number): number =>
  [16, 8, 0].reduce((sum, s) => sum | (Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t) << s), 0);
