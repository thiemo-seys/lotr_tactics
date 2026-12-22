import { afterEach, describe, expect, it, vi } from 'vitest';
import { PICTURES } from '../src/account.js';
import type { LogEntry } from '../src/log.js';
import { migrate, MIGRATIONS } from '../src/node/migrations.js';
import { willNeverWork, type Database } from '../src/node/sql.js';
import { queryHealth, queryPlay, queryUse, queryVersions } from '../src/node/stats-queries.js';
import { Storage } from '../src/node/storage.js';
import type { PlayedGame } from '../src/played-game.js';
import { playStats, playedSeat } from '../src/stats/index.js';
import { testDatabase, unusedDatabase } from './database.js';
import { testMatch } from './helpers.js';

const NOW = new Date('2026-12-24T23:30:00Z');
const open: Storage[] = [];

function storage(database: Database, version = '1.0.0') {
  const log: LogEntry[] = [];
  const made = new Storage({ database, version, log: (entry) => log.push(entry), now: () => NOW, retryMs: 20 });
  open.push(made);
  return { storage: made, log };
}

afterEach(async () => {
  for (const each of open.splice(0)) await each.close();
});

let ids = 0;

const PLAYED = (() => {
  const t = testMatch(3, [0, 1]);
  t.match.leave(1);
  t.match.setConnected(0, false);
  t.match.setConnected(0, true);
  while (!t.match.isOver()) {
    t.host.wait(200);
    t.match.update();
  }
  return { summary: t.match.summary(), record: t.match.record() };
})();

function playedGame(more: Partial<PlayedGame> = {}): PlayedGame {
  return {
    owners: [{ token: `seat-0-of-${++ids}` }, { token: `seat-1-of-${ids}` }],
    id: `00000000-0000-4000-8000-${String(ids).padStart(12, '0')}`,
    version: '1.0.0', build: 'b', kind: 'friends', practice: false, end: 'finished', people: 2, seconds: 1800,
    ...PLAYED, ...more,
  };
}

const EVERYTHING = { from: null, to: null, version: null, kind: null, zone: 'UTC' };

