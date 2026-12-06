// Interrupts: a stun that takes hold in a cast's wind-up interrupts it (docs/sim-spec.md section
// 10.6, Interrupts), with its `interrupt` event (section 14), and the "Interrupts" tests of section 15.
//
// Boards are given in board coordinates: team A's own coordinates are the board's, and `b` places
// a team B unit by its board hex.

import { describe, expect, it } from 'vitest';
import { Fight, simulateCombat, type CombatInput, type PlacedUnit, type UnitState } from '../src/combat/combat.js';
import type { CombatEvent } from '../src/combat/events.js';
import type { Unit } from '../src/combat/fighters.js';
import type { ItemId } from '../src/data/items.js';
import type { FighterId } from '../src/data/monsters.js';
import type { UnitId } from '../src/data/units.js';
import { fromOffset, hexEquals, type Hex } from '../src/hex.js';
import type { Rng } from '../src/rng.js';
import type { Team } from '../src/types.js';
import { BOARDS, castsOf, dashesOf, input, mirrorMatch, ofType, placed, stepTo } from './helpers.js';

/** A hex by its board (col, row). */
const at = (col: number, row: number): Hex => fromOffset({ col, row });

/** A team B unit placed on board hex (col, row): its own (6 − col, 7 − row) (sim-spec 5). */
const b = (unitId: UnitId, col: number, row: number, items: readonly ItemId[] = []): PlacedUnit => placed(unitId, 6 - col, 7 - row, 1, items);

function unitOf(fight: Fight, unitId: FighterId, team: Team): UnitState {
  return fight.state.units.find((u) => u.unitId === unitId && u.team === team)!;
}

/** Stuns a unit so that it acts again on `tick` (its stun's expiry tick, sim-spec 12.1). */
function stunUntil(fight: Fight, unit: UnitState, tick: number): void {
  fight.applyStatus(unit.id, unit.id, { kind: 'stun', seconds: (tick - fight.tick) / 30 });
}

/** Stuns `target` now, from `source`, for `seconds`. */
function stun(fight: Fight, source: UnitState, target: UnitState, seconds: number): void {
  fight.applyStatus(source.id, target.id, { kind: 'stun', seconds });
}

function fill(unit: UnitState): void {
  Object.assign(unit, { mana: unit.base.maxMana });
}

/** [tick, target] of the ability damage a unit dealt. */
function abilityHits(events: readonly CombatEvent[], source: UnitState): [number, number][] {
  return ofType(events, 'damage').flatMap((e) => (e.source === source.id && e.kind === 'ability' ? [[e.tick, e.target]] : []));
}

/** What a unit did on its action steps: [tick, type] of its attacks, moves and casts. */
function actions(events: readonly CombatEvent[], unit: UnitState): [number, string][] {
  return events.flatMap((e) => ((e.type === 'attack' || e.type === 'move' || e.type === 'cast') && e.unit === unit.id ? [[e.tick, e.type]] : []));
}

/** The fight's own generator, to see what it would draw next. */
function rngOf(fight: Fight): Rng {
  return (fight as unknown as { rng: Rng }).rng;
}

