/* global console, process, window */
// Captures a trailer study clip (README.md) as a silent video: serves the client with Vite, opens
// art/trailer-study/ in headless Chromium, draws each frame with window.trailer.frame and pipes a
// screenshot of it into ffmpeg. mix.mjs then lays its sound under it.
//
//   node art/trailer-study/capture.mjs <clip id> [--stills 0,48,96] [--to <frame>]
//
// --stills writes those frames as PNGs to out/stills instead, to check a shot without a whole render.
// Playwright isn't one of the repo's dependencies: this uses the copy installed on the machine, as
// art/key-art/key-art.mjs does.

import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { createServer } from 'vite';

const load = createRequire(import.meta.url);
const { chromium } = load('playwright');

const CLIENT = path.join(import.meta.dirname, '../..');
const OUT = path.join(import.meta.dirname, 'out');
const [id, ...rest] = process.argv.slice(2);
const option = (name) => {
  const i = rest.indexOf(name);
  return i < 0 ? null : rest[i + 1];
};
const stills = option('--stills')?.split(',').map(Number) ?? null;
const to = option('--to');

// No file watching: an edit to a clip mid-capture would reload the page under it.
const server = await createServer({ root: CLIENT, logLevel: 'error', server: { port: 0, strictPort: false, hmr: false, watch: null } });
await server.listen();
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  page.on('pageerror', (error) => console.error(error.message));
  page.on('console', (message) => message.type() === 'error' && console.error(message.text()));
  await page.goto(`${server.resolvedUrls.local[0]}art/trailer-study/#${id}`);
  await page.waitForFunction(() => 'trailer' in window);
  const clip = await page.evaluate(() => window.trailer.load());
  await page.setViewportSize({ width: clip.width, height: clip.height });
  const stage = page.locator('#stage');
  fs.mkdirSync(path.join(OUT, 'stills'), { recursive: true });
  const started = Date.now();
  if (stills !== null) {
    for (const frame of stills) {
      await page.evaluate((i) => window.trailer.frame(i), frame);
      await stage.screenshot({ path: path.join(OUT, 'stills', `${clip.id}-${frame}.png`) });
    }
  } else {
    const last = to === null ? clip.frames : Math.min(clip.frames, Number(to));
    const file = path.join(OUT, `${clip.id}.video.mp4`);
    const ffmpeg = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(clip.fps), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p', file], { stdio: ['pipe', 'inherit', 'inherit'] });
    for (let frame = 0; frame < last; frame++) {
      await page.evaluate((i) => window.trailer.frame(i), frame);
      const shot = await stage.screenshot({ type: 'jpeg', quality: 95 });
      if (!ffmpeg.stdin.write(shot)) await new Promise((resolve) => ffmpeg.stdin.once('drain', resolve));
      if (frame % 24 === 0) console.log(`${clip.id}: frame ${frame}/${last}, ${((Date.now() - started) / 1000 / (frame + 1)).toFixed(2)} s a frame`);
    }
    ffmpeg.stdin.end();
    await new Promise((resolve) => ffmpeg.on('close', resolve));
    console.log(`${clip.id}: ${last} frames in ${path.relative(process.cwd(), file)}`);
  }
} finally {
  await browser.close();
  await server.close();
}
