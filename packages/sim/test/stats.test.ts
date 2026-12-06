import { describe, expect, it } from 'vitest';
import { abilityValue, baseStats, finalStats, gruntStats, type Stats } from '../src/combat/stats.js';
import { UNITS } from '../src/data/units.js';

describe('baseStats', () => {
  it('uses the unit’s own template for a 1★ 1-cost unit', () => {
    // Sam is a Tank (design.md section 5).
    expect(baseStats(UNITS.sam, 1)).toEqual({
      maxHealth: 650,
      attackDamage: 45,
      attackSpeed: 0.6,
      range: 1,
      armor: 40,
      magicResist: 40,
      abilityPower: 100,
      critChancePct: 25,
      critDamagePct: 140,
      dodgePct: 0,
      startMana: 30,
      maxMana: 90,
    });
  });

  it('multiplies Health and Attack Damage by 1.8 per star', () => {
    expect(baseStats(UNITS.sam, 2)).toMatchObject({ maxHealth: 1170, attackDamage: 81, armor: 40 });
    // 45 × 3.24 = 145.8
    expect(baseStats(UNITS.sam, 3)).toMatchObject({ maxHealth: 2106, attackDamage: 146, armor: 40 });
  });

  it('adds 15% Health and Attack Damage and 5 Armor and Magic Resist per cost above 1', () => {
    expect(baseStats(UNITS.gandalf, 1)).toMatchObject({
      maxHealth: 720,
      attackDamage: 56,
      attackSpeed: 0.65,
      range: 4,
      armor: 35,
      magicResist: 35,
      startMana: 20,
      maxMana: 70,
    });
    // 450 × 1.6 × 3.24 = 2332.8 and 35 × 1.6 × 3.24 = 181.44
    expect(baseStats(UNITS.gandalf, 3)).toMatchObject({ maxHealth: 2333, attackDamage: 181 });
  });

  it('rounds exact halves up, as by hand', () => {
    // 450 × 1.15 = 517.5 and 450 × 1.15 × 1.8 = 931.5, which floating-point multiplication would
    // round down. The Archer template's Attack Damage is 46 (design.md section 5, Stat templates):
    // 46 × 1.15 = 52.9 and 46 × 1.15 × 1.8 = 95.22.
    // Lurtz is a 2-cost Archer (design.md section 5).
    expect(baseStats(UNITS.lurtz, 1)).toMatchObject({ maxHealth: 518, attackDamage: 53 });
    expect(baseStats(UNITS.lurtz, 2)).toMatchObject({ maxHealth: 932, attackDamage: 95 });
    // A half in Attack Damage: the Bruiser template's 55 × 1.3 = 71.5 for a 3-cost (Boromir).
    expect(baseStats(UNITS.boromir, 1)).toMatchObject({ attackDamage: 72 });
  });

  it('takes the template from the unit, not from its classes', () => {
    // The Witch-king is a Fighter, so he is melee despite being a Sorcerer; Faramir, an Archer and a
    // Captain, is an Archer with Range 4 (sim-spec 7.2).
    expect(baseStats(UNITS['witch-king'], 1)).toMatchObject({ range: 1, startMana: 0, maxMana: 60 });
    expect(baseStats(UNITS.faramir, 1)).toMatchObject({ range: 4, attackSpeed: 0.75, startMana: 0, maxMana: 60 });
  });

  it('applies stat tweaks before rounding', () => {
    const tweaked = { ...UNITS.shagrat, statTweaks: { health: 10, attackSpeed: -10, armor: 10 } };
    const stats = baseStats(tweaked, 1);
    // Shagrat, a 2-cost Tank (design.md section 5): 650 × 1.15 × 1.1 = 822.25, where rounding 747.5
    // first would give 748 × 1.1 = 822.8 → 823.
    expect(stats.maxHealth).toBe(822);
    expect(stats.attackSpeed).toBeCloseTo(0.54, 12);
    expect(stats.armor).toBeCloseTo(49.5, 12);
    expect(stats.magicResist).toBe(45);
  });
});

describe('gruntStats', () => {
  it('grows Health and Attack Damage each stage after the first', () => {
    expect(gruntStats(1)).toMatchObject({ maxHealth: 300, attackDamage: 30, attackSpeed: 0.7, range: 1, armor: 20, magicResist: 20 });
    expect(gruntStats(4)).toMatchObject({ maxHealth: 600, attackDamage: 60 });
  });
});

describe('finalStats', () => {
  const base: Stats = {
    maxHealth: 1000,
    attackDamage: 100,
    attackSpeed: 0.8,
    range: 1,
    armor: 50,
    magicResist: 40,
    abilityPower: 100,
    critChancePct: 25,
    critDamagePct: 140,
    dodgePct: 0,
  };

  it('returns the base stats without modifiers', () => {
    expect(finalStats(base, {})).toEqual(base);
  });

  it('adds flat bonuses', () => {
    expect(finalStats(base, { health: 150, armor: 30, magicResist: 20, abilityPower: 45, critDamagePct: 20 })).toMatchObject({
      maxHealth: 1150,
      armor: 80,
      magicResist: 60,
      abilityPower: 145,
      critDamagePct: 160,
    });
  });

  it('sums percent bonuses and applies the slow after them', () => {
    const stats = finalStats(base, { attackDamagePct: 45, attackSpeedPct: 50, slowPct: 30 });
    expect(stats.attackDamage).toBe(145);
    // 0.8 × 1.5 × 0.7
    expect(stats.attackSpeed).toBeCloseTo(0.84, 12);
  });

  it('keeps Attack Speed between 0.2 and 5', () => {
    expect(finalStats(base, { slowPct: 90 }).attackSpeed).toBe(0.2);
    expect(finalStats(base, { attackSpeedPct: 1000 }).attackSpeed).toBe(5);
  });

  it('applies Armor and Magic Resist reductions after flat bonuses', () => {
    expect(finalStats(base, { armor: 30, armorReductionPct: 30, magicResistReductionPct: 50 })).toMatchObject({
      armor: 56,
      magicResist: 20,
    });
  });

  it('caps Crit Chance at 100% and Dodge at 60%', () => {
    expect(finalStats(base, { critChancePct: 90, dodgePct: 80 })).toMatchObject({ critChancePct: 100, dodgePct: 60 });
  });
});

describe('abilityValue', () => {
  it('matches the examples in docs/design.md section 5', () => {
    expect(abilityValue('D', 100, 1, 1, 100)).toBe(200); // Beregond, 1★
    expect(abilityValue('D', 100, 5, 3, 100)).toBe(900); // Gandalf, 3★
  });

  it('uses the base value for shields and heals', () => {
    expect(abilityValue('S', 60, 1, 1, 100)).toBe(150); // Sam, 1★
    expect(abilityValue('H', 100, 4, 2, 100)).toBe(525); // Elrond, 2★: 200 × 1.75 × 1.5
  });

  it('keeps exact halves exact', () => {
    expect(abilityValue('D', 70, 2, 2, 100)).toBe(262.5); // Haldir, 2★: 200 × 0.7 × 1.25 × 1.5
  });

  it('scales with Ability Power once', () => {
    expect(abilityValue('D', 100, 5, 1, 180)).toBe(abilityValue('D', 100, 5, 1, 100) * 1.8);
  });
});
