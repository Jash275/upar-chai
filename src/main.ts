import '@fontsource/mukta/latin-500.css';
import '@fontsource/mukta/latin-700.css';
import '@fontsource/yatra-one/devanagari-400.css';
import '@fontsource/yatra-one/latin-400.css';
import './ui/style.css';
import Phaser from 'phaser';
import { Audio } from './audio/audio';
import { makeBot } from './bots/bot';
import { Input } from './input/input';
import { Tilt } from './input/tilt';
import { challengeLink, dailySeed, dayInIndia, readChallenge, type Mode } from './modes';
import { CAUSE_TEXT, GAME_NAME, ZONE_NAMES, type GlassId } from './names';
import { countEvent } from './save/goals';
import { finishRun, loadSave, storeSave, type Settings } from './save/save';
import { Session } from './session';
import { ZONES } from './sim/tuning';
import { Panels } from './ui/panels';
import { Screens, type RunEnd } from './ui/screens';
import { copyLink, drawCard, sendCard, type ShareData } from './ui/share';
import { FilterInk } from './view/inks';
import { GameScene, type Marker } from './view/GameScene';

/** The lessons come back until a run has gone past them. */
const LESSONS_UNTIL = 150;

const el = (id: string) => document.getElementById(id)!;
const surface = el('game');
const save = loadSave();
const screens = new Screens(save);
const audio = new Audio(() => save.settings);
const input = new Input(surface, el('shoot'));
const tilt = new Tilt();

// ?from, ?bot and ?glass are tools for screenshots and tests. The release build ignores them.
const dev = new URLSearchParams(import.meta.env.DEV ? location.search : '');
const challenge = readChallenge(location.search);
let mode: Mode = challenge ? 'challenge' : 'endless';
let day = '';
let end: RunEnd | undefined;

function newSeed(): number {
  if (mode === 'daily') return dailySeed(day);
  if (mode === 'challenge') return challenge!.seed;
  return dev.has('seed') ? Number(dev.get('seed')) : Math.floor(Math.random() * 2 ** 32);
}
const session = new Session(newSeed, () => ({
  startMetres: Number(dev.get('from') ?? 0),
  lessons: mode === 'endless' && !dev.has('from') && !dev.has('bot') && save.best < LESSONS_UNTIL,
}));

input.extra = () => (save.settings.control === 'tilt' ? { move: tilt.move, shoot: false } : null);
if (import.meta.env.DEV && dev.has('bot')) {
  const bot = makeBot('strong', 1);
  input.read = () => bot(session.world);
}

function markers(): Marker[] {
  const best = mode === 'daily' ? (save.daily.day === day ? save.daily.best : 0) : save.best;
  const list = best > 0 ? [{ metres: best, label: mode === 'daily' ? 'Aaj ka best' : 'Best' }] : [];
  return mode === 'challenge' ? [...list, { metres: challenge!.beat, label: 'Dost' }] : list;
}

function news(metres: number): string {
  if (mode === 'daily') return `Aaj ki Chai, aaj ka best ${save.daily.best} m`;
  if (mode !== 'challenge') return '';
  const { beat } = challenge!;
  return metres > beat ? `Dost ko haraya! Uska score ${beat} m tha` : `Dost ka score ${beat} m. ${beat - metres + 1} m aur chahiye`;
}

const scene = new GameScene(session, input, {
  glass: () => (dev.get('glass') as GlassId | null) ?? save.glass,
  settings: () => save.settings,
  markers,
  onEvent(e, world) {
    countEvent(save.goals, e, world);
    audio.react(e, world);
    if (e.type !== 'runOver') return;
    session.phase = 'over';
    const result = finishRun(save, world, { day: mode === 'daily' ? day : '' });
    end = { ...result, news: news(world.height) };
    storeSave(save); // once per run, never per frame
  },
  onFrame() {
    if (session.phase !== shownPhase) {
      shownPhase = session.phase;
      audio.setRunning(session.phase === 'playing', session.world);
      if (session.phase === 'title') fillTitle();
    }
    screens.show(session, end);
    el('title').style.translate = `calc(${scene.panel.x}px - 50%) calc(${scene.panel.y}px - 50%)`;
  },
});
let shownPhase = '';

function fillTitle(): void {
  const today = dayInIndia(Date.now());
  el('daily-best').textContent = save.daily.day === today ? `aaj ${save.daily.best} m` : '';
  el('title-note').textContent = mode === 'challenge' ? `Dost ka score ${challenge!.beat} m` : save.best ? `Best ${save.best} m` : '';
}

