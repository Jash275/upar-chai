import type Phaser from 'phaser';
import { FIELD_W, PX_PER_M, ZONES, zoneIndexAt, type ZoneId } from '../sim/tuning';
import { image, Pool, type Atlas } from './sprites';
import { AIR, mix, zoneBlend } from './zones';

const SKY = -100;
const FAR = -90;
const NEAR = -80;
export const SIDES = 50;
const SIDE = { w: 520, h: 720 };
const SCALE = 1 / 1.25;

/** Stable random number for scenery, 0 to 1. Scenery is not part of the simulation. */
const noise = (n: number) => {
  const v = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return v - Math.floor(v);
};

type Scenery = 'cellar' | 'clockwork' | 'storm';
// shortcut: only three zones are painted so far, the others borrow one. Phase 3 gives each its own.
const SCENERY: Record<ZoneId, Scenery> = { cellar: 'cellar', library: 'cellar', clockwork: 'clockwork', belfry: 'clockwork', storm: 'storm', aurora: 'storm', stars: 'storm' };
/** The trim between the tower wall and the shaft Glim climbs. */
const TRIM: Record<Scenery, [dark: number, light: number]> = { cellar: [0x150d1a, 0x5a3e50], clockwork: [0x081418, 0x346b6e], storm: [0x121f33, 0x41597a] };

interface View {
  /** World y (up) of the screen bottom, and visible size in units. */
  bottom: number;
  w: number;
  h: number;
}

export class Backdrop {
  private readonly pieces: Pool<Phaser.GameObjects.Image>;
  private readonly sides: Pool<Phaser.GameObjects.Image>;
  private readonly air: Phaser.GameObjects.Graphics;
  private readonly edges: Phaser.GameObjects.Graphics;
  private readonly weather: Phaser.GameObjects.Graphics;
  private time = 0;

  constructor(scene: Phaser.Scene, private readonly calm: () => boolean) {
    const make = (depth: number) => () => image(scene, 'cellar', 'bricks', depth);
    this.pieces = new Pool(make(NEAR));
    this.sides = new Pool(make(SIDES));
    this.air = scene.add.graphics().setDepth(SKY);
    this.edges = scene.add.graphics().setDepth(SIDES + 1);
    this.weather = scene.add.graphics().setDepth(NEAR + 1);
  }

  update(view: View, metres: number, wind: number, dt: number): void {
    this.time += this.calm() ? dt * 0.25 : dt;
    this.weather.clear();
    const { from, to, t } = zoneBlend(metres);
    const [top, bottom] = [0, 1].map((i) => mix(AIR[ZONES[from].id][i], AIR[ZONES[to].id][i], t));
    this.air.clear().fillGradientStyle(top, top, bottom, bottom, 1).fillRect(-20, -view.bottom - view.h, FIELD_W + 40, view.h);
    const [a, b] = [SCENERY[ZONES[from].id], SCENERY[ZONES[to].id]];
    if (a === b) this.drawTheme(b, view, 1, wind);
    else {
      if (t < 1) this.drawTheme(a, view, 1 - t, wind);
      if (t > 0) this.drawTheme(b, view, t, wind);
    }
    this.pieces.sweep();
    this.drawSides(view);
  }

