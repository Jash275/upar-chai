// Every gameplay number lives here. Units: px, seconds. y grows upward, 0 is the start line.

export const STEP = 1 / 120;
export const FIELD_W = 540;
export const FIELD_H = 960;
export const PX_PER_M = 10;

export const PLAYER = {
  gravity: 2000,
  bounce: 960,
  maxVx: 460,
  accel: 3200,
  drag: 2600,
  maxFall: 1100,
  hitW: 34,
  hitH: 54,
  /** Extra landing width on each side, same idea as coyote time. */
  landForgive: 6,
  maxChai: 3,
  hitKnock: 520,
  safeTime: 1.2,
};

export const SHOT = { cooldown: 0.22, speed: 1150, radius: 7, cullAbove: 1300 };

export const CAMERA = {
  /** The player never rises above this height on screen (from the bottom). */
  anchor: 400,
  /** How far below the start line the first view reaches. */
  startBelow: 260,
  /** Feet this far below the screen bottom end the run. */
  deathBelow: 64,
};

export const PLATFORM = {
  startW: 500,
  widthEasy: 96,
  widthHard: 64,
  thickness: 18,
  trolleySpeed: 80,
  trolleyReach: [50, 110] as const,
  /** Minimum clear space between any two platforms. */
  spaceX: 18,
  spaceY: 46,
  cullBelow: 120,
};

export const GEN = {
  /** Generate this far above the camera bottom, enough for the tallest phone. */
  ahead: 1700,
  /** The first gap is taller, to clear the kettle and jar on the counter. */
  gapFirst: [140, 170] as const,
  gapEasy: [70, 110] as const,
  gapHard: [130, 184] as const,
  /** Height in m where gaps and widths reach their hard values. */
  hardAt: 5000,
  /** Share of measured reach the main path may ask for. */
  reachShare: 0.7,
  peakShare: 0.8,
  extraEasy: 0.6,
  extraHard: 0.15,
  enemyFrom: 60,
  enemyEasy: 0.1,
  enemyHard: 0.28,
  biscuitChance: 0.3,
};

export const MAKKHI = { radius: 17, loopX: 26, loopY: 12, period: 1.6, clearance: 105 };

export const BISCUIT = { radius: 14, pickup: 30 };

export type ZoneId = 'gully' | 'chawl' | 'rooftops' | 'construction' | 'monsoon' | 'patang' | 'orbit';

/** Start heights in metres, plus how often each platform type is on the main path. */
export const ZONES: { id: ZoneId; from: number; patra: number; trolley: number }[] = [
  { id: 'gully', from: 0, patra: 0.12, trolley: 0 },
  { id: 'chawl', from: 300, patra: 0.18, trolley: 0 },
  { id: 'rooftops', from: 800, patra: 0.2, trolley: 0.25 },
  { id: 'construction', from: 1500, patra: 0.28, trolley: 0.25 },
  { id: 'monsoon', from: 2400, patra: 0.25, trolley: 0.25 },
  { id: 'patang', from: 3500, patra: 0.25, trolley: 0.3 },
  { id: 'orbit', from: 5000, patra: 0.3, trolley: 0.3 },
];

export function zoneIndexAt(metres: number): number {
  let i = ZONES.length - 1;
  while (i > 0 && metres < ZONES[i].from) i--;
  return i;
}
