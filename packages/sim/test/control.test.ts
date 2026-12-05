// Slice A2's control effects and displacements, as the sim builds them: silence and taunt
// (docs/sim-spec.md section 12.1), knockbacks, swaps and throws (sections 10.4 and 10.6,
// Displacement, Swaps and Throws), execute (section 10.3), the new selector, and stout hearts on
// each of them (section 12.3). The section 15 list has its own tests; these cover the edges of how
// the sim does it.
//
// Boards are in board coordinates: `b` places a team B unit by its board hex (sim-spec 5).

import { describe, expect, it } from 'vitest';
import { select, type AbilityUnit, type SelectionContext } from '../src/combat/abilities.js';
import { Fight, type PlacedUnit, type UnitState } from '../src/combat/combat.js';
import type { CombatEvent } from '../src/combat/events.js';
import type { Unit } from '../src/combat/fighters.js';
import type { ItemId } from '../src/data/items.js';
import type { UnitId } from '../src/data/units.js';
import { boardIndex, fromOffset, hexEquals, knockbackPath, mirror, type Hex } from '../src/hex.js';
import { createRng } from '../src/rng.js';
import type { Star, Team } from '../src/types.js';
import { castsOf, input, ofType, placed, stepTo } from './helpers.js';

/** A hex by its board (col, row). */
const at = (col: number, row: number): Hex => fromOffset({ col, row });

/** A team B unit placed on board hex (col, row). */
const b = (unitId: UnitId, col: number, row: number, items: readonly ItemId[] = []): PlacedUnit => placed(unitId, 6 - col, 7 - row, 1, items);

function fightOf(A: readonly PlacedUnit[], B: readonly PlacedUnit[]): Fight {
  return new Fight(input(A, B));
}

/** The unit standing on board hex (col, row) at the start. */
function on(fight: Fight, col: number, row: number): Unit {
  const unit = fight.state.units.find((u) => hexEquals(u.hex, at(col, row)));
  if (unit === undefined) throw new Error(`No unit on (${col}, ${row}).`);
  return unit as Unit;
}

function fill(unit: UnitState): void {
  Object.assign(unit, { mana: unit.base.maxMana });
}

function shrugsOf(unit: UnitState): number {
  return (unit as unknown as { shrugs: number }).shrugs;
}

const displaces = (events: readonly CombatEvent[]) => ofType(events, 'displace');
const attacksBy = (events: readonly CombatEvent[], unit: UnitState) => ofType(events, 'attack').filter((e) => e.unit === unit.id);
const castsBy = (events: readonly CombatEvent[], unit: UnitState) => castsOf(events).filter((e) => e.unit === unit.id);

describe('silence', () => {
  it('keeps a unit at full mana from casting, so it attacks with its mana held at max, and it casts as the silence ends', () => {
    const fight = fightOf([placed('gimli', 3, 3)], [b('gimli', 3, 4)]);
    const [gimli, enemy] = [on(fight, 3, 3), on(fight, 3, 4)];
    fill(gimli);
    fight.applyStatus(enemy.id, gimli.id, { kind: 'silence', seconds: 1 });
    expect(fight.events.at(-1)).toEqual({ type: 'status', tick: 0, source: enemy.id, target: gimli.id, status: 'silence', stat: null, value: null, expiresTick: 30, trait: null });
    const silenced = stepTo(fight, 29);
    expect(castsBy(silenced, gimli)).toEqual([]);
    expect(attacksBy(silenced, gimli).length).toBeGreaterThan(0);
    expect(gimli.mana).toBe(gimli.base.maxMana);
    expect(gimli.statuses.has('silence')).toBe(true);
    // It ends on 30, and he casts at his act that tick.
    const after = stepTo(fight, 30);
    expect(gimli.statuses.has('silence')).toBe(false);
    expect(castsBy(after, gimli).map((c) => c.tick)).toEqual([30]);
  });

  it('stops nothing already started: a cast in its wind-up still goes off at its release', () => {
    // Gandalf casts on 1, releasing on 19; the silence on 5 leaves it be.
    const fight = fightOf([placed('gandalf', 3, 3)], [b('gimli', 3, 4)]);
    const [gandalf, gimli] = [on(fight, 3, 3), on(fight, 3, 4)];
    fill(gandalf);
    const events = stepTo(fight, 5);
    expect(castsBy(events, gandalf).map((c) => [c.tick, c.releaseTick])).toEqual([[1, 19]]);
    fight.applyStatus(gimli.id, gandalf.id, { kind: 'silence', seconds: 3 });
    events.push(...stepTo(fight, 19));
    expect(ofType(events, 'interrupt')).toEqual([]);
    expect(ofType(events, 'damage').filter((e) => e.source === gandalf.id && e.kind === 'ability').map((e) => e.tick)).toEqual([19]);
    expect(ofType(events, 'status').filter((e) => e.source === gandalf.id && e.status === 'stun').map((e) => e.target)).toEqual([gimli.id]);
  });

  it('extends only if it lasts longer, and isn’t blocked by stun immunity', () => {
    const fight = fightOf([placed('gimli', 3, 3)], [b('gimli', 3, 4)]);
    const [gimli, enemy] = [on(fight, 3, 3), on(fight, 3, 4)];
    fight.applyStatus(gimli.id, gimli.id, { kind: 'stunImmune', seconds: 5 });
    const silences = () => ofType(fight.events, 'status').filter((e) => e.status === 'silence').map((e) => e.expiresTick);
    fight.applyStatus(enemy.id, gimli.id, { kind: 'silence', seconds: 2 });
    fight.applyStatus(enemy.id, gimli.id, { kind: 'silence', seconds: 1 });
    expect(silences()).toEqual([60]);
    fight.applyStatus(enemy.id, gimli.id, { kind: 'silence', seconds: 3 });
    expect(silences()).toEqual([60, 90]);
    // A stun is blocked, as ever.
    fight.applyStatus(enemy.id, gimli.id, { kind: 'stun', seconds: 1 });
    expect(gimli.statuses.has('stun')).toBe(false);
  });
});

