import { describe, expect, it } from 'vitest';
import { TICKS_PER_SECOND, type CombatEvent } from '@lotr-tactics/sim';
import { TIMERS, fightLeadSeconds, giftTurns, longestShown } from '../src/config.js';
import { Match, type MatchRecord } from '../src/match.js';
import { fingerprint, replayRecord } from '../src/report.js';
import type { ServerMessage } from '../src/protocol.js';
import { FakeHost, last, testMatch, timeOut, type TestMatch } from './helpers.js';

function freeOption(t: TestMatch): number {
  return t.match.game.state.council!.options.findIndex((o) => o.pickedBy === null);
}

/** Plays 1-1 out on the timers and returns the match at 1-2 planning. */
function toPlanning(seed: number, people = [0]): TestMatch {
  const t = testMatch(seed, people);
  timeOut(t);
  timeOut(t);
  expect([t.match.game.state.round, t.match.stepKind]).toEqual([2, 'planning']);
  return t;
}

/** Plays on with the timers to the first Council, at 2-4, until it is seat 0's group's turn. */
function toCouncilTurn(seed: number): TestMatch {
  const t = testMatch(seed, [0]);
  const turn = () => t.match.stepKind === 'council' && t.match.game.state.council!.groups[t.match.game.state.council!.group]!.includes(0);
  while (!turn()) timeOut(t);
  expect([t.match.game.state.stage, t.match.game.state.round]).toEqual([2, 4]);
  return t;
}

describe('a fight’s lead-in', () => {
  const gift = (team: 'A' | 'B', tick = 0): CombatEvent => ({ type: 'gift', tick, team, gift: 'beorns-honey', units: [] });

  it('gives each side’s Gifts a turn after the still board, as long as the side with the most', () => {
    expect(giftTurns([])).toBe(0);
    expect(fightLeadSeconds([])).toBe(TIMERS.fightLead);
    const events = [gift('A'), gift('B'), gift('B'), gift('B')];
    expect(giftTurns(events)).toBe(3);
    expect(fightLeadSeconds(events)).toBe(TIMERS.fightLead + 3 * TIMERS.giftTurn);
  });

  it('makes the fight step as long as the longest fight with its own lead-in', () => {
    const fight = (finalTick: number, events: CombatEvent[]) => ({ result: { finalTick, events } });
    // The shorter fight has two Gift turns more, which make it the longer to watch.
    const fights = [fight(30 * TICKS_PER_SECOND, []), fight(29 * TICKS_PER_SECOND, [gift('A'), gift('A')])];
    expect(longestShown(fights)).toBe(TIMERS.fightLead + 2 * TIMERS.giftTurn + 29);
    expect(longestShown([])).toBe(0);
  });
});

