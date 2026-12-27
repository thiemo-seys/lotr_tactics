import { BOARD_HEXES } from '@lotr-tactics/sim';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HEX_RADIUS, hexToWorld } from '../src/layout.js';
import { ARENA_IDS, arenaOf, ARENAS, DEFAULT_ARENA, type ArenaId, type ArenaLook } from '../src/look.js';

const BUDGET = 48000;

const HIGH_POLY_BUDGET: Partial<Record<ArenaId, number>> = { mordor: 250000 };

const COURT = { x: 8.6, z: 9.6, height: 0.3 };
const LOW_BAND = { x: 10.6, z: 11.2, height: 1.2 };

type Point = readonly [number, number, number];

interface Accessor {
  readonly bufferView?: number;
  readonly byteOffset?: number;
  readonly componentType: number;
  readonly count: number;
  readonly type: string;
}

interface Gltf {
  readonly nodes: readonly { readonly name?: string; readonly mesh?: number; readonly children?: readonly number[]; readonly translation?: Point; readonly scale?: Point }[];
  readonly scenes: readonly { readonly nodes: readonly number[] }[];
  readonly meshes: readonly { readonly name?: string; readonly primitives: readonly { readonly attributes: Readonly<Record<string, number>>; readonly indices?: number }[] }[];
  readonly accessors: readonly Accessor[];
  readonly bufferViews: readonly { readonly byteOffset?: number; readonly byteStride?: number }[];
}

function load(id: ArenaId): { json: Gltf; bin: DataView } {
  const file = readFileSync(new URL(`../public/arenas/${id}.glb`, import.meta.url));
  const data = new DataView(file.buffer, file.byteOffset, file.byteLength);
  expect(data.getUint32(0, true)).toBe(0x46546c67);
  expect(data.getUint32(4, true)).toBe(2);
  let json: Gltf | null = null;
  let bin: DataView | null = null;
  for (let at = 12; at + 8 <= file.byteLength; ) {
    const length = data.getUint32(at, true);
    const type = data.getUint32(at + 4, true);
    const start = at + 8;
    if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(file.subarray(start, start + length))) as Gltf;
    if (type === 0x004e4942) bin = new DataView(file.buffer, file.byteOffset + start, length);
    at = start + length;
  }
  if (json === null || bin === null) throw new Error(`${id}.glb has no JSON or no binary chunk.`);
  return { json, bin };
}

function positions(gltf: { json: Gltf; bin: DataView }, index: number): [number, number, number][] {
  const accessor = gltf.json.accessors[index]!;
  expect(accessor.type).toBe('VEC3');
  expect(accessor.componentType).toBe(5126);
  const view = gltf.json.bufferViews[accessor.bufferView!]!;
  const stride = view.byteStride ?? 12;
  const start = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  const points: [number, number, number][] = [];
  for (let i = 0; i < accessor.count; i++) {
    const at = start + i * stride;
    points.push([gltf.bin.getFloat32(at, true), gltf.bin.getFloat32(at + 4, true), gltf.bin.getFloat32(at + 8, true)]);
  }
  return points;
}

interface Placed {
  readonly name: string;
  readonly triangles: number;
  readonly points: readonly Point[];
}

function placed(gltf: { json: Gltf; bin: DataView }): Placed[] {
  const { nodes, meshes, accessors, scenes } = gltf.json;
  const found: Placed[] = [];
  const visit = (index: number, above: (point: Point) => Point) => {
    const { mesh, children = [], translation: [tx, ty, tz] = [0, 0, 0], scale: [sx, sy, sz] = [1, 1, 1], ...rest } = nodes[index]!;
    expect(Object.keys(rest).filter((key) => key !== 'name'), 'only moved or scaled').toEqual([]);
    const at = ([x, y, z]: Point) => above([x * sx + tx, y * sy + ty, z * sz + tz]);
    for (const { attributes, indices } of mesh === undefined ? [] : meshes[mesh]!.primitives) {
      found.push({ name: meshes[mesh!]!.name ?? '', triangles: accessors[indices ?? attributes.POSITION!]!.count / 3, points: positions(gltf, attributes.POSITION!).map(at) });
    }
    for (const child of children) visit(child, at);
  };
  for (const root of scenes[0]!.nodes) visit(root, (point) => point);
  return found;
}

