import Phaser from 'phaser';
import type { Input } from '../input/input';
import { lerp } from '../sim/geometry';
import type { Session } from '../session';
import { FIELD_W, MAKKHI, PLATFORM, PLAYER } from '../sim/tuning';
import { FixedStep } from './fixedStep';
import { layoutFor } from './layout';

const COLOURS = { counter: 0x1e1a2b, chajja: 0x1f7a74, patra: 0xd8412f, trolley: 0xefa72b };

/** Grey-box view: plain rectangles, to judge the movement on its own. */
export class GameScene extends Phaser.Scene {
  private g!: Phaser.GameObjects.Graphics;
  private readonly clock = new FixedStep();
  private world: unknown;

  constructor(private readonly session: Session, private readonly controls: Input, private readonly onFrame: () => void) {
    super('Game');
  }

  create(): void {
    this.g = this.add.graphics();
  }

  override update(_time: number, delta: number): void {
    const { session, g } = this;
    if (this.world !== session.world) {
      this.world = session.world;
      this.clock.reset();
    }
    const w = session.world;
    const running = session.phase === 'playing' || session.phase === 'over';
    const a = running ? this.clock.advance(delta / 1000, () => w.step(this.controls.read())) : 1;
    w.events.length = 0;
    if (w.over && session.phase === 'playing') session.phase = 'over';

    const view = layoutFor(this.scale.width, this.scale.height);
    const cam = this.cameras.main;
    cam.setZoom(view.scale);
    cam.centerOn(FIELD_W / 2, -lerp(w.prevCamY, w.camY, a) - view.h / 2);
    g.clear();
    for (const p of w.platforms) {
      g.fillStyle(COLOURS[p.kind]);
      g.fillRect(lerp(p.prevX, p.x, a) - p.w / 2, -lerp(p.prevY, p.y, a), p.w, PLATFORM.thickness);
    }
    g.fillStyle(0xef972b);
    for (const b of w.biscuits) g.fillCircle(b.x, -b.y, 10);
    g.fillStyle(0xd8412f);
    for (const e of w.enemies) g.fillCircle(e.x, -e.y, MAKKHI.radius);
    g.fillStyle(0x1e1a2b);
    for (const s of w.shots) g.fillCircle(s.x, -lerp(s.prevY, s.y, a), 7);
    const p = w.player;
    const x = lerp(p.prevX, p.x, a);
    g.fillStyle(p.safe > 0 ? 0x999999 : 0x1e1a2b);
    for (const dx of [-FIELD_W, 0, FIELD_W]) g.fillRect(x + dx - PLAYER.hitW / 2, -lerp(p.prevY, p.y, a) - PLAYER.hitH, PLAYER.hitW, PLAYER.hitH);
    g.lineStyle(2, 0x1e1a2b, 0.3).strokeRect(0, -w.camY - view.h, FIELD_W, view.h);
    this.onFrame();
  }
}
