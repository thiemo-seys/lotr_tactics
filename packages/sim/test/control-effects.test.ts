// Slice A2's control effects: silence and taunt (docs/design.md section 7, Control effects;
// docs/sim-spec.md sections 2, 8, 10.1, 10.3, 10.5, 10.6, 12.1 and 14), the "Control effects,
// displacement and execute" tests of section 15 for them, and the data of the seven changed
// abilities (section 10.5).
//
// Boards are given in board coordinates: team A's own coordinates are the board's, and `b` places
// a team B unit by its board hex (sim-spec 5). Axial coordinates in comments are (q, r), with
// q = col − (row − (row & 1)) / 2.
//
// Every fight here stuns the units that would get in the way with a stun from their own team,
// which a stun from an ally always takes hold of (sim-spec 12.3), and fills the casters' mana.

import { describe, expect, it } from 'vitest';
import { Fight, type PlacedUnit, type UnitState } from '../src/combat/combat.js';
import type { CombatEvent } from '../src/combat/events.js';
import type { ItemId } from '../src/data/items.js';
import { UNITS, type AbilityStep, type UnitId } from '../src/data/units.js';
import { distance, fromOffset, type Hex } from '../src/hex.js';
import type { Team } from '../src/types.js';
import { applyControl, castsOf, dashesOf, input, ofType, placed, statusesOf, stepTo, taunterOf } from './helpers.js';

/** A hex by its board (col, row). */
const at = (col: number, row: number): Hex => fromOffset({ col, row });

/** A team B unit placed on board hex (col, row): its own (6 − col, 7 − row) (sim-spec 5). */
const b = (unitId: UnitId, col: number, row: number, items: readonly ItemId[] = []): PlacedUnit => placed(unitId, 6 - col, 7 - row, 1, items);

/** The unit of `team` standing on board hex (col, row). */
function on(fight: Fight, team: Team, col: number, row: number): UnitState {
  const hex = at(col, row);
  return fight.state.units.find((u) => u.team === team && u.hex.q === hex.q && u.hex.r === hex.r)!;
}

function unitOf(fight: Fight, unitId: UnitState['unitId'], team: Team): UnitState {
  return fight.state.units.find((u) => u.unitId === unitId && u.team === team)!;
}

/** Stuns a unit, from itself, so that it acts again on `tick` (its stun's expiry tick, sim-spec 12.1). */
function stunUntil(fight: Fight, unit: UnitState, tick: number): void {
  fight.applyStatus(unit.id, unit.id, { kind: 'stun', seconds: (tick - fight.tick) / 30 });
}

function fill(unit: UnitState): void {
  Object.assign(unit, { mana: unit.base.maxMana });
}

/** What a unit did on its action steps: [tick, type] of its attacks, moves and casts. */
function actions(events: readonly CombatEvent[], unit: UnitState): [number, string][] {
  return events.flatMap((e) => ((e.type === 'attack' || e.type === 'move' || e.type === 'cast') && e.unit === unit.id ? [[e.tick, e.type]] : []));
}

/** [tick, target] of a unit's attacks. */
function attacks(events: readonly CombatEvent[], unit: UnitState): [number, number][] {
  return ofType(events, 'attack').flatMap((e) => (e.unit === unit.id ? [[e.tick, e.target]] : []));
}

/** [tick, source, expiresTick] of the statuses of one kind on a unit. */
function statusOn(events: readonly CombatEvent[], status: string, unit: UnitState): [number, number, number | null][] {
  return statusesOf(events, status).flatMap((e) => (e.target === unit.id ? [[e.tick, e.source, e.expiresTick]] : []));
}

/** The steps of a unit's ability. */
const stepsOf = (id: UnitId): readonly AbilityStep[] => UNITS[id].ability.steps;

