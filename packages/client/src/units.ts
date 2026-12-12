import { MONSTERS, SUMMONS, UNITS, type MonsterId, type Star, type SummonId, type UnitId, type UnitState } from '@lotr-tactics/sim';

type Id = UnitState['unitId'];

export const FIGHTER_IDS: readonly Id[] = [
  ...(Object.keys(UNITS) as UnitId[]),
  ...(Object.keys(MONSTERS) as MonsterId[]),
  ...(Object.keys(SUMMONS) as SummonId[]),
];

function definition(id: Id): { readonly name: string; readonly large?: boolean } {
  if (Object.hasOwn(UNITS, id)) return UNITS[id as keyof typeof UNITS];
  if (Object.hasOwn(MONSTERS, id)) return MONSTERS[id as keyof typeof MONSTERS];
  return SUMMONS[id as keyof typeof SUMMONS];
}

export function displayName(id: Id): string {
  return definition(id).name;
}

export function isLarge(id: Id): boolean {
  return definition(id).large === true;
}

export function isRosterUnit(id: Id): boolean {
  return Object.hasOwn(UNITS, id);
}

export function hasAbility(id: Id): boolean {
  if (isRosterUnit(id)) return true;
  if (Object.hasOwn(MONSTERS, id)) return MONSTERS[id as MonsterId].ability !== undefined;
  return false;
}

export function modelStar(id: Id, star: Star): Star {
  return isRosterUnit(id) ? star : 1;
}