describe('storing games in Postgres (data-spec section 3)', () => {
  it('keeps a game through a restart, and its numbers are those of its summary', async () => {
    const database = await testDatabase();
    const game = playedGame();
    const first = storage(database);
    first.storage.save(game);
    first.storage.save(game);
    await first.storage.settled();
    const again = storage(database);
    await again.storage.settled();
    expect(again.storage.ready).toBe(true);
    const mine = game.summary.seats.map(playedSeat).filter((seat, i) => seat !== null && game.summary.seats[i]!.person).map((seat) => seat!);
    expect(await queryPlay(database, EVERYTHING)).toEqual(playStats(mine));
    expect(JSON.stringify(await database.query('select * from game_seats'))).not.toContain('seat-0-of');
    const [row] = await database.query<{ record: unknown }>('select record from game_records');
    expect(row!.record).toEqual(JSON.parse(JSON.stringify(game.record)));
  });

  it('leaves practice games out of every page, and first games out of how they play unless asked for', async () => {
    const database = await testDatabase();
    const { storage: s } = storage(database);
    s.save(playedGame({ practice: true }));
    s.save(playedGame({ kind: 'first' }));
    await s.settled();
    expect((await queryUse(database, EVERYTHING)).games).toBe(1);
    expect((await queryPlay(database, EVERYTHING)).seats).toBe(0);
    expect((await queryPlay(database, { ...EVERYTHING, kind: 'first' })).seats).toBe(1);
  });

  it("filters by day in the reader's time zone, by version and by kind", async () => {
    const database = await testDatabase();
    const { storage: s } = storage(database);
    s.save(playedGame());
    s.save(playedGame({ version: '0.9.0', kind: 'bots', seconds: 3600 * 24 }));
    s.count('1.0.0', [{ kind: 'bots', name: 'load:2', count: 2 }]);
    s.count('1.0.0', [{ kind: 'bots', name: 'load:2', count: 3 }]);
    await s.settled();
    const games = async (filter: object) => (await queryUse(database, { ...EVERYTHING, ...filter })).games;
    expect(await games({ from: '2026-12-24' })).toBe(1);
    expect(await games({ to: '2026-12-23' })).toBe(1);
    expect(await games({ from: '2026-12-25', zone: 'Europe/Amsterdam' })).toBe(1);
    expect(await games({ version: '0.9.0' })).toBe(1);
    expect(await games({ kind: 'friends' })).toBe(1);
    expect(await queryVersions(database)).toEqual(['1.0.0', '0.9.0']);
    const [row] = await queryHealth(database, { ...EVERYTHING, version: '1.0.0' });
    expect(row).toMatchObject({ version: '1.0.0', games: 1, disconnects: 1, loads: [0, 0, 2 + 3, 0, 0, 0, 0, 0, 0] });
  });

  it('forgets the full records of other versions as it starts, and keeps their games', async () => {
    const database = await testDatabase();
    const { storage: s } = storage(database);
    s.save(playedGame());
    s.save(playedGame({ version: '2.0.0' }));
    await s.settled();
    await storage(database, '2.0.0').storage.settled();
    const rows = await database.query<{ version: string }>('select version from game_records join games on id = game_id');
    expect(rows).toEqual([{ version: '2.0.0' }]);
    expect((await queryUse(database, EVERYTHING)).games).toBe(2);
  });

  it('holds games while the database is down, and stores them once it is back', async () => {
    const database = await testDatabase();
    database.down = true;
    const { storage: s, log } = storage(database);
    s.save(playedGame());
    await s.settled();
    expect(s.ready).toBe(false);
    expect(log.filter((entry) => entry.event === 'storage-failed')).toHaveLength(1);
    database.down = false;
    await vi.waitFor(() => expect(s.ready).toBe(true), { timeout: 5000 });
    expect((await queryUse(database, EVERYTHING)).games).toBe(1);
  });

  it('drops the oldest waiting game past its limit, and never throws at the game server', async () => {
    const { storage: s, log } = storage(unusedDatabase());
    const game = playedGame();
    for (let i = 0; i < 201; i++) s.save(game);
    await s.settled();
    expect(log.filter((entry) => entry.event === 'storage-full')).toHaveLength(1);
  });

  it('skips a game the database refuses, and goes on with the next', async () => {
    const database = await testDatabase();
    const { storage: s, log } = storage(database);
    s.save(playedGame({ id: 'not-a-uuid' }));
    s.save(playedGame());
    await s.settled();
    expect(log.map((entry) => entry.event)).toContain('storage-refused');
    expect((await queryUse(database, EVERYTHING)).games).toBe(1);
  });

  it('tells a refusal from a failure that passes by its code', () => {
    expect(['22P02', '23505', '42P01'].map((code) => willNeverWork({ code }))).toEqual([true, true, true]);
    expect(['57P01', '08006', '40001', '53300', 'ECONNREFUSED'].map((code) => willNeverWork({ code }))).toEqual([false, false, false, false, false]);
  });

  it('runs each migration once, in order, and refuses a database from a newer server', async () => {
    const database = await testDatabase();
    await migrate(database);
    await migrate(database, [...MIGRATIONS, ['create table later (id integer)']]);
    expect(await database.query('select id from migrations order by id')).toEqual([...MIGRATIONS.map((_, i) => ({ id: i + 1 })), { id: MIGRATIONS.length + 1 }]);
    await expect(migrate(database)).rejects.toThrow('newer than this server');
  });

  it('gives the accounts made before there were pictures one from the list each (accounts-spec section 3)', async () => {
    const database = await testDatabase();
    const before = MIGRATIONS.findIndex((statements) => statements.some((sql) => sql.includes('add column picture')));
    await migrate(database, MIGRATIONS.slice(0, before));
    await database.query("insert into players (id, name, name_key) select gen_random_uuid(), n::text, n::text from generate_series(1, 200) as n");
    await migrate(database);
    const given = (await database.query<{ picture: string }>('select distinct picture from players')).map(({ picture }) => picture);
    expect(given.length).toBeGreaterThan(1);
    for (const picture of given) expect(PICTURES).toContain(picture);
  });
});
