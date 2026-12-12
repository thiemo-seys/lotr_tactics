import { describe, expect, it } from 'vitest';
import { boardUnits, type Unit } from '../src/combat/fighters.js';
import { buff, heal, itemDamage, shield, status, type UnitsFor } from '../src/combat/happenings.js';
import {
  attackMana,
  attackStacks,
  castHeals,
  critsAbilities,
  extraAttacks,
  healsFromDamage,
  healsOnCast,
  itemsAtStart,
  itemsEachSecond,
  killBuffs,
  lowHealthEffects,
  openingStuns,
  opensWithStun,
  reflections,
} from '../src/combat/item-effects.js';
import { toTicks } from '../src/combat/time.js';
import { ITEMS, type ItemEffect, type ItemId } from '../src/data/items.js';
import type { Selector, UnitId } from '../src/data/units.js';
import { placed } from './helpers.js';

function effectOf<K extends ItemEffect['kind']>(item: ItemId, kind: K): Extract<ItemEffect, { kind: K }> {
  const { effect } = ITEMS[item];
  if (effect?.kind !== kind) throw new Error(`${item} has no ${kind} effect.`);
  return effect as Extract<ItemEffect, { kind: K }>;
}

function board(holder: UnitId, items: readonly ItemId[]): { holder: Unit; ally: Unit; near: Unit; far: Unit } {
  const { units } = boardUnits([placed(holder, 3, 3, 1, items), placed('sam', 2, 3), placed('merry', 3, 2), placed('pippin', 4, 2)], [], 1, 0);
  const [unit, ally, near, far] = units as [Unit, Unit, Unit, Unit];
  Object.assign(near, { team: 'B', hex: { q: unit.hex.q, r: unit.hex.r + 1 } });
  Object.assign(far, { team: 'B', hex: { q: unit.hex.q, r: unit.hex.r + 2 } });
  return { holder: unit, ally, near, far };
}

const chosen = (byKind: Partial<Record<Selector['kind'], readonly Unit[]>>): UnitsFor => (_unit, selector) => byKind[selector.kind] ?? [];

describe('items at combat start (sim-spec 6.2, step 4, and 12.4)', () => {
  it('gives the shields, buffs and stun immunity of the items a unit holds, in the order it holds them', () => {
    const { holder, ally } = board('gimli', ['kings-banner', 'star-of-elendil', 'miruvor']);
    const star = effectOf('star-of-elendil', 'startShield');
    const banner = effectOf('kings-banner', 'startBuff');
    const miruvor = effectOf('miruvor', 'startStunImmune');
    expect(itemsAtStart(holder, chosen({ alliesWithin: [holder, ally] }))).toEqual([
      buff(holder, holder, banner.stat, banner.amount),
      buff(holder, ally, banner.stat, banner.amount),
      shield(holder, holder, star.amount, star.seconds),
      shield(holder, ally, star.amount, star.seconds),
      status(holder, holder, { kind: 'stunImmune', seconds: miruvor.seconds }),
    ]);
  });

  it('pulses Nenya’s shield at the start, stronger on the kin its ring names', () => {
    const nenya = effectOf('nenya', 'shieldPulse');
    const kinPct = ITEMS.nenya.ringOfPower!.kin!.pct;
    const elf = board('haldir', ['nenya']);
    const dwarf = board('gimli', ['nenya']);
    expect(itemsAtStart(elf.holder, chosen({ alliesWithin: [elf.ally] }))).toEqual([
      shield(elf.holder, elf.ally, (nenya.amount * kinPct) / 100, nenya.seconds),
    ]);
    expect(itemsAtStart(dwarf.holder, chosen({ alliesWithin: [dwarf.ally] }))).toEqual([shield(dwarf.holder, dwarf.ally, nenya.amount, nenya.seconds)]);
  });

  it('gives nothing for items that act later, or for no items', () => {
    expect(itemsAtStart(board('gimli', ['anduril', 'elven-cloak', 'elven-rope']).holder, chosen({}))).toEqual([]);
    expect(itemsAtStart(board('gimli', []).holder, chosen({}))).toEqual([]);
  });
});

