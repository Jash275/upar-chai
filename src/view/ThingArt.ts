import type Phaser from 'phaser';
import { clamp, lerp } from '../sim/geometry';
import type { Enemy } from '../sim/enemies';
import { ADRAK, CHHATRI, FIELD_W, KABOOTAR, KAUWA, PATANG, PLAYER, ROCKET, STORM, WIRE } from '../sim/tuning';
import type { World } from '../sim/world';
import { INK } from './inks';
import { image, Parts } from './sprites';

const RING = 47;

/** Draws enemies, pickups, shots, and the power-ups the glass is using. */
export class ThingArt {
  private readonly parts: Parts;
  private readonly lines: Phaser.GameObjects.Graphics;
  private readonly rings: Phaser.GameObjects.Graphics;
  private time = 0;

  constructor(scene: Phaser.Scene, private readonly depth: { item: number; enemy: number; shot: number; player: number }) {
    this.parts = new Parts(() => image(scene, 'game', 'biscuit', depth.item));
    this.lines = scene.add.graphics().setDepth(depth.enemy - 1);
    this.rings = scene.add.graphics().setDepth(depth.player + 2);
  }

  draw(w: World, a: number, dt: number, appear: number): void {
    this.time += dt;
    this.lines.clear();
    this.rings.clear();
    for (const b of w.biscuits) {
      this.parts.put(b.id, 'biscuit', this.depth.item, b.x, -b.y + Math.sin(this.time * 3 + b.x) * 2.5).setAlpha(appear).setRotation(Math.sin(this.time * 2 + b.id) * 0.12);
    }
    for (const k of w.pickups) {
      this.parts.put(k.id, k.kind, this.depth.item, k.x, -k.y - 6 + Math.sin(this.time * 3 + k.id) * 4).setAlpha(appear).setRotation(Math.sin(this.time * 2.1 + k.id) * 0.08);
    }
    for (const e of w.enemies) this.enemy(e, w, a, appear);
    for (const s of w.shots) {
      this.parts.put(s.id, 'drop', this.depth.shot, s.x, -lerp(s.prevY, s.y, a), 30).setRotation(s.vx / 1150);
    }
    if (!w.over) this.powers(w, a);
    this.parts.sweep();
  }

  private enemy(e: Enemy, w: World, a: number, appear: number): void {
    const x = lerp(e.prevX, e.x, a);
    const y = -lerp(e.prevY, e.y, a);
    const { depth, time } = this;
    const put = (frame: string, dx = 0, dy = 0, part = 0) => this.parts.put(e.id, frame, depth.enemy, x + dx, y + dy, part).setAlpha(appear);
    switch (e.kind) {
      case 'makkhi':
        return void put(`makkhi_${Math.floor(time * 18) % 2}`, 0, -4).setFlipX(e.x < e.prevX);
      case 'kabootar': {
        const puff = 1 + (Math.sin(time * 3.4 + e.id) + 1) * 0.055;
        return void put('kabootar', 0, KABOOTAR.radius + 1).setOrigin(0.5, 1).setScale(0.5 * puff).setFlipX(w.player.x < e.x);
      }
      case 'kauwa': {
        const flying = e.state === 'act';
        const frame = flying ? `kauwa_fly${Math.floor(time * 9) % 2}` : `kauwa_${e.state}`;
        if (!flying) {
          const wall = e.dir > 0 ? 0 : FIELD_W;
          this.lines.lineStyle(6, INK.ink, appear).lineBetween(wall, y + 21, x + e.dir * 14, y + 21);
        }
        // While it caws, its path is drawn out in dashes.
        if (e.state === 'warn') {
          const span = FIELD_W - 2 * KAUWA.edge;
          for (let t = 0.1; t < 1; t += 0.075) {
            const dip = (u: number) => y + KAUWA.dip * 4 * u * (1 - u);
            this.lines.lineStyle(4, INK.danger).lineBetween(x + e.dir * t * span, dip(t), x + e.dir * (t + 0.035) * span, dip(t + 0.035));
          }
        }
        return void put(frame, e.state === 'warn' ? Math.sin(time * 60) * 1.5 : 0, -4).setFlipX(e.dir < 0);
      }
      case 'patang': {
        // Glass-coated string: a red line with glints.
        const sway = (t: number) => x + Math.sin(time * 3 + t * 5) * 5 * t;
        for (const [thick, color] of [[6, INK.ink], [3, INK.danger]] as const) {
          this.lines.lineStyle(thick, color, appear).beginPath().moveTo(x, y + 26);
          for (let i = 1; i <= 8; i++) this.lines.lineTo(sway(i / 8), y + 26 + ((PATANG.string - 26) * i) / 8);
          this.lines.strokePath();
        }
        for (let i = 1; i <= 4; i++) {
          const cy = y + 26 + ((PATANG.string - 26) * i) / 4.2;
          this.lines.lineStyle(3, INK.ink, appear).lineBetween(sway(i / 4.2) - 5, cy - 3, sway(i / 4.2) + 5, cy + 3);
        }
        return void put('patang', 0, 2).setRotation(Math.sin(time * 2 + e.id) * 0.16);
      }
      case 'wire': {
        put('wire', 0, 4).setScale((WIRE.width + 16) / 264);
        if (e.state === 'act') put('spark', 0, 2, 1).setFlipX(Math.floor(time * 18) % 2 > 0).setFlipY(Math.floor(time * 13) % 2 > 0);
        else if (e.state === 'warn' && Math.floor(time * 14) % 2) put('sparklet', 0, 4, 1).setRotation(time * 9);
        return;
      }
      case 'storm':
        this.lightning(e, x, y);
        return void put('storm', e.state === 'warn' ? Math.sin(time * 50) * 2 : 0, -18);
    }
  }