describe('Match steps', () => {
  it('starts at 1-1 planning with the starting kits and a shop, the bots having planned, and a timer for the people', () => {
    const t = testMatch(1, [0]);
    const view = last(t.inbox[0]!, 'state')!.state;
    expect([view.stage, view.round, view.type, view.step]).toEqual([1, 1, 'pve', { kind: 'planning', ms: TIMERS.planning * 1000 }]);
    expect(view.council).toBeNull();
    expect(view.me.bench.filter((u) => u !== null)).toHaveLength(1);
    expect(view.me.items).toHaveLength(1);
    expect(view.me.shop.every((id) => id !== null)).toBe(true);
    expect(view.me.gold).toBe(3);
    // The bots have put their units on the board.
    for (const p of t.match.game.state.players.slice(1)) expect(p.board.filter((u) => u !== null).length).toBeGreaterThanOrEqual(1);
    // Bots get no messages.
    expect(t.inbox[1]).toEqual([]);
  });

  it('fights 1-1 once the person is Ready', () => {
    const t = testMatch(15, [0]);
    expect(t.match.ready(0).ok).toBe(true);
    expect([t.match.game.state.round, t.match.stepKind]).toEqual([1, 'fight']);
    expect(last(t.inbox[0]!, 'round')!.round.fights.length).toBeGreaterThan(0);
  });

  it('moves on to 1-2 planning, with the bots having planned', () => {
    const start = testMatch(2, [0]);
    // Bots buy a unit at 1-1 with their 3 gold; the person still has theirs.
    for (const p of start.match.game.state.players.slice(1)) expect(p.gold).toBeLessThan(3);
    expect(start.match.view(0).me.gold).toBe(3);
    const t = toPlanning(2);
    const view = last(t.inbox[0]!, 'state')!.state;
    expect([view.stage, view.round, view.step]).toEqual([1, 2, { kind: 'planning', ms: TIMERS.planning * 1000 }]);
  });

  it('picks for a person whose Council time runs out', () => {
    const t = toCouncilTurn(3);
    const { options, group } = t.match.game.state.council!;
    expect(t.match.view(0).step).toEqual({ kind: 'council', ms: TIMERS.councilPick * 1000 });
    t.host.wait(TIMERS.councilPick - 1);
    t.match.update();
    expect(t.match.game.state.council?.group).toBe(group);
    expect(options.some((o) => o.pickedBy === 0)).toBe(false);
    t.host.wait(1);
    t.match.update();
    expect(options.some((o) => o.pickedBy === 0)).toBe(true);
  });

  it("lets a person pick in their group's turn", () => {
    const t = toCouncilTurn(16);
    const { options } = t.match.game.state.council!;
    const option = freeOption(t);
    expect(t.match.act(0, { type: 'pick', option }).ok).toBe(true);
    expect(options[option]!.pickedBy).toBe(0);
  });

  it('runs the fights when planning ends, then waits for the longest fight and the results', () => {
    const t = toPlanning(4);
    t.host.wait(TIMERS.planning);
    t.match.update();
    expect(t.match.stepKind).toBe('fight');
    const round = last(t.inbox[0]!, 'round')!.round;
    expect([round.stage, round.round]).toEqual([1, 2]);
    // The round comes just before the fight step's state.
    expect(t.inbox[0]!.at(-1)!.type).toBe('state');
    // No Gifts yet in round 1-2, so each fight's lead-in is the still board alone.
    const longest = TIMERS.fightLead + Math.max(...round.fights.map((f) => f.result.finalTick)) / TICKS_PER_SECOND;
    const seconds = longest + TIMERS.fightHold + TIMERS.results + TIMERS.slack;
    const ms = Math.ceil(seconds * 1000);
    expect(t.match.view(0).step.ms).toBe(ms);
    t.host.wait((ms - 1) / 1000);
    t.match.update();
    expect(t.match.stepKind).toBe('fight');
    t.host.wait(0.001);
    t.match.update();
    expect([t.match.stepKind, t.match.game.state.stage, t.match.game.state.round]).toEqual(['planning', 1, 3]);
  });

  it('lets people shop during a fight step, but not change the board, and starts the next round after it', () => {
    const t = toPlanning(5);
    timeOut(t);
    expect(t.match.stepKind).toBe('fight');
    const view = last(t.inbox[0]!, 'state')!.state;
    expect([view.stage, view.round, view.phase]).toEqual([1, 2, 'fight']);
    const p = t.match.game.state.players[0]!;
    const gold = p.gold;
    const sent = t.inbox[0]!.length;
    expect(t.match.act(0, { type: 'reroll' })).toEqual({ ok: true });
    expect(p.gold).toBe(gold - 2);
    // Everyone sees it at once.
    expect(t.inbox[0]!.length).toBe(sent + 1);
    expect(last(t.inbox[0]!, 'state')!.state.me.gold).toBe(gold - 2);
    // A board place is refused whether or not a unit stands there.
    expect(t.match.act(0, { type: 'sell', from: { col: 3, row: 3 } })).toEqual({ ok: false, reason: 'Units on the board are fighting.' });
    timeOut(t);
    expect([t.match.stepKind, t.match.game.state.stage, t.match.game.state.round]).toEqual(['planning', 1, 3]);
  });

  it('refuses Ready in a Council', () => {
    const t = toCouncilTurn(6);
    expect(t.match.ready(0).ok).toBe(false);
  });
});

