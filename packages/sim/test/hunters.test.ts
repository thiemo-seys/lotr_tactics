// Hunters of the Ring, the Nazgûl trait (docs/design.md section 4, docs/sim-spec.md sections 6.2, 8,
// 9.1, 12.3, 12.6 and 14): a team's Nazgûl hunt a prey on the other team, the One Ring's bearer or
// else the unit holding the most items, choose it as their target ahead of the Burglar rule, deal it
// +20% / +40% damage (doubled on the bearer) and see through the bearer's invisibility.
//
// Boards are in board coordinates: `b` places a team B unit by its board hex (sim-spec 5).

import { describe, expect, it } from 'vitest';
import { Fight, simulateCombat, type PlacedUnit, type UnitState } from '../src/combat/combat.js';
import { finalDamage } from '../src/combat/damage.js';
import type { CombatEvent } from '../src/combat/events.js';
import type { ItemId } from '../src/data/items.js';
import type { MonsterId } from '../src/data/monsters.js';
import type { UnitId } from '../src/data/units.js';
import { distance, fromPlacement, hexEquals } from '../src/hex.js';
// sim-spec 14 lists `preyOf` in the package's API without naming its module.
import { preyOf } from '../src/index.js';
import type { Star, Team } from '../src/types.js';
import { castsOf, dashesOf, hashEvents, input, mirrorMatch, ofType, placed, stepTo } from './helpers.js';

const b = (unitId: UnitId, col: number, row: number, items: readonly ItemId[] = [], star: Star = 1): PlacedUnit => placed(unitId, 6 - col, 7 - row, star, items);
const monsterB = (unitId: MonsterId, col: number, row: number): PlacedUnit => ({ unitId, star: 1, col: 6 - col, row: 7 - row, items: [] });

function unitOf(fight: Fight, unitId: string, team: Team): UnitState {
  return fight.state.units.find((u) => u.unitId === unitId && u.team === team)!;
}

function stunUntil(fight: Fight, unit: UnitState, tick: number): void {
  fight.applyStatus(unit.id, unit.id, { kind: 'stun', seconds: (tick - fight.tick) / 30 });
}

const preyEvents = (events: readonly CombatEvent[]) => ofType(events, 'prey');

/** The first damage `attacker`'s basic attacks deal, and what it would be with `ampPct` (sim-spec 9.1). */
function firstHit(events: readonly CombatEvent[], fight: Fight, attacker: UnitState, ampPct: number) {
  const hit = ofType(events, 'damage').find((e) => e.source === attacker.id && e.kind === 'attack')!;
  const target = fight.state.units[hit.target]!;
  const raw = (attacker.stats.attackDamage * (hit.crit ? attacker.stats.critDamagePct : 100)) / 100;
  return { hit, expected: finalDamage(raw, 'physical', target.stats, { ampPct, overtimePct: 100, reductionPct: 0 }) };
}