describe('taunt', () => {
  /** Gimli (A) on (3, 3), with Haldir (B) on (3, 4), whom he targets by the tie-break, and Boromir (B) on (4, 4). */
  function taunted() {
    const fight = fightOf([placed('gimli', 3, 3)], [b('haldir', 3, 4), b('boromir', 4, 4)]);
    return { fight, gimli: on(fight, 3, 3), haldir: on(fight, 3, 4), boromir: on(fight, 4, 4) };
  }

  it('turns the unit on its taunter at once, holds it there, and clears the target as it expires, so it chooses afresh', () => {
    const { fight, gimli, haldir, boromir } = taunted();
    fight.applyStatus(boromir.id, gimli.id, { kind: 'taunt', seconds: 1 });
    expect(fight.events.at(-1)).toEqual({ type: 'status', tick: 0, source: boromir.id, target: gimli.id, status: 'taunt', stat: null, value: null, expiresTick: 30, trait: null });
    expect([gimli.taunter, gimli.target]).toEqual([boromir.id, boromir.id]);
    const held = stepTo(fight, 29);
    expect(attacksBy(held, gimli).map((a) => a.target)).toEqual(attacksBy(held, gimli).map(() => boromir.id));
    expect(attacksBy(held, gimli).length).toBeGreaterThan(0);
    expect(gimli.taunter).toBe(boromir.id);
    // On 30 it ends with no event; his next attack goes back to Haldir, whom the usual rules choose.
    const ending = stepTo(fight, 30);
    expect(ending.filter((e) => e.type === 'status' && e.target === gimli.id)).toEqual([]);
    expect(gimli.taunter).toBeNull();
    const later = [...ending, ...stepTo(fight, 90)];
    expect(attacksBy(later, gimli)[0]?.target).toBe(haldir.id);
  });

  it('is replaced by a newer one, shorter or not, which moves the target to the new taunter', () => {
    const { fight, gimli, haldir, boromir } = taunted();
    fight.applyStatus(boromir.id, gimli.id, { kind: 'taunt', seconds: 3 });
    fight.applyStatus(haldir.id, gimli.id, { kind: 'taunt', seconds: 1 });
    expect([gimli.taunter, gimli.target]).toEqual([haldir.id, haldir.id]);
    expect(ofType(fight.events, 'status').filter((e) => e.status === 'taunt').map((e) => [e.source, e.expiresTick])).toEqual([
      [boromir.id, 90],
      [haldir.id, 30],
    ]);
    stepTo(fight, 30);
    expect(gimli.taunter).toBeNull();
  });

  it('ends early as its taunter dies or becomes untargetable, and one from an untargetable taunter doesn’t take hold', () => {
    const { fight, gimli, haldir, boromir } = taunted();
    fight.applyStatus(boromir.id, gimli.id, { kind: 'taunt', seconds: 3 });
    fight.applyStatus(boromir.id, boromir.id, { kind: 'untargetable', seconds: 1 });
    expect([gimli.taunter, gimli.target]).toEqual([null, null]);
    const count = fight.events.length;
    fight.applyStatus(boromir.id, gimli.id, { kind: 'taunt', seconds: 3 });
    expect(fight.events.length).toBe(count);
    expect(gimli.taunter).toBeNull();
    // Haldir's taunt ends as he dies: Gimli's blow on 8 kills him.
    fight.applyStatus(haldir.id, gimli.id, { kind: 'taunt', seconds: 3 });
    Object.assign(haldir, { health: 1 });
    const events = stepTo(fight, 8);
    expect(ofType(events, 'death')).toEqual([{ type: 'death', tick: 8, unit: haldir.id, executedBy: null }]);
    expect([gimli.taunter, gimli.target]).toEqual([null, null]);
  });

  it('makes a taunted caster’s target selector pick the taunter', () => {
    // Haldir, on (3, 4), comes first by the tie-break; taunted by Boromir, Aragorn's Andúril, on his target, hits Boromir.
    const fight = fightOf([placed('aragorn', 3, 3)], [b('haldir', 3, 4), b('boromir', 4, 4)]);
    const [aragorn, boromir] = [on(fight, 3, 3), on(fight, 4, 4)];
    fill(aragorn);
    fight.applyStatus(boromir.id, aragorn.id, { kind: 'taunt', seconds: 2 });
    const events = stepTo(fight, 20);
    expect(ofType(events, 'damage').filter((e) => e.source === aragorn.id && e.kind === 'ability').map((e) => e.target)).toEqual([boromir.id]);
  });
});

