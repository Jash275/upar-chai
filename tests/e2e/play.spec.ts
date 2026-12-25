import { expect, test, type Page } from '@playwright/test';
import type { Session } from '../../src/session';

declare global {
  interface Window {
    session: Session;
  }
}

const state = (page: Page) => page.evaluate(() => ({ phase: window.session.phase, x: window.session.world.player.x, time: window.session.world.time, height: window.session.world.height }));

test('load, play, steer, die, restart, pause', async ({ page, hasTouch }) => {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/');
  await page.waitForFunction(() => window.session && document.querySelector('canvas'));
  await page.keyboard.press('Space');
  await expect.poll(async () => (await state(page)).height).toBeGreaterThan(10);

  const before = await state(page);
  if (hasTouch) {
    const { width, height } = page.viewportSize()!;
    await page.locator('#game').dispatchEvent('pointerdown', { pointerId: 5, pointerType: 'touch', clientX: width * 0.9, clientY: height / 2 });
  } else await page.keyboard.down('ArrowRight');
  await expect.poll(async () => (await state(page)).x).not.toBeCloseTo(before.x, 0);
  if (!hasTouch) await page.keyboard.up('ArrowRight');

  await page.evaluate(() => { const { world } = window.session; world.platforms.length = 0; world.player.y = world.camY - 100; });
  await expect.poll(async () => (await state(page)).phase).toBe('over');
  await page.waitForTimeout(700);
  const t = Date.now();
  await page.keyboard.press('Space');
  await expect.poll(async () => (await state(page)).phase, { intervals: [20] }).toBe('playing');
  expect(Date.now() - t).toBeLessThan(1000);

  await page.keyboard.press('p');
  await expect.poll(async () => (await state(page)).phase).toBe('paused');
  const frozen = (await state(page)).time;
  await page.waitForTimeout(200);
  expect((await state(page)).time).toBe(frozen);
  expect(errors).toEqual([]);
});
