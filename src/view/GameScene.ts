import Phaser from 'phaser';
import type { Input } from '../input/input';
import { GAME_NAME, type GlassId, lessonText, ZONE_NAMES } from '../names';
import type { Session } from '../session';
import type { LessonId, SimEvent } from '../sim/events';
import { clamp, lerp } from '../sim/geometry';
import { FIELD_W, PX_PER_M, ZONES } from '../sim/tuning';
import type { World } from '../sim/world';
import { Backdrop, SIDES } from './Backdrop';
import { FixedStep } from './fixedStep';
import { Glass } from './Glass';
import { INK, INK_CSS, InkFilter } from './inks';
import { layoutFor, type Layout } from './layout';
import { PlatformArt } from './PlatformArt';
import { ATLASES, image } from './sprites';
import { ThingArt } from './ThingArt';

/** Width inside the frame of a zone sign. */
const SIGN_ROOM = 232;
const DEPTH = { scenery: -20, sign: -30, prompt: -25, platform: 10, biscuit: 15, enemy: 20, shot: 25, player: 30, bits: 35, tapri: SIDES + 5 };
/** The title frames the tapri from its counter to its awning, with the glass drawn larger. */
const TITLE = { zoom: 1.5, middle: 75, height: 780, seconds: 0.7, glass: 1.45 };
const MAX_SHAKE = 6;
const FREEZE = { hit: 0.06, stomp: 0.04 };

/** A height worth beating, painted across the world. */
export interface Marker {
  metres: number;
  label: string;
}

export interface SceneHooks {
  markers(): Marker[];
  glass(): GlassId;
  settings(): { calm: boolean; shake: boolean };
  onEvent(event: SimEvent, world: World): void;
  onFrame(): void;
}

/** Where a prompt near this height is hidden least by platforms and enemies. */
function clearSpot(w: World, height: number, halfW: number, halfH: number): { x: number; y: number } {
  let best = { x: 0, y: 0, cost: Infinity };
  for (let dy = 10; dy <= 150; dy += 10) {
    for (const x of [FIELD_W / 2, halfW, FIELD_W - halfW, (FIELD_W / 2 + halfW) / 2, (1.5 * FIELD_W - halfW) / 2]) {
      const y = height + dy;
      const hidden = w.platforms.filter((p) => Math.abs(p.homeX - x) < halfW + p.w / 2 && p.y > y - halfH + 4 && p.y < y + halfH + 24 + (p.cooker ? 60 : 0)).length;
      const crossed = w.enemies.filter((e) => Math.abs(e.x - x) < halfW + 30 && Math.abs(e.y - y) < halfH + 26).length;
      const cost = (hidden + crossed) * 1000 + Math.abs(dy - 60);
      if (cost < best.cost) best = { x, y, cost };
    }
  }
  return best;
}

