import type { GameRating, LeaderboardRow, NotRated } from '@lotr-tactics/server';

export const PROVISIONAL = 'Provisional';

const REASONS: Readonly<Record<NotRated, string>> = {
  practice: 'a practice game',
  bots: 'only bots against you',
  alone: 'nobody else was signed in',
  stopped: 'the server ended the game',
  'called-off': 'everyone left before anyone was out',
};

export function signed(change: number): string {
  return change < 0 ? `−${-change}` : change > 0 ? `+${change}` : '±0';
}

export function ratingWords(rated: GameRating): string {
  if ('notRated' in rated) return `Not rated: ${REASONS[rated.notRated]}`;
  return `Rating ${rated.rating} (${signed(rated.change)})${rated.provisional ? ` · ${PROVISIONAL}` : ''}`;
}

export function rowCells({ rank, rating, averagePlace, wins, games }: LeaderboardRow): readonly string[] {
  return [rank === null ? '–' : String(rank), String(rating), averagePlace.toFixed(1), String(wins), String(games)];
}
