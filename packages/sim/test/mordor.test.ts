import { describe, expect, it } from 'vitest';
import { Fight, type CombatInput, type PlacedUnit, type UnitState } from '../src/combat/combat.js';
import type { CombatEvent } from '../src/combat/events.js';
import { ampSourceOf } from '../src/combat/fighters.js';
import { standingAmpPct } from '../src/combat/modifiers.js';
import type { ItemId } from '../src/data/items.js';
import { TRAITS, type OriginId } from '../src/data/traits.js';
import { SUMMONS, type UnitId } from '../src/data/units.js';
import { fromOffset, type Hex } from '../src/hex.js';
import type { Star, Team } from '../src/types.js';
import { input, ofType, placed, statusesOf, stepTo } from './helpers.js';

const at = (col: number, row: number): Hex => fromOffset({ col, row });
const a = (unitId: string, col: number, row: number, items: readonly ItemId[] = [], star: Star = 1): PlacedUnit => placed(unitId as UnitId, col, row, star, items);
const b = (unitId: string, col: number, row: number, items: readonly ItemId[] = [], star: Star = 1): PlacedUnit => placed(unitId as UnitId, 6 - col, 7 - row, star, items);

function unitOf(fight: Fight, unitId: string, team: Team): UnitState {
  return fight.state.units.find((u) => u.unitId === unitId && u.team === team)!;
}

function stunUntil(fight: Fight, unit: UnitState, tick: number): void {
  fight.applyStatus(unit.id, unit.id, { kind: 'stun', seconds: (tick - fight.tick) / 30 });
}

function fill(unit: UnitState): void {
  Object.assign(unit, { mana: unit.base.maxMana });
}

function abilityHits(events: readonly CombatEvent[], source: UnitState): [number, number, number][] {
  return ofType(events, 'damage').flatMap((e) => (e.source === source.id && e.kind === 'ability' ? [[e.tick, e.target, e.amount]] : []));
}

function casting(casterId: string, fightInput: CombatInput) {
  const fight = new Fight(fightInput);
  const caster = unitOf(fight, casterId, 'A');
  for (const unit of fight.state.units) if (unit !== caster) stunUntil(fight, unit, 400);
  fill(caster);
  return { fight, caster };
}

const traitTable = TRAITS as unknown as Readonly<Record<string, { readonly breakpoints: readonly number[]; readonly levels: readonly Readonly<Record<string, number>>[] } | undefined>>;

const darkLordAmp = (origin: string | null, items: readonly ItemId[] = []): number =>
  standingAmpPct(ampSourceOf(origin as OriginId | null, items, null), { traits: { 'dark-lord': 0 }, giftAmpPct: 0, oneRingCorruption: 0, pits: 0 } as unknown as Parameters<typeof standingAmpPct>[1]);

describe('Mordor takes the Orc origin’s place (sim-spec 7.1 and 12.3)', () => {
  it('is a trait at 2 / 4 / 6 spawning 1 / 2 / 4 grunts, and Orc is gone', () => {
    expect(traitTable['orc']).toBeUndefined();
    expect(traitTable['mordor']!.breakpoints).toEqual([2, 4, 6]);
    expect(traitTable['mordor']!.levels.map((level) => level['grunts'])).toEqual([1, 2, 4]);
  });

  it('owns the grunt, which keeps its id', () => {
    expect(SUMMONS['orc-grunt'].origin as string).toBe('mordor');
  });

  it('spawns a grunt next to the first Mordor unit with 2 of them, a Mordor unit itself', () => {
    const fight = new Fight(input([a('grishnakh', 3, 3), a('gorbag', 3, 0)], [b('gimli', 3, 6)]));
    const grishnakh = unitOf(fight, 'grishnakh', 'A');
    const spawns = ofType(fight.events, 'spawn').filter((e) => e.summon);
    expect(spawns).toMatchObject([{ tick: 0, unitId: 'orc-grunt', team: 'A', hex: at(4, 3), owner: grishnakh.id }]);
    expect(unitOf(fight, 'orc-grunt', 'A').origin as string).toBe('mordor');
  });

  it('spreads 2 grunts round-robin across 4 Mordor units in action-slot order, and spawns none with 1', () => {
    const four = new Fight(input([a('grishnakh', 3, 3), a('shagrat', 1, 3), a('gorbag', 3, 0), a('gothmog', 5, 0)], [b('gimli', 3, 6)]));
    const owners = ofType(four.events, 'spawn')
      .filter((e) => e.summon)
      .map((e) => e.owner);
    expect(owners).toEqual([unitOf(four, 'shagrat', 'A').id, unitOf(four, 'grishnakh', 'A').id]);
    const one = new Fight(input([a('grishnakh', 3, 3), a('lurtz', 3, 0)], [b('gimli', 3, 6)]));
    expect(ofType(one.events, 'spawn').filter((e) => e.summon)).toEqual([]);
  });
});

