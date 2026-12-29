import type { Database } from './sql.js';

const LOCK = 7_103_291;

export const MIGRATIONS: readonly (readonly string[])[] = [
  [
    `create table games (
      id uuid primary key,
      started_at timestamptz not null,
      version text not null,
      build text not null,
      kind text not null,
      practice boolean not null,
      ended text not null,
      people smallint not null,
      seconds integer not null,
      stage smallint not null,
      round smallint not null
    )`,
    `create index games_started_at on games (started_at)`,
    `create table game_seats (
      game_id uuid not null references games on delete cascade,
      seat smallint not null,
      person boolean not null,
      place smallint,
      out_stage smallint,
      out_round smallint,
      left_stage smallint,
      left_round smallint,
      disconnects integer not null,
      rejoins integer not null,
      ready_rounds smallint not null,
      level smallint not null,
      board jsonb not null,
      traits jsonb not null,
      gifts jsonb not null,
      picks jsonb not null,
      stages jsonb not null,
      rounds_played smallint not null,
      rounds jsonb not null,
      primary key (game_id, seat)
    )`,
    `create table game_records (
      game_id uuid primary key references games on delete cascade,
      record jsonb not null
    )`,
    `create table page_counts (
      day date not null,
      version text not null,
      kind text not null,
      name text not null,
      count bigint not null,
      primary key (day, version, kind, name)
    )`,
  ],
  [
    `create table players (
      id uuid primary key,
      name text not null,
      name_key text not null unique
    )`,
    `create table player_identities (
      provider text not null,
      provider_id text not null,
      player_id uuid not null references players on delete cascade,
      primary key (provider, provider_id)
    )`,
    `create table sessions (
      token_hash text primary key,
      player_id uuid not null references players on delete cascade,
      expires_at timestamptz not null
    )`,
    `alter table game_seats
      add column player_id uuid references players on delete set null,
      add column player_deleted boolean not null default false,
      add column claim_hash text`,
    'create unique index game_seats_by_player on game_seats (player_id, game_id)',
    'create unique index game_seats_by_claim on game_seats (claim_hash)',
  ],
  [
    'alter table games add column number bigint generated always as identity unique',
    `alter table game_seats
      add column entered_mu double precision,
      add column entered_sigma double precision,
      add column rated_mu double precision`,
    `create table player_ratings (
      player_id uuid primary key references players on delete cascade,
      mu double precision not null,
      sigma double precision not null,
      games integer not null,
      places integer not null,
      wins integer not null
    )`,
    `create table rating_book (
      single boolean primary key default true check (single),
      formula integer not null,
      bot_mu double precision not null,
      bot_sigma double precision not null
    )`,
  ],
  [
    'alter table players add column picture text',
    `update players set picture = (array[
      'frodo', 'sam', 'merry', 'pippin', 'bilbo', 'gandalf', 'aragorn', 'legolas', 'gimli', 'boromir', 'eowyn', 'arwen',
      'galadriel', 'elrond', 'faramir', 'theoden', 'eomer', 'treebeard', 'gollum', 'saruman', 'sauron', 'witch-king', 'ringwraith', 'gothmog'
    ])[1 + floor(random() * 24)::int]`,
    'alter table players alter column picture set not null',
  ],
  [`alter table game_seats add column unit_totals jsonb not null default '[]'`],
];

export async function migrate(database: Database, migrations = MIGRATIONS): Promise<void> {
  await database.transaction(async (sql) => {
    await sql.query('select pg_advisory_xact_lock($1)', [LOCK]);
    await sql.query('create table if not exists migrations (id integer primary key, ran_at timestamptz not null default now())');
    const [{ done }] = (await sql.query<{ done: number }>('select coalesce(max(id), 0)::int as done from migrations')) as [{ done: number }];
    if (done > migrations.length) throw new Error(`The database is at migration ${done}, newer than this server's ${migrations.length}.`);
    for (let id = done + 1; id <= migrations.length; id++) {
      for (const statement of migrations[id - 1]!) await sql.query(statement);
      await sql.query('insert into migrations (id) values ($1)', [id]);
    }
  });
}
