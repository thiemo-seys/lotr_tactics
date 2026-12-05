// Unit definitions and abilities (docs/design.md section 5, docs/sim-spec.md sections 7.1 and 10).
// All numbers are placeholders until balancing.
//
// Abilities are data: a list of steps, each picking units with a selector and applying effects to
// them, in order. Ability numbers are percents of the base values in rules.ts, so "1.2 D" in the
// docs is `damage(120)` and "0.6 S" is `shield(60)`. Other percentages are whole numbers too, and
// durations are in seconds.

import type { TemplateId } from './templates.js';
import { SUMMON_NAMES, UNIT_NAMES } from './names.js';
import type { ClassId, OriginId } from './traits.js';
import type { AbilityDef, AbilityStep, BonusVs, BuffStat, DamageType, Effect, Selector, UnitSelector } from './ability-types.js';

export type * from './ability-types.js';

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
    name: UNIT_NAMES.sam.name,
    cost: 1,
    origin: 'hobbit',
    classes: ['guardian'],
    template: 'tank',
    ability: { name: UNIT_NAMES.sam.ability, windupSeconds: 0.4, delivery: 'strike', steps: [step(lowestHealthPctAllyWithin(2, false), SWAP, heal(80))] },
  },
  merry: {
    id: 'merry',
    name: UNIT_NAMES.merry.name,
    cost: 2,
    origin: 'hobbit',
    classes: ['burglar'],
    template: 'skirmisher',
    ability: {
      name: UNIT_NAMES.merry.ability, windupSeconds: 0.4, delivery: 'strike',
      steps: [step(TARGET, damage(100), reduceResists(30, 4, against(['nazgul'], 60)))],
    },
  },
  pippin: {
    id: 'pippin',
    name: UNIT_NAMES.pippin.name,
    cost: 1,
    origin: 'hobbit',
    classes: ['archer'],
    template: 'archer',
    range: 3,
    ability: { name: UNIT_NAMES.pippin.ability, windupSeconds: 0.4, delivery: 'projectile', steps: [step(bounce(3, 3), damage(70))] },
  },
  beregond: {
    id: 'beregond',
    name: UNIT_NAMES.beregond.name,
    cost: 1,
    origin: 'gondor',
    classes: ['guardian'],
    template: 'tank',
    ability: { name: UNIT_NAMES.beregond.ability, windupSeconds: 0.4, delivery: 'strike', steps: [step(TARGET, damage(100), stun(1))] },
  },
  hama: {
    id: 'hama',
    name: UNIT_NAMES.hama.name,
    cost: 1,
    origin: 'rohan',
    classes: ['guardian'],
    template: 'tank',
    ability: { name: UNIT_NAMES.hama.ability, windupSeconds: 0.4, delivery: 'strike', steps: [step(SELF, buff('armor', 40, 5)), step(TARGET, damage(80))] },
  },
  grishnakh: {
    id: 'grishnakh',
    name: UNIT_NAMES.grishnakh.name,
    cost: 1,
    origin: 'orc',
    classes: ['burglar'],
    template: 'skirmisher',
    ability: { name: UNIT_NAMES.grishnakh.ability, windupSeconds: 0.35, delivery: 'strike', steps: [step(LOWEST_HEALTH_ENEMY, DASH_ADJACENT, damage(120), execute(15))] },
  },
  sharku: {
    id: 'sharku',
    name: UNIT_NAMES.sharku.name,
    cost: 2,
    origin: 'orc',
    classes: ['rider'],
    template: 'fighter',
    ability: { name: UNIT_NAMES.sharku.ability, windupSeconds: 0.4, delivery: 'strike', steps: [step(TARGET, damage(100), slow(30, 3))] },
  },
  gorbag: {
    id: 'gorbag',
    name: UNIT_NAMES.gorbag.name,
    cost: 1,
    origin: 'orc',
    classes: ['archer'],
    template: 'archer',
    ability: { name: UNIT_NAMES.gorbag.ability, windupSeconds: 0.4, delivery: 'projectile', steps: [step(TARGET, damage(40, 'physical', { hits: 3 }))] },
  },
  frodo: {
    id: 'frodo',
    name: UNIT_NAMES.frodo.name,
    cost: 4,
    origin: 'hobbit',
    classes: ['burglar'],
    template: 'skirmisher',
    ability: {
      name: UNIT_NAMES.frodo.ability, windupSeconds: 0.4, delivery: 'strike',
      steps: [step(SELF, untargetable(2)), after(2, step(TARGET, damage(150, 'physical', { bonusVs: against(['orc'], 150) })))],
    },
  },
  haldir: {
    id: 'haldir',
    name: UNIT_NAMES.haldir.name,
    cost: 1,
    origin: 'elf',
    classes: ['archer'],
    template: 'archer',
    ability: { name: UNIT_NAMES.haldir.ability, windupSeconds: 0.4, delivery: 'projectile', steps: [step(nearestEnemies(3), damage(70))] },
  },
  faramir: {
    id: 'faramir',
    name: UNIT_NAMES.faramir.name,
    cost: 3,
    origin: 'gondor',
    classes: ['archer', 'captain'],
    template: 'archer',
    ability: { name: UNIT_NAMES.faramir.ability, windupSeconds: 0.4, delivery: 'projectile', steps: [step(FARTHEST_ENEMY, damage(150))] },
  },
  gamling: {
    id: 'gamling',
    name: UNIT_NAMES.gamling.name,
    cost: 2,
    origin: 'rohan',
    classes: ['rider'],
    template: 'fighter',
    ability: { name: UNIT_NAMES.gamling.ability, windupSeconds: 0.4, delivery: 'strike', steps: [step(alliesWithin(2), buff('attackSpeedPct', 30, 4))] },
  },
  balin: {
    id: 'balin',
    name: UNIT_NAMES.balin.name,
    cost: 2,
    origin: 'dwarf',
    classes: ['captain'],
    template: 'bruiser',
    ability: {
      name: UNIT_NAMES.balin.ability, windupSeconds: 0.4, delivery: 'strike',
      steps: [step(TARGET, damage(100)), step(alliesWithin(2, 'dwarf'), buff('attackSpeedPct', 30, 4))],
    },
  },
  lurtz: {
    id: 'lurtz',
    name: UNIT_NAMES.lurtz.name,
    cost: 2,
    origin: 'orc',
    classes: ['archer'],
    template: 'archer',
    ability: { name: UNIT_NAMES.lurtz.ability, windupSeconds: 0.4, delivery: 'projectile', steps: [step(lineThroughTarget('edge'), damage(100))] },
  },
  radagast: {
    id: 'radagast',
    name: UNIT_NAMES.radagast.name,
    cost: 2,
    origin: 'istari',
    classes: ['sorcerer'],
    template: 'caster',
    range: 3,
    ability: { name: UNIT_NAMES.radagast.ability, windupSeconds: 0.5, delivery: 'lob', steps: [step(area(1, TARGET), damage(80, 'magic'), slow(25, 3))] },
  },
  ringwraith: {
    id: 'ringwraith',
    name: UNIT_NAMES.ringwraith.name,
    cost: 2,
    origin: 'nazgul',
    classes: ['burglar'],
    template: 'skirmisher',
    ability: { name: UNIT_NAMES.ringwraith.ability, windupSeconds: 0.5, delivery: 'projectile', steps: [step(TARGET, damage(120, 'magic'), silence(3))] },
  },
  bilbo: {
    id: 'bilbo',
    name: UNIT_NAMES.bilbo.name,
    cost: 3,
    origin: 'hobbit',
    classes: ['burglar'],
    template: 'skirmisher',
    ability: { name: UNIT_NAMES.bilbo.ability, windupSeconds: 0.4, delivery: 'strike', steps: [step(TARGET, stun(2), damage(100))] },
  },
  gollum: {
    id: 'gollum',
    name: UNIT_NAMES.gollum.name,
    cost: 3,
    origin: 'hobbit',
    classes: ['burglar'],
    template: 'skirmisher',
    ability: {
      name: UNIT_NAMES.gollum.ability, windupSeconds: 0.4, delivery: 'strike',
      steps: [step(TARGET, damage(40, 'physical', { hits: 3 }), healFromDamage(50))],
    },
  },
  gimli: {
    id: 'gimli',
    name: UNIT_NAMES.gimli.name,
    cost: 3,
    origin: 'dwarf',
    classes: ['guardian'],
    template: 'bruiser',
    ability: {
      name: UNIT_NAMES.gimli.ability, windupSeconds: 0.4, delivery: 'strike',
      steps: [step(ADJACENT_ENEMIES, damage(90, 'physical', { killBuff: { stat: 'attackDamagePct', amount: 15 } }))],
    },
  },
  boromir: {
    id: 'boromir',
    name: UNIT_NAMES.boromir.name,
    cost: 3,
    origin: 'gondor',
    classes: ['captain', 'guardian'],
    template: 'bruiser',
    ability: {
      name: UNIT_NAMES.boromir.ability, windupSeconds: 0.4, delivery: 'strike',
      steps: [step(enemiesWithin(2), taunt(2)), step(alliesWithin(2), buff('armor', 25, 5), buff('magicResist', 25, 5))],
    },
  },
  eomer: {
    id: 'eomer',
    name: UNIT_NAMES.eomer.name,
    cost: 3,
    origin: 'rohan',
    classes: ['rider'],
    template: 'fighter',
    range: 2,
    ability: { name: UNIT_NAMES.eomer.ability, windupSeconds: 0.4, delivery: 'strike', steps: [step(lineThroughTarget(4), damage(100))] },
  },
  eowyn: {
    id: 'eowyn',
    name: UNIT_NAMES.eowyn.name,
    cost: 4,
    origin: 'rohan',
    classes: ['guardian'],
    template: 'fighter',
    ability: {
      name: UNIT_NAMES.eowyn.ability, windupSeconds: 0.4, delivery: 'strike',
      steps: [
        step(TARGET, damage(130, 'physical', { bonusVs: against(['nazgul'], 200) })),
        step(SELF, buff('armor', 30, 4), buff('magicResist', 30, 4)),
      ],
    },
  },
  ugluk: {
    id: 'ugluk',
    name: UNIT_NAMES.ugluk.name,
    cost: 3,
    origin: 'orc',
    classes: ['guardian'],
    template: 'tank',
    ability: { name: UNIT_NAMES.ugluk.ability, windupSeconds: 0.4, delivery: 'strike', steps: [step(SELF, shield(100), stunImmune(4))] },
  },
  khamul: {
    id: 'khamul',
    name: UNIT_NAMES.khamul.name,
    cost: 4,
    origin: 'nazgul',
    classes: ['rider'],
    template: 'fighter',
    ability: {
      name: UNIT_NAMES.khamul.ability, windupSeconds: 0.35, delivery: 'strike',
      steps: [step(lineThroughTarget(3), damage(90, 'magic'), slow(25, 3), DASH_THROUGH_LINE)],
    },
  },
  legolas: {
    id: 'legolas',
    name: UNIT_NAMES.legolas.name,
    cost: 5,
    origin: 'elf',
    classes: ['archer'],
    template: 'archer',
    ability: { name: UNIT_NAMES.legolas.ability, windupSeconds: 0.4, delivery: 'projectile', steps: [step(TARGET, damage(30, 'physical', { hits: 5, canCrit: true }))] },
  },
  elrond: {
    id: 'elrond',
    name: UNIT_NAMES.elrond.name,
    cost: 4,
    origin: 'elf',
    classes: ['sorcerer'],
    template: 'support',
    ability: {
      name: UNIT_NAMES.elrond.ability, windupSeconds: 0.5, delivery: 'strike',
      steps: [step(lowestHealthPctAllies(2), heal(100), buff('magicResist', 30, 4))],
    },
  },
  aragorn: {
    id: 'aragorn',
    name: UNIT_NAMES.aragorn.name,
    cost: 5,
    origin: 'gondor',
    classes: ['captain'],
    template: 'fighter',
    ability: {
      name: UNIT_NAMES.aragorn.ability, windupSeconds: 0.4, delivery: 'strike',
      steps: [step(TARGET, damage(140)), step(lowestHealthPctAllies(2), heal(60))],
    },
  },
  theoden: {
    id: 'theoden',
    name: UNIT_NAMES.theoden.name,
    cost: 4,
    origin: 'rohan',
    classes: ['rider', 'captain'],
    template: 'fighter',
    ability: {
      name: UNIT_NAMES.theoden.ability, windupSeconds: 0.35, delivery: 'strike',
      steps: [step(lineThroughTarget(3), damage(100), knockback(1), DASH_THROUGH_LINE)],
    },
  },
  dain: {
    id: 'dain',
    name: UNIT_NAMES.dain.name,
    cost: 4,
    origin: 'dwarf',
    classes: ['guardian'],
    template: 'tank',
    ability: { name: UNIT_NAMES.dain.ability, windupSeconds: 0.4, delivery: 'strike', steps: [step(ADJACENT_ENEMIES, damage(90), slow(40, 3))] },
  },
  saruman: {
    id: 'saruman',
    name: UNIT_NAMES.saruman.name,
    cost: 5,
    origin: 'istari',
    classes: ['sorcerer'],
    template: 'caster',
    ability: { name: UNIT_NAMES.saruman.ability, windupSeconds: 0.5, delivery: 'lob', steps: [step(area(1, FARTHEST_ENEMY), damage(100, 'true'))] },
  },
  gothmog: {
    id: 'gothmog',
    name: UNIT_NAMES.gothmog.name,
    cost: 4,
    origin: 'orc',
    classes: ['captain'],
    template: 'bruiser',
    ability: {
      name: UNIT_NAMES.gothmog.ability, windupSeconds: 0.4, delivery: 'strike',
      // Summon first, so the new grunts get the buff.
      steps: [step(SELF, summon('orc-grunt', 2)), step(alliesWithin(2, 'orc'), buff('attackDamagePct', 25, 5))],
    },
  },
  gandalf: {
    id: 'gandalf',
    name: UNIT_NAMES.gandalf.name,
    cost: 5,
    origin: 'istari',
    classes: ['sorcerer'],
    template: 'caster',
    ability: { name: UNIT_NAMES.gandalf.ability, windupSeconds: 0.6, delivery: 'strike', steps: [step(area(2, TARGET), damage(100, 'magic'), stun(2))] },
  },
  galadriel: {
    id: 'galadriel',
    name: UNIT_NAMES.galadriel.name,
    cost: 5,
    origin: 'elf',
    classes: ['sorcerer'],
    template: 'support',
    ability: {
      name: UNIT_NAMES.galadriel.ability, windupSeconds: 0.6, delivery: 'strike',
      steps: [step(ALL_ALLIES, shield(50)), step(enemiesWithin(3), damage(80, 'magic'))],
    },
  },
  'witch-king': {
    id: 'witch-king',
    name: UNIT_NAMES['witch-king'].name,
    cost: 5,
    origin: 'nazgul',
    classes: ['rider', 'sorcerer'],
    template: 'fighter',
    ability: {
      name: UNIT_NAMES['witch-king'].ability, windupSeconds: 0.35, delivery: 'strike',
      steps: [step(HIGHEST_HEALTH_ENEMY, DASH_ADJACENT), step(ADJACENT_ENEMIES, damage(100, 'magic'), slow(30, 3))],
      passive: { kind: 'damageReduction', pct: 50, fromOrigins: ['gondor', 'rohan'], exceptUnits: ['eowyn'] },
    },
  },
  treebeard: {
    id: 'treebeard',
    name: UNIT_NAMES.treebeard.name,
    cost: 5,
    origin: 'ent',
    classes: ['guardian'],
    template: 'tank',
    range: 2,
    large: true,
    ability: {
      name: UNIT_NAMES.treebeard.ability, windupSeconds: 0.5, delivery: 'lob',
      // The throw chooses where its unit lands; the area round that hex is struck with the lob.
      steps: [step(TARGET, throwNearBestCluster(1)), step(areaAtThrowLanding(1), damage(100))],
    },
  },
  sauron: {
    id: 'sauron',
    name: UNIT_NAMES.sauron.name,
    cost: 5,
    origin: 'dark-lord',
    classes: ['captain'],
    template: 'bruiser',
    range: 2,
    large: true,
    ability: { name: UNIT_NAMES.sauron.ability, windupSeconds: 0.5, delivery: 'strike', steps: [step(CONE, damage(120), knockback(2))] },
  },
};

export const SUMMONS: Readonly<Record<SummonId, SummonDef>> = {
  'orc-grunt': { id: 'orc-grunt', name: SUMMON_NAMES['orc-grunt'], origin: 'orc' },
  /** Hunts the One Ring's bearer (sim-spec.md section 12.6). */
  'eye-nazgul': { id: 'eye-nazgul', name: SUMMON_NAMES['eye-nazgul'], origin: 'nazgul' },
};
