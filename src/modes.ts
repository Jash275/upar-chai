export type Mode = 'endless' | 'daily' | 'challenge';

export interface Challenge {
  seed: number;
  /** Height to beat, in metres. */
  beat: number;
}

const MAX_SEED = 2 ** 32 - 1;
const MAX_BEAT = 99999;
const IST = 5.5 * 3600 * 1000;

/** The date in India, so everyone gets the new tower at the same moment. */
export const dayInIndia = (now: number): string => new Date(now + IST).toISOString().slice(0, 10);
const DAY = 24 * 3600_000;
/** Milliseconds until the next tower. */
export const untilNextDay = (now: number): number => DAY - ((now + IST) % DAY);

export const dailySeed = (day: string): number => Number(day.replaceAll('-', ''));

/** Reads ?seed=...&beat=... from a shared link. Anything that is not a plain number is ignored. */
export function readChallenge(query: string): Challenge | null {
  const params = new URLSearchParams(query);
  const [seed, beat] = ['seed', 'beat'].map((k) => params.get(k) ?? '');
  if (!/^\d{1,10}$/.test(seed) || !/^\d{1,10}$/.test(beat)) return null;
  return { seed: Math.min(Number(seed), MAX_SEED), beat: Math.min(Math.max(Number(beat), 1), MAX_BEAT) };
}

export const challengeLink = (page: string, { seed, beat }: Challenge): string => `${page.split(/[?#]/)[0]}?seed=${seed}&beat=${beat}`;