describe('the seven changed abilities’ data (sim-spec 10.3 and 10.5)', () => {
  it('names them and gives them the wind-ups and deliveries of sim-spec 10.5', () => {
    const rows = (['sam', 'grishnakh', 'ringwraith', 'boromir', 'theoden', 'treebeard', 'sauron'] as const).map((id) => {
      const { name, windupSeconds, delivery } = UNITS[id].ability;
      return [id, name, windupSeconds, delivery];
    });
    expect(rows).toEqual([
      ['sam', 'Loyal', 0.4, 'strike'],
      ['grishnakh', 'Sneak', 0.35, 'strike'],
      ['ringwraith', 'Black Breath', 0.5, 'projectile'],
      ['boromir', 'Horn of Gondor', 0.4, 'strike'],
      ['theoden', 'Forth Eorlingas!', 0.35, 'strike'],
      ['treebeard', 'Hoom, hom!', 0.5, 'lob'],
      ['sauron', 'Sweep', 0.5, 'strike'],
    ]);
  });

  it('writes Sam’s, Grishnákh’s, the Ringwraith’s, Boromir’s, Treebeard’s and Sauron’s steps as sim-spec 10.5 gives them', () => {
    // Shapes from sim-spec 10.3: { kind: 'swap' }, { kind: 'execute', belowPct }, { kind: 'silence',
    // seconds }, { kind: 'taunt', seconds }, { kind: 'knockback', hexes }, { kind: 'throw', near },
    // the selector { kind: 'lowestHealthPctAllyWithin', radius, self } and the centre { kind: 'throwLanding' }.
    expect(stepsOf('sam')).toEqual([
      { select: { kind: 'lowestHealthPctAllyWithin', radius: 2, self: false }, effects: [{ kind: 'swap' }, { kind: 'heal', pct: 80 }] },
    ]);
    expect(stepsOf('grishnakh')).toEqual([
      {
        select: { kind: 'lowestHealthEnemy' },
        effects: [{ kind: 'dashAdjacentTo' }, { kind: 'damage', pct: 120, type: 'physical' }, { kind: 'execute', belowPct: 15 }],
      },
    ]);
    expect(stepsOf('ringwraith')).toEqual([
      { select: { kind: 'target' }, effects: [{ kind: 'damage', pct: 120, type: 'magic' }, { kind: 'silence', seconds: 3 }] },
    ]);
    expect(stepsOf('boromir')).toEqual([
      { select: { kind: 'enemiesWithin', radius: 2 }, effects: [{ kind: 'taunt', seconds: 2 }] },
      {
        select: { kind: 'alliesWithin', radius: 2 },
        effects: [
          { kind: 'buff', stat: 'armor', amount: 25, seconds: 5 },
          { kind: 'buff', stat: 'magicResist', amount: 25, seconds: 5 },
        ],
      },
    ]);
    expect(stepsOf('treebeard')).toEqual([
      { select: { kind: 'target' }, effects: [{ kind: 'throw', near: { kind: 'bestClusterHex', radius: 1 } }] },
      { select: { kind: 'area', radius: 1, around: { kind: 'throwLanding' } }, effects: [{ kind: 'damage', pct: 100, type: 'physical' }] },
    ]);
    expect(stepsOf('sauron')).toEqual([
      { select: { kind: 'cone' }, effects: [{ kind: 'damage', pct: 120, type: 'physical' }, { kind: 'knockback', hexes: 2 }] },
    ]);
  });

  it('gives Théoden a 3-hex charge that damages, then knocks back 1 hex', () => {
    const [step] = stepsOf('theoden');
    expect(stepsOf('theoden')).toHaveLength(1);
    const { select, effects } = step as Extract<AbilityStep, { select: unknown }>;
    expect(select).toEqual({ kind: 'line', length: 3 });
    expect(effects).toHaveLength(3);
    expect(effects).toEqual(
      expect.arrayContaining([{ kind: 'dashThroughLine' }, { kind: 'damage', pct: 100, type: 'physical' }, { kind: 'knockback', hexes: 1 }]),
    );
    // The knockback comes after the damage (sim-spec 10.4, Knockback: the step's damage lands first).
    const kinds = effects.map((e) => e.kind as string);
    expect(kinds.indexOf('damage')).toBeLessThan(kinds.indexOf('knockback'));
  });

  it('stuns with none of the seven any more, and shields with neither Sam nor Boromir', () => {
    for (const id of ['sam', 'grishnakh', 'ringwraith', 'boromir', 'theoden', 'treebeard', 'sauron'] as const) {
      const kinds = stepsOf(id).flatMap((s) => ('effects' in s ? s.effects.map((e) => e.kind as string) : []));
      expect(kinds, id).not.toContain('stun');
      if (id === 'sam' || id === 'boromir') expect(kinds, id).not.toContain('shield');
    }
  });
});

