import { Bot } from '@lotr-tactics/sim';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MATCH } from '../src/config.js';
import { Lobbies, BROKEN_GAME } from '../src/lobbies.js';
import { Lobby, type Client } from '../src/lobby.js';
import type { LogEntry } from '../src/log.js';
import { Match, type MatchInput } from '../src/match.js';
import { PROTOCOL_VERSION, type ServerMessage } from '../src/protocol.js';
import { findMatchReport, fingerprint, matchReport, replayRecord, type GameReport } from '../src/report.js';
import { FakeHost, last, testMatch, timeOut, type TestMatch } from './helpers.js';

afterEach(() => vi.restoreAllMocks());

/** A view without its step's time left, which depends on when it was asked for. */
function timeless(t: TestMatch['match'], seat: number) {
  const { step, ...rest } = t.view(seat);
  return { ...rest, step: step.kind };
}

/** A match with two people who shop, Ready up, drop out and come back, and leave, over several rounds. */
function busyMatch(): TestMatch {
  const t = testMatch(3, [0, 2]);
  const { match } = t;
  match.act(0, { type: 'equip', item: 0, to: { bench: 0 } });
  match.act(2, { type: 'buy', slot: 0 });
  // Refused: it changes nothing, so it isn't kept.
  match.act(2, { type: 'move', from: { bench: 7 }, to: { bench: 6 } });
  match.ready(0);
  match.ready(2);
  expect(match.stepKind).toBe('fight');
  timeOut(t);
  match.setConnected(2, false);
  timeOut(t);
  timeOut(t);
  match.setConnected(2, true);
  for (let i = 0; i < 6; i++) {
    if (match.stepKind === 'planning') {
      match.act(0, { type: 'buy', slot: i % 5 });
      match.act(2, { type: 'reroll' });
    }
    timeOut(t);
  }
  match.leave(2);
  for (let i = 0; i < 8; i++) timeOut(t);
  return t;
}

