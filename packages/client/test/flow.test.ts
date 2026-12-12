import { TIMERS, fightLeadSeconds, type ClientMessage, type FightRecord, type LobbyView, type MatchView, type RoundRecord, type ServerMessage } from '@lotr-tactics/server';
import { TICKS_PER_SECOND, simulateCombat, type CombatEvent, type CombatInput, type PlayerView, type Team } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { yourFight, yourTeam } from '../src/fights.js';
import { PlayFlow, coinValues, forgedFor, ordinal, outcomeText, roundChange, standings, type FlowHooks, type RoundChange } from '../src/flow.js';
import type { ReplayMismatch } from '../src/replay.js';
import { skip } from '../src/test-mode.js';
import { traitRows } from '../src/traits.js';
import { ServerGame, fakeHost, flush } from './server-game.js';

/** A flow that records what it asks of the page. */
function recorded(send: (message: ClientMessage) => void = () => {}) {
  const calls = { sent: [] as ClientMessage[], fights: [] as Team[], menus: [] as string[], joinable: [] as string[], mismatches: [] as ReplayMismatch[] };
  const hooks: FlowHooks = {
    send: (message) => {
      calls.sent.push(message);
      send(message);
    },
    fight: (_, team) => calls.fights.push(team),
    menu: (message) => calls.menus.push(message),
    joinable: (code) => calls.joinable.push(code),
    mismatch: (mismatch) => calls.mismatches.push(mismatch),
  };
  return { flow: new PlayFlow(hooks), calls };
}

/** Plays the fight on screen to its end and through its afterglow, so its results open at `now`. */
function finish(flow: PlayFlow, now: number): void {
  while (flow.show.kind === 'fight') flow.update(1, now);
}

const lobby = (started: boolean): LobbyView => ({
  code: 'ABCDE',
  host: 0,
  started,
  seats: [{ kind: 'person', name: 'Ann', connected: true }, { kind: 'person', name: 'Bo', connected: false }],
});

