import type { ActiveTrait, BoardUnit, PastGame, PastGameLine, PastSeat } from '@lotr-tactics/server';
import { TRAITS, type OwnedUnit } from '@lotr-tactics/sim';
import { strongestFirst, traitMetal, type EndPlayer, type EndTrait } from './end.js';
import { ordinal } from './standings.js';
import { newsDate } from './news.js';
import { isTrait, traitName } from './past-content.js';

export const BOTS_ONLY = 'Bots only';
export const STILL_IN = 'Still in';

export function pastUnits(board: readonly BoardUnit[]): OwnedUnit[] {
  return strongestFirst(board.map((unit, id) => ({ id, ...unit })));
}

export function pastTraits(traits: readonly ActiveTrait[]): EndTrait[] {
  const shown = traits.map(({ trait, count, level }) => {
    const levels = isTrait(trait) ? Math.max(TRAITS[trait].breakpoints.length, level + 1) : level + 1;
    return { trait, count, level, levels, metal: isTrait(trait) ? traitMetal(level, levels) : ('bronze' as const) };
  });
  const reach = (t: EndTrait) => (t.level + 1) / t.levels;
  return shown.sort((a, b) => reach(b) - reach(a) || b.count - a.count || traitName(a.trait).localeCompare(traitName(b.trait)));
}

export function pastPlayer({ seat, place, level, board, traits }: PastSeat): EndPlayer {
  return { seat, placement: place, hp: 0, level, units: pastUnits(board), traits: pastTraits(traits) };
}

export function outcomeLabel({ place, left }: Pick<PastGameLine, 'place' | 'left'>): string {
  if (left !== null) return `Left in ${left.stage}-${left.round}`;
  return place === null ? STILL_IN : ordinal(place);
}

export function gameLength(seconds: number): string {
  return `${Math.max(1, Math.round(seconds / 60))} min`;
}

export function playedOn(startedAt: string): string {
  const at = new Date(startedAt);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${newsDate(`${at.getFullYear()}-${at.getMonth() + 1}-${at.getDate()}`)}, ${two(at.getHours())}:${two(at.getMinutes())}`;
}

export function pastGameWords({ startedAt, seconds, botsOnly }: Pick<PastGame, 'startedAt' | 'seconds' | 'botsOnly'>): string {
  return [playedOn(startedAt), gameLength(seconds), ...(botsOnly ? [BOTS_ONLY] : [])].join(' · ');
}
