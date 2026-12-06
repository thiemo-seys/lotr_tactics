// The content's display names, kept apart from its rules in data/names.ts (docs/ip-swap.md), so that
// renaming content is editing that file alone.

import { describe, expect, it } from 'vitest';
import { GIFTS, type GiftId } from '../src/data/gifts.js';
import { ITEMS, type ItemId } from '../src/data/items.js';
import { MONSTERS, type MonsterId } from '../src/data/monsters.js';
import { GIFT_NAMES, ITEM_NAMES, MONSTER_NAMES, SUMMON_NAMES, TRAIT_NAMES, UNIT_NAMES } from '../src/data/names.js';
import { TRAITS, type TraitId } from '../src/data/traits.js';
import { SUMMONS, UNITS, type SummonId, type UnitId } from '../src/data/units.js';

const keys = <K extends string>(table: Readonly<Record<K, unknown>>) => Object.keys(table) as K[];

/** Each name in a table, which must be there and different from the others. */
function expectNamed(names: readonly string[]): void {
  for (const name of names) expect(name.trim()).not.toBe('');
  expect(new Set(names).size).toBe(names.length);
}

describe('names', () => {
  it('names every unit and its ability from the names file', () => {
    for (const id of keys<UnitId>(UNITS)) {
      expect(UNITS[id].name, id).toBe(UNIT_NAMES[id].name);
      expect(UNITS[id].ability.name, id).toBe(UNIT_NAMES[id].ability);
    }
    expectNamed(Object.values(UNIT_NAMES).map((n) => n.name));
    expectNamed(Object.values(UNIT_NAMES).map((n) => n.ability));
  });

  it('names every summon, and every monster and its ability, from the names file', () => {
    for (const id of keys<SummonId>(SUMMONS)) expect(SUMMONS[id].name, id).toBe(SUMMON_NAMES[id]);
    for (const id of keys<MonsterId>(MONSTERS)) {
      expect(MONSTERS[id].name, id).toBe(MONSTER_NAMES[id].name);
      expect(MONSTERS[id].ability?.name, id).toBe(MONSTER_NAMES[id].ability);
    }
    expectNamed([...Object.values(SUMMON_NAMES), ...Object.values(MONSTER_NAMES).map((n) => n.name)]);
  });

  it('names every trait, item and Gift from the names file', () => {
    for (const id of keys<TraitId>(TRAITS)) expect(TRAITS[id].name, id).toBe(TRAIT_NAMES[id]);
    for (const id of keys<ItemId>(ITEMS)) expect(ITEMS[id].name, id).toBe(ITEM_NAMES[id]);
    for (const id of keys<GiftId>(GIFTS)) expect(GIFTS[id].name, id).toBe(GIFT_NAMES[id]);
    expectNamed(Object.values(TRAIT_NAMES));
    expectNamed(Object.values(ITEM_NAMES));
    expectNamed(Object.values(GIFT_NAMES));
  });
});