describe('an interrupted cast', () => {
  it('lands nothing, has its mana back at max and casts again afresh when the stun ends (the Gandalf example)', () => {
    // Both cast on tick 1. Beregond's Shield bash lands on Gandalf on 13, in his wind-up (release
    // 19), stunning him until 43: its `status`, then `interrupt`. He casts again on 43.
    const fight = new Fight(input([placed('gandalf', 3, 3)], [b('beregond', 3, 4)]));
    const [gandalf, beregond] = [unitOf(fight, 'gandalf', 'A'), unitOf(fight, 'beregond', 'B')];
    fill(gandalf);
    fill(beregond);
    const events = stepTo(fight, 1);
    expect(castsOf(events).map((c) => [c.unit, c.releaseTick])).toEqual(
      expect.arrayContaining([
        [gandalf.id, 19],
        [beregond.id, 13],
      ]),
    );
    const target = gandalf.target;
    events.push(...stepTo(fight, 12));
    expect(gandalf.mana).toBe(0);
    const tick13 = stepTo(fight, 13);
    events.push(...tick13);
    expect(tick13.filter((e) => e.type !== 'damage' && e.type !== 'attack')).toEqual([
      { type: 'status', tick: 13, source: beregond.id, target: gandalf.id, status: 'stun', stat: null, value: null, expiresTick: 43, trait: null },
      { type: 'interrupt', tick: 13, unit: gandalf.id, source: beregond.id, castTick: 1 },
    ]);
    expect(gandalf.mana).toBe(gandalf.base.maxMana);
    // It keeps its target.
    expect(gandalf.target).toBe(target);
    events.push(...stepTo(fight, 42));
    // Nothing of the cast lands on its release, 19, and mana from the damage it takes is lost to the cap.
    expect(abilityHits(events, gandalf)).toEqual([]);
    expect(events.filter((e) => 'source' in e && e.source === gandalf.id && e.type !== 'interrupt')).toEqual([]);
    expect(ofType(events, 'damage').some((e) => e.target === gandalf.id && e.kind === 'attack')).toBe(true);
    expect(gandalf.mana).toBe(gandalf.base.maxMana);
    expect(actions(events, gandalf)).toEqual([[1, 'cast']]);
    events.push(...stepTo(fight, 61));
    // The new cast on 43, with its own wind-up of 18 ticks, lands on 61.
    expect(castsOf(events).filter((c) => c.unit === gandalf.id).map((c) => [c.tick, c.releaseTick])).toEqual([
      [1, 19],
      [43, 61],
    ]);
    expect(abilityHits(events, gandalf)).toEqual([[61, beregond.id]]);
    expect(ofType(events, 'interrupt')).toHaveLength(1);
  });

  it('frees the caster at once: after a short stun it casts again before the interrupted cast’s release', () => {
    // Beregond casts on 1 (release 13, ready 16). Stunned on 5 until 11, he casts again on 11.
    const fight = new Fight(input([placed('beregond', 3, 3)], [b('gimli', 3, 4)]));
    const [beregond, gimli] = [unitOf(fight, 'beregond', 'A'), unitOf(fight, 'gimli', 'B')];
    stunUntil(fight, gimli, 40);
    fill(beregond);
    const events = stepTo(fight, 5);
    stun(fight, gimli, beregond, 0.2);
    events.push(...stepTo(fight, 26));
    expect(castsOf(events).map((c) => [c.tick, c.releaseTick, c.readyTick])).toEqual([
      [1, 13, 16],
      [11, 23, 26],
    ]);
    expect(abilityHits(events, beregond)).toEqual([[23, gimli.id]]);
    expect(actions(events, beregond)).toEqual([
      [1, 'cast'],
      [11, 'cast'],
      [26, 'attack'],
    ]);
  });

  it('runs no delayed step: Frodo is never untargetable from it, and his strike never comes', () => {
    // Slip away on 1 would turn him untargetable on 13 and strike on 73. Stunned on 5 until 95.
    const fight = new Fight(input([placed('frodo', 3, 3)], [b('gimli', 3, 4)]));
    const [frodo, gimli] = [unitOf(fight, 'frodo', 'A'), unitOf(fight, 'gimli', 'B')];
    stunUntil(fight, gimli, 120);
    fill(frodo);
    const events = stepTo(fight, 5);
    stun(fight, gimli, frodo, 3);
    events.push(...stepTo(fight, 94));
    expect(events.filter((e) => 'source' in e && e.source === frodo.id && e.type !== 'interrupt')).toEqual([]);
    expect(frodo.statuses.has('untargetable')).toBe(false);
  });

  it('takes nothing from the generator', () => {
    // The same fight, stunned on 5 in Beregond's wind-up or Gimli's idle stun: the next draw is the same.
    const draws = [true, false].map((inWindUp) => {
      const fight = new Fight(input([placed('beregond', 3, 3)], [b('gimli', 3, 4)]));
      const [beregond, gimli] = [unitOf(fight, 'beregond', 'A'), unitOf(fight, 'gimli', 'B')];
      stunUntil(fight, gimli, 40);
      fill(beregond);
      stepTo(fight, 5);
      if (inWindUp) stun(fight, gimli, beregond, 1);
      else stun(fight, gimli, gimli, 2);
      expect(ofType(fight.events, 'interrupt')).toHaveLength(inWindUp ? 1 : 0);
      return rngOf(fight)();
    });
    expect(draws[0]).toBe(draws[1]);
  });
});

