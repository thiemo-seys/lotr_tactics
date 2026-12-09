// The Recipes button in the item tray's header and its panel (docs/game-spec.md section 12, Shop
// bar): a grid of every pair of components and the item they make, with the person's own
// components counted along its edges and the items they can make now marked, and a card for the
// item under the pointer. What the grid holds comes from recipes.ts.

import { ITEMS, combine, type CombinedItemId, type ComponentId, type ItemId } from '@lotr-tactics/sim';
import { itemInfo } from '../items.js';
import { firstRecipe, forgeableCount, heldComponents, recipeCells, recipeHeaders, recipeStatus, type RecipeCell } from '../recipes.js';
import { textTip } from '../tips.js';
import { itemChip } from '../ui/chips.js';
import { el, icon, rebuild, setText, show, toggle } from '../ui/dom.js';
import { dropdown } from '../ui/dropdown.js';
import { setTip } from '../ui/tooltip.js';

const element = (id: string) => document.getElementById(id) as HTMLElement;

export class RecipePanel {
  private readonly button = element('recipes');
  private readonly badge = this.button.querySelector('.recipes-count') as HTMLElement;
  private readonly panel = element('recipe-panel');
  private readonly only = this.panel.querySelector('.recipes-only') as HTMLButtonElement;
  private readonly grid = this.panel.querySelector('.recipe-grid') as HTMLElement;
  private readonly detail = this.panel.querySelector('.recipe-detail') as HTMLElement;
  private held: ComponentId[] = [];
  private selected: { row: ComponentId; col: ComponentId } | null = null;
  private onlyForgeable = false;

  constructor() {
    // Opens over the board above the tray, and closes on a press elsewhere, Escape or its close button.
    dropdown(this.button, this.panel);
    this.button.addEventListener('click', () => {
      if (this.panel.hidden) return;
      // Each time it opens, it starts on the first item the person can make.
      this.selected = null;
      this.draw();
    });
    setTip(this.button, () => {
      const count = forgeableCount(this.held);
      return count === 0 ? null : textTip('Recipes', `${count === 1 ? 'One item' : `${count} items`} you can make from your components.`);
    });
    this.only.addEventListener('click', (event) => {
      this.onlyForgeable = !this.onlyForgeable;
      this.draw();
      if (event.detail > 0) this.only.blur();
    });
  }

  /** Draws the button's count and the panel for the person's items. */
  render(items: readonly ItemId[]): void {
    const held = heldComponents(items);
    if (JSON.stringify(held) === JSON.stringify(this.held) && this.grid.childElementCount > 0) return;
    this.held = held;
    this.draw();
  }

  private draw(): void {
    const count = forgeableCount(this.held);
    setText(this.badge, String(count));
    show(this.badge, count > 0);
    // With nothing to make, the switch turns off, and stays off until the person turns it on again.
    if (count === 0) this.onlyForgeable = false;
    this.only.disabled = count === 0;
    this.only.setAttribute('aria-pressed', String(this.onlyForgeable));
    const dim = this.onlyForgeable;
    rebuild(this.grid, JSON.stringify([this.held, dim]), () => this.gridNodes(dim));
    if (this.selected === null) {
      const item = ITEMS[firstRecipe(this.held)].recipe!;
      this.selected = { row: item[0], col: item[1] };
    }
    this.select(this.selected.row, this.selected.col);
  }

  /** The grid: a corner, the components along the top, then each row's component and its cells. */
  private gridNodes(dim: boolean): Node[] {
    const headers = recipeHeaders(this.held);
    const header = (h: (typeof headers)[number], axis: 'row' | 'col') => {
      const name = ITEMS[h.component].name;
      const node = el('div', `recipe-head ${axis}`, itemChip(h.component, 'md', false), el('span', 'recipe-head-name', name), h.held > 0 ? el('b', 'recipe-held', `×${h.held}`) : null);
      node.dataset[axis] = h.component;
      return node;
    };
    const cells = recipeCells(this.held);
    return [
      el('div', 'recipe-corner', icon('forge')),
      ...headers.map((h) => header(h, 'col')),
      ...headers.flatMap((h) => [header(h, 'row'), ...cells.filter((c) => c.row === h.component).map((c) => this.cell(c, dim))]),
    ];
  }

  private cell(cell: RecipeCell, dim: boolean): HTMLElement {
    const name = ITEMS[cell.item].name;
    const button = el('button', 'recipe-cell', itemChip(cell.item, 'lg', false), cell.forgeable ? el('span', 'recipe-ready', icon('ready')) : null);
    button.type = 'button';
    // Choosing a cell keeps the panel open and makes no click sound: it only shows the item.
    button.dataset.stay = '';
    button.dataset.sound = 'own';
    button.dataset.row = cell.row;
    button.dataset.col = cell.col;
    button.setAttribute('aria-label', cell.forgeable ? `${name}, you can make it` : name);
    toggle(button, 'double', cell.row === cell.col);
    toggle(button, 'dim', dim && !cell.forgeable);
    const choose = () => this.select(cell.row, cell.col);
    button.addEventListener('pointerenter', choose);
    button.addEventListener('focus', choose);
    button.addEventListener('click', (event) => {
      choose();
      if (event.detail > 0) button.blur();
    });
    return button;
  }

  /** Marks a cell, its row and its column, and shows its item on the card. */
  private select(row: ComponentId, col: ComponentId): void {
    this.selected = { row, col };
    for (const node of this.grid.querySelectorAll<HTMLElement>('[data-row], [data-col]')) {
      const inRow = node.dataset.row === row;
      const inCol = node.dataset.col === col;
      toggle(node, 'on', node.classList.contains('recipe-cell') ? inRow && inCol : inRow || inCol);
      toggle(node, 'lit', inRow || inCol);
    }
    const item = combine(row, col);
    rebuild(this.detail, JSON.stringify([item, this.held]), () => this.card(item));
  }

  /** The card of the item chosen: its recipe, stats and effect, and whether the person can make it. */
  private card(item: CombinedItemId): Node[] {
    const info = itemInfo(item);
    const [a, b] = info.recipe!;
    const part = (id: ComponentId) => el('span', 'recipe-part', itemChip(id, 'sm', false), ITEMS[id].name);
    const status = recipeStatus(item, this.held);
    return [
      el(
        'div',
        'recipe-detail-head',
        itemChip(item, 'xl', false),
        el('div', 'recipe-detail-title', el('h3', '', info.name), el('div', 'recipe-parts', part(a), el('span', 'recipe-plus', '+'), part(b))),
      ),
      el('div', 'recipe-stats', ...info.stats.map((s) => el('span', 'recipe-stat', s))),
      el('p', 'recipe-effect', info.effect),
      el('div', `recipe-status ${status.forgeable ? 'forgeable' : 'needs'}`, status.forgeable ? el('span', 'recipe-ready', icon('ready')) : el('span', 'recipe-missing'), status.text),
    ];
  }
}
