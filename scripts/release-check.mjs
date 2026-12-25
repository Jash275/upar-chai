// Checks a real build: load size, frame rate on a slowed CPU, memory over restarts, head control.
// Usage: node scripts/release-check.mjs   (about a minute)
import { chromium } from '@playwright/test';
import { build, preview } from 'vite';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';

const serve = async (outDir, port) => (await preview({ logLevel: 'error', build: { outDir }, preview: { port, strictPort: true } })).resolvedUrls.local[0];
await build({ logLevel: 'error' });
// The same minified build with the bot left in, to have something to measure.
process.env.NODE_ENV = 'development';
await build({ logLevel: 'error', build: { outDir: 'node_modules/.cache/glimb/bot-build', emptyOutDir: true } });
process.env.NODE_ENV = 'production';
const release = await serve('dist', 5301);
const botBuild = await serve('node_modules/.cache/glimb/bot-build', 5302);

const args = ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${resolve('node_modules/.cache/glimb/face.y4m')}`];
const browser = await chromium.launch({ channel: 'chrome', args });
const kb = (n) => `${Math.round(n / 1000)} kB`;
let bad = 0;
const report = (ok, line) => {
  if (!ok) bad++;
  console.log(ok ? 'ok  ' : 'MISS', line);
};

{
  const page = await browser.newPage();
  const files = [];
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('response', async (r) => r.url().startsWith('http') && files.push({ url: r.url(), body: await r.body().catch(() => Buffer.alloc(0)) }));
  await page.goto(release);
  await page.waitForSelector('[data-phase=title]');
  await page.click('#play');
  await page.waitForTimeout(2500);
  const text = /\.(js|css|svg|json|html|webmanifest)$|\/$/;
  const packed = files.reduce((n, f) => n + (text.test(new URL(f.url).pathname) ? gzipSync(f.body).length : f.body.length), 0);
  const raw = files.reduce((n, f) => n + f.body.length, 0);
  report(packed < 1.5e6, `first load ${kb(packed)} gzipped, ${kb(raw)} raw, ${files.length} files`);
  report(!files.some((f) => /head/.test(f.url)), 'head control is not in the first load');
  report(errors.length === 0, `console errors: ${errors.length} ${errors[0] ?? ''}`);
  for (const f of files.sort((a, b) => b.body.length - a.body.length).slice(0, 4)) console.log('     ', kb(f.body.length), new URL(f.url).pathname);
  await page.close();
}
{
  const page = await browser.newPage();
  await page.goto(release);
  await page.waitForSelector('[data-phase=title]');
  await page.click('nav [data-open=settings]');
  await page.click('[name=control][value=head]');
  await page.click('#head-start');
  const works = await page.waitForFunction(() => /Ready\.|Going/.test(document.getElementById('head-say').textContent), null, { timeout: 25000 }).then(() => true, () => false);
  report(works, 'head control starts in the release build');
  await page.close();
}
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const cdp = await page.context().newCDPSession(page);
  for (const [name, from] of [['cellar', 0], ['belfry', 1550], ['aurora', 3550], ['stars', 5100]]) {
    await page.goto(`${botBuild}?bot&seed=11&from=${from}`);
    await page.waitForSelector('[data-phase=title]');
    if (from === 0) console.log('      GPU:', await page.evaluate(() => { const g = document.createElement('canvas').getContext('webgl'); return g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL); }));
    await page.click('#play');
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await page.waitForTimeout(1500);
    const d = await page.evaluate(() => new Promise((done) => {
      const list = [];
      let last = performance.now();
      const end = last + 8000;
      const step = (t) => { list.push(t - last); last = t; if (t < end) requestAnimationFrame(step); else done(list.slice(2).sort((a, b) => a - b)); };
      requestAnimationFrame(step);
    }));
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    const late = d.filter((x) => x > 25).length;
    const fps = 1000 / (d.reduce((a, b) => a + b) / d.length);
    report(fps > 58 && late / d.length < 0.02, `${name}, CPU 4x slower: ${fps.toFixed(1)} fps, 99% of frames within ${d[Math.floor(d.length * 0.99)].toFixed(1)} ms, late frames ${late}/${d.length}`);
  }
  await page.close();
}
{
  const page = await browser.newPage();
  const cdp = await page.context().newCDPSession(page);
  await page.goto(`${botBuild}?bot&seed=11&from=1500`);
  await page.waitForSelector('[data-phase=title]');
  await page.click('#play');
  const sizes = [];
  for (let i = 0; i <= 10; i++) {
    await page.waitForTimeout(1300);
    await page.click('#pause');
    await cdp.send('HeapProfiler.collectGarbage');
    const { usedSize } = await cdp.send('Runtime.getHeapUsage');
    sizes.push([usedSize / 1e6, await page.evaluate(() => window.game.scene.scenes[0].children.length)]);
    await page.click('#restart');
  }
  const growth = sizes[10][0] - sizes[2][0];
  report(growth < 1.5, `memory over 10 restarts: ${sizes.map((s) => s[0].toFixed(1)).join(' ')} MB; sprites ${sizes[2][1]} -> ${sizes[10][1]}`);
}
await browser.close();
process.exit(bad ? 1 : 0);
