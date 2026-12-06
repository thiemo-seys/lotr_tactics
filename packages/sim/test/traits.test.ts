import { describe, expect, it } from 'vitest';
import { onOwnHalf } from '../src/combat/abilities.js';
import { Fight, type CombatInput, type UnitState } from '../src/combat/combat.js';
import { finalDamage } from '../src/combat/damage.js';
import { abilityValue, combineModifiers } from '../src/combat/stats.js';
import { activeTrait, traitModifiers } from '../src/combat/traits.js';
import { UNITS, type UnitId } from '../src/data/units.js';
import { distance, fromOffset } from '../src/hex.js';
import type { Team } from '../src/types.js';
import { dashesOf, input, ofType, placed, stepTo } from './helpers.js';

function unitOf(fight: Fight, unitId: string, team: Team = 'A'): UnitState {
  return fight.state.units.find((u) => u.unitId === unitId && u.team === team)!;
}

/**
 * The first basic attack `attacker` lands, with the damage it should deal given its damage amp. With
 * `still`, everyone else is stunned until it lands, so nobody moves first.
 */
function firstHit(fightInput: CombatInput, attacker: UnitId, ampPct: number, still = false) {
  const fight = new Fight(fightInput);
  const source = unitOf(fight, attacker);
  if (still) for (const unit of fight.state.units) if (unit !== source) fight.applyStatus(unit.id, unit.id, { kind: 'stun', seconds: 1 });
  // Melee blows from tick 1 land on 8 (sim-spec 9).
  const events = stepTo(fight, 8);
  const hit = ofType(events, 'damage').find((e) => e.source === source.id && e.kind === 'attack')!;
  const target = fight.state.units[hit.target]!;
  const raw = (source.stats.attackDamage * (hit.crit ? source.stats.critDamagePct : 100)) / 100;
  return { amount: hit.amount, expected: finalDamage(raw, 'physical', target.stats, { ampPct, overtimePct: 100, reductionPct: 0 }) };
}

describe('trait levels and bonuses', () => {
  it('gives the values of the active level, or nothing', () => {
    // design.md section 4: Hobbit +100 / +250 / +450 Health.
    expect(activeTrait({ hobbit: 1 }, 'hobbit')).toMatchObject({ health: 250 });
    expect(activeTrait({}, 'hobbit')).toBeUndefined();
  });

  it('gives each static bonus at each breakpoint, only to units with the trait', () => {
    expect([0, 1, 2].map((level) => traitModifiers(UNITS.sam, { hobbit: level }, false).health)).toEqual([100, 250, 450]);
    expect(traitModifiers(UNITS.gimli, { hobbit: 2 }, false).health).toBe(0);
    expect([0, 1].map((level) => traitModifiers(UNITS.legolas, { elf: level }, false))).toMatchObject([
      { attackSpeedPct: 20, dodgePct: 0 },
      { attackSpeedPct: 45, dodgePct: 20 },
    ]);
    expect([0, 1].map((level) => traitModifiers(UNITS.gimli, { dwarf: level }, false).armor)).toEqual([30, 60]);
    expect([0, 1, 2].map((level) => traitModifiers(UNITS.merry, { burglar: level }, false).critDamagePct)).toEqual([20, 45, 75]);
    expect([0, 1, 2].map((level) => traitModifiers(UNITS.gandalf, { sorcerer: level }, false).abilityPower)).toEqual([20, 45, 80]);
    expect(traitModifiers(UNITS.legolas, { dwarf: 1, burglar: 2, sorcerer: 2 }, false)).toMatchObject({
      armor: 0,
      critDamagePct: 0,
      abilityPower: 0,
    });
  });

  it('gives the Gondor bonus to any ally in the front row, Gondor or not', () => {
    // design.md section 4: Gondor 2/3, +20 / +40 Armor and Magic Resist.
    expect([0, 1].map((level) => traitModifiers(UNITS.gimli, { gondor: level }, true))).toMatchObject([
      { armor: 20, magicResist: 20 },
      { armor: 40, magicResist: 40 },
    ]);
    expect(traitModifiers(UNITS.beregond, { gondor: 1 }, false)).toMatchObject({ armor: 0, magicResist: 0 });
    // A front-row Dwarf gets both.
    expect(traitModifiers(UNITS.gimli, { gondor: 0, dwarf: 0 }, true).armor).toBe(50);
  });

  it('adds bonuses together and keeps only the strongest slow and reduction', () => {
    expect(combineModifiers({ armor: 20, slowPct: 15 }, { armor: 30, slowPct: 30, armorReductionPct: 10 }, { slowPct: 25 })).toMatchObject({
      armor: 50,
      slowPct: 30,
      armorReductionPct: 10,
      attackDamagePct: 0,
    });
  });
});