describe('knockback', () => {
  it('pushes along the direction nearest the line from the origin, ties to the earlier one, in the caster’s perspective', () => {
    // v = (1, 1): directions (1, 0) and (0, 1) score 3 each, and team A takes (1, 0), its first.
    const origin = { q: 2, r: 2 };
    const hex = { q: 3, r: 3 };
    expect(knockbackPath('A', origin, hex, 2)).toEqual([
      { q: 4, r: 3 },
      { q: 5, r: 3 },
    ]);
    // Team B sees the board mirrored, and makes the same choice in its own perspective.
    expect(knockbackPath('B', mirror(origin), mirror(hex), 2)).toEqual(knockbackPath('A', origin, hex, 2).map(mirror));
    // Straight on: v = (0, 2) is direction (0, 1).
    expect(knockbackPath('A', origin, { q: 2, r: 4 }, 1)).toEqual([{ q: 2, r: 5 }]);
    expect(knockbackPath('A', origin, origin, 2)).toEqual([]);
  });

  it('stops before an occupied hex, moves nothing with no room, and never moves a Large unit', () => {
    // Sauron's Sweep, released on 16, faces his target Gimli on (3, 4): its cone holds (3, 4) and (4, 4) next to him,
    // and (2, 4) and (2, 5) beyond. Haldir on (2, 4), the farthest, goes first: his way, (1, 4), is Faramir's, so he
    // stays. Gimli's way runs to (2, 5), then (2, 6), where Legolas stands, so he is pushed 1 hex. Treebeard on (4, 4)
    // is Large. The archers stand and shoot, so nobody else moves.
    const fight = fightOf(
      [placed('sauron', 3, 3)],
      [b('gimli', 3, 4), b('treebeard', 4, 4), b('haldir', 2, 4), b('faramir', 1, 4), b('legolas', 2, 6)],
    );
    const [sauron, gimli, treebeard, haldir] = [on(fight, 3, 3), on(fight, 3, 4), on(fight, 4, 4), on(fight, 2, 4)];
    fill(sauron);
    const events = stepTo(fight, 16);
    expect(castsBy(events, sauron)[0]!.releaseTick).toBe(16);
    const hit = ofType(events, 'damage').filter((e) => e.source === sauron.id && e.kind === 'ability').map((e) => e.target);
    expect(hit.sort()).toEqual([gimli.id, treebeard.id, haldir.id].sort());
    expect(displaces(events)).toEqual([
      { type: 'displace', tick: 16, unit: gimli.id, source: sauron.id, kind: 'knockback', path: [at(3, 4), at(2, 5)], departTick: 16, arriveTick: 21 },
    ]);
    expect([treebeard.hex, haldir.hex]).toEqual([at(4, 4), at(2, 4)]);
  });

  it('pushes the farther unit first, so the nearer one follows through the hexes it leaves (the sim-spec 10.6 example)', () => {
    // Sauron's Sweep, released on 16, lands on Éomer next to him and Legolas behind Éomer. Legolas, the farther,
    // is pushed 2 hexes; then Éomer's two hexes beyond are free, the first as Legolas has left it and the second
    // as Legolas only passes through it, so he is pushed 2 hexes too, ending next to Legolas. Both arrive on 26.
    const fight = fightOf([placed('sauron', 3, 3)], [b('eomer', 3, 4), b('legolas', 2, 5)]);
    const [sauron, eomer, legolas] = [on(fight, 3, 3), on(fight, 3, 4), on(fight, 2, 5)];
    fill(sauron);
    const events = stepTo(fight, 16);
    const [first, second] = [at(3, 4), at(2, 5)];
    const beyond = knockbackPath('A', sauron.hex, second, 2);
    expect(displaces(events)).toEqual([
      { type: 'displace', tick: 16, unit: legolas.id, source: sauron.id, kind: 'knockback', path: [second, ...beyond], departTick: 16, arriveTick: 26 },
      { type: 'displace', tick: 16, unit: eomer.id, source: sauron.id, kind: 'knockback', path: [first, second, beyond[0]!], departTick: 16, arriveTick: 26 },
    ]);
    expect(beyond).toHaveLength(2);
  });

  it('keeps a knocked-back unit busy until it arrives, then lets it act on its arrival tick', () => {
    // Théoden's Forth Eorlingas! knocks Haldir from (2, 6) to (1, 7) on 27, arriving on 32 (abilities.test.ts).
    const fight = fightOf([placed('theoden', 3, 3)], [b('gimli', 3, 4), b('haldir', 2, 6), b('radagast', 2, 5)]);
    const [theoden, haldir] = [on(fight, 3, 3), on(fight, 2, 6)];
    fill(theoden);
    const events = stepTo(fight, 27);
    expect(displaces(events)).toEqual([
      { type: 'displace', tick: 27, unit: haldir.id, source: theoden.id, kind: 'knockback', path: [at(2, 6), at(1, 7)], departTick: 27, arriveTick: 32 },
    ]);
    expect((haldir as Unit).busyUntil).toBe(32);
    const between = stepTo(fight, 31);
    expect(between.filter((e) => (e.type === 'attack' || e.type === 'move' || e.type === 'cast') && e.unit === haldir.id)).toEqual([]);
  });

  it('interrupts nothing in a wind-up: the cast goes off at its release from the new hex, and the caster stays busy until it arrives', () => {
    // Gandalf casts on 1, releasing on 19; Sauron's Sweep, released on 16, knocks him 2 hexes, to arrive on 26.
    const fight = fightOf([placed('gandalf', 3, 3)], [b('sauron', 3, 4)]);
    const [gandalf, sauron] = [on(fight, 3, 3), on(fight, 3, 4)];
    fill(gandalf);
    fill(sauron);
    const events = stepTo(fight, 19);
    const casts = castsOf(events);
    expect(casts.map((c) => [c.unit, c.releaseTick])).toEqual(
      expect.arrayContaining([
        [gandalf.id, 19],
        [sauron.id, 16],
      ]),
    );
    const push = displaces(events).find((e) => e.unit === gandalf.id)!;
    expect(push).toMatchObject({ tick: 16, kind: 'knockback', source: sauron.id, arriveTick: 26 });
    expect(push.path).toHaveLength(3);
    expect(ofType(events, 'interrupt')).toEqual([]);
    expect(ofType(events, 'damage').filter((e) => e.source === gandalf.id && e.kind === 'ability').map((e) => [e.tick, e.target])).toEqual([[19, sauron.id]]);
    // Sauron is Large: Gandalf's stun holds him, but nothing would ever move him.
    expect(gandalf.hex).toEqual(push.path.at(-1));
    expect((gandalf as Unit).busyUntil).toBe(Math.max(26, casts.find((c) => c.unit === gandalf.id)!.readyTick));
  });
});

