import { DEV_BUILD, PROTOCOL_VERSION, type ClientMessage, type MatchView, type ServerMessage } from '@lotr-tactics/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SocketConnection, againstBots, linkSeed, linkTestStart, saveTestMode, savedSeat, savedTestMode, takeUpdated } from '../src/connection.js';
import { yourFight, yourTeam } from '../src/fights.js';
import { ServerGame, fakeHost, flush } from './server-game.js';

function lastState(inbox: ServerMessage[]): MatchView {
  for (let i = inbox.length - 1; i >= 0; i--) {
    const m = inbox[i]!;
    if (m.type === 'state') return m.state;
  }
  throw new Error('No state yet.');
}

describe('a game against bots', () => {
  it('starts on the server with the person in seat 0 and bots in the other seats', async () => {
    const inbox: ServerMessage[] = [];
    new ServerGame(1, { message: (m) => inbox.push(m), closed: () => {} });
    expect(inbox).toEqual([]);
    await flush();
    expect(inbox.map((m) => m.type)).toEqual(['joined', 'lobby', 'lobby', 'state']);
    const started = inbox[2]!;
    const lobby = started.type === 'lobby' ? started.lobby : null;
    expect(lobby!.started).toBe(true);
    expect(lobby!.seats.map((s) => s.name)).toEqual(['You', 'Bot 1', 'Bot 2', 'Bot 3', 'Bot 4', 'Bot 5', 'Bot 6', 'Bot 7']);
    expect(lastState(inbox).step.kind).toBe('planning');
    expect(lastState(inbox).type).toBe('pve');
  });

  it('plays to the end, finding the person\'s fight each round', async () => {
    const host = fakeHost();
    const inbox: ServerMessage[] = [];
    const connection = new ServerGame(5, { message: (m) => inbox.push(m), closed: () => {} }, host);
    await flush();
    let fights = 0;
    for (let i = 0; i < 500 && lastState(inbox).step.kind !== 'over'; i++) {
      const state = lastState(inbox);
      const last = inbox.at(-2);
      if (state.step.kind === 'fight' && last?.type === 'round') {
        fights++;
        const fight = yourFight(last.round, 0);
        if (fight !== null) expect(fight.home === 0 ? 'A' : 'B').toBe(yourTeam(fight, 0));
      }
      // The person never buys anything: Ready in planning and after fights, and the timer in Councils.
      if (state.step.kind !== 'council' && state.me.placement === null) connection.send({ type: 'ready' });
      else {
        host.time += state.step.ms!;
        connection.update();
      }
      await flush();
    }
    const over = lastState(inbox);
    expect(over.step.kind).toBe('over');
    expect(over.players.map((p) => p.placement).sort()).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(fights).toBeGreaterThan(5);
  });
});

describe('a game against bots from a link', () => {
  it('asks for a seed only when the link gives one that can be a seed', () => {
    expect(againstBots('Ann')).toEqual([{ type: 'create', name: 'Ann' }, { type: 'start' }]);
    expect(againstBots('Ann', 7)).toEqual([{ type: 'create', name: 'Ann', seed: 7 }, { type: 'start' }]);
    expect([null, '', '7', '0', '4294967295', '4294967296', '-1', '1.5', '7x', ' 7'].map(linkSeed)).toEqual([null, null, 7, 0, 4294967295, null, null, null, null, null]);
  });
});

/** A WebSocket that a test opens, answers and reads, kept in `FakeSocket.all`. */
class FakeSocket {
  static readonly OPEN = 1;
  static all: FakeSocket[] = [];
  readyState = 0;
  readonly sent: ClientMessage[] = [];
  private readonly listeners = new Map<string, ((event: { data?: string }) => void)[]>();

  constructor(readonly url: string) {
    FakeSocket.all.push(this);
  }

  addEventListener(type: string, listener: (event: { data?: string }) => void): void {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }

  send(text: string): void {
    this.sent.push(JSON.parse(text) as ClientMessage);
  }

  close(): void {
    this.readyState = 3;
    this.fire('close', {});
  }

  open(): void {
    this.readyState = FakeSocket.OPEN;
    this.fire('open', {});
  }

  receive(message: ServerMessage): void {
    this.fire('message', { data: JSON.stringify(message) });
  }

  private fire(type: string, event: { data?: string }): void {
    for (const listener of this.listeners.get(type) ?? []) listener(event);
  }
}

