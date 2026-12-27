import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';

const CLIENT = path.join(import.meta.dirname, '..');
const load = createRequire(path.join(CLIENT, 'package.json'));
const { build } = await import(load.resolve('vite'));

const [study, out, ...music] = process.argv.slice(2);
if (!study || !out) throw new Error('usage: build-study.mjs <study folder> <out dir> [music file...]');
const root = path.join(import.meta.dirname, study);
const outDir = path.resolve(out);

const takes = fs.readFileSync(path.join(root, 'takes.ts'), 'utf8');
const placed = [...takes.matchAll(/at\('([a-z-]+)'/g)].map((m) => m[1]);
const extra = [...takes.matchAll(/extraModels: \[([^\]]*)\]/g)].flatMap((m) => [...m[1].matchAll(/'([a-z-]+)'/g)].map((n) => n[1]));
const ids = [...new Set([...placed, ...extra])].sort();

const pub = fs.mkdtempSync(path.join(os.tmpdir(), 'sound-study-'));
fs.mkdirSync(path.join(pub, 'models'));
for (const id of ids) {
  const file = path.join(CLIENT, 'public/models', `${id}.glb`);
  if (fs.existsSync(file)) fs.copyFileSync(file, path.join(pub, 'models', `${id}.glb`));
}
for (const folder of ['arenas', 'arena-skins']) fs.cpSync(path.join(CLIENT, 'public', folder), path.join(pub, folder), { recursive: true });
if (music.length > 0) fs.mkdirSync(path.join(pub, 'music'));
for (const name of music) fs.copyFileSync(path.join(CLIENT, 'public/music', `${name}.mp3`), path.join(pub, 'music', `${name}.mp3`));

const lists = { 'virtual:models': ids.filter((id) => fs.existsSync(path.join(pub, 'models', `${id}.glb`))), 'virtual:portraits': [], 'virtual:music': music };
const virtual = {
  name: 'study-file-lists',
  resolveId: (id) => (id in lists ? `\0${id}` : undefined),
  load: (id) => (id.startsWith('\0') && id.slice(1) in lists ? `export default ${JSON.stringify(lists[id.slice(1)])};` : undefined),
};

await build({
  configFile: false,
  root,
  base: './',
  publicDir: pub,
  plugins: [virtual],
  define: { __APP_VERSION__: JSON.stringify('study') },
  logLevel: 'warn',
  build: { outDir, emptyOutDir: true, chunkSizeWarningLimit: 1200 },
});
fs.rmSync(pub, { recursive: true });
console.log(`Built ${study} in ${outDir} with the models of ${lists['virtual:models'].join(', ')}`);
