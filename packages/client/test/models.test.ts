import { existsSync, readFileSync } from 'node:fs';
import {
  ABILITIES,
  ATTACKS,
  MONSTERS,
  SUMMONS,
  MELEE_TEMPLATES,
  TICKS_PER_SECOND,
  UNITS,
  toTicks,
  type AbilityDef,
  type MonsterId,
  type SummonId,
  type UnitId,
} from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { SHOT_DELAY_TICKS } from '../src/playback.js';
import { PENDING, ready } from './pending.js';

const UNIT_IDS = Object.keys(UNITS) as UnitId[];
const MODELLED = ready(UNIT_IDS, PENDING.model);
const GEARED = ready(MODELLED, PENDING.gearModel);
const BOOKED = ready(MODELLED, PENDING.bookModel);

type CreatureId = MonsterId | SummonId;
const CREATURE_IDS: readonly CreatureId[] = [...(Object.keys(MONSTERS) as MonsterId[]), ...(Object.keys(SUMMONS) as SummonId[])];

type FighterId = UnitId | CreatureId;

const MONSTERS_MUST_BE_RIGGED: readonly CreatureId[] = ready(CREATURE_IDS, PENDING.model);

function gearModel(id: UnitId): string {
  return `${id}-2`;
}

function bookModel(id: UnitId): string {
  return `${id}-3`;
}

const BONES = [
  'root',
  'hips',
  'spine',
  'head',
  'upper_arm_l',
  'forearm_l',
  'hand_l',
  'upper_arm_r',
  'forearm_r',
  'hand_r',
  'thigh_l',
  'shin_l',
  'foot_l',
  'thigh_r',
  'shin_r',
  'foot_r',
];

const BONE_NAME = /^[a-z][a-z0-9]*(_[a-z0-9]+)*$/;

const CLIPS = {
  idle: { min: 1.5, max: 4, loops: true },
  move: { min: 0.4, max: 1, loops: true },
  attack: { min: 0.4, max: 0.9, loops: false },
  cast: { min: 0.55, max: 1, loops: false },
  stun: { min: 0.5, max: 1.5, loops: true },
  death: { min: 0.3, max: 0.5, loops: false },
  victory: { min: 0.5, max: 3, loops: false },
  moment: { min: 1, max: 2.5, loops: false },
} as const;
type Clip = keyof typeof CLIPS;

function isUnit(id: FighterId): id is UnitId {
  return Object.hasOwn(UNITS, id);
}

function isMonster(id: FighterId): id is MonsterId {
  return Object.hasOwn(MONSTERS, id);
}

function isRider(id: FighterId): boolean {
  return isUnit(id) && UNITS[id].classes.includes('rider');
}

function isLargeUnit(id: FighterId): boolean {
  if (isUnit(id)) return UNITS[id].large === true;
  return isMonster(id) && MONSTERS[id].large === true;
}

type RigKind = 'figure' | 'beast' | 'watcher' | 'spider';

function rigKind(id: FighterId): RigKind {
  if (id === 'warg' || id === 'mumak') return 'beast';
  if (id === 'watcher') return 'watcher';
  if (id === 'shelob') return 'spider';
  return 'figure';
}

const SPIDER_BONES = [
  'body',
  'fang_l',
  'fang_r',
  'abdomen',
  'sting',
  ...[1, 2, 3, 4].flatMap((leg) => [1, 2, 3].flatMap((part) => ['l', 'r'].map((side) => `leg_${leg}_${part}_${side}`))),
];

function abilityOf(id: FighterId): AbilityDef | undefined {
  if (isUnit(id)) return UNITS[id].ability;
  if (isMonster(id)) return MONSTERS[id].ability;
  return undefined;
}

function firesShots(id: FighterId): boolean {
  if (isUnit(id)) return !MELEE_TEMPLATES.has(UNITS[id].template);
  if (isMonster(id)) return MONSTERS[id].stats.range >= 2;
  return false;
}

function boneBudget(id: FighterId): number {
  if (isRider(id)) return 40;
  if (isLargeUnit(id)) return 32;
  return 24;
}

function maxBytes(id: FighterId): number {
  return isRider(id) || isLargeUnit(id) ? 600_000 : 330_000;
}

