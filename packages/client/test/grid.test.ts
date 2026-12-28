import { BOARD_COLS, TEAM_ROWS, fromOffset } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { FRONT_ROW_Z, GRID_STRENGTH, farShade } from '../src/grid.js';
import { hexToWorld } from '../src/layout.js';

const rowZ = (row: number) => Array.from({ length: BOARD_COLS }, (_, col) => hexToWorld(fromOffset({ col, row })).z);

describe("the enemy's half in planning (viewer-spec section 3, Board)", () => {
  it('is shaded in planning, darker while dragging, and not at all in a fight', () => {
    expect(farShade(GRID_STRENGTH.fight)).toBe(0);
    expect(farShade(GRID_STRENGTH.planning)).toBeGreaterThan(0);
    expect(farShade(GRID_STRENGTH.dragging)).toBeGreaterThan(farShade(GRID_STRENGTH.planning));
  });

  it('starts past the front row, where the line between the halves is drawn', () => {
    for (let row = 0; row < TEAM_ROWS; row++) expect(Math.min(...rowZ(row))).toBeGreaterThanOrEqual(FRONT_ROW_Z);
    for (let row = TEAM_ROWS; row < 2 * TEAM_ROWS; row++) expect(Math.max(...rowZ(row))).toBeLessThan(0);
    expect(FRONT_ROW_Z).toBeGreaterThan(0);
    expect(rowZ(TEAM_ROWS - 1)).toEqual(Array(BOARD_COLS).fill(FRONT_ROW_Z));
  });
});
