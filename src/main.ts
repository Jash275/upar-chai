import Phaser from 'phaser';
import { Input } from './input/input';
import { Session } from './session';
import { GameScene } from './view/GameScene';

const el = (id: string) => document.getElementById(id)!;
const surface = el('game');
const session = new Session(() => (Math.random() * 2 ** 32) >>> 0);
const input = new Input(surface, el('shoot'));

const start = () => {
  if (session.phase === 'title' || session.phase === 'over') session.play();
};
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (e.code === 'Space') start();
  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (session.phase === 'paused') session.resume();
    else session.pause();
  }
});
surface.addEventListener('pointerdown', start);

const messages = { title: 'Space or tap to play', playing: '', paused: 'Paused (P)', over: 'Run over. Space or tap to play again' };
const scene = new GameScene(session, input, () => {
  const w = session.world;
  el('score').textContent = `${w.height} m   chai ${w.player.chai}   biscuits ${w.biscuitCount}`;
  el('message').textContent = messages[session.phase];
});

new Phaser.Game({
  type: Phaser.AUTO,
  parent: surface,
  backgroundColor: '#f3e4c3',
  banner: false,
  audio: { noAudio: true }, // sound is our own Web Audio code
  scale: { mode: Phaser.Scale.RESIZE },
  scene,
});

if (import.meta.env.DEV) Object.assign(window, { session });
