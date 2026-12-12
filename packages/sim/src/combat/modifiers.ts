import { RING } from '../data/ring.js';
import { distance, inFile, type Hex } from '../hex.js';
import type { Team } from '../types.js';
import type { OriginId } from '../data/traits.js';
import { effectsOf, isNazgul, type Unit } from './fighters.js';
import { pitsAmpPct } from './isengard.js';
import { activeTrait, type TraitLevels } from './traits.js';

export interface AmpContext {
  readonly traits: TraitLevels;
  readonly giftAmpPct: number;
  readonly oneRingCorruption: number;
  readonly units: readonly Unit[];
  readonly prey?: Unit | null;
  readonly pits?: number;
}

export interface AmpSource {
  readonly origin: OriginId | null;
  readonly nazgul: boolean;
  readonly ring: number | null;
  readonly ninePctPerCorruption: number;
}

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

export function damageAmpPct(source: Unit, target: Unit, context: AmpContext): number {
  const { traits, units, prey = null } = context;
  const captain = activeTrait(traits, 'captain');
  const nazgul = activeTrait(traits, 'nazgul');
  const inCaptainsFile =
    captain !== undefined &&
    units.some((u) => u.alive && u.team === source.team && u !== source && u.classes.includes('captain') && inFile(u.hex, source.hex));
  const huntPct =
    nazgul === undefined || target !== prey || !isNazgul(source) ? 0 : target.ring !== null ? nazgul.ringBearerAmpPct : nazgul.preyAmpPct;
  const blackArrows = effectsOf(source, 'ampVsHealthier').reduce(
    (pct, { effect }) => pct + (target.stats.maxHealth > source.stats.maxHealth ? effect.pct : 0),
    0,
  );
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

export function damageReductionPct(source: Unit, target: Unit): number {
  const passive = target.ability?.passive;
  const exempt = passive !== undefined && (passive.exceptUnits as readonly string[]).includes(source.unitId);
  const fromPassive = passive !== undefined && source.origin !== null && passive.fromOrigins.includes(source.origin) && !exempt ? passive.pct : 0;
  const fromItems = effectsOf(target, 'damageReduction').reduce((pct, { effect }) => pct + effect.pct, 0);
  return Math.min(100, fromPassive + fromItems);
}

export function isCritImmune(unit: Unit): boolean {
  return effectsOf(unit, 'damageReduction').some(({ effect }) => effect.critImmune);
}

export function isGripped(unit: Unit): boolean {
  return unit.ring !== null && unit.drawback >= RING.gripFrom;
}

export interface Auras {
  readonly shredPct: number;
  readonly hastePct: number;
}

const NO_AURAS: Auras = { shredPct: 0, hastePct: 0 };

const noAuras = (): Auras => NO_AURAS;

interface AuraSource {
  readonly hex: Hex;
  readonly radius: number;
  readonly pct: number;
}

interface TeamAuras {
  readonly phials: readonly AuraSource[];
  readonly naryas: readonly AuraSource[];
}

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

function strongest(sources: readonly AuraSource[] | undefined, unit: Unit): number {
  let max = 0;
  for (const a of sources ?? []) if (distance(a.hex, unit.hex) <= a.radius) max = Math.max(max, a.pct);
  return max;
}
