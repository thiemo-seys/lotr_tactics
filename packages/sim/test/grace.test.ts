import { describe, expect, it } from 'vitest';
import { Fight, type PlacedUnit, type StatusEffect, type UnitState } from '../src/combat/combat.js';
import type { CombatEvent } from '../src/combat/events.js';
import type { ItemId } from '../src/data/items.js';
import type { UnitId } from '../src/data/units.js';
import { fromOffset } from '../src/hex.js';
import type { Star, Team } from '../src/types.js';
import { castsOf, deathsOf, input, ofType, placed, shrugEventsOf, statusesOf, stepTo } from './helpers.js';

const a = (unitId: string, col: number, row: number, items: readonly ItemId[] = [], star: Star = 1): PlacedUnit => placed(unitId as UnitId, col, row, star, items);
const b = (unitId: string, col: number, row: number, items: readonly ItemId[] = [], star: Star = 1): PlacedUnit => placed(unitId as UnitId, 6 - col, 7 - row, star, items);
const bearing = (unit: PlacedUnit, ring: number): PlacedUnit => ({ ...unit, ring });

const other = (team: Team): Team => (team === 'A' ? 'B' : 'A');

function unitOf(fight: Fight, unitId: string, team: Team): UnitState {
  return fight.state.units.find((u) => u.unitId === unitId && u.team === team)!;
}

function on(fight: Fight, team: Team, col: number, row: number): UnitState {
  const hex = fromOffset({ col, row });
  return fight.state.units.find((u) => u.team === team && u.hex.q === hex.q && u.hex.r === hex.r)!;
}

function stunUntil(fight: Fight, unit: UnitState, tick: number): void {
  fight.applyStatus(unit.id, unit.id, { kind: 'stun', seconds: (tick - fight.tick) / 30 });
}

function fill(unit: UnitState): void {
  Object.assign(unit, { mana: unit.base.maxMana });
}

function setHealth(unit: UnitState, health: number): void {
  Object.assign(unit, { health });
}

function healthPct(unit: UnitState, pct: number): void {
  setHealth(unit, Math.round((unit.stats.maxHealth * pct) / 100));
}

type Damage = Extract<CombatEvent, { type: 'damage' }> & { readonly savedBy: number | null };
const damagesOf = (events: readonly CombatEvent[]): Damage[] => ofType(events, 'damage') as Damage[];
const gracesOf = (events: readonly CombatEvent[]) => statusesOf(events, 'grace');

function hit(tick: number, source: UnitState, target: UnitState, amount: number, savedBy: UnitState | null, more: { absorbed?: number; damageType?: string; kind?: string } = {}) {
  const { absorbed = 0, damageType = 'physical', kind = 'ability' } = more;
  return { type: 'damage', tick, source: source.id, target: target.id, amount, absorbed, damageType, crit: false, kind, savedBy: savedBy?.id ?? null, poison: false };
}

function healed(tick: number, source: UnitState, target: UnitState, amount: number) {
  return { type: 'heal', tick, source: source.id, target: target.id, amount, gift: null };
}

function grace(tick: number, source: UnitState, target: UnitState, value: number, expiresTick: number) {
  return { type: 'status', tick, source: source.id, target: target.id, status: 'grace', stat: null, value, expiresTick, trait: null };
}

function outcomeOn(events: readonly CombatEvent[], tick: number): CombatEvent[] {
  return events.filter((e) => e.tick === tick && (e.type === 'damage' || e.type === 'heal' || e.type === 'death'));
}

interface Staged {
  readonly fight: Fight;
  readonly arwen: UnitState;
  readonly hitter: UnitState | undefined;
  readonly events: CombatEvent[];
}

