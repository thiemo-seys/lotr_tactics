import { LOBBY } from '../config.js';
import type { NotRated } from '../leaderboard.js';
import type { GameEnd } from '../played-game.js';
import { NEW_PLAYER, rate, type Skill } from './skill.js';

export const RATING_FORMULA = 1;

export interface RatedSeat {
  readonly seat: number;
  readonly person: boolean;
  readonly account: string | null;
  readonly deleted: boolean;
  readonly place: number | null;
  readonly leftEarly: boolean;
  readonly entered: Skill | null;
}

export interface RatedGame {
  readonly practice: boolean;
  readonly ended: GameEnd;
  readonly seats: readonly RatedSeat[];
}

export interface PlayerRating extends Skill {
  readonly games: number;
  readonly places: number;
  readonly wins: number;
}

export interface SeatRating {
  readonly seat: number;
  readonly entered: Skill;
  readonly after: Skill;
}

const LAST = LOBBY.seats;
const LEFT = LAST + 1;
const UNPLAYED: PlayerRating = { ...NEW_PLAYER, games: 0, places: 0, wins: 0 };

export function notRated({ practice, ended, seats }: RatedGame): NotRated | null {
  if (practice) return 'practice';
  const people = seats.filter((seat) => seat.person);
  if (people.length === 1) return 'bots';
  if (people.filter(hasAccount).length < 2) return 'alone';
  if (ended === 'error' || ended === 'stopped') return 'stopped';
  return people.some((seat) => seat.place !== null && !seat.leftEarly) ? null : 'called-off';
}

export class RatingBook {
  readonly players: Map<string, PlayerRating>;

  constructor(
    public bots: Skill = NEW_PLAYER,
    players: Iterable<readonly [string, PlayerRating]> = [],
  ) {
    this.players = new Map(players);
  }

  add(game: RatedGame): SeatRating[] {
    if (notRated(game) !== null) return [];
    const seats = [...game.seats].sort((a, b) => a.seat - b.seat);
    const entered = seats.map((seat) => this.entering(seat));
    const after = rate(entered, ranksOf(seats));
    const bots = after.filter((_, i) => !seats[i]!.person);
    if (bots.length > 0) this.bots = { mu: mean(bots.map(({ mu }) => mu)), sigma: mean(bots.map(({ sigma }) => sigma)) };
    return seats.flatMap((seat, i) => {
      if (!hasAccount(seat)) return [];
      if (seat.account !== null) this.credit(seat.account, seat, after[i]!);
      return [{ seat: seat.seat, entered: entered[i]!, after: after[i]! }];
    });
  }

  private entering({ person, account, entered }: RatedSeat): Skill {
    if (!person) return this.bots;
    const { mu, sigma } = (account === null ? entered : this.players.get(account)) ?? NEW_PLAYER;
    return { mu, sigma };
  }

  private credit(account: string, seat: RatedSeat, after: Skill): void {
    const { games, places, wins } = this.players.get(account) ?? UNPLAYED;
    const place = seat.leftEarly ? LAST : (seat.place ?? 1);
    this.players.set(account, { ...after, games: games + 1, places: places + place, wins: wins + (place === 1 ? 1 : 0) });
  }
}

function hasAccount({ account, deleted }: RatedSeat): boolean {
  return account !== null || deleted;
}

function ranksOf(seats: readonly RatedSeat[]): number[] {
  let stillIn = 0;
  return seats.map(({ place, leftEarly }) => (leftEarly ? LEFT : (place ?? ++stillIn)));
}

function mean(numbers: readonly number[]): number {
  return numbers.reduce((sum, n) => sum + n, 0) / numbers.length;
}
