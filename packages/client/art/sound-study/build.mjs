/* global console, process */

import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';

const CLIENT = path.join(import.meta.dirname, '../..');
const load = createRequire(path.join(CLIENT, 'package.json'));
const { build } = await import(load.resolve('vite'));

const outDir = path.resolve(process.argv[2] ?? '');
if (!process.argv[2]) throw new Error('usage: build.mjs <out dir>');

const takes = fs.readFileSync(path.join(import.meta.dirname, 'takes.ts'), 'utf8');
const placed = [...takes.matchAll(/at\('([a-z-]+)'/g)].map((m) => m[1]);
const extra = [...takes.matchAll(/extraModels: \[([^\]]*)\]/g)].flatMap((m) => [...m[1].matchAll(/'([a-z-]+)'/g)].map((n) => n[1]));
const ids = [...new Set([...placed, ...extra])].sort();

const pub = fs.mkdtempSync(path.join(os.tmpdir(), 'sound-study-'));
fs.mkdirSync(path.join(pub, 'models'));
for (const id of ids) {
  const file = path.join(CLIENT, 'public/models', `${id}.glb`);
  if (fs.existsSync(file)) fs.copyFileSync(file, path.join(pub, 'models', `${id}.glb`));
}
fs.cpSync(path.join(CLIENT, 'public/arenas'), path.join(pub, 'arenas'), { recursive: true });

const lists = { 'virtual:models': ids.filter((id) => fs.existsSync(path.join(pub, 'models', `${id}.glb`))), 'virtual:portraits': [], 'virtual:music': [] };
const virtual = {
  name: 'study-file-lists',
  resolveId: (id) => (id in lists ? `\0${id}` : undefined),
  load: (id) => (id.startsWith('\0') && id.slice(1) in lists ? `export default ${JSON.stringify(lists[id.slice(1)])};` : undefined),
};

await build({
  configFile: false,
  root: import.meta.dirname,
  base: './',
  publicDir: pub,
  plugins: [virtual],
  define: { __APP_VERSION__: JSON.stringify('study') },
  logLevel: 'warn',
  build: { outDir, emptyOutDir: true, chunkSizeWarningLimit: 1200 },
});
fs.rmSync(pub, { recursive: true });
console.log(`Built the study in ${outDir} with the models of ${lists['virtual:models'].join(', ')}`);
