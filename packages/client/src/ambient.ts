// An arena's ambience (docs/viewer-spec.md section 3, Ambience): what moves in it, built once for
// its loaded scenery from its look in ambient-looks.ts. It reads where the arena's fire and cracks
// are from its materials' names, spreads the embers, steam, firelight and shimmer over them, and
// keeps everything off the board and bench. Scenery only: it never changes a fight.

import * as THREE from 'three';
import { boardArea, firelightClearance, fromBoard, seeded, type AmbientLook } from './ambient-looks.js';
import { ash, embers, sharedUniforms, smoke, type Shared } from './ambient-layers.js';
import { breathe, HeatMask } from './ambient-lava.js';
import type { ArenaLook } from './look.js';

/** How close to the board and bench an ember, a puff of steam or a shimmer may start. */
const CLEAR_OF_BOARD = 2;
/** How many points are sampled on the fire, and on the cracks, to spread things over. */
const SAMPLES = { fire: 2000, cracks: 400 };
/** How far apart the shimmer's sheets stand, and the most of them. */
const SHEETS = { apart: 4, most: 40 };
/** How far apart the firelight's points are. */
const FIRELIGHT_APART = 7;
/** How many cells across the smoke's heat map has. */
const HEAT_CELLS = 64;
/** How far from the fire smoke is still lit by it. */
const HEAT_REACH = 7;

export class Ambience {
  /** The embers, ash and smoke, to add to the scene. */
  readonly group = new THREE.Group();
  /** The shimmer over the fire, for post.ts, or null if the arena has none. */
  readonly heat: HeatMask | null;
  private readonly shared: Shared = sharedUniforms();
  private readonly flicker: (seconds: number) => void;

  constructor(arena: THREE.Object3D, look: AmbientLook, { atmosphere }: ArenaLook) {
    const random = seeded(7);
    const area = boardArea();
    const shared = this.shared;
    shared.uBoard.value.set(...area);
    shared.uWind.value.set(...look.wind);
    shared.uFogNear.value = atmosphere.fogNear;
    shared.uFogFar.value = atmosphere.fogFar;

    const parts = read(arena, look, random, (x, z) => fromBoard(area, x, z) < CLEAR_OF_BOARD);
    const lift = (points: readonly THREE.Vector3[], by: number) => points.map((p) => p.clone().setY(p.y + by));
    const lights = spread(
      parts.fire.filter((p) => fromBoard(area, p.x, p.z) > firelightClearance(look.lava)),
      FIRELIGHT_APART,
      look.lava.firelightPoints,
    );
    this.flicker = breathe(arena, look.glowing, look.lava, shared, lift(lights, 1.25));
    this.heat = look.lava.shimmer > 0 ? new HeatMask(look.lava.shimmer, shared, parts.fireMeshes, lift(spread(parts.fire, SHEETS.apart, SHEETS.most), -0.1)) : null;

    const [x0, x1] = look.area.x;
    const [z0, z1] = look.area.z;
    const room = new THREE.Vector4(x0, z0, x1 - x0, z1 - z0);
    this.group.add(
      embers(shared, look.embers, parts.fire, parts.cracks, random),
      ash(shared, look.ash, random),
      smoke(shared, look.smoke, room, lift(parts.fire.slice(0, look.smoke.count), 0.25), heatMap(parts.fire, room), random),
    );
    this.group.name = 'ambience';
  }

  /** Switches the fire's breathing and firelight on, or off, leaving the arena's glow as it was built. */
  set on(on: boolean) {
    this.shared.uOn.value = on ? 1 : 0;
  }

  /**
   * Moves everything to `seconds` of the ambience's own time, seen from `camera` on a canvas
   * `height` device pixels tall.
   */
  update(seconds: number, camera: THREE.PerspectiveCamera, height: number): void {
    this.shared.uTime.value = seconds;
    this.flicker(seconds);
    this.shared.uCam.value.copy(camera.position);
    this.shared.uScale.value = (height * camera.projectionMatrix.elements[5]!) / 2;
  }
}

/** Each loaded arena's ambience, built once. */
const built = new WeakMap<THREE.Object3D, Ambience | null>();

/** The ambience for a loaded arena with its look, built the first time it is asked for; null for an arena that is still. */
export function ambienceFor(arena: THREE.Object3D, look: AmbientLook | null, arenaLook: ArenaLook): Ambience | null {
  if (!built.has(arena)) built.set(arena, look === null ? null : new Ambience(arena, look, arenaLook));
  return built.get(arena)!;
}

