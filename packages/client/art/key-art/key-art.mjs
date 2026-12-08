/* global console, process, Buffer, window */
// Renders the menu's key art into packages/client/public/key-art/menu.webp (docs/server-spec.md
// section 10, Menu). It serves the client with Vite, opens art/key-art/ in headless Chromium, which
// draws the figures from the game's models (render.ts), and saves what it draws. Run it after one of
// their models or liveries changes:
//
//   pnpm key-art
//
// Playwright isn't one of the repo's dependencies: this uses the copy installed on the machine, as
// art/portraits/portraits.mjs does.

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createServer } from 'vite';

const load = createRequire(import.meta.url);
const { chromium } = load('playwright');

const QUALITY = 0.86;
const CLIENT = path.join(import.meta.dirname, '../..');
const OUT = path.join(CLIENT, 'public/key-art');

const server = await createServer({ root: CLIENT, logLevel: 'error', server: { port: 0, strictPort: false } });
await server.listen();
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage();
  page.on('pageerror', (error) => console.error(error.message));
  await page.goto(`${server.resolvedUrls.local[0]}art/key-art/`);
  await page.waitForFunction(() => 'keyArt' in window);
  const url = await page.evaluate((quality) => window.keyArt(quality), QUALITY);
  const bytes = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, 'menu.webp'), bytes);
  console.log(`KEY ART ${bytes.length} bytes in ${path.relative(process.cwd(), path.join(OUT, 'menu.webp'))}`);
} finally {
  await browser.close();
  await server.close();
}
