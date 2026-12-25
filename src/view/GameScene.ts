import Phaser from 'phaser';
import type { Input } from '../input/input';
import { GAME_NAME, ZONE_NAMES } from '../names';
import type { Session } from '../session';
import type { SimEvent } from '../sim/events';
import { clamp, lerp } from '../sim/geometry';
import type { Platform } from '../sim/platforms';
import { FIELD_W, PLATFORM, PX_PER_M, ZONES } from '../sim/tuning';
import type { World } from '../sim/world';
import { Backdrop, SIDES } from './Backdrop';
import { FixedStep } from './fixedStep';
import { Glass } from './Glass';
import { INK, INK_CSS, InkFilter } from './inks';
import { layoutFor, type Layout } from './layout';
import { ATLASES, image, Pool } from './sprites';

const DEPTH = { scenery: -20, sign: -30, rail: 0, platform: 10, biscuit: 15, enemy: 20, shot: 25, player: 30, bits: 35, tapri: SIDES + 5 };
/** The title frames the tapri from its counter to its awning, with the glass drawn larger. */
const TITLE = { zoom: 1.5, middle: 146, height: 700, seconds: 0.7, glass: 1.45 };
const MAX_SHAKE = 6;
const FREEZE = { hit: 0.06, stomp: 0.04 };

type Stretchy = Phaser.GameObjects.NineSlice;

export interface SceneHooks {
  onEvent(event: SimEvent, world: World): void;
  onFrame(): void;
}

/** Draws the simulation. It reads state and events, and never changes the rules. */
export class GameScene extends Phaser.Scene {
  private readonly clock = new FixedStep();
  private readonly calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private world?: World;
  private inks!: InkFilter;
  private backdrop!: Backdrop;
  private glass!: Glass;
  private rails!: Phaser.GameObjects.Graphics;
  private platforms!: Pool<Stretchy>;
  private stops!: Pool<Phaser.GameObjects.Image>;
  private images!: Pool<Phaser.GameObjects.Image>;
  private readonly dips = new Map<number, number>();
  /** Awning and name board, pulled up out of the way when a run starts. */
  private hanging!: Phaser.GameObjects.Container;
  private burst!: Record<'dust' | 'splash' | 'scrap' | 'bit', Phaser.GameObjects.Particles.ParticleEmitter>;
  private steam!: Phaser.GameObjects.Particles.ParticleEmitter;
  /** 0 on the title, 1 once the camera has settled into the run. */
  private pose = 0;
  private shake = 0;
  private clockTime = 0;

  constructor(private readonly session: Session, private readonly controls: Input, private readonly hooks: SceneHooks) {
    super('Game');
  }

  preload(): void {
    for (const key of ATLASES) this.load.atlas(key, `art/${key}.webp`, `art/${key}.json`);
  }

  create(): void {
    const cam = this.cameras.main.setBackgroundColor(INK.paper);
    this.inks = cam.filters.external.add(new InkFilter(cam)) as InkFilter;
    this.backdrop = new Backdrop(this);
    this.buildTapri();
    this.buildSigns();
    this.rails = this.add.graphics().setDepth(DEPTH.rail);
    this.platforms = new Pool(() => this.add.nineslice(0, 0, 'game', 'chajja', 192, 68, 60, 60).setScale(0.5).setOrigin(0.5, 0).setDepth(DEPTH.platform));
    this.stops = new Pool(() => image(this, 'game', 'railstop', DEPTH.rail));
    this.images = new Pool(() => image(this, 'game', 'biscuit', DEPTH.biscuit));
    this.glass = new Glass(this, DEPTH.player);

    const fling = (frame: string, speed: number, gravityY: number, lifespan: number) =>
      this.add
        .particles(0, 0, 'game', {
          frame, emitting: false, speed: { min: speed * 0.4, max: speed }, angle: { min: 200, max: 340 },
          gravityY, lifespan: { min: lifespan * 0.6, max: lifespan }, scale: { start: 0.5, end: 0.12 }, rotate: { min: 0, max: 360 }, maxAliveParticles: 60,
        })
        .setDepth(DEPTH.bits);
    this.burst = { dust: fling('dust', 130, 160, 380), splash: fling('splash', 380, 1100, 800), scrap: fling('scrap', 220, 900, 700), bit: fling('bit', 320, 900, 700) };
    this.steam = this.add
      .particles(0, 0, 'game', {
        frame: 'steam', emitting: false, speedY: { min: 10, max: 50 }, speedX: { min: -14, max: 14 }, lifespan: 520,
        scaleX: { start: 0.35, end: 0.6 }, scaleY: { start: 0.35, end: 0.6 }, alpha: { start: 0.9, end: 0 },
      })
      .setDepth(DEPTH.player - 1);
  }