describe('match records', () => {
  it('stop at their cap, say so, and keep what they hold when an input after it is refused', () => {
    const cap = MATCH as { maxInputs: number };
    const max = cap.maxInputs;
    try {
      const { match } = testMatch(3, [0]);
      const kinds = () => match.record().inputs.map((i) => i.kind);
      expect(kinds()).toEqual(['start']);
      cap.maxInputs = 3;
      expect(match.act(0, { type: 'buy', slot: 0 }).ok).toBe(true);
      expect(match.act(0, { type: 'move', from: { bench: 0 }, to: { bench: 1 } }).ok).toBe(true);
      // Full, but nothing has been left out yet.
      expect(kinds()).toEqual(['start', 'act', 'act']);
      expect(match.record().complete).toBe(true);
      // Past the cap, an input is acted on but not kept, and the record says it is incomplete.
      expect(match.act(0, { type: 'move', from: { bench: 1 }, to: { bench: 2 } }).ok).toBe(true);
      expect(match.act(0, { type: 'move', from: { bench: 1 }, to: { bench: 3 } }).ok).toBe(false);
      expect(kinds()).toEqual(['start', 'act', 'act']);
      expect(match.record().complete).toBe(false);
      // An input refused past the cap takes nothing out of the record.
      const kept = match.record().inputs;
      expect(match.act(0, { type: 'move', from: { bench: 7 }, to: { bench: 6 } }).ok).toBe(false);
      expect(match.record().inputs).toEqual(kept);
    } finally {
      cap.maxInputs = max;
    }
  });

  it('keep every input the match acted on, with its time, and none it refused', () => {
    const { match } = busyMatch();
    const { inputs, seed, people, complete } = match.record();
    expect([seed, people, complete]).toEqual([3, [true, false, true, false, false, false, false, false], true]);
    expect(inputs[0]).toEqual({ kind: 'start', at: 0 });
    expect(inputs.slice(1, 5).map((i) => i.kind)).toEqual(['act', 'act', 'ready', 'ready']);
    expect(inputs.filter((i) => i.kind === 'act' && i.action.type === 'move')).toEqual([]);
    expect(inputs.filter((i) => i.kind === 'connect')).toHaveLength(2);
    expect(inputs.filter((i) => i.kind === 'leave')).toEqual([expect.objectContaining({ seat: 2 })]);
    expect(inputs.filter((i) => i.kind === 'timeout').length).toBeGreaterThan(10);
    // Times only go forward.
    expect(inputs.every((input, i) => i === 0 || input.at >= inputs[i - 1]!.at)).toBe(true);
  });

  it('play the match again to the same state, with the same record', () => {
    const { match } = busyMatch();
    const replay = replayRecord(JSON.parse(JSON.stringify(match.record())));
    expect(replay.error).toBeNull();
    expect(replay.played).toBe(match.record().inputs.length);
    expect(fingerprint(replay.match.game.state)).toBe(fingerprint(match.game.state));
    expect(replay.match.record()).toEqual(match.record());
    expect(timeless(replay.match, 0)).toEqual(timeless(match, 0));
  });

  it('play a whole game again to the same places', () => {
    const t = testMatch(11, [0]);
    for (let i = 0; i < 400 && !t.match.isOver(); i++) {
      // Once the person is out, the bots play the rest in the next update.
      if (t.match.isFinishing()) t.match.update();
      else if (t.match.stepKind === 'planning' || t.match.stepKind === 'fight') t.match.ready(0);
      else timeOut(t);
    }
    expect(t.match.isOver()).toBe(true);
    const replay = replayRecord(t.match.record());
    expect(replay.match.isOver()).toBe(true);
    expect(replay.match.game.state.players.map((p) => p.placement)).toEqual(t.match.game.state.players.map((p) => p.placement));
    expect(fingerprint(replay.match.game.state)).toBe(fingerprint(t.match.game.state));
  });

  it('keep each step the bots play once everyone is out, however the updates slice them, and log the end once', () => {
    /** A match with one person, who leaves in 1-1's planning, logging to a list. */
    const left = () => {
      const host = new FakeHost();
      const logs: LogEntry[] = [];
      const people = [true, false, false, false, false, false, false, false];
      const match = new Match({ seed: 12, people, connected: people, host, send: () => {}, log: (entry) => logs.push(entry) });
      match.start();
      timeOut({ match, host, inbox: [] });
      match.leave(0);
      return { host, logs, match };
    };
    const kinds = (inputs: readonly MatchInput[]) => inputs.map((input) => ({ ...input, at: 0 }));

    const atOnce = left();
    atOnce.match.update();
    expect(atOnce.match.isOver()).toBe(true);

    const sliced = left();
    // A clock that moves on a millisecond each time it is read, so each update plays a step or so.
    sliced.host.now = () => ++sliced.host.time;
    let updates = 0;
    let midway: { count: number; fingerprint: string } | null = null;
    while (!sliced.match.isOver() && updates++ < 1000) {
      sliced.match.update(sliced.host.time + 2);
      if (updates === 10) midway = { count: sliced.match.record().inputs.length, fingerprint: fingerprint(sliced.match.game.state) };
    }
    expect(updates).toBeGreaterThan(20);

    // The same inputs, a step each, apart from their times, and the game ends the same.
    const record = sliced.match.record();
    expect(kinds(record.inputs)).toEqual(kinds(atOnce.match.record().inputs));
    expect(record.inputs.filter((i) => i.kind === 'step').length).toBeGreaterThan(20);
    expect(fingerprint(sliced.match.game.state)).toBe(fingerprint(atOnce.match.game.state));
    for (const { logs } of [atOnce, sliced]) {
      expect(logs.filter((e) => e.event === 'match-finished')).toEqual([expect.objectContaining({ people: [0] })]);
    }

    // Played again, the whole record ends the same, and part of it stops where the game was then.
    const replay = replayRecord(JSON.parse(JSON.stringify(record)));
    expect(replay.match.isOver()).toBe(true);
    expect(fingerprint(replay.match.game.state)).toBe(fingerprint(sliced.match.game.state));
    expect(fingerprint(replayRecord(record, midway!.count).match.game.state)).toBe(midway!.fingerprint);
  });

  it('play part of a match again to where it was then', () => {
    const t = testMatch(4, [0]);
    timeOut(t);
    const then = fingerprint(t.match.game.state);
    const count = t.match.record().inputs.length;
    timeOut(t);
    timeOut(t);
    expect(fingerprint(t.match.game.state)).not.toBe(then);
    expect(fingerprint(replayRecord(t.match.record(), count).match.game.state)).toBe(then);
  });
});

