import { GLASSES, type GlassId } from '../names';
import type { World } from '../sim/world';
import { collect, countHeight, firstGoals, type Progress } from './goals';

const KEY = 'upar-chai';

export type Control = 'touch' | 'tilt' | 'head';
export interface Settings {
  /** 0 to 1. */
  music: number;
  effects: number;
  muted: boolean;
  calm: boolean;
  shake: boolean;
  leftHanded: boolean;
  control: Control;
}

export interface Save {
  version: 1;
  best: number;
  /** Head control is harder, so it has its own best. */
  headBest: number;
  biscuits: number;
  glass: GlassId;
  owned: GlassId[];
  goals: Progress[];
  daily: { day: string; best: number; headBest: number };
  settings: Settings;
}

const prefersCalm = (): boolean => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export const emptySave = (): Save => ({
  version: 1, best: 0, headBest: 0, biscuits: 0, glass: 'cutting', owned: ['cutting'], goals: firstGoals(), daily: { day: '', best: 0, headBest: 0 },
  settings: { music: 0.7, effects: 0.9, muted: false, calm: prefersCalm(), shake: true, leftHanded: false, control: 'touch' },
});

const count = (v: unknown, most = 1e9): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.min(most, Math.floor(v)) : 0);
const isGlass = (v: unknown): v is GlassId => GLASSES.some((g) => g.id === v);

/** Anything unexpected in storage becomes a clean value instead of a crash. */
export function parseSave(text: string | null): Save {
  const save = emptySave();
  try {
    const raw = JSON.parse(text ?? 'null');
    if (raw?.version !== 1) return save;
    save.best = count(raw.best);
    save.headBest = count(raw.headBest);
    save.biscuits = count(raw.biscuits);
    if (Array.isArray(raw.owned)) save.owned = [...new Set<GlassId>(['cutting', ...raw.owned.filter(isGlass)])];
    if (save.owned.includes(raw.glass)) save.glass = raw.glass;
    if (Array.isArray(raw.goals) && raw.goals.length === 3) save.goals = raw.goals.map((g: Partial<Progress> | null) => ({ index: count(g?.index, 1e5), n: count(g?.n) }));
    if (typeof raw.daily?.day === 'string') save.daily = { day: raw.daily.day, best: count(raw.daily.best), headBest: count(raw.daily.headBest) };
    const { settings } = save;
    for (const k of ['music', 'effects'] as const) {
      const v = raw.settings?.[k];
      if (typeof v === 'number' && v >= 0 && v <= 1) settings[k] = v;
    }
    for (const k of ['muted', 'calm', 'shake', 'leftHanded'] as const) if (typeof raw.settings?.[k] === 'boolean') settings[k] = raw.settings[k];
    // Head control is picked anew each visit: a camera should never open by itself.
    if (raw.settings?.control === 'tilt') settings.control = 'tilt';
  } catch {
    // Corrupted: keep what was read so far.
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

/** What the run-over card needs to know. */
export interface Result {
  record: boolean;
  best: number;
  /** Goals as they stood at the end of the run, before finished ones were swapped. */
  goals: Progress[];
  reward: number;
}

/** Fold a finished run into the save. day is set for the daily run. */
export function finishRun(save: Save, world: World, { head = false, day = '' } = {}): Result {
  const key = head ? 'headBest' : 'best';
  const record = world.height > save[key];
  save[key] = Math.max(save[key], world.height);
  if (day) {
    if (save.daily.day !== day) save.daily = { day, best: 0, headBest: 0 };
    save.daily[key] = Math.max(save.daily[key], world.height);
  }
  countHeight(save.goals, world.height);
  const goals = save.goals.map((g) => ({ ...g }));
  const reward = collect(save.goals);
  save.biscuits += world.biscuitCount + reward;
  return { record, best: save[key], goals, reward };
}

/** Buys a glass if needed, and wears it. False when there are not enough biscuits. */
export function wearGlass(save: Save, id: GlassId): boolean {
  const { cost } = GLASSES.find((g) => g.id === id)!;
  if (!save.owned.includes(id)) {
    if (save.biscuits < cost) return false;
    save.biscuits -= cost;
    save.owned.push(id);
  }
  save.glass = id;
  return true;
}