describe('traits at combat start', () => {
  it('Hobbit: starts Hobbits at full Health, bonus included', () => {
    const fight = new Fight(input([placed('sam', 3, 3), placed('merry', 2, 3), placed('gimli', 0, 0)], [placed('eomer', 3, 3)]));
    for (const id of ['sam', 'merry']) {
      const hobbit = unitOf(fight, id);
      // 2 Hobbits: +100 Health (design.md section 4).
      expect(hobbit.stats.maxHealth).toBe(hobbit.base.maxHealth + 100);
      expect(hobbit.health).toBe(hobbit.stats.maxHealth);
    }
    expect(unitOf(fight, 'gimli').stats.maxHealth).toBe(unitOf(fight, 'gimli').base.maxHealth);
  });

  it('Gondor: front-row allies gain Armor and Magic Resist; the back row doesn’t', () => {
    // Beregond and Faramir: 2 Gondor units, the first breakpoint, +20.
    const fight = new Fight(input([placed('beregond', 3, 3), placed('gimli', 2, 3), placed('faramir', 3, 0)], [placed('eomer', 3, 3)]));
    for (const [id, bonus] of [
      ['beregond', 20],
      ['gimli', 20],
      ['faramir', 0],
    ] as const) {
      const unit = unitOf(fight, id);
      expect([unit.stats.armor, unit.stats.magicResist]).toEqual([unit.base.armor + bonus, unit.base.magicResist + bonus]);
    }
  });

  it('Guardian: Guardians start with a shield for 8 seconds', () => {
    const fight = new Fight(input([placed('sam', 3, 3), placed('beregond', 2, 3), placed('legolas', 0, 0)], [placed('eomer', 3, 3)]));
    const [sam, beregond] = [unitOf(fight, 'sam'), unitOf(fight, 'beregond')];
    // Beregond comes first in slot order.
    expect(ofType(fight.events, 'shield').map((e) => [e.source, e.target, e.amount, e.expiresTick])).toEqual([
      [beregond.id, beregond.id, 200, 240],
      [sam.id, sam.id, 200, 240],
    ]);
  });

  it.each([
    [2, 1],
    [4, 2],
    [6, 4],
  ])('Mordor: with %i Mordor units, spawns %i grunts, round-robin next to them in slot order', (orcCount, grunts) => {
    const orcs = (['grishnakh', 'gorbag', 'shagrat', 'gothmog', 'olog-hai', 'mouth-of-sauron'] as const).slice(0, orcCount);
    const fight = new Fight(input(orcs.map((id, col) => placed(id, col, 1)), [placed('gimli', 3, 3)]));
    const owners = fight.state.units.filter((u) => u.team === 'A' && !u.summon).sort((a, b) => a.slot - b.slot);
    const spawns = ofType(fight.events, 'spawn').filter((e) => e.summon);
    expect(spawns).toHaveLength(grunts);
    spawns.forEach((spawn, i) => {
      expect(spawn).toMatchObject({ tick: 0, unitId: 'orc-grunt', team: 'A', owner: owners[i % owners.length]!.id });
      expect(distance(spawn.hex, owners[i % owners.length]!.hex)).toBe(1);
      expect(onOwnHalf('A', spawn.hex)).toBe(true);
    });
  });

  it('Burglar: Burglars leap at tick 0 next to the farthest enemy, target it, gain Crit Damage, and act 3 ticks after landing', () => {
    // Haldir is on board (3, 7), axial (0, 7). Grishnákh, slot 0, leaps first: (3, 6) and (4, 6) are
    // both 3 from him, and (3, 6) comes first in the tie-break. Merry takes (4, 6), 3 from him.
    // They take their hexes at tick 0, land 5 ticks a hex later, on 15, and act on 18 (sim-spec 12.3).
    const fight = new Fight(input([placed('merry', 3, 3), placed('grishnakh', 2, 3)], [placed('gimli', 3, 3), placed('haldir', 3, 0)]));
    const haldir = unitOf(fight, 'haldir', 'B');
    const [merry, grishnakh] = [unitOf(fight, 'merry'), unitOf(fight, 'grishnakh')];
    const burglars = [merry, grishnakh];
    expect(dashesOf(fight.events)).toEqual([
      { type: 'dash', tick: 0, unit: grishnakh.id, from: fromOffset({ col: 2, row: 3 }), to: fromOffset({ col: 3, row: 6 }), departTick: 0, arriveTick: 15, kind: 'leap' },
      { type: 'dash', tick: 0, unit: merry.id, from: fromOffset({ col: 3, row: 3 }), to: fromOffset({ col: 4, row: 6 }), departTick: 0, arriveTick: 15, kind: 'leap' },
    ]);
    for (const burglar of burglars) {
      expect(distance(burglar.hex, haldir.hex)).toBe(1);
      expect(burglar.target).toBe(haldir.id);
      expect(burglar.stats.critDamagePct).toBe(160);
    }
    const events = stepTo(fight, 18);
    const acted = (e: (typeof events)[number]) => (e.type === 'attack' || e.type === 'move') && burglars.some((b) => b.id === e.unit);
    expect(events.filter((e) => acted(e) && e.tick < 18)).toEqual([]);
    expect(events.filter((e) => acted(e) && e.tick === 18)).toHaveLength(2);
  });
});