describe('not interrupted', () => {
  it('by a stun on the release tick, whether it resolves before or after the release', () => {
    // Two Beregonds cast on tick 1 and release on 13, each stunning the other then: one's stun
    // resolves before the other's release, and the other's after it. Both go off, and each stun
    // holds its unit from its ready tick, 16, until 43.
    const fight = new Fight(input([placed('beregond', 3, 3)], [b('beregond', 3, 4)]));
    const beregonds = [unitOf(fight, 'beregond', 'A'), unitOf(fight, 'beregond', 'B')] as const;
    for (const unit of beregonds) fill(unit);
    const events = stepTo(fight, 43);
    expect(ofType(events, 'interrupt')).toEqual([]);
    for (const [unit, other] of [beregonds, [...beregonds].reverse() as [UnitState, UnitState]]) {
      expect(abilityHits(events, unit)).toEqual([[13, other.id]]);
      expect(ofType(events, 'status').filter((e) => e.source === unit.id).map((e) => [e.tick, e.target, e.status, e.expiresTick])).toEqual([
        [13, other.id, 'stun', 43],
      ]);
      expect(actions(events, unit)).toEqual([
        [1, 'cast'],
        [43, 'attack'],
      ]);
    }
  });

  it('by a stun after the release: a dash goes on and strikes on arrival', () => {
    // Grishnákh sets off on 12 and arrives next to Haldir on 27. Stunned on 12, after the release,
    // and again on 20, mid-dash, until 50.
    const fight = new Fight(input([placed('grishnakh', 3, 3)], [b('gimli', 3, 4), b('haldir', 3, 7), b('eomer', 6, 7)]));
    const grishnakh = unitOf(fight, 'grishnakh', 'A');
    for (const unit of fight.state.units) if (unit.team === 'B') stunUntil(fight, unit, 60);
    fill(grishnakh);
    const events = stepTo(fight, 12);
    stun(fight, grishnakh, grishnakh, 0.5);
    expect(grishnakh.hex).toEqual(at(3, 6));
    events.push(...stepTo(fight, 20));
    stun(fight, grishnakh, grishnakh, 1);
    events.push(...stepTo(fight, 50));
    expect(ofType(events, 'interrupt')).toEqual([]);
    expect(abilityHits(events, grishnakh)).toEqual([[27, unitOf(fight, 'haldir', 'B').id]]);
    expect(actions(events, grishnakh)).toEqual([
      [1, 'cast'],
      [50, 'attack'],
    ]);
  });

  it('by a stun after the release: a charge strikes every hex of its line', () => {
    // Théoden sets off on 12 and reaches his line's hexes on 17, 22 and 27. Stunned on 14.
    const fight = new Fight(input([placed('theoden', 3, 3)], [b('gimli', 3, 4), b('haldir', 2, 6), b('radagast', 4, 5)]));
    const theoden = unitOf(fight, 'theoden', 'A');
    const [gimli, haldir] = [unitOf(fight, 'gimli', 'B'), unitOf(fight, 'haldir', 'B')];
    for (const unit of fight.state.units) if (unit.team === 'B') stunUntil(fight, unit, 60);
    fill(theoden);
    const events = stepTo(fight, 14);
    stun(fight, theoden, theoden, 1);
    events.push(...stepTo(fight, 30));
    expect(ofType(events, 'interrupt')).toEqual([]);
    expect(abilityHits(events, theoden)).toEqual([
      [17, gimli.id],
      [27, haldir.id],
    ]);
  });

  it('by a stun after the release: every hit of a multi-hit step is still loosed and lands', () => {
    // Gorbag's arrows leave on 13, 16 and 19 and land on 16, 19 and 22. Stunned on 14.
    const fight = new Fight(input([placed('gorbag', 3, 3)], [b('gimli', 3, 4)]));
    const [gorbag, gimli] = [unitOf(fight, 'gorbag', 'A'), unitOf(fight, 'gimli', 'B')];
    stunUntil(fight, gimli, 60);
    fill(gorbag);
    const events = stepTo(fight, 14);
    stun(fight, gimli, gorbag, 1);
    events.push(...stepTo(fight, 25));
    expect(ofType(events, 'interrupt')).toEqual([]);
    expect(abilityHits(events, gorbag)).toEqual([16, 19, 22].map((tick) => [tick, gimli.id]));
  });

  it('by a stun after the release: a delayed step still comes', () => {
    // Frodo turns untargetable on 13 and strikes on 73. Stunned on 20 until 50.
    const fight = new Fight(input([placed('frodo', 3, 3)], [b('gimli', 3, 4)]));
    const [frodo, gimli] = [unitOf(fight, 'frodo', 'A'), unitOf(fight, 'gimli', 'B')];
    stunUntil(fight, gimli, 120);
    fill(frodo);
    const events = stepTo(fight, 20);
    stun(fight, gimli, frodo, 1);
    events.push(...stepTo(fight, 73));
    expect(ofType(events, 'interrupt')).toEqual([]);
    expect(abilityHits(events, frodo)).toEqual([[73, gimli.id]]);
  });

  it('by a stun after the release: projectiles and lobs that have left still land', () => {
    // Faramir's arrow leaves on 13 and lands on Radagast on 26; Radagast's lob leaves on 16 and lands on 39.
    const cases = [
      { caster: 'faramir', B: [b('gimli', 3, 4), b('radagast', 0, 7)], stunAt: 14, until: 26, hit: [26, 'radagast'] },
      { caster: 'radagast', B: [b('gimli', 3, 4)], stunAt: 17, until: 39, hit: [39, 'gimli'] },
    ] as const;
    for (const { caster, B, stunAt, until, hit } of cases) {
      const fight = new Fight(input([placed(caster, 3, 3)], B));
      const unit = unitOf(fight, caster, 'A');
      for (const other of fight.state.units) if (other.team === 'B') stunUntil(fight, other, 60);
      fill(unit);
      const events = stepTo(fight, stunAt);
      stun(fight, unit, unit, 1);
      events.push(...stepTo(fight, until));
      expect(ofType(events, 'interrupt'), caster).toEqual([]);
      expect(abilityHits(events, unit), caster).toEqual([[hit[0], unitOf(fight, hit[1], 'B').id]]);
    }
  });

  it('a stun-immune caster: Miruvor’s holder emits no status or interrupt, and its ability goes off', () => {
    const fight = new Fight(input([placed('beregond', 3, 3, 1, ['miruvor'])], [b('gimli', 3, 4)]));
    const [beregond, gimli] = [unitOf(fight, 'beregond', 'A'), unitOf(fight, 'gimli', 'B')];
    stunUntil(fight, gimli, 40);
    fill(beregond);
    const events = stepTo(fight, 5);
    stun(fight, gimli, beregond, 1);
    events.push(...stepTo(fight, 15));
    expect(ofType(events, 'status').filter((e) => e.target === beregond.id)).toEqual([]);
    expect(ofType(events, 'interrupt')).toEqual([]);
    expect(abilityHits(events, beregond)).toEqual([[13, gimli.id]]);
    expect(beregond.mana).toBe(0);
  });

  it('a stun-immune caster: Uglúk recasting Bred for war while immune from the last one', () => {
    // Bred for war on 1 makes him immune from its release on 13 until 103. He casts it again on
    // 16, his ready tick, and a stun on 20, in that wind-up, is ignored.
    const fight = new Fight(input([placed('ugluk', 3, 3)], [b('gimli', 3, 4)]));
    const [ugluk, gimli] = [unitOf(fight, 'ugluk', 'A'), unitOf(fight, 'gimli', 'B')];
    stunUntil(fight, gimli, 60);
    fill(ugluk);
    stepTo(fight, 15);
    fill(ugluk);
    const events = stepTo(fight, 20);
    expect(castsOf(events)).toMatchObject([{ tick: 16, unit: ugluk.id, releaseTick: 28 }]);
    stun(fight, gimli, ugluk, 1);
    events.push(...stepTo(fight, 28));
    expect(ofType(events, 'interrupt')).toEqual([]);
    expect(ofType(events, 'status').filter((e) => e.target === ugluk.id).map((e) => [e.tick, e.status])).toEqual([
      [28, 'stunImmune'],
      [28, 'buff'],
    ]);
  });

  it('Burglar leaps at tick 0, by the Horn of Helm Hammerhand’s stuns, and no Rider charge then', () => {
    // Merry and Grishnákh leap as tick 0's Horn stuns them all; Sharku and Gamling, Riders, don't
    // move at tick 0, since the flank charge comes from tick 60 (sim-spec 6.2 and 12.3).
    const fight = new Fight({
      ...input([placed('sharku', 2, 0), placed('gamling', 4, 0), placed('merry', 1, 0), placed('grishnakh', 5, 0)], [placed('gimli', 3, 3), placed('haldir', 3, 0)]),
      gifts: { A: [], B: ['horn-of-helm'] },
    });
    const all = ['sharku', 'gamling', 'merry', 'grishnakh'].map((id) => unitOf(fight, id as UnitId, 'A'));
    const burglars = all.slice(2);
    const stunned = ofType(fight.events, 'status').filter((e) => e.status === 'stun').map((e) => e.target);
    expect(stunned).toEqual(expect.arrayContaining(all.map((u) => u.id)));
    expect(dashesOf(fight.events).map((d) => d.unit).sort()).toEqual(burglars.map((u) => u.id).sort());
    for (const dash of dashesOf(fight.events)) expect(dash.kind).toBe('leap');
    const events = [...fight.events, ...stepTo(fight, 30)];
    expect(ofType(events, 'interrupt')).toEqual([]);
    for (const dash of dashesOf(fight.events)) expect(hexEquals(fight.state.units[dash.unit]!.hex, dash.to)).toBe(true);
    expect(ofType(events, 'damage').filter((e) => e.kind === 'trait')).toEqual([]);
  });
});

