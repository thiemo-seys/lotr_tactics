import { perspective, toOffset, type Action, type Place, type SpawnEvent, type Team } from '@lotr-tactics/sim';

export type TrayItem = number | 'ring' | 'tongs';

export function trayContents(player: { readonly items: readonly unknown[] }, holdsRing: boolean): Exclude<TrayItem, 'tongs'>[] {
  return [...(holdsRing ? (['ring'] as const) : []), ...player.items.map((_, index) => index)];
}

export function trayAction(item: TrayItem, to: Place): Action {
  if (item === 'ring') return { type: 'ring', to };
  if (item === 'tongs') return { type: 'removeItems', from: to };
  return { type: 'equip', item, to };
}

export function combinesWith(item: TrayItem, other: number | null): number | null {
  if (typeof item !== 'number' || other === null || other === item) return null;
  return other;
}

export function tongsCount(count: number): string | null {
  return count > 1 ? String(count) : null;
}

export function fighterPlace(spawn: SpawnEvent | undefined, team: Team): Place | null {
  if (spawn === undefined || spawn.team !== team || spawn.summon || spawn.tick !== 0) return null;
  return toOffset(perspective(team, spawn.hex));
}

export interface UnderPointer {
  readonly own: Place | null;
  readonly fighter: Place | null;
  readonly ground: Place | null;
}

export function trayTarget(under: UnderPointer, occupied: (place: Place) => boolean): Place | null {
  const place = under.own ?? under.fighter ?? under.ground;
  return place !== null && occupied(place) ? place : null;
}

export function canPickUp(place: Place, planning: boolean): boolean {
  return planning || 'bench' in place;
}
