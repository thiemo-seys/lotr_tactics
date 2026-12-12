/* global console, process, document, localStorage */

import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const load = createRequire(import.meta.url);
const { chromium } = load('playwright');
const CLIENT = path.join(import.meta.dirname, '../..');
const { createServer } = await import(load.resolve('vite', { paths: [CLIENT] }));

const ARENAS = ['ruins', 'osgiliath', 'edoras', 'moria', 'lothlorien', 'mordor'];
const [outDir, ...wanted] = process.argv.slice(2);
if (!outDir) throw new Error('usage: render.mjs <out dir> [arena ...]');
const ids = wanted.length > 0 ? wanted : ARENAS;
fs.mkdirSync(outDir, { recursive: true });

const VIEWS = {
  fight: null,
  low: { position: [-8.6, 9.7, 12.9], target: [0, 0, -0.6] },
};
const PAUSE_TICK = 140;

function replaceCamera(source, value) {
  const start = source.indexOf('export const CAMERA = ');
  if (start < 0) throw new Error('look.ts has no CAMERA');
  let i = source.indexOf('{', start);
  for (let depth = 0; i < source.length; i++) {
    if (source[i] === '{') depth++;
    if (source[i] === '}' && --depth === 0) break;
  }
  return `${source.slice(0, start)}export const CAMERA = ${JSON.stringify(value)}${source.slice(i + 1)}`;
}

const server = await createServer({ root: CLIENT, configFile: path.join(CLIENT, 'vite.config.ts'), server: { port: 5197, strictPort: true }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  for (const id of ids) {
    for (const [view, camera] of Object.entries(VIEWS)) {
      const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
      page.on('pageerror', (e) => console.error(`${id} page error:`, e.message));
      await page.addInitScript((arena) => localStorage.setItem('lotr-tactics-arena', arena), id);
      if (camera !== null) {
        await page.route(/\/src\/look\.ts/, async (route) => {
          const response = await route.fetch();
          await route.fulfill({ response, body: replaceCamera(await response.text(), { board: camera, bench: camera }) });
        });
      }
      await page.goto('http://localhost:5197/', { waitUntil: 'load' });
      await page.waitForFunction(
        (tick) => {
          const m = document.body.innerText.match(/Tick (\d+)/);
          return m !== null && Number(m[1]) >= tick;
        },
        PAUSE_TICK - 12,
        { timeout: 120000, polling: 50 },
      );
      await page.keyboard.press('Space');
      await page.waitForTimeout(1500);
      const file = path.join(outDir, `${id}-${view}.jpg`);
      await page.screenshot({ path: file, type: 'jpeg', quality: 86, clip: { x: 0, y: 62, width: 1600, height: 838 } });
      console.log('wrote', file);
      await page.close();
    }
  }
} finally {
  await browser.close();
  await server.close();
}
