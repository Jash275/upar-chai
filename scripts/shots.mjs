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
/** Every object at once, on a still world. Browser globals: foe() and slab() from the init script. */
const gallery = async (page) => {
  await page.click('#play');
  await until(page, 12);
  await page.evaluate(() => {
    const w = session.world;
    w.step = () => {};
    const y = w.camY;
    const at = (i) => y + 285 + i * 78;
    w.platforms.splice(0, 99,
      slab('ledge', 80, at(0)), slab('cracked', 230, at(0)), slab('banner', 390, at(0)),
      slab('cart', 130, at(1), { reach: 60 }), slab('lift', 340, at(1) + 10, { reachY: 34 }), slab('smoke', 470, at(1)),
      slab('ledge', 90, at(2.2), { bellows: true }), slab('ledge', 250, at(2.2)));
    w.enemies.splice(0, 99, foe('toad', 250, at(2.2) + 17), foe('moth', 400, at(2.4)),
      foe('bat', 30, at(5), { state: 'warn', left: 0.5 }), foe('bat', 300, at(4.2), { state: 'act' }), foe('wisp', 480, at(5.2)),
      foe('pipe', 90, at(3.7), { state: 'act' }), foe('pipe', 230, at(6), { state: 'wait' }), foe('raincloud', 400, at(7.8), { state: 'warn', left: 0.45 }), foe('raincloud', 130, at(7.8), { state: 'act', left: 0.1 }));
    w.pickups.splice(0, 99, ...['skylantern', 'firework', 'shield', 'triple', 'oil'].map((kind, i) => ({ id: 9100 + i, kind, x: 60 + i * 105, y: at(6.8) })));
    w.fireflies.splice(0, 99, { id: 9200, x: 330, y: at(2.8) });
    Object.assign(w.player, { x: 320, y: at(3.2), prevX: 320, prevY: at(3.2), vy: 200, skylantern: 2.5, shield: true, triple: 6 });
  });
  await page.waitForTimeout(700);
};
const zone = (from, seed) => [`?bot&seed=${seed}&from=${from}`, async (page) => { await page.click('#play'); await enemyInView(page, from + 55); }];
const sheetShot = (id, scroll = 0) => ['', async (page) => {
  await page.click(`[data-open=${id}]`);
  await page.evaluate(([i, y]) => { document.getElementById(i).scrollTop = y; }, [id, scroll]);
  await page.waitForTimeout(250);
}];
const scenes = {
  shelf: sheetShot('shelf'), how: sheetShot('how'), how2: sheetShot('how', 520), how3: sheetShot('how', 1040), settings: sheetShot('settings'), tasks: sheetShot('tasks'), daily: ['', async (page) => { await page.click('#daily'); await page.waitForTimeout(250); }],
  challenge: ['?seed=11&beat=640', async () => {}],
  count: ['?bot&seed=11', async (page) => { await page.click('#play'); await until(page, 60); await page.click('#pause'); await page.click('#resume'); await page.waitForTimeout(700); }],
  share: ['?bot&seed=11&from=1500', async (page) => {
    await page.click('#play'); await until(page, 1520);
    await page.evaluate(() => { const w = session.world; w.platforms.length = 0; w.player.vy = -900; });
    await page.waitForSelector('#over:not([hidden])'); await page.click('#share'); await page.waitForTimeout(700);
  }],
  gallery: ['?seed=11', gallery],
  lessons: ['?seed=11', async (page) => { await page.click('#play'); await page.waitForTimeout(1600); }],
  lesson2: ['?seed=11', async (page) => { await page.click('#play'); await until(page, 12); await page.evaluate(() => { const w = session.world; w.step = () => {}; w.camY = w.prevCamY = 330; Object.assign(w.player, { x: 60, y: 520, prevX: 60, prevY: 520, vy: 300 }); }); await page.waitForTimeout(600); }],
  firework: ['?bot&seed=11&from=400', async (page) => { await page.click('#play'); await until(page, 420); await page.evaluate(() => { session.world.player.firework = 2.2; }); await page.waitForTimeout(700); }],
  ...Object.fromEntries(['blue', 'copper', 'match', 'candle', 'sparkler'].map((g, i) => [g, [`?seed=11&look=${g}`, async (page) => pose(page, { flame: 3 - (i % 3), vy: 200, y: 300 })]])),
  library: zone(300, 5), belfry: zone(1500, 3), storm: zone(2400, 8), aurora: zone(3500, 6), stars: zone(5000, 9),
  title: ['', async () => {}],
  cellar: ['?bot&seed=11', async (page) => { await page.click('#play'); await enemyInView(page, 100); }],
  clockwork: ['?bot&seed=21&from=830', async (page) => { await page.click('#play'); await enemyInView(page, 900); }],
  // Player states and the other overlays, posed by hand on a still world.
  flame2: ['?seed=11', async (page) => pose(page, { flame: 2, safe: 0.95, vy: -300, vx: 300 })],
  flame1: ['?seed=11', async (page) => pose(page, { flame: 1, safe: 0, vy: -500, vx: -400 })],
  pause: ['?bot&seed=11', async (page) => { await page.click('#play'); await until(page, 60); await page.click('#pause'); await page.waitForTimeout(200); }],
  sign: ['?bot&seed=4&from=770', async (page) => { await page.click('#play'); await until(page, 804); }],
  dying: ['?bot&seed=11', async (page) => {
    await page.click('#play');
    await until(page, 90);
    await page.evaluate(() => { const w = session.world; w.player.flame = 1; w.player.safe = 0; w.player.vy = 200; w.enemies.push({ ...foe('moth', w.player.x, w.player.y + 40), id: 9e5 }); });
    await page.waitForFunction(() => session.world.over);
    await page.waitForTimeout(600);
  }],
  fell: ['?bot&seed=14&from=1500', async (page) => {
    await page.click('#play'); await until(page, 1640);
    await page.evaluate(() => { const w = session.world; w.platforms.length = 0; w.player.vy = -900; });
    await page.waitForFunction(() => session.world.over); await page.waitForTimeout(560);
  }],
  moon: zone(5120, 9), edge: ['?bot&seed=5&from=250', async (page) => { await page.click('#play'); await until(page, 300); }],
  over: ['?bot&seed=11', async (page) => {
    await page.click('#play');
    await until(page, 90);
    await page.evaluate(() => { const w = session.world; w.player.flame = 1; w.player.safe = 0; w.player.vy = 200; w.enemies.push({ ...foe('moth', w.player.x, w.player.y + 40), id: 9e5 }); });
    await page.waitForSelector('#over:not([hidden])');
    await page.waitForTimeout(900);
  }],
};
const wanted = process.argv.slice(2);
const sheet = ['daily', 'shelf', 'how', 'share', 'title', 'cellar', 'clockwork', 'dying', 'fell', 'moon', 'edge', 'over', 'library', 'belfry', 'storm', 'aurora', 'stars'];
// Small and landscape phones only need the screens whose layout can break.
const needed = (size, name) => size === 'phone' || (size === 'desk' ? sheet.includes(name) : ['title', 'daily', 'over', 'cellar', 'pause', 'settings'].includes(name));
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const jobs = Object.entries(sizes).flatMap(([size, options]) => Object.entries(scenes).filter(([n]) => needed(size, n) && (!wanted.length || wanted.includes(n))).map(([name, [query, act]]) => ({ size, options, name, query, act })));
const shoot = async ({ size, options, name, query, act }) => {
  const page = await (await browser.newContext(options)).newPage();
  page.setDefaultTimeout(15000);
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(size, name, m.text()));
  page.on('pageerror', (e) => console.log(size, name, String(e)));
  await page.addInitScript(() => {
    let id = 9000;
    window.foe = (kind, x, y, more) => ({ id: ++id, kind, x, y, prevX: x, prevY: y, homeX: x, homeY: y, phase: 0.1, dir: 1, state: 'wait', left: 0, ...more });
    window.slab = (kind, x, y, more) => ({ id: ++id, kind, x, y, prevX: x, prevY: y, homeX: x, homeY: y, w: 92, reach: 0, reachY: 0, phase: 0, bellows: false, main: true, broken: false, vy: 0, gone: 0, ...more });
  });
  await page.goto(`http://localhost:5199/${query}`);
  await page.waitForSelector('[data-phase=title]');
  await page.waitForTimeout(500);
  await act(page);
  await page.screenshot({ path: `shots/${name}-${size}.png` });
  await page.context().close();
};
// A few at a time: more would starve each other and time out.
await Promise.all(Array.from({ length: 6 }, async () => { for (let job; (job = jobs.shift()); ) await shoot(job); }));
await browser.close();
