import { World, type RunOptions } from './sim/world';

export type Phase = 'title' | 'playing' | 'paused' | 'over';

/** Which screen we are on, and the run in progress. Every run is a new World. */
export class Session {
  phase: Phase = 'title';
  world: World;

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
    if (this.phase === 'playing') this.phase = 'paused';
  }

  resume(): void {
    if (this.phase === 'paused') this.phase = 'playing';
  }

  home(): void {
    this.world = this.freshWorld();
    this.phase = 'title';
  }
}