function gearMaxBytes(id: UnitId): number {
  return (maxBytes(id) * 9) / 8;
}

function bookMaxBytes(id: UnitId): number {
  return (maxBytes(id) * 5) / 4;
}

interface GltfNode {
  readonly name?: string;
  readonly extras?: { readonly reach?: unknown; readonly strike?: unknown; readonly hits?: unknown; readonly muzzle?: unknown };
  readonly children?: readonly number[];
  readonly mesh?: number;
  readonly skin?: number;
  readonly translation?: readonly number[];
  readonly rotation?: readonly number[];
  readonly scale?: readonly number[];
  readonly matrix?: readonly number[];
}

interface GltfPrimitive {
  readonly attributes: Readonly<Record<string, number>>;
  readonly material?: number;
}

interface GltfAnimation {
  readonly name?: string;
  readonly channels: readonly { readonly sampler: number; readonly target: { readonly node?: number; readonly path: string } }[];
  readonly samplers: readonly { readonly input: number; readonly output: number; readonly interpolation?: string }[];
}

interface GltfAccessor {
  readonly bufferView?: number;
  readonly byteOffset?: number;
  readonly componentType: number;
  readonly normalized?: boolean;
  readonly count: number;
  readonly type: string;
  readonly sparse?: unknown;
}

interface Gltf {
  readonly nodes?: readonly GltfNode[];
  readonly meshes?: readonly { readonly primitives: readonly GltfPrimitive[] }[];
  readonly materials?: readonly { readonly name?: string }[];
  readonly skins?: readonly { readonly joints: readonly number[] }[];
  readonly animations?: readonly GltfAnimation[];
  readonly accessors?: readonly GltfAccessor[];
  readonly bufferViews?: readonly { readonly buffer: number; readonly byteOffset?: number; readonly byteStride?: number }[];
}

interface Glb {
  readonly id: string;
  readonly bytes: number;
  readonly json: Gltf;
  readonly bin: DataView | null;
}

const MODELS = new URL('../public/models/', import.meta.url);

function modelFile(id: string): URL {
  return new URL(`${id}.glb`, MODELS);
}

const read = new Map<string, Glb>();

function glb(id: string): Glb {
  const cached = read.get(id);
  if (cached) return cached;
  const file = readFileSync(modelFile(id));
  const data = new DataView(file.buffer, file.byteOffset, file.byteLength);
  if (data.getUint32(0, true) !== 0x46546c67) throw new Error(`${id}.glb isn't glTF binary.`);
  if (data.getUint32(4, true) !== 2) throw new Error(`${id}.glb isn't glTF 2.`);
  if (data.getUint32(8, true) !== file.byteLength) throw new Error(`${id}.glb's header gives the wrong length.`);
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
  if (json === null) throw new Error(`${id}.glb has no JSON chunk.`);
  const model = { id, bytes: file.byteLength, json, bin };
  read.set(id, model);
  return model;
}

function isRigged(id: string): boolean {
  try {
    return (glb(id).json.skins?.length ?? 0) > 0;
  } catch {
    return false;
  }
}

const COMPONENT_BYTES: Readonly<Record<number, number>> = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const COMPONENTS: Readonly<Record<string, number>> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };

function component(bin: DataView, at: number, type: number, normalized: boolean): number {
  switch (type) {
    case 5126:
      return bin.getFloat32(at, true);
    case 5125:
      return bin.getUint32(at, true);
    case 5123:
      return normalized ? bin.getUint16(at, true) / 65535 : bin.getUint16(at, true);
    case 5121:
      return normalized ? bin.getUint8(at) / 255 : bin.getUint8(at);
    case 5122:
      return normalized ? Math.max(bin.getInt16(at, true) / 32767, -1) : bin.getInt16(at, true);
    case 5120:
      return normalized ? Math.max(bin.getInt8(at) / 127, -1) : bin.getInt8(at);
    default:
      throw new Error(`Unknown component type ${type}.`);
  }
}

