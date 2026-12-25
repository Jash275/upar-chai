/** Small building blocks for every sound. They work on a live and on an offline context. */
export interface Stage {
  ctx: BaseAudioContext;
  out: AudioNode;
  /** Start time in context seconds. */
  t: number;
  /** Pitch factor. */
  k: number;
}

interface Tone {
  type?: OscillatorType;
  from: number;
  to?: number;
  /** Seconds. */
  dur: number;
  gain: number;
  at?: number;
  attack?: number;
  /** Share of the length that stays at full volume. */
  hold?: number;
}

/** One oscillator with a pitch slide and a falling volume. */
export function tone(s: Stage, { type = 'sine', from, to = from, dur, gain, at = 0, attack = 0.004, hold = 0 }: Tone): void {
  const t = s.t + at;
  const osc = s.ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(from * s.k, t);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, to * s.k), t + dur);
  osc.connect(fade(s, t, dur, gain, attack, hold));
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function fade(s: Stage, t: number, dur: number, gain: number, attack: number, hold: number): GainNode {
  const g = s.ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.setValueAtTime(gain, t + Math.max(attack, dur * hold));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  g.connect(s.out);
  return g;
}

const noises = new WeakMap<BaseAudioContext, AudioBuffer>();
/** One second of white noise, made once per context. */
export function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  let buffer = noises.get(ctx);
  if (!buffer) {
    buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    noises.set(ctx, buffer);
  }
  return buffer;
}

interface Hiss {
  filter: BiquadFilterType;
  from: number;
  to?: number;
  q?: number;
  dur: number;
  gain: number;
  at?: number;
  attack?: number;
  /** Share of the length that stays at full volume. */
  hold?: number;
}

/** Filtered noise: splashes, cracks, whooshes. */
export function hiss(s: Stage, { filter, from, to = from, q = 1, dur, gain, at = 0, attack = 0.003, hold = 0 }: Hiss): void {
  const t = s.t + at;
  const src = s.ctx.createBufferSource();
  src.buffer = noiseBuffer(s.ctx);
  src.loop = true;
  const f = s.ctx.createBiquadFilter();
  f.type = filter;
  f.Q.value = q;
  f.frequency.setValueAtTime(from * s.k, t);
  f.frequency.exponentialRampToValueAtTime(to * s.k, t + dur);
  src.connect(f).connect(fade(s, t, dur, gain, attack, hold));
  src.start(t, Math.random() * 0.5);
  src.stop(t + dur + 0.02);
}

const PLUCK_HZ = 220;
const plucks = new WeakMap<BaseAudioContext, AudioBuffer>();
/** A plucked string (Karplus-Strong), made once and played at other speeds for other notes. */
function pluckBuffer(ctx: BaseAudioContext): AudioBuffer {
  let buffer = plucks.get(ctx);
  if (!buffer) {
    const rate = ctx.sampleRate;
    buffer = ctx.createBuffer(1, rate * 1.4, rate);
    const data = buffer.getChannelData(0);
    const period = Math.round(rate / PLUCK_HZ);
    for (let i = 0; i < data.length; i++) {
      data[i] = i < period ? Math.random() * 2 - 1 : 0.497 * (data[i - period] + data[Math.max(0, i - period - 1)]);
    }
    for (let i = 0; i < data.length; i++) data[i] *= 1 - i / data.length;
    plucks.set(ctx, buffer);
  }
  return buffer;
}

export function pluck(s: Stage, hz: number, gain: number, at = 0): void {
  const src = s.ctx.createBufferSource();
  src.buffer = pluckBuffer(s.ctx);
  src.playbackRate.value = (hz * s.k) / PLUCK_HZ;
  const g = s.ctx.createGain();
  g.gain.value = gain;
  src.connect(g).connect(s.out);
  src.start(s.t + at);
}

/** One tooth of a music box: a pure note, a bright overtone that dies fast, and the pin letting go. */
export function box(s: Stage, hz: number, gain: number, at = 0, dur = 1.5): void {
  tone(s, { from: hz, dur, gain, at, attack: 0.003 });
  tone(s, { from: hz * 4.05, dur: dur * 0.2, gain: gain * 0.22, at, attack: 0.002 });
  hiss(s, { filter: 'highpass', from: 5000, dur: 0.012, gain: gain * 0.16, at });
}