function evenstar(
  A: readonly PlacedUnit[],
  B: readonly PlacedUnit[],
  options: { arwenTeam?: Team; hitter?: string; hitAt?: number; hitterCasts?: boolean; keepArwen?: boolean; prepare?: (fight: Fight) => void } = {},
): Staged {
  const { arwenTeam = 'A', hitAt = 20, hitterCasts = true } = options;
  const fight = new Fight(input(A, B));
  const arwen = unitOf(fight, 'arwen', arwenTeam);
  const hitter = options.hitter === undefined ? undefined : unitOf(fight, options.hitter, other(arwenTeam));
  for (const unit of fight.state.units) if (unit !== arwen && unit !== hitter) stunUntil(fight, unit, 400);
  if (hitter !== undefined) {
    if (hitAt > 1) stunUntil(fight, hitter, hitAt);
    if (hitterCasts) fill(hitter);
  }
  fill(arwen);
  options.prepare?.(fight);
  const events = stepTo(fight, 16);
  if (options.keepArwen !== true) stunUntil(fight, arwen, 400);
  return { fight, arwen, hitter, events };
}

describe('Evenstar gives Grace (sim-spec 10.3, 10.5, 12.1 and 14)', () => {
  it('gives it to Arwen herself with everyone at full Health: a `status` of `grace` at the release, with its heal and expiry', () => {
    const { arwen, events } = evenstar([a('arwen', 3, 2), a('gimli', 3, 3)], [b('beregond', 3, 7)]);
    expect(castsOf(events)).toMatchObject([{ tick: 1, unit: arwen.id, ability: 'Evenstar', releaseTick: 16, readyTick: 19 }]);
    expect(castsOf(events)[0]!.aims).toEqual([
      { step: 0, select: 'lowestHealthPctAllyWithin', side: 'ally', delivery: 'strike', units: [{ unit: arwen.id, landTick: 16 }], hexes: [], hits: 1, hitGap: 0, centre: null },
    ]);
    expect(gracesOf(events)).toEqual([grace(16, arwen, arwen, 300, 166)]);
  });

  it.each([
    [1, [], 300],
    [2, [], 450],
    [3, [], 675],
    [1, ['staff'], 345],
    [2, ['staff'], 517.5],
  ] as const)('holds 1.0 H at Arwen’s star level and Ability Power: %i★ with %j, %i', (star, items, heal) => {
    const { arwen, events } = evenstar([a('arwen', 3, 2, items, star)], [b('beregond', 3, 7)]);
    expect(gracesOf(events)).toEqual([grace(16, arwen, arwen, heal, 166)]);
  });
});

describe('Evenstar’s ally: `lowestHealthPctAllyWithin(2)` with `self` (sim-spec 10.3)', () => {
  it('picks the lowest Health % within 2 hexes of Arwen, leaving out a lower one 3 away', () => {
    const { fight, arwen, events } = evenstar([a('arwen', 3, 2), a('gimli', 3, 3), a('haldir', 1, 2), a('faramir', 0, 2)], [b('beregond', 3, 7)], {
      prepare: (f) => {
        healthPct(unitOf(f, 'gimli', 'A'), 60);
        healthPct(unitOf(f, 'haldir', 'A'), 40);
        healthPct(unitOf(f, 'faramir', 'A'), 10);
      },
    });
    expect(gracesOf(events)).toEqual([grace(16, arwen, unitOf(fight, 'haldir', 'A'), 300, 166)]);
  });

  it.each([
    ['Gimli, the nearer of two at 50%', 100, 'gimli'],
    ['Arwen herself, at 0, with all three at 50%', 50, 'arwen'],
  ] as const)('breaks a tie to the nearer: %s', (_, arwenPct, picked) => {
    const { fight, arwen, events } = evenstar([a('arwen', 3, 2), a('gimli', 3, 3), a('haldir', 1, 2)], [b('beregond', 3, 7)], {
      prepare: (f) => {
        healthPct(unitOf(f, 'arwen', 'A'), arwenPct);
        healthPct(unitOf(f, 'gimli', 'A'), 50);
        healthPct(unitOf(f, 'haldir', 'A'), 50);
      },
    });
    expect(gracesOf(events)).toEqual([grace(16, arwen, unitOf(fight, picked, 'A'), 300, 166)]);
  });

  it.each([
    ['A', [a('arwen', 3, 2), a('haldir', 2, 2), a('haldir', 4, 2)], [b('beregond', 3, 7)], [2, 2]],
    ['B', [a('beregond', 3, 0)], [b('arwen', 3, 5), b('haldir', 2, 5), b('haldir', 4, 5)], [4, 5]],
  ] as const)('then by the section 5 tie-break in Arwen’s team’s perspective: team %s', (team, A, B, [col, row]) => {
    const { fight, arwen, events } = evenstar(A, B, {
      arwenTeam: team,
      prepare: (f) => {
        for (const unit of f.state.units) if (unit.unitId === 'haldir') setHealth(unit, 100);
      },
    });
    expect(gracesOf(events)).toEqual([grace(16, arwen, on(fight, team, col, row), 300, 166)]);
  });

  it('misses an ally that dies before the release, and gives no one else Grace', () => {
    const { fight, arwen, events } = evenstar([a('arwen', 3, 2), a('haldir', 3, 3)], [b('beregond', 3, 4)], {
      hitter: 'beregond',
      hitAt: 1,
      prepare: (f) => setHealth(unitOf(f, 'haldir', 'A'), 10),
    });
    const haldir = unitOf(fight, 'haldir', 'A');
    const evenstarCast = castsOf(events).find((c) => c.unit === arwen.id)!;
    expect(evenstarCast.aims[0]!.units).toEqual([{ unit: haldir.id, landTick: 16 }]);
    expect(deathsOf(events)).toEqual([{ type: 'death', tick: 13, unit: haldir.id, executedBy: null }]);
    expect(gracesOf(events)).toEqual([]);
  });

  it('feeds the carry as a Sage’s cast does', () => {
    const { fight, arwen, events } = evenstar([a('arwen', 3, 2), a('grima', 0, 0), a('haldir', 6, 0, ['blade'])], [b('beregond', 3, 7)]);
    const haldir = unitOf(fight, 'haldir', 'A');
    expect(ofType(events, 'feed')).toEqual([{ type: 'feed', tick: 16, unit: arwen.id, target: haldir.id, amount: 10 }]);
    expect(haldir.mana).toBe(10);
  });
});