describe('choosing the prey', () => {
  it('marks the enemy holding the most items at tick 0, with a `prey` event, and the Nazgûl target it', () => {
    // The Ringwraith and Khamûl make the trait active. Sam, next to the Ringwraith, holds 1 item;
    // Gimli, farther off, holds 2.
    const fight = new Fight(input([placed('ringwraith', 3, 3), placed('khamul', 2, 3)], [b('sam', 3, 4, ['blade']), b('gimli', 3, 6, ['blade', 'bow']), b('haldir', 0, 7)]));
    const [ringwraith, khamul, gimli] = [unitOf(fight, 'ringwraith', 'A'), unitOf(fight, 'khamul', 'A'), unitOf(fight, 'gimli', 'B')];
    expect(preyEvents(fight.events)).toEqual([{ type: 'prey', tick: 0, team: 'A', unit: gimli.id }]);
    fight.step();
    expect([ringwraith.target, khamul.target]).toEqual([gimli.id, gimli.id]);
  });

  it('isn’t chosen without the trait: a lone Nazgûl targets the nearest enemy', () => {
    const fight = new Fight(input([placed('ringwraith', 3, 3), placed('gamling', 2, 3)], [b('sam', 3, 4, ['blade']), b('gimli', 3, 6, ['blade', 'bow'])]));
    expect(preyEvents(fight.events)).toEqual([]);
    fight.step();
    expect(unitOf(fight, 'ringwraith', 'A').target).toBe(unitOf(fight, 'sam', 'B').id);
  });

  it('chooses each team’s prey at tick 0, team A’s first', () => {
    const board = [placed('ringwraith', 3, 3), placed('khamul', 2, 3), placed('gimli', 0, 0, 1, ['blade'])];
    const fight = new Fight(mirrorMatch(board, 1));
    expect(preyEvents(fight.events)).toEqual([
      { type: 'prey', tick: 0, team: 'A', unit: unitOf(fight, 'gimli', 'B').id },
      { type: 'prey', tick: 0, team: 'B', unit: unitOf(fight, 'gimli', 'A').id },
    ]);
  });

  it('in PvE, is the monster with the most max Health', () => {
    const fight = new Fight(input([placed('ringwraith', 3, 3), placed('khamul', 2, 3)], [monsterB('goblin', 3, 4), monsterB('warg', 2, 5), monsterB('cave-troll', 3, 7)]));
    expect(preyEvents(fight.events)).toEqual([{ type: 'prey', tick: 0, team: 'A', unit: unitOf(fight, 'cave-troll', 'B').id }]);
  });

  it('is never a summon', () => {
    // Two Orcs and their grunt hold no items. Both Orcs cost 1 and are 1★; Grishnákh (Skirmisher,
    // 500) has more max Health than Gorbag (Archer, 450).
    const fight = new Fight(input([placed('ringwraith', 3, 3), placed('khamul', 2, 3)], [b('grishnakh', 3, 4), b('gorbag', 0, 7)]));
    const grunt = unitOf(fight, 'orc-grunt', 'B');
    expect(grunt).toBeDefined();
    expect(preyEvents(fight.events)).toEqual([{ type: 'prey', tick: 0, team: 'A', unit: unitOf(fight, 'grishnakh', 'B').id }]);
  });
});

