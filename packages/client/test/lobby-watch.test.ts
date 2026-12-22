import { LOBBY, PROTOCOL_VERSION, type ClientMessage, type ServerMessage } from '@lotr-tactics/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LobbyWatch, lobbyCount, WATCH_RETRY_SECONDS } from '../src/lobby-watch.js';

class FakeSocket {
  static all: FakeSocket[] = [];
  closed = false;
  readonly sent: ClientMessage[] = [];
  private readonly listeners = new Map<string, (event: { data?: string }) => void>();

  constructor() {
    FakeSocket.all.push(this);
  }

  addEventListener(type: string, listener: (event: { data?: string }) => void): void {
    this.listeners.set(type, listener);
  }

  send(text: string): void {
    this.sent.push(JSON.parse(text) as ClientMessage);
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.listeners.get('close')!({});
  }

  open(): void {
    this.listeners.get('open')!({});
  }

  receive(message: ServerMessage): void {
    this.listeners.get('message')!({ data: JSON.stringify(message) });
  }
}

const LOBBIES = [{ code: 'ABCDE', hostName: 'Frodo', hostPicture: null, people: 3 }];
const newest = () => FakeSocket.all.at(-1)!;

function answer(protocol = PROTOCOL_VERSION): FakeSocket {
  const socket = newest();
  socket.open();
  socket.receive({ type: 'welcome', protocol, build: 'another-build' });
  return socket;
}

describe("the menu's watch on the open lobbies (server-spec.md section 10, Open lobbies)", () => {
  beforeEach(() => {
    FakeSocket.all = [];
    vi.useFakeTimers();
    vi.stubGlobal('WebSocket', FakeSocket);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('says hello, then watches, and keeps the latest list', () => {
    const watch = new LobbyWatch('ws://test/ws');
    watch.start();
    watch.start();
    expect(FakeSocket.all).toHaveLength(1);
    const socket = answer();
    expect(socket.sent).toEqual([{ type: 'hello', protocol: PROTOCOL_VERSION }, { type: 'watchLobbies' }]);
    expect(watch.lobbies).toBeNull();
    socket.receive({ type: 'openLobbies', lobbies: LOBBIES });
    expect(watch.lobbies).toEqual(LOBBIES);
    socket.receive({ type: 'openLobbies', lobbies: [] });
    expect(watch.lobbies).toEqual([]);
  });

  it('closes its connection and forgets the list when stopped, and starts afresh', () => {
    const watch = new LobbyWatch('ws://test/ws');
    watch.start();
    const socket = answer();
    socket.receive({ type: 'openLobbies', lobbies: LOBBIES });
    watch.stop();
    expect([socket.closed, watch.lobbies]).toEqual([true, null]);
    vi.advanceTimersByTime(600_000);
    expect(FakeSocket.all).toHaveLength(1);
    watch.start();
    expect(FakeSocket.all).toHaveLength(2);
  });

  it('tries an unreachable server less and less often, without a list, until it answers', () => {
    const watch = new LobbyWatch('ws://test/ws');
    watch.start();
    const waits = [...WATCH_RETRY_SECONDS, WATCH_RETRY_SECONDS.at(-1)!];
    for (const [i, seconds] of waits.entries()) {
      newest().close();
      vi.advanceTimersByTime(seconds * 1000 - 1);
      expect(FakeSocket.all).toHaveLength(i + 1);
      vi.advanceTimersByTime(1);
      expect(FakeSocket.all).toHaveLength(i + 2);
      expect(watch.lobbies).toBeNull();
    }
    const socket = answer();
    socket.receive({ type: 'openLobbies', lobbies: LOBBIES });
    socket.close();
    expect(watch.lobbies).toBeNull();
    vi.advanceTimersByTime(WATCH_RETRY_SECONDS[0]! * 1000);
    expect(FakeSocket.all).toHaveLength(waits.length + 2);
  });

  it('stops trying once stopped between tries', () => {
    const watch = new LobbyWatch('ws://test/ws');
    watch.start();
    newest().close();
    watch.stop();
    vi.advanceTimersByTime(600_000);
    expect(FakeSocket.all).toHaveLength(1);
  });

  it('gives up quietly on a server with another protocol version', () => {
    const watch = new LobbyWatch('ws://test/ws');
    watch.start();
    const socket = answer(PROTOCOL_VERSION + 1);
    expect(socket.closed).toBe(true);
    expect(socket.sent).toHaveLength(1);
    vi.advanceTimersByTime(600_000);
    expect(FakeSocket.all).toHaveLength(1);
    expect(watch.lobbies).toBeNull();
  });
});

describe('how many lobbies are open, on With friends (server-spec section 10)', () => {
  it('counts them, and says nothing while the list is unknown', () => {
    const list = (length: number) => Array.from({ length }, () => LOBBIES[0]!);
    expect([null, list(0), list(1), list(2)].map(lobbyCount)).toEqual(['', 'No open lobbies', '1 open lobby', '2 open lobbies']);
    expect(lobbyCount(list(LOBBY.listed))).toBe(`${LOBBY.listed}+ open lobbies`);
  });
});
