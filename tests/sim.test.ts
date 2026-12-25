import { describe, expect, it } from 'vitest';
import { makeBot } from '../src/bots/bot';
import { makeEnemy, stepEnemy, touches } from '../src/sim/enemies';
import { wrapDelta } from '../src/sim/geometry';
import { peakHeight } from '../src/sim/reach';
import { FIELD_W, BAT, PICKUP, PLAYER, FIREWORK, SHOT, STEP, RAINCLOUD } from '../src/sim/tuning';
import { World, type InputState, type RunOptions } from '../src/sim/world';

const idle: InputState = { move: 0, shoot: false };
const run = (w: World, seconds: number, input: (w: World) => InputState = () => idle) => {
  for (let i = 0; i < seconds / STEP && !w.over; i++) w.step(input(w));
  return w;
};
/** An empty world with only what a test puts in it. */
function arena(options?: RunOptions): World {
  const w = new World(5, options);
  for (const list of [w.enemies, w.fireflies, w.pickups]) list.length = 0;
  return w;
}
const place = (w: World, x: number, y: number, vy: number) => Object.assign(w.player, { x, y, prevX: x, prevY: y, vy });
const types = (w: World) => w.events.map((e) => e.type);

describe('movement', () => {
  it('measures distance across the screen edge', () => {
    expect(wrapDelta(530, 10)).toBe(20);
    expect(wrapDelta(10, 530)).toBe(-20);
  });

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
      const w = run(new World(seed, { lessons: true }), 90, makeBot('strong', seed));
      return JSON.stringify([w.time, w.player, w.platforms, w.enemies, w.pickups, w.fireflyCount, w.events]);
    };
    expect(trace(42)).toBe(trace(42));
    expect(trace(42)).not.toBe(trace(43));
  });
});

describe('old bugs', () => {
  it('1: shooting works at any height', () => {
    const w = arena({ startMetres: 4000 });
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

  it('7: coming down on any shootable enemy stomps it, touching it from below hurts', () => {
    for (const kind of ['moth', 'toad', 'bat', 'wisp'] as const) {
      const setup = (y: number, vy: number) => {
        const w = arena();
        w.platforms.length = 0;
        w.enemies.push(makeEnemy(999, kind, 270, 400, 0));
        place(w, 270, y, vy);
        for (let i = 0; i < 40 && !types(w).some((t) => t === 'stomped' || t === 'hit'); i++) w.step(idle);
        return w;
      };
      for (const vy of [-60, -PLAYER.maxFall]) {
        const above = setup(vy === -60 ? 424 : 480, vy);
        expect(types(above), kind).toContain('stomped');
        expect(above.player.flame).toBe(3);
        expect(above.player.vy).toBe(PLAYER.bounce);
      }
      const below = setup(200, 900);
      expect(types(below), kind).toContain('hit');
      expect(below.player.flame).toBe(2);
      expect(below.player.safe).toBeGreaterThan(1);
    }
  });

  it('7: the firework and the shield protect', () => {
    const firework = arena();
    place(firework, 270, 200, 0);
    firework.player.firework = 1;
    firework.enemies.push(makeEnemy(999, 'moth', 270, 400, 0), makeEnemy(998, 'raincloud', 270, 900, 0));
    run(firework, 0.8);
    expect(types(firework)).toContain('smashed');
    expect(firework.player.flame).toBe(3);
    const shield = arena();
    place(shield, 270, 340, 600);
    shield.player.shield = true;
    shield.enemies.push(makeEnemy(999, 'moth', 270, 440, 0));
    run(shield, 0.2);
    expect(types(shield)).toContain('blocked');
    expect(shield.player).toMatchObject({ flame: 3, shield: false });
  });

  it('6: the firework is a short burst that ends near a landing', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const w = new World(seed, { startMetres: 500 + (seed % 10) * 500 });
      const bot = makeBot('strong', seed);
      const from = w.height;
      w.player.firework = FIREWORK.time;
      run(w, FIREWORK.time, bot);
      expect(w.height - from).toBeLessThan(360);
      expect(w.enemies.length + w.platforms.length).toBeGreaterThan(5);
      w.events.length = 0;
      run(w, 6, bot); // a sky lantern picked up at the end makes the way down slow
      expect(types(w).some((t) => t === 'landed' || t === 'stomped'), `seed ${seed}`).toBe(true);
    }
  });

  it('10: score counts from the first metre', () => {
    const w = run(new World(5), 0.5);
    expect(w.height).toBeGreaterThanOrEqual(20);
  });
});