describe('an interrupted dash or charge', () => {
  it('never sets off, and its claimed hex is free from the tick of the interrupt', () => {
    // Grishnákh, stunned until 5, casts Sneak then (release 16), claiming (3, 4) to dash next to
    // Merry. Beregond casts Shield bash on him on 2, which lands on 14, interrupting it. Sharku,
    // stunned until 14, steps onto (3, 4) that tick. Gimli, hurt, gets no Athelas heal.
    const fight = new Fight(
      input([placed('grishnakh', 3, 3, 1, ['athelas']), placed('gimli', 2, 3)], [b('merry', 2, 5), b('sharku', 3, 5), b('beregond', 4, 4)]),
    );
    const [grishnakh, gimli] = [unitOf(fight, 'grishnakh', 'A'), unitOf(fight, 'gimli', 'A')];
    const [merry, sharku, beregond] = [unitOf(fight, 'merry', 'B'), unitOf(fight, 'sharku', 'B'), unitOf(fight, 'beregond', 'B')];
    Object.assign(gimli, { health: gimli.stats.maxHealth - 300 });
    Object.assign(merry, { health: 100 });
    stunUntil(fight, gimli, 60);
    stunUntil(fight, merry, 60);
    stunUntil(fight, sharku, 14);
    stunUntil(fight, beregond, 2);
    stunUntil(fight, grishnakh, 5);
    fill(grishnakh);
    fill(beregond);
    const events = stepTo(fight, 5);
    expect(castsOf(events).map((c) => [c.tick, c.unit, c.releaseTick])).toEqual([
      [2, beregond.id, 14],
      [5, grishnakh.id, 16],
    ]);
    expect(dashesOf(events)).toMatchObject([{ tick: 5, unit: grishnakh.id, from: at(3, 3), to: at(3, 4), departTick: 16 }]);
    const tick14 = stepTo(fight, 14);
    events.push(...tick14);
    expect(tick14.filter((e) => e.type === 'status' || e.type === 'interrupt').map((e) => e.type)).toEqual(['status', 'interrupt']);
    expect(ofType(tick14, 'interrupt')).toEqual([{ type: 'interrupt', tick: 14, unit: grishnakh.id, source: beregond.id, castTick: 5 }]);
    expect((grishnakh as Unit).claim).toBeNull();
    expect(ofType(tick14, 'move').filter((e) => e.unit === sharku.id)).toMatchObject([{ tick: 14, from: at(3, 5), to: at(3, 4) }]);
    events.push(...stepTo(fight, 30));
    expect(grishnakh.hex).toEqual(at(3, 3));
    expect(abilityHits(events, grishnakh)).toEqual([]);
    expect(ofType(events, 'heal')).toEqual([]);
  });

  // Grishnákh dashes to the enemy with the lowest Health, Haldir, and the Witch-king to the one
  // with the highest, Gimli; the charges ride through Gimli, the nearest.
  const FAR_GIMLI = [b('haldir', 3, 4), b('gimli', 3, 7)];
  const NEAR_GIMLI = [b('gimli', 3, 4), b('haldir', 3, 7), b('eomer', 6, 7)];
  it.each([
    { caster: 'grishnakh', delivery: 'dash', B: NEAR_GIMLI },
    { caster: 'witch-king', delivery: 'dash', B: FAR_GIMLI },
    { caster: 'khamul', delivery: 'charge', B: NEAR_GIMLI },
    { caster: 'theoden', delivery: 'charge', B: NEAR_GIMLI },
    { caster: 'mumak', delivery: 'charge', B: NEAR_GIMLI },
  ] as const)('$caster: interrupted in its 0.35 s wind-up, it stays on its hex and its claim lapses', ({ caster, delivery, B }) => {
    const fight = new Fight(input([placed(caster as UnitId, 3, 3)], B));
    const unit = unitOf(fight, caster, 'A');
    for (const other of fight.state.units) if (other.team === 'B') stunUntil(fight, other, 60);
    fill(unit);
    const tick1 = stepTo(fight, 1);
    expect(castsOf(tick1)).toMatchObject([{ tick: 1, unit: unit.id, releaseTick: 12, aims: expect.arrayContaining([expect.objectContaining({ delivery })]) }]);
    const [dash] = dashesOf(tick1);
    expect(dash).toBeDefined();
    stepTo(fight, 6);
    stun(fight, unit, unit, 1);
    expect(ofType(fight.events, 'interrupt')).toEqual([{ type: 'interrupt', tick: 6, unit: unit.id, source: unit.id, castTick: 1 }]);
    expect((unit as Unit).claim).toBeNull();
    const events = stepTo(fight, 35);
    expect(unit.hex).toEqual(dash!.from);
    expect(abilityHits(events, unit)).toEqual([]);
    expect(events.filter((e) => 'source' in e && e.source === unit.id)).toEqual([]);
  });
});