function values(model: Glb, index: number): number[][] {
  const accessor = model.json.accessors?.[index];
  if (!accessor || accessor.bufferView === undefined || accessor.sparse !== undefined) throw new Error(`${model.id}: can't read accessor ${index}.`);
  const view = model.json.bufferViews?.[accessor.bufferView];
  if (!view || view.buffer !== 0 || !model.bin) throw new Error(`${model.id}: accessor ${index} isn't in the binary chunk.`);
  const size = COMPONENTS[accessor.type]!;
  const bytes = COMPONENT_BYTES[accessor.componentType]!;
  const stride = view.byteStride ?? size * bytes;
  const start = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  const rows: number[][] = [];
  for (let i = 0; i < accessor.count; i++) {
    const row: number[] = [];
    for (let c = 0; c < size; c++) row.push(component(model.bin, start + i * stride + c * bytes, accessor.componentType, accessor.normalized ?? false));
    rows.push(row);
  }
  return rows;
}

function skinOf(model: Glb): { readonly joints: readonly number[] } {
  const skin = model.json.skins?.[0];
  if (!skin) throw new Error(`${model.id} has no rig.`);
  return skin;
}

function nameOf(model: Glb, node: number): string {
  return model.json.nodes?.[node]?.name ?? `node ${node}`;
}

function boneNames(model: Glb): string[] {
  return skinOf(model).joints.map((joint) => nameOf(model, joint));
}

function parentsOf(model: Glb): Map<number, number> {
  const parents = new Map<number, number>();
  (model.json.nodes ?? []).forEach((node, index) => {
    for (const child of node.children ?? []) parents.set(child, index);
  });
  return parents;
}

function scenePosition(model: Glb, node: number): number[] {
  const parents = parentsOf(model);
  let point = [0, 0, 0];
  for (let at: number | undefined = node; at !== undefined; at = parents.get(at)) {
    point = transform(model.json.nodes?.[at] ?? {}, point);
  }
  return point;
}

function transform(node: GltfNode, [x, y, z]: number[]): number[] {
  if (node.matrix) {
    const m = node.matrix;
    return [0, 1, 2].map((r) => m[r]! * x! + m[4 + r]! * y! + m[8 + r]! * z! + m[12 + r]!);
  }
  const [sx, sy, sz] = node.scale ?? [1, 1, 1];
  const [qx, qy, qz, qw] = node.rotation ?? [0, 0, 0, 1];
  const [tx, ty, tz] = node.translation ?? [0, 0, 0];
  const v = [x! * sx!, y! * sy!, z! * sz!];
  const c = cross([qx!, qy!, qz!], v);
  const cc = cross([qx!, qy!, qz!], c);
  return [v[0]! + 2 * qw! * c[0]! + 2 * cc[0]! + tx!, v[1]! + 2 * qw! * c[1]! + 2 * cc[1]! + ty!, v[2]! + 2 * qw! * c[2]! + 2 * cc[2]! + tz!];
}

function cross(a: number[], b: number[]): number[] {
  return [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];
}

function keyTimes(model: Glb, animation: GltfAnimation): number[] {
  return animation.samplers.flatMap((sampler) => values(model, sampler.input).map((row) => row[0]!));
}

function armatureOf(model: Glb): GltfNode {
  const root = skinOf(model).joints[boneNames(model).indexOf('root')];
  const armature = root === undefined ? undefined : parentsOf(model).get(root);
  const node = armature === undefined ? undefined : model.json.nodes?.[armature];
  if (!node) throw new Error(`${model.id} has no armature above root.`);
  return node;
}

function timingOf(id: FighterId): { strike: number; hits: number[] } {
  const strike = !firesShots(id) ? toTicks(ATTACKS.meleeHitSeconds) : SHOT_DELAY_TICKS;
  const ability = abilityOf(id);
  if (ability === undefined) return { strike, hits: [] };
  const release = toTicks(ability.windupSeconds);
  const counts = [...JSON.stringify(ability.steps).matchAll(/"hits":(\d+)/g)].map((match) => Number(match[1]));
  const hits = Math.max(1, ...counts);
  const gap = toTicks(ABILITIES.multiHitSeconds);
  return { strike, hits: Array.from({ length: hits }, (_, k) => release + k * gap) };
}

function clipsOfFighter(id: FighterId): Clip[] {
  return FIGHT_CLIPS.filter((clip) => clip !== 'cast' || abilityOf(id) !== undefined);
}

