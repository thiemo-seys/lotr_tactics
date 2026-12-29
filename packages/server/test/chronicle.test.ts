import { fightTotals, simulateCombat, type GameSeed } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { activeTraits } from '../src/chronicle.js';
import { LOBBY } from '../src/config.js';
import { ownFights } from '../src/fought.js';
import { Lobbies } from '../src/lobbies.js';
import type { Client } from '../src/lobby.js';
import type { PlayedGame } from '../src/played-game.js';
import { abandoned, playedToTheEnd } from '../src/played-game.js';
import { PROTOCOL_VERSION, type ServerMessage } from '../src/protocol.js';
import { replayRecord } from '../src/report.js';
import { FakeHost, last, testMatch, timeOut } from './helpers.js';

function playOut(t: ReturnType<typeof testMatch>): void {
  for (let steps = 0; !t.match.isOver(); steps++) {
    if (steps > 500) throw new Error('The game never ends.');
    if (t.match.isFinishing()) t.match.update();
    else timeOut(t);
  }
}

describe("a match's chronicle (data-spec section 2)", () => {
  it('has every seat with its place, its last board before it went out and the round it went out in', () => {
    const t = testMatch(7, [0]);
    const boards = new Map<number, readonly string[]>();
    const fight = t.match.game.fight.bind(t.match.game);
    t.match.game.fight = () => {
      const report = fight();
      for (const { kind, home, away, input } of report.fights) {
        boards.set(home, input.teams.A.map((u) => u.unitId));
        if (kind === 'pvp') boards.set(away!, input.teams.B.map((u) => u.unitId));
      }
      return report;
    };
    playOut(t);
    const { over, seats } = t.match.summary();
    expect(over).toBe(true);
    expect(seats.map((s) => s.place)).toEqual(t.match.game.state.players.map((p) => p.placement));
    for (const seat of seats) {
      expect(seat.board.map((u) => u.unitId)).toEqual(boards.get(seat.seat));
      expect(seat.board.length).toBeGreaterThan(0);
      if (seat.place !== 1) expect(seat.out).toEqual({ stage: seat.rounds.at(-1)!.stage, round: seat.rounds.at(-1)!.round });
    }
    expect(seats.filter((s) => s.person).map((s) => s.seat)).toEqual([0]);
  });

  it('has one entry for each round a seat fought, with its level, gold and HP, and its Council picks', () => {
    const t = testMatch(7, [0]);
    playOut(t);
    for (const seat of t.match.summary().seats) {
      const points = seat.rounds.map((r) => r.stage * 100 + r.round);
      expect(points).toEqual([...new Set(points)].sort((a, b) => a - b));
      expect(seat.rounds[0]).toMatchObject({ stage: 1, round: 1 });
      const last = seat.rounds.at(-1)!;
      for (const pick of seat.picks) expect(pick.stage * 100 + pick.round).toBeLessThanOrEqual(last.stage * 100 + last.round);
      const councils = new Set(seat.picks.map((pick) => `${pick.stage}-${pick.round}`));
      expect(councils.size).toBe(seat.picks.length);
      if (last.stage > 2) expect(seat.picks.length).toBeGreaterThan(0);
    }
  });

  it("has what each unit dealt, took and healed in its own fight, a ghost's fights left out", () => {
    const t = testMatch(7, [0]);
    const dealt = new Map<string, number>();
    const taken = new Map<string, number>();
    const kinds = new Set<string>();
    const fight = t.match.game.fight.bind(t.match.game);
    t.match.game.fight = () => {
      const report = fight();
      for (const { kind, home, away, result } of report.fights) {
        kinds.add(kind);
        for (const { spawn, ...totals } of fightTotals(result.events)) {
          const seat = spawn.team === 'A' ? home : kind === 'pvp' ? away : null;
          if (seat === null || spawn.summon) continue;
          const key = `${report.stage}-${report.round}/${seat}/${spawn.unitId}`;
          dealt.set(key, (dealt.get(key) ?? 0) + totals.dealt);
          taken.set(key, (taken.get(key) ?? 0) + totals.taken);
        }
      }
      return report;
    };
    playOut(t);
    expect(kinds).toEqual(new Set(['pve', 'pvp', 'ghost']));
    const kept = { dealt: new Map<string, number>(), taken: new Map<string, number>() };
    for (const { seat, rounds } of t.match.summary().seats) {
      for (const { stage, round, fight: kind, board } of rounds) {
        expect(kind).not.toBeNull();
        for (const unit of board) {
          const key = `${stage}-${round}/${seat}/${unit.unitId}`;
          kept.dealt.set(key, (kept.dealt.get(key) ?? 0) + unit.dealt);
          kept.taken.set(key, (kept.taken.get(key) ?? 0) + unit.taken);
        }
      }
    }
    expect([...kept.dealt].sort()).toEqual([...dealt].sort());
    expect([...kept.taken].sort()).toEqual([...taken].sort());
  });

  it('keeps two of a unit apart by where they stood, and leaves the fight out of the last board', () => {
    const at = (col: number, row: number, star: 1 | 2) => ({ unitId: 'gimli', star, col, row, items: [] }) as const;
    const input = { seed: 1, stage: 2, teams: { A: [{ unitId: 'sam', star: 1, col: 3, row: 3, items: [] }], B: [at(6, 0, 1), at(3, 3, 2)] } } as const;
    const result = simulateCombat(input);
    const [, away] = ownFights([{ kind: 'pvp', home: 4, away: 2, input, result }]);
    expect(away).toMatchObject({ seat: 2, fight: 'pvp', board: [{ star: 1 }, { star: 2 }] });
    for (const unit of away!.board) {
      const { dealt, taken, healing } = fightTotals(result.events).find(({ spawn }) => spawn.unitId === 'gimli' && spawn.star === unit.star)!;
      expect(unit).toEqual({ unitId: 'gimli', star: unit.star, items: [], dealt, taken, healing });
    }
    const t = testMatch(7, [0]);
    playOut(t);
    expect(Object.keys(t.match.summary().seats[0]!.board[0]!)).toEqual(['unitId', 'star', 'items']);
  });

  it('has the board that fought, with the units that filled its empty places from the bench', () => {
    const t = testMatch(7, [0]);
    const { bench, board } = t.match.game.state.players[0]!;
    const waiting = bench.flatMap((u) => (u === null ? [] : [u.unitId]));
    expect(waiting.length).toBeGreaterThan(0);
    expect(board.every((u) => u === null)).toBe(true);
    timeOut(t);
    expect(t.match.summary().seats[0]!.rounds[0]!.board.map((u) => u.unitId)).toEqual(waiting.slice(0, 1));
  });

  it("counts a person's rerolls and Ready in the round they made them", () => {
    const t = testMatch(7, [0]);
    t.match.game.grantGold(0, 10);
    expect([t.match.act(0, { type: 'reroll' }).ok, t.match.act(0, { type: 'reroll' }).ok]).toEqual([true, true]);
    t.match.ready(0);
    expect(t.match.summary().seats[0]!.rounds).toMatchObject([{ stage: 1, round: 1, rerolls: 1 + 1, ready: true }]);
    timeOut(t);
    timeOut(t);
    expect(t.match.summary().seats[0]!.rounds[1]).toMatchObject({ rerolls: 0, ready: false });
  });

  it('says when a person left while still in, and not when they left after going out', () => {
    const t = testMatch(7, [0, 1]);
    t.match.leave(1);
    playOut(t);
    t.match.leave(0);
    const [stayed, left] = t.match.summary().seats;
    expect(left!.left).toEqual({ stage: 1, round: 1 });
    expect(stayed!.left).toBeNull();
    expect(playedToTheEnd(stayed!)).toBe(true);
    expect(playedToTheEnd(left!)).toBe(false);
  });

  it('counts disconnects and rejoins, and takes a person who never came back as gone from the round they dropped in', () => {
    const t = testMatch(7, [0, 3]);
    t.match.setConnected(0, false);
    t.match.setConnected(0, true);
    t.match.setConnected(0, false);
    expect(t.match.summary().seats[0]).toMatchObject({ disconnects: 2, rejoins: 1, left: { stage: 1, round: 1 } });
    t.match.setConnected(0, true);
    expect(t.match.summary().seats[0]!.left).toBeNull();
    t.match.setConnected(0, false);
    playOut(t);
    const dropped = t.match.summary().seats[0]!;
    expect(dropped.place).not.toBeNull();
    expect(playedToTheEnd(dropped)).toBe(false);
  });

  it('has the Gifts of each fight, one taken for a person as it began too', () => {
    const t = testMatch(7, [0]);
    const me = () => t.match.game.state.players[0]!;
    let fought: readonly string[] = [];
    let taken = 0;
    const fight = t.match.game.fight.bind(t.match.game);
    t.match.game.fight = () => {
      const before = me().gifts.length;
      const report = fight();
      fought = [...me().gifts];
      taken += fought.length - before;
      return report;
    };
    while (me().placement === null) {
      timeOut(t);
      expect(t.match.summary().seats[0]!.gifts).toEqual(fought);
    }
    expect(taken).toBeGreaterThan(0);
  });

  it('changes nothing in the game: a replay of the record gives the same summary', () => {
    const t = testMatch(11, [0]);
    t.match.ready(0);
    playOut(t);
    expect(replayRecord(t.match.record()).match.summary()).toEqual(t.match.summary());
  });

  it('lists active traits strongest first, as the end screen counts them', () => {
    const board = (['frodo', 'sam', 'merry', 'pippin'] as const).map((unitId) => ({ unitId, star: 1 as const, items: [] }));
    const traits = activeTraits(board, []);
    expect(traits.length).toBeGreaterThan(0);
    for (let i = 1; i < traits.length; i++) expect(traits[i - 1]!.level).toBeGreaterThanOrEqual(traits[i]!.level);
  });
});