describe('Athelas', () => {
  it('doesn’t heal after an interrupted cast, and heals at the release of the cast after it', () => {
    // Beregond's cast on 1 would release on 13. Stunned on 5 until 20, he casts again on 20 and
    // releases on 32.
    const fight = new Fight(input([placed('beregond', 3, 3, 1, ['athelas'])], [b('gimli', 3, 4)]));
    const [beregond, gimli] = [unitOf(fight, 'beregond', 'A'), unitOf(fight, 'gimli', 'B')];
    Object.assign(beregond, { health: beregond.stats.maxHealth - 300 });
    stunUntil(fight, gimli, 60);
    fill(beregond);
    stepTo(fight, 5);
    stun(fight, gimli, beregond, 0.5);
    const events = stepTo(fight, 32);
    expect(ofType(events, 'heal').map((e) => [e.tick, e.source, e.target, e.amount])).toEqual([[32, beregond.id, beregond.id, 200]]);
  });
});

describe('several stuns', () => {
  it('in one wind-up interrupt it once; one in the next wind-up interrupts that one too, with the mana back each time', () => {
    // Cast on 1 (release 13). Stunned on 3 until 18, and on 5 until 35: one interrupt, on 3. Recast
    // on 35 (release 47), stunned on 40 until 46: interrupted again. Recast on 46, landing on 58.
    const fight = new Fight(input([placed('beregond', 3, 3)], [b('gimli', 3, 4)]));
    const [beregond, gimli] = [unitOf(fight, 'beregond', 'A'), unitOf(fight, 'gimli', 'B')];
    stunUntil(fight, gimli, 90);
    fill(beregond);
    stepTo(fight, 3);
    stun(fight, gimli, beregond, 0.5);
    expect(beregond.mana).toBe(beregond.base.maxMana);
    stepTo(fight, 5);
    stun(fight, gimli, beregond, 1);
    stepTo(fight, 40);
    stun(fight, gimli, beregond, 0.2);
    expect(beregond.mana).toBe(beregond.base.maxMana);
    stepTo(fight, 58);
    const { events } = fight;
    expect(ofType(events, 'status').filter((e) => e.target === beregond.id).map((e) => [e.tick, e.expiresTick])).toEqual([
      [3, 18],
      [5, 35],
      [40, 46],
    ]);
    expect(ofType(events, 'interrupt').map((e) => [e.tick, e.castTick])).toEqual([
      [3, 1],
      [40, 35],
    ]);
    expect(castsOf(events).map((c) => [c.tick, c.releaseTick])).toEqual([
      [1, 13],
      [35, 47],
      [46, 58],
    ]);
    expect(abilityHits(events, beregond)).toEqual([[58, gimli.id]]);
  });
});

