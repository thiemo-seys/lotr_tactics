import { describe, expect, it } from 'vitest';
import { Fight, type PlacedUnit, type UnitState } from '../src/combat/combat.js';
import type { CombatEvent } from '../src/combat/events.js';
import type { ItemId } from '../src/data/items.js';
import { UNITS, type UnitId } from '../src/data/units.js';
import type { Star, Team } from '../src/types.js';
import { castsOf, input, ofType, placed, statusesOf, stepTo } from './helpers.js';

const a = (unitId: string, col: number, row: number, items: readonly ItemId[] = [], star: Star = 1): PlacedUnit => placed(unitId as UnitId, col, row, star, items);
const b = (unitId: string, col: number, row: number, items: readonly ItemId[] = [], star: Star = 1): PlacedUnit => placed(unitId as UnitId, 6 - col, 7 - row, star, items);

interface Def {
  readonly cost: number;
  readonly origin: string;
  readonly classes: readonly string[];
  readonly template: string;
  readonly range?: number;
  readonly large?: boolean;
  readonly ability: { readonly name: string; readonly windupSeconds: number; readonly delivery: string; readonly steps: readonly unknown[] };
}
const units = UNITS as unknown as Readonly<Record<string, Def | undefined>>;
const def = (id: string): Def => units[id]!;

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

describe('the roster (design 5, sim-spec 7.1)', () => {
  it('has the four new units', () => {
    for (const id of ['grima', 'shagrat', 'olog-hai', 'mouth-of-sauron']) expect(units[id], id).toBeDefined();
  });

  it.each([
    ['grima', 1, 'isengard', ['sorcerer', 'sage'], 'support', 3, false],
    ['shagrat', 2, 'mordor', ['guardian', 'captain'], 'tank', 1, false],
    ['ugluk', 3, 'isengard', ['archer', 'captain'], 'archer', 3, false],
    ['gothmog', 4, 'mordor', ['captain'], 'bruiser', 1, false],
    ['olog-hai', 4, 'mordor', ['guardian'], 'bruiser', 1, true],
    ['mouth-of-sauron', 4, 'mordor', ['sorcerer', 'sage'], 'support', 3, false],
    ['grishnakh', 1, 'mordor', ['burglar'], 'skirmisher', 1, false],
    ['gorbag', 1, 'mordor', ['archer'], 'archer', 4, false],
    ['lurtz', 2, 'isengard', ['archer'], 'archer', 4, false],
    ['sharku', 2, 'isengard', ['rider'], 'fighter', 1, false],
    ['bilbo', 3, 'hobbit', ['burglar', 'sage'], 'skirmisher', 1, false],
    ['elrond', 4, 'elf', ['sorcerer', 'sage'], 'support', 3, false],
    ['galadriel', 5, 'elf', ['sage'], 'support', 3, false],
    ['saruman', 5, 'isengard', ['sorcerer', 'sage'], 'caster', 4, false],
  ] as const)('%s: cost %i, %s, %j, %s template, Range %i, Large %s', (id, cost, origin, classes, template, range, large) => {
    const unit = def(id);
    expect({ cost: unit.cost, origin: unit.origin, classes: [...unit.classes].sort(), template: unit.template, large: unit.large ?? false }).toEqual({
      cost,
      origin,
      classes: [...classes].sort(),
      template,
      large,
    });
    const fight = new Fight(input([a(id, 3, 0)], [b('gimli', 3, 7)]));
    expect(unitOf(fight, id, 'A').base.range).toBe(range);
  });

  it('counts 45 units, 9 at every cost', () => {
    const all = Object.values(units) as Def[];
    expect(all).toHaveLength(45);
    expect([1, 2, 3, 4, 5].map((cost) => all.filter((u) => u.cost === cost).length)).toEqual([9, 9, 9, 9, 9]);
  });

  it.each([
    ['mordor', 7],
    ['isengard', 5],
    ['istari', 3],
    ['sage', 7],
    ['guardian', 10],
    ['archer', 7],
    ['captain', 10],
    ['sorcerer', 8],
  ] as const)('has %s with %i units', (trait, count) => {
    const all = Object.values(units) as Def[];
    expect(all.filter((u) => u.origin === trait || u.classes.includes(trait)).length).toBe(count);
  });

  it('has Treebeard, Sauron, the Olog-hai and Shelob as its Large units', () => {
    expect(Object.keys(units).filter((id) => def(id).large).sort()).toEqual(['olog-hai', 'sauron', 'shelob', 'treebeard']);
  });
});

