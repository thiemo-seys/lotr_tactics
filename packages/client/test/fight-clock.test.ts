import { TIMERS, fightLeadSeconds, type FightRecord, type MatchView, type RoundRecord, type ServerMessage } from '@lotr-tactics/server';
import { TICKS_PER_SECOND, createCombat, simulateCombat } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { fightBoards } from '../src/boards.js';
import { catchingUp, fightSeconds } from '../src/fight-clock.js';
import { PlayFlow } from '../src/flow.js';
import { outcomeText } from '../src/standings.js';
import { yourFight, yourTeam } from '../src/fights.js';
import { ServerGame, fakeHost, flush } from './server-game.js';

const FRAME_MS = 1000 / 60;
const ROUND_AT = 10000;

function fightOf(home: number, away: number, seed: number): FightRecord {
  const input = { seed, stage: 3, teams: fightBoards('random', 'random', seed) };
  const { outcome, survivors, finalTick } = simulateCombat(input);
  return { kind: 'pvp', home, away, input, result: { outcome, survivors, finalTick } };
}

const OWN = fightOf(0, 1, 1);
const OTHER = fightOf(2, 3, 2);
const LEAD_SECONDS = fightLeadSeconds(createCombat(OWN.input).events);
const foughtMs = (fight: FightRecord) => (fightLeadSeconds(createCombat(fight.input).events) + fight.result.finalTick / TICKS_PER_SECOND + TIMERS.fightHold) * 1000;
const FOUGHT_MS = foughtMs(OWN);

function page(fights: readonly FightRecord[], out = false) {
  const sent: string[] = [];
  const flow = new PlayFlow({ send: (message) => sent.push(message.type), fight: () => {}, noFight: () => {}, menu: () => {}, joinable: () => {}, mismatch: () => {} });
  const players = Array.from({ length: 8 }, (_, seat) => ({ seat, hp: 60, gold: 10, level: 5, streak: 0, placement: seat === 0 && out ? 8 : null, board: [null], bench: [], gifts: [] }));
  const state = (kind: 'planning' | 'fight' | 'over', ms: number | null, ready: number[] = []) =>
    ({ stage: 3, round: 2, step: { kind, ms }, council: null, me: players[0], players, ready, ring: { state: 'out' } }) as unknown as MatchView;
  const round: RoundRecord = { stage: 3, round: 2, fights, damage: [], gold: [], eliminated: [], places: [], forged: [] };
  let last = 0;
  const frame = (now: number) => {
    const seconds = fightSeconds(last, now, flow.roundAt);
    last = now;
    flow.update(seconds, now);
    return seconds;
  };
  const frames = (until: number) => {
    while (last + FRAME_MS < until) frame(last + FRAME_MS);
    return frame(until);
  };
  const begin = () => {
    flow.receive({ type: 'round', round }, ROUND_AT);
    flow.receive({ type: 'state', state: state('fight', FOUGHT_MS + (TIMERS.results + TIMERS.slack) * 1000) }, ROUND_AT);
  };
  flow.receive({ type: 'state', state: state('planning', 30000) }, 0);
  return { flow, sent, round, state, frame, frames, begin };
}