describe('with a death', () => {
  it('a caster the stunning step kills dies in its wind-up, with its mana spent, and isn’t interrupted', () => {
    // Beregond's Shield bash kills Gandalf on 13, in his wind-up, before its stun.
    const fight = new Fight(input([placed('gandalf', 3, 3), placed('sam', 0, 0)], [b('beregond', 3, 4)]));
    const [gandalf, beregond] = [unitOf(fight, 'gandalf', 'A'), unitOf(fight, 'beregond', 'B')];
    Object.assign(gandalf, { health: 1 });
    stunUntil(fight, unitOf(fight, 'sam', 'A'), 60);
    fill(gandalf);
    fill(beregond);
    const events = stepTo(fight, 25);
    expect(ofType(events, 'death')).toMatchObject([{ tick: 13, unit: gandalf.id }]);
    expect(ofType(events, 'status').filter((e) => e.target === gandalf.id)).toEqual([]);
    expect(ofType(events, 'interrupt')).toEqual([]);
    expect(gandalf.mana).toBe(0);
    expect(abilityHits(events, gandalf)).toEqual([]);
  });

  it('a caster interrupted and then killed is simply dead', () => {
    const fight = new Fight(input([placed('beregond', 3, 3), placed('legolas', 0, 0)], [b('gimli', 3, 4)]));
    const [beregond, gimli] = [unitOf(fight, 'beregond', 'A'), unitOf(fight, 'gimli', 'B')];
    stunUntil(fight, unitOf(fight, 'legolas', 'A'), 120);
    stunUntil(fight, gimli, 8);
    fill(beregond);
    stepTo(fight, 5);
    stun(fight, gimli, beregond, 2);
    // Gimli's blow from tick 8 lands on 15 and kills him.
    Object.assign(beregond, { health: 1 });
    const events = stepTo(fight, 70);
    expect(ofType(events, 'death')).toMatchObject([{ tick: 15, unit: beregond.id }]);
    expect(castsOf(events)).toEqual([]);
    expect(abilityHits(events, beregond)).toEqual([]);
  });
});