describe('Elven Rope (sim-spec 6.2, step 8)', () => {
  it('stuns the farthest enemy once for each Rope, and nobody with no enemy to choose', () => {
    const { holder, far } = board('gimli', ['elven-rope', 'elven-rope']);
    const stun = status(holder, far, { kind: 'stun', seconds: effectOf('elven-rope', 'startStun').seconds });
    expect(opensWithStun(holder)).toBe(true);
    expect(openingStuns(holder, chosen({ farthestEnemy: [far] }))).toEqual([stun, stun]);
    expect(openingStuns(holder, chosen({}))).toEqual([]);
    expect(opensWithStun(board('gimli', ['miruvor']).holder)).toBe(false);
  });
});

describe('items each second (sim-spec 6.4, step 3, and 12.4, 12.7)', () => {
  it('heals, pulses and burns in the order the unit holds its items, each pulse on its own seconds', () => {
    const { holder, ally, near } = board('gimli', ['dragon-helm', 'vilya', 'elven-cloak']);
    const burn = effectOf('dragon-helm', 'burn');
    const vilya = effectOf('vilya', 'healPulse');
    const cloak = effectOf('elven-cloak', 'regen');
    const unitsFor = chosen({ adjacentEnemies: [near], lowestHealthPctAllies: [ally] });
    const burnt = itemDamage(holder, near, (holder.stats.maxHealth * burn.maxHealthPct) / 100, 'magic');
    const regen = heal(holder, holder, (holder.stats.maxHealth * cloak.maxHealthPct) / 100);
    const off = toTicks(vilya.everySeconds) - toTicks(1);
    expect([...itemsEachSecond(holder, off, unitsFor)]).toEqual([burnt, regen]);
    expect([...itemsEachSecond(holder, toTicks(vilya.everySeconds), unitsFor)]).toEqual([burnt, heal(holder, ally, vilya.amount), regen]);
  });

  it('picks a heal pulse’s ally once what came before has been applied', () => {
    const { holder, ally } = board('gimli', ['elven-cloak', 'vilya']);
    let lowest = ally;
    const each = itemsEachSecond(holder, toTicks(effectOf('vilya', 'healPulse').everySeconds), (_unit, selector) =>
      selector.kind === 'lowestHealthPctAllies' ? [lowest] : [],
    );
    expect(each.next().value).toMatchObject({ kind: 'heal', target: holder });
    lowest = holder;
    expect(each.next().value).toMatchObject({ kind: 'heal', target: holder, amount: effectOf('vilya', 'healPulse').amount });
    expect(each.next().done).toBe(true);
  });

  it('pulses Nenya’s shield on the allies within its radius', () => {
    const { holder, ally } = board('gimli', ['nenya']);
    const nenya = effectOf('nenya', 'shieldPulse');
    const within: UnitsFor = (_unit, selector) => (selector.kind === 'alliesWithin' && selector.radius === nenya.radius ? [holder, ally] : []);
    expect([...itemsEachSecond(holder, toTicks(nenya.everySeconds), within)]).toEqual([
      shield(holder, holder, nenya.amount, nenya.seconds),
      shield(holder, ally, nenya.amount, nenya.seconds),
    ]);
    expect([...itemsEachSecond(holder, toTicks(nenya.everySeconds) + toTicks(1), within)]).toEqual([]);
  });
});

describe('items as a basic attack fires (sim-spec 9 and 12.4)', () => {
  it('Palantír adds its mana for each copy', () => {
    expect(attackMana(board('gimli', ['palantir', 'palantir']).holder)).toBe(2 * effectOf('palantir', 'manaOnAttack').amount);
    expect(attackMana(board('gimli', []).holder)).toBe(0);
  });

  it('Grond stacks its buff on each attack up to its most', () => {
    const { holder } = board('gimli', ['grond']);
    const grond = effectOf('grond', 'stackOnAttack');
    const stacks = Array.from({ length: grond.maxStacks + 3 }, () => attackStacks(holder)).flat();
    expect(stacks).toEqual(Array.from({ length: grond.maxStacks }, () => buff(holder, holder, grond.stat, grond.amount)));
  });

  it('Bow of the Galadhrim fires at the nearest other enemies in range, one for each Bow', () => {
    const { holder, ally, near, far } = board('legolas', ['galadhrim-bow', 'galadhrim-bow']);
    const { damagePct } = effectOf('galadhrim-bow', 'extraAttack');
    Object.assign(ally, { team: 'B', hex: { q: holder.hex.q + 1, r: holder.hex.r } });
    const nearest = chosen({ nearestEnemies: [near, ally, far] });
    expect(extraAttacks(holder, near, nearest)).toEqual([{ target: ally, damagePct }, { target: far, damagePct }]);
    far.hex = { q: far.hex.q, r: holder.hex.r + holder.stats.range + 1 };
    expect(extraAttacks(holder, near, nearest)).toEqual([{ target: ally, damagePct }]);
    expect(extraAttacks(holder, near, chosen({ nearestEnemies: [near] }))).toEqual([]);
    expect(extraAttacks(board('legolas', []).holder, near, nearest)).toEqual([]);
  });
});

