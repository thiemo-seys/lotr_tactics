import { TIMERS, type FightRecord, type MatchView, type RoundRecord } from '@lotr-tactics/server';
import { TICKS_PER_SECOND, simulateCombat, type Team } from '@lotr-tactics/sim';
import { describe, expect, it, onTestFinished } from 'vitest';
import { fightBoards } from '../src/boards.js';
import { Effects } from '../src/effects.js';
import { PlayFlow } from '../src/flow.js';
import type { Playback } from '../src/playback.js';
import type { ReplayMismatch } from '../src/replay.js';
import { listen, type Cue } from '../src/sound.js';

const FRAME = 1 / 60;
const BETWEEN_TICKS = 0.01;

function fightOf(home: number, away: number, seed: number): FightRecord {
  const input = { seed, stage: 3, teams: fightBoards('random', 'random', seed) };
  const { outcome, survivors, finalTick } = simulateCombat(input);
  return { kind: 'pvp', home, away, input, result: { outcome, survivors, finalTick } };
}

const FIGHTS = [fightOf(0, 1, 1), fightOf(2, 3, 2), fightOf(4, 5, 3)];

function roundOf(fights: readonly FightRecord[]): RoundRecord {
  return { stage: 3, round: 2, fights, damage: [{ seat: 0, amount: 7 }, { seat: 2, amount: 5 }], gold: [], eliminated: [], places: [], forged: [] };
}

function stateOf(kind: 'planning' | 'fight', round: number, hp: number, out: boolean): MatchView {
  const players = Array.from({ length: 8 }, (_, seat) => ({
    seat,
    hp,
    gold: 10,
    level: 5,
    streak: 0,
    placement: (seat === 0 && out) || seat > 5 ? 7 : null,
    forgeHeat: kind === 'planning' ? 3 : 0,
    board: [null],
    bench: [],
    gifts: [],
  }));
  return { stage: 3, round, step: { kind, ms: kind === 'fight' ? 60000 : 30000 }, council: null, me: players[0], players, ready: [], ring: { state: 'out' } } as unknown as MatchView;
}

function watching(fights: readonly FightRecord[] = FIGHTS, { out = false } = {}) {
  const shown: ({ playback: Playback; team: Team } | null)[] = [];
  const mismatches: ReplayMismatch[] = [];
  const sent: string[] = [];
  const flow = new PlayFlow({
    send: (message) => sent.push(message.type),
    fight: (playback, team) => shown.push({ playback, team }),
    noFight: () => shown.push(null),
    menu: () => {},
    joinable: () => {},
    mismatch: (mismatch) => mismatches.push(mismatch),
  });
  flow.receive({ type: 'state', state: stateOf('planning', 2, 60, out) }, 0);
  const round = roundOf(fights);
  flow.receive({ type: 'round', round }, 0);
  flow.receive({ type: 'state', state: stateOf('fight', 2, 53, out) }, 0);
  const play = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds / FRAME); i++) flow.update(FRAME, 0);
  };
  return { flow, shown, mismatches, sent, round, play };
}

function drawn(playback: Playback, { gathers, marks, aimLines, missiles, hits, statusRings }: Effects) {
  const { units } = playback.combat.state;
  return { texts: playback.texts, projectiles: playback.projectiles, at: units.map(({ id }) => playback.position(id, playback.combat.tick)), units, gathers, marks, aimLines, missiles, hits, statusRings };
}

