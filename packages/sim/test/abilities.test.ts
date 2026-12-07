import { describe, expect, it } from 'vitest';
import {
  bestClusterHex,
  dashHex,
  lineDashHex,
  onOwnHalf,
  select,
  summonHex,
  type AbilityUnit,
  type SelectionContext,
} from '../src/combat/abilities.js';
import { Fight, type PlacedUnit, type UnitState } from '../src/combat/combat.js';
import { finalDamage, manaFromDamage } from '../src/combat/damage.js';
import type { CombatEvent } from '../src/combat/events.js';
import { abilityValue, gruntStats, type Stats } from '../src/combat/stats.js';
import type { OriginId } from '../src/data/traits.js';
import { UNITS, type DamageType, type Selector, type UnitId } from '../src/data/units.js';
import { BOARD_HEXES, distance, fromOffset, fromPlacement, hexEquals, mirror, toOffset, type Hex } from '../src/hex.js';
import type { Team } from '../src/types.js';
import { BOARDS, castsOf, dashesOf, input, mirrorMatch, ofType, placed, stepTo } from './helpers.js';

/** Board offset coordinates. */
function at(col: number, row: number): Hex {
  return fromOffset({ col, row });
}

describe('selectors', () => {
  let slot = 0;
  /** A unit for selector tests, at board offset (col, row). */
  function unit(team: Team, col: number, row: number, options: { health?: number; maxHealth?: number; origin?: OriginId } = {}) {
    const maxHealth = options.maxHealth ?? 500;
    return { team, hex: at(col, row), slot: slot++, origin: options.origin ?? 'dwarf', health: options.health ?? maxHealth, stats: { maxHealth } };
  }

  function pick(selector: Selector, caster: AbilityUnit, allies: AbilityUnit[], enemies: AbilityUnit[], target: AbilityUnit | null = null) {
    const ctx: SelectionContext<AbilityUnit> = { caster, allies: [caster, ...allies], enemies, target: () => target };
    return select(selector, ctx).units;
  }

  const caster = unit('A', 3, 3);

  it('picks the farthest, lowest-Health and highest-Health enemy, breaking ties by distance, then the section 5 order', () => {
    const near = unit('B', 3, 4, { health: 200 });
    const mid = unit('B', 3, 5, { health: 200 });
    const farLeft = unit('B', 0, 7, { health: 400 });
    const farRight = unit('B', 6, 7, { health: 400 });
    const enemies = [farRight, mid, farLeft, near];
    expect(pick({ kind: 'farthestEnemy' }, caster, [], enemies)).toEqual([farLeft]);
    expect(pick({ kind: 'lowestHealthEnemy' }, caster, [], enemies)).toEqual([near]);
    expect(pick({ kind: 'highestHealthEnemy' }, caster, [], enemies)).toEqual([farLeft]);
    expect(pick({ kind: 'nearestEnemies', count: 3 }, caster, [], enemies)).toEqual([near, mid, farLeft]);
  });

  it('picks the nearest other ally, and the lowest Health % allies with the caster included', () => {
    const self = unit('A', 3, 3, { health: 300, maxHealth: 600 });
    const half = unit('A', 2, 3, { health: 250, maxHealth: 500 });
    const quarter = unit('A', 0, 0, { health: 100, maxHealth: 400 });
    expect(pick({ kind: 'nearestAlly' }, self, [quarter, half], [])).toEqual([half]);
    expect(pick({ kind: 'nearestAlly' }, self, [], [])).toEqual([]);
    // The caster and `half` are both at 50%; the caster is nearer to itself.
    expect(pick({ kind: 'lowestHealthPctAllies', count: 2 }, self, [half, quarter], [])).toEqual([quarter, self]);
  });

  it('picks allies within a radius, the caster included, optionally of one origin', () => {
    const self = unit('A', 3, 3, { origin: 'mordor' });
    const orcNear = unit('A', 1, 3, { origin: 'mordor' });
    const orcFar = unit('A', 0, 0, { origin: 'mordor' });
    const elfNear = unit('A', 2, 3, { origin: 'elf' });
    const allies = [orcFar, elfNear, orcNear];
    expect(pick({ kind: 'alliesWithin', radius: 2 }, self, allies, [])).toEqual([self, orcNear, elfNear]);
    expect(pick({ kind: 'alliesWithin', radius: 2, origin: 'mordor' }, self, allies, [])).toEqual([self, orcNear]);
    expect(pick({ kind: 'adjacentAllies' }, self, allies, [])).toEqual([elfNear]);
  });

  it('bounces to the nearest enemy not yet hit within the jump, and stops when none is in range', () => {
    const target = unit('B', 3, 4);
    const second = unit('B', 3, 6); // 2 from the target
    const third = unit('B', 0, 6); // 3 from the second, 4 from the target
    const outOfReach = unit('B', 6, 4); // 3 from the target, 4 from the second
    const enemies = [outOfReach, third, second, target];
    expect(pick({ kind: 'bounce', count: 5, jump: 3 }, caster, [], enemies, target)).toEqual([target, second, third]);
    expect(pick({ kind: 'bounce', count: 2, jump: 3 }, caster, [], enemies, target)).toEqual([target, second]);
    expect(pick({ kind: 'bounce', count: 3, jump: 3 }, caster, [], enemies, null)).toEqual([]);
  });

  it('takes the enemies on a line in order from the caster, with the line’s hexes', () => {
    // From (3, 3) through (3, 4), the line runs (3, 4), (2, 5), (2, 6), (1, 7).
    const first = unit('B', 3, 4);
    const second = unit('B', 2, 5);
    const beyond = unit('B', 2, 6);
    const off = unit('B', 4, 5);
    const ctx: SelectionContext<AbilityUnit> = { caster, allies: [caster], enemies: [off, beyond, second, first], target: () => first };
    const { units, hexes } = select({ kind: 'line', length: 2 }, ctx);
    expect(units).toEqual([first, second]);
    expect(hexes).toEqual([at(3, 4), at(2, 5)]);
  });

  it('finds the hex with the most enemies around it, nearest the target on a tie, then by the section 5 order', () => {
    // Three enemies on mutually adjacent hexes: each of those hexes has all three within 1.
    const cluster = [unit('B', 3, 6), unit('B', 4, 6), unit('B', 3, 7), unit('B', 0, 0)];
    expect(bestClusterHex('A', cluster, 1, null)).toEqual(at(3, 6));
    expect(bestClusterHex('A', cluster, 1, at(5, 6))).toEqual(at(4, 6));
    // Team B sees the mirrored board.
    const mirrored = cluster.map((u) => ({ ...u, hex: mirror(u.hex) }));
    expect(bestClusterHex('B', mirrored, 1, null)).toEqual(mirror(at(3, 6)));
  });
});

describe('dash and summon placement', () => {
  const free = (taken: Hex[]) => (hex: Hex) => !taken.some((t) => hexEquals(t, hex));

  it('dashes to the free hex next to the unit that is nearest the caster', () => {
    const caster = at(3, 3);
    const target = at(3, 7);
    // (3, 6) and (4, 6) are both 3 from the caster; (3, 6) comes first in the tie-break.
    expect(dashHex('A', caster, target, free([caster, target]))).toEqual(at(3, 6));
    expect(dashHex('A', caster, target, free([caster, target, at(3, 6)]))).toEqual(at(4, 6));
    expect(dashHex('B', mirror(caster), mirror(target), free([mirror(caster), mirror(target)]))).toEqual(mirror(at(3, 6)));
  });

  it('falls back to the free hex nearest the unit, and stays put when nothing is free', () => {
    const caster = at(3, 3);
    const target = at(3, 7);
    const ring = [at(2, 7), at(4, 7), at(3, 6), at(4, 6)];
    // Of the hexes 2 from the target, (2, 5), (3, 5) and (4, 5) are nearest the caster; (2, 5) comes first.
    expect(dashHex('A', caster, target, free([caster, target, ...ring]))).toEqual(at(2, 5));
    expect(dashHex('A', caster, target, () => false)).toBeNull();
  });

  it('stays put when the caster is already next to the unit and its own hex counts as free', () => {
    const caster = at(3, 3);
    const target = at(3, 4);
    expect(dashHex('A', caster, target, free([target]))).toEqual(caster);
  });

  it('dashes through a line to its farthest free hex on the board', () => {
    const line = [at(3, 4), at(2, 5), at(2, 6), { q: 99, r: 99 }];
    expect(lineDashHex(line, free([at(3, 4)]))).toEqual(at(2, 6));
    expect(lineDashHex(line, free([at(2, 6)]))).toEqual(at(2, 5));
    expect(lineDashHex(line, () => false)).toBeNull();
  });

  it('places a summon on the first free neighbour on its own half, in perspective order', () => {
    const owner = at(3, 3);
    const placed = summonHex('A', owner, free([owner]));
    expect(placed).not.toBeNull();
    expect(distance(placed!, owner)).toBe(1);
    expect(onOwnHalf('A', placed!)).toBe(true);
    expect(summonHex('B', mirror(owner), free([mirror(owner)]))).toEqual(mirror(placed!));
  });

  it('places a summon on the nearest free hex of its half when no neighbour is, and nowhere when the half is full', () => {
    const owner = at(3, 3);
    const ownHalf = BOARD_HEXES.filter((hex) => onOwnHalf('A', hex));
    expect(ownHalf).toHaveLength(28);
    const neighbourhood = ownHalf.filter((hex) => distance(hex, owner) <= 1);
    const fallback = summonHex('A', owner, free(neighbourhood));
    expect(distance(fallback!, owner)).toBe(2);
    expect(onOwnHalf('A', fallback!)).toBe(true);
    expect(summonHex('A', owner, free(ownHalf))).toBeNull();
  });
});