describe('Ready votes', () => {
  it('gives planning more time while a person has a Gift offer', () => {
    const t = testMatch(25, [0]);
    while (!(t.match.game.state.stage === 2 && t.match.stepKind === 'planning')) timeOut(t);
    expect(t.match.view(0).step.ms).toBe((TIMERS.planning + TIMERS.giftOffer) * 1000);
    expect(t.match.act(0, { type: 'gift', option: 0 }).ok).toBe(true);
    timeOut(t);
    timeOut(t);
    expect([t.match.game.state.round, t.match.stepKind]).toEqual([2, 'planning']);
    expect(t.match.view(0).step.ms).toBe(TIMERS.planning * 1000);
  });

  it('ends planning once every connected person is Ready', () => {
    const t = toPlanning(7, [0, 3]);
    expect(t.match.ready(0).ok).toBe(true);
    expect(t.match.stepKind).toBe('planning');
    expect(last(t.inbox[3]!, 'state')!.state.ready).toEqual([0]);
    t.match.ready(3);
    expect(t.match.stepKind).toBe('fight');
    // Ready resets for the fight step, where it means "finished watching".
    expect(t.match.view(0).ready).toEqual([]);
    t.match.ready(0);
    t.match.ready(3);
    expect(t.match.stepKind).toBe('planning');
  });

  it("doesn't wait for people who are disconnected", () => {
    const t = toPlanning(8, [0, 3]);
    t.match.ready(0);
    t.match.setConnected(3, false);
    expect(t.match.stepKind).toBe('fight');
  });

  it('runs on its timers when nobody is connected', () => {
    const t = toPlanning(9);
    t.match.setConnected(0, false);
    expect(t.match.stepKind).toBe('planning');
    t.host.wait(TIMERS.planning);
    t.match.update();
    expect(t.match.stepKind).toBe('fight');
  });
});