  private drawTheme(theme: Scenery, view: View, alpha: number, wind: number): void {
    switch (theme) {
      case 'cellar':
        this.repeat(view, 0.16, 704, 0, (row, y) => this.place(1000 + row, 'cellar', 'bricks', 0, y, FAR, alpha, row % 2 !== 0));
        this.repeat(view, 0.34, 1100, 160, (row, y) => this.place(2000 + row, 'cellar', 'arches', 0, y, NEAR, alpha, row % 2 !== 0));
        return;
      case 'clockwork':
        this.repeat(view, 0.12, 720, 0, (row, y) => this.place(3000 + row, 'clockwork', 'plates', 0, y, FAR - 2, alpha));
        this.repeat(view, 0.2, 1500, 700, (row, y) => {
          const swing = Math.sin(this.time * 1.5 + row) * 0.2;
          this.place(4000 + row, 'clockwork', 'pendulum', FIELD_W / 2, y + 640, FAR, alpha * 0.8).setOrigin(0.5, 0).setRotation(swing);
        });
        // Trains of gears that mesh: neighbours turn against each other, small ones faster.
        this.repeat(view, 0.34, 820, 0, (row, y) => {
          const left = row % 2 === 0;
          const at = (x: number) => (left ? x : FIELD_W - x);
          const turn = this.time * 0.16;
          this.gear(5000 + row * 3, 'gear_l', at(10), y + 300, turn, alpha);
          this.gear(5001 + row * 3, 'gear_m', at(294), y + 520, -turn * (22 / 16) + 0.1, alpha);
          this.gear(5002 + row * 3, 'gear_s', at(478), y + 420, turn * 2, alpha);
        });
        return;
      case 'storm':
        this.repeat(view, 0.1, 420, 0, (row, y) => this.place(6000 + row, 'storm', 'bank', noise(row) * 300 - 80 + Math.sin(this.time * 0.2 + row) * 16, y, FAR - 3, alpha * 0.8));
        this.repeat(view, 0.22, 900, 500, (row, y) => this.place(7000 + row, 'storm', 'tower', row % 2 ? -46 : FIELD_W - 164, y - 260, FAR, alpha, row % 2 !== 0));
        this.repeat(view, 0.34, 380, 120, (row, y) => this.place(8000 + row, 'storm', 'puff', noise(row + 30) * 420 - 160 + Math.sin(this.time * 0.3 + row) * 24, y, NEAR, alpha * 0.55));
        return this.rain(view, alpha, wind);
    }
  }

  private gear(id: number, frame: string, x: number, y: number, turn: number, alpha: number): void {
    this.place(id, 'clockwork', frame, x, y, NEAR, alpha).setOrigin(0.5).setRotation(turn);
  }

  /** Leans with the side wind, so the wind can be seen. */
  private rain(view: View, alpha: number, wind: number): void {
    const lean = wind / 220;
    this.weather.lineStyle(2, 0x6f8fb8, alpha * 0.6);
    for (let i = 0; i < 64; i++) {
      const speed = 620 + noise(i) * 380;
      const y = view.h - ((this.time * speed + noise(i + 90) * view.h) % (view.h + 60));
      const x = (((noise(i + 7) * FIELD_W + (view.h - y) * lean) % FIELD_W) + FIELD_W) % FIELD_W;
      const long = 20 + noise(i + 30) * 26;
      this.weather.lineBetween(x, -(view.bottom + y), x + long * lean, -(view.bottom + y - long));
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
    return this.pieces.get(id).setTexture(atlas, frame).setScale(SCALE).setOrigin(0, 1).setRotation(0).setFlipX(flip).setPosition(x, -y).setDepth(depth).setAlpha(alpha);
  }

  /** The tower goes on beside the shaft, in front of anything that wraps around the edge. */
  private drawSides(view: View): void {
    const side = (view.w - FIELD_W) / 2;
    this.edges.clear();
    if (side < 1) return this.sides.sweep();
    for (let row = Math.floor(view.bottom / SIDE.h); row * SIDE.h < view.bottom + view.h; row++) {
      const theme = SCENERY[ZONES[zoneIndexAt((row * SIDE.h) / PX_PER_M)].id];
      const y = -row * SIDE.h;
      for (let col = 0; col * SIDE.w < side; col++) {
        for (const right of [false, true]) {
          this.sides
            .get((row + 50) * 100 + col * 2 + Number(right))
            .setTexture(theme, 'side')
            .setScale(SCALE)
            .setOrigin(right ? 0 : 1, 1)
            .setFlipX(right !== (row % 2 === 0))
            .setPosition(right ? FIELD_W + col * SIDE.w : -col * SIDE.w, y);
        }
      }
      const [dark, light] = TRIM[theme];
      for (const x of [-14, FIELD_W]) {
        this.edges.fillStyle(dark).fillRect(x, y - SIDE.h, 14, SIDE.h);
        this.edges.fillStyle(light).fillRect(x + (x < 0 ? 10 : 0), y - SIDE.h, 4, SIDE.h);
      }
      // A stone course where one zone's wall ends and the next begins.
      if (theme !== SCENERY[ZONES[zoneIndexAt(((row - 1) * SIDE.h) / PX_PER_M)].id]) {
        for (const x of [-side - 20, FIELD_W]) {
          this.edges.fillStyle(dark).fillRect(x, y - 6, side + 20, 26);
          this.edges.fillStyle(light).fillRect(x, y - 14, side + 20, 14);
        }
      }
    }
    this.sides.sweep();
  }
}
