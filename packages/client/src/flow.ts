// The play page's steps, without the DOM (docs/game-spec.md section 12, docs/server-spec.md
// section 10): what the page shows as the game's messages arrive and time passes, and what it
// sends back. play.ts draws it and passes the person's clicks on. No Three.js or DOM, so it can
// be tested.

import {
  TICKS_PER_SECOND,
  baseIncome,
  checkAction,
  createCombat,
  interestOn,
  nextRound,
  roundType,
  simulateCombat,
  type Action,
  type ActionResult,
  type CombatEvent,
  type CombatInput,
  type GiftId,
  type ItemId,
  type Outcome,
  type PlayerView,
  type RoundType,
  type Team,
} from '@lotr-tactics/sim';
import {
  TIMERS,
  type ClientMessage,
  type FightRecord,
  type LobbyView,
  type MatchView,
  type PublicPlayer,
  type RoundRecord,
  type ServerMessage,
} from '@lotr-tactics/server';
import { victorOf, yourFight, yourTeam, type Victor } from './fights.js';
import { Playback } from './playback.js';
import { replayDifferences, type ReplayMismatch } from './replay.js';
import { actionCue, cue } from './sound.js';
import type { DecidedFight } from './hud.js';
import type { StarredHolder } from './traits.js';

/** How long a finished fight stays on screen, in ticks of fight time, before the results. */
const FIGHT_END_TICKS = TIMERS.fightHold * TICKS_PER_SECOND;

/** What the page shows. The game's own step comes from the server; fights and results are shown here. */
export type Show =
  | { kind: 'menu' }
  | { kind: 'lobby' }
  | { kind: 'council' }
  | { kind: 'planning' }
  | { kind: 'fight'; round: RoundRecord; fight: FightRecord; playback: Playback }
  | { kind: 'results'; round: RoundRecord; until: number }
  /** The results have been shown and Ready sent: waiting for the next step. */
  | { kind: 'waiting'; round: RoundRecord }
  | { kind: 'over' };

/**
 * The units and Gifts whose traits the trait tracker shows: a player's board, the person's or one
 * they are looking at, or the person's side in a fight.
 */
export interface TrackedTeam {
  readonly board: readonly (StarredHolder | null)[];
  /** The bench, whose copies a trait's tooltip counts as owned; a fight's side has none. */
  readonly bench?: readonly (StarredHolder | null)[];
  readonly gifts: readonly GiftId[];
}

const NO_GIFTS: readonly GiftId[] = [];

/** Where the One Ring is among a player's units, while they hold it. */
export interface PlanningRing {
  readonly bearer: number | null;
  readonly corruption: number;
}

/** Where a round's gold comes from: its fights' gold, paid as the fight step ends, then the next round's income as it starts. */
export type IncomeSource = 'win' | 'winStreak' | 'lossStreak' | 'loot' | 'rings' | 'interest' | 'base';

/** One part of the gold a round brings in. */
export interface IncomeLine {
  readonly source: IncomeSource;
  readonly amount: number;
  /** Its name, short enough to sit under its icon. */
  readonly label: string;
  /** What it is for, unless its label says it all. */
  readonly detail: string | null;
}

/** What a round does to the person's HP and gold. */
export interface RoundChange {
  readonly hp: { readonly before: number; readonly after: number };
  /**
   * The gold held before the round's gold comes in, and each part of it in the order it is paid;
   * null for a person who is out.
   */
  readonly gold: { readonly from: number; readonly lines: readonly IncomeLine[]; readonly forged: readonly ItemId[] } | null;
}


/** The item components the round's forge of Erebor made a player, from the round's report: none if it names none. */
export function forgedFor(round: RoundRecord, seat: number): readonly ItemId[] {
  return round.forged.find((f) => f.seat === seat)?.items ?? [];
}