describe('stout hearts on the new control effects', () => {
  /** Sam (A) on (3, 3), with Pippin behind for the trait's first shrug. */
  const hobbits = [placed('sam', 3, 3), placed('pippin', 0, 0)];

  it('shrugs a silence and a taunt, and spends nothing on a taunt from an untargetable taunter', () => {
    const fight = fightOf(hobbits, [b('gimli', 3, 4), b('boromir', 4, 4)]);
    const [sam, gimli, boromir] = [on(fight, 3, 3), on(fight, 3, 4), on(fight, 4, 4)];
    expect(shrugsOf(sam)).toBe(1);
    fight.applyStatus(boromir.id, boromir.id, { kind: 'untargetable', seconds: 1 });
    fight.applyStatus(boromir.id, sam.id, { kind: 'taunt', seconds: 2 });
    expect(shrugsOf(sam)).toBe(1);
    fight.applyStatus(gimli.id, sam.id, { kind: 'silence', seconds: 2 });
    expect(fight.events.at(-1)).toEqual({ type: 'shrug', tick: 0, unit: sam.id, source: gimli.id, status: 'silence', left: 0 });
    expect(sam.statuses.has('silence')).toBe(false);
    fight.applyStatus(gimli.id, sam.id, { kind: 'taunt', seconds: 2 });
    expect(sam.taunter).toBe(gimli.id);
  });

  it('shrugs a knockback in place of its displace event, the damage still landing', () => {
    const fight = fightOf([placed('sauron', 3, 3)], [b('sam', 3, 4), b('pippin', 0, 7)]);
    const [sauron, sam] = [on(fight, 3, 3), on(fight, 3, 4)];
    fill(sauron);
    const events = stepTo(fight, 16);
    expect(ofType(events, 'shrug')).toEqual([{ type: 'shrug', tick: 16, unit: sam.id, source: sauron.id, status: 'knockback', left: 0 }]);
    expect(displaces(events)).toEqual([]);
    expect(ofType(events, 'damage').filter((e) => e.source === sauron.id && e.kind === 'ability').map((e) => e.target)).toEqual([sam.id]);
    expect(sam.hex).toEqual(at(3, 4));
  });

  it('spends nothing on a knockback with no room to move the Hobbit', () => {
    // Sam on (3, 4), with Treebeard on (2, 5), the hex beyond him from Sauron's (3, 3). Treebeard is in the cone too,
    // but Large, so he isn't moved out of the way, and a stun holds him there until then.
    const fight = fightOf([placed('sauron', 3, 3)], [b('sam', 3, 4), b('pippin', 6, 7), b('treebeard', 2, 5)]);
    const [sauron, sam, treebeard] = [on(fight, 3, 3), on(fight, 3, 4), on(fight, 2, 5)];
    fill(sauron);
    fight.applyStatus(treebeard.id, treebeard.id, { kind: 'stun', seconds: 1 });
    expect(knockbackPath('A', at(3, 3), at(3, 4), 1)).toEqual([at(2, 5)]);
    const events = stepTo(fight, 16);
    expect(ofType(events, 'shrug')).toEqual([]);
    expect(displaces(events).filter((e) => e.unit === sam.id)).toEqual([]);
    expect(shrugsOf(sam)).toBe(1);
  });

  it('shrugs a throw: the Hobbit stays put, and the boulder lands on the area all the same', () => {
    // Treebeard's target is Sam, next to him; the lob lands on 39 round the landing hex, where Sam isn't.
    const fight = fightOf([placed('treebeard', 3, 3)], [b('sam', 3, 4), b('pippin', 6, 7), b('eomer', 2, 7), b('haldir', 3, 7), b('radagast', 4, 7)]);
    const [treebeard, sam] = [on(fight, 3, 3), on(fight, 3, 4)];
    fill(treebeard);
    const events = stepTo(fight, 39);
    expect(ofType(events, 'shrug')).toEqual([{ type: 'shrug', tick: 16, unit: sam.id, source: treebeard.id, status: 'throw', left: 0 }]);
    expect(displaces(events)).toEqual([]);
    expect(sam.hex).toEqual(at(3, 4));
    const hit = ofType(events, 'damage').filter((e) => e.source === treebeard.id && e.kind === 'ability');
    expect(hit.map((e) => e.tick)).toEqual(hit.map(() => 39));
    expect(hit.map((e) => e.target)).not.toContain(sam.id);
    expect(hit.length).toBeGreaterThan(0);
  });
});

