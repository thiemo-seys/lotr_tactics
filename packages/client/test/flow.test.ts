import { TIMERS, fightLeadSeconds, type ClientMessage, type FightRecord, type LobbyView, type MatchView, type RoundRecord, type ServerMessage } from '@lotr-tactics/server';
import { TICKS_PER_SECOND, simulateCombat, type CombatEvent, type CombatInput, type PlayerView, type Team } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { allFoughtAt, yourFight, yourTeam } from '../src/fights.js';
import { coinValues } from '../src/coins.js';
import { PlayFlow, type FlowHooks } from '../src/flow.js';
import { ordinal, outcomeText, standings } from '../src/standings.js';
import { forgedFor, roundChange, type RoundChange } from '../src/round-change.js';
import type { ReplayMismatch } from '../src/replay.js';
import { skip } from '../src/test-mode.js';
import { traitRows } from '../src/traits.js';
import { ServerGame, fakeHost, flush } from './server-game.js';

function recorded(send: (message: ClientMessage) => void = () => {}) {
  const calls = { sent: [] as ClientMessage[], fights: [] as (Team | null)[], menus: [] as string[], joinable: [] as string[], mismatches: [] as ReplayMismatch[] };
  const hooks: FlowHooks = {
    send: (message) => {
      calls.sent.push(message);
      send(message);
    },
    fight: (_, team) => calls.fights.push(team),
    noFight: () => calls.fights.push(null),
    menu: (message) => calls.menus.push(message),
    joinable: (code) => calls.joinable.push(code),
    mismatch: (mismatch) => calls.mismatches.push(mismatch),
  };
  return { flow: new PlayFlow(hooks), calls };
}

function finish(flow: PlayFlow, now: number): void {
  for (let i = 0; i < 10000 && flow.show.kind === 'fight'; i++) flow.update(1, now);
  expect(flow.show.kind).not.toBe('fight');
}

const lobby = (started: boolean): LobbyView => ({
  code: 'ABCDE',
  host: 0,
  started,
  open: false,
  practice: false, gameId: null,
  seats: [{ kind: 'person', name: 'Ann', account: false, connected: true }, { kind: 'person', name: 'Bo', account: false, connected: false }],
});