/** Draws the simulation. It reads state and events, and never changes the rules. */
export class GameScene extends Phaser.Scene {
  private readonly clock = new FixedStep();
  private world?: World;
  private inks!: InkFilter;
  private backdrop!: Backdrop;
  private glass!: Glass;
  private platforms!: PlatformArt;
  private things!: ThingArt;
  /** Text that belongs to one run: lessons and height markers. */
  private painted: Phaser.GameObjects.GameObject[] = [];
  private readonly prompts = new Map<LessonId, Phaser.GameObjects.Text>();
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
    this.backdrop = new Backdrop(this, () => this.hooks.settings().calm);
    this.buildTapri();
    this.buildSigns();
    this.platforms = new PlatformArt(this, DEPTH.platform);
    this.things = new ThingArt(this, { item: DEPTH.biscuit, enemy: DEPTH.enemy, shot: DEPTH.shot, player: DEPTH.player });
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
    this.signs = ZONES.slice(1).map((zone) => {
      const { latin, hindi } = ZONE_NAMES[zone.id];
      const line = (text: string, y: number, size: number) =>
        this.add.text(-2, y, text, { fontFamily: 'Yatra One', fontSize: size, color: INK_CSS.ink, resolution: 3, padding: { x: 4, y: 6 } }).setOrigin(0.5);
      const board = this.add.container(0, 0, [image(this, 'game', 'sign', 0), line(hindi, -20, 30), line(latin, 17, 23)]);
      for (const words of board.list.slice(1) as Phaser.GameObjects.Text[]) words.setScale(Math.min(1, SIGN_ROOM / words.width));
      return { y: zone.from * PX_PER_M, board: board.setDepth(DEPTH.sign).setVisible(false) };
    });
  }
  private signs: { y: number; board: Phaser.GameObjects.Container }[] = [];

  private hangSigns(w: World): void {
    for (const { y, board } of this.signs) {
      if (board.visible || y > w.camY + 1100 || y < w.camY - 200) continue;
      const spot = clearSpot(w, y, 125, 50);
      board.setPosition(spot.x, -spot.y).setVisible(true);
    }
  }

  private words(x: number, y: number, words: string, size: number): Phaser.GameObjects.Text {
    return this.add.text(x, y, words, { fontFamily: 'Yatra One', fontSize: size, color: INK_CSS.ink, stroke: INK_CSS.paper, strokeThickness: 8, align: 'center', resolution: 3, padding: { x: 6, y: 8 } }).setOrigin(0.5).setDepth(DEPTH.prompt);
  }

  /** First-run prompts, painted once the platforms around them exist, and gone once learned. */
  private paintLessons(w: World, dt: number, appear: number): void {
    for (const l of w.lessons) {
      if (this.prompts.has(l.id) || l.y > w.camY + 1100) continue;
      const prompt = this.words(0, 0, lessonText(l.id), 27);
      const spot = clearSpot(w, l.y, prompt.width / 2 + 6, prompt.height / 2);
      this.prompts.set(l.id, prompt.setPosition(spot.x, -spot.y));
      this.painted.push(prompt);
    }
    for (const [id, prompt] of this.prompts) {
      const left = w.lessons.find((l) => l.id === id);
      prompt.setAlpha(left && !left.done ? appear : Math.max(0, prompt.alpha - dt * 2.5));
    }
  }

  /** Lines at the heights to beat, painted on the wall. */
  private paintRun(): void {
    for (const o of this.painted) o.destroy();
    this.prompts.clear();
    this.painted = [];
    for (const { board } of this.signs) board.setVisible(false);
    for (const { metres, label } of this.hooks.markers()) {
      const y = -metres * PX_PER_M;
      const line = this.add.graphics().setDepth(DEPTH.prompt).lineStyle(4, INK.ink);
      for (let x = 6; x < FIELD_W; x += 24) line.lineBetween(x, y, x + 13, y);
      this.painted.push(line, this.words(FIELD_W - 12, y - 18, `${label} ${metres} m`, 21).setOrigin(1, 0.5));
    }
  }

  override update(): void {
    const { session } = this;
    // Real time: Phaser smooths its own delta, which runs slow on a slow machine.
    const now = performance.now();
    const dt = Math.min((now - this.lastFrame) / 1000, 0.5);
    this.lastFrame = now;
    session.tick(dt);
    const w = session.world;
    if (this.world !== w) {
      this.world = w;
      this.clock.reset();
      this.platforms.reset();
      this.paintRun();
      this.glass.reset();
      this.controls.ignoreShot();
      this.shake = 0;
    }
    const live = session.phase === 'playing' || session.phase === 'over';
    const a = live ? this.clock.advance(dt, () => w.step(this.controls.read())) : session.phase === 'title' ? 1 : this.lastAlpha;
    this.lastAlpha = a;
    for (const e of w.events) this.react(e);
    w.events.length = 0;

    const still = session.phase === 'paused' || session.phase === 'countdown' ? 0 : dt;
    this.clockTime += still;
    this.pose = session.phase === 'title' ? 0 : Math.min(1, this.pose + still / TITLE.seconds);
    const view = this.aim(w, a, still);
    this.drawWorld(w, a, still);
    this.backdrop.update(view, w.topY / PX_PER_M, w.wind, still);
    this.inks.setHeight(w.topY / PX_PER_M);
    this.hooks.onFrame();
  }
  private lastAlpha = 1;
  private lastFrame = performance.now();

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
    const { calm, shake } = this.hooks.settings();
    const jitter = () => (calm || !shake ? 0 : (Math.random() * 2 - 1) * Math.min(this.shake, MAX_SHAKE));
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
    this.platforms.draw(w.platforms, a, dt, appear);
    this.things.draw(w, a, dt, appear);
    this.paintLessons(w, dt, appear);
    this.hangSigns(w);

    this.glass.wear(this.hooks.glass());
    const p = w.player;
    const x = lerp(p.prevX, p.x, a);
    const y = -lerp(p.prevY, p.y, a);
    const idle = this.session.phase === 'title';
    this.glass.update(x, y, {
      vx: p.vx, vy: p.vy, chai: p.chai, safe: w.over ? 0 : p.safe, idle, dead: w.over !== null, rocket: p.rocket > 0,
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

  /** The only place where things that happened become things you see. */
  private react(e: SimEvent): void {
    const w = this.world!;
    if (e.type === 'landed') {
      this.glass.land();
      this.platforms.land(e.id);
      this.burst.dust.explode(5, e.x, -e.y);
      if (e.cooker) for (let i = 0; i < 9; i++) this.steam.emitParticleAt(e.x + Math.random() * 60 - 30, -e.y - 20 - Math.random() * 40);
    } else if (e.type === 'broke') this.burst[e.platform === 'cloud' ? 'dust' : 'scrap'].explode(8, e.x, -e.y);
    else if (e.type === 'biscuit') this.burst.dust.explode(4, e.x, -e.y);
    else if (e.type === 'pickup' || e.type === 'blocked') this.burst.bit.explode(8, e.x, -e.y);
    else if (e.type === 'streak') this.burst.dust.explode(12, e.x, -e.y);
    else if (e.type === 'struck') this.shake = Math.max(this.shake, 3);
    else if (e.type === 'stomped' || e.type === 'shotDown' || e.type === 'smashed') {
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
