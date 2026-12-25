import type { EnemyKind } from './enemies';
import type { LessonId } from './events';
import type { PlatformKind } from './platforms';
import type { GAP, SWING, Thing } from './tuning';

/** One platform of the main path, and what hangs around it. */
export interface Step {
  /** Left out: picked from the mix of the zone. */
  kind?: PlatformKind;
  gap?: keyof typeof GAP;
  swing?: keyof typeof SWING;
  cooker?: boolean;
  /** Moves opposite to the platform before it. */
  cross?: boolean;
  foe?: EnemyKind;
  /** The first meeting with that enemy, which is never dropped. */
  meet?: boolean;
  /** line: biscuits to the next platform. risk: a side platform worth a detour. pickup: a power-up. */
  treat?: 'line' | 'risk' | 'pickup';
  /** No random enemy and no random extra platform here. */
  calm?: boolean;
  wide?: boolean;
  /** First run only: what this platform teaches, and a fixed place for it. */
  lesson?: LessonId;
  x?: number;
}

export interface Pattern {
  name: string;
  /** Only used once all of these have been introduced on their own. */
  needs: Thing[];
  /** How much it adds to the tension of the wave. */
  heat: number;
  steps: Step[];
}

/** Small hand-made ideas. The director strings them together. */
export const PATTERNS: Pattern[] = [
  { name: 'wander', needs: [], heat: 1, steps: [{}, { treat: 'line' }, {}] },
  { name: 'zigzag', needs: [], heat: 1, steps: [{ swing: 'far', treat: 'line' }, { swing: 'far', treat: 'line' }, { swing: 'far' }] },
  { name: 'long hop', needs: [], heat: 2, steps: [{ gap: 'high', swing: 'mid', calm: true }, { gap: 'high', swing: 'near', treat: 'risk' }] },
  { name: 'tin staircase', needs: ['patra'], heat: 2, steps: [{ kind: 'patra', swing: 'mid', treat: 'line' }, { kind: 'chajja', gap: 'low' }, { kind: 'patra', swing: 'mid', treat: 'line' }, { kind: 'chajja' }] },
  { name: 'fly gate', needs: ['makkhi'], heat: 2, steps: [{ kind: 'chajja', swing: 'near', foe: 'makkhi' }, { swing: 'near', gap: 'mid', foe: 'makkhi', treat: 'line' }] },
  { name: 'cooker jump', needs: ['cooker'], heat: 1, steps: [{ kind: 'chajja', cooker: true, swing: 'near', treat: 'line' }, {}, {}] },
  { name: 'washing day', needs: ['dori'], heat: 1, steps: [{ kind: 'dori', swing: 'mid' }, { kind: 'dori', swing: 'mid', treat: 'line' }, { kind: 'dori', swing: 'near', foe: 'makkhi' }] },
  { name: 'pigeon ledge', needs: ['kabootar'], heat: 2, steps: [{ kind: 'chajja', swing: 'near', foe: 'kabootar', treat: 'line' }, { swing: 'near', foe: 'makkhi' }, {}] },
  { name: 'two trolleys crossing', needs: ['trolley'], heat: 2, steps: [{ kind: 'trolley', swing: 'near' }, { kind: 'trolley', swing: 'near', cross: true, treat: 'line' }, { kind: 'chajja' }] },
  { name: 'cooker over wires', needs: ['wire', 'cooker'], heat: 3, steps: [{ kind: 'chajja', cooker: true, swing: 'near', calm: true }, { gap: 'high', foe: 'wire', swing: 'near' }, { gap: 'mid', foe: 'wire', swing: 'near', treat: 'line' }] },
  { name: 'crow lane', needs: ['kauwa'], heat: 3, steps: [{ kind: 'chajja', swing: 'near', foe: 'kauwa' }, { kind: 'chajja', gap: 'low' }, { treat: 'risk' }] },
  { name: 'live rhythm', needs: ['wire'], heat: 2, steps: [{ kind: 'chajja', swing: 'near', foe: 'wire' }, { swing: 'mid', foe: 'wire' }] },
  { name: 'lift shaft', needs: ['lift'], heat: 2, steps: [{ kind: 'lift', swing: 'near', gap: 'low' }, { kind: 'chajja', swing: 'mid', treat: 'line' }, { kind: 'lift', gap: 'low' }] },
  { name: 'cloud hop', needs: ['cloud'], heat: 2, steps: [{ kind: 'cloud', swing: 'mid', treat: 'line' }, { kind: 'chajja', swing: 'near' }, { kind: 'cloud', swing: 'mid' }, { kind: 'chajja' }] },
  { name: 'storm front', needs: ['storm'], heat: 4, steps: [{ kind: 'chajja', gap: 'low', foe: 'storm', calm: true }, { kind: 'chajja', gap: 'mid', calm: true, treat: 'line' }, { swing: 'far', gap: 'low', calm: true }, { calm: true }] },
  { name: 'kite strings', needs: ['patang'], heat: 3, steps: [{ kind: 'chajja', swing: 'near', foe: 'patang' }, { swing: 'near', gap: 'mid', treat: 'line' }, { swing: 'near', foe: 'patang' }] },
];

/** The end of a wave: wide, close platforms and something nice. */
export const REST: Pattern = {
  name: 'rest', needs: [], heat: 0,
  steps: [{ kind: 'chajja', gap: 'low', swing: 'near', wide: true, calm: true }, { kind: 'chajja', gap: 'low', swing: 'near', wide: true, calm: true, treat: 'pickup' }],
};

const PLATFORM_THINGS = ['patra', 'dori', 'trolley', 'lift', 'cloud'] as const;

/** Every new thing is first met alone, between two safe wide platforms. */
export function introduce(thing: Thing): Pattern {
  const safe: Step = { kind: 'chajja', gap: 'low', swing: 'near', wide: true, calm: true };
  const platform = PLATFORM_THINGS.find((k) => k === thing);
  const middle: Step = platform
    ? { kind: platform, gap: 'low', swing: 'near', calm: true, treat: 'line' }
    : thing === 'cooker'
      ? { ...safe, cooker: true, treat: 'line' }
      : { ...safe, gap: 'mid', foe: thing as EnemyKind, meet: true };
  return { name: `meet ${thing}`, needs: [], heat: 1, steps: [safe, safe, middle, safe, safe] };
}

/** The first run teaches by building, in this order. */
export const LESSONS: Pattern = {
  name: 'lessons', needs: [], heat: 0,
  steps: [
    { kind: 'chajja', lesson: 'move', x: 1 },
    { kind: 'chajja', gap: 'low', x: 2 },
    { kind: 'chajja', gap: 'low', lesson: 'wrap', x: 3 },
    { kind: 'chajja', gap: 'mid', swing: 'near' },
    { kind: 'chajja', gap: 'mid', swing: 'near', cooker: true, lesson: 'cooker' },
    { kind: 'chajja', gap: 'high', swing: 'near' },
    { kind: 'chajja', gap: 'high', swing: 'near' },
    { kind: 'chajja', gap: 'high', swing: 'near' },
    { kind: 'chajja', gap: 'high', swing: 'near', wide: true, lesson: 'shoot' },
    { kind: 'chajja', gap: 'mid', swing: 'near' },
    { kind: 'chajja', gap: 'mid', swing: 'near', wide: true },
    { kind: 'chajja', gap: 'mid', swing: 'near', wide: true, lesson: 'stomp' },
    { kind: 'chajja', gap: 'low', swing: 'mid', treat: 'line' },
  ].map((s) => ({ ...s, calm: true }) as Step),
};
