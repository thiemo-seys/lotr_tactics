import type { Autopilot } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { LOBBY, TIMERS } from '../src/config.js';
import { Lobbies } from '../src/lobbies.js';
import type { Client } from '../src/lobby.js';
import type { MatchRecord } from '../src/match.js';
import { PROTOCOL_VERSION, type ServerMessage } from '../src/protocol.js';
import { fingerprint, replayRecord } from '../src/report.js';
import { FakeHost, last, testMatch, timeOut, type TestMatch } from './helpers.js';

const game = (t: TestMatch) => fingerprint(t.match.game.state);
const seatOf = (t: TestMatch, seat: number) => JSON.stringify(t.match.game.state.players[seat]);
const kinds = (t: TestMatch) => t.match.record().inputs.map((i) => i.kind);
const msLeft = (t: TestMatch, seat = 0) => t.match.view(seat).step.ms;
const at = (t: TestMatch) => [t.match.game.state.stage, t.match.game.state.round, t.match.stepKind];

function wait(t: TestMatch, seconds: number): void {
  t.host.wait(seconds);
  t.match.update();
}

function picksNow(t: TestMatch, seat: number): boolean {
  const council = t.match.game.state.council;
  return t.match.stepKind === 'council' && council !== null && council.groups[council.group]!.includes(seat) && !council.options.some((o) => o.pickedBy === seat);
}

function expectReplays(t: TestMatch): void {
  const record = JSON.parse(JSON.stringify(t.match.record())) as MatchRecord;
  const replay = replayRecord(record);
  expect(replay.error).toBeNull();
  expect(fingerprint(replay.match.game.state)).toBe(game(t));
  expect(replay.match.record()).toEqual(record);
  expect(replay.match.stepKind).toBe(t.match.stepKind);
}

