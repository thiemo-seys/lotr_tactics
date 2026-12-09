/* global console, process */
// Builds the polish study (README.md) into a folder that stands alone, to share: the page, its
// script, the Mordor arena and the models of the units its scenes show, and nothing else.
//
//   node art/polish-study/build.mjs <out dir> [--json]      (from packages/client)
//
// With --json, the arena and the models are written as glTF in JSON, their binary data embedded, in
// `.json` files, for a host that serves JSON but not .glb; the page reads either (../motes-study/shipped.ts).

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const here = dirname(fileURLToPath(import.meta.url));
const client = resolve(here, '../..');
const args = process.argv.slice(2);
const json = args.includes('--json');
const out = resolve(args.find((a) => !a.startsWith('--')) ?? join(here, 'dist'));
const extension = json ? '.json' : '.glb';

/** Every unit a scene places, from `unit: '<id>'` in the decisions' files, at 1★. */
const units = new Set();
for (const file of readdirSync(join(here, 'decisions')).filter((f) => f.endsWith('.ts'))) {
  for (const m of readFileSync(join(here, 'decisions', file), 'utf8').matchAll(/unit: '([a-z-]+)'/g)) units.add(m[1]);
}
const models = [...units].filter((name) => existsSync(join(client, 'public/models', `${name}.glb`))).sort();

rmSync(out, { recursive: true, force: true });
await build({
  configFile: false,
  root: here,
  base: './',
  publicDir: false,
  logLevel: 'warn',
  plugins: [
    {
      // Only the models shipped beside the page, so nothing asks for one that isn't there.
      name: 'study-models',
      resolveId: (id) => (id === 'virtual:models' ? '\0virtual:models' : undefined),
      load: (id) => (id === '\0virtual:models' ? `export default ${JSON.stringify(models)};` : undefined),
    },
    {
      // The other file lists the client's modules read: none of those files is shipped.
      name: 'study-lists',
      resolveId: (id) => (id === 'virtual:portraits' || id === 'virtual:music' ? `\0${id}` : undefined),
      load: (id) => (id === '\0virtual:portraits' || id === '\0virtual:music' ? 'export default [];' : undefined),
    },
    {
      name: 'study-extension',
      enforce: 'pre',
      transform: (code, id) => (json && id.endsWith('/src/assets.ts') ? code.replace(/extension: (['"`])\.glb\1/g, "extension: '.json'") : undefined),
    },
  ],
  build: { outDir: out, emptyOutDir: true, chunkSizeWarningLimit: 2000, assetsInlineLimit: 0 },
});

/** A .glb as glTF in JSON, its binary chunk embedded in its buffer's data URI. */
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
console.log(`Built the polish study into ${out}, with ${models.length} models${json ? ', as JSON' : ''}: ${models.join(', ')}.`);