/** A round's results: the person's fight, and what it did to their HP and gold. */
export interface RoundResults {
  readonly stage: number;
  readonly round: number;
  readonly type: RoundType;
  readonly outcome: 'Victory' | 'Defeat' | 'Draw' | 'No fight';
  /** Damage the person took. */
  readonly taken: number;
  /** What the round does to the person's HP and gold, as it was when its results opened. */
  readonly change: RoundChange;
  /** The place the person finishes in, if this round knocks them out, or null. */
  readonly knockedOut: number | null;
  /** Who beat the person, for a Defeat: the opponent and their strongest unit left standing; null otherwise. */
  readonly victor: Victor | null;
  /** The results have been shown and the page waits for the others. */
  readonly waiting: boolean;
  /** The person's fight wasn't shown, since the page's replay of it didn't end as the server's result says. */
  readonly unshown: boolean;
}

/** What the flow asks of the page. */
export interface FlowHooks {
  /** Sends a message to the game. */
  send(message: ClientMessage): void;
  /** One of the person's fights starts: show its playback, with their team on the near side. */
  fight(playback: Playback, team: Team): void;
  /** The game sent the person back to the menu, with a message to show there. */
  menu(message: string): void;
  /** The person is in a lobby that can still be joined, with this code: it hasn't started. */
  joinable(code: string): void;
  /** The page's replay of the person's fight didn't end as the server's result says, so it isn't shown. */
  mismatch(mismatch: ReplayMismatch): void;
}

export class PlayFlow {
  /** The person's seat. */
  you = 0;
  lobby: LobbyView | null = null;
  state: MatchView | null = null;
  show: Show = { kind: 'menu' };
  menuMessage = '';
  lobbyMessage = '';
  /** How many of the person's actions the game has refused, so what the page drew ahead of the game's reply can be taken back. */
  refusals = 0;
  /** The other player whose board the person is looking at, or null for their own. */
  private boardSeat: number | null = null;
  /** When `state` arrived, in milliseconds, to count down its step's time. */
  private stateAt = 0;
  /** The last view from planning, which the round it plans is fought from. */
  private planned: MatchView | null = null;
  /** The latest view with the fights' outcome taken out, while the person's fight plays (`shownView`), made once for each view. */
  private masked: { readonly state: MatchView | null; readonly planned: MatchView; readonly view: MatchView } | null = null;
  /** The person's side in a fight, for the trait tracker, made once for each fight. */
  private fightTeam: { readonly fight: FightRecord; readonly team: TrackedTeam } | null = null;
  /** The step the timer belongs to, and its time when first seen, to show how much is left. */
  private timerKey = '';
  private timerMs = 0;
  /** The person's result in each round whose results have been shown, by `stage-round`. */
  private outcomes = new Map<string, 'Victory' | 'Defeat' | 'Draw'>();
  /** What each round whose results have been shown did to the person, as it was when they opened, by `stage-round`. */
  private changes = new Map<string, RoundChange>();
  /** The whole of the person's last fight, for the damage meter after it, worked out once. */
  private recap: { round: RoundRecord; events: readonly CombatEvent[] } | null = null;
  /** The last round whose fight for the person the page couldn't replay as the server decided it, and so didn't show. */
  private unshown: RoundRecord | null = null;
  /** The events the fight on screen processed in the last `update`, for its ability sounds. */
  fightEvents: readonly CombatEvent[] = [];
  /**
   * The person's finished fight, which stays on screen through its results and the wait after them
   * with its units' clips running on (docs/viewer-spec.md section 5, Animation); null when they had
   * none, or skipped it before its end, which leaves it as it was.
   */
  private finished: Playback | null = null;

  constructor(private readonly hooks: FlowHooks) {}