describe('server-spec 5.2: a game with one person in it waits while they are away', () => {
  it('stands still, the seat untouched, and goes on with the time planning had left', () => {
    const t = testMatch(10, [0]);
    wait(t, 12);
    const before = game(t);
    t.match.setConnected(0, false);
    expect(t.match.waiting).toBe(true);
    for (let i = 0; i < 9; i++) wait(t, 60);
    expect([game(t), t.match.stepKind, kinds(t)]).toEqual([before, 'planning', ['start', 'connect']]);
    t.match.setConnected(0, true);
    expect(t.match.waiting).toBe(false);
    expect(last(t.inbox[0]!, 'state')!.state.step).toEqual({ kind: 'planning', ms: (TIMERS.planning - 12) * 1000 });
    wait(t, TIMERS.planning - 12 - 0.001);
    expect(t.match.stepKind).toBe('planning');
    wait(t, 0.001);
    expect(t.match.stepKind).toBe('fight');
    expectReplays(t);
  });

  it(`leaves at least ${TIMERS.rejoined} seconds to plan, and in a fight step the time it had left`, () => {
    const t = testMatch(10, [0]);
    wait(t, TIMERS.planning - 3);
    t.match.setConnected(0, false);
    wait(t, 100);
    t.match.setConnected(0, true);
    expect(msLeft(t)).toBe(TIMERS.rejoined * 1000);
    t.match.ready(0);
    wait(t, msLeft(t)! / 1000 - 3);
    t.match.setConnected(0, false);
    wait(t, 100);
    expect(t.match.stepKind).toBe('fight');
    t.match.setConnected(0, true);
    expect(last(t.inbox[0]!, 'state')!.state.step).toEqual({ kind: 'fight', ms: 3 * 1000 });
    expectReplays(t);
  });

  it("holds a Council's bots too, whose next pick comes as long after the return as it was away", () => {
    const t = testMatch(13, [0]);
    while (t.match.stepKind !== 'council') timeOut(t);
    const picked = () => t.match.game.state.council!.options.filter((o) => o.pickedBy !== null).length;
    wait(t, TIMERS.councilBotPick - 0.5);
    expect(picked()).toBe(0);
    t.match.setConnected(0, false);
    wait(t, 300);
    expect(picked()).toBe(0);
    t.match.setConnected(0, true);
    wait(t, 0.5 - 0.001);
    expect(picked()).toBe(0);
    wait(t, 0.001);
    expect(picked()).toBe(1);
    expectReplays(t);
  });

  it('waits for the last person once everyone else has left, whichever of the two comes first', () => {
    const left = testMatch(16, [0, 3]);
    left.match.leave(3);
    left.match.setConnected(0, false);
    expect(left.match.waiting).toBe(true);

    const away = testMatch(16, [0, 3]);
    away.match.setConnected(0, false);
    expect(away.match.waiting).toBe(false);
    wait(away, 5);
    away.match.leave(3);
    expect(away.match.waiting).toBe(true);
    wait(away, 200);
    expect(at(away)).toEqual([1, 1, 'planning']);
    away.match.setConnected(0, true);
    expect(msLeft(away)).toBe((TIMERS.planning - 5) * 1000);
    expectReplays(away);
  });

  it('waits for the last person playing once nobody is left watching', () => {
    const t = testMatch(16, [0, 3]);
    const out = (seat: number) => t.match.game.state.players[seat]!.placement !== null;
    t.match.setConnected(0, false);
    while (!out(3)) timeOut(t);
    if (out(0)) throw new Error('Both are out: take another seed.');
    expect(t.match.waiting).toBe(false);
    t.match.setConnected(3, false);
    expect(t.match.waiting).toBe(true);
    t.match.setConnected(3, true);
    expect(t.match.waiting).toBe(false);
    expectReplays(t);
  });

  it('waits from the end of the fight that leaves one person in the game, with everyone away', () => {
    const t = testMatch(16, [0, 3]);
    const out = (seat: number) => t.match.game.state.players[seat]!.placement !== null;
    t.match.setConnected(0, false);
    t.match.setConnected(3, false);
    while (!out(0) && !out(3)) timeOut(t);
    const last = out(0) ? 3 : 0;
    if (out(last)) throw new Error('Both are out: take another seed.');
    expect(t.match.waiting).toBe(true);
    const before = seatOf(t, last);
    wait(t, 300);
    expect(seatOf(t, last)).toBe(before);
    expectReplays(t);
  });

  it('ends planning on the return of someone who had pressed Ready, when they are the last it waits for', () => {
    const t = testMatch(16, [0, 3]);
    t.match.ready(0);
    t.match.setConnected(0, false);
    t.match.leave(3);
    wait(t, 100);
    expect(t.match.stepKind).toBe('planning');
    const seen = t.inbox[0]!.length;
    t.match.setConnected(0, true);
    expect(t.match.stepKind).toBe('fight');
    expect(t.inbox[0]!.slice(seen).map((m) => m.type)).toEqual(['round', 'state']);
    expectReplays(t);
  });

  it("doesn't wait for a person who is out: the bots finish the game", () => {
    const t = testMatch(16, [0]);
    while (t.match.game.state.players[0]!.placement === null) {
      if (t.match.stepKind === 'planning') t.match.ready(0);
      else timeOut(t);
    }
    if (t.match.isOver()) throw new Error('The game ended with the person: take another seed.');
    t.match.setConnected(0, false);
    expect(t.match.waiting).toBe(false);
    t.match.update();
    expect(t.match.isOver()).toBe(true);
  });
});