interface Parts {
  /** Points on the fire, spread by area, in a random order. */
  readonly fire: THREE.Vector3[];
  readonly cracks: THREE.Vector3[];
  /** The meshes of the fire's surfaces. */
  readonly fireMeshes: THREE.Mesh[];
}

/** Reads the fire and the cracks from the arena's meshes, by their materials' names, within the look's area and not `near` the board. */
function read(arena: THREE.Object3D, look: AmbientLook, random: () => number, near: (x: number, z: number) => boolean): Parts {
  const fire: THREE.Triangle[] = [];
  const cracks: THREE.Triangle[] = [];
  const fireMeshes: THREE.Mesh[] = [];
  const [x0, x1] = look.area.x;
  const [z0, z1] = look.area.z;
  arena.updateMatrixWorld(true);
  arena.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const name = (object.material as THREE.Material).name;
    const into = look.fire.includes(name) ? fire : look.cracks.includes(name) ? cracks : null;
    if (into === null) return;
    if (into === fire) fireMeshes.push(object);
    const geometry = object.geometry as THREE.BufferGeometry;
    const position = geometry.getAttribute('position');
    const index = geometry.index;
    const count = index === null ? position.count : index.count;
    for (let i = 0; i < count; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(position, index === null ? i + k : index.getX(i + k)).applyMatrix4(object.matrixWorld)) as [THREE.Vector3, THREE.Vector3, THREE.Vector3];
      // Only what the camera can see: the fire round Mount Doom's crater, far off and high, is out.
      if (a.x >= x0 && a.x <= x1 && a.z >= z0 && a.z <= z1) into.push(new THREE.Triangle(a, b, c));
    }
  });
  return { fire: sample(fire, SAMPLES.fire, random, near), cracks: sample(cracks, SAMPLES.cracks, random, near), fireMeshes };
}

/** `count` points on `triangles`, as likely anywhere on them by area, none `near` the board, in a random order. */
function sample(triangles: readonly THREE.Triangle[], count: number, random: () => number, near: (x: number, z: number) => boolean): THREE.Vector3[] {
  if (triangles.length === 0) return [];
  const sums: number[] = [];
  let total = 0;
  for (const t of triangles) sums.push((total += t.getArea()));
  const out: THREE.Vector3[] = [];
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  for (let tries = 0; out.length < count && tries < count * 20; tries++) {
    const r = random() * total;
    let low = 0;
    let high = sums.length - 1;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (sums[mid]! < r) low = mid + 1;
      else high = mid;
    }
    const t = triangles[low]!;
    let u = random();
    let v = random();
    if (u + v > 1) [u, v] = [1 - u, 1 - v];
    const p = t.a.clone().addScaledVector(ab.subVectors(t.b, t.a), u).addScaledVector(ac.subVectors(t.c, t.a), v);
    if (!near(p.x, p.z)) out.push(p);
  }
  return out;
}

/** Points from `points`, in order, each at least `apart` from those taken before it, at most `count`. */
function spread(points: readonly THREE.Vector3[], apart: number, count: number): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  for (const p of points) {
    if (out.length >= count) break;
    if (out.every((q) => q.distanceToSquared(p) > apart * apart)) out.push(p);
  }
  return out;
}

/** How close to the fire each cell of `room` is, 1 on it to 0 at HEAT_REACH, for lighting smoke from below. */
function heatMap(fire: readonly THREE.Vector3[], room: THREE.Vector4): THREE.DataTexture {
  const data = new Uint8Array(HEAT_CELLS * HEAT_CELLS);
  const some = fire.filter((_, i) => i % 4 === 0);
  for (let row = 0; row < HEAT_CELLS; row++) {
    for (let col = 0; col < HEAT_CELLS; col++) {
      const x = room.x + ((col + 0.5) / HEAT_CELLS) * room.z;
      const z = room.y + ((row + 0.5) / HEAT_CELLS) * room.w;
      let nearest = Infinity;
      for (const p of some) nearest = Math.min(nearest, (p.x - x) ** 2 + (p.z - z) ** 2);
      data[row * HEAT_CELLS + col] = Math.round(255 * Math.max(0, 1 - Math.sqrt(nearest) / HEAT_REACH));
    }
  }
  const texture = new THREE.DataTexture(data, HEAT_CELLS, HEAT_CELLS, THREE.RedFormat, THREE.UnsignedByteType);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
