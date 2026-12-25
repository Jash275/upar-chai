// Icons and the picture shown when the link is shared, made from the game's own art.
// Usage: node scripts/icons.mjs   (the dev server must be running)
import { chromium } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { flameSvg } from '../src/view/flame.ts';

const uri = (s) => `data:image/svg+xml;base64,${Buffer.from(s).toString('base64')}`;
const brick = (x, y, w) => `<rect x="${x}" y="${y}" width="${w}" height="88" rx="18" fill="#4A3142" opacity="0.55"/>`;
const wall = [[-60, 20, 200], [160, 20, 210], [390, 20, 200], [-150, 128, 190], [60, 128, 200], [280, 128, 190], [490, 128, 90], [-60, 236, 170], [130, 236, 220], [370, 236, 200], [-140, 344, 210], [90, 344, 190], [300, 344, 220], [-60, 452, 200], [160, 452, 210], [390, 452, 200]].map((b) => brick(...b)).join('');
const icon = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512">
<radialGradient id="g"><stop offset="0" stop-color="#FF9646" stop-opacity="0.95"/><stop offset="0.55" stop-color="#FF783C" stop-opacity="0.4"/><stop offset="1" stop-color="#FF783C" stop-opacity="0"/></radialGradient>
<rect width="512" height="512" fill="#1B1328"/>${wall}<circle cx="256" cy="280" r="330" fill="url(#g)"/>
<image x="6" y="-24" width="500" height="500" href="${uri(flameSvg('ember', 'joy'))}"/></svg>`;
for (const size of [512, 192, 180, 48]) await sharp(Buffer.from(icon)).resize(size).png({ palette: true }).toFile(`public/icon-${size}.png`);

const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.goto('http://localhost:5199/');
await page.waitForSelector('[data-phase=title]');
await page.addStyleTag({ content: 'nav, #play, #daily { visibility: hidden !important; }' });
await page.waitForTimeout(500);
writeFileSync('public/share.png', await sharp(await page.screenshot()).png({ palette: true }).toBuffer());
await browser.close();