  /** Back to the menu with nothing shown, and a message there. */
  reset(menuMessage = ''): void {
    this.lobby = null;
    this.state = null;
    this.planned = null;
    this.masked = null;
    this.fightTeam = null;
    this.show = { kind: 'menu' };
    this.menuMessage = menuMessage;
    this.lobbyMessage = '';
    this.boardSeat = null;
    this.timerKey = '';
    this.timerMs = 0;
    this.outcomes.clear();
    this.changes.clear();
    this.recap = null;
    this.unshown = null;
  }

  /** The person's result in a round, once its results have been shown; null if they had no fight or it hasn't been shown yet. */
  outcome(stage: number, round: number): 'Victory' | 'Defeat' | 'Draw' | null {
    return this.outcomes.get(`${stage}-${round}`) ?? null;
  }

  /** How many rounds' results have been shown with the person's result, so the stage tracker is drawn again only when one more has. */
  get outcomesShown(): number {
    return this.outcomes.size;
  }

  /** A message from the game, arriving at `now` in milliseconds. */
  receive(message: ServerMessage, now: number): void {
    switch (message.type) {
      case 'welcome':
        // The connection answers the handshake.
        return;
      case 'joined':
        this.you = message.seat;
        this.menuMessage = '';
        return;
      case 'lobby': {
        // A started game can't be joined, as on rejoining one, so its code isn't offered.
        const opened = !message.lobby.started && this.lobby?.code !== message.lobby.code;
        this.lobby = message.lobby;
        if (!message.lobby.started) this.show = { kind: 'lobby' };
        if (opened) this.hooks.joinable(message.lobby.code);
        return;
      }
      case 'state': {
        const previous = this.state;
        this.state = message.state;
        this.stateAt = now;
        if (message.state.step.kind === 'planning') this.planned = message.state;
        this.startTimer(message.state);
        this.follow(message.state, previous);
        return;
      }
      case 'round':
        this.startRound(message.round, now);
        return;
      case 'left':
        this.hooks.menu(message.reason === 'You left the lobby.' ? '' : message.reason);
        return;
      case 'refused':
        if (message.request === 'create' || message.request === 'join' || message.request === 'rejoin') this.hooks.menu(message.reason);
        else if (message.request === 'start') this.lobbyMessage = message.reason;
        else if (message.request === 'act') this.refusals++;
        // A refused action was valid a moment ago; the next state shows how things are.
        return;
    }
  }

  /**
   * Time passes: the fight plays on, its units' clips run on through its results and the wait after
   * them, and once the results have been shown the person is Ready for the next step.
   */
  update(seconds: number, now: number): void {
    const { show } = this;
    this.fightEvents = [];
    if (show.kind === 'fight') {
      const { combat } = show.playback;
      this.fightEvents = show.playback.advance(seconds);
      if (combat.isOver() && show.playback.time >= combat.tick + FIGHT_END_TICKS) this.showResults(show.round, now);
    } else if (show.kind === 'results' || show.kind === 'waiting') {
      this.finished?.advance(seconds);
      if (show.kind === 'results' && now >= show.until) {
        this.show = { kind: 'waiting', round: show.round };
        // Finished watching; people who are out don't count.
        if (this.state?.me.placement === null) this.hooks.send({ type: 'ready' });
      }
    }
  }

  /** Sends one of the person's actions: in planning or while the fights play, or a pick in a Council. */
  act(action: Action): void {
    const now = action.type === 'pick' ? this.show.kind === 'council' : this.canShop;
    // Its sound as it is sent, or a soft "no" if the rules refuse it (section 12, Sound).
    cue(actionCue(action, now && (this.state === null || this.check(action).ok)));
    if (now) this.hooks.send({ type: 'act', action });
  }

  /**
   * Whether the person can shop and use their bench now: in planning, and while the round's fights
   * play, through their results, until the next step (game-spec.md section 9.4).
   */
  get canShop(): boolean {
    const { show } = this;
    if (show.kind === 'planning') return true;
    if (this.state === null || this.state.me.placement !== null) return false;
    const watching = show.kind === 'fight' || show.kind === 'results' || show.kind === 'waiting';
    return watching && this.state.step.kind === 'fight' && show.round.stage === this.state.stage && show.round.round === this.state.round;
  }

