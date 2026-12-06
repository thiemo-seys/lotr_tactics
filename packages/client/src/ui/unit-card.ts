// Draws a unit's card (docs/viewer-spec.md section 4, Unit cards), from the `UnitCard` tips.ts makes:
// a banner with the unit's portrait on its livery colour, its role and star level, name, cost gem and
// traits; in a fight its Health, shield and mana bars and statuses; four stats large and the rest
// small; its items; its ability with its mana and what it does; and lines at the foot.

import type { AbilityPart } from '../abilities.js';
import { portraitUrl } from '../portraits.js';
import type { CardStat, Tip, UnitCard } from '../tips.js';
import { itemChip, ringChip } from './chips.js';
import { el, icon } from './dom.js';
import { ITEMS, TRAITS } from '@lotr-tactics/sim';
import { TRAIT_ICONS } from '../icons.js';
import { TRAIT_COLOURS } from '../traits.js';

export function unitCardNodes(card: UnitCard, note: Tip['note']): Node[] {
  return [
    banner(card),
    el(
      'div',
      'uc-body',
      card.vitals === undefined ? null : vitals(card.vitals),
      card.statuses.length === 0 ? null : el('div', 'uc-statuses', ...card.statuses.map((s) => el('span', 'uc-status', icon(s.icon), s.text))),
      el('div', 'uc-main', ...card.main.map(mainStat)),
      el('div', 'uc-more', ...card.more.map(moreStat)),
      card.items.length === 0 && card.ring === null ? null : items(card),
      card.ability === null ? null : ability(card),
      card.foot.length === 0 ? null : el('div', 'uc-foot', ...card.foot.map((line) => el('span', '', line))),
      note === undefined ? null : el('p', note.reason ? 'tip-note reason' : 'tip-note', note.reason ? icon('alert') : null, note.text),
    ),
  ];
}

function banner(card: UnitCard): HTMLElement {
  const url = card.portrait === null ? null : portraitUrl(card.portrait);
  const head = el(
    'div',
    'uc-banner',
    url === null ? el('span', 'uc-emblem', icon(card.emblem)) : portrait(url),
    card.cost === null ? null : el('span', 'uc-gem', String(card.cost)),
    el('div', 'uc-titles', el('span', 'uc-role', card.role, card.star === null ? null : el('span', `uc-stars star-${card.star}`, '★'.repeat(card.star))), el('span', 'uc-name', card.name)),
    card.traits.length === 0
      ? null
      : el(
          'div',
          'uc-traits',
          ...card.traits.map((t) => {
            const tag = el(
              'span',
              `uc-trait${t.active ? ' active' : ''}${t.reaches ? ' reaches' : ''}`,
              icon(TRAIT_ICONS[t.trait]),
              el('span', 'uc-trait-name', TRAITS[t.trait].name),
              t.count === null ? null : el('span', 'uc-count', t.count, t.reaches ? trendMark('up') : null),
            );
            // An active trait wears its own colour, as in the trait tracker.
            if (t.active) tag.style.setProperty('--trait', TRAIT_COLOURS[t.trait]);
            return tag;
          }),
        ),
  );
  head.style.setProperty('--livery', card.livery);
  return head;
}

/** The unit's portrait, which the card names, so it says nothing to a screen reader. */
function portrait(src: string): HTMLElement {
  const image = document.createElement('img');
  image.className = 'uc-portrait';
  image.src = src;
  image.alt = '';
  return image;
}

function vitals(v: NonNullable<UnitCard['vitals']>): HTMLElement {
  const total = Math.max(v.maxHealth, v.health + v.shield);
  const pct = (n: number) => `${Math.max(0, Math.min(100, (n / Math.max(1, total)) * 100))}%`;
  const health = el(
    'div',
    'uc-bar uc-health',
    fill('uc-fill', pct(v.health)),
    v.shield > 0 ? fill('uc-shield', pct(v.shield), pct(v.health)) : null,
    el('span', 'uc-bar-label', el('span', '', 'Health'), el('span', '', `${v.health.toLocaleString('en-US')} / ${v.maxHealth.toLocaleString('en-US')}${v.shield > 0 ? ` +${v.shield.toLocaleString('en-US')}` : ''}`)),
  );
  return el('div', 'uc-vitals', health, v.maxMana > 0 ? manaBar(v.mana, v.maxMana, 'uc-bar uc-mana') : null);
}

