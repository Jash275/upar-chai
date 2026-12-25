import type { GlassId } from '../names';
import { GAME_NAME } from '../names';
import { art } from './panels';

export interface ShareData {
  metres: number;
  zone: string;
  cause: string;
  glass: GlassId;
  link: string;
}

const [W, H] = [1080, 1350];
const INKS = { paper: '#F3E4C3', ink: '#1E1A2B', danger: '#D8412F', warm: '#EFA72B' };

const load = (src: string) =>
  new Promise<HTMLImageElement>((done, fail) => {
    const im = new Image();
    im.onload = () => done(im);
    im.onerror = fail;
    im.src = src;
  });

/** The run as a matchbox label, 1080 x 1350. */
export async function drawCard(canvas: HTMLCanvasElement, data: ShareData): Promise<void> {
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d')!;
  const [spill, back, front] = await Promise.all([load(art('spill')), load(art(`glass_back_${data.glass}`)), load(art(`glass_front_${data.glass}`))]);
  await document.fonts.load('40px "Yatra One"', GAME_NAME.hindi + GAME_NAME.latin);

  const box = (x: number, y: number, w: number, h: number, fill: string, line = 10) => {
    g.fillStyle = fill;
    g.fillRect(x, y, w, h);
    g.lineWidth = line;
    g.strokeStyle = INKS.ink;
    g.strokeRect(x, y, w, h);
  };
  const text = (words: string, x: number, y: number, size: number, color = INKS.ink, outline = 0) => {
    // Shrinks to fit, so a long reason never runs off the label.
    g.font = `${size}px "Yatra One"`;
    const fit = Math.min(1, 900 / g.measureText(words).width);
    g.font = `${size * fit}px "Yatra One"`;
    g.textAlign = 'center';
    g.lineJoin = 'round';
    if (outline) {
      g.lineWidth = outline;
      g.strokeStyle = INKS.paper;
      g.strokeText(words, x, y);
    }
    g.fillStyle = color;
    g.fillText(words, x, y);
  };

  g.fillStyle = INKS.paper;
  g.fillRect(0, 0, W, H);
  box(34, 34, W - 68, H - 68, INKS.paper, 14);
  box(62, 62, W - 124, 206, INKS.danger);
  text(GAME_NAME.hindi, W / 2, 172, 104, INKS.paper);
  text(GAME_NAME.latin, W / 2, 240, 50, INKS.paper);

  // Sunburst.
  g.save();
  g.beginPath();
  g.rect(62, 268, W - 124, 790);
  g.clip();
  g.fillStyle = INKS.warm;
  const rays = 22;
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * Math.PI * 2;
    g.beginPath();
    g.moveTo(W / 2, 760);
    g.lineTo(W / 2 + Math.cos(a) * 1200, 760 + Math.sin(a) * 1200);
    g.lineTo(W / 2 + Math.cos(a + Math.PI / rays) * 1200, 760 + Math.sin(a + Math.PI / rays) * 1200);
    g.fill();
  }
  if (data.glass === 'cutting') g.drawImage(spill, W / 2 - 270, 1030 - (540 * spill.height) / spill.width, 540, (540 * spill.height) / spill.width);
  else for (const im of [back, front]) g.drawImage(im, W / 2 - 280, 630, 560, 378);
  g.restore();
  box(62, 268, W - 124, 790, 'transparent');
  text(`${data.metres} m`, W / 2, 500, 230, INKS.ink, 34);

  text(data.cause, W / 2, 1146, 60);
  text(`${data.zone} tak pahuncha. Harao toh jaanu!`, W / 2, 1218, 46);
  text(data.link.replace(/^https?:\/\//, '').split('?')[0], W / 2, 1282, 32);
}

const toBlob = (canvas: HTMLCanvasElement) => new Promise<Blob>((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error('no image'))), 'image/png'));

/** Phone share sheet if there is one, otherwise a download. Returns what happened, for the message. */
export async function sendCard(canvas: HTMLCanvasElement, data: ShareData): Promise<string> {
  const file = new File([await toBlob(canvas)], `upar-chai-${data.metres}m.png`, { type: 'image/png' });
  const message = { files: [file], text: `Meri chai ${data.metres} m upar gayi. Harao toh jaanu! ${data.link}` };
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
  return 'Card save ho gaya';
}

export async function copyLink(link: string): Promise<string> {
  try {
    await navigator.clipboard.writeText(link);
    return 'Link copy ho gaya';
  } catch {
    return link; // no clipboard: show it, so it can be copied by hand
  }
}
