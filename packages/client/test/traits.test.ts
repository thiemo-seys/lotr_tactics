import { TRAITS, UNITS, type OwnedUnit, type TraitId, type UnitId, type ItemId } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { TRAIT_COLOURS, TRAIT_IDS, crestNeeds, forgeEmbers, forgeProgress, huntedUnit, nextBreakpoint, traitInfo, traitRows, traitUnits } from '../src/traits.js';

let nextId = 1;
const unit = (unitId: UnitId, items: ItemId[] = []): OwnedUnit => ({ id: nextId++, unitId, star: 1, items });

describe('trait text', () => {
  it('says what every trait does at each breakpoint, from its data', () => {
    for (const trait of TRAIT_IDS) {
      const info = traitInfo(trait);
      expect(info.name).toBe(TRAITS[trait].name);
      expect(info.levels.map((l) => l.count)).toEqual(TRAITS[trait].breakpoints);
      for (const { text } of info.levels) {
        expect(text).not.toContain('undefined');
        expect(text.endsWith('.')).toBe(true);
      }
    }
    expect(traitInfo('hobbit').levels.map((l) => l.text)).toEqual([
      'Hobbits gain +100 Health and each shrugs off the first stun an enemy puts on it.',
      'Hobbits gain +250 Health and each shrugs off the first 2 stuns an enemy puts on it.',
      'Hobbits gain +450 Health and each shrugs off the first 3 stuns an enemy puts on it.',
    ]);
    expect(traitInfo('elf').levels[1]!.text).toBe('Elves gain +45% Attack Speed and 20% Dodge.');
    expect(traitInfo('elf').levels[0]!.text).toBe('Elves gain +20% Attack Speed.');
    expect(traitInfo('orc').levels.map((l) => l.text)[0]).toBe('An Orc grunt spawns at combat start.');
    expect(traitInfo('burglar')).toMatchObject({ kind: 'Class', rule: expect.stringContaining('farthest enemy') });
    expect(traitInfo('ent')).toMatchObject({ kind: 'Origin', rule: 'Treebeard is Large.' });
  });

  it('says what the A1 traits do: the forge, the tide of battle, growing power, the hunt, the flank charge and the file', () => {
    expect(traitInfo('dwarf')).toMatchObject({ rule: expect.stringContaining('every 4 heat makes you a random item component') });
    expect(traitInfo('dwarf').levels.map((l) => l.text)).toEqual([
      'Dwarves gain +30 Armor, and the forge gains 1 heat each round your fight starts.',
      'Dwarves gain +60 Armor, and the forge gains 2 heat each round your fight starts.',
    ]);
    // On another player's board, the forge is theirs.
    expect(traitInfo('dwarf', 'Bot 3')).toMatchObject({ rule: expect.stringContaining('every 4 heat makes Bot 3 a random item component') });
    expect(traitInfo('dwarf', 'Bot 3').levels[0]!.text).toBe("Dwarves gain +30 Armor, and the forge gains 1 heat each round Bot 3's fight starts.");
    expect(traitInfo('dark-lord').levels[0]!.text).toMatch(/^Your Orcs and Nazgûl/);
    expect(traitInfo('dark-lord', 'Bot 3').levels[0]!.text).toMatch(/^Bot 3's Orcs and Nazgûl/);
    expect(traitInfo('rohan').levels[1]!.text).toBe('Each time a unit falls, an ally or an enemy, Rohan units gain +12% Attack Speed for the rest of the fight, stacking.');
    expect(traitInfo('istari').levels[0]!.text).toBe("Each time an Istari's ability goes off, every Istari gains +12 Ability Power for the rest of the fight, stacking.");
    expect(traitInfo('nazgul').levels.map((l) => l.text)).toEqual([
      'Nazgûl deal the prey +20% damage, or +40% if it bears the One Ring.',
      'Nazgûl deal the prey +40% damage, or +80% if it bears the One Ring.',
    ]);
    expect(traitInfo('nazgul').rule).toContain('the enemy bearing the One Ring, or else the enemy holding the most items');
    expect(traitInfo('rider').rule).toBe('The flank charge: 2 seconds into the fight, each Rider charges the farthest enemy within 3 hexes of it and makes it its target.');
    expect(traitInfo('rider').levels[2]!.text).toBe('The charge deals 400 bonus physical damage on arrival.');
    expect(traitInfo('captain').levels[0]!.text).toBe("Allies in a Captain's file deal 10% more damage.");
    // Nothing is left of the rules A1 replaced.
    const all = TRAIT_IDS.map((t) => JSON.stringify(traitInfo(t))).join(' ');
    expect(all).not.toMatch(/Large units|mana every second|attack \d+% slower|next to a Captain|target other units first/);
  });
});

describe("the trait tracker's crests", () => {
  it("count the units, then the crest's +1 as a pip in its tier's colour", () => {
    const board = [unit('sam'), unit('merry'), unit('gimli')];
    const rows = traitRows(board, ['shire-folk', 'guard-of-the-citadel']);
    const hobbit = rows.find((r) => r.trait === 'hobbit')!;
    expect(hobbit).toMatchObject({ count: 3, units: 2, level: 0, crest: { gift: 'shire-folk', tier: 'mithril' }, waiting: false });
    // Sam and Gimli are Guardians, so the gold crest counts one more.
    expect(rows.find((r) => r.trait === 'guardian')).toMatchObject({ units: 2, count: 3, crest: { gift: 'guard-of-the-citadel', tier: 'gold' } });
    expect(rows.find((r) => r.trait === 'dwarf')).toMatchObject({ units: 1, count: 1, crest: null, waiting: false });
  });

  it('give a crest with no unit of its trait a greyed waiting row, last, that counts nothing', () => {
    const rows = traitRows([unit('gimli'), unit('dain')], ['horse-lords']);
    const rider = rows.find((r) => r.trait === 'rider')!;
    expect(rider).toMatchObject({ count: 0, units: 0, level: null, next: 2, crest: { gift: 'horse-lords', tier: 'gold' }, waiting: true });
    expect(rows.at(-1)).toBe(rider);
    expect(crestNeeds('rider')).toBe('Needs one Rider on the board');
    expect(crestNeeds('guardian')).toBe('Needs one Guardian on the board');
    // On an empty board, the crest still waits.
    expect(traitRows([null], ['horse-lords']).map((r) => [r.trait, r.waiting])).toEqual([['rider', true]]);
  });
});

describe('the trait tracker', () => {
  it('shows the board as the sim counts it: distinct units, crests and the Nine', () => {
    const board = [unit('sam'), unit('sam'), unit('merry'), null, unit('ringwraith'), unit('boromir', ['ring-of-the-nine'])];
    const rows = traitRows(board, ['shire-folk']);
    const byTrait = Object.fromEntries(rows.map((r) => [r.trait, r]));
    expect(byTrait.hobbit).toMatchObject({ count: 3, level: 0, next: 4, breakpoints: [2, 4, 6] });
    expect(byTrait.nazgul).toMatchObject({ count: 2, level: 0, next: 3 });
    expect(byTrait.burglar).toMatchObject({ count: 2, level: 0 });
    expect(byTrait.gondor).toMatchObject({ count: 1, level: null, next: 2 });
    expect(byTrait.elf).toBeUndefined();
  });

  it('puts active traits first, the furthest up their breakpoints first, then count, and the rest by count', () => {
    const elves: UnitId[] = ['legolas', 'haldir', 'elrond', 'galadriel'];
    const board = [...elves.map((id) => unit(id)), unit('treebeard'), unit('gimli'), unit('dain'), unit('frodo')];
    const rows = traitRows(board, []);
    // Elves and the Ent are at their top breakpoints, the Elves with more units; the Dwarves at their first.
    expect(rows.slice(0, 3).map((r) => [r.trait, r.level, r.next])).toEqual([
      ['elf', 1, null],
      ['ent', 0, null],
      ['dwarf', 0, 3],
    ]);
    const firstInactive = rows.findIndex((r) => r.level === null);
    expect(rows.slice(firstInactive).every((r) => r.level === null)).toBe(true);
    const inactive = rows.slice(firstInactive).map((r) => r.count);
    expect(inactive).toEqual([...inactive].sort((a, b) => b - a));
  });

  it('is empty for an empty board without crests', () => {
    expect(traitRows([null, null], [])).toEqual([]);
    const lone: TraitId[] = traitRows([unit('sam')], []).map((r) => r.trait);
    expect(lone.sort()).toEqual(['guardian', 'hobbit']);
  });
});

describe("a trait's units", () => {
  it('lists every roster unit with the trait, by cost then name', () => {
    for (const trait of TRAIT_IDS) {
      const units = traitUnits(trait, { board: [], bench: [] });
      const expected = Object.values(UNITS).filter((u) => u.origin === trait || (u.classes as readonly string[]).includes(trait));
      expect(units.map((u) => u.id).sort()).toEqual(expected.map((u) => u.id).sort());
      expect(units.every((u) => !u.nine)).toBe(true);
      for (let i = 1; i < units.length; i++) {
        const [a, b] = [units[i - 1]!, units[i]!];
        expect(a.cost < b.cost || (a.cost === b.cost && a.name.localeCompare(b.name) <= 0)).toBe(true);
      }
      expect(units.every((u) => u.stars.length === 0 && !u.onBoard)).toBe(true);
    }
  });

  it('marks the copies owned, on the board or only on the bench', () => {
    const twoStar: OwnedUnit = { ...unit('sam'), star: 2 };
    const units = traitUnits('hobbit', { board: [unit('sam'), null], bench: [twoStar, unit('merry'), null] });
    const by = (id: UnitId) => units.find((u) => u.id === id)!;
    expect(by('sam')).toMatchObject({ stars: [2, 1], onBoard: true });
    expect(by('merry')).toMatchObject({ stars: [1], onBoard: false });
    expect(by('pippin')).toMatchObject({ stars: [], onBoard: false });
  });

  it('lists the units a Ring of the Nine makes Nazgûl after the roster, as the tracker counts them', () => {
    const board = [unit('ringwraith'), unit('khamul'), unit('gimli', ['ring-of-the-nine']), unit('khamul', ['ring-of-the-nine'])];
    const bench = [unit('gimli'), unit('frodo', ['ring-of-the-nine'])];
    const units = traitUnits('nazgul', { board, bench });
    const extra = units.filter((u) => u.nine);
    expect(units.slice(-extra.length)).toEqual(extra);
    expect(extra.map((u) => [u.id, u.stars, u.onBoard])).toEqual([
      ['gimli', [1], true],
      ['frodo', [1], false],
    ]);
    // Khamûl is a Nazgûl anyway, so the ring adds no tile for him.
    expect(units.filter((u) => u.id === 'khamul')).toEqual([expect.objectContaining({ nine: false, stars: [1, 1], onBoard: true })]);
    expect(units.filter((u) => u.onBoard).length).toBe(traitRows(board, []).find((r) => r.trait === 'nazgul')!.count);
    expect(traitUnits('dwarf', { board, bench }).find((u) => u.id === 'gimli')).toMatchObject({ stars: [1, 1], nine: false });
  });
});

describe("the trait tracker's count", () => {
  it('goes up to the next breakpoint, and stands alone once the top one is reached', () => {
    expect(nextBreakpoint(0, [2, 4, 6])).toBe(2);
    expect(nextBreakpoint(1, [2, 4, 6])).toBe(2);
    expect(nextBreakpoint(2, [2, 4, 6])).toBe(4);
    expect(nextBreakpoint(3, [2, 4, 6])).toBe(4);
    expect(nextBreakpoint(6, [2, 4, 6])).toBeNull();
    expect(nextBreakpoint(7, [2, 4, 6])).toBeNull();
    expect(nextBreakpoint(1, [1])).toBeNull();
  });
});

describe("traits' colours", () => {
  it('give each trait a colour of its own', () => {
    expect(Object.keys(TRAIT_COLOURS).sort()).toEqual([...TRAIT_IDS].sort());
    for (const colour of Object.values(TRAIT_COLOURS)) expect(colour).toMatch(/^#[0-9a-f]{6}$/);
    expect(new Set(Object.values(TRAIT_COLOURS)).size).toBe(TRAIT_IDS.length);
  });

  it('are light enough for dark ink on them', () => {
    // Relative luminance, from the sRGB channels.
    const luminance = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => {
        const c = parseInt(hex.slice(i, i + 2), 16) / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    for (const [trait, colour] of Object.entries(TRAIT_COLOURS)) expect(luminance(colour), trait).toBeGreaterThan(0.2);
  });
});

describe("the forge's heat and the Nazgûl's prey", () => {
  it('shows the forge of Erebor’s heat towards its next component on the Dwarf row only', () => {
    expect(forgeProgress('dwarf', 0)).toBe('0/4');
    expect(forgeProgress('dwarf', 3)).toBe('3/4');
    expect(forgeProgress('dwarf', null)).toBeNull();
    expect(forgeProgress('elf', 3)).toBeNull();
  });

  it('shows the heat as embers in the compact tracker, one for each heat a component takes, the heat lit', () => {
    expect(forgeEmbers(0)).toEqual([false, false, false, false]);
    expect(forgeEmbers(3)).toEqual([true, true, true, false]);
  });

  it('names the unit another player’s Nazgûl would hunt on the person’s board, from the sim’s preyOf', () => {
    const empty = Array<OwnedUnit | null>(28).fill(null);
    expect(huntedUnit(empty, [], null, 2)).toBeNull();
    const board = [...empty];
    const sam = unit('sam');
    const gimli = unit('gimli', ['blade', 'staff']);
    const legolas = unit('legolas', ['bow']);
    board[3] = sam;
    board[10] = gimli;
    board[24] = legolas;
    // The enemy holding the most items.
    expect(huntedUnit(board, [], null, 2)).toBe(gimli);
    // The One Ring's bearer before anyone.
    expect(huntedUnit(board, [], { bearer: sam.id, corruption: 2 }, 2)).toBe(sam);
    // The Ring held without a bearer changes nothing.
    expect(huntedUnit(board, [], { bearer: null, corruption: 2 }, 2)).toBe(gimli);
    // The bench is never hunted.
    expect(huntedUnit([...empty.slice(0, 3), sam, ...empty.slice(4)], [], null, 2)).toBe(sam);
  });
});