describe('the new and changed abilities as data (sim-spec 10.5)', () => {
  const damage = (pct: number, type: string) => expect.objectContaining({ kind: 'damage', pct, type });

  it('Gríma’s Wormtongue: `highestManaEnemy`, 0.8 D magic, drain 40; 0.5 s strike', () => {
    expect(def('grima').ability).toMatchObject({ name: 'Wormtongue', windupSeconds: 0.5, delivery: 'strike' });
    expect(def('grima').ability.steps).toEqual([{ select: { kind: 'highestManaEnemy' }, effects: [damage(80, 'magic'), { kind: 'drainMana', amount: 40 }] }]);
  });

  it('Shagrat’s Captain of the Tower: 0.7 D to adjacent enemies; +20 Armor and Magic Resist with no `seconds`; 0.4 s strike', () => {
    expect(def('shagrat').ability).toMatchObject({ name: 'Captain of the Tower', windupSeconds: 0.4, delivery: 'strike' });
    const steps = def('shagrat').ability.steps as readonly { select: unknown; effects: readonly Record<string, unknown>[] }[];
    expect(steps).toEqual([
      { select: { kind: 'adjacentEnemies' }, effects: [damage(70, 'physical')] },
      {
        select: { kind: 'self' },
        effects: [expect.objectContaining({ kind: 'buff', stat: 'armor', amount: 20 }), expect.objectContaining({ kind: 'buff', stat: 'magicResist', amount: 20 })],
      },
    ]);
    for (const effect of steps[1]!.effects) expect(effect['seconds']).toBeUndefined();
  });

  it('Uglúk’s Bred for war: Isengard `alliesWithin(2)`, stun immunity 3 s and +25% Attack Speed for 4 s; 0.4 s strike', () => {
    expect(def('ugluk').ability).toMatchObject({ name: 'Bred for war', windupSeconds: 0.4, delivery: 'strike' });
    expect(def('ugluk').ability.steps).toEqual([
      {
        select: { kind: 'alliesWithin', radius: 2, origin: 'isengard' },
        effects: [{ kind: 'stunImmune', seconds: 3 }, { kind: 'buff', stat: 'attackSpeedPct', amount: 25, seconds: 4 }],
      },
    ]);
  });

  it('the Olog-hai’s Troll’s grip: `farthestEnemyWithin(3)`, pull, 1.2 D physical; 0.5 s strike', () => {
    expect(def('olog-hai').ability).toMatchObject({ name: "Troll's grip", windupSeconds: 0.5, delivery: 'strike' });
    expect(def('olog-hai').ability.steps).toEqual([{ select: { kind: 'farthestEnemyWithin', radius: 3 }, effects: [{ kind: 'pull' }, damage(120, 'physical')] }]);
  });

  it('the Mouth of Sauron’s The Herald’s tokens: `area(1)` around target, 0.8 D magic, Despair 25% for 4 s; 0.5 s strike', () => {
    expect(def('mouth-of-sauron').ability).toMatchObject({ name: "The Herald's tokens", windupSeconds: 0.5, delivery: 'strike' });
    expect(def('mouth-of-sauron').ability.steps).toEqual([
      { select: { kind: 'area', radius: 1, around: { kind: 'target' } }, effects: [damage(80, 'magic'), { kind: 'despair', pct: 25, seconds: 4 }] },
    ]);
  });

  it('Frodo’s strike is ×1.5 against Mordor and Isengard, and Gothmog buffs Mordor allies', () => {
    const frodoBonus = JSON.stringify(def('frodo').ability.steps).match(/"bonusVs":(\{[^}]*\})/);
    expect(frodoBonus).not.toBeNull();
    const bonus = JSON.parse(frodoBonus![1]!) as { origins: string[]; pct: number };
    expect({ origins: [...bonus.origins].sort(), pct: bonus.pct }).toEqual({ origins: ['isengard', 'mordor'], pct: 150 });
    expect(JSON.stringify(def('gothmog').ability.steps)).toContain('{"kind":"alliesWithin","radius":2,"origin":"mordor"}');
  });
});