function graceOnHaldir(
  health: number,
  options: { haldirItems?: readonly ItemId[]; beregondItems?: readonly ItemId[]; arwenStar?: Star; arwenItems?: readonly ItemId[]; haldirStar?: Star; hitAt?: number; prepare?: (fight: Fight) => void } = {},
) {
  const staged = evenstar([a('arwen', 3, 2, options.arwenItems ?? [], options.arwenStar ?? 1), a('haldir', 3, 3, options.haldirItems ?? [], options.haldirStar ?? 1)], [b('beregond', 3, 4, options.beregondItems ?? [])], {
    hitter: 'beregond',
    hitAt: options.hitAt ?? 20,
    prepare: (fight) => {
      setHealth(unitOf(fight, 'haldir', 'A'), health);
      options.prepare?.(fight);
    },
  });
  return { ...staged, haldir: unitOf(staged.fight, 'haldir', 'A'), beregond: staged.hitter! };
}

describe('the save (sim-spec 9.1, Grace)', () => {
  it('takes the unit to 1 Health with a `damage` event naming Arwen in `savedBy`, then heals the Grace’s heal from Arwen', () => {
    const { fight, arwen, haldir, beregond, events } = graceOnHaldir(50);
    expect(gracesOf(events)).toEqual([grace(16, arwen, haldir, 300, 166)]);
    events.push(...stepTo(fight, 32));
    expect(castsOf(events).filter((c) => c.unit === beregond.id)).toMatchObject([{ tick: 20, releaseTick: 32 }]);
    expect(outcomeOn(events, 32)).toEqual([hit(32, beregond, haldir, 49, arwen), healed(32, arwen, haldir, 300)]);
    expect(deathsOf(events)).toEqual([]);
    expect([haldir.alive, haldir.health, haldir.mana]).toEqual([true, 301, 2]);
  });

  it('comes after the shields: the `damage` counts what they absorbed and the Health down to 1', () => {
    const { fight, arwen, haldir, beregond, events } = graceOnHaldir(50, { prepare: (f) => f.addShield(unitOf(f, 'haldir', 'A').id, unitOf(f, 'haldir', 'A').id, 100, 10) });
    events.push(...stepTo(fight, 32));
    expect(outcomeOn(events, 32)).toEqual([hit(32, beregond, haldir, 149, arwen, { absorbed: 100 }), healed(32, arwen, haldir, 300)]);
    expect([haldir.alive, haldir.health, haldir.statuses.shield, haldir.mana]).toEqual([true, 301, 0, 8]);
  });

  it('saves from damage that would leave exactly 0', () => {
    const { fight, arwen, haldir, beregond, events } = graceOnHaldir(174);
    events.push(...stepTo(fight, 32));
    expect(outcomeOn(events, 32)).toEqual([hit(32, beregond, haldir, 173, arwen), healed(32, arwen, haldir, 300)]);
    expect(haldir.health).toBe(301);
  });

  it('isn’t spent by damage that isn’t fatal, and saves a unit on 1 Health, which takes none', () => {
    const { fight, arwen, haldir, beregond, events } = graceOnHaldir(175);
    events.push(...stepTo(fight, 32));
    expect(outcomeOn(events, 32)).toEqual([hit(32, beregond, haldir, 174, null)]);
    expect(haldir.health).toBe(1);
    fill(beregond);
    events.push(...stepTo(fight, 47));
    expect(outcomeOn(events, 47)).toEqual([hit(47, beregond, haldir, 0, arwen), healed(47, arwen, haldir, 300)]);
    expect([haldir.alive, haldir.health]).toEqual([true, 301]);
  });

  it('saves once: the next fatal damage kills', () => {
    const { fight, haldir, beregond, events } = graceOnHaldir(50);
    events.push(...stepTo(fight, 32));
    setHealth(haldir, 10);
    fill(beregond);
    events.push(...stepTo(fight, 47));
    expect(damagesOf(events).filter((e) => e.tick === 47)).toEqual([hit(47, beregond, haldir, 174, null)]);
    expect(deathsOf(events)).toEqual([{ type: 'death', tick: 47, unit: haldir.id, executedBy: null }]);
    expect(ofType(events, 'heal').filter((e) => e.tick === 47)).toEqual([]);
  });

  it('saves nothing once it has ended at its expiry, 166, which emits nothing', () => {
    const { fight, haldir, beregond, events } = graceOnHaldir(50, { hitAt: 170 });
    events.push(...stepTo(fight, 182));
    expect(events.filter((e) => e.tick === 166)).toEqual([]);
    expect(damagesOf(events)).toEqual([hit(182, beregond, haldir, 174, null)]);
    expect(deathsOf(events)).toEqual([{ type: 'death', tick: 182, unit: haldir.id, executedBy: null }]);
  });

  it('heals no higher than max Health', () => {
    const { fight, arwen, haldir, beregond, events } = graceOnHaldir(50, { arwenStar: 2 });
    expect(gracesOf(events)).toEqual([grace(16, arwen, haldir, 450, 166)]);
    events.push(...stepTo(fight, 32));
    expect(outcomeOn(events, 32)).toEqual([hit(32, beregond, haldir, 49, arwen), healed(32, arwen, haldir, 449)]);
    expect(haldir.health).toBe(450);
  });

  it('rounds the heal only as it heals: a Grace holding 517.5 heals 518', () => {
    const { fight, arwen, haldir, beregond, events } = graceOnHaldir(50, { arwenStar: 2, arwenItems: ['staff'], haldirStar: 3 });
    expect(gracesOf(events)).toEqual([grace(16, arwen, haldir, 517.5, 166)]);
    events.push(...stepTo(fight, 32));
    expect(outcomeOn(events, 32)).toEqual([hit(32, beregond, haldir, 49, arwen), healed(32, arwen, haldir, 518)]);
    expect(haldir.health).toBe(519);
  });

  it('heals in overtime cut as of the save, while the Grace keeps its 5 s', () => {
    const fight = new Fight(input([a('arwen', 3, 2)], [b('beregond', 3, 4)]));
    const [arwen, beregond] = [unitOf(fight, 'arwen', 'A'), unitOf(fight, 'beregond', 'B')];
    stunUntil(fight, arwen, 940);
    stunUntil(fight, beregond, 960);
    fill(arwen);
    fill(beregond);
    setHealth(arwen, 50);
    const events = stepTo(fight, 955);
    expect(castsOf(events)).toMatchObject([{ tick: 940, unit: arwen.id, releaseTick: 955 }]);
    expect(gracesOf(events)).toEqual([grace(955, arwen, arwen, 300, 1105)]);
    stunUntil(fight, arwen, 1300);
    events.push(...stepTo(fight, 972));
    expect(outcomeOn(events, 972)).toEqual([hit(972, beregond, arwen, 49, arwen), healed(972, arwen, arwen, 240)]);
    expect(arwen.health).toBe(241);
  });

  it('heals from Arwen though she has died since', () => {
    const { fight, arwen, hitter: gimli, events } = evenstar([a('arwen', 2, 3), a('haldir', 3, 3)], [b('gimli', 3, 4)], {
      hitter: 'gimli',
      prepare: (f) => setHealth(unitOf(f, 'haldir', 'A'), 10),
    });
    const haldir = unitOf(fight, 'haldir', 'A');
    expect(gracesOf(events)).toEqual([grace(16, arwen, haldir, 300, 166)]);
    setHealth(arwen, 10);
    events.push(...stepTo(fight, 32));
    const on32 = outcomeOn(events, 32);
    expect(on32.map((e) => e.type)).toEqual(['damage', 'death', 'damage', 'heal']);
    expect(on32[0]).toMatchObject({ target: arwen.id, savedBy: null });
    expect(on32[1]).toEqual({ type: 'death', tick: 32, unit: arwen.id, executedBy: null });
    expect(on32.slice(2)).toEqual([hit(32, gimli!, haldir, 9, arwen), healed(32, arwen, haldir, 300)]);
    expect([haldir.alive, haldir.health]).toEqual([true, 301]);
    expect(statusesOf(events, 'buff').filter((e) => e.target === gimli!.id && e.stat === 'attackDamagePct')).toHaveLength(1);
  });

  it('heals Gollum by the damage taken, not the damage that would have killed', () => {
    const { fight, arwen, hitter: gollum, events } = evenstar([a('arwen', 3, 2), a('haldir', 3, 3)], [b('gollum', 3, 4)], {
      hitter: 'gollum',
      prepare: (f) => {
        setHealth(unitOf(f, 'haldir', 'A'), 31);
        setHealth(unitOf(f, 'gollum', 'B'), 100);
      },
    });
    const haldir = unitOf(fight, 'haldir', 'A');
    events.push(...stepTo(fight, 38));
    expect(damagesOf(events).map((e) => [e.tick, e.amount, e.savedBy])).toEqual([
      [32, 30, arwen.id],
      [35, 104, null],
      [38, 104, null],
    ]);
    expect(ofType(events, 'heal').filter((e) => e.source === gollum!.id).map((e) => [e.tick, e.amount])).toEqual([
      [32, 15],
      [35, 52],
      [38, 52],
    ]);
    expect(haldir.health).toBe(301 - 104 - 104);
  });

  it('heals a Glamdring holder by the damage taken', () => {
    const { fight, arwen, haldir, beregond, events } = graceOnHaldir(51, { beregondItems: ['glamdring'], prepare: (f) => setHealth(unitOf(f, 'beregond', 'B'), 100) });
    events.push(...stepTo(fight, 32));
    expect(outcomeOn(events, 32)).toEqual([hit(32, beregond, haldir, 50, arwen), healed(32, arwen, haldir, 300), healed(32, beregond, beregond, 10)]);
    expect(beregond.health).toBe(110);
  });

  it('lets Orcrist and Herugrim check the Health after the heal', () => {
    const { fight, arwen, haldir, beregond, events } = graceOnHaldir(50, { haldirItems: ['orcrist', 'herugrim'] });
    expect(haldir.stats.maxHealth).toBe(600);
    events.push(...stepTo(fight, 40));
    expect(outcomeOn(events, 32)).toEqual([hit(32, beregond, haldir, 49, arwen), healed(32, arwen, haldir, 300)]);
    expect(ofType(events, 'shield').filter((e) => e.target === haldir.id)).toEqual([]);
    expect(ofType(events, 'status').filter((e) => e.target === haldir.id && e.tick >= 32 && e.status !== 'stun')).toEqual([]);
  });

  it('is no death: no tide of battle, Andúril or new prey; the next fatal damage is, with all three', () => {
    const fight = new Fight(
      input(
        [a('arwen', 3, 2), a('haldir', 3, 3, ['blade'])],
        [b('beregond', 3, 4, ['anduril']), b('khamul', 6, 7), b('ringwraith', 5, 7), b('eowyn', 1, 7), b('hama', 0, 7)],
      ),
    );
    const [arwen, haldir, beregond] = [unitOf(fight, 'arwen', 'A'), unitOf(fight, 'haldir', 'A'), unitOf(fight, 'beregond', 'B')];
    for (const unit of fight.state.units) if (unit !== arwen && unit !== beregond) stunUntil(fight, unit, 400);
    stunUntil(fight, beregond, 20);
    fill(beregond);
    fill(arwen);
    setHealth(haldir, 50);
    expect(ofType(fight.events, 'prey')).toMatchObject([{ tick: 0, team: 'B', unit: haldir.id }]);
    const events = stepTo(fight, 16);
    stunUntil(fight, arwen, 400);
    events.push(...stepTo(fight, 32));
    expect(outcomeOn(events, 32)).toEqual([hit(32, beregond, haldir, 49, arwen), healed(32, arwen, haldir, 300)]);
    const afterSave = events.filter((e) => e.tick === 32 && (e.type === 'death' || e.type === 'prey' || (e.type === 'status' && e.status !== 'stun')));
    expect(afterSave).toEqual([]);

    setHealth(haldir, 10);
    fill(beregond);
    events.push(...stepTo(fight, 47));
    const afterDeath = events.filter((e) => e.tick === 47 && (e.type === 'death' || e.type === 'prey' || (e.type === 'status' && e.status !== 'stun')));
    const [eowyn, hama] = [unitOf(fight, 'eowyn', 'B'), unitOf(fight, 'hama', 'B')];
    expect(afterDeath).toMatchObject([
      { type: 'death', unit: haldir.id, executedBy: null },
      { type: 'status', target: eowyn.id, status: 'buff', stat: 'attackSpeedPct', expiresTick: null, trait: 'rohan' },
      { type: 'status', target: hama.id, status: 'buff', stat: 'attackSpeedPct', expiresTick: null, trait: 'rohan' },
      { type: 'status', target: beregond.id, status: 'buff', stat: 'attackDamagePct', value: 15, expiresTick: null, trait: null },
      { type: 'prey', team: 'B', unit: arwen.id },
    ]);
    expect(afterDeath).toHaveLength(5);
  });

  it('saves from a basic attack', () => {
    const { fight, arwen, hitter: beregond, events } = evenstar([a('arwen', 3, 3)], [b('beregond', 3, 4)], {
      hitter: 'beregond',
      hitterCasts: false,
      prepare: (f) => setHealth(unitOf(f, 'arwen', 'A'), 20),
    });
    events.push(...stepTo(fight, 60));
    const first = damagesOf(events)[0]!;
    expect(first).toMatchObject({ source: beregond!.id, target: arwen.id, amount: 19, absorbed: 0, kind: 'attack', savedBy: arwen.id });
    expect(events[events.indexOf(first) + 1]).toEqual(healed(first.tick, arwen, arwen, 300));
    expect(arwen.alive).toBe(true);
  });

  it('saves from trait damage: a Rider’s flank charge', () => {
    const fight = new Fight(input([a('arwen', 3, 2)], [b('sharku', 3, 5), b('gamling', 4, 5)]));
    const arwen = unitOf(fight, 'arwen', 'A');
    for (const unit of fight.state.units) if (unit !== arwen) stunUntil(fight, unit, 60);
    fill(arwen);
    setHealth(arwen, 10);
    const events = stepTo(fight, 16);
    stunUntil(fight, arwen, 400);
    events.push(...stepTo(fight, 80));
    const charges = damagesOf(events).filter((e) => e.kind === 'trait');
    expect(charges).toHaveLength(2);
    expect(charges[0]).toMatchObject({ target: arwen.id, amount: 9, kind: 'trait', savedBy: arwen.id });
    expect(events[events.indexOf(charges[0]!) + 1]).toEqual(healed(charges[0]!.tick, arwen, arwen, 300));
    expect(charges[1]).toMatchObject({ target: arwen.id, amount: 71, savedBy: null });
    expect(arwen.alive).toBe(true);
  });

  it('saves from item damage: an Oakenshield’s, on 1 Health, taking none', () => {
    const { fight, arwen, events } = evenstar([a('arwen', 3, 3)], [b('beregond', 3, 4, ['oakenshield'])], {
      keepArwen: true,
      prepare: (f) => setHealth(unitOf(f, 'arwen', 'A'), 1),
    });
    events.push(...stepTo(fight, 60));
    const back = damagesOf(events).filter((e) => e.target === arwen.id);
    expect(back[0]).toMatchObject({ amount: 0, absorbed: 0, damageType: 'magic', kind: 'item', savedBy: arwen.id });
    expect(events[events.indexOf(back[0]!) + 1]).toEqual(healed(back[0]!.tick, arwen, arwen, 300));
    expect(arwen.alive).toBe(true);
  });
});

