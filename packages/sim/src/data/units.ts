// Unit definitions and abilities (docs/design.md section 5, docs/sim-spec.md sections 7.1 and 10).
// All numbers are placeholders until balancing.
//
// Abilities are data: a list of steps, each picking units with a selector and applying effects to
// them, in order. Ability numbers are percents of the base values in rules.ts, so "1.2 D" in the
// docs is `damage(120)` and "0.6 S" is `shield(60)`. Other percentages are whole numbers too, and
// durations are in seconds.

import type { TemplateId } from './templates.js';
import type { ClassId, OriginId } from './traits.js';

export type UnitId =
  | 'sam'
  | 'merry'
  | 'pippin'
  | 'beregond'
  | 'hama'
  | 'grishnakh'
  | 'sharku'
  | 'gorbag'
  | 'frodo'
  | 'haldir'
  | 'faramir'
  | 'gamling'
  | 'balin'
  | 'lurtz'
  | 'radagast'
  | 'ringwraith'
  | 'bilbo'
  | 'gollum'
  | 'gimli'
  | 'boromir'
  | 'eomer'
  | 'eowyn'
  | 'ugluk'
  | 'khamul'
  | 'legolas'
  | 'elrond'
  | 'aragorn'
  | 'theoden'
  | 'dain'
  | 'saruman'
  | 'gothmog'
  | 'gandalf'
  | 'galadriel'
  | 'witch-king'
  | 'treebeard'
  | 'sauron';

export type SummonId = 'orc-grunt' | 'eye-nazgul';

export type Cost = 1 | 2 | 3 | 4 | 5;

export type DamageType = 'physical' | 'magic' | 'true';

/** Selects a single unit. */
export type UnitSelector =
  | { readonly kind: 'self' }
  /** The caster's current target. */
  | { readonly kind: 'target' }
  | { readonly kind: 'farthestEnemy' }
  /** The farthest enemy within `radius` hexes of the caster. No ability uses it yet; the flank charge does. */
  | { readonly kind: 'farthestEnemyWithin'; readonly radius: number }
  /** Lowest current Health. */
  | { readonly kind: 'lowestHealthEnemy' }
  /** Highest current Health. */
  | { readonly kind: 'highestHealthEnemy' }
  /** Excludes the caster. */
  | { readonly kind: 'nearestAlly' };

/** The hex an earlier step's `throw` chose to land its unit on (sim-spec 10.4, Throw). */
export interface ThrowLanding {
  readonly kind: 'throwLanding';
}

/** The hex with the most targetable enemies within `radius` (sim-spec 10.4). */
export interface BestClusterHex {
  readonly kind: 'bestClusterHex';
  readonly radius: number;
}

/** Selects the units a step's effects apply to. Geometry is in docs/sim-spec.md section 10.4. */
export type Selector =
  | UnitSelector
  | { readonly kind: 'nearestEnemies'; readonly count: number }
  | { readonly kind: 'lowestHealthPctAllies'; readonly count: number }
  /**
   * The ally with the lowest Health % within `radius` hexes of the caster; the caster is one of the
   * candidates only with `self` (sim-spec 10.3). For a `swap`, an ally whose hex another cast's swap
   * has claimed or holds isn't a candidate.
   */
  | { readonly kind: 'lowestHealthPctAllyWithin'; readonly radius: number; readonly self: boolean }
  | { readonly kind: 'allAllies' }
  /** Includes the caster. With `origin`, only allies of that origin. */
  | { readonly kind: 'alliesWithin'; readonly radius: number; readonly origin?: OriginId }
  | { readonly kind: 'adjacentAllies' }
  | { readonly kind: 'adjacentEnemies' }
  /** Around the caster. */
  | { readonly kind: 'enemiesWithin'; readonly radius: number }
  /** Enemies within `radius` of a unit, of the hex with the most enemies around it, or of an earlier step's throw's landing hex. */
  | {
      readonly kind: 'area';
      readonly radius: number;
      readonly around: UnitSelector | BestClusterHex | ThrowLanding;
    }
  /** Enemies on the line from the caster through its target. */
  | { readonly kind: 'line'; readonly length: number | 'edge' }
  /** Enemies in the cone facing the caster's target. */
  | { readonly kind: 'cone' }
  /** Starts at the caster's target. */
  | { readonly kind: 'bounce'; readonly count: number; readonly jump: number };