describe('items as damage is dealt (sim-spec 9.1 and 12.4)', () => {
  it('Oakenshield deals its share of an attack’s damage back as magic damage, and nothing for none', () => {
    const { holder, near } = board('gimli', ['oakenshield']);
    expect(reflections(holder, near, 200)).toEqual([itemDamage(holder, near, (200 * effectOf('oakenshield', 'reflect').pct) / 100, 'magic')]);
    expect(reflections(holder, near, 0)).toEqual([]);
    expect(reflections(near, holder, 200)).toEqual([]);
  });

  it('Glamdring heals its holder for its share of the damage', () => {
    const { holder, ally } = board('gimli', ['glamdring']);
    expect(healsFromDamage(holder, 150)).toEqual([heal(holder, holder, (150 * effectOf('glamdring', 'healOnDamage').pct) / 100)]);
    expect(healsFromDamage(ally, 150)).toEqual([]);
  });

  it('Orcrist and Herugrim act once, below their share of Health, in the order held', () => {
    const { holder } = board('gimli', ['orcrist', 'herugrim']);
    const orcrist = effectOf('orcrist', 'lowHealth');
    const herugrim = effectOf('herugrim', 'lowHealth');
    holder.health = (holder.stats.maxHealth * orcrist.belowPct) / 100;
    expect([...lowHealthEffects(holder)]).toEqual([]);
    holder.health -= 1;
    expect([...lowHealthEffects(holder)]).toEqual([
      status(holder, holder, { kind: 'untargetable', seconds: orcrist.untargetableSeconds! }),
      buff(holder, holder, orcrist.buff.stat, orcrist.buff.amount),
      shield(holder, holder, (holder.stats.maxHealth * herugrim.shield!.maxHealthPct) / 100, herugrim.shield!.seconds),
      buff(holder, holder, herugrim.buff.stat, herugrim.buff.amount),
    ]);
    expect([...lowHealthEffects(holder)]).toEqual([]);
  });

  it('Andúril buffs a living holder for a kill', () => {
    const { holder } = board('gimli', ['anduril']);
    const anduril = effectOf('anduril', 'buffOnKill');
    expect(killBuffs(holder)).toEqual([buff(holder, holder, anduril.stat, anduril.amount)]);
    holder.alive = false;
    expect(killBuffs(holder)).toEqual([]);
  });
});

describe('items and abilities (sim-spec 10.6 and 12.4)', () => {
  it('Athelas heals the ally with the least Health, chosen heal by heal', () => {
    const { holder, ally } = board('gimli', ['athelas', 'athelas']);
    const { amount } = effectOf('athelas', 'healOnCast');
    expect(healsOnCast(holder)).toBe(true);
    expect(healsOnCast(ally)).toBe(false);
    let lowest = ally;
    const heals = castHeals(holder, () => [lowest]);
    expect(heals.next().value).toEqual(heal(holder, ally, amount));
    lowest = holder;
    expect(heals.next().value).toEqual(heal(holder, holder, amount));
    expect(heals.next().done).toBe(true);
    expect([...castHeals(holder, chosen({}))]).toEqual([]);
  });

  it('Sting lets its holder’s abilities crit', () => {
    expect(critsAbilities(board('gimli', ['sting']).holder)).toBe(true);
    expect(critsAbilities(board('gimli', ['blade']).holder)).toBe(false);
  });
});
