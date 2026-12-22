import { randomInt, randomUUID } from 'node:crypto';
import { PICTURES, accountName, nameKey, nameRefusal, type Account } from '../account.js';
import type { PastGame, PastGames } from '../past-games.js';
import type { GameRating, Leaderboard } from '../leaderboard.js';
import type { Identity } from './discord.js';
import { UUID, queryPastGame, queryPastGames } from './past-games-queries.js';
import { lockRatings, queryGameRating, queryLeaderboard, rateEveryGame } from './ratings.js';
import type { Sql } from './sql.js';
import type { Storage } from './storage.js';
import { newToken, tokenHash } from './tokens.js';

export const SESSION_DAYS = 90;
export const CLAIM_HOURS = 24;
const CHOOSING_MS = 15 * 60_000;
const MOST_CHOOSING = 1000;
export const NAME_TAKEN = 'Someone already has that name.';

interface Choosing {
  readonly identity: Identity;
  readonly until: number;
}

export type Named = { readonly account: Account } | { readonly refused: string };

export class Accounts {
  private readonly choosing = new Map<string, Choosing>();

  constructor(
    private readonly storage: Storage,
    private readonly now: () => Date = () => new Date(),
  ) {}

  get ready(): boolean {
    return this.storage.ready;
  }

  async bySession(token: string): Promise<Account | null> {
    const [account] = await this.storage.sql.query<Account>(
      'select players.id, players.name, players.picture from sessions join players on players.id = sessions.player_id where token_hash = $1 and expires_at > $2',
      [tokenHash(token), this.now()],
    );
    return account ?? null;
  }

  async extend(token: string): Promise<void> {
    await this.storage.sql.query('update sessions set expires_at = $2 where token_hash = $1', [tokenHash(token), this.sessionEnd()]);
  }

  async signIn(identity: Identity): Promise<string | null> {
    const [known] = await this.storage.sql.query<{ player_id: string }>('select player_id from player_identities where provider = $1 and provider_id = $2', [identity.provider, identity.id]);
    return known === undefined ? null : this.startSession(this.storage.sql, known.player_id);
  }

  chooseName(identity: Identity): string {
    const now = this.now().getTime();
    for (const [token, { until }] of this.choosing) if (until <= now || this.choosing.size >= MOST_CHOOSING) this.choosing.delete(token);
    const token = newToken();
    this.choosing.set(token, { identity, until: now + CHOOSING_MS });
    return token;
  }

  suggestedName(token: string): string | null {
    const identity = this.unnamed(token);
    if (identity === null) return null;
    const name = accountName(identity.name);
    return nameRefusal(name) === null ? name : '';
  }

  stopChoosing(token: string): void {
    this.choosing.delete(token);
  }

  async create(token: string, text: string): Promise<(Named & { readonly session?: string }) | null> {
    const identity = this.unnamed(token);
    if (identity === null) return null;
    const name = accountName(text);
    const refused = nameRefusal(name);
    if (refused !== null) return { refused };
    const account = { id: randomUUID(), name, picture: PICTURES[randomInt(PICTURES.length)]! };
    try {
      const session = await this.storage.sql.transaction(async (sql) => {
        await sql.query('insert into players (id, name, name_key, picture) values ($1, $2, $3, $4)', [account.id, name, nameKey(name), account.picture]);
        await sql.query('insert into player_identities (provider, provider_id, player_id) values ($1, $2, $3)', [identity.provider, identity.id, account.id]);
        return this.startSession(sql, account.id);
      });
      this.choosing.delete(token);
      return { account, session };
    } catch (error) {
      if (isTaken(error)) return { refused: NAME_TAKEN };
      throw error;
    }
  }

  async rename(account: Account, text: string): Promise<Named> {
    const name = accountName(text);
    const refused = nameRefusal(name);
    if (refused !== null) return { refused };
    try {
      await this.storage.sql.query('update players set name = $2, name_key = $3 where id = $1', [account.id, name, nameKey(name)]);
      return { account: { ...account, name } };
    } catch (error) {
      if (isTaken(error)) return { refused: NAME_TAKEN };
      throw error;
    }
  }

  async setPicture(account: Account, picture: string): Promise<boolean> {
    if (!PICTURES.some((id) => id === picture)) return false;
    await this.storage.sql.query('update players set picture = $2 where id = $1', [account.id, picture]);
    return true;
  }

  async signOut(token: string): Promise<void> {
    await this.storage.sql.query('delete from sessions where token_hash = $1', [tokenHash(token)]);
  }

  async delete(account: Account): Promise<void> {
    await this.storage.sql.transaction(async (sql) => {
      await lockRatings(sql);
      await sql.query('update game_seats set player_id = null, player_deleted = true where player_id = $1', [account.id]);
      await sql.query('delete from players where id = $1', [account.id]);
    });
  }

  pastGames(account: Account, after: string | null): Promise<PastGames> {
    return queryPastGames(this.storage.sql, account.id, after);
  }

  pastGame(account: Account, id: string): Promise<PastGame | null> {
    return queryPastGame(this.storage.sql, account.id, id);
  }

  async claim(account: Account, seatToken: string): Promise<boolean> {
    await this.storage.settled();
    return this.storage.sql.transaction(async (sql) => {
      await lockRatings(sql);
      const claimed = await sql.query(
        `update game_seats set player_id = $1, claim_hash = null from games
         where games.id = game_seats.game_id and claim_hash = $2 and games.started_at + make_interval(secs => games.seconds) > $3
           and not exists (select 1 from game_seats other where other.game_id = game_seats.game_id and other.player_id = $1)
         returning game_seats.game_id`,
        [account.id, tokenHash(seatToken), claimableSince(this.now())],
      );
      if (claimed.length > 0) await rateEveryGame(sql);
      return claimed.length > 0;
    });
  }

  leaderboard(account: Account | null): Promise<Leaderboard> {
    return queryLeaderboard(this.storage.sql, account?.id ?? null);
  }

  gameRating(account: Account, id: string): Promise<GameRating | null> {
    return UUID.test(id) ? queryGameRating(this.storage.sql, account.id, id) : Promise.resolve(null);
  }

  private unnamed(token: string): Identity | null {
    const found = this.choosing.get(token);
    return found === undefined || found.until <= this.now().getTime() ? null : found.identity;
  }

  private async startSession(sql: Sql, player: string): Promise<string> {
    const token = newToken();
    await sql.query('insert into sessions (token_hash, player_id, expires_at) values ($1, $2, $3)', [tokenHash(token), player, this.sessionEnd()]);
    return token;
  }

  private sessionEnd(): Date {
    return new Date(this.now().getTime() + SESSION_DAYS * 86_400_000);
  }
}

export function claimableSince(now: Date): Date {
  return new Date(now.getTime() - CLAIM_HOURS * 3_600_000);
}

export async function forgetExpired(sql: Sql, now: Date): Promise<void> {
  await sql.query('delete from sessions where expires_at <= $1', [now]);
  await sql.query(
    `update game_seats set claim_hash = null from games
     where games.id = game_seats.game_id and claim_hash is not null and games.started_at + make_interval(secs => games.seconds) <= $1`,
    [claimableSince(now)],
  );
}

function isTaken(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: unknown }).code === '23505';
}