describe('the arenas', () => {
  it('start as Mordor, and take only a choice that names one', () => {
    expect(DEFAULT_ARENA).toBe('mordor');
    expect(ARENA_IDS).toEqual(['ruins', 'osgiliath', 'edoras', 'moria', 'lothlorien', 'mordor']);
    expect(arenaOf('mordor')).toBe('mordor');
    expect(arenaOf('ruins')).toBe('ruins');
    for (const saved of [null, undefined, '', 'gondolin', 'toString', '__proto__', 'mordor-fine', 'mordor-refined']) expect(arenaOf(saved)).toBe(DEFAULT_ARENA);
  });

  it('each have a name of their own', () => {
    expect(new Set(ARENA_IDS.map((id) => ARENAS[id].name)).size).toBe(ARENA_IDS.length);
  });
});

describe.each(ARENA_IDS)('the arena %s', (id) => {
  const gltf = load(id);
  const primitives = gltf.json.meshes.flatMap((mesh) => mesh.primitives);
  const painted = (ARENAS[id] as ArenaLook).painted === true;
  const all = placed(gltf);
  const ground = painted ? all.filter(({ name }) => name === 'land' || name === 'lava') : all;

  it('has a WebP landscape for the locked camera', () => {
    const data = readFileSync(new URL(`../public/key-art/${id}.webp`, import.meta.url));
    expect(data.toString('ascii', 0, 4)).toBe('RIFF');
    expect(data.toString('ascii', 8, 12)).toBe('WEBP');
    expect(data.readUInt32LE(4) + 8).toBe(data.length);
  });

  it('is within its triangle budget', () => {
    const triangles = all.reduce((sum, mesh) => sum + mesh.triangles, 0);
    expect(triangles).toBeLessThanOrEqual(HIGH_POLY_BUDGET[id] ?? BUDGET);
  });

  it.runIf(painted)('has every picture its surfaces wear, and a twin of them behind the player', () => {
    for (const skin of ['land', 'crags', 'far', 'basin']) expect(readFileSync(new URL(`../public/arena-skins/${id}-${skin}.webp`, import.meta.url)).toString('ascii', 8, 12)).toBe('WEBP');
    expect(gltf.json.meshes.map(({ name }) => name)).toEqual(expect.arrayContaining(['land', 'crags', 'thin', 'tower', 'lava', 'far']));
    expect(gltf.json.nodes.map(({ name }) => name)).toContain('behind-you');
  });

  it.skipIf(painted)('has its baked occlusion and no normals, so the client shades it flat', () => {
    for (const primitive of primitives) {
      expect(primitive.attributes.COLOR_0).toBeDefined();
      expect(primitive.attributes.NORMAL).toBeUndefined();
    }
  });

  const tallest = (within: (x: number, z: number) => boolean) => ground.flatMap(({ points }) => points).reduce((top, [x, y, z]) => (within(Math.abs(x), Math.abs(z)) ? Math.max(top, y) : top), -Infinity);
  const inCourt = (x: number, z: number) => x < COURT.x && z < COURT.z;

  it('keeps the court round the board and the bench clear', () => {
    expect(tallest(inCourt)).toBeLessThanOrEqual(COURT.height);
  });

  it('keeps the band round the court low, so the cameras see past it', () => {
    expect(tallest((x, z) => !inCourt(x, z) && x < LOW_BAND.x && z < LOW_BAND.z)).toBeLessThanOrEqual(LOW_BAND.height);
  });

  it('lies under the board: nothing under a hex reaches its top, at 0', () => {
    const centres = BOARD_HEXES.map((hex) => hexToWorld(hex));
    const underHex = (x: number, z: number) =>
      centres.some((c) => {
        const dx = Math.abs(x - c.x);
        const dz = Math.abs(z - c.z);
        return dx <= HEX_RADIUS * (Math.sqrt(3) / 2) && dz <= HEX_RADIUS - dx / Math.sqrt(3);
      });
    let highest = -Infinity;
    for (const { points } of all) {
      for (const [x, y, z] of points) if (underHex(x, z)) highest = Math.max(highest, y);
    }
    expect(highest).toBeLessThan(0);
  });
});
