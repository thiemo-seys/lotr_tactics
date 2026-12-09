import { COMBINED_ITEM_IDS, COMPONENTS, ITEMS } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { firstRecipe, forgeableCount, heldComponents, missingFor, recipeCells, recipeHeaders, recipeStatus } from '../src/recipes.js';

// The recipe grid by the item tray (docs/game-spec.md section 12, Shop bar).

describe('the recipe grid', () => {
  it('has a cell for every pair of components, in both orders, showing every combined item', () => {
    const cells = recipeCells([]);
    expect(cells).toHaveLength(COMPONENTS.length * COMPONENTS.length);
    expect(new Set(cells.map((c) => c.item))).toEqual(new Set(COMBINED_ITEM_IDS));
    for (const cell of cells) expect([...ITEMS[cell.item].recipe!].sort()).toEqual([cell.row, cell.col].sort());
    // Row by row, in the data's order.
    expect(cells.slice(0, 2).map((c) => [c.row, c.col])).toEqual([
      ['blade', 'blade'],
      ['blade', 'bow'],
    ]);
  });

  it('counts only components among the items, and how many of each the headers hold', () => {
    const held = heldComponents(['blade', 'sting', 'blade', 'narya', 'cloak']);
    expect(held).toEqual(['blade', 'blade', 'cloak']);
    expect(recipeHeaders(held).map((h) => h.held)).toEqual([2, 0, 0, 1, 0, 0]);
  });

  it('marks an item forgeable only when the items hold both of its components', () => {
    const held = heldComponents(['blade', 'cloak', 'staff']);
    const forgeable = new Set(recipeCells(held).flatMap((c) => (c.forgeable ? [c.item] : [])));
    expect(forgeable).toEqual(new Set(['sting', 'glamdring', 'phial']));
    expect(forgeableCount(held)).toBe(3);
  });

  it('needs two copies for an item made from two of one component', () => {
    expect(missingFor('anduril', ['blade'])).toEqual(['blade']);
    expect(missingFor('anduril', ['blade', 'blade'])).toEqual([]);
    expect(forgeableCount(['blade'])).toBe(0);
    expect(forgeableCount(['blade', 'blade'])).toBe(1);
  });

  it('says what an item still needs, or that both are held', () => {
    expect(recipeStatus('sting', ['blade', 'cloak'])).toEqual({ forgeable: true, text: 'You hold both' });
    expect(recipeStatus('sting', ['blade'])).toEqual({ forgeable: false, text: 'Needs Cloak' });
    expect(recipeStatus('sting', [])).toEqual({ forgeable: false, text: 'Needs Blade and Cloak' });
    expect(recipeStatus('elven-cloak', ['cloak'])).toEqual({ forgeable: false, text: 'Needs another Cloak' });
    expect(recipeStatus('elven-cloak', [])).toEqual({ forgeable: false, text: 'Needs Cloak ×2' });
    expect(recipeStatus('anduril', ['cloak'])).toEqual({ forgeable: false, text: 'Needs Blade ×2' });
  });

  it('shows first the first item the person can make, or else the first cell', () => {
    expect(firstRecipe(['cloak', 'staff'])).toBe('phial');
    expect(firstRecipe([])).toBe('anduril');
  });
});
