import { mkdtempSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { SERVER } from '../src/config.js';
import { SILENT } from '../src/log.js';
import { parseStatsQuery } from '../src/node/api.js';
import { parseStatsPassword, passwordGiven } from '../src/node/password.js';
import { Storage } from '../src/node/storage.js';
import { PROTOCOL_VERSION, type ClientMessage, type ServerMessage } from '../src/protocol.js';
import { startServer, type RunningServer } from '../src/server.js';
import type { HealthRow, StatsAnswer, UseStats } from '../src/stats/index.js';
import { testDatabase, unusedDatabase, type TestDatabase } from './database.js';

const PASSWORD = 'speak friend and enter';
const basic = (password: string) => ({ authorization: `Basic ${Buffer.from(`owner:${password}`).toString('base64')}` });

const clientDir = mkdtempSync(join(tmpdir(), 'lotr-stats-'));
writeFileSync(join(clientDir, 'stats.html'), '<p>The statistics</p>');
writeFileSync(join(clientDir, 'play.html'), '<p>The play page</p>');

interface Asked {
  readonly method?: string;
  readonly headers?: Record<string, string>;
  readonly body?: string;
}

function ask(server: RunningServer, path: string, { method = 'GET', headers = {}, body }: Asked = {}): Promise<{ status: number; headers: Record<string, string | string[] | undefined>; body: string }> {
  return new Promise((done, fail) => {
    const sent = request({ host: '127.0.0.1', port: server.port, path, method, headers }, (response) => {
      let text = '';
      response.on('data', (chunk: Buffer) => (text += String(chunk)));
      response.on('end', () => done({ status: response.statusCode ?? 0, headers: response.headers, body: text }));
    });
    sent.on('error', fail);
    sent.end(body);
  });
}

describe('a server with a database and a password (data-spec sections 4 and 5)', () => {
  let database: TestDatabase;
  let storage: Storage;
  let server: RunningServer;

  beforeAll(async () => {
    database = await testDatabase();
    storage = new Storage({ database, version: '1.0.0', log: SILENT, retryMs: 20 });
    server = await startServer({ port: 0, clientDir, version: '1.0.0', storage, statsPassword: PASSWORD });
    await storage.settled();
  });
  afterAll(() => server.close());

  const count = (body: string, headers: Record<string, string> = {}) => ask(server, '/api/counts', { method: 'POST', body, headers });
  const visit = JSON.stringify({ version: '1.0.0', counts: [{ kind: 'menu', name: 'visit', count: 1 }] });

  it.each(['/stats.html', '/stats%2Ehtml', '//stats.html', '/STATS.HTML', '/api/stats/play', '/api/stats/use', '/api/stats/health'])('refuses %s without the password', async (path) => {
    for (const headers of [{}, basic('guess'), { authorization: 'Bearer x' }]) {
      const { status, body } = await ask(server, path, { headers });
      expect([401, 404]).toContain(status);
      expect(body).not.toContain('statistics');
    }
  });

  it('asks a browser for the password, and opens the page and its data with it', async () => {
    const asked = await ask(server, '/stats.html');
    expect(asked.status).toBe(401);
    expect(asked.headers['www-authenticate']).toContain('Basic');
    expect((await ask(server, '/stats.html', { headers: basic(PASSWORD) })).body).toContain('The statistics');
    const answer = await ask(server, '/api/stats/play', { headers: basic(PASSWORD) });
    expect(answer.headers['cache-control']).toBe('no-store');
    expect(JSON.parse(answer.body)).toMatchObject({ versions: [], games: 0, stats: { seats: 0 } });
    expect((await ask(server, '/play.html')).body).toContain('The play page');
  });

  it('stores a game played over the wire when the server is told to keep it', async () => {
    const ws = new WebSocket(`ws://127.0.0.1:${server.port}/ws`);
    const say = (message: ClientMessage) => ws.send(JSON.stringify(message));
    const started = new Promise<void>((done) => ws.on('message', (data) => (JSON.parse(String(data)) as ServerMessage).type === 'state' && done()));
    await new Promise((done) => ws.once('open', done));
    say({ type: 'hello', protocol: PROTOCOL_VERSION });
    say({ type: 'create', name: 'Sam' });
    say({ type: 'start' });
    await started;
    say({ type: 'leave' });
    await expect.poll(async () => {
      await storage.settled();
      return (JSON.parse((await ask(server, '/api/stats/use', { headers: basic(PASSWORD) })).body) as StatsAnswer<UseStats>).stats.abandoned;
    }).toBe(1);
    ws.close();
  });

  it('adds up what pages count, and errors pages report', async () => {
    expect([(await count(visit)).status, (await count(visit)).status]).toEqual([204, 204]);
    await ask(server, '/report', { method: 'POST', body: JSON.stringify({ source: 'play', version: '0.9.0' }) });
    await storage.settled();
    const use = JSON.parse((await ask(server, '/api/stats/use', { headers: basic(PASSWORD) })).body) as StatsAnswer<UseStats>;
    expect(use.stats.visits).toBe(2);
    const health = JSON.parse((await ask(server, '/api/stats/health', { headers: basic(PASSWORD) })).body) as StatsAnswer<readonly HealthRow[]>;
    expect(health.stats.find((row) => row.version === '0.9.0')).toMatchObject({ pageErrors: 1 });
  });

  it('refuses counts from other sites, too large, malformed or by GET', async () => {
    expect((await count(visit, { origin: 'https://evil.example' })).status).toBe(403);
    expect((await count(visit + ' '.repeat(SERVER.maxCountBytes))).status).toBe(400);
    expect((await count('{}')).status).toBe(400);
    expect((await ask(server, '/api/counts')).status).toBe(405);
    expect((await ask(server, '/api/other')).status).toBe(404);
  });

  it('refuses a filter that is not one', async () => {
    expect((await ask(server, '/api/stats/use?from=yesterday', { headers: basic(PASSWORD) })).status).toBe(400);
    const parse = (text: string) => parseStatsQuery(new URLSearchParams(text));
    expect(parse('from=2026-12-01&kind=bots&zone=Europe/Amsterdam')).toEqual({ from: '2026-12-01', to: null, version: null, kind: 'bots', zone: 'Europe/Amsterdam' });
    for (const text of ['from=2026-02-31', 'kind=x', "zone=UTC'--", 'zone=Middle/Earth', 'version=;']) expect(parse(text)).toBeNull();
  });

  it('answers 503 while the database is down, and goes on serving the game', async () => {
    database.down = true;
    expect((await ask(server, '/api/stats/play', { headers: basic(PASSWORD) })).status).toBe(503);
    expect((await ask(server, '/play.html')).status).toBe(200);
    database.down = false;
  });
});

describe('a server without a database, a password or both (data-spec section 1)', () => {
  it('says it collects nothing, takes no counts and has no statistics', async () => {
    const server = await startServer({ port: 0, clientDir, statsPassword: PASSWORD });
    expect(JSON.parse((await ask(server, '/api/info')).body)).toEqual({ collects: false, signIn: false });
    expect((await ask(server, '/api/counts', { method: 'POST', body: '{}' })).status).toBe(404);
    for (const path of ['/stats.html', '/api/stats/play']) expect((await ask(server, path, { headers: basic(PASSWORD) })).status).toBe(404);
    await server.close();
  });

  it('collects without a password but shows nobody the statistics', async () => {
    const storage = new Storage({ database: unusedDatabase(), version: '1.0.0', log: SILENT });
    const server = await startServer({ port: 0, clientDir, storage });
    expect(JSON.parse((await ask(server, '/api/info')).body)).toEqual({ collects: true, signIn: false });
    expect((await ask(server, '/stats.html', { headers: basic('') })).status).toBe(404);
    await server.close();
  });

  it('takes a password of 12 characters or more, with colons and accents', () => {
    expect(parseStatsPassword(undefined)).toBeNull();
    expect(() => parseStatsPassword('mellon')).toThrow('12');
    expect(passwordGiven(basic('Lóthlórien: gold').authorization, 'Lóthlórien: gold')).toBe(true);
    expect(passwordGiven(basic('Lóthlórien: golD').authorization, 'Lóthlórien: gold')).toBe(false);
  });
});
