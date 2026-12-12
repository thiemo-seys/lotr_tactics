/* global Buffer, console, process, window */

import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { build } from 'vite';

const load = createRequire(import.meta.url);
const { chromium } = load('playwright');

const HERE = import.meta.dirname;
const CLIENT = path.join(HERE, '../..');
if (!process.argv[2]) throw new Error('usage: render.mjs <out dir>');
const OUT = path.resolve(process.argv[2]);
const AUDIO = path.join(OUT, 'audio');
fs.mkdirSync(AUDIO, { recursive: true });

const LOUDNESS = -16;

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'music-study-'));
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
  build: { outDir: dir, emptyOutDir: true, lib: { entry: path.join(HERE, 'render-page.ts'), formats: ['iife'], name: 'study', fileName: () => 'render.js' } },
});
const browser = await chromium.launch();
let rendered;
try {
  const page = await browser.newPage();
  page.on('pageerror', (error) => console.error(error.message));
  await page.addScriptTag({ path: path.join(dir, 'render.js') });
  rendered = await page.evaluate(() => window.renderAll());
} finally {
  await browser.close();
}
for (const [name, { rate, samples }] of Object.entries(rendered)) {
  const wav = path.join(dir, `${name}.wav`);
  fs.writeFileSync(wav, wavFile(rate, samples));
  mp3(wav, path.join(AUDIO, `${name}.mp3`));
  console.log(`${name}.mp3 (${(samples.length / rate).toFixed(1)} s)`);
}
fs.rmSync(dir, { recursive: true });

execFileSync('python3', [path.join(HERE, 'stings.py'), AUDIO], { stdio: 'inherit' });

const raw = path.join(OUT, 'aaa-raw');
if (fs.existsSync(raw)) {
  for (const file of fs.readdirSync(raw).filter((f) => f.endsWith('.mp3'))) {
    even(path.join(raw, file), path.join(AUDIO, `aaa-${file}`));
    console.log(`aaa-${file}`);
  }
}

for (const file of ['battle-clash.mp3', 'battle-gallop.mp3']) fs.copyFileSync(path.join(CLIENT, 'public/music', file), path.join(AUDIO, file));
fs.copyFileSync(path.join(HERE, 'index.html'), path.join(OUT, 'index.html'));

const lengths = {};
for (const file of fs.readdirSync(AUDIO).filter((f) => f.endsWith('.mp3') && !f.startsWith('battle-'))) {
  const probe = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path.join(AUDIO, file)], { encoding: 'utf8' });
  lengths[file.slice(0, -4)] = Math.round(Number(probe) * 10) / 10;
}
fs.writeFileSync(path.join(AUDIO, 'lengths.json'), JSON.stringify(lengths, null, 2) + '\n');
console.log(`Built the study in ${OUT}`);

function wavFile(rate, samples) {
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((s, i) => data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, s)) * 32767), i * 2));
  const head = Buffer.alloc(44);
  head.write('RIFF', 0);
  head.writeUInt32LE(36 + data.length, 4);
  head.write('WAVEfmt ', 8);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(1, 22);
  head.writeUInt32LE(rate, 24);
  head.writeUInt32LE(rate * 2, 28);
  head.writeUInt16LE(2, 32);
  head.writeUInt16LE(16, 34);
  head.write('data', 36);
  head.writeUInt32LE(data.length, 40);
  return Buffer.concat([head, data]);
}

function mp3(from, to, filter = 'anull') {
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', from, '-af', filter, '-c:a', 'libmp3lame', '-b:a', '160k', '-ar', '44100', to]);
}

function even(from, to) {
  const probe = spawnSync('ffmpeg', ['-i', from, '-af', `loudnorm=I=${LOUDNESS}:TP=-1.5:LRA=11:print_format=json`, '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
  const m = JSON.parse(probe.slice(probe.lastIndexOf('{'), probe.lastIndexOf('}') + 1));
  mp3(from, to, `loudnorm=I=${LOUDNESS}:TP=-1.5:LRA=11:linear=true:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh},aresample=44100`);
}
