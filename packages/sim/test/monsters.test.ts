import { describe, expect, it } from 'vitest';
import { Fight, createCombat, simulateCombat, type PlacedUnit } from '../src/combat/combat.js';
import { finalDamage } from '../src/combat/damage.js';
import { abilityValue, monsterStats } from '../src/combat/stats.js';
import { MONSTERS, type MonsterId } from '../src/data/monsters.js';
import type { Effect } from '../src/data/units.js';
import { fromOffset } from '../src/hex.js';
import { castsOf, dashesOf, input, ofType, placed, stepTo } from './helpers.js';

function monster(unitId: MonsterId, col: number, row: number): PlacedUnit {
  return { unitId, star: 1, col, row, items: [] };
}

/**
 * Fills a monster's mana so it casts on tick 1, stuns everyone else until after `until`, and
 * returns the events from its cast to `until`.
 */
function castBy(caster: PlacedUnit, enemies: readonly PlacedUnit[], until: number) {
  const fight = new Fight(input([caster], enemies));
  const [self, ...others] = fight.state.units;
  for (const unit of others) fight.applyStatus(unit.id, unit.id, { kind: 'stun', seconds: (until + 1) / 30 });
  Object.assign(self!, { mana: self!.base.maxMana });
  const tick1 = fight.step();
  const events = [...tick1.slice(tick1.findIndex((e) => e.type === 'cast')), ...stepTo(fight, until)];
  return { fight, events };
}

describe('monster data', () => {
  it('has the monsters from docs/game-spec.md section 9.8, each matching its key', () => {
    expect(Object.keys(MONSTERS)).toEqual(['goblin', 'goblin-archer', 'warg', 'cave-troll', 'watcher', 'mumak', 'balrog']);
    for (const [key, def] of Object.entries(MONSTERS)) expect(def.id).toBe(key);
  });

  it('gives abilities and mana only to the Large monsters', () => {
    for (const def of Object.values(MONSTERS)) {
      expect(def.ability !== undefined).toBe(def.large === true);
      expect(def.stats.maxMana > 0).toBe(def.large === true);
    }
  });
});

describe('monster stats', () => {
  it('use the stats from the data, with the shared stats', () => {
    expect(monsterStats(MONSTERS.warg, 4)).toEqual({
      maxHealth: 600,
      attackDamage: 50,
      attackSpeed: 0.85,
      range: 1,
      armor: 25,
      magicResist: 25,
      abilityPower: 100,
      critChancePct: 25,
      critDamagePct: 140,
      dodgePct: 0,
      startMana: 0,
      maxMana: 0,
    });
  });

  it('make the Balrog 25% stronger for each stage after 6', () => {
    const at = (stage: number) => monsterStats(MONSTERS.balrog, stage);
    expect([5, 6, 7, 8].map((stage) => at(stage).maxHealth)).toEqual([6000, 6000, 7500, 9000]);
    expect([5, 6, 7, 8].map((stage) => at(stage).attackDamage)).toEqual([180, 180, 225, 270]);
    expect(at(8).armor).toBe(60);
  });
});

describe('monsters in a fight', () => {
  it('fight without traits, and the units next to them still count theirs', () => {
    const combat = createCombat(input([placed('gimli', 3, 3)], [monster('goblin', 2, 3), placed('sam', 3, 3), placed('merry', 4, 3)]));
    const [, goblin, sam] = combat.state.units;
    expect(goblin!.origin).toBeNull();
    expect(goblin!.stats.maxHealth).toBe(350);
    // Sam and Merry make the Hobbit trait active (+100, design.md section 4); the goblin doesn't count towards anything.
    expect(sam!.stats.maxHealth).toBe(650 + 100);
  });

  it('count as survivors for player damage', () => {
    const result = simulateCombat(input([placed('sam', 3, 3)], [monster('warg', 3, 3), monster('warg', 2, 3)]));
    expect(result.outcome).toBe('B');
    expect(result.survivors.B.map((s) => s.unitId)).toContain('warg');
    expect(result.survivors.B.every((s) => s.star === 1)).toBe(true);
  });

  it('must be 1★', () => {
    expect(() => createCombat(input([], [{ ...monster('goblin', 3, 3), star: 2 }]))).toThrow(/always 1★/);
    expect(() => createCombat(input([], [{ ...monster('goblin', 3, 3), unitId: 'orc' as MonsterId }]))).toThrow(/unknown unit/);
  });

  it('take no bonus damage from Dwarves when Large', () => {
    // design.md section 4: the Dwarf trait is Armor and the forge of Erebor, with no amp against Large.
    const dwarves = [placed('gimli', 3, 3), placed('dain', 2, 3)];
    const firstHit = (target: MonsterId) => {
      const fight = new Fight(input(dwarves, [monster(target, 3, 3)]));
      // The blow from tick 1 lands on 8 (sim-spec 9).
      const hits = ofType(stepTo(fight, 8), 'damage').filter((e) => e.source === 0 && e.kind === 'attack');
      return { hit: hits[0], fight };
    };
    const { hit, fight } = firstHit('cave-troll');
    const [gimli, , troll] = fight.state.units;
    const raw = (gimli!.stats.attackDamage * (hit!.crit ? 140 : 100)) / 100;
    expect(hit!.amount).toBe(finalDamage(raw, 'physical', troll!.stats, { ampPct: 0, overtimePct: 100, reductionPct: 0 }));
  });
});

