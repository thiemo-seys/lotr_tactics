import { errorInfo, type Logger } from '../log.js';
import type { PlayedGame } from '../played-game.js';
import type { PageCount } from '../stats/page-counts.js';
import { unitStageTotals } from '../fought.js';
import { stageNumbers } from '../stats/play.js';
import { forgetExpired } from './accounts.js';
import { migrate } from './migrations.js';
import { lockRatings, rateAgainIfChanged, rateNewGame } from './ratings.js';
import { willNeverWork, type Database, type Sql } from './sql.js';
import { tokenHash } from './tokens.js';

interface Waiting {
  readonly what: string;
  readonly write: (sql: Sql) => Promise<void>;
}

export interface StorageOptions {
  readonly database: Database;
  readonly version: string;
  readonly log: Logger;
  readonly now?: () => Date;
  readonly retryMs?: number;
  readonly countMs?: number;
}

const MAX_WAITING = 200;
const RETRY_MS = 10_000;
const COUNT_MS = 30_000;
const CLOSE_MS = 5000;
const FORGET_MS = 3_600_000;

export class Storage {
  private readonly waiting: Waiting[] = [];
  private readonly counts = new Map<string, { readonly day: string; readonly version: string; readonly kind: string; readonly name: string; count: number }>();
  private readonly now: () => Date;
  private readonly countTimer: ReturnType<typeof setInterval>;
  private readonly forgetTimer: ReturnType<typeof setInterval>;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private working: Promise<void> | null = null;
  private migrated = false;
  private failing = false;
  private closed = false;

  constructor(private readonly options: StorageOptions) {
    this.now = options.now ?? (() => new Date());
    this.countTimer = setInterval(() => this.writeCounts(), options.countMs ?? COUNT_MS);
    this.countTimer.unref();
    this.forgetTimer = setInterval(() => this.forget(), FORGET_MS);
    this.forgetTimer.unref();
    this.work();
  }

  get ready(): boolean {
    return this.migrated && !this.failing;
  }

  get sql(): Database {
    return this.options.database;
  }

  save(game: PlayedGame): void {
    const startedAt = new Date(this.now().getTime() - game.seconds * 1000);
    this.add({ what: `game ${game.id}`, write: (sql) => insertGame(sql, game, startedAt) });
  }

  count(version: string, counts: readonly PageCount<string>[]): void {
    const day = this.now().toISOString().slice(0, 10);
    for (const { kind, name, count } of counts) {
      const key = [day, version, kind, name].join('\n');
      const known = this.counts.get(key);
      if (known === undefined) this.counts.set(key, { day, version, kind, name, count });
      else known.count += count;
    }
  }

  async settled(): Promise<void> {
    this.writeCounts();
    while (this.working !== null) await this.working;
  }

  async close(): Promise<void> {
    clearInterval(this.countTimer);
    clearInterval(this.forgetTimer);
    if (this.retryTimer !== null) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    if (this.waiting.length > 0) this.work();
    let timer: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([this.settled(), new Promise<void>((done) => (timer = setTimeout(done, CLOSE_MS)))]);
    clearTimeout(timer);
    this.closed = true;
    if (this.waiting.length > 0) this.options.log({ level: 'error', event: 'storage-lost', waiting: this.waiting.length });
    await Promise.race([this.options.database.close().catch(() => {}), new Promise<void>((done) => setTimeout(done, CLOSE_MS).unref())]);
  }

  private forget(): void {
    this.add({ what: 'expired sessions and claims', write: (sql) => forgetExpired(sql, this.now()) });
  }

  private writeCounts(): void {
    if (this.counts.size === 0) return;
    const rows = [...this.counts.values()];
    this.counts.clear();
    this.add({ what: 'page counts', write: (sql) => addCounts(sql, rows) });
  }

  private add(job: Waiting): void {
    if (this.closed) return;
    this.waiting.push(job);
    if (this.waiting.length > MAX_WAITING) {
      const dropped = this.waiting.splice(this.working === null ? 0 : 1, 1)[0]!;
      this.options.log({ level: 'error', event: 'storage-full', dropped: dropped.what });
    }
    if (this.retryTimer === null) this.work();
  }

