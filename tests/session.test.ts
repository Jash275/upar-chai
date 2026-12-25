import { expect, it } from 'vitest';
import { Session } from '../src/session';
import { emptySave, parseSave } from '../src/save/save';
import { STEP } from '../src/sim/tuning';
import { FixedStep } from '../src/view/fixedStep';
import { layoutFor } from '../src/view/layout';

it('old bug 4: pause, menu, play starts a running game', () => {
  let seed = 0;
  const s = new Session(() => ++seed);
  s.play();
  s.world.step({ move: 1, shoot: true });
  s.pause();
  const old = s.world;
  s.home();
  s.play();
  expect(s.phase).toBe('playing');
  expect(s.world).not.toBe(old);
  expect(s.world.time).toBe(0);
});

it('old bug 11: the same second gives the same steps at any frame rate', () => {
  for (const fps of [30, 60, 90, 120, 144]) {
    const clock = new FixedStep();
    let steps = 0;
    for (let i = 0; i < fps * 10; i++) clock.advance(1 / fps, () => steps++);
    expect(Math.abs(steps - 10 / STEP)).toBeLessThanOrEqual(1);
  }
});

it('a long frame is clamped to 100 ms', () => {
  let steps = 0;
  new FixedStep().advance(5, () => steps++);
  expect(steps).toBeLessThanOrEqual(12);
});

it('keeps the playfield whole on phones and desktops', () => {
  const phone = layoutFor(390, 844);
  expect(phone.side).toBeCloseTo(0);
  expect(phone.h).toBeGreaterThan(960);
  const desktop = layoutFor(1440, 900);
  expect(desktop.h).toBeCloseTo(960);
  expect(desktop.side).toBeGreaterThan(400);
});

it('old bug 11: progress survives storage, and bad storage never crashes', () => {
  expect(parseSave(JSON.stringify({ ...emptySave(), best: 214 })).best).toBe(214);
  for (const bad of [null, '', '{', '[]', '{"version":9,"best":5}', '{"version":1,"best":"x","goals":null}', '{"version":1,"best":-3}']) {
    expect(parseSave(bad)).toEqual(emptySave());
  }
});
