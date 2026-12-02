/* global console, process, TextDecoder */
// Checks each option's arena against the room the game needs (art/arena.py, COURT and LOW_BAND, as
// test/arena.test.ts does for the committed arena): nothing in the court round the board and bench
// higher than 0.3, nothing in the band round it higher than 1.2, and the budget of 48,000 triangles.
//   node check.mjs [option ...]
import fs from 'node:fs';
import path from 'node:path';

const COURT = { x: 8.6, z: 9.6, height: 0.3 };
const BAND = { x: 10.6, z: 11.2, height: 1.2 };
const ids = process.argv.slice(2).length ? process.argv.slice(2) : ['osgiliath', 'edoras', 'moria', 'lothlorien', 'mordor'];
let failed = false;
for (const id of ids) {
  const file = fs.readFileSync(path.join(import.meta.dirname, 'arenas', `${id}.glb`));
  const data = new DataView(file.buffer, file.byteOffset, file.byteLength);
  let json, bin;
  for (let at = 12; at + 8 <= file.byteLength; ) {
    const length = data.getUint32(at, true);
    const type = data.getUint32(at + 4, true);
    if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(file.subarray(at + 8, at + 8 + length)));
    if (type === 0x004e4942) bin = new DataView(file.buffer, file.byteOffset + at + 8, length);
    at += 8 + length;
  }
  let triangles = 0, worstCourt = -Infinity, worstBand = -Infinity, wc, wb;
  for (const mesh of json.meshes) for (const prim of mesh.primitives) {
    triangles += json.accessors[prim.indices].count / 3;
    const acc = json.accessors[prim.attributes.POSITION];
    const view = json.bufferViews[acc.bufferView];
    const base = (view.byteOffset ?? 0) + (acc.byteOffset ?? 0);
    const stride = view.byteStride ?? 12;
    for (let i = 0; i < acc.count; i++) {
      const x = bin.getFloat32(base + i * stride, true), y = bin.getFloat32(base + i * stride + 4, true), z = bin.getFloat32(base + i * stride + 8, true);
      if (Math.abs(x) < COURT.x && Math.abs(z) < COURT.z) { if (y > worstCourt) { worstCourt = y; wc = [x, y, z]; } }
      else if (Math.abs(x) < BAND.x && Math.abs(z) < BAND.z) { if (y > worstBand) { worstBand = y; wb = [x, y, z]; } }
    }
  }
  const ok = triangles <= 48000 && worstCourt <= COURT.height && worstBand <= BAND.height;
  failed ||= !ok;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${id}: ${triangles} triangles, court up to ${worstCourt.toFixed(2)}, band up to ${worstBand.toFixed(2)}${ok ? "" : ` (at ${wc?.map((v) => v.toFixed(1))} and ${wb?.map((v) => v.toFixed(1))})`}`);
}
process.exit(failed ? 1 : 0);
