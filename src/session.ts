import { World, type RunOptions } from './sim/world';

export type Phase = 'title' | 'playing' | 'paused' | 'countdown' | 'over';
const COUNTDOWN = 3;

/** Which screen we are on, and the run in progress. Every run is a new World. */
export class Session {
  phase: Phase = 'title';
  world: World;
  /** Seconds left before a paused run moves again. */
  countdown = 0;

  constructor(private readonly newSeed: () => number, private readonly options: () => RunOptions = () => ({})) {
    this.world = this.freshWorld();
  }

  private freshWorld(): World {
    return new World(this.newSeed(), this.options());
  }

  /** From the title the waiting world just starts moving, so there is no cut. */
  play(): void {
    if (this.phase !== 'title') this.world = this.freshWorld();
    this.phase = 'playing';
  }

  pause(): void {
    if (this.phase === 'playing' || this.phase === 'countdown') this.phase = 'paused';
  }

  /** 3, 2, 1: time to find the controls again. */
  resume(): void {
    if (this.phase !== 'paused') return;
    this.phase = 'countdown';
    this.countdown = COUNTDOWN;
  }

  /** Call every frame. */
  tick(seconds: number): void {
    if (this.phase !== 'countdown') return;
    this.countdown -= seconds;
    if (this.countdown <= 0) this.phase = 'playing';
  }

  home(): void {
    this.world = this.freshWorld();
    this.phase = 'title';
  }
}