/** A connection that keeps what it's sent. */
class FakeClient implements Client {
  readonly inbox: ServerMessage[] = [];
  constructor(readonly id: number) {}
  send(message: ServerMessage): void {
    this.inbox.push(JSON.parse(JSON.stringify(message)) as ServerMessage);
  }
}

/** A connection that has said hello with this protocol version, as every client does first. */
function greeted<T extends Client>(lobbies: Lobbies, client: T): T {
  lobbies.receive(client, JSON.stringify({ type: 'hello', protocol: PROTOCOL_VERSION }));
  return client;
}

/** Lobbies that log to a list, with one lobby whose game has started, its host in seat 0. */
function startedLobby(seed = 6) {
  const host = new FakeHost();
  const logs: LogEntry[] = [];
  const lobbies = new Lobbies(host, { seed: () => seed, log: (entry) => logs.push(JSON.parse(JSON.stringify(entry)) as LogEntry), version: '9.9.9' });
  const client = greeted(lobbies, new FakeClient(1));
  const say = (message: object) => lobbies.receive(client, JSON.stringify(message));
  say({ type: 'create', name: 'Frodo' });
  const code = last(client.inbox, 'joined')!.code;
  say({ type: 'start' });
  return { host, logs, lobbies, client, say, code };
}

describe('logs from lobbies', () => {
  it('log lobbies opening and closing, matches starting with their seed and finishing, and refused messages', () => {
    const { host, logs, lobbies, client, say, code } = startedLobby();
    const finish = vi.spyOn(Match.prototype, 'update');
    expect(logs.find((e) => e.event === 'lobby-created')).toEqual({ level: 'info', event: 'lobby-created', lobby: code, connection: 1 });
    expect(logs.find((e) => e.event === 'match-started')).toEqual({ level: 'info', event: 'match-started', seed: 6, people: 1, bots: 7, lobby: code });
    say({ type: 'act', action: { type: 'buy', slot: 99 } });
    expect(logs.at(-1)).toMatchObject({ level: 'info', event: 'refused', connection: 1, lobby: code, seat: 0, request: 'act' });
    // The person leaves, and the lobby closes before its game plays on: it never finished.
    say({ type: 'leave' });
    host.wait(1);
    lobbies.update();
    expect(logs.at(-1)).toEqual({ level: 'info', event: 'lobby-closed', lobby: code, reason: 'empty' });
    expect(logs.some((e) => e.event === 'match-finished')).toBe(false);
    expect(finish).not.toHaveBeenCalled();
    expect(client.inbox.length).toBeGreaterThan(0);
  });

  it('log a game that ends while its person watches as finished, and close its lobby once nobody is connected', () => {
    const { host, logs, lobbies, client, say, code } = startedLobby(13);
    // The person Readies through every step until they are knocked out, and stays to watch.
    for (let i = 0; i < 2000 && !logs.some((e) => e.event === 'match-finished'); i++) {
      say({ type: 'ready' });
      host.wait(1);
      lobbies.update();
    }
    const finished = logs.filter((e) => e.event === 'match-finished');
    expect(finished).toEqual([expect.objectContaining({ lobby: code, people: [0] })]);
    expect((finished[0]!.places as number[]).slice().sort()).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    lobbies.disconnect(client);
    lobbies.update();
    expect(logs.at(-1)).toEqual({ level: 'info', event: 'lobby-closed', lobby: code, reason: 'over' });
  });
});