  private buildTapri(): void {
    image(this, 'game', 'tapri', DEPTH.scenery).setOrigin(0.5, 0).setPosition(FIELD_W / 2, -3).setDepth(DEPTH.tapri);
    for (const [frame, x] of [['stove', 118], ['jar', 418], ['stack', 482]] as const) {
      image(this, 'game', frame, DEPTH.scenery).setOrigin(0.5, 1).setPosition(x, -1);
    }
    const word = (text: string, y: number, size: number) =>
      [INK_CSS.danger, INK_CSS.ink].map((color, i) =>
        this.add.text(i ? 0 : 3, i ? y : y + 3, text, { fontFamily: 'Yatra One', fontSize: size, color, resolution: 3, padding: { x: 6, y: 10 } }).setOrigin(0.5),
      );
    this.hanging = this.add
      .container(FIELD_W / 2, 0, [
        image(this, 'game', 'board', 0).setPosition(2, -288),
        image(this, 'game', 'awning', 0).setPosition(0, -445),
        ...word(GAME_NAME.hindi, -318, 62),
        ...word(GAME_NAME.latin, -218, 42),
      ])
      .setDepth(DEPTH.tapri);
  }

  /** Each zone starts with a painted board on the wall behind the game. */
  private buildSigns(): void {
    for (const zone of ZONES.slice(1)) {
      const y = -(zone.from * PX_PER_M + 60);
      const { latin, hindi } = ZONE_NAMES[zone.id];
      const line = (text: string, dy: number, size: number) =>
        this.add.text(FIELD_W / 2 - 2, y + dy, text, { fontFamily: 'Yatra One', fontSize: size, color: INK_CSS.ink, resolution: 3, padding: { x: 4, y: 6 } }).setOrigin(0.5).setDepth(DEPTH.sign);
      image(this, 'game', 'sign', DEPTH.sign).setPosition(FIELD_W / 2, y);
      line(hindi, -20, 30);
      line(`${latin}  ${zone.from} m`, 16, 19);
    }
  }

  override update(_time: number, delta: number): void {
    const { session } = this;
    const w = session.world;
    const dt = delta / 1000;
    if (this.world !== w) {
      this.world = w;
      this.clock.reset();
      this.dips.clear();
      this.glass.reset();
      this.controls.ignoreShot();
      this.shake = 0;
    }
    const live = session.phase === 'playing' || session.phase === 'over';
    const a = live ? this.clock.advance(dt, () => w.step(this.controls.read())) : session.phase === 'paused' ? this.lastAlpha : 1;
    this.lastAlpha = a;
    for (const e of w.events) this.react(e);
    w.events.length = 0;

    const still = session.phase === 'paused' ? 0 : dt;
    this.clockTime += still;
    this.pose = session.phase === 'title' ? 0 : Math.min(1, this.pose + still / TITLE.seconds);
    const view = this.aim(w, a, still);
    this.drawWorld(w, a, still);
    this.backdrop.update(view, w.topY / PX_PER_M);
    this.inks.setHeight(w.topY / PX_PER_M);
    this.hooks.onFrame();
  }
  private lastAlpha = 1;

  /** Where the counter panel is on screen, in CSS px. The play button is painted on it. */
  panel = { x: 0, y: 0 };

  private aim(w: World, a: number, dt: number): { bottom: number; w: number; h: number } {
    const ratio = this.scale.width / window.innerWidth;
    const fit: Layout = layoutFor(window.innerWidth, window.innerHeight);
    const t = this.pose * this.pose * (3 - 2 * this.pose);
    const zoom = lerp(Math.min(TITLE.zoom, fit.h / TITLE.height), 1, t);
    const h = fit.h / zoom;
    const bottom = lerp(TITLE.middle - h / 2, lerp(w.prevCamY, w.camY, a), t);
    this.shake = Math.max(0, this.shake - dt * 22);
    const jitter = () => (this.calm ? 0 : (Math.random() * 2 - 1) * Math.min(this.shake, MAX_SHAKE));
    const cam = this.cameras.main;
    cam.setZoom(fit.scale * ratio * zoom);
    cam.centerOn(FIELD_W / 2 + jitter(), -(bottom + h / 2) + jitter());
    this.hanging.y = -900 * this.pose * this.pose;
    this.hanging.setVisible(this.pose < 1);
    this.panel = { x: window.innerWidth / 2, y: window.innerHeight - (-146 - bottom) * fit.scale * zoom };
    return { bottom: bottom - MAX_SHAKE, w: fit.w / zoom + 2 * MAX_SHAKE, h: h + 2 * MAX_SHAKE };
  }

