import { describe, expect, it } from 'vitest';
import { HeadSteer, OneEuro, rollOf } from '../src/input/head';

/** Eye corners of a head leaning this far to the player's own right, as the camera sees it. */
function eyes(lean: number, aspect = 4 / 3) {
  const a = (lean * Math.PI) / 180;
  // The player's right eye is on the left of the picture, and sinks when leaning right.
  const at = (side: number) => ({ x: 0.5 + (side * 0.1 * Math.cos(a)) / aspect, y: 0.4 - side * 0.1 * Math.sin(a) });
  return [at(-1), at(1)] as const;
}
const reading = (lean: number, brow = 0.1) => ({ roll: rollOf(...eyes(lean), 4 / 3), brow });
const DT = 1 / 30;
function ready(lean = 0, brow = 0.1) {
  const h = new HeadSteer();
  while (h.calibrated < 1) h.add(reading(lean, brow), DT);
  return h;
}
const hold = (h: HeadSteer, lean: number, brow = 0.1, seconds = 1) => {
  for (let t = 0; t < seconds; t += DT) h.add(reading(lean, brow), DT);
  return h;
};

describe('head control', () => {
  it('leaning right reads positive, in real degrees, whatever the picture shape', () => {
    for (const aspect of [4 / 3, 16 / 9, 3 / 4]) {
      for (const lean of [-30, -10, 0, 10, 30]) expect(rollOf(...eyes(lean, aspect), aspect)).toBeCloseTo(lean, 5);
    }
  });

  it('steers right for right and left for left, and is full at 18 degrees', () => {
    expect(hold(ready(), 18).move).toBeCloseTo(1, 1);
    expect(hold(ready(), -18).move).toBeCloseTo(-1, 1);
    expect(hold(ready(), 11).move).toBeCloseTo(0.5, 1);
    expect(hold(ready(), 60).move).toBe(1);
  });

  it('ignores small leans', () => {
    expect(hold(ready(), 3.5).move).toBeCloseTo(0, 5);
    expect(hold(ready(), -3.5).move).toBeCloseTo(0, 5);
  });

  it('takes the resting pose as straight, and does nothing before it has it', () => {
    const h = new HeadSteer();
    hold(h, 8, 0.4, 1);
    expect([h.move, h.shoot]).toEqual([0, false]);
    const crooked = ready(8, 0.4);
    expect(hold(crooked, 8, 0.4).move).toBeCloseTo(0, 5);
    expect(crooked.shoot).toBe(false);
    expect(hold(crooked, 26, 0.4).move).toBeCloseTo(1, 1);
  });

  it('shoots when the brows go up, without flicker at the edge', () => {
    const h = ready();
    expect(hold(h, 0, 0.3, 0.1).shoot).toBe(false);
    expect(hold(h, 0, 0.6, 0.1).shoot).toBe(true);
    expect(hold(h, 0, 0.38, 0.1).shoot).toBe(true);
    expect(hold(h, 0, 0.15, 0.1).shoot).toBe(false);
  });

  it('lets go at once when the face is gone, and calls it lost after a second', () => {
    const h = hold(ready(), 18, 0.8);
    h.add(null, DT);
    expect([h.move, h.shoot, h.lost]).toEqual([0, false, false]);
    for (let t = 0; t < 1; t += DT) h.add(null, DT);
    expect(h.lost).toBe(true);
    h.add(reading(0), DT);
    expect(h.lost).toBe(false);
  });

  it('One Euro calms a shaky signal and still follows a real move quickly', () => {
    const f = new OneEuro();
    let worst = 0;
    for (let i = 0; i < 90; i++) {
      const v = f.next(i % 2 ? 1 : -1, DT);
      if (i > 30) worst = Math.max(worst, Math.abs(v));
    }
    expect(worst).toBeLessThan(0.5);
    let frames = 0;
    while (f.next(18, DT) < 14) frames++;
    expect(frames * DT).toBeLessThan(0.2);
  });
});
