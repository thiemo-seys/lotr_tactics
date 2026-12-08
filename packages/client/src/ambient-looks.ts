// What moves in each arena (docs/viewer-spec.md section 3, Ambience): embers off its fire, falling
// ash, its fire's glow breathing with heat shimmer and firelight over it, and smoke, each worked out
// on the GPU from the time alone (ambient.ts). Scenery only: it never changes a fight. An arena
// without an entry is still. No Three.js and no DOM, so it can be tested.
//
// Chosen for Mordor in art/motes-study/. All numbers are placeholders; sizes and distances are in
// world units, where a hex is 1 across its flats.

import { BOARD_HEXES, PLAYER } from '@lotr-tactics/sim';
import { HEX_RADIUS, benchToWorld, hexToWorld } from './layout.js';
import type { ArenaId } from './look.js';

/** Sparks rising off the arena's fire and cracks, cooling from yellow to red as they go. */
export interface EmbersLook {
  readonly count: number;
  /** How fast they rise at first, per second. */
  readonly rise: number;
  /** How long one lasts, in seconds, on average. */
  readonly life: number;
  readonly size: number;
  /** Their brightness, added to the scene, in whole percent. */
  readonly bright: number;
  /** One in this many rises from a crack rather than the fire, lower and shorter. */
  readonly crackShare: number;
}

/** Flakes falling through the scene, turning as they fall, a few lit by the fire. */
export interface AshLook {
  readonly count: number;
  /** How fast they fall, per second. */
  readonly fall: number;
  readonly size: number;
  /** How opaque, in whole percent. */
  readonly opacity: number;
  /** How much of the ash seen over the board and bench is kept, in whole percent. */
  readonly overBoard: number;
}

/** The arena's fire breathing: its glow swelling and flowing, shimmer over it, firelight round it. */
export interface LavaLook {
  /** How much the glow swells and fades, in whole percent of it. */
  readonly glow: number;
  /** How far the heat shimmer pushes pixels, in CSS pixels. */
  readonly shimmer: number;
  /** How far the firelight reaches from each of its points. */
  readonly firelightReach: number;
  /** The firelight's strength, in whole percent. */
  readonly firelight: number;
  /** How many points the firelight comes from, along the fire. */
  readonly firelightPoints: number;
}

/** Banks of smoke drifting beyond the board, lit from below over the fire, and steam off the fire. */
export interface SmokeLook {
  /** How many puffs, half of them banks and half steam. */
  readonly count: number;
  readonly size: number;
  /** How opaque, in whole percent. */
  readonly opacity: number;
}

export interface AmbientLook {
  /** Where the wind blows the embers, ash and smoke, along the ground, as x and z, per second. */
  readonly wind: readonly [number, number];
  /**
   * The arena's materials, by name, that glow and breathe, each with how strongly: 100 swells by
   * `lava.glow`. The fire's own surfaces, which the embers, steam and shimmer come from, are `fire`.
   */
  readonly glowing: Readonly<Record<string, number>>;
  readonly fire: readonly string[];
  /** The cracks a few sparks come from. */
  readonly cracks: readonly string[];
  /** The part of the ground the embers, steam and firelight come from: x and z from and to. */
  readonly area: { readonly x: readonly [number, number]; readonly z: readonly [number, number] };
  readonly embers: EmbersLook;
  readonly ash: AshLook;
  readonly lava: LavaLook;
  readonly smoke: SmokeLook;
}

/** Ash blows from Mount Doom, off to the far left (art/arenas/mordor.py, WIND), at 0.45 a second. */
const MORDOR_WIND: readonly [number, number] = [0.36, 0.27];

/** Each arena's ambience; one without any is still. */
export const AMBIENCE: Partial<Record<ArenaId, AmbientLook>> = {
  mordor: {
    wind: MORDOR_WIND,
    glowing: { lava: 100, lavahot: 110, crustwarm: 70, ember: 60, crack: 50, crackwall: 40 },
    fire: ['lava', 'lavahot'],
    cracks: ['crack'],
    area: { x: [-34, 34], z: [-34, 26] },
    embers: { count: 600, rise: 1.1, life: 4.5, size: 0.13, bright: 500, crackShare: 6 },
    ash: { count: 2000, fall: 0.55, size: 0.088, opacity: 95, overBoard: 10 },
    lava: { glow: 60, shimmer: 1, firelightReach: 8.5, firelight: 100, firelightPoints: 6 },
    smoke: { count: 75, size: 5.5, opacity: 70 },
  },
};

/** An arena's ambience, or null if nothing moves in it. */
export function ambienceOf(id: ArenaId): AmbientLook | null {
  return AMBIENCE[id] ?? null;
}

/** The ground the board and the bench cover, as min x, min z, max x, max z, which the ambience keeps clear. */
export function boardArea(): readonly [number, number, number, number] {
  let [minX, minZ, maxX, maxZ] = [Infinity, Infinity, -Infinity, -Infinity];
  const grow = (x: number, z: number, r: number) => {
    minX = Math.min(minX, x - r);
    maxX = Math.max(maxX, x + r);
    minZ = Math.min(minZ, z - r);
    maxZ = Math.max(maxZ, z + r);
  };
  for (const hex of BOARD_HEXES) {
    const { x, z } = hexToWorld(hex);
    grow(x, z, HEX_RADIUS);
  }
  for (let slot = 0; slot < PLAYER.benchSize; slot++) {
    const { x, z } = benchToWorld(slot);
    grow(x, z, BENCH_HALF);
  }
  return [minX, minZ, maxX, maxZ];
}

/** How far a bench tile's corners reach from its centre (look.ts has the same for framing). */
const BENCH_HALF = 0.7;

/** How far a point on the ground is from the board and bench, 0 on them. */
export function fromBoard(area: readonly [number, number, number, number], x: number, z: number): number {
  const [minX, minZ, maxX, maxZ] = area;
  return Math.hypot(Math.max(minX - x, 0, x - maxX), Math.max(minZ - z, 0, z - maxZ));
}

/**
 * How far from the board a point the firelight comes from must be, so its light stops short of
 * the board and the units on it.
 */
export function firelightClearance(look: LavaLook): number {
  return look.firelightReach + 0.5;
}

/** How far apart the firelight's points are. */
const FIRELIGHT_APART = 7;

/** A point in the scene. */
export interface Point {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** Points from `points`, in order, each further than `apart` from those taken before it, at most `count`. */
export function spread<P extends Point>(points: readonly P[], apart: number, count: number): P[] {
  const out: P[] = [];
  for (const p of points) {
    if (out.length >= count) break;
    if (out.every((q) => (q.x - p.x) ** 2 + (q.y - p.y) ** 2 + (q.z - p.z) ** 2 > apart * apart)) out.push(p);
  }
  return out;
}

/**
 * The points on the fire, of `fire`, that its firelight comes from: only those further from the
 * board (`area`) than its clearance, so it never lights a unit, spread out, as many as `look` asks.
 */
export function firelightFrom<P extends Point>(fire: readonly P[], area: readonly [number, number, number, number], look: LavaLook): P[] {
  return spread(
    fire.filter((p) => fromBoard(area, p.x, p.z) > firelightClearance(look)),
    FIRELIGHT_APART,
    look.firelightPoints,
  );
}

/** A seeded generator, so each arena's ambience is the same every time it loads. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
