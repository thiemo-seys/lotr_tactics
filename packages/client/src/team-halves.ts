// Each team's half of the board, and how a stat Gift's sweep crosses it (docs/viewer-spec.md section 5,
// Gifts), for effects.ts to time the Gifts' sweeps and rings and fx.ts to light the hexes under them.
// Moved out of effects.ts to keep it within its size budget. No Three.js and no DOM, so it can be tested.

import { BOARD_COLS, TEAM_ROWS, TICKS_PER_SECOND, fromPlacement, type Team } from '@lotr-tactics/sim';
import { clamp01 } from './easing.js';
import type { SweepState } from './effect-types.js';
import { BOARD_EXTENT, hexToWorld, type Point } from './layout.js';
import { GIFT_FX } from './look.js';

const T = TICKS_PER_SECOND;

/** A team's half of the board (section 5, Gifts): its hexes' centres, and the line its back edge runs along. */
export interface TeamHalf {
  readonly hexes: readonly Point[];
  /** The z of the board's middle line, and of the outer edge of the team's back row. */
  readonly middle: number;
  readonly back: number;
  /** The middle of its back edge, where the Horn's rings roll out from. */
  readonly backCentre: Point;
}

/** Each team's half, in its own perspective: its back row is its row 0. */
export const TEAM_HALVES: Readonly<Record<Team, TeamHalf>> = { A: teamHalf('A'), B: teamHalf('B') };

function teamHalf(team: Team): TeamHalf {
  const hexes: Point[] = [];
  for (let row = 0; row < TEAM_ROWS; row++) for (let col = 0; col < BOARD_COLS; col++) hexes.push(hexToWorld(fromPlacement(team, { col, row })));
  const backRow = hexes.slice(0, BOARD_COLS);
  const backZ = backRow[0]!.z;
  const sign = Math.sign(backZ);
  const back = backZ + sign;
  const x = backRow.reduce((sum, h) => sum + h.x, 0) / backRow.length;
  return { hexes, middle: 0, back, backCentre: { x, z: back } };
}

/** How far a sweep's head travels: from `pad` past one side of the board to its band past the other, with `pad`. */
export const SWEEP_PATH = 2 * (BOARD_EXTENT.x + GIFT_FX.sweep.pad) + GIFT_FX.sweep.band;

/**
 * The x a sweep's head is at, `share` of the way through it, in the fight's frame, for the team
 * drawn as the near side: left to right on screen, which is +x with team A near and −x with team B
 * near, as the fight is turned half round for it.
 */
export function sweepHead(share: number, near: Team): number {
  const dir = near === 'A' ? 1 : -1;
  return dir * (-(BOARD_EXTENT.x + GIFT_FX.sweep.pad) + share * SWEEP_PATH);
}

/** How far through a sweep its head reaches `x`, from 0 to 1. */
export function sweepShareAt(x: number, near: Team): number {
  const dir = near === 'A' ? 1 : -1;
  return clamp01((dir * x + BOARD_EXTENT.x + GIFT_FX.sweep.pad) / SWEEP_PATH);
}

/**
 * How brightly a sweep lights a hex at `x` across the board, from 0 to 1: nothing before its head
 * reaches it, then lit, fading over GIFT_FX.sweep.hexFade behind it.
 */
export function sweepLight(state: SweepState, x: number): number {
  if (state.strength <= 0) return 0;
  const behind = (state.head - x) * state.dir;
  if (behind < 0) return 0;
  const seconds = behind / Math.max(1e-6, state.speed) / T;
  return state.strength * Math.min(1, behind / 0.35) * (1 - clamp01(seconds / GIFT_FX.sweep.hexFade));
}
