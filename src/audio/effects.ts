import { hiss, pluck, tone, type Stage } from './synth';

/** Every sound effect, by name. sounds.html plays each one. */
export const EFFECTS = {
  bounce(s) {
    tone(s, { from: 260, to: 520, dur: 0.13, gain: 0.34 });
    tone(s, { type: 'triangle', from: 1300, to: 900, dur: 0.05, gain: 0.12 }); // the clink of glass
  },
  tin(s) {
    for (const [i, hz] of [420, 640, 1130, 1790].entries()) tone(s, { type: 'square', from: hz, to: hz * 0.8, dur: 0.16 + i * 0.03, gain: 0.05 });
    hiss(s, { filter: 'highpass', from: 2500, dur: 0.14, gain: 0.3 });
    hiss(s, { filter: 'bandpass', from: 900, q: 3, dur: 0.2, gain: 0.3, at: 0.07 });
  },
  cloud(s) {
    hiss(s, { filter: 'lowpass', from: 1400, to: 300, dur: 0.34, gain: 0.55, attack: 0.02, hold: 0.2 });
  },
  cooker(s) {
    hiss(s, { filter: 'bandpass', from: 3200, to: 4600, q: 7, dur: 0.75, gain: 0.55, attack: 0.03, hold: 0.6 });
    tone(s, { from: 1850, to: 2500, dur: 0.7, gain: 0.1, attack: 0.05, hold: 0.6 });
    tone(s, { from: 180, to: 700, dur: 0.3, gain: 0.3 });
  },
  shot(s) {
    tone(s, { from: 1100, to: 380, dur: 0.1, gain: 0.2 });
    hiss(s, { filter: 'bandpass', from: 1800, to: 700, q: 2, dur: 0.07, gain: 0.16 });
  },
  stomp(s) {
    tone(s, { from: 240, to: 70, dur: 0.16, gain: 0.55 });
    tone(s, { from: 700, to: 1500, dur: 0.09, gain: 0.2, at: 0.03 });
    hiss(s, { filter: 'lowpass', from: 1200, dur: 0.06, gain: 0.35 });
  },
  pop(s) {
    tone(s, { from: 500, to: 1250, dur: 0.08, gain: 0.32 });
    hiss(s, { filter: 'highpass', from: 1800, dur: 0.05, gain: 0.18 });
  },
  hit(s) {
    tone(s, { type: 'triangle', from: 2100, to: 1500, dur: 0.22, gain: 0.26 });
    tone(s, { from: 160, to: 60, dur: 0.22, gain: 0.5 });
    // Chai going over the brim.
    for (let i = 0; i < 5; i++) hiss(s, { filter: 'bandpass', from: 700 + i * 260, to: 420, q: 5, dur: 0.12, gain: 0.35, at: 0.05 + i * 0.05 });
  },
  biscuit(s) {
    hiss(s, { filter: 'highpass', from: 3000, dur: 0.03, gain: 0.13 });
    tone(s, { type: 'triangle', from: 990, dur: 0.07, gain: 0.17 });
    tone(s, { type: 'triangle', from: 1480, dur: 0.12, gain: 0.17, at: 0.055 });
  },
  pickup(s) {
    for (const [i, hz] of [523, 659, 784, 1047].entries()) pluck(s, hz, 0.45, i * 0.065);
  },
  kettle(s) {
    hiss(s, { filter: 'bandpass', from: 500, to: 1500, q: 4, dur: 0.6, gain: 0.7, attack: 0.05, hold: 0.6 });
    for (let i = 0; i < 4; i++) tone(s, { from: 320 + i * 70, to: 460 + i * 90, dur: 0.1, gain: 0.18, at: 0.08 + i * 0.1 });
  },
  saucer(s) {
    for (const [hz, dur] of [[2350, 0.45], [3720, 0.3], [5100, 0.18]]) tone(s, { from: hz, dur, gain: 0.13 });
    hiss(s, { filter: 'highpass', from: 4000, dur: 0.02, gain: 0.25 });
  },
  rocket(s) {
    hiss(s, { filter: 'bandpass', from: 500, to: 1700, q: 0.8, dur: 2.2, gain: 0.45, attack: 0.08, hold: 0.8 });
    tone(s, { type: 'sawtooth', from: 110, to: 330, dur: 2.1, gain: 0.06, attack: 0.1, hold: 0.8 });
  },
  caw(s) {
    for (const at of [0, 0.24]) {
      tone(s, { type: 'sawtooth', from: 620, to: 430, dur: 0.2, gain: 0.2, at, attack: 0.02, hold: 0.6 });
      hiss(s, { filter: 'bandpass', from: 1500, to: 1000, q: 3, dur: 0.2, gain: 0.5, at, attack: 0.02, hold: 0.6 });
    }
  },
  /** Crackle for the warning, then a buzz while the wire is live. */
  buzz(s) {
    for (const at of [0, 0.12, 0.2, 0.3]) hiss(s, { filter: 'highpass', from: 3500, dur: 0.025, gain: 0.25, at });
    tone(s, { type: 'sawtooth', from: 100, dur: 0.95, gain: 0.13, at: 0.35, attack: 0.02, hold: 0.9 });
    tone(s, { type: 'square', from: 202, dur: 0.95, gain: 0.05, at: 0.35, attack: 0.02, hold: 0.9 });
  },
  rumble(s) {
    hiss(s, { filter: 'lowpass', from: 180, to: 320, dur: 0.85, gain: 1.6, attack: 0.3, hold: 0.6 });
  },
  thunder(s) {
    hiss(s, { filter: 'highpass', from: 900, dur: 0.12, gain: 0.5 });
    hiss(s, { filter: 'lowpass', from: 900, to: 90, dur: 1.8, gain: 1, at: 0.02, hold: 0.15 });
  },
  streak(s) {
    for (const [i, hz] of [784, 988, 1175, 1568].entries()) tone(s, { type: 'triangle', from: hz, dur: 0.14, gain: 0.19, at: i * 0.06 });
  },
  learned(s) {
    pluck(s, 659, 0.45);
    pluck(s, 988, 0.45, 0.09);
  },
  tick(s) {
    tone(s, { type: 'triangle', from: 900, to: 600, dur: 0.045, gain: 0.25 });
  },
  over(s) {
    for (const [i, hz] of [392, 330, 294, 196].entries()) pluck(s, hz, 0.6, i * 0.16);
    // The glass rolls to a stop.
    for (let i = 0; i < 5; i++) tone(s, { type: 'triangle', from: 1700 - i * 90, dur: 0.07, gain: 0.14 - i * 0.02, at: 0.1 + i * i * 0.035 });
  },
} satisfies Record<string, (s: Stage) => void>;

export type EffectName = keyof typeof EFFECTS;
