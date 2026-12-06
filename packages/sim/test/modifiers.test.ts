// Damage amps and reductions, crit immunity, the Ring's grip and the auras (docs/sim-spec.md
// sections 9.1 and 12.3 to 12.7), on units made without running a fight.

import { describe, expect, it } from 'vitest';
import type { PlacedUnit } from '../src/combat/combat.js';
import { ampSourceOf, createUnit, teamSetup, type Unit } from '../src/combat/fighters.js';
import { auraField, damageAmpPct, damageReductionPct, isCritImmune, isGripped, standingAmpPct, type AmpContext } from '../src/combat/modifiers.js';
import { activeTrait, type TraitLevels } from '../src/combat/traits.js';
import { ITEMS } from '../src/data/items.js';
import { RING } from '../src/data/ring.js';
import type { Team } from '../src/types.js';
import { placed } from './helpers.js';

/** A team's units as they start a fight, each placement in the team's own perspective. */
function team(side: Team, placements: readonly PlacedUnit[], firstId = 0): Unit[] {
  const setup = teamSetup(placements, []);
  return placements.map((p, i) => createUnit(p, { id: firstId + i, team: side, slot: i, stage: 2, setup, placements }));
}

const NONE: Omit<AmpContext, 'units'> = { traits: {}, giftAmpPct: 0, oneRingCorruption: 0 };

describe('damage amps', () => {
  it('come from a living Captain whose file holds the source while the trait is active', () => {
    // Legolas on (3, 3), axial (2, 3); Aragorn right behind him on (3, 2), axial (2, 2): in his file
    // (sim-spec 5, File). Boromir on (0, 0), axial (0, 0), is in neither's file.
    const [legolas, aragorn, boromir] = team('A', [placed('legolas', 3, 3), placed('aragorn', 3, 2), placed('boromir', 0, 0)]);
    const [target] = team('B', [placed('sam', 3, 3)], 3);
    const traits: TraitLevels = { captain: 0 };
    const captain = activeTrait(traits, 'captain')!.damageAmpPct;
    const units = [legolas!, aragorn!, boromir!, target!];
    expect(damageAmpPct(legolas!, target!, { ...NONE, traits, units })).toBe(captain);
    // Boromir is a Captain too, but not in Aragorn's file; a Captain doesn't amp itself.
    expect(damageAmpPct(boromir!, target!, { ...NONE, traits, units })).toBe(0);
    expect(damageAmpPct(legolas!, target!, { ...NONE, units })).toBe(0);
    aragorn!.alive = false;
    expect(damageAmpPct(legolas!, target!, { ...NONE, traits, units })).toBe(0);
    // Next to him but in his row, beside him, is no file.
    const [beside, captainBeside, other] = team('A', [placed('legolas', 3, 3), placed('aragorn', 2, 3), placed('boromir', 0, 0)]);
    expect(damageAmpPct(beside!, target!, { ...NONE, traits, units: [beside!, captainBeside!, other!, target!] })).toBe(0);
  });

  it('add up Black Arrows against healthier targets, Gifts, the Ring and the Nine, with nothing for Dwarves against Large units', () => {
    const [gimli] = team('A', [placed('gimli', 3, 3, 1, ['black-arrow', 'ring-of-the-nine'])]);
    const [sam, treebeard] = team('B', [placed('sam', 3, 3), placed('treebeard', 2, 3)], 1);
    const units = [gimli!, sam!, treebeard!];
    const arrow = (ITEMS['black-arrow'].effect as { pct: number }).pct;
    const nine = (ITEMS['ring-of-the-nine'].effect as { damagePctPerCorruption: number }).damagePctPerCorruption;
    expect(sam!.stats.maxHealth).toBeLessThan(gimli!.stats.maxHealth);
    expect(damageAmpPct(gimli!, sam!, { ...NONE, units })).toBe(0);
    expect(damageAmpPct(gimli!, treebeard!, { ...NONE, units })).toBe(arrow);
    // design.md section 4: the Dwarf trait no longer amps damage against Large units.
    expect(damageAmpPct(gimli!, treebeard!, { ...NONE, traits: { dwarf: 0 }, units })).toBe(arrow);
    expect(damageAmpPct(gimli!, sam!, { ...NONE, giftAmpPct: 8, oneRingCorruption: 3, units })).toBe(8 + 3 * nine);
    const [bearer] = team('A', [{ ...placed('aragorn', 3, 3), ring: 4 }]);
    expect(damageAmpPct(bearer!, sam!, { ...NONE, units })).toBe(4 * RING.damagePctPerCorruption);
  });

  it('come from the Dark Lord for Orcs and Nazgûl, the Nine included', () => {
    const [gorbag, wraith, legolas] = team('A', [placed('gorbag', 3, 3), placed('boromir', 2, 3, 1, ['ring-of-the-nine']), placed('legolas', 3, 0)]);
    const [sam] = team('B', [placed('sam', 3, 3)], 3);
    const traits: TraitLevels = { 'dark-lord': 0 };
    const amp = activeTrait(traits, 'dark-lord')!.damageAmpPct;
    const units = [gorbag!, wraith!, legolas!, sam!];
    expect([gorbag, wraith, legolas].map((u) => damageAmpPct(u!, sam!, { ...NONE, traits, units }))).toEqual([amp, amp, 0]);
  });

  it("hold for every hit as the standing amp, which a board unit's origin, items and Ring give the same as in a fight", () => {
    const [gorbag, wraith, bearer, legolas] = team('A', [
      placed('gorbag', 3, 3),
      placed('boromir', 2, 3, 1, ['ring-of-the-nine', 'ring-of-the-nine']),
      { ...placed('frodo', 1, 3), ring: 3 },
      placed('legolas', 3, 0),
    ]);
    const [sam] = team('B', [placed('sam', 3, 3)], 4);
    const context = { traits: { 'dark-lord': 0 } as TraitLevels, giftAmpPct: 12, oneRingCorruption: 2 };
    const darkLord = activeTrait(context.traits, 'dark-lord')!.damageAmpPct;
    const nine = (ITEMS['ring-of-the-nine'].effect as { damagePctPerCorruption: number }).damagePctPerCorruption;
    const expected = [darkLord + 12, darkLord + 12 + 2 * nine * 2, 12 + 3 * RING.damagePctPerCorruption, 12];
    const units = [gorbag!, wraith!, bearer!, legolas!, sam!];
    // In a fight, with nothing that depends on the target or a neighbour.
    expect([gorbag, wraith, bearer, legolas].map((u) => damageAmpPct(u!, sam!, { ...context, units }))).toEqual(expected);
    // On the board, from what the client knows of each unit.
    const sources = [ampSourceOf('mordor', [], null), ampSourceOf('gondor', ['ring-of-the-nine', 'ring-of-the-nine'], null), ampSourceOf('hobbit', [], 3), ampSourceOf('elf', [], null)];
    expect(sources.map((s) => standingAmpPct(s, context))).toEqual(expected);
  });
});

