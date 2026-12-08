// Draws a `Tip` (tips.ts) as the tooltip card's contents: a header with an icon, title and
// subtitle, then a recipe, stats, text, gold coming in, steps such as interest, trait
// breakpoints, a trait's units, shop odds and a hint or reason. A unit's card has its own layout,
// drawn by unit-card.ts.

import { ITEMS, UNITS, type UnitId } from '@lotr-tactics/sim';
import type { GiftDraw } from '../gifts.js';
import { portraitUrl } from '../portraits.js';
import { TRAIT_ICONS } from '../icons.js';
import type { Tip, TipIcon } from '../tips.js';
import type { TraitUnit } from '../traits.js';
import { itemChip, ringChip, tongsChip, traitBadge } from './chips.js';
import { el, icon, kbd, starBadge } from './dom.js';
import { unitCardNodes } from './unit-card.js';

function headerIcon(tipIcon: TipIcon): HTMLElement {
  switch (tipIcon.kind) {
    case 'icon':
      return el('span', 'tip-glyph', icon(tipIcon.name));
    case 'item':
      return itemChip(tipIcon.id, 'lg', false);
    case 'ring':
      return ringChip(tipIcon.corruption, 'lg', false);
    case 'tongs':
      return tongsChip(1, 'lg', false);
    case 'trait':
      return traitBadge(tipIcon.trait, tipIcon.active, 'lg');
  }
}

export function tipCard(tip: Tip): Node[] {
  if (tip.unit !== undefined) return unitCardNodes(tip.unit, tip.note);
  const nodes: Node[] = [
    el(
      'div',
      'tip-head',
      tip.icon === undefined ? null : headerIcon(tip.icon),
      el('div', 'tip-titles', el('div', 'tip-title', tip.title), tip.subtitle === undefined ? null : el('div', 'tip-subtitle', tip.subtitle)),
      tip.key === undefined ? null : kbd(tip.key),
    ),
  ];
  if (tip.recipe !== undefined) {
    const [a, b] = tip.recipe;
    nodes.push(
      el(
        'div',
        'tip-recipe',
        itemChip(a!, 'sm', false),
        el('span', '', ITEMS[a!].name),
        el('span', 'plus', '+'),
        itemChip(b!, 'sm', false),
        el('span', '', ITEMS[b!].name),
      ),
    );
  }
  if (tip.stats !== undefined && tip.stats.length > 0) nodes.push(el('ul', 'tip-stats', ...tip.stats.map((s) => el('li', '', s))));
  for (const line of tip.body ?? []) nodes.push(el('p', line.bad === true ? 'tip-text bad' : 'tip-text', line.text));
  if (tip.drawn !== undefined) nodes.push(drawnList(tip.drawn));
  if (tip.income !== undefined) {
    const { title, columns, rows, totals } = tip.income;
    const gold = (amount: number) => (amount > 0 ? `+${amount}` : '–');
    const cell = (className: string, text: string) => el('span', className, text);
    const table = el(
      'div',
      'tip-income',
      cell('tip-income-title', title),
      ...columns.map((c) => cell('tip-income-column', columns.length === 1 ? '' : c)),
      ...rows.flatMap((row) => [cell('tip-income-label', row.label), ...row.amounts.map((a) => cell(a > 0 ? 'tip-income-gold' : 'tip-income-gold none', gold(a)))]),
      cell('tip-income-label total', 'Total'),
      ...totals.map((t) => el('span', 'tip-income-gold total', icon('gold'), gold(t))),
    );
    table.style.setProperty('--columns', String(columns.length));
    nodes.push(table);
  }
  for (const steps of tip.steps ?? []) {
    nodes.push(
      el(
        'div',
        'tip-steps',
        el('span', 'tip-steps-title', steps.title),
        el('ol', '', ...steps.steps.map((step) => el('li', step.reached ? 'reached' : '', el('b', '', step.at), el('span', '', step.gain)))),
        steps.note === null ? null : el('p', 'tip-steps-note', steps.note),
      ),
    );
  }
  if (tip.effect !== undefined) nodes.push(el('p', 'tip-text', tip.effect));
  if (tip.levels !== undefined && tip.levels.length > 0) {
    nodes.push(el('ol', 'tip-levels', ...tip.levels.map((l) => el('li', l.active ? 'active' : l.passed ? 'passed' : '', el('b', '', String(l.count)), el('span', '', l.text)))));
  }
  if (tip.units !== undefined && tip.units.length > 0) nodes.push(el('div', 'tip-units', ...tip.units.map(traitUnitTile)));
  if (tip.odds !== undefined && tip.odds.length > 0) {
    const costs = tip.odds[0]!.percents.map((_, i) => i + 1);
    nodes.push(
      el(
        'div',
        'tip-odds',
        el('span', 'tip-odds-title', 'Shop odds'),
        ...costs.map((cost) => el('span', `tip-odds-cost cost-${cost}`, icon('coin'), String(cost))),
        ...tip.odds.flatMap((row) => [
          el('span', row.now ? 'tip-odds-level now' : 'tip-odds-level', el('span', 'level-badge', row.label)),
          ...row.percents.map((pct, i) => {
            const trend = row.trend[i] ?? null;
            const cell = el('span', `tip-odds-pct cost-${i + 1}${pct === 0 ? ' zero' : ''}${row.now ? ' now' : ''}${trend === null ? '' : ` ${trend}`}`, pct === 0 ? '–' : `${pct}%`);
            if (trend !== null) cell.append(el('i', 'tip-odds-trend', trend === 'up' ? '▲' : '▼'));
            return cell;
          }),
        ]),
      ),
    );
  }
  if (tip.note !== undefined) {
    nodes.push(el('p', tip.note.reason ? 'tip-note reason' : 'tip-note', tip.note.reason ? icon('alert') : null, tip.note.text));
  }
  return nodes;
}