function clipOf(model: Glb, name: Clip): GltfAnimation {
  const animation = model.json.animations?.find((a) => a.name === name);
  if (!animation) throw new Error(`${model.id} has no ${name} clip.`);
  return animation;
}

const CLIP_NAMES = Object.keys(CLIPS) as Clip[];
const FIGHT_CLIPS = CLIP_NAMES.filter((clip) => clip !== 'moment');

function expectOneMeshWithTeam(id: string): void {
  expect(existsSync(modelFile(id)), `public/models/${id}.glb`).toBe(true);
  const { json } = glb(id);
  expect(json.meshes ?? []).toHaveLength(1);
  const team = (json.materials ?? []).findIndex((material) => material.name === 'team');
  expect(team, 'a material named team').toBeGreaterThanOrEqual(0);
  expect(json.meshes?.[0]?.primitives.some((primitive) => primitive.material === team), 'the team material on part of the mesh').toBe(true);
}

describe('unit models', () => {
  it.each(MODELLED)('%s has a .glb of one mesh with a team material on it', (id) => {
    expectOneMeshWithTeam(id);
  });

  it.each(MODELLED)('%s is rigged', (id) => {
    expect(isRigged(id), `${id} has a rig`).toBe(true);
  });

  it('are still out of step with their template, those test/pending.ts lists as so', () => {
    for (const id of Object.keys(PENDING.modelTiming) as UnitId[]) {
      const { strike } = timingOf(id);
      const out = [id, gearModel(id)].some((name) => armatureOf(glb(name)).extras?.strike !== strike);
      expect(out, `${id}'s models fit its template now: take it off PENDING.modelTiming`).toBe(true);
    }
  });
});

const MOUNT_BONES = [
  'mount_body',
  'mount_neck',
  'mount_head',
  'mount_tail',
  ...['fore', 'hind'].flatMap((leg) => ['upper', 'lower', 'foot'].flatMap((part) => ['l', 'r'].map((side) => `mount_${leg}_${part}_${side}`))),
];

