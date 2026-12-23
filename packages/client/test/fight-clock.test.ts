import { TIMERS, fightLeadSeconds, type FightRecord, type MatchView, type RoundRecord } from '@lotr-tactics/server';
import { TICKS_PER_SECOND, createCombat, simulateCombat } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { fightBoards } from '../src/boards.js';
import { catchingUp, fightSeconds } from '../src/fight-clock.js';
import { PlayFlow, outcomeText } from '../src/flow.js';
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
const FOUGHT_MS = (LEAD_SECONDS + OWN.result.finalTick / TICKS_PER_SECOND + TIMERS.fightHold) * 1000;

function page(fights: readonly FightRecord[], out = false) {
  const flow = new PlayFlow({ send: () => {}, fight: () => {}, noFight: () => {}, menu: () => {}, joinable: () => {}, mismatch: () => {} });
  const players = Array.from({ length: 8 }, (_, seat) => ({ seat, hp: 60, gold: 10, level: 5, streak: 0, placement: seat === 0 && out ? 8 : null, board: [null], bench: [], gifts: [] }));
  const state = (kind: 'planning' | 'fight', ms: number) =>
    ({ stage: 3, round: 2, step: { kind, ms }, council: null, me: players[0], players, ready: [], ring: { state: 'out' } }) as unknown as MatchView;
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
  return { flow, frame, frames, begin };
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