  /** The person is Ready to end planning. */
  ready(): void {
    if (this.show.kind !== 'planning' || this.state!.ready.includes(this.you)) return;
    cue('ready');
    this.hooks.send({ type: 'ready' });
  }

  /** Skips the rest of the fight to its results. */
  skip(now: number): void {
    if (this.show.kind === 'fight') this.showResults(this.show.round, now);
  }

  // What the page shows

  /**
   * The person's fight for the damage meter, and the team they played: as far as it has played
   * while it is on screen, then the whole of it, even if skipped, until the next step. Null when
   * they had no fight.
   */
  meterFight(): { readonly events: readonly CombatEvent[]; readonly team: Team } | null {
    const { show } = this;
    if (show.kind === 'fight') return { events: show.playback.combat.events, team: yourTeam(show.fight, this.you) };
    if (show.kind !== 'results' && show.kind !== 'waiting') return null;
    const fight = yourFight(show.round, this.you);
    if (fight === null || this.unshown === show.round) return null;
    if (this.recap?.round !== show.round) this.recap = { round: show.round, events: simulateCombat(fight.input).events };
    return { events: this.recap.events, team: yourTeam(fight, this.you) };
  }

  /** The input of the person's fight while it plays and in its results, for a fight link; null when they had none. */
  fightInput(): CombatInput | null {
    const { show } = this;
    if (show.kind === 'fight') return show.fight.input;
    if (show.kind !== 'results' && show.kind !== 'waiting') return null;
    return yourFight(show.round, this.you)?.input ?? null;
  }

  /** Whether a game is on screen, rather than the menu or a lobby. */
  get inGame(): boolean {
    return this.state !== null && this.show.kind !== 'menu' && this.show.kind !== 'lobby';
  }

  /** The person is the only one in the lobby, with bots in every other seat, as in a game against bots. */
  get alone(): boolean {
    return this.lobby !== null && this.lobby.seats.filter((s) => s.kind === 'person').length === 1;
  }

  me(): PlayerView {
    return this.state!.me;
  }

  /** Whether the game's rules let the person take an action now, and why not. */
  check(action: Action): ActionResult {
    return checkAction(this.me(), this.state!, action);
  }

  /**
   * The One Ring, if the person holds it: its bearer among their units and its Corruption, in the
   * latest view or the one given.
   */
  planningRing(view: MatchView | null = this.state): PlanningRing | null {
    return this.ringOf(this.you, view);
  }

  /**
   * The One Ring, if this seat holds it: its bearer among their units and its Corruption, in the
   * latest view or the one given.
   */
  ringOf(seat: number, view: MatchView | null = this.state): PlanningRing | null {
    const ring = view?.ring;
    return ring !== undefined && ring.state === 'held' && ring.holder === seat ? { bearer: ring.bearer, corruption: ring.corruption } : null;
  }

  // Other players' boards

  /** Whether the person can look at other players' boards now: while a board is on screen, in a Council or planning. */
  get canViewBoards(): boolean {
    return this.inGame && (this.show.kind === 'council' || this.show.kind === 'planning');
  }

  /** Whether a seat's board can be looked at: a player still in the game, while boards can be viewed. */
  canViewBoard(seat: number): boolean {
    return this.canViewBoards && this.state!.players[seat]?.placement === null;
  }

  /**
   * Shows another player's board, bench and traits in place of the person's, or the person's own
   * again with their seat or null. Looking changes nothing in the game.
   */
  viewBoard(seat: number | null): void {
    if (seat === null || seat === this.you) this.boardSeat = null;
    else if (this.canViewBoard(seat)) this.boardSeat = seat;
  }

