import { BOARD_COLS, TEAM_ROWS, TICKS_PER_SECOND, fromPlacement, type Team } from '@lotr-tactics/sim';
import { clamp01 } from './easing.js';
import type { SweepState } from './effect-types.js';
import { BOARD_EXTENT, hexToWorld, type Point } from './layout.js';
import { GIFT_FX } from './look.js';

const T = TICKS_PER_SECOND;

export interface HalfHex extends Point {
  readonly row: number;
}

export interface SweepSpan {
  readonly z: number;
  readonly depth: number;
}

export interface TeamHalf {
  readonly hexes: readonly HalfHex[];
  readonly middle: number;
  readonly back: number;
  readonly backCentre: Point;
}

export const TEAM_HALVES: Readonly<Record<Team, TeamHalf>> = { A: teamHalf('A'), B: teamHalf('B') };

function teamHalf(team: Team): TeamHalf {
  const hexes: HalfHex[] = [];
  for (let row = 0; row < TEAM_ROWS; row++) for (let col = 0; col < BOARD_COLS; col++) hexes.push({ ...hexToWorld(fromPlacement(team, { col, row })), row });
  const backRow = hexes.slice(0, BOARD_COLS);
  const backZ = backRow[0]!.z;
  const sign = Math.sign(backZ);
  const back = backZ + sign;
  const x = backRow.reduce((sum, h) => sum + h.x, 0) / backRow.length;
  return { hexes, middle: 0, back, backCentre: { x, z: back } };
}

export const ALL_ROWS: readonly number[] = Array.from({ length: TEAM_ROWS }, (_, row) => row);

export function reachedRows(who: 'all' | 'front' | 'back' | undefined): readonly number[] {
  return who === 'front' ? [TEAM_ROWS - 1] : who === 'back' ? [0] : ALL_ROWS;
}

const spansMade = new Map<number, readonly SweepSpan[]>();

export function sweepSpans(team: Team, rows: ReadonlySet<number>): readonly SweepSpan[] {
  let key = team === 'A' ? 0 : 1;
  for (const row of rows) key |= 2 << row;
  const made = spansMade.get(key) ?? spansOf(team, rows);
  spansMade.set(key, made);
  return made;
}

function spansOf(team: Team, rows: ReadonlySet<number>): SweepSpan[] {
  const half = TEAM_HALVES[team];
  const sign = Math.sign(half.back - half.middle);
  const rowZ = (row: number) => half.hexes[row * BOARD_COLS]!.z;
  const between = Math.abs(rowZ(1) - rowZ(0)) / 2;
  const backEdge = (row: number) => (row === 0 ? half.back : rowZ(row) + sign * between);
  const frontEdge = (row: number) => (row === TEAM_ROWS - 1 ? half.middle : rowZ(row) - sign * between);
  const spans: SweepSpan[] = [];
  for (let row = 0; row < TEAM_ROWS; row++) {
    if (!rows.has(row) || rows.has(row - 1)) continue;
    let last = row;
    while (rows.has(last + 1)) last++;
    const back = backEdge(row);
    const front = frontEdge(last);
    spans.push({ z: (back + front) / 2, depth: Math.abs(back - front) });
  }
  return spans;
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

export function sweepHexLight(state: SweepState, hex: HalfHex, rows: ReadonlySet<number>): number {
  return rows.has(hex.row) ? sweepLight(state, hex.x) : 0;
}

export function sweepLight(state: SweepState, x: number): number {
  if (state.strength <= 0) return 0;
  const behind = (state.head - x) * state.dir;
  if (behind < 0) return 0;
  const seconds = behind / Math.max(1e-6, state.speed) / T;
  return state.strength * Math.min(1, behind / 0.35) * (1 - clamp01(seconds / GIFT_FX.sweep.hexFade));
}
