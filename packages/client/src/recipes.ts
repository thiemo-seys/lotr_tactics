// The recipe grid by the item tray (docs/game-spec.md section 12, Shop bar): every pair of
// components and the item it makes, and which of them the person can make from the components in
// their items. No Three.js or DOM, so it can be tested.

import { COMPONENTS, ITEMS, combine, isComponent, type CombinedItemId, type ComponentId, type ItemId } from '@lotr-tactics/sim';

/** One cell of the grid: the item its row's and column's components make. */
export interface RecipeCell {
  readonly row: ComponentId;
  readonly col: ComponentId;
  readonly item: CombinedItemId;
  /** Whether the person's items hold both components. */
  readonly forgeable: boolean;
}

/** A component along the grid's edge, with how many of it the person's items hold. */
export interface RecipeHeader {
  readonly component: ComponentId;
  readonly held: number;
}

/** The components among the person's items, in the order they hold them. */
export function heldComponents(items: readonly ItemId[]): ComponentId[] {
  return items.filter(isComponent);
}

/** The components a combined item needs that `held` doesn't have, one per copy missing. */
export function missingFor(item: CombinedItemId, held: readonly ComponentId[]): ComponentId[] {
  const left = [...held];
  const missing: ComponentId[] = [];
  for (const part of ITEMS[item].recipe!) {
    const at = left.indexOf(part);
    if (at < 0) missing.push(part);
    else left.splice(at, 1);
  }
  return missing;
}

/** The grid's headers, one per component, in the data's order. */
export function recipeHeaders(held: readonly ComponentId[]): RecipeHeader[] {
  return COMPONENTS.map((component) => ({ component, held: held.filter((c) => c === component).length }));
}

/** The grid's cells, row by row: every pair of components, each combined item twice but those made from two of one. */
export function recipeCells(held: readonly ComponentId[]): RecipeCell[] {
  return COMPONENTS.flatMap((row) =>
    COMPONENTS.map((col) => {
      const item = combine(row, col);
      return { row, col, item, forgeable: missingFor(item, held).length === 0 };
    }),
  );
}

/** How many different combined items the person can make from the components they hold. */
export function forgeableCount(held: readonly ComponentId[]): number {
  return new Set(recipeCells(held).flatMap((cell) => (cell.forgeable ? [cell.item] : []))).size;
}

/**
 * Whether the person can make an item from what they hold and, if not, what it still needs, such as
 * "Needs Mail", "Needs Bow and Mail", "Needs another Cloak" for a second copy of one they hold, or
 * "Needs Cloak ×2" for two of one they don't.
 */
export function recipeStatus(item: CombinedItemId, held: readonly ComponentId[]): { readonly forgeable: boolean; readonly text: string } {
  const missing = missingFor(item, held);
  if (missing.length === 0) return { forgeable: true, text: 'You hold both' };
  // Two copies of one component, neither held, read as one need with a count, as the grid's edges count them.
  if (missing.length === 2 && missing[0] === missing[1]) return { forgeable: false, text: `Needs ${ITEMS[missing[0]!].name} ×2` };
  const names = missing.map((part) => (held.includes(part) ? `another ${ITEMS[part].name}` : ITEMS[part].name));
  return { forgeable: false, text: `Needs ${names.join(' and ')}` };
}

/** The item the grid shows first: the first the person can make, or else the first cell's. */
export function firstRecipe(held: readonly ComponentId[]): CombinedItemId {
  const cells = recipeCells(held);
  return (cells.find((cell) => cell.forgeable) ?? cells[0]!).item;
}
