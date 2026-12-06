// A unit's move between the bench and the board, or its sale, as the page draws it from the moment it
// is dropped until the game has made it, so the unit doesn't flick back to where it was meanwhile. No
// Three.js and no DOM, so it can be tested.

import { boardSlot, unitAt, type OwnedUnit, type Place } from '@lotr-tactics/sim';
import type { PlayerUnits } from './starup.js';

/** A move or sale dropped on the page and sent to the game. */
export type DroppedAction = { readonly type: 'move'; readonly from: Place; readonly to: Place } | { readonly type: 'sell'; readonly from: Place };

/**
 * A dropped action, drawn made on each view of the player until the game has made it: until its unit
 * has left the place it was dropped from, or the game refuses one of the person's actions. Views can
 * come before the game makes it, for other players' actions and Ready votes, so each of those is drawn
 * with it made too.
 */
export class SentAction {
  private view: PlayerUnits | null = null;
  private shown: PlayerUnits | null = null;

  /** `unitId` is the dropped unit's, and `refusals` how many actions the game had refused when it was sent. */
  constructor(
    readonly action: DroppedAction,
    private readonly unitId: number,
    private readonly refusals: number,
  ) {}

  /** The player to draw for the view `me`, with the action made, or null once the game has made it or refused an action. */
  show<P extends PlayerUnits>(me: P, refusals: number): P | null {
    if (refusals !== this.refusals || unitAt(me, this.action.from)?.id !== this.unitId) return null;
    if (this.view !== me) {
      this.view = me;
      this.shown = this.action.type === 'move' ? afterMove(me, this.action.from, this.action.to) : afterSale(me, this.action.from);
    }
    return this.shown as P;
  }
}

/**
 * A player's units with the one at `from` moved to `to`, and any unit there moved to `from`, as the
 * game's own move does (game-spec.md section 7.4), apart from placing units waiting for room: those
 * show once the game has made the move. The player is left as it is.
 */
export function afterMove<P extends PlayerUnits>(player: P, from: Place, to: Place): P {
  const moving = unitAt(player, from);
  return withUnits(player, [
    [from, unitAt(player, to)],
    [to, moving],
  ]);
}

/**
 * A player's units with the one at `from` sold, as the game's own sale leaves them (game-spec.md
 * section 7.5), apart from placing units waiting for room. The player is left as it is.
 */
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
