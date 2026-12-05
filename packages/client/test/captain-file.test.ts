// The Captain's file in planning (docs/viewer-spec.md section 5, The Captain's file).

import { BOARD_COLS, TEAM_ROWS, UNITS, fromPlacement, inFile, type UnitId } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { fileOf, isCaptain } from '../src/captain-file.js';
import { hexToWorld } from '../src/layout.js';

describe('the Captain’s file', () => {
  it('lights for Captains only', () => {
    const captains = (Object.keys(UNITS) as UnitId[]).filter(isCaptain);
    expect(captains).toContain('theoden');
    expect(captains).toContain('aragorn');
    for (const id of captains) expect(UNITS[id].classes).toContain('captain');
    expect(isCaptain('sam')).toBe(false);
    expect(isCaptain('orc-grunt')).toBe(false);
  });

  it('is the places on the half on screen straight ahead of the Captain and behind it, from the sim’s inFile', () => {
    // From (3, 2): (3, 3) and (2, 3) ahead, whose centres are half a hex to either side, (3, 1) and
    // (2, 1) behind likewise, and (3, 0) straight behind; nothing in its own row.
    expect(fileOf({ col: 3, row: 2 })).toEqual([
      { col: 3, row: 0 },
      { col: 2, row: 1 },
      { col: 3, row: 1 },
      { col: 2, row: 3 },
      { col: 3, row: 3 },
    ]);
    for (let row = 0; row < TEAM_ROWS; row++) {
      for (let col = 0; col < BOARD_COLS; col++) {
        const file = fileOf({ col, row });
        const captain = fromPlacement('A', { col, row });
        // Every place it gives is on the half on screen, in the file, and none in the Captain's row.
        for (const place of file) {
          expect(place.row).toBeLessThan(TEAM_ROWS);
          expect(place.row).not.toBe(row);
          expect(inFile(captain, fromPlacement('A', place))).toBe(true);
          // Within half a hex's width to either side.
          expect(Math.abs(hexToWorld(fromPlacement('A', place)).x - hexToWorld(captain).x)).toBeLessThanOrEqual(Math.sqrt(3) / 2 + 1e-9);
        }
        // A file reaches every other row of the half.
        expect(new Set(file.map((p) => p.row)).size).toBe(TEAM_ROWS - 1);
      }
    }
  });
});