describe('preyOf', () => {
  it('names the One Ring’s bearer first, whatever the others hold', () => {
    expect(preyOf([placed('gimli', 3, 3, 1, ['blade', 'bow', 'mail']), { ...placed('sam', 0, 0), ring: 0 }], [])).toBe(1);
  });

  it('else the unit holding the most items, Rings of Power among them', () => {
    expect(preyOf([placed('sam', 3, 3), placed('haldir', 2, 3, 1, ['narya'])], [])).toBe(1);
    expect(preyOf([placed('sam', 3, 3, 1, ['blade', 'bow']), placed('gimli', 2, 3, 1, ['anduril'])], [])).toBe(0);
  });

  it('breaks ties by cost, star level, max Health as the fight starts, then action slot', () => {
    // Cost: Gimli (3) over Sam (1).
    expect(preyOf([placed('sam', 3, 3, 1, ['blade']), placed('gimli', 2, 3, 1, ['blade'])], [])).toBe(1);
    // Star level: both cost 3.
    expect(preyOf([placed('gimli', 3, 3, 1, ['blade']), placed('boromir', 2, 3, 2, ['blade'])], [])).toBe(1);
    // Max Health: both cost 3 and 1★; Gimli's Bruiser 910 over Éomer's Fighter 780 (sim-spec 7.3).
    expect(preyOf([placed('eomer', 3, 3, 1, ['blade']), placed('gimli', 2, 3, 1, ['blade'])], [])).toBe(1);
    // Max Health with bonuses: Bilbo and Gollum are both 650 with the Hobbit trait's +100; Lembas
    // gives Bilbo +150 more.
    expect(preyOf([placed('gollum', 3, 3, 1, ['blade']), placed('bilbo', 2, 3, 1, ['lembas'])], [])).toBe(1);
    // Action slot: Gimli and Boromir are both 910 at cost 3 and 1★; Boromir in the front row comes first.
    expect(preyOf([placed('gimli', 2, 2, 1, ['blade']), placed('boromir', 3, 3, 1, ['blade'])], [])).toBe(1);
  });

  it('in PvE, goes by max Health, then action slot', () => {
    const monster = (unitId: MonsterId, col: number, row: number): PlacedUnit => ({ unitId, star: 1, col, row, items: [] });
    expect(preyOf([monster('goblin', 3, 3), monster('warg', 0, 0), monster('goblin-archer', 2, 3)], [])).toBe(1);
    expect(preyOf([monster('goblin', 2, 3), monster('goblin', 3, 3)], [])).toBe(0);
  });

  it('is null with no units', () => {
    expect(preyOf([], [])).toBeNull();
  });

  it('names the unit a fight makes the prey, for each team', () => {
    // A's prey: Haldir and Pippin hold 1 item each and are both 1★ at cost 1; Pippin's 450 Health,
    // with the Hobbit trait's +100 and Lembas's +150, is 700 to Haldir's 450. B's: Gimli and Éomer
    // hold 1 each at cost 3; Gimli has 910 Health to Éomer's 780. No one leaps, so the units are
    // still on the hexes they were placed on.
    const A = [placed('ringwraith', 3, 3), placed('khamul', 2, 3), placed('haldir', 0, 0, 1, ['blade']), placed('pippin', 1, 0, 1, ['lembas']), placed('sam', 6, 0)];
    const B = [placed('witch-king', 3, 3), placed('ringwraith', 2, 3), placed('gimli', 4, 3, 1, ['blade']), placed('eomer', 0, 0, 1, ['bow'])];
    const fight = new Fight(input(A, B));
    const named = (team: Team, units: readonly PlacedUnit[]) => {
      const i = preyOf(units, [])!;
      return fight.state.units.find((u) => u.team === team && hexEquals(u.hex, fromPlacement(team, units[i]!)))!.id;
    };
    expect(preyEvents(fight.events)).toEqual([
      { type: 'prey', tick: 0, team: 'A', unit: named('B', B) },
      { type: 'prey', tick: 0, team: 'B', unit: named('A', A) },
    ]);
    expect(named('A', A)).toBe(unitOf(fight, 'pippin', 'A').id);
    expect(named('B', B)).toBe(unitOf(fight, 'gimli', 'B').id);
  });
});

