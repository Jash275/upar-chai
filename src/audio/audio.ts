import type { SimEvent } from '../sim/events';
import type { World } from '../sim/world';
import { EFFECTS, type EffectName } from './effects';
import { Music } from './music';

export interface Volumes {
  /** 0 to 1. */
  music: number;
  effects: number;
  muted: boolean;
}

const NEARBY = 420;
const PICKUP_SOUND = { skylantern: 'pickup', triple: 'pickup', firework: 'firework', shield: 'shield', oil: 'oil' } as const;

/** All sound. Silent until unlock() is called from a tap or a key press. */
export class Audio {
  private live?: { ctx: AudioContext; effects: GainNode; world: GainNode; music: GainNode; band: Music };
  private world?: World;

  constructor(private readonly volumes: () => Volumes) {}

  /** Browsers only allow sound after a gesture. Safe to call on every one. */
  unlock(): void {
    if (!this.live) {
      try {
        const ctx = new AudioContext();
        // A soft limiter, so a busy moment never clips.
        const limit = new DynamicsCompressorNode(ctx, { threshold: -10, ratio: 8, attack: 0.003, release: 0.15 });
        limit.connect(ctx.destination);
        const bus = (into: AudioNode) => {
          const g = ctx.createGain();
          g.connect(into);
          return g;
        };
        const effects = bus(limit);
        const music = bus(limit);
        this.live = { ctx, effects, music, world: bus(effects), band: new Music(ctx, music) };
        this.applyVolumes();
      } catch {
        return; // no audio device: the game is still playable
      }
    }
    if (this.live.ctx.state !== 'running' && !document.hidden) void this.live.ctx.resume();
  }

  applyVolumes(): void {
    if (!this.live) return;
    const { music, effects, muted } = this.volumes();
    const now = this.live.ctx.currentTime;
    this.live.music.gain.setTargetAtTime(muted ? 0 : music * 0.55, now, 0.02);
    this.live.effects.gain.setTargetAtTime(muted ? 0 : effects, now, 0.02);
  }

  /** What is going on, for the tests: nothing may loop outside a run. */
  get status(): { context: string; music: boolean } {
    return { context: this.live?.ctx.state ?? 'none', music: this.live?.band.playing ?? false };
  }

  /** Buttons. These also work while the game is paused. */
  tick(): void {
    this.play('tick', 1, false);
  }

  play(name: EffectName, pitch = 1, inWorld = true): void {
    if (!this.live || this.live.ctx.state !== 'running') return;
    const { ctx, world, effects } = this.live;
    // A little different every time, so repeats do not tire the ear.
    EFFECTS[name]({ ctx, out: inWorld ? world : effects, t: ctx.currentTime, k: pitch * (0.95 + Math.random() * 0.1) });
  }

  /** Call when a run starts, resumes, pauses or ends. */
  setRunning(running: boolean, world: World): void {
    if (!this.live) return;
    const { ctx, band, world: bus } = this.live;
    const fresh = this.world !== world;
    this.world = world;
    if (running) {
      if (fresh) band.setZone(world.zone);
      band.start(fresh);
    } else band.stop();
    // Pausing also cuts sounds that are still ringing. The end of a run lets its last ones out.
    bus.gain.setTargetAtTime(running || world.over ? 1 : 0, ctx.currentTime, 0.02);
  }

  /** Nothing plays in a tab nobody is looking at. */
  setHidden(hidden: boolean): void {
    if (!this.live) return;
    if (hidden) void this.live.ctx.suspend();
    else void this.live.ctx.resume();
  }

  react(e: SimEvent, w: World): void {
    switch (e.type) {
      case 'landed':
        return e.bellows ? this.play('bellows') : this.play('bounce', 1 + Math.min(w.streak, 14) * 0.028);
      case 'broke':
        return this.play(e.platform === 'smoke' ? 'smoke' : 'tin');
      case 'shot':
        return this.play('shot');
      case 'stomped':
        return this.play('stomp');
      case 'shotDown':
      case 'smashed':
        return this.play('pop');
      case 'hit':
        return this.play('hit');
      case 'blocked':
        return this.play('shield');
      case 'firefly':
        return this.play('firefly');
      case 'pickup':
        return this.play(PICKUP_SOUND[e.pickup]);
      case 'streak':
        return this.play('streak');
      case 'learned':
        return this.play('learned');
      case 'warned':
        if (Math.abs(e.y - w.player.y) > NEARBY * (e.enemy === 'raincloud' ? 2 : 1)) return;
        return this.play(e.enemy === 'bat' ? 'caw' : e.enemy === 'pipe' ? 'buzz' : 'rumble');
      case 'struck':
        return this.play('thunder');
      case 'zoneEntered':
        return this.live?.band.setZone(e.index);
      case 'runOver':
        return this.play('over');
    }
  }
}
