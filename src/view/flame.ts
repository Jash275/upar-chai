import type { LookId } from '../names';

/** Glim as plain shapes, so the canvas, the menus and the share card all draw the same flame. */
export interface Shape {
  color: string;
  alpha?: number;
  /** x, y pairs, y down, feet at 0, 0. */
  points: number[];
  /** A line of this width instead of a filled shape. */
  line?: number;
}

export type Face = 'rise' | 'fall' | 'scared' | 'hit' | 'joy' | 'sleep';
export interface FlamePose {
  look: LookId;
  face: Face;
  time: number;
  /** How far the tip trails behind sideways, in px. */
  lag: number;
  /** -1 squashed to 1 stretched. */
  stretch: number;
  /** Where the eyes look, -1 to 1. */
  gaze: number;
}

interface Style {
  outer: string;
  mid: string;
  core: string;
  /** Radius of the body, height of the tip, and where the body starts above the feet. */
  r: number;
  h: number;
  base: number;
  /** Smaller tongues: x and height as shares of the body. */
  licks: [x: number, h: number, size: number][];
  /** How strongly the tip curls to one side. */
  curl: number;
  face: number;
}

const STYLES: Record<LookId, Style> = {
  ember: { outer: '#FF7429', mid: '#FFBE3B', core: '#FFF4CB', r: 26, h: 76, base: 0, licks: [[-0.5, 0.72, 0.56]], curl: 5, face: -23 },
  blue: { outer: '#3D7BFF', mid: '#7FD4FF', core: '#F1FBFF', r: 23, h: 84, base: 0, licks: [[-0.62, 0.66, 0.5], [0.62, 0.66, 0.5]], curl: 0, face: -21 },
  copper: { outer: '#17A67A', mid: '#7BE8A6', core: '#F2FFE6', r: 28, h: 68, base: 0, licks: [[0.45, 0.62, 0.6]], curl: 20, face: -24 },
  match: { outer: '#FF7429', mid: '#FFBE3B', core: '#FFF4CB', r: 21, h: 60, base: 20, licks: [[0.5, 0.7, 0.5]], curl: 4, face: -39 },
  candle: { outer: '#FF8A2E', mid: '#FFD257', core: '#FFF4CB', r: 12, h: 38, base: 44, licks: [], curl: 3, face: -24 },
  sparkler: { outer: '#FFD257', mid: '#FFF1B0', core: '#FFFFFF', r: 20, h: 46, base: 18, licks: [], curl: 0, face: -38 },
};
const DARK = '#3B1430';

const oval = (x: number, y: number, rx: number, ry = rx, n = 16): number[] =>
  Array.from({ length: n }, (_, i) => (i / n) * Math.PI * 2).flatMap((a) => [x + Math.cos(a) * rx, y + Math.sin(a) * ry]);
const arc = (x: number, y: number, r: number, from: number, to: number, squash = 1): number[] =>
  Array.from({ length: 9 }, (_, i) => from + ((to - from) * i) / 8).flatMap((a) => [x + Math.cos(a) * r, y + Math.sin(a) * r * squash]);

/** A teardrop: a round body that runs up into a tip, which bends and trails. */
function tongue(x: number, y: number, r: number, h: number, bend: number, curl: number, time: number): number[] {
  const n = 15;
  const round = r / h;
  const [right, left]: number[][] = [[], []];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const u = Math.max(0, (t - round) / (1 - round));
    const half = t <= round ? r * Math.sqrt(1 - ((round - t) / round) ** 2) : r * Math.cos((u * Math.PI) / 2) ** 1.35;
    const mid = x + bend * u ** 1.6 + curl * u * u + Math.sin(time * 8 - u * 3.6) * 2.6 * u;
    right.push(mid + half, y - h * t);
    left.unshift(mid - half, y - h * t);
  }
  return [...right, ...left];
}

