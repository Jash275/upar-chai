import type { SimEvent } from '../sim/events';
import type { World } from '../sim/world';

type Kind = 'makkhi' | 'kabootar' | 'shoot' | 'biscuit' | 'reach' | 'streak' | 'cooker' | 'pickup' | 'total';

/** In order. After the last one the list starts again with bigger targets. */
const LIST: [Kind, number][] = [
  ['makkhi', 5], ['biscuit', 40], ['reach', 300],
  ['cooker', 5], ['streak', 8], ['shoot', 12],
  ['kabootar', 6], ['reach', 800], ['pickup', 5],
  ['biscuit', 200], ['streak', 15], ['total', 6000],
  ['makkhi', 25], ['reach', 1500], ['cooker', 25],
  ['shoot', 50], ['kabootar', 25], ['pickup', 20],
];
const REWARD = 25;

const TEXT: Record<Kind, (n: number) => string> = {
  makkhi: (n) => `${n} makkhi par kudo`,
  kabootar: (n) => `${n} kabootar par kudo`,
  shoot: (n) => `${n} dushman chai se girao`,
  biscuit: (n) => `${n} biscuit jama karo`,
  reach: (n) => `Ek baar mein ${n} m chadho`,
  streak: (n) => `${n} lagataar oopar chadho`,
  cooker: (n) => `${n} baar cooker se udo`,
  pickup: (n) => `${n} power-up uthao`,
  total: (n) => `Kul ${n} m chadho`,
};

/** An active goal: its place in the endless list, and how far along it is. */
export interface Progress {
  index: number;
  n: number;
}

export const firstGoals = (): Progress[] => [0, 1, 2].map((index) => ({ index, n: 0 }));

export function goalAt(index: number): { kind: Kind; target: number; text: string; reward: number } {
  const round = Math.floor(index / LIST.length);
  const [kind, base] = LIST[index % LIST.length];
  const target = base * (round + 1);
  return { kind, target, text: TEXT[kind](target), reward: REWARD * (round + 1) };
}

function add(goals: Progress[], kind: Kind, amount: number, mode: 'sum' | 'max' = 'sum'): void {
  for (const g of goals) {
    if (goalAt(g.index).kind === kind) g.n = mode === 'sum' ? g.n + amount : Math.max(g.n, amount);
  }
}

/** Goals grow over all runs, so a bad run is never wasted. */
export function countEvent(goals: Progress[], e: SimEvent, w: World): void {
  if (e.type === 'stomped' && (e.enemy === 'makkhi' || e.enemy === 'kabootar')) add(goals, e.enemy, 1);
  else if (e.type === 'shotDown') add(goals, 'shoot', 1);
  else if (e.type === 'biscuit') add(goals, 'biscuit', 1);
  else if (e.type === 'pickup') add(goals, 'pickup', 1);
  else if (e.type === 'landed') {
    if (e.cooker) add(goals, 'cooker', 1);
    add(goals, 'streak', w.streak, 'max');
  }
}

export function countHeight(goals: Progress[], metres: number): void {
  add(goals, 'reach', metres, 'max');
  add(goals, 'total', metres);
}

/** Swaps finished goals for the next ones. Returns the biscuits they paid. */
export function collect(goals: Progress[]): number {
  let paid = 0;
  for (const g of goals) {
    const { target, reward } = goalAt(g.index);
    if (g.n < target) continue;
    paid += reward;
    g.index = Math.max(...goals.map((o) => o.index)) + 1;
    g.n = 0;
  }
  return paid;
}
