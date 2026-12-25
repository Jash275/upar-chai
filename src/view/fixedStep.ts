import { STEP } from '../sim/tuning';

const MAX_FRAME = 0.1;

/** Turns uneven frames into even simulation steps, so speed never depends on the display. */
export class FixedStep {
  private pending = 0;
  private frozen = 0;

  /** Runs due steps and returns how far we are into the next one, 0 to 1. */
  advance(seconds: number, step: () => void): number {
    let dt = Math.min(seconds, MAX_FRAME);
    const held = Math.min(this.frozen, dt);
    this.frozen -= held;
    dt -= held;
    this.pending += dt;
    while (this.pending >= STEP) {
      this.pending -= STEP;
      step();
      if (this.frozen > 0) this.pending = 0;
    }
    return this.pending / STEP;
  }

  /** Hit-stop: hold the world still for a moment. */
  freeze(seconds: number): void {
    this.frozen = seconds;
  }

  reset(): void {
    this.pending = this.frozen = 0;
  }
}
