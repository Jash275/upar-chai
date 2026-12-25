// Measures every sound from sounds.html (needs the dev server). It cannot say whether they are nice.
import { chromium } from '@playwright/test';
const browser = await chromium.launch();
const page = await browser.newPage();
page.on('pageerror', (e) => console.log(String(e)));
await page.goto('http://localhost:5199/sounds.html');
await page.waitForFunction(() => window.measureAll);
const all = await page.evaluate(() => measureAll());
for (const [name, m] of Object.entries(all)) {
  const flag = m.bad ? 'BROKEN' : m.peak > 1 ? 'CLIPS' : m.loudness < 0.01 ? 'TOO QUIET' : '';
  console.log(`${name.padEnd(20)} peak ${m.peak.toFixed(2)}  loudness ${m.loudness.toFixed(3)}  ${m.seconds.toFixed(2)} s  ${flag}`);
}
await browser.close();
