// How much the rules change damage and stats at a moment of the fight (docs/sim-spec.md sections
// 9.1 and 12.3 to 12.7): damage amps and reductions, crit immunity, the auras around units, and
// the One Ring's grip on its bearer. Pure queries over the units; the fight applies them.

import { RING } from '../data/ring.js';
import { distance, inFile, type Hex } from '../hex.js';
import type { Team } from '../types.js';
import type { OriginId } from '../data/traits.js';
import { effectsOf, isNazgul, type Unit } from './fighters.js';
import { pitsAmpPct } from './isengard.js';
import { activeTrait, type TraitLevels } from './traits.js';

/** What a source's damage amp depends on beyond the source and the target. */
export interface AmpContext {
  /** The source team's active traits. */
  readonly traits: TraitLevels;
  /** The source team's damage amp from its Gifts. */
  readonly giftAmpPct: number;
  /** The One Ring's Corruption while a player holds it, for the Nine; 0 otherwise. */
  readonly oneRingCorruption: number;
  /** Every unit in the fight, for the Captains' files. */
  readonly units: readonly Unit[];
  /** The source team's prey, while its Nazgûl trait is active and it has one (section 12.3, Hunters of the Ring). */
  readonly prey?: Unit | null;
  /** The source team's breeding pits stacks (section 12.3); 0 if left out. */
  readonly pits?: number;
}

/** What a source's standing amp depends on in the source itself (section 9.1). */
export interface AmpSource {
  readonly origin: OriginId | null;
  /** Whether it counts as a Nazgûl: by origin, or wearing a Ring of the Nine. */
  readonly nazgul: boolean;
  /** The One Ring's Corruption if it bears the Ring, otherwise null. */
  readonly ring: number | null;
  /** The damage amp its Rings of the Nine give for each point of the One Ring's Corruption. */
  readonly ninePctPerCorruption: number;
}

/**
 * The part of a source's damage amp that holds for every hit, whatever it hits and wherever it
 * stands (section 9.1): Dark Lord on a Mordor unit or a Nazgûl, the breeding pits on an Isengard
 * unit, Gifts, the One Ring's Corruption on its bearer, and the Nine. Despair isn't in it: it comes
 * and goes in a fight. The client shows it on a unit's card.
 */
export function standingAmpPct(source: AmpSource, { traits, giftAmpPct, oneRingCorruption, pits = 0 }: Omit<AmpContext, 'units'>): number {
  const darkLord = activeTrait(traits, 'dark-lord');
  return (
    (darkLord !== undefined && (source.origin === 'mordor' || source.nazgul) ? darkLord.damageAmpPct : 0) +
    pitsAmpPct(source.origin, traits, pits) +
    giftAmpPct +
    (source.ring ?? 0) * RING.damagePctPerCorruption +
    source.ninePctPerCorruption * oneRingCorruption
  );
}

/**
 * The sum of the damage amps on a source against a target (section 9.1): its standing amp
 * (`standingAmpPct`), the Captain and Nazgûl traits, and Black Arrows, less the source's strongest
 * Despair, and never below −100, so the damage never goes below 0.
 */
export function damageAmpPct(source: Unit, target: Unit, context: AmpContext): number {
  const { traits, units, prey = null } = context;
  const captain = activeTrait(traits, 'captain');
  const nazgul = activeTrait(traits, 'nazgul');
  // A living allied Captain, other than the source, whose file holds the source now (section 5, File).
  const inCaptainsFile =
    captain !== undefined &&
    units.some((u) => u.alive && u.team === source.team && u !== source && u.classes.includes('captain') && inFile(u.hex, source.hex));
  // Hunters of the Ring: a Nazgûl's damage to its team's prey, more on the One Ring's bearer.
  const huntPct =
    nazgul === undefined || target !== prey || !isNazgul(source) ? 0 : target.ring !== null ? nazgul.ringBearerAmpPct : nazgul.preyAmpPct;
  const blackArrows = effectsOf(source, 'ampVsHealthier').reduce(
    (pct, { effect }) => pct + (target.stats.maxHealth > source.stats.maxHealth ? effect.pct : 0),
    0,
  );
  // The Nine grow with the One Ring's Corruption.
  const ninePctPerCorruption = effectsOf(source, 'nazgul').reduce((pct, { effect }) => pct + effect.damagePctPerCorruption, 0);
  return Math.max(
    -100,
    standingAmpPct({ origin: source.origin, nazgul: isNazgul(source), ring: source.ring, ninePctPerCorruption }, context) +
      (inCaptainsFile ? captain.damageAmpPct : 0) +
      huntPct +
      blackArrows -
      source.statuses.despairPct(),
  );
}