  /**
   * The other player whose board is on screen, or null when it is the person's own. Only while
   * boards can be viewed and that player is still in; a fight brings the person's own board back.
   */
  viewed(): PublicPlayer | null {
    return this.boardSeat !== null && this.canViewBoard(this.boardSeat) ? this.state!.players[this.boardSeat]! : null;
  }

  /**
   * The game's view as the HUD and the players list show it. A fight step's views have the fights'
   * damage, streaks and knock-outs in them (server-spec.md section 5.1), so while the person's fight
   * plays, those are as they were in the planning it was fought from, if the page saw it; the rest,
   * such as gold, the shop and the bench, is the latest, since the person can shop. Otherwise it is
   * the latest view.
   */
  shownView(): MatchView {
    const { show, planned, state } = this;
    const fought = show.kind === 'fight' && planned !== null && planned.stage === show.round.stage && planned.round === show.round.round;
    if (!fought) return state!;
    if (this.masked?.state !== state || this.masked.planned !== planned) {
      const before = (p: PublicPlayer) => planned.players[p.seat] ?? p;
      const outcome = { hp: planned.me.hp, streak: planned.me.streak, placement: planned.me.placement };
      const view: MatchView = {
        ...state!,
        me: { ...state!.me, ...outcome },
        players: state!.players.map((p) => ({ ...p, hp: before(p).hp, streak: before(p).streak, placement: before(p).placement })),
      };
      this.masked = { state, planned, view };
    }
    return this.masked.view;
  }

  /**
   * The person's forge of Erebor's heat, as the Dwarf row shows it (game-spec section 12, The forge's
   * heat). A fight step's view has the round's forge in it, its heat raised and spent on a component
   * the step pays only as it ends, so through the step it is as it stood in the planning the fight
   * was fought from, if the page saw it; then the latest.
   */
  forgeHeat(): number {
    const { planned, state } = this;
    const fighting = state!.step.kind === 'fight' && planned !== null && planned.stage === state!.stage && planned.round === state!.round;
    return fighting ? planned.me.forgeHeat : state!.me.forgeHeat;
  }

  /**
   * What the trait tracker counts: the person's side in their fight while it plays, as the fight
   * counts it, and otherwise their board, both with their Gifts.
   */
  trackedTeam(): TrackedTeam {
    const { show } = this;
    if (show.kind !== 'fight') return this.me();
    let side = this.fightTeam;
    if (side?.fight !== show.fight) {
      const { input } = show.fight;
      const team = yourTeam(show.fight, this.you);
      side = { fight: show.fight, team: { board: input.teams[team], gifts: input.gifts?.[team] ?? NO_GIFTS } };
      this.fightTeam = side;
    }
    return side.team;
  }

  /** Connected people still in the game: the ones a step waits for. */
  planners(): number[] {
    const seats = this.lobby?.seats;
    return this.state!.players.filter((p) => p.placement === null && seats?.[p.seat]?.kind === 'person' && seats[p.seat]!.connected).map((p) => p.seat);
  }

  /** The others in the Council group picking now who haven't picked yet. */
  councilWaiting(): number[] {
    const council = this.state?.council;
    if (council === null || council === undefined) return [];
    return (council.groups[council.group] ?? []).filter((seat) => seat !== this.you && !council.options.some((o) => o.pickedBy === seat));
  }

  seatName(seat: number): string {
    return seat === this.you ? 'You' : (this.lobby?.seats[seat]?.name ?? `Seat ${seat + 1}`);
  }

  /** Whole seconds left in a Council turn or planning, or null when no timer is shown. */
  secondsLeft(now: number): number | null {
    const ms = this.msLeft(now);
    return ms === null ? null : Math.ceil(ms / 1000);
  }

  /** How much of a Council turn's or planning's time is left, from 1 to 0, or null when no timer is shown. */
  timerShare(now: number): number | null {
    const ms = this.msLeft(now);
    return ms === null || this.timerMs <= 0 ? null : Math.min(1, ms / this.timerMs);
  }