function face(kind: Face, y: number, s: number, gaze: number): Shape[] {
  const [ex, ey] = [8.5 * s, y - 2 * s];
  const eyes = (rx: number, ry: number, dy = 0): Shape[] =>
    [-1, 1].flatMap((side) => [
      { color: DARK, points: oval(side * ex + gaze * 2.5, ey + dy, rx * s, ry * s) },
      { color: '#FFFFFF', points: oval(side * ex + gaze * 2.5 + 1.3 * s, ey + dy - 1.6 * s, 1.5 * s, 1.5 * s, 8) },
    ]);
  const line = (points: number[], width = 2.6): Shape => ({ color: DARK, points, line: width * s });
  const m = y + 6 * s;
  const mx = gaze * 2;
  switch (kind) {
    case 'rise':
      return [...eyes(3.7, 4.6, -1), line(arc(mx, m - 1, 4 * s, 0.35, Math.PI - 0.35))];
    case 'fall':
      return [...eyes(4, 4.6, 1), { color: DARK, points: oval(mx, m + 2 * s, 2.4 * s, 2.8 * s, 12) }];
    case 'scared':
      return [
        ...[-1, 1].flatMap((side): Shape[] => [
          { color: DARK, points: oval(side * ex, ey, 6 * s) }, { color: '#FFFFFF', points: oval(side * ex, ey, 4.6 * s) }, { color: DARK, points: oval(side * ex + gaze, ey + 1.6 * s, 2 * s, 2 * s, 10) },
        ]),
        line([-6, 2, -3, -1, 0, 2, 3, -1, 6, 2].map((v, i) => (i % 2 ? m + 3 * s + v * s * 0.8 : v * s))),
      ];
    case 'hit':
      return [
        ...[-1, 1].map((side) => line([side * (ex + 4 * s), ey - 4 * s, side * (ex - 3 * s), ey, side * (ex + 4 * s), ey + 4 * s], 2.8)),
        { color: DARK, points: oval(0, m + 3 * s, 3.4 * s, 2.6 * s, 12) },
      ];
    case 'joy':
      return [...[-1, 1].map((side) => line(arc(side * ex, ey + 2 * s, 4 * s, Math.PI + 0.2, Math.PI * 2 - 0.2), 2.8)), { color: DARK, points: [-6 * s, m, 6 * s, m, 4 * s, m + 5 * s, 0, m + 7 * s, -4 * s, m + 5 * s] }];
    case 'sleep':
      return [...[-1, 1].map((side) => line(arc(side * ex, ey, 3.8 * s, 0.25, Math.PI - 0.25), 2.6)), { color: DARK, points: oval(0, m + 1.5 * s, 1.8 * s, 1.8 * s, 10) }];
  }
}

/** Everything to draw, back to front. */
export function flameShapes({ look, face: mood, time, lag, stretch, gaze }: FlamePose): Shape[] {
  const s = STYLES[look];
  const breathe = Math.sin(time * 11) * 0.02 + Math.sin(time * 17.3) * 0.015;
  const h = s.h * (1 + stretch * 0.24 + breathe);
  const r = s.r * (1 - stretch * 0.12);
  const y = -s.base;
  const out: Shape[] = [];

  if (look === 'match' || look === 'sparkler') out.push({ color: '#8A5A35', points: [-3.5, y - 6, 3.5, y - 6, 3, 0, -3, 0] }, { color: '#D9A066', points: [-3.5, y - 6, 0.5, y - 6, 0.5, 0, -3, 0] });
  if (look === 'sparkler') {
    // Rays of uneven length that never stand still.
    const star = (inner: number, reach: number, spin: number) =>
      Array.from({ length: 24 }, (_, i) => {
        const a = (i / 24) * Math.PI * 2 + spin;
        const d = i % 2 ? inner : reach * (0.78 + 0.22 * Math.sin(time * 13 + i * 2.4));
        return [Math.cos(a) * d + lag * 0.25 * (d / reach), y - r + Math.sin(a) * d];
      }).flat();
    out.push({ color: '#FF8A2E', points: star(17, 38, 0.13) }, { color: s.outer, points: star(17, 30, 0) });
  } else {
    for (const [lx, lh, size] of s.licks) out.push({ color: s.outer, points: tongue(lx * r, y - r * 0.3, r * size, h * lh, lag * 0.8 + lx * 6, lx * 5, time + lx * 2) });
    out.push({ color: s.outer, points: tongue(0, y, r, h, lag, s.curl, time) });
    out.push({ color: s.mid, points: tongue(0, y - 2, r * 0.76, h * 0.66, lag * 0.5, s.curl * 0.5, time + 0.4) });
  }
  if (look === 'candle') {
    out.push({ color: DARK, points: [-1.2, -40, 1.2, -40, 1.2, -50, -1.2, -50] });
    out.push({ color: '#E9C98F', points: [-17, -42, 17, -42, 17, -3, 12, 0, -12, 0, -17, -3] });
    out.push({ color: '#FFF1CF', points: [-17, -42, -14, -45, 14, -45, 17, -42, 17, -30, 14, -26, 11, -30, 11, -34, 8, -34, 8, -4, -17, -4, -17, -18, -17, -42] });
  } else out.push({ color: s.core, points: oval(0, s.face, r * 0.66, r * 0.63, 20) });
  out.push(...face(mood, s.face, look === 'candle' ? 0.84 : r / 25, gaze));
  return out;
}

/** The same flame for the menus. */
export function flameSvg(look: LookId, mood: Face = 'rise', stretch = 0): string {
  const shapes = flameShapes({ look, face: mood, time: 0.4, lag: 0, stretch, gaze: 0 }).map(({ color, points, line }) => {
    const at = points.map((v) => v.toFixed(1)).join(' ');
    return line ? `<polyline points="${at}" fill="none" stroke="${color}" stroke-width="${line.toFixed(1)}" stroke-linecap="round" stroke-linejoin="round"/>` : `<polygon points="${at}" fill="${color}"/>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="-50 -94 100 100" style="stroke:none" aria-hidden="true">${shapes.join('')}</svg>`;
}
