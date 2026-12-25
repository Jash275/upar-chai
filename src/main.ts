import '@fontsource/mukta/latin-500.css';
import '@fontsource/mukta/latin-700.css';
import '@fontsource/yatra-one/devanagari-400.css';
import '@fontsource/yatra-one/latin-400.css';
import './ui/style.css';
import Phaser from 'phaser';
import { makeBot } from './bots/bot';
import { Input } from './input/input';
import { GAME_NAME, type GlassId } from './names';
import { countGoal, finishRun, loadSave, storeSave } from './save/save';
import { Session } from './session';
import { Screens } from './ui/screens';
import { FilterInk } from './view/inks';
import { GameScene } from './view/GameScene';

const el = (id: string) => document.getElementById(id)!;
const surface = el('game');
const save = loadSave();
const screens = new Screens(save);
let record = false;

// ?seed, ?from and ?bot are tools for screenshots and tests. The release build ignores them.
const dev = new URLSearchParams(import.meta.env.DEV ? location.search : '');
/** The lessons come back until a run has gone past them. */
const LESSONS_UNTIL = 150;
const newSeed = () => (dev.has('seed') ? Number(dev.get('seed')) : Math.floor(Math.random() * 2 ** 32));
const session = new Session(newSeed, () => ({ startMetres: Number(dev.get('from') ?? 0), lessons: !dev.has('from') && !dev.has('bot') && save.best < LESSONS_UNTIL }));
const input = new Input(surface, el('shoot'));
if (import.meta.env.DEV && dev.has('bot')) {
  const bot = makeBot('strong', 1);
  input.read = () => bot(session.world);
}

const scene = new GameScene(session, input, {
  glass: () => (dev.get('glass') as GlassId | null) ?? 'cutting',
  markers: () => (save.best > 0 ? [{ metres: save.best, label: 'Best' }] : []),
  onEvent(e, world) {
    countGoal(save, e);
    if (e.type !== 'runOver') return;
    session.phase = 'over';
    record = finishRun(save, world);
    storeSave(save); // once per run, never per frame
  },
  onFrame() {
    screens.show(session.phase, session.world, record);
    el('play').style.translate = `calc(${scene.panel.x}px - 50%) calc(${scene.panel.y}px - 50%)`;
  },
});

const play = () => {
  if (session.phase === 'title' || (session.phase === 'over' && screens.cardUp)) session.play();
};
const restart = () => {
  session.home();
  session.play();
};
el('play').addEventListener('click', play);
el('again').addEventListener('click', play);
el('home').addEventListener('click', () => session.home());
el('pause').addEventListener('click', () => session.pause());
el('resume').addEventListener('click', () => session.resume());
el('restart').addEventListener('click', restart);
el('leave').addEventListener('click', () => session.home());
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  const onButton = document.activeElement instanceof HTMLButtonElement;
  if (e.code === 'Space' && !onButton) play();
  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (session.phase === 'paused') session.resume();
    else session.pause();
  }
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
  if (import.meta.env.DEV) Object.assign(window, { session, game });
}

boot().catch((error: unknown) => {
  console.error(error);
  document.body.dataset.phase = 'broken';
});