describe('a new prey', () => {
  it('comes right after the prey’s death, and the Nazgûl targeting it choose it', () => {
    // The Ringwraith kills Sam (2 items, on 1 Health) with his blow on 8; Haldir (1 item) is next.
    const fight = new Fight(input([placed('ringwraith', 3, 3), placed('khamul', 0, 0)], [b('sam', 3, 4, ['blade', 'bow']), b('haldir', 0, 7, ['blade']), b('legolas', 6, 7)]));
    const [ringwraith, sam, haldir] = [unitOf(fight, 'ringwraith', 'A'), unitOf(fight, 'sam', 'B'), unitOf(fight, 'haldir', 'B')];
    for (const unit of fight.state.units) if (unit !== ringwraith) stunUntil(fight, unit, 100);
    Object.assign(sam, { health: 1 });
    expect(preyEvents(fight.events).map((e) => e.unit)).toEqual([sam.id]);
    const events = stepTo(fight, 9);
    const death = events.findIndex((e) => e.type === 'death');
    expect(events.slice(death, death + 2)).toEqual([
      { type: 'death', tick: 8, unit: sam.id, executedBy: null },
      { type: 'prey', tick: 8, team: 'A', unit: haldir.id },
    ]);
    expect(ringwraith.target).toBe(haldir.id);
  });

  it('takes the hunt’s amp over from the prey that died', () => {
    // As above, but Haldir stands next to the Ringwraith too, so his next blows go to Haldir, the
    // new prey, with the amp of two Nazgûl.
    const fight = new Fight(input([placed('ringwraith', 3, 3), placed('khamul', 0, 0)], [b('sam', 3, 4, ['blade', 'bow']), b('haldir', 4, 4, ['blade']), b('legolas', 6, 7)]));
    const [ringwraith, sam, haldir] = [unitOf(fight, 'ringwraith', 'A'), unitOf(fight, 'sam', 'B'), unitOf(fight, 'haldir', 'B')];
    expect(distance(ringwraith.hex, haldir.hex)).toBe(1);
    for (const unit of fight.state.units) if (unit !== ringwraith) stunUntil(fight, unit, 200);
    Object.assign(sam, { health: 1 });
    const events = stepTo(fight, 150);
    expect(preyEvents(events).at(-1)).toMatchObject({ tick: 8, unit: haldir.id });
    const hit = ofType(events, 'damage').find((e) => e.source === ringwraith.id && e.target === haldir.id && e.kind === 'attack')!;
    expect(hit.tick).toBeGreaterThan(8);
    const raw = (ringwraith.stats.attackDamage * (hit.crit ? ringwraith.stats.critDamagePct : 100)) / 100;
    expect(hit.amount).toBe(finalDamage(raw, 'physical', haldir.stats, { ampPct: 20, overtimePct: 100, reductionPct: 0 }));
  });

  it('doesn’t come once the fight is over', () => {
    const fight = new Fight(input([placed('ringwraith', 3, 3), placed('khamul', 0, 0)], [b('sam', 3, 4, ['blade'])]));
    Object.assign(unitOf(fight, 'sam', 'B'), { health: 1 });
    while (!fight.isOver()) fight.step();
    expect(preyEvents(fight.events)).toHaveLength(1);
  });
});

describe('the hunt’s damage', () => {
  /**
   * The Ringwraith and Beregond both stand next to Gimli, the prey, and hit him with their first
   * blows on 8. `nazgul` are more Nazgûl, standing far back.
   */
  function blows(nazgul: UnitId[], gimli: PlacedUnit) {
    const fight = new Fight(input([placed('ringwraith', 3, 3), placed('beregond', 2, 3), ...nazgul.map((id, i) => placed(id, 6 - i, 0))], [gimli]));
    const [ringwraith, beregond, prey] = [unitOf(fight, 'ringwraith', 'A'), unitOf(fight, 'beregond', 'A'), unitOf(fight, 'gimli', 'B')];
    stunUntil(fight, prey, 100);
    for (const id of nazgul) stunUntil(fight, unitOf(fight, id, 'A'), 100);
    const events = stepTo(fight, 8);
    return { fight, events, ringwraith, beregond, prey };
  }

  it.each([
    [['khamul'], 20],
    [['khamul', 'witch-king'], 40],
  ] as [UnitId[], number][])('amps a Nazgûl’s damage to the prey, with %j, by %i per cent, and no one else’s', (nazgul, ampPct) => {
    const { fight, events, ringwraith, beregond } = blows(nazgul, b('gimli', 3, 4, ['blade']));
    const hunter = firstHit(events, fight, ringwraith, ampPct);
    expect(hunter.hit.tick).toBe(8);
    expect(hunter.hit.amount).toBe(hunter.expected);
    const other = firstHit(events, fight, beregond, 0);
    expect(other.hit.amount).toBe(other.expected);
  });

  it.each([
    [['khamul'], 40],
    [['khamul', 'witch-king'], 80],
  ] as [UnitId[], number][])('amps it twice as much on the One Ring’s bearer, seen through its invisibility (%j: %i per cent)', (nazgul, ampPct) => {
    const { fight, events, ringwraith, beregond, prey } = blows(nazgul, { ...b('gimli', 3, 4), ring: 0 });
    expect(preyEvents(fight.events)).toEqual([{ type: 'prey', tick: 0, team: 'A', unit: prey.id }]);
    const hunter = firstHit(events, fight, ringwraith, ampPct);
    expect(hunter.hit).toMatchObject({ tick: 8, target: prey.id });
    expect(hunter.hit.amount).toBe(hunter.expected);
    // Beregond can't see the bearer for 3 seconds.
    expect(ofType(events, 'attack').filter((e) => e.unit === beregond.id)).toEqual([]);
  });

  it('gives the Eye’s Nazgûl the amp on the bearer too', () => {
    // The Eye's Nazgûl appears on the first free hex next to the bearer on A's half: (2, 3), as the
    // Ringwraith holds (3, 3). Corruption 0: Attack Damage 40 (sim-spec 12.6).
    const fight = new Fight(input([placed('ringwraith', 3, 3), placed('khamul', 0, 0)], [{ ...b('gimli', 3, 4), ring: 0 }]));
    const [eye, prey] = [unitOf(fight, 'eye-nazgul', 'A'), unitOf(fight, 'gimli', 'B')];
    expect(distance(eye.hex, prey.hex)).toBe(1);
    stunUntil(fight, prey, 100);
    const events = stepTo(fight, 8);
    const hit = firstHit(events, fight, eye, 40);
    expect(hit.hit.target).toBe(prey.id);
    expect(hit.hit.amount).toBe(hit.expected);
  });

  it('lets a Ring of the Nine’s bearer hunt with the Nazgûl', () => {
    // Gimli wears the Nine: with the Ringwraith, two Nazgûl. He goes for Beregond, the prey, past Sam
    // next to him.
    const fight = new Fight(input([placed('gimli', 3, 3, 1, ['ring-of-the-nine']), placed('ringwraith', 0, 0)], [b('sam', 3, 4), b('beregond', 2, 6, ['blade'])]));
    const [gimli, beregond] = [unitOf(fight, 'gimli', 'A'), unitOf(fight, 'beregond', 'B')];
    expect(preyEvents(fight.events)).toEqual([{ type: 'prey', tick: 0, team: 'A', unit: beregond.id }]);
    fight.step();
    expect(gimli.target).toBe(beregond.id);
  });
});

