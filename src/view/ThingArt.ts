import type Phaser from 'phaser';
import type { Enemy } from '../sim/enemies';
import { clamp, lerp } from '../sim/geometry';
import { BAT, FIELD_W, FIREWORK, PLAYER, RAINCLOUD, SKYLANTERN, TOAD, TRIPLE, WISP } from '../sim/tuning';
import type { World } from '../sim/world';
import { image, Parts } from './sprites';

/** Pink is danger, and nothing else is pink. */
const PINK = 0xff4f86;
const WATER = 0x8fd8ff;
const ICE = 0xdff4ff;
const RIM = 0xe4e0ff;
const RING = 54;

/** Draws enemies, pickups, shots, and the power-ups Glim is using. */
export class ThingArt {
  private readonly parts: Parts;
  private readonly lines: Phaser.GameObjects.Graphics;
  private readonly rings: Phaser.GameObjects.Graphics;
  private time = 0;

  constructor(scene: Phaser.Scene, private readonly depth: { item: number; enemy: number; shot: number; player: number }) {
    this.parts = new Parts(() => image(scene, 'game', 'firefly', depth.item));
    this.lines = scene.add.graphics().setDepth(depth.enemy - 1);
    this.rings = scene.add.graphics().setDepth(depth.player + 2);
  }

  draw(w: World, a: number, dt: number, appear: number): void {
    this.time += dt;
    this.lines.clear();
    this.rings.clear();
    for (const b of w.fireflies) {
      this.parts.put(b.id, 'firefly', this.depth.item, b.x, -b.y + Math.sin(this.time * 3 + b.x) * 2).setAlpha(appear);
    }
    for (const k of w.pickups) {
      this.parts.put(k.id, k.kind, this.depth.item, k.x, -k.y - 6 + Math.sin(this.time * 3 + k.id) * 4).setAlpha(appear).setRotation(Math.sin(this.time * 2.1 + k.id) * 0.08);
    }
    for (const e of w.enemies) this.enemy(e, a, appear);
    for (const s of w.shots) {
      this.parts.put(s.id, 'spark', this.depth.shot, s.x, -lerp(s.prevY, s.y, a), 30).setRotation(s.vx / 1150);
    }
    if (!w.over) this.powers(w, a);
    this.parts.sweep();
  }

  private enemy(e: Enemy, a: number, appear: number): void {
    const x = lerp(e.prevX, e.x, a);
    const y = -lerp(e.prevY, e.y, a);
    const { depth, time } = this;
    const put = (frame: string, dx = 0, dy = 0, part = 0) => this.parts.put(e.id, frame, depth.enemy, x + dx, y + dy, part).setAlpha(appear);
    switch (e.kind) {
      case 'moth':
        return void put(`moth_${Math.floor(time * 12) % 2}`, 0, -4).setRotation(clamp((e.x - e.prevX) * 0.12, -0.25, 0.25));
      case 'toad': {
        const puff = 1 + (Math.sin(time * 3.4 + e.id) + 1) * 0.055;
        return void put('toad', 0, TOAD.radius + 1).setOrigin(0.5, 1).setScale(0.5 * puff);
      }
      case 'bat': {
        const flying = e.state === 'act';
        if (!flying) {
          const wall = e.dir > 0 ? 0 : FIELD_W;
          this.lines.lineStyle(6, 0x7b85cf, appear).lineBetween(wall, y - 32, x + e.dir * 18, y - 32);
        }
        // While it squeaks, its path is drawn out in dashes.
        if (e.state === 'warn') {
          const span = FIELD_W - 2 * BAT.edge;
          for (let t = 0.1; t < 1; t += 0.075) {
            const dip = (u: number) => y + BAT.dip * 4 * u * (1 - u);
            this.lines.lineStyle(5, PINK).lineBetween(x + e.dir * t * span, dip(t), x + e.dir * (t + 0.035) * span, dip(t + 0.035));
          }
        }
        return void put(flying ? `bat_fly${Math.floor(time * 9) % 2}` : `bat_${e.state}`, e.state === 'warn' ? Math.sin(time * 60) * 1.5 : 0, -4);
      }
      case 'wisp': {
        this.tail(x, y, appear);
        return void put('wisp', 0, 2 + Math.sin(time * 3 + e.id) * 1.5);
      }
      case 'pipe': {
        put('pipe');
        if (e.state === 'act') put('spray', 0, Math.sin(time * 40), 1).setFlipY(Math.floor(time * 16) % 2 > 0);
        else if (e.state === 'warn') for (const i of [0, 1]) put('drip', i * 9 - 4, 14 + ((time * 70 + i * 13) % 26), 1 + i).setAlpha(appear);
        return;
      }
      case 'raincloud':
        this.rain(e, x, y);
        return void put('raincloud', e.state === 'warn' ? Math.sin(time * 50) * 2 : 0, -18);
    }
  }

