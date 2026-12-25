// Pictures and the GIF for the README. The dev server must be running.
import { chromium } from '@playwright/test';
import sharp from 'sharp';

const URL = 'http://localhost:5199/';
const ZONES = [['gully', 40], ['chawl', 330], ['rooftops', 830], ['construction', 1600], ['monsoon', 2600], ['patang', 3700], ['orbit', 6100]];
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const open = async (query, width, height) => {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.goto(URL + query);
  await page.waitForSelector('[data-phase=title]');
  return page;
};
const climb = async (page, metres) => {
  await page.click('#play');
  await page.waitForFunction((m) => window.session.world.height >= m || window.session.phase === 'over', metres, { timeout: 20000 });
};

const [W, H, GAP] = [360, 660, 10];
const shots = await Promise.all([
  (async () => (await open('', W, H)).screenshot())(),
  ...ZONES.map(async ([, from]) => {
    const page = await open(`?bot&seed=11&from=${from}`, W, H);
    await climb(page, from + 45);
    return page.screenshot();
  }),
]);
await sharp({ create: { width: 4 * W + 5 * GAP, height: 2 * H + 3 * GAP, channels: 3, background: '#1E1A2B' } })
  .composite(shots.map((input, i) => ({ input, left: GAP + (i % 4) * (W + GAP), top: GAP + Math.floor(i / 4) * (H + GAP) })))
  .png({ palette: true }).toFile('docs/zones.png');

const page = await open('?bot&seed=11&from=830', 270, 480);
await climb(page, 890);
const frames = [];
const start = performance.now();
for (let i = 0; i < 72; i++) {
  await page.waitForTimeout(Math.max(0, start + i * 100 - performance.now()));
  frames.push(await page.screenshot());
}
await sharp(frames, { join: { animated: true } }).gif({ delay: frames.map(() => 100), loop: 0, colours: 32, dither: 0 }).toFile('docs/play.gif');
await browser.close();
