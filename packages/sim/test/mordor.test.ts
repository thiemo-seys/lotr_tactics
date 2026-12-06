// Roster slice B's Orc → Mordor rename (docs/design.md sections 4 and 5; docs/sim-spec.md sections
// 3, 6.2, 7.1, 7.5, 9.1, 10.5 and 12.3), and the Frodo, Gothmog, Mordor and Dark Lord items of
// sim-spec 15's roster slice B tests: Mordor takes the Orc origin's place with its grunts, the grunts
// are Mordor's, the Dark Lord's amp is for Mordor and Nazgûl units, grunts and Nine bearers and not
// Isengard ones, Frodo's Sting is ×1.5 against Mordor and Isengard units, and Gothmog's buff reaches
// Mordor allies.
//
// Written from the spec before the build: the new ids are read through casts so that this file
// compiles before the data has them.
//
// Boards are given in board coordinates: `b` places a team B unit by its board hex (sim-spec 5).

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

/** `caster` with full mana on team A; every other unit stunned until 400. */
function casting(casterId: string, fightInput: CombatInput) {
  const fight = new Fight(fightInput);
  const caster = unitOf(fight, casterId, 'A');
  for (const unit of fight.state.units) if (unit !== caster) stunUntil(fight, unit, 400);
  fill(caster);
  return { fight, caster };
}

const traitTable = TRAITS as unknown as Readonly<Record<string, { readonly breakpoints: readonly number[]; readonly levels: readonly Readonly<Record<string, number>>[] } | undefined>>;

/** The standing amp of a source of `origin` holding `items`, with Sauron's Dark Lord active (sim-spec 14). */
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
    // Grishnákh on (3, 3), axial (2, 3), and Gorbag on (3, 0): Grishnákh, in front, has the lower
    // action slot, and the grunt goes on his first free neighbour in team A's order, d0: (4, 3).
    const fight = new Fight(input([a('grishnakh', 3, 3), a('gorbag', 3, 0)], [b('gimli', 3, 6)]));
    const grishnakh = unitOf(fight, 'grishnakh', 'A');
    const spawns = ofType(fight.events, 'spawn').filter((e) => e.summon);
    expect(spawns).toMatchObject([{ tick: 0, unitId: 'orc-grunt', team: 'A', hex: at(4, 3), owner: grishnakh.id }]);
    expect(unitOf(fight, 'orc-grunt', 'A').origin as string).toBe('mordor');
  });

  it('spreads 2 grunts round-robin across 4 Mordor units in action-slot order, and spawns none with 1', () => {
    // Slots: Shagrat on (1, 3), Grishnákh on (3, 3), then Gorbag on (3, 0) and Gothmog on (5, 0).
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
    // The grunt brings its origin, Mordor.
    expect(darkLordAmp(SUMMONS['orc-grunt'].origin)).toBe(15);
  });

  it('reaches a Mordor unit’s damage in a fight, and not an Isengard unit’s', () => {
    // With Sauron on the team. Gorbag (Mordor, cost 1) looses Volley at Gimli (Armor 40): 0.4 D at cost
    // 1 is 80, × 1.15 = 92, × 100 / 140 = 65.71 → 66 a hit. Gríma (Isengard, cost 1): 0.8 D magic,
    // 160, × 100 / 140 (Magic Resist 40) = 114.29 → 114, no amp.
    const gorbag = casting('gorbag', input([a('gorbag', 3, 1), a('sauron', 0, 0)], [b('gimli', 3, 4)]));
    expect(abilityHits(stepTo(gorbag.fight, 40), gorbag.caster).map(([, , amount]) => amount)).toEqual([66, 66, 66]);
    const grima = casting('grima', input([a('grima', 3, 1), a('sauron', 0, 0)], [b('gimli', 3, 4)]));
    expect(abilityHits(stepTo(grima.fight, 16), grima.caster).map(([, , amount]) => amount)).toEqual([114]);
  });
});

describe('Frodo’s Sting (sim-spec 10.5)', () => {
  /**
   * Frodo (cost 4) on (3, 3) casts Slip away on 1: release 13, and his strike 2 s later, on 73, at his
   * target, the only targetable enemy. 1.5 D at cost 4 is 1.5 × 200 × 1.75 = 525 physical, × 1.5 =
   * 787.5 against Mordor and Isengard units.
   */
  function slipAway(B: readonly PlacedUnit[], stage = 2, untargetable: readonly string[] = []) {
    const { fight, caster: frodo } = casting('frodo', { ...input([a('frodo', 3, 3)], B), stage });
    for (const id of untargetable) {
      const unit = unitOf(fight, id, 'B');
      fight.applyStatus(unit.id, unit.id, { kind: 'untargetable', seconds: 10 });
    }
    // Up to the strike: Frodo's blows before it, which may crit, could leave it the killing blow.
    const events = stepTo(fight, 73);
    return { fight, frodo, events };
  }

  it.each([
    // Saruman (Isengard, cost 5 Caster, Armor 35): 787.5 × 100 / 135 = 583.33 → 583.
    ['saruman', 583],
    // Shagrat (Mordor, cost 2 Tank, Armor 45): 787.5 × 100 / 145 = 543.10 → 543.
    ['shagrat', 543],
    // Gimli (Dwarf, Armor 40): 525 × 100 / 140 = 375.
    ['gimli', 375],
  ] as const)('strikes %s for %i', (target, amount) => {
    const { fight, frodo, events } = slipAway([b(target, 3, 4)]);
    expect(abilityHits(events, frodo)).toEqual([[73, unitOf(fight, target, 'B').id, amount]]);
  });

  it('strikes an Orc grunt for ×1.5', () => {
    // Grishnákh and Gorbag on team B spawn a grunt and are untargetable, so the grunt is Frodo's target.
    // At stage 5 it has 300 + 400 = 700 Health and Armor 20: 787.5 × 100 / 120 = 656.25 → 656.
    const { fight, frodo, events } = slipAway([b('grishnakh', 0, 7), b('gorbag', 6, 7)], 5, ['grishnakh', 'gorbag']);
    const grunt = unitOf(fight, 'orc-grunt', 'B');
    expect(abilityHits(events, frodo)).toEqual([[73, grunt.id, 656]]);
  });
});

describe('Gothmog’s Unleash the Orcs (sim-spec 10.5)', () => {
  it('buffs the Mordor allies within 2, his grunts among them, and not an Isengard one', () => {
    // Gothmog on (3, 1) with Shagrat on (3, 2) and Lurtz on (4, 1), both next to him. Two Mordor units:
    // a grunt spawns at tick 0 next to Shagrat, and Gothmog's cast on 1 summons two more next to him on
    // 13, with +25% Attack Damage for 5 s, to 13 + 150 = 163.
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