class Page implements Client {
  readonly inbox: ServerMessage[] = [];

  send(message: ServerMessage): void {
    this.inbox.push(message);
  }
}

function server(seed: GameSeed = 7) {
  const host = new FakeHost();
  const games: PlayedGame[] = [];
  const lobbies = new Lobbies(host, { seed: () => seed, chosenSeeds: true, version: '1.2.3', build: 'b', onGame: (game) => games.push(game) });
  const page = () => {
    const client = new Page();
    lobbies.receive(client, JSON.stringify({ type: 'hello', protocol: PROTOCOL_VERSION }));
    return { client, say: (message: object) => lobbies.receive(client, JSON.stringify(message)), code: () => last(client.inbox, 'joined')!.code };
  };
  return { host, lobbies, games, page };
}

describe('the games a server keeps (data-spec section 2)', () => {
  it('keeps a finished game once, while its people still look at the end', () => {
    const t = server();
    const page = t.page();
    page.say({ type: 'create', name: 'Sam' });
    page.say({ type: 'start' });
    for (let i = 0; i < 3000 && t.games.length === 0; i++) {
      t.host.wait(60);
      t.lobbies.update();
    }
    expect(t.games).toHaveLength(1);
    expect(t.games[0]).toMatchObject({ version: '1.2.3', build: 'b', kind: 'bots', practice: false, end: 'finished', people: 1 });
    expect(abandoned(t.games[0]!.end, t.games[0]!.summary.seats)).toBe(false);
    page.say({ type: 'leave' });
    t.lobbies.update();
    expect(t.lobbies.count).toBe(0);
    expect(t.games).toHaveLength(1);
  });

  it('keeps a game its people left, as abandoned, and nothing of a lobby that never started', () => {
    const t = server();
    const [a, b, c] = [t.page(), t.page(), t.page()];
    a.say({ type: 'create', name: 'Sam' });
    b.say({ type: 'join', code: a.code(), name: 'Frodo' });
    c.say({ type: 'create', name: 'Merry' });
    c.say({ type: 'leave' });
    a.say({ type: 'start' });
    a.say({ type: 'leave' });
    b.say({ type: 'leave' });
    t.lobbies.update();
    expect(t.games).toHaveLength(1);
    expect(t.games[0]).toMatchObject({ kind: 'friends', end: 'empty', people: 2 });
    expect(abandoned(t.games[0]!.end, t.games[0]!.summary.seats)).toBe(true);
  });

  it('keeps a game everyone disconnected from', () => {
    const t = server();
    const page = t.page();
    page.say({ type: 'create', name: 'Sam', firstGame: true });
    page.say({ type: 'start' });
    t.lobbies.disconnect(page.client);
    t.lobbies.update();
    t.host.wait(LOBBY.waitSeconds);
    t.lobbies.update();
    expect(t.games[0]).toMatchObject({ kind: 'first', end: 'idle', seconds: LOBBY.waitSeconds });
    expect(t.games[0]!.summary.seats[0]!.left).toEqual({ stage: 1, round: 1 });
  });

  it('keeps the games running when the server stops, and marks chosen seeds and test starts as practice', () => {
    const t = server();
    const [a, b] = [t.page(), t.page()];
    a.say({ type: 'create', name: 'Sam', seed: 'chosen' });
    b.say({ type: 'create', name: 'Frodo', testStart: { stage: 2, round: 1, gold: 5 } });
    a.say({ type: 'start' });
    b.say({ type: 'start' });
    t.lobbies.stop();
    expect(t.games.map((g) => [g.end, g.practice])).toEqual([['stopped', true], ['stopped', true]]);
    expect(abandoned('stopped', t.games[0]!.summary.seats)).toBe(false);
  });

  it('holds no name anyone typed', () => {
    const t = server();
    const page = t.page();
    page.say({ type: 'create', name: 'Bandobras Took' });
    page.say({ type: 'start' });
    t.lobbies.stop();
    expect(JSON.stringify(t.games)).not.toContain('Bandobras Took');
    expect(t.games[0]!.owners[0]).toEqual({ token: last(page.client.inbox, 'joined')!.token });
  });
});
