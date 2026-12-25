// Icons and the picture shown when the link is shared, made from the game's own art.
// Usage: node scripts/icons.mjs   (the dev server must be running)
import { chromium } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';

const svg = (name) => readFileSync(`art/game/${name}.svg`, 'utf8');
const uri = (s) => `data:image/svg+xml;base64,${Buffer.from(s).toString('base64')}`;
const [w, h] = ['width', 'height'].map((k) => Number(svg('glass_front_cutting').match(new RegExp(`${k}="([\\d.]+)"`))[1]));
const s = 400 / h;
const at = `x="${256 - (w * s) / 2}" y="${276 - (h * s) / 2}" width="${w * s}" height="${h * s}"`;
const rays = Array.from({ length: 12 }, (_, i) => `<path d="M256 276L${256 + 500 * Math.cos((i * Math.PI) / 6)} ${276 + 500 * Math.sin((i * Math.PI) / 6)}L${256 + 500 * Math.cos(((i + 0.5) * Math.PI) / 6)} ${276 + 500 * Math.sin(((i + 0.5) * Math.PI) / 6)}z" fill="#F3E4C3"/>`).join('');
const chai = '<path d="M108 190H404L374 420H138z" fill="#B47C2B"/><path d="M108 190H404" stroke="#EFA72B" stroke-width="14"/>';
const [fw, fh] = svg('face_rise').match(/width="([\d.]+)" height="([\d.]+)"/).slice(1).map((n) => n * s);
const face = `<image x="${256 - fw / 2}" y="${290 - fh / 2}" width="${fw}" height="${fh}" href="${uri(svg('face_rise'))}"/>`;
const icon = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><rect width="512" height="512" fill="#EFA72B"/>${rays}<image ${at} href="${uri(svg('glass_back_cutting'))}"/>${chai}<image ${at} href="${uri(svg('glass_front_cutting'))}"/>${face}</svg>`;
for (const size of [512, 192, 180, 48]) await sharp(Buffer.from(icon)).resize(size).png({ palette: true }).toFile(`public/icon-${size}.png`);

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.goto('http://localhost:5199/');
await page.waitForSelector('[data-phase=title]');
await page.addStyleTag({ content: 'nav, #title { display: none !important; }' });
await page.waitForTimeout(500);
writeFileSync('public/share.png', await sharp(await page.screenshot()).png({ palette: true }).toBuffer());
await browser.close();