describe('an execute and Grace (sim-spec 10.3, `execute`)', () => {
  function sneak(victim: PlacedUnit, health: number) {
    const fight = new Fight(input([a('grishnakh', 3, 3)], [victim, b('arwen', 3, 5)]));
    const [grishnakh, arwen, target] = [unitOf(fight, 'grishnakh', 'A'), unitOf(fight, 'arwen', 'B'), on(fight, 'B', 3, 4)];
    for (const unit of fight.state.units) if (unit !== grishnakh && unit !== arwen) stunUntil(fight, unit, 400);
    stunUntil(fight, grishnakh, 20);
    fill(grishnakh);
    fill(arwen);
    setHealth(target, health);
    const events = stepTo(fight, 16);
    expect(gracesOf(events)).toEqual([grace(16, arwen, target, 300, 166)]);
    stunUntil(fight, arwen, 400);
    events.push(...stepTo(fight, 31));
    return { fight, grishnakh, arwen, target, events };
  }

  it('kills a unit with Grace the stab leaves alive below 15%, with no save and no heal', () => {
    const { grishnakh, target, events } = sneak(b('haldir', 3, 4), 276);
    expect(outcomeOn(events, 31)).toEqual([hit(31, grishnakh, target, 209, null), { type: 'death', tick: 31, unit: target.id, executedBy: grishnakh.id }]);
    expect(target.alive).toBe(false);
  });

  it('is a save when the stab would kill, and the execute then finds the unit at 1 Health plus the heal: above 15% it lives', () => {
    const { arwen, grishnakh, target, events } = sneak(b('haldir', 3, 4), 100);
    expect(outcomeOn(events, 31)).toEqual([hit(31, grishnakh, target, 99, arwen), healed(31, arwen, target, 300)]);
    expect([target.alive, target.health]).toEqual([true, 301]);
  });

  it('… and below 15% it is executed after the save', () => {
    const { arwen, grishnakh, target, events } = sneak(b('gimli', 3, 4, [], 3), 100);
    expect(target.stats.maxHealth).toBe(2948);
    expect(outcomeOn(events, 31)).toEqual([
      hit(31, grishnakh, target, 99, arwen),
      healed(31, arwen, target, 300),
      { type: 'death', tick: 31, unit: target.id, executedBy: grishnakh.id },
    ]);
    expect(target.alive).toBe(false);
  });
});

