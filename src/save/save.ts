import type { SimEvent } from '../sim/events';
import type { World } from '../sim/world';

const KEY = 'upar-chai';

/** shortcut: three fixed goals so the run-over card is real; Phase 6 adds the rotating list. */
export const GOALS = [
  { id: 'makkhi', text: '10 makkhi par kudo', target: 10 },
  { id: 'biscuit', text: '60 biscuit jama karo', target: 60 },
  { id: 'rooftops', text: 'Rooftops tak pahuncho', target: 800 },
] as const;
export type GoalId = (typeof GOALS)[number]['id'];

export interface Save {
  version: 1;
  best: number;
  biscuits: number;
  goals: Record<GoalId, number>;
}

export const emptySave = (): Save => ({ version: 1, best: 0, biscuits: 0, goals: { makkhi: 0, biscuit: 0, rooftops: 0 } });

const count = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

/** Anything unexpected in storage becomes a clean value instead of a crash. */
export function parseSave(text: string | null): Save {
  const save = emptySave();
  try {
    const raw = JSON.parse(text ?? 'null');
    if (raw?.version !== 1) return save;
    save.best = count(raw.best);
    save.biscuits = count(raw.biscuits);
    for (const { id } of GOALS) save.goals[id] = count(raw.goals?.[id]);
  } catch {
    // Corrupted: start clean.
  }
  return save;
}

export function loadSave(): Save {
  try {
    return parseSave(localStorage.getItem(KEY));
  } catch {
    return emptySave(); // storage blocked
  }
}

export function storeSave(save: Save): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    // Storage blocked or full: the game still plays, it just forgets.
  }
}

/** Goal progress made during a run. */
export function countGoal(save: Save, e: SimEvent): void {
  if (e.type === 'stomped' && e.enemy === 'makkhi') save.goals.makkhi++;
  if (e.type === 'biscuit') save.goals.biscuit++;
}

/** Fold a finished run into the save. Returns true for a new best. */
export function finishRun(save: Save, world: World): boolean {
  const record = world.height > save.best;
  save.best = Math.max(save.best, world.height);
  save.biscuits += world.biscuitCount;
  save.goals.rooftops = Math.max(save.goals.rooftops, world.height);
  return record;
}
