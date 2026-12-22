import { GIFTS, ITEMS, TRAITS, UNITS, type GiftId, type ItemId, type TraitId, type UnitId } from '@lotr-tactics/sim';

export const isUnit = (id: string): id is UnitId => Object.hasOwn(UNITS, id);
export const isItem = (id: string): id is ItemId => Object.hasOwn(ITEMS, id);
export const isTrait = (id: string): id is TraitId => Object.hasOwn(TRAITS, id);
export const isGift = (id: string): id is GiftId => Object.hasOwn(GIFTS, id);

const SMALL = new Set(['of', 'the', 'and', 'to']);

function fromId(id: string): string {
  return id
    .split('-')
    .map((word, i) => (i > 0 && SMALL.has(word) ? word : word.slice(0, 1).toUpperCase() + word.slice(1)))
    .join(' ');
}

export const unitName = (id: string): string => (isUnit(id) ? UNITS[id].name : fromId(id));
export const itemName = (id: string): string => (isItem(id) ? ITEMS[id].name : fromId(id));
export const traitName = (id: string): string => (isTrait(id) ? TRAITS[id].name : fromId(id));
export const giftName = (id: string): string => (isGift(id) ? GIFTS[id].name : fromId(id));
export const unitCost = (id: string): number => (isUnit(id) ? UNITS[id].cost : 0);