function checkRigged(name: string, id: FighterId, limit: number, what: string, clips = clipsOfFighter(id)): void {
  const kind = rigKind(id);

  it('is one skinned mesh on one armature', () => {
    const { json } = glb(name);
    expect(json.skins ?? [], 'one skin').toHaveLength(1);
    const meshes = (json.nodes ?? []).filter((node) => node.mesh !== undefined);
    expect(meshes).toHaveLength(1);
    expect(meshes[0]?.skin, 'the mesh is skinned').toBe(0);
  });

  const bones = {
    figure: 'the 16 bones',
    beast: 'a mount’s bones and none of a figure’s',
    watcher: 'root, body and tentacles',
    spider: 'root, body, fangs, abdomen, sting and eight legs',
  }[kind];
  it(`has ${bones}, any of its own named in lower case with digits and underscores, within its budget`, () => {
    const names = boneNames(glb(name));
    expect(names).toContain('root');
    if (kind === 'figure') for (const bone of BONES) expect(names).toContain(bone);
    else {
      for (const bone of BONES.filter((bone) => bone !== 'root')) expect(names, `${name} has no ${bone}`).not.toContain(bone);
    }
    if (kind === 'beast') for (const bone of MOUNT_BONES) expect(names).toContain(bone);
    if (kind === 'watcher') {
      expect(names).toContain('body');
      expect(names).toContain('tentacle_1_1');
      expect(names.filter((bone) => bone.startsWith('mount_')), 'no mount bones').toEqual([]);
    }
    if (kind === 'spider') expect([...names].sort(), 'root and a spider’s own bones, and at 3★ the prey she carries').toEqual(['root', ...SPIDER_BONES, ...(name === bookModel('shelob') ? ['prey'] : [])].sort());
    expect(new Set(names).size, 'no two bones with one name').toBe(names.length);
    for (const name of names) expect(name).toMatch(BONE_NAME);
    expect(names.length).toBeLessThanOrEqual(boneBudget(id));
  });

  it.skipIf(kind !== 'spider')('hangs a spider’s body from root, and its fangs, abdomen, sting and legs below it', () => {
    const model = glb(name);
    const parents = parentsOf(model);
    const joints = skinOf(model).joints;
    const parentOf = (bone: string) => {
      const node = joints[boneNames(model).indexOf(bone)];
      const parent = node === undefined ? undefined : parents.get(node);
      return parent === undefined ? null : nameOf(model, parent);
    };
    expect(parentOf('body')).toBe('root');
    for (const bone of ['fang_l', 'fang_r', 'abdomen']) expect(parentOf(bone), bone).toBe('body');
    expect(parentOf('sting')).toBe('abdomen');
    for (const leg of [1, 2, 3, 4]) {
      for (const side of ['l', 'r']) {
        expect(parentOf(`leg_${leg}_1_${side}`)).toBe('body');
        expect(parentOf(`leg_${leg}_2_${side}`)).toBe(`leg_${leg}_1_${side}`);
        expect(parentOf(`leg_${leg}_3_${side}`)).toBe(`leg_${leg}_2_${side}`);
      }
    }
  });

  it.skipIf(kind !== 'beast')('hangs a beast’s mount_body from root', () => {
    const model = glb(name);
    const body = skinOf(model).joints[boneNames(model).indexOf('mount_body')];
    if (body === undefined) throw new Error(`${name} has no mount_body bone.`);
    const parent = parentsOf(model).get(body);
    expect(parent === undefined ? null : nameOf(model, parent)).toBe('root');
  });

  it.skipIf(!isRider(id))('hangs a rider’s hips from its mount, whose bones are named mount_…', () => {
    const model = glb(name);
    const hips = skinOf(model).joints[boneNames(model).indexOf('hips')];
    if (hips === undefined) throw new Error(`${name} has no hips bone.`);
    const parents = parentsOf(model);
    const above: string[] = [];
    for (let at = parents.get(hips); at !== undefined; at = parents.get(at)) above.push(nameOf(model, at));
    expect(above.some((name) => name.startsWith('mount_')), `the bones above the hips: ${above.join(', ')}`).toBe(true);
  });

  it('carries its reach in its armature’s extras', () => {
    const reach = armatureOf(glb(name)).extras?.reach;
    expect(typeof reach, 'a number').toBe('number');
    expect(reach as number).toBeGreaterThan(0);
  });

  const stale = Object.hasOwn(PENDING.modelTiming, id);
  it.skipIf(stale)('strikes and casts on the ticks the sim and the viewer have them, and plays on past them', () => {
    const model = glb(name);
    const { extras } = armatureOf(model);
    const { strike, hits } = timingOf(id);
    expect(extras?.strike, 'the frame its attack strikes on').toBe(strike);
    const length = (clip: Clip) => Math.max(...keyTimes(model, clipOf(model, clip))) * TICKS_PER_SECOND;
    expect(length('attack'), 'the attack recovers after its strike').toBeGreaterThan(strike + 3);
    if (hits.length === 0) {
      expect(extras?.hits ?? [], 'a model without cast has no hits').toEqual([]);
      return;
    }
    expect(extras?.hits, 'the frames its cast strikes or looses on').toEqual(hits);
    expect(length('cast'), 'the cast follows through after its last hit').toBeGreaterThan(hits[hits.length - 1]! + 3);
  });

  it.skipIf(stale)('carries a muzzle ahead of it, above the ground and within its reach, if it attacks from range', () => {
    const { extras } = armatureOf(glb(name));
    if (!firesShots(id)) {
      expect(extras?.muzzle, 'a melee unit has no muzzle').toBeUndefined();
      return;
    }
    const muzzle = extras?.muzzle;
    expect(Array.isArray(muzzle) && muzzle.length === 3 && muzzle.every((v) => typeof v === 'number'), 'three numbers').toBe(true);
    const [x, y, z] = muzzle as [number, number, number];
    expect(z, 'ahead of the model').toBeGreaterThan(0.1);
    expect(y, 'above the ground').toBeGreaterThan(0.3);
    expect(Math.hypot(x, z), 'within its reach').toBeLessThanOrEqual((extras!.reach as number) + 1e-3);
  });

  it('has root on the ground at the origin, and every other bone below it', () => {
    const model = glb(name);
    const { joints } = skinOf(model);
    const root = joints[boneNames(model).indexOf('root')];
    if (root === undefined) throw new Error(`${name} has no root bone.`);
    const parents = parentsOf(model);
    for (const joint of joints) {
      if (joint === root) continue;
      let at = parents.get(joint);
      while (at !== undefined && at !== root) at = parents.get(at);
      expect(at, `${nameOf(model, joint)} hangs from root`).toBe(root);
    }
    for (const coordinate of scenePosition(model, root)) expect(Math.abs(coordinate)).toBeLessThan(1e-4);
  });

  it(`has exactly the ${clips.length === 6 ? 'six clips without cast, as it has no ability' : `${clips.length} clips`}, each turning its bones, with lengths in range`, () => {
    const model = glb(name);
    const animations = model.json.animations ?? [];
    expect(animations.map((animation) => animation.name).sort()).toEqual([...clips].sort());
    const bones = new Set(skinOf(model).joints);
    for (const animation of animations) {
      const { min, max } = CLIPS[animation.name as Clip];
      const length = Math.max(...keyTimes(model, animation));
      expect(length, `${animation.name}'s length`).toBeGreaterThanOrEqual(min - 1e-4);
      expect(length, `${animation.name}'s length`).toBeLessThanOrEqual(max + 1e-4);
      for (const { target } of animation.channels) {
        expect(target.node !== undefined && bones.has(target.node), `${animation.name} moves ${nameOf(model, target.node ?? -1)}, a bone`).toBe(true);
        expect(['rotation', 'translation', 'scale']).toContain(target.path);
      }
    }
  });

  it('keys its clips at 30 frames a second, one frame per tick, each starting at frame 0', () => {
    const model = glb(name);
    for (const clip of clips) {
      const times = keyTimes(model, clipOf(model, clip));
      expect(Math.abs(Math.min(...times)), `${clip} starts at frame 0`).toBeLessThan(1e-4);
      const between = times.filter((time) => Math.abs(time * 30 - Math.round(time * 30)) > 1e-3);
      expect(between, `${clip}'s keyframes between frames`).toEqual([]);
    }
  });

  it('ends each looping clip where it starts', () => {
    const model = glb(name);
    for (const clip of clips.filter((each) => CLIPS[each].loops)) {
      const animation = clipOf(model, clip);
      for (const { sampler: index, target } of animation.channels) {
        const sampler = animation.samplers[index]!;
        const keys = values(model, sampler.input).length;
        const outputs = values(model, sampler.output);
        const value = (key: number) => outputs[sampler.interpolation === 'CUBICSPLINE' ? 3 * key + 1 : key]!;
        const [first, last] = [value(0), value(keys - 1)];
        const what = `${animation.name}: ${nameOf(model, target.node ?? -1)}'s ${target.path} ends where it starts`;
        if (target.path === 'rotation') {
          expect(1 - Math.abs(first.reduce((sum, v, i) => sum + v * last[i]!, 0)), what).toBeLessThan(1e-6);
        } else {
          expect(Math.max(...first.map((v, i) => Math.abs(v - last[i]!))), what).toBeLessThan(1e-4);
        }
      }
    }
  });

  it('puts every vertex on exactly one bone, with weight 1', () => {
    const model = glb(name);
    const bones = skinOf(model).joints.length;
    for (const primitive of model.json.meshes?.[0]?.primitives ?? []) {
      const sets = Object.keys(primitive.attributes).filter((name) => name.startsWith('WEIGHTS_'));
      expect(sets, 'weights').toContain('WEIGHTS_0');
      expect(Object.keys(primitive.attributes), 'joints').toContain('JOINTS_0');
      const weights = sets.map((set) => values(model, primitive.attributes[set]!));
      const joints = sets.map((set) => values(model, primitive.attributes[set.replace('WEIGHTS_', 'JOINTS_')]!));
      const vertices = model.json.accessors?.[primitive.attributes.POSITION!]?.count ?? 0;
      const wrong: string[] = [];
      for (let v = 0; v < vertices; v++) {
        const on: [number, number][] = [];
        for (let s = 0; s < sets.length; s++) {
          const row = weights[s]![v]!;
          for (let c = 0; c < row.length; c++) if (row[c] !== 0) on.push([joints[s]![v]![c]!, row[c]!]);
        }
        const one = on.length === 1 && Math.abs(on[0]![1] - 1) < 1e-6 && on[0]![0] < bones;
        if (!one) wrong.push(`vertex ${v}: ${JSON.stringify(on)}`);
      }
      expect(wrong.slice(0, 5), `${wrong.length} vertices not on exactly one bone with weight 1`).toEqual([]);
    }
  });

  it(`stays under ${limit.toLocaleString('en')} bytes, as ${what}`, () => {
    expect(glb(name).bytes).toBeLessThan(limit);
  });
}

