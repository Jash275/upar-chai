import { box, hiss, pluck, tone, type Stage } from './synth';

/** Every sound effect, by name. sounds.html plays each one. */
export const EFFECTS = {
  /** Soft wood, because it is heard at every landing. */
  bounce(s) {
    tone(s, { from: 215, to: 145, dur: 0.11, gain: 0.42 });
    tone(s, { type: 'triangle', from: 520, to: 430, dur: 0.045, gain: 0.12 });
    hiss(s, { filter: 'lowpass', from: 900, dur: 0.035, gain: 0.2 });
  },
  /** A lantern catches light. The pitch climbs with the streak. */
  lantern(s) {
    hiss(s, { filter: 'bandpass', from: 700, to: 2200, q: 1.5, dur: 0.13, gain: 0.12, attack: 0.03 });
    box(s, 587.33, 0.17, 0.05);
  },
  crack(s) {
    for (const [i, at] of [0, 0.035, 0.09, 0.16].entries()) {
      hiss(s, { filter: 'bandpass', from: 1500 - i * 260, to: 500, q: 1.6, dur: 0.07, gain: 1.1 - i * 0.18, at });
      tone(s, { type: 'triangle', from: 330 - i * 45, to: 120, dur: 0.07, gain: 0.32, at });
    }
    hiss(s, { filter: 'lowpass', from: 700, to: 200, dur: 0.3, gain: 0.3, at: 0.14, attack: 0.03 });
  },
  smoke(s) {
    hiss(s, { filter: 'lowpass', from: 1400, to: 300, dur: 0.34, gain: 0.55, attack: 0.02, hold: 0.2 });
  },
  /** The leather folds, then the air comes out. */
  bellows(s) {
    tone(s, { from: 150, to: 80, dur: 0.12, gain: 0.45 });
    hiss(s, { filter: 'bandpass', from: 380, to: 1500, q: 0.9, dur: 0.62, gain: 1, at: 0.04, attack: 0.09, hold: 0.35 });
    tone(s, { from: 170, to: 520, dur: 0.38, gain: 0.16, at: 0.05, attack: 0.05 });
  },
  spark(s) {
    hiss(s, { filter: 'bandpass', from: 1100, to: 3400, q: 1.6, dur: 0.1, gain: 0.3 });
    tone(s, { from: 520, to: 1150, dur: 0.08, gain: 0.14 });
  },
  stomp(s) {
    tone(s, { from: 240, to: 75, dur: 0.16, gain: 0.55 });
    tone(s, { from: 587, to: 1175, dur: 0.1, gain: 0.16, at: 0.03 });
    hiss(s, { filter: 'lowpass', from: 1200, dur: 0.06, gain: 0.35 });
  },
  pop(s) {
    tone(s, { from: 440, to: 1100, dur: 0.08, gain: 0.3 });
    hiss(s, { filter: 'highpass', from: 1800, dur: 0.05, gain: 0.16 });
  },
  /** Moth wings. */
  flutter(s) {
    for (let i = 0; i < 9; i++) hiss(s, { filter: 'bandpass', from: i % 2 ? 620 : 860, q: 1.8, dur: 0.045, gain: 1.5 * Math.sin(((i + 1) / 10) * Math.PI), at: i * 0.048, attack: 0.012 });
  },
  /** Toad: two throaty croaks, each a run of quick pulses. */
  croak(s) {
    for (const [start, n] of [[0, 7], [0.25, 11]]) {
      for (let i = 0; i < n; i++) tone(s, { type: 'sawtooth', from: 128 + i * 3, to: 96, dur: 0.026, gain: 0.34, at: start + i * 0.021 });
    }
  },
  /** Bat. */
  squeak(s) {
    for (const [at, hz] of [[0, 2700], [0.09, 3100], [0.2, 2900]]) tone(s, { from: hz, to: hz * 1.35, dur: 0.06, gain: 0.15, at, attack: 0.01 });
  },
  /** Frost wisp: ice that settles and cracks. */
  ice(s) {
    for (const [i, at] of [0, 0.05, 0.13, 0.17, 0.29, 0.36].entries()) {
      hiss(s, { filter: 'highpass', from: 4200, dur: 0.022, gain: 0.3, at });
      tone(s, { from: 2100 + ((i * 7) % 5) * 520, dur: 0.16, gain: 0.05, at });
    }
  },
  /** Leaky pipe: three drips for the warning, then the spray while it is live. */
  pipe(s) {
    for (const [i, at] of [0, 0.13, 0.25].entries()) tone(s, { from: 700 + i * 130, to: 1500 + i * 160, dur: 0.055, gain: 0.24, at });
    hiss(s, { filter: 'bandpass', from: 3000, to: 2200, q: 0.7, dur: 0.95, gain: 0.34, at: 0.35, attack: 0.03, hold: 0.85 });
    hiss(s, { filter: 'lowpass', from: 700, to: 500, dur: 0.95, gain: 0.3, at: 0.35, attack: 0.05, hold: 0.85 });
  },
  rumble(s) {
    hiss(s, { filter: 'lowpass', from: 180, to: 320, dur: 0.85, gain: 1.6, attack: 0.3, hold: 0.6 });
  },
  /** The cloud lets go: a clap, a long roll, and the water. */
  thunder(s) {
    hiss(s, { filter: 'bandpass', from: 1300, to: 500, q: 0.6, dur: 0.16, gain: 0.8 });
    hiss(s, { filter: 'lowpass', from: 800, to: 80, dur: 1.9, gain: 1.1, at: 0.03, hold: 0.15 });
    hiss(s, { filter: 'bandpass', from: 2300, to: 1700, q: 0.5, dur: 0.8, gain: 0.22, at: 0.05, attack: 0.05, hold: 0.6 });
  },
  /** Water on fire. */
  hit(s) {
    tone(s, { from: 170, to: 60, dur: 0.2, gain: 0.5 });
    hiss(s, { filter: 'highpass', from: 2400, to: 5200, dur: 0.5, gain: 0.32, at: 0.02, hold: 0.15 });
    tone(s, { type: 'triangle', from: 440, to: 311, dur: 0.2, gain: 0.22, at: 0.03 });
  },
  firefly(s) {
    tone(s, { from: 1175, to: 1200, dur: 0.07, gain: 0.13 });
    tone(s, { from: 1760, to: 1790, dur: 0.16, gain: 0.13, at: 0.05 });
  },
  pickup(s) {
    for (const [i, hz] of [587, 698, 880, 1175].entries()) box(s, hz, 0.2, i * 0.07);
  },
  /** Oil: two slow glugs, and the flame breathes in. */
  oil(s) {
    for (const [i, at] of [0, 0.12].entries()) tone(s, { from: 190 + i * 60, to: 400 + i * 80, dur: 0.1, gain: 0.35, at, attack: 0.02 });
    hiss(s, { filter: 'lowpass', from: 260, to: 1300, dur: 0.55, gain: 0.8, at: 0.2, attack: 0.18, hold: 0.45 });
    box(s, 880, 0.14, 0.42);
  },
  shield(s) {
    for (const [hz, dur] of [[1760, 0.5], [2790, 0.34], [4180, 0.2]]) tone(s, { from: hz, dur, gain: 0.11 });
    hiss(s, { filter: 'highpass', from: 4000, dur: 0.02, gain: 0.2 });
  },
  /** Fuse, rush, and a few far crackles. */
  firework(s) {
    hiss(s, { filter: 'bandpass', from: 500, to: 1900, q: 0.8, dur: 2.2, gain: 0.42, attack: 0.08, hold: 0.8 });
    tone(s, { from: 420, to: 1500, dur: 1.9, gain: 0.05, attack: 0.2, hold: 0.7 });
    for (let i = 0; i < 9; i++) hiss(s, { filter: 'highpass', from: 3000, dur: 0.03, gain: 0.2, at: 0.15 + i * 0.21 + (i % 3) * 0.04 });
  },
  streak(s) {
    for (const [i, hz] of [698, 880, 1047, 1397].entries()) box(s, hz, 0.17, i * 0.065);
  },
  learned(s) {
    pluck(s, 587.33, 0.32);
    pluck(s, 880, 0.32, 0.1);
  },
  tick(s) {
    tone(s, { type: 'triangle', from: 640, to: 430, dur: 0.05, gain: 0.26 });
  },
  /** The flame goes out: a breath, and the last notes of the music box running down. */
  out(s) {
    hiss(s, { filter: 'bandpass', from: 1500, to: 260, q: 0.8, dur: 0.75, gain: 0.75, attack: 0.03, hold: 0.1 });
    for (const [i, hz] of [880, 698.46, 587.33, 440].entries()) box(s, hz, 0.2 - i * 0.02, 0.18 + i * 0.17 + i * i * 0.035);
  },
} satisfies Record<string, (s: Stage) => void>;

export type EffectName = keyof typeof EFFECTS;
