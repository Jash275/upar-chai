import { hiss, noiseBuffer, pluck, tone, type Stage } from './synth';

const BPM = 104;
/** Eighth notes. Two bars of four beats make one line of the tune. */
const STEP = 60 / BPM / 2;
const AHEAD = 0.3;
const SA = 261.63;
/** Semitones above Sa for the notes Sa Re Ga Ma Pa Dha Ni Sa. */
const SCALE = [0, 2, 4, 5, 7, 9, 10, 12, 14, 16];

/** Tune in scale steps, one entry per eighth note, null is a rest. Four lines of 16. */
const TUNE: (number | null)[] = [
  4, null, 4, 5, 4, null, 2, null, 1, null, 2, 3, 2, null, null, null,
  2, null, 3, 4, 5, null, 4, null, 3, 2, 1, null, 0, null, null, null,
  7, null, 7, 6, 5, null, 4, null, 5, 6, 5, 4, 3, null, 2, null,
  4, null, 3, 2, 1, null, 2, null, 0, null, 0, null, 0, null, null, null,
];
const REPLY: (number | null)[] = [null, null, 7, null, null, 8, null, 7, null, null, 6, null, 7, null, 9, 8];
/** Keherwa, the eight-beat groove of film songs: dha ge na ti, na ka dhi na. */
const LOW = [1, 0.6, 0, 0, 0, 0, 0.8, 0];
const HIGH = [1, 0, 0.8, 0.45, 0.7, 0.35, 0.8, 0.7];

const hz = (note: number, octave = 0) => SA * 2 ** (SCALE[note] / 12 + octave);

/** Plays one eighth note of the loop. Layers join as the climb goes on. */
export function playStep(s: Stage, step: number, zone: number): void {
  const beat = step % 8;
  const note = TUNE[step % TUNE.length];
  if (note !== null) pluck(s, hz(note), 0.5);
  // Dayan: a short ringing tap.
  if (HIGH[beat]) tone(s, { from: 415, to: 392, dur: 0.11, gain: 0.13 * HIGH[beat] });
  // Bayan: the low drum that bends.
  if (zone >= 1 && LOW[beat]) tone(s, { from: 92, to: 66, dur: 0.3, gain: 0.5 * LOW[beat] });
  // Ghungroo.
  if (zone >= 2 && beat % 2) hiss(s, { filter: 'highpass', from: 7000, dur: 0.05, gain: 0.09 });
  // Harmonium chord, breathing once a bar.
  if (zone >= 3 && beat === 0) {
    const root = step % 32 < 16 ? 0 : 3;
    for (const n of [root, root + 2, root + 4]) tone(s, { type: 'triangle', from: hz(n, -1), dur: STEP * 7.6, gain: 0.05, attack: 0.3 });
  }
  const answer = REPLY[step % REPLY.length];
  if (zone >= 5 && answer !== null) pluck(s, hz(answer, 1), 0.2);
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

  /** In the monsoon the band plays behind a wall of rain. */
  setZone(zone: number, monsoon = zone === 4): void {
    this.zone = zone;
    this.tone.frequency.setTargetAtTime(monsoon ? 750 : 18000, this.ctx.currentTime, 0.8);
    if (!monsoon) return this.stopRain();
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