describe('a fight while the tab is hidden (server-spec.md section 10, The game)', () => {
  it('is at the moment it has reached when the person comes back, whether they left in it or before it', () => {
    const back = ROUND_AT + 8000;
    const stayed = page([OWN, OTHER]);
    stayed.frames(ROUND_AT - 1);
    stayed.begin();
    stayed.frames(back);
    const during = page([OWN, OTHER]);
    during.frames(ROUND_AT - 1);
    during.begin();
    during.frames(ROUND_AT + 2000);
    during.frame(back);
    const before = page([OWN, OTHER]);
    before.frames(ROUND_AT - 5000);
    before.begin();
    before.frame(back);
    const reached = (8 - LEAD_SECONDS) * TICKS_PER_SECOND;
    for (const { flow } of [stayed, during, before]) {
      const { playback } = flow.fights.own!;
      expect(flow.show.kind).toBe('fight');
      expect(playback.poseTime).toBeCloseTo(reached, 5);
      expect(Math.abs(playback.combat.tick - reached)).toBeLessThanOrEqual(1);
    }
  });

  it('gives way to its results on the first frame after it has ended', () => {
    const { flow, frames, frame, begin } = page([OWN]);
    frames(ROUND_AT - 1);
    begin();
    frames(ROUND_AT + 1000);
    frame(ROUND_AT + FOUGHT_MS + 100);
    expect(flow.show.kind).toBe('results');
    expect(flow.fights.own!.playback.combat.isOver()).toBe(true);
  });

  it('goes on for a person who is out too, in the fight they watch', () => {
    const { flow, frames, frame, begin } = page([OTHER], true);
    frames(ROUND_AT - 5000);
    begin();
    frame(ROUND_AT + 8000);
    const { playback } = flow.fights.watched!;
    expect(playback.poseTime).toBeCloseTo(8 * TICKS_PER_SECOND - playback.opening.leadTicks, 5);
  });

  it('is at the right moment after several rounds away, with the missed rounds on record', async () => {
    const host = fakeHost();
    const sent: string[] = [];
    const missed: RoundRecord[] = [];
    let connection: ServerGame | null = null;
    const flow = new PlayFlow({
      send: (message) => {
        sent.push(message.type);
        connection!.send(message);
      },
      fight: () => {}, noFight: () => {}, menu: () => {}, joinable: () => {}, mismatch: () => {},
    });
    connection = new ServerGame(5, { message: (m) => {
      flow.receive(m, host.time);
      if (m.type === 'round') missed.push(m.round);
    }, closed: () => {} }, host);
    await flush();
    flow.update(fightSeconds(0, host.time, flow.roundAt), host.time);
    const left = host.time;
    while (missed.length < 5) {
      host.time += 250;
      connection.update();
      await flush();
    }
    host.time += 3000;
    flow.update(fightSeconds(left, host.time, flow.roundAt), host.time);
    const now = missed.pop()!;
    expect(sent).toEqual([]);
    expect(flow.show).toMatchObject({ kind: 'fight', round: now });
    const { playback } = flow.fights.own!;
    expect(playback.poseTime).toBeCloseTo(3 * TICKS_PER_SECOND - playback.opening.leadTicks, 5);
    for (const round of missed) {
      const fight = yourFight(round, 0)!;
      expect(flow.outcome(round.stage, round.round)).toBe(outcomeText(fight.result.outcome, yourTeam(fight, 0)));
    }
    expect(flow.outcome(now.stage, now.round)).toBeNull();
    expect(flow.lastTaken()).toBe(missed.at(-1)!.damage.find((d) => d.seat === 0)?.amount ?? 0);
  });

  it('is caught up without its sounds only after a gap, and never runs backwards', () => {
    const { frames, frame, begin } = page([OWN]);
    frames(ROUND_AT);
    begin();
    expect(frame(ROUND_AT - 5)).toBe(0);
    expect(catchingUp(frames(ROUND_AT + 1000))).toBe(false);
    expect(catchingUp(frame(ROUND_AT + 1100))).toBe(false);
    expect(catchingUp(frame(ROUND_AT + 9000))).toBe(true);
  });
});

