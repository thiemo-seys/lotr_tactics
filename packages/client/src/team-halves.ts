import { BOARD_COLS, TEAM_ROWS, TICKS_PER_SECOND, fromPlacement, type Team } from '@lotr-tactics/sim';
import { clamp01 } from './easing.js';
import type { SweepState } from './effect-types.js';
import { BOARD_EXTENT, hexToWorld, type Point } from './layout.js';
import { GIFT_FX } from './look.js';

const T = TICKS_PER_SECOND;

export interface TeamHalf {
  readonly hexes: readonly Point[];
  readonly middle: number;
  readonly back: number;
  readonly backCentre: Point;
}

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

export const SWEEP_PATH = 2 * (BOARD_EXTENT.x + GIFT_FX.sweep.pad) + GIFT_FX.sweep.band;

export function sweepHead(share: number, near: Team): number {
  const dir = near === 'A' ? 1 : -1;
  return dir * (-(BOARD_EXTENT.x + GIFT_FX.sweep.pad) + share * SWEEP_PATH);
}

export function sweepShareAt(x: number, near: Team): number {
  const dir = near === 'A' ? 1 : -1;
  return clamp01((dir * x + BOARD_EXTENT.x + GIFT_FX.sweep.pad) / SWEEP_PATH);
}

export function sweepLight(state: SweepState, x: number): number {
  if (state.strength <= 0) return 0;
  const behind = (state.head - x) * state.dir;
  if (behind < 0) return 0;
  const seconds = behind / Math.max(1e-6, state.speed) / T;
  return state.strength * Math.min(1, behind / 0.35) * (1 - clamp01(seconds / GIFT_FX.sweep.hexFade));
}
