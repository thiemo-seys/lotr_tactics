// Unit stat templates and scaling (docs/design.md section 5, docs/sim-spec.md section 7).
// All numbers are placeholders until balancing. Percentages are whole numbers.

export type TemplateId = 'tank' | 'bruiser' | 'fighter' | 'skirmisher' | 'archer' | 'caster' | 'support';

/** Stats of a 1★, 1-cost unit. */
export interface StatTemplate {
  readonly health: number;
  readonly attackDamage: number;
  /** Attacks per second. */
  readonly attackSpeed: number;
  /** In hexes. A unit can set its own (sim-spec 7.1). */
  readonly range: number;
  readonly armor: number;
  readonly magicResist: number;
  readonly startMana: number;
  readonly maxMana: number;
}

export const TEMPLATES: Readonly<Record<TemplateId, StatTemplate>> = {
  tank: { health: 650, attackDamage: 45, attackSpeed: 0.6, range: 1, armor: 40, magicResist: 40, startMana: 30, maxMana: 90 },
  bruiser: { health: 700, attackDamage: 55, attackSpeed: 0.65, range: 1, armor: 30, magicResist: 30, startMana: 10, maxMana: 80 },
  fighter: { health: 600, attackDamage: 55, attackSpeed: 0.7, range: 1, armor: 30, magicResist: 30, startMana: 0, maxMana: 60 },
  skirmisher: { health: 500, attackDamage: 55, attackSpeed: 0.8, range: 1, armor: 20, magicResist: 20, startMana: 0, maxMana: 50 },
  archer: { health: 450, attackDamage: 46, attackSpeed: 0.75, range: 4, armor: 15, magicResist: 15, startMana: 0, maxMana: 60 },
  caster: { health: 450, attackDamage: 35, attackSpeed: 0.65, range: 4, armor: 15, magicResist: 15, startMana: 20, maxMana: 70 },
  support: { health: 500, attackDamage: 35, attackSpeed: 0.6, range: 3, armor: 20, magicResist: 20, startMana: 40, maxMana: 80 },
};

/**
 * The melee templates, whose units strike with blows whatever their Range; units on the others fire
 * projectiles (sim-spec 7.2 and 9).
 */
export const MELEE_TEMPLATES: ReadonlySet<TemplateId> = new Set(['tank', 'bruiser', 'fighter', 'skirmisher']);

/** Stats every unit starts with, whatever its template. */
export const SHARED_STATS = {
  abilityPower: 100,
  critChancePct: 25,
  critDamagePct: 140,
  dodgePct: 0,
} as const;

/** Added for each cost step above 1. */
export const COST_SCALING = {
  healthAndDamagePct: 15,
  armorAndMagicResist: 5,
} as const;

/** Health and Attack Damage multiplier at 1★ / 2★ / 3★. */
export const STAR_PCT = [100, 180, 324] as const;

/** The largest stat tweak a unit may have, in percent either way. */
export const MAX_STAT_TWEAK_PCT = 10;

/** The summon from the Orc trait and Gothmog's ability. Stage-dependent stats grow per stage after 1. */
export const ORC_GRUNT_STATS = {
  health: 300,
  healthPerStage: 100,
  attackDamage: 30,
  attackDamagePerStage: 10,
  attackSpeed: 0.7,
  range: 1,
  armor: 20,
  magicResist: 20,
} as const;