describe('silence (sim-spec 10.1 and 12.1)', () => {
  /**
   * The Ringwraith on (3, 3), axial (2, 3), casts Black Breath on tick 1 at Gimli, 2 hexes away on
   * (3, 5), axial (1, 5). The wind-up is 15 ticks, so it releases on 16, and the shadow flies
   * ceil(2 × 30 / 12) = 5 ticks: it lands on 21 (sim-spec 10.6). 1.2 D magic at cost 2 is 300,
   * against Gimli's Magic Resist 40 (Bruiser, cost 3): 214.29 → 214; Gimli gains
   * floor(214 × 6 / 100) = 12 mana from it (sim-spec 9.1). The silence lasts 3 s: until 21 + 90 = 111.
   * Gimli is stunned until 21, and the Ringwraith from 17, after its release, so it doesn't cast again.
   */
  function blackBreath(gimliMana: number) {
    const fight = new Fight(input([placed('ringwraith', 3, 3)], [b('gimli', 3, 5)]));
    const [wraith, gimli] = [unitOf(fight, 'ringwraith', 'A'), unitOf(fight, 'gimli', 'B')];
    fill(wraith);
    Object.assign(gimli, { mana: gimliMana });
    stunUntil(fight, gimli, 21);
    const events = stepTo(fight, 17);
    stunUntil(fight, wraith, 400);
    return { fight, wraith, gimli, events };
  }

  it('puts a `silence` status on the target as the shadow lands, after its damage', () => {
    const { fight, wraith, gimli, events } = blackBreath(10);
    events.push(...stepTo(fight, 21));
    expect(castsOf(events)).toMatchObject([{ tick: 1, unit: wraith.id, ability: 'Black Breath', releaseTick: 16, readyTick: 19 }]);
    const tick21 = events.filter((e) => e.tick === 21 && (e.type === 'damage' || e.type === 'status'));
    expect(tick21).toEqual([
      { type: 'damage', tick: 21, source: wraith.id, target: gimli.id, amount: 214, absorbed: 0, damageType: 'magic', crit: false, kind: 'ability', savedBy: null, poison: false },
      { type: 'status', tick: 21, source: wraith.id, target: gimli.id, status: 'silence', stat: null, value: null, expiresTick: 111, trait: null },
    ]);
  });

  it('keeps a silenced unit at full mana from casting: it moves and attacks instead, its mana held at max, and casts at its first act once the silence ends', () => {
    // Gimli starts on 68 mana, so the shadow's 12 fills him to his max of 80 on 21. Silenced, he
    // makes sure of his target, the Ringwraith 2 hexes away, and moves on 21 (arriving on 36), then
    // attacks it. The silence ends on 111, and he casts at his act that tick.
    const { fight, gimli, events } = blackBreath(68);
    events.push(...stepTo(fight, 21));
    expect(gimli.mana).toBe(80);
    events.push(...stepTo(fight, 110));
    const during = actions(events, gimli).filter(([tick]) => tick >= 21);
    expect(during[0]).toEqual([21, 'move']);
    expect(during.map(([, type]) => type)).toContain('attack');
    expect(during.map(([, type]) => type)).not.toContain('cast');
    expect(gimli.mana).toBe(80);
    expect(actions(stepTo(fight, 111), gimli)).toEqual([[111, 'cast']]);
  });

  it('lets a silenced unit’s mana fill as usual', () => {
    // From 10: +12 from the shadow on 21, then +10 for the attack on 36, when his move ends (sim-spec 9, 9.1).
    const { fight, gimli } = blackBreath(10);
    stepTo(fight, 21);
    expect(gimli.mana).toBe(22);
    const events = stepTo(fight, 36);
    expect(actions(events, gimli)).toEqual([[36, 'attack']]);
    expect(gimli.mana).toBe(32);
  });

  it('doesn’t stop a cast whose wind-up has begun: it goes off at its release, with no interrupt', () => {
    // Gandalf, next to the Ringwraith on (3, 4), casts on tick 10 (release 10 + 18 = 28). The shadow
    // flies 1 hex: ceil(30 / 12) = 3 ticks, landing on 19, in his wind-up; the silence lasts until 109.
    const fight = new Fight(input([placed('ringwraith', 3, 3)], [b('gandalf', 3, 4)]));
    const [wraith, gandalf] = [unitOf(fight, 'ringwraith', 'A'), unitOf(fight, 'gandalf', 'B')];
    fill(wraith);
    fill(gandalf);
    stunUntil(fight, gandalf, 10);
    const events = stepTo(fight, 30);
    expect(castsOf(events).filter((e) => e.unit === gandalf.id)).toMatchObject([{ tick: 10, releaseTick: 28 }]);
    expect(statusOn(events, 'silence', gandalf)).toEqual([[19, wraith.id, 109]]);
    expect(ofType(events, 'interrupt')).toEqual([]);
    const gandalfAbility = ofType(events, 'damage').filter((e) => e.source === gandalf.id && e.kind === 'ability');
    expect(gandalfAbility.map((e) => [e.tick, e.target])).toEqual([[28, wraith.id]]);
  });

  it('extends a silence only with a longer one, each with its event; stun immunity doesn’t block it', () => {
    // Two Ringwraiths next to Gimli, who holds Miruvor (stun immunity for 15 s from tick 0, sim-spec
    // 12.4), both cast on tick 1: both shadows land on 19 with a silence until 109, so the second
    // doesn’t outlast the first and emits nothing. The first casts again on 40 (release 55, landing
    // 58): a silence until 148, which does, with its event.
    const fight = new Fight(input([placed('ringwraith', 3, 3), placed('ringwraith', 2, 3)], [b('gimli', 3, 4, ['miruvor'])]));
    const [first, second, gimli] = [on(fight, 'A', 3, 3), on(fight, 'A', 2, 3), unitOf(fight, 'gimli', 'B')];
    expect(statusOn(fight.events, 'stunImmune', gimli)).toHaveLength(1);
    fill(first);
    fill(second);
    const events = stepTo(fight, 17);
    stunUntil(fight, first, 40);
    stunUntil(fight, second, 400);
    events.push(...stepTo(fight, 39));
    fill(first);
    events.push(...stepTo(fight, 60));
    expect(castsOf(events).filter((e) => e.unit === first.id).map((e) => e.tick)).toEqual([1, 40]);
    expect(castsOf(events).filter((e) => e.unit === second.id).map((e) => e.tick)).toEqual([1]);
    expect(statusOn(events, 'silence', gimli).map(([tick, , expires]) => [tick, expires])).toEqual([
      [19, 109],
      [58, 148],
    ]);
  });

  it('isn’t shortened in overtime', () => {
    // The Ringwraith casts on 930: release 945, landing 948, a second of overtime in. A stun would
    // last Math.round(90 × 0.9) = 81 ticks; a silence keeps its 90: until 1038 (sim-spec 6.1, 12.1).
    const fight = new Fight(input([placed('ringwraith', 3, 3)], [b('haldir', 3, 4)]));
    const [wraith, haldir] = [unitOf(fight, 'ringwraith', 'A'), unitOf(fight, 'haldir', 'B')];
    stunUntil(fight, haldir, 1100);
    stunUntil(fight, wraith, 930);
    fill(wraith);
    const events = stepTo(fight, 948);
    expect(castsOf(events)).toMatchObject([{ tick: 930, unit: wraith.id, releaseTick: 945 }]);
    expect(statusOn(events, 'silence', haldir)).toEqual([[948, wraith.id, 1038]]);
  });

  it('takes hold on a unit with no ability all the same', () => {
    // A Moria goblin has no mana and no ability (game-spec 9.8). 1 hex: the shadow lands on 19.
    const fight = new Fight(input([placed('ringwraith', 3, 3)], [{ unitId: 'goblin', star: 1, col: 3, row: 3, items: [] }]));
    const [wraith, goblin] = [unitOf(fight, 'ringwraith', 'A'), unitOf(fight, 'goblin', 'B')];
    stunUntil(fight, goblin, 100);
    fill(wraith);
    expect(statusOn(stepTo(fight, 19), 'silence', goblin)).toEqual([[19, wraith.id, 109]]);
  });
});

