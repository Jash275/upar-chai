import { describe, expect, it } from 'vitest';
import { Director } from '../src/sim/director';
import { Generator, safeLanding, spaced, worstDistance, worstGap, type Level } from '../src/sim/generator';
import { PATTERNS } from '../src/sim/patterns';
import { isFragile } from '../src/sim/platforms';
import { peakHeight, reachAt } from '../src/sim/reach';
import { makeRng } from '../src/sim/rng';
import { FIELD_W, GEN, ZONES } from '../src/sim/tuning';

const built = new Map<string, Level>();
/** Everything the generator makes for a seed, without playing it. */
function build(seed: number, metres: number): Level {
  const key = `${seed} ${metres}`;
  let level = built.get(key);
  if (!level) {
    level = { platforms: [], enemies: [], biscuits: [], pickups: [], lessons: [] };
    new Generator(seed, level, 0, false, () => 3).fillTo(metres * 10);
    built.set(key, level);
  }
  return level;
}
describe('level', () => {
  const seeds = Array.from({ length: 500 }, (_, i) => i * 7919 + 1);

  it('keeps every step of the main path within reach up to 6000 m, on 500 seeds', () => {
    for (const seed of seeds) {
      const main = build(seed, 6000).platforms.filter((p) => p.main);
      for (let i = 1; i < main.length; i++) {
        const [a, b] = [main[i - 1], main[i]];
        const gap = worstGap(a, b);
        const where = `seed ${seed}, ${a.kind} to ${b.kind} at ${Math.round(b.homeY / 10)} m`;
        if (gap > peakHeight() * GEN.peakShare + 1e-6) throw new Error(`gap ${gap}: ${where}`);
        if (a.kind !== 'counter' && worstDistance(a, b) > GEN.reachShare * reachAt(gap) + 1e-6) throw new Error(`too far, ${worstDistance(a, b)}: ${where}`);
        if (isFragile(a.kind) && isFragile(b.kind)) throw new Error(`two breaking platforms in a row: ${where}`);
      }
    }
  });

  it('never hangs an enemy over a landing', () => {
    for (const seed of seeds.slice(0, 200)) {
      const { platforms, enemies } = build(seed, 6000);
      for (const e of enemies.filter((x) => x.kind !== 'storm')) {
        const near = platforms.filter((p) => Math.abs(p.homeY - e.homeY) < 400 && p.kind !== 'counter');
        for (const p of near) if (!safeLanding(p, [e])) throw new Error(`seed ${seed}: ${e.kind} at ${e.homeX}, ${e.homeY} over ${p.kind} at ${p.homeX}, ${p.homeY}`);
        if (e.kind === 'kabootar') expect(near.some((p) => p.main && p.homeX === e.homeX && Math.abs(p.homeY - e.homeY) < 30)).toBe(false);
      }
    }
  });

  it('meets every new thing alone before mixing it in', () => {
    for (const seed of seeds.slice(0, 50)) {
      const { platforms, enemies } = build(seed, 6000);
      for (const kind of ['kabootar', 'kauwa', 'wire', 'patang', 'storm'] as const) {
        const first = enemies.filter((e) => e.kind === kind)[0];
        expect(first, kind).toBeDefined();
        const zone = ZONES.find((z) => z.adds.includes(kind))!;
        expect(first.homeY).toBeGreaterThan(zone.from * 10);
        const company = enemies.filter((e) => e !== first && Math.abs(e.homeY - first.homeY) < (kind === 'storm' ? 0 : 60));
        expect(company.map((e) => e.kind)).toEqual([]);
      }
      for (const kind of ['dori', 'patra', 'trolley', 'lift', 'cloud'] as const) expect(platforms.some((p) => p.kind === kind)).toBe(true);
    }
  });

  it('uses every pattern and gives rests', () => {
    const director = new Director(makeRng(3, 'director'), 5000, false);
    const names = new Set(Array.from({ length: 600 }, () => director.next(5200).name));
    for (const p of PATTERNS) expect(names).toContain(p.name);
    expect(names).toContain('rest');
  });

  it('old bug 8: platforms never overlap', () => {
    for (const seed of seeds.slice(0, 60)) {
      const all = build(seed, 6000).platforms;
      expect(all.every((a, i) => all.slice(i + 1, i + 12).every((b) => spaced(a, b)))).toBe(true);
    }
  });

  it('old bug 5: platforms use the full width', () => {
    const tenths = new Array(10).fill(0);
    const all = seeds.slice(0, 60).flatMap((s) => build(s, 1000).platforms);
    for (const p of all) for (let x = p.homeX - p.w / 2; x < p.homeX + p.w / 2; x += 6) tenths[Math.floor((x / FIELD_W) * 10)]++;
    const mean = tenths.reduce((a, b) => a + b) / 10;
    // Platforms stay whole, so the outer tenths can never reach the mean.
    for (const n of tenths) expect(n).toBeGreaterThan(mean * 0.3);
    expect(tenths[9] / tenths[0]).toBeCloseTo(1, 0);
    expect(all.every((p) => p.homeX - p.reach - p.w / 2 >= 0 && p.homeX + p.reach + p.w / 2 <= FIELD_W)).toBe(true);
  });

  it('old bug 3: it never gets easier with height', () => {
    // Per 100 m, over many seeds, with full chai.
    const perBand = (pick: (l: Level) => { y: number }[]) =>
      [[1000, 2000], [3000, 4000], [5000, 6000]].map(([lo, hi]) =>
        seeds.slice(0, 60).reduce((n, s) => n + pick(build(s, 6000)).filter((o) => o.y >= lo * 10 && o.y < hi * 10).length, 0) / 600);
    const power = perBand((l) => l.pickups);
    expect(power[1]).toBeLessThanOrEqual(power[0] * 1.1);
    expect(power[2]).toBeLessThanOrEqual(power[1] * 1.1);
    const foes = perBand((l) => l.enemies);
    const steps = perBand((l) => l.platforms);
    // Enemies per landing go up, landings per 100 m go down.
    expect(foes[2] / steps[2]).toBeGreaterThan(foes[0] / steps[0]);
    expect(steps[2]).toBeLessThan(steps[0]);
  });
});
