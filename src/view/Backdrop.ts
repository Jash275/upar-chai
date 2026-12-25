import type Phaser from 'phaser';
import { FIELD_W, PX_PER_M, ZONES, zoneIndexAt } from '../sim/tuning';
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
type Theme = (typeof ZONES)[number]['id'];
const startOf = (id: Theme) => ZONES.find((z) => z.id === id)!.from * PX_PER_M;
/** The city beside the playfield, by zone. */
const SIDE_ART: Record<Theme, [Atlas, string]> = {
  gully: ['gully', 'side'], chawl: ['chawl', 'side'], rooftops: ['rooftops', 'side'], construction: ['construction', 'side'],
  monsoon: ['sky', 'side_cloud'], patang: ['sky', 'side_cloud'], orbit: ['sky', 'side_space'],
};
const FIREWORK = { every: 1.7, life: 1.2, rays: 14 };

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
  /** Rain and fireworks. */
  private readonly weather: Phaser.GameObjects.Graphics;
  private time = 0;

  constructor(private readonly scene: Phaser.Scene, private readonly calm: () => boolean) {
    const make = (depth: number) => () => image(scene, 'gully', 'wall', depth);
    this.pieces = new Pool(make(NEAR));
    this.sides = new Pool(make(SIDES));
    this.edges = scene.add.graphics().setDepth(SIDES + 1);
    this.weather = scene.add.graphics().setDepth(NEAR + 1);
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

  update(view: View, metres: number, wind: number, dt: number): void {
    this.time += dt;
    this.weather.clear();
    this.rays.setAlpha(Math.max(0, 1 - metres / 45));
    const { from, to, t } = zoneBlend(metres);
    if (t < 1) this.drawTheme(from, view, 1 - t, wind);
    if (t > 0) this.drawTheme(to, view, t, wind);
    this.pieces.sweep();
    this.drawSides(view);
  }

  private drawTheme(zone: number, view: View, alpha: number, wind: number): void {
    const theme = ZONES[zone].id;
    const base = zone * 10000;
    const edges = (atlas: Atlas, frame: string, every: number, flipOffset: number) => {
      this.repeat(view, 0.3, every, 0, (row, y) => this.place(base + 1000 + row, atlas, frame, 0, y, NEAR, alpha));
      this.repeat(view, 0.3, every, flipOffset, (row, y) => this.place(base + 2000 + row, atlas, frame, FIELD_W, y, NEAR, alpha, true));
    };
    // Loose things in the sky, at a steady but uneven spacing.
    const scatter = (id: number, frame: string, speed: number, every: number, width: number, depth: number, scale = 1, drift = 0) =>
      this.repeat(view, speed, every, 0, (row, y) => {
        const n = noise(row * 3 + id);
        const x = n * (FIELD_W + width * 0.6) - width * 0.8 + Math.sin(this.time * 0.25 + row) * drift;
        this.place(base + id * 500 + row, 'sky', frame, x, y + noise(row + id) * every * 0.4, depth, alpha).setScale((1 / 1.5) * scale);
      });
    switch (theme) {
      case 'gully':
        edges('gully', 'wall', WALL_H, 330);
        this.repeat(view, 0.18, 520, 420, (row, y) => this.place(base + 3000 + row, 'gully', 'wires', noise(row) > 0.5 ? 0 : FIELD_W, y, FAR, alpha, noise(row) <= 0.5));
        return;
      case 'chawl':
        edges('chawl', 'wall', WALL_H, 120);
        this.repeat(view, 0.18, 360, 200, (row, y) => this.place(base + 3000 + row, 'chawl', 'wash', noise(row) > 0.5 ? 60 : FIELD_W - 60, y, FAR, alpha, noise(row) <= 0.5));
        return;
      case 'rooftops':
        return this.drawRoofs(base, view, alpha);
      case 'construction':
        edges('construction', 'scaffold', WALL_H, 300);
        this.repeat(view, 0.12, 1500, 300, (row, y) => this.place(base + 3000 + row, 'construction', 'crane', row % 2 ? 40 : FIELD_W - 40, y - 700, FAR, alpha, row % 2 === 0));
        return;
      case 'monsoon':
        scatter(1, 'bank', 0.12, 300, 420, FAR - 1, 1.2, 14);
        scatter(2, 'puff', 0.3, 340, 210, FAR, 1.1, 20);
        return this.rain(view, alpha, wind);
      case 'patang':
        this.place(base + 5000, 'sky', 'moon', 330, view.bottom + view.h * 0.62, SKY + 1, alpha);
        scatter(1, 'star', 0.05, 74, 22, SKY + 2);
        scatter(2, 'dot', 0.05, 38, 8, SKY + 2);
        scatter(3, 'kite', 0.22, 290, 52, FAR, 1, 40);
        scatter(4, 'puff', 0.3, 760, 210, FAR + 1);
        return this.fireworks(view, alpha);
      case 'orbit':
        scatter(1, 'star', 0.04, 60, 22, SKY + 2);
        scatter(2, 'dot', 0.04, 26, 8, SKY + 2);
        scatter(3, 'planet', 0.09, 1050, 300, SKY + 3, 1.1);
        scatter(4, 'satellite', 0.22, 620, 150, FAR, 1.1, 60);
        scatter(5, 'tapri', 0.26, 1380, 232, FAR + 1, 1.1, 12);
        return;
    }
  }

  /** A low sun that hardly moves, then roofs that rise into view one behind the other. */
  private drawRoofs(base: number, view: View, alpha: number): void {
    this.place(base + 5000, 'rooftops', 'sun', 90, view.bottom + view.h * 0.42 + 120, SKY + 1, alpha);
    const f = 0.32;
    const gap = 300;
    const scroll = (view.bottom - startOf('rooftops')) * f;
    const first = Math.floor((scroll - 200) / gap) - 1;
    for (let i = first; i * gap < scroll + view.h + 1500; i++) {
      const top = i * gap + noise(i) * 120 + 260;
      if (top < scroll || top - 1440 > scroll + view.h) continue;
      // Only roofs that have come into view: anything taller would be a wall across the sky.
      if (top > scroll + view.h * 0.8) continue;
      const left = i % 2 === 0;
      const x = left ? -50 + noise(i + 40) * 90 : FIELD_W - 190 - noise(i + 40) * 90;
      this.place(base + 6000 + i, 'rooftops', noise(i + 9) > 0.45 ? 'tower_tank' : 'tower_dish', x, view.bottom + top - scroll - 1440, FAR - i * 0.01, alpha);
    }
  }

  /** Leans with the side wind, so the wind can be seen. */
  private rain(view: View, alpha: number, wind: number): void {
    const lean = wind / 220;
    this.weather.lineStyle(3, INK.sky2, alpha);
    for (let i = 0; i < 70; i++) {
      const speed = 620 + noise(i) * 380;
      const y = view.h - ((this.time * speed + noise(i + 90) * view.h) % (view.h + 60));
      const x = (((noise(i + 7) * FIELD_W + (view.h - y) * lean) % FIELD_W) + FIELD_W) % FIELD_W;
      const long = 24 + noise(i + 30) * 30;
      this.weather.lineBetween(x, -(view.bottom + y), x + long * lean, -(view.bottom + y - long));
    }
  }

  private fireworks(view: View, alpha: number): void {
    for (let k = 0; k < 2; k++) {
      const clock = this.calm() ? 0.6 : this.time / FIREWORK.every + k * 0.5;
      const shot = Math.floor(clock) + k * 100;
      const t = (clock - Math.floor(clock)) * (FIREWORK.every / FIREWORK.life);
      if (t > 1) continue;
      const x = 60 + noise(shot) * (FIELD_W - 120);
      const y = -(view.bottom + view.h * (0.45 + noise(shot + 5) * 0.4));
      const reach = (50 + noise(shot + 3) * 50) * (1 - (1 - t) ** 3);
      this.weather.lineStyle(4, INK.glow, alpha * (1 - t * t));
      for (let i = 0; i < FIREWORK.rays; i++) {
        const a = (i / FIREWORK.rays) * Math.PI * 2;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        this.weather.lineBetween(x + c * reach * 0.55, y + s * reach * 0.55 + t * t * 14, x + c * reach, y + s * reach + t * t * 20);
      }
    }
  }

  /** Rows of a layer that scrolls at a fraction of the world's speed. Gives each row's bottom in world y. */
  private repeat(view: View, speed: number, every: number, offset: number, draw: (row: number, y: number) => void): void {
    const scroll = view.bottom * speed;
    for (let row = Math.floor((scroll - offset) / every) - 1; row * every + offset < scroll + view.h; row++) {
      draw(row, view.bottom + row * every + offset - scroll);
    }
  }

  private place(id: number, atlas: Atlas, frame: string, x: number, y: number, depth: number, alpha: number, flip = false): Phaser.GameObjects.Image {
    return this.pieces.get(id).setTexture(atlas, frame).setScale(1 / 1.5).setOrigin(flip ? 1 : 0, 1).setFlipX(flip).setPosition(x, -y).setDepth(depth).setAlpha(alpha);
  }

  /** The city continues beside the playfield, in front of anything that wraps around the edge. */
  private drawSides(view: View): void {
    const side = (view.w - FIELD_W) / 2;
    this.edges.clear();
    if (side < 1) return this.sides.sweep();
    const first = Math.floor(view.bottom / SIDE.h);
    for (let row = first; row * SIDE.h < view.bottom + view.h; row++) {
      const [atlas, frame] = SIDE_ART[ZONES[zoneIndexAt((row * SIDE.h) / PX_PER_M)].id];
      for (let col = 0; col * SIDE.w < side; col++) {
        for (const right of [false, true]) {
          this.sides
            .get((row + 50) * 100 + col * 2 + Number(right))
            .setTexture(atlas, frame)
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