describe('seeing through the One Ring', () => {
  it('sees through untargetability only on the One Ring’s bearer: a prey without it is dropped like any enemy', () => {
    // Gimli, the prey by his items, and Sam both stand next to the Ringwraith; Gimli turns
    // untargetable for 3 seconds before anyone acts.
    const hunt = (ring: boolean) => {
      const fight = new Fight(input([placed('ringwraith', 3, 3), placed('khamul', 0, 0)], [{ ...b('gimli', 3, 4, ['blade', 'bow']), ...(ring ? { ring: 0 } : {}) }, b('sam', 4, 4)]));
      const [ringwraith, gimli, sam] = [unitOf(fight, 'ringwraith', 'A'), unitOf(fight, 'gimli', 'B'), unitOf(fight, 'sam', 'B')];
      expect([distance(ringwraith.hex, gimli.hex), distance(ringwraith.hex, sam.hex)]).toEqual([1, 1]);
      expect(preyEvents(fight.events).map((e) => e.unit)).toEqual([gimli.id]);
      for (const unit of fight.state.units) if (unit !== ringwraith) stunUntil(fight, unit, 100);
      fight.applyStatus(gimli.id, gimli.id, { kind: 'untargetable', seconds: 3 });
      const events = stepTo(fight, 60);
      const struck = ofType(events, 'attack').filter((e) => e.unit === ringwraith.id).map((e) => fight.state.units[e.target]!.unitId);
      return [...new Set(struck)];
    };
    expect(hunt(false)).toEqual(['sam']);
    // The same prey bearing the Ring stays in sight.
    expect(hunt(true)).toEqual(['gimli']);
  });

  it('lets a hunting Nazgûl’s abilities reach the invisible bearer', () => {
    // Black Breath, cast on tick 1, releases on 16 and flies 1 hex: it lands on 19 (sim-spec 10.6).
    const hunt = (partner: UnitId) => {
      const fight = new Fight(input([placed('ringwraith', 3, 3), placed(partner, 0, 0)], [{ ...b('gimli', 3, 4), ring: 0 }]));
      const [ringwraith, gimli] = [unitOf(fight, 'ringwraith', 'A'), unitOf(fight, 'gimli', 'B')];
      for (const unit of fight.state.units) if (unit !== ringwraith) stunUntil(fight, unit, 100);
      Object.assign(ringwraith, { mana: ringwraith.base.maxMana });
      const events = stepTo(fight, 19);
      expect(castsOf(events)).toMatchObject([{ tick: 1, unit: ringwraith.id }]);
      return ofType(events, 'damage').filter((e) => e.source === ringwraith.id && e.kind === 'ability').map((e) => [e.tick, e.target === gimli.id]);
    };
    expect(hunt('khamul')).toEqual([[19, true]]);
    // Without the trait, the bearer stays invisible to the Ringwraith.
    expect(hunt('gamling')).toEqual([]);
  });
});

