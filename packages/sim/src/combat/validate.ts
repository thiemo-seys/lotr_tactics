// Checking a fight's input (docs/sim-spec.md section 13).

import { GIFTS } from '../data/gifts.js';
import { MAX_ITEMS } from '../data/items.js';
import { MONSTERS } from '../data/monsters.js';
import { RING } from '../data/ring.js';
import { UNITS } from '../data/units.js';
import { BOARD_COLS } from '../hex.js';
import type { Team } from '../types.js';
import { HALF_ROWS } from './fighters.js';
import type { CombatInput } from './interface.js';
import { isItemId, isRingOfPower } from './items.js';

const TEAMS: readonly Team[] = ['A', 'B'];

function isCorruption(value: number): boolean {
  return Number.isInteger(value) && value >= 0 && value < RING.consumedAt;
}

/** Throws on input the server should never send. */
export function validate(input: CombatInput): void {
  if (!Number.isInteger(input.seed)) throw new Error(`The seed must be an integer, not ${input.seed}.`);
  if (!Number.isInteger(input.stage) || input.stage < 1) {
    throw new Error(`The stage must be a whole number from 1, not ${input.stage}.`);
  }
  const { oneRingCorruption } = input;
  if (oneRingCorruption !== undefined && !isCorruption(oneRingCorruption)) {
    throw new Error(`The One Ring's Corruption must be 0 to ${RING.consumedAt - 1}, not ${oneRingCorruption}.`);
  }
  const bearers = TEAMS.flatMap((team) => input.teams[team]).filter((p) => p.ring !== undefined);
  if (bearers.length > 1) throw new Error('Only one unit can bear the One Ring.');
  for (const p of bearers) {
    if (Object.hasOwn(MONSTERS, p.unitId)) throw new Error('A monster cannot bear the One Ring.');
    if (!isCorruption(p.ring!)) throw new Error(`The One Ring's Corruption must be 0 to ${RING.consumedAt - 1}, not ${p.ring}.`);
  }
  for (const team of TEAMS) {
    const pits = input.pits?.[team] ?? 0;
    if (!Number.isInteger(pits) || pits < 0) throw new Error(`Team ${team}: the breeding pits' stacks must be a whole number from 0, not ${pits}.`);
    const unknownGift = (input.gifts?.[team] ?? []).find((id) => !Object.hasOwn(GIFTS, id));
    if (unknownGift !== undefined) throw new Error(`Team ${team}: unknown Gift "${unknownGift}".`);
    const taken = new Set<string>();
    for (const p of input.teams[team]) {
      const where = `Team ${team} (${p.col}, ${p.row})`;
      if (Object.hasOwn(MONSTERS, p.unitId)) {
        if (p.star !== 1) throw new Error(`${where}: monsters are always 1★.`);
        if (p.items.length > 0) throw new Error(`${where}: monsters carry no items.`);
      } else if (!Object.hasOwn(UNITS, p.unitId)) {
        throw new Error(`${where}: unknown unit "${p.unitId}".`);
      }
      if (p.items.length > MAX_ITEMS) throw new Error(`${where}: at most ${MAX_ITEMS} items.`);
      const unknown = p.items.find((item) => !isItemId(item));
      if (unknown !== undefined) throw new Error(`${where}: unknown item "${unknown}".`);
      if (p.items.filter(isRingOfPower).length > 1) throw new Error(`${where}: at most one Ring of Power.`);
      if (p.star !== 1 && p.star !== 2 && p.star !== 3) throw new Error(`${where}: star must be 1, 2 or 3.`);
      const onHalf =
        Number.isInteger(p.col) && Number.isInteger(p.row) && p.col >= 0 && p.col < BOARD_COLS && p.row >= 0 && p.row < HALF_ROWS;
      if (!onHalf) throw new Error(`${where}: not on the team's half of the board.`);
      const key = `${p.col},${p.row}`;
      if (taken.has(key)) throw new Error(`${where}: two units on one hex.`);
      taken.add(key);
    }
  }
}