describe('Shagrat’s Captain of the Tower (sim-spec 10.3 and 10.5)', () => {
  it('strikes the adjacent enemies and buffs him for the rest of the fight, each cast adding its own', () => {
    const fight = new Fight(input([a('shagrat', 3, 3)], [b('gimli', 3, 4), b('haldir', 3, 7)]));
    const [shagrat, gimli] = [unitOf(fight, 'shagrat', 'A'), unitOf(fight, 'gimli', 'B')];
    for (const unit of fight.state.units) if (unit !== shagrat) stunUntil(fight, unit, 400);
    fill(shagrat);
    const events = stepTo(fight, 13);
    expect(castsOf(events)).toMatchObject([{ tick: 1, unit: shagrat.id, releaseTick: 13, readyTick: 16 }]);
    expect(abilityHits(events, shagrat)).toEqual([[13, gimli.id, 125]]);
    const buff = (tick: number, stat: string) => expect.objectContaining({ tick, source: shagrat.id, target: shagrat.id, status: 'buff', stat, value: 20, expiresTick: null, trait: null });
    expect(statusesOf(events, 'buff')).toEqual([buff(13, 'armor'), buff(13, 'magicResist')]);
    expect([shagrat.stats.armor, shagrat.stats.magicResist]).toEqual([65, 65]);
    events.push(...stepTo(fight, 20));
    fill(shagrat);
    events.push(...stepTo(fight, 33));
    expect(castsOf(events).map((e) => [e.tick, e.releaseTick])).toEqual([
      [1, 13],
      [21, 33],
    ]);
    expect(statusesOf(events, 'buff')).toEqual([buff(13, 'armor'), buff(13, 'magicResist'), buff(33, 'armor'), buff(33, 'magicResist')]);
    expect([shagrat.stats.armor, shagrat.stats.magicResist]).toEqual([85, 85]);
    stepTo(fight, 200);
    expect([shagrat.stats.armor, shagrat.stats.magicResist]).toEqual([85, 85]);
  });
});

describe('Uglúk’s Bred for war (sim-spec 10.5)', () => {
  it('reaches the Isengard allies within 2, Uglúk included, and no others', () => {
    const fight = new Fight(input([a('ugluk', 3, 1), a('lurtz', 3, 2), a('sharku', 0, 1), a('legolas', 4, 1)], [b('gimli', 3, 6)]));
    const ugluk = unitOf(fight, 'ugluk', 'A');
    for (const unit of fight.state.units) if (unit !== ugluk) stunUntil(fight, unit, 400);
    fill(ugluk);
    const events = stepTo(fight, 13);
    const reached = [ugluk.id, unitOf(fight, 'lurtz', 'A').id].sort();
    const mine = (status: string) => statusesOf(events, status).filter((e) => e.source === ugluk.id && e.trait === null);
    expect(mine('stunImmune').map((e) => e.target).sort()).toEqual(reached);
    for (const e of mine('stunImmune')) expect(e).toMatchObject({ tick: 13, expiresTick: 103 });
    expect(mine('buff').map((e) => e.target).sort()).toEqual(reached);
    for (const e of mine('buff')) expect(e).toMatchObject({ tick: 13, stat: 'attackSpeedPct', value: 25, expiresTick: 133 });
  });
});