describe('the play flow', () => {
  it('joins a lobby, shows it until the game starts, and goes back to the menu when told', () => {
    const { flow, calls } = recorded();
    flow.receive({ type: 'joined', code: 'ABCDE', seat: 1, token: 't' }, 0);
    expect([flow.you, calls.joinable]).toEqual([1, []]);
    flow.receive({ type: 'lobby', lobby: lobby(false) }, 0);
    expect(flow.show.kind).toBe('lobby');
    flow.receive({ type: 'lobby', lobby: lobby(false) }, 0);
    expect(calls.joinable).toEqual(['ABCDE']);
    expect([flow.seatName(0), flow.seatName(1), flow.seatName(5)]).toEqual(['Ann', 'You', 'Seat 6']);
    flow.receive({ type: 'refused', request: 'start', reason: 'Only the host can start the game.' }, 0);
    expect(flow.lobbyMessage).toBe('Only the host can start the game.');
    flow.receive({ type: 'refused', request: 'setOpen', reason: 'Only the host can open or close the lobby.' }, 0);
    expect(flow.lobbyMessage).toBe('Only the host can open or close the lobby.');
    flow.receive({ type: 'lobby', lobby: lobby(true) }, 0);
    expect(flow.show.kind).toBe('lobby');
    expect(flow.refusals).toBe(0);
    flow.receive({ type: 'refused', request: 'act', reason: 'Not enough gold.' }, 0);
    expect(calls.menus).toEqual([]);
    expect(flow.refusals).toBe(1);
    flow.receive({ type: 'left', reason: 'You left the lobby.' }, 0);
    flow.receive({ type: 'left', reason: 'You joined this game from somewhere else.' }, 0);
    flow.receive({ type: 'refused', request: 'join', reason: 'That lobby is full.' }, 0);
    expect(calls.menus).toEqual(['', 'You joined this game from somewhere else.', 'That lobby is full.']);
  });

  it("shows the forge's heat as it stood in planning through the fight step, until the step pays its component", async () => {
    const host = fakeHost();
    let view: MatchView | null = null;
    const connection = new ServerGame(5, { message: (m) => (m.type === 'state' ? (view = m.state) : undefined), closed: () => {} }, host);
    await flush();
    connection.close();
    const base = view!;
    const at = (kind: 'planning' | 'fight', round: number, heat: number): MatchView => ({ ...base, round, step: { ...base.step, kind }, me: { ...base.me, forgeHeat: heat } });
    const { flow } = recorded();
    flow.receive({ type: 'joined', code: 'ABCDE', seat: 0, token: 't' }, 0);
    flow.receive({ type: 'state', state: at('planning', 2, 3) }, 0);
    expect(flow.forgeHeat()).toBe(3);
    flow.receive({ type: 'state', state: at('fight', 2, 0) }, 0);
    expect(flow.forgeHeat()).toBe(3);
    flow.receive({ type: 'state', state: at('planning', 3, 0) }, 0);
    expect(flow.forgeHeat()).toBe(0);
    flow.receive({ type: 'state', state: at('fight', 4, 1) }, 0);
    expect(flow.forgeHeat()).toBe(1);
  });

  it('knows a game in which the person is alone with bots, which ends offering another against bots', () => {
    const { flow } = recorded();
    expect(flow.alone).toBe(false);
    flow.receive({ type: 'lobby', lobby: lobby(true) }, 0);
    expect(flow.alone).toBe(false);
    const bot = { kind: 'bot', name: 'Bot 1', account: false, connected: false } as const;
    flow.receive({ type: 'lobby', lobby: { ...lobby(true), seats: [{ kind: 'person', name: 'Ann', account: false, connected: true }, bot, { ...bot, name: 'Bot 2' }] } }, 0);
    expect(flow.alone).toBe(true);
  });

  it("doesn't offer the code of a started game, as when rejoining one after a reload", () => {
    const { flow, calls } = recorded();
    flow.receive({ type: 'joined', code: 'ABCDE', seat: 0, token: 't' }, 0);
    flow.receive({ type: 'lobby', lobby: lobby(true) }, 0);
    expect(calls.joinable).toEqual([]);
  });

  it('sends only picks in a Council, and nothing outside the game', () => {
    const { flow, calls } = recorded();
    flow.act({ type: 'reroll' });
    flow.show = { kind: 'council' };
    flow.act({ type: 'reroll' });
    flow.act({ type: 'pick', option: 2 });
    flow.show = { kind: 'planning' };
    flow.act({ type: 'reroll' });
    expect(calls.sent).toEqual([
      { type: 'act', action: { type: 'pick', option: 2 } },
      { type: 'act', action: { type: 'reroll' } },
    ]);
  });

  it('shows no results for a round with no fight of yours, as when only your ghost fought', () => {
    const { flow, calls } = recorded();
    const fight = (kind: FightRecord['kind'], home: number, away: number | null): FightRecord => ({
      kind,
      home,
      away,
      input: { seed: 1, stage: 2, teams: { A: [], B: [] } },
      result: { outcome: 'A', survivors: { A: [], B: [] }, finalTick: 0 },
    });
    const round: RoundRecord = { stage: 2, round: 1, fights: [fight('pvp', 1, 2), fight('ghost', 3, 0)], damage: [], gold: [], eliminated: [], places: [], forged: [] };
    flow.receive({ type: 'round', round }, 5000);
    expect(flow.show).toEqual({ kind: 'waiting', round });
    expect([calls.fights, calls.sent]).toEqual([[], []]);
  });

  it('plays a game against bots: your fight from your side, then the results, then Ready once while still in', async () => {
    const host = fakeHost();
    let connection: ServerGame | null = null;
    const { flow, calls } = recorded((message) => connection!.send(message));
    let planned: MatchView | null = null;
    const message = (m: ServerMessage) => {
      if (m.type === 'state' && m.state.step.kind === 'planning') planned = m.state;
      flow.receive(m, host.time);
    };
    connection = new ServerGame(5, { message, closed: () => {} }, host);
    await flush();
    expect([flow.show.kind, flow.you, flow.inGame]).toEqual(['planning', 0, true]);
    expect(flow.fightInput()).toBeNull();
    expect(flow.lastTaken()).toBeNull();
    expect(flow.secondsLeft(host.time)).toBe(Math.ceil(flow.state!.step.ms! / 1000));

    let rounds = 0;
    let readies = 0;
    let checked = 0;
    let hurt = 0;
    let waitedDecided = 0;
    let promised: RoundChange | null = null;
    for (let i = 0; i < 3000 && flow.show.kind !== 'over'; i++) {
      const { show } = flow;
      if (promised !== null && (show.kind === 'council' || show.kind === 'planning')) {
        if (promised.gold !== null) {
          expect(flow.state!.me.gold).toBe(promised.gold.from + promised.gold.lines.reduce((sum, l) => sum + l.amount, 0));
          checked++;
        }
        promised = null;
      }
      if (show.kind === 'council') {
        host.time += flow.state!.step.ms!;
        connection.update();
      } else if (show.kind === 'planning') {
        flow.ready();
      } else if (show.kind === 'fight') {
        rounds++;
        expect(calls.fights.at(-1)).toBe(yourTeam(show.fight, 0));
        expect(show.fight).toBe(yourFight(show.round, 0));
        expect(flow.fightInput()).toBe(show.fight.input);
        expect([show.playback.time, show.playback.combat.tick]).toEqual([-fightLeadSeconds(show.playback.combat.events) * TICKS_PER_SECOND, 0]);
        const shown = flow.shownView();
        expect([shown.me.hp, shown.me.streak, shown.me.placement]).toEqual([planned!.me.hp, planned!.me.streak, planned!.me.placement]);
        expect(shown.players.map((p) => [p.hp, p.streak, p.placement])).toEqual(planned!.players.map((p) => [p.hp, p.streak, p.placement]));
        expect([shown.me.gold, shown.me.shop, shown.me.bench]).toEqual([flow.state!.me.gold, flow.state!.me.shop, flow.state!.me.bench]);
        expect(flow.shownView()).toBe(shown);
        expect(flow.decidedFight()).toBeNull();
        expect([planned!.stage, planned!.round]).toEqual([show.round.stage, show.round.round]);
        expect([flow.state!.stage, flow.state!.round, flow.state!.phase]).toEqual([show.round.stage, show.round.round, 'fight']);
        expect(flow.canShop).toBe(flow.state!.me.placement === null);
        expect(flow.trackedTeam().board).toBe(show.fight.input.teams[yourTeam(show.fight, 0)]);
        expect(flow.outcome(show.round.stage, show.round.round)).toBeNull();
        const outcomes = flow.outcomesShown;
        const allFought = host.time + flow.state!.step.ms! - (TIMERS.results + TIMERS.slack) * 1000;
        flow.update(1000, allFought - 1);
        expect(show.playback.combat.isOver()).toBe(true);
        expect(flow.show.kind).toBe('fight');
        flow.update(0, allFought);
        expect(flow.show.kind).toBe('results');
        expect(flow.fightInput()).toBe(show.fight.input);
        expect(flow.shownView()).toBe(flow.state);
        const earned = show.round.gold.find((g) => g.seat === 0);
        const left = flow.state!.players.filter((p) => p.placement === null && !show.round.eliminated.includes(p.seat)).length;
        expect(flow.decidedFight()).toEqual({ gold: { win: earned?.win ?? 0, streak: earned?.streak ?? 0, loot: earned?.loot ?? 0, rings: earned?.rings ?? 0 }, goesOn: left > 1 });
        if (left <= 1) {
          const lines = flow.results(show.round, false).change.gold?.lines ?? [];
          expect(lines.filter((l) => l.source === 'interest' || l.source === 'base')).toEqual([]);
        }
        expect(flow.trackedTeam()).toBe(flow.me());
        expect(flow.outcome(show.round.stage, show.round.round)).toBe(flow.results(show.round, false).outcome);
        expect(flow.outcomesShown).toBe(outcomes + 1);
      } else if (show.kind === 'results') {
        const results = flow.results(show.round, false);
        expect([results.stage, results.round]).toEqual([show.round.stage, show.round.round]);
        expect(['Victory', 'Defeat', 'Draw']).toContain(results.outcome);
        expect(results.victor !== null).toBe(results.outcome === 'Defeat');
        expect(results.taken).toBe(show.round.damage.find((d) => d.seat === 0)?.amount ?? 0);
        expect(results.change.hp.before - results.change.hp.after).toBe(flow.me().hp > 0 ? results.taken : results.change.hp.before);
        promised = results.change;
        expect(flow.lastTaken()).toBe(results.change.hp.before - results.change.hp.after);
        hurt += results.change.hp.before > results.change.hp.after ? 1 : 0;
        const before = calls.sent.length;
        flow.update(0, show.until - 1);
        expect(flow.show.kind).toBe('results');
        const decided = flow.decidedFight();
        flow.update(0, show.until);
        expect(flow.show.kind).toBe('waiting');
        if (flow.state!.step.kind === 'fight' && flow.state!.stage === show.round.stage && flow.state!.round === show.round.round) {
          expect(decided).not.toBeNull();
          expect(flow.decidedFight()).toEqual(decided);
          waitedDecided++;
        }
        const sent = calls.sent.slice(before);
        expect(sent).toEqual(flow.me().placement === null ? [{ type: 'ready' }] : []);
        readies += sent.length;
      } else if (show.kind === 'waiting') {
        host.time += flow.state!.step.ms ?? 0;
        connection.update();
      }
      await flush();
    }
    expect(flow.show.kind).toBe('over');
    if (promised?.gold != null) expect(flow.state!.me.gold).toBe(promised.gold.from + promised.gold.lines.reduce((sum, l) => sum + l.amount, 0));
    expect(flow.me().placement).not.toBeNull();
    expect(rounds).toBeGreaterThan(5);
    expect(readies).toBeGreaterThan(5);
    expect(checked).toBeGreaterThan(5);
    expect(hurt).toBeGreaterThan(0);
    expect(waitedDecided).toBeGreaterThan(5);
    expect(calls.mismatches).toEqual([]);
    connection.close();
  });
});

