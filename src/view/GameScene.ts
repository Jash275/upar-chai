import Phaser from 'phaser';
import type { Input } from '../input/input';
import { type LookId, lessonText, ZONE_NAMES } from '../names';
import type { Session } from '../session';
import type { LessonId, SimEvent } from '../sim/events';
import { clamp, lerp } from '../sim/geometry';
import { FIELD_W, PX_PER_M, ZONES } from '../sim/tuning';
import type { World } from '../sim/world';
import { Backdrop, SIDES } from './Backdrop';
import { FixedStep } from './fixedStep';
import { Glim } from './Glim';
import { layoutFor, type Layout } from './layout';
import { PlatformArt } from './PlatformArt';
import { ATLASES, image } from './sprites';
import { ThingArt } from './ThingArt';

/** Width inside the frame of a zone sign. */
const SIGN_ROOM = 204;
const CREAM = '#FFF1CF';
const FONT = { fontFamily: 'Fredoka', fontStyle: '600' };
const DEPTH = { sign: -30, prompt: -25, light: -20, glow: -19, platform: 10, firefly: 15, enemy: 20, shot: 25, player: 30, bits: 35, dark: SIDES + 2, lit: SIDES + 3, hearth: SIDES + 5 };
/** The title frames the hearth and the name above it, with Glim drawn larger. */
const TITLE = { zoom: 1.5, middle: 75, height: 780, seconds: 0.7, glim: 1.45, name: 335 };
/** Seconds the screen takes to go dark after a run, and how dark. */
const DARKEN = { seconds: 0.5, alpha: 0.72 };
/** After a run the camera sinks to the lanterns Glim lit, at most this far, in this many seconds. */
const LOOK_BACK = { most: 620, seconds: 0.8 };
const MAX_SHAKE = 6;
const FREEZE = { hit: 0.06, stomp: 0.04 };

/** A height worth beating, painted across the world. */
export interface Marker {
  metres: number;
  label: string;
}

export interface SceneHooks {
  markers(): Marker[];
  look(): LookId;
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
      const hidden = w.platforms.filter((p) => Math.abs(p.homeX - x) < halfW + p.w / 2 && p.y > y - halfH + 4 && p.y < y + halfH + 24 + (p.bellows ? 60 : 0)).length;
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
  private backdrop!: Backdrop;
  private glim!: Glim;
  private dark!: Phaser.GameObjects.Graphics;
  private platforms!: PlatformArt;
  private things!: ThingArt;
  /** Text that belongs to one run: lessons and height markers. */
  private painted: Phaser.GameObjects.GameObject[] = [];
  private readonly prompts = new Map<LessonId, Phaser.GameObjects.Text>();
  /** The name, pulled up out of the way when a run starts. */
  private title!: Phaser.GameObjects.Image;
  private burst!: Record<'dust' | 'ember' | 'chip' | 'star' | 'droplet', Phaser.GameObjects.Particles.ParticleEmitter>;
  private sparks!: Phaser.GameObjects.Particles.ParticleEmitter;
  /** 0 on the title, 1 once the camera has settled into the run. */
  private pose = 0;
  /** 0 in play, 1 when the run is over and only the lit path still shows. */
  private night = 0;
  private back = 0;
  private shake = 0;
  private clockTime = 0;

  constructor(private readonly session: Session, private readonly controls: Input, private readonly hooks: SceneHooks) {
    super('Game');
  }

  preload(): void {
    for (const key of ATLASES) this.load.atlas(key, `art/${key}.webp`, `art/${key}.json`);
  }