describe('targeting', () => {
  it('comes ahead of the Burglar rule: a Nazgûl Burglar leaps to the prey at tick 0', () => {
    // The Ringwraith and Merry are Burglars. Gimli, the prey, is 2 from the Ringwraith; Haldir, 4
    // from him, is the farthest enemy, and Merry's.
    const leap = (partner: UnitId) => {
      const fight = new Fight(input([placed('ringwraith', 3, 3), placed('merry', 6, 3), placed(partner, 0, 0)], [b('gimli', 3, 5, ['blade']), b('haldir', 3, 7)]));
      const [ringwraith, merry] = [unitOf(fight, 'ringwraith', 'A'), unitOf(fight, 'merry', 'A')];
      const targetOf = (u: UnitState) => fight.state.units[u.target!]!.unitId;
      expect(dashesOf(fight.events).find((e) => e.unit === ringwraith.id)).toMatchObject({ tick: 0, departTick: 0, kind: 'leap' });
      return [targetOf(ringwraith), targetOf(merry)];
    };
    expect(leap('khamul')).toEqual(['gimli', 'haldir']);
    expect(leap('gamling')).toEqual(['haldir', 'haldir']);
  });
});

describe('no Nazgûl slow', () => {
  it('leaves enemies near the Nazgûl at their own Attack Speed, a Ring of the Nine’s bearer included', () => {
    // Gimli stands next to the Ringwraith and Khamûl; Beregond next to Gimli, who wears the Nine.
    const near = new Fight(input([placed('ringwraith', 3, 3), placed('khamul', 2, 3)], [b('gimli', 3, 4), b('haldir', 3, 7)]));
    const gimli = unitOf(near, 'gimli', 'B');
    expect(gimli.stats.attackSpeed).toBe(gimli.base.attackSpeed);
    near.step();
    expect(gimli.stats.attackSpeed).toBe(gimli.base.attackSpeed);
    const nine = new Fight(input([placed('gimli', 3, 3, 1, ['ring-of-the-nine']), placed('ringwraith', 2, 3)], [b('beregond', 3, 4)]));
    const beregond = unitOf(nine, 'beregond', 'B');
    expect(beregond.stats.attackSpeed).toBe(beregond.base.attackSpeed);
  });
});

describe('determinism', () => {
  it('gives the same event log for the same input', () => {
    const A = [placed('ringwraith', 3, 3), placed('khamul', 2, 3), placed('witch-king', 4, 3), placed('sauron', 3, 0)];
    const B = [placed('aragorn', 3, 3, 1, ['blade', 'bow']), { ...placed('frodo', 2, 0), ring: 3 }, placed('legolas', 5, 0, 1, ['anduril'])];
    const fight = { ...input(A, B, 9), oneRingCorruption: 3 };
    expect(hashEvents(simulateCombat(fight).events)).toBe(hashEvents(simulateCombat(fight).events));
  });
});
