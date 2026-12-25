import type Phaser from 'phaser';
import { clamp, lerp } from '../sim/geometry';
import { PLAYER } from '../sim/tuning';
import { INK } from './inks';
import type { GlassId } from '../names';
import { image } from './sprites';

/** Glass sprite: 56 x 54, its base sits LEG above the feet. */
const LEG = 11;
const TOP = -LEG - 52;
/** Inside of the glass in sprite space: y of the brim, y of the floor. */
const BRIM = 9;
const FLOOR = 46;
const FULL = 14;
const wall = (y: number) => 23 - ((y - 7) * 6) / 41 - 1.5;

export interface Mood {
  vx: number;
  vy: number;
  chai: number;
  safe: number;
  /** Close to falling off the bottom. */
  scared: boolean;
  dead: boolean;
  rocket: boolean;
  idle: boolean;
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

/** The player: a cutting-chai glass whose liquid really moves. */
export class Glass {
  private readonly bodies: { root: Phaser.GameObjects.Container; legs: Phaser.GameObjects.Graphics; chai: Phaser.GameObjects.Graphics; face: Phaser.GameObjects.Image; back: Phaser.GameObjects.Image; front: Phaser.GameObjects.Image }[];
  private readonly squash = new Spring(620, 17);
  private readonly tilt = new Spring(170, 5.5);
  private readonly slosh = new Spring(420, 5);
  private level = 1;
  private spin = 0;
  private time = 0;

  constructor(scene: Phaser.Scene, depth: number) {
    // Two copies, so half the glass shows on each edge while it wraps around.
    this.bodies = [0, 1].map(() => {
      const at = (frame: string) => image(scene, 'game', frame, 0).setOrigin(0.5, 0).setPosition(0, TOP);
      const [back, front] = [at('glass_back_cutting'), at('glass_front_cutting')];
      const legs = scene.add.graphics();
      const chai = scene.add.graphics();
      const face = image(scene, 'game', 'face_rise', 0).setPosition(0, TOP + 30);
      const root = scene.add.container(0, 0, [legs, back, chai, front, face]).setDepth(depth);
      return { root, legs, chai, face, back, front };
    });
  }

  wear(glass: GlassId): void {
    for (const b of this.bodies) {
      b.back.setFrame(`glass_back_${glass}`);
      b.front.setFrame(`glass_front_${glass}`);
    }
  }

  land(): void {
    this.squash.speed = -7.5;
    this.slosh.speed += 5;
    this.tilt.speed += this.tilt.value > 0 ? -3 : 3;
  }

  jolt(): void {
    this.slosh.speed += 11;
    this.tilt.speed += 7;
  }

  reset(): void {
    this.level = 1;
    this.spin = 0;
  }

  update(x: number, y: number, mood: Mood, fieldW: number, seconds: number): void {
    // Two half steps keep the springs stable on slow frames.
    for (let i = 0; i < 2; i++) {
      const dt = Math.min(seconds, 0.05) / 2;
      this.squash.update(0, dt);
      this.tilt.update((mood.vx / PLAYER.maxVx) * 0.55, dt);
      this.slosh.update(0, dt);
    }
    this.time += seconds;
    this.level = lerp(this.level, mood.chai / PLAYER.maxChai, 1 - Math.exp(-9 * seconds));
    this.spin = mood.dead ? this.spin + seconds * 5 : 0;

    const breath = mood.idle ? Math.sin(this.time * 2.4) * 0.018 : 0;
    const stretch = clamp(this.squash.value + (mood.idle ? breath : mood.vy / 11000), -0.32, 0.22);
    const lean = (mood.vx / PLAYER.maxVx) * 0.17;
    const blink = mood.safe > 0 && Math.floor(mood.safe * 9) % 2 === 1;
    const face = mood.dead || mood.safe > PLAYER.safeTime - 0.5 ? 'face_hit' : mood.rocket ? 'face_rocket' : mood.scared ? 'face_scared' : mood.vy >= -60 ? 'face_rise' : 'face_fall';

    this.bodies.forEach((b, i) => {
      const copyX = i === 0 ? x : x < fieldW / 2 ? x + fieldW : x - fieldW;
      b.root.setVisible(i === 0 || Math.abs(copyX - fieldW / 2) < fieldW / 2 + 40);
      if (!b.root.visible) return;
      b.root.setPosition(copyX, y).setScale((1 - stretch * 0.75) * mood.size, (1 + stretch) * mood.size).setRotation(lean + this.spin).setAlpha(blink ? 0.35 : 1);
      b.face.setFrame(face).setX(clamp(mood.vx / 160, -2.5, 2.5));
      this.drawLegs(b.legs, mood);
      this.drawChai(b.chai, lean + this.spin);
    });
  }

  private drawLegs(g: Phaser.GameObjects.Graphics, mood: Mood): void {
    const rising = !mood.idle && mood.vy > 120;
    const spread = mood.idle ? 8 : rising ? 5 : 11;
    const foot = rising ? 3 : 0;
    const kick = clamp(-mood.vx / 90, -5, 5);
    g.clear().lineStyle(4, INK.ink).fillStyle(INK.ink);
    for (const side of [-1, 1]) {
      const fx = side * spread + kick;
      g.lineBetween(side * 7, -LEG - 1, fx, foot - 2);
      g.fillEllipse(fx + side * 2, foot - 2, 10, 5);
    }
  }

  private drawChai(g: Phaser.GameObjects.Graphics, turned: number): void {
    g.clear();
    if (this.level < 0.02) return;
    const surface = lerp(FLOOR, FULL, this.level);
    // Undo the lean of the glass, so the surface answers to gravity and not to the glass.
    const slope = clamp(this.tilt.value + Math.sin(turned), -0.6, 0.6);
    const ripple = clamp(this.slosh.value * 14, -5, 5);
    const at = (u: number) => clamp(surface - u * wall(surface) * slope + ripple * Math.cos(u * Math.PI) * 0.6, BRIM, FLOOR - 1);
    const trace = (thickness: number, dir: 1 | -1) => {
      for (let i = -5; i <= 5; i++) {
        const u = (i * dir) / 5;
        const y = at(u);
        g.lineTo(u * wall(y), Math.min(y + thickness, FLOOR) + TOP);
      }
    };
    g.fillStyle(INK.chai).beginPath().moveTo(-wall(FLOOR), FLOOR + TOP);
    trace(0, 1);
    g.lineTo(wall(FLOOR), FLOOR + TOP).closePath().fillPath();
    g.fillStyle(INK.foam).beginPath().moveTo(-wall(at(-1)), at(-1) + TOP);
    trace(0, 1);
    trace(3.2, -1);
    g.closePath().fillPath();
  }
}
