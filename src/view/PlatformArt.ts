import type Phaser from 'phaser';
import { clamp, lerp } from '../sim/geometry';
import type { Platform } from '../sim/platforms';
import { PLATFORM } from '../sim/tuning';
import { INK } from './inks';
import { image, Parts, Pool } from './sprites';

const DIP = 0.22;
const CLOTHES = ['cloth_shirt', 'cloth_towel', 'cloth_pants'];
/** Sprite height of the stretchy platforms. */
const TALL: Partial<Record<Platform['kind'], number>> = { chajja: 68, trolley: 68, patra: 56, lift: 80 };

/** Draws every kind of platform, with the rails, cables and ropes that explain how it moves. */
export class PlatformArt {
  private readonly slabs: Pool<Phaser.GameObjects.NineSlice>;
  private readonly parts: Parts;
  private readonly lines: Phaser.GameObjects.Graphics;
  private readonly ropes: Phaser.GameObjects.Graphics;
  /** Seconds left of the dip after a landing. */
  private readonly dips = new Map<number, number>();
  private time = 0;

  constructor(scene: Phaser.Scene, private readonly depth: number) {
    this.lines = scene.add.graphics().setDepth(depth - 5);
    this.ropes = scene.add.graphics().setDepth(depth + 1);
    this.slabs = new Pool(() => scene.add.nineslice(0, 0, 'game', 'chajja', 192, 68, 60, 60).setScale(0.5).setOrigin(0.5, 0).setDepth(depth));
    this.parts = new Parts(() => image(scene, 'game', 'biscuit', depth));
  }

  land(id: number): void {
    this.dips.set(id, DIP);
  }

  reset(): void {
    this.dips.clear();
  }

  draw(platforms: Platform[], a: number, dt: number, appear: number): void {
    this.time += dt;
    this.lines.clear().lineStyle(3, INK.ink, appear);
    this.ropes.clear();
    for (const [id, left] of this.dips) {
      if (left > dt) this.dips.set(id, left - dt);
      else this.dips.delete(id);
    }
    for (const p of platforms) if (p.kind !== 'counter') this.one(p, a, appear);
    this.slabs.sweep();
    this.parts.sweep();
  }

  private one(p: Platform, a: number, appear: number): void {
    const x = lerp(p.prevX, p.x, a);
    const push = Math.sin(((this.dips.get(p.id) ?? 0) / DIP) * Math.PI);
    const y = -lerp(p.prevY, p.y, a) + push * 7;
    if (p.kind === 'cloud') {
      const puff = 1 + p.gone * 0.6;
      this.parts.put(p.id, 'cloud', this.depth, x, y - 9).setOrigin(0.5, 0).setScale(((p.w + 14) / 208) * puff, 0.5 * puff).setAlpha(appear * clamp(1 - p.gone * 2.4, 0, 1));
      return;
    }
    if (p.broken) return this.halves(p, x, y);
    if (p.kind === 'dori') this.rope(p, x, y - push * 7, push, appear);
    else this.slab(p, x, y, appear);
    if (p.cooker) this.cooker(p, x, y, push, appear);
  }

  private slab(p: Platform, x: number, y: number, appear: number): void {
    if (p.kind === 'trolley') {
      const railY = y + PLATFORM.thickness + 12;
      const half = p.reach + p.w / 2 - 6;
      this.lines.lineBetween(p.homeX - half, railY, p.homeX + half, railY);
      for (const side of [-1, 1]) this.parts.put(p.id, 'railstop', this.depth - 5, p.homeX + side * half, railY - 2, side + 2).setAlpha(appear);
    } else if (p.kind === 'lift') {
      const top = -(p.homeY + p.reachY) - 34;
      const bottom = -(p.homeY - p.reachY) + 46;
      for (const side of [-1, 1]) {
        const cx = p.homeX + side * (p.w / 2 - 10);
        this.lines.lineBetween(cx, top, cx, bottom);
        this.lines.fillStyle(INK.ink, appear).fillRect(cx - 7, bottom - 4, 14, 5);
        this.parts.put(p.id, 'railstop', this.depth - 5, cx, top + 6, side + 2).setAlpha(appear);
      }
      this.lines.lineBetween(p.homeX - p.w / 2 + 10, top + 1, p.homeX + p.w / 2 - 10, top + 1);
    }
    const o = this.slabs.get(p.id);
    const tall = TALL[p.kind]!;
    if (o.frame.name !== p.kind) o.setTexture('game', p.kind).setSlices(p.w * 2, tall, 60, 60, 0, 0);
    if (o.width !== p.w * 2) o.setSize(p.w * 2, tall);
    o.setPosition(x, y - 1).setAlpha(appear).setAngle(p.kind === 'patra' ? (p.id % 2 ? 2.5 : -2.5) : 0);
  }

  /** A line that sags under weight, with washing that swings. */
  private rope(p: Platform, x: number, y: number, push: number, appear: number): void {
    const half = p.w / 2;
    const sag = 5 + push * 13;
    const at = (u: number) => y + 1 + sag * (1 - u * u);
    const n = p.w > 84 ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const u = ((i + 0.5) / n) * 2 - 1;
      this.parts.put(p.id, CLOTHES[(p.id + i) % 3], this.depth, x + u * half * 0.86, at(u) - 2, 5 + i)
        .setOrigin(0.5, 0.05).setAlpha(appear).setRotation(Math.sin(this.time * 2.2 + p.id + i * 1.3) * 0.09 + push * 0.12 * u);
    }
    for (const [thick, color] of [[7, INK.ink], [2.6, INK.paper]] as const) {
      this.ropes.lineStyle(thick, color, appear).beginPath().moveTo(x - half, at(-1));
      for (let i = -5; i <= 6; i++) this.ropes.lineTo(x + (i / 6) * half, at(i / 6));
      this.ropes.strokePath();
    }
    for (const side of [-1, 1]) this.parts.put(p.id, 'peg', this.depth + 2, x + side * half, y + 8, side + 2).setAlpha(appear);
  }

  private cooker(p: Platform, x: number, y: number, push: number, appear: number): void {
    // Rattles in short fits, and pops its lid when it goes off.
    const rattle = Math.max(0, Math.sin(this.time * 2.6 + p.id)) * Math.sin(this.time * 46) * 0.07;
    this.parts.put(p.id, 'cooker', this.depth + 1, x + 2, y + 1, 10).setOrigin(0.5, 1).setAlpha(appear);
    this.parts.put(p.id, 'cooker_lid', this.depth + 2, x + 2, y - 30 - push * 46, 11).setOrigin(0.5, 0.88).setAlpha(appear).setRotation(rattle + push * 0.7);
  }

  /** Two halves turning apart as they fall. */
  private halves(p: Platform, x: number, y: number): void {
    const drop = clamp((p.vy * p.vy) / 900000, 0, 1.4);
    for (const side of [-1, 1]) {
      this.parts.put(p.id, 'patra_half', this.depth, x + side * (p.w / 4 + drop * 14), y + 12, side + 2).setFlipX(side > 0).setRotation(side * drop);
    }
  }
}
