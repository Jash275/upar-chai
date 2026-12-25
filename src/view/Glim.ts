import type Phaser from 'phaser';
import type { LookId } from '../names';
import { clamp, lerp } from '../sim/geometry';
import { FIELD_W, PLAYER } from '../sim/tuning';
import { flameShapes, type Face } from './flame';
import { image } from './sprites';

/** Drawn size and light radius for each size of flame, from out to full. */
const SIZE = [0.5, 0.8, 0.97, 1.14];
const LIGHT = [0, 230, 310, 400];

export interface Mood {
  vx: number;
  vy: number;
  flame: number;
  safe: number;
  /** Close to falling off the bottom. */
  scared: boolean;
  dead: boolean;
  firework: boolean;
  /** 1 asleep in the embers, 0 awake. */
  sleep: number;
  /** Drawn size, 1 in play. */
  size: number;
}

/** Damped spring. */
class Spring {
  value = 0;
  speed = 0;
  constructor(private readonly stiffness: number, private readonly damping: number) {}
  update(target: number, dt: number): number {
    this.speed += ((target - this.value) * this.stiffness - this.speed * this.damping) * dt;
    this.value += this.speed * dt;
    return this.value;
  }
}

const tint = new Map<string, number>();
const number = (hex: string): number => {
  let n = tint.get(hex);
  if (n === undefined) tint.set(hex, (n = parseInt(hex.slice(1), 16)));
  return n;
};

/** The player: a living flame, drawn anew every frame, and the light it gives. */
export class Glim {
  private readonly bodies: Phaser.GameObjects.Graphics[];
  private readonly lights: Phaser.GameObjects.Image[];
  private readonly smoke: Phaser.GameObjects.Graphics;
  private readonly squash = new Spring(620, 17);
  private readonly lag = new Spring(210, 11);
  private look: LookId = 'ember';
  private shown = PLAYER.maxFlame;
  /** Seconds since the flame went out. */
  private out = 0;
  private time = 0;

  constructor(scene: Phaser.Scene, depth: number, lightDepth: number, smokeDepth: number) {
    // Two copies, so half the flame shows on each edge while it wraps around.
    this.bodies = [0, 1].map(() => scene.add.graphics().setDepth(depth));
    this.lights = [0xff8420, 0xffb03a].map((color) => image(scene, 'game', 'glow', lightDepth).setTint(color).setBlendMode('ADD'));
    this.smoke = scene.add.graphics().setDepth(smokeDepth);
  }

  wear(look: LookId): void {
    this.look = look;
  }

  land(): void {
    this.squash.speed = -9;
  }

  jolt(): void {
    this.squash.speed = -6;
    this.lag.speed += 260;
  }

  reset(): void {
    this.shown = PLAYER.maxFlame;
    this.out = 0;
    this.smoke.clear();
  }

  update(x: number, y: number, mood: Mood, floor: number, seconds: number): void {
    // Two half steps keep the springs stable on slow frames.
    for (let i = 0; i < 2; i++) {
      const dt = Math.min(seconds, 0.05) / 2;
      this.squash.update(0, dt);
      this.lag.update((-mood.vx / PLAYER.maxVx) * 24, dt);
    }
    this.time += seconds;
    this.shown = lerp(this.shown, mood.flame, 1 - Math.exp(-9 * seconds));
    this.out = mood.dead ? this.out + seconds : 0;

    const low = Math.floor(this.shown);
    const at = (table: number[]) => lerp(table[low], table[Math.min(low + 1, table.length - 1)], this.shown - low);
    const alive = Math.max(0, 1 - this.out / 0.45);
    const size = at(SIZE) * mood.size * alive * (1 - 0.24 * mood.sleep);
    const stretch = clamp(this.squash.value + (mood.vy / 1500) * (1 - mood.sleep) - 0.75 * mood.sleep, -1.3, 1);
    const blink = mood.safe > 0 && Math.floor(mood.safe * 9) % 2 === 1;
    const face: Face = mood.sleep > 0.5 ? 'sleep' : mood.dead || mood.safe > PLAYER.safeTime - 0.5 ? 'hit' : mood.firework ? 'joy' : mood.scared ? 'scared' : mood.vy >= -60 ? 'rise' : 'fall';
    const shapes = alive > 0 ? flameShapes({ look: this.look, face, time: mood.sleep > 0.5 ? this.time * 0.35 : this.time, lag: this.lag.value, stretch, gaze: clamp(mood.vx / 260, -1, 1) }) : [];

    this.bodies.forEach((g, i) => {
      const copyX = i === 0 ? x : x < FIELD_W / 2 ? x + FIELD_W : x - FIELD_W;
      g.clear().setVisible(i === 0 || Math.abs(copyX - FIELD_W / 2) < FIELD_W / 2 + 50);
      if (!g.visible) return;
      g.setPosition(copyX, y).setScale(size * (1 - this.squash.value * 0.35), size * (1 + this.squash.value * 0.35)).setAlpha(blink ? 0.4 : 1);
      for (const { color, points, line } of shapes) {
        if (line) g.lineStyle(line, number(color)).beginPath().moveTo(points[0], points[1]);
        else g.fillStyle(number(color)).beginPath().moveTo(points[0], points[1]);
        for (let k = 2; k < points.length; k += 2) g.lineTo(points[k], points[k + 1]);
        if (line) g.strokePath();
        else g.closePath().fillPath();
      }
    });

    const flicker = 1 + Math.sin(this.time * 9) * 0.012 + Math.sin(this.time * 14.7) * 0.01;
    const light = at(LIGHT) * alive * flicker * lerp(1, 0.8, mood.sleep) * mood.size;
    this.lights[0].setPosition(x, y - 34).setDisplaySize(light * 2, light * 2).setAlpha(0.42);
    this.lights[1].setPosition(x, y - 34).setDisplaySize(light * 0.95, light * 0.95).setAlpha(0.38);
    this.drawSmoke(x, Math.min(y - 20, floor));
  }

  /** One thin line that climbs from where the flame was, and fades. */
  private drawSmoke(x: number, y: number): void {
    const g = this.smoke.clear();
    if (this.out <= 0.1) return;
    const t = this.out - 0.1;
    const long = Math.min(300, t * 330);
    const fade = clamp(2.4 - t, 0, 1);
    let [px, py] = [x, y];
    for (let i = 1; i <= 26; i++) {
      const u = i / 26;
      const nx = x + Math.sin(u * 7 - t * 3.2) * 16 * u;
      const ny = y - long * u;
      g.lineStyle(lerp(5, 1.5, u), 0xcfcbe8, fade * 0.75 * (1 - u)).lineBetween(px, py, nx, ny);
      [px, py] = [nx, ny];
    }
  }
}