describe('a new Grace (sim-spec 12.1; design 12, item 7)', () => {
  it('replaces the one in place, with its own heal, expiry and `status` event, whatever their sizes', () => {
    const fight = new Fight(input([a('arwen', 2, 2, [], 3), a('arwen', 4, 2), a('haldir', 3, 3)], [b('beregond', 3, 4)]));
    const [elder, younger, haldir, beregond] = [on(fight, 'A', 2, 2), on(fight, 'A', 4, 2), unitOf(fight, 'haldir', 'A'), unitOf(fight, 'beregond', 'B')];
    for (const unit of fight.state.units) if (unit !== elder && unit !== younger && unit !== beregond) stunUntil(fight, unit, 400);
    stunUntil(fight, younger, 20);
    stunUntil(fight, beregond, 170);
    for (const unit of [elder, younger, beregond]) fill(unit);
    setHealth(haldir, 50);
    const events = stepTo(fight, 16);
    stunUntil(fight, elder, 400);
    events.push(...stepTo(fight, 35));
    stunUntil(fight, younger, 400);
    expect(gracesOf(events)).toEqual([grace(16, elder, haldir, 675, 166), grace(35, younger, haldir, 300, 185)]);
    events.push(...stepTo(fight, 182));
    expect(outcomeOn(events, 182)).toEqual([hit(182, beregond, haldir, 49, younger), healed(182, younger, haldir, 300)]);
    expect([haldir.alive, haldir.health]).toEqual([true, 301]);
  });
});