/** Wind-ups in ticks, from the wind-ups in sim-spec 10.5: 0.35 s is 11, 0.4 s is 12, 0.5 s is 15 and 0.6 s is 18 (section 10.6). */
const WINDUP_TICKS: Readonly<Record<UnitId, number>> = {
  sam: 12,
  merry: 12,
  pippin: 12,
  beregond: 12,
  hama: 12,
  grishnakh: 11,
  sharku: 12,
  gorbag: 12,
  frodo: 12,
  haldir: 12,
  faramir: 12,
  gamling: 12,
  balin: 12,
  lurtz: 12,
  radagast: 15,
  ringwraith: 15,
  bilbo: 12,
  gollum: 12,
  gimli: 12,
  boromir: 12,
  eomer: 12,
  eowyn: 12,
  ugluk: 12,
  khamul: 11,
  legolas: 12,
  elrond: 15,
  aragorn: 12,
  theoden: 11,
  dain: 12,
  saruman: 15,
  gothmog: 12,
  gandalf: 18,
  galadriel: 18,
  'witch-king': 11,
  treebeard: 15,
  sauron: 15,
  grima: 15,
  shagrat: 12,
  'olog-hai': 15,
  'mouth-of-sauron': 15,
  gloin: 12,
  bandobras: 12,
  arwen: 15,
  alatar: 15,
  shelob: 15,
};

interface Cast {
  readonly fight: Fight;
  readonly caster: UnitState;
  /** The events from the cast on tick 1 to the last tick stepped: everything the ability did. */
  readonly events: CombatEvent[];
  /** The unit placed at (col, row) in `team`'s perspective. */
  at(team: Team, col: number, row: number): UnitState;
  /** Expected damage of `pct` of D from the caster, using the stats both had before the cast. */
  damage(target: UnitState, pct: number, type?: DamageType, multiplierPct?: number): number;
  /** The caster's ability value (section 10.2). */
  value(base: 'D' | 'S' | 'H', pct: number): number;
}

/** The units that have cast in a `castBy` scenario. */
const covered = new Set<string>();

/**
 * Fills the mana of the unit placed first on team A, so it casts on tick 1, and steps to `until`:
 * by default its release, tick 1 + its wind-up (sim-spec 10.6). Every other unit is stunned until
 * then, so the events from the cast on all come from the ability, and the stuns the ability lands
 * outlast those. If the caster is ready (`ready`, by default release + 3) before `until`, it is
 * stunned from then on, once its part of the cast is done, so it doesn't attack. `prepare` runs
 * first, on tick 0.
 */
function castBy(
  A: readonly PlacedUnit[],
  B: readonly PlacedUnit[],
  options: { prepare?: (fight: Fight, find: Cast['at']) => void; seed?: number; until?: number; ready?: number } = {},
): Cast {
  const fight = new Fight(input(A, B, options.seed));
  const find = (team: Team, col: number, row: number) =>
    fight.state.units.find((u) => u.team === team && hexEquals(u.hex, fromPlacement(team, { col, row })))!;
  const caster = find('A', A[0]!.col, A[0]!.row);
  covered.add(caster.unitId);
  const def = UNITS[caster.unitId as UnitId];
  const release = 1 + WINDUP_TICKS[def.id];
  const until = options.until ?? release;
  const ready = options.ready ?? release + 3;
  options.prepare?.(fight, find);
  for (const unit of fight.state.units) {
    if (unit !== caster) fight.applyStatus(unit.id, unit.id, { kind: 'stun', seconds: (until + 1) / 30 });
  }
  Object.assign(caster, { mana: caster.base.maxMana });
  // Stats are replaced, not changed in place, so these stay as they were.
  const before = new Map<number, Stats>(fight.state.units.map((u) => [u.id, u.stats]));
  const tick1 = fight.step();
  const events = tick1.slice(tick1.findIndex((e) => e.type === 'cast'));
  while (fight.tick < until) {
    if (fight.tick === ready - 1) fight.applyStatus(caster.id, caster.id, { kind: 'stun', seconds: (until + 1 - fight.tick) / 30 });
    events.push(...fight.step());
  }
  expect(events[0]).toMatchObject({ type: 'cast', tick: 1, unit: caster.id, ability: def.ability.name, releaseTick: release, readyTick: ready });
  const value = (base: 'D' | 'S' | 'H', pct: number) => abilityValue(base, pct, def.cost, caster.star, before.get(caster.id)!.abilityPower);
  return {
    fight,
    caster,
    events,
    at: find,
    value,
    damage: (target, pct, type = 'physical', multiplierPct = 100) =>
      finalDamage((value('D', pct) * multiplierPct) / 100, type, before.get(target.id)!, { ampPct: 0, overtimePct: 100, reductionPct: 0 }),
  };
}

// Each with the tick it lands on, which is when the `damage`, `heal`, `shield` and `status` events come (sim-spec 10.6).
const damages = (c: Cast) => ofType(c.events, 'damage').map((e) => [e.tick, e.target, e.amount]);
const shields = (c: Cast) => ofType(c.events, 'shield').map((e) => [e.tick, e.target, e.amount, e.expiresTick]);
const statuses = (c: Cast) => ofType(c.events, 'status').map((e) => [e.tick, e.target, e.status, e.stat, e.value, e.expiresTick]);
const heals = (c: Cast) => ofType(c.events, 'heal').map((e) => [e.tick, e.target, e.amount]);