function fill(className: string, width: string, left?: string): HTMLElement {
  const bar = el('span', className);
  bar.style.width = width;
  if (left !== undefined) bar.style.left = left;
  return bar;
}

function manaBar(now: number, max: number, className: string): HTMLElement {
  return el('div', className, fill('uc-fill', `${Math.min(100, (now / max) * 100)}%`), el('span', 'uc-bar-label', el('span', '', `${now} / ${max}`)));
}

function mainStat(stat: CardStat): HTMLElement {
  return el('div', 'uc-stat', el('b', change(stat), stat.value, trendMark(stat.change), giftPart(stat)), el('span', '', stat.label));
}

function moreStat(stat: CardStat): HTMLElement {
  return el('span', stat.label === 'Amp' ? 'uc-amp' : '', `${stat.label} `, el('b', change(stat), stat.value, trendMark(stat.change)), giftPart(stat));
}

/** What Gifts add to a stat, small after it in the highest tier's colour among them. */
function giftPart(stat: CardStat): HTMLElement | null {
  return stat.gift === undefined ? null : el('small', `uc-gift tier-${stat.gift.tier}`, stat.gift.value);
}

/**
 * A small triangle after a raised or lowered stat, or a trait count that reaches a new level, pointing
 * up or down, so the change shows by its shape as well as its colour (viewer-spec.md section 4, Unit
 * cards).
 */
function trendMark(change: CardStat['change']): HTMLElement | null {
  if (change === null) return null;
  const mark = el('i', `uc-trend ${change}`);
  mark.setAttribute('aria-hidden', 'true');
  return mark;
}

function change(stat: CardStat): string {
  return stat.change === null ? '' : stat.change;
}

function items(card: UnitCard): HTMLElement {
  return el(
    'div',
    'uc-items',
    ...card.items.map((id) => el('span', 'uc-item', itemChip(id, 'sm', false), ITEMS[id].name)),
    card.ring === null ? null : el('span', 'uc-item', ringChip(card.ring, 'sm', false), 'The One Ring'),
  );
}

function ability(card: UnitCard): HTMLElement {
  const a = card.ability!;
  return el(
    'div',
    'uc-ability',
    el(
      'div',
      'uc-ability-head',
      el('span', 'uc-ability-name', a.name),
      a.mana === null ? null : el('span', 'uc-ability-mana-text', `${a.mana.now} / ${a.mana.max}`),
      card.star === null ? null : el('span', 'uc-star-tabs', ...([1, 2, 3] as const).map((s) => el('span', s === card.star ? 'on' : '', '★'.repeat(s)))),
    ),
    a.mana === null ? null : el('div', 'uc-bar uc-ability-mana', fill('uc-fill', `${Math.min(100, (a.mana.now / a.mana.max) * 100)}%`)),
    ...a.lines.map((line) => el('p', 'uc-ability-text', ...line.map((part) => abilityPart(part, card.star)))),
  );
}

/** A number bold, coloured by its damage type; with its value at each star level, the caster's lit. */
function abilityPart(part: AbilityPart, star: UnitCard['star']): Node {
  if ('text' in part) return document.createTextNode(part.text);
  const className = part.damage === undefined ? 'uc-value' : `uc-value ${part.damage}`;
  if (part.stars === undefined || star === null) return el('b', className, part.value);
  return el(
    'span',
    'uc-scaled',
    ...part.stars.flatMap((value, i) => [i === 0 ? null : el('span', 'uc-slash', '/'), i + 1 === star ? el('b', className, value) : el('span', '', value)]),
  );
}
