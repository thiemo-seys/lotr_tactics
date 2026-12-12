/* global console, process, window */

import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(name);
  return i < 0 ? fallback : args.splice(i, 2)[1];
};
const game = args.includes('--game');
const out = resolve(flag('--out', 'art/polish-study/stills'));
const base = flag('--url', 'http://localhost:5199');
const [decision = 'shield', options = '0,1,2,3,4,5', times = '1.2,1.8,3.4'] = args.filter((a) => !a.startsWith('--'));
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 760 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await page.goto(`${base}/art/polish-study/index.html#${decision}`);
await page.waitForFunction(() => window.study !== undefined, null, { timeout: 60000 });
await page.evaluate(() => window.study.ready);
if (game) await page.click('[data-cam="game"]');
for (const o of options.split(',').map(Number)) {
  await page.evaluate(([d, i]) => window.study.show(d, i), [decision, o - 1]);
  for (const t of times.split(',').map(Number)) {
    await page.evaluate((s) => window.study.draw(s), t);
    await page.evaluate(() => new Promise((r) => window.requestAnimationFrame(() => window.requestAnimationFrame(r))));
    await page.evaluate((s) => window.study.draw(s), t);
    const file = join(out, `${decision}-${o}-${t}.png`);
    await page.locator('#stage').screenshot({ path: file });
    console.log(file);
  }
}
if (errors.length > 0) console.log(`Errors:\n${errors.join('\n')}`);
await browser.close();