export type BuffStat = 'attackDamagePct' | 'attackSpeedPct' | 'armor' | 'magicResist' | 'abilityPower';

/** A bigger effect against targets of any of these origins (sim-spec 10.3, `bonusVs`). */
export interface BonusVs {
  readonly origins: readonly OriginId[];
  /** For damage, the multiplier on the raw damage; for a reduction, the percent in its place. */
  readonly pct: number;
}

export type Effect =
  | {
      readonly kind: 'damage';
      /** Percent of D, per hit. */
      readonly pct: number;
      readonly type: DamageType;
      readonly hits?: number;
      readonly canCrit?: boolean;
      /** A damage multiplier against targets of these origins, e.g. Éowyn's 200 against Nazgûl. */
      readonly bonusVs?: BonusVs;
      /** Each unit this damage kills gives the caster this buff for the rest of the fight (Gimli's tally). */
      readonly killBuff?: { readonly stat: BuffStat; readonly amount: number };
    }
  | { readonly kind: 'stun'; readonly seconds: number }
  /** Reduces Attack Speed. */
  | { readonly kind: 'slow'; readonly pct: number; readonly seconds: number }
  /** Percent of S. Lasts `ABILITIES.shieldSeconds` unless `seconds` is set. */
  | { readonly kind: 'shield'; readonly pct: number; readonly seconds?: number }
  /** Percent of H. */
  | { readonly kind: 'heal'; readonly pct: number }
  /** Heals the caster for a percent of each hit's damage, as that hit lands. */
  | { readonly kind: 'healFromDamage'; readonly pct: number }
  | { readonly kind: 'buff'; readonly stat: BuffStat; readonly amount: number; readonly seconds: number }
  /** Lowers Armor and/or Magic Resist by a percent. */
  | {
      readonly kind: 'reduce';
      readonly stats: readonly ('armor' | 'magicResist')[];
      readonly pct: number;
      readonly seconds: number;
      /** A target of these origins gets `bonusVs.pct` instead, e.g. Merry's 60 against a Nazgûl. */
      readonly bonusVs?: BonusVs;
    }
  | { readonly kind: 'untargetable'; readonly seconds: number }
  | { readonly kind: 'stunImmune'; readonly seconds: number }
  /**
   * The caster dashes next to the selected unit, which becomes its target. The step's later
   * effects, and the ability's later steps, land when it arrives.
   */
  | { readonly kind: 'dashAdjacentTo' }
  /**
   * With a `line` selector: the caster charges to the farthest free hex on the line, and the step's
   * other effects land on each enemy as the charge reaches its hex.
   */
  | { readonly kind: 'dashThroughLine' }
  /** Placed next to the caster on its own half (docs/sim-spec.md section 10.3). */
  | { readonly kind: 'summon'; readonly unit: SummonId; readonly count: number }
  /** The unit's target is the caster until the taunt ends (sim-spec 12.1, Taunt). */
  | { readonly kind: 'taunt'; readonly seconds: number }
  /** The unit can't start a cast (sim-spec 12.1, Silence). */
  | { readonly kind: 'silence'; readonly seconds: number }
  /** Pushes each unit the step reaches up to `hexes` away from the knockback's origin (sim-spec 10.4, Knockback). */
  | { readonly kind: 'knockback'; readonly hexes: number }
  /** The caster and the one ally the step selects trade hexes (sim-spec 10.6, Swaps). */
  | { readonly kind: 'swap' }
  /**
   * Lifts the one enemy the step selects at the release and lands it with the lob on the free hex
   * nearest `near` (sim-spec 10.4 and 10.6, Throws). A later step's `area` around `throwLanding`
   * strikes round it.
   */
  | { readonly kind: 'throw'; readonly near: BestClusterHex }
  /** Each unit the step reaches that is left alive below `belowPct`% of its max Health dies (sim-spec 10.3). */
  | { readonly kind: 'execute'; readonly belowPct: number };

export type AbilityStep =
  | { readonly select: Selector; readonly effects: readonly Effect[] }
  /** Runs `steps` this long after the end of the wind-up, through the combat queue. */
  | { readonly delaySeconds: number; readonly steps: readonly AbilityStep[] };

