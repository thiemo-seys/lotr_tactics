import { mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { DEV_BUILD, PROTOCOL_VERSION, type ClientMessage, type ServerMessage } from '../src/protocol.js';
import { CONTENT_TYPES, buildOf, startServer, type RunningServer } from '../src/server.js';

let server: RunningServer;

beforeAll(async () => {
  const dir = mkdtempSync(join(tmpdir(), 'lotr-client-'));
  writeFileSync(join(dir, 'index.html'), '<p>The fight viewer</p>');
  writeFileSync(join(dir, 'play.js'), 'export {};');
  writeFileSync(join(dir, 'build.json'), JSON.stringify({ build: '0.1.0-test' }));
  mkdirSync(join(dir, 'models'));
  writeFileSync(join(dir, 'models', 'frodo.glb'), 'glTF');
  server = await startServer({ port: 0, clientDir: dir });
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

  it('has a content type for every kind of file in the public folder', () => {
    const publicDir = new URL('../../client/public/', import.meta.url);
    const kinds = new Set(readdirSync(publicDir, { recursive: true, encoding: 'utf8' }).map((file) => extname(file)).filter((kind) => kind !== ''));
    expect([...kinds].filter((kind) => !(kind in CONTENT_TYPES))).toEqual([]);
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
