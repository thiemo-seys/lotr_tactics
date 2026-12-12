import type { OriginId, UnitState } from '@lotr-tactics/sim';
import LIVERY_DATA from './livery.json';

export const LIVERY: {
  readonly factions: Readonly<Record<OriginId, string>>;
  readonly units: Readonly<Record<UnitState['unitId'], OriginId | `#${string}`>>;
  readonly default: string;
} = LIVERY_DATA as typeof LIVERY;

function hex(colour: string): number {
  return Number.parseInt(colour.slice(1), 16);
}

export const DEFAULT_LIVERY = hex(LIVERY.default);

export function liveryOf(unitId: UnitState['unitId']): number {
  if (!Object.hasOwn(LIVERY.units, unitId)) return DEFAULT_LIVERY;
  const livery = LIVERY.units[unitId];
  return hex(livery.startsWith('#') ? livery : LIVERY.factions[livery as OriginId]);
}