export interface DamageReductionPassive {
  readonly kind: 'damageReduction';
  readonly pct: number;
  readonly fromOrigins: readonly OriginId[];
  readonly exceptUnits: readonly UnitId[];
}

/**
 * How an ability reaches enemies (docs/sim-spec.md section 10.6): at the end of its wind-up, as a
 * projectile that flies to the units or hexes it locked, or lobbed onto its hexes. Steps on the
 * caster and its allies always land as a strike.
 */
export type Delivery = 'strike' | 'projectile' | 'lob';

export interface AbilityDef {
  readonly name: string;
  /** How long the caster winds up before the ability goes off (section 10.6). */
  readonly windupSeconds: number;
  readonly delivery: Delivery;
  readonly steps: readonly AbilityStep[];
  readonly passive?: DamageReductionPassive;
}

export type TweakableStat = 'health' | 'attackDamage' | 'attackSpeed' | 'armor' | 'magicResist';

export interface UnitDef {
  readonly id: UnitId;
  readonly name: string;
  readonly cost: Cost;
  readonly origin: OriginId;
  readonly classes: readonly [ClassId, ...ClassId[]];
  /** The unit's stat template (sim-spec 7.2), named by the unit; its classes don't choose it. */
  readonly template: TemplateId;
  /** The unit's own Range, from 1 to 4, in place of its template's. */
  readonly range?: number;
  /** Treebeard and Sauron. They can't be displaced (sim-spec 10.6, Displacement); no other fight rule reads it. */
  readonly large?: boolean;
  /** Per-unit adjustments in percent, up to `MAX_STAT_TWEAK_PCT` either way. */
  readonly statTweaks?: Readonly<Partial<Record<TweakableStat, number>>>;
  readonly ability: AbilityDef;
}

export interface SummonDef {
  readonly id: SummonId;
  readonly name: string;
  readonly origin: OriginId;
}

// Selectors

const SELF: UnitSelector = { kind: 'self' };
const TARGET: UnitSelector = { kind: 'target' };
const FARTHEST_ENEMY: UnitSelector = { kind: 'farthestEnemy' };
const LOWEST_HEALTH_ENEMY: UnitSelector = { kind: 'lowestHealthEnemy' };
const HIGHEST_HEALTH_ENEMY: UnitSelector = { kind: 'highestHealthEnemy' };
const ALL_ALLIES: Selector = { kind: 'allAllies' };
const ADJACENT_ENEMIES: Selector = { kind: 'adjacentEnemies' };
const CONE: Selector = { kind: 'cone' };

const nearestEnemies = (count: number): Selector => ({ kind: 'nearestEnemies', count });
const lowestHealthPctAllies = (count: number): Selector => ({ kind: 'lowestHealthPctAllies', count });
const lowestHealthPctAllyWithin = (radius: number, self: boolean): Selector => ({ kind: 'lowestHealthPctAllyWithin', radius, self });
const alliesWithin = (radius: number, origin?: OriginId): Selector =>
  origin ? { kind: 'alliesWithin', radius, origin } : { kind: 'alliesWithin', radius };
const enemiesWithin = (radius: number): Selector => ({ kind: 'enemiesWithin', radius });
const area = (radius: number, around: UnitSelector): Selector => ({ kind: 'area', radius, around });
const areaAtThrowLanding = (radius: number): Selector => ({ kind: 'area', radius, around: { kind: 'throwLanding' } });
const lineThroughTarget = (length: number | 'edge'): Selector => ({ kind: 'line', length });
const bounce = (count: number, jump: number): Selector => ({ kind: 'bounce', count, jump });

// Effects

type DamageOptions = Partial<Pick<Extract<Effect, { kind: 'damage' }>, 'hits' | 'canCrit' | 'bonusVs' | 'killBuff'>>;

