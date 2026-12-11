// The Compendium's contents (docs/game-spec.md section 12, The Compendium): built from the sim's data.

import { COMPONENTS, ITEMS, SHOP, STAGE_DAMAGE, TRAITS, UNIT_IDS, UNITS, baseStats, type ItemId, type UnitId } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { BOOK_LOOKS, BOOK_TABS, bookItems, bookLookOf, bookRules, bookStatuses, bookTraits, bookUnits, folded, recipeGrid, search, type BookIndex } from '../src/compendium.js';
import { isRosterUnit } from '../src/units.js';

const book: BookIndex = { units: bookUnits(), traits: bookTraits(), items: bookItems(), statuses: bookStatuses() };

describe('the Compendium', () => {
  it('has a look for anything saved, the codex until one is chosen', () => {
    expect(BOOK_LOOKS).toEqual(['codex', 'lorien']);
    expect(bookLookOf('lorien')).toBe('lorien');
    expect(bookLookOf('codex')).toBe('codex');
    expect(bookLookOf(null)).toBe('codex');
    expect(bookLookOf('parchment')).toBe('codex');
    expect(BOOK_TABS).toEqual(['units', 'traits', 'items', 'statuses', 'rules']);
  });

  it('lists every roster unit once, cheapest first, with its stats at each star level from the sim', () => {
    const roster = UNIT_IDS.filter(isRosterUnit);
    expect(book.units.map((u) => u.id).sort()).toEqual([...roster].sort());
    for (let i = 1; i < book.units.length; i++) expect(book.units[i]!.cost).toBeGreaterThanOrEqual(book.units[i - 1]!.cost);
    const gimli = book.units.find((u) => u.id === 'gimli')!;
    ([1, 2, 3] as const).forEach((star) => {
      const health = gimli.stats[star - 1]!.find((s) => s.label === 'Health')!;
      expect(health.value).toBe(baseStats(UNITS.gimli, star).maxHealth.toLocaleString('en-US'));
    });
    expect(gimli.traits).toEqual([UNITS.gimli.origin, ...UNITS.gimli.classes]);
    expect(gimli.ability.name).toBe(UNITS.gimli.ability.name);
  });

  it("gives an ability's numbers at each star level", () => {
    const withStars = book.units.filter((u) => u.ability.lines.flat().some((p) => 'stars' in p && p.stars !== undefined));
    expect(withStars.length).toBeGreaterThan(book.units.length / 2);
  });

  it('lists every trait with its roster units, origins first', () => {
    expect(book.traits.map((t) => t.id).sort()).toEqual(Object.keys(TRAITS).sort());
    const firstClass = book.traits.findIndex((t) => t.kind === 'Class');
    expect(book.traits.slice(firstClass).every((t) => t.kind === 'Class')).toBe(true);
    for (const t of book.traits) {
      expect(t.levels).toHaveLength(TRAITS[t.id].breakpoints.length);
      const holders = UNIT_IDS.filter((id) => isRosterUnit(id) && ([UNITS[id].origin, ...UNITS[id].classes] as string[]).includes(t.id));
      expect(t.units.map((u) => u.id).sort()).toEqual([...holders].sort());
      expect(t.units.length).toBeGreaterThan(0);
    }
  });

  it('puts each combined item where its two components meet in the recipe grid, both ways round', () => {
    const { components, cells } = recipeGrid();
    expect(components).toEqual(COMPONENTS);
    const combined = (Object.keys(ITEMS) as ItemId[]).filter((id) => ITEMS[id].recipe !== null);
    const placed = new Set<ItemId>();
    components.forEach((a, row) =>
      components.forEach((b, col) => {
        const id = cells[row]![col]!;
        expect(cells[col]![row]).toBe(id);
        if (id === null) return;
        expect([...ITEMS[id].recipe!].sort()).toEqual([a, b].sort());
        placed.add(id);
      }),
    );
    expect([...placed].sort()).toEqual(combined.sort());
  });

  it('lists every item', () => {
    expect(book.items.map((i) => i.id)).toEqual(Object.keys(ITEMS));
  });

  it("names the units whose abilities give each status, from their abilities' effects", () => {
    const from = (id: string) => book.statuses.find((s) => s.id === id)!.from;
    expect(from('poison')).toContain('shelob');
    expect(from('wounded')).toEqual(from('poison'));
    expect(from('grace')).toContain('arwen');
    expect(from('despair')).toContain('mouth-of-sauron');
    // Every status the book lists is given by some unit's ability, so none is listed with nobody.
    for (const s of book.statuses) expect(s.from.length, s.id).toBeGreaterThan(0);
    for (const s of book.statuses) for (const u of s.from) expect(isRosterUnit(u as UnitId)).toBe(true);
  });

  it("states the rules with the data's numbers", () => {
    const rules = bookRules();
    const shop = rules.find((r) => r.title === 'Levels and the shop')!;
    expect(shop.table!.rows).toHaveLength(SHOP.odds.length);
    expect(shop.table!.rows[8]!.slice(1)).toEqual(SHOP.odds[8]!.map((p) => `${p}%`));
    expect(shop.lines.join(' ')).toContain(`a reroll costs ${SHOP.rerollCost} gold`);
    expect(shop.lines.join(' ')).toContain('each PvP and PvE round gives');
    const rounds = rules.find((r) => r.title === 'Rounds')!;
    expect(rounds.table!.rows[0]!.slice(1)).toEqual(STAGE_DAMAGE.map(String));
  });

  it('finds things by name first, then by what mentions them, whatever their accents', () => {
    expect(folded('Éowyn')).toBe('eowyn');
    const hits = search(book, 'eowyn');
    expect(hits[0]).toMatchObject({ tab: 'units', id: 'eowyn' });
    const hobbit = search(book, 'hobbit');
    expect(hobbit[0]).toMatchObject({ tab: 'traits', id: 'hobbit' });
    expect(hobbit.some((h) => h.tab === 'units')).toBe(true);
    expect(search(book, '  ')).toEqual([]);
    expect(search(book, 'stun').some((h) => h.tab === 'statuses')).toBe(true);
  });
});