describe('rules', () => {
  it('three hits end the run, with a safe moment after each', () => {
    const w = arena();
    const causes: string[] = [];
    for (let i = 0; i < 1000 && !w.over; i++) {
      w.enemies.length = 0;
      w.enemies.push(makeEnemy(1000 + i, 'moth', w.player.x, w.player.y + 30, 0));
      w.player.vy = Math.max(w.player.vy, 10);
      w.step(idle);
      causes.push(...types(w).filter((t) => t === 'hit'));
      w.events.length = 0;
    }
    expect(causes.length).toBe(3);
    expect(w.over).toBe('moth');
    expect(w.time).toBeGreaterThan(2 * PLAYER.safeTime);
  });

  it('cracked ledges and smoke hold one bounce, the rest hold', () => {
    for (const kind of ['ledge', 'banner', 'cracked', 'smoke'] as const) {
      const w = arena();
      const p = w.platforms.find((q) => q.kind !== 'hearth')!;
      w.platforms.length = 0;
      w.platforms.push(Object.assign(p, { kind, x: 270, homeX: 270, y: 300, homeY: 300, reach: 0, reachY: 0, w: 90 }));
      place(w, 270, 310, -300);
      run(w, 0.1);
      expect(w.player.vy).toBeGreaterThan(0);
      expect(p.broken).toBe(kind === 'cracked' || kind === 'smoke');
    }
  });

  it('a bellows launches about 560 px high', () => {
    const w = arena();
    const p = w.platforms.find((q) => q.kind !== 'hearth')!;
    w.platforms.length = 0;
    w.platforms.push(Object.assign(p, { kind: 'ledge', bellows: true, x: 270, y: 300, homeY: 300, reach: 0, w: 90 }));
    place(w, 270, 305, -300);
    run(w, 0.76);
    expect(w.topY - 300).toBeGreaterThan(530);
    expect(w.topY - 300).toBeLessThan(590);
  });

  it('a raincloud marks its line before it strikes, and moving out is safe', () => {
    const play = (dodge: boolean) => {
      const w = arena();
      w.platforms.length = 0;
      w.enemies.push(makeEnemy(999, 'raincloud', 270, 900, 0));
      let warnedAt = 0;
      let struckAt = 0;
      for (let i = 0; i < 5 / STEP && !struckAt; i++) {
        place(w, dodge && warnedAt ? 330 : 270, 500, 0);
        w.step(idle);
        if (!warnedAt && types(w).includes('warned')) warnedAt = w.time;
        if (types(w).includes('struck')) struckAt = w.time;
      }
      expect(struckAt - warnedAt).toBeCloseTo(RAINCLOUD.warn, 1);
      return w.player.flame;
    };
    expect(play(false)).toBe(2);
    expect(play(true)).toBe(3);
  });

  it('a bat waits 0.6 s after its squeak, a pipe only hurts while it sprays', () => {
    const bat = makeEnemy(1, 'bat', BAT.edge, 300, 0);
    const p = arena().player;
    let still = 0;
    stepEnemy(bat, p);
    for (; bat.x === BAT.edge; still += STEP) stepEnemy(bat, p);
    expect(still).toBeCloseTo(BAT.warn, 1);
    const pipe = makeEnemy(2, 'pipe', p.x, p.y + 20, 0);
    for (let t = 0; t < 6; t += STEP) {
      stepEnemy(pipe, p);
      expect(touches(p, pipe)).toBe(pipe.state === 'act' ? 'hit' : null);
    }
  });

  it('counts a streak of new highest platforms, and pays at five', () => {
    const w = arena();
    const steps = Array.from({ length: 7 }, (_, i) => ({ ...w.platforms[1], id: 500 + i, kind: 'ledge' as const, bellows: false, x: 270, homeX: 270, reach: 0, reachY: 0, w: 90, y: 100 + i * 60, homeY: 100 + i * 60 }));
    const land = (i: number) => {
      w.platforms.length = 0;
      w.platforms.push(steps[i]);
      place(w, 270, steps[i].y + 3, -300);
      run(w, 0.02);
    };
    [0, 1, 1, 2, 3, 4].forEach(land);
    expect(w.streak).toBe(5);
    expect(w.fireflyCount).toBe(3);
    land(2);
    expect(w.streak).toBe(0);
  });

  it('a oil refills one third, never past full, and is never certain', () => {
    const w = arena();
    for (const [before, after] of [[1, 2], [3, 3]]) {
      w.player.flame = before;
      w.pickups.push({ id: 1, kind: 'oil', x: w.player.x, y: w.player.y + 20 });
      w.step(idle);
      expect(w.player.flame).toBe(after);
    }
    expect(Math.max(...PICKUP.oil)).toBeLessThan(1);
  });

  it('first run: five lessons in order, each one ticked off by doing it', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const w = new World(seed, { lessons: true });
      expect(w.lessons.map((l) => l.id)).toEqual(['move', 'wrap', 'bellows', 'shoot', 'stomp']);
      const ys = w.lessons.map((l) => l.y);
      expect([...ys].sort((a, b) => a - b)).toEqual(ys);
    }
    const w = new World(1, { lessons: true });
    run(w, 0.4, () => ({ move: 1, shoot: false }));
    expect(w.events).toContainEqual({ type: 'learned', lesson: 'move' });
  });
});
