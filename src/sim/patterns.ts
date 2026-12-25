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
  bellows?: boolean;
  /** Moves opposite to the platform before it. */
  cross?: boolean;
  foe?: EnemyKind;
  /** The first meeting with that enemy, which is never dropped. */
  meet?: boolean;
  /** line: fireflies to the next platform. risk: a side platform worth a detour. pickup: a power-up. */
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
  { name: 'crumbling stairs', needs: ['cracked'], heat: 2, steps: [{ kind: 'cracked', swing: 'mid', treat: 'line' }, { kind: 'ledge', gap: 'low' }, { kind: 'cracked', swing: 'mid', treat: 'line' }, { kind: 'ledge' }] },
  { name: 'moth gate', needs: ['moth'], heat: 2, steps: [{ kind: 'ledge', swing: 'near', foe: 'moth' }, { swing: 'near', gap: 'mid', foe: 'moth', treat: 'line' }] },
  { name: 'bellows jump', needs: ['bellows'], heat: 1, steps: [{ kind: 'ledge', bellows: true, swing: 'near', treat: 'line' }, {}, {}] },
  { name: 'flag day', needs: ['banner'], heat: 1, steps: [{ kind: 'banner', swing: 'mid' }, { kind: 'banner', swing: 'mid', treat: 'line' }, { kind: 'banner', swing: 'near', foe: 'moth' }] },
  { name: 'toad ledge', needs: ['toad'], heat: 2, steps: [{ kind: 'ledge', swing: 'near', foe: 'toad', treat: 'line' }, { swing: 'near', foe: 'moth' }, {}] },
  { name: 'two carts crossing', needs: ['cart'], heat: 2, steps: [{ kind: 'cart', swing: 'near' }, { kind: 'cart', swing: 'near', cross: true, treat: 'line' }, { kind: 'ledge' }] },
  { name: 'bellows over pipes', needs: ['pipe', 'bellows'], heat: 3, steps: [{ kind: 'ledge', bellows: true, swing: 'near', calm: true }, { gap: 'high', foe: 'pipe', swing: 'near' }, { gap: 'mid', foe: 'pipe', swing: 'near', treat: 'line' }] },
  { name: 'bat lane', needs: ['bat'], heat: 3, steps: [{ kind: 'ledge', swing: 'near', foe: 'bat' }, { kind: 'ledge', gap: 'low' }, { treat: 'risk' }] },
  { name: 'drip rhythm', needs: ['pipe'], heat: 2, steps: [{ kind: 'ledge', swing: 'near', foe: 'pipe' }, { swing: 'mid', foe: 'pipe' }] },
  { name: 'lift shaft', needs: ['lift'], heat: 2, steps: [{ kind: 'lift', swing: 'near', gap: 'low' }, { kind: 'ledge', swing: 'mid', treat: 'line' }, { kind: 'lift', gap: 'low' }] },
  { name: 'smoke hop', needs: ['smoke'], heat: 2, steps: [{ kind: 'smoke', swing: 'mid', treat: 'line' }, { kind: 'ledge', swing: 'near' }, { kind: 'smoke', swing: 'mid' }, { kind: 'ledge' }] },
  { name: 'rain front', needs: ['raincloud'], heat: 4, steps: [{ kind: 'ledge', gap: 'low', foe: 'raincloud', calm: true }, { kind: 'ledge', gap: 'mid', calm: true, treat: 'line' }, { swing: 'far', gap: 'low', calm: true }, { calm: true }] },
  { name: 'icy tails', needs: ['wisp'], heat: 3, steps: [{ kind: 'ledge', swing: 'near', foe: 'wisp' }, { swing: 'near', gap: 'mid', treat: 'line' }, { swing: 'near', foe: 'wisp' }] },
];

/** The end of a wave: wide, close platforms and something nice. */
export const REST: Pattern = {
  name: 'rest', needs: [], heat: 0,
  steps: [{ kind: 'ledge', gap: 'low', swing: 'near', wide: true, calm: true }, { kind: 'ledge', gap: 'low', swing: 'near', wide: true, calm: true, treat: 'pickup' }],
};

const PLATFORM_THINGS = ['cracked', 'banner', 'cart', 'lift', 'smoke'] as const;

/** Every new thing is first met alone, between two safe wide platforms. */
export function introduce(thing: Thing): Pattern {
  const safe: Step = { kind: 'ledge', gap: 'low', swing: 'near', wide: true, calm: true };
  const platform = PLATFORM_THINGS.find((k) => k === thing);
  const middle: Step = platform
    ? { kind: platform, gap: 'low', swing: 'near', calm: true, treat: 'line' }
    : thing === 'bellows'
      ? { ...safe, bellows: true, treat: 'line' }
      : { ...safe, gap: 'mid', foe: thing as EnemyKind, meet: true };
  return { name: `meet ${thing}`, needs: [], heat: 1, steps: [safe, safe, middle, safe, safe] };
}

/** The first run teaches by building, in this order. */
export const LESSONS: Pattern = {
  name: 'lessons', needs: [], heat: 0,
  steps: [
    { kind: 'ledge', lesson: 'move', x: 1 },
    { kind: 'ledge', gap: 'low', x: 2 },
    { kind: 'ledge', gap: 'low', lesson: 'wrap', x: 3 },
    { kind: 'ledge', gap: 'mid', swing: 'near' },
    { kind: 'ledge', gap: 'mid', swing: 'near', bellows: true, lesson: 'bellows' },
    { kind: 'ledge', gap: 'high', swing: 'near' },
    { kind: 'ledge', gap: 'high', swing: 'near' },
    { kind: 'ledge', gap: 'high', swing: 'near' },
    { kind: 'ledge', gap: 'high', swing: 'near', wide: true, lesson: 'shoot' },
    { kind: 'ledge', gap: 'mid', swing: 'near' },
    { kind: 'ledge', gap: 'mid', swing: 'near', wide: true },
    { kind: 'ledge', gap: 'mid', swing: 'near', wide: true, lesson: 'stomp' },
    { kind: 'ledge', gap: 'low', swing: 'mid', treat: 'line' },
  ].map((s) => ({ ...s, calm: true }) as Step),
};
