// The Captain's file in planning (docs/viewer-spec.md section 5, The Captain's file): which board
// places on the half on screen a Captain standing on a place, or dragged over it, lifts. From the
// sim's `inFile`, so it can't drift from what fights do. No Three.js and no DOM, so it can be tested.

import { BOARD_COLS, TEAM_ROWS, UNITS, fromPlacement, inFile, type BoardPlace } from '@lotr-tactics/sim';

/** Whether a unit is a Captain, whose file lights in planning. Monsters and summons never plan. */
export function isCaptain(unitId: string): boolean {
  return unitId in UNITS && UNITS[unitId as keyof typeof UNITS].classes.includes('captain');
}

/**
 * The places on the person's half of the board, as planning shows it, in the file of a Captain on
 * `place`, in row then column order. The rest of the file, on the enemy's half, isn't shown in
 * planning, so isn't given.
 */
export function fileOf(place: BoardPlace): BoardPlace[] {
  const captain = fromPlacement('A', place);
  const file: BoardPlace[] = [];
  for (let row = 0; row < TEAM_ROWS; row++) {
    for (let col = 0; col < BOARD_COLS; col++) if (inFile(captain, fromPlacement('A', { col, row }))) file.push({ col, row });
  }
  return file;
}
