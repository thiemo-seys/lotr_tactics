import { DEV_BUILD, LOBBY, PROTOCOL_VERSION, type ClientMessage, type MatchView, type ServerMessage } from '@lotr-tactics/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SocketConnection, againstBots, linkSeed, linkTestStart, saveTestMode, savedSeat, savedTestMode, takeUpdated } from '../src/connection.js';
import { yourFight, yourTeam } from '../src/fights.js';
import { FRESH_MEMORY, LESSON_IDS } from '../src/lessons.js';
import { FRESH_NUDGES } from '../src/nudges.js';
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
    expect(againstBots('Ann', '7')).toEqual([{ type: 'create', name: 'Ann', seed: '7' }, { type: 'start' }]);
    const hex = '0123456789abcdef0123456789abcdef';
    expect([null, '', '7', '7x', hex, 'x'.repeat(65), '1.5', ' 7', '7/1'].map(linkSeed)).toEqual([null, null, '7', '7x', hex, null, null, null, null]);
  });
});

class FakeSocket {
  static readonly CONNECTING = 0;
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

    const again = connect('0.2.0-old');
    again.connection.send({ type: 'create', name: 'Frodo' });
    again.socket.open();
    again.socket.receive({ type: 'welcome', protocol: PROTOCOL_VERSION, build: page.build });
    expect(again.got.reloads).toBe(0);
    expect(again.socket.sent.at(-1)).toEqual({ type: 'create', name: 'Frodo' });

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

describe('SocketConnection, leaving and coming back (server-spec 10, Reconnecting)', () => {
  const SEAT = { code: 'ABCDE', token: 't' };
  const latest = () => FakeSocket.all.at(-1)!;
  let session: ReturnType<typeof fakeStorage>;
  let hidden: boolean;

  beforeEach(() => {
    FakeSocket.all = [];
    hidden = false;
    session = fakeStorage();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
    vi.stubGlobal('WebSocket', FakeSocket);
    vi.stubGlobal('sessionStorage', session);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  function connection(make = SocketConnection) {
    const got = { messages: [] as ServerMessage[], closed: [] as string[], lost: 0 };
    const made = new make(
      'ws://test/ws',
      { message: (m) => got.messages.push(m), closed: (reason) => got.closed.push(reason), lost: () => got.lost++ },
      { page: { protocol: PROTOCOL_VERSION, build: DEV_BUILD }, hidden: () => hidden },
    );
    return { made, got };
  }

  function welcome(socket = latest()): void {
    socket.open();
    socket.receive({ type: 'welcome', protocol: PROTOCOL_VERSION, build: DEV_BUILD });
  }

  function seated() {
    const { made, got } = connection();
    made.send({ type: 'create', name: 'Frodo' });
    welcome();
    latest().receive({ type: 'joined', ...SEAT, seat: 0 });
    return { made, got };
  }

  it('tries after 1, 2, 4 and 8 seconds, then every 8, for as long as a game waits', () => {
    const { got } = seated();
    latest().close();
    const waits: number[] = [];
    let waited = 0;
    while (got.closed.length === 0) {
      const sockets = FakeSocket.all.length;
      vi.advanceTimersByTime(1000);
      waited++;
      if (FakeSocket.all.length === sockets) continue;
      waits.push(waited);
      waited = 0;
      latest().close();
    }
    expect(waits.slice(0, 6)).toEqual([1, 2, 4, 8, 8, 8]);
    const total = waits.reduce((a, b) => a + b, 0);
    expect(total).toBeGreaterThanOrEqual(LOBBY.waitSeconds);
    expect(total).toBeLessThan(LOBBY.waitSeconds + 8);
    expect(got.closed).toEqual(['Lost the connection to the game server.']);
  });

  it('gives up after four tries when it never reached the server', () => {
    const { made, got } = connection();
    made.send({ type: 'rejoin', ...SEAT });
    latest().close();
    for (const seconds of [1, 2, 4, 8]) {
      expect(got.closed).toEqual([]);
      vi.advanceTimersByTime(seconds * 1000);
      latest().close();
    }
    expect(got.closed).toHaveLength(1);
    expect(FakeSocket.all).toHaveLength(1 + 4);
  });

  it('asks for the seat once on a connection that took a second try', () => {
    const { made } = connection();
    made.send({ type: 'rejoin', ...SEAT });
    latest().close();
    vi.advanceTimersByTime(1000);
    welcome();
    expect(latest().sent).toEqual([{ type: 'hello', protocol: PROTOCOL_VERSION }, { type: 'rejoin', ...SEAT }]);
  });

  it('sleeps with its seat, trying nothing, and rejoins at once when it wakes', () => {
    const { made, got } = seated();
    const first = latest();
    made.sleep();
    expect([first.readyState, made.net.state, got.lost, got.closed]).toEqual([3, 'reconnecting', 1, []]);
    vi.advanceTimersByTime(LOBBY.waitSeconds * 1000);
    expect(FakeSocket.all).toHaveLength(1);
    expect(savedSeat()).toEqual(SEAT);
    made.wake();
    expect(FakeSocket.all).toHaveLength(2);
    welcome();
    expect(latest().sent.at(-1)).toEqual({ type: 'rejoin', ...SEAT });
  });

  it("doesn't give up while the page is hidden, and starts its tries again once it shows", () => {
    const { made, got } = seated();
    hidden = true;
    latest().close();
    for (const seconds of [1, 2, 4, 8]) {
      vi.advanceTimersByTime(seconds * 1000);
      latest().close();
    }
    vi.advanceTimersByTime(LOBBY.waitSeconds * 2000);
    expect([FakeSocket.all.length, got.closed]).toEqual([1 + 4, []]);
    hidden = false;
    made.wake();
    latest().close();
    vi.advanceTimersByTime(1000);
    expect([FakeSocket.all.length, got.closed]).toEqual([1 + 4 + 2, []]);
  });

  it('keeps a connection that answers within 2 seconds of waking, and replaces one that is silent', () => {
    const { made, got } = seated();
    const first = latest();
    made.wake();
    expect(first.sent.at(-1)).toEqual({ type: 'ping', id: 1 });
    first.receive({ type: 'pong', id: 1 });
    vi.advanceTimersByTime(2000);
    expect([FakeSocket.all.length, got.lost]).toEqual([1, 0]);
    made.wake();
    vi.advanceTimersByTime(1999);
    expect(FakeSocket.all).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect([FakeSocket.all.length, first.readyState, got.lost]).toEqual([2, 3, 1]);
    const passed = got.messages.length;
    first.receive({ type: 'left', reason: 'You joined this game from somewhere else.' });
    expect([got.messages.length, savedSeat()]).toEqual([passed, SEAT]);
  });

  it('drops the acts and Ready of a page without a connection, whose step may be over by the time it is back', () => {
    const { made } = seated();
    latest().close();
    made.send({ type: 'act', action: { type: 'reroll' } });
    made.send({ type: 'ready' });
    vi.advanceTimersByTime(1000);
    welcome();
    expect(latest().sent.map((m) => m.type)).toEqual(['hello', 'rejoin']);
    made.send({ type: 'ready' });
    expect(latest().sent.at(-1)).toEqual({ type: 'ready' });
  });

  describe('on a touch device', () => {
    const refusal: ServerMessage = { type: 'refused', request: 'rejoin', reason: 'That lobby has closed.' };
    let local: ReturnType<typeof fakeStorage>;
    let touch: typeof import('../src/connection.js');

    beforeEach(async () => {
      local = fakeStorage();
      vi.stubGlobal('localStorage', local);
      vi.stubGlobal('matchMedia', () => ({ matches: true }));
      vi.resetModules();
      touch = await import('../src/connection.js');
    });

    it("finds the seat of an earlier visit, unless the link is to another lobby, and says nothing when that game is gone", () => {
      local.setItem('lotr-tactics-seat', JSON.stringify(SEAT));
      expect([touch.savedSeat(), touch.savedSeat('ABCDE'), touch.savedSeat('OTHER')]).toEqual([SEAT, SEAT, null]);
      const { made, got } = connection(touch.SocketConnection);
      made.send({ type: 'rejoin', ...SEAT });
      welcome();
      latest().receive(refusal);
      expect(got.messages).toEqual([{ ...refusal, reason: '' }]);
      expect(local.getItem('lotr-tactics-seat')).toBeNull();
    });

    it("keeps the mentor's memory where the seat is, so a first game opened anew repeats no lesson (game-spec 12.19, Kept)", async () => {
      const { loadMemory, saveMemory } = await import('../src/play/lesson-memory.js');
      const memory = { ...FRESH_MEMORY, shown: [LESSON_IDS[0]] };
      saveMemory('ABCDE:t', memory, FRESH_NUDGES);
      vi.stubGlobal('sessionStorage', fakeStorage());
      expect(loadMemory('ABCDE:t')).toEqual({ memory, nudges: FRESH_NUDGES });
      expect(loadMemory('OTHER:t')).toBeNull();
      sessionStorage.setItem('lotr-tactics-lessons', JSON.stringify({ seat: 'OTHER:t', memory: FRESH_MEMORY, nudges: FRESH_NUDGES }));
      expect(loadMemory('ABCDE:t')).toEqual({ memory, nudges: FRESH_NUDGES });
    });

    it('says why when the game of this visit is gone', () => {
      const { made, got } = connection(touch.SocketConnection);
      made.send({ type: 'create', name: 'Frodo' });
      welcome();
      latest().receive({ type: 'joined', ...SEAT, seat: 0 });
      expect([local, session].map((storage) => storage.getItem('lotr-tactics-seat'))).toEqual([JSON.stringify(SEAT), JSON.stringify(SEAT)]);
      made.sleep();
      made.wake();
      welcome();
      latest().receive(refusal);
      expect(got.messages.at(-1)).toEqual(refusal);
    });
  });

  it('keeps the seat for the tab alone on any other device', () => {
    const local = fakeStorage();
    vi.stubGlobal('localStorage', local);
    seated();
    expect([session.getItem('lotr-tactics-seat'), local.getItem('lotr-tactics-seat')]).toEqual([JSON.stringify(SEAT), null]);
    local.setItem('lotr-tactics-seat', JSON.stringify(SEAT));
    session.removeItem('lotr-tactics-seat');
    expect(savedSeat()).toBeNull();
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
    expect(againstBots('Ann', '7', { stage: 3, round: 2, gold: 50 })[0]).toEqual({ type: 'create', name: 'Ann', seed: '7', testStart: { stage: 3, round: 2, gold: 50 } });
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