  private msLeft(now: number): number | null {
    const ms = this.state?.step.ms ?? null;
    if ((this.show.kind !== 'council' && this.show.kind !== 'planning') || ms === null) return null;
    return Math.max(0, ms - (now - this.stateAt));
  }

  /** A new step, or a new group's turn in a Council, starts its timer; later states of the same step count it down. */
  private startTimer(state: MatchView): void {
    const key = `${state.stage}-${state.round}-${state.step.kind}-${state.council?.group ?? ''}`;
    const ms = state.step.ms ?? 0;
    this.timerMs = key === this.timerKey ? Math.max(this.timerMs, ms) : ms;
    this.timerKey = key;
  }

  /**
   * The person's fight in this round, while it is decided on screen and the fight step hasn't paid
   * its gold yet: in its results, waiting after them, or watching it without the planning view that
   * hides its outcome (`shownView`). Its gold from the round's report, and whether the game goes on
   * after the round, as the results work it out (`roundChange`). Null otherwise, when the gold
   * tooltip works the gold out for a win and a loss.
   */
  decidedFight(): DecidedFight | null {
    const { show, state } = this;
    if (state === null || state.step.kind !== 'fight') return null;
    if (show.kind !== 'fight' && show.kind !== 'results' && show.kind !== 'waiting') return null;
    const { round } = show;
    if (round.stage !== state.stage || round.round !== state.round) return null;
    if (show.kind === 'fight' && this.shownView() !== state) return null;
    const earned = round.gold.find((g) => g.seat === this.you);
    const left = state.players.filter((p) => p.placement === null && !round.eliminated.includes(p.seat)).length;
    return { gold: { win: earned?.win ?? 0, streak: earned?.streak ?? 0, loot: earned?.loot ?? 0, rings: earned?.rings ?? 0 }, goesOn: left > 1 };
  }

  /** The HP the last round whose results the person saw cost them, or null before any. */
  lastTaken(): number | null {
    let last: RoundChange | undefined;
    for (const change of this.changes.values()) last = change;
    return last === undefined ? null : last.hp.before - last.hp.after;
  }

  /** The round on screen: a fight's or its results', otherwise the game's own. */
  shownRound(): { readonly stage: number; readonly round: number } {
    const { show } = this;
    return show.kind === 'fight' || show.kind === 'results' || show.kind === 'waiting' ? show.round : this.state!;
  }

  /** A round's results: the person's fight, damage and gold. */
  results(round: RoundRecord, waiting: boolean): RoundResults {
    const { you, state } = this;
    const fight = yourFight(round, you);
    const out = round.eliminated.indexOf(you);
    return {
      stage: round.stage,
      round: round.round,
      type: roundType(round.stage, round.round),
      outcome: fight === null ? 'No fight' : outcomeText(fight.result.outcome, yourTeam(fight, you)),
      taken: round.damage.find((d) => d.seat === you)?.amount ?? 0,
      change: this.changes.get(`${round.stage}-${round.round}`) ?? this.roundChange(round),
      knockedOut: out === -1 ? null : (round.places[out] ?? null),
      victor: fight === null ? null : victorOf(fight, you),
      waiting: waiting && state!.me.placement === null,
      unshown: this.unshown === round,
    };
  }

  // Steps

  /** Moves to the server's step. A fight that is still playing is cut short. */
  private follow(next: MatchView, previous: MatchView | null): void {
    switch (next.step.kind) {
      case 'over':
        this.show = { kind: 'over' };
        this.boardSeat = null;
        return;
      case 'council':
      case 'planning':
        if (next.me.placement !== null) this.show = { kind: 'over' };
        else if (this.show.kind !== next.step.kind || newRound(previous, next)) {
          this.show = { kind: next.step.kind };
          // A new step starts on the person's own board. Planning after a Council is the next
          // round, which no fights came before to bring it back.
          this.boardSeat = null;
        }
        return;
      case 'fight':
        // The round arrived just before this step, and started the fight.
        return;
    }
  }

