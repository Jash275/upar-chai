import type { DeathCause } from '../sim/events';
import { STEP, ZONES } from '../sim/tuning';
import { World } from '../sim/world';
import { makeBot, type SkillName } from './bot';

export interface Trial {
  metres: number;
  seconds: number;
  zone: number;
  cause: DeathCause | 'alive';
  fireflies: number;
  /** Times hit by each enemy, for each zone. */
  hitsByZone: Partial<Record<DeathCause, number>>[];
}

/** One bot plays one seed until it dies, or reaches the limits. */
export function play(skill: SkillName, seed: number, maxMetres: number, maxSeconds: number, startMetres = 0): Trial {
  const w = new World(seed, { startMetres });
  const bot = makeBot(skill, seed);
  const hitsByZone: Trial['hitsByZone'] = ZONES.map(() => ({}));
  while (!w.over && w.height < maxMetres && w.time < maxSeconds) {
    w.step(bot(w));
    for (const e of w.events) if (e.type === 'hit') hitsByZone[w.zone][e.enemy] = (hitsByZone[w.zone][e.enemy] ?? 0) + 1;
    w.events.length = 0;
  }
  return { metres: w.height, seconds: Math.round(w.time / STEP) * STEP, zone: w.zone, cause: w.over ?? 'alive', fireflies: w.fireflyCount, hitsByZone };
}
