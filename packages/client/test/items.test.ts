import { COMBINED_ITEM_IDS, COMPONENTS, ITEM_IDS, ITEMS, RING_OF_POWER_IDS } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { COMPONENT_COLOURS, RING_COLOURS, TONGS_NAME, combinesInto, itemColours, itemInfo, itemText, tongsLines } from '../src/items.js';

describe('the item a dragged component makes', () => {
  it('names the recipe of two components, either way round', () => {
    expect(combinesInto('blade', 'cloak')).toBe('sting');
    expect(combinesInto('cloak', 'blade')).toBe('sting');
  });

  it('makes nothing from a combined item or a Ring of Power', () => {
    expect(combinesInto('sting', 'blade')).toBeNull();
    expect(combinesInto('blade', 'sting')).toBeNull();
    expect(combinesInto('narya', 'blade')).toBeNull();
  });

  it("combines with a unit's lone component, and makes nothing on a unit without one", () => {
    expect(combinesInto('blade', ['narya', 'cloak'])).toBe('sting');
    expect(combinesInto('blade', ['sting', 'sting', 'sting'])).toBeNull();
    expect(combinesInto('blade', [])).toBeNull();
    expect(combinesInto('blade', ['sting'])).toBeNull();
    expect(combinesInto('sting', ['cloak'])).toBeNull();
  });
});

describe('item display', () => {
  it('gives Rings of Power their gold and their stone', () => {
    for (const id of RING_OF_POWER_IDS) expect(itemColours(id)).toEqual(RING_COLOURS[id]);
  });

  it("colours an item by its components", () => {
    expect(itemColours('blade')).toEqual([COMPONENT_COLOURS.blade, COMPONENT_COLOURS.blade]);
    expect(itemColours('sting')).toEqual([COMPONENT_COLOURS.blade, COMPONENT_COLOURS.cloak]);
  });

  it('describes each item from its data: recipe, stats and effect', () => {
    expect(itemText('blade')).toBe('Blade (component)\n+15% Attack Damage');
    expect(itemText('sting')).toBe("Sting (Blade + Cloak)\n+15% Attack Damage, +20 Magic Resist, +25% Crit Chance\nThe holder's abilities can crit.");
    expect(itemText('herugrim')).toContain(
      'The first time Health falls below 50%: a shield of 30% of max Health for 5s and +30% Attack Damage for the rest of the fight.',
    );
    expect(itemText('orcrist')).toContain('untargetable for 1s and +40% Attack Speed');
    for (const id of ITEM_IDS) {
      const lines = itemText(id).split('\n');
      expect(lines.length).toBeGreaterThanOrEqual(2);
      expect(lines.every((line) => line.length > 0 && !line.includes('undefined'))).toBe(true);
    }
  });

  it('splits each item into the parts a tooltip lays out', () => {
    expect(itemInfo('sting')).toEqual({
      name: 'Sting',
      kind: 'combined',
      kindText: 'Blade + Cloak',
      recipe: ['blade', 'cloak'],
      stats: ['+15% Attack Damage', '+20 Magic Resist', '+25% Crit Chance'],
      effect: "The holder's abilities can crit.",
      kin: null,
    });
    expect(itemInfo('blade')).toMatchObject({ kind: 'component', kindText: 'Component', recipe: null, effect: null });
    expect(itemInfo('vilya')).toMatchObject({ kind: 'ring-of-power', kindText: 'Ring of Power: the Three', recipe: null, stats: [] });
    expect(itemInfo('vilya').kin).toMatch(/stronger on .* bearers\.$|^Double on/);
    for (const id of COMPONENTS) expect(itemInfo(id).stats.length).toBeGreaterThan(0);
    for (const id of COMBINED_ITEM_IDS) expect(itemInfo(id).recipe).toEqual(ITEMS[id].recipe);
    for (const id of RING_OF_POWER_IDS) expect(itemInfo(id).effect).not.toBeNull();
  });
});

describe("Smith's Tongs' description", () => {
  it('says what they do and that the One Ring stays on', () => {
    expect(TONGS_NAME).toBe("Smith's Tongs");
    const lines = tongsLines();
    expect(lines.some((line) => /every item off a unit/.test(line) && line.includes('Rings of Power included'))).toBe(true);
    expect(lines).toContain('The One Ring stays on its bearer.');
  });

  it('leaves out the count and how to use them, which the chip and the drop show', () => {
    for (const line of tongsLines()) {
      expect(line).not.toMatch(/\d/);
      expect(line).not.toMatch(/\b(drag|drop|click|tap)\b/i);
    }
  });
});
