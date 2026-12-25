import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { Director } from '../src/sim/director';
import { Generator, safeLanding, spaced, worstDistance, worstGap, type Level } from '../src/sim/generator';
import { PATTERNS } from '../src/sim/patterns';
import { isFragile } from '../src/sim/platforms';
import { peakHeight, reachAt } from '../src/sim/reach';
import { makeRng } from '../src/sim/rng';
import { FIELD_W, GEN, ZONES } from '../src/sim/tuning';
import { COIN_SIZE, BELLOWS_SIZE, ENEMY_SIZE, PICKUP_SIZE, PLATFORM_SIZE, type Size } from '../src/sim/footprint';
import { overlaps } from './overlaps';

const built = new Map<string, Level>();
/** Everything the generator makes for a seed, without playing it. */
function build(seed: number, metres: number): Level {
  const key = `${seed} ${metres}`;
  let level = built.get(key);
  if (!level) {
    level = { platforms: [], enemies: [], fireflies: [], pickups: [], lessons: [] };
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
        if (a.kind !== 'hearth' && worstDistance(a, b) > GEN.reachShare * reachAt(gap) + 1e-6) throw new Error(`too far, ${worstDistance(a, b)}: ${where}`);
        if (isFragile(a.kind) && isFragile(b.kind)) throw new Error(`two breaking platforms in a row: ${where}`);
      }
    }
  });

  it('never hangs an enemy over a landing', () => {
    for (const seed of seeds.slice(0, 200)) {
      const { platforms, enemies } = build(seed, 6000);
      for (const e of enemies.filter((x) => x.kind !== 'raincloud')) {
        const near = platforms.filter((p) => Math.abs(p.homeY - e.homeY) < 400 && p.kind !== 'hearth');
        for (const p of near) if (!safeLanding(p, e)) throw new Error(`seed ${seed}: ${e.kind} at ${e.homeX}, ${e.homeY} over ${p.kind} at ${p.homeX}, ${p.homeY}`);
        if (e.kind === 'toad') expect(near.some((p) => p.main && p.homeX === e.homeX && Math.abs(p.homeY - e.homeY) < 30)).toBe(false);
      }
    }
  });

  it('meets every new thing alone before mixing it in', () => {
    for (const seed of seeds.slice(0, 50)) {
      const { platforms, enemies } = build(seed, 6000);
      for (const kind of ['toad', 'bat', 'pipe', 'wisp', 'raincloud'] as const) {
        const first = enemies.filter((e) => e.kind === kind)[0];
        expect(first, kind).toBeDefined();
        const zone = ZONES.find((z) => z.adds.includes(kind))!;
        expect(first.homeY).toBeGreaterThan(zone.from * 10);
        const company = enemies.filter((e) => e !== first && Math.abs(e.homeY - first.homeY) < (kind === 'raincloud' ? 0 : 60));
        expect(company.map((e) => e.kind)).toEqual([]);
      }
      for (const kind of ['banner', 'cracked', 'cart', 'lift', 'smoke'] as const) expect(platforms.some((p) => p.kind === kind)).toBe(true);
    }
  });

  it('uses every pattern and gives rests', () => {
    const director = new Director(makeRng(3, 'director'), 5000, false);
    const names = new Set(Array.from({ length: 600 }, () => director.next(5200).name));
    for (const p of PATTERNS) expect(names).toContain(p.name);
    expect(names).toContain('rest');
  });

  it('nothing ever shares a spot with anything else: 500 seeds, 6000 m, every pair', () => {
    for (const seed of seeds) {
      // 7.9: the generator leaves 8 px around everything.
      const found = overlaps(build(seed, 6000), 7.9);
      if (found.length) throw new Error(`seed ${seed}: ${found.slice(0, 5).join('; ')}`);
    }
  });

  it('the first-run lessons are complete, and nothing overlaps there either', () => {
    for (const seed of seeds) {
      const level: Level = { platforms: [], enemies: [], fireflies: [], pickups: [], lessons: [] };
      new Generator(seed, level, 0, true, () => 3).fillTo(4000);
      expect(level.lessons.map((l) => l.id)).toEqual(['move', 'wrap', 'bellows', 'shoot', 'stomp']);
      expect(level.enemies.slice(0, 2).map((e) => e.kind)).toEqual(['moth', 'toad']);
      expect(overlaps(level, 7.9)).toEqual([]);
    }
  });

  it('builds the same tower in small bites as in one go, whatever flame is left', () => {
    const shape = (bite: number, flame: () => number) => {
      const level: Level = { platforms: [], enemies: [], fireflies: [], pickups: [], lessons: [] };
      const g = new Generator(42, level, 0, false, flame);
      for (let y = bite; y <= 30000; y += bite) g.fillTo(y);
      const at = (o: { x: number; y: number; kind?: string }) => `${o.kind ?? ''} ${o.x} ${o.y}`;
      const below = (list: { x: number; y: number; kind?: string }[]) => list.filter((o) => o.y < 29000).sort((a, b) => a.y - b.y || a.x - b.x).map(at);
      return { platforms: below(level.platforms), enemies: below(level.enemies), fireflies: below(level.fireflies), pickups: below(level.pickups) };
    };
    const whole = shape(30000, () => 3);
    expect(shape(8, () => 3)).toEqual(whole);
    const hurt = shape(8, () => 1);
    expect(hurt.platforms).toEqual(whole.platforms);
    expect(hurt.enemies).toEqual(whole.enemies);
    expect(hurt.pickups).not.toEqual(whole.pickups);
  });

  it('keeps about 98.9 coins per 1000 m, as before the overlap fix', () => {
    const coins = seeds.reduce((n, s) => n + build(s, 6000).fireflies.filter((b) => b.y < 60000).length, 0) / seeds.length / 6;
    expect(coins).toBeGreaterThan(98.9 * 0.9);
    expect(coins).toBeLessThan(98.9 * 1.1);
  });

  it('every footprint is at least as big as its picture', () => {
    const pictures: [prefix: string, size: Size, platform?: boolean][] = [
      ...Object.entries(PLATFORM_SIZE).map(([k, s]) => [k, s, true] as [string, Size, boolean]),
      ...Object.entries(ENEMY_SIZE).map(([k, s]) => [k, s] as [string, Size]),
      ['bellows', BELLOWS_SIZE], ['firefly', COIN_SIZE],
      ...['skylantern', 'firework', 'shield', 'triple', 'oil'].map((k) => [k, PICKUP_SIZE] as [string, Size]),
    ];
    const files = readdirSync('art/game');
    /** Lanterns hang from 14 px below the top of these. */
    const tall = (name: string, h: number) => (['ledge', 'cracked', 'banner'].includes(name) ? 14 + 32 * 0.85 : h);
    for (const [name, size, platform] of pictures) {
      for (const file of files.filter((f) => f === `${name}.svg` || f.startsWith(`${name}_`))) {
        const [, w, h] = readFileSync(`art/game/${file}`, 'utf8').match(/width="([\d.]+)" height="([\d.]+)"/)!.map(Number);
        // Platform art is stretched to the platform, so only its height is fixed.
        if (!platform) expect(size.half * 2, file).toBeGreaterThanOrEqual(w);
        expect(size.up + size.down, file).toBeGreaterThanOrEqual(platform ? tall(name, h) : h);
      }
    }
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
    // Per 100 m, over many seeds, with full flame.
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