const play = () => {
  if (session.phase === 'title' || (session.phase === 'over' && screens.cardUp)) session.play();
};
/** Changing the mode changes the tower, so it needs a fresh world first. */
const start = (next: Mode) => {
  mode = next;
  session.home();
  session.play();
};
const goHome = () => {
  mode = challenge ? 'challenge' : 'endless';
  session.home();
};
const on = (id: string, act: () => void) => el(id).addEventListener('click', act);
on('play', play);
on('again', play);
on('home', goHome);
on('leave', goHome);
on('pause', () => session.pause());
on('resume', () => session.resume());
on('restart', () => start(mode));
on('daily', () => {
  day = dayInIndia(Date.now());
  start('daily');
});

const applySettings = (changed?: keyof Settings) => {
  document.body.classList.toggle('left-handed', save.settings.leftHanded);
  document.body.classList.toggle('calm', save.settings.calm);
  audio.applyVolumes();
  if (changed) storeSave(save);
};
const panels = new Panels(save, {
  onSettings: applySettings,
  onSave: () => storeSave(save),
  onTick: () => audio.tick(),
  onCalibrate: () => {
    tilt.calibrate();
    toast('Ho gaya');
  },
  async onControl(control) {
    if (control !== 'tilt') {
      tilt.stop();
      return true;
    }
    const allowed = await tilt.start();
    if (!allowed) toast('Phone ne tilt ki permission nahi di');
    return allowed;
  },
});
applySettings();
el('tilt-choice').hidden = !Tilt.supported;
// iPhones want the permission from a tap in every visit.
if (save.settings.control === 'tilt') el('play').addEventListener('click', () => void tilt.start(), { once: true });

let toastTimer = 0;
function toast(words: string): void {
  if (!words) return;
  el('toast').textContent = words;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (el('toast').textContent = ''), 3500);
}

const shareCanvas = el('share-card') as HTMLCanvasElement;
let shared: ShareData | undefined;
on('share', async () => {
  const w = session.world;
  shared = {
    metres: w.height, zone: ZONE_NAMES[ZONES[w.zone].id].latin, cause: CAUSE_TEXT[w.over ?? 'fall'], glass: save.glass,
    link: challengeLink(location.href, { seed: w.seed, beat: Math.max(1, w.height) }),
  };
  panels.open('sharing');
  await drawCard(shareCanvas, shared);
});
on('share-send', async () => toast(await sendCard(shareCanvas, shared!)));
on('share-link', async () => toast(await copyLink(shared!.link)));

window.addEventListener('keydown', (e) => {
  if (e.repeat || Panels.anyOpen) return;
  const onButton = document.activeElement instanceof HTMLButtonElement;
  if (e.code === 'Space' && !onButton) play();
  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (session.phase === 'paused') session.resume();
    else session.pause();
  }
  if (e.code === 'KeyM') {
    save.settings.muted = !save.settings.muted;
    applySettings('muted');
    panels.syncSettings();
    toast(save.settings.muted ? 'Awaaz band' : 'Awaaz chalu');
  }
});
// Browsers allow sound only from inside a gesture.
for (const type of ['pointerdown', 'pointerup', 'keydown']) window.addEventListener(type, () => audio.unlock(), { capture: true });
document.addEventListener('click', (e) => (e.target as HTMLElement).closest('button') && audio.tick());
// Looking away pauses. Coming back never starts the game by itself.
window.addEventListener('blur', () => session.pause());
document.addEventListener('visibilitychange', () => {
  if (document.hidden) session.pause();
  audio.setHidden(document.hidden);
});

/** Canvas pixels follow the screen's density, up to 2x. */
const density = () => Math.min(window.devicePixelRatio, 2);

async function boot(): Promise<void> {
  document.title = GAME_NAME.latin;
  // Canvas text is drawn once, so the fonts have to be ready first.
  await document.fonts.load('40px "Yatra One"', GAME_NAME.hindi + GAME_NAME.latin);
  const game = new Phaser.Game({
    type: Phaser.WEBGL,
    parent: surface,
    banner: false,
    audio: { noAudio: true }, // sound is our own Web Audio code
    input: false, // input/ listens to the page itself
    render: { renderNodes: { FilterInk } } as Phaser.Types.Core.RenderConfig,
    scale: { mode: Phaser.Scale.NONE, width: window.innerWidth * density(), height: window.innerHeight * density(), zoom: 1 / density() },
    scene,
  });
  window.addEventListener('resize', () => {
    game.scale.setZoom(1 / density());
    game.scale.resize(window.innerWidth * density(), window.innerHeight * density());
  });
  if (import.meta.env.DEV) Object.assign(window, { session, game, audio });
}

boot().catch((error: unknown) => {
  console.error(error);
  document.body.dataset.phase = 'broken';
});