describe("while the person's fight plays", () => {
  const state = (kind: 'planning' | 'fight' | 'council', stage: number, round: number, hp: number, gold = 10) =>
    ({
      stage,
      round,
      step: { kind, ms: kind === 'fight' ? (TIMERS.results + TIMERS.slack) * 1000 : 30000 },
      council: null,
      me: { seat: 0, hp, gold, streak: 0, placement: null, board: [null], gifts: [] },
      players: [{ seat: 0, hp, gold, streak: 0, placement: null }],
      ready: [],
    }) as unknown as MatchView;
  const record = (home: number, away: number): RoundRecord => {
    const input: CombatInput = {
      seed: 3,
      stage: 2,
      teams: { A: [{ unitId: 'sam', star: 1, col: 3, row: 0, items: [] }], B: [{ unitId: 'gimli', star: 2, col: 3, row: 0, items: ['blade'] }] },
      gifts: { A: [], B: ['shire-folk'] },
    };
    const { outcome, survivors, finalTick } = simulateCombat(input);
    return {
      stage: 2,
      round: 1,
      fights: [{ kind: 'pvp', home, away, input, result: { outcome, survivors, finalTick } }],
      damage: [{ seat: 0, amount: 7 }],
      gold: [],
      eliminated: [],
      places: [],
      forged: [],
    };
  };

  it("shows the results without the fight when the page's replay doesn't end as the server's result says", () => {
    const { flow, calls } = recorded();
    flow.receive({ type: 'state', state: state('planning', 2, 1, 100) }, 0);
    const good = record(0, 1);
    const sent = good.fights[0]!;
    const bad: RoundRecord = { ...good, fights: [{ ...sent, result: { ...sent.result, outcome: 'A', finalTick: sent.result.finalTick + 1 } }] };
    flow.receive({ type: 'round', round: bad }, 20);
    expect(calls.fights).toEqual([null]);
    expect(flow.show).toEqual({ kind: 'results', round: bad, until: 20 + TIMERS.results * 1000 });
    expect(calls.mismatches).toEqual([
      {
        stage: 2,
        round: 1,
        fight: bad.fights[0],
        differences: [
          { field: 'outcome', sent: 'A', replayed: sent.result.outcome },
          { field: 'finalTick', sent: sent.result.finalTick + 1, replayed: sent.result.finalTick },
        ],
      },
    ]);
    flow.receive({ type: 'state', state: state('fight', 2, 1, 93) }, 30);
    expect(flow.results(bad, false)).toMatchObject({ outcome: 'Victory', unshown: true });
    expect(flow.meterFight()).toBeNull();
    flow.receive({ type: 'state', state: state('planning', 2, 2, 93) }, 5000);
    const next = { ...good, round: 2 };
    flow.receive({ type: 'round', round: next }, 5010);
    flow.receive({ type: 'state', state: state('fight', 2, 2, 93) }, 5010);
    expect(flow.show.kind).toBe('fight');
    expect(calls.fights).toEqual([null, 'A']);
    expect(calls.mismatches).toHaveLength(1);
    finish(flow, 5020);
    expect(flow.results(next, false).unshown).toBe(false);
    expect(flow.meterFight()).not.toBeNull();
  });

  it('show the HUD and players list from the planning it was fought from, then the latest once it ends', () => {
    const { flow } = recorded();
    const planning = state('planning', 2, 1, 100);
    flow.receive({ type: 'state', state: state('planning', 2, 1, 100) }, 0);
    flow.receive({ type: 'state', state: planning }, 10);
    expect(flow.shownView()).toBe(planning);
    flow.receive({ type: 'round', round: record(0, 1) }, 20);
    flow.receive({ type: 'state', state: state('fight', 2, 1, 93) }, 20);
    expect(flow.canShop).toBe(true);
    const later = state('fight', 2, 1, 93, 6);
    flow.receive({ type: 'state', state: later }, 30);
    expect(flow.show.kind).toBe('fight');
    expect([flow.shownView().me.hp, flow.shownView().players[0]!.hp]).toEqual([100, 100]);
    expect(flow.shownView().me.gold).toBe(6);
    finish(flow, 40);
    expect(flow.canShop).toBe(true);
    expect(flow.show.kind).toBe('results');
    expect(flow.shownView()).toBe(later);
    const next = state('planning', 2, 2, 93);
    flow.receive({ type: 'state', state: next }, 5000);
    expect(flow.shownView()).toBe(next);
  });

  it("run the finished fight's clips on through its results and the wait after them, but not a fight cut short before its end", () => {
    const watch = () => {
      const { flow } = recorded();
      flow.receive({ type: 'state', state: state('planning', 2, 1, 100) }, 0);
      flow.receive({ type: 'round', round: record(0, 1) }, 10);
      flow.receive({ type: 'state', state: state('fight', 2, 1, 93) }, 10);
      if (flow.show.kind !== 'fight') throw new Error('The fight should be on screen.');
      return { flow, playback: flow.show.playback };
    };
    const { flow, playback } = watch();
    while (flow.show.kind === 'fight') flow.update(1 / 60, 20);
    expect(flow.show.kind).toBe('results');
    const end = playback.combat.tick;
    expect(playback.time).toBeGreaterThanOrEqual(end + 30);
    const opened = playback.poseTime;
    flow.update(0.5, 30);
    expect(playback.poseTime).toBeCloseTo(opened + 15, 9);
    expect(playback.time).toBe(end + 30);
    flow.update(0, 20 + TIMERS.results * 1000);
    expect(flow.show.kind).toBe('waiting');
    flow.update(0.5, 30 + TIMERS.results * 1000);
    expect(playback.poseTime).toBeCloseTo(opened + 30, 9);

    const cut = watch();
    cut.flow.update(0.2, 15);
    cut.flow.receive({ type: 'state', state: state('planning', 2, 2, 93) }, 20);
    expect(cut.flow.show.kind).toBe('planning');
    expect(cut.playback.combat.isOver()).toBe(false);
    const left = [cut.playback.time, cut.playback.poseTime];
    cut.flow.update(1, 30);
    expect([cut.playback.time, cut.playback.poseTime]).toEqual(left);
  });

  it('keep the finished fight on the board until every fight of the round has ended, then open the results (server-spec 5.3)', () => {
    const { flow } = recorded();
    const longer = 20000;
    const fightStep = (stage: number, round: number, ms: number) => ({ ...state('fight', stage, round, 93), step: { kind: 'fight', ms } }) as MatchView;
    flow.receive({ type: 'state', state: state('planning', 2, 1, 100) }, 0);
    flow.receive({ type: 'round', round: record(0, 1) }, 10);
    flow.receive({ type: 'state', state: fightStep(2, 1, longer + (TIMERS.results + TIMERS.slack) * 1000) }, 10);
    if (flow.show.kind !== 'fight') throw new Error('The fight should be on screen.');
    const { playback } = flow.show;
    flow.update(1000, 20);
    expect(playback.combat.isOver()).toBe(true);
    expect(flow.show.kind).toBe('fight');
    flow.receive({ type: 'state', state: fightStep(2, 1, longer - 5000 + (TIMERS.results + TIMERS.slack) * 1000) }, 5010);
    const posed = playback.poseTime;
    flow.update(1, 10 + longer - 1);
    expect(flow.show.kind).toBe('fight');
    expect(playback.poseTime).toBeGreaterThan(posed);
    flow.update(0, 10 + longer);
    expect(flow.show).toEqual({ kind: 'results', round: flow.shownRound(), until: 10 + longer + TIMERS.results * 1000 });
  });

  it("don't wait for the other fights when test mode plays the fight faster than 1×", () => {
    const { flow } = recorded();
    flow.receive({ type: 'state', state: state('planning', 2, 1, 100) }, 0);
    flow.receive({ type: 'round', round: record(0, 1) }, 10);
    flow.receive({ type: 'state', state: { ...state('fight', 2, 1, 93), step: { kind: 'fight', ms: 60000 } } as MatchView }, 10);
    if (flow.show.kind !== 'fight') throw new Error('The fight should be on screen.');
    flow.show.playback.speed = 4;
    finish(flow, 20);
    expect(flow.show).toEqual({ kind: 'results', round: flow.shownRound(), until: 20 + TIMERS.results * 1000 });
  });

  it('wait for the fight step before opening the results, but not for a round the game has left behind', () => {
    const round = record(0, 1);
    const ms = 9000;
    const fightStep = { ...state('fight', 2, 1, 93), step: { kind: 'fight', ms } } as MatchView;
    expect(allFoughtAt(round, fightStep, 100, 90)).toBe(100 + ms - (TIMERS.results + TIMERS.slack) * 1000);
    expect(allFoughtAt(round, state('planning', 2, 1, 100), 100, 90)).toBe(Infinity);
    expect(allFoughtAt(round, state('planning', 2, 2, 93), 100, 90)).toBe(-Infinity);
    expect(allFoughtAt(round, null, 100, 90)).toBe(-Infinity);
  });

  it("open a first game's results once the round's longest fight and its hold have played, its fight step having no time, then send Ready (server-spec 5.3, 5.5)", () => {
    const { flow, calls } = recorded();
    const one = record(0, 1);
    const mine = one.fights[0]!;
    const longer = { ...mine, home: 2, away: 3, result: { ...mine.result, finalTick: mine.result.finalTick + 300 } };
    const round: RoundRecord = { ...one, fights: [mine, longer] };
    const waiting = (kind: 'planning' | 'fight') => ({ ...state(kind, 2, 1, 93), step: { kind, ms: null } }) as MatchView;
    flow.receive({ type: 'state', state: waiting('planning') }, 0);
    flow.receive({ type: 'round', round }, 10);
    flow.receive({ type: 'state', state: waiting('fight') }, 10);
    const end = 10 + (fightLeadSeconds(simulateCombat(longer.input).events) + longer.result.finalTick / TICKS_PER_SECOND + TIMERS.fightHold) * 1000;
    expect(allFoughtAt(round, flow.state, 10, 10)).toBe(end);
    flow.update(1000, end - 1);
    expect(flow.show.kind).toBe('fight');
    flow.update(0, end);
    expect(flow.show).toEqual({ kind: 'results', round, until: end + TIMERS.results * 1000 });
    flow.update(0, end + TIMERS.results * 1000);
    expect([flow.show.kind, calls.sent]).toEqual(['waiting', [{ type: 'ready' }]]);
  });

  it("skip in test mode: the fight to its results, leaving it as it was, then the results, so the person is Ready", () => {
    const { flow, calls } = recorded();
    flow.receive({ type: 'state', state: state('planning', 2, 1, 100) }, 0);
    const round = record(0, 1);
    flow.receive({ type: 'round', round }, 10);
    flow.receive({ type: 'state', state: state('fight', 2, 1, 93) }, 10);
    if (flow.show.kind !== 'fight') throw new Error('The fight should be on screen.');
    const { playback } = flow.show;
    flow.update(0.2, 15);
    skip(flow, 20);
    expect(flow.show).toEqual({ kind: 'results', round, until: 20 + TIMERS.results * 1000 });
    expect(playback.combat.isOver()).toBe(false);
    const left = playback.time;
    flow.update(1, 30);
    expect(playback.time).toBe(left);
    expect(flow.meterFight()!.events).toEqual(simulateCombat(round.fights[0]!.input).events);
    expect(calls.sent).toEqual([]);
    skip(flow, 40);
    expect(flow.show).toEqual({ kind: 'waiting', round });
    expect(calls.sent).toEqual([{ type: 'ready' }]);
    skip(flow, 50);
    expect(flow.show.kind).toBe('waiting');
    expect(calls.sent).toHaveLength(1);
  });

  it('keep the gold the results showed as they opened when the person spends while they are on screen', () => {
    const { flow } = recorded();
    const withRival = (view: MatchView): MatchView => ({ ...view, players: [view.players[0]!, { ...view.players[0]!, seat: 1 }] });
    flow.receive({ type: 'state', state: withRival(state('planning', 2, 1, 100)) }, 0);
    const round = record(0, 1);
    flow.receive({ type: 'round', round }, 10);
    flow.receive({ type: 'state', state: withRival(state('fight', 2, 1, 93, 34)) }, 10);
    finish(flow, 20);
    const opened = flow.results(round, false).change;
    expect(opened.hp).toEqual({ before: 100, after: 93 });
    expect(opened.gold!.from).toBe(34);
    expect(opened.gold!.lines.map((l) => [l.source, l.amount])).toEqual([
      ['interest', 3],
      ['base', 5],
    ]);
    flow.receive({ type: 'state', state: withRival(state('fight', 2, 1, 93, 4)) }, 30);
    expect(flow.results(round, false).change).toEqual(opened);
    flow.update(0, 20 + TIMERS.results * 1000);
    expect(flow.show.kind).toBe('waiting');
    expect(flow.results(round, true).change).toEqual(opened);
  });

  it('send shop actions while the fights play, until the next step, but no picks', () => {
    const { flow, calls } = recorded();
    flow.receive({ type: 'state', state: state('planning', 2, 1, 100) }, 0);
    flow.receive({ type: 'round', round: record(0, 1) }, 10);
    flow.receive({ type: 'state', state: state('fight', 2, 1, 93) }, 10);
    flow.act({ type: 'reroll' });
    flow.act({ type: 'pick', option: 0 });
    finish(flow, 20);
    flow.act({ type: 'buyXp' });
    flow.receive({ type: 'state', state: state('council', 2, 2, 93) }, 5000);
    expect(flow.canShop).toBe(false);
    flow.act({ type: 'reroll' });
    expect(calls.sent).toEqual([
      { type: 'act', action: { type: 'reroll' } },
      { type: 'act', action: { type: 'buyXp' } },
    ]);
  });

  it('show the latest view when the page never saw the planning, as on joining mid-fight', () => {
    const { flow } = recorded();
    flow.receive({ type: 'round', round: record(0, 1) }, 0);
    const fight = state('fight', 2, 2, 93);
    flow.receive({ type: 'state', state: fight }, 0);
    expect(flow.show.kind).toBe('fight');
    expect(flow.shownView()).toBe(fight);
    const { flow: other } = recorded();
    other.receive({ type: 'state', state: state('planning', 1, 4, 100) }, 0);
    other.receive({ type: 'round', round: record(0, 1) }, 0);
    other.receive({ type: 'state', state: fight }, 0);
    expect(other.shownView()).toBe(fight);
  });

  it("track the traits of the person's side in the fight, with its Gifts, and otherwise their board", () => {
    const { flow } = recorded();
    flow.you = 1;
    const planning = state('planning', 2, 1, 100);
    flow.receive({ type: 'state', state: planning }, 0);
    expect(flow.trackedTeam()).toBe(planning.me);
    const round = record(0, 1);
    flow.receive({ type: 'round', round }, 10);
    flow.receive({ type: 'state', state: state('fight', 2, 2, -3) }, 10);
    const team = flow.trackedTeam();
    expect(team.board).toBe(round.fights[0]!.input.teams.B);
    expect(team.gifts).toEqual(['shire-folk']);
    expect(flow.trackedTeam()).toBe(team);
  });
});

