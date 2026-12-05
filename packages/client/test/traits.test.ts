import { TRAITS, UNITS, type OwnedUnit, type TraitId, type UnitId, type ItemId } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { TRAIT_IDS, crestNeeds, traitInfo, traitProgress, traitRows, traitUnits } from '../src/traits.js';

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
    expect(traitInfo('hobbit').levels.map((l) => l.text)).toEqual(['Hobbits gain +150 Health.', 'Hobbits gain +350 Health.', 'Hobbits gain +600 Health.']);
    expect(traitInfo('elf').levels[1]!.text).toBe('Elves gain +45% Attack Speed and 20% Dodge.');
    expect(traitInfo('elf').levels[0]!.text).toBe('Elves gain +20% Attack Speed.');
    expect(traitInfo('orc').levels.map((l) => l.text)[0]).toBe('An Orc grunt spawns at combat start.');
    expect(traitInfo('burglar')).toMatchObject({ kind: 'Class', rule: expect.stringContaining('farthest enemy') });
    expect(traitInfo('ent')).toMatchObject({ kind: 'Origin', rule: 'Treebeard is Large.' });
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
    expect(rider).toMatchObject({ count: 0, units: 0, level: null, tone: null, crest: { gift: 'horse-lords', tier: 'gold' }, waiting: true });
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
    expect(byTrait.hobbit).toMatchObject({ count: 3, level: 0, tone: 'bronze', breakpoints: [2, 4, 6] });
    expect(byTrait.nazgul).toMatchObject({ count: 2, level: 0, tone: 'bronze' });
    expect(byTrait.burglar).toMatchObject({ count: 2, level: 0 });
    expect(byTrait.gondor).toMatchObject({ count: 1, level: null, tone: null });
    expect(byTrait.elf).toBeUndefined();
  });

  it('puts active traits first, by tone and then count, and the rest by count', () => {
    const elves: UnitId[] = ['legolas', 'haldir', 'elrond', 'galadriel'];
    const board = [...elves.map((id) => unit(id)), unit('treebeard'), unit('gimli'), unit('dain'), unit('frodo')];
    const rows = traitRows(board, []);
    const tones = rows.map((r) => r.tone);
    expect(rows[0]).toMatchObject({ trait: 'ent', tone: 'unique' });
    expect(rows.find((r) => r.trait === 'elf')).toMatchObject({ count: 4, level: 1, tone: 'gold' });
    expect(rows.find((r) => r.trait === 'dwarf')).toMatchObject({ count: 2, level: 0, tone: 'bronze' });
    const firstInactive = tones.indexOf(null);
    expect(tones.slice(firstInactive).every((t) => t === null)).toBe(true);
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
      ['frodo', [1], false],
      ['gimli', [1], true],
    ]);
    // Khamûl is a Nazgûl anyway, so the ring adds no tile for him.
    expect(units.filter((u) => u.id === 'khamul')).toEqual([expect.objectContaining({ nine: false, stars: [1, 1], onBoard: true })]);
    expect(units.filter((u) => u.onBoard).length).toBe(traitRows(board, []).find((r) => r.trait === 'nazgul')!.count);
    expect(traitUnits('dwarf', { board, bench }).find((u) => u.id === 'gimli')).toMatchObject({ stars: [1, 1], nine: false });
  });
});

describe("the compact layout's trait tracker", () => {
  it('gives how many count and the next breakpoint, or the top one once it is reached', () => {
    expect(traitProgress({ count: 1, breakpoints: [2, 4, 6] })).toBe('1/2');
    expect(traitProgress({ count: 2, breakpoints: [2, 4, 6] })).toBe('2/4');
    expect(traitProgress({ count: 3, breakpoints: [2, 4, 6] })).toBe('3/4');
    expect(traitProgress({ count: 6, breakpoints: [2, 4, 6] })).toBe('6/6');
    expect(traitProgress({ count: 7, breakpoints: [2, 4, 6] })).toBe('7/6');
    expect(traitProgress({ count: 1, breakpoints: [1] })).toBe('1/1');
  });
});
