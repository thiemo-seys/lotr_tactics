/* global console, process, window */
// Writes src/ability-levels.ts, how loud each unit's ability sound plays (docs/game-spec.md section
// 12, Sound, Ability sounds). It renders each unit's chosen take in headless Chromium, as the game
// plays it (levels-page.ts), measures its loudest tenth of a second, and moves each take half the way
// to the median take's loudness, so a quiet take isn't lost under the music and a loud one doesn't
// drown the rest, while the cheap units' takes stay quieter than the big ones. Run it after a take
// changes; the noise in the takes is random, so a level can move by a percent from one run to the next:
//
//   node packages/client/art/sound-study/levels.mjs
//
// Playwright isn't one of the repo's dependencies: this uses the copy installed on the machine, as
// art/portraits/portraits.mjs does.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { build } from 'vite';

const load = createRequire(import.meta.url);
const { chromium } = load('playwright');

/** How much of each take's distance from the median take's loudness is taken away. */
const LEVELLING = 0.5;

const CLIENT = path.join(import.meta.dirname, '../..');
const OUT = path.join(CLIENT, 'src/ability-levels.ts');

// The page, built to one script: audio.ts lists the music files, which aren't needed here.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ability-levels-'));
const music = {
  name: 'no-music',
  resolveId: (id) => (id === 'virtual:music' ? '\0virtual:music' : undefined),
  load: (id) => (id === '\0virtual:music' ? 'export default [];' : undefined),
};
await build({
  configFile: false,
  root: CLIENT,
  plugins: [music],
  logLevel: 'error',
  build: { outDir: dir, emptyOutDir: true, lib: { entry: path.join(import.meta.dirname, 'levels-page.ts'), formats: ['iife'], name: 'levels', fileName: () => 'levels.js' } },
});

const browser = await chromium.launch();
let loudness;
try {
  const page = await browser.newPage();
  page.on('pageerror', (error) => console.error(error.message));
  await page.addScriptTag({ path: path.join(dir, 'levels.js') });
  loudness = await page.evaluate(() => window.loudness());
} finally {
  await browser.close();
  fs.rmSync(dir, { recursive: true });
}

const ids = Object.keys(loudness);
const sorted = ids.map((id) => loudness[id]).sort((a, b) => a - b);
const median = (sorted[(sorted.length - 1) >> 1] + sorted[sorted.length >> 1]) / 2;
const level = (id) => Math.round(100 * 10 ** ((LEVELLING * (median - loudness[id])) / 20));

fs.writeFileSync(
  OUT,
  `// How loud each unit's ability sound plays, in whole percents: each chosen take moved half the way to
// the median take's loudness, so a quiet take isn't lost under the music and a loud one doesn't drown
// the rest (docs/game-spec.md section 12, Sound, Ability sounds). Written by
// art/sound-study/levels.mjs from the takes in ability-sounds.ts; run it again after a take changes.

import type { UnitId } from '@lotr-tactics/sim';

export const ABILITY_LEVELS: Readonly<Record<UnitId, number>> = {
${ids.map((id) => `  ${/^[a-z]+$/.test(id) ? id : `'${id}'`}: ${level(id)},`).join('\n')}
};
`,
);
console.log(`Median take ${median.toFixed(1)} dB; wrote ${path.relative(process.cwd(), OUT)}`);
for (const id of [...ids].sort((a, b) => loudness[a] - loudness[b])) console.log(`  ${id.padEnd(12)} ${loudness[id].toFixed(1)} dB → ${level(id)}%`);