describe('round results', () => {
  const fight = (home: number, away: number, outcome: 'A' | 'B' | 'draw'): FightRecord => ({
    kind: 'pvp',
    home,
    away,
    input: { seed: 1, stage: 3, teams: { A: [], B: [] } },
    result: { outcome, survivors: { A: [], B: [] }, finalTick: 0 },
  });

  function inGame(placements: (number | null)[], mePlacement: number | null = null) {
    const { flow } = recorded();
    flow.you = 1;
    flow.lobby = { code: 'ABCDE', host: 0, started: true, open: false, practice: false, gameId: null, seats: placements.map((_, i) => ({ kind: 'bot', name: `Bot ${i}`, account: false, connected: false })) };
    flow.state = {
      step: { kind: 'fight' },
      stage: 3,
      round: 2,
      players: placements.map((placement, seat) => ({ seat, placement })),
      me: { seat: 1, placement: mePlacement, hp: 50, gold: 20, streak: 0, gifts: [] },
    } as unknown as MatchView;
    return flow;
  }

  it("give the person's outcome and damage, and their place from the round if it knocks them out", () => {
    const flow = inGame([null, null, null, null, null]);
    const round: RoundRecord = {
      stage: 3,
      round: 2,
      fights: [fight(0, 1, 'A'), fight(2, 3, 'B')],
      damage: [
        { seat: 4, amount: 9 },
        { seat: 2, amount: 12 },
        { seat: 1, amount: 6 },
        { seat: 0, amount: 6 },
      ],
      gold: [],
      eliminated: [2, 4],
      places: [7, 8],
      forged: [],
    };
    const results = flow.results(round, false);
    expect(results).toMatchObject({ stage: 3, round: 2, type: 'pvp', outcome: 'Defeat', taken: 6, knockedOut: null, waiting: false });
    expect(results.victor).toEqual({ seat: 0, unit: null });
    expect(flow.results({ ...round, eliminated: [2, 1, 4], places: [6, 7, 8] }, false).knockedOut).toBe(7);
  });

  it('give no victor for a draw or a win, and wait only while you are in', () => {
    const round: RoundRecord = { stage: 3, round: 2, fights: [fight(1, 3, 'draw')], damage: [], gold: [], eliminated: [], places: [], forged: [] };
    expect(inGame([null, null, null, null]).results(round, true)).toMatchObject({ outcome: 'Draw', taken: 0, knockedOut: null, waiting: true, victor: null });
    expect(inGame([null, 4, null, null], 4).results(round, true).waiting).toBe(false);
    expect(inGame([null, null, null, null]).results({ ...round, fights: [fight(1, 3, 'A')] }, false)).toMatchObject({ outcome: 'Victory', victor: null });
  });
});

