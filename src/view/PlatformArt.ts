import type Phaser from 'phaser';
import { clamp, lerp } from '../sim/geometry';
import type { Platform, PlatformKind } from '../sim/platforms';
import { image, Parts, Pool } from './sprites';

const DIP = 0.22;
/** Seconds a lantern flares after it is lit. */
const FLARE = 0.5;
/** Soft glows are cheap, not free. The newest lanterns get them. */
const MAX_GLOWS = 12;
const COLD = { line: 0x7b85cf, rope: 0xa9b1f2 };
const WARM = { line: 0xd98a4a, rope: 0xffe59a };
/** How many lit platforms the end of a run looks back at. */
const PATH = 14;
/** Height of the picture of each stretchy platform. */
const TALL: Partial<Record<PlatformKind, number>> = { ledge: 24, cracked: 24, cart: 31, lift: 24 };

/** Draws every kind of platform, the rails and chains that explain how it moves, and its lantern. */
export class PlatformArt {
  private readonly slabs: Pool<Phaser.GameObjects.NineSlice>;
  private readonly glows: Pool<Phaser.GameObjects.Image>;
  private readonly parts: Parts;
  private readonly lines: Phaser.GameObjects.Graphics;
  private readonly ropes: Phaser.GameObjects.Graphics;
  /** Seconds left of the dip after a landing. */
  private readonly dips = new Map<number, number>();
  /** Lanterns lit in this run, and how long they have burnt. Looks only, the rules never see it. */
  private readonly lit = new Map<number, number>();
  /** The newest lit platforms, kept after the world has forgotten them, so the path can be shown at the end. */
  private readonly path: Platform[] = [];
  private time = 0;

  constructor(scene: Phaser.Scene, private readonly depth: number, private readonly litDepth: number, glowDepth: number) {
    this.lines = scene.add.graphics().setDepth(depth - 5);
    this.ropes = scene.add.graphics().setDepth(depth + 1);
    this.slabs = new Pool(() => scene.add.nineslice(0, 0, 'game', 'ledge', 192, 48, 60, 60).setScale(0.5).setOrigin(0.5, 0));
    this.glows = new Pool(() => image(scene, 'game', 'glow', glowDepth).setTint(0xffb347).setBlendMode('ADD'));
    this.parts = new Parts(() => image(scene, 'game', 'firefly', depth));
  }

  /** Lanterns lit so far. */
  get lanterns(): number {
    return this.lit.size;
  }

  /** Middle height of the last few lit platforms, if there are any. */
  get pathY(): number | undefined {
    const last = this.path.slice(-6);
    return last.length ? last.reduce((sum, p) => sum + p.homeY, 0) / last.length : undefined;
  }

  land(id: number, kind: PlatformKind): void {
    this.dips.set(id, DIP);
    if (kind !== 'hearth' && !this.lit.has(id)) this.lit.set(id, 0);
  }

  reset(): void {
    this.dips.clear();
    this.lit.clear();
    this.path.length = 0;
  }

  /** dark: 0 in play, 1 when only the lit path still shows. */
  draw(platforms: Platform[], a: number, dt: number, appear: number, dark: number): void {
    this.time += dt;
    this.lines.clear();
    this.ropes.clear().setDepth(dark ? this.litDepth + 1 : this.depth + 1);
    for (const [id, left] of this.dips) {
      if (left > dt) this.dips.set(id, left - dt);
      else this.dips.delete(id);
    }
    const gone = dark ? this.path.filter((p) => !platforms.includes(p) && p.kind !== 'smoke' && !p.broken) : [];
    let glows = MAX_GLOWS;
    // Newest first: platforms are kept from low to high.
    for (const p of [...gone, ...platforms].reverse()) {
      if (p.kind === 'hearth') continue;
      const burnt = this.lit.get(p.id);
      if (burnt === 0) {
        this.path.push(p);
        if (this.path.length > PATH) this.path.shift();
      }
      if (burnt !== undefined) this.lit.set(p.id, burnt + dt);
      this.one(p, a, appear, burnt, dark && burnt !== undefined ? this.litDepth : this.depth, burnt !== undefined && glows > 0 && glows-- > 0);
    }
    this.slabs.sweep();
    this.parts.sweep();
    this.glows.sweep();
  }

  private one(p: Platform, a: number, appear: number, burnt: number | undefined, depth: number, glow: boolean): void {
    const x = lerp(p.prevX, p.x, a);
    const push = Math.sin(((this.dips.get(p.id) ?? 0) / DIP) * Math.PI);
    const y = -lerp(p.prevY, p.y, a) + push * 7;
    const on = burnt === undefined ? '' : '_lit';
    const colors = on ? WARM : COLD;
    if (p.kind === 'smoke') {
      const puff = 1 + p.gone * 0.6;
      const seen = appear * clamp(1 - p.gone * 2.4, 0, 1);
      this.parts.put(p.id, `smoke${on}`, depth, x, y - 9).setOrigin(0.5, 0).setScale(((p.w + 14) / 208) * puff, 0.5 * puff).setAlpha(seen);
      this.lantern(p, x, y + 4, 0.75, seen, burnt, depth, glow, push);
      return;
    }
    if (p.broken) return this.halves(p, x, y, on, depth);
    if (p.kind === 'banner') this.rope(p, x, y - push * 7, push, appear, on, colors, depth);
    else this.slab(p, x, y, appear, on, colors, depth);
    const side = p.id % 2 ? 1 : -1;
    if (p.kind === 'cart' || p.kind === 'lift') this.lantern(p, x, y + 5, 0.62, appear, burnt, depth, glow, 0);
    else if (p.kind === 'banner') this.lantern(p, x, y + 6 + push * 13, 0.85, appear, burnt, depth, glow, push);
    else this.lantern(p, x + side * p.w * 0.27, y + 14, 0.85, appear, burnt, depth, glow, push);
    if (p.bellows) this.bellows(p, x, y, push, appear, depth);
  }

