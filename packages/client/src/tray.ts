// The person's items in the shop bar's tray (docs/game-spec.md section 12, Shop bar and Drag and
// drop): what it holds, in order, and what dropping each on a unit or on another chip asks the game
// to do. Smith's Tongs come first while the person has any, then the One Ring while they hold it
// unworn, then their items. No DOM, so it can be tested.

import type { Action, Place } from '@lotr-tactics/sim';

/** What the person drags from the tray: one of their items by index, the One Ring, or Smith's Tongs. */
export type TrayItem = number | 'ring' | 'tongs';

/** The tray's chips in order: Smith's Tongs as one chip while there are any, the One Ring while the person holds it, then each item. */
export function trayContents(player: { readonly items: readonly unknown[]; readonly tongs: number }, holdsRing: boolean): TrayItem[] {
  return [...(player.tongs > 0 ? (['tongs'] as const) : []), ...(holdsRing ? (['ring'] as const) : []), ...player.items.map((_, index) => index)];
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
