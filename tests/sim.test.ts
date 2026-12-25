import { describe, expect, it } from 'vitest';
import { climber } from '../src/bots/climber';
import { wrapDelta } from '../src/sim/geometry';
import { spaced, worstDistance } from '../src/sim/generator';
import { peakHeight, reachAt } from '../src/sim/reach';
import { CAMERA, FIELD_W, GEN, PLAYER, SHOT, STEP } from '../src/sim/tuning';
import { World, type InputState } from '../src/sim/world';
import type { Platform } from '../src/sim/platforms';

const idle: InputState = { move: 0, shoot: false };
const run = (w: World, seconds: number, input: (w: World) => InputState = () => idle) => {
  for (let i = 0; i < seconds / STEP && !w.over; i++) w.step(input(w));
  return w;
};
/** Climb a seed by moving the camera, collecting every platform the generator makes. */
function allPlatforms(seed: number, metres: number): Platform[] {
  const w = new World(seed);
  const seen = new Map<number, Platform>();
  while (w.camY < metres * 10) {
    for (const p of w.platforms) seen.set(p.id, p);
    w.player.y = w.camY + CAMERA.anchor + 800;
    w.player.vy = 0;
    w.player.safe = 9;
    w.step(idle);
  }
  return [...seen.values()].sort((a, b) => a.id - b.id);
}

describe('movement', () => {
  it('peaks at v^2 / 2g', () => expect(peakHeight()).toBeCloseTo(PLAYER.bounce ** 2 / (2 * PLAYER.gravity), -1));

  it('never falls through a platform, even at top speed', () => {
    const w = new World(1);
    w.player.y = 60;
    w.player.vy = -PLAYER.maxFall;
    run(w, 0.1);
    expect(w.player.vy).toBeGreaterThan(0);
  });

  it('wraps around both edges without an interpolation streak', () => {
    const w = new World(1);
    for (let i = 0; i < 300; i++) {
      w.step({ move: 1, shoot: false });
      expect(w.player.x).toBeGreaterThanOrEqual(0);
      expect(w.player.x).toBeLessThan(FIELD_W);
      expect(Math.abs(w.player.x - w.player.prevX)).toBeLessThan(6);
    }
  });
});

describe('determinism', () => {
  it('same seed and inputs give the same run', () => {
    const trace = (seed: number) => {
      const w = run(new World(seed), 60, climber);
      return JSON.stringify([w.time, w.player, w.platforms, w.enemies, w.biscuitCount, w.events]);
    };
    expect(trace(42)).toBe(trace(42));
    expect(trace(42)).not.toBe(trace(43));
  });
});

describe('level', () => {
  const seeds = Array.from({ length: 40 }, (_, i) => i * 7919 + 1);

  it('keeps the main path within reach and never stacks two tin sheets', () => {
    for (const seed of seeds) {
      const main = allPlatforms(seed, 6000).filter((p) => p.main);
      for (let i = 1; i < main.length; i++) {
        const [a, b] = [main[i - 1], main[i]];
        const gap = b.y - a.y;
        // Broken sheets have fallen since, so only compare intact pairs.
        if (a.broken || b.broken) continue;
        expect(gap).toBeLessThanOrEqual(peakHeight() * GEN.peakShare);
        if (a.kind !== 'counter') expect(worstDistance(a, b)).toBeLessThanOrEqual(GEN.reachShare * reachAt(gap) + 1e-6);
        expect(a.kind === 'patra' && b.kind === 'patra').toBe(false);
      }
    }
  });

  it('old bug 8: platforms never overlap', () => {
    for (const seed of seeds.slice(0, 15)) {
      const all = allPlatforms(seed, 3000).filter((p) => !p.broken);
      all.forEach((a, i) => all.slice(i + 1, i + 12).forEach((b) => expect(spaced(a, b)).toBe(true)));
    }
  });

  it('old bug 5: platforms use the full width', () => {
    const tenths = new Array(10).fill(0);
    const all = seeds.flatMap((s) => allPlatforms(s, 1000));
    for (const p of all) for (let x = p.homeX - p.w / 2; x < p.homeX + p.w / 2; x += 6) tenths[Math.floor((x / FIELD_W) * 10)]++;
    const mean = tenths.reduce((a, b) => a + b) / 10;
    for (const n of tenths) expect(n).toBeGreaterThan(mean * 0.35);
    expect(all.every((p) => p.homeX - p.reach - p.w / 2 >= 0 && p.homeX + p.reach + p.w / 2 <= FIELD_W)).toBe(true);
  });
});

describe('old bugs', () => {
  it('1: shooting works at any height', () => {
    const w = new World(5, 4000);
    w.step({ move: 0, shoot: true });
    run(w, 0.4);
    expect(w.shots.length).toBe(1);
    run(w, SHOT.cullAbove / SHOT.speed + 0.5);
    expect(w.shots.length).toBe(0);
  });

  it('2: the camera only goes up and a fall ends the run quickly', () => {
    const w = new World(5);
    w.platforms.length = 0;
    w.player.vy = 1500;
    let last = w.camY;
    let peakAt = 0;
    while (!w.over) {
      w.step(idle);
      w.platforms.length = 0;
      expect(w.camY).toBeGreaterThanOrEqual(last);
      last = w.camY;
      if (w.player.vy > 0) peakAt = w.time;
    }
    expect(w.over).toBe('fall');
    expect(w.time - peakAt).toBeLessThan(1);
  });

  it('7: coming down on an enemy stomps it, touching it from below hurts', () => {
    const setup = (y: number, vy: number) => {
      const w = new World(5);
      w.enemies.length = 0;
      w.enemies.push({ id: 999, kind: 'makkhi', x: 270, y: 400, prevX: 270, prevY: 400, homeX: 270, homeY: 400, phase: 0 });
      Object.assign(w.player, { x: 270, y, prevY: y, vy });
      for (let i = 0; i < 30 && !w.events.some((e) => e.type === 'stomped' || e.type === 'hit'); i++) w.step(idle);
      return w;
    };
    const above = setup(480, -PLAYER.maxFall);
    expect(above.events.map((e) => e.type)).toContain('stomped');
    expect(above.player.chai).toBe(3);
    expect(above.player.vy).toBe(PLAYER.bounce);
    const below = setup(300, 900);
    expect(below.events.map((e) => e.type)).toContain('hit');
    expect(below.player.chai).toBe(2);
    expect(below.player.safe).toBeGreaterThan(1);
  });

  it('10: score counts from the first metre', () => {
    const w = run(new World(5), 0.5);
    expect(w.height).toBeGreaterThanOrEqual(20);
  });
});

describe('climber bot', () => {
  it('climbs past 300 m on most seeds', () => {
    const heights = Array.from({ length: 40 }, (_, i) => run(new World(i + 1), 120, climber).height);
    expect(heights.filter((h) => h > 300).length).toBeGreaterThan(24);
  });

  it('measures distance across the screen edge', () => {
    expect(wrapDelta(530, 10)).toBe(20);
    expect(wrapDelta(10, 530)).toBe(-20);
  });
});