  /** A swaying tail of ice. Its pink edge says: do not touch. */
  private tail(x: number, y: number, appear: number): void {
    const from = 26;
    const at = (t: number) => ({ x: x + Math.sin(this.time * 3 + t * 5) * 6 * t, y: y + from + (WISP.tail - from) * t });
    for (const [extra, color] of [[7, PINK], [0, ICE]] as const) {
      for (let i = 0; i < 9; i++) {
        const [p, q] = [at(i / 9), at((i + 1) / 9)];
        this.lines.lineStyle(lerp(13, 2, i / 8) + extra, color, appear).lineBetween(p.x, p.y, q.x, q.y + 1);
      }
    }
    for (let i = 1; i <= 4; i++) {
      const p = at(i / 4.6);
      const r = 11 - i * 1.4;
      this.lines.fillStyle(PINK, appear).fillTriangle(p.x - r, p.y - 5, p.x + r, p.y - 5, p.x, p.y + 9);
      this.lines.fillStyle(ICE, appear).fillTriangle(p.x - r + 4, p.y - 3, p.x + r - 4, p.y - 3, p.x, p.y + 4);
    }
  }

  private rain(e: Enemy, x: number, y: number): void {
    const half = RAINCLOUD.width / 2;
    if (e.state === 'warn') {
      this.lines.fillStyle(WATER, Math.floor(e.left * 10) % 2 === 0 ? 0.22 : 0.1).fillRect(x - half, y + 14, RAINCLOUD.width, RAINCLOUD.length - 14);
      this.lines.lineStyle(4, PINK);
      for (let d = 14; d < RAINCLOUD.length; d += 26) for (const s of [-half, half]) this.lines.lineBetween(x + s, y + d, x + s, y + d + 14);
    }
    if (e.state !== 'act') return;
    this.lines.fillStyle(PINK).fillRect(x - half - 5, y + 10, RAINCLOUD.width + 10, RAINCLOUD.length - 10);
    this.lines.fillStyle(WATER).fillRect(x - half, y + 10, RAINCLOUD.width, RAINCLOUD.length - 10);
    this.lines.lineStyle(3, 0xf2fbff);
    for (let i = 0; i < 12; i++) {
      const d = 20 + ((i * 97 + this.time * 1900) % (RAINCLOUD.length - 70));
      this.lines.lineBetween(x - half + 5 + ((i * 7) % 21), y + d, x - half + 5 + ((i * 7) % 21), y + d + 44);
    }
  }

  private powers(w: World, a: number): void {
    const p = w.player;
    const px = lerp(p.prevX, p.x, a);
    const y = -lerp(p.prevY, p.y, a);
    const sway = clamp(p.vx / PLAYER.maxVx, -1, 1);
    // Drawn twice near an edge, like Glim.
    [px, px < FIELD_W / 2 ? px + FIELD_W : px - FIELD_W].forEach((x, i) => {
      if (i && Math.abs(x - FIELD_W / 2) > FIELD_W / 2 + 50) return;
      const put = (frame: string, dx: number, dy: number, part: number, front = false) => this.parts.put(i + 1, frame, this.depth.player + (front ? 1 : -1), x + dx, y + dy, part);
      if (p.firework > 0) {
        put('jet', 0, 24, 21).setOrigin(0.5, 0).setScale(0.6, 0.62 + 0.14 * Math.sin(this.time * 50));
        put('firework', 0, 2, 20).setScale(0.6).setRotation(sway * 0.1);
      }
      if (p.skylantern > 0) {
        const tilt = sway * 0.22 + Math.sin(this.time * 5) * 0.04;
        this.rings.lineStyle(2, RIM, 0.9);
        for (const side of [-1, 1]) this.rings.lineBetween(x + side * 12, y - 66, x + side * 14 + tilt * 20, y - 98);
        put('skylantern', tilt * 40, -124, 22).setScale(0.56).setRotation(tilt);
      }
      if (p.shield) put('dome', 0, -40, 23, true).setRotation(sway * 0.08);
      // The time left is a ring around Glim, one for each power.
      const left: [number, number][] = [[p.firework / FIREWORK.time, 0xff8a3c], [p.skylantern / SKYLANTERN.time, 0xffe59a], [p.triple / TRIPLE.time, 0xffbe3b]];
      left.filter(([t]) => t > 0).forEach(([t, color], n) => {
        this.rings.lineStyle(4, color).beginPath().arc(x, y - 36, RING + n * 8, -Math.PI / 2, -Math.PI / 2 + t * Math.PI * 2).strokePath();
      });
    });
  }
}