describe("server-spec 5.2: a game with other people goes on, and the seat's bot waits for planning to run out", () => {
  it('leaves the seat as it was through a short absence, though everyone else is Ready', () => {
    const t = testMatch(10, [0, 3]);
    wait(t, 5);
    const before = seatOf(t, 3);
    t.match.setConnected(3, false);
    t.match.ready(0);
    wait(t, TIMERS.planning - 5 - 0.001);
    expect([t.match.stepKind, seatOf(t, 3)]).toEqual(['planning', before]);
    t.match.setConnected(3, true);
    expect(last(t.inbox[3]!, 'state')!.state.step).toEqual({ kind: 'planning', ms: 1 });
    t.match.ready(3);
    expect(t.match.stepKind).toBe('fight');
    expectReplays(t);
  });

  it("has the bot plan as the time runs out, and from then on at once, so nobody waits for someone who is gone, until they rejoin", () => {
    const t = testMatch(10, [0, 3]);
    const before = seatOf(t, 3);
    t.match.setConnected(3, false);
    wait(t, TIMERS.planning);
    expect(t.match.stepKind).toBe('fight');
    expect(seatOf(t, 3)).not.toBe(before);
    expect(t.match.game.state.players[3]!.board.some((u) => u !== null)).toBe(true);
    t.match.ready(0);
    expect(at(t)).toEqual([1, 2, 'planning']);
    t.match.ready(0);
    expect(t.match.stepKind).toBe('fight');
    t.match.setConnected(3, true);
    const units = () => JSON.stringify([t.match.game.state.players[3]!.board, t.match.game.state.players[3]!.bench]);
    const asRejoined = units();
    t.match.ready(0);
    t.match.ready(3);
    expect([...at(t), units()]).toEqual([1, 3, 'planning', asRejoined]);
    t.match.ready(0);
    expect(t.match.stepKind).toBe('planning');
    expectReplays(t);
  });

  it("picks for them only as their Council turn's time runs out, which hands over no planning", () => {
    const t = testMatch(11, [0, 3]);
    while (!picksNow(t, 3)) {
      if (picksNow(t, 0)) t.match.act(0, { type: 'pick', option: t.match.game.state.council!.options.findIndex((o) => o.pickedBy === null) });
      else timeOut(t);
    }
    t.match.setConnected(3, false);
    const { options } = t.match.game.state.council!;
    wait(t, msLeft(t)! / 1000 - 0.001);
    expect(options.some((o) => o.pickedBy === 3)).toBe(false);
    wait(t, 0.001);
    expect(options.some((o) => o.pickedBy === 3)).toBe(true);
    while (t.match.stepKind !== 'planning') timeOut(t);
    const entered = seatOf(t, 3);
    t.match.ready(0);
    expect([t.match.stepKind, seatOf(t, 3)]).toEqual(['planning', entered]);
    expectReplays(t);
  });

  it("picks for people away in one Council group in the group's own order, lowest HP first", () => {
    let unlikeSeats = 0;
    for (let seed = 1; seed <= 40 && unlikeSeats < 3; seed++) {
      const t = testMatch(seed, [0, 1, 2, 3, 4, 5, 6, 7]);
      t.match.setConnected(7, false);
      while (t.match.stepKind !== 'council') timeOut(t);
      for (let seat = 0; seat < 7; seat++) t.match.setConnected(seat, false);
      const { groups, group } = t.match.game.state.council!;
      const order = [...groups[group]!];
      if (order.every((seat, i) => i === 0 || seat > order[i - 1]!)) continue;
      unlikeSeats++;
      const picked: number[] = [];
      const bots = (t.match as unknown as { autopilot: Autopilot }).autopilot.bots;
      for (const seat of order) {
        const pick = bots[seat]!.pick.bind(bots[seat]!);
        bots[seat]!.pick = (game) => {
          picked.push(seat);
          pick(game);
        };
      }
      wait(t, msLeft(t)! / 1000);
      expect(picked).toEqual(order);
    }
    expect(unlikeSeats).toBe(3);
  });

  it('keeps the Ready of someone who goes after it, and their board as they left it', () => {
    const t = testMatch(10, [0, 3]);
    t.match.ready(3);
    const before = seatOf(t, 3);
    t.match.setConnected(3, false);
    expect(seatOf(t, 3)).toBe(before);
    t.match.ready(0);
    expect(t.match.stepKind).toBe('fight');
    expectReplays(t);
  });

  it("doesn't hold up a fight step for someone who is away", () => {
    const t = testMatch(10, [0, 3]);
    t.match.ready(0);
    t.match.ready(3);
    t.match.ready(0);
    expect(t.match.stepKind).toBe('fight');
    t.match.setConnected(3, false);
    expect(at(t)).toEqual([1, 2, 'planning']);
  });
});