function kindOf(id: FighterId): string {
  const who = isUnit(id) ? 'unit' : isMonster(id) ? 'monster' : 'summon';
  return isRider(id) ? 'Rider' : isLargeUnit(id) ? `Large ${who}` : rigKind(id) === 'figure' ? `${who} on foot` : who;
}

describe.each(MODELLED)('%s, rigged', (id) => {
  checkRigged(id, id, maxBytes(id), `a ${kindOf(id)}`);
});

describe('gear models', () => {
  it.each(GEARED)('%s’s is rigged', (id) => {
    expect(isRigged(gearModel(id)), `${gearModel(id)} has a rig`).toBe(true);
  });
});

describe.each(GEARED)('%s’s gear model, rigged', (id) => {
  const name = gearModel(id);
  checkRigged(name, id, gearMaxBytes(id), `the gear model of a ${kindOf(id)}`);

  it('has its unit model’s bones, each hanging from the same one, and its clips, each as long', () => {
    const [one, two] = [glb(id), glb(name)];
    expect(boneTree(two)).toEqual(boneTree(one));
    for (const clip of FIGHT_CLIPS) expect(clipLength(two, clip), `${clip}'s length`).toBeCloseTo(clipLength(one, clip), 4);
  });
});

function boneTree(model: Glb): Record<string, string> {
  const parents = parentsOf(model);
  return Object.fromEntries(skinOf(model).joints.map((joint) => [nameOf(model, joint), nameOf(model, parents.get(joint) ?? -1)]));
}

