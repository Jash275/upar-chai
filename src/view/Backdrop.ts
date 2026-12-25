import type Phaser from 'phaser';
import { FIELD_W, PX_PER_M, ZONES } from '../sim/tuning';
import { INK, zoneBlend } from './inks';
import { image, Pool, type Atlas } from './sprites';

const SKY = -100;
const FAR = -90;
const NEAR = -80;
export const SIDES = 50;
const WALL_H = 720;
const SIDE = { w: 480, h: 720 };

/** Stable random number for scenery, 0 to 1. Scenery is not part of the simulation. */
const noise = (n: number) => {
  const v = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return v - Math.floor(v);
};
const ROOFTOPS = ZONES.findIndex((z) => z.id === 'rooftops');
/** shortcut: two backdrops cover all zones until Phase 4 draws the other five. */
const themeOf = (zone: number): Atlas => (zone >= ROOFTOPS ? 'rooftops' : 'gully');

interface View {
  /** World y (up) of the screen bottom, and visible size in units. */
  bottom: number;
  w: number;
  h: number;
}

export class Backdrop {
  private readonly pieces: Pool<Phaser.GameObjects.Image>;
  private readonly sides: Pool<Phaser.GameObjects.Image>;
  private readonly rays: Phaser.GameObjects.Graphics;
  private readonly edges: Phaser.GameObjects.Graphics;

  constructor(private readonly scene: Phaser.Scene) {
    const make = (depth: number) => () => image(scene, 'gully', 'wall', depth);
    this.pieces = new Pool(make(NEAR));
    this.sides = new Pool(make(SIDES));
    this.edges = scene.add.graphics().setDepth(SIDES + 1);
    this.rays = this.drawRays();
  }

  /** Matchbox sunburst behind the tapri. */
  private drawRays(): Phaser.GameObjects.Graphics {
    const g = this.scene.add.graphics().setDepth(SKY).setPosition(FIELD_W / 2, -40);
    g.fillStyle(INK.tint1);
    const n = 22;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const b = a + Math.PI / n;
      g.fillTriangle(0, 0, Math.cos(a) * 1500, Math.sin(a) * 1500, Math.cos(b) * 1500, Math.sin(b) * 1500);
    }
    return g;
  }

  update(view: View, metres: number): void {
    this.rays.setAlpha(Math.max(0, 1 - metres / 45));
    const { from, to, t } = zoneBlend(metres);
    const [a, b] = [themeOf(from), themeOf(to)];
    if (a === b) this.drawTheme(b, view, 1);
    else {
      if (t < 1) this.drawTheme(a, view, 1 - t);
      if (t > 0) this.drawTheme(b, view, t);
    }
    this.pieces.sweep();
    this.drawSides(view);
  }

  private drawTheme(theme: Atlas, view: View, alpha: number): void {
    if (theme === 'gully') {
      this.repeat(view, 0.3, WALL_H, 0, (row, y) => this.place(1000 + row, theme, 'wall', 0, y, NEAR, alpha));
      this.repeat(view, 0.3, WALL_H, 330, (row, y) => this.place(2000 + row, theme, 'wall', FIELD_W, y, NEAR, alpha, true));
      this.repeat(view, 0.18, 520, 420, (row, y) => this.place(3000 + row, theme, 'wires', noise(row) > 0.5 ? 0 : FIELD_W, y, FAR, alpha, noise(row) <= 0.5));
      return;
    }
    // A low sun that hardly moves, then roofs that rise into view one behind the other.
    this.place(5000, theme, 'sun', 90, view.bottom + view.h * 0.42 + 120, SKY + 1, alpha);
    const f = 0.32;
    const gap = 300;
    const origin = ZONES[ROOFTOPS].from * PX_PER_M;
    const scroll = (view.bottom - origin) * f;
    const first = Math.floor((scroll - 200) / gap) - 1;
    for (let i = first; i * gap < scroll + view.h + 1500; i++) {
      const top = i * gap + noise(i) * 120 + 260;
      if (top < scroll || top - 1440 > scroll + view.h) continue;
      // Only roofs that have come into view: anything taller would be a wall across the sky.
      if (top > scroll + view.h * 0.8) continue;
      const left = i % 2 === 0;
      const x = left ? -50 + noise(i + 40) * 90 : FIELD_W - 190 - noise(i + 40) * 90;
      this.place(6000 + i, theme, noise(i + 9) > 0.45 ? 'tower_tank' : 'tower_dish', x, view.bottom + top - scroll - 1440, FAR - i * 0.01, alpha);
    }
  }

  /** Rows of a layer that scrolls at a fraction of the world's speed. Gives each row's bottom in world y. */
  private repeat(view: View, speed: number, every: number, offset: number, draw: (row: number, y: number) => void): void {
    const scroll = view.bottom * speed;
    for (let row = Math.floor((scroll - offset) / every) - 1; row * every + offset < scroll + view.h; row++) {
      draw(row, view.bottom + row * every + offset - scroll);
    }
  }

  private place(id: number, atlas: Atlas, frame: string, x: number, y: number, depth: number, alpha: number, flip = false): void {
    this.pieces.get(id).setTexture(atlas, frame).setOrigin(flip ? 1 : 0, 1).setFlipX(flip).setPosition(x, -y).setDepth(depth).setAlpha(alpha);
  }

  /** The city continues beside the playfield, in front of anything that wraps around the edge. */
  private drawSides(view: View): void {
    const side = (view.w - FIELD_W) / 2;
    this.edges.clear();
    if (side < 1) return this.sides.sweep();
    const first = Math.floor(view.bottom / SIDE.h);
    for (let row = first; row * SIDE.h < view.bottom + view.h; row++) {
      const atlas = row * SIDE.h >= ZONES[ROOFTOPS].from * PX_PER_M ? 'rooftops' : 'gully';
      for (let col = 0; col * SIDE.w < side; col++) {
        for (const right of [false, true]) {
          this.sides
            .get((row + 50) * 100 + col * 2 + Number(right))
            .setTexture(atlas, 'side')
            .setOrigin(right ? 0 : 1, 1)
            .setFlipX(right !== (row % 2 === 0))
            .setPosition(right ? FIELD_W + col * SIDE.w : -col * SIDE.w, -row * SIDE.h);
        }
      }
    }
    this.sides.sweep();
    this.edges.lineStyle(5, INK.ink);
    for (const x of [-2.5, FIELD_W + 2.5]) this.edges.lineBetween(x, -view.bottom + 10, x, -view.bottom - view.h - 10);
  }
}