describe('casting', () => {
  it('casts at full mana instead of attacking, then is busy until 3 ticks after its release and gains no mana', () => {
    // Háma (id 0) and Haldir (id 1) stand 3 apart, so Haldir's first arrow lands on tick 1 + ceil(3 × 30 / 12) = 9.
    // sim-spec 10.6: a 0.4 s wind-up is 12 ticks, so the release is on 13 and Háma is ready on 16.
    const fight = new Fight(input([placed('hama', 3, 3)], [placed('haldir', 3, 1)]));
    const hama = fight.state.units[0]!;
    Object.assign(hama, { mana: hama.base.maxMana });
    const tick1 = fight.step();
    expect(castsOf(tick1)).toMatchObject([{ type: 'cast', tick: 1, unit: 0, ability: 'Doorward', releaseTick: 13, readyTick: 16 }]);
    expect(ofType(tick1, 'attack').filter((e) => e.unit === 0)).toEqual([]);
    expect(hama.mana).toBe(0);

    const during = stepTo(fight, 15);
    const hit = ofType(during, 'damage').find((e) => e.target === 0)!;
    expect(hit.tick).toBe(9);
    expect(manaFromDamage(hit.amount)).toBeGreaterThan(0);
    expect(hama.mana).toBe(0);
    expect(during.some((e) => (e.type === 'move' || e.type === 'attack') && e.unit === 0)).toBe(false);
    expect(ofType(fight.step(), 'move').map((e) => e.unit)).toContain(0);
  });

  it('casts instead of moving when its target is out of range', () => {
    const c = castBy([placed('beregond', 3, 3)], [placed('gimli', 3, 0)]);
    const gimli = c.at('B', 3, 0);
    expect(distance(c.caster.hex, gimli.hex)).toBe(4);
    // 1.0 D at cost 1 is 200, against Gimli's Armor 40 (Bruiser, cost 3): 142.86 → 143.
    expect(damages(c)).toEqual([[13, gimli.id, 143]]);
    expect(ofType(c.events, 'move')).toEqual([]);
  });

  it('waits out a stun at full mana, then casts', () => {
    const fight = new Fight(input([placed('beregond', 3, 3)], [placed('gimli', 3, 3)]));
    const beregond = fight.state.units[0]!;
    Object.assign(beregond, { mana: beregond.base.maxMana });
    fight.applyStatus(1, 0, { kind: 'stun', seconds: 1 });
    expect(ofType(stepTo(fight, 29), 'cast')).toEqual([]);
    expect(ofType(fight.step(), 'cast')).toMatchObject([{ tick: 30, unit: 0 }]);
  });

  it('skips delayed steps once the caster has died', () => {
    const fight = new Fight(input([placed('frodo', 3, 3), placed('sam', 0, 0)], [placed('gimli', 3, 3)]));
    const frodo = fight.state.units[0]!;
    Object.assign(frodo, { mana: frodo.base.maxMana });
    // The release is on 13 and the delayed strike is due on 13 + 60 = 73 (sim-spec 10.6).
    stepTo(fight, 13);
    // Nothing can hit Frodo while he is untargetable, so stand in for a death.
    Object.assign(frodo, { alive: false });
    const events = stepTo(fight, 74);
    expect(ofType(events, 'damage').filter((e) => e.source === frodo.id)).toEqual([]);
  });

  it('never hits untargetable enemies', () => {
    const board = [placed('gimli', 3, 3), placed('haldir', 2, 3)];
    expect(damages(castBy([placed('gandalf', 3, 3)], board))).toHaveLength(2);
    const c = castBy([placed('gandalf', 3, 3)], board, {
      prepare: (fight, find) => {
        const haldir = find('B', 2, 3);
        fight.applyStatus(haldir.id, haldir.id, { kind: 'untargetable', seconds: 1 });
      },
    });
    expect(damages(c).map(([, id]) => id)).toEqual([c.at('B', 3, 3).id]);
  });

  it('only crits when the ability says so', () => {
    let legolasCrits = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const fight = new Fight(mirrorMatch(BOARDS.full, seed));
      while (!fight.isOver()) fight.step();
      for (const e of ofType(fight.events, 'damage')) {
        if (e.kind !== 'ability' || !e.crit) continue;
        expect(fight.state.units[e.source]!.unitId).toBe('legolas');
        legolasCrits++;
      }
    }
    expect(legolasCrits).toBeGreaterThan(0);
  });

  it('lets the Witch-king take half damage from Gondor and Rohan units other than Éowyn', () => {
    const firstHit = (attacker: UnitId) => {
      const fight = new Fight(input([placed(attacker, 3, 3)], [placed('witch-king', 3, 3)]));
      // A melee blow lands 7 ticks after the attack on tick 1 (sim-spec 9).
      const hit = ofType(stepTo(fight, 8), 'damage').find((e) => e.source === 0)!;
      const [source, target] = fight.state.units;
      return { hit, source: source!, target: target! };
    };
    for (const [attacker, reductionPct] of [
      ['beregond', 50],
      ['hama', 50],
      ['eowyn', 0],
      ['gimli', 0],
    ] as const) {
      const { hit, source, target } = firstHit(attacker);
      expect(hit.tick).toBe(8);
      const raw = (source.stats.attackDamage * (hit.crit ? source.stats.critDamagePct : 100)) / 100;
      expect(hit.amount).toBe(finalDamage(raw, 'physical', target.stats, { ampPct: 0, overtimePct: 100, reductionPct }));
    }
    // Ability damage too: 200 physical against Armor 50, halved.
    const c = castBy([placed('beregond', 3, 3)], [placed('witch-king', 3, 3)]);
    expect(damages(c)).toEqual([[13, c.at('B', 3, 3).id, 67]]);
  });

  it('doesn’t summon when its own half is full', () => {
    const fillers = BOARD_HEXES.filter((hex) => onOwnHalf('A', hex) && !hexEquals(hex, at(3, 3))).map((hex) => {
      const { col, row } = toOffset(hex);
      return placed('sam', col, row);
    });
    const c = castBy([placed('gothmog', 3, 3), ...fillers], [placed('gimli', 3, 3)]);
    expect(ofType(c.events, 'spawn')).toEqual([]);
    // The buff lands at the release, 13, for 5 s.
    expect(statuses(c)).toEqual([[13, c.caster.id, 'buff', 'attackDamagePct', 25, 163]]);
  });
});

