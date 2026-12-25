import type { LookId } from '../names';
import { flameSvg } from '../view/flame';
import { art } from './panels';

export interface ShareData {
  metres: number;
  zone: string;
  cause: string;
  look: LookId;
  lanterns: number;
  link: string;
}

const [W, H] = [1080, 1350];

const load = (src: string) =>
  new Promise<HTMLImageElement>((done, fail) => {
    const im = new Image();
    im.onload = () => done(im);
    im.onerror = fail;
    im.src = src;
  });

/** Glim on a lit ledge in the dark tower, 1080 x 1350. */
export async function drawCard(canvas: HTMLCanvasElement, data: ShareData): Promise<void> {
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d')!;
  const [title, ledge, lit, lantern, flame] = await Promise.all([...['title', 'ledge', 'ledge_lit', 'lantern_lit'].map((n) => load(art(n))), load(`data:image/svg+xml,${encodeURIComponent(flameSvg(data.look, 'joy'))}`)]);
  await document.fonts.load('600 40px Fredoka');

  const text = (words: string, y: number, size: number, color = '#FFF1CF') => {
    // Shrinks to fit, so a long reason never runs off the card.
    g.font = `600 ${size}px Fredoka`;
    g.font = `600 ${size * Math.min(1, 940 / g.measureText(words).width)}px Fredoka`;
    g.textAlign = 'center';
    g.fillStyle = color;
    g.fillText(words, W / 2, y);
  };
  const glow = (x: number, y: number, r: number, strength: number) => {
    const light = g.createRadialGradient(x, y, 0, x, y, r);
    light.addColorStop(0, `rgb(255 150 70 / ${strength})`);
    light.addColorStop(0.5, `rgb(255 120 60 / ${strength * 0.35})`);
    light.addColorStop(1, 'rgb(255 120 60 / 0)');
    g.fillStyle = light;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  };

  const air = g.createLinearGradient(0, 0, 0, H);
  air.addColorStop(0, '#1B1328');
  air.addColorStop(1, '#2C1B29');
  g.fillStyle = air;
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#4A3142';
  for (let row = 0; row < 15; row++) {
    for (let col = 0; col < 7; col++) {
      if ((row * 7 + col * 5) % 4 === 0) continue;
      g.globalAlpha = 0.25 + ((row * 3 + col * 7) % 5) * 0.07;
      g.beginPath();
      g.roundRect(col * 176 - (row % 2) * 88 + 6, row * 92 + 6, 164, 78, 16);
      g.fill();
    }
  }
  g.globalAlpha = 1;
  glow(W / 2, 800, 640, 0.75);
  g.drawImage(title, W / 2 - 360, 50, 720, 300);
  text(`${data.metres} m`, 520, 190, '#FFDF92');
  g.drawImage(ledge, 60, 700, 250, 62);
  g.drawImage(ledge, 790, 610, 250, 62);
  g.drawImage(flame, W / 2 - 215, 578, 430, 430);
  g.drawImage(lit, W / 2 - 210, 978, 420, 105);
  g.drawImage(lantern, W / 2 + 80, 1062, 78, 104);
  text(data.cause, 1214, 54);
  text(`${data.lanterns} ${data.lanterns === 1 ? 'lantern' : 'lanterns'} lit, up to ${data.zone}. Can you climb higher?`, 1272, 42);
  text(data.link.replace(/^https?:\/\//, '').split('?')[0], 1322, 30, '#C9CDF6');
}

const toBlob = (canvas: HTMLCanvasElement) => new Promise<Blob>((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error('no image'))), 'image/png'));

/** Phone share sheet if there is one, otherwise a download. Returns what happened, for the message. */
export async function sendCard(canvas: HTMLCanvasElement, data: ShareData): Promise<string> {
  const file = new File([await toBlob(canvas)], `upar-flame-${data.metres}m.png`, { type: 'image/png' });
  const message = { files: [file], text: `My flame climbed ${data.metres} m. Can you climb higher? ${data.link}` };
  if (navigator.canShare?.(message)) {
    try {
      await navigator.share(message);
      return '';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return ''; // closed the sheet
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  return 'Card saved';
}

export async function copyLink(link: string): Promise<string> {
  try {
    await navigator.clipboard.writeText(link);
    return 'Link copied';
  } catch {
    return link; // no clipboard: show it, so it can be copied by hand
  }
}
