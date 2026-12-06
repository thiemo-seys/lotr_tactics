// A unit's move between the bench and the board, or its sale, as the page draws it from the moment it
// is dropped, before the game's next view says so, so the unit doesn't flick back to where it was. No Three.js
// and no DOM, so it can be tested.

import { boardSlot, unitAt, type OwnedUnit, type Place } from '@lotr-tactics/sim';
import type { PlayerUnits } from './starup.js';

/**
 * A player's units with the one at `from` moved to `to`, and any unit there moved to `from`, as the
 * game's own move does (game-spec.md section 7.4). The player is left as it is.
 */
export function afterMove<P extends PlayerUnits>(player: P, from: Place, to: Place): P {
  const moving = unitAt(player, from);
  return withUnits(player, [
    [from, unitAt(player, to)],
    [to, moving],
  ]);
}

/** A player's units with the one at `from` sold, as the game's own sale leaves them (game-spec.md section 7.5). The player is left as it is. */
export function afterSale<P extends PlayerUnits>(player: P, from: Place): P {
  return withUnits(player, [[from, null]]);
}

/** A copy of a player with the units at some places set, in order. */
function withUnits<P extends PlayerUnits>(player: P, changes: readonly (readonly [Place, OwnedUnit | null])[]): P {
  const board = [...player.board];
  const bench = [...player.bench];
  for (const [place, unit] of changes) {
    if ('bench' in place) bench[place.bench] = unit;
    else board[boardSlot(place)] = unit;
  }
  return { ...player, board, bench };
}