function clipLength(model: Glb, clip: Clip): number {
  return Math.max(...keyTimes(model, clipOf(model, clip)));
}

function motionOf(model: Glb, clip: Clip, bones: ReadonlySet<string>): string {
  const { channels, samplers } = clipOf(model, clip);
  const tracks = channels.filter(({ target }) => bones.has(nameOf(model, target.node ?? -1))).map(({ sampler, target }) => {
    const rows = values(model, samplers[sampler]!.output).map((row) => row.map((value) => Math.abs(value).toFixed(2)));
    return `${nameOf(model, target.node ?? -1)} ${target.path} ${rows.join(' ')}`;
  });
  return tracks.sort().join('\n');
}

describe.each(BOOKED)('%s’s book model, rigged (viewer-spec.md section 4, Star levels)', (id) => {
  const name = bookModel(id);

  it('is a .glb of one mesh with a team material on it', () => {
    expectOneMeshWithTeam(name);
  });

  checkRigged(name, id, bookMaxBytes(id), `the book model of a ${kindOf(id)}`, [...clipsOfFighter(id), 'moment']);

  it('has its unit model’s bones, each hanging from the same one, and any of its outfit’s own', () => {
    expect(boneTree(glb(name))).toMatchObject(boneTree(glb(id)));
  });

  it('has an idle and a victory of its own on the bones it shares with its unit model', () => {
    const shared = new Set(Object.keys(boneTree(glb(id))));
    for (const clip of ['idle', 'victory'] as const) expect(motionOf(glb(name), clip, shared) === motionOf(glb(id), clip, shared), `${clip} is the 1★ model's`).toBe(false);
  });
});

const CREATURES_WITH_MODELS = CREATURE_IDS.filter((id) => existsSync(modelFile(id)));

describe('monster and summon models', () => {
  it('include every one that has landed (MONSTERS_MUST_BE_RIGGED)', () => {
    for (const id of MONSTERS_MUST_BE_RIGGED) expect(existsSync(modelFile(id)), `public/models/${id}.glb`).toBe(true);
  });

  it('are 1★ only', () => {
    for (const id of CREATURE_IDS) {
      for (const star of [2, 3]) expect(existsSync(modelFile(`${id}-${star}`)), `public/models/${id}-${star}.glb`).toBe(false);
    }
  });
});

