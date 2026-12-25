// Every gameplay number lives here. Units: px, seconds. y grows upward, 0 is the start line.

export const STEP = 1 / 120;
export const FIELD_W = 540;
export const FIELD_H = 960;
export const PX_PER_M = 10;

export const PLAYER = {
  gravity: 2000,
  bounce: 960,
  cooker: 1500,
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
  widthHard: 68,
  /** Rest spots are this much wider. */
  restWidth: 1.35,
  thickness: 18,
  trolleySpeed: 80,
  trolleyReach: [50, 110] as const,
  liftSpeed: 55,
  liftReach: [26, 42] as const,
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
  hardAt: 6000,
  /** Above that only the number of enemies grows, up to this height. */
  endlessAt: 12000,
  /** Share of measured reach the main path may ask for. */
  reachShare: 0.7,
  peakShare: 0.8,
  /** Chance of a spare platform next to a step that does not ask for one. */
  extraEasy: 0.6,
  extraHard: 0.2,
  /** Chance that a plain step gets an enemy the player has already met. */
  foeEasy: 0.04,
  foeHard: 0.2,
  foeEndless: 0.4,
  biscuitChance: 0.22,
  /** Which enemy a plain step gets, among those already met. */
  foeWeights: { makkhi: 3, kabootar: 1.6, kauwa: 0.5, wire: 2, patang: 2.5 },
};

/** Words used by the patterns, as shares of the allowed gap range and of the allowed sideways reach. */
export const GAP = { low: [0, 0.35], mid: [0.2, 0.8], high: [0.65, 1] } as const;
export const SWING = { any: [0, 1], near: [0, 0.4], mid: [0.3, 0.8], far: [0.65, 1] } as const;

export const DIRECTOR = {
  /** Heat a wave may build up before a rest, early and late in the climb. */
  waveEasy: 5,
  waveHard: 10,
  /** How much likelier patterns are that use what is new in this zone. */
  freshWeight: 3,
};

export const MAKKHI = { radius: 17, loopX: 26, loopY: 12, period: 1.6, clearance: 105 };
export const KABOOTAR = { radius: 17 };
export const KAUWA = { radius: 18, edge: 38, sight: 360, warn: 0.6, speed: 320, dip: 70, above: 70 };
export const PATANG = { radius: 22, drift: 60, period: 5, string: 130, above: 125, clearance: 130 };
export const WIRE = { width: 116, height: 12, off: 1.3, warn: 0.35, on: 0.95, clearance: 125 };
export const STORM = { above: 460, length: 520, width: 30, drift: 45, wait: 2.6, warn: 0.8, zap: 0.22 };
export const WIND = { speed: 45, period: 9 };

export const BISCUIT = { radius: 14 };
export const STREAK: Record<number, number> = { 5: 3, 10: 6, 20: 12 };

export const PICKUP = {
  radius: 18,
  hover: 34,
  /** What a rest spot offers. Biscuits only is a real outcome too. */
  weights: { chhatri: 3, saucer: 3, adrak: 3, rocket: 1.6, none: 2 },
  /** Chance that a rest spot offers a kettle, by thirds of chai left. Never certain. */
  kettle: [0, 0.6, 0.35, 0.05],
};
export const CHHATRI = { time: 4, gravity: 0.42, maxFall: 220, boost: 1000 };
export const ROCKET = { time: 2.2, speed: 1500, exit: 850, safe: 0.6 };
export const ADRAK = { time: 8, spread: 210 };

/** Fixed positions for the first-run lessons. */
export const LESSON = { left: 150, edge: 70, farEdge: 470, flyAbove: 330, width: 110 };

export type ZoneId = 'gully' | 'chawl' | 'rooftops' | 'construction' | 'monsoon' | 'patang' | 'orbit';
/** Everything a zone can introduce. */
export type Thing =
  | 'patra' | 'cooker' | 'dori' | 'trolley' | 'lift' | 'cloud'
  | 'makkhi' | 'kabootar' | 'kauwa' | 'patang' | 'wire' | 'storm';

/** Start heights in metres, what is new, and the share of each platform on plain steps. */
export const ZONES: { id: ZoneId; from: number; adds: Thing[]; mix: Partial<Record<'dori' | 'patra' | 'trolley' | 'lift' | 'cloud', number>> }[] = [
  { id: 'gully', from: 0, adds: ['patra', 'makkhi', 'cooker'], mix: { patra: 0.12 } },
  { id: 'chawl', from: 300, adds: ['dori', 'kabootar'], mix: { dori: 0.35, patra: 0.12 } },
  { id: 'rooftops', from: 800, adds: ['trolley', 'kauwa', 'wire'], mix: { dori: 0.1, patra: 0.15, trolley: 0.25 } },
  { id: 'construction', from: 1500, adds: ['lift'], mix: { patra: 0.28, trolley: 0.12, lift: 0.22 } },
  { id: 'monsoon', from: 2400, adds: ['cloud', 'storm'], mix: { patra: 0.12, trolley: 0.12, cloud: 0.3 } },
  { id: 'patang', from: 3500, adds: ['patang'], mix: { dori: 0.12, trolley: 0.18, cloud: 0.28 } },
  { id: 'orbit', from: 5000, adds: [], mix: { patra: 0.14, trolley: 0.2, lift: 0.18, cloud: 0.2 } },
];

export function zoneIndexAt(metres: number): number {
  let i = ZONES.length - 1;
  while (i > 0 && metres < ZONES[i].from) i--;
  return i;
}
