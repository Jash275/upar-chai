import type { SimEvent } from '../sim/events';
import type { World } from '../sim/world';

type Kind = 'moth' | 'toad' | 'shoot' | 'firefly' | 'reach' | 'streak' | 'bellows' | 'pickup' | 'total';

/** In order. After the last one the list starts again with bigger targets. */
const LIST: [Kind, number][] = [
  ['moth', 5], ['firefly', 40], ['reach', 300],
  ['bellows', 5], ['streak', 8], ['shoot', 12],
  ['toad', 6], ['reach', 800], ['pickup', 5],
  ['firefly', 200], ['streak', 15], ['total', 6000],
  ['moth', 25], ['reach', 1500], ['bellows', 25],
  ['shoot', 50], ['toad', 25], ['pickup', 20],
];
const REWARD = 25;

const TEXT: Record<Kind, (n: number) => string> = {
  moth: (n) => `Jump on ${n} moths`,
  toad: (n) => `Jump on ${n} toads`,
  shoot: (n) => `Shoot ${n} enemies`,
  firefly: (n) => `Catch ${n} fireflies`,
  reach: (n) => `Reach ${n} m in one climb`,
  streak: (n) => `Climb ${n} platforms in a row`,
  bellows: (n) => `Use the bellows ${n} times`,
  pickup: (n) => `Catch ${n} power-ups`,
  total: (n) => `Climb ${n} m in total`,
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
  if (e.type === 'stomped' && (e.enemy === 'moth' || e.enemy === 'toad')) add(goals, e.enemy, 1);
  else if (e.type === 'shotDown') add(goals, 'shoot', 1);
  else if (e.type === 'firefly') add(goals, 'firefly', 1);
  else if (e.type === 'pickup') add(goals, 'pickup', 1);
  else if (e.type === 'landed') {
    if (e.bellows) add(goals, 'bellows', 1);
    add(goals, 'streak', w.streak, 'max');
  }
}

export function countHeight(goals: Progress[], metres: number): void {
  add(goals, 'reach', metres, 'max');
  add(goals, 'total', metres);
}

/** Swaps finished goals for the next ones. Returns the fireflies they paid. */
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