describe('the timer', () => {
  it('counts down from the time its step started with, and starts again with each step and Council group', () => {
    const { flow } = recorded();
    const state = (kind: 'council' | 'planning', ms: number, group = 0) =>
      ({ stage: 2, round: 1, step: { kind, ms }, council: kind === 'council' ? { group } : null, me: { placement: null } }) as unknown as MatchView;
    flow.receive({ type: 'state', state: state('council', 15000) }, 0);
    expect([flow.secondsLeft(0), flow.timerShare(0)]).toEqual([15, 1]);
    expect([flow.secondsLeft(5000), flow.timerShare(6000)]).toEqual([10, 0.6]);
    flow.receive({ type: 'state', state: state('council', 9000) }, 6000);
    expect(flow.timerShare(6000)).toBe(0.6);
    flow.receive({ type: 'state', state: state('council', 15000, 1) }, 7000);
    expect(flow.timerShare(7000)).toBe(1);
    flow.receive({ type: 'state', state: state('planning', 45000) }, 8000);
    expect([flow.secondsLeft(8000 + 44001), flow.timerShare(8000 + 22500), flow.timerShare(8000 + 60000)]).toEqual([1, 0.5, 0]);
  });
});

describe('the Council', () => {
  it('waits only for the others in the group picking now who have not picked yet', () => {
    const { flow } = recorded();
    const option = (pickedBy: number | null) => ({ unitId: 'sam', item: 'blade', ring: false, pickedBy });
    const council = (picks: (number | null)[], groups: number[][], group: number) =>
      ({ council: { options: picks.map(option), groups, group } }) as unknown as MatchView;
    expect(flow.councilWaiting()).toEqual([]);
    flow.state = council([1, null, 3, null], [[0, 1, 2, 3, 4]], 0);
    expect(flow.councilWaiting()).toEqual([2, 4]);
    flow.state = council([0, null, null], [[0, 5], [6, 7]], 1);
    expect(flow.councilWaiting()).toEqual([6, 7]);
    flow.state = { council: null } as unknown as MatchView;
    expect(flow.councilWaiting()).toEqual([]);
  });
});