describe("watching other players' fights (game-spec.md section 12.6)", () => {
  it('joins the fight of the player clicked, from their side, at the moment it has reached', () => {
    const { flow, shown, play } = watching();
    play(6);
    flow.update(BETWEEN_TICKS, 0);
    const own = flow.fights.own!;
    for (const [seat, team] of [[2, 'A'], [3, 'B'], [1, 'B']] as const) {
      flow.viewBoard(seat);
      const { watched } = flow.fights;
      expect([flow.viewed()?.seat, watched?.team, shown.at(-1)?.team]).toEqual([seat, team, team]);
      expect(shown.at(-1)?.playback).toBe(watched?.playback);
      expect(flow.onScreen()).toBe(watched);
      const reached = (6 + BETWEEN_TICKS) * TICKS_PER_SECOND - watched!.playback.opening.leadTicks;
      expect(watched!.playback.poseTime).toBeCloseTo(reached, 5);
      expect(watched!.playback.combat.tick).toBeGreaterThanOrEqual(Math.min(Math.floor(reached), watched!.fight.result.finalTick) - 1);
    }
    flow.viewBoard(1);
    expect(flow.fights.watched!.playback.combat.tick).toBe(own.playback.combat.tick);
  });

  it('gives the opponent of the player whose fight is on screen', () => {
    const { flow } = watching();
    expect(flow.foe()).toEqual({ seat: 1, ghost: false });
    flow.viewBoard(3);
    expect(flow.foe()).toEqual({ seat: 2, ghost: false });
    flow.viewBoard(null);
    expect(flow.foe()).toEqual({ seat: 1, ghost: false });
  });

  it.each([['pvp', false], ['ghost', true]] as const)("gives the person's own opponent in a %s fight through the results and the wait after them", (kind, ghost) => {
    const { flow, round } = watching([{ ...FIGHTS[0]!, kind }]);
    expect(flow.foe()).toEqual({ seat: 1, ghost });
    flow.showResults(round, 0);
    expect([flow.show.kind, flow.foe()]).toEqual(['results', { seat: 1, ghost }]);
    flow.update(0, TIMERS.results * 1000);
    expect([flow.show.kind, flow.foe()]).toEqual(['waiting', { seat: 1, ghost }]);
    flow.receive({ type: 'state', state: stateOf('planning', 3, 53, false) }, 0);
    expect(flow.foe()).toBeNull();
  });

  it("keeps the person's own fight going underneath, and brings it back at the moment it has reached", () => {
    const { flow, shown, play } = watching();
    const alone = watching();
    for (const back of [null, 0]) {
      play(2);
      flow.viewBoard(4);
      play(2);
      flow.viewBoard(back);
      alone.play(4);
      expect([flow.viewed(), shown.at(-1)?.playback]).toEqual([null, flow.fights.own!.playback]);
      expect(flow.fights.own!.playback.poseTime).toBe(alone.flow.fights.own!.playback.poseTime);
      expect(flow.fights.own!.playback.combat.events).toEqual(alone.flow.fights.own!.playback.combat.events);
    }
  });

  it('gives the meter, the trait tracker, the sounds and the fight link the fight on screen, and the HUD the person\'s', () => {
    const { flow, play } = watching();
    play(3);
    flow.viewBoard(3);
    const watched = flow.fights.watched!;
    const before = watched.playback.combat.events.length;
    const heard = [];
    for (let i = 0; i < 120; i++) {
      flow.update(FRAME, 0);
      heard.push(...flow.fightEvents);
    }
    expect(heard).toEqual(watched.playback.combat.events.slice(before));
    expect(heard.length).toBeGreaterThan(0);
    expect(flow.meterFight()).toEqual({ events: watched.playback.combat.events, team: 'B' });
    expect(watched.side.board).toBe(FIGHTS[1]!.input.teams.B);
    expect(flow.fightInput()).toBe(FIGHTS[1]!.input);
    expect(flow.trackedTeam().board).toBe(FIGHTS[0]!.input.teams.A);
  });

  it("opens the person's results when it would have without watching, over their own fight", () => {
    const { flow, shown, round, play, sent } = watching();
    flow.viewBoard(2);
    play(120);
    expect([flow.show.kind, flow.fights.own!.playback.combat.isOver(), flow.canViewBoard(4)]).toEqual(['fight', true, true]);
    const allFought = 60000 - (TIMERS.results + TIMERS.slack) * 1000;
    flow.update(FRAME, allFought - 1);
    expect([flow.show.kind, flow.viewed()?.seat]).toEqual(['fight', 2]);
    flow.update(FRAME, allFought);
    expect(flow.show).toEqual({ kind: 'results', round, until: allFought + TIMERS.results * 1000 });
    expect([flow.viewed(), shown.at(-1)?.playback]).toEqual([null, flow.fights.own!.playback]);
    expect(flow.canViewBoard(2)).toBe(false);
    expect(sent).toEqual([]);
    flow.update(FRAME, allFought + TIMERS.results * 1000);
    expect(sent).toEqual(['ready']);
  });

  it('goes back to the next step as it starts', () => {
    const { flow, play } = watching();
    play(1);
    flow.viewBoard(2);
    flow.receive({ type: 'state', state: stateOf('planning', 3, 53, false) }, 1000);
    expect([flow.show.kind, flow.viewed(), flow.onScreen()]).toEqual(['planning', null, null]);
  });

  it("opens a fight for a person who is out, until the step ends, with the outcomes hidden", () => {
    const { flow, shown, play } = watching(FIGHTS.slice(1), { out: true });
    expect([flow.show.kind, flow.viewed()?.seat, flow.canViewBoard(0), flow.canViewBoard(1)]).toEqual(['waiting', 2, true, false]);
    play(4);
    flow.viewBoard(4);
    expect(flow.fights.watched!.playback.poseTime).toBeCloseTo(4 * TICKS_PER_SECOND - flow.fights.watched!.playback.opening.leadTicks, 5);
    expect([flow.viewed()?.hp, flow.viewed()?.forgeHeat]).toEqual([60, 3]);
    flow.update(FRAME, TIMERS.results * 1000);
    expect([flow.show.kind, flow.viewed()?.seat]).toEqual(['waiting', 4]);
    flow.viewBoard(0);
    expect([flow.viewed(), shown.at(-1), flow.canViewBoard(0), flow.canViewBoard(4)]).toEqual([null, null, false, true]);
  });

  it('opens the fight of the player last watched, then of who beat the person, then of the highest placed', () => {
    const lost = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => fightOf(4, 0, seed)).find((f) => f.result.outcome === 'A')!;
    const { flow, round } = watching([lost, FIGHTS[1]!]);
    let next = 3;
    const nextRound = (fights: readonly FightRecord[]) => {
      flow.receive({ type: 'state', state: stateOf('planning', next, 53, true) }, next * 1000);
      flow.receive({ type: 'round', round: { ...round, round: next++, fights } }, next * 1000);
      return flow.viewed()?.seat;
    };
    expect(nextRound([FIGHTS[1]!, fightOf(4, 5, 3)])).toBe(4);
    flow.viewBoard(3);
    flow.viewBoard(null);
    expect(nextRound([FIGHTS[1]!, fightOf(4, 5, 3)])).toBe(3);
    expect(nextRound([fightOf(4, 5, 3)])).toBe(4);
    flow.reset();
    flow.receive({ type: 'state', state: stateOf('planning', 2, 60, true) }, 0);
    expect(nextRound([FIGHTS[1]!, fightOf(4, 5, 3)])).toBe(2);
  });

  it('keeps a person who is out with the player they watch from fight to planning, without the end screen or a way to act', () => {
    const { flow, sent } = watching(FIGHTS.slice(1), { out: true });
    flow.viewBoard(4);
    flow.receive({ type: 'state', state: stateOf('planning', 3, 53, true) }, 1000);
    expect([flow.show.kind, flow.viewed()?.seat, flow.canShop]).toEqual(['planning', 4, false]);
    flow.ready();
    flow.act({ type: 'reroll' });
    expect(sent).toEqual([]);
    flow.viewBoard(3);
    flow.receive({ type: 'state', state: stateOf('planning', 3, 53, true) }, 2000);
    expect(flow.viewed()?.seat).toBe(3);
    flow.receive({ type: 'round', round: { ...roundOf(FIGHTS.slice(1)), round: 3 } }, 3000);
    expect([flow.show.kind, flow.viewed()?.seat]).toEqual(['waiting', 3]);
  });

  it('leaves the empty board of a person who is out up once they stop watching in planning, until the next step', () => {
    const { flow } = watching(FIGHTS.slice(1), { out: true });
    flow.receive({ type: 'state', state: stateOf('planning', 3, 53, true) }, 1000);
    expect([flow.viewed()?.seat, flow.canViewBoard(0)]).toEqual([2, true]);
    flow.viewBoard(0);
    flow.receive({ type: 'state', state: stateOf('planning', 3, 53, true) }, 2000);
    expect([flow.viewed(), flow.canViewBoard(0)]).toEqual([null, false]);
    flow.receive({ type: 'state', state: stateOf('planning', 4, 53, true) }, 3000);
    expect(flow.viewed()?.seat).toBe(2);
  });

  it('opens a board of someone still in when the player last watched has been knocked out', () => {
    const { flow } = watching(FIGHTS.slice(1), { out: true });
    flow.viewBoard(4);
    const state = stateOf('planning', 3, 53, true);
    const players = state.players.map((p) => (p.seat === 4 ? { ...p, placement: 6 } : p.seat === 5 ? { ...p, hp: 70, placement: null } : p));
    flow.receive({ type: 'state', state: { ...state, players } }, 1000);
    expect(flow.viewed()?.seat).toBe(5);
  });

  it('shows the end screen to a person who is out once only bots are left, or the game is over (game-spec.md section 12.11)', () => {
    const { flow } = watching(FIGHTS.slice(1), { out: true });
    const seats = (others: number) =>
      Array.from({ length: 8 }, (_, seat) => ({ kind: seat === 0 || (seat > 0 && seat <= others) ? ('person' as const) : ('bot' as const), name: `Seat ${seat}`, account: false, connected: true }));
    const lobby = (others: number) => flow.receive({ type: 'lobby', lobby: { code: 'ABCDE', host: 0, started: true, open: false, practice: false, gameId: null, seats: seats(others) } }, 0);
    lobby(1);
    flow.receive({ type: 'state', state: stateOf('planning', 3, 53, true) }, 1000);
    expect(flow.show.kind).toBe('planning');
    lobby(0);
    flow.receive({ type: 'state', state: stateOf('planning', 4, 53, true) }, 2000);
    expect([flow.show.kind, flow.viewed()]).toEqual(['over', null]);
    lobby(1);
    const state = stateOf('planning', 5, 53, true);
    flow.receive({ type: 'state', state }, 3000);
    expect([flow.show.kind, flow.viewed()?.seat]).toEqual(['planning', 2]);
    flow.receive({ type: 'state', state: { ...state, step: { kind: 'over', ms: null } } }, 4000);
    expect([flow.show.kind, flow.viewed()]).toEqual(['over', null]);
  });

  it('opens a fight for a person who is out once the state comes, when a page rejoins in a fight step', () => {
    const { flow, round } = watching(FIGHTS.slice(1), { out: true });
    flow.reset();
    flow.receive({ type: 'round', round }, 0);
    expect(flow.fights.watched).toBeNull();
    flow.receive({ type: 'state', state: stateOf('fight', 2, 53, true) }, 0);
    expect(flow.viewed()?.seat).toBe(2);
  });

  it("passes over a fight that isn't shown, and leaves the person's empty board when none is", () => {
    const bad = FIGHTS.slice(1).map((f) => ({ ...f, result: { ...f.result, finalTick: f.result.finalTick + 1 } }));
    expect(watching([bad[0]!, FIGHTS[2]!], { out: true }).flow.viewed()?.seat).toBe(4);
    const { flow, shown } = watching(bad, { out: true });
    expect([flow.viewed(), shown]).toEqual([null, [null]]);
  });

  it("doesn't show a fight this page plays out differently, and reports it once", () => {
    const [own, other] = FIGHTS;
    const bad: FightRecord = { ...other!, result: { ...other!.result, finalTick: other!.result.finalTick + 1 } };
    const { flow, shown, mismatches } = watching([own!, bad]);
    expect(flow.canViewBoard(2)).toBe(true);
    const cues: Cue[] = [];
    listen((name) => cues.push(name));
    onTestFinished(() => listen(null));
    flow.viewBoard(1);
    flow.viewBoard(null);
    expect(cues).toEqual([]);
    const before = shown.length;
    flow.viewBoard(2);
    expect([flow.viewed(), shown.length - before, mismatches.length, cues]).toEqual([null, 0, 1, ['denied']]);
    expect([2, 3, 1].map((seat) => [flow.canViewBoard(seat), flow.fights.isUnshown(seat)])).toEqual([[false, true], [false, true], [true, false]]);
    flow.viewBoard(3);
    expect(mismatches).toHaveLength(1);
  });

  it('lets a person whose own fight is not shown watch the others', () => {
    const [own, other] = FIGHTS;
    const bad: FightRecord = { ...own!, result: { ...own!.result, finalTick: own!.result.finalTick + 1 } };
    const { flow } = watching([bad, other!]);
    expect(flow.show.kind).toBe('results');
    flow.viewBoard(2);
    expect(flow.viewed()?.seat).toBe(2);
    expect(flow.canViewBoard(1)).toBe(false);
  });

  it.each([1, 2, 3, 4, 5, 6])('draws a fight joined partway as one watched from the start, seed %i', (seed) => {
    const fights = [FIGHTS[0]!, fightOf(2, 3, seed)];
    for (const seconds of [2, 7, 13]) {
      const early = watching(fights);
      early.flow.viewBoard(2);
      const followed = early.flow.fights.watched!.playback;
      const effects = new Effects(followed);
      for (let i = 0; i < Math.round(seconds / FRAME); i++) {
        early.flow.update(FRAME, 0);
        effects.update();
      }
      early.flow.update(BETWEEN_TICKS, 0);
      effects.update();
      const late = watching(fights);
      late.play(seconds);
      late.flow.update(BETWEEN_TICKS, 0);
      late.flow.viewBoard(2);
      const joined = late.flow.fights.watched!.playback;
      expect(joined.combat.tick).toBe(followed.combat.tick);
      expect(drawn(joined, new Effects(joined))).toEqual(drawn(followed, effects));
    }
  });
});