/**
 * One of a trait's units: its portrait in a frame of its cost's colour, with its cost on a gem, a
 * star badge per copy owned and its name under it. In full colour when a copy is on the board,
 * darkened when copies are only on the bench, greyed when none are owned. A unit that is a Nazgûl
 * through a Ring of the Nine wears the ring.
 */
function traitUnitTile(unit: TraitUnit): HTMLElement {
  const owned = unit.stars.length > 0;
  return el(
    'div',
    `tip-unit cost-${unit.cost}${unit.onBoard ? ' on-board' : owned ? ' on-bench' : ' missing'}`,
    el(
      'span',
      'tip-unit-face',
      portraitOrEmblem(unit.id),
      el('span', 'tip-unit-cost', String(unit.cost)),
      owned ? el('span', 'owned', ...unit.stars.map((star) => starBadge(star))) : null,
      unit.nine ? itemChip('ring-of-the-nine', 'sm', false) : null,
    ),
    el('span', 'tip-unit-name', unit.name),
  );
}

/** What a Gift drew at random: each item's chip with its name, then each unit's portrait framed by cost with its name. */
function drawnList(drawn: GiftDraw): HTMLElement {
  return el(
    'div',
    'tip-drawn',
    el('span', 'tip-drawn-title', 'Drew'),
    ...drawn.items.map((id) => el('span', 'tip-drawn-item', itemChip(id, 'sm', false), el('span', '', ITEMS[id].name))),
    ...drawn.units.map((id) => el('span', `tip-drawn-item cost-${UNITS[id].cost}`, unitFace(id), el('span', '', UNITS[id].name))),
  );
}

/** A unit's portrait, framed by its cost, or its origin's icon without one. */
function unitFace(id: UnitId): HTMLElement {
  return el('span', 'drawn-face', portraitOrEmblem(id));
}

/** A unit's portrait, which a name beside it says, so it says nothing to a screen reader; or its origin's icon without one. */
export function portraitOrEmblem(id: UnitId): Element {
  const url = portraitUrl(id);
  if (url === null) return icon(TRAIT_ICONS[UNITS[id].origin], 'emblem');
  const image = document.createElement('img');
  image.src = url;
  image.alt = '';
  return image;
}