describe('taunt: taking hold (sim-spec 8, 12.1 and 14)', () => {
  it('taunts the enemies within 2 of Boromir for 2 s, makes him their target and their `taunter`, then buffs his allies within 2', () => {
    // Boromir on (3, 3), axial (2, 3), casts on tick 1: the horn lands on 13 (wind-up 12). Gimli on
    // (3, 4) is 1 away and Haldir on (2, 5), axial (0, 5), 2; Éomer on (3, 6), axial (0, 6), is 3
    // away. Legolas on (2, 2), axial (1, 2), is 2 away and Gamling on (0, 0) 5. The taunt lasts until
    // 13 + 60 = 73 and the buffs until 13 + 150 = 163. Each step in action-slot order: team B's
    // Gimli (own row 3), then Haldir (own row 2); team A's Boromir (row 3), then Legolas (row 2).
    const fight = new Fight(
      input([placed('boromir', 3, 3), placed('legolas', 2, 2), placed('gamling', 0, 0)], [b('gimli', 3, 4), b('haldir', 2, 5), b('eomer', 3, 6)]),
    );
    const boromir = unitOf(fight, 'boromir', 'A');
    const [legolas, gamling] = [unitOf(fight, 'legolas', 'A'), unitOf(fight, 'gamling', 'A')];
    const [gimli, haldir, eomer] = [unitOf(fight, 'gimli', 'B'), unitOf(fight, 'haldir', 'B'), unitOf(fight, 'eomer', 'B')];
    for (const unit of fight.state.units) if (unit !== boromir) stunUntil(fight, unit, 200);
    fill(boromir);
    const events = stepTo(fight, 13);
    expect(castsOf(events)).toMatchObject([{ tick: 1, unit: boromir.id, ability: 'Horn of Gondor', releaseTick: 13, readyTick: 16 }]);
    expect(ofType(events, 'status').map((e) => [e.tick, e.source, e.target, e.status, e.stat, e.value, e.expiresTick])).toEqual([
      [13, boromir.id, gimli.id, 'taunt', null, null, 73],
      [13, boromir.id, haldir.id, 'taunt', null, null, 73],
      [13, boromir.id, boromir.id, 'buff', 'armor', 25, 163],
      [13, boromir.id, legolas.id, 'buff', 'armor', 25, 163],
      [13, boromir.id, boromir.id, 'buff', 'magicResist', 25, 163],
      [13, boromir.id, legolas.id, 'buff', 'magicResist', 25, 163],
    ]);
    expect(statusesOf(events, 'taunt')[0]).toEqual({
      type: 'status',
      tick: 13,
      source: boromir.id,
      target: gimli.id,
      status: 'taunt',
      stat: null,
      value: null,
      expiresTick: 73,
      trait: null,
    });
    expect(ofType(events, 'shield')).toEqual([]);
    expect([gimli.target, haldir.target]).toEqual([boromir.id, boromir.id]);
    expect([gimli, haldir, eomer, boromir, legolas, gamling].map(taunterOf)).toEqual([boromir.id, boromir.id, null, null, null, null]);
  });

  it('comes ahead of the Nazgûl’s prey', () => {
    // Team B's Ringwraith and Khamûl hunt team A's Haldir, who holds the most items (sim-spec 12.3).
    // The Ringwraith on (3, 4), axial (1, 4), targets him at tick 1, 2 hexes off, and moves next to
    // him, onto (2, 3), next to Boromir too. The horn lands on 13: from then the taunter is its target.
    const fight = new Fight(input([placed('boromir', 3, 3), placed('haldir', 2, 2, 1, ['blade'])], [b('ringwraith', 3, 4), b('khamul', 4, 5)]));
    const [boromir, haldir] = [unitOf(fight, 'boromir', 'A'), unitOf(fight, 'haldir', 'A')];
    const [wraith, khamul] = [unitOf(fight, 'ringwraith', 'B'), unitOf(fight, 'khamul', 'B')];
    expect(ofType(fight.events, 'prey')).toMatchObject([{ team: 'B', unit: haldir.id }]);
    stunUntil(fight, haldir, 200);
    stunUntil(fight, khamul, 200);
    fill(boromir);
    stepTo(fight, 1);
    expect(wraith.target).toBe(haldir.id);
    stepTo(fight, 13);
    expect([wraith.target, taunterOf(wraith)]).toEqual([boromir.id, boromir.id]);
    expect([khamul.target, taunterOf(khamul)]).toEqual([boromir.id, boromir.id]);
    stepTo(fight, 16);
    expect(wraith.target).toBe(boromir.id);
  });

  it('comes ahead of the Burglar rule', () => {
    // Grishnákh and the Ringwraith, Burglars with their trait, leap at tick 0 next to the farthest
    // enemy, Haldir on (3, 1), axial (3, 1), 3 from each; both hexes they can take next to him,
    // (3, 2) and (4, 2), are next to Boromir. The horn lands on 13.
    const fight = new Fight(input([placed('boromir', 3, 3), placed('haldir', 3, 1)], [b('grishnakh', 3, 4), b('ringwraith', 4, 4)]));
    const [boromir, haldir] = [unitOf(fight, 'boromir', 'A'), unitOf(fight, 'haldir', 'A')];
    const burglars = [unitOf(fight, 'grishnakh', 'B'), unitOf(fight, 'ringwraith', 'B')];
    expect(burglars.map((u) => u.target)).toEqual([haldir.id, haldir.id]);
    for (const unit of burglars) expect(distance(unit.hex, boromir.hex), unit.unitId).toBe(1);
    stunUntil(fight, haldir, 200);
    fill(boromir);
    stepTo(fight, 13);
    expect(burglars.map((u) => [u.target, taunterOf(u)])).toEqual([
      [boromir.id, boromir.id],
      [boromir.id, boromir.id],
    ]);
  });

  it('comes ahead of the Eye’s Nazgûl’s rule', () => {
    // Haldir bears the One Ring on (3, 3); the Eye's Nazgûl appears next to him on team B's half
    // (sim-spec 12.6) and targets him. Boromir, next to Haldir on (2, 3), is within 2 of either hex
    // next to Haldir on team B's half, (3, 4) and (4, 4).
    const fight = new Fight(input([{ ...placed('haldir', 3, 3), ring: 0 }, placed('boromir', 2, 3)], [b('gimli', 3, 7)]));
    const [bearer, boromir] = [unitOf(fight, 'haldir', 'A'), unitOf(fight, 'boromir', 'A')];
    const eye = unitOf(fight, 'eye-nazgul', 'B');
    expect(distance(eye.hex, boromir.hex)).toBeLessThanOrEqual(2);
    stunUntil(fight, bearer, 200);
    stunUntil(fight, unitOf(fight, 'gimli', 'B'), 200);
    fill(boromir);
    stepTo(fight, 1);
    expect(eye.target).toBe(bearer.id);
    stepTo(fight, 13);
    expect([eye.target, taunterOf(eye)]).toEqual([boromir.id, boromir.id]);
  });
});