describe('damage reductions', () => {
  it("add the Witch-king's passive against Gondor and Rohan, Éowyn aside, and Mithril Shirts, up to all of it", () => {
    const [witchKing, shirted] = team('B', [placed('witch-king', 3, 3), placed('gimli', 2, 3, 1, ['mithril-shirt', 'mithril-shirt', 'mithril-shirt'])]);
    const [boromir, eowyn, legolas] = team('A', [placed('boromir', 3, 3), placed('eowyn', 2, 3), placed('legolas', 3, 0)], 2);
    const shirt = (ITEMS['mithril-shirt'].effect as { pct: number }).pct;
    expect(damageReductionPct(boromir!, witchKing!)).toBe(50);
    expect(damageReductionPct(eowyn!, witchKing!)).toBe(0);
    expect(damageReductionPct(legolas!, witchKing!)).toBe(0);
    expect(damageReductionPct(legolas!, shirted!)).toBe(3 * shirt);
    expect([isCritImmune(shirted!), isCritImmune(witchKing!)]).toEqual([true, false]);
    // The passive and the shirts add up, to all of the damage at most. Four shirts are more than a
    // unit can hold, to pass 100.
    const [armoured] = team('B', [placed('witch-king', 3, 3, 1, ['mithril-shirt', 'mithril-shirt', 'mithril-shirt', 'mithril-shirt'])]);
    expect(50 + 4 * shirt).toBeGreaterThan(100);
    expect(damageReductionPct(boromir!, armoured!)).toBe(100);
    expect(damageReductionPct(legolas!, armoured!)).toBe(4 * shirt);
  });
});

describe("the One Ring's grip", () => {
  it('holds its bearer from the Grip level, less Sam’s relief', () => {
    const at = (ring: number, sam: boolean) => {
      const bearer = { ...placed('aragorn', 3, 3), ring };
      return team('A', [bearer, ...(sam ? [placed('sam', 2, 3)] : [])])[0]!;
    };
    expect(isGripped(at(RING.gripFrom - 1, false))).toBe(false);
    expect(isGripped(at(RING.gripFrom, false))).toBe(true);
    expect(isGripped(at(RING.gripFrom, true))).toBe(false);
    expect(isGripped(team('A', [placed('aragorn', 3, 3)])[0]!)).toBe(false);
  });
});

describe('auras', () => {
  it('cut enemies’ Magic Resist near a Phial and hasten allies near Narya, with no slow near the Nazgûl', () => {
    const A = team('A', [placed('ringwraith', 3, 3), placed('khamul', 4, 3), placed('gandalf', 3, 0, 1, ['narya']), placed('legolas', 0, 0)]);
    const B = team('B', [placed('sam', 3, 3, 1, ['phial']), placed('gimli', 0, 0)], A.length);
    // The auras no longer read the traits: the Nazgûl trait slows nobody, active or not.
    const aurasOn = auraField([...A, ...B]);
    const phial = (ITEMS.phial.effect as { pct: number }).pct;
    const narya = (ITEMS.narya.effect as { pct: number }).pct * 1.5;
    const [ringwraith, khamul, gandalf, legolas] = A;
    const [sam, gimli] = B;
    const slowOn = (unit: Unit) => (aurasOn(unit) as { slowPct?: number }).slowPct ?? 0;
    // Sam faces the Nazgûl across the middle, but the Nazgûl trait slows nobody now (design.md
    // section 4, Hunters of the Ring); Gimli is far away in B's back corner.
    expect(aurasOn(sam!)).toMatchObject({ shredPct: 0, hastePct: 0 });
    expect(slowOn(sam!)).toBe(0);
    expect(aurasOn(gimli!)).toMatchObject({ shredPct: 0, hastePct: 0 });
    for (const near of [ringwraith, khamul]) {
      expect(aurasOn(near!)).toMatchObject({ shredPct: phial, hastePct: 0 });
      expect(slowOn(near!)).toBe(0);
    }
    expect(aurasOn(gandalf!).hastePct).toBe(narya);
    expect(aurasOn(legolas!).hastePct).toBe(0);
  });
});