describe('server-spec 7: how long a lobby is kept with nobody connected', () => {
  class Page implements Client {
    readonly inbox: ServerMessage[] = [];

    constructor(private readonly lobbies: Lobbies) {
      this.say({ type: 'hello', protocol: PROTOCOL_VERSION });
    }

    send(message: ServerMessage): void {
      this.inbox.push(JSON.parse(JSON.stringify(message)) as ServerMessage);
    }

    say(message: object): void {
      this.lobbies.receive(this, JSON.stringify(message));
    }
  }

  function server() {
    const host = new FakeHost();
    const lobbies = new Lobbies(host);
    const pass = (seconds: number) => {
      host.wait(seconds);
      lobbies.update();
    };
    const alone = () => {
      const page = new Page(lobbies);
      page.say({ type: 'create', name: 'Frodo' });
      page.say({ type: 'start' });
      return page;
    };
    return { lobbies, pass, alone, page: () => new Page(lobbies) };
  }

  it(`keeps a game that waits for its one person ${LOBBY.waitSeconds} seconds, and gives them their seat back in it`, () => {
    const t = server();
    const page = t.alone();
    const { code, token } = last(page.inbox, 'joined')!;
    t.lobbies.disconnect(page);
    t.pass(0);
    t.pass(LOBBY.waitSeconds - 1);
    expect(t.lobbies.count).toBe(1);
    const back = t.page();
    back.say({ type: 'rejoin', code, token });
    expect(last(back.inbox, 'state')!.state.step).toEqual({ kind: 'planning', ms: TIMERS.planning * 1000 });
    t.lobbies.disconnect(back);
    t.pass(0);
    t.pass(LOBBY.waitSeconds);
    expect(t.lobbies.count).toBe(0);
  });

  it(`keeps one with other people in it, or one not started, ${LOBBY.idleSeconds} seconds`, () => {
    for (const started of [true, false]) {
      const t = server();
      const [a, b] = [t.page(), t.page()];
      a.say({ type: 'create', name: 'Frodo' });
      b.say({ type: 'join', code: last(a.inbox, 'joined')!.code, name: 'Sam' });
      if (started) a.say({ type: 'start' });
      for (const page of [a, b]) t.lobbies.disconnect(page);
      t.pass(0);
      t.pass(LOBBY.idleSeconds - 1);
      expect(t.lobbies.count).toBe(1);
      t.pass(1);
      expect(t.lobbies.count).toBe(0);
    }
  });

  it(`on a full server, a new lobby takes the place of the game left longest, once it has waited ${LOBBY.idleSeconds} seconds`, () => {
    const t = server();
    const first = t.alone();
    const second = t.alone();
    for (let i = 2; i < LOBBY.maxLobbies; i++) t.alone();
    const codes = [first, second].map((page) => last(page.inbox, 'joined')!);
    t.lobbies.disconnect(second);
    t.pass(0);
    t.pass(1);
    t.lobbies.disconnect(first);
    t.pass(0);
    t.pass(LOBBY.idleSeconds - 2);
    const late = t.page();
    late.say({ type: 'create', name: 'Late' });
    expect(last(late.inbox, 'refused')!.reason).toBe('The server is full. Try again later.');
    t.pass(2);
    late.say({ type: 'create', name: 'Late' });
    expect(last(late.inbox, 'joined')).toBeDefined();
    expect(t.lobbies.count).toBe(LOBBY.maxLobbies);
    const back = codes.map(({ code, token }) => {
      const page = t.page();
      page.say({ type: 'rejoin', code, token });
      return last(page.inbox, 'refused')?.reason ?? 'joined';
    });
    expect(back).toEqual(['joined', 'That lobby has closed.']);
  });

  it('never makes room with the game of someone who has just come back', () => {
    const t = server();
    const person = t.alone();
    for (let i = 1; i < LOBBY.maxLobbies; i++) t.alone();
    const { code, token } = last(person.inbox, 'joined')!;
    t.lobbies.disconnect(person);
    t.pass(0);
    t.pass(LOBBY.idleSeconds * 2);
    const back = t.page();
    back.say({ type: 'rejoin', code, token });
    const late = t.page();
    late.say({ type: 'create', name: 'Late' });
    expect(last(late.inbox, 'refused')!.reason).toBe('The server is full. Try again later.');
    back.say({ type: 'ready' });
    expect(last(back.inbox, 'state')!.state.step.kind).toBe('fight');
  });
});