  private startRound(round: RoundRecord, now: number): void {
    // After the fights, the next Council or planning starts on the person's own board.
    this.boardSeat = null;
    this.finished = null;
    const fight = yourFight(round, this.you);
    if (fight === null) {
      this.showResults(round, now);
      return;
    }
    // The fight is replayed whole first, so a page that would play it out differently from the
    // server shows the server's results without it, rather than another fight (server-spec.md section 10).
    const replay = simulateCombat(fight.input);
    const differences = replayDifferences(fight.result, replay);
    if (differences.length > 0) {
      this.unshown = round;
      this.hooks.mismatch({ stage: round.stage, round: round.round, fight, differences });
      this.showResults(round, now);
      return;
    }
    // The damage meter's recap after the fight.
    this.recap = { round, events: replay.events };
    const playback = new Playback(createCombat(fight.input));
    this.hooks.fight(playback, yourTeam(fight, this.you));
    this.show = { kind: 'fight', round, fight, playback };
  }

  /** What a round does to the person, from the game's view now. */
  private roundChange(round: RoundRecord): RoundChange {
    const { state } = this;
    // Until the round's fight step ends, its gold isn't in the view's.
    const paid = !(state!.step.kind === 'fight' && state!.stage === round.stage && state!.round === round.round);
    // Players the round knocks out are placed only when its fight step ends.
    const left = state!.players.filter((p) => p.placement === null && !round.eliminated.includes(p.seat)).length;
    return roundChange(round, state!.me, paid, left > 1);
  }

  private showResults(round: RoundRecord, now: number): void {
    const { show } = this;
    this.finished = show.kind === 'fight' && show.playback.combat.isOver() ? show.playback : null;
    const fight = yourFight(round, this.you);
    const key = `${round.stage}-${round.round}`;
    if (fight !== null) this.outcomes.set(key, outcomeText(fight.result.outcome, yourTeam(fight, this.you)));
    // Taken once, so spending while the results are on screen doesn't change what they show.
    if (this.state !== null) this.changes.set(key, this.roundChange(round));
    this.show = { kind: 'results', round, until: now + TIMERS.results * 1000 };
  }
}

/**
 * What a round does to a player's HP and gold: the damage, the fights' gold (game-spec.md section
 * 9.4) with the components the forge of Erebor made them, then, if the game goes on to a next round that isn't a Council, its interest and base
 * income (section 8.1). `paid` says whether `me` is from after the round's fight step, when all of
 * that is in its gold; before, the next round's interest is on the gold held now plus the fights'
 * gold. `goesOn` says whether more than one player is left after the round, so there is a next round.
 */
export function roundChange(round: RoundRecord, me: PlayerView, paid: boolean, goesOn: boolean): RoundChange {
  const taken = round.damage.find((d) => d.seat === me.seat)?.amount ?? 0;
  const hp = { before: me.hp + taken, after: Math.max(0, me.hp) };
  if (me.placement !== null || round.eliminated.includes(me.seat)) return { hp, gold: null };
  const earned = round.gold.find((g) => g.seat === me.seat) ?? { win: 0, streak: 0, loot: 0, rings: 0 };
  const fights = earned.win + earned.streak + earned.loot + earned.rings;
  const [stage, next] = nextRound(round.stage, round.round);
  const name = `${stage}-${next}`;
  const pays = goesOn && roundType(stage, next) !== 'council';
  const base = pays ? baseIncome(stage, next) : 0;
  // The gold held as the next round starts, which its interest is on.
  const held = !paid ? me.gold + fights : pays ? heldBefore(me.gold, base, me.gifts) : me.gold;
  const interest = pays ? interestOn(held, me.gifts) : 0;
  const streak = Math.abs(me.streak);
  const lines: IncomeLine[] = [
    { source: 'win', amount: earned.win, label: 'Win', detail: null },
    { source: me.streak > 0 ? 'winStreak' : 'lossStreak', amount: earned.streak, label: 'Streak', detail: `For ${streak} ${me.streak > 0 ? 'wins' : 'losses'} in a row.` },
    { source: 'loot', amount: earned.loot, label: 'Loot', detail: null },
    { source: 'rings', amount: earned.rings, label: 'The Seven', detail: 'From the Rings of the Seven on your board.' },
    { source: 'interest', amount: interest, label: 'Interest', detail: `On the ${held} gold you hold as round ${name} starts.` },
    { source: 'base', amount: base, label: 'Income', detail: `Base income as round ${name} starts.` },
  ];
  return { hp, gold: { from: held - fights, lines: lines.filter((l) => l.amount > 0), forged: forgedFor(round, me.seat) } };
}

