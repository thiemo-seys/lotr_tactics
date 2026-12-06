// A unit's move between the bench and the board as the page draws it from the moment it is dropped,
// before the game's next view says so, so the unit doesn't flick back to where it was. No Three.js
// and no DOM, so it can be tested.

import { boardSlot, unitAt, type OwnedUnit, type Place } from '@lotr-tactics/sim';
import type { PlayerUnits } from './starup.js';

/**
 * A player's units with the one at `from` moved to `to`, and any unit there moved to `from`, as the
 * game's own move does (game-spec.md section 7.4). The player is left as it is.
 */
export function afterMove<P extends PlayerUnits>(player: P, from: Place, to: Place): P {
  const board = [...player.board];
  const bench = [...player.bench];
  const set = (place: Place, unit: OwnedUnit | null): void => {
    if ('bench' in place) bench[place.bench] = unit;
    else board[boardSlot(place)] = unit;
  };
  const moving = unitAt(player, from);
  set(from, unitAt(player, to));
  set(to, moving);
  return { ...player, board, bench };
}
