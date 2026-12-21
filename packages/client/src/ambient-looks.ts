import { BOARD_HEXES, PLAYER } from '@lotr-tactics/sim';
import { HEX_RADIUS, benchToWorld, hexToWorld } from './layout.js';
import type { ArenaId } from './look.js';

export interface EmbersLook {
  readonly count: number;
  readonly rise: number;
  readonly life: number;
  readonly size: number;
  readonly bright: number;
  readonly crackShare: number;
}

export interface AshLook {
  readonly count: number;
  readonly fall: number;
  readonly size: number;
  readonly opacity: number;
  readonly overBoard: number;
}

export interface LavaLook {
  readonly glow: number;
  readonly shimmer: number;
  readonly firelightReach: number;
  readonly firelight: number;
  readonly firelightPoints: number;
}

export interface SmokeLook {
  readonly count: number;
  readonly size: number;
  readonly opacity: number;
}

export interface AmbientLook {
  readonly wind: readonly [number, number];
  readonly glowing: Readonly<Record<string, number>>;
  readonly fire: readonly string[];
  readonly cracks: readonly string[];
  readonly area: { readonly x: readonly [number, number]; readonly z: readonly [number, number] };
  readonly embers: EmbersLook;
  readonly ash: AshLook;
  readonly lava: LavaLook;
  readonly smoke: SmokeLook;
}

const MORDOR_WIND: readonly [number, number] = [0.36, 0.27];

export const AMBIENCE: Partial<Record<ArenaId, AmbientLook>> = {
  mordor: {
    wind: MORDOR_WIND,
    glowing: { lava: 100, lavahot: 110, crustwarm: 70, ember: 60, crack: 50, crackwall: 40 },
    fire: ['lava', 'lavahot'],
    cracks: ['crack'],
    area: { x: [-34, 34], z: [-34, 26] },
    embers: { count: 600, rise: 1.1, life: 4.5, size: 0.13, bright: 500, crackShare: 6 },
    ash: { count: 2000, fall: 0.55, size: 0.064, opacity: 48, overBoard: 10 },
    lava: { glow: 60, shimmer: 1, firelightReach: 8.5, firelight: 100, firelightPoints: 6 },
    smoke: { count: 75, size: 5.5, opacity: 70 },
  },
};

export function ambienceOf(id: ArenaId): AmbientLook | null {
  return AMBIENCE[id] ?? null;
}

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

const BENCH_HALF = 0.7;

export function fromBoard(area: readonly [number, number, number, number], x: number, z: number): number {
  const [minX, minZ, maxX, maxZ] = area;
  return Math.hypot(Math.max(minX - x, 0, x - maxX), Math.max(minZ - z, 0, z - maxZ));
}

export function firelightClearance(look: LavaLook): number {
  return look.firelightReach + 0.5;
}

const FIRELIGHT_APART = 7;

export interface Point {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export function spread<P extends Point>(points: readonly P[], apart: number, count: number): P[] {
  const out: P[] = [];
  for (const p of points) {
    if (out.length >= count) break;
    if (out.every((q) => (q.x - p.x) ** 2 + (q.y - p.y) ** 2 + (q.z - p.z) ** 2 > apart * apart)) out.push(p);
  }
  return out;
}

export function firelightFrom<P extends Point>(fire: readonly P[], area: readonly [number, number, number, number], look: LavaLook): P[] {
  return spread(
    fire.filter((p) => fromBoard(area, p.x, p.z) > firelightClearance(look)),
    FIRELIGHT_APART,
    look.firelightPoints,
  );
}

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
