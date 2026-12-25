import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import sharp from 'sharp';

/** A drawn face, so the camera tests need nobody's photo. lean is to the person's own right. */
export function faceSvg(lean = 0, brow = 0, seen = true): string {
  const eye = (x: number) => `
    <ellipse cx="${x}" cy="222" rx="26" ry="14" fill="#8a5a44" opacity=".55"/>
    <path d="M${x - 21} 224q21-19 42 0q-21 13-42 0z" fill="#f4efe9"/><circle cx="${x}" cy="222" r="8.500" fill="#3a2418"/><circle cx="${x}" cy="222" r="4" fill="#0c0705"/><circle cx="${x + 3}" cy="219" r="1.800" fill="#fff"/>
    <path d="M${x - 22} 223q22-22 44 0" fill="none" stroke="#2a1710" stroke-width="3.500"/>
    <path d="M${x - 27} ${201 - brow * 16}q27-${15 + brow * 9} 54 0" fill="none" stroke="#2b1a12" stroke-width="8" stroke-linecap="round"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="240" viewBox="0 0 640 480">
    <defs><radialGradient id="s" cx=".5" cy=".42" r=".62"><stop offset="0" stop-color="#e0ab8a"/><stop offset=".7" stop-color="#c98d6b"/><stop offset="1" stop-color="#8f5b41"/></radialGradient>
    <linearGradient id="n"><stop offset="0" stop-color="#a86c4e" stop-opacity=".7"/><stop offset=".5" stop-color="#f0c3a5"/><stop offset="1" stop-color="#a86c4e" stop-opacity=".7"/></linearGradient>
    <filter id="b"><feGaussianBlur stdDeviation="1.600"/></filter></defs>
    <rect width="640" height="480" fill="#a9b0ad"/>
    ${seen ? `<g filter="url(#b)" transform="rotate(${-lean} 320 330)">
      <path d="M120 480q30-90 150-100h100q120 10 150 100z" fill="#3d5a73"/><rect x="275" y="330" width="90" height="80" fill="#a8704f"/>
      <ellipse cx="320" cy="205" rx="118" ry="142" fill="#23150f"/>
      <ellipse cx="320" cy="243" rx="100" ry="130" fill="url(#s)"/>
      <path d="M222 215q10-105 98-105t98 105q-30-62-98-62t-98 62z" fill="#23150f"/>
      ${eye(277)}${eye(363)}
      <path d="M309 220q-3 40-13 58q24 14 48 0q-10-18-13-58z" fill="url(#n)"/><ellipse cx="308" cy="282" rx="6" ry="3.500" fill="#5d3322"/><ellipse cx="332" cy="282" rx="6" ry="3.500" fill="#5d3322"/>
      <path d="M284 318q18-10 36-4q18-6 36 4q-36 26-72 0z" fill="#a84f48"/><path d="M284 318q36 7 72 0" stroke="#6b2a28" stroke-width="3" fill="none"/>
    </g>` : ''}</svg>`;
}

/** Writes the clip Chromium plays as its camera. Each part: seconds, lean, brow, face in picture. */
export async function writeClip(file: string, parts: [seconds: number, lean: number, brow: number, seen: boolean][], fps = 10): Promise<void> {
  if (existsSync(file)) return;
  const out: Buffer[] = [Buffer.from(`YUV4MPEG2 W320 H240 F${fps}:1 Ip A1:1 C420jpeg\n`)];
  for (const [seconds, lean, brow, seen] of parts) {
    const rgb = await sharp(Buffer.from(faceSvg(lean, brow, seen))).removeAlpha().raw().toBuffer();
    const yuv = Buffer.alloc(320 * 240 * 1.5);
    for (let i = 0; i < 320 * 240; i++) {
      const [r, g, b] = [rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]];
      yuv[i] = 0.299 * r + 0.587 * g + 0.114 * b;
      const [x, y] = [i % 320, Math.floor(i / 320)];
      if (x % 2 || y % 2) continue;
      const at = 320 * 240 + (y / 2) * 160 + x / 2;
      yuv[at] = 128 - 0.169 * r - 0.331 * g + 0.5 * b;
      yuv[at + 160 * 120] = 128 + 0.5 * r - 0.419 * g - 0.081 * b;
    }
    for (let i = 0; i < seconds * fps; i++) out.push(Buffer.from('FRAME\n'), yuv);
  }
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, Buffer.concat(out));
}