describe('swap', () => {
  /** Sam (A) on (3, 3) and a wounded Haldir on (2, 3) next to him, against Gimli far off. */
  function loyal(ally: UnitId = 'haldir') {
    const fight = fightOf([placed('sam', 3, 3), placed(ally, 2, 3)], [b('gimli', 3, 7)]);
    const [sam, friend] = [on(fight, 3, 3), on(fight, 2, 3)];
    Object.assign(friend, { health: friend.health - 200 });
    fill(sam);
    return { fight, sam, friend };
  }

  it('picks the ally with the lowest Health % within the radius, without the caster, nearer and then by the tie-break on a tie', () => {
    const unit = (team: Team, col: number, row: number, health: number, slot: number): AbilityUnit => ({
      team,
      hex: at(col, row),
      slot,
      origin: 'hobbit',
      health,
      stats: { maxHealth: 500 },
    });
    const sam = unit('A', 3, 3, 100, 0);
    const half = unit('A', 2, 3, 250, 1);
    const halfFar = unit('A', 1, 3, 250, 2);
    const low = unit('A', 3, 0, 50, 3);
    const ctx: SelectionContext<AbilityUnit> = { caster: sam, allies: [sam, low, halfFar, half], enemies: [], target: () => null };
    expect(select({ kind: 'lowestHealthPctAllyWithin', radius: 2, self: false }, ctx).units).toEqual([half]);
    expect(select({ kind: 'lowestHealthPctAllyWithin', radius: 2, self: true }, ctx).units).toEqual([sam]);
    expect(select({ kind: 'lowestHealthPctAllyWithin', radius: 3, self: false }, ctx).units).toEqual([low]);
    expect(select({ kind: 'lowestHealthPctAllyWithin', radius: 2, self: false }, { ...ctx, allies: [sam] }).units).toEqual([]);
  });

  it('moves nothing, and lets the claims lapse, when the ally dies before the release', () => {
    const { fight, sam, friend } = loyal();
    const events = stepTo(fight, 12);
    expect(castsBy(events, sam).map((c) => c.releaseTick)).toEqual([13]);
    Object.assign(friend, { alive: false, health: 0 });
    events.push(...stepTo(fight, 13));
    expect(displaces(events)).toEqual([]);
    expect(sam.hex).toEqual(at(3, 3));
    expect((fight as unknown as { claims: unknown[] }).claims).toEqual([]);
  });

  it('moves nothing and frees both hexes when the cast is interrupted, with Sam’s mana back at max', () => {
    const { fight, sam, friend } = loyal();
    stepTo(fight, 5);
    expect((fight as unknown as { claims: unknown[] }).claims).toHaveLength(2);
    fight.applyStatus(friend.id, sam.id, { kind: 'stun', seconds: 1 });
    expect(fight.events.at(-1)).toMatchObject({ type: 'interrupt', unit: sam.id });
    expect((fight as unknown as { claims: unknown[] }).claims).toEqual([]);
    expect(sam.mana).toBe(sam.base.maxMana);
    const events = stepTo(fight, 30);
    expect(displaces(events)).toEqual([]);
    expect([sam.hex, friend.hex]).toEqual([at(3, 3), at(2, 3)]);
  });

  it('never moves a Large ally, claims nothing for it, and still heals it where it stands', () => {
    const { fight, sam, friend } = loyal('treebeard');
    const events = stepTo(fight, 13);
    expect((fight as unknown as { claims: unknown[] }).claims).toEqual([]);
    expect(displaces(events)).toEqual([]);
    expect(ofType(events, 'heal').filter((e) => e.source === sam.id).map((e) => [e.tick, e.target])).toEqual([[13, friend.id]]);
    expect(sam.hex).toEqual(at(3, 3));
  });

  it('leaves a caster whose own hex another swap has claimed with nobody to swap with, so no two units share a hex', () => {
    // Both Sams cast on 1. The first, on (2, 3), acts first and takes the second, on (3, 3), the most wounded ally near
    // him. The second's hex is claimed, so his Loyal picks nobody, though Haldir, on (1, 3), is within 2: it moves
    // nobody and heals nobody. The first pair swap on 13.
    const fight = fightOf([placed('sam', 2, 3), placed('sam', 3, 3), placed('haldir', 1, 3)], [b('gimli', 3, 7)]);
    const [first, second, haldir] = [on(fight, 2, 3), on(fight, 3, 3), on(fight, 1, 3)];
    Object.assign(second, { health: second.health - 300 });
    Object.assign(haldir, { health: haldir.health - 50 });
    fill(first);
    fill(second);
    const events = stepTo(fight, 13);
    const casts = castsOf(events);
    expect(casts.map((c) => [c.unit, c.tick, c.aims[0]!.units.map((u) => u.unit)])).toEqual([
      [first.id, 1, [second.id]],
      [second.id, 1, []],
    ]);
    expect(displaces(events).map((e) => [e.unit, e.tick])).toEqual([
      [first.id, 13],
      [second.id, 13],
    ]);
    expect(ofType(events, 'heal').filter((e) => e.source === second.id)).toEqual([]);
    expect([first.hex, second.hex]).toEqual([at(3, 3), at(2, 3)]);
    expect(displaces(events).filter((e) => e.unit === haldir.id)).toEqual([]);
  });

  it('moves a Hobbit ally with no shrug spent', () => {
    const { fight, sam, friend } = loyal('pippin');
    expect(shrugsOf(friend)).toBe(1);
    const events = stepTo(fight, 13);
    expect(displaces(events).map((e) => [e.unit, e.kind])).toEqual([
      [sam.id, 'swap'],
      [friend.id, 'swap'],
    ]);
    expect(ofType(events, 'shrug')).toEqual([]);
    expect(shrugsOf(friend)).toBe(1);
  });
  it('never leaves two units on one hex when the ally is displaced before the swap and then charges', () => {
    // From the determinism audit, with its stream of draws: Sam casts Loyal on Théoden, claiming
    // Théoden's hex for himself and holding his own for Théoden; Sauron knocks Théoden off his hex; he
    // casts Forth Eorlingas!, whose charge must not end on the hex claimed for Sam, or after the swap
    // both stand on it (sim-spec 10.4, Swap, and section 11).
    const board = (units: readonly (readonly [UnitId, number, number, Star, ...ItemId[]])[]): PlacedUnit[] =>
      units.map(([unitId, col, row, star, ...items]) => placed(unitId, col, row, star, items));
    const A = board([['treebeard', 1, 2, 2], ['boromir', 2, 0, 2], ['theoden', 6, 2, 2, 'orcrist'], ['boromir', 0, 2, 2], ['sam', 0, 1, 3], ['balin', 4, 2, 1, 'galadhrim-bow'], ['grishnakh', 0, 3, 1], ['ringwraith', 1, 0, 2], ['theoden', 1, 1, 3]]);
    const B = board([['sauron', 0, 0, 2], ['grishnakh', 3, 3, 2], ['gandalf', 2, 1, 1, 'kings-banner'], ['sauron', 1, 2, 3, 'miruvor'], ['grishnakh', 5, 3, 2], ['sauron', 3, 2, 2, 'sting'], ['radagast', 0, 1, 2], ['ringwraith', 2, 2, 3]]);
    const fight = new Fight({ ...input(A, B), seed: 15, stage: 3 });
    const draws = createRng(15 * 7919 + 13);
    (fight as unknown as { rng: () => number }).rng = () => draws();
    const swapped = new Set<number>();
    for (let tick = 1; tick <= 3000 && !fight.isOver(); tick++) {
      for (const e of fight.step()) if (e.type === 'displace' && e.kind === 'swap') swapped.add(e.unit);
      const hexes = fight.state.units.filter((u) => u.alive).map((u) => boardIndex(u.hex));
      expect(new Set(hexes).size, `tick ${tick}`).toBe(hexes.length);
    }
    expect(swapped.size).toBeGreaterThan(0);
  });
});

