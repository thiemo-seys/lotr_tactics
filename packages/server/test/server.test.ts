import { mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { SERVER } from '../src/config.js';
import type { ClientMessage, ServerMessage } from '../src/protocol.js';
import type { GameReport } from '../src/report.js';
import { CONTENT_TYPES, jsonLines, startServer, type RunningServer } from '../src/server.js';

let server: RunningServer;
/** What the server logged, one JSON line each. */
const lines: string[] = [];
const logged = () => lines.map((line) => JSON.parse(line) as Record<string, unknown>);

beforeAll(async () => {
  const dir = mkdtempSync(join(tmpdir(), 'lotr-client-'));
  writeFileSync(join(dir, 'index.html'), '<p>The fight viewer</p>');
  writeFileSync(join(dir, 'play.js'), 'export {};');
  mkdirSync(join(dir, 'models'));
  writeFileSync(join(dir, 'models', 'frodo.glb'), 'glTF');
  server = await startServer({ port: 0, clientDir: dir, log: jsonLines((line) => lines.push(line)), version: '9.9.9' });
});

afterAll(() => server.close());

const base = () => `http://127.0.0.1:${server.port}`;

/** A WebSocket client that waits for messages by type. */
async function connect() {
  const ws = new WebSocket(`ws://127.0.0.1:${server.port}/ws`);
  const inbox: ServerMessage[] = [];
  const waiting: (() => void)[] = [];
  ws.on('message', (data) => {
    inbox.push(JSON.parse(String(data)) as ServerMessage);
    for (const wake of waiting.splice(0)) wake();
  });
  await new Promise((done) => ws.once('open', done));
  let read = 0;
  return {
    send: (message: ClientMessage) => ws.send(JSON.stringify(message)),
    /** The next message of a type, after the last one returned, that passes a test. */
    async next<T extends ServerMessage['type']>(
      type: T,
      test: (message: Extract<ServerMessage, { type: T }>) => boolean = () => true,
    ): Promise<Extract<ServerMessage, { type: T }>> {
      for (;;) {
        const i = inbox.findIndex((m, index) => index >= read && m.type === type && test(m as Extract<ServerMessage, { type: T }>));
        if (i >= 0) {
          read = i + 1;
          return inbox[i] as Extract<ServerMessage, { type: T }>;
        }
        await new Promise<void>((wake) => waiting.push(wake));
      }
    },
    close: () => ws.close(),
  };
}

describe('the Node server', () => {
  it('serves the client build and nothing outside it', async () => {
    const page = await fetch(`${base()}/`);
    expect(page.status).toBe(200);
    expect(page.headers.get('content-type')).toContain('text/html');
    expect(await page.text()).toContain('fight viewer');
    expect((await fetch(`${base()}/play.js`)).headers.get('content-type')).toContain('text/javascript');
    const model = await fetch(`${base()}/models/frodo.glb`);
    expect(model.headers.get('content-type')).toBe('model/gltf-binary');
    expect(model.headers.get('x-content-type-options')).toBe('nosniff');
    expect((await fetch(`${base()}/missing.html`)).status).toBe(404);
    expect((await fetch(`${base()}/%2e%2e/%2e%2e/etc/passwd`)).status).toBe(404);
    expect((await fetch(`${base()}/..%2F..%2Fpackage.json`)).status).toBe(404);
  });

  it('has a content type for every kind of file in the public folder', () => {
    const publicDir = new URL('../../client/public/', import.meta.url);
    const kinds = new Set(readdirSync(publicDir, { recursive: true, encoding: 'utf8' }).map((file) => extname(file)).filter((kind) => kind !== ''));
    expect([...kinds].filter((kind) => !(kind in CONTENT_TYPES))).toEqual([]);
  });

  it('lets two people join one lobby, start, and see the same game', async () => {
    const frodo = await connect();
    const sam = await connect();
    frodo.send({ type: 'create', name: 'Frodo' });
    const { code } = await frodo.next('joined');
    sam.send({ type: 'join', code, name: 'Sam' });
    expect((await sam.next('joined')).seat).toBe(1);
    frodo.send({ type: 'start' });
    const [a, b] = await Promise.all([frodo.next('state'), sam.next('state')]);
    expect(a.state.step.kind).toBe('planning');
    expect(a.state.players).toEqual(b.state.players);
    sam.close();
    const away = await frodo.next('lobby', (m) => !m.lobby.seats[1]!.connected);
    expect(away.lobby.seats[1]).toEqual({ kind: 'person', name: 'Sam', connected: false });
    frodo.close();
  });

  it('logs connections opening and closing, one line of JSON each, without addresses', async () => {
    const before = lines.length;
    const pippin = await connect();
    pippin.send({ type: 'create', name: 'Pippin' });
    await pippin.next('joined');
    pippin.close();
    await until(() => logged().slice(before).some((e) => e.event === 'connection-closed'));
    const entries = logged().slice(before);
    expect(entries.map((e) => e.event)).toEqual(expect.arrayContaining(['connection-opened', 'lobby-created', 'connection-closed']));
    expect(lines.slice(before).every((line) => line.endsWith('\n') && !line.slice(0, -1).includes('\n'))).toBe(true);
    expect(entries.every((e) => typeof e.time === 'string' && typeof e.level === 'string')).toBe(true);
    expect(lines.join('')).not.toContain('127.0.0.1');
  });
});

/** Waits for a test to pass, a moment at a time. */
async function until(test: () => boolean): Promise<void> {
  for (let i = 0; i < 100 && !test(); i++) await new Promise((done) => setTimeout(done, 10));
  expect(test()).toBe(true);
}

const report = (body: string | object) =>
  fetch(`${base()}/report`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: typeof body === 'string' ? body : JSON.stringify(body) });