const damage = (pct: number, type: DamageType = 'physical', options: DamageOptions = {}): Effect => ({
  kind: 'damage',
  pct,
  type,
  ...options,
});
const stun = (seconds: number): Effect => ({ kind: 'stun', seconds });
const slow = (pct: number, seconds: number): Effect => ({ kind: 'slow', pct, seconds });
const shield = (pct: number): Effect => ({ kind: 'shield', pct });
const heal = (pct: number): Effect => ({ kind: 'heal', pct });
const healFromDamage = (pct: number): Effect => ({ kind: 'healFromDamage', pct });
const buff = (stat: BuffStat, amount: number, seconds: number): Effect => ({ kind: 'buff', stat, amount, seconds });
const reduceResists = (pct: number, seconds: number, bonusVs?: BonusVs): Effect => ({
  kind: 'reduce',
  stats: ['armor', 'magicResist'],
  pct,
  seconds,
  ...(bonusVs === undefined ? {} : { bonusVs }),
});
const against = (origins: readonly OriginId[], pct: number): BonusVs => ({ origins, pct });
const untargetable = (seconds: number): Effect => ({ kind: 'untargetable', seconds });
const stunImmune = (seconds: number): Effect => ({ kind: 'stunImmune', seconds });
const DASH_ADJACENT: Effect = { kind: 'dashAdjacentTo' };
const DASH_THROUGH_LINE: Effect = { kind: 'dashThroughLine' };
const summon = (unit: SummonId, count: number): Effect => ({ kind: 'summon', unit, count });
const taunt = (seconds: number): Effect => ({ kind: 'taunt', seconds });
const silence = (seconds: number): Effect => ({ kind: 'silence', seconds });
const knockback = (hexes: number): Effect => ({ kind: 'knockback', hexes });
const SWAP: Effect = { kind: 'swap' };
const throwNearBestCluster = (radius: number): Effect => ({ kind: 'throw', near: { kind: 'bestClusterHex', radius } });
const execute = (belowPct: number): Effect => ({ kind: 'execute', belowPct });

// Steps

const step = (select: Selector, ...effects: Effect[]): AbilityStep => ({ select, effects });
const after = (delaySeconds: number, ...steps: AbilityStep[]): AbilityStep => ({ delaySeconds, steps });