describe('throw', () => {
  /** Treebeard (A) on (3, 3) with his target on (3, 4), and three enemies on board row 7 round (3, 7). */
  function hoom(target: UnitId) {
    const fight = fightOf([placed('treebeard', 3, 3)], [b(target, 3, 4), b('eomer', 2, 7), b('haldir', 3, 7), b('radagast', 4, 7)]);
    const [treebeard, thrown] = [on(fight, 3, 3), on(fight, 3, 4)];
    fill(treebeard);
    return { fight, treebeard, thrown };
  }

  it('doesn’t lift a Large target or claim a hex for it; the boulder lands on the same hexes', () => {
    const { fight, treebeard, thrown } = hoom('treebeard');
    const [eomer, haldir] = [on(fight, 2, 7), on(fight, 3, 7)];
    const events = stepTo(fight, 1);
    const [throwAim, areaAim] = castsBy(events, treebeard)[0]!.aims;
    expect(throwAim).toMatchObject({ delivery: 'throw', units: [{ unit: thrown.id, landTick: 39 }] });
    expect(areaAim).toMatchObject({ delivery: 'lob', centre: at(3, 6) });
    expect((fight as unknown as { claims: unknown[] }).claims).toEqual([]);
    events.push(...stepTo(fight, 39));
    expect(displaces(events)).toEqual([]);
    expect(thrown.hex).toEqual(at(3, 4));
    const hit = ofType(events, 'damage').filter((e) => e.source === treebeard.id && e.kind === 'ability');
    // Round (3, 6): Éomer on (2, 7) and Haldir on (3, 7); Radagast on (4, 7) is 2 hexes away.
    expect(hit.map((e) => [e.tick, e.target]).sort()).toEqual([
      [39, haldir.id],
      [39, eomer.id],
    ].sort());
  });

  it('doesn’t lift a target that has become untargetable by the release, and the claim lapses', () => {
    const { fight, treebeard, thrown } = hoom('gimli');
    stepTo(fight, 10);
    expect((fight as unknown as { claims: unknown[] }).claims).toHaveLength(1);
    fight.applyStatus(thrown.id, thrown.id, { kind: 'untargetable', seconds: 1 });
    const events = stepTo(fight, 16);
    expect(displaces(events)).toEqual([]);
    expect((fight as unknown as { claims: unknown[] }).claims).toEqual([]);
    expect(thrown.hex).toEqual(at(3, 4));
    expect(treebeard.alive).toBe(true);
  });

  it('lifts nothing when the cast is interrupted, and frees the landing hex', () => {
    const { fight, treebeard, thrown } = hoom('gimli');
    stepTo(fight, 10);
    fight.applyStatus(thrown.id, treebeard.id, { kind: 'stun', seconds: 1 });
    expect(fight.events.at(-1)).toMatchObject({ type: 'interrupt', unit: treebeard.id });
    expect((fight as unknown as { claims: unknown[] }).claims).toEqual([]);
    const events = stepTo(fight, 39);
    expect(displaces(events)).toEqual([]);
    expect(ofType(events, 'damage').filter((e) => e.source === treebeard.id && e.kind === 'ability')).toEqual([]);
  });
});

