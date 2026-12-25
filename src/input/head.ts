import { clamp } from '../sim/geometry';
import { leanToMove } from './tilt';

/** Head control maths. No camera and no browser in here, so it can be tested with made-up faces. */

const DEAD = 4; // degrees
const FULL = 18;
const CALIBRATE = 2; // seconds of face
const LOST = 1;
/** How far the brows must rise above the resting face, and where they count as down again. */
const BROW_UP = 0.35;
const BROW_DOWN = 0.2;

export interface Point {
  x: number;
  y: number;
}
export interface Reading {
  /** Degrees. Positive leans to the player's own right. */
  roll: number;
  /** 0 to 1. */
  brow: number;
}

/** Outer eye corners in the 478-point face: the player's right eye, then the left. */
export const RIGHT_EYE = 33;
export const LEFT_EYE = 263;

/**
 * Points are 0 to 1 across the camera picture, which is not mirrored:
 * the player's right eye is on the left side of it.
 */
export function rollOf(right: Point, left: Point, aspect: number): number {
  return (-Math.atan2(left.y - right.y, (left.x - right.x) * aspect) * 180) / Math.PI;
}

/** One Euro filter: steady when the head is still, quick when it moves. */
export class OneEuro {
  private value: number | undefined;
  private speed = 0;

  constructor(private readonly minCutoff = 1.5, private readonly beta = 0.05, private readonly speedCutoff = 1) {}

  next(raw: number, dt: number): number {
    if (this.value === undefined || dt <= 0) return (this.value ??= raw);
    const mix = (cutoff: number) => 1 / (1 + 1 / (2 * Math.PI * cutoff * dt));
    this.speed += mix(this.speedCutoff) * ((raw - this.value) / dt - this.speed);
    this.value += mix(this.minCutoff + this.beta * Math.abs(this.speed)) * (raw - this.value);
    return this.value;
  }
}

const median = (list: number[]): number => [...list].sort((a, b) => a - b)[list.length >> 1];

export class HeadSteer {
  move = 0;
  shoot = false;
  /** Smoothed lean from the straight position, for the preview. */
  lean = 0;
  private zero: Reading = { roll: 0, brow: 0 };
  private samples: Reading[] = [];
  private sampled = 0;
  private missing = 0;
  private filter = new OneEuro();

  /** Starts measuring the resting face again. */
  calibrate(): void {
    this.samples = [];
    this.sampled = 0;
    this.release();
  }

  /** 0 to 1. */
  get calibrated(): number {
    return clamp(this.sampled / CALIBRATE, 0, 1);
  }

  get lost(): boolean {
    return this.missing >= LOST;
  }

  /** One camera frame. null means no face was found. */
  add(face: Reading | null, dt: number): void {
    if (!face) {
      this.missing += dt;
      this.release();
      return;
    }
    this.missing = 0;
    if (this.sampled < CALIBRATE) {
      this.samples.push(face);
      this.sampled += dt;
      if (this.sampled < CALIBRATE) return;
      this.zero = { roll: median(this.samples.map((s) => s.roll)), brow: median(this.samples.map((s) => s.brow)) };
      this.filter = new OneEuro();
    }
    this.lean = this.filter.next(face.roll - this.zero.roll, dt);
    this.move = leanToMove(this.lean, DEAD, FULL);
    this.shoot = face.brow - this.zero.brow > (this.shoot ? BROW_DOWN : BROW_UP);
  }

  private release(): void {
    this.move = 0;
    this.shoot = false;
  }
}
