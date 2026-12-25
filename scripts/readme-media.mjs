// Pictures and the GIF for the README. The dev server must be running.
import { chromium } from '@playwright/test';
import sharp from 'sharp';

const URL = 'http://localhost:5199/';
const ZONES = [['cellar', 0, 11], ['library', 300, 5], ['clockwork', 830, 21], ['belfry', 1500, 3], ['storm', 2400, 8], ['aurora', 3500, 6], ['stars', 5120, 9]];
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const open = async (query, width, height) => {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.goto(URL + query);
  await page.waitForSelector('[data-phase=title]');
  return page;
};
const climb = async (page, metres) => {
  await page.click('#play');
  // Past that height, on the way up, with something in view.
  await page.waitForFunction((m) => {
    const w = window.session.world;
    return w.over || (w.height >= m && w.player.vy > 100 && w.enemies.some((e) => e.y > w.camY + 380 && e.y < w.camY + 780));
  }, metres, { timeout: 30000 });
};

const [W, H, GAP] = [360, 660, 10];
const shots = await Promise.all([
  (async () => (await open('', W, H)).screenshot())(),
  ...ZONES.map(async ([, from, seed]) => {
    const page = await open(`?bot&seed=${seed}&from=${from}`, W, H);
    await climb(page, from + 55);
    return page.screenshot();
  }),
]);
await sharp({ create: { width: 4 * W + 5 * GAP, height: 2 * H + 3 * GAP, channels: 3, background: '#100C1C' } })
  .composite(shots.map((input, i) => ({ input, left: GAP + (i % 4) * (W + GAP), top: GAP + Math.floor(i / 4) * (H + GAP) })))
  .png({ palette: true }).toFile('docs/zones.png');

const page = await open('?bot&seed=21&from=830', 270, 480);
await climb(page, 890);
const frames = [];
const start = performance.now();
for (let i = 0; i < 72; i++) {
  await page.waitForTimeout(Math.max(0, start + i * 100 - performance.now()));
  frames.push(await page.screenshot());
}
await sharp(frames, { join: { animated: true } }).gif({ delay: frames.map(() => 100), loop: 0, colours: 96, dither: 0.4 }).toFile('docs/play.gif');
await browser.close();
