/* global console, process, document */
// Renders the arena study (README.md): each option's arena in the real fight viewer, with the option's
// own background colour, fog, lights and grade (options.json) put in place of look.ts's, from two
// cameras: the fight camera the viewer starts with, and a low three-quarter view at the tilt limit.
//
//   node packages/client/art/arena-study/render.mjs <out dir> [option ...]
//
// The arenas must be built first (build.sh). Starts Vite on the client and opens the viewer in
// headless Chromium; the arena file and look.ts are swapped in as the page loads them, so nothing in
// src/ changes. Each picture is taken with the fight paused at the same tick, so the units stand in
// the same places in every option. Writes <option>-fight.jpg and <option>-low.jpg.
// Playwright isn't one of the repo's dependencies: this uses the copy installed on the machine.

import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const load = createRequire(import.meta.url);
const { chromium } = load('playwright');
const CLIENT = path.join(import.meta.dirname, '../..');
const HERE = import.meta.dirname;
const { createServer } = await import(load.resolve('vite', { paths: [CLIENT] }));

const [outDir, ...wanted] = process.argv.slice(2);
if (!outDir) throw new Error('usage: render.mjs <out dir> [option ...]');
const OPTIONS = JSON.parse(fs.readFileSync(path.join(HERE, 'options.json'), 'utf8'));
const ids = wanted.length > 0 ? wanted : Object.keys(OPTIONS);
fs.mkdirSync(outDir, { recursive: true });

// The cameras, within look.ts's limits: the viewer's own start, and 1.0 radians from straight down,
// 18 from the board, from the near left.
const VIEWS = {
  fight: null,
  low: { position: [-8.6, 9.7, 12.9], target: [0, 0, -0.6] },
};
const PAUSE_TICK = 140;

/** `export const NAME = { ... };` in Vite's output of look.ts, replaced by `value`. */
function replaceConst(source, name, value) {
  const start = source.indexOf(`export const ${name} = `);
  if (start < 0) throw new Error(`look.ts has no ${name}`);
  let i = source.indexOf('{', start);
  let depth = 0;
  for (; i < source.length; i++) {
    if (source[i] === '{') depth++;
    if (source[i] === '}' && --depth === 0) break;
  }
  let end = i + 1;
  // Drop a trailing `as const` if the transform kept it.
  const rest = source.slice(end).match(/^\s*as const/);
  if (rest) end += rest[0].length;
  // Colours in options.json are written "#rrggbb"; look.ts has numbers.
  const json = JSON.stringify(value, (_, v) => (typeof v === 'string' && v.startsWith('#') ? Number.parseInt(v.slice(1), 16) : v));
  return `${source.slice(0, start)}export const ${name} = ${json}${source.slice(end)}`;
}

const server = await createServer({ root: CLIENT, configFile: path.join(CLIENT, 'vite.config.ts'), server: { port: 5197, strictPort: true }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  for (const id of ids) {
    const option = OPTIONS[id];
    for (const [view, camera] of Object.entries(VIEWS)) {
      const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
      page.on('pageerror', (e) => console.error(`${id} page error:`, e.message));
      const glb = option.file === null ? null : path.join(HERE, option.file);
      await page.route('**/arenas/*.glb', (route) =>
        glb === null ? route.continue() : route.fulfill({ body: fs.readFileSync(glb), contentType: 'model/gltf-binary' }),
      );
      await page.route(/\/src\/look\.ts/, async (route) => {
        const response = await route.fetch();
        let source = await response.text();
        if (option.look) {
          for (const [name, value] of Object.entries(option.look)) source = replaceConst(source, name, value);
        }
        if (camera !== null) source = replaceConst(source, 'CAMERA', { board: camera, bench: camera });
        await route.fulfill({ response, body: source });
      });
      await page.goto('http://localhost:5197/', { waitUntil: 'load' });
      // Wait for the fight to reach the tick, then pause it there.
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