describe('execute', () => {
  /** Grishnákh (A) on (3, 3) and Haldir (B) on (3, 4), the lowest-Health enemy. */
  function stab(items: readonly ItemId[] = []) {
    const fight = fightOf([placed('grishnakh', 3, 3, 1, items)], [b('haldir', 3, 4), b('gimli', 6, 7)]);
    const [grishnakh, haldir] = [on(fight, 3, 3), on(fight, 3, 4)];
    fill(grishnakh);
    return { fight, grishnakh, haldir };
  }

  it('kills past any shield, with no damage event of its own, and the death names the executioner', () => {
    const { fight, grishnakh, haldir } = stab();
    // At 10% Health, behind a shield that soaks the whole stab.
    Object.assign(haldir, { health: Math.floor(haldir.stats.maxHealth / 10) });
    fight.addShield(haldir.id, haldir.id, 5000, 10);
    const events = stepTo(fight, 40);
    const blows = ofType(events, 'damage').filter((e) => e.source === grishnakh.id && e.kind === 'ability');
    expect(blows).toHaveLength(1);
    expect(blows[0]!.absorbed).toBe(blows[0]!.amount);
    expect(ofType(events, 'death')).toEqual([{ type: 'death', tick: blows[0]!.tick, unit: haldir.id, executedBy: grishnakh.id }]);
    // The kill is his: nothing else of the death is a damage event.
    expect(ofType(events, 'damage').filter((e) => e.tick === blows[0]!.tick && e.target === haldir.id)).toEqual(blows);
  });

  it('counts as the caster’s kill for Andúril', () => {
    const { fight, grishnakh, haldir } = stab(['anduril']);
    Object.assign(haldir, { health: Math.floor(haldir.stats.maxHealth / 10) });
    fight.addShield(haldir.id, haldir.id, 5000, 10);
    const before = grishnakh.stats.attackDamage;
    const events = stepTo(fight, 40);
    const death = ofType(events, 'death')[0]!;
    expect(death).toMatchObject({ unit: haldir.id, executedBy: grishnakh.id });
    expect(ofType(events, 'status').filter((e) => e.tick === death.tick && e.target === grishnakh.id && e.status === 'buff')).not.toEqual([]);
    expect(grishnakh.stats.attackDamage).toBeGreaterThan(before);
  });

  it('spares a unit left at or above the threshold', () => {
    const { fight, grishnakh, haldir } = stab();
    fight.addShield(haldir.id, haldir.id, 5000, 10);
    const events = stepTo(fight, 40);
    expect(ofType(events, 'damage').filter((e) => e.source === grishnakh.id && e.kind === 'ability')).toHaveLength(1);
    expect(ofType(events, 'death')).toEqual([]);
    expect(haldir.alive).toBe(true);
  });
});
