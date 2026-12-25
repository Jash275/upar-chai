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

/** The trim between the tower wall and the shaft Glim climbs. */
const TRIM: Record<ZoneId, [dark: number, light: number]> = {
  cellar: [0x150d1a, 0x5a3e50], library: [0x0a1512, 0x4a4a34], clockwork: [0x081418, 0x346b6e], belfry: [0x120f1d, 0x4b4060], storm: [0x121f33, 0x41597a], aurora: [0x0a1026, 0x43598c], stars: [0x04050d, 0x39436e],
};
/** Zones outside the tower: the sides look out at the sky, one floor at a time. */
const OPEN: ReadonlySet<ZoneId> = new Set(['storm', 'aurora', 'stars']);
/** Slow specks in the air: how many, their colour, size, speed down in units a second, and sway. */
const AIRBORNE: Partial<Record<ZoneId, { n: number; color: number; size: number; fall: number; sway: number }>> = {
  cellar: { n: 14, color: 0x8a6a70, size: 1.6, fall: -10, sway: 16 },
  belfry: { n: 26, color: 0x8494cc, size: 1.7, fall: 9, sway: 22 },
  aurora: { n: 54, color: 0x8fa6d6, size: 2.6, fall: 46, sway: 26 },
};
/** Curtains of light: colour, height on screen (0 bottom, 1 top), how tall, and how fast they wave. */
const RIBBONS = [
  { color: 0x3fc694, at: 0.6, tall: 250, speed: 0.22, alpha: 0.34 },
  { color: 0x7a63d8, at: 0.42, tall: 210, speed: -0.17, alpha: 0.32 },
  { color: 0x3fa8b4, at: 0.8, tall: 170, speed: 0.13, alpha: 0.2 },
];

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
    if (t < 1) this.drawTheme(ZONES[from].id, view, 1 - t, wind);
    if (t > 0) this.drawTheme(ZONES[to].id, view, t, wind);
    this.pieces.sweep();
    this.drawSides(view);
  }

  private drawTheme(theme: ZoneId, view: View, alpha: number, wind: number): void {
    this.specks(theme, view, alpha, wind);
    switch (theme) {
      case 'cellar':
        this.repeat(view, 0.16, 704, 0, (row, y) => this.place(1000 + row, 'cellar', 'bricks', 0, y, FAR, alpha, row % 2 !== 0));
        this.repeat(view, 0.34, 1100, 160, (row, y) => this.place(2000 + row, 'cellar', 'arches', 0, y, NEAR, alpha, row % 2 !== 0));
        return;
      case 'library':
        this.repeat(view, 0.16, 900, 0, (row, y) => this.place(9000 + row, 'library', 'shelves', 0, y, FAR, alpha, row % 2 !== 0));
        this.repeat(view, 0.34, 1240, 240, (row, y) => this.place(10000 + row, 'library', 'nook', row % 2 ? -70 : FIELD_W - 240, y, NEAR, alpha, row % 2 !== 0));
        this.repeat(view, 0.34, 1240, 700, (row, y) => this.place(11000 + row, 'library', 'ladder', row % 2 ? 60 : 350, y - 240, NEAR, alpha).setRotation(row % 2 ? 0.05 : -0.05));
        return this.pages(view, alpha);
      case 'belfry':
        this.repeat(view, 0.14, 1100, 260, (row, y) => {
          const x = row % 2 ? 60 : 250;
          this.place(12000 + row * 2, 'belfry', 'slats', x, y, FAR - 2, alpha);
          this.place(12001 + row * 2, 'belfry', 'ray', x + 30, y + 10, NEAR, alpha * 0.8).setOrigin(0, 0);
        });
        this.repeat(view, 0.2, 900, 0, (row, y) => this.place(13000 + row, 'belfry', 'beams', 0, y, FAR, alpha));
        return this.repeat(view, 0.34, 1000, 500, (row, y) => {
          const left = row % 2 === 0;
          const swing = Math.sin(this.time * 1.1 + row * 2) * 0.13;
          this.place(14000 + row * 2, 'belfry', 'rope', left ? 400 : 120, y + 330, NEAR, alpha).setOrigin(0.5, 0).setRotation(-swing * 0.5);
          this.place(14001 + row * 2, 'belfry', 'bell', left ? 130 : 410, y + 300, NEAR, alpha).setOrigin(0.5, 0.03).setRotation(swing);
        });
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
      case 'aurora':
        this.repeat(view, 0.02, 720, 0, (row, y) => this.place(15000 + row, 'stars', 'dots', 0, y, FAR - 5, alpha * 0.6));
        this.ribbons(view, alpha);
        // The ranges sink slowly as Glim climbs, and new ones never float in mid-air: they rise from the mist.
        this.place(16000, 'aurora', 'peaks_far', -30, view.bottom + 10 - this.sunk(view, 0.012), FAR - 1, alpha);
        this.place(16001, 'aurora', 'peaks_near', -30, view.bottom - 60 - this.sunk(view, 0.02), FAR, alpha);
        return this.repeat(view, 0.3, 1300, 300, (row, y) => this.place(17000 + row, 'aurora', 'spire', row % 2 ? -34 : FIELD_W - 136, y, NEAR, alpha, row % 2 !== 0));
      case 'stars': {
        this.repeat(view, 0.03, 720, 0, (row, y) => this.place(15000 + row, 'stars', 'dots', 0, y, FAR - 5, alpha));
        this.repeat(view, 0.09, 720, 300, (row, y) => this.place(15500 + row, 'stars', 'dots', 0, y, FAR - 4, alpha * 0.7, true));
        this.repeat(view, 0.12, 1500, 0, (row, y) => this.place(18000 + row, 'stars', 'signs', 0, y, FAR, alpha));
        this.repeat(view, 0.06, 1700, 100, (row, y) => this.place(19000 + row, 'stars', 'moon', row % 2 ? -110 : FIELD_W - 270, y, FAR - 3, alpha * 0.55));
        // A comet crosses the sky every now and then.
        const [n, u] = [Math.floor(this.time / 9), (this.time % 9) / 3.2];
        if (u < 1) this.place(20000, 'stars', 'comet', FIELD_W + 40 - u * (FIELD_W + 330), view.bottom + view.h * (0.55 + noise(n) * 0.35) - u * 190, FAR + 1, alpha * Math.sin(u * Math.PI)).setRotation(-0.33);
        return;
      }
    }
  }

  /** How far a very distant thing has dropped since its zone began. */
  private sunk(view: View, speed: number): number {
    return Math.max(0, view.bottom - ZONES[5].from * PX_PER_M) * speed;
  }

  private specks(theme: ZoneId, view: View, alpha: number, wind: number): void {
    const s = AIRBORNE[theme];
    if (!s) return;
    this.weather.fillStyle(s.color, alpha * 0.7);
    const wrap = (v: number, size: number) => ((v % size) + size) % size;
    for (let i = 0; i < s.n; i++) {
      const own = 0.6 + noise(i + 11) * 0.8;
      // They stay with the wall a little, so climbing past them can be felt.
      const y = wrap(noise(i + 60) * view.h - this.time * s.fall * own - view.bottom * 0.25 * own, view.h);
      const x = wrap(noise(i + 5) * FIELD_W + Math.sin(this.time * own * 0.8 + i) * s.sway + (this.time * wind * own) / 8, FIELD_W);
      this.weather.fillCircle(x, -(view.bottom + y), s.size * own);
    }
  }

  /** Loose pages turning in the draught between the shelves. */
  private pages(view: View, alpha: number): void {
    for (let i = 0; i < 7; i++) {
      const h = view.h + 120;
      const y = (((noise(i + 3) * h - this.time * (12 + noise(i) * 12) - view.bottom * 0.22) % h) + h) % h;
      this.place(21000 + i, 'library', `page_${i % 2}`, noise(i + 40) * (FIELD_W - 60) + 30 + Math.sin(this.time * 0.5 + i * 2) * 40, view.bottom - 60 + y, NEAR + 1, alpha * 0.55)
        .setOrigin(0.5).setRotation(Math.sin(this.time * 0.7 + i) * 0.6);
    }
  }

  /** Curtains of light that wave slowly. Each is a strip of triangles, bright low down and clear at the top. */
  private ribbons(view: View, alpha: number): void {
    const n = 18;
    for (const [k, r] of RIBBONS.entries()) {
      const edge = (i: number): [x: number, low: number, high: number] => {
        const u = i / n;
        const wave = Math.sin(u * 5 + this.time * r.speed * 2 + k * 2) * 46 + Math.sin(u * 11 - this.time * r.speed * 3) * 16;
        const y = view.bottom + view.h * r.at + wave;
        return [-20 + u * (FIELD_W + 40), -y, -(y + r.tall * (0.8 + 0.2 * Math.sin(u * 17 + this.time * 0.5 + k)))];
      };
      for (let i = 0; i < n; i++) {
        const [x0, low0, high0] = edge(i);
        const [x1, low1, high1] = edge(i + 1);
        const { color: c } = r;
        const [on, off] = [alpha * r.alpha, 0];
        this.air.fillGradientStyle(c, c, c, c, off, off, on, on).fillTriangle(x0, high0, x1, high1, x0, low0);
        this.air.fillGradientStyle(c, c, c, c, off, on, on, on).fillTriangle(x1, high1, x1, low1, x0, low0);
        this.air.fillGradientStyle(c, c, c, c, on, on, off, off).fillTriangle(x0, low0, x1, low1, x0, low0 + 34);
        this.air.fillGradientStyle(c, c, c, c, on, off, off, off).fillTriangle(x1, low1, x1, low1 + 34, x0, low0 + 34);
      }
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
      const theme = ZONES[zoneIndexAt((row * SIDE.h) / PX_PER_M)].id;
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
      // A stone course where one zone's wall ends and the next begins, and between the open floors above the roof.
      if (OPEN.has(theme) || theme !== ZONES[zoneIndexAt(((row - 1) * SIDE.h) / PX_PER_M)].id) {
        for (const x of [-side - 20, FIELD_W]) {
          this.edges.fillStyle(dark).fillRect(x, y - 6, side + 20, 26);
          this.edges.fillStyle(light).fillRect(x, y - 14, side + 20, 14);
        }
      }
    }
    this.sides.sweep();
  }
}