  create(): void {
    this.cameras.main.setBackgroundColor(0x1b1328);
    this.backdrop = new Backdrop(this, () => this.hooks.settings().calm);
    this.buildHearth();
    this.buildSigns();
    this.dark = this.add.graphics().setDepth(DEPTH.dark);
    this.platforms = new PlatformArt(this, DEPTH.platform, DEPTH.lit, DEPTH.glow);
    this.things = new ThingArt(this, { item: DEPTH.firefly, enemy: DEPTH.enemy, shot: DEPTH.shot, player: DEPTH.player });
    this.glim = new Glim(this, DEPTH.player, DEPTH.light, DEPTH.lit + 2);

    const fling = (frame: string, speed: number, gravityY: number, lifespan: number, scale = 0.5) =>
      this.add
        .particles(0, 0, 'game', {
          frame, emitting: false, speed: { min: speed * 0.4, max: speed }, angle: { min: 200, max: 340 },
          gravityY, lifespan: { min: lifespan * 0.6, max: lifespan }, scale: { start: scale, end: 0.1 }, rotate: { min: 0, max: 360 }, maxAliveParticles: 60,
        })
        .setDepth(DEPTH.bits);
    this.burst = { dust: fling('dust', 130, 160, 380, 0.4), ember: fling('ember', 330, 700, 700), chip: fling('chip', 220, 900, 700), star: fling('star', 300, 500, 600), droplet: fling('droplet', 300, 1100, 650) };
    this.sparks = this.add
      .particles(0, 0, 'game', {
        frame: 'ember', emitting: false, speedY: { min: 20, max: 90 }, speedX: { min: -28, max: 28 }, lifespan: { min: 420, max: 900 },
        scale: { start: 0.42, end: 0.06 }, alpha: { start: 1, end: 0.3 },
      })
      .setDepth(DEPTH.player - 1);
  }

  private buildHearth(): void {
    image(this, 'game', 'hearth', DEPTH.hearth).setOrigin(0.5, 0).setPosition(FIELD_W / 2, -80);
    image(this, 'game', 'embers', DEPTH.player + 1).setOrigin(0.5, 1).setPosition(FIELD_W / 2, 9);
    this.title = image(this, 'game', 'title', DEPTH.hearth);
  }

