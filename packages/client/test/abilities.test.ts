import { MONSTERS, UNITS, type Star, type UnitId } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { abilityParts, describeAbility, type AbilityPart } from '../src/abilities.js';

const at = (id: UnitId, star: Star = 1, abilityPower = 100) => describeAbility(UNITS[id].ability, { cost: UNITS[id].cost, star, abilityPower, origin: UNITS[id].origin });

describe('ability text', () => {
  it('says what each step does to whom, with the sim’s numbers', () => {
    expect(at('beregond')).toEqual(['Deals 200 physical damage to its target and stuns it for 1s.']);
    expect(at('hama')).toEqual(['Gains +40 Armor for 5s.', 'Deals 160 physical damage to its target.']);
    expect(at('aragorn')).toEqual(['Deals 560 physical damage to its target.', 'Heals the 2 allies with the lowest Health % for 240.']);
    expect(at('dain')).toEqual(['Deals 315 physical damage to adjacent enemies and slows their Attack Speed by 40% for 3s.']);
    expect(at('saruman')).toEqual(['Deals 400 true damage to the farthest enemy and enemies next to it.']);
    expect(at('elrond')).toEqual(['Heals the 2 allies with the lowest Health % for 350 and gives them +30 Magic Resist for 4s.']);
    expect(at('radagast')).toEqual(['Deals 200 magic damage to its target and enemies next to it, and slows their Attack Speed by 25% for 3s.']);
  });

  it('scales with star level and Ability Power', () => {
    expect(at('beregond', 3)[0]).toBe('Deals 450 physical damage to its target and stuns it for 1s.');
    expect(at('beregond', 1, 150)[0]).toBe('Deals 300 physical damage to its target and stuns it for 1s.');
  });

  it('says once what several steps or effects share', () => {
    // Two steps with the same shield (Sam's Loyal before slice A2), a shared duration, and two buffs of one size.
    const shields = { name: 'Loyal', windupSeconds: 0.4, delivery: 'strike', steps: [
      { select: { kind: 'self' }, effects: [{ kind: 'shield', pct: 60 }] },
      { select: { kind: 'nearestAlly' }, effects: [{ kind: 'shield', pct: 60 }] },
    ] } as const;
    expect(describeAbility(shields, { cost: 1, star: 1, abilityPower: 100 })).toEqual(['Gives itself and the nearest ally a 150 shield for 4s.']);
    expect(at('ugluk')).toEqual(['Makes itself and Isengard allies within 2 hexes immune to stuns for 3s, and gives them +25% Attack Speed for 4s.']);
    expect(at('eowyn')[1]).toBe('Gains +30 Armor and Magic Resist for 4s.');
    expect(at('boromir')[1]).toBe('Gives itself and allies within 2 hexes +25 Armor and Magic Resist for 5s.');
  });

  it('leads with a dash', () => {
    // Sneak is 1.2 D, with an execute below 15% (design.md section 5).
    expect(at('grishnakh')).toEqual(['Dashes to the enemy with the least Health, deals 240 physical damage to it and executes it if left below 15% Health.']);
    expect(at('khamul')).toEqual(['Dashes along a 3-hex line, dealing 315 magic damage to enemies on it and slowing their Attack Speed by 25% for 3s.']);
    expect(at('witch-king')[0]).toBe('Dashes to the enemy with the most Health, then deals 400 magic damage to adjacent enemies and slows their Attack Speed by 30% for 3s.');
  });

  it('describes slice A2’s control effects, displacements and execute', () => {
    expect(at('sam')).toEqual(['Swaps places with the ally with the lowest Health % within 2 hexes and heals it for 160.']);
    expect(at('ringwraith')).toEqual(['Deals 300 magic damage to its target and silences it for 3s.']);
    expect(at('boromir')).toEqual(['Taunts enemies within 2 hexes for 2s.', 'Gives itself and allies within 2 hexes +25 Armor and Magic Resist for 5s.']);
    expect(at('theoden')).toEqual(['Dashes along a 3-hex line, dealing 350 physical damage to enemies on it and knocking them back 1 hex.']);
    expect(at('sauron')).toEqual(['Deals 480 physical damage to enemies in a cone towards its target and knocks them back 2 hexes.']);
  });

  it('describes hits, bounces, delays, summons and passives', () => {
    expect(at('gollum')).toEqual(['Hits its target 3 times for 120 physical damage each and heals itself for 50% of the damage dealt.']);
    expect(at('legolas')).toEqual(['Hits its target 5 times for 120 physical damage each (can crit).']);
    expect(at('pippin')).toEqual(['Deals 140 physical damage to its target, bouncing to up to 2 more enemies.']);
    expect(at('frodo')).toEqual(['Becomes untargetable for 2s, then deals 525 physical damage to its target (×1.5 against Mordor and Isengard).']);
    expect(at('treebeard')).toEqual(['Throws its target onto the largest enemy group (a boulder if Large).', 'Deals 400 physical damage to it and enemies beside it.']);
    expect(at('gothmog')).toEqual(['Summons 2 Orc grunts.', 'Gives itself and Mordor allies within 2 hexes +25% Attack Damage for 5s.']);
    expect(at('witch-king').at(-1)).toBe('Passive: takes 50% less damage from Gondor and Rohan units, except Éowyn.');
  });

  it('says what a bonus against an origin and a kill buff give', () => {
    expect(at('eowyn')[0]).toBe('Deals 455 physical damage to its target (double against Nazgûl).');
    expect(at('merry')).toEqual(['Deals 250 physical damage to its target and lowers its Armor and Magic Resist by 30% (60% against Nazgûl) for 4s.']);
    expect(at('gimli')).toEqual(['Deals 270 physical damage to adjacent enemies; each enemy it kills gives it +15% Attack Damage for the rest of the fight.']);
    expect(at('balin')).toEqual(['Deals 250 physical damage to its target.', 'Gives itself and Dwarf allies within 2 hexes +30% Attack Speed for 4s.']);
  });

  it('only counts the caster among allies of an origin if it has that origin', () => {
    const gothmog = UNITS.gothmog;
    const lines = describeAbility(gothmog.ability, { cost: gothmog.cost, star: 1, abilityPower: 100 });
    expect(lines[1]).toBe('Gives Mordor allies within 2 hexes +25% Attack Damage for 5s.');
  });

  it('describes roster slice C’s Evenstar, naming the caster as included, and the other three with the words that exist', () => {
    expect(at('arwen')).toEqual(['Gives the ally with the lowest Health % within 2 hexes, itself included, 5s of Grace: survives fatal damage and heals 300.']);
    expect(at('arwen', 3)).toEqual(['Gives the ally with the lowest Health % within 2 hexes, itself included, 5s of Grace: survives fatal damage and heals 675.']);
    // True damage as Saruman's, a knockback as Sauron's, and a bounce as Pippin's.
    expect(at('gloin')).toEqual(['Deals 180 true damage to its target.']);
    expect(at('bandobras')).toEqual(['Deals 300 physical damage to its target and knocks it back 2 hexes.']);
    expect(at('alatar')).toEqual(['Deals 180 magic damage to its target, bouncing to up to 3 more enemies.']);
    // Without the caster among the candidates, as Sam's, the selector reads as before.
    expect(at('sam')[0]).toMatch(/^Swaps places with the ally with the lowest Health % within 2 hexes and/);
  });

  it('describes roster slice D’s Sting of Shelob in one sentence within the 130 characters of the budget', () => {
    const words = (star: Star) => `Stuns its target for 1.5s and poisons it for 4s: ${{ 1: 160, 2: 240, 3: 360 }[star]} true damage a second, and it is Wounded (50% less healing).`;
    for (const star of [1, 2, 3] as const) {
      expect(at('shelob', star)).toEqual([words(star)]);
      expect(at('shelob', star)[0]!.length).toBeLessThanOrEqual(130);
    }
    // The damage a second at its three star levels, coloured as true damage; the seconds and the percent once.
    const parts = abilityParts(UNITS.shelob.ability, { cost: 5, star: 1, abilityPower: 100, origin: 'mordor' })[0]!;
    expect(parts).toContainEqual({ value: '160', stars: ['160', '240', '360'], damage: 'true' });
    expect(parts).toContainEqual({ value: '50%' });
    expect(parts).toContainEqual({ value: '4' });
  });

  it('covers every unit and monster without gaps', () => {
    for (const id of Object.keys(UNITS) as UnitId[]) {
      for (const line of at(id)) {
        expect(line).not.toMatch(/undefined|NaN|: \.|, \.| {2}| and and /);
        expect(line).toMatch(/^[A-Z0-9].*\.$/);
      }
    }
    for (const monster of Object.values(MONSTERS)) {
      if (monster.ability !== undefined) expect(describeAbility(monster.ability, { cost: monster.cost, star: 1, abilityPower: 100 }).join('')).not.toMatch(/undefined|NaN/);
    }
  });
});

