// Screenshots of the main screens, taken in parallel from the dev server. Usage: node scripts/shots.mjs [name...]
import { chromium } from '@playwright/test';

const sizes = { phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, small: { viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, land: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, desk: { viewport: { width: 1440, height: 900 } } };
const until = (page, metres) => page.waitForFunction((m) => session.world.height >= m || session.world.over, metres, { timeout: 60000 });
// A moment that shows what matters: an enemy on screen, the player rising below it.
const enemyInView = (page, metres) => page.waitForFunction((m) => {
  const w = session.world;
  return w.over || (w.height >= m && w.player.vy > 100 && w.enemies.some((e) => e.y > w.camY + 380 && e.y < w.camY + 820));
}, metres, { timeout: 60000 });
const pose = async (page, state) => {
  await page.click('#play');
  await until(page, 12);
  await page.evaluate((s) => {
    const w = session.world;
    w.step = () => {}; // hold still
    Object.assign(w.player, { x: 270, y: 150 }, s);
    w.player.prevX = w.player.x; w.player.prevY = w.player.y;
  }, state);
  await page.waitForTimeout(650);
};
const scenes = {
  title: ['', async () => {}],
  gully: ['?bot&seed=11', async (page) => { await page.click('#play'); await enemyInView(page, 100); }],
  rooftops: ['?bot&seed=21&from=830', async (page) => { await page.click('#play'); await enemyInView(page, 900); }],
  // Player states and the other overlays, posed by hand on a still world.
  chai2: ['?seed=11', async (page) => pose(page, { chai: 2, safe: 0.95, vy: -300, vx: 300 })],
  chai1: ['?seed=11', async (page) => pose(page, { chai: 1, safe: 0, vy: -500, vx: -400 })],
  pause: ['?bot&seed=11', async (page) => { await page.click('#play'); await until(page, 60); await page.click('#pause'); await page.waitForTimeout(200); }],
  sign: ['?bot&seed=4&from=770', async (page) => { await page.click('#play'); await until(page, 804); }],
  over: ['?bot&seed=11', async (page) => {
    await page.click('#play');
    await until(page, 90);
    await page.evaluate(() => { const w = session.world; w.player.chai = 1; w.player.safe = 0; w.player.vy = 200; w.enemies.push({ id: 9e5, kind: 'makkhi', x: w.player.x, y: w.player.y + 40, prevX: 0, prevY: 0, homeX: w.player.x, homeY: w.player.y + 40, phase: 0 }); });
    await page.waitForSelector('#over:not([hidden])');
    await page.waitForTimeout(400);
  }],
};
const wanted = process.argv.slice(2);
const sheet = ['title', 'gully', 'rooftops', 'over'];
// Small and landscape phones only need the screens whose layout can break.
const needed = (size, name) => size === 'phone' || (size === 'desk' ? sheet.includes(name) : ['title', 'over', 'gully'].includes(name));
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
await Promise.all(Object.entries(sizes).flatMap(([size, options]) => Object.entries(scenes).filter(([n]) => needed(size, n) && (!wanted.length || wanted.includes(n))).map(async ([name, [query, act]]) => {
  const page = await (await browser.newContext(options)).newPage();
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(size, name, m.text()));
  page.on('pageerror', (e) => console.log(size, name, String(e)));
  await page.goto(`http://localhost:5199/${query}`);
  await page.waitForSelector('[data-phase=title]');
  await page.waitForTimeout(500);
  await act(page);
  await page.screenshot({ path: `shots/${name}-${size}.png` });
})));
await browser.close();