describe('taunt: ending and choosing afresh (sim-spec 8, Keeping a target, and 12.1)', () => {
  /**
   * Boromir on (4, 3), axial (3, 3), and Legolas on (3, 3), axial (2, 3); Haldir on (3, 4), axial
   * (1, 4), is 1 from Legolas and 2 from Boromir. Haldir's arrows fire every 30 / 0.75 = 40 ticks,
   * from tick 1, and land 3 ticks later (1 hex). Haldir targets Legolas, the nearer, until the horn
   * lands on 13 and taunts him until 73. Everyone but Haldir is stunned, Boromir from his ready tick.
   */
  function horn(options: { boromirItems?: readonly ItemId[]; second?: boolean; boromirStays?: boolean } = {}) {
    const A = [placed('boromir', 4, 3, 1, options.boromirItems ?? []), placed('legolas', 3, 3), ...(options.second ? [placed('boromir', 2, 3)] : [])];
    const fight = new Fight(input(A, [b('haldir', 3, 4)]));
    const [boromir, legolas, haldir] = [on(fight, 'A', 4, 3), unitOf(fight, 'legolas', 'A'), unitOf(fight, 'haldir', 'B')];
    const second = options.second ? on(fight, 'A', 2, 3) : null;
    stunUntil(fight, legolas, 400);
    if (second) stunUntil(fight, second, 21);
    fill(boromir);
    if (second) fill(second);
    // Boromir is ready on 16 and would act then, moving to (4, 4), next to Haldir; stunned on 15, in his
    // recovery, he stays on (4, 3), 2 from Haldir, so choosing afresh can't land on him by the tie-break.
    // Without it he moves: the Orcrist and death tests' arrows rely on it.
    const events = stepTo(fight, options.boromirStays ? 15 : 16);
    stunUntil(fight, boromir, 400);
    events.push(...stepTo(fight, 16));
    return { fight, boromir, legolas, haldir, second, events };
  }

  it('turns the unit to the taunter while it holds; at its expiry clears the target, and the unit chooses afresh, a nearer enemy first', () => {
    const { fight, boromir, legolas, haldir, events } = horn({ boromirStays: true });
    events.push(...stepTo(fight, 72));
    expect(statusOn(events, 'taunt', haldir)).toEqual([[13, boromir.id, 73]]);
    expect([haldir.target, taunterOf(haldir)]).toEqual([boromir.id, boromir.id]);
    events.push(...stepTo(fight, 73));
    expect([haldir.target, taunterOf(haldir)]).toEqual([legolas.id, null]);
    events.push(...stepTo(fight, 90));
    expect(attacks(events, haldir)).toEqual([
      [1, legolas.id],
      [41, boromir.id],
      [81, legolas.id],
    ]);
  });

  it('ends early, with no event, when the taunter becomes untargetable (Orcrist), and doesn’t come back', () => {
    // Boromir holds Orcrist, on 1 Health more than half his max: Haldir's arrow fired on 41 lands
    // on 44 and takes him below half, so Orcrist makes him untargetable for 1 s, until 74 (sim-spec 12.4).
    const { fight, boromir, legolas, haldir, events } = horn({ boromirItems: ['orcrist'] });
    Object.assign(boromir, { health: Math.floor(boromir.stats.maxHealth / 2) + 1 });
    events.push(...stepTo(fight, 43));
    expect(taunterOf(haldir)).toBe(boromir.id);
    const tick44 = stepTo(fight, 44);
    expect(statusOn(tick44, 'untargetable', boromir).map(([tick, , expires]) => [tick, expires])).toEqual([[44, 74]]);
    expect(ofType(tick44, 'status').filter((e) => e.target === haldir.id)).toEqual([]);
    expect(taunterOf(haldir)).toBeNull();
    expect(haldir.target).not.toBe(boromir.id);
    events.push(...tick44, ...stepTo(fight, 90));
    expect(attacks(events, haldir).filter(([tick]) => tick > 44)).toEqual([[81, legolas.id]]);
  });

  it('ends early when the taunter dies', () => {
    // Boromir on 1 Health: Haldir's arrow landing on 44 kills him.
    const { fight, boromir, haldir } = horn();
    stepTo(fight, 40);
    Object.assign(boromir, { health: 1 });
    expect(ofType(stepTo(fight, 44), 'death')).toMatchObject([{ tick: 44, unit: boromir.id }]);
    expect(taunterOf(haldir)).toBeNull();
  });

  it('doesn’t take hold from a taunter already untargetable to the unit, while the rest of the cast lands', () => {
    const fight = new Fight(input([placed('boromir', 4, 3), placed('legolas', 3, 3)], [b('haldir', 3, 4)]));
    const [boromir, legolas, haldir] = [unitOf(fight, 'boromir', 'A'), unitOf(fight, 'legolas', 'A'), unitOf(fight, 'haldir', 'B')];
    fight.applyStatus(boromir.id, boromir.id, { kind: 'untargetable', seconds: 1 });
    stunUntil(fight, legolas, 400);
    fill(boromir);
    const events = stepTo(fight, 13);
    expect(statusesOf(events, 'taunt')).toEqual([]);
    expect(taunterOf(haldir)).toBeNull();
    expect(haldir.target).toBe(legolas.id);
    expect(statusOn(events, 'buff', boromir)).toHaveLength(2);
  });

  it('is replaced by a newer taunt from another taunter, with its event, the target moving to the new taunter', () => {
    // A second Boromir on (2, 3), axial (1, 3), 1 from Haldir, casts on 21 (release 33): a taunt until
    // 93. The first's, due to end on 73, has gone, so nothing happens then; on 93 Haldir chooses afresh.
    const { fight, boromir, legolas, haldir, second, events } = horn({ second: true, boromirStays: true });
    events.push(...stepTo(fight, 33));
    expect(statusOn(events, 'taunt', haldir)).toEqual([
      [13, boromir.id, 73],
      [33, second!.id, 93],
    ]);
    expect([haldir.target, taunterOf(haldir)]).toEqual([second!.id, second!.id]);
    events.push(...stepTo(fight, 73));
    expect([haldir.target, taunterOf(haldir)]).toEqual([second!.id, second!.id]);
    events.push(...stepTo(fight, 93));
    expect(taunterOf(haldir)).toBeNull();
    events.push(...stepTo(fight, 125));
    expect(attacks(events, haldir)).toEqual([
      [1, legolas.id],
      [41, second!.id],
      [81, second!.id],
      [121, legolas.id],
    ]);
  });

  it('is replaced by a newer, shorter taunt, and when that one ends the unit chooses afresh rather than going back to the older taunter', () => {
    // On 20, Legolas taunts Haldir for 0.5 s, until 35, though Boromir's runs to 73.
    const { fight, boromir, legolas, haldir, events } = horn({ boromirStays: true });
    stepTo(fight, 20);
    applyControl(fight, legolas, haldir, 'taunt', 0.5);
    expect(statusOn(fight.events, 'taunt', haldir)).toEqual([
      [13, boromir.id, 73],
      [20, legolas.id, 35],
    ]);
    stepTo(fight, 34);
    expect([haldir.target, taunterOf(haldir)]).toEqual([legolas.id, legolas.id]);
    stepTo(fight, 35);
    expect(taunterOf(haldir)).toBeNull();
    events.push(...stepTo(fight, 45));
    expect(attacks(events, haldir).filter(([tick]) => tick > 35)).toEqual([[41, legolas.id]]);
  });

  it('isn’t shortened in overtime', () => {
    // Boromir casts on 930: the horn lands on 942, a second of overtime in, and the taunt keeps its
    // 60 ticks: until 1002, where a stun would last Math.round(60 × 0.9) = 54 (sim-spec 6.1, 12.1).
    const fight = new Fight(input([placed('boromir', 4, 3), placed('legolas', 3, 3)], [b('haldir', 3, 4)]));
    const [boromir, legolas, haldir] = [unitOf(fight, 'boromir', 'A'), unitOf(fight, 'legolas', 'A'), unitOf(fight, 'haldir', 'B')];
    stunUntil(fight, haldir, 1100);
    stunUntil(fight, legolas, 1100);
    stunUntil(fight, boromir, 930);
    fill(boromir);
    expect(statusOn(stepTo(fight, 942), 'taunt', haldir)).toEqual([[942, boromir.id, 1002]]);
  });
});