describe('the Dark Lord’s amp (sim-spec 9.1)', () => {
  it('is for Mordor and Nazgûl sources, grunts and Nine bearers, and not Isengard ones', () => {
    expect(darkLordAmp('mordor')).toBe(15);
    expect(darkLordAmp('nazgul')).toBe(15);
    expect(darkLordAmp('isengard')).toBe(0);
    expect(darkLordAmp('isengard', ['ring-of-the-nine'])).toBe(15);
    expect(darkLordAmp('elf')).toBe(0);
    expect(darkLordAmp(null)).toBe(0);
    expect(darkLordAmp(SUMMONS['orc-grunt'].origin)).toBe(15);
  });

  it('reaches a Mordor unit’s damage in a fight, and not an Isengard unit’s', () => {
    const gorbag = casting('gorbag', input([a('gorbag', 3, 1), a('sauron', 0, 0)], [b('gimli', 3, 4)]));
    expect(abilityHits(stepTo(gorbag.fight, 40), gorbag.caster).map(([, , amount]) => amount)).toEqual([66, 66, 66]);
    const grima = casting('grima', input([a('grima', 3, 1), a('sauron', 0, 0)], [b('gimli', 3, 4)]));
    expect(abilityHits(stepTo(grima.fight, 16), grima.caster).map(([, , amount]) => amount)).toEqual([114]);
  });
});

describe('Frodo’s Sting (sim-spec 10.5)', () => {
  function slipAway(B: readonly PlacedUnit[], stage = 2, untargetable: readonly string[] = []) {
    const { fight, caster: frodo } = casting('frodo', { ...input([a('frodo', 3, 3)], B), stage });
    for (const id of untargetable) {
      const unit = unitOf(fight, id, 'B');
      fight.applyStatus(unit.id, unit.id, { kind: 'untargetable', seconds: 10 });
    }
    const events = stepTo(fight, 73);
    return { fight, frodo, events };
  }

  it.each([
    ['saruman', 583],
    ['shagrat', 543],
    ['gimli', 375],
  ] as const)('strikes %s for %i', (target, amount) => {
    const { fight, frodo, events } = slipAway([b(target, 3, 4)]);
    expect(abilityHits(events, frodo)).toEqual([[73, unitOf(fight, target, 'B').id, amount]]);
  });

  it('strikes an Orc grunt for ×1.5', () => {
    const { fight, frodo, events } = slipAway([b('grishnakh', 0, 7), b('gorbag', 6, 7)], 5, ['grishnakh', 'gorbag']);
    const grunt = unitOf(fight, 'orc-grunt', 'B');
    expect(abilityHits(events, frodo)).toEqual([[73, grunt.id, 656]]);
  });
});

describe('Gothmog’s Unleash the Orcs (sim-spec 10.5)', () => {
  it('buffs the Mordor allies within 2, his grunts among them, and not an Isengard one', () => {
    const { fight, caster: gothmog } = casting('gothmog', input([a('gothmog', 3, 1), a('shagrat', 3, 2), a('lurtz', 4, 1)], [b('gimli', 3, 6)]));
    const events = stepTo(fight, 13);
    const grunts = fight.state.units.filter((u) => u.unitId === 'orc-grunt');
    expect(grunts).toHaveLength(3);
    const buffed = statusesOf(events, 'buff').filter((e) => e.source === gothmog.id);
    for (const e of buffed) expect(e).toMatchObject({ tick: 13, stat: 'attackDamagePct', value: 25, expiresTick: 163 });
    const targets = buffed.map((e) => e.target);
    expect(targets).toEqual(expect.arrayContaining([gothmog.id, unitOf(fight, 'shagrat', 'A').id, ...grunts.map((g) => g.id)]));
    expect(targets).not.toContain(unitOf(fight, 'lurtz', 'A').id);
    for (const target of targets) expect(fight.state.units[target]!.origin as string).toBe('mordor');
  });
});
