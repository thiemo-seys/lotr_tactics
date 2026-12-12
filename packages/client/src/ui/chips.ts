import { ITEMS, TRAITS, isComponent, isRingOfPower, type ItemId, type TraitId } from '@lotr-tactics/sim';
import { TRAIT_ICONS } from '../icons.js';
import { itemArtUrl, oneRingArtUrl, tongsArtUrl } from '../item-art.js';
import { TONGS_NAME } from '../items.js';
import { ringTier } from '../ring.js';
import { itemTip, ringTip, tongsTip } from '../tips.js';
import { tongsCount } from '../tray.js';
import { TRAIT_COLOURS } from '../traits.js';
import { el, icon } from './dom.js';
import { setTip } from './tooltip.js';

export type ChipSize = 'sm' | 'md' | 'lg' | 'xl';

function art(src: string): HTMLImageElement {
  const img = el('img', 'chip-art');
  img.src = src;
  img.alt = '';
  img.draggable = false;
  img.decoding = 'async';
  return img;
}

export function itemChip(id: ItemId, size: ChipSize = 'md', hint: string | false = ''): HTMLElement {
  const chip = el('span', `chip item ${size}`);
  chip.setAttribute('role', 'img');
  chip.setAttribute('aria-label', ITEMS[id].name);
  chip.classList.add(isRingOfPower(id) ? 'ring-of-power' : isComponent(id) ? 'component' : 'combined');
  chip.append(art(itemArtUrl(id)));
  if (hint !== false) setTip(chip, itemTip(id, hint === '' ? undefined : hint));
  return chip;
}

export function ringChip(corruption: number, size: ChipSize = 'md', hint: string | false = ''): HTMLElement {
  const tier = ringTier(corruption);
  const chip = el('span', `chip item one-ring ${size} ring-${tier.toLowerCase()}`, art(oneRingArtUrl(tier)), el('b', 'corruption', String(corruption)));
  chip.setAttribute('role', 'img');
  chip.setAttribute('aria-label', `The One Ring, Corruption ${corruption}`);
  if (hint !== false) setTip(chip, ringTip(corruption, hint === '' ? undefined : hint));
  return chip;
}

export function tongsChip(count: number, size: ChipSize = 'md', tip = true): HTMLElement {
  const shown = tongsCount(count);
  const chip = el('span', `chip tongs ${size}${count === 0 ? ' none' : ''}`, art(tongsArtUrl()), shown === null ? null : el('b', 'count', shown));
  chip.setAttribute('role', 'img');
  chip.setAttribute('aria-label', count === 0 ? `${TONGS_NAME}, none` : count > 1 ? `${TONGS_NAME}, ${count}` : TONGS_NAME);
  if (tip) setTip(chip, tongsTip(count === 0 ? 'You have none.' : undefined));
  return chip;
}

export function traitBadge(trait: TraitId, active: boolean, className = ''): HTMLElement {
  const badge = el('span', `trait-badge${active ? ' active' : ' inactive'}${className === '' ? '' : ` ${className}`}`, icon(TRAIT_ICONS[trait]));
  badge.style.setProperty('--trait', TRAIT_COLOURS[trait]);
  badge.setAttribute('aria-hidden', 'true');
  badge.dataset.trait = trait;
  return badge;
}

export function traitTag(trait: TraitId): HTMLElement {
  return el('span', 'trait-tag', icon(TRAIT_ICONS[trait]), el('span', '', TRAITS[trait].name));
}

export function goldCost(amount: number | string, className = ''): HTMLElement {
  return el('span', `gold-cost${className === '' ? '' : ` ${className}`}`, icon('coin'), el('span', '', String(amount)));
}