describe('whole fights', () => {
  const FIGHTS: CombatInput[] = [
    ...Object.values(BOARDS).flatMap((board) => [1, 2, 3].map((seed) => mirrorMatch(board, seed))),
    ...[1, 2, 3, 4, 5].map((seed) => input(BOARDS.items, BOARDS.traits, seed)),
  ];

  it('every interrupt comes right after its stun, in its cast’s wind-up, and the next cast once the stun has ended', () => {
    let interrupts = 0;
    for (const fight of FIGHTS) {
      const { events } = simulateCombat(fight);
      const casts = castsOf(events);
      events.forEach((e, i) => {
        if (e.type !== 'interrupt') return;
        interrupts++;
        const stunned = events[i - 1] as Extract<CombatEvent, { type: 'status' }>;
        expect(stunned).toMatchObject({ type: 'status', status: 'stun', tick: e.tick, source: e.source, target: e.unit });
        const cast = casts.find((c) => c.unit === e.unit && c.tick === e.castTick);
        expect(cast).toBeDefined();
        expect(e.tick).toBeGreaterThanOrEqual(cast!.tick);
        expect(e.tick).toBeLessThan(cast!.releaseTick);
        // The caster does nothing until its stun ends, and its next action then, at full mana, is a cast.
        const next = events.find((x) => (x.type === 'attack' || x.type === 'move' || x.type === 'cast') && x.unit === e.unit && x.tick > e.tick);
        if (next !== undefined) expect([next.type, next.tick >= stunned.expiresTick!]).toEqual(['cast', true]);
      });
    }
    expect(interrupts).toBeGreaterThan(5);
  });
});
