import { describe, expect, it } from 'vitest';
import { archerStack } from '../src/combat/archer.js';
import { entRegen } from '../src/combat/ent.js';
import { boardUnits, createSummon, type Unit } from '../src/combat/fighters.js';
import { guardianShields } from '../src/combat/guardian.js';
import { buff, heal, shield } from '../src/combat/happenings.js';
import { growingPower, growsPower } from '../src/combat/istari.js';
import { orcGrunts } from '../src/combat/mordor.js';
import { tideOfBattle } from '../src/combat/rohan.js';
import { gruntStats } from '../src/combat/stats.js';
import type { TraitLevels } from '../src/combat/traits.js';
import { TRAITS } from '../src/data/traits.js';
import type { UnitId } from '../src/data/units.js';
import { placed } from './helpers.js';

function team(...unitIds: UnitId[]): { units: Unit[]; traits: TraitLevels } {
  const { units, setup } = boardUnits(unitIds.map((id, col) => placed(id, col, 3)), [], 1, 0);
  return { units, traits: setup.traits };
}

function onTeamB(units: readonly Unit[]): Unit[] {
  for (const unit of units) Object.assign(unit, { team: 'B' });
  return [...units];
}

describe('Guardian shields (sim-spec 6.2, step 3, and 12.3)', () => {
  it('shields each Guardian of a team with the trait active, in the fight’s order', () => {
    const a = team('sam', 'legolas', 'gimli');
    const b = team('hama', 'merry');
    const guardian = TRAITS.guardian.levels[0]!;
    const [sam, legolas, gimli] = a.units as [Unit, Unit, Unit];
    expect(guardianShields([sam, legolas, gimli, ...onTeamB(b.units)], { A: a.traits, B: b.traits })).toEqual([
      shield(sam, sam, guardian.shield, guardian.shieldSeconds),
      shield(gimli, gimli, guardian.shield, guardian.shieldSeconds),
    ]);
  });
});

describe('Orc grunts (sim-spec 6.2, step 5, and 12.3)', () => {
  it('come beside the team’s Mordor units in turn, as many as the trait’s level gives', () => {
    const { units, traits } = team('grishnakh', 'sam', 'gorbag', 'gothmog', 'shagrat');
    const [grishnakh, , gorbag, gothmog, shagrat] = units as [Unit, Unit, Unit, Unit, Unit];
    gothmog.alive = false;
    const living = units.filter((u) => u.alive);
    const stage = 3;
    const owners = [grishnakh, gorbag, shagrat, grishnakh].slice(0, TRAITS.mordor.levels[1]!.grunts);
    expect(TRAITS.mordor.breakpoints[1]).toBe(4);
    expect(orcGrunts('A', living, traits, stage)).toEqual(
      owners.map((owner) => ({ kind: 'summon', team: 'A', owner, near: owner.hex, unitId: 'orc-grunt', base: gruntStats(stage) })),
    );
  });

  it('don’t come without the trait', () => {
    const { units, traits } = team('grishnakh', 'sam');
    expect(orcGrunts('A', units, traits, 1)).toEqual([]);
  });
});

describe('Ent regeneration (sim-spec 6.4, step 3, and 12.3)', () => {
  it('heals an Ent for its share of max Health, and nobody else', () => {
    const { units, traits } = team('treebeard', 'sam');
    const [treebeard, sam] = units as [Unit, Unit];
    expect(entRegen(treebeard, traits)).toEqual([heal(treebeard, treebeard, (treebeard.stats.maxHealth * TRAITS.ent.levels[0]!.regenPctPerSecond) / 100)]);
    expect(entRegen(sam, traits)).toEqual([]);
    expect(entRegen(treebeard, {})).toEqual([]);
  });
});

describe('Archer stacks (sim-spec 9 and 12.3)', () => {
  it('gives an Archer Attack Speed on each attack up to the trait’s most', () => {
    const { units, traits } = team('legolas', 'haldir', 'sam');
    const [legolas, , sam] = units as [Unit, Unit, Unit];
    const archer = TRAITS.archer.levels[0]!;
    const stacks = Array.from({ length: archer.maxStacks + 2 }, () => archerStack(legolas, traits)).flat();
    expect(stacks).toEqual(Array.from({ length: archer.maxStacks }, () => buff(legolas, legolas, 'attackSpeedPct', archer.attackSpeedPctPerStack, 'archer')));
    expect(legolas.archerStacks).toBe(archer.maxStacks);
    expect(archerStack(sam, traits)).toEqual([]);
    expect(archerStack(team('legolas').units[0]!, {})).toEqual([]);
  });
});

describe('the tide of battle (sim-spec 12.3)', () => {
  it('buffs every living Rohan unit of each team with the trait, team A’s first, from the unit that fell', () => {
    const a = team('hama', 'sam', 'gamling', 'eomer');
    const b = team('theoden', 'eowyn');
    const lone = team('hama');
    const [hama, sam, gamling, eomer] = a.units as [Unit, Unit, Unit, Unit];
    const [theoden, eowyn] = onTeamB(b.units) as [Unit, Unit];
    gamling.alive = false;
    sam.alive = false;
    const units = [hama, sam, gamling, eomer, theoden, eowyn];
    const pct = TRAITS.rohan.levels[0]!.attackSpeedPctPerDeath;
    expect(tideOfBattle(sam, units, { A: a.traits, B: b.traits })).toEqual(
      [hama, eomer, theoden, eowyn].map((ally) => buff(sam, ally, 'attackSpeedPct', pct, 'rohan')),
    );
    expect(tideOfBattle(sam, units, { A: lone.traits, B: b.traits })).toEqual(
      [theoden, eowyn].map((ally) => buff(sam, ally, 'attackSpeedPct', pct, 'rohan')),
    );
  });

  it('doesn’t come for a summon', () => {
    const a = team('hama', 'gamling');
    const grunt = createSummon(9, 'B', 0, 'orc-grunt', { q: 0, r: 5 }, gruntStats(1));
    grunt.alive = false;
    expect(tideOfBattle(grunt, [...a.units, grunt], { A: a.traits, B: {} })).toEqual([]);
  });
});

describe('growing power (sim-spec 10.6 and 12.3)', () => {
  it('gives every living Istari on the caster’s team Ability Power, from the caster', () => {
    const { units, traits } = team('gandalf', 'sam', 'radagast');
    const [gandalf, sam, radagast] = units as [Unit, Unit, Unit];
    const power = TRAITS.istari.levels[0]!.abilityPowerPerCast;
    expect(growsPower(gandalf, traits)).toBe(true);
    expect(growsPower(sam, traits)).toBe(false);
    expect(growingPower(gandalf, [gandalf, sam, radagast], traits)).toEqual([
      buff(gandalf, gandalf, 'abilityPower', power, 'istari'),
      buff(gandalf, radagast, 'abilityPower', power, 'istari'),
    ]);
  });

  it('needs the trait active', () => {
    const { units, traits } = team('gandalf', 'sam');
    expect(growsPower(units[0]!, traits)).toBe(false);
    expect(growingPower(units[0]!, units, traits)).toEqual([]);
  });
});
