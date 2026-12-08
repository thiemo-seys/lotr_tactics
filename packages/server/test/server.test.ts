import { mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { WebSocket } from 'ws';
import { SERVER } from '../src/config.js';
import { Lobbies } from '../src/lobbies.js';
import type { LogEntry } from '../src/log.js';
import { DEV_BUILD, PROTOCOL_VERSION, type ClientMessage, type ServerMessage } from '../src/protocol.js';
import type { GameReport } from '../src/report.js';
import { CONTENT_TYPES, ReportLimit, buildOf, jsonLines, requestPath, startServer, type RunningServer } from '../src/server.js';

let server: RunningServer;
/** What the server logged, one JSON line each. */
const lines: string[] = [];
const logged = () => lines.map((line) => JSON.parse(line) as Record<string, unknown>);

beforeAll(async () => {
  const dir = mkdtempSync(join(tmpdir(), 'lotr-client-'));
  writeFileSync(join(dir, 'index.html'), '<p>The fight viewer</p>');
  writeFileSync(join(dir, 'play.js'), 'export {};');
  writeFileSync(join(dir, 'build.json'), JSON.stringify({ build: '0.1.0-test' }));
  mkdirSync(join(dir, 'models'));
  writeFileSync(join(dir, 'models', 'frodo.glb'), 'glTF');
  mkdirSync(join(dir, 'portraits'));
  writeFileSync(join(dir, 'portraits', 'frodo.webp'), 'RIFF');
  mkdirSync(join(dir, 'assets'));
  writeFileSync(join(dir, 'assets', 'play-Ab12Cd34.js'), 'export {};');
  server = await startServer({ port: 0, clientDir: dir, allowedOrigins: ['https://tactics.example.com'], log: jsonLines((line) => lines.push(line)), version: '9.9.9' });
});

afterAll(() => server.close());

const base = () => `http://127.0.0.1:${server.port}`;

/** A GET (or HEAD) as it comes over the wire, with no decompressing, unlike `fetch`. */
function get(path: string, headers: Record<string, string> = {}, method = 'GET'): Promise<{ status: number; headers: Record<string, string | string[] | undefined>; body: Buffer }> {
  return new Promise((done, fail) => {
    request({ host: '127.0.0.1', port: server.port, path, method, headers }, (response) => {
      const chunks: Buffer[] = [];
      response.on('data', (chunk: Buffer) => chunks.push(chunk));
      response.on('end', () => done({ status: response.statusCode ?? 0, headers: response.headers, body: Buffer.concat(chunks) }));
    })
      .on('error', fail)
      .end();
  });
}

/** The HTTP status an upgrade on /ws gets with an Origin header, or 101 if the socket opens. */
function upgradeStatus(origin: string): Promise<number> {
  const ws = new WebSocket(`ws://127.0.0.1:${server.port}/ws`, { origin });
  return new Promise((done) => {
    ws.once('open', () => {
      ws.close();
      done(101);
    });
    ws.once('unexpected-response', (request, response) => {
      done(response.statusCode ?? 0);
      request.destroy();
    });
  });
}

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
  ws.send(JSON.stringify({ type: 'hello', protocol: PROTOCOL_VERSION } satisfies ClientMessage));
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

  it('lets browsers keep a file whose URL changes with it for good, and revalidate the rest', async () => {
    const forGood = 'public, max-age=31536000, immutable';
    expect((await get('/models/frodo.glb?v=Xy12_-ab')).headers['cache-control']).toBe(forGood);
    expect((await get('/assets/play-Ab12Cd34.js')).headers['cache-control']).toBe(forGood);
    for (const path of ['/', '/play.js', '/build.json', '/models/frodo.glb']) {
      const { headers } = await get(path);
      expect(headers['cache-control']).toBe('no-cache');
      expect(headers.etag).toMatch(/^"[^"]+"$/);
      expect(Date.parse(headers['last-modified'] as string)).not.toBeNaN();
    }
  });

  it("answers 304 with no body when the browser's copy is the file as it is", async () => {
    const { headers } = await get('/models/frodo.glb');
    const etag = headers.etag as string;
    const unchanged = await get('/models/frodo.glb', { 'if-none-match': `W/"other", ${etag}` });
    expect(unchanged.status).toBe(304);
    expect(unchanged.body.length).toBe(0);
    expect(unchanged.headers.etag).toBe(etag);
    expect((await get('/models/frodo.glb', { 'if-none-match': '"other"' })).status).toBe(200);
    expect((await get('/models/frodo.glb', { 'if-modified-since': headers['last-modified'] as string })).status).toBe(304);
    expect((await get('/models/frodo.glb', { 'if-modified-since': new Date(0).toUTCString() })).status).toBe(200);
    // If-None-Match decides when both come.
    expect((await get('/models/frodo.glb', { 'if-none-match': '"other"', 'if-modified-since': headers['last-modified'] as string })).status).toBe(200);
  });

  it('gzips text and models for a browser that takes gzip, and nothing else', async () => {
    const zipped = await get('/models/frodo.glb', { 'accept-encoding': 'br, gzip;q=0.8' });
    expect(zipped.headers['content-encoding']).toBe('gzip');
    expect(zipped.headers.vary).toBe('Accept-Encoding');
    expect(gunzipSync(zipped.body).toString()).toBe('glTF');
    expect(Number(zipped.headers['content-length'])).toBe(zipped.body.length);
    const plain = await get('/models/frodo.glb', { 'accept-encoding': 'gzip;q=0' });
    expect(plain.headers['content-encoding']).toBeUndefined();
    expect(plain.body.toString()).toBe('glTF');
    expect(plain.headers.etag).not.toBe(zipped.headers.etag);
    expect((await get('/models/frodo.glb', { 'accept-encoding': 'gzip', 'if-none-match': zipped.headers.etag as string })).status).toBe(304);
    const head = await get('/models/frodo.glb', { 'accept-encoding': 'gzip' }, 'HEAD');
    expect(head.headers['content-encoding']).toBe('gzip');
    expect(head.body.length).toBe(0);
    expect(gunzipSync((await get('/play.js', { 'accept-encoding': 'gzip' })).body).toString()).toBe('export {};');
    const portrait = await get('/portraits/frodo.webp', { 'accept-encoding': 'gzip' });
    expect(portrait.headers['content-encoding']).toBeUndefined();
    expect(portrait.headers.vary).toBeUndefined();
  });

  it('drops a WebSocket upgrade whose target is not a URL path, and keeps running', async () => {
    // Node's parser lets `//[` through, but `URL` throws on it: unguarded, it took the server down.
    expect(() => new URL('//[', 'http://host')).toThrow();
    expect(requestPath('//[')).toBeNull();
    expect(requestPath('/ws?x=1')).toBe('/ws');
    const outcome = await new Promise<string>((done) => {
      const upgrade = request({ host: '127.0.0.1', port: server.port, path: '//[', headers: { Connection: 'Upgrade', Upgrade: 'websocket' } });
      upgrade.on('upgrade', () => done('upgraded'));
      upgrade.on('response', (response) => done(`status ${response.statusCode}`));
      upgrade.on('error', () => done('dropped'));
      upgrade.end();
    });
    expect(outcome).toBe('dropped');
    expect((await fetch(`${base()}/`)).status).toBe(200);
    const ws = await connect();
    ws.close();
  });

  it("answers a request whose target isn't a URL path, and keeps running", async () => {
    // Node's parser lets `//[` through, but `new URL` throws on it.
    expect(() => new URL('//[', 'http://host')).toThrow();
    expect(requestPath('//[')).toBeNull();
    expect(requestPath('/report?x=1')).toBe('/report');
    const raw = (method: string, path: string) =>
      new Promise<number>((done, fail) => {
        const sent = request({ host: '127.0.0.1', port: server.port, method, path }, (response) => {
          response.resume();
          done(response.statusCode!);
        });
        sent.on('error', fail);
        sent.end();
      });
    expect(await raw('GET', '//[')).toBe(404);
    expect(await raw('POST', '//[')).toBe(405);
    // An upgrade to it is dropped, as for any path but /ws.
    await expect(
      new Promise((done, fail) => {
        const ws = new WebSocket(`ws://127.0.0.1:${server.port}//[`);
        ws.on('open', () => fail(new Error('opened')));
        ws.on('error', done);
      }),
    ).resolves.toBeDefined();
    expect((await fetch(`${base()}/`)).status).toBe(200);
  });

  it('has a content type for every kind of file in the public folder', () => {
    const publicDir = new URL('../../client/public/', import.meta.url);
    const kinds = new Set(readdirSync(publicDir, { recursive: true, encoding: 'utf8' }).map((file) => extname(file)).filter((kind) => kind !== ''));
    expect([...kinds].filter((kind) => !(kind in CONTENT_TYPES))).toEqual([]);
  });

  it('sends the security headers with every response', async () => {
    for (const response of [await fetch(`${base()}/`), await fetch(`${base()}/missing.html`), await fetch(`${base()}/`, { method: 'POST' })]) {
      const csp = response.headers.get('content-security-policy') ?? '';
      expect(csp).toContain("default-src 'self'");
      expect(csp).toContain("frame-ancestors 'none'");
      expect(csp).toContain(`connect-src 'self' ws://127.0.0.1:${server.port} wss://127.0.0.1:${server.port}`);
      expect(response.headers.get('x-content-type-options')).toBe('nosniff');
      expect(response.headers.get('referrer-policy')).toBe('no-referrer');
      expect(response.headers.get('permissions-policy')).toContain('camera=()');
      expect(response.headers.get('cross-origin-opener-policy')).toBe('same-origin');
    }
  });

  it('opens WebSockets from the page itself, the allowed origins and programs, and refuses other sites', async () => {
    const before = lines.length;
    expect(await upgradeStatus(base())).toBe(101);
    expect(await upgradeStatus('https://tactics.example.com')).toBe(101);
    expect(await upgradeStatus('https://evil.example')).toBe(403);
    expect(await upgradeStatus('null')).toBe(403);
    const refused = logged().slice(before).filter((entry) => entry.event === 'websocket-refused');
    expect(refused).toMatchObject([
      { level: 'warn', origin: 'https://evil.example' },
      { level: 'warn', origin: 'null' },
    ]);
    // The ws package sends no Origin unless asked to, like any program.
    const program = await connect();
    program.close();
  });

  it('lets two people join one lobby, start, and see the same game', async () => {
    const frodo = await connect();
    const sam = await connect();
    // The handshake names the build of the client the server serves.
    expect(await frodo.next('welcome')).toEqual({ type: 'welcome', protocol: PROTOCOL_VERSION, build: '0.1.0-test' });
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

describe('jsonLines', () => {
  it("writes an entry JSON can't hold as a log-failed line instead", () => {
    const written: string[] = [];
    const log = jsonLines((line) => written.push(line));
    const loop: Record<string, unknown> = {};
    loop.self = loop;
    log({ level: 'info', event: 'odd', loop });
    log({ level: 'info', event: 'fine' });
    expect(written).toHaveLength(2);
    expect(written.every((line) => line.endsWith('\n'))).toBe(true);
    const [failed, fine] = written.map((line) => JSON.parse(line) as Record<string, unknown>);
    expect(failed).toMatchObject({ level: 'error', event: 'log-failed', of: 'odd' });
    expect(typeof failed!.time).toBe('string');
    expect(String(failed!.error)).toMatch(/circular/i);
    expect(fine).toMatchObject({ level: 'info', event: 'fine' });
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
    // In the waiting room there is no game to report on, and that doesn't use up the lobby's record.
    expect((await report({ source: 'game', lobby: code, seat: 0, error: { message: 'Early' } })).status).toBe(204);
    expect(logged().at(-1)).toMatchObject({ event: 'client-report', report: { error: { message: 'Early' } }, server: null });
    frodo.send({ type: 'start' });
    await frodo.next('state');
    const response = await report({ source: 'game', lobby: code.toLowerCase(), seat: 0, error: { message: 'Boom' } });
    expect(response.status).toBe(204);
    expect(await response.text()).toBe('');
    const entry = logged().at(-1)!;
    const server = entry.server as GameReport;
    expect(server).toMatchObject({ source: 'server', lobby: code, version: '9.9.9', error: null });
    expect(server.match!.inputs[0]!.kind).toBe('start');
    // Another report on the same lobby in the window comes without the record.
    expect((await report({ source: 'game', lobby: code, seat: 0, error: { message: 'Boom again' } })).status).toBe(204);
    expect(logged().at(-1)).toMatchObject({ event: 'client-report', report: { error: { message: 'Boom again' } }, server: null });
    frodo.close();
  });

  it("still logs a page's report, and answers it, when the server's own report on its lobby throws", async () => {
    const frodo = await connect();
    frodo.send({ type: 'create', name: 'Frodo' });
    const { code } = await frodo.next('joined');
    frodo.send({ type: 'start' });
    await frodo.next('state');
    const spy = vi.spyOn(Lobbies.prototype, 'report').mockImplementation(() => {
      throw new Error('The report tripped.');
    });
    try {
      expect((await report({ source: 'game', lobby: code, seat: 0, error: { message: 'Broken' } })).status).toBe(204);
      expect(logged().at(-1)).toMatchObject({ level: 'error', event: 'client-report', report: { error: { message: 'Broken' } }, server: null });
    } finally {
      spy.mockRestore();
      frodo.close();
    }
  });

  it('turns away anything but a JSON object, other methods, and reports that are too large', async () => {
    expect((await report('not json')).status).toBe(400);
    expect((await report('[1, 2]')).status).toBe(400);
    expect((await fetch(`${base()}/report`)).status).toBe(405);
    expect((await report({ padding: 'x'.repeat(SERVER.maxReportBytes) })).status).toBe(413);
    expect(logged().at(-1)).toMatchObject({ level: 'warn', event: 'report-refused', reason: 'too large' });
  });

  it('turns away a body that grows too large as it comes, with no length given', async () => {
    const before = lines.length;
    const status = await new Promise<number | 'reset'>((done) => {
      const sent = request({ host: '127.0.0.1', port: server.port, method: 'POST', path: '/report', headers: { 'content-type': 'application/json' } }, (response) => {
        response.resume();
        done(response.statusCode ?? 0);
      });
      sent.on('error', () => done('reset'));
      // Chunked, so there is no Content-Length to check first.
      const chunk = 'x'.repeat(64 * 1024);
      for (let sentBytes = 0; sentBytes <= SERVER.maxReportBytes; sentBytes += chunk.length) sent.write(chunk);
      sent.end();
    });
    expect([413, 'reset']).toContain(status);
    await until(() => logged().slice(before).some((e) => e.event === 'report-refused'));
    expect(logged().slice(before)).toContainEqual(expect.objectContaining({ level: 'warn', event: 'report-refused', reason: 'too large' }));
  });

  it("logs how many reports a window turned away when it ends, even if none come after", () => {
    const entries: LogEntry[] = [];
    let time = 0;
    const timers: { at: number; run: () => void; cancelled: boolean }[] = [];
    const limit = new ReportLimit((entry) => entries.push(entry), {
      now: () => time,
      later: (ms, run) => {
        const timer = { at: time + ms, run, cancelled: false };
        timers.push(timer);
        return () => (timer.cancelled = true);
      },
    });
    /** Moves the clock on, running the timers that come due. */
    const wait = (seconds: number) => {
      time += seconds * 1000;
      for (const timer of timers.filter((t) => !t.cancelled && t.at <= time)) {
        timer.cancelled = true;
        timer.run();
      }
    };
    const window = SERVER.reportSeconds;
    for (let i = 0; i < SERVER.reportsPerWindow; i++) expect(limit.take()).toBe(true);
    wait(window / 2);
    for (let i = 0; i < 3; i++) expect(limit.take()).toBe(false);
    // One timer, for the end of the window, and nothing logged yet.
    expect(timers.filter((t) => !t.cancelled)).toHaveLength(1);
    expect(entries).toEqual([]);
    // The flood stops; the window's end logs it.
    wait(window / 2);
    expect(entries).toEqual([{ level: 'warn', event: 'reports-turned-away', count: 3, seconds: window }]);
    // A new window takes reports again, and a quiet one logs nothing.
    expect(limit.take()).toBe(true);
    wait(window * 2);
    expect(entries).toHaveLength(1);
    // A window that ends with a report before its timer runs is logged at that report, once.
    for (let i = 0; i < SERVER.reportsPerWindow; i++) limit.take();
    expect(limit.take()).toBe(false);
    time += window * 1000;
    expect(limit.take()).toBe(true);
    expect(entries.at(-1)).toEqual({ level: 'warn', event: 'reports-turned-away', count: 1, seconds: window });
    wait(1);
    expect(entries).toHaveLength(2);
  });

  it("lets the server's record on each lobby go with one report in a window", () => {
    let time = 0;
    const limit = new ReportLimit(() => {}, { now: () => time, later: () => () => {} });
    expect(limit.take()).toBe(true);
    expect(limit.mayRecord('abcde')).toBe(true);
    limit.recorded('abcde');
    expect(limit.mayRecord('ABCDE ')).toBe(false);
    expect(limit.mayRecord('FGHJK')).toBe(true);
    time += SERVER.reportSeconds * 1000;
    expect(limit.take()).toBe(true);
    expect(limit.mayRecord('ABCDE')).toBe(true);
  });

  // Last, as it uses up the window's reports.
  it('takes only so many reports in a window', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < SERVER.reportsPerWindow + 2; i++) statuses.push((await report({ source: 'viewer' })).status);
    expect(statuses.at(-1)).toBe(429);
    expect(statuses.filter((s) => s === 204).length).toBeLessThanOrEqual(SERVER.reportsPerWindow);
  });
});

describe('the build', () => {
  it("is the one the client folder's build.json names, or the dev build without one", () => {
    const dir = mkdtempSync(join(tmpdir(), 'lotr-build-'));
    expect(buildOf(null)).toBe(DEV_BUILD);
    expect(buildOf(dir)).toBe(DEV_BUILD);
    writeFileSync(join(dir, 'build.json'), 'not json');
    expect(buildOf(dir)).toBe(DEV_BUILD);
    writeFileSync(join(dir, 'build.json'), JSON.stringify({ build: '0.2.0-abc' }));
    expect(buildOf(dir)).toBe('0.2.0-abc');
  });
});
