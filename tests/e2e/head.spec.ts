import { expect, test, type Page } from '@playwright/test';
import type { HeadCamera } from '../../src/input/headCamera';

const head = (page: Page) =>
  page.evaluate(() => {
    const { steer, running } = (window as unknown as { head: HeadCamera }).head;
    return { move: steer.move, shoot: steer.shoot, ready: steer.calibrated === 1, running };
  });
const phase = (page: Page) => page.evaluate(() => window.session.phase);
const pick = async (page: Page) => {
  await page.locator('nav [data-open=settings]').click();
  await page.locator('[name=control][value=head]').click();
};

test.beforeEach(async ({ page }) => {
  await page.goto('/?seed=3');
  await page.waitForSelector('[data-phase=title]');
});

test('steers with a drawn face, keeps everything on the device, and stops the camera', async ({ page, context, baseURL }) => {
  const heavy: string[] = [];
  const outside: string[] = [];
  context.on('request', (r) => {
    if (/face_landmarker|vision_wasm/.test(r.url())) heavy.push(r.url());
    if (/^https?:/.test(r.url()) && !r.url().startsWith(baseURL!)) outside.push(r.url());
  });
  await pick(page);
  expect(heavy).toEqual([]); // nothing before the player says yes
  await page.click('#head-start');
  await expect.poll(async () => (await head(page)).ready, { timeout: 25000 }).toBe(true);
  expect(heavy.length).toBeGreaterThan(0);
  await page.click('#head-done');
  await page.keyboard.press('Escape');
  await expect(page.locator('#settings')).toBeHidden();
  await expect.poll(async () => (await head(page)).move, { intervals: [50], timeout: 15000 }).toBeGreaterThan(0.5);
  await expect.poll(async () => (await head(page)).move, { intervals: [50], timeout: 15000 }).toBeLessThan(-0.5);
  await expect.poll(async () => (await head(page)).shoot, { intervals: [50], timeout: 15000 }).toBe(true);

  // The clip ends with nobody in the picture.
  await page.click('#play');
  await expect.poll(() => phase(page), { timeout: 15000 }).toBe('paused');
  await expect(page.locator('#toast')).toContainText('cannot see your face');

  // The library's own usage reports cannot leave the worker.
  expect(await page.workers()[0].evaluate(() => fetch('https://example.com').catch((e: Error) => e.message))).toBe('offline by design');
  expect(outside).toEqual([]);

  await page.locator('#paused [data-open=settings]').click();
  await page.locator('[name=control][value=touch]').click();
  await expect.poll(async () => (await head(page)).running).toBe(false);
  expect(page.workers()).toHaveLength(0);
});

test('without a camera it says so, and the normal controls stay', async ({ page }) => {
  for (const [name, words] of [['NotAllowedError', 'not allowed'], ['NotFoundError', 'No camera']]) {
    await page.evaluate((n) => (navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('', n))), name);
    await page.locator('nav [data-open=settings]').click({ force: true });
    await page.locator('[name=control][value=head]').click();
    await page.click('#head-start');
    await expect(page.locator('#head-say')).toContainText(words);
    await page.locator('#head [data-close]').first().click();
    await expect(page.locator('[name=control][value=touch]')).toBeChecked();
    await page.keyboard.press('Escape');
  }
  await page.click('#play');
  await expect.poll(() => phase(page)).toBe('playing');
});
