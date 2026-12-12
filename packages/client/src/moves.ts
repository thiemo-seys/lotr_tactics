import { boardSlot, unitAt, type OwnedUnit, type Place } from '@lotr-tactics/sim';
import type { PlayerUnits } from './starup.js';

export type DroppedAction = { readonly type: 'move'; readonly from: Place; readonly to: Place } | { readonly type: 'sell'; readonly from: Place };

export class SentAction {
  private view: PlayerUnits | null = null;
  private shown: PlayerUnits | null = null;

  constructor(
    readonly action: DroppedAction,
    private readonly unitId: number,
    private readonly refusals: number,
  ) {}

  show<P extends PlayerUnits>(me: P, refusals: number): P | null {
    if (refusals !== this.refusals || unitAt(me, this.action.from)?.id !== this.unitId) return null;
    if (this.view !== me) {
      this.view = me;
      this.shown = this.action.type === 'move' ? afterMove(me, this.action.from, this.action.to) : afterSale(me, this.action.from);
    }
    return this.shown as P;
  }
}

export function afterMove<P extends PlayerUnits>(player: P, from: Place, to: Place): P {
  const moving = unitAt(player, from);
  return withUnits(player, [
    [from, unitAt(player, to)],
    [to, moving],
  ]);
}

export function afterSale<P extends PlayerUnits>(player: P, from: Place): P {
  return withUnits(player, [[from, null]]);
}

function withUnits<P extends PlayerUnits>(player: P, changes: readonly (readonly [Place, OwnedUnit | null])[]): P {
  const board = [...player.board];
  const bench = [...player.bench];
  for (const [place, unit] of changes) {
    if ('bench' in place) bench[place.bench] = unit;
    else board[boardSlot(place)] = unit;
  }
  return { ...player, board, bench };
}