describe('monster abilities', () => {
  const effects = (id: MonsterId): Effect[] => MONSTERS[id].ability!.steps.flatMap((s) => ('effects' in s ? s.effects : []));

  // Monsters' wind-ups are 0.5 s, 15 ticks, or 0.35 s, 11, for the Mûmak (sim-spec 7.6), so a cast on
  // tick 1 releases on 16, or 12. Their targets aren't Hobbits, whose stout hearts would shrug the
  // stuns off (sim-spec 12.3).

  it('Cave Troll: Smash damages and stuns adjacent enemies at its release', () => {
    const { events } = castBy(monster('cave-troll', 3, 3), [placed('beregond', 3, 3), placed('hama', 2, 3), placed('legolas', 3, 0)], 16);
    expect(castsOf(events)).toMatchObject([{ type: 'cast', ability: 'Smash', releaseTick: 16, readyTick: 19 }]);
    const value = abilityValue('D', 100, 3, 1, 100);
    expect(value).toBe(300);
    expect(ofType(events, 'damage').map((e) => [e.tick, e.target])).toEqual([
      [16, 1],
      [16, 2],
    ]);
    expect(ofType(events, 'status').filter((e) => e.status === 'stun').map((e) => [e.tick, e.target, e.expiresTick])).toEqual([
      [16, 1, 46],
      [16, 2, 46],
    ]);
    expect(effects('cave-troll')).toContainEqual({ kind: 'stun', seconds: 1 });
  });

  it('Watcher in the Water: Tentacles hit the target and the enemies next to it', () => {
    const { events, fight } = castBy(monster('watcher', 3, 3), [placed('beregond', 3, 3), placed('hama', 2, 3), placed('legolas', 3, 0)], 16);
    expect(castsOf(events)).toMatchObject([{ type: 'cast', ability: 'Tentacles', releaseTick: 16, readyTick: 19 }]);
    const target = fight.state.units[0]!.target;
    expect(ofType(events, 'damage').every((e) => e.tick === 16)).toBe(true);
    const hit = ofType(events, 'damage').map((e) => e.target);
    expect(hit).toContain(target);
    expect(hit).not.toContain(3);
    expect(ofType(events, 'status').filter((e) => e.status === 'stun')).toHaveLength(hit.length);
  });

  it('Mûmak: Trample rides through a line, damaging and stunning', () => {
    // The line from (3, 3) through Beregond on (3, 4) runs (3, 4), (2, 5), (2, 6); Háma on (3, 5) and
    // Uglúk on (3, 6) are off it. Release 12: Beregond is struck on 17, and the Mûmak arrives on the
    // farthest free hex, (2, 6), 3 hexes away, on 27; ready on 30.
    const { events } = castBy(monster('mumak', 3, 3), [placed('beregond', 3, 3), placed('hama', 3, 2), placed('ugluk', 3, 1)], 27);
    expect(castsOf(events)).toMatchObject([{ type: 'cast', ability: 'Trample', releaseTick: 12, readyTick: 30 }]);
    expect(ofType(events, 'damage').map((e) => [e.tick, e.target])).toEqual([[17, 1]]);
    expect(ofType(events, 'status').filter((e) => e.status === 'stun').map((e) => [e.tick, e.target])).toEqual([[17, 1]]);
    expect(dashesOf(events)).toMatchObject([{ tick: 1, to: fromOffset({ col: 2, row: 6 }), departTick: 12, arriveTick: 27 }]);
  });

  it('The Balrog: Whip of flame deals magic damage in a cone and stuns', () => {
    const { events } = castBy(monster('balrog', 3, 3), [placed('beregond', 3, 3), placed('hama', 2, 3), placed('ugluk', 4, 3)], 16);
    expect(castsOf(events)).toMatchObject([{ type: 'cast', ability: 'Whip of flame', releaseTick: 16, readyTick: 19 }]);
    const damage = ofType(events, 'damage');
    expect(damage.length).toBeGreaterThan(0);
    expect(damage.every((e) => e.tick === 16)).toBe(true);
    expect(damage.every((e) => e.damageType === 'magic' && e.kind === 'ability')).toBe(true);
    expect(ofType(events, 'status').filter((e) => e.status === 'stun')).toHaveLength(damage.length);
  });
});
