/* global console, process */

import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const here = dirname(fileURLToPath(import.meta.url));
const client = resolve(here, '../..');
const args = process.argv.slice(2);
const json = args.includes('--json');
const out = resolve(args.find((a) => !a.startsWith('--')) ?? join(here, 'dist'));
const extension = json ? '.json' : '.glb';
const UNITS = ['gandalf', 'legolas', 'aragorn', 'gimli', 'ugluk', 'gorbag', 'shagrat', 'lurtz'];
const models = UNITS.flatMap((id) => [id, `${id}-2`]).filter((name) => existsSync(join(client, 'public/models', `${name}.glb`)));

rmSync(out, { recursive: true, force: true });
await build({
  configFile: false,
  root: here,
  base: './',
  publicDir: false,
  logLevel: 'warn',
  plugins: [
    {
      name: 'study-models',
      resolveId: (id) => (id === 'virtual:models' ? '\0virtual:models' : undefined),
      load: (id) => (id === '\0virtual:models' ? `export default ${JSON.stringify(models.sort())};` : undefined),
    },
    {
      name: 'study-extension',
      enforce: 'pre',
      transform: (code, id) => (json && id.endsWith('/src/assets.ts') ? code.replace(/extension: (['"`])\.glb\1/g, "extension: '.json'") : undefined),
    },
  ],
  build: { outDir: out, emptyOutDir: true, chunkSizeWarningLimit: 2000, assetsInlineLimit: 0 },
});

function toJson(from, to) {
  const glb = readFileSync(from);
  const jsonLength = glb.readUInt32LE(12);
  const gltf = JSON.parse(glb.subarray(20, 20 + jsonLength).toString('utf8'));
  const binStart = 20 + jsonLength;
  if (binStart < glb.length) {
    const binLength = glb.readUInt32LE(binStart);
    gltf.buffers[0].uri = `data:application/octet-stream;base64,${glb.subarray(binStart + 8, binStart + 8 + binLength).toString('base64')}`;
  }
  writeFileSync(to, JSON.stringify(gltf));
}
const ship = (from, to) => (json ? toJson(from, `${to}${extension}`) : copyFileSync(from, `${to}${extension}`));

mkdirSync(join(out, 'arenas'), { recursive: true });
mkdirSync(join(out, 'models'), { recursive: true });
ship(join(client, 'public/arenas/mordor.glb'), join(out, 'arenas/mordor'));
for (const name of models) ship(join(client, 'public/models', `${name}.glb`), join(out, 'models', name));
console.log(`Built the motes study into ${out}, with ${models.length} models${json ? ', as JSON' : ''}.`);