describe('traits during the fight', () => {
  it('Elf: Elves attack faster', () => {
    const fight = new Fight(input([placed('legolas', 3, 1), placed('haldir', 2, 1)], [placed('gimli', 3, 3)]));
    for (const id of ['legolas', 'haldir']) {
      const elf = unitOf(fight, id);
      expect(elf.stats.attackSpeed).toBeCloseTo(elf.base.attackSpeed * 1.2, 10);
    }
  });

  it('Dwarf: Dwarves gain Armor, and deal no more damage to Large units than to others', () => {
    // design.md section 4: the Dwarf trait is +30 / +60 Armor and the forge of Erebor; no amp against Large.
    const vsLarge = firstHit(input([placed('gimli', 3, 3), placed('dain', 0, 0)], [placed('treebeard', 3, 3)]), 'gimli', 0);
    expect(vsLarge.amount).toBe(vsLarge.expected);
    const vsSmall = firstHit(input([placed('gimli', 3, 3), placed('dain', 0, 0)], [placed('beregond', 3, 3)]), 'gimli', 0);
    expect(vsSmall.amount).toBe(vsSmall.expected);
    const gimli = unitOf(new Fight(input([placed('gimli', 3, 3), placed('dain', 0, 0)], [placed('beregond', 3, 3)])), 'gimli');
    expect(gimli.stats.armor).toBe(gimli.base.armor + 30);
  });

  it('Captain: a unit in an allied Captain’s file deals more damage; several Captains don’t stack; beside isn’t enough', () => {
    // Merry on (3, 3), axial (2, 3), fights Gimli with Balin and Boromir, both Captains (sim-spec 5, File).
    // Behind him on (3, 2) and (4, 2), axial (2, 2) and (3, 2): |2 dq + dr| is 1 for both, so he is
    // in both files, +10% once. The file is checked when the blow lands (sim-spec 12.3), so the
    // Captains are stunned until then, or they would walk out of it.
    const inBoth = firstHit(
      input([placed('merry', 3, 3), placed('balin', 3, 2), placed('boromir', 4, 2)], [placed('gimli', 3, 3)]),
      'merry',
      10,
      true,
    );
    expect(inBoth.amount).toBe(inBoth.expected);
    // Beside him in his row, next to him but in neither file: nothing.
    const beside = firstHit(input([placed('merry', 3, 3), placed('balin', 2, 3), placed('boromir', 4, 3)], [placed('gimli', 3, 3)]), 'merry', 0, true);
    expect(beside.amount).toBe(beside.expected);
    const alone = firstHit(input([placed('merry', 3, 3), placed('balin', 0, 0), placed('boromir', 6, 0)], [placed('gimli', 3, 3)]), 'merry', 0);
    expect(alone.amount).toBe(alone.expected);
  });

  it('Dark Lord: Mordor and Nazgûl allies deal more damage, others, Isengard among them, don’t', () => {
    const orc = firstHit(input([placed('grishnakh', 3, 3), placed('sauron', 0, 0)], [placed('gimli', 3, 3)]), 'grishnakh', 15);
    expect(orc.amount).toBe(orc.expected);
    const uruk = firstHit(input([placed('sharku', 3, 3), placed('sauron', 0, 0)], [placed('gimli', 3, 3)]), 'sharku', 0);
    expect(uruk.amount).toBe(uruk.expected);
    const hobbit = firstHit(input([placed('merry', 3, 3), placed('sauron', 0, 0)], [placed('gimli', 3, 3)]), 'merry', 0);
    expect(hobbit.amount).toBe(hobbit.expected);
  });

  it('Sorcerer: Sorcerers gain Ability Power, which scales their abilities', () => {
    // Radagast has Range 3 (design.md section 5): on (3, 1), axial (3, 1), he is 3 from Gimli on board
    // (3, 4), axial (1, 4).
    const fight = new Fight(input([placed('radagast', 3, 1), placed('elrond', 2, 0)], [placed('gimli', 3, 3)]));
    const radagast = unitOf(fight, 'radagast');
    expect(radagast.stats.abilityPower).toBe(120);
    Object.assign(radagast, { mana: radagast.base.maxMana });
    // Gimli stays on his hex, so the lob lands on him: 16 + 23 = 39 (sim-spec 10.6).
    const gimli = unitOf(fight, 'gimli', 'B');
    fight.applyStatus(gimli.id, gimli.id, { kind: 'stun', seconds: 2 });
    const hit = ofType(stepTo(fight, 39), 'damage').find((e) => e.source === radagast.id && e.kind === 'ability')!;
    expect(hit.tick).toBe(39);
    expect(hit.amount).toBe(finalDamage(abilityValue('D', 80, 2, 1, 120), 'magic', gimli.stats, { ampPct: 0, overtimePct: 100, reductionPct: 0 }));
  });

  it('Nazgûl: enemies near the Nazgûl aren’t slowed; only the strongest slow applies', () => {
    // The Nazgûl trait is Hunters of the Ring now, with no slow (design.md section 4).
    const fight = new Fight(input([placed('ringwraith', 3, 3), placed('khamul', 2, 3)], [placed('gimli', 3, 3), placed('haldir', 3, 0)]));
    const gimli = unitOf(fight, 'gimli', 'B');
    // Both Nazgûl are next to Gimli, a Bruiser: Attack Speed 0.65 (sim-spec 7.2).
    expect(gimli.stats.attackSpeed).toBe(gimli.base.attackSpeed);
    expect(gimli.base.attackSpeed).toBeCloseTo(0.65, 10);
    fight.applyStatus(0, gimli.id, { kind: 'slow', pct: 10, seconds: 3 });
    expect(gimli.stats.attackSpeed).toBeCloseTo(0.65 * 0.9, 10);
    fight.applyStatus(0, gimli.id, { kind: 'slow', pct: 30, seconds: 3 });
    expect(gimli.stats.attackSpeed).toBeCloseTo(0.65 * 0.7, 10);
    fight.applyStatus(0, gimli.id, { kind: 'slow', pct: 20, seconds: 3 });
    expect(gimli.stats.attackSpeed).toBeCloseTo(0.65 * 0.7, 10);
  });

  it('Archer: each attack gives an Archer a permanent Attack Speed stack, up to 15, counted in the next cooldown', () => {
    // Pippin has Range 3: on (3, 1), axial (3, 1), he is 3 from Gimli on board (3, 4), axial (1, 4).
    const fight = new Fight(input([placed('pippin', 3, 1), placed('gorbag', 4, 1)], [placed('gimli', 3, 3)]));
    const [pippin, gimli] = [unitOf(fight, 'pippin'), unitOf(fight, 'gimli', 'B')];
    // Gimli stands still behind a shield that outlasts the fight, so the Archers keep shooting.
    fight.applyStatus(gimli.id, gimli.id, { kind: 'stun', seconds: 45 });
    fight.addShield(gimli.id, gimli.id, 1_000_000, 45);
    while (!fight.isOver()) fight.step();
    const stacks = ofType(fight.events, 'status').filter((e) => e.target === pippin.id);
    expect(stacks).toHaveLength(15);
    expect(stacks[0]).toEqual({
      type: 'status',
      tick: 1,
      source: pippin.id,
      target: pippin.id,
      status: 'buff',
      stat: 'attackSpeedPct',
      value: 3,
      expiresTick: null,
      trait: 'archer',
    });
    // 1 + 30 / (0.75 × 1.03) = 39.8, then + 30 / (0.75 × 1.06) = 77.6.
    const attacks = ofType(fight.events, 'attack').filter((e) => e.unit === pippin.id);
    expect(attacks.slice(0, 3).map((e) => e.tick)).toEqual([1, 40, 78]);
    expect(attacks.length).toBeGreaterThan(15);
    // 15 stacks of 3%, and 14 full seconds of overtime by the last tick at 10% each.
    expect(pippin.stats.attackSpeed).toBeCloseTo(0.75 * (1 + 0.45 + 1.4), 10);
  });

  it('Rohan: when a unit falls, the living Rohan units gain Attack Speed for the rest of the fight', () => {
    // Háma and Éomer: 2 Rohan units, the first breakpoint, +5% a death (design.md section 4; more in
    // tide-of-battle.test.ts).
    const fallen = (ally: UnitId) => {
      const fight = new Fight(input([placed('hama', 3, 3), placed(ally, 0, 0)], [placed('gimli', 3, 3)]));
      Object.assign(unitOf(fight, 'hama'), { health: 1 });
      // Gimli's blow from tick 1 lands on 8 (sim-spec 9).
      const events = stepTo(fight, 8);
      return { fight, events: events.slice(events.findIndex((e) => e.type === 'death')) };
    };
    const { fight, events } = fallen('eomer');
    const [hama, eomer] = [unitOf(fight, 'hama'), unitOf(fight, 'eomer')];
    expect(events.slice(0, 2)).toEqual([
      { type: 'death', tick: 8, unit: hama.id, executedBy: null },
      expect.objectContaining({ type: 'status', tick: 8, target: eomer.id, status: 'buff', stat: 'attackSpeedPct', value: 5, expiresTick: null, trait: 'rohan' }),
    ]);
    expect(eomer.stats.attackSpeed).toBeCloseTo(eomer.base.attackSpeed * 1.05, 10);
    // Without the trait, nothing happens.
    expect(ofType(fallen('beregond').events, 'status')).toEqual([]);
  });

  it('Ent: Treebeard heals 2% of his max Health every second, up to max Health', () => {
    const fight = new Fight(input([placed('treebeard', 3, 0)], [placed('gimli', 3, 3)]));
    const [treebeard, gimli] = [unitOf(fight, 'treebeard'), unitOf(fight, 'gimli', 'B')];
    fight.applyStatus(gimli.id, gimli.id, { kind: 'stun', seconds: 45 });
    fight.applyStatus(gimli.id, gimli.id, { kind: 'untargetable', seconds: 45 });
    Object.assign(treebeard, { health: treebeard.stats.maxHealth - 30 });
    // 2% of 1,040 is 20.8, which rounds to 21; the second heal only has 9 left to restore.
    expect(ofType(stepTo(fight, 90), 'heal').map((e) => [e.tick, e.source, e.target, e.amount])).toEqual([
      [30, treebeard.id, treebeard.id, 21],
      [60, treebeard.id, treebeard.id, 9],
    ]);
  });
});