/** Session storage that lasts across the test's reloads, as a tab's does. */
function fakeStorage() {
  const items = new Map<string, string>();
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  };
}

describe('SocketConnection', () => {
  const page = { protocol: PROTOCOL_VERSION, build: '0.2.0-new' };
  let storage: ReturnType<typeof fakeStorage>;

  beforeEach(() => {
    FakeSocket.all = [];
    storage = fakeStorage();
    vi.stubGlobal('WebSocket', FakeSocket);
    vi.stubGlobal('sessionStorage', storage);
  });
  afterEach(() => vi.unstubAllGlobals());

  /** A page's connection, as play.ts opens one, with what it passes on and how often it reloaded. */
  function connect(build = page.build) {
    const got = { messages: [] as ServerMessage[], closed: [] as string[], reloads: 0 };
    const connection = new SocketConnection(
      'ws://test/ws',
      { message: (m) => got.messages.push(m), closed: (reason) => got.closed.push(reason) },
      { page: { ...page, build }, reload: () => got.reloads++ },
    );
    return { connection, got, socket: FakeSocket.all.at(-1)! };
  }

  it('says hello first, and sends nothing more until the welcome, which it keeps to itself', () => {
    const { connection, got, socket } = connect();
    connection.send({ type: 'create', name: 'Frodo' });
    socket.open();
    expect(socket.sent).toEqual([{ type: 'hello', protocol: PROTOCOL_VERSION }]);
    socket.receive({ type: 'welcome', protocol: PROTOCOL_VERSION, build: page.build });
    connection.send({ type: 'start' });
    expect(socket.sent.slice(1)).toEqual([{ type: 'create', name: 'Frodo' }, { type: 'start' }]);
    socket.receive({ type: 'joined', code: 'ABCDE', seat: 0, token: 't' });
    expect(got.messages.map((m) => m.type)).toEqual(['joined']);
    expect([got.reloads, got.closed]).toEqual([0, []]);
  });

  it("reloads once for the server's other build, keeping the seat, and the reloaded page rejoins it", () => {
    storage.setItem('lotr-tactics-seat', JSON.stringify({ code: 'ABCDE', token: 't' }));
    const stale = connect('0.2.0-old');
    stale.connection.send({ type: 'rejoin', ...savedSeat()! });
    stale.socket.open();
    stale.socket.receive({ type: 'welcome', protocol: PROTOCOL_VERSION, build: page.build });
    expect(stale.got.reloads).toBe(1);
    expect(stale.socket.sent).toEqual([{ type: 'hello', protocol: PROTOCOL_VERSION }]);
    expect(stale.got.closed).toEqual([]);

    // The reloaded page has the server's build, and its seat.
    expect(takeUpdated()).toBe(true);
    expect(takeUpdated()).toBe(false);
    expect(savedSeat()).toEqual({ code: 'ABCDE', token: 't' });
    const fresh = connect();
    fresh.connection.send({ type: 'rejoin', ...savedSeat()! });
    fresh.socket.open();
    fresh.socket.receive({ type: 'welcome', protocol: PROTOCOL_VERSION, build: page.build });
    expect(fresh.socket.sent).toEqual([{ type: 'hello', protocol: PROTOCOL_VERSION }, { type: 'rejoin', code: 'ABCDE', token: 't' }]);
    expect(fresh.got.reloads).toBe(0);
  });

  it("doesn't reload again for the same build: it plays on with the same protocol, and goes to the menu with another", () => {
    const first = connect('0.2.0-old');
    first.socket.open();
    first.socket.receive({ type: 'welcome', protocol: PROTOCOL_VERSION, build: page.build });
    expect(first.got.reloads).toBe(1);

    // The reload brought the old build again, as a cache might.
    const again = connect('0.2.0-old');
    again.connection.send({ type: 'create', name: 'Frodo' });
    again.socket.open();
    again.socket.receive({ type: 'welcome', protocol: PROTOCOL_VERSION, build: page.build });
    expect(again.got.reloads).toBe(0);
    expect(again.socket.sent.at(-1)).toEqual({ type: 'create', name: 'Frodo' });

    // A refusal forgets the seat, which this page can't play in.
    storage.setItem('lotr-tactics-seat', JSON.stringify({ code: 'ABCDE', token: 't' }));
    const newer = connect('0.2.0-old');
    newer.socket.open();
    newer.socket.receive({ type: 'welcome', protocol: PROTOCOL_VERSION + 1, build: page.build });
    expect(newer.got.reloads).toBe(0);
    expect(newer.got.closed).toEqual(['This page is out of date. Reload it to play.']);
    expect(newer.socket.sent).toEqual([{ type: 'hello', protocol: PROTOCOL_VERSION }]);
    expect(savedSeat()).toBeNull();
  });

  it("doesn't reload without session storage to stop it reloading again: it plays on with the same protocol, and goes to the menu with another", () => {
    vi.stubGlobal('sessionStorage', undefined);
    const same = connect('0.2.0-old');
    same.connection.send({ type: 'create', name: 'Frodo' });
    same.socket.open();
    same.socket.receive({ type: 'welcome', protocol: PROTOCOL_VERSION, build: page.build });
    expect([same.got.reloads, same.got.closed]).toEqual([0, []]);
    expect(same.socket.sent.at(-1)).toEqual({ type: 'create', name: 'Frodo' });

    const newer = connect('0.2.0-old');
    newer.connection.send({ type: 'create', name: 'Frodo' });
    newer.socket.open();
    newer.socket.receive({ type: 'welcome', protocol: PROTOCOL_VERSION + 1, build: page.build });
    expect([newer.got.reloads, newer.got.closed]).toEqual([0, ['This page is out of date. Reload it to play.']]);
    expect(newer.socket.sent).toEqual([{ type: 'hello', protocol: PROTOCOL_VERSION }]);

    const older = connect('0.2.0-old');
    older.socket.open();
    older.socket.receive({ type: 'welcome', protocol: PROTOCOL_VERSION - 1, build: page.build });
    expect([older.got.reloads, older.got.closed]).toEqual([0, ['The game server runs an older version of the game. Try again later.']]);
  });

  it('says hello again on each reconnection before rejoining, and a dev page goes to the menu on another protocol', () => {
    vi.useFakeTimers();
    try {
      const { connection, socket } = connect(DEV_BUILD);
      socket.open();
      socket.receive({ type: 'welcome', protocol: PROTOCOL_VERSION, build: '0.2.0-new' });
      connection.send({ type: 'create', name: 'Frodo' });
      socket.receive({ type: 'joined', code: 'ABCDE', seat: 0, token: 't' });
      socket.close();
      vi.advanceTimersByTime(1000);
      const next = FakeSocket.all.at(-1)!;
      expect(next).not.toBe(socket);
      next.open();
      // What the page sends waits for this connection's welcome too, and goes after the rejoin.
      connection.send({ type: 'ready' });
      expect(next.sent).toEqual([{ type: 'hello', protocol: PROTOCOL_VERSION }]);
      next.receive({ type: 'welcome', protocol: PROTOCOL_VERSION, build: DEV_BUILD });
      expect(next.sent).toEqual([
        { type: 'hello', protocol: PROTOCOL_VERSION },
        { type: 'rejoin', code: 'ABCDE', token: 't' },
        { type: 'ready' },
      ]);

      const dev = connect(DEV_BUILD);
      expect(savedSeat()).toEqual({ code: 'ABCDE', token: 't' });
      dev.socket.open();
      dev.socket.receive({ type: 'welcome', protocol: PROTOCOL_VERSION + 1, build: DEV_BUILD });
      expect([dev.got.reloads, dev.got.closed]).toEqual([0, ['This page is out of date. Reload it to play.']]);
      expect(savedSeat()).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('SocketConnection stats', () => {
  beforeEach(() => {
    FakeSocket.all = [];
    vi.stubGlobal('WebSocket', FakeSocket);
    vi.stubGlobal('sessionStorage', fakeStorage());
  });
  afterEach(() => vi.unstubAllGlobals());

  it('pings only once welcomed, keeps the pong to itself, and times the round trip from the send', () => {
    let clock = 0;
    vi.stubGlobal('performance', { now: () => clock });
    const got: ServerMessage[] = [];
    const connection = new SocketConnection('ws://test/ws', { message: (m) => got.push(m), closed: () => {} }, { page: { protocol: PROTOCOL_VERSION, build: DEV_BUILD } });
    connection.net.start();
    const socket = FakeSocket.all.at(-1)!;
    expect(connection.net.state).toBe('connecting');
    connection.ping();
    socket.open();
    connection.ping();
    // Not queued behind the handshake, where it would be timed late: dropped until the welcome.
    expect(socket.sent).toEqual([{ type: 'hello', protocol: PROTOCOL_VERSION }]);
    expect(connection.net.state).toBe('open');
    socket.receive({ type: 'welcome', protocol: PROTOCOL_VERSION, build: DEV_BUILD });
    clock = 1000;
    connection.ping();
    const ping = socket.sent.at(-1)!;
    expect(ping).toEqual({ type: 'ping', id: 1 });
    clock = 1020;
    socket.receive({ type: 'pong', id: 1 });
    expect(got).toEqual([]);
    expect(connection.net.roundTrips(clock)!.last).toBe(20);
    // Two messages each way, counted in bytes as they go over the socket.
    expect([connection.net.sentMessages, connection.net.receivedMessages]).toEqual([2, 2]);
    expect(connection.net.sentBytes).toBe(JSON.stringify({ type: 'hello', protocol: PROTOCOL_VERSION }).length + JSON.stringify(ping).length);
    connection.close();
    expect(connection.net.state).toBe('closed');
  });

  it('counts nothing until the stats start it', () => {
    const connection = new SocketConnection('ws://test/ws', { message: () => {}, closed: () => {} }, { page: { protocol: PROTOCOL_VERSION, build: DEV_BUILD } });
    const socket = FakeSocket.all.at(-1)!;
    socket.open();
    socket.receive({ type: 'welcome', protocol: PROTOCOL_VERSION, build: DEV_BUILD });
    expect([connection.net.sentMessages, connection.net.receivedMessages]).toEqual([0, 0]);
  });

  it('counts a reconnect only once the connection opens again, not each attempt', () => {
    vi.useFakeTimers();
    try {
      const connection = new SocketConnection('ws://test/ws', { message: () => {}, closed: () => {} }, { page: { protocol: PROTOCOL_VERSION, build: DEV_BUILD } });
      const socket = FakeSocket.all.at(-1)!;
      socket.open();
      socket.receive({ type: 'welcome', protocol: PROTOCOL_VERSION, build: DEV_BUILD });
      socket.receive({ type: 'joined', code: 'ABCDE', seat: 0, token: 't' });
      socket.close();
      expect([connection.net.state, connection.net.reconnects]).toEqual(['reconnecting', 0]);
      // The first attempt fails, as while the server is down.
      vi.advanceTimersByTime(1000);
      FakeSocket.all.at(-1)!.close();
      expect([connection.net.state, connection.net.reconnects]).toEqual(['reconnecting', 0]);
      vi.advanceTimersByTime(2000);
      FakeSocket.all.at(-1)!.open();
      expect([connection.net.state, connection.net.reconnects]).toEqual(['open', 1]);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('a test start from a link', () => {
  const parse = (hash: string) => linkTestStart(new URLSearchParams(hash));

  it('reads the round and the gold, each optional', () => {
    expect(parse('bots&round=3-2&gold=50')).toEqual({ stage: 3, round: 2, gold: 50 });
    expect(parse('bots&round=4-1')).toEqual({ stage: 4, round: 1, gold: 0 });
    expect(parse('bots&gold=30')).toEqual({ stage: 1, round: 1, gold: 30 });
    expect(againstBots('Ann', 7, { stage: 3, round: 2, gold: 50 })[0]).toEqual({ type: 'create', name: 'Ann', seed: 7, testStart: { stage: 3, round: 2, gold: 50 } });
  });

  it('is null without either, or when one is malformed', () => {
    for (const hash of ['bots&seed=7', 'bots&round=3', 'bots&round=0-2', 'bots&round=3-2&gold=-5', 'bots&gold=lots', 'bots&gold=1.5', 'bots&gold=10000', 'bots&round=100-1']) {
      expect(parse(hash)).toBeNull();
    }
  });
});

describe('test mode for the tab', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is kept across a reload, and forgotten', () => {
    vi.stubGlobal('sessionStorage', fakeStorage());
    expect(savedTestMode()).toBe(false);
    saveTestMode(true);
    expect(savedTestMode()).toBe(true);
    saveTestMode(false);
    expect(savedTestMode()).toBe(false);
  });

  it('is off without session storage, and saving it throws nothing', () => {
    vi.stubGlobal('sessionStorage', undefined);
    expect(() => saveTestMode(true)).not.toThrow();
    expect(savedTestMode()).toBe(false);
  });
});
