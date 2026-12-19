import { describe, expect, it } from 'vitest';
import { BOT, FIRST_GAME_BOT_TUNING, type Autopilot, type BotTuning } from '@lotr-tactics/sim';
import { TIMERS } from '../src/config.js';
import { Lobbies } from '../src/lobbies.js';
import { FIRST_GAME_ALONE, type Client } from '../src/lobby.js';
import { Match, type MatchInput, type MatchRecord } from '../src/match.js';
import { PROTOCOL_VERSION, type ServerMessage } from '../src/protocol.js';
import { fingerprint, replayRecord } from '../src/report.js';
import { FakeHost, last, testMatch, type TestMatch } from './helpers.js';

const IDLE = TIMERS.firstGameIdle;
const REJOIN = TIMERS.firstGameRejoin;

function firstGame(seed: number, testStart?: { stage: number; round: number; gold: number }): TestMatch {
  const host = new FakeHost();
  const inbox: ServerMessage[][] = Array.from({ length: 8 }, () => []);
  const people = Array.from({ length: 8 }, (_, seat) => seat === 0);
  const match = new Match({
    seed,
    people,
    connected: people,
    host,
    send: (seat, message) => inbox[seat]!.push(message),
    firstGame: true,
    ...(testStart === undefined ? {} : { testStart }),
  });
  match.start();
  return { match, host, inbox };
}

const step = (t: TestMatch) => t.match.view(0).step;
const inputs = (t: TestMatch): readonly MatchInput[] => t.match.record().inputs;
const kinds = (t: TestMatch) => inputs(t).map((i) => i.kind);

function wait(t: TestMatch, seconds: number): void {
  t.host.wait(seconds);
  t.match.update();
}

function personsTurn(t: TestMatch): boolean {
  const council = t.match.game.state.council;
  return t.match.stepKind === 'council' && council !== null && council.groups[council.group]!.includes(0) && !council.options.some((o) => o.pickedBy === 0);
}

function playOn(t: TestMatch): void {
  if (t.match.stepKind === 'planning' || t.match.stepKind === 'fight') {
    expect(t.match.ready(0).ok).toBe(true);
    return;
  }
  if (personsTurn(t)) {
    expect(t.match.act(0, { type: 'pick', option: t.match.game.state.council!.options.findIndex((o) => o.pickedBy === null) }).ok).toBe(true);
    return;
  }
  wait(t, step(t).ms! / 1000);
}

function toPersonsCouncilTurn(t: TestMatch): void {
  while (!personsTurn(t)) playOn(t);
}

const game = (t: TestMatch) => fingerprint(t.match.game.state);
const seat0 = (t: TestMatch) => JSON.stringify(t.match.game.state.players[0]);

function expectReplays(t: TestMatch): void {
  const record = JSON.parse(JSON.stringify(t.match.record())) as MatchRecord;
  const replay = replayRecord(record);
  expect(replay.error).toBeNull();
  expect(fingerprint(replay.match.game.state)).toBe(game(t));
  expect(replay.match.record()).toEqual(record);
  expect(replay.match.stepKind).toBe(t.match.stepKind);
}

function tunings(match: Match): BotTuning[] {
  const { autopilot } = match as unknown as { autopilot: Autopilot };
  return autopilot.bots.map((bot) => (bot as unknown as { tuning: BotTuning }).tuning);
}

class FakeClient implements Client {
  readonly inbox: ServerMessage[] = [];

  send(message: ServerMessage): void {
    this.inbox.push(JSON.parse(JSON.stringify(message)) as ServerMessage);
  }
}

function lobbies(chosenSeeds = false) {
  const host = new FakeHost();
  const all = new Lobbies(host, { chosenSeeds });
  const say = (client: Client, message: object | string) => all.receive(client, typeof message === 'string' ? message : JSON.stringify(message));
  const greet = () => {
    const client = new FakeClient();
    say(client, { type: 'hello', protocol: PROTOCOL_VERSION });
    return client;
  };
  return { host, lobbies: all, say, greet };
}