  /** Each zone starts with its name on a board on the wall behind the game. */
  private buildSigns(): void {
    this.signs = ZONES.slice(1).map((zone) => {
      const name = this.add.text(0, 5, ZONE_NAMES[zone.id], { ...FONT, fontSize: 32, color: CREAM, resolution: 3, padding: { x: 4, y: 6 } }).setOrigin(0.5);
      const board = this.add.container(0, 0, [image(this, 'game', 'sign', 0), name.setScale(Math.min(1, SIGN_ROOM / name.width))]);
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
    return this.add.text(x, y, words, { ...FONT, fontSize: size, color: CREAM, stroke: '#17142E', strokeThickness: 7, align: 'center', resolution: 3, padding: { x: 6, y: 8 } }).setOrigin(0.5).setDepth(DEPTH.prompt);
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
      const line = this.add.graphics().setDepth(DEPTH.prompt).lineStyle(3, 0xffe59a, 0.8);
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
      this.glim.reset();
      this.night = 0;
      this.back = 0;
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
    this.hooks.onFrame();
  }
  private lastAlpha = 1;
  private lastFrame = performance.now();

  /** Lanterns lit in this run. */
  get lanterns(): number {
    return this.platforms?.lanterns ?? 0;
  }

  /** Where the mouth of the hearth is on screen, in CSS px. The play button sits in it. */
  panel = { x: 0, y: 0 };

  private aim(w: World, a: number, dt: number): { bottom: number; w: number; h: number } {
    const ratio = this.scale.width / window.innerWidth;
    const fit: Layout = layoutFor(window.innerWidth, window.innerHeight);
    const t = this.pose * this.pose * (3 - 2 * this.pose);
    const zoom = lerp(Math.min(TITLE.zoom, fit.h / TITLE.height), 1, t);
    const h = fit.h / zoom;
    const over = this.session.phase === 'over';
    this.back = over ? Math.min(1, this.back + dt / LOOK_BACK.seconds) : 0;
    const path = this.platforms.pathY;
    const climb = lerp(w.prevCamY, w.camY, a);
    const down = path === undefined || this.hooks.settings().calm ? 0 : clamp(climb - (path - h / 2), 0, Math.min(LOOK_BACK.most, Math.max(0, climb + 200)));
    const bottom = lerp(TITLE.middle - h / 2, climb - down * this.back * this.back * (3 - 2 * this.back), t);
    this.shake = Math.max(0, this.shake - dt * 22);
    const { calm, shake } = this.hooks.settings();
    const jitter = () => (calm || !shake ? 0 : (Math.random() * 2 - 1) * Math.min(this.shake, MAX_SHAKE));
    const cam = this.cameras.main;
    cam.setZoom(fit.scale * ratio * zoom);
    cam.centerOn(FIELD_W / 2 + jitter(), -(bottom + h / 2) + jitter());
    this.title.setPosition(FIELD_W / 2, -TITLE.name - 900 * this.pose * this.pose).setVisible(this.pose < 1);
    this.night = over ? Math.min(1, this.night + dt / DARKEN.seconds) : 0;
    this.dark.clear();
    if (this.night) this.dark.fillStyle(0x07060f, this.night * DARKEN.alpha).fillRect(-fit.side - 20, -bottom - h - 20, fit.w + 40, h + 40);
    this.panel = { x: window.innerWidth / 2, y: window.innerHeight - (-146 - bottom) * fit.scale * zoom };
    return { bottom: bottom - MAX_SHAKE, w: fit.w / zoom + 2 * MAX_SHAKE, h: h + 2 * MAX_SHAKE };
  }

  private drawWorld(w: World, a: number, dt: number): void {
    const appear = clamp(this.pose * 2, 0, 1);
    this.platforms.draw(w.platforms, a, dt, appear, this.night);
    this.things.draw(w, a, dt, appear);
    this.paintLessons(w, dt, appear);
    this.hangSigns(w);

    this.glim.wear(this.hooks.look());
    const p = w.player;
    const x = lerp(p.prevX, p.x, a);
    const y = -lerp(p.prevY, p.y, a);
    const idle = this.session.phase === 'title';
    this.glim.update(x, y, {
      vx: p.vx, vy: idle ? 0 : p.vy, flame: p.flame, safe: w.over ? 0 : p.safe, sleep: idle ? 1 : clamp(1 - this.pose * 4, 0, 1), dead: w.over !== null, firework: p.firework > 0,
      size: lerp(TITLE.glim, 1, this.pose), scared: !idle && p.vy < 0 && p.y < w.camY + 150,
    }, -w.camY - 6, dt);
    // Sparks trail behind, and drift up from the embers on the title.
    const every = idle ? 0.4 : Math.abs(p.vy) > 200 ? 0.045 : 0.12;
    this.sparkWait = Math.min(this.sparkWait - dt, every);
    if (this.sparkWait <= 0 && dt > 0 && !w.over && p.flame > 0) {
      this.sparkWait = every;
      this.sparks.emitParticleAt(x + (Math.random() * 28 - 14) * (idle ? 4 : 1), y + (idle ? -30 - Math.random() * 90 : -14));
    }
  }
  private sparkWait = 0;

  /** The only place where things that happened become things you see. */
  private react(e: SimEvent): void {
    const w = this.world!;
    if (e.type === 'landed') {
      this.glim.land();
      const lit = this.platforms.lanterns;
      this.platforms.land(e.id, e.platform);
      if (this.platforms.lanterns > lit) this.burst.ember.explode(4, e.x, -e.y);
      this.burst.dust.explode(5, e.x, -e.y);
      if (e.bellows) this.burst.dust.explode(14, e.x, -e.y - 20);
    } else if (e.type === 'broke') this.burst[e.platform === 'smoke' ? 'dust' : 'chip'].explode(8, e.x, -e.y);
    else if (e.type === 'firefly') this.burst.star.explode(3, e.x, -e.y);
    else if (e.type === 'pickup' || e.type === 'blocked') this.burst.star.explode(8, e.x, -e.y);
    else if (e.type === 'streak') this.burst.ember.explode(12, e.x, -e.y);
    else if (e.type === 'struck') this.shake = Math.max(this.shake, 3);
    else if (e.type === 'stomped' || e.type === 'shotDown' || e.type === 'smashed') {
      this.burst.star.explode(9, e.x, -e.y);
      if (e.type === 'stomped') {
        this.glim.land();
        this.clock.freeze(FREEZE.stomp);
      }
    } else if (e.type === 'hit') {
      this.burst[e.enemy === 'pipe' || e.enemy === 'raincloud' || e.enemy === 'toad' ? 'droplet' : 'ember'].explode(16, e.x, -e.y - 45);
      this.glim.jolt();
      this.clock.freeze(FREEZE.hit);
      this.shake = MAX_SHAKE;
    } else if (e.type === 'runOver') this.burst.ember.explode(12, w.player.x, -Math.max(w.player.y + 40, w.camY + 6));
    this.hooks.onEvent(e, w);
  }
}