describe('nothing stops Grace: it isn’t a control effect (sim-spec 12.1)', () => {
  it.each([
    ['a Hobbit with a shrug left', [a('arwen', 3, 2), a('sam', 3, 3), a('pippin', 0, 0)], 'sam', undefined],
    ['a stun-immune unit', [a('arwen', 3, 2), a('haldir', 3, 3)], 'haldir', { kind: 'stunImmune', seconds: 10 }],
    ['a Large unit', [a('arwen', 3, 2), a('treebeard', 3, 3)], 'treebeard', undefined],
  ] as const)('lands on %s', (_, A, id, status) => {
    const { fight, arwen, events } = evenstar(A, [b('beregond', 3, 7)], {
      prepare: (f) => {
        const unit = unitOf(f, id, 'A');
        healthPct(unit, 50);
        if (status !== undefined) f.applyStatus(unit.id, unit.id, status as StatusEffect);
      },
    });
    const unit = unitOf(fight, id, 'A');
    expect(gracesOf(events)).toEqual([grace(16, arwen, unit, 300, 166)]);
    expect(shrugEventsOf(events)).toEqual([]);
    if (id === 'sam') expect(unit.shrugs).toBe(1);
  });
});

describe('Grace on the One Ring’s bearer at Grip (sim-spec 12.6; design 12, item 6)', () => {
  it('takes hold on the bearer and saves it, but another unit’s Grace heals nothing and emits no `heal`', () => {
    const { fight, arwen, events } = evenstar([a('arwen', 3, 2), bearing(a('haldir', 3, 3), 7)], [b('beregond', 3, 4)], {
      hitter: 'beregond',
      hitAt: 100,
      prepare: (f) => setHealth(unitOf(f, 'haldir', 'A'), 50),
    });
    const [haldir, beregond] = [unitOf(fight, 'haldir', 'A'), unitOf(fight, 'beregond', 'B')];
    expect(haldir.stats.maxHealth).toBe(360);
    expect(gracesOf(events)).toEqual([grace(16, arwen, haldir, 300, 166)]);
    events.push(...stepTo(fight, 112));
    expect(outcomeOn(events, 112)).toEqual([hit(112, beregond, haldir, 49, arwen)]);
    expect(ofType(events, 'heal').filter((e) => e.target === haldir.id)).toEqual([]);
    expect([haldir.alive, haldir.health]).toEqual([true, 1]);
  });

  it('heals the bearer when it gave itself the Grace: Arwen as the bearer', () => {
    const { fight, arwen, hitter: beregond, events } = evenstar([bearing(a('arwen', 3, 3), 7)], [b('beregond', 3, 4)], {
      hitter: 'beregond',
      hitAt: 100,
      prepare: (f) => setHealth(unitOf(f, 'arwen', 'A'), 50),
    });
    expect(arwen.stats.maxHealth).toBe(624);
    expect(gracesOf(events)).toEqual([grace(16, arwen, arwen, 300, 166)]);
    events.push(...stepTo(fight, 112));
    expect(outcomeOn(events, 112)).toEqual([hit(112, beregond!, arwen, 49, arwen), healed(112, arwen, arwen, 300)]);
    expect(arwen.health).toBe(301);
  });
});
