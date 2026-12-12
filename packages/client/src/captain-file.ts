import { BOARD_COLS, TEAM_ROWS, UNITS, fromPlacement, inFile, type BoardPlace } from '@lotr-tactics/sim';

export function isCaptain(unitId: string): boolean {
  return unitId in UNITS && UNITS[unitId as keyof typeof UNITS].classes.includes('captain');
}

export function fileOf(place: BoardPlace): BoardPlace[] {
  const captain = fromPlacement('A', place);
  const file: BoardPlace[] = [];
  for (let row = 0; row < TEAM_ROWS; row++) {
    for (let col = 0; col < BOARD_COLS; col++) if (inFile(captain, fromPlacement('A', { col, row }))) file.push({ col, row });
  }
  return file;
}