  private work(): void {
    if (this.working !== null || this.closed) return;
    this.working = this.drain().finally(() => (this.working = null));
  }

  private async drain(): Promise<void> {
    try {
      if (!this.migrated) {
        await migrate(this.options.database);
        await this.options.database.query('delete from game_records using games where games.id = game_records.game_id and games.version <> $1', [this.options.version]);
        await forgetExpired(this.options.database, this.now());
        await this.options.database.transaction(rateAgainIfChanged);
        this.migrated = true;
        this.options.log({ level: 'info', event: 'storage-ready' });
      }
      while (this.waiting.length > 0) {
        const job = this.waiting[0]!;
        try {
          await this.options.database.transaction(job.write);
        } catch (error) {
          if (!willNeverWork(error)) throw error;
          this.options.log({ level: 'error', event: 'storage-refused', what: job.what, error: errorInfo(error) });
        }
        this.waiting.splice(this.waiting.indexOf(job), 1);
      }
      this.failing = false;
    } catch (error) {
      if (!this.failing) this.options.log({ level: 'error', event: 'storage-failed', waiting: this.waiting.length, error: errorInfo(error) });
      this.failing = true;
      if (this.closed) return;
      this.retryTimer = setTimeout(() => {
        this.retryTimer = null;
        this.work();
      }, this.options.retryMs ?? RETRY_MS);
      this.retryTimer.unref();
    }
  }
}

async function insertGame(sql: Sql, game: PlayedGame, startedAt: Date): Promise<void> {
  const { summary } = game;
  await lockRatings(sql);
  const added = await sql.query(
    `insert into games (id, started_at, version, build, kind, practice, ended, people, seconds, stage, round)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) on conflict do nothing returning id`,
    [game.id, startedAt, game.version, game.build, game.kind, game.practice, game.end, game.people, game.seconds, summary.stage, summary.round],
  );
  if (added.length === 0) return;
  for (const seat of summary.seats) {
    const owner = game.owners[seat.seat] ?? null;
    const account = owner !== null && 'account' in owner ? owner.account : null;
    const player = account === null ? null : await stillThere(sql, account);
    await sql.query(
      `insert into game_seats (game_id, seat, person, place, out_stage, out_round, left_stage, left_round, disconnects, rejoins,
         ready_rounds, level, board, traits, gifts, picks, stages, rounds_played, rounds, player_id, player_deleted, claim_hash, unit_totals)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23)`,
      [
        game.id,
        seat.seat,
        seat.person,
        seat.place,
        seat.out?.stage ?? null,
        seat.out?.round ?? null,
        seat.left?.stage ?? null,
        seat.left?.round ?? null,
        seat.disconnects,
        seat.rejoins,
        seat.rounds.filter((round) => round.ready).length,
        seat.level,
        JSON.stringify(seat.board),
        JSON.stringify(seat.traits),
        JSON.stringify(seat.gifts),
        JSON.stringify(seat.picks),
        JSON.stringify(stageNumbers(seat.rounds)),
        seat.rounds.length,
        JSON.stringify(seat.rounds),
        player,
        account !== null && player === null,
        owner !== null && 'token' in owner ? tokenHash(owner.token) : null,
        JSON.stringify(unitStageTotals(seat.rounds)),
      ],
    );
  }
  await sql.query('insert into game_records (game_id, record) values ($1, $2)', [game.id, JSON.stringify(game.record)]);
  await rateNewGame(sql, game.id);
}

async function stillThere(sql: Sql, player: string): Promise<string | null> {
  const [found] = await sql.query<{ id: string }>('select id from players where id = $1 for key share', [player]);
  return found?.id ?? null;
}

async function addCounts(sql: Sql, rows: readonly { day: string; version: string; kind: string; name: string; count: number }[]): Promise<void> {
  for (const { day, version, kind, name, count } of rows) {
    await sql.query(
      `insert into page_counts (day, version, kind, name, count) values ($1, $2, $3, $4, $5)
       on conflict (day, version, kind, name) do update set count = page_counts.count + excluded.count`,
      [day, version, kind, name, count],
    );
  }
}