/** The most coins the results fly into the purse; above it, a coin carries more than 1 gold. */
const MAX_COINS = 24;

/**
 * The gold each coin the results fly into the purse carries, for each line of income: one coin per
 * gold, or above MAX_COINS gold, MAX_COINS coins in all. Then each line has one, and the rest are
 * shared out by the gold beyond that, largest remainders first, earlier lines first on a tie.
 */
export function coinValues(amounts: readonly number[]): number[][] {
  const total = amounts.reduce((a, b) => a + b, 0);
  const lines = amounts.filter((a) => a > 0).length;
  let counts = [...amounts];
  if (total > MAX_COINS && lines < MAX_COINS) {
    const spare = MAX_COINS - lines;
    const beyond = total - lines;
    const shares = amounts.map((a) => (a > 0 ? (a - 1) * spare : 0));
    counts = amounts.map((a, i) => (a > 0 ? 1 + Math.floor(shares[i]! / beyond) : 0));
    let left = MAX_COINS - counts.reduce((a, b) => a + b, 0);
    const order = amounts.map((_, i) => i).sort((a, b) => (shares[b]! % beyond) - (shares[a]! % beyond) || a - b);
    for (const i of order) {
      if (left === 0) break;
      if (amounts[i]! > 0 && shares[i]! % beyond > 0) {
        counts[i]!++;
        left--;
      }
    }
  } else if (total > MAX_COINS) counts = amounts.map((a) => Math.min(a, 1));
  return amounts.map((amount, i) => {
    const count = counts[i]!;
    const each = Math.floor(amount / Math.max(1, count));
    return Array.from({ length: count }, (_, k) => (k === count - 1 ? amount - each * (count - 1) : each));
  });
}

/**
 * The gold held as a round started, from the gold after its income: income only grows with the
 * gold held, so one amount fits, unless the player has spent since.
 */
function heldBefore(gold: number, base: number, gifts: readonly GiftId[]): number {
  for (let held = gold - base; held >= 0 && held >= gold - base - 10; held--) if (held + interestOn(held, gifts) + base === gold) return held;
  return Math.max(0, gold - base);
}

/** A fight's outcome for the team the person played. */
export function outcomeText(outcome: Outcome, team: Team): 'Victory' | 'Defeat' | 'Draw' {
  return outcome === 'draw' ? 'Draw' : outcome === team ? 'Victory' : 'Defeat';
}

/** Players still in first, by HP, then the others by place. */
export function standings<P extends { readonly placement: number | null; readonly hp: number }>(players: readonly P[]): P[] {
  return [...players].sort((a, b) => (a.placement ?? 0) - (b.placement ?? 0) || b.hp - a.hp);
}

export function ordinal(n: number): string {
  return `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`;
}

/** Whether a state is in a later round than the one before it. */
function newRound(previous: MatchView | null, next: MatchView): boolean {
  return previous !== null && (previous.stage !== next.stage || previous.round !== next.round);
}