describe('a fight picked up on rejoining (server-spec.md section 10, Reconnecting)', () => {
  const stepMs = (fight: FightRecord) => foughtMs(fight) + (TIMERS.results + TIMERS.slack) * 1000;
  const STEP_MS = stepMs(OWN);
  const seat: ServerMessage = { type: 'joined', code: 'ABCDE', seat: 0, token: 't' };
  const lobby = (people: number) =>
    ({ type: 'lobby', lobby: { code: 'ABCDE', host: 0, started: true, open: false, practice: false, gameId: null, seats: Array.from({ length: 8 }, (_, i) => ({ kind: i < people ? 'person' : 'bot', name: '', account: false, connected: i < people })) } }) as ServerMessage;

  function rejoined(fights: readonly FightRecord[], out = false) {
    const p = page(fights, out);
    const back = (msLeft: number | null, now: number, ready: number[] = []) => {
      for (const message of [seat, lobby(1), { type: 'round', round: p.round }, { type: 'state', state: p.state('fight', msLeft, ready) }] as ServerMessage[]) p.flow.receive(message, now);
    };
    return { ...p, back };
  }

  it('is at the moment the step has reached after a reload, for a person who is out too', () => {
    for (const out of [false, true]) {
      const fight = out ? OTHER : OWN;
      const { flow, back, frame } = rejoined([fight], out);
      flow.reset();
      back(stepMs(fight) - 6000, ROUND_AT);
      const { playback } = out ? flow.fights.watched! : flow.fights.own!;
      expect(playback.poseTime).toBeCloseTo(6 * TICKS_PER_SECOND - playback.opening.leadTicks, 5);
      frame(ROUND_AT + 1000);
      expect(playback.poseTime).toBeCloseTo((6 + 1) * TICKS_PER_SECOND - playback.opening.leadTicks, 5);
    }
  });

  it('goes on without a jump when the page kept up, and moves to where the step is when it did not', () => {
    const { flow, begin, frames, back } = rejoined([OWN]);
    frames(ROUND_AT);
    begin();
    frames(ROUND_AT + 5000);
    const kept = flow.fights.own!.playback;
    back(STEP_MS - 5500, ROUND_AT + 5000);
    expect(flow.fights.own!.playback).toBe(kept);
    back(STEP_MS - 2000, ROUND_AT + 5000);
    const moved = flow.fights.own!.playback;
    expect(moved.poseTime).toBeCloseTo((2 - LEAD_SECONDS) * TICKS_PER_SECOND, 5);
    expect(flow.show).toMatchObject({ kind: 'fight', playback: moved });
  });

  it('stands still while its game waits, and goes on from there', () => {
    const { flow, begin, frames, back, frame } = rejoined([OWN]);
    frames(ROUND_AT);
    begin();
    flow.receive(lobby(1), ROUND_AT);
    frames(ROUND_AT + 3000);
    expect(flow.waitsForYou).toBe(true);
    flow.clock.hold(ROUND_AT + 3000);
    const { playback } = flow.fights.own!;
    const at = playback.poseTime;
    frame(ROUND_AT + 300_000);
    expect(playback.poseTime).toBe(at);
    back(STEP_MS - 3000, ROUND_AT + 300_000);
    frame(ROUND_AT + 301_000);
    expect(flow.fights.own!.playback).toBe(playback);
    expect(playback.poseTime).toBeCloseTo(at + 1 * TICKS_PER_SECOND, 5);
  });

  it("keeps a first game's fight, whose step has no time, where the page left it", () => {
    const { flow, begin, frames, back, frame } = rejoined([OWN]);
    frames(ROUND_AT);
    begin();
    flow.receive({ type: 'state', state: rejoined([OWN]).state('fight', null) }, ROUND_AT);
    frames(ROUND_AT + 3000);
    flow.clock.hold(ROUND_AT + 3000);
    const { playback } = flow.fights.own!;
    const at = playback.poseTime;
    back(null, ROUND_AT + 60_000);
    frame(ROUND_AT + 60_000);
    expect([flow.fights.own!.playback === playback, playback.poseTime]).toEqual([true, at]);
    frame(ROUND_AT + 57_000 + FOUGHT_MS - 3000);
    expect(flow.show.kind).toBe('fight');
    frame(ROUND_AT + 57_000 + FOUGHT_MS + 100);
    expect(flow.show.kind).toBe('results');
  });

  it('sends the Ready that ends the fight again if the server never got it, once a step that has ended would have shown', () => {
    const { flow, sent, begin, frames, back, frame } = rejoined([OWN]);
    frames(ROUND_AT);
    begin();
    const done = ROUND_AT + FOUGHT_MS + 100;
    frame(done);
    frame(done + TIMERS.results * 1000);
    expect([flow.show.kind, sent]).toEqual(['waiting', ['ready']]);
    const again = done + TIMERS.results * 1000 + 500;
    back(1400, again, [0]);
    expect(flow.show.kind).toBe('waiting');
    back(1400, again);
    expect([flow.show.kind, sent]).toEqual(['results', ['ready']]);
    frame(again + TIMERS.slack * 1000);
    expect([flow.show.kind, sent]).toEqual(['waiting', ['ready', 'ready']]);
  });

  it('holds the planning clock too', () => {
    const { flow, state } = rejoined([OWN]);
    flow.receive({ type: 'state', state: state('planning', 30000) }, 0);
    flow.clock.hold(10_000);
    expect(flow.secondsLeft(200_000)).toBe(30 - 10);
    flow.receive(seat, 200_000);
    flow.receive({ type: 'state', state: state('planning', 20000) }, 200_000);
    expect(flow.secondsLeft(201_000)).toBe(20 - 1);
  });

  it('goes to the menu when its lobby is gone, but leaves the end of a finished game on screen', () => {
    for (const [step, menu] of [['planning', ['That lobby has closed.']], ['over', []]] as const) {
      const menus: string[] = [];
      const flow = new PlayFlow({ send: () => {}, fight: () => {}, noFight: () => {}, menu: (message) => menus.push(message), joinable: () => {}, mismatch: () => {} });
      flow.receive({ type: 'state', state: rejoined([OWN]).state(step, null) }, 0);
      flow.receive({ type: 'refused', request: 'rejoin', reason: 'That lobby has closed.' }, 0);
      expect([flow.show.kind, menus]).toEqual([step, menu]);
    }
  });
});