describe('errors in a match', () => {
  it('are logged with a report that plays the game again to the input that threw, and close the lobby', () => {
    const { host, logs, lobbies, client, code } = startedLobby();
    lobbies.receive(client, JSON.stringify({ type: 'ready' }));
    // A bot breaks as it plans 1-2, which planning starts once the fights' step times out.
    const plan = Bot.prototype.plan;
    vi.spyOn(Bot.prototype, 'plan').mockImplementation(function (this: Bot, game) {
      if (game.state.round === 2) throw new Error('A bot tripped.');
      plan.call(this, game);
    });
    host.wait(60);
    expect(() => lobbies.update()).not.toThrow();

    const entry = logs.find((e) => e.event === 'error')!;
    expect(entry).toMatchObject({ level: 'error', where: 'update', lobby: code, error: { name: 'Error', message: 'A bot tripped.' } });
    const report = entry.report as GameReport;
    expect(report).toMatchObject({ format: 1, version: '9.9.9', source: 'server', lobby: code, seat: null, error: { message: 'A bot tripped.' } });
    const failing = report.error!.input!;
    expect(report.match!.inputs[failing]!.kind).toBe('timeout');
    expect(failing).toBe(report.match!.inputs.length - 1);
    // The lobby closes, and the person is told.
    expect(last(client.inbox, 'left')).toEqual({ type: 'left', reason: BROKEN_GAME });
    expect(logs.at(-1)).toEqual({ level: 'info', event: 'lobby-closed', lobby: code, reason: 'error' });
    expect(lobbies.count).toBe(0);

    // Played again, the input before is where the game was, and the failing input throws again.
    const before = replayRecord(report.match!, failing);
    expect(before.error).toBeNull();
    expect([before.match.game.state.round, before.match.stepKind]).toEqual([1, 'fight']);
    const again = replayRecord(report.match!);
    expect(again.played).toBe(failing + 1);
    expect(again.error?.message).toBe('A bot tripped.');
  });

  it('in a leave are logged with a report, close the lobby, and tell everyone, the leaver too', () => {
    const host = new FakeHost();
    const logs: LogEntry[] = [];
    const lobbies = new Lobbies(host, { seed: () => 6, log: (entry) => logs.push(JSON.parse(JSON.stringify(entry)) as LogEntry), version: '9.9.9' });
    const frodo = greeted(lobbies, new FakeClient(1));
    const sam = greeted(lobbies, new FakeClient(2));
    lobbies.receive(frodo, JSON.stringify({ type: 'create', name: 'Frodo' }));
    const code = last(frodo.inbox, 'joined')!.code;
    lobbies.receive(sam, JSON.stringify({ type: 'join', code, name: 'Sam' }));
    lobbies.receive(frodo, JSON.stringify({ type: 'start' }));
    vi.spyOn(Match.prototype, 'leave').mockImplementation(() => {
      throw new Error('The leave tripped.');
    });
    lobbies.receive(sam, JSON.stringify({ type: 'leave' }));

    const entry = logs.find((e) => e.event === 'error')!;
    expect(entry).toMatchObject({ level: 'error', where: 'message:leave', lobby: code, error: { message: 'The leave tripped.' } });
    expect(entry.report).toMatchObject({ source: 'server', lobby: code, error: { message: 'The leave tripped.' } });
    expect((entry.report as GameReport).match!.inputs[0]!.kind).toBe('start');
    expect(logs.at(-1)).toEqual({ level: 'info', event: 'lobby-closed', lobby: code, reason: 'error' });
    expect(lobbies.count).toBe(0);
    for (const client of [frodo, sam]) {
      expect(last(client.inbox, 'left')).toEqual({ type: 'left', reason: BROKEN_GAME });
      expect(client.inbox.some((m) => m.type === 'refused')).toBe(false);
    }
  });

  it('in a rejoin into a started game are logged with a report, and close the lobby', () => {
    const host = new FakeHost();
    const logs: LogEntry[] = [];
    const lobbies = new Lobbies(host, { seed: () => 6, log: (entry) => logs.push(JSON.parse(JSON.stringify(entry)) as LogEntry), version: '9.9.9' });
    const frodo = greeted(lobbies, new FakeClient(1));
    const sam = greeted(lobbies, new FakeClient(2));
    lobbies.receive(frodo, JSON.stringify({ type: 'create', name: 'Frodo' }));
    const code = last(frodo.inbox, 'joined')!.code;
    lobbies.receive(sam, JSON.stringify({ type: 'join', code, name: 'Sam' }));
    const token = last(sam.inbox, 'joined')!.token;
    lobbies.receive(frodo, JSON.stringify({ type: 'start' }));
    lobbies.disconnect(sam);
    vi.spyOn(Match.prototype, 'setConnected').mockImplementation(() => {
      throw new Error('The rejoin tripped.');
    });
    const again = greeted(lobbies, new FakeClient(3));
    lobbies.receive(again, JSON.stringify({ type: 'rejoin', code, token }));

    const entry = logs.find((e) => e.event === 'error')!;
    expect(entry).toMatchObject({ level: 'error', where: 'message:rejoin', lobby: code, error: { message: 'The rejoin tripped.' } });
    expect(entry.report).toMatchObject({ source: 'server', lobby: code, error: { message: 'The rejoin tripped.' } });
    expect(logs.at(-1)).toEqual({ level: 'info', event: 'lobby-closed', lobby: code, reason: 'error' });
    expect(lobbies.count).toBe(0);
    for (const client of [frodo, again]) expect(last(client.inbox, 'left')).toEqual({ type: 'left', reason: BROKEN_GAME });
    expect(again.inbox.some((m) => m.type === 'refused')).toBe(false);
  });

  it('in a join are logged against the lobby it names, which closes', () => {
    const host = new FakeHost();
    const logs: LogEntry[] = [];
    const lobbies = new Lobbies(host, { seed: () => 6, log: (entry) => logs.push(JSON.parse(JSON.stringify(entry)) as LogEntry), version: '9.9.9' });
    const frodo = greeted(lobbies, new FakeClient(1));
    lobbies.receive(frodo, JSON.stringify({ type: 'create', name: 'Frodo' }));
    const code = last(frodo.inbox, 'joined')!.code;
    vi.spyOn(Lobby.prototype, 'join').mockImplementation(() => {
      throw new Error('The join tripped.');
    });
    const sam = greeted(lobbies, new FakeClient(2));
    lobbies.receive(sam, JSON.stringify({ type: 'join', code, name: 'Sam' }));

    const entry = logs.find((e) => e.event === 'error')!;
    expect(entry).toMatchObject({ level: 'error', where: 'message:join', lobby: code, error: { message: 'The join tripped.' } });
    // A game can't be joined once it has started, so there is no game to report on.
    expect(entry.report).toBeNull();
    expect(logs.at(-1)).toEqual({ level: 'info', event: 'lobby-closed', lobby: code, reason: 'error' });
    expect(lobbies.count).toBe(0);
    expect(last(frodo.inbox, 'left')).toEqual({ type: 'left', reason: BROKEN_GAME });
    // Sam never had a place in it, so the join is refused.
    expect(last(sam.inbox, 'refused')).toEqual({ type: 'refused', request: 'join', reason: 'Something went wrong on the server.' });
  });

  it('in one lobby end only that lobby, and the others play on', () => {
    const host = new FakeHost();
    const logs: LogEntry[] = [];
    const lobbies = new Lobbies(host, { seed: () => 6, log: (entry) => logs.push(JSON.parse(JSON.stringify(entry)) as LogEntry), version: '9.9.9' });
    const frodo = greeted(lobbies, new FakeClient(1));
    const sam = greeted(lobbies, new FakeClient(2));
    for (const client of [frodo, sam]) {
      lobbies.receive(client, JSON.stringify({ type: 'create', name: 'Hobbit' }));
      lobbies.receive(client, JSON.stringify({ type: 'start' }));
    }
    const broken = last(frodo.inbox, 'joined')!.code;
    const fine = last(sam.inbox, 'joined')!.code;
    expect(broken).not.toBe(fine);
    const update = Lobby.prototype.update;
    const updated: string[] = [];
    vi.spyOn(Lobby.prototype, 'update').mockImplementation(function (this: Lobby, deadline: number) {
      updated.push(this.code);
      if (this.code === broken) throw new Error('One lobby tripped.');
      return update.call(this, deadline);
    });
    lobbies.update();
    lobbies.update();

    expect(logs.filter((e) => e.event === 'error')).toEqual([expect.objectContaining({ where: 'update', lobby: broken })]);
    expect(lobbies.count).toBe(1);
    expect(updated.filter((code) => code === broken)).toHaveLength(1);
    expect(updated.filter((code) => code === fine)).toHaveLength(2);
    expect(last(frodo.inbox, 'left')).toEqual({ type: 'left', reason: BROKEN_GAME });
    expect(sam.inbox.some((m) => m.type === 'left')).toBe(false);
  });

  it('in a rejoin that replaces a connection tell both connections the game has ended', () => {
    const { logs, lobbies, client, code } = startedLobby();
    const token = last(client.inbox, 'joined')!.token;
    vi.spyOn(Match.prototype, 'resend').mockImplementation(() => {
      throw new Error('The resend tripped.');
    });
    const again = greeted(lobbies, new FakeClient(9));
    lobbies.receive(again, JSON.stringify({ type: 'rejoin', code, token }));
    expect(logs.find((e) => e.event === 'error')).toMatchObject({ where: 'message:rejoin', lobby: code });
    expect(lobbies.count).toBe(0);
    for (const c of [client, again]) expect(last(c.inbox, 'left')).toEqual({ type: 'left', reason: BROKEN_GAME });
  });

  it('in a create close the lobby it made', () => {
    const logs: LogEntry[] = [];
    const lobbies = new Lobbies(new FakeHost(), { seed: () => 6, log: (entry) => logs.push(JSON.parse(JSON.stringify(entry)) as LogEntry) });
    const client = greeted(lobbies, new FakeClient(7));
    vi.spyOn(Lobby.prototype, 'join').mockImplementation(() => {
      throw new Error('The create tripped.');
    });
    lobbies.receive(client, JSON.stringify({ type: 'create', name: 'Sam' }));
    const code = logs.find((e) => e.event === 'lobby-created')!.lobby;
    expect(logs.find((e) => e.event === 'error')).toMatchObject({ where: 'message:create', lobby: code, report: null });
    expect(logs.at(-1)).toEqual({ level: 'info', event: 'lobby-closed', lobby: code, reason: 'error' });
    expect(lobbies.count).toBe(0);
    expect(last(client.inbox, 'refused')).toEqual({ type: 'refused', request: 'create', reason: 'Something went wrong on the server.' });
  });

  it('in a disconnect are logged with a report and close only that lobby', () => {
    const { logs, lobbies, client, code } = startedLobby();
    vi.spyOn(Lobby.prototype, 'disconnect').mockImplementation(() => {
      throw new Error('The disconnect tripped.');
    });
    expect(() => lobbies.disconnect(client)).not.toThrow();
    const entry = logs.find((e) => e.event === 'error')!;
    expect(entry).toMatchObject({ where: 'disconnect', lobby: code, error: { message: 'The disconnect tripped.' } });
    expect(entry.report).toMatchObject({ source: 'server', lobby: code });
    expect(logs.at(-1)).toEqual({ level: 'info', event: 'lobby-closed', lobby: code, reason: 'error' });
    expect(lobbies.count).toBe(0);
  });

  it('that also break the report are logged without one, and still close the lobby', () => {
    const { logs, lobbies, client, code } = startedLobby();
    vi.spyOn(Lobby.prototype, 'report').mockImplementation(() => {
      throw new Error('The report tripped.');
    });
    vi.spyOn(Lobby.prototype, 'disconnect').mockImplementation(() => {
      throw new Error('The disconnect tripped.');
    });
    expect(() => lobbies.disconnect(client)).not.toThrow();
    const errors = logs.filter((e) => e.level === 'error');
    expect(errors).toEqual([
      expect.objectContaining({ event: 'report-failed', lobby: code, error: expect.objectContaining({ message: 'The report tripped.' }) }),
      expect.objectContaining({ event: 'error', where: 'disconnect', lobby: code, report: null, error: expect.objectContaining({ message: 'The disconnect tripped.' }) }),
    ]);
    expect(logs.at(-1)).toEqual({ level: 'info', event: 'lobby-closed', lobby: code, reason: 'error' });
    expect(lobbies.count).toBe(0);
  });

  it('are logged without a report, and refused, when there is no lobby', () => {
    const logs: LogEntry[] = [];
    const lobbies = new Lobbies(new FakeHost(), { log: (entry) => logs.push(entry) });
    const client = greeted(lobbies, new FakeClient(7));
    vi.spyOn(Lobbies.prototype as unknown as { newSeed(): number }, 'newSeed').mockImplementation(() => {
      throw new Error('No seed.');
    });
    lobbies.receive(client, JSON.stringify({ type: 'create', name: 'Sam' }));
    expect(logs.at(-1)).toMatchObject({ level: 'error', event: 'error', where: 'message:create', lobby: null, report: null });
    expect(last(client.inbox, 'refused')).toEqual({ type: 'refused', request: 'create', reason: 'Something went wrong on the server.' });
  });
});