  private lightning(e: Enemy, x: number, y: number): void {
    const half = STORM.width / 2;
    if (e.state === 'warn') {
      const lit = Math.floor(e.left * 10) % 2 === 0;
      this.lines.fillStyle(INK.danger, lit ? 0.3 : 0.14).fillRect(x - half, y + 10, STORM.width, STORM.length - 10);
      this.lines.lineStyle(4, INK.danger);
      for (let d = 10; d < STORM.length; d += 26) for (const s of [-half, half]) this.lines.lineBetween(x + s, y + d, x + s, y + d + 14);
    }
    if (e.state !== 'act') return;
    const jag = Math.floor(e.left * 24);
    for (const [thick, color] of [[20, INK.ink], [13, INK.danger], [4, INK.paper]] as const) {
      this.lines.lineStyle(thick, color).beginPath().moveTo(x, y + 6);
      for (let i = 1; i <= 9; i++) this.lines.lineTo(x + ((i + jag) % 2 ? 1 : -1) * (6 + ((i * 7 + jag * 3) % 6)), y + (STORM.length * i) / 9);
      this.lines.strokePath();
    }
  }

  private powers(w: World, a: number): void {
    const p = w.player;
    const px = lerp(p.prevX, p.x, a);
    const y = -lerp(p.prevY, p.y, a);
    const sway = clamp(p.vx / PLAYER.maxVx, -1, 1);
    // Drawn twice near an edge, like the glass itself.
    [px, px < FIELD_W / 2 ? px + FIELD_W : px - FIELD_W].forEach((x, i) => {
      if (i && Math.abs(x - FIELD_W / 2) > FIELD_W / 2 + 50) return;
      const put = (frame: string, dx: number, dy: number, part: number, front = false) => this.parts.put(i + 1, frame, this.depth.player + (front ? 1 : -1), x + dx, y + dy, part);
      if (p.rocket > 0) {
        put('rocket', 26, -34, 20).setScale(0.72).setRotation(sway * 0.12);
        put('flame', 25, 16, 21).setOrigin(0.5, 0.1).setScale(0.6, 0.55 + 0.15 * Math.sin(this.time * 50));
      }
      if (p.chhatri > 0) put('chhatri', 8, -88, 22).setScale(0.86).setRotation(sway * 0.3 + Math.sin(this.time * 5) * 0.05);
      if (p.saucer) put('saucer', 0, 3, 23, true).setRotation(sway * 0.15);
      // The time left is a ring around the glass, one for each power.
      const left: [number, number][] = [[p.rocket / ROCKET.time, INK.warm], [p.chhatri / CHHATRI.time, INK.cool], [p.adrak / ADRAK.time, INK.warm]];
      left.filter(([t]) => t > 0).forEach(([t, color], n) => {
        const r = RING + n * 9;
        for (const [thick, ink] of [[8, INK.ink], [4, color]] as const) {
          this.rings.lineStyle(thick, ink).beginPath().arc(x, y - 34, r, -Math.PI / 2, -Math.PI / 2 + t * Math.PI * 2).strokePath();
        }
      });
    });
  }
}