describe('Seats', () => {
  it("plays a disconnected person's seat with its bot, until they rejoin", () => {
    const t = testMatch(10, [0]);
    expect(t.match.game.state.players[0]!.gold).toBe(3);
    t.match.setConnected(0, false);
    // The bot plans at once: it buys a unit with the seat's 3 gold.
    expect(t.match.game.state.players[0]!.gold).toBeLessThan(3);
    t.inbox[0]!.length = 0;
    timeOut(t);
    expect(t.inbox[0]).toEqual([]);
    t.match.setConnected(0, true);
    // Rejoining mid-fight sends the round, then the state.
    expect(t.inbox[0]!.map((m) => m.type)).toEqual(['round', 'state']);
    // The bot leaves the seat alone from now on: 1-2 brings only its income, 3 gold.
    const before = t.match.view(0).me;
    timeOut(t);
    expect([t.match.stepKind, t.match.game.state.round]).toEqual(['planning', 2]);
    const after = t.match.view(0).me;
    expect(after.gold).toBe(before.gold + 3);
    expect([after.bench, after.board]).toEqual([before.bench, before.board]);
  });

  it('lets the bot pick for a person who disconnects in their Council turn', () => {
    const t = toCouncilTurn(11);
    const { options } = t.match.game.state.council!;
    const time = t.host.time;
    t.match.setConnected(0, false);
    // The bot picked at once, without waiting for the timer.
    expect(t.host.time).toBe(time);
    expect(options.some((o) => o.pickedBy === 0)).toBe(true);
  });

  it('plays the rest of the game in updates once the last person leaves, not in the leave', () => {
    const t = toPlanning(12);
    t.match.leave(0);
    expect(t.match.isOver()).toBe(false);
    expect(t.match.isFinishing()).toBe(true);
    t.match.update();
    expect(t.match.isOver()).toBe(true);
    const places = t.match.game.state.players.map((p) => p.placement).sort();
    expect(places).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('stops between steps at its deadline, and ends the same as when it plays on at once', () => {
    const atOnce = toPlanning(12);
    atOnce.match.leave(0);
    atOnce.match.update();

    const sliced = toPlanning(12);
    sliced.match.leave(0);
    const { host, match } = sliced;
    // Nothing is played once the deadline has come.
    const turn = match.game.state.turn;
    match.update(host.time);
    expect(match.game.state.turn).toBe(turn);
    // A clock that moves on a millisecond each time it is read, so each update plays a step or so.
    host.now = () => ++host.time;
    let updates = 0;
    while (!match.isOver() && updates++ < 1000) match.update(host.time + 2);
    expect(updates).toBeGreaterThan(20);
    expect(match.isOver()).toBe(true);
    expect(match.game.state.players.map((p) => p.placement)).toEqual(atOnce.match.game.state.players.map((p) => p.placement));
  });

  it('sends a person who is out the standings but not the fights while the bots finish the game', () => {
    const t = testMatch(13, [0]);
    let steps = 0;
    while (t.match.game.state.players[0]!.placement === null && steps++ < 500) {
      if (t.match.stepKind === 'council') timeOut(t);
      else t.match.ready(0);
    }
    expect(t.match.isFinishing()).toBe(true);
    const seen = t.inbox[0]!.length;
    t.match.update(t.host.time + 1);
    const finishing = t.inbox[0]!.slice(seen);
    expect(finishing.some((m) => m.type === 'round')).toBe(false);
    expect(last(finishing, 'state')!.state.step).toEqual({ kind: 'over', ms: null });
  });

  it('sends a person who is out and rejoins in a fight step the state but not the round while the bots finish', () => {
    const t = testMatch(13, [0]);
    let steps = 0;
    while (t.match.game.state.players[0]!.placement === null && steps++ < 500) {
      if (t.match.stepKind === 'council') timeOut(t);
      else t.match.ready(0);
    }
    // A clock that moves on a millisecond each time it is read, so each update plays a step.
    t.host.now = () => ++t.host.time;
    while (t.match.stepKind !== 'fight' && !t.match.isOver()) t.match.update(t.host.time + 2);
    expect([t.match.stepKind, t.match.isFinishing()]).toEqual(['fight', true]);
    t.match.setConnected(0, false);
    const seen = t.inbox[0]!.length;
    t.match.setConnected(0, true);
    const rejoined = t.inbox[0]!.slice(seen);
    expect(rejoined.map((m) => m.type)).toEqual(['state']);
  });

  it('plays to the end with a person who never does anything but say Ready', () => {
    const t = testMatch(13, [0]);
    let steps = 0;
    while (!t.match.isOver() && steps++ < 500) {
      if (t.match.stepKind === 'council') timeOut(t);
      else if (t.match.game.state.players[0]!.placement === null) t.match.ready(0);
      // Out of the game, the person watches their last fight on the timer.
      else timeOut(t);
    }
    expect(t.match.isOver()).toBe(true);
    const over = last(t.inbox[0]!, 'state')!.state;
    expect(over.step).toEqual({ kind: 'over', ms: null });
    expect(over.players.map((p) => p.placement).sort()).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('is the same for the same seed and the same actions', () => {
    const play = () => {
      const t = toPlanning(14, [0, 5]);
      for (let i = 0; i < 12 && !t.match.isOver(); i++) {
        if (t.match.stepKind === 'planning') t.match.act(0, { type: 'buy', slot: 0 });
        timeOut(t);
      }
      return JSON.stringify(t.match.view(0));
    };
    expect(play()).toBe(play());
  });
});

describe('Test starts', () => {
  function testStartMatch(seed: number, testStart: { stage: number; round: number; gold: number }): TestMatch {
    const host = new FakeHost();
    const inbox: ServerMessage[][] = Array.from({ length: 8 }, () => []);
    const people = Array.from({ length: 8 }, (_, seat) => seat === 0);
    const match = new Match({ seed, people, connected: people, host, send: (seat, message) => inbox[seat]!.push(message), testStart });
    match.start();
    return { match, host, inbox };
  }

  it('plays every seat with bots up to the round, then gives each person the gold', () => {
    const plain = testStartMatch(3, { stage: 3, round: 2, gold: 0 });
    const t = testStartMatch(3, { stage: 3, round: 2, gold: 50 });
    const view = last(t.inbox[0]!, 'state')!.state;
    expect([view.stage, view.round, view.step.kind]).toEqual([3, 2, 'planning']);
    // The person's seat was played: it has units, and only it got the extra gold.
    expect(t.match.game.state.players[0]!.board.some((u) => u !== null)).toBe(true);
    expect(t.match.game.state.players[0]!.gold).toBe(plain.match.game.state.players[0]!.gold + 50);
    expect(t.match.game.state.players.slice(1).map((p) => p.gold)).toEqual(plain.match.game.state.players.slice(1).map((p) => p.gold));
  });

  it('stops at a Council round in its Council', () => {
    const t = testStartMatch(4, { stage: 2, round: 4, gold: 10 });
    expect([t.match.game.state.stage, t.match.game.state.round, t.match.stepKind]).toEqual([2, 4, 'council']);
  });

  it('starts at once when the round is 1-1', () => {
    const t = testStartMatch(5, { stage: 1, round: 1, gold: 20 });
    const view = last(t.inbox[0]!, 'state')!.state;
    expect([view.stage, view.round, view.me.gold]).toEqual([1, 1, 23]);
  });

  it('is over, granting no gold, when the game ends before the round', () => {
    const plain = testStartMatch(6, { stage: 99, round: 1, gold: 0 });
    const t = testStartMatch(6, { stage: 99, round: 1, gold: 50 });
    expect(t.match.isOver()).toBe(true);
    expect(last(t.inbox[0]!, 'state')!.state.step.kind).toBe('over');
    expect(t.match.game.state.players.map((p) => p.gold)).toEqual(plain.match.game.state.players.map((p) => p.gold));
  });
  it('is kept in the record, so a replay starts at the same round', () => {
    const t = testStartMatch(7, { stage: 3, round: 2, gold: 50 });
    const record = JSON.parse(JSON.stringify(t.match.record())) as MatchRecord;
    expect(record.testStart).toEqual({ stage: 3, round: 2, gold: 50 });
    expect(fingerprint(replayRecord(record).match.game.state)).toBe(fingerprint(t.match.game.state));
  });
});

describe('Bots in a Council', () => {
  /** Plays on with the timers until a Council turn starts, at 2-4, with no option taken yet. */
  function toCouncil(seed: number): TestMatch {
    const t = testMatch(seed, [0]);
    while (t.match.stepKind !== 'council') timeOut(t);
    expect([t.match.game.state.stage, t.match.game.state.round]).toEqual([2, 4]);
    return t;
  }

  const picked = (t: TestMatch, seat: number) => t.match.game.state.council!.options.some((o) => o.pickedBy === seat);

  it("pick one by one, in the group's order, each after its time, while a person is in the game", () => {
    const t = toCouncil(21);
    const council = t.match.game.state.council!;
    const bots = council.groups[0]!.filter((seat) => seat !== 0);
    expect(bots.length).toBeGreaterThan(0);
    expect(council.options.every((o) => o.pickedBy === null)).toBe(true);
    for (let i = 0; i < bots.length; i++) {
      t.host.wait(TIMERS.councilBotPick - 0.001);
      t.match.update();
      expect(picked(t, bots[i]!)).toBe(false);
      t.host.wait(0.001);
      t.match.update();
      expect(picked(t, bots[i]!)).toBe(true);
      for (const later of bots.slice(i + 1)) expect(picked(t, later)).toBe(false);
    }
  });

  it("let the person see each bot's pick as it comes", () => {
    const t = toCouncil(22);
    const before = t.inbox[0]!.length;
    t.host.wait(TIMERS.councilBotPick);
    t.match.update();
    const view = last(t.inbox[0]!, 'state')!.state;
    expect(t.inbox[0]!.length).toBe(before + 1);
    expect(view.council!.options.filter((o) => o.pickedBy !== null)).toHaveLength(1);
  });

  it('start the next group once the bots complete theirs', () => {
    const t = toCouncil(23);
    // The person, with the lowest HP, picks in the first group; the second has only bots.
    expect(t.match.game.state.council!.groups[0]).toContain(0);
    expect(t.match.act(0, { type: 'pick', option: freeOption(t) }).ok).toBe(true);
    t.host.wait(TIMERS.councilBotPick * 3);
    t.match.update();
    expect(t.match.game.state.council!.group).toBe(1);
    t.host.wait(TIMERS.councilBotPick * 2);
    t.match.update();
    expect(t.match.game.state.council!.group).toBe(2);
    expect(t.match.view(0).step).toEqual({ kind: 'council', ms: TIMERS.councilPick * 1000 });
  });

  it('pick at once, with no paced picks, once the last person leaves partway through a turn', () => {
    const t = toCouncil(25);
    const council = t.match.game.state.council!;
    // The person's group has a bot still to pick.
    expect(council.groups[0]).toContain(0);
    const partner = council.groups[0]!.find((seat) => seat !== 0)!;
    expect(picked(t, partner)).toBe(false);
    t.match.leave(0);
    // Every group picked at once, and planning began.
    expect(t.match.game.state.phase).toBe('planning');
    expect(t.match.record().inputs.some((input) => input.kind === 'botPick')).toBe(false);
  });

  it('are kept in the record, so a replay picks the same', () => {
    const t = toCouncil(24);
    t.host.wait(TIMERS.councilBotPick);
    t.match.update();
    const record = JSON.parse(JSON.stringify(t.match.record())) as MatchRecord;
    expect(record.inputs.some((input) => input.kind === 'botPick')).toBe(true);
    expect(fingerprint(replayRecord(record).match.game.state)).toBe(fingerprint(t.match.game.state));
  });
});