describe('game reports', () => {
  it('say where the game is, and match the fingerprint of the state they were made in', () => {
    const t = testMatch(8, [0]);
    timeOut(t);
    const report = matchReport(t.match, { version: '1.2.3', lobby: 'ABCDE' });
    expect(report).toMatchObject({ version: '1.2.3', source: 'server', lobby: 'ABCDE', seat: null, error: null, at: { stage: 1, round: 1, phase: 'fight', step: 'fight' } });
    expect(report.fingerprint).toBe(fingerprint(t.match.game.state));
    expect(report.fingerprint).toMatch(/^[0-9a-f]{16}$/);
  });

  it('are found in a report, an error log line and a page report the server logged', () => {
    const t = testMatch(8, [0]);
    const report = matchReport(t.match, { version: '1', lobby: 'ABCDE' });
    expect(findMatchReport(report)).toBe(report);
    expect(findMatchReport({ event: 'error', report })).toBe(report);
    expect(findMatchReport({ event: 'client-report', report: { source: 'game', match: null }, server: report })).toBe(report);
    expect(findMatchReport({ event: 'client-report', report: { source: 'game', match: null }, server: null })).toBeNull();
  });

  it("take the seat of the person whose page's report the server's came with", () => {
    const t = testMatch(8, [0, 3]);
    const report = matchReport(t.match, { version: '1', lobby: 'ABCDE' });
    expect(findMatchReport({ event: 'client-report', report: { source: 'game', seat: 3, match: null }, server: report })?.seat).toBe(3);
    expect(findMatchReport({ event: 'client-report', report: { source: 'game', seat: null, match: null }, server: report })?.seat).toBeNull();
    expect(findMatchReport({ event: 'error', report })?.seat).toBeNull();
  });

  it("never take a page's own record, only the server's", () => {
    const t = testMatch(8, [0]);
    const report = matchReport(t.match, { version: '1', lobby: 'ABCDE' });
    const made = { ...report, match: { ...report.match!, seed: 99 } };
    expect(findMatchReport({ event: 'client-report', report: made, server: null })).toBeNull();
    expect(findMatchReport({ event: 'client-report', report: made, server: report })?.match!.seed).toBe(report.match!.seed);
  });

  it("can't be played again from a record that isn't one", () => {
    const t = testMatch(8, [0]);
    const record = matchReport(t.match, { version: '1', lobby: 'ABCDE' }).match!;
    expect(() => replayRecord(record)).not.toThrow();
    for (const broken of [{ ...record, seed: 1.5 }, { ...record, people: null }, { ...record, connected: undefined }, { ...record, inputs: [{ kind: 'start' }] }, { ...record, inputs: [null] }]) {
      expect(() => replayRecord(broken as never)).toThrow('That is not a match record');
    }
  });
});