describe('server-spec 5.5: a first game waits for its person while they are connected', () => {
  it('waits in planning with ms null, with no timeout, until the person is Ready', () => {
    const t = firstGame(31);
    expect(last(t.inbox[0]!, 'state')!.state.step).toEqual({ kind: 'planning', ms: null });
    wait(t, IDLE / 2);
    expect([t.match.game.state.round, t.match.stepKind]).toEqual([1, 'planning']);
    expect(kinds(t)).toEqual(['start']);
    t.match.ready(0);
    expect(t.match.stepKind).toBe('fight');
  });

  it('waits in the fight step with ms null until the person has finished watching', () => {
    const t = firstGame(32);
    t.match.ready(0);
    expect(last(t.inbox[0]!, 'state')!.state.step).toEqual({ kind: 'fight', ms: null });
    wait(t, IDLE / 2);
    expect([t.match.game.state.round, t.match.stepKind]).toEqual([1, 'fight']);
    t.match.ready(0);
    expect([t.match.game.state.round, t.match.stepKind]).toEqual([2, 'planning']);
    expect(kinds(t)).toEqual(['start', 'ready', 'ready']);
  });

  it("waits in the person's Council turn while the bots in their group pick each councilBotPick", () => {
    const t = firstGame(33);
    toPersonsCouncilTurn(t);
    expect(step(t)).toEqual({ kind: 'council', ms: null });
    const council = () => t.match.game.state.council!;
    const group = council().groups[council().group]!;
    const bots = group.filter((seat) => seat !== 0 && !council().options.some((o) => o.pickedBy === seat));
    const picked = () => council().options.filter((o) => o.pickedBy !== null && o.pickedBy !== 0).length;
    const before = picked();
    for (let i = 0; i < bots.length; i++) wait(t, TIMERS.councilBotPick);
    expect(picked()).toBe(before + bots.length);
    wait(t, IDLE / 2);
    expect(personsTurn(t)).toBe(true);
    expect(kinds(t).slice(-bots.length - 1)).not.toContain('timeout');
    playOn(t);
    expect(personsTurn(t)).toBe(false);
  });

  it('plays to the end with a person who only says Ready and picks, never idle', () => {
    const t = firstGame(48);
    const out = () => t.match.game.state.players[0]!.placement !== null;
    for (let i = 0; i < 2000 && !out(); i++) playOn(t);
    expect(kinds(t).filter((kind) => kind === 'timeout').length).toBeLessThan(kinds(t).filter((kind) => kind === 'ready').length);
    while (!t.match.isOver()) t.match.update();
    expect(t.match.isOver()).toBe(true);
    expect(t.match.game.state.players.map((p) => p.placement).sort()).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it("runs a Council turn without the person on its timer, with ms counting down", () => {
    const t = firstGame(34);
    while (!(t.match.stepKind === 'council' && !t.match.game.state.council!.groups[t.match.game.state.council!.group]!.includes(0))) playOn(t);
    expect(step(t).ms).toBe(TIMERS.councilPick * 1000);
  });

  it('still picks a Gift offer left unpicked when planning ends', () => {
    const t = firstGame(35);
    while (!(t.match.stepKind === 'planning' && t.match.game.state.players[0]!.giftOffer !== null)) playOn(t);
    expect(step(t).ms).toBeNull();
    t.match.ready(0);
    expect(t.match.game.state.players[0]!.gifts).toHaveLength(1);
  });
});

describe('server-spec 5.5: a first game runs on its timers while the person is idle', () => {
  it(`treats the person as idle after firstGameIdle (${IDLE} s) in one step, with a timeout input, and the bot plans at once`, () => {
    const t = firstGame(37);
    wait(t, IDLE - 0.001);
    expect(t.match.stepKind).toBe('planning');
    wait(t, 0.001);
    expect(t.match.stepKind).toBe('fight');
    expect(kinds(t)).toEqual(['start', 'timeout']);
    expect(t.match.game.state.players[0]!.board.some((u) => u !== null)).toBe(true);
    expect(step(t).ms).not.toBeNull();
  });

  it('counts idle from the later of the step start and the last act', () => {
    const t = firstGame(38);
    wait(t, IDLE / 2);
    expect(t.match.act(0, { type: 'lock', locked: true }).ok).toBe(true);
    wait(t, IDLE - 1);
    expect(t.match.stepKind).toBe('planning');
    wait(t, 1);
    expect(t.match.stepKind).toBe('fight');
  });

  it("keeps an idle person's seat on its timers and bot, a fight step's Ready included, until their next act or planning Ready", () => {
    const t = firstGame(39);
    wait(t, IDLE);
    expect(t.match.stepKind).toBe('fight');
    t.match.ready(0);
    expect(t.match.stepKind).toBe('planning');
    expect(step(t).ms).toBe(TIMERS.planning * 1000);
    const boardBefore = t.match.game.state.players[0]!.board.filter((u) => u !== null).length;
    expect(boardBefore).toBeGreaterThan(0);
    expect(t.match.act(0, { type: 'lock', locked: true }).ok).toBe(true);
    expect(step(t)).toEqual({ kind: 'planning', ms: null });
    wait(t, TIMERS.planning * 2);
    expect(t.match.stepKind).toBe('planning');
    t.match.ready(0);
    expect(step(t)).toEqual({ kind: 'fight', ms: null });
  });

  it('comes back on a planning Ready, which also ends planning', () => {
    const t = firstGame(40);
    wait(t, IDLE);
    wait(t, step(t).ms! / 1000);
    expect(step(t).kind).toBe('planning');
    expect(step(t).ms).not.toBeNull();
    t.match.ready(0);
    expect(step(t)).toEqual({ kind: 'fight', ms: null });
  });

  it("idles in a Council turn: the seat's bot picks at once and the turn ends", () => {
    const t = firstGame(41);
    toPersonsCouncilTurn(t);
    const at = { stage: t.match.game.state.stage, round: t.match.game.state.round, group: t.match.game.state.council!.group };
    wait(t, IDLE);
    expect(inputs(t).at(-1)!.kind).toBe('timeout');
    const { council } = t.match.game.state;
    expect([t.match.game.state.stage, t.match.game.state.round, t.match.stepKind]).toEqual([at.stage, at.round, 'council']);
    expect(council!.group).toBe(at.group + 1);
    expect(council!.options.some((o) => o.pickedBy !== null && council!.groups[council!.group]!.includes(o.pickedBy))).toBe(false);
    expect(step(t).ms).toBe(TIMERS.councilPick * 1000);
    expect(council!.options.some((o) => o.pickedBy === 0)).toBe(true);
  });
});

describe('server-spec 5.2 and 5.5: a disconnect in a first game hands the seat to its bot only when the step’s time runs out', () => {
  it('leaves planning untouched, Gift offer and gold included, through a disconnect and a reconnect within the timer, with no bot action', () => {
    const t = firstGame(36);
    while (!(t.match.stepKind === 'planning' && t.match.game.state.players[0]!.giftOffer !== null)) playOn(t);
    t.host.wait(5);
    const before = { game: game(t), gold: t.match.game.state.players[0]!.gold, inputs: inputs(t).length };
    t.match.setConnected(0, false);
    expect(game(t)).toBe(before.game);
    expect(step(t).ms).toBe((TIMERS.planning + TIMERS.giftOffer - 5) * 1000);
    wait(t, 3);
    wait(t, 3);
    t.match.setConnected(0, true);
    expect(last(t.inbox[0]!, 'state')!.state.step).toEqual({ kind: 'planning', ms: null });
    wait(t, (TIMERS.planning + TIMERS.giftOffer) * 4);
    expect(t.match.stepKind).toBe('planning');
    expect(game(t)).toBe(before.game);
    expect(t.match.game.state.players[0]!.gold).toBe(before.gold);
    expect(t.match.game.state.players[0]!.giftOffer).not.toBeNull();
    expect(kinds(t).slice(before.inputs)).toEqual(['connect', 'connect']);
    expectReplays(t);
  });

  it("lets the seat's bot plan at the step's usual deadline while the person is still away, from then on only at each step's deadline, and waits again once they rejoin", () => {
    const t = firstGame(37);
    t.host.wait(5);
    const before = seat0(t);
    t.match.setConnected(0, false);
    expect(step(t).ms).toBe((TIMERS.planning - 5) * 1000);
    wait(t, TIMERS.planning - 5 - 0.001);
    expect([t.match.stepKind, seat0(t)]).toEqual(['planning', before]);
    wait(t, 0.001);
    expect(t.match.stepKind).toBe('fight');
    expect(kinds(t)).toEqual(['start', 'connect', 'timeout']);
    expect(t.match.game.state.players[0]!.board.some((u) => u !== null)).toBe(true);
    wait(t, step(t).ms! / 1000);
    expect([t.match.game.state.round, t.match.stepKind]).toEqual([2, 'planning']);
    const entered = seat0(t);
    expect(step(t).ms).toBe(TIMERS.planning * 1000);
    wait(t, TIMERS.planning - 0.001);
    expect(seat0(t)).toBe(entered);
    wait(t, 0.001);
    expect(t.match.stepKind).toBe('fight');
    expect(seat0(t)).not.toBe(entered);
    expect(kinds(t)).toEqual(['start', 'connect', 'timeout', 'timeout', 'timeout']);
    t.match.setConnected(0, true);
    expect(last(t.inbox[0]!, 'state')!.state.step).toEqual({ kind: 'fight', ms: null });
    wait(t, IDLE / 2);
    expect(t.match.stepKind).toBe('fight');
    expectReplays(t);
  });

  it(`gives a disconnect firstGameRejoin (${REJOIN} s) when the step's deadline has passed or is nearer, and a reconnect restarts the idle count`, () => {
    const t = firstGame(38);
    wait(t, IDLE - 5);
    const before = game(t);
    t.match.setConnected(0, false);
    expect(step(t).ms).toBe(REJOIN * 1000);
    wait(t, REJOIN - 0.001);
    expect([t.match.stepKind, game(t)]).toEqual(['planning', before]);
    t.match.setConnected(0, true);
    expect(step(t)).toEqual({ kind: 'planning', ms: null });
    wait(t, IDLE - 0.001);
    expect([t.match.stepKind, game(t)]).toEqual(['planning', before]);
    t.match.setConnected(0, false);
    wait(t, REJOIN);
    expect(t.match.stepKind).toBe('fight');
    expect(game(t)).not.toBe(before);
    expect(kinds(t)).toEqual(['start', 'connect', 'connect', 'connect', 'timeout']);
    t.match.setConnected(0, true);
    expect(step(t)).toEqual({ kind: 'fight', ms: null });
    expectReplays(t);
  });

  it("waits out the rejoin time from a disconnect a moment before the step's deadline", () => {
    const t = firstGame(39);
    t.host.wait(TIMERS.planning - 2);
    const before = game(t);
    t.match.setConnected(0, false);
    expect(step(t).ms).toBe(REJOIN * 1000);
    wait(t, 2);
    wait(t, REJOIN - 2 - 0.001);
    expect([t.match.stepKind, game(t)]).toEqual(['planning', before]);
    wait(t, 0.001);
    expect(t.match.stepKind).toBe('fight');
    expectReplays(t);
  });

  it("keeps the person's Council turn through a disconnect while the bots in their group pick each councilBotPick, and the seat's bot picks at the turn's deadline", () => {
    const t = firstGame(41);
    toPersonsCouncilTurn(t);
    const council = () => t.match.game.state.council!;
    const at = { round: t.match.game.state.round, group: council().group };
    const bots = council().groups[at.group]!.filter((seat) => seat !== 0 && !council().options.some((o) => o.pickedBy === seat));
    t.match.setConnected(0, false);
    expect(personsTurn(t)).toBe(true);
    for (let i = 0; i < bots.length; i++) wait(t, TIMERS.councilBotPick);
    expect(bots.every((seat) => council().options.some((o) => o.pickedBy === seat))).toBe(true);
    expect(personsTurn(t)).toBe(true);
    t.match.setConnected(0, true);
    expect(step(t)).toEqual({ kind: 'council', ms: null });
    wait(t, IDLE / 2);
    expect(personsTurn(t)).toBe(true);
    const away = inputs(t).length;
    t.match.setConnected(0, false);
    expect(step(t).ms).toBe(REJOIN * 1000);
    wait(t, REJOIN - 0.001);
    expect(personsTurn(t)).toBe(true);
    wait(t, 0.001);
    expect(kinds(t).slice(away)).toEqual(['connect', 'timeout']);
    expect([t.match.game.state.round, t.match.stepKind, council().group]).toEqual([at.round, 'council', at.group + 1]);
    expect(council().options.some((o) => o.pickedBy === 0)).toBe(true);
    expectReplays(t);
  });

  it('leaves an idle person’s seat with its bot through a disconnect and a reconnect, on the usual timers, until their next act', () => {
    const t = firstGame(40);
    wait(t, IDLE);
    expect(t.match.stepKind).toBe('fight');
    t.match.setConnected(0, false);
    expect(step(t).ms).not.toBeNull();
    wait(t, step(t).ms! / 1000);
    expect(t.match.stepKind).toBe('planning');
    expect(step(t).ms).toBe(TIMERS.planning * 1000);
    t.match.setConnected(0, true);
    expect(step(t).ms).toBe(TIMERS.planning * 1000);
    wait(t, TIMERS.planning);
    expect(t.match.stepKind).toBe('fight');
    expect(t.match.act(0, { type: 'lock', locked: true }).ok).toBe(true);
    expect(step(t)).toEqual({ kind: 'fight', ms: null });
    expectReplays(t);
  });
});

describe('server-spec 5.5: the first game’s bots', () => {
  it('play the 7 bot seats by the first game’s numbers and the person’s seat by the usual ones', () => {
    const seats = tunings(firstGame(42).match);
    expect(seats[0]).toBe(BOT);
    expect(seats.slice(1)).toEqual(Array.from({ length: 7 }, () => FIRST_GAME_BOT_TUNING));
    seats.slice(1).forEach((tuning) => expect(tuning).toBe(FIRST_GAME_BOT_TUNING));
    expect(tunings(testMatch(42, [0]).match).every((tuning) => tuning === BOT)).toBe(true);
  });

  it('play a test start with the same numbers, up to its round', () => {
    const t = firstGame(43, { stage: 3, round: 2, gold: 20 });
    expect([t.match.game.state.stage, t.match.game.state.round, step(t)]).toEqual([3, 2, { kind: 'planning', ms: null }]);
    expect(t.match.record().testStart).toEqual({ stage: 3, round: 2, gold: 20 });
  });
});

describe('server-spec 6: MatchView.firstGame', () => {
  it('says whether the game is a first game, and the first game’s view hides what every view hides', () => {
    const t = firstGame(44);
    const view = last(t.inbox[0]!, 'state')!.state;
    expect(view.firstGame).toBe(true);
    expect(testMatch(44, [0]).match.view(0).firstGame).toBe(false);
    for (const p of view.players) {
      for (const hidden of ['shop', 'shopLocked', 'xp', 'giftOffer', 'giftRerolled']) expect(p).not.toHaveProperty(hidden);
    }
    const json = JSON.stringify(view);
    expect(json).not.toContain('pool');
    expect(json).not.toContain('seed');
    expect(Object.keys(view).sort()).toEqual(['council', 'firstGame', 'me', 'phase', 'players', 'ready', 'ring', 'round', 'stage', 'step', 'type', 'you']);
  });

  it('keeps ms for every step of a game that isn’t a first game', () => {
    const t = testMatch(45, [0]);
    expect(step(t)).toEqual({ kind: 'planning', ms: TIMERS.planning * 1000 });
    t.match.ready(0);
    expect(step(t).ms).not.toBeNull();
  });
});

describe('server-spec 8: create.firstGame and join', () => {
  it('makes a first game whose lobby refuses every join, before and after the start', () => {
    const { say, greet } = lobbies();
    const person = greet();
    say(person, { type: 'create', name: 'Frodo', firstGame: true });
    const code = last(person.inbox, 'joined')!.code;
    const other = greet();
    say(other, { type: 'join', code, name: 'Sam' });
    expect(last(other.inbox, 'refused')).toEqual({ type: 'refused', request: 'join', reason: FIRST_GAME_ALONE });
    expect(FIRST_GAME_ALONE).toBe('That game is for one person.');
    say(person, { type: 'start' });
    expect(last(person.inbox, 'state')!.state).toMatchObject({ firstGame: true, step: { kind: 'planning', ms: null } });
    expect(last(person.inbox, 'lobby')!.lobby.seats.map((s) => s.kind)).toEqual(['person', ...Array.from({ length: 7 }, () => 'bot')]);
    const late = greet();
    say(late, { type: 'join', code, name: 'Merry' });
    expect(last(late.inbox, 'refused')!.reason).toBe(FIRST_GAME_ALONE);
    expect(late.inbox.some((m) => m.type === 'joined')).toBe(false);
  });

  it('makes a usual game for firstGame false or left out', () => {
    for (const create of [{ type: 'create', name: 'Frodo', firstGame: false }, { type: 'create', name: 'Frodo' }]) {
      const { say, greet } = lobbies();
      const person = greet();
      say(person, create);
      say(person, { type: 'start' });
      expect(last(person.inbox, 'state')!.state).toMatchObject({ firstGame: false, step: { kind: 'planning', ms: TIMERS.planning * 1000 } });
    }
  });

  it('refuses a malformed firstGame as malformed, opening no lobby', () => {
    for (const firstGame of ['yes', 1, 0, null, {}, []]) {
      const { lobbies: all, say, greet } = lobbies();
      const person = greet();
      say(person, { type: 'create', name: 'Frodo', firstGame });
      expect(last(person.inbox, 'refused')).toEqual({ type: 'refused', request: 'unknown', reason: "That message isn't understood." });
      expect(all.count).toBe(0);
    }
  });

  it('takes a seed and a test start with it only on a server that takes chosen seeds', () => {
    const refused = lobbies();
    const person = refused.greet();
    refused.say(person, { type: 'create', name: 'Frodo', firstGame: true, seed: '7' });
    expect(last(person.inbox, 'refused')!.reason).toBe("This server doesn't take chosen seeds.");
    const allowed = lobbies(true);
    const client = allowed.greet();
    allowed.say(client, { type: 'create', name: 'Frodo', firstGame: true, seed: '7', testStart: { stage: 3, round: 2, gold: 50 } });
    allowed.say(client, { type: 'start' });
    const state = last(client.inbox, 'state')!.state;
    expect([state.firstGame, state.stage, state.round, state.step]).toEqual([true, 3, 2, { kind: 'planning', ms: null }]);
    const report = allowed.lobbies.report(last(client.inbox, 'joined')!.code)!;
    expect(report.match).toMatchObject({ seed: '7', firstGame: true, testStart: { stage: 3, round: 2, gold: 50 } });
  });
});

describe('server-spec 13.1: a first game’s record', () => {
  it('notes a first game, and only a first game', () => {
    expect(firstGame(46).match.record().firstGame).toBe(true);
    expect(testMatch(46, [0]).match.record()).not.toHaveProperty('firstGame');
  });

  it('plays the same game again, through waiting, a disconnect, idling and coming back', () => {
    const t = firstGame(47);
    t.host.wait(3);
    t.match.ready(0);
    wait(t, 2);
    t.match.ready(0);
    t.host.wait(1);
    t.match.setConnected(0, false);
    wait(t, TIMERS.planning);
    wait(t, step(t).ms! / 1000);
    t.match.setConnected(0, true);
    wait(t, IDLE);
    wait(t, step(t).ms! / 1000);
    t.match.act(0, { type: 'lock', locked: false });
    for (let i = 0; i < 40 && !t.match.isOver(); i++) {
      t.host.wait(1.3);
      playOn(t);
    }
    const record = JSON.parse(JSON.stringify(t.match.record())) as MatchRecord;
    expect(record.inputs.filter((i) => i.kind === 'timeout').length).toBeGreaterThanOrEqual(3);
    const replay = replayRecord(record);
    expect(replay.error).toBeNull();
    expect(fingerprint(replay.match.game.state)).toBe(fingerprint(t.match.game.state));
    expect(replay.match.record()).toEqual(record);
    expect(replay.match.view(0).step.kind).toBe(t.match.stepKind);
    expect(replay.match.view(0).firstGame).toBe(true);
    const half = Math.floor(record.inputs.length / 2);
    const partway = replayRecord(record, half);
    expect(partway.match.record().inputs).toEqual(record.inputs.slice(0, half));
  });
});
