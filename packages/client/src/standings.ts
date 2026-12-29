import type { MatchView } from '@lotr-tactics/server';
import type { Outcome, Team } from '@lotr-tactics/sim';

export function outcomeText(outcome: Outcome, team: Team): 'Victory' | 'Defeat' | 'Draw' {
  return outcome === 'draw' ? 'Draw' : outcome === team ? 'Victory' : 'Defeat';
}

export function standings<P extends { readonly placement: number | null; readonly hp: number }>(players: readonly P[]): P[] {
  return [...players].sort((a, b) => (a.placement ?? 0) - (b.placement ?? 0) || b.hp - a.hp);
}

export function ordinal(n: number): string {
  return `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`;
}

export function newRound(previous: MatchView | null, next: MatchView): boolean {
  return previous !== null && (previous.stage !== next.stage || previous.round !== next.round);
}