describe("other players' boards", () => {
  function viewing(kind: 'council' | 'planning' | 'over', placements: (number | null)[]) {
    const { flow } = recorded();
    flow.you = 1;
    flow.state = {
      step: { kind, ms: 30000 },
      players: placements.map((placement, seat) => ({ seat, placement, board: [], bench: [] })),
      me: { seat: 1, placement: placements[1], hp: 40, gold: 10, streak: 0, gifts: [] },
      ring: { state: 'held', holder: 3, bearer: 42, corruption: 5, hobbitFights: 0 },
    } as unknown as MatchView;
    flow.show = { kind };
    return flow;
  }

  it('shows another player still in, and the person\'s own again with their seat, null or a fight', () => {
    const flow = viewing('planning', [null, null, null, 8]);
    expect([flow.canViewBoards, flow.viewed()]).toEqual([true, null]);
    flow.viewBoard(2);
    expect(flow.viewed()).toBe(flow.state!.players[2]);
    expect(flow.canViewBoard(3)).toBe(false);
    flow.viewBoard(3);
    expect(flow.viewed()?.seat).toBe(2);
    flow.viewBoard(0);
    expect(flow.viewed()?.seat).toBe(0);
    flow.viewBoard(1);
    expect(flow.viewed()).toBeNull();
    flow.viewBoard(2);
    flow.viewBoard(null);
    expect(flow.viewed()).toBeNull();
    flow.viewBoard(9);
    expect(flow.viewed()).toBeNull();

    flow.viewBoard(2);
    const round: RoundRecord = { stage: 2, round: 1, fights: [], damage: [], gold: [], eliminated: [], places: [], forged: [] };
    flow.receive({ type: 'round', round }, 0);
    expect([flow.canViewBoards, flow.viewed()]).toEqual([false, null]);
    flow.show = { kind: 'planning' };
    expect(flow.viewed()).toBeNull();
  });

  it("starts planning after a Council on the person's own board, and keeps the view through later states of a step", () => {
    const flow = viewing('council', [null, null, null]);
    const state = (kind: 'council' | 'planning', round: number): MatchView => ({ ...flow.state!, round, step: { kind, ms: 30000 }, council: null });
    flow.receive({ type: 'state', state: state('council', 4) }, 0);
    flow.viewBoard(2);
    flow.receive({ type: 'state', state: state('council', 4) }, 1000);
    expect(flow.viewed()?.seat).toBe(2);
    flow.receive({ type: 'state', state: state('planning', 5) }, 2000);
    expect([flow.show.kind, flow.viewed()]).toEqual(['planning', null]);
    flow.viewBoard(2);
    flow.receive({ type: 'state', state: state('planning', 5) }, 3000);
    expect(flow.viewed()?.seat).toBe(2);
    flow.receive({ type: 'state', state: state('planning', 6) }, 4000);
    expect([flow.show.kind, flow.viewed()]).toEqual(['planning', null]);
  });

  it('can be looked at in a Council too, but not once the game is over for the person', () => {
    const council = viewing('council', [null, null, null]);
    council.viewBoard(2);
    expect(council.viewed()?.seat).toBe(2);
    const over = viewing('over', [null, 3, null]);
    over.viewBoard(2);
    expect([over.canViewBoards, over.viewed()]).toEqual([false, null]);
  });

  it('goes back to the person\'s board when the player looked at is knocked out', () => {
    const flow = viewing('planning', [null, null, null]);
    flow.viewBoard(2);
    flow.state = { ...flow.state!, players: flow.state!.players.map((p) => (p.seat === 2 ? { ...p, placement: 3 } : p)) };
    expect(flow.viewed()).toBeNull();
  });

  it("knows where the One Ring is on any player's board", () => {
    const flow = viewing('planning', [null, null, null, null]);
    expect(flow.ringOf(3)).toEqual({ bearer: 42, corruption: 5 });
    expect([flow.ringOf(2), flow.planningRing()]).toEqual([null, null]);
  });

  it('shows the boards and traits of the bots in a game against them, as the game has them', async () => {
    const host = fakeHost();
    let connection: ServerGame | null = null;
    const { flow } = recorded((message) => connection!.send(message));
    connection = new ServerGame(7, { message: (m) => flow.receive(m, host.time), closed: () => {} }, host);
    await flush();
    let looked = 0;
    let activeTraits = 0;
    for (let i = 0; i < 3000 && flow.show.kind !== 'over' && looked < 6; i++) {
      const { show } = flow;
      if (show.kind === 'planning') {
        looked++;
        for (const p of flow.state!.players) {
          flow.viewBoard(p.seat);
          const viewed = flow.viewed();
          if (p.seat === flow.you || p.placement !== null) {
            expect(viewed).toBeNull();
            continue;
          }
          expect(viewed).toEqual(p);
          activeTraits += traitRows(viewed!.board, viewed!.gifts).filter((row) => row.level !== null).length;
        }
        flow.ready();
      } else if (show.kind === 'fight') {
        expect(flow.viewed()).toBeNull();
        flow.update(1000, host.time + flow.state!.step.ms!);
      } else if (show.kind === 'results') {
        flow.update(0, show.until);
      } else {
        host.time += flow.state!.step.ms ?? 0;
        connection.update();
      }
      await flush();
    }
    expect(looked).toBe(6);
    expect(activeTraits).toBeGreaterThan(0);
    connection.close();
  });
});

