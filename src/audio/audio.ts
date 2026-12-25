import type { SimEvent } from '../sim/events';
import type { EnemyKind } from '../sim/enemies';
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
/** How close a quiet creature has to be before it is heard, in px. */
const EARSHOT = 260;
/** Steps of the lantern chime as a streak grows, in semitones: they always fit the music. */
const CHIME = [0, 3, 5, 7, 10, 12, 15, 17, 19];
/** The voice of each creature. The pipe and the cloud speak through their warnings. */
const VOICE: Partial<Record<EnemyKind, EffectName>> = { moth: 'flutter', toad: 'croak', bat: 'squeak', wisp: 'ice' };
const PICKUP_SOUND = { skylantern: 'pickup', triple: 'pickup', firework: 'firework', shield: 'shield', oil: 'oil' } as const;

/** All sound. Silent until unlock() is called from a tap or a key press. */
export class Audio {
  private live?: { ctx: AudioContext; effects: GainNode; world: GainNode; music: GainNode; band: Music };
  private world?: World;
  private readonly lit = new Set<number>();
  private readonly heard = new Set<number>();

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
    // A little different every time, so repeats do not tire the ear. Notes stay in tune.
    const drift = name === 'lantern' ? 1 : 0.95 + Math.random() * 0.1;
    EFFECTS[name]({ ctx, out: inWorld ? world : effects, t: ctx.currentTime, k: pitch * drift });
  }

  /** Call every frame of a run: each moth, toad and wisp makes its sound once, when Glim comes near. */
  listen(w: World): void {
    if (!this.live) return;
    for (const e of w.enemies) {
      const voice = VOICE[e.kind];
      if (!voice || e.kind === 'bat' || this.heard.has(e.id) || Math.hypot(e.x - w.player.x, e.y - w.player.y) > EARSHOT) continue;
      this.heard.add(e.id);
      this.play(voice);
    }
  }

  /** Call when a run starts, resumes, pauses or ends. */
  setRunning(running: boolean, world: World): void {
    if (!this.live) return;
    const { ctx, band, world: bus } = this.live;
    const fresh = this.world !== world;
    this.world = world;
    if (fresh) {
      this.lit.clear();
      this.heard.clear();
    }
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

  private call(kind: EnemyKind): void {
    const voice = VOICE[kind];
    if (voice) this.play(voice, 1.15);
  }

  react(e: SimEvent, w: World): void {
    switch (e.type) {
      case 'landed':
        this.play(e.bellows ? 'bellows' : 'bounce');
        if (e.platform === 'hearth' || this.lit.has(e.id)) return;
        this.lit.add(e.id);
        return this.play('lantern', 2 ** (CHIME[Math.min(w.streak, CHIME.length - 1)] / 12));
      case 'broke':
        return this.play(e.platform === 'smoke' ? 'smoke' : 'crack');
      case 'shot':
        return this.play('spark');
      case 'stomped':
        this.play('stomp');
        return this.call(e.enemy);
      case 'shotDown':
      case 'smashed':
        this.play('pop');
        return this.call(e.enemy);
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
        return this.play(e.enemy === 'bat' ? 'squeak' : e.enemy === 'pipe' ? 'pipe' : 'rumble');
      case 'struck':
        return this.play('thunder');
      case 'zoneEntered':
        return this.live?.band.setZone(e.index);
      case 'runOver':
        return this.play('out');
    }
  }
}
