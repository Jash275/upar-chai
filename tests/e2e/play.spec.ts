import { expect, test, type Page } from '@playwright/test';
import type { Session } from '../../src/session';

declare global {
  interface Window {
    session: Session;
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