describe('the damage meter', () => {
  it('follows each of your fights as it plays, then has the whole of it through the results and waiting', async () => {
    const host = fakeHost();
    let connection: ServerGame | null = null;
    const { flow } = recorded((message) => connection!.send(message));
    connection = new ServerGame(5, { message: (m) => flow.receive(m, host.time), closed: () => {} }, host);
    await flush();
    const recaps: (readonly CombatEvent[])[] = [];
    let waitedAfterFight = false;
    const expectRecap = (round: RoundRecord) => {
      if (yourFight(round, 0) === null) expect(flow.meterFight()).toBeNull();
      else expect(flow.meterFight()!.events).toBe(recaps.at(-1));
    };
    for (let i = 0; i < 3000 && !(recaps.length >= 2 && waitedAfterFight); i++) {
      const { show } = flow;
      if (show.kind === 'council') {
        expect(flow.meterFight()).toBeNull();
        host.time += flow.state!.step.ms ?? 0;
        connection.update();
      } else if (show.kind === 'waiting') {
        expectRecap(show.round);
        if (yourFight(show.round, 0) !== null) waitedAfterFight = true;
        host.time += flow.state!.step.ms ?? 0;
        connection.update();
      } else if (show.kind === 'planning') {
        expect(flow.meterFight()).toBeNull();
        flow.ready();
      } else if (show.kind === 'fight') {
        flow.update(0.2, host.time);
        expect(flow.meterFight()).toEqual({ events: show.playback.combat.events, team: yourTeam(show.fight, 0) });
        expect(show.playback.combat.isOver()).toBe(false);
        finish(flow, host.time + flow.state!.step.ms!);
        const recap = flow.meterFight()!;
        expect(recap.team).toBe(yourTeam(show.fight, 0));
        expect(recap.events).toEqual(simulateCombat(show.fight.input).events);
        expect(recap.events.at(-1)?.type).toBe('end');
        if (recaps.length > 0) expect(recap.events).not.toBe(recaps.at(-1));
        recaps.push(recap.events);
        expect(flow.meterFight()!.events).toBe(recap.events);
      } else if (show.kind === 'results') {
        expectRecap(show.round);
        flow.update(0, show.until);
        const waiting = flow.show;
        expect(waiting.kind).toBe('waiting');
        if (waiting.kind === 'waiting') {
          expectRecap(waiting.round);
          if (yourFight(waiting.round, 0) !== null) waitedAfterFight = true;
        }
      }
      await flush();
    }
    expect(recaps.length).toBeGreaterThanOrEqual(2);
    expect(waitedAfterFight).toBe(true);
    connection.close();
  });
});