  private lantern(p: Platform, x: number, y: number, size: number, alpha: number, burnt: number | undefined, depth: number, glow: boolean, push: number): void {
    const flare = burnt === undefined ? 0 : clamp(1 - burnt / FLARE, 0, 1);
    const swing = Math.sin(this.time * 1.7 + p.id) * 0.04 + push * 0.3;
    this.parts.put(p.id, burnt === undefined ? 'lantern' : 'lantern_lit', depth + 1, x, y, 20).setOrigin(0.5, 0).setScale(0.5 * size * (1 + flare * 0.35)).setRotation(swing).setAlpha(alpha);
    if (!glow) return;
    const r = (120 + flare * 130) * (1 + Math.sin(this.time * 6 + p.id) * 0.03);
    this.glows.get(p.id).setPosition(x, y + 18 * size).setDisplaySize(r * 2, r * 2).setAlpha(alpha * (0.5 + flare * 0.4));
  }

  private slab(p: Platform, x: number, y: number, appear: number, on: string, colors: typeof COLD, depth: number): void {
    this.lines.lineStyle(3, colors.line, appear);
    if (p.kind === 'cart') {
      const railY = y + 31;
      const half = p.reach + p.w / 2 - 4;
      this.lines.lineBetween(p.homeX - half, railY, p.homeX + half, railY);
      for (let u = -half + 8; u < half; u += 17) this.lines.lineBetween(p.homeX + u, railY + 2, p.homeX + u, railY + 7);
      for (const side of [-1, 1]) this.parts.put(p.id, `hook${on}`, depth - 1, p.homeX + side * (half - 4), railY - 1, side + 2).setScale(0.42).setAlpha(appear);
    } else if (p.kind === 'lift') {
      const top = -(p.homeY + p.reachY) - 16;
      const bottom = -(p.homeY - p.reachY) + 42;
      for (const side of [-1, 1]) {
        const cx = p.homeX + side * (p.w / 2 - 10);
        // Chain links, the same all along its way.
        for (let cy = top; cy < bottom; cy += 9) this.lines.strokeEllipse(cx, cy + 4, 6, 9, 10);
        this.parts.put(p.id, `hook${on}`, depth - 1, cx, top + 4, side + 2).setScale(0.42).setAlpha(appear);
      }
    }
    const frame = p.kind + on;
    const o = this.slabs.get(p.id);
    const tall = TALL[p.kind]! * 2;
    if (o.frame.name !== frame) o.setTexture('game', frame).setSlices(p.w * 2, tall, 60, 60, 0, 0);
    if (o.width !== p.w * 2) o.setSize(p.w * 2, tall);
    o.setPosition(x, y - 1).setAlpha(appear).setDepth(depth).setAngle(p.kind === 'cracked' ? (p.id % 2 ? 2 : -2) : 0);
  }

  /** A line that sags under weight, with small flags that swing. */
  private rope(p: Platform, x: number, y: number, push: number, appear: number, on: string, colors: typeof COLD, depth: number): void {
    const half = p.w / 2;
    const at = (u: number) => y + 1 + (5 + push * 13) * (1 - u * u);
    const n = p.w > 84 ? 4 : 2;
    for (let i = 0; i < n; i++) {
      // Leaves the middle free for the lantern.
      const u = n === 4 ? [-0.78, -0.42, 0.42, 0.78][i] : [-0.62, 0.62][i];
      this.parts.put(p.id, `flag_${(p.id + i) % 3}${on}`, depth, x + u * half, at(u) - 1, 5 + i)
        .setOrigin(0.5, 0.05).setAlpha(appear).setRotation(Math.sin(this.time * 2.2 + p.id + i * 1.3) * 0.09 + push * 0.14 * u);
    }
    this.ropes.lineStyle(5, colors.rope, appear).beginPath().moveTo(x - half, at(-1));
    for (let i = -5; i <= 6; i++) this.ropes.lineTo(x + (i / 6) * half, at(i / 6));
    this.ropes.strokePath();
    for (const side of [-1, 1]) this.parts.put(p.id, `hook${on}`, depth + 2, x + side * half, y + 6, side + 2).setAlpha(appear);
  }

  /** Breathes slowly, and is pressed flat when Glim lands on it. */
  private bellows(p: Platform, x: number, y: number, push: number, appear: number, depth: number): void {
    const breath = 1 + Math.sin(this.time * 3 + p.id) * 0.05;
    this.parts.put(p.id, 'bellows', depth + 1, x, y + 1, 10).setOrigin(0.5, 1).setAlpha(appear).setScale(0.5 * (1 + push * 0.16), 0.5 * (breath - push * 0.55));
  }

  /** Two halves turning apart as they fall. */
  private halves(p: Platform, x: number, y: number, on: string, depth: number): void {
    const drop = clamp((p.vy * p.vy) / 900000, 0, 1.4);
    for (const side of [-1, 1]) {
      this.parts.put(p.id, `cracked_half${on}`, depth, x + side * (p.w / 4 + drop * 14), y + 12, side + 2).setFlipX(side > 0).setRotation(side * drop);
    }
  }
}
