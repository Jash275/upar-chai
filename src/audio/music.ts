import { box, hiss, noiseBuffer, pluck, tone, type Stage } from './synth';

/** A slow waltz: three beats of two steps in a bar. */
const BPM = 88;
export const STEP = 60 / BPM / 2;
const BAR = 6;
const AHEAD = 0.3;
const D = 293.66;
const _ = null;

/** The tune, in semitones above D. One line is two bars and one chord. */
const TUNE: (number | null)[] = [
  7, _, 3, _, 5, _, 7, _, _, _, 12, _,
  10, _, 8, _, 7, _, 5, _, _, _, _, _,
  3, _, 7, _, 10, _, 12, _, _, _, 10, _,
  7, _, 5, _, 2, _, 5, _, _, _, _, _,
  5, _, 8, _, 12, _, 15, _, _, _, 12, _,
  14, _, 12, _, 7, _, 3, _, _, _, _, _,
  3, _, 5, _, 8, _, 7, _, _, _, 5, _,
  2, _, 5, _, 2, _, -1, _, _, _, _, _,
];
/** D minor, B flat, F, C, G minor, D minor, B flat, A. */
const CHORDS = [[0, 3, 7], [-4, 0, 3], [3, 7, 10], [-2, 2, 5], [-7, -4, 0], [0, 3, 7], [-4, 0, 3], [-5, -1, 2]];
const PICKING = [0, 1, 2, 1, 2, 1];

const hz = (semitones: number, octave = 0) => D * 2 ** (semitones / 12 + octave);

/** Which parts play in each zone, from The Cellar to The Stars. */
const PARTS: { pluck?: number; bass?: number; tick?: number; bell?: number; echo?: number; wide?: true }[] = [
  {},
  { pluck: 0.1 },
  { pluck: 0.13, bass: 0.13, tick: 0.09 },
  { pluck: 0.13, bass: 0.15, bell: 0.1 },
  { pluck: 0.16, bass: 0.2, bell: 0.08 },
  { pluck: 0.11, bass: 0.13, echo: 0.09 },
  { echo: 0.1, wide: true },
];

/** The same stage, heard from one side. */
function aside(s: Stage, pan: number): Stage {
  const p = s.ctx.createStereoPanner();
  p.pan.value = pan;
  p.connect(s.out);
  return { ...s, out: p };
}

/** Plays one step of the loop. Parts join as the climb goes on, and fall away again under the stars. */
export function playStep(s: Stage, step: number, zone: number): void {
  const parts = PARTS[zone];
  const at = step % TUNE.length;
  const line = Math.floor(at / (2 * BAR));
  const chord = CHORDS[line];
  const inLine = at % (2 * BAR);
  const beat = at % BAR;

  // Under the stars every other line is left empty.
  const note = parts.wide && line % 2 ? null : TUNE[at];
  if (note !== null) {
    box(parts.wide ? aside(s, -0.45) : s, hz(note, 1), 0.17, 0, parts.wide ? 2.6 : 1.7);
    if (parts.echo) box(parts.wide ? aside(s, 0.6) : s, hz(note, 2), parts.echo * 0.7, STEP * 3, 2);
  }
  if (inLine === 0) {
    // The low warm pad breathes once in every line.
    const long = STEP * 2 * BAR;
    for (const n of chord) tone(s, { type: 'triangle', from: hz(n, -1), dur: long * 1.1, gain: parts.wide ? 0.05 : 0.038, attack: long * 0.35, hold: 0.6 });
    tone(s, { from: hz(chord[0], chord[0] < -3 ? -1 : -2), dur: long * 1.1, gain: 0.09, attack: long * 0.2, hold: 0.6 });
    // A bell far below.
    if (parts.bell) for (const [k, g] of [[1, 1], [2.4, 0.4], [3.9, 0.16]]) tone(s, { from: hz(chord[0], 0) * k, dur: 3.4 / k, gain: parts.bell * g });
  }
  if (parts.pluck) pluck(s, hz(chord[PICKING[beat]]), parts.pluck * (beat === 0 ? 1.2 : 0.85));
  if (parts.bass && beat === 0) pluck(s, hz(chord[0], -1), parts.bass);
  // The clock: tick on the beat, tock between.
  if (parts.tick && beat % 2 === 0) {
    hiss(s, { filter: 'bandpass', from: beat % 4 ? 1500 : 2100, q: 5, dur: 0.03, gain: parts.tick * 5 });
  }
}

/** Schedules the loop a little ahead of time. Nothing keeps sounding after stop(). */
export class Music {
  private timer = 0;
  private step = 0;
  private next = 0;
  private zone = 0;
  private rain?: { src: AudioBufferSourceNode; gain: GainNode };
  private readonly tone: BiquadFilterNode;
  private readonly bus: GainNode;

  constructor(private readonly ctx: AudioContext, out: AudioNode) {
    this.bus = ctx.createGain();
    this.tone = ctx.createBiquadFilter();
    this.tone.type = 'lowpass';
    this.tone.frequency.value = 18000;
    this.tone.connect(this.bus).connect(out);
  }

  get playing(): boolean {
    return this.timer !== 0;
  }

  /** Carries on where it stopped, or from the top for a new run. */
  start(fresh: boolean): void {
    if (this.playing) return;
    if (fresh) this.step = 0;
    this.next = this.ctx.currentTime + 0.08;
    this.bus.gain.cancelScheduledValues(0);
    this.bus.gain.setTargetAtTime(1, this.ctx.currentTime, 0.05);
    this.timer = window.setInterval(() => this.fill(), 90);
    this.setZone(this.zone);
  }

  stop(): void {
    clearInterval(this.timer);
    this.timer = 0;
    this.bus.gain.cancelScheduledValues(0);
    this.bus.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
    this.stopRain();
  }

  /** In the storm the music plays behind a wall of rain. */
  setZone(zone: number, storm = zone === 4): void {
    this.zone = zone;
    this.tone.frequency.setTargetAtTime(storm ? 750 : 18000, this.ctx.currentTime, 0.8);
    if (!storm) return this.stopRain();
    if (this.rain || !this.playing) return;
    const src = this.ctx.createBufferSource();
    src.buffer = noiseBuffer(this.ctx);
    src.loop = true;
    const band = this.ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 2400;
    band.Q.value = 0.4;
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(0.09, this.ctx.currentTime, 1);
    src.connect(band).connect(gain).connect(this.bus);
    src.start();
    this.rain = { src, gain };
  }

  private stopRain(): void {
    if (!this.rain) return;
    this.rain.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.2);
    this.rain.src.stop(this.ctx.currentTime + 1);
    this.rain = undefined;
  }

  private fill(): void {
    // After a long stall, skip ahead instead of playing a pile of late notes.
    this.next = Math.max(this.next, this.ctx.currentTime);
    while (this.next < this.ctx.currentTime + AHEAD) {
      playStep({ ctx: this.ctx, out: this.tone, t: this.next, k: 1 }, this.step++, this.zone);
      this.next += STEP;
    }
  }
}