describe('results', () => {
  it('name outcomes for the team played, order standings and write places', () => {
    expect([outcomeText('A', 'A'), outcomeText('B', 'A'), outcomeText('draw', 'B')]).toEqual(['Victory', 'Defeat', 'Draw']);
    const players = [
      { seat: 0, placement: 3, hp: -4 },
      { seat: 1, placement: null, hp: 20 },
      { seat: 2, placement: 2, hp: 0 },
      { seat: 3, placement: null, hp: 60 },
    ];
    expect(standings(players).map((p) => p.seat)).toEqual([3, 1, 2, 0]);
    expect([1, 2, 3, 4, 11].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th']);
  });
});

describe('what a round does to the person', () => {
  const me = (changes: Partial<PlayerView> = {}) => ({ seat: 1, hp: 64, gold: 34, streak: -3, placement: null, gifts: [], ...changes }) as unknown as PlayerView;
  const round = (changes: Partial<RoundRecord> = {}): RoundRecord => ({
    stage: 3,
    round: 2,
    fights: [],
    damage: [{ seat: 1, amount: 8 }],
    gold: [{ seat: 1, win: 0, streak: 1, loot: 0, rings: 0 }],
    eliminated: [],
    places: [],
    forged: [],
    ...changes,
  });
  const amounts = (change: RoundChange) => change.gold!.lines.map((l) => [l.source, l.amount]);

  it("takes the HP lost, then adds the fights' gold, interest on what is held after it, and the next round's base income", () => {
    const change = roundChange(round(), me(), false, true);
    expect(change.hp).toEqual({ before: 72, after: 64 });
    expect(change.gold!.from).toBe(34);
    expect(amounts(change)).toEqual([
      ['lossStreak', 1],
      ['interest', 3],
      ['base', 5],
    ]);
    expect(change.gold!.lines.map((l) => l.detail)).toEqual(['For 3 losses in a row.', 'On the 35 gold you hold as round 3-3 starts.', 'Base income as round 3-3 starts.']);
  });

  it('works out the same from a view after the gold is paid', () => {
    expect(roundChange(round(), me({ gold: 43 }), true, true)).toEqual(roundChange(round(), me(), false, true));
  });

  it('lists loot and the Seven after a PvE round', () => {
    const pve = round({ round: 7, damage: [], gold: [{ seat: 1, win: 0, streak: 0, loot: 3, rings: 2 }] });
    expect(amounts(roundChange(pve, me({ gold: 20 }), false, true))).toEqual([
      ['loot', 3],
      ['rings', 2],
      ['interest', 2],
      ['base', 5],
    ]);
  });

  it('has the interest and base income that a Council pays as it starts', () => {
    const beforeCouncil = round({ round: 3, damage: [], gold: [{ seat: 1, win: 1, streak: 2, loot: 0, rings: 0 }] });
    const change = roundChange(beforeCouncil, me({ gold: 47, streak: 4 }), false, true);
    expect(amounts(change)).toEqual([
      ['win', 1],
      ['winStreak', 2],
      ['interest', 5],
      ['base', 5],
    ]);
    expect(change.hp).toEqual({ before: 64, after: 64 });
    expect(roundChange(beforeCouncil, me({ gold: 47 + 1 + 2 + 5 + 5, streak: 4 }), true, true).gold!.from).toBe(47);
  });

  it('has no interest or base income in the round that ends the game', () => {
    const last = round({ damage: [], gold: [{ seat: 1, win: 1, streak: 2, loot: 0, rings: 0 }], eliminated: [0], places: [2] });
    const change = roundChange(last, me({ gold: 47, streak: 4 }), false, false);
    expect(amounts(change)).toEqual([
      ['win', 1],
      ['winStreak', 2],
    ]);
    expect(roundChange(last, me({ gold: 50, streak: 4 }), true, false).gold!.from).toBe(47);
  });

  it('pays interest past 5 with Treasure of Erebor', () => {
    const plain = round({ damage: [], gold: [] });
    const rich = me({ gold: 79, gifts: ['treasure-of-erebor'] });
    expect(amounts(roundChange(plain, rich, false, true))).toEqual([
      ['interest', 7],
      ['base', 5],
    ]);
    expect(roundChange(plain, me({ gold: 91, gifts: ['treasure-of-erebor'] }), true, true).gold!.from).toBe(79);
  });

  it('names the components the forge of Erebor made the person, from the round’s report, with the gold', () => {
    expect(roundChange(round(), me(), false, true).gold!.forged).toEqual([]);
    const forged = round({ forged: [{ seat: 0, items: ['bow'] }, { seat: 1, items: ['blade'] }] });
    expect(forgedFor(forged, 1)).toEqual(['blade']);
    expect(forgedFor(forged, 2)).toEqual([]);
    expect(roundChange(forged, me(), false, true).gold!.forged).toEqual(['blade']);
    expect(roundChange(forged, me(), false, true).gold!.lines).toEqual(roundChange(round(), me(), false, true).gold!.lines);
  });

  it('has no gold for a person who is out, and HP no lower than 0', () => {
    const out = round({ damage: [{ seat: 1, amount: 12 }], eliminated: [1], places: [8] });
    expect(roundChange(out, me({ hp: -5 }), false, true)).toEqual({ hp: { before: 7, after: 0 }, gold: null });
    expect(roundChange(round(), me({ placement: 5 }), true, true).gold).toBeNull();
  });

  it('flies one coin per gold, up to 24, with bigger coins above that', () => {
    expect(coinValues([1, 3, 5])).toEqual([[1], [1, 1, 1], [1, 1, 1, 1, 1]]);
    const big = coinValues([3, 5, 30]);
    expect(big.map((coins) => coins.reduce((a, b) => a + b, 0))).toEqual([3, 5, 30]);
    expect(big.flat().length).toBe(24);
    expect(big.every((coins) => coins.length > 0)).toBe(true);
    const lopsided = coinValues([1, 1, 1, 1, 1, 30]);
    expect(lopsided.flat().length).toBe(24);
    expect(lopsided.map((coins) => coins.reduce((a, b) => a + b, 0))).toEqual([1, 1, 1, 1, 1, 30]);
  });
});