  private drawWorld(w: World, a: number, dt: number): void {
    const appear = clamp(this.pose * 2, 0, 1);
    this.rails.clear().lineStyle(3, INK.ink, appear);
    for (const p of w.platforms) if (p.kind !== 'counter') this.drawPlatform(p, a, dt, appear);
    this.platforms.sweep();
    this.stops.sweep();

    for (const b of w.biscuits) {
      this.images.get(b.id).setFrame('biscuit').setDepth(DEPTH.biscuit).setAlpha(appear).setFlipX(false)
        .setPosition(b.x, -b.y + Math.sin(this.clockTime * 3 + b.x) * 2.5).setRotation(Math.sin(this.clockTime * 2 + b.id) * 0.12);
    }
    for (const e of w.enemies) {
      this.images.get(e.id).setFrame(`makkhi_${Math.floor(this.clockTime * 18) % 2}`).setDepth(DEPTH.enemy).setAlpha(appear).setRotation(0)
        .setPosition(lerp(e.prevX, e.x, a), -lerp(e.prevY, e.y, a) - 4).setFlipX(e.x < e.prevX);
    }
    for (const s of w.shots) {
      this.images.get(-s.id).setFrame('drop').setDepth(DEPTH.shot).setAlpha(1).setRotation(0).setFlipX(false).setPosition(s.x, -lerp(s.prevY, s.y, a));
    }
    this.images.sweep();

    const p = w.player;
    const x = lerp(p.prevX, p.x, a);
    const y = -lerp(p.prevY, p.y, a);
    const idle = this.session.phase === 'title';
    this.glass.update(x, y, {
      vx: p.vx, vy: p.vy, chai: p.chai, safe: w.over ? 0 : p.safe, idle, dead: w.over !== null,
      size: lerp(TITLE.glass, 1, this.pose), scared: !idle && p.vy < 0 && p.y < w.camY + 150,
    }, FIELD_W, dt);
    // Steam trails while rising, and curls slowly on the title.
    const every = idle ? 0.35 : p.vy > 260 ? 0.05 : Infinity;
    this.steamWait = Math.min(this.steamWait - dt, every);
    if (this.steamWait <= 0 && dt > 0 && !w.over && p.chai > 0) {
      this.steamWait = every;
      this.steam.emitParticleAt(x + (Math.random() * 24 - 12), y + (idle ? -104 : -8));
    }
  }
  private steamWait = 0;

  private drawPlatform(p: Platform, a: number, dt: number, appear: number): void {
    const x = lerp(p.prevX, p.x, a);
    let y = -lerp(p.prevY, p.y, a);
    if (p.broken) {
      // Two halves turning apart as they fall.
      const drop = clamp((p.vy * p.vy) / 900000, 0, 1.4);
      for (const side of [-1, 1]) {
        this.images.get(p.id * 2 * side - 1e6 * side).setFrame('patra_half').setDepth(DEPTH.platform).setAlpha(1).setFlipX(side > 0)
          .setPosition(x + side * (p.w / 4 + drop * 14), y + 12).setRotation(side * drop);
      }
      return;
    }
    const dip = this.dips.get(p.id);
    if (dip !== undefined) {
      const left = dip - dt;
      if (left <= 0) this.dips.delete(p.id);
      else this.dips.set(p.id, left);
      y += Math.sin((Math.max(0, left) / 0.22) * Math.PI) * 7;
    }
    if (p.kind === 'trolley') {
      const railY = y + PLATFORM.thickness + 12;
      const half = p.reach + p.w / 2 - 6;
      this.rails.lineBetween(p.homeX - half, railY, p.homeX + half, railY);
      this.stops.get(p.id * 2).setPosition(p.homeX - half, railY - 2).setAlpha(appear);
      this.stops.get(p.id * 2 + 1).setPosition(p.homeX + half, railY - 2).setAlpha(appear);
    }
    const o = this.platforms.get(p.id);
    const height = p.kind === 'patra' ? 56 : 68;
    if (o.frame.name !== p.kind) o.setTexture('game', p.kind).setSlices(p.w * 2, height, 60, 60, 0, 0);
    if (o.width !== p.w * 2) o.setSize(p.w * 2, height);
    o.setPosition(x, y - 1).setAlpha(appear).setAngle(p.kind === 'patra' ? (p.id % 2 ? 2.5 : -2.5) : 0);
  }

  /** The only place where things that happened become things you see. */
  private react(e: SimEvent): void {
    const w = this.world!;
    if (e.type === 'landed') {
      this.glass.land();
      this.dips.set(e.id, 0.22);
      this.burst.dust.explode(5, e.x, -e.y);
    } else if (e.type === 'broke') this.burst.scrap.explode(8, e.x, -e.y);
    else if (e.type === 'biscuit') this.burst.dust.explode(4, e.x, -e.y);
    else if (e.type === 'stomped' || e.type === 'shotDown') {
      this.burst.bit.explode(9, e.x, -e.y);
      if (e.type === 'stomped') {
        this.glass.land();
        this.clock.freeze(FREEZE.stomp);
      }
    } else if (e.type === 'hit') {
      this.burst.splash.explode(16, e.x, -e.y - 45);
      this.glass.jolt();
      this.clock.freeze(FREEZE.hit);
      this.shake = MAX_SHAKE;
    } else if (e.type === 'runOver') this.burst.splash.explode(22, w.player.x, -Math.max(w.player.y + 40, w.camY + 6));
    this.hooks.onEvent(e, w);
  }
}