export const UNITS: Readonly<Record<UnitId, UnitDef>> = {
  // In the order of sim-spec section 7.1; their costs are in design.md section 5.

  sam: {
    id: 'sam',
    name: 'Sam',
    cost: 1,
    origin: 'hobbit',
    classes: ['guardian'],
    template: 'tank',
    ability: { name: 'Loyal', windupSeconds: 0.4, delivery: 'strike', steps: [step(lowestHealthPctAllyWithin(2, false), SWAP, heal(80))] },
  },
  merry: {
    id: 'merry',
    name: 'Merry',
    cost: 2,
    origin: 'hobbit',
    classes: ['burglar'],
    template: 'skirmisher',
    ability: {
      name: 'Barrow-blade', windupSeconds: 0.4, delivery: 'strike',
      steps: [step(TARGET, damage(100), reduceResists(30, 4, against(['nazgul'], 60)))],
    },
  },
  pippin: {
    id: 'pippin',
    name: 'Pippin',
    cost: 1,
    origin: 'hobbit',
    classes: ['archer'],
    template: 'archer',
    range: 3,
    ability: { name: 'Stone toss', windupSeconds: 0.4, delivery: 'projectile', steps: [step(bounce(3, 3), damage(70))] },
  },
  beregond: {
    id: 'beregond',
    name: 'Beregond',
    cost: 1,
    origin: 'gondor',
    classes: ['guardian'],
    template: 'tank',
    ability: { name: 'Shield bash', windupSeconds: 0.4, delivery: 'strike', steps: [step(TARGET, damage(100), stun(1))] },
  },
  hama: {
    id: 'hama',
    name: 'Háma',
    cost: 1,
    origin: 'rohan',
    classes: ['guardian'],
    template: 'tank',
    ability: { name: 'Doorward', windupSeconds: 0.4, delivery: 'strike', steps: [step(SELF, buff('armor', 40, 5)), step(TARGET, damage(80))] },
  },
  grishnakh: {
    id: 'grishnakh',
    name: 'Grishnákh',
    cost: 1,
    origin: 'orc',
    classes: ['burglar'],
    template: 'skirmisher',
    ability: { name: 'Sneak', windupSeconds: 0.35, delivery: 'strike', steps: [step(LOWEST_HEALTH_ENEMY, DASH_ADJACENT, damage(120), execute(15))] },
  },
  sharku: {
    id: 'sharku',
    name: 'Sharku',
    cost: 2,
    origin: 'orc',
    classes: ['rider'],
    template: 'fighter',
    ability: { name: 'Warg bite', windupSeconds: 0.4, delivery: 'strike', steps: [step(TARGET, damage(100), slow(30, 3))] },
  },
  gorbag: {
    id: 'gorbag',
    name: 'Gorbag',
    cost: 1,
    origin: 'orc',
    classes: ['archer'],
    template: 'archer',
    ability: { name: 'Volley', windupSeconds: 0.4, delivery: 'projectile', steps: [step(TARGET, damage(40, 'physical', { hits: 3 }))] },
  },
  frodo: {
    id: 'frodo',
    name: 'Frodo',
    cost: 4,
    origin: 'hobbit',
    classes: ['burglar'],
    template: 'skirmisher',
    ability: {
      name: 'Slip away', windupSeconds: 0.4, delivery: 'strike',
      steps: [step(SELF, untargetable(2)), after(2, step(TARGET, damage(150, 'physical', { bonusVs: against(['orc'], 150) })))],
    },
  },
  haldir: {
    id: 'haldir',
    name: 'Haldir',
    cost: 1,
    origin: 'elf',
    classes: ['archer'],
    template: 'archer',
    ability: { name: 'Lórien volley', windupSeconds: 0.4, delivery: 'projectile', steps: [step(nearestEnemies(3), damage(70))] },
  },
  faramir: {
    id: 'faramir',
    name: 'Faramir',
    cost: 3,
    origin: 'gondor',
    classes: ['archer', 'captain'],
    template: 'archer',
    ability: { name: "Ranger's shot", windupSeconds: 0.4, delivery: 'projectile', steps: [step(FARTHEST_ENEMY, damage(150))] },
  },
  gamling: {
    id: 'gamling',
    name: 'Gamling',
    cost: 2,
    origin: 'rohan',
    classes: ['rider'],
    template: 'fighter',
    ability: { name: 'Horn of the Hornburg', windupSeconds: 0.4, delivery: 'strike', steps: [step(alliesWithin(2), buff('attackSpeedPct', 30, 4))] },
  },
  balin: {
    id: 'balin',
    name: 'Balin',
    cost: 2,
    origin: 'dwarf',
    classes: ['captain'],
    template: 'bruiser',
    ability: {
      name: 'Lord of Moria', windupSeconds: 0.4, delivery: 'strike',
      steps: [step(TARGET, damage(100)), step(alliesWithin(2, 'dwarf'), buff('attackSpeedPct', 30, 4))],
    },
  },
  lurtz: {
    id: 'lurtz',
    name: 'Lurtz',
    cost: 2,
    origin: 'orc',
    classes: ['archer'],
    template: 'archer',
    ability: { name: 'Piercing arrow', windupSeconds: 0.4, delivery: 'projectile', steps: [step(lineThroughTarget('edge'), damage(100))] },
  },
  radagast: {
    id: 'radagast',
    name: 'Radagast',
    cost: 2,
    origin: 'istari',
    classes: ['sorcerer'],
    template: 'caster',
    range: 3,
    ability: { name: 'Flock', windupSeconds: 0.5, delivery: 'lob', steps: [step(area(1, TARGET), damage(80, 'magic'), slow(25, 3))] },
  },
  ringwraith: {
    id: 'ringwraith',
    name: 'Ringwraith',
    cost: 2,
    origin: 'nazgul',
    classes: ['burglar'],
    template: 'skirmisher',
    ability: { name: 'Black Breath', windupSeconds: 0.5, delivery: 'projectile', steps: [step(TARGET, damage(120, 'magic'), silence(3))] },
  },
  bilbo: {
    id: 'bilbo',
    name: 'Bilbo',
    cost: 3,
    origin: 'hobbit',
    classes: ['burglar'],
    template: 'skirmisher',
    ability: { name: 'Riddles in the Dark', windupSeconds: 0.4, delivery: 'strike', steps: [step(TARGET, stun(2), damage(100))] },
  },
  gollum: {
    id: 'gollum',
    name: 'Gollum',
    cost: 3,
    origin: 'hobbit',
    classes: ['burglar'],
    template: 'skirmisher',
    ability: {
      name: 'My precious', windupSeconds: 0.4, delivery: 'strike',
      steps: [step(TARGET, damage(40, 'physical', { hits: 3 }), healFromDamage(50))],
    },
  },
  gimli: {
    id: 'gimli',
    name: 'Gimli',
    cost: 3,
    origin: 'dwarf',
    classes: ['guardian'],
    template: 'bruiser',
    ability: {
      name: 'And my axe!', windupSeconds: 0.4, delivery: 'strike',
      steps: [step(ADJACENT_ENEMIES, damage(90, 'physical', { killBuff: { stat: 'attackDamagePct', amount: 15 } }))],
    },
  },
  boromir: {
    id: 'boromir',
    name: 'Boromir',
    cost: 3,
    origin: 'gondor',
    classes: ['captain', 'guardian'],
    template: 'bruiser',
    ability: {
      name: 'Horn of Gondor', windupSeconds: 0.4, delivery: 'strike',
      steps: [step(enemiesWithin(2), taunt(2)), step(alliesWithin(2), buff('armor', 25, 5), buff('magicResist', 25, 5))],
    },
  },
  eomer: {
    id: 'eomer',
    name: 'Éomer',
    cost: 3,
    origin: 'rohan',
    classes: ['rider'],
    template: 'fighter',
    range: 2,
    ability: { name: 'Spear thrust', windupSeconds: 0.4, delivery: 'strike', steps: [step(lineThroughTarget(4), damage(100))] },
  },
  eowyn: {
    id: 'eowyn',
    name: 'Éowyn',
    cost: 4,
    origin: 'rohan',
    classes: ['guardian'],
    template: 'fighter',
    ability: {
      name: 'Shieldmaiden', windupSeconds: 0.4, delivery: 'strike',
      steps: [
        step(TARGET, damage(130, 'physical', { bonusVs: against(['nazgul'], 200) })),
        step(SELF, buff('armor', 30, 4), buff('magicResist', 30, 4)),
      ],
    },
  },
  ugluk: {
    id: 'ugluk',
    name: 'Uglúk',
    cost: 3,
    origin: 'orc',
    classes: ['guardian'],
    template: 'tank',
    ability: { name: 'Bred for war', windupSeconds: 0.4, delivery: 'strike', steps: [step(SELF, shield(100), stunImmune(4))] },
  },
  khamul: {
    id: 'khamul',
    name: 'Khamûl',
    cost: 4,
    origin: 'nazgul',
    classes: ['rider'],
    template: 'fighter',
    ability: {
      name: 'Shadow ride', windupSeconds: 0.35, delivery: 'strike',
      steps: [step(lineThroughTarget(3), damage(90, 'magic'), slow(25, 3), DASH_THROUGH_LINE)],
    },
  },
  legolas: {
    id: 'legolas',
    name: 'Legolas',
    cost: 5,
    origin: 'elf',
    classes: ['archer'],
    template: 'archer',
    ability: { name: 'Flurry', windupSeconds: 0.4, delivery: 'projectile', steps: [step(TARGET, damage(30, 'physical', { hits: 5, canCrit: true }))] },
  },
  elrond: {
    id: 'elrond',
    name: 'Elrond',
    cost: 4,
    origin: 'elf',
    classes: ['sorcerer'],
    template: 'support',
    ability: {
      name: 'Healer of Rivendell', windupSeconds: 0.5, delivery: 'strike',
      steps: [step(lowestHealthPctAllies(2), heal(100), buff('magicResist', 30, 4))],
    },
  },
  aragorn: {
    id: 'aragorn',
    name: 'Aragorn',
    cost: 5,
    origin: 'gondor',
    classes: ['captain'],
    template: 'fighter',
    ability: {
      name: 'Andúril', windupSeconds: 0.4, delivery: 'strike',
      steps: [step(TARGET, damage(140)), step(lowestHealthPctAllies(2), heal(60))],
    },
  },
  theoden: {
    id: 'theoden',
    name: 'Théoden',
    cost: 4,
    origin: 'rohan',
    classes: ['rider', 'captain'],
    template: 'fighter',
    ability: {
      name: 'Forth Eorlingas!', windupSeconds: 0.35, delivery: 'strike',
      steps: [step(lineThroughTarget(3), damage(100), knockback(1), DASH_THROUGH_LINE)],
    },
  },
  dain: {
    id: 'dain',
    name: 'Dáin',
    cost: 4,
    origin: 'dwarf',
    classes: ['guardian'],
    template: 'tank',
    ability: { name: 'Iron Hills', windupSeconds: 0.4, delivery: 'strike', steps: [step(ADJACENT_ENEMIES, damage(90), slow(40, 3))] },
  },
  saruman: {
    id: 'saruman',
    name: 'Saruman',
    cost: 5,
    origin: 'istari',
    classes: ['sorcerer'],
    template: 'caster',
    ability: { name: 'Fire of Orthanc', windupSeconds: 0.5, delivery: 'lob', steps: [step(area(1, FARTHEST_ENEMY), damage(100, 'true'))] },
  },
  gothmog: {
    id: 'gothmog',
    name: 'Gothmog',
    cost: 4,
    origin: 'orc',
    classes: ['captain'],
    template: 'bruiser',
    ability: {
      name: 'Unleash the Orcs', windupSeconds: 0.4, delivery: 'strike',
      // Summon first, so the new grunts get the buff.
      steps: [step(SELF, summon('orc-grunt', 2)), step(alliesWithin(2, 'orc'), buff('attackDamagePct', 25, 5))],
    },
  },
  gandalf: {
    id: 'gandalf',
    name: 'Gandalf',
    cost: 5,
    origin: 'istari',
    classes: ['sorcerer'],
    template: 'caster',
    ability: { name: 'You shall not pass', windupSeconds: 0.6, delivery: 'strike', steps: [step(area(2, TARGET), damage(100, 'magic'), stun(2))] },
  },
  galadriel: {
    id: 'galadriel',
    name: 'Galadriel',
    cost: 5,
    origin: 'elf',
    classes: ['sorcerer'],
    template: 'support',
    ability: {
      name: 'Light of the Eldar', windupSeconds: 0.6, delivery: 'strike',
      steps: [step(ALL_ALLIES, shield(50)), step(enemiesWithin(3), damage(80, 'magic'))],
    },
  },
  'witch-king': {
    id: 'witch-king',
    name: 'Witch-king',
    cost: 5,
    origin: 'nazgul',
    classes: ['rider', 'sorcerer'],
    template: 'fighter',
    ability: {
      name: 'Morgul mace', windupSeconds: 0.35, delivery: 'strike',
      steps: [step(HIGHEST_HEALTH_ENEMY, DASH_ADJACENT), step(ADJACENT_ENEMIES, damage(100, 'magic'), slow(30, 3))],
      passive: { kind: 'damageReduction', pct: 50, fromOrigins: ['gondor', 'rohan'], exceptUnits: ['eowyn'] },
    },
  },
  treebeard: {
    id: 'treebeard',
    name: 'Treebeard',
    cost: 5,
    origin: 'ent',
    classes: ['guardian'],
    template: 'tank',
    range: 2,
    large: true,
    ability: {
      name: 'Hoom, hom!', windupSeconds: 0.5, delivery: 'lob',
      // The throw chooses where its unit lands; the area round that hex is struck with the lob.
      steps: [step(TARGET, throwNearBestCluster(1)), step(areaAtThrowLanding(1), damage(100))],
    },
  },
  sauron: {
    id: 'sauron',
    name: 'Sauron',
    cost: 5,
    origin: 'dark-lord',
    classes: ['captain'],
    template: 'bruiser',
    range: 2,
    large: true,
    ability: { name: 'Sweep', windupSeconds: 0.5, delivery: 'strike', steps: [step(CONE, damage(120), knockback(2))] },
  },
};

export const SUMMONS: Readonly<Record<SummonId, SummonDef>> = {
  'orc-grunt': { id: 'orc-grunt', name: 'Orc grunt', origin: 'orc' },
  /** Hunts the One Ring's bearer (sim-spec.md section 12.6). */
  'eye-nazgul': { id: 'eye-nazgul', name: "Eye's Nazgûl", origin: 'nazgul' },
};
