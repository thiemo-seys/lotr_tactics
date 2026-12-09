// The person's items in the shop bar's tray, and their Smith's Tongs on the rack beside it
// (docs/game-spec.md section 12, Shop bar and Drag and drop): what the tray holds, in order, and what
// dropping a chip from either on a unit or on another chip asks the game to do. The tray holds the One
// Ring while the person holds it unworn, then their items; Smith's Tongs, which aren't an item, are
// kept apart on their rack. Which of the person's units a dragged chip is over, and which a press can
// pick up, are worked out here too. No DOM, so it can be tested.

import { perspective, toOffset, type Action, type Place, type SpawnEvent, type Team } from '@lotr-tactics/sim';

/** What the person drags from the tray or the rack: one of their items by index, the One Ring, or Smith's Tongs. */
export type TrayItem = number | 'ring' | 'tongs';

/** The tray's chips in order: the One Ring while the person holds it, then each item. Smith's Tongs are on their rack, not in the tray. */
export function trayContents(player: { readonly items: readonly unknown[] }, holdsRing: boolean): Exclude<TrayItem, 'tongs'>[] {
  return [...(holdsRing ? (['ring'] as const) : []), ...player.items.map((_, index) => index)];
}

/** What dropping a tray chip on the unit at a place does: give it the item or the Ring, or take its items off with Smith's Tongs. */
export function trayAction(item: TrayItem, to: Place): Action {
  if (item === 'ring') return { type: 'ring', to };
  if (item === 'tongs') return { type: 'removeItems', from: to };
  return { type: 'equip', item, to };
}

/**
 * The other item in the tray a dragged chip would combine with, if it is dropped on the chip of
 * item `other`: only one of the person's items combines with another of them, so the Ring and Smith's
 * Tongs over a chip do nothing, and neither does an item over itself.
 */
export function combinesWith(item: TrayItem, other: number | null): number | null {
  if (typeof item !== 'number' || other === null || other === item) return null;
  return other;
}

/** The count in the corner of Smith's Tongs' chip: shown only when there are more than one. */
export function tongsCount(count: number): string | null {
  return count > 1 ? String(count) : null;
}

/**
 * The place on the person's board a fighter of theirs started the fight from, where it stands in the
 * game while the fights play: `spawn` is how it spawned, and `team` the side the person plays. Null
 * for the other side's fighters and for summons, which stand nowhere in the game.
 */
export function fighterPlace(spawn: SpawnEvent | undefined, team: Team): Place | null {
  if (spawn === undefined || spawn.team !== team || spawn.summon || spawn.tick !== 0) return null;
  return toOffset(perspective(team, spawn.hex));
}

/** What is under the pointer: one of the person's own units drawn for planning or on the bench, a fighter of theirs, and the place on the ground. */
export interface UnderPointer {
  readonly own: Place | null;
  readonly fighter: Place | null;
  readonly ground: Place | null;
}

/**
 * The place of the person's unit a chip dragged from the tray is over, on the board or the bench,
 * in planning and while the fights play alike: the rules decide whether a drop there is allowed, and
 * say why not, such as for the units on the board while they fight. Null if none of the person's
 * units stands there.
 */
export function trayTarget(under: UnderPointer, occupied: (place: Place) => boolean): Place | null {
  const place = under.own ?? under.fighter ?? under.ground;
  return place !== null && occupied(place) ? place : null;
}

/** Whether a press on the person's unit at a place picks it up: any of them in planning, and only those on the bench while the fights play, since the board is fighting. */
export function canPickUp(place: Place, planning: boolean): boolean {
  return planning || 'bench' in place;
}