/** The target's damage reductions against this source, which add up (section 9.1): the Witch-king's passive and Mithril Shirts. */
export function damageReductionPct(source: Unit, target: Unit): number {
  const passive = target.ability?.passive;
  const exempt = passive !== undefined && (passive.exceptUnits as readonly string[]).includes(source.unitId);
  const fromPassive = passive !== undefined && source.origin !== null && passive.fromOrigins.includes(source.origin) && !exempt ? passive.pct : 0;
  const fromItems = effectsOf(target, 'damageReduction').reduce((pct, { effect }) => pct + effect.pct, 0);
  return Math.min(100, fromPassive + fromItems);
}

/** Crits against a Mithril Shirt holder deal normal damage. */
export function isCritImmune(unit: Unit): boolean {
  return effectsOf(unit, 'damageReduction').some(({ effect }) => effect.critImmune);
}

/** "Mine!": the Ring's bearer at the Grip level takes no heals or shields from others (section 12.6). */
export function isGripped(unit: Unit): boolean {
  return unit.ring !== null && unit.drawback >= RING.gripFrom;
}

/** The auras on a unit: the Phial's Magic Resist reduction from enemies, and Narya's Attack Speed from allies. */
export interface Auras {
  readonly shredPct: number;
  readonly hastePct: number;
}

const NO_AURAS: Auras = { shredPct: 0, hastePct: 0 };

const noAuras = (): Auras => NO_AURAS;

/** An aura item's reach and strength. */
interface AuraSource {
  readonly hex: Hex;
  readonly radius: number;
  readonly pct: number;
}

/** What a team's living units spread around them. */
interface TeamAuras {
  readonly phials: readonly AuraSource[];
  readonly naryas: readonly AuraSource[];
}

/**
 * The auras around the living units (sections 12.4 and 12.7): the strongest Phial of Galadriel on
 * enemies within its reach, and the strongest Narya on allies within its reach, the holder
 * included. Returns the auras on a unit. It runs every tick, so a fight with no auras allocates
 * nothing.
 */
export function auraField(living: readonly Unit[]): (unit: Unit) => Auras {
  const A = teamAuras(living, 'A');
  const B = teamAuras(living, 'B');
  if (A === null && B === null) return noAuras;
  return (unit) => {
    const allies = unit.team === 'A' ? A : B;
    const enemies = unit.team === 'A' ? B : A;
    if (allies === null && enemies === null) return NO_AURAS;
    return {
      shredPct: strongest(enemies?.phials, unit),
      hastePct: strongest(allies?.naryas, unit),
    };
  };
}

/** A team's aura sources, in one pass over the living units, or null if it spreads none. */
function teamAuras(living: readonly Unit[], team: Team): TeamAuras | null {
  const phials: AuraSource[] = [];
  const naryas: AuraSource[] = [];
  for (const u of living) {
    if (u.team !== team) continue;
    for (const { effect, pct } of effectsOf(u, 'magicResistAura')) phials.push({ hex: u.hex, radius: effect.radius, pct: (effect.pct * pct) / 100 });
    for (const { effect, pct } of effectsOf(u, 'attackSpeedAura')) naryas.push({ hex: u.hex, radius: effect.radius, pct: (effect.pct * pct) / 100 });
  }
  if (phials.length === 0 && naryas.length === 0) return null;
  return { phials, naryas };
}

/** The strongest of the auras that reach a unit, or 0. */
function strongest(sources: readonly AuraSource[] | undefined, unit: Unit): number {
  let max = 0;
  for (const a of sources ?? []) if (distance(a.hex, unit.hex) <= a.radius) max = Math.max(max, a.pct);
  return max;
}