// The scenarios below cast on tick 1, so a 0.35 s wind-up releases on 12, a 0.4 s one on 13, 0.5 s
// on 16 and 0.6 s on 19 (sim-spec 10.6). Shields last 4 s (120 ticks) and statuses their own
// time, counted from the tick they land.
describe('abilities', () => {
  it('Sam swaps places with the ally with the lowest Health % within 2 and heals it', () => {
    // Release 13; Haldir is 1 hex away, so both arrive on 18 and Sam is ready on 21 (sim-spec 10.6,
    // Swaps). Éomer is out of reach, though lower.
    let haldir!: UnitState;
    const c = castBy([placed('sam', 3, 3), placed('haldir', 2, 3), placed('eomer', 0, 0)], [placed('gimli', 3, 3)], {
      until: 21,
      ready: 21,
      prepare: (fight, find) => {
        haldir = find('A', 2, 3);
        Object.assign(haldir, { health: haldir.health - 300 });
        const eomer = find('A', 0, 0);
        Object.assign(eomer, { health: 1 });
      },
    });
    expect(ofType(c.events, 'displace')).toEqual([
      { type: 'displace', tick: 13, unit: c.caster.id, source: c.caster.id, kind: 'swap', path: [at(3, 3), at(2, 3)], departTick: 13, arriveTick: 18 },
      { type: 'displace', tick: 13, unit: haldir.id, source: c.caster.id, kind: 'swap', path: [at(2, 3), at(3, 3)], departTick: 13, arriveTick: 18 },
    ]);
    // Loyal heals 0.8 H: 160 at cost 1.
    expect(heals(c)).toEqual([[13, haldir.id, c.value('H', 80)]]);
    expect(c.value('H', 80)).toBe(160);
    expect(shields(c)).toEqual([]);
    expect([c.caster.hex, haldir.hex]).toEqual([at(2, 3), at(3, 3)]);
  });

  it('Merry damages the target and lowers its Armor and Magic Resist', () => {
    const c = castBy([placed('merry', 3, 3)], [placed('gimli', 3, 3), placed('haldir', 2, 3)]);
    const gimli = c.at('B', 3, 3);
    // 1.0 D at cost 2 is 250, against Gimli's Armor 40: 178.57 → 179; then 40 × 0.7 = 28.
    expect(damages(c)).toEqual([[13, gimli.id, 179]]);
    expect(statuses(c)).toEqual([
      [13, gimli.id, 'reduce', 'armor', 30, 133],
      [13, gimli.id, 'reduce', 'magicResist', 30, 133],
    ]);
    expect([gimli.stats.armor, gimli.stats.magicResist]).toEqual([28, 28]);
  });

  it('Merry lowers a Nazgûl’s Armor and Magic Resist by 60%', () => {
    // design.md section 5: 60% on a Nazgûl. The Ringwraith, a 2-cost Skirmisher, has Armor and Magic
    // Resist 25: 250 × 100 / 125 = 200, then 25 × 0.4 = 10.
    const c = castBy([placed('merry', 3, 3)], [placed('ringwraith', 3, 3)]);
    const wraith = c.at('B', 3, 3);
    expect(damages(c)).toEqual([[13, wraith.id, 200]]);
    expect(statuses(c)).toEqual([
      [13, wraith.id, 'reduce', 'armor', 60, 133],
      [13, wraith.id, 'reduce', 'magicResist', 60, 133],
    ]);
    expect([wraith.stats.armor, wraith.stats.magicResist]).toEqual([10, 10]);
  });

  it('Pippin’s stone bounces from the target to the nearest enemy within 3, three times, each hop landing in turn', () => {
    // Distances: Pippin to Gimli 1, Gimli to Haldir 2, Haldir to Éomer 1. The hops land at
    // 13 + ceil(1 × 2.5) = 16, 13 + ceil(3 × 2.5) = 21 and 13 + ceil(4 × 2.5) = 23 (sim-spec 10.6, Bounce).
    const c = castBy(
      [placed('pippin', 3, 3)],
      [placed('gimli', 3, 3), placed('haldir', 3, 1), placed('eomer', 3, 0), placed('radagast', 0, 0)],
      { until: 23 },
    );
    const [gimli, haldir, eomer] = [c.at('B', 3, 3), c.at('B', 3, 1), c.at('B', 3, 0)];
    expect(damages(c)).toEqual([
      [16, gimli.id, c.damage(gimli, 70)],
      [21, haldir.id, c.damage(haldir, 70)],
      [23, eomer.id, c.damage(eomer, 70)],
    ]);
  });

  it('Beregond damages and stuns the target, choosing one first', () => {
    const c = castBy([placed('beregond', 3, 3)], [placed('gimli', 3, 3)]);
    const gimli = c.at('B', 3, 3);
    // 200 against Armor 40: 143.
    expect(damages(c)).toEqual([[13, gimli.id, 143]]);
    expect(statuses(c)).toEqual([[13, gimli.id, 'stun', null, null, 43]]);
    expect(c.caster.target).toBe(gimli.id);
  });

  it('Háma gains Armor and strikes the target', () => {
    // design.md section 5: +40 Armor for 5 s, then 0.8 D at cost 1 = 160, against Gimli's Armor 40:
    // 114.29 → 114. No shield. His own Armor: 40 + 40 = 80.
    const c = castBy([placed('hama', 3, 3)], [placed('gimli', 3, 3)]);
    const gimli = c.at('B', 3, 3);
    expect(shields(c)).toEqual([]);
    expect(c.events.slice(1).map((e) => e.type)).toEqual(['status', 'damage']);
    expect(statuses(c)).toEqual([[13, c.caster.id, 'buff', 'armor', 40, 163]]);
    expect(damages(c)).toEqual([[13, gimli.id, 114]]);
    expect(c.caster.stats.armor).toBe(80);
  });

  it('Grishnákh dashes next to the enemy with the lowest Health and strikes it when he arrives', () => {
    // The dash sets off at the release, 12, and covers 3 hexes at 5 ticks a hex: it arrives on 27,
    // and he is ready on 30 (sim-spec 10.6, Dashes).
    const c = castBy([placed('grishnakh', 3, 3)], [placed('gimli', 3, 3), placed('haldir', 3, 0), placed('eomer', 0, 0)], {
      until: 27,
      ready: 30,
    });
    const haldir = c.at('B', 3, 0);
    expect(dashesOf(c.events)).toEqual([
      { type: 'dash', tick: 1, unit: c.caster.id, from: at(3, 3), to: at(3, 6), departTick: 12, arriveTick: 27, kind: 'ability' },
    ]);
    // The dash event comes right after the cast event.
    expect(c.events[1]!.type).toBe('dash');
    // Sneak is 1.2 D (design.md section 5): 240 at cost 1, against Haldir's Armor 15 (Archer, cost 1):
    // 208.70 → 209. It leaves him at 241 of 450, not below 15%, so he isn't executed.
    expect(damages(c)).toEqual([[27, haldir.id, 209]]);
    expect(ofType(c.events, 'death')).toEqual([]);
    expect(c.caster.target).toBe(haldir.id);
  });

  it('Grishnákh executes the enemy his stab leaves below 15% of its max Health', () => {
    // Haldir at 270: the 209 stab leaves 61 of 450, below 67.5, so he dies at once, with no damage
    // event for it, and his death names Grishnákh (sim-spec 10.3, execute).
    const c = castBy([placed('grishnakh', 3, 3)], [placed('gimli', 3, 3), placed('haldir', 3, 0), placed('eomer', 0, 0)], {
      until: 27,
      ready: 30,
      prepare: (_, find) => Object.assign(find('B', 3, 0), { health: 270 }),
    });
    const haldir = c.fight.state.units.find((u) => u.unitId === 'haldir')!;
    expect(damages(c)).toEqual([[27, haldir.id, 209]]);
    expect(ofType(c.events, 'death')).toEqual([{ type: 'death', tick: 27, unit: haldir.id, executedBy: c.caster.id }]);
    expect(haldir.alive).toBe(false);
  });

  it('Sharku damages and slows the target', () => {
    const c = castBy([placed('sharku', 3, 3)], [placed('gimli', 3, 3)]);
    const gimli = c.at('B', 3, 3);
    // 1.0 D at cost 2 is 250, against Armor 40: 179. Gimli, a Bruiser, attacks at 0.65 × 0.7 = 0.455.
    expect(damages(c)).toEqual([[13, gimli.id, 179]]);
    expect(statuses(c)).toEqual([[13, gimli.id, 'slow', null, 30, 103]]);
    expect(gimli.stats.attackSpeed).toBeCloseTo(0.455, 10);
  });

  it('Gorbag shoots the target three times, the arrows 3 ticks apart', () => {
    // Each arrow leaves 3 ticks after the last, from the release on 13, and flies 1 hex in
    // ceil(2.5) = 3 ticks: they land on 16, 19 and 22. The last leaves on 19, so he is ready on 22.
    const c = castBy([placed('gorbag', 3, 3)], [placed('gimli', 3, 3)], { until: 22, ready: 22 });
    const gimli = c.at('B', 3, 3);
    // 0.4 D at cost 1 is 80, against Armor 40: 57.14 → 57.
    expect(damages(c)).toEqual([
      [16, gimli.id, 57],
      [19, gimli.id, 57],
      [22, gimli.id, 57],
    ]);
  });

  it('Frodo turns untargetable for 2 seconds, then strikes the target as it ends', () => {
    const c = castBy([placed('frodo', 3, 3)], [placed('gimli', 3, 3)]);
    const gimli = c.at('B', 3, 3);
    // Untargetable from the release, 13, until 13 + 60 = 73; the delayed strike is due 60 ticks after the release.
    expect(statuses(c)).toEqual([[13, c.caster.id, 'untargetable', null, null, 73]]);
    expect(damages(c)).toEqual([]);
    const later = stepTo(c.fight, 73);
    // Gimli's stun ends on 14, but he can't target Frodo until the start of tick 73.
    expect(ofType(later, 'attack').filter((e) => e.unit === gimli.id).map((e) => e.tick)).toEqual([73]);
    const strike = ofType(later, 'damage').filter((e) => e.kind === 'ability');
    // Sting is 1.5 D at cost 4: 200 × 1.5 × 1.75 = 525, against Gimli's Armor 40: 375.
    expect(strike).toMatchObject([{ tick: 73, source: c.caster.id, target: gimli.id, amount: 375 }]);
    expect(c.damage(gimli, 150)).toBe(375);
  });

  it('Frodo’s Sting deals ×1.5 against Mordor and Isengard units', () => {
    // 525 × 1.5 = 787.5, against Gorbag's and Uglúk's Armor (both Archers).
    for (const target of ['gorbag', 'ugluk'] as const) {
      const c = castBy([placed('frodo', 3, 3)], [placed(target, 3, 3)]);
      const unit = c.at('B', 3, 3);
      const strike = ofType(stepTo(c.fight, 73), 'damage').filter((e) => e.kind === 'ability');
      expect(strike, target).toMatchObject([{ tick: 73, source: c.caster.id, target: unit.id, amount: c.damage(unit, 150, 'physical', 150) }]);
    }
  });

  it('Haldir shoots the three nearest enemies, each arrow landing by its distance', () => {
    // Gimli is 1 away, Éomer 2 and Radagast 3: 13 + ceil(2.5) = 16, 13 + 5 = 18 and 13 + ceil(7.5) = 21.
    const c = castBy(
      [placed('haldir', 3, 3)],
      [placed('gimli', 3, 3), placed('eomer', 4, 2), placed('radagast', 4, 1), placed('boromir', 0, 0)],
      { until: 21 },
    );
    const hit = [c.at('B', 3, 3), c.at('B', 4, 2), c.at('B', 4, 1)];
    expect(damages(c)).toEqual([16, 18, 21].map((tick, i) => [tick, hit[i]!.id, c.damage(hit[i]!, 70)]));
  });

  it('Faramir shoots the farthest enemy', () => {
    // Eomer and Radagast are both 5 away; Radagast comes first in the tie-break. Faramir is a 3-cost:
    // 1.5 D is 450, against Armor 20: 375.
    // The arrow lands on 13 + ceil(5 × 30 / 12) = 26.
    const c = castBy([placed('faramir', 3, 3)], [placed('gimli', 3, 3), placed('eomer', 0, 0), placed('radagast', 6, 0)], { until: 26 });
    expect(damages(c)).toEqual([[26, c.at('B', 6, 0).id, 375]]);
  });

  it('Gamling speeds up allies within 2, himself included', () => {
    const c = castBy(
      [placed('gamling', 3, 3), placed('haldir', 2, 3), placed('radagast', 1, 3), placed('gimli', 0, 0)],
      [placed('eomer', 3, 3)],
    );
    expect(statuses(c)).toEqual(
      [c.at('A', 1, 3), c.at('A', 2, 3), c.caster].map((u) => [13, u.id, 'buff', 'attackSpeedPct', 30, 133]),
    );
  });

  it('Balin strikes the target and speeds up the Dwarves within 2, himself included', () => {
    // design.md section 5: 1.0 D at cost 2 is 250, against Éomer's Armor 40 (Fighter, cost 3):
    // 178.57 → 179. Gimli, next to him, gains +30% Attack Speed for 4 s, and so does Balin; Haldir,
    // no Dwarf, doesn't; Dáin on (0, 0) is 5 away. Allies by column, as for Gamling.
    const c = castBy(
      [placed('balin', 3, 3), placed('gimli', 2, 3), placed('haldir', 4, 3), placed('dain', 0, 0)],
      [placed('eomer', 3, 3)],
    );
    expect(shields(c)).toEqual([]);
    expect(damages(c)).toEqual([[13, c.at('B', 3, 3).id, 179]]);
    expect(statuses(c)).toEqual([c.at('A', 2, 3), c.caster].map((u) => [13, u.id, 'buff', 'attackSpeedPct', 30, 133]));
  });

  it('Lurtz shoots every enemy on the line through the target, to the edge, reaching each hex by its distance', () => {
    // The line runs (3, 4), (2, 5), (2, 6), (1, 7), 1 to 4 hexes away: 16, 18, 21 and 23.
    const c = castBy(
      [placed('lurtz', 3, 3)],
      [placed('gimli', 3, 3), placed('haldir', 4, 2), placed('eomer', 4, 1), placed('radagast', 2, 2)],
      { until: 23 },
    );
    const hit = [c.at('B', 3, 3), c.at('B', 4, 2), c.at('B', 4, 1)];
    expect(damages(c)).toEqual([16, 18, 21].map((tick, i) => [tick, hit[i]!.id, c.damage(hit[i]!, 100)]));
  });

  it('Radagast lobs at the target, damaging and slowing it and the enemies next to it 23 ticks after the release', () => {
    // Release 1 + 15 = 16, landing 16 + 23 = 39; the slow lasts 3 s.
    const c = castBy([placed('radagast', 3, 0)], [placed('gimli', 3, 3), placed('eomer', 2, 3), placed('boromir', 3, 1)], { until: 39 });
    const hit = [c.at('B', 2, 3), c.at('B', 3, 3)];
    expect(damages(c)).toEqual(hit.map((u) => [39, u.id, c.damage(u, 80, 'magic')]));
    expect(statuses(c)).toEqual(hit.map((u) => [39, u.id, 'slow', null, 25, 129]));
  });

  it('Ringwraith deals magic damage and silences the target', () => {
    // Release 16, and 1 hex of flight: 19. Ready on 16 + 3 = 19.
    const c = castBy([placed('ringwraith', 3, 3)], [placed('gimli', 3, 3)], { until: 19 });
    const gimli = c.at('B', 3, 3);
    // Black Breath is 1.2 D magic (design.md section 5): 300 at cost 2, against Magic Resist 40:
    // 214.29 → 214. The silence lasts 3 s: until 19 + 90 = 109. No stun.
    expect(damages(c)).toEqual([[19, gimli.id, 214]]);
    expect(statuses(c)).toEqual([[19, gimli.id, 'silence', null, null, 109]]);
    expect(gimli.statuses.has('silence')).toBe(true);
  });

  it('Bilbo stuns the target, then stabs it', () => {
    const c = castBy([placed('bilbo', 3, 3)], [placed('gimli', 3, 3)]);
    const gimli = c.at('B', 3, 3);
    expect(c.events.slice(1).map((e) => e.type)).toEqual(['status', 'damage']);
    expect(statuses(c)).toEqual([[13, gimli.id, 'stun', null, null, 73]]);
    // 1.0 D at cost 3 is 300, against Armor 40: 214.
    expect(damages(c)).toEqual([[13, gimli.id, 214]]);
  });

  it('Gollum stabs three times, 3 ticks apart, healing for half of each stab, up to max Health', () => {
    // Stabs on 13, 16 and 19 (sim-spec 10.6, Multi-hit); his part ends with the last, so he is ready on 22.
    const wounded = (missing: number) =>
      castBy([placed('gollum', 3, 3)], [placed('gimli', 3, 3)], {
        until: 19,
        ready: 22,
        prepare: (_, find) => {
          const gollum = find('A', 3, 3);
          Object.assign(gollum, { health: gollum.stats.maxHealth - missing });
        },
      });
    const c = wounded(200);
    const gimli = c.at('B', 3, 3);
    // 0.4 D at cost 3 is 120, 85.71 → 86 against Armor 40; half of each stab is 43.
    expect(damages(c)).toEqual([
      [13, gimli.id, 86],
      [16, gimli.id, 86],
      [19, gimli.id, 86],
    ]);
    expect(heals(c)).toEqual([
      [13, c.caster.id, 43],
      [16, c.caster.id, 43],
      [19, c.caster.id, 43],
    ]);
    expect(c.events.slice(1).map((e) => e.type)).toEqual(['damage', 'heal', 'damage', 'heal', 'damage', 'heal']);
    // 50 missing: 43, then the last 7, then nothing to restore.
    expect(heals(wounded(50))).toEqual([
      [13, c.caster.id, 43],
      [16, c.caster.id, 7],
    ]);
    expect(heals(wounded(0))).toEqual([]);
  });

  it('Gimli hits adjacent enemies, with no shield', () => {
    const c = castBy([placed('gimli', 3, 3)], [placed('eomer', 3, 3), placed('haldir', 2, 3), placed('radagast', 3, 2)]);
    const hit = [c.at('B', 2, 3), c.at('B', 3, 3)];
    expect(damages(c)).toEqual(hit.map((u) => [13, u.id, c.damage(u, 90)]));
    expect(shields(c)).toEqual([]);
    expect(statuses(c)).toEqual([]);
  });

  it('Gimli gains +15% Attack Damage for the rest of the fight for each enemy his ability kills', () => {
    // design.md section 5, Gimli's tally: Éomer and Haldir, next to him on 1 Health, both fall to the
    // blow; Radagast, 2 away, isn't hit. Two stacks, with no expiry.
    const c = castBy([placed('gimli', 3, 3)], [placed('eomer', 3, 3), placed('haldir', 2, 3), placed('radagast', 3, 2)], {
      prepare: (_, find) => {
        for (const [col, row] of [
          [3, 3],
          [2, 3],
        ] as const)
          Object.assign(find('B', col, row), { health: 1 });
      },
    });
    expect(ofType(c.events, 'death')).toHaveLength(2);
    expect(statuses(c)).toEqual([
      [13, c.caster.id, 'buff', 'attackDamagePct', 15, null],
      [13, c.caster.id, 'buff', 'attackDamagePct', 15, null],
    ]);
  });

  it('Gimli gains nothing for a kill by a basic attack', () => {
    // His blow from tick 1 lands on 8 (sim-spec 9) and kills Haldir, on 1 Health.
    const fight = new Fight(input([placed('gimli', 3, 3)], [placed('haldir', 2, 3), placed('radagast', 3, 2)]));
    const [gimli, haldir, radagast] = fight.state.units as [UnitState, UnitState, UnitState];
    fight.applyStatus(radagast.id, radagast.id, { kind: 'stun', seconds: 1 });
    fight.applyStatus(haldir.id, haldir.id, { kind: 'stun', seconds: 1 });
    Object.assign(haldir, { health: 1 });
    const events = stepTo(fight, 20);
    expect(ofType(events, 'death')).toMatchObject([{ tick: 8, unit: haldir.id }]);
    expect(ofType(events, 'status').filter((e) => e.target === gimli.id)).toEqual([]);
  });

  it('Boromir taunts enemies within 2 and gives allies within 2 Armor and Magic Resist', () => {
    // The taunt lasts 2 s: until 13 + 60 = 73. Haldir (B) at 3 hexes isn't taunted.
    const c = castBy(
      [placed('boromir', 3, 3), placed('haldir', 2, 3), placed('gimli', 0, 0)],
      [placed('eomer', 3, 3), placed('legolas', 2, 2), placed('haldir', 3, 1)],
    );
    const [eomer, legolas, haldirB] = [c.at('B', 3, 3), c.at('B', 2, 2), c.at('B', 3, 1)];
    expect(distance(c.caster.hex, legolas.hex)).toBe(2);
    expect(distance(c.caster.hex, haldirB.hex)).toBe(3);
    const buffed = [c.at('A', 2, 3), c.caster];
    expect(statuses(c)).toEqual([
      [13, eomer.id, 'taunt', null, null, 73],
      [13, legolas.id, 'taunt', null, null, 73],
      ...buffed.map((u) => [13, u.id, 'buff', 'armor', 25, 163]),
      ...buffed.map((u) => [13, u.id, 'buff', 'magicResist', 25, 163]),
    ]);
    expect(ofType(c.events, 'status').filter((e) => e.status === 'taunt').every((e) => e.source === c.caster.id)).toBe(true);
    expect([eomer.taunter, legolas.taunter, haldirB.taunter]).toEqual([c.caster.id, c.caster.id, null]);
    expect([eomer.target, legolas.target]).toEqual([c.caster.id, c.caster.id]);
    expect(shields(c)).toEqual([]);
  });

  it('Éomer hits the enemies on the first 4 hexes of the line through the target', () => {
    const c = castBy(
      [placed('eomer', 3, 3)],
      [placed('gimli', 3, 3), placed('haldir', 4, 2), placed('radagast', 5, 0), placed('boromir', 2, 2)],
    );
    const hit = [c.at('B', 3, 3), c.at('B', 4, 2), c.at('B', 5, 0)];
    expect(damages(c)).toEqual(hit.map((u) => [13, u.id, c.damage(u, 100)]));
  });

  it('Éowyn strikes the target, for double damage against a Nazgûl, and gains Armor and Magic Resist', () => {
    // design.md section 5: 1.3 D at cost 4 is 455; double against the Ringwraith's Armor 25: 910 × 100
    // / 125 = 728; against Gimli's Armor 40: 325. Then +30 Armor and Magic Resist for 4 s, no shield.
    // The blow kills the Ringwraith (575 Health); Haldir, far off, keeps the fight going, since nothing
    // more is processed once a team is wiped out (sim-spec 13).
    const nazgul = castBy([placed('eowyn', 3, 3)], [placed('ringwraith', 3, 3), placed('haldir', 0, 0)]);
    expect(shields(nazgul)).toEqual([]);
    expect(damages(nazgul)).toEqual([[13, nazgul.at('B', 3, 3).id, 728]]);
    expect(statuses(nazgul)).toEqual([
      [13, nazgul.caster.id, 'buff', 'armor', 30, 133],
      [13, nazgul.caster.id, 'buff', 'magicResist', 30, 133],
    ]);
    const dwarf = castBy([placed('eowyn', 3, 3)], [placed('gimli', 3, 3)]);
    expect(damages(dwarf)).toEqual([[13, dwarf.at('B', 3, 3).id, 325]]);
  });

  it('Uglúk makes the Isengard allies within 2, himself included, stun-immune for 3 s and 25% faster for 4 s', () => {
    // Lurtz, next to him, is Isengard; Grishnákh, next to him, is Mordor; Sharku on (0, 0) is too far.
    // Allies by column, as for Gamling; each effect reaches every unit before the next effect.
    const c = castBy(
      [placed('ugluk', 3, 3), placed('lurtz', 2, 3), placed('grishnakh', 4, 3), placed('sharku', 0, 0)],
      [placed('gimli', 3, 3)],
    );
    const reached = [c.at('A', 2, 3), c.caster];
    expect(shields(c)).toEqual([]);
    expect(damages(c)).toEqual([]);
    expect(statuses(c)).toEqual([
      ...reached.map((u) => [13, u.id, 'stunImmune', null, null, 103]),
      ...reached.map((u) => [13, u.id, 'buff', 'attackSpeedPct', 25, 133]),
    ]);
    c.fight.applyStatus(c.at('B', 3, 3).id, c.caster.id, { kind: 'stun', seconds: 1 });
    expect(c.caster.statuses.has('stun')).toBe(false);
  });

  it('Gríma strikes the enemy with the most mana and drains 40 of it, after the mana its damage gave', () => {
    // Haldir on 50 mana, Gimli next to Gríma on 10: Haldir has the most, though Gimli is nearer.
    const c = castBy([placed('grima', 3, 3)], [placed('gimli', 3, 3), placed('haldir', 0, 0)], {
      prepare: (_, find) => {
        Object.assign(find('B', 3, 3), { mana: 10 });
        Object.assign(find('B', 0, 0), { mana: 50 });
      },
    });
    const haldir = c.at('B', 0, 0);
    const amount = c.damage(haldir, 80, 'magic');
    expect(damages(c)).toEqual([[16, haldir.id, amount]]);
    expect(ofType(c.events, 'drain')).toEqual([{ type: 'drain', tick: 16, source: c.caster.id, target: haldir.id, amount: 40 }]);
    expect(haldir.mana).toBe(50 + manaFromDamage(amount) - 40);
    expect(c.at('B', 3, 3).mana).toBe(10);
  });

  it('Gríma’s drain stops at 0 mana, and drains nothing from a unit with none', () => {
    const c = castBy([placed('grima', 3, 3)], [placed('gimli', 3, 3)]);
    const gimli = c.at('B', 3, 3);
    // Gimli starts on 10 mana (Bruiser) and gains some from the damage: he loses it all, less than 40.
    const amount = c.damage(gimli, 80, 'magic');
    expect(ofType(c.events, 'drain')).toEqual([{ type: 'drain', tick: 16, source: c.caster.id, target: gimli.id, amount: 10 + manaFromDamage(amount) }]);
    expect(gimli.mana).toBe(0);
  });

  it('Shagrat strikes the adjacent enemies and gains +20 Armor and Magic Resist for the rest of the fight, each cast adding more', () => {
    const c = castBy([placed('shagrat', 3, 3)], [placed('gimli', 3, 3), placed('haldir', 0, 0)]);
    const gimli = c.at('B', 3, 3);
    expect(damages(c)).toEqual([[13, gimli.id, c.damage(gimli, 70)]]);
    expect(statuses(c)).toEqual([
      [13, c.caster.id, 'buff', 'armor', 20, null],
      [13, c.caster.id, 'buff', 'magicResist', 20, null],
    ]);
    expect(c.caster.stats.armor).toBe(c.caster.base.armor + 20);
    // Ready on 16, he casts again then and releases on 28: the buffs stack, and never expire.
    Object.assign(c.caster, { mana: c.caster.base.maxMana });
    const again = stepTo(c.fight, 28);
    expect(ofType(again, 'status').filter((e) => e.target === c.caster.id).map((e) => [e.tick, e.stat, e.expiresTick])).toEqual([
      [28, 'armor', null],
      [28, 'magicResist', null],
    ]);
    expect(c.caster.stats.armor).toBe(c.caster.base.armor + 40);
    expect(c.caster.stats.magicResist).toBe(c.caster.base.magicResist + 40);
  });

  it('the Olog-hai smashes an enemy already next to him at the release, without moving it', () => {
    const c = castBy([placed('olog-hai', 3, 3)], [placed('gimli', 3, 3)]);
    const gimli = c.at('B', 3, 3);
    expect(castsOf(c.events)[0]!.aims).toMatchObject([{ delivery: 'pull', units: [{ unit: gimli.id, landTick: 16 }] }]);
    expect(ofType(c.events, 'displace')).toEqual([]);
    expect(damages(c)).toEqual([[16, gimli.id, c.damage(gimli, 120)]]);
  });

  it('the Mouth of Sauron strikes the target and enemies next to it, and they fall into Despair for 4 s', () => {
    const c = castBy([placed('mouth-of-sauron', 3, 3)], [placed('gimli', 3, 3), placed('haldir', 2, 3), placed('eomer', 0, 0)]);
    const reached = [c.at('B', 2, 3), c.at('B', 3, 3)].sort((x, y) => x.slot - y.slot);
    expect(damages(c)).toEqual(reached.map((u) => [16, u.id, c.damage(u, 80, 'magic')]));
    expect(statuses(c)).toEqual(reached.map((u) => [16, u.id, 'despair', null, 25, 136]));
  });

  it('Khamûl rides through 3 hexes, damaging and slowing the enemies as he reaches them, and ends on the farthest free one', () => {
    // Release 12; the line hexes are reached on 17, 22 and 27, when he arrives on (2, 6), 3 hexes away. Ready on 30.
    const c = castBy([placed('khamul', 3, 3)], [placed('gimli', 3, 3), placed('haldir', 4, 2), placed('radagast', 2, 2)], {
      until: 27,
      ready: 30,
    });
    const [gimli, haldir] = [c.at('B', 3, 3), c.at('B', 4, 2)];
    expect(damages(c)).toEqual([
      [17, gimli.id, c.damage(gimli, 90, 'magic')],
      [22, haldir.id, c.damage(haldir, 90, 'magic')],
    ]);
    expect(statuses(c)).toEqual([
      [17, gimli.id, 'slow', null, 25, 107],
      [22, haldir.id, 'slow', null, 25, 112],
    ]);
    expect(c.events[1]).toEqual({ type: 'dash', tick: 1, unit: c.caster.id, from: at(3, 3), to: at(2, 6), departTick: 12, arriveTick: 27, kind: 'ability' });
  });

  it('Legolas shoots the target five times, 3 ticks apart, and each arrow can crit', () => {
    let crits = 0;
    for (const seed of [1, 2, 3, 4]) {
      // The arrows leave on 13, 16, 19, 22 and 25, and land 3 ticks later; he is ready on 25 + 3 = 28.
      const c = castBy([placed('legolas', 3, 3)], [placed('gimli', 3, 3)], { seed, until: 28, ready: 28 });
      const hits = ofType(c.events, 'damage');
      expect(hits.map((h) => h.tick)).toEqual([16, 19, 22, 25, 28]);
      // Legolas is a 5-cost: 0.3 D is 120, or 168 on a crit, against Armor 40: 85.71 → 86, or 120.
      for (const hit of hits) expect(hit.amount).toBe(hit.crit ? 120 : 86);
      crits += hits.filter((h) => h.crit).length;
    }
    expect(crits).toBeGreaterThan(0);
  });

  it('Elrond heals the two allies with the lowest Health % and gives them Magic Resist', () => {
    const c = castBy(
      [placed('elrond', 3, 0), placed('gimli', 3, 3), placed('eomer', 2, 3), placed('merry', 1, 3)],
      [placed('boromir', 0, 0)],
      {
        prepare: (_, find) => {
          Object.assign(find('A', 3, 3), { health: 455 }); // 50% of 910
          Object.assign(find('A', 2, 3), { health: 546 }); // 70% of 780
        },
      },
    );
    const [gimli, eomer] = [c.at('A', 3, 3), c.at('A', 2, 3)];
    // 1.0 H at cost 4 is 350: all of it for Gimli, and the 234 Éomer is missing.
    expect(heals(c)).toEqual([
      [16, gimli.id, 350],
      [16, eomer.id, 234],
    ]);
    expect(statuses(c)).toEqual([gimli, eomer].map((u) => [16, u.id, 'buff', 'magicResist', 30, 136]));
  });

  it('Aragorn strikes the target and heals the two allies with the lowest Health %', () => {
    // design.md section 5: Aragorn is a 5-cost: 1.4 D is 560, against Éomer's Armor 40: 400. 0.6 H is
    // 240, to Haldir on 200 of 450 (44%) and Gimli, far off, on 637 of 910 (70%); Aragorn is full.
    const c = castBy([placed('aragorn', 3, 3), placed('haldir', 2, 3), placed('gimli', 0, 0)], [placed('eomer', 3, 3)], {
      prepare: (_, find) => {
        Object.assign(find('A', 2, 3), { health: 200 });
        Object.assign(find('A', 0, 0), { health: 637 });
      },
    });
    expect(damages(c)).toEqual([[13, c.at('B', 3, 3).id, 400]]);
    expect(heals(c)).toEqual([
      [13, c.at('A', 2, 3).id, 240],
      [13, c.at('A', 0, 0).id, 240],
    ]);
    expect(statuses(c)).toEqual([]);
  });

  it('Théoden rides through 3 hexes, damaging the enemies as he reaches them and knocking them back, and ends on the farthest free one', () => {
    // The sim-spec 10.6 example: release 12, line hexes on 17, 22 and 27; he arrives on (2, 5), 2 hexes away,
    // on 22, and rams Haldir on the hex past it on 27. Ready on 30. The knockback pushes away from
    // his starting hex, (3, 3): Gimli's hex beyond, (2, 5), is the one Théoden has stood on since 12,
    // so Gimli stays; Haldir is pushed on to (1, 7), arriving 5 ticks later. No stuns.
    let gimli!: UnitState;
    let haldir!: UnitState;
    const c = castBy([placed('theoden', 3, 3)], [placed('gimli', 3, 3), placed('haldir', 4, 1), placed('radagast', 2, 2)], {
      until: 27,
      ready: 30,
      prepare: (_, find) => {
        [gimli, haldir] = [find('B', 3, 3), find('B', 4, 1)];
      },
    });
    expect(damages(c)).toEqual([
      [17, gimli.id, c.damage(gimli, 100)],
      [27, haldir.id, c.damage(haldir, 100)],
    ]);
    expect(statuses(c)).toEqual([]);
    expect(ofType(c.events, 'displace')).toEqual([
      { type: 'displace', tick: 27, unit: haldir.id, source: c.caster.id, kind: 'knockback', path: [at(2, 6), at(1, 7)], departTick: 27, arriveTick: 32 },
    ]);
    expect([gimli.hex, haldir.hex]).toEqual([at(3, 4), at(1, 7)]);
    expect(c.events[1]).toEqual({ type: 'dash', tick: 1, unit: c.caster.id, from: at(3, 3), to: at(2, 5), departTick: 12, arriveTick: 22, kind: 'ability' });
  });

  it('Dáin damages and slows adjacent enemies', () => {
    // design.md section 5: 0.9 D, and they attack 40% slower for 3 s: until 13 + 90 = 103. No stun.
    const c = castBy([placed('dain', 3, 3)], [placed('eomer', 3, 3), placed('haldir', 2, 3), placed('radagast', 3, 2)]);
    const hit = [c.at('B', 2, 3), c.at('B', 3, 3)];
    expect(damages(c)).toEqual(hit.map((u) => [13, u.id, c.damage(u, 90)]));
    expect(statuses(c)).toEqual(hit.map((u) => [13, u.id, 'slow', null, 40, 103]));
  });

  it('Saruman lobs Fire of Orthanc, true damage, at the farthest enemy and the enemies next to it', () => {
    // Release 16, landing 39. design.md section 5: 1.0 D true at cost 5 is 400, which neither Armor nor
    // Magic Resist lowers.
    const c = castBy(
      [placed('saruman', 3, 3)],
      [placed('gimli', 3, 3), placed('eomer', 3, 0), placed('haldir', 2, 0), placed('radagast', 3, 2)],
      { until: 39 },
    );
    const hit = [c.at('B', 2, 0), c.at('B', 3, 0)];
    expect(c.events[0]).toMatchObject({ type: 'cast', ability: 'Fire of Orthanc' });
    expect(damages(c)).toEqual(hit.map((u) => [39, u.id, 400]));
    expect(ofType(c.events, 'damage').map((e) => e.damageType)).toEqual(['true', 'true']);
  });

  it('Gothmog summons two grunts next to him at the release, then gives Orcs within 2 Attack Damage', () => {
    const c = castBy([placed('gothmog', 3, 3), placed('haldir', 2, 3)], [placed('eomer', 3, 3)]);
    const spawns = ofType(c.events, 'spawn');
    expect(spawns).toMatchObject([
      { tick: 13, unit: 3, unitId: 'orc-grunt', team: 'A', star: 1, summon: true, owner: c.caster.id },
      { tick: 13, unit: 4, unitId: 'orc-grunt', team: 'A', star: 1, summon: true, owner: c.caster.id },
    ]);
    const grunts = spawns.map((e) => c.fight.state.units[e.unit]!);
    for (const grunt of grunts) {
      expect(distance(grunt.hex, c.caster.hex)).toBe(1);
      expect(onOwnHalf('A', grunt.hex)).toBe(true);
      expect(grunt.base).toEqual(gruntStats(2));
    }
    expect(grunts.map((g) => g.slot)).toEqual([2, 3]);
    expect(statuses(c)).toEqual([c.caster, ...grunts].map((u) => [13, u.id, 'buff', 'attackDamagePct', 25, 163]));
    expect(grunts[0]!.stats.attackDamage).toBe(50);
    // Grunts act from the next tick.
    const tick14 = c.fight.step();
    for (const grunt of grunts) expect(tick14.some((e) => (e.type === 'attack' || e.type === 'move') && e.unit === grunt.id)).toBe(true);
  });

  it('Gandalf damages and stuns enemies within 2 of the target', () => {
    const c = castBy([placed('gandalf', 3, 3)], [placed('gimli', 3, 3), placed('haldir', 3, 1), placed('eomer', 6, 0)]);
    const hit = [c.at('B', 3, 3), c.at('B', 3, 1)];
    expect(damages(c)).toEqual(hit.map((u) => [19, u.id, c.damage(u, 100, 'magic')]));
    expect(statuses(c)).toEqual(hit.map((u) => [19, u.id, 'stun', null, null, 79]));
  });

  it('Galadriel shields every ally and damages enemies within 3', () => {
    const c = castBy([placed('galadriel', 3, 3), placed('gimli', 0, 0)], [placed('eomer', 3, 3), placed('haldir', 3, 1), placed('radagast', 3, 0)]);
    expect(shields(c)).toEqual([c.caster, c.at('A', 0, 0)].map((u) => [19, u.id, 250, 139]));
    const hit = [c.at('B', 3, 3), c.at('B', 3, 1)];
    expect(damages(c)).toEqual(hit.map((u) => [19, u.id, c.damage(u, 80, 'magic')]));
  });

  it('the Witch-king leaps next to the enemy with the most Health, then damages and slows the enemies next to where he lands', () => {
    // Release 12, 3 hexes at 5 ticks a hex: arrives on 27, ready on 30.
    const c = castBy([placed('witch-king', 3, 3)], [placed('haldir', 3, 3), placed('gimli', 3, 0), placed('eomer', 2, 1)], {
      until: 27,
      ready: 30,
    });
    const [gimli, eomer] = [c.at('B', 3, 0), c.at('B', 2, 1)];
    expect(dashesOf(c.events)).toEqual([
      { type: 'dash', tick: 1, unit: c.caster.id, from: at(3, 3), to: at(3, 6), departTick: 12, arriveTick: 27, kind: 'ability' },
    ]);
    expect(damages(c)).toEqual([eomer, gimli].map((u) => [27, u.id, c.damage(u, 100, 'magic')]));
    expect(statuses(c)).toEqual([eomer, gimli].map((u) => [27, u.id, 'slow', null, 30, 117]));
    expect(c.caster.target).toBe(gimli.id);
  });

  it('Treebeard throws his target onto the biggest group of enemies, and strikes it and those next to where it lands', () => {
    // His target is Gimli, next to him. Without Gimli, the three on board row 7 are the biggest
    // group, round (3, 7); the free hex nearest it, by the section 5 order, is (3, 6). Gimli is lifted
    // at the release, 16, and lands with the lob on 39, with Haldir on (3, 7) and Radagast on (2, 7)
    // next to him; Éomer on (4, 7) is 2 hexes away. No stuns.
    let gimli!: UnitState;
    const c = castBy(
      [placed('treebeard', 3, 3)],
      [placed('gimli', 3, 3), placed('eomer', 2, 0), placed('haldir', 3, 0), placed('radagast', 4, 0)],
      { until: 39, prepare: (_, find) => (gimli = find('B', 3, 3)) },
    );
    const [haldir, radagast] = [c.at('B', 3, 0), c.at('B', 4, 0)];
    expect(c.events[0]).toMatchObject({ ability: 'Hoom, hom!' });
    const [throwAim, areaAim] = castsOf(c.events)[0]!.aims;
    expect(throwAim).toMatchObject({ step: 0, select: 'target', side: 'enemy', delivery: 'throw', units: [{ unit: gimli.id, landTick: 39 }], hexes: [] });
    expect(areaAim).toMatchObject({ step: 1, select: 'area', side: 'enemy', delivery: 'lob', centre: at(3, 6) });
    expect(ofType(c.events, 'displace')).toEqual([
      { type: 'displace', tick: 16, unit: gimli.id, source: c.caster.id, kind: 'throw', path: [at(3, 4), at(3, 6)], departTick: 16, arriveTick: 39 },
    ]);
    const hit = [gimli, haldir, radagast];
    expect(damages(c)).toEqual(hit.map((u) => [39, u.id, c.damage(u, 100)]));
    expect(statuses(c)).toEqual([]);
    expect(gimli.hex).toEqual(at(3, 6));
  });

  it('Sauron sweeps the cone in front of him, damaging the enemies in it and knocking them back 2 hexes, the farthest first', () => {
    // Éomer, 2 hexes away, goes first, to (1, 7); then Gimli, whose way Éomer has cleared, to
    // (2, 6); then Haldir, straight on from his side of the cone, to (5, 6). Each arrives 10 ticks
    // later, on 26. No stuns.
    let units!: UnitState[];
    const c = castBy(
      [placed('sauron', 3, 3)],
      [placed('gimli', 3, 3), placed('haldir', 2, 3), placed('eomer', 4, 2), placed('radagast', 3, 1)],
      { prepare: (_, find) => (units = [find('B', 2, 3), find('B', 3, 3), find('B', 4, 2)]) },
    );
    const [haldir, gimli, eomer] = units;
    expect(damages(c)).toEqual([haldir, gimli, eomer].map((u) => [16, u!.id, c.damage(u!, 120)]));
    expect(statuses(c)).toEqual([]);
    const knockback = (u: UnitState, path: Hex[]) => ({ type: 'displace', tick: 16, unit: u.id, source: c.caster.id, kind: 'knockback', path, departTick: 16, arriveTick: 26 });
    expect(ofType(c.events, 'displace')).toEqual([
      knockback(eomer!, [at(2, 5), at(2, 6), at(1, 7)]),
      knockback(gimli!, [at(3, 4), at(2, 5), at(2, 6)]),
      knockback(haldir!, [at(4, 4), at(4, 5), at(5, 6)]),
    ]);
  });

  it('Glóin strikes the target for 0.9 D true damage, which its Armor doesn’t reduce', () => {
    const c = castBy([placed('gloin', 3, 3)], [placed('gimli', 3, 3)]);
    const gimli = c.at('B', 3, 3);
    // 0.9 D at cost 1 is 180, true damage.
    expect(damages(c)).toEqual([[13, gimli.id, 180]]);
    expect(c.damage(gimli, 90, 'true')).toBe(180);
  });

  it('Bandobras strikes the target and knocks it back 2 hexes straight away from him', () => {
    let gimli!: UnitState;
    const c = castBy([placed('bandobras', 3, 3)], [placed('gimli', 3, 3), placed('eomer', 0, 0)], { prepare: (_, find) => (gimli = find('B', 3, 3)) });
    expect(damages(c)).toEqual([[13, gimli.id, c.damage(gimli, 120)]]);
    expect(ofType(c.events, 'displace')).toEqual([
      { type: 'displace', tick: 13, unit: gimli.id, source: c.caster.id, kind: 'knockback', path: [at(3, 4), at(2, 5), at(2, 6)], departTick: 13, arriveTick: 23 },
    ]);
  });

  it('Arwen gives the ally within 2 with the lowest Health % Grace for 5 s, holding 1.0 H', () => {
    const c = castBy([placed('arwen', 3, 3), placed('gimli', 2, 3)], [placed('boromir', 0, 0)], {
      prepare: (_, find) => Object.assign(find('A', 2, 3), { health: 455 }), // 50% of 910
    });
    const gimli = c.at('A', 2, 3);
    // 1.0 H at cost 3 is 300; Grace lasts to 16 + 150.
    expect(statuses(c)).toEqual([[16, gimli.id, 'grace', null, c.value('H', 100), 166]]);
    expect(c.value('H', 100)).toBe(300);
    expect(gimli.statuses.grace()).toEqual({ source: c.caster.id, heal: 300, expiresTick: 166 });
  });

  it('Alatar’s bolt bounces from the target to the nearest enemy within 2, for magic damage, each hop landing in turn', () => {
    // Alatar to Gimli 4, Gimli to Haldir 1; Éomer is 4 from Haldir. The hops land at 16 + ceil(4 × 2.5)
    // = 26 and 16 + ceil(5 × 2.5) = 29 (sim-spec 10.6, Bounce).
    const c = castBy([placed('alatar', 3, 0)], [placed('gimli', 3, 3), placed('haldir', 3, 2), placed('eomer', 0, 0)], { until: 29 });
    const [gimli, haldir] = [c.at('B', 3, 3), c.at('B', 3, 2)];
    expect(damages(c)).toEqual([
      [26, gimli.id, c.damage(gimli, 60, 'magic')],
      [29, haldir.id, c.damage(haldir, 60, 'magic')],
    ]);
  });

  it('Shelob stuns the target for 1.5 s, then poisons it for 4 s, 0.4 D true a second, and Wounds it by 50%', () => {
    const c = castBy([placed('shelob', 3, 3)], [placed('gimli', 3, 3)], { until: 46 });
    const gimli = c.at('B', 3, 3);
    // 0.4 D at cost 5 is 160 a second, the first on 16 + 30; the stun runs to 16 + 45, the poison and
    // the Wounded to 16 + 120 (sim-spec 10.6, Poisons).
    expect(c.value('D', 40)).toBe(160);
    expect(statuses(c)).toEqual([
      [16, gimli.id, 'stun', null, null, 61],
      [16, gimli.id, 'poison', null, 160, 136],
      [16, gimli.id, 'wounded', null, 50, 136],
    ]);
    expect(damages(c)).toEqual([[46, gimli.id, 160]]);
    expect(ofType(c.events, 'damage')[0]).toMatchObject({ damageType: 'true', kind: 'ability', crit: false, poison: true });
    expect(gimli.statuses.poisons()).toEqual([{ source: c.caster.id, value: 160, expiresTick: 136 }]);
    expect(gimli.statuses.wounded()).toEqual({ source: c.caster.id, pct: 50, expiresTick: 136 });
  });

  it('has a scenario for every unit', () => {
    expect([...covered].sort()).toEqual(Object.keys(UNITS).sort());
  });
});
