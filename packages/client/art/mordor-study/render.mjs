/* global console, process, document, localStorage, performance, window, setTimeout, HTMLCanvasElement */
// Renders designs of the Mordor study (README.md) in the real fight viewer, with Mordor chosen in the
// settings and the design's .glb served in place of public/arenas/mordor.glb, from three cameras:
// the fight camera the viewer starts with, a low view from the near left at the tilt limit (the
// arena study's two), and a close view of the far edge of the floor and the river of fire.
//
//   node packages/client/art/mordor-study/render.mjs <out dir> <design or .glb> ... [--port=5198]
//
// A design is a name such as mordor-3, read from out/mordor-3.glb; `now` renders the game's arena,
// since 7 December 2026 design 2b.
// Writes <design>-fight.jpg, <design>-low.jpg and <design>-close.jpg, and prints the time the page
// took to load the arena and the time a frame's work took once it had (its callback, then
// reading back a pixel for the drawing to be done), both measured in headless Chromium with a
// software renderer, so only useful to compare designs with each other.
//
// The viewer shades arenas flat (src/arena.ts). A design exported with normals (hd.py) is drawn
// with them: the page's arena.ts is patched, for these renders only, to leave a mesh with normals
// smooth-shaded. Playwright isn't one of the repo's dependencies: this uses the copy on the machine.

import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const load = createRequire(import.meta.url);
const { chromium } = load('playwright');
const CLIENT = path.join(import.meta.dirname, '../..');
const { createServer } = await import(load.resolve('vite', { paths: [CLIENT] }));

const args = process.argv.slice(2);
const port = Number(args.find((a) => a.startsWith('--port='))?.slice(7) ?? 5198);
const [outDir, ...designs] = args.filter((a) => !a.startsWith('--'));
if (!outDir || designs.length === 0) throw new Error('usage: render.mjs <out dir> <design or .glb> ... [--port=N]');
fs.mkdirSync(outDir, { recursive: true });

const VIEWS = {
  fight: null,
  low: { position: [-8.6, 9.7, 12.9], target: [0, 0, -0.6] },
  close: { position: [-2.5, 5.2, 0.8], target: [2.5, -0.4, -7.5] },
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

function glbOf(design) {
  if (design === 'now') return path.join(CLIENT, 'public/arenas/mordor.glb');
  if (design.endsWith('.glb')) return path.resolve(design);
  return path.join(import.meta.dirname, 'out', `${design}.glb`);
}

const server = await createServer({ root: CLIENT, configFile: path.join(CLIENT, 'vite.config.ts'), server: { port, strictPort: true }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  for (const design of designs) {
    const glb = fs.readFileSync(glbOf(design));
    const name = path.basename(design, '.glb');
    for (const [view, camera] of Object.entries(VIEWS)) {
      const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
      page.on('pageerror', (e) => console.error(`${name} page error:`, e.message));
      page.on('console', (m) => m.type() === 'warning' && /arena/.test(m.text()) && console.error(`${name}:`, m.text()));
      await page.addInitScript(() => localStorage.setItem('lotr-tactics-arena', 'mordor'));
      // Times each frame's work: its callback, then reading back a pixel so the drawing is done, not just
      // queued (gl.finish() doesn't wait for Chromium's GPU process).
      await page.addInitScript(() => {
        const contexts = [];
        const getContext = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (...args) {
          const context = getContext.apply(this, args);
          if (context !== null && /webgl/.test(args[0]) && !contexts.includes(context)) contexts.push(context);
          return context;
        };
        // Several callbacks can run in one frame: their times are added up under the frame's timestamp.
        const frames = new Map();
        const pixel = new Uint8Array(4);
        window.__frames = frames;
        const raf = window.requestAnimationFrame.bind(window);
        window.requestAnimationFrame = (callback) =>
          raf((now) => {
            const start = performance.now();
            callback(now);
            for (const context of contexts) context.readPixels(0, 0, 1, 1, context.RGBA, context.UNSIGNED_BYTE, pixel);
            frames.set(now, (frames.get(now) ?? 0) + performance.now() - start);
          });
      });
      let requested = 0;
      let served = 0;
      await page.route(/\/arenas\/mordor\.glb/, async (route) => {
        requested = Date.now();
        await route.fulfill({ body: glb, contentType: 'model/gltf-binary' });
        served = Date.now();
      });
      await page.route(/\/src\/arena\.ts/, async (route) => {
        const response = await route.fetch();
        const body = (await response.text()).replace('material.flatShading = true', "material.flatShading = !object.geometry.hasAttribute('normal')");
        await route.fulfill({ response, body });
      });
      if (camera !== null) {
        await page.route(/\/src\/look\.ts/, async (route) => {
          const response = await route.fetch();
          await route.fulfill({ response, body: replaceCamera(await response.text(), { board: camera, bench: camera }) });
        });
      }
      await page.goto(`http://localhost:${port}/`, { waitUntil: 'load' });
      await page.waitForFunction(
        (tick) => {
          const m = document.body.innerText.match(/Tick (\d+)/);
          return m !== null && Number(m[1]) >= tick;
        },
        PAUSE_TICK - 12,
        { timeout: 300000, polling: 50 },
      );
      await page.keyboard.press('Space');
      await page.waitForTimeout(1500);
      const file = path.join(outDir, `${name}-${view}.jpg`);
      await page.screenshot({ path: file, type: 'jpeg', quality: 86, clip: { x: 0, y: 62, width: 1600, height: 838 } });
      // Then the frame time with the fight playing again: paused, the viewer draws nothing new.
      await page.keyboard.press('Space');
      const frame = await page.evaluate(async () => {
        window.__frames.clear();
        await new Promise((done) => setTimeout(done, 1500));
        const times = [...window.__frames.values()].sort((a, b) => a - b);
        return times.length === 0 ? NaN : times[Math.floor(times.length / 2)];
      });
      console.log(`wrote ${file} (${(glb.length / 1e6).toFixed(1)} MB, served in ${served - requested} ms, frame work ${frame.toFixed(0)} ms (median) in software)`);
      await page.close();
    }
  }
} finally {
  await browser.close();
  await server.close();
}
