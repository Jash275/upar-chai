import { expect, test, type Page } from '@playwright/test';
import type { Audio } from '../../src/audio/audio';
import type { Session } from '../../src/session';

declare global {
  interface Window {
    session: Session;
    audio: Audio;
  }
}

const state = (page: Page) =>
  page.evaluate(() => {
    const { phase, world } = window.session;
    return { phase, x: world.player.x, time: world.time, height: world.height, platforms: world.platforms.length };
  });
const phase = (page: Page, wanted: string) => expect.poll(async () => (await state(page)).phase, { intervals: [20] }).toBe(wanted);
const fall = (page: Page) =>
  page.evaluate(() => {
    const { world } = window.session;
    world.platforms.length = 0;
    world.player.y = world.camY - 100;
  });

let errors: string[];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/?seed=3');
  await page.waitForSelector('[data-phase=title]');
});
test.afterEach(() => expect(errors).toEqual([]));

test('play, steer, die, and be back in play within a second', async ({ page, hasTouch }) => {
  await page.click('#play');
  await expect.poll(async () => (await state(page)).height).toBeGreaterThan(10);
  const { x } = await state(page);
  const touch = (type: string) => {
    const { width, height } = page.viewportSize()!;
    return page.locator('#game').dispatchEvent(type, { pointerId: 5, pointerType: 'touch', clientX: width * 0.9, clientY: height / 2, bubbles: true });
  };
  if (hasTouch) await touch('pointerdown');
  else await page.keyboard.down('ArrowRight');
  await expect.poll(async () => Math.abs((await state(page)).x - x)).toBeGreaterThan(20);
  if (hasTouch) await touch('pointerup');
  else await page.keyboard.up('ArrowRight');

  await fall(page);
  await phase(page, 'over');
  await expect(page.locator('#again')).toBeVisible();
  const t = Date.now();
  await page.keyboard.press('Space');
  await phase(page, 'playing');
  expect(Date.now() - t).toBeLessThan(1000);
});

test('old bug 4: pause, home, play is not paused', async ({ page }) => {
  await page.click('#play');
  await page.click('#pause');
  await phase(page, 'paused');
  const { time } = await state(page);
  await page.waitForTimeout(200);
  expect((await state(page)).time).toBe(time);
  await page.click('#leave');
  await phase(page, 'title');
  await page.click('#play');
  await phase(page, 'playing');
  await expect.poll(async () => (await state(page)).time).toBeGreaterThan(0.2);
});

test('best score survives a reload', async ({ page }) => {
  await page.click('#play');
  await expect.poll(async () => (await state(page)).height).toBeGreaterThan(10);
  await fall(page);
  const best = `${(await state(page)).height} m`;
  await expect(page.locator('#card-best')).toHaveText(best);
  await page.reload();
  await page.waitForSelector('[data-phase=title]');
  await expect(page.locator('#best-title')).toHaveText(`Best ${best}`);
});

test('pausing counts down before it moves again, and looking away pauses', async ({ page }) => {
  await page.click('#play');
  await page.keyboard.press('p');
  await phase(page, 'paused');
  await page.click('#resume');
  await expect(page.locator('#countdown')).toHaveText('3');
  const { time } = await state(page);
  await phase(page, 'playing');
  expect((await state(page)).time - time).toBeLessThan(1);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await phase(page, 'paused');
});

test('music plays only during a run', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'Playwright WebKit on Windows has no Web Audio');
  const status = () => page.evaluate(() => window.audio.status);
  expect(await status()).toEqual({ context: 'none', music: false });
  await page.click('#play');
  await expect.poll(async () => (await status()).music).toBe(true);
  await page.click('#pause');
  await expect.poll(async () => (await status()).music).toBe(false);
  await page.click('#restart');
  await expect.poll(async () => (await status()).music).toBe(true);
  await fall(page);
  await expect.poll(async () => (await status()).music).toBe(false);
});

test('a challenge link gives the same tower and shows the score to beat', async ({ page }) => {
  await page.goto('/?seed=77&beat=640');
  await page.waitForSelector('[data-phase=title]');
  await expect(page.locator('#title-note')).toHaveText('Your friend reached 640 m');
  expect(await page.evaluate(() => window.session.world.seed)).toBe(77);
  await page.click('#play');
  await fall(page);
  await expect(page.locator('#card-news')).toContainText('Your friend reached 640 m');
  await page.click('#share');
  await expect(page.locator('#sharing')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#sharing')).toBeHidden();
  await page.click('#again');
  expect(await page.evaluate(() => window.session.world.seed)).toBe(77);
});

test('the daily run uses the day as its seed', async ({ page }) => {
  await page.click('#daily');
  await expect(page.locator('#daily-panel')).toBeVisible();
  await page.waitForTimeout(300);
  expect((await state(page)).phase).toBe('title'); // it only explains
  await page.click('#daily-start');
  await phase(page, 'playing');
  await expect(page.locator('#mode-tag')).toBeVisible();
  const day = await page.evaluate(() => new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10).replaceAll('-', ''));
  expect(await page.evaluate(() => window.session.world.seed)).toBe(Number(day));
  await fall(page);
  await expect(page.locator('#card-news')).toContainText('Daily Tower');

  const seed = () => page.evaluate(() => window.session.world.seed);
  await page.click('#again');
  await phase(page, 'playing');
  expect(await seed()).toBe(Number(day)); // trying again stays on the daily tower
  await fall(page);
  await page.click('#home');
  await phase(page, 'title');
  await page.click('#play');
  await phase(page, 'playing');
  expect(await seed()).toBe(3); // the page was opened with ?seed=3
  await expect(page.locator('#mode-tag')).toBeHidden();
});

for (const [how, close] of [
  ['the button', (page: Page) => page.locator('#daily-panel [data-close]').first().click()],
  ['Escape', (page: Page) => page.keyboard.press('Escape')],
] as const) {
  test(`closing the daily panel with ${how} leaves a normal game`, async ({ page }) => {
    await page.click('#daily');
    await close(page);
    await expect(page.locator('#daily-panel')).toBeHidden();
    expect((await state(page)).phase).toBe('title');
    await page.keyboard.press('Space');
    await phase(page, 'playing');
    expect(await page.evaluate(() => window.session.world.seed)).toBe(3);
    await expect(page.locator('#mode-tag')).toBeHidden();
  });
}

test('menus work with the keyboard alone, and settings are kept', async ({ page }) => {
  await page.locator('[data-open=settings]').first().focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#settings')).toBeVisible();
  await page.locator('[name=leftHanded]').focus();
  await page.keyboard.press('Space');
  await page.locator('[name=music]').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Escape');
  await expect(page.locator('#settings')).toBeHidden();
  await phase(page, 'title'); // the keys above must not have started a run
  await page.reload();
  await page.waitForSelector('[data-phase=title]');
  await expect(page.locator('body')).toHaveClass(/left-handed/);
  await expect(page.locator('[name=music]')).toHaveValue('75');
});

test('plays on when storage is blocked', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get: () => { throw new Error('blocked'); } });
  });
  await page.reload();
  await page.waitForSelector('[data-phase=title]');
  await page.click('#play');
  await fall(page);
  await expect(page.locator('#again')).toBeVisible();
});
