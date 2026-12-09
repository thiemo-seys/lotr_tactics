import { COMPONENTS, GIFT_IDS, ITEM_IDS, MELEE_TEMPLATES, PITS, RING, TRAITS, UNITS, baseStats, createCombat, type CombatInput, type GiftId, type UnitId } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import type { AbilityPart } from '../src/abilities.js';
import { fightBoards } from '../src/boards.js';
import { meterRows } from '../src/meter.js';
import { TRAIT_COLOURS, huntNote } from '../src/traits.js';
import { tongsLines } from '../src/items.js';
import { ROLES, actionTip, fighterTip, giftBadgeTip, giftTip, itemTip, ownedUnitTip, ringTip, shopperOf, tongsTip, traitTip, unitTip, type UnitCard } from '../src/tips.js';

/** An ability's lines as plain sentences. */
const text = (lines: readonly (readonly AbilityPart[])[]) => lines.map((line) => line.map((p) => ('text' in p ? p.text : p.value)).join(''));

describe('tooltips', () => {
  it('lay out items: recipe, stats and effect from the item data', () => {
    expect(itemTip('sting', 'Drag onto a unit.')).toEqual({
      icon: { kind: 'item', id: 'sting' },
      title: 'Sting',
      subtitle: 'Blade + Cloak',
      tone: 'combined',
      recipe: ['blade', 'cloak'],
      stats: ['+15% Attack Damage', '+20 Magic Resist', '+25% Crit Chance'],
      body: [{ text: "The holder's abilities can crit." }],
      note: { text: 'Drag onto a unit.', reason: false },
    });
    for (const id of COMPONENTS) expect(itemTip(id)).toMatchObject({ subtitle: 'Component', tone: 'component', body: [] });
    expect(itemTip('narya').tone).toBe('ring-of-power');
    for (const id of ITEM_IDS) expect(JSON.stringify(itemTip(id))).not.toContain('undefined');
  });

  it('mark the One Ring’s drawbacks and colour it by tier', () => {
    const tip = ringTip(8);
    expect(tip).toMatchObject({ title: 'The One Ring', subtitle: 'Corruption 8 · Grip', tone: 'ring-grip' });
    expect(tip.body!.filter((l) => l.bad).length).toBe(2);
    expect(ringTip(0).body!.some((l) => l.bad)).toBe(false);
  });

  it("give Smith's Tongs their own chip and what they do, without their count or a hint", () => {
    expect(tongsTip()).toEqual({
      icon: { kind: 'tongs' },
      title: "Smith's Tongs",
      tone: 'tongs',
      body: tongsLines().map((text) => ({ text })),
    });
  });

  it("say why Smith's Tongs' empty place on their rack can't be used", () => {
    expect(tongsTip('You have none.')).toEqual({ ...tongsTip(), note: { text: 'You have none.', reason: true } });
  });

  it('give Gifts their tier and every effect', () => {
    expect(giftTip('wisdom-of-the-istari')).toMatchObject({
      icon: { kind: 'icon', name: 'tier-mithril' },
      subtitle: 'Mithril Gift of Lothlórien',
      tone: 'tier-mithril',
      body: [{ text: 'Your units gain +30 Ability Power.' }, { text: 'Your units start combat with 20 more mana.' }],
    });
    for (const id of GIFT_IDS) expect(giftTip(id).body!.length).toBeGreaterThan(0);
  });

  it('show each trait breakpoint and mark the active one', () => {
    const tip = traitTip('guardian', { count: 4, level: 1 });
    // The count is on the trait's row, so the subtitle gives the kind, and whose board it is if not the person's.
    expect(tip.subtitle).toBe('Class');
    expect(traitTip('guardian', { count: 2, level: 0 }, 'Bot 3').subtitle).toBe('Class · Bot 3\'s board');
    expect(traitTip('hobbit').subtitle).toBe('Origin');
    // An active trait's card wears the trait's own colour, whatever level it has reached.
    expect(tip).toMatchObject({ accent: TRAIT_COLOURS.guardian, icon: { kind: 'trait', trait: 'guardian', active: true } });
    expect(traitTip('guardian', { count: 2, level: 0 }).accent).toBe(TRAIT_COLOURS.guardian);
    // The level reached replaces those below it, which are passed; those above are still ahead.
    expect(tip.levels!.map((l) => [l.count, l.active, l.passed])).toEqual([
      [2, false, true],
      [4, true, false],
      [6, false, false],
    ]);
    expect(traitTip('guardian').levels!.every((l) => !l.active && !l.passed)).toBe(true);
    expect(traitTip('guardian', { count: 1, level: null }).levels!.every((l) => !l.passed)).toBe(true);
    expect(traitTip('hobbit', { count: 1, level: null })).toMatchObject({ icon: { active: false } });
    expect(traitTip('hobbit', { count: 1, level: null }).accent).toBeUndefined();
    // The sentence once, then each breakpoint's numbers.
    expect(tip.effect).toBe('Guardians start combat with a shield for 8 seconds.');
    expect(tip.levels!.map((l) => l.text)).toEqual(['200', '400', '700']);
    expect(traitTip('ent').effect).toBeUndefined();
    expect(traitTip('guardian').units).toBeUndefined();
    const units = [{ id: 'sam', name: 'Sam', cost: 1, stars: [1], onBoard: true, nine: false }] as const;
    expect(traitTip('hobbit', { count: 1, level: null }, null, units).units).toEqual(units);
  });

  it('name the person’s unit another player’s Nazgûl would hunt, or that there is none, only when asked', () => {
    const counted = { count: 2, level: 0, tone: 'bronze' } as const;
    const texts = (tip: ReturnType<typeof traitTip>) => tip.body!.map((p) => ('text' in p ? p.text : ''));
    const rule = texts(traitTip('nazgul', counted, 'Bot 3'));
    expect(rule).toHaveLength(1);
    expect(texts(traitTip('nazgul', counted, 'Bot 3', undefined, [huntNote({ unitId: 'gimli', star: 2, items: [] })]))).toEqual([...rule, 'Their Nazgûl would hunt your 2★ Gimli.']);
    expect(texts(traitTip('nazgul', counted, 'Bot 3', undefined, [huntNote(null)]))).toEqual([...rule, 'Their Nazgûl would find no prey on your board.']);
  });

  it('describe units by cost, role, traits and ability, in the shop', () => {
    for (const id of Object.keys(UNITS) as UnitId[]) {
      const def = UNITS[id];
      const tip = unitTip(id);
      const card = tip.unit!;
      expect(tip.tone).toBe(`cost-${def.cost}`);
      expect(card).toMatchObject({ portrait: id, name: def.name, role: ROLES[def.template], star: 1, cost: def.cost, ring: null, items: [], foot: [] });
      expect(card.livery).toMatch(/^#[0-9a-f]{6}$/);
      expect(card.traits.map((t) => t.trait)).toEqual([def.origin, ...def.classes]);
      expect(card.main.map((s) => s.label)).toEqual(['Health', 'Attack', 'Atk speed', baseStats(def, 1).range > 1 && MELEE_TEMPLATES.has(def.template) ? `Range ${baseStats(def, 1).range}` : 'Range']);
      expect(card.ability!.name).toBe(def.ability.name);
      expect(card.ability!.lines.length).toBeGreaterThan(0);
      expect(JSON.stringify(tip)).not.toMatch(/NaN|undefined/);
    }
    const legolas = unitTip('legolas').unit!;
    expect(legolas.main.map((s) => s.value)).toEqual(['720', '74', '0.75', '4']);
    expect(legolas.ability!.mana).toEqual({ now: 0, max: 60 });
    expect(legolas.ability!.lines[0]).toContainEqual({ value: '120', stars: ['120', '180', '270'], damage: 'physical' });
    // The role names the unit's stat template, not its class.
    expect(unitTip('eomer').unit!).toMatchObject({ role: 'Fighter' });
    expect(unitTip('elrond').unit!).toMatchObject({ role: 'Support' });
    // Long melee reads as melee, with its Range.
    expect(unitTip('eomer').unit!.main[3]).toEqual({ label: 'Range 2', value: 'Melee', change: null });
    expect(unitTip('treebeard').unit!.main[3]).toEqual({ label: 'Range 2', value: 'Melee', change: null });
    expect(unitTip('sauron').unit!.main[3]).toEqual({ label: 'Range 2', value: 'Melee', change: null });
    expect(unitTip('gimli').unit!.main[3]).toEqual({ label: 'Range', value: 'Melee', change: null });
  });

  it('tell a shopper the copies they own and what buying adds to their traits', () => {
    const elf = { id: 1, unitId: 'haldir', star: 1, items: [] } as const;
    const shopper = { owned: [1, 1] as const, board: [elf, null], gifts: [] };
    const card = unitTip('legolas', undefined, shopper).unit!;
    expect(card.foot).toEqual(['You own 2 · 1 more for 2★']);
    expect(card.traits[0]).toMatchObject({ trait: 'elf', count: '1→2', reaches: true });
    expect(card.traits[1]).toMatchObject({ trait: 'archer', count: '1→2', reaches: true });
    // A unit already on the board adds nothing to its traits.
    const again = unitTip('haldir', undefined, { owned: [1], board: [elf], gifts: [] }).unit!;
    expect(again.traits[0]).toMatchObject({ count: '1', reaches: false });
    expect(again.foot).toEqual(['You own 1 · 2 more for 2★']);
    expect(shopperOf({ board: [elf], bench: [{ ...elf, id: 2, star: 2 }], gifts: [] }, 'haldir').owned).toEqual([1, 2]);
  });

  it('show an owned unit at its star level with its items, and its ability at that level', () => {
    const plain = ownedUnitTip({ id: 1, unitId: 'gimli', star: 2, items: [] }).unit!;
    const base = baseStats(UNITS.gimli, 2);
    expect(plain).toMatchObject({ name: 'Gimli', star: 2, cost: 3, role: 'Bruiser', ring: null, foot: [] });
    expect(plain.main[0]).toEqual({ label: 'Health', value: base.maxHealth.toLocaleString('en-US'), change: null });
    expect(text(plain.ability!.lines)).toEqual(['Deals 405 physical damage to adjacent enemies; each enemy it kills gives it +15% Attack Damage for the rest of the fight.']);
    expect(plain.ability!.mana).toEqual({ now: base.startMana, max: base.maxMana });
    const armed = ownedUnitTip({ id: 1, unitId: 'gimli', star: 2, items: ['mail'] }, 3).unit!;
    expect(armed.more[0]).toMatchObject({ label: 'Armor', change: 'up' });
    expect(armed.items).toEqual(['mail']);
    expect(armed).toMatchObject({ ring: 3, foot: ['Bears the One Ring, at Corruption 3.'] });
    const dwarves = [
      { id: 1, unitId: 'gimli', star: 2, items: [] },
      { id: 2, unitId: 'dain', star: 1, items: [] },
    ] as const;
    const counted = ownedUnitTip(dwarves[0], null, { board: dwarves, gifts: [] }).unit!;
    expect(counted.traits[0]).toMatchObject({ trait: 'dwarf', count: '2', active: true });
    expect(counted.traits[1]).toMatchObject({ trait: 'guardian', count: '2', active: true });
    // A trait counted on the board but below its first breakpoint doesn't wear its colour.
    const alone = ownedUnitTip(dwarves[0], null, { board: [dwarves[0]], gifts: [] }).unit!;
    expect(alone.traits[0]).toMatchObject({ trait: 'dwarf', count: '1', active: false });
    expect(alone.traits[1]).toMatchObject({ trait: 'guardian', count: '1', active: false });
  });

  it('show a fighting unit as it is now, with what it has dealt and taken', () => {
    const combat = createCombat({
      seed: 1,
      stage: 2,
      teams: { A: [{ unitId: 'gimli', star: 1, col: 3, row: 3, items: [] }], B: [{ unitId: 'goblin', star: 1, col: 3, row: 3, items: [] }] },
    });
    for (let i = 0; i < 60 && !combat.isOver(); i++) combat.step();
    const [gimli, goblin] = combat.state.units;
    const card = fighterTip(gimli!, 'Gimli', combat.events).unit!;
    expect(card.vitals).toEqual({
      health: Math.ceil(gimli!.health),
      maxHealth: Math.round(gimli!.stats.maxHealth),
      shield: Math.round(gimli!.statuses.shield),
      mana: Math.floor(gimli!.mana),
      maxMana: gimli!.base.maxMana,
    });
    expect(card.main.map((s) => s.label)).toEqual(['Attack', 'Atk speed', 'Ability pw.', 'Range']);
    expect(card.ability!.name).toBe('And my axe!');
    const dealt = meterRows(combat.events, 'A', 'dealt')[0]!.total;
    expect(card.foot[0]).toContain(`${Math.round(dealt).toLocaleString('en-US')} dealt`);
    // Without the fight's events there is nothing to tally.
    expect(fighterTip(gimli!, 'Gimli').unit!.foot).toEqual([]);
    const monster = fighterTip(goblin!, 'Moria goblin').unit!;
    expect(monster).toMatchObject({ role: 'Monster', star: null, cost: null, portrait: null, traits: [] });
  });

  it('mark only what buffs and statuses changed since a fighting unit spawned, and show its statuses', () => {
    // Mail and the Dwarf trait raise Gimli's Armor before the fight: no mark at its start.
    const combat = createCombat({
      seed: 3,
      stage: 2,
      teams: {
        A: [
          { unitId: 'gimli', star: 1, col: 3, row: 3, items: ['mail'] },
          { unitId: 'dain', star: 1, col: 2, row: 3, items: [] },
        ],
        B: [{ unitId: 'goblin', star: 1, col: 3, row: 3, items: [] }],
      },
    });
    const gimli = combat.state.units[0]!;
    const start = { ...gimli.stats };
    expect(gimli.stats.armor).toBeGreaterThan(gimli.base.armor);
    const card = fighterTip(gimli, 'Gimli', combat.events, start).unit!;
    expect([...card.main, ...card.more].every((s) => s.change === null)).toBe(true);
    // Slower than at the start reads as lowered; more Armor as raised.
    const slowed = fighterTip(gimli, 'Gimli', combat.events, { ...start, attackSpeed: start.attackSpeed + 0.2, armor: start.armor - 10 }).unit!;
    expect(slowed.main[1]).toMatchObject({ label: 'Atk speed', change: 'down' });
    expect(slowed.more[0]).toMatchObject({ label: 'Armor', change: 'up' });
    // A 2★ Gandalf stuns the Orcs round his target.
    const fight = createCombat({
      seed: 3,
      stage: 2,
      teams: {
        A: [{ unitId: 'gandalf', star: 2, col: 3, row: 3, items: [] }],
        B: [
          { unitId: 'lurtz', star: 1, col: 3, row: 3, items: [] },
          { unitId: 'sharku', star: 1, col: 2, row: 3, items: [] },
          { unitId: 'ugluk', star: 1, col: 4, row: 3, items: [] },
        ],
      },
    });
    let stunned = null;
    for (let i = 0; i < 400 && stunned === null && !fight.isOver(); i++) {
      fight.step();
      stunned = fight.state.units.find((u) => u.alive && u.statuses.has('stun')) ?? null;
    }
    expect(stunned).not.toBeNull();
    expect(fighterTip(stunned!, 'Stunned').unit!.statuses).toContainEqual({ icon: 'stun', text: 'Stunned' });
  });

  it('show a silenced unit, and a taunted one with its taunter’s name, from combat.state', () => {
    // The control preset against the rohirrim preset, seed 4: Legolas (13) is silenced on 123, and Boromir (0)
    // taunts Háma (8) from 155 to 215.
    const fight = createCombat({ seed: 4, stage: 2, teams: fightBoards('control', 'rohirrim', 4) });
    while (fight.tick < 123) fight.step();
    const legolas = fight.state.units[13]!;
    expect(legolas.unitId).toBe('legolas');
    expect(fighterTip(legolas, 'Legolas', fight.events).unit!.statuses).toEqual([{ icon: 'silence', text: 'Silenced' }]);
    while (fight.tick < 155) fight.step();
    const hama = fight.state.units[8]!;
    expect(hama.taunter).toBe(0);
    expect(fighterTip(hama, 'Háma', fight.events).unit!.statuses).toEqual([{ icon: 'taunt', text: 'Taunted by Boromir' }]);
    while (fight.tick < 215) fight.step();
    expect(fighterTip(hama, 'Háma', fight.events).unit!.statuses).toEqual([]);
  });

  it('show a unit in Despair with its percent', () => {
    // The shadow preset against the traits preset, seed 4: the Mouth of Sauron plunges the Ringwraith (12) into
    // Despair of 25% on 167.
    const fight = createCombat({ seed: 4, stage: 2, teams: fightBoards('shadow', 'traits', 4) });
    while (fight.tick < 167) fight.step();
    const wraith = fight.state.units[12]!;
    expect(wraith.unitId).toBe('ringwraith');
    expect(fighterTip(wraith, 'Ringwraith', fight.events).unit!.statuses).toContainEqual({ icon: 'despair', text: 'In Despair: deals 25% less damage' });
  });

  it('show a unit with Grace, its giver and the heal it holds', () => {
    // The gaps preset against the control preset, seed 10: Arwen graces Gimli (1) on 286, holding a heal of 345.
    const fight = createCombat({ seed: 10, stage: 2, teams: fightBoards('gaps', 'control', 10) });
    while (fight.tick < 286) fight.step();
    const gimli = fight.state.units[1]!;
    expect(fighterTip(gimli, 'Gimli', fight.events).unit!.statuses).toContainEqual({ icon: 'grace', text: 'Grace from Arwen: survives fatal damage at 1 Health, then heals 345' });
  });

  it('say three 1★ copies make a 2★ once the fight ends, while they wait on the board', () => {
    const board = { owned: [1, 1, 1] as const, board: [], gifts: [] };
    expect(unitTip('sam', undefined, board).unit!.foot).toEqual(['You own 3 · they make a 2★ once the fight ends']);
    expect(unitTip('sam', undefined, { ...board, owned: [1, 1, 1, 1] }).unit!.foot).toEqual(['You own 4 · 2 more for 2★']);
    expect(unitTip('sam', undefined, { ...board, owned: [2] }).unit!.foot).toEqual(['You own 1']);
  });

  it('count the caster among allies of its own origin in every unit card', () => {
    // Gothmog is Mordor, so his buff on Mordor allies around him includes himself.
    const line = 'Gives itself and Mordor allies within 2 hexes +25% Attack Damage for 5s.';
    expect(text(unitTip('gothmog').unit!.ability!.lines)).toContain(line);
    expect(text(ownedUnitTip({ id: 1, unitId: 'gothmog', star: 1, items: [] }).unit!.ability!.lines)).toContain(line);
    const combat = createCombat({
      seed: 1,
      stage: 2,
      teams: { A: [{ unitId: 'gothmog', star: 1, col: 3, row: 3, items: [] }], B: [{ unitId: 'goblin', star: 1, col: 3, row: 3, items: [] }] },
    });
    expect(text(fighterTip(combat.state.units[0]!, 'Gothmog').unit!.ability!.lines)).toContain(line);
  });

  it('give a disabled action its reason', () => {
    expect(actionTip('Reroll', 'New units in the shop.', 'Not enough gold.', 'D')).toEqual({
      title: 'Reroll',
      body: [{ text: 'New units in the shop.' }],
      key: 'D',
      note: { text: 'Not enough gold.', reason: true },
    });
    expect(actionTip('Ready', 'End planning.', null).note).toBeUndefined();
  });
});

describe("unit cards' Gift parts and amp", () => {
  const gimli = { id: 1, unitId: 'gimli', star: 1, items: [] } as const;
  const legolas = { id: 2, unitId: 'legolas', star: 1, items: [] } as const;
  const front = { row: 3, col: 3 };
  const back = { row: 0, col: 3 };
  const owner = (gifts: GiftId[]) => ({ board: [gimli, legolas], gifts });
  const stat = (card: UnitCard, label: string) => [...card.main, ...card.more].find((s) => s.label === label);

  it('count the Gifts that reach a board unit’s row, with their part after each stat, in its own units', () => {
    const base = baseStats(UNITS.gimli, 1);
    const card = ownedUnitTip(gimli, null, owner(['beorns-honey', 'shield-wall', 'swift-as-the-wind']), front).unit!;
    expect(stat(card, 'Health')).toEqual({ label: 'Health', value: (base.maxHealth + 120).toLocaleString('en-US'), change: null, gift: { value: '+120', tier: 'silver' } });
    expect(stat(card, 'Armor')).toMatchObject({ value: String(base.armor + 20), gift: { value: '+20', tier: 'silver' } });
    expect(stat(card, 'MR')!.gift).toEqual({ value: '+20', tier: 'silver' });
    // +10% Attack Speed shows in Attack Speed's own units.
    expect(stat(card, 'Atk speed')!.gift).toEqual({ value: `+${(base.attackSpeed / 10).toFixed(2)}`, tier: 'silver' });
    expect(stat(card, 'Attack')!.gift).toBeUndefined();
    // In the back row, Shield Wall doesn't reach it, and High Ground does.
    const behind = ownedUnitTip(gimli, null, owner(['shield-wall', 'high-ground']), back).unit!;
    expect(stat(behind, 'Armor')!.gift).toBeUndefined();
    expect(stat(behind, 'Attack')!.gift).toMatchObject({ tier: 'silver' });
  });

  it('give a bench unit none, and keep items green', () => {
    const bench = ownedUnitTip(gimli, null, owner(['beorns-honey', 'march-of-the-ents']), { bench: 0 }).unit!;
    expect([...bench.main, ...bench.more].every((s) => s.gift === undefined)).toBe(true);
    const armed = ownedUnitTip({ ...gimli, items: ['mail'] }, null, owner(['shield-wall', 'march-of-the-ents']), front).unit!;
    // Mail raised the Armor, so it stays green, with the Gifts' part in the highest tier's colour.
    expect(stat(armed, 'Armor')).toMatchObject({ change: 'up', gift: { value: '+50', tier: 'mithril' } });
    expect(stat(armed, 'Health')).toMatchObject({ change: null, gift: { value: '+300', tier: 'mithril' } });
  });

  it('end the small strip with the amp, when there is one, and the Gifts’ part of it', () => {
    expect(stat(ownedUnitTip(gimli, null, owner([]), front).unit!, 'Amp')).toBeUndefined();
    // The Last Alliance's 8%, and The Fellowship's 4% for each of the board's two origins.
    const amped = ownedUnitTip(gimli, null, owner(['last-alliance', 'fellowship']), front).unit!;
    expect(amped.more.at(-1)).toEqual({ label: 'Amp', value: '16%', change: null, gift: { value: '+16%', tier: 'mithril' } });
    // On the bench, the team's amps don't count; the One Ring's on its bearer does, without a Gift's part.
    expect(stat(ownedUnitTip(gimli, null, owner(['last-alliance']), { bench: 0 }).unit!, 'Amp')).toBeUndefined();
    expect(stat(ownedUnitTip(gimli, 3, owner(['last-alliance']), { bench: 0 }).unit!, 'Amp')).toEqual({ label: 'Amp', value: `${3 * RING.damagePctPerCorruption}%`, change: null });
    // Dark Lord on a Mordor unit, and the Nine with the One Ring's Corruption.
    const gorbag = { id: 3, unitId: 'gorbag', star: 1, items: [] } as const;
    const sauron = { id: 4, unitId: 'sauron', star: 1, items: [] } as const;
    const dark = ownedUnitTip(gorbag, null, { board: [gorbag, sauron], gifts: [] }, front).unit!;
    expect(stat(dark, 'Amp')).toEqual({ label: 'Amp', value: `${TRAITS['dark-lord'].levels[0]!.damageAmpPct}%`, change: null });
    expect(stat(ownedUnitTip(gimli, null, owner([]), front).unit!, 'Amp')).toBeUndefined();
    const wraith = { ...gimli, items: ['ring-of-the-nine'] } as const;
    expect(stat(ownedUnitTip(wraith, null, owner([]), front, 4).unit!, 'Amp')!.value).toBe('20%');
  });

  it('add the breeding pits’ amp on an Isengard unit while the trait is active, and none without', () => {
    const lurtz = { id: 5, unitId: 'lurtz', star: 1, items: [] } as const;
    const sharku = { id: 6, unitId: 'sharku', star: 1, items: [] } as const;
    const active = ownedUnitTip(lurtz, null, { board: [lurtz, sharku], gifts: [], pitsStacks: 4 }, front).unit!;
    expect(stat(active, 'Amp')).toEqual({ label: 'Amp', value: `${4 * PITS.ampPctPerStack}%`, change: null });
    // One Isengard unit: the trait isn't active, so the stacks wait.
    expect(stat(ownedUnitTip(lurtz, null, { board: [lurtz, gimli], gifts: [], pitsStacks: 4 }, front).unit!, 'Amp')).toBeUndefined();
    // Not an Isengard unit, and on the bench.
    expect(stat(ownedUnitTip(gimli, null, { board: [lurtz, sharku, gimli], gifts: [], pitsStacks: 4 }, front).unit!, 'Amp')).toBeUndefined();
    expect(stat(ownedUnitTip(lurtz, null, { board: [lurtz, sharku], gifts: [], pitsStacks: 4 }, { bench: 0 }).unit!, 'Amp')).toBeUndefined();
    // In a fight, from its team's stacks.
    const input = {
      seed: 1,
      stage: 2,
      teams: { A: [{ unitId: 'lurtz', star: 1, col: 3, row: 0, items: [] }, { unitId: 'sharku', star: 1, col: 3, row: 3, items: [] }], B: [{ unitId: 'goblin', star: 1, col: 3, row: 3, items: [] }] },
      pits: { A: 4, B: 0 },
    } as const satisfies CombatInput;
    const combat = createCombat(input);
    expect(stat(fighterTip(combat.state.units[0]!, 'Lurtz', combat.events, combat.state.units[0]!.stats, input).unit!, 'Amp')!.value).toBe(`${4 * PITS.ampPctPerStack}%`);
  });

  it('show a fighting unit’s Gift part from the row it started in, and its amp', () => {
    const input = {
      seed: 1,
      stage: 2,
      teams: { A: [{ unitId: 'gimli', star: 1, col: 3, row: 3, items: [] }, { unitId: 'legolas', star: 1, col: 3, row: 0, items: [] }], B: [{ unitId: 'goblin', star: 1, col: 3, row: 3, items: [] }] },
      gifts: { A: ['shield-wall', 'lore-of-the-wise', 'fellowship'], B: [] },
    } as const satisfies CombatInput;
    const combat = createCombat(input);
    const [front, back] = combat.state.units;
    const card = fighterTip(front!, 'Gimli', combat.events, front!.stats, input).unit!;
    expect(stat(card, 'Armor')!.gift).toEqual({ value: '+20', tier: 'silver' });
    expect(stat(card, 'Ability pw.')!.gift).toEqual({ value: '+15', tier: 'silver' });
    expect(stat(card, 'Amp')).toEqual({ label: 'Amp', value: '8%', change: null, gift: { value: '+8%', tier: 'mithril' } });
    const behind = fighterTip(back!, 'Legolas', combat.events, back!.stats, input).unit!;
    expect(stat(behind, 'Armor')!.gift).toBeUndefined();
    // A monster and a card without the fight's input have none.
    expect([...fighterTip(front!, 'Gimli', combat.events).unit!.more].some((s) => s.gift !== undefined)).toBe(false);
  });
});

describe('Gift tooltips', () => {
  it('end with what a random Gift drew, from its record', () => {
    const record = { gift: 'pocketses', gold: 0, xp: 0, rerolls: 0, items: ['blade', 'bow'], units: [] } as const;
    expect(giftTip('pocketses', record).drawn).toEqual({ items: ['blade', 'bow'], units: [] });
    expect(giftTip('bilbos-purse', { ...record, gift: 'bilbos-purse', gold: 12, items: [] }).drawn).toBeUndefined();
    expect(giftTip('pocketses').drawn).toBeUndefined();
  });

  it("name each Gift a HUD badge stands for, with its effect", () => {
    expect(giftBadgeTip({ piece: 'gold', tier: 'gold', gifts: ['treasure-of-erebor'] })).toEqual(giftTip('treasure-of-erebor'));
    const tip = giftBadgeTip({ piece: 'level', tier: 'mithril', gifts: ['road-goes-ever-on', 'mirror-of-galadriel'] });
    expect(tip).toMatchObject({ tone: 'tier-mithril' });
    expect(tip.body!.map((l) => l.text)).toEqual([
      'The Road Goes Ever On: Gain 2 more XP every round.',
      'Mirror of Galadriel: Your shop rolls with the odds of one level higher.',
    ]);
  });
});
