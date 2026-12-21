import { BOARD_COLS, BOARD_ROWS, PLAYER, TEAM_ROWS, fromOffset, toOffset, type Hex, type Place } from '@lotr-tactics/sim';

export interface Point {
  readonly x: number;
  readonly z: number;
}

export const HEX_SPACING = Math.sqrt(3);

export const HEX_RADIUS = 0.94;

export const HEX_REACH = 0.9;

const SQRT3 = HEX_SPACING;

const HALF = { x: (SQRT3 * (BOARD_COLS - 0.5)) / 2, z: (1.5 * (BOARD_ROWS - 1)) / 2 };

export const BOARD_EXTENT: Point = { x: HALF.x + SQRT3 / 2, z: HALF.z + 1 };

export function hexToWorld(hex: Hex): Point {
  const { col, row } = toOffset(hex);
  return { x: SQRT3 * (col + 0.5 * (row & 1)) - HALF.x, z: HALF.z - 1.5 * row };
}

export function lerpPoint(a: Point, b: Point, t: number): Point {
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
}

export function pointDistance(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.z - a.z);
}

export const BENCH_SPACING = 1.6;

const BENCH_GAP = 2.2;

export function benchToWorld(slot: number): Point {
  return { x: (slot - (PLAYER.benchSize - 1) / 2) * BENCH_SPACING, z: HALF.z + BENCH_GAP };
}

const POINT_REACH = 0.95;

export function overFarHalf(point: Point): boolean {
  for (let row = TEAM_ROWS; row < 2 * TEAM_ROWS; row++) {
    for (let col = 0; col < BOARD_COLS; col++) if (pointDistance(point, hexToWorld(fromOffset({ col, row }))) < POINT_REACH) return true;
  }
  return false;
}

export function placeAtPoint(point: Point): Place | null {
  const bench = benchToWorld(0);
  if (Math.abs(point.z - bench.z) < BENCH_SPACING / 2) {
    const slot = Math.round((point.x - bench.x) / BENCH_SPACING);
    return slot >= 0 && slot < PLAYER.benchSize ? { bench: slot } : null;
  }
  let best: { col: number; row: number } | null = null;
  let bestDistance = POINT_REACH;
  for (let row = 0; row < TEAM_ROWS; row++) {
    for (let col = 0; col < BOARD_COLS; col++) {
      const d = pointDistance(point, hexToWorld(fromOffset({ col, row })));
      if (d < bestDistance) {
        best = { col, row };
        bestDistance = d;
      }
    }
  }
  return best;
}

export function ringReach(centre: Point, hexes: readonly { readonly hex: Hex }[]): number {
  let far = 0;
  for (const h of hexes) {
    const { x, z } = hexToWorld(h.hex);
    far = Math.max(far, Math.hypot(x - centre.x, z - centre.z));
  }
  return far + HEX_REACH;
}