describe('the play flow', () => {
  it('joins a lobby, shows it until the game starts, and goes back to the menu when told', () => {
    const { flow, calls } = recorded();
    flow.receive({ type: 'joined', code: 'ABCDE', seat: 1, token: 't' }, 0);
    expect([flow.you, calls.joinable]).toEqual([1, []]);
    flow.receive({ type: 'lobby', lobby: lobby(false) }, 0);
    expect(flow.show.kind).toBe('lobby');
    // Its code is offered once, while it can be joined.
    flow.receive({ type: 'lobby', lobby: lobby(false) }, 0);
    expect(calls.joinable).toEqual(['ABCDE']);
    expect([flow.seatName(0), flow.seatName(1), flow.seatName(5)]).toEqual(['Ann', 'You', 'Seat 6']);
    flow.receive({ type: 'refused', request: 'start', reason: 'Only the host can start the game.' }, 0);
    expect(flow.lobbyMessage).toBe('Only the host can start the game.');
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
    // The fight step's view has the forge's heat raised and spent, and its component held back.
    flow.receive({ type: 'state', state: at('fight', 2, 0) }, 0);
    expect(flow.forgeHeat()).toBe(3);
    // The next round's planning has it paid.
    flow.receive({ type: 'state', state: at('planning', 3, 0) }, 0);
    expect(flow.forgeHeat()).toBe(0);
    // A fight step whose planning the page didn't see shows the latest.
    flow.receive({ type: 'state', state: at('fight', 4, 1) }, 0);
    expect(flow.forgeHeat()).toBe(1);
  });

  it('knows a game in which the person is alone with bots, which ends offering another against bots', () => {
    const { flow } = recorded();
    expect(flow.alone).toBe(false);
    flow.receive({ type: 'lobby', lobby: lobby(true) }, 0);
    expect(flow.alone).toBe(false);
    const bot = { kind: 'bot', name: 'Bot 1', connected: false } as const;
    flow.receive({ type: 'lobby', lobby: { ...lobby(true), seats: [{ kind: 'person', name: 'Ann', connected: true }, bot, { ...bot, name: 'Bot 2' }] } }, 0);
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

  it('goes straight to the results of a round with no fight of yours, as when only your ghost fought', () => {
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
    expect(flow.show).toEqual({ kind: 'results', round, until: 5000 + TIMERS.results * 1000 });
    expect(calls.fights).toEqual([]);
  });

  it('plays a game against bots: your fight from your side, then the results, then Ready once while still in', async () => {
    const host = fakeHost();
    let connection: ServerGame | null = null;
    const { flow, calls } = recorded((message) => connection!.send(message));
    // The last view from planning, which the HUD keeps showing while the fight plays.
    let planned: MatchView | null = null;
    const message = (m: ServerMessage) => {
      if (m.type === 'state' && m.state.step.kind === 'planning') planned = m.state;
      flow.receive(m, host.time);
    };
    connection = new ServerGame(5, { message, closed: () => {} }, host);
    await flush();
    expect([flow.show.kind, flow.you, flow.inGame]).toEqual(['planning', 0, true]);
    expect(flow.fightInput()).toBeNull();
    // No round's results shown yet, so none has cost anything.
    expect(flow.lastTaken()).toBeNull();
    expect(flow.secondsLeft(host.time)).toBe(Math.ceil(flow.state!.step.ms! / 1000));

    let rounds = 0;
    let readies = 0;
    let checked = 0;
    let hurt = 0;
    let waitedDecided = 0;
    // What the last results said the round would do to the person's gold.
    let promised: RoundChange | null = null;
    for (let i = 0; i < 3000 && flow.show.kind !== 'over'; i++) {
      const { show } = flow;
      if (promised !== null && (show.kind === 'council' || show.kind === 'planning')) {
        // The next step's gold is what the results showed coming in.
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
        // A fight link carries the fight as it plays, and in its results.
        expect(flow.fightInput()).toBe(show.fight.input);
        // The fight opens with the lead-in the fight step allows for, before tick 0.
        expect([show.playback.time, show.playback.combat.tick]).toEqual([-fightLeadSeconds(show.playback.combat.events) * TICKS_PER_SECOND, 0]);
        // The fight step's view has the fights' outcome in it, but the HUD shows HP, streaks and
        // places as they were planned; the rest is live, since the person can shop.
        const shown = flow.shownView();
        expect([shown.me.hp, shown.me.streak, shown.me.placement]).toEqual([planned!.me.hp, planned!.me.streak, planned!.me.placement]);
        expect(shown.players.map((p) => [p.hp, p.streak, p.placement])).toEqual(planned!.players.map((p) => [p.hp, p.streak, p.placement]));
        expect([shown.me.gold, shown.me.shop, shown.me.bench]).toEqual([flow.state!.me.gold, flow.state!.me.shop, flow.state!.me.bench]);
        expect(flow.shownView()).toBe(shown);
        // While the fight plays, the gold tooltip doesn't take its gold from the round: that would tell its outcome.
        expect(flow.decidedFight()).toBeNull();
        expect([planned!.stage, planned!.round]).toEqual([show.round.stage, show.round.round]);
        expect([flow.state!.stage, flow.state!.round, flow.state!.phase]).toEqual([show.round.stage, show.round.round, 'fight']);
        expect(flow.canShop).toBe(flow.state!.me.placement === null);
        expect(flow.trackedTeam().board).toBe(show.fight.input.teams[yourTeam(show.fight, 0)]);
        // The result isn't told before the fight has played.
        expect(flow.outcome(show.round.stage, show.round.round)).toBeNull();
        const outcomes = flow.outcomesShown;
        flow.update(1000, host.time);
        expect(flow.show.kind).toBe('results');
        expect(flow.fightInput()).toBe(show.fight.input);
        expect(flow.shownView()).toBe(flow.state);
        // Once it is decided and until the step pays it, its gold comes from the round's report.
        const earned = show.round.gold.find((g) => g.seat === 0);
        const left = flow.state!.players.filter((p) => p.placement === null && !show.round.eliminated.includes(p.seat)).length;
        expect(flow.decidedFight()).toEqual({ gold: { win: earned?.win ?? 0, streak: earned?.streak ?? 0, loot: earned?.loot ?? 0, rings: earned?.rings ?? 0 }, goesOn: left > 1 });
        // As the results say: no interest or base income after the round that ends the game.
        if (left <= 1) {
          const lines = flow.results(show.round, false).change.gold?.lines ?? [];
          expect(lines.filter((l) => l.source === 'interest' || l.source === 'base')).toEqual([]);
        }
        expect(flow.trackedTeam()).toBe(flow.me());
        expect(flow.outcome(show.round.stage, show.round.round)).toBe(flow.results(show.round, false).outcome);
        // The stage tracker is drawn again with it.
        expect(flow.outcomesShown).toBe(outcomes + 1);
      } else if (show.kind === 'results') {
        const results = flow.results(show.round, false);
        expect([results.stage, results.round]).toEqual([show.round.stage, show.round.round]);
        expect(['Victory', 'Defeat', 'Draw', 'No fight']).toContain(results.outcome);
        // Only a Defeat shows who won it.
        expect(results.victor !== null).toBe(results.outcome === 'Defeat');
        expect(results.taken).toBe(show.round.damage.find((d) => d.seat === 0)?.amount ?? 0);
        expect(results.change.hp.before - results.change.hp.after).toBe(flow.me().hp > 0 ? results.taken : results.change.hp.before);
        promised = results.change;
        // The HP tooltip gives what this round, the latest shown, cost.
        expect(flow.lastTaken()).toBe(results.change.hp.before - results.change.hp.after);
        hurt += results.change.hp.before > results.change.hp.after ? 1 : 0;
        const before = calls.sent.length;
        flow.update(0, show.until - 1);
        expect(flow.show.kind).toBe('results');
        const decided = flow.decidedFight();
        flow.update(0, show.until);
        expect(flow.show.kind).toBe('waiting');
        // Waiting for the others, the fight is still decided and its gold still unpaid.
        if (flow.state!.step.kind === 'fight' && flow.state!.stage === show.round.stage && flow.state!.round === show.round.round) {
          expect(decided).not.toBeNull();
          expect(flow.decidedFight()).toEqual(decided);
          waitedDecided++;
        }
        const sent = calls.sent.slice(before);
        expect(sent).toEqual(flow.me().placement === null ? [{ type: 'ready' }] : []);
        readies += sent.length;
      } else if (show.kind === 'waiting') {
        // Out of the game, nobody waits for the person: the step runs out.
        host.time += flow.state!.step.ms ?? 0;
        connection.update();
      }
      await flush();
    }
    expect(flow.show.kind).toBe('over');
    // A win ends on its results: the game's last gold is what they showed coming in.
    if (promised?.gold != null) expect(flow.state!.me.gold).toBe(promised.gold.from + promised.gold.lines.reduce((sum, l) => sum + l.amount, 0));
    expect(flow.me().placement).not.toBeNull();
    expect(rounds).toBeGreaterThan(5);
    expect(readies).toBeGreaterThan(5);
    expect(checked).toBeGreaterThan(5);
    // Some rounds cost HP, so lastTaken was checked against more than one value.
    expect(hurt).toBeGreaterThan(0);
    expect(waitedDecided).toBeGreaterThan(5);
    // Every fight the page replayed ended as the game's result says.
    expect(calls.mismatches).toEqual([]);
    connection.close();
  });
});

describe("while the person's fight plays", () => {
  const state = (kind: 'planning' | 'fight' | 'council', stage: number, round: number, hp: number, gold = 10) =>
    ({
      stage,
      round,
      step: { kind, ms: 30000 },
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
    // Its result is the sim's, as the server would send it.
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
    // A server whose sim ended the fight differently.
    const bad: RoundRecord = { ...good, fights: [{ ...sent, result: { ...sent.result, outcome: 'A', finalTick: sent.result.finalTick + 1 } }] };
    flow.receive({ type: 'round', round: bad }, 20);
    expect(calls.fights).toEqual([]);
    expect(flow.show).toEqual({ kind: 'results', round: bad, until: 20 + TIMERS.results * 1000 });
    // Enough to replay it: the fight with its input, and where the replay differs.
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
    // The results are the server's, and say the fight wasn't shown; the damage meter shows nothing of it.
    expect(flow.results(bad, false)).toMatchObject({ outcome: 'Victory', unshown: true });
    expect(flow.meterFight()).toBeNull();
    // The next round's fight, which matches, plays as usual.
    flow.receive({ type: 'state', state: state('planning', 2, 2, 93) }, 5000);
    const next = { ...good, round: 2 };
    flow.receive({ type: 'round', round: next }, 5010);
    expect(flow.show.kind).toBe('fight');
    expect(calls.fights).toEqual(['A']);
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
    // The fight step's views have the fight's damage in them, and the person shops: 4 gold spent.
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
    // The next round's planning.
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

    // Cut short before its end by the next step, it stays as it was.
    const cut = watch();
    cut.flow.update(0.2, 15);
    cut.flow.receive({ type: 'state', state: state('planning', 2, 2, 93) }, 20);
    expect(cut.flow.show.kind).toBe('planning');
    expect(cut.playback.combat.isOver()).toBe(false);
    const left = [cut.playback.time, cut.playback.poseTime];
    cut.flow.update(1, 30);
    expect([cut.playback.time, cut.playback.poseTime]).toEqual(left);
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
    // The damage meter has the whole fight.
    expect(flow.meterFight()!.events).toEqual(simulateCombat(round.fights[0]!.input).events);
    expect(calls.sent).toEqual([]);
    skip(flow, 40);
    expect(flow.show).toEqual({ kind: 'waiting', round });
    expect(calls.sent).toEqual([{ type: 'ready' }]);
    // Nothing more to skip.
    skip(flow, 50);
    expect(flow.show.kind).toBe('waiting');
    expect(calls.sent).toHaveLength(1);
  });

  it('keep the gold the results showed as they opened when the person spends while they are on screen', () => {
    const { flow } = recorded();
    // Two players, so the game goes on to 2-2 and pays its income.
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
    // 30 gold spent while the results are on screen: what they show stays as it was.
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
    // A Council comes next: no more shopping.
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
    // A planning view from an earlier round isn't the one this fight came from.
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
    // Knocked out in it, the person's board would be empty in the views that follow.
    flow.receive({ type: 'state', state: state('fight', 2, 2, -3) }, 10);
    const team = flow.trackedTeam();
    expect(team.board).toBe(round.fights[0]!.input.teams.B);
    expect(team.gifts).toEqual(['shire-folk']);
    // The same each frame, so the tracker isn't drawn again.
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

  /** A flow in seat 1 of a game whose players have these placements. */
  function inGame(placements: (number | null)[], mePlacement: number | null = null) {
    const { flow } = recorded();
    flow.you = 1;
    flow.lobby = { code: 'ABCDE', host: 0, started: true, seats: placements.map((_, i) => ({ kind: 'bot', name: `Bot ${i}`, connected: false })) };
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
    // Players a round knocks out are placed only when its fight step ends, so the places come from the round.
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
    // Seat 1 played away, as team B, and lost to seat 0, of whose units none survived.
    expect(results.victor).toEqual({ seat: 0, unit: null });
    expect(flow.results({ ...round, eliminated: [2, 1, 4], places: [6, 7, 8] }, false).knockedOut).toBe(7);
  });

  it('say when there was no fight of yours, and wait only while you are in', () => {
    const round: RoundRecord = { stage: 3, round: 2, fights: [fight(2, 3, 'draw')], damage: [], gold: [], eliminated: [], places: [], forged: [] };
    expect(inGame([null, null, null, null]).results(round, true)).toMatchObject({ outcome: 'No fight', taken: 0, knockedOut: null, waiting: true, victor: null });
    expect(inGame([null, 4, null, null], 4).results(round, true).waiting).toBe(false);
    expect(inGame([null, null, null, null]).results({ ...round, fights: [fight(1, 3, 'draw')] }, false)).toMatchObject({ outcome: 'Draw', victor: null });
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
    // A later state of the same turn keeps the turn's length.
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
    // Seats 1 and 3 have picked, and you are seat 0.
    flow.state = council([1, null, 3, null], [[0, 1, 2, 3, 4]], 0);
    expect(flow.councilWaiting()).toEqual([2, 4]);
    // Only the group picking now counts.
    flow.state = council([0, null, null], [[0, 5], [6, 7]], 1);
    expect(flow.councilWaiting()).toEqual([6, 7]);
    flow.state = { council: null } as unknown as MatchView;
    expect(flow.councilWaiting()).toEqual([]);
  });
});

describe("other players' boards", () => {
  /** A flow in seat 1, in a step of this kind, with players whose placements are these. */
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
    // Someone who is out has nothing left to show, so the view stays where it was.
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
    // A seat that isn't in the game.
    flow.viewBoard(9);
    expect(flow.viewed()).toBeNull();

    // The round's fights bring the person's own board back for the next step.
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
    // A later state of the Council, such as another group's turn.
    flow.receive({ type: 'state', state: state('council', 4) }, 1000);
    expect(flow.viewed()?.seat).toBe(2);
    // The Council is over and the next round's planning starts, with no fights between them.
    flow.receive({ type: 'state', state: state('planning', 5) }, 2000);
    expect([flow.show.kind, flow.viewed()]).toEqual(['planning', null]);
    flow.viewBoard(2);
    flow.receive({ type: 'state', state: state('planning', 5) }, 3000);
    expect(flow.viewed()?.seat).toBe(2);
    // The start round goes straight on to the next round's planning, with no fights between them.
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
        flow.update(1000, host.time);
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
    /** The whole of each of the person's fights so far, as the meter had it after the fight. */
    const recaps: (readonly CombatEvent[])[] = [];
    let waitedAfterFight = false;
    // The meter after a fight: the last fight's recap if this round had one of the person's fights, otherwise nothing.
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
        finish(flow, host.time);
        const recap = flow.meterFight()!;
        expect(recap.team).toBe(yourTeam(show.fight, 0));
        expect(recap.events).toEqual(simulateCombat(show.fight.input).events);
        expect(recap.events.at(-1)?.type).toBe('end');
        // A new recap for each fight, not the last one's.
        if (recaps.length > 0) expect(recap.events).not.toBe(recaps.at(-1));
        recaps.push(recap.events);
        // Worked out once.
        expect(flow.meterFight()!.events).toBe(recap.events);
      } else if (show.kind === 'results') {
        expectRecap(show.round);
        flow.update(0, show.until);
        // Waiting, until the game's answer to Ready arrives.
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

  it('has no interest or base income when a Council comes next', () => {
    const beforeCouncil = round({ round: 3, damage: [], gold: [{ seat: 1, win: 1, streak: 2, loot: 0, rings: 0 }] });
    const change = roundChange(beforeCouncil, me({ gold: 47, streak: 4 }), false, true);
    expect(amounts(change)).toEqual([
      ['win', 1],
      ['winStreak', 2],
    ]);
    expect(change.hp).toEqual({ before: 64, after: 64 });
    expect(roundChange(beforeCouncil, me({ gold: 50, streak: 4 }), true, true).gold!.from).toBe(47);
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
    // It changes nothing in the gold.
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
    // Many small lines next to a big one still make 24 coins, each line at least one.
    const lopsided = coinValues([1, 1, 1, 1, 1, 30]);
    expect(lopsided.flat().length).toBe(24);
    expect(lopsided.map((coins) => coins.reduce((a, b) => a + b, 0))).toEqual([1, 1, 1, 1, 1, 30]);
  });
});
