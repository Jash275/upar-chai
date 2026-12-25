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
      slab('chajja', 80, at(0)), slab('patra', 230, at(0)), slab('dori', 390, at(0)),
      slab('trolley', 130, at(1), { reach: 60 }), slab('lift', 340, at(1) + 10, { reachY: 34 }), slab('cloud', 470, at(1)),
      slab('chajja', 90, at(2.2), { cooker: true }), slab('chajja', 250, at(2.2)));
    w.enemies.splice(0, 99, foe('kabootar', 250, at(2.2) + 17), foe('makkhi', 400, at(2.4)),
      foe('kauwa', 30, at(5), { state: 'warn', left: 0.5 }), foe('kauwa', 300, at(4.2), { state: 'act' }), foe('patang', 480, at(5.2)),
      foe('wire', 90, at(3.7), { state: 'act' }), foe('wire', 230, at(6), { state: 'wait' }), foe('storm', 400, at(7.8), { state: 'warn', left: 0.45 }), foe('storm', 130, at(7.8), { state: 'act', left: 0.1 }));
    w.pickups.splice(0, 99, ...['chhatri', 'rocket', 'saucer', 'adrak', 'kettle'].map((kind, i) => ({ id: 9100 + i, kind, x: 60 + i * 105, y: at(6.8) })));
    w.biscuits.splice(0, 99, { id: 9200, x: 330, y: at(2.8) });
    Object.assign(w.player, { x: 320, y: at(3.2), prevX: 320, prevY: at(3.2), vy: 200, chhatri: 2.5, saucer: true, adrak: 6 });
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
  shelf: sheetShot('shelf'), how: sheetShot('how'), how2: sheetShot('how', 520), how3: sheetShot('how', 1040), settings: sheetShot('settings'), tasks: sheetShot('tasks'),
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
  rocket: ['?bot&seed=11&from=400', async (page) => { await page.click('#play'); await until(page, 420); await page.evaluate(() => { session.world.player.rocket = 2.2; }); await page.waitForTimeout(700); }],
  ...Object.fromEntries(['steel', 'kulhad', 'copper', 'enamel', 'thermos'].map((g, i) => [g, [`?seed=11&glass=${g}`, async (page) => pose(page, { chai: 3 - (i % 3), vy: 200, y: 300 })]])),
  chawl: zone(300, 5), construction: zone(1500, 3), monsoon: zone(2400, 8), patang: zone(3500, 6), orbit: zone(5000, 9),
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
    await page.evaluate(() => { const w = session.world; w.player.chai = 1; w.player.safe = 0; w.player.vy = 200; w.enemies.push({ ...foe('makkhi', w.player.x, w.player.y + 40), id: 9e5 }); });
    await page.waitForSelector('#over:not([hidden])');
    await page.waitForTimeout(400);
  }],
};
const wanted = process.argv.slice(2);
const sheet = ['shelf', 'how', 'share', 'title', 'gully', 'rooftops', 'over', 'chawl', 'construction', 'monsoon', 'patang', 'orbit'];
// Small and landscape phones only need the screens whose layout can break.
const needed = (size, name) => size === 'phone' || (size === 'desk' ? sheet.includes(name) : ['title', 'over', 'gully', 'pause', 'settings'].includes(name));
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
await Promise.all(Object.entries(sizes).flatMap(([size, options]) => Object.entries(scenes).filter(([n]) => needed(size, n) && (!wanted.length || wanted.includes(n))).map(async ([name, [query, act]]) => {
  const page = await (await browser.newContext(options)).newPage();
  page.setDefaultTimeout(15000);
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(size, name, m.text()));
  page.on('pageerror', (e) => console.log(size, name, String(e)));
  await page.addInitScript(() => {
    let id = 9000;
    window.foe = (kind, x, y, more) => ({ id: ++id, kind, x, y, prevX: x, prevY: y, homeX: x, homeY: y, phase: 0.1, dir: 1, state: 'wait', left: 0, ...more });
    window.slab = (kind, x, y, more) => ({ id: ++id, kind, x, y, prevX: x, prevY: y, homeX: x, homeY: y, w: 92, reach: 0, reachY: 0, phase: 0, cooker: false, main: true, broken: false, vy: 0, gone: 0, ...more });
  });
  await page.goto(`http://localhost:5199/${query}`);
  await page.waitForSelector('[data-phase=title]');
  await page.waitForTimeout(500);
  await act(page);
  await page.screenshot({ path: `shots/${name}-${size}.png` });
})));
await browser.close();