describe('ability parts', () => {
  const text = (line: readonly AbilityPart[]) => line.map((p) => ('text' in p ? p.text : p.value)).join('');

  it('say the same as the ability text, for every unit at every star level', () => {
    for (const id of Object.keys(UNITS) as UnitId[]) {
      const def = UNITS[id];
      for (const star of [1, 2, 3] as const) {
        const caster = { cost: def.cost, star, abilityPower: 130, origin: def.origin };
        expect(abilityParts(def.ability, caster).map(text)).toEqual(describeAbility(def.ability, caster));
      }
    }
  });

  it('give a number that grows with the star level its value at each level, and its damage type', () => {
    const caster = { cost: UNITS.galadriel.cost, star: 2 as Star, abilityPower: 100, origin: UNITS.galadriel.origin };
    const [shield] = abilityParts(UNITS.galadriel.ability, caster);
    expect(shield).toContainEqual({ value: '375', stars: ['250', '375', '563'] });
    // The 4s doesn't change with the star level.
    expect(shield).toContainEqual({ value: '4' });
    const gimli = abilityParts(UNITS.gimli.ability, { cost: UNITS.gimli.cost, star: 2, abilityPower: 100, origin: 'dwarf' })[0]!;
    expect(gimli.slice(0, 3)).toEqual([{ text: 'Deals ' }, { value: '405', stars: ['270', '405', '608'], damage: 'physical' }, { text: ' physical damage to adjacent enemies; each enemy it kills gives it +' }]);
    // The tally's buff doesn't change with the star level.
    expect(gimli).toContainEqual({ value: '15%' });
    const gandalf = abilityParts(UNITS.gandalf.ability, { cost: 5, star: 1, abilityPower: 100, origin: 'istari' })[0]!;
    expect(gandalf).toContainEqual({ value: '400', stars: ['400', '600', '900'], damage: 'magic' });
    expect(gandalf).toContainEqual({ value: '2' });
  });

  it('leave out the star levels when asked, as for a monster', () => {
    const ability = UNITS.gimli.ability;
    const parts = abilityParts(ability, { cost: 3, star: 1, abilityPower: 100 }, false).flat();
    expect(parts.some((p) => 'stars' in p)).toBe(false);
  });
});