describe('taunt: reaching the taunter, casts and the flank charge (sim-spec 8 and 12.3)', () => {
  it('switches a taunted unit that can’t reach its taunter to an enemy it can reach, and back once it can', () => {
    // Boromir on (0, 3), axial (−1, 3), has 5 hexes next to him on the board, all taken: Haldir (on
    // 1 Health) on (1, 3), Radagast on (1, 2) and Pippin on (0, 2), and team B's Éomer on (0, 4) and
    // Faramir on (1, 4). Gimli on (2, 4), axial (0, 4), 2 from Boromir and next to Haldir, is stunned
    // until 13, when the horn taunts him: he can't reach Boromir, so he attacks Haldir, in range,
    // and his blow lands on 20 (sim-spec 9) and kills him. On 20 Haldir's hex is free, and the taunt
    // sends Gimli onto it, next to Boromir.
    const fight = new Fight(
      input(
        [placed('boromir', 0, 3), placed('haldir', 1, 3), placed('radagast', 1, 2), placed('pippin', 0, 2)],
        [b('gimli', 2, 4), b('eomer', 0, 4), b('faramir', 1, 4)],
      ),
    );
    const [boromir, haldir, gimli] = [unitOf(fight, 'boromir', 'A'), unitOf(fight, 'haldir', 'A'), unitOf(fight, 'gimli', 'B')];
    for (const unit of fight.state.units) if (unit !== boromir && unit !== gimli) stunUntil(fight, unit, 200);
    stunUntil(fight, gimli, 13);
    Object.assign(haldir, { health: 1 });
    fill(boromir);
    const events = stepTo(fight, 16);
    stunUntil(fight, boromir, 200);
    events.push(...stepTo(fight, 20));
    expect(taunterOf(gimli)).toBe(boromir.id);
    expect(attacks(events, gimli)).toEqual([[13, haldir.id]]);
    expect(ofType(events, 'death')).toMatchObject([{ tick: 20, unit: haldir.id }]);
    expect(ofType(events, 'move').filter((e) => e.unit === gimli.id).map((e) => [e.tick, e.to])).toEqual([[20, at(1, 3)]]);
    expect(actions(events, gimli)).toEqual([
      [13, 'attack'],
      [20, 'move'],
    ]);
    expect(gimli.target).toBe(boromir.id);
  });

  it('makes a taunted caster’s `target` selector pick its taunter', () => {
    // Beregond on (3, 4) is next to Legolas and 2 from Boromir on (4, 3). Taunted on 13, he casts
    // Shield bash on 14 at Boromir, landing on 26, not at Legolas, the nearer.
    const fight = new Fight(input([placed('boromir', 4, 3), placed('legolas', 3, 3)], [b('beregond', 3, 4)]));
    const [boromir, legolas, beregond] = [unitOf(fight, 'boromir', 'A'), unitOf(fight, 'legolas', 'A'), unitOf(fight, 'beregond', 'B')];
    stunUntil(fight, legolas, 400);
    stunUntil(fight, beregond, 14);
    fill(boromir);
    fill(beregond);
    const events = stepTo(fight, 16);
    stunUntil(fight, boromir, 400);
    events.push(...stepTo(fight, 26));
    const cast = castsOf(events).find((e) => e.unit === beregond.id)!;
    expect(cast).toMatchObject({ tick: 14, releaseTick: 26 });
    expect(cast.aims[0]!.units).toEqual([{ unit: boromir.id, landTick: 26 }]);
    expect(ofType(events, 'damage').filter((e) => e.source === beregond.id).map((e) => [e.tick, e.target])).toEqual([[26, boromir.id]]);
  });

  it('lets a taunted Grishnákh dash to his lowest-Health enemy, then targets the taunter again at his next act', () => {
    // Grishnákh on (3, 5), axial (1, 5), 2 from Boromir, is taunted on 13 and casts Sneak on 14 at
    // Haldir, the enemy with the lowest Health, on (0, 0): both free hexes next to Haldir are 5 away,
    // so the dash sets off at the release, 25, and arrives on 25 + 25 = 50; he is ready on 53.
    const fight = new Fight(input([placed('boromir', 3, 3), placed('haldir', 0, 0)], [b('grishnakh', 3, 5)]));
    const [boromir, haldir, grishnakh] = [unitOf(fight, 'boromir', 'A'), unitOf(fight, 'haldir', 'A'), unitOf(fight, 'grishnakh', 'B')];
    stunUntil(fight, haldir, 400);
    stunUntil(fight, grishnakh, 14);
    fill(boromir);
    fill(grishnakh);
    const events = stepTo(fight, 14);
    expect(castsOf(events).find((e) => e.unit === grishnakh.id)).toMatchObject({ tick: 14, releaseTick: 25, readyTick: 53 });
    expect([grishnakh.target, taunterOf(grishnakh)]).toEqual([haldir.id, boromir.id]);
    stepTo(fight, 16);
    stunUntil(fight, boromir, 400);
    stepTo(fight, 52);
    expect(grishnakh.target).toBe(haldir.id);
    stepTo(fight, 53);
    expect([grishnakh.target, taunterOf(grishnakh)]).toEqual([boromir.id, boromir.id]);
  });

  it('sends a taunted Rider’s flank charge to its taunter', () => {
    // Sharku on (3, 5), axial (1, 5), and Gamling on (4, 5), axial (2, 5), are Riders with their
    // trait, stunned until 60. Boromir on (3, 3), axial (2, 3), is 2 from each, Haldir on (3, 2),
    // axial (2, 2), 3: the farthest within 3, whom they charge untaunted (sim-spec 12.3). Taunted by
    // the horn (13 to 73), they charge Boromir on 60.
    const charge = (taunt: boolean) => {
      const fight = new Fight(input([placed('boromir', 3, 3), placed('haldir', 3, 2)], [b('sharku', 3, 5), b('gamling', 4, 5)]));
      const [boromir, haldir] = [unitOf(fight, 'boromir', 'A'), unitOf(fight, 'haldir', 'A')];
      const riders = [unitOf(fight, 'sharku', 'B'), unitOf(fight, 'gamling', 'B')];
      stunUntil(fight, haldir, 400);
      for (const rider of riders) stunUntil(fight, rider, 60);
      if (taunt) fill(boromir);
      else stunUntil(fight, boromir, 400);
      // Stunned on 15, in his recovery, Boromir doesn't step next to Sharku on 16, his ready tick.
      const events = stepTo(fight, 15);
      stunUntil(fight, boromir, 400);
      events.push(...stepTo(fight, 60));
      const flanks = dashesOf(events).filter((e) => e.kind === 'flank');
      return { boromir, haldir, riders, flanks };
    };
    const untaunted = charge(false);
    expect(untaunted.riders.map((u) => u.target)).toEqual([untaunted.haldir.id, untaunted.haldir.id]);
    const taunted = charge(true);
    expect(taunted.riders.map((u) => u.target)).toEqual([taunted.boromir.id, taunted.boromir.id]);
    expect(taunted.flanks.map((e) => e.unit).sort((x, y) => x - y)).toEqual(taunted.riders.map((u) => u.id).sort((x, y) => x - y));
    for (const flank of taunted.flanks) {
      expect(flank.tick).toBe(60);
      expect(distance(flank.to, taunted.boromir.hex)).toBe(1);
    }
  });
});