for (const id of CREATURES_WITH_MODELS) {
  describe(`${id}, rigged`, () => {
    it('is a .glb of one mesh with a team material on it', () => {
      expectOneMeshWithTeam(id);
    });

    it('is rigged', () => {
      expect(isRigged(id), `${id} has a rig`).toBe(true);
    });

    checkRigged(id, id, maxBytes(id), `a ${kindOf(id)}`);
  });
}

describe('what the checks expect of monsters and summons', () => {
  it('six clips without cast for those with no ability, and seven for those with one', () => {
    for (const id of ['goblin', 'goblin-archer', 'warg', 'orc-grunt', 'eye-nazgul'] as const) {
      expect(clipsOfFighter(id), id).toEqual(['idle', 'move', 'attack', 'stun', 'death', 'victory']);
      expect(timingOf(id).hits, id).toEqual([]);
    }
    for (const id of ['cave-troll', 'watcher', 'mumak', 'balrog', 'gimli'] as const) expect(clipsOfFighter(id), id).toEqual(FIGHT_CLIPS);
  });

  it('a muzzle for those that attack from range, the goblin archer, the Watcher and the Balrog, and none for summons', () => {
    expect(CREATURE_IDS.filter((id) => firesShots(id)).sort()).toEqual(['balrog', 'goblin-archer', 'watcher']);
  });

  it('600,000 bytes for the Large monsters, and 330,000 for the rest', () => {
    for (const id of ['cave-troll', 'watcher', 'mumak', 'balrog'] as const) expect(maxBytes(id), id).toBe(600_000);
    for (const id of ['goblin', 'goblin-archer', 'warg', 'orc-grunt', 'eye-nazgul'] as const) expect(maxBytes(id), id).toBe(330_000);
  });

  it('a beast’s bones for the warg and the Mûmak, the Watcher’s own, and a figure’s for the rest', () => {
    expect(CREATURE_IDS.map((id) => [id, rigKind(id)])).toEqual([
      ['goblin', 'figure'],
      ['goblin-archer', 'figure'],
      ['warg', 'beast'],
      ['cave-troll', 'figure'],
      ['watcher', 'watcher'],
      ['mumak', 'beast'],
      ['balrog', 'figure'],
      ['orc-grunt', 'figure'],
      ['eye-nazgul', 'figure'],
    ]);
    expect(MOUNT_BONES).toHaveLength(16);
  });

  it('a spider’s bones for Shelob: 30 with root, within a Large unit’s 32', () => {
    expect(UNIT_IDS.filter((id) => rigKind(id) === 'spider')).toEqual(['shelob']);
    expect(SPIDER_BONES.length + 1).toBe(30);
  });
});

describe('the size limit', () => {
  it('is 600,000 bytes for Riders and Large units, and 330,000 for the rest (section 4, Limits)', () => {
    for (const id of ['eomer', 'theoden', 'gamling', 'khamul', 'witch-king', 'sharku', 'treebeard', 'sauron', 'olog-hai', 'shelob'] as const) {
      expect(maxBytes(id), id).toBe(600_000);
    }
    for (const id of ['gimli', 'frodo', 'eowyn', 'hama', 'ringwraith', 'gandalf', 'grima', 'shagrat', 'mouth-of-sauron', 'aragorn'] as const) {
      expect(maxBytes(id), id).toBe(330_000);
    }
  });

  it('is 675,000 bytes for the gear models of Riders and Large units, and 371,250 for the rest (section 4, Limits)', () => {
    for (const id of ['eomer', 'sharku', 'treebeard', 'sauron', 'olog-hai'] as const) expect(gearMaxBytes(id), id).toBe((600_000 * 9) / 8);
    for (const id of ['gimli', 'eowyn', 'ringwraith', 'grima', 'shagrat', 'mouth-of-sauron', 'aragorn'] as const) expect(gearMaxBytes(id), id).toBe((330_000 * 9) / 8);
  });
});
