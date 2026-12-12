import { COMPONENTS, ITEMS, combine, isComponent, type CombinedItemId, type ComponentId, type ItemId } from '@lotr-tactics/sim';

export interface RecipeCell {
  readonly row: ComponentId;
  readonly col: ComponentId;
  readonly item: CombinedItemId;
  readonly forgeable: boolean;
}

export interface RecipeHeader {
  readonly component: ComponentId;
  readonly held: number;
}

export function heldComponents(items: readonly ItemId[]): ComponentId[] {
  return items.filter(isComponent);
}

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

export function recipeHeaders(held: readonly ComponentId[]): RecipeHeader[] {
  return COMPONENTS.map((component) => ({ component, held: held.filter((c) => c === component).length }));
}

export function recipeCells(held: readonly ComponentId[]): RecipeCell[] {
  return COMPONENTS.flatMap((row) =>
    COMPONENTS.map((col) => {
      const item = combine(row, col);
      return { row, col, item, forgeable: missingFor(item, held).length === 0 };
    }),
  );
}

export function forgeableCount(held: readonly ComponentId[]): number {
  return new Set(recipeCells(held).flatMap((cell) => (cell.forgeable ? [cell.item] : []))).size;
}

export function recipeStatus(item: CombinedItemId, held: readonly ComponentId[]): { readonly forgeable: boolean; readonly text: string } {
  const missing = missingFor(item, held);
  if (missing.length === 0) return { forgeable: true, text: 'You hold both' };
  if (missing.length === 2 && missing[0] === missing[1]) return { forgeable: false, text: `Needs ${ITEMS[missing[0]!].name} ×2` };
  const names = missing.map((part) => (held.includes(part) ? `another ${ITEMS[part].name}` : ITEMS[part].name));
  return { forgeable: false, text: `Needs ${names.join(' and ')}` };
}

export function firstRecipe(held: readonly ComponentId[]): CombinedItemId {
  const cells = recipeCells(held);
  return (cells.find((cell) => cell.forgeable) ?? cells[0]!).item;
}