describe('POST /report', () => {
  it("logs a page's report outside a game as it came", async () => {
    const sent = { format: 1, source: 'play', version: '9.9.9', lobby: null, error: { message: 'Boom' }, match: null };
    expect((await report(sent)).status).toBe(204);
    expect(logged().at(-1)).toMatchObject({ level: 'error', event: 'client-report', report: sent, server: null });
  });

  it("attaches the server's own report on the game to a page's report from a game, and sends the page nothing back", async () => {
    const frodo = await connect();
    frodo.send({ type: 'create', name: 'Frodo' });
    const { code } = await frodo.next('joined');
    frodo.send({ type: 'start' });
    await frodo.next('state');
    const response = await report({ source: 'game', lobby: code.toLowerCase(), seat: 0, error: { message: 'Boom' } });
    expect(response.status).toBe(204);
    expect(await response.text()).toBe('');
    const entry = logged().at(-1)!;
    const server = entry.server as GameReport;
    expect(server).toMatchObject({ source: 'server', lobby: code, version: '9.9.9', error: null });
    expect(server.match!.inputs[0]!.kind).toBe('start');
    frodo.close();
  });

  it('turns away anything but a JSON object, other methods, and reports that are too large', async () => {
    expect((await report('not json')).status).toBe(400);
    expect((await report('[1, 2]')).status).toBe(400);
    expect((await fetch(`${base()}/report`)).status).toBe(405);
    expect((await report({ padding: 'x'.repeat(SERVER.maxReportBytes) })).status).toBe(413);
    expect(logged().at(-1)).toMatchObject({ level: 'warn', event: 'report-refused', reason: 'too large' });
  });

  // Last, as it uses up the window's reports.
  it('takes only so many reports in a window', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < SERVER.reportsPerWindow + 2; i++) statuses.push((await report({ source: 'viewer' })).status);
    expect(statuses.at(-1)).toBe(429);
    expect(statuses.filter((s) => s === 204).length).toBeLessThanOrEqual(SERVER.reportsPerWindow);
  });
});
