import {
  TICKS_PER_SECOND,
  checkAction,
  roundType,
  simulateCombat,
  type Action,
  type ActionResult,
  type CombatEvent,
  type CombatInput,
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
import { allFoughtAt, victorOf, yourFight, yourTeam, type Victor } from './fights.js';
import type { Playback } from './playback.js';
import { roundChange, type RoundChange } from './round-change.js';
import { actionCue, cue } from './sound.js';
import { newRound, outcomeText, standings } from './standings.js';
import { StepClock, fightReached } from './step-clock.js';
import type { DecidedFight } from './hud.js';
import { foeOf, type Foe } from './versus.js';
import { RoundFights, type FightHooks, type ShownFight, type TrackedTeam } from './watching.js';

const FIGHT_END_TICKS = TIMERS.fightHold * TICKS_PER_SECOND;
const APART_SECONDS = 1;

export type Show =
  | { kind: 'menu' }
  | { kind: 'lobby' }
  | { kind: 'council' }
  | { kind: 'planning' }
  | { kind: 'fight'; round: RoundRecord; fight: FightRecord; playback: Playback; at: number }
  | { kind: 'results'; round: RoundRecord; until: number }
  | { kind: 'waiting'; round: RoundRecord }
  | { kind: 'over' };

export interface PlanningRing {
  readonly bearer: number | null;
  readonly corruption: number;
}

export interface RoundResults {
  readonly stage: number;
  readonly round: number;
  readonly type: RoundType;
  readonly outcome: 'Victory' | 'Defeat' | 'Draw';
  readonly taken: number;
  readonly change: RoundChange;
  readonly knockedOut: number | null;
  readonly victor: Victor | null;
  readonly waiting: boolean;
  readonly unshown: boolean;
}

export interface FlowHooks extends FightHooks {
  send(message: ClientMessage): void;
  menu(message: string): void;
  joinable(code: string): void;
}

export class PlayFlow {
  you = 0;
  lobby: LobbyView | null = null;
  state: MatchView | null = null;
  show: Show = { kind: 'menu' };
  menuMessage = '';
  lobbyMessage = '';
  refusals = 0;
  private boardSeat: number | null = null;
  readonly clock = new StepClock();
  private rejoining = false;
  roundAt = 0;
  private planned: MatchView | null = null;
  private masked: { readonly state: MatchView | null; readonly planned: MatchView; readonly view: MatchView } | null = null;
  private outcomes = new Map<string, 'Victory' | 'Defeat' | 'Draw'>();
  private changes = new Map<string, RoundChange>();
  private recap: { round: RoundRecord; events: readonly CombatEvent[] } | null = null;
  fightEvents: readonly CombatEvent[] = [];
  readonly fights: RoundFights;

  constructor(private readonly hooks: FlowHooks) {
    this.fights = new RoundFights({
      fight: hooks.fight,
      mismatch: hooks.mismatch,
      noFight: () => {
        if (this.state !== null) hooks.noFight();
      },
    });
  }

  reset(menuMessage = ''): void {
    this.lobby = null;
    this.state = null;
    this.planned = null;
    this.masked = null;
    this.show = { kind: 'menu' };
    this.menuMessage = menuMessage;
    this.lobbyMessage = '';
    this.boardSeat = null;
    this.clock.reset();
    this.outcomes.clear();
    this.changes.clear();
    this.recap = null;
    this.fights.reset();
  }

  outcome(stage: number, round: number): 'Victory' | 'Defeat' | 'Draw' | null {
    return this.outcomes.get(`${stage}-${round}`) ?? null;
  }

  get outcomesShown(): number {
    return this.outcomes.size;
  }

  receive(message: ServerMessage, now: number): void {
    switch (message.type) {
      case 'welcome':
        return;
      case 'joined':
        this.you = message.seat;
        this.menuMessage = '';
        this.rejoining = true;
        return;
      case 'lobby': {
        const opened = !message.lobby.started && this.lobby?.code !== message.lobby.code;
        this.lobby = message.lobby;
        if (!message.lobby.started) this.show = { kind: 'lobby' };
        if (opened) this.hooks.joinable(message.lobby.code);
        return;
      }
      case 'state': {
        const previous = this.state;
        this.state = message.state;
        if (message.state.step.kind === 'planning') this.planned = message.state;
        this.clock.see(message.state, now);
        this.follow(message.state, previous);
        if (this.rejoining) this.pickUp(message.state, now);
        if (previous === null && this.show.kind === 'waiting') this.watchOn();
        return;
      }
      case 'round':
        if (!this.rejoining || !this.showsRound(message.round)) this.startRound(message.round, now);
        return;
      case 'left':
        this.hooks.menu(message.reason === 'You left the lobby.' ? '' : message.reason);
        return;
      case 'refused':
        if (message.request === 'create' || message.request === 'join' || (message.request === 'rejoin' && !this.finished)) this.hooks.menu(message.reason);
        else if (message.request === 'start' || message.request === 'setOpen') this.lobbyMessage = message.reason;
        else if (message.request === 'act') this.refusals++;
        return;
    }
  }

  update(seconds: number, now: number): void {
    const { show } = this;
    this.fightEvents = [];
    if (this.clock.held) return;
    if (show.kind === 'fight') {
      const { combat } = show.playback;
      this.fightEvents = this.fights.advance(seconds);
      if (combat.isOver() && show.playback.time >= combat.tick + FIGHT_END_TICKS && (show.playback.speed > 1 || now >= allFoughtAt(show.round, this.state, this.clock.at, show.at))) this.showResults(show.round, now);
    } else if (show.kind === 'results' || show.kind === 'waiting') {
      if (this.fights.own?.playback.combat.isOver() ?? true) this.fightEvents = this.fights.advance(seconds);
      if (show.kind === 'results' && now >= show.until) {
        this.show = { kind: 'waiting', round: show.round };
        if (this.state?.me.placement === null) this.hooks.send({ type: 'ready' });
      }
    }
  }

  act(action: Action): void {
    const now = action.type === 'pick' ? this.show.kind === 'council' : this.canShop;
    cue(actionCue(action, now && (this.state === null || this.check(action).ok)));
    if (now) this.hooks.send({ type: 'act', action });
  }

  get canShop(): boolean {
    if (this.out) return false;
    if (this.show.kind === 'planning') return true;
    return this.state !== null && this.state.step.kind === 'fight' && this.showsRound(this.state);
  }

  ready(): void {
    if (this.show.kind !== 'planning' || this.out || this.state!.ready.includes(this.you)) return;
    cue('ready');
    this.hooks.send({ type: 'ready' });
  }

  onScreen(): ShownFight | null {
    return this.fights.watched ?? (this.show.kind === 'fight' ? this.fights.own : null);
  }

  foe(): Foe | null {
    const { show } = this;
    const shown = this.onScreen();
    if (shown !== null) return foeOf(shown.fight, shown.seat);
    const fight = show.kind === 'results' || show.kind === 'waiting' ? yourFight(show.round, this.you) : null;
    return fight === null ? null : foeOf(fight, this.you);
  }

  meterFight(): { readonly events: readonly CombatEvent[]; readonly team: Team } | null {
    const { show } = this;
    const shown = this.onScreen();
    if (shown !== null) return { events: shown.playback.combat.events, team: shown.team };
    if (show.kind !== 'results' && show.kind !== 'waiting') return null;
    const fight = yourFight(show.round, this.you);
    if (fight === null || this.fights.isUnshown(this.you)) return null;
    if (this.recap?.round !== show.round) this.recap = { round: show.round, events: simulateCombat(fight.input).events };
    return { events: this.recap.events, team: yourTeam(fight, this.you) };
  }

  fightInput(): CombatInput | null {
    const { show } = this;
    const shown = this.onScreen();
    if (shown !== null) return shown.fight.input;
    if (show.kind !== 'results' && show.kind !== 'waiting') return null;
    return yourFight(show.round, this.you)?.input ?? null;
  }

  get inGame(): boolean {
    return this.state !== null && this.show.kind !== 'menu' && this.show.kind !== 'lobby';
  }

  get finished(): boolean {
    return this.state?.step.kind === 'over';
  }

  get out(): boolean {
    return (this.state?.me.placement ?? null) !== null;
  }

  private get playedByPeople(): boolean {
    const seats = this.lobby?.seats;
    return seats === undefined || this.state!.players.some((p) => p.placement === null && seats[p.seat]?.kind === 'person');
  }

  get alone(): boolean {
    return this.lobby !== null && this.lobby.seats.filter((s) => s.kind === 'person').length === 1;
  }

  me(): PlayerView {
    return this.state!.me;
  }

  check(action: Action): ActionResult {
    return checkAction(this.me(), this.state!, action);
  }

  planningRing(view: MatchView | null = this.state): PlanningRing | null {
    return this.ringOf(this.you, view);
  }

  ringOf(seat: number, view: MatchView | null = this.state): PlanningRing | null {
    const ring = view?.ring;
    return ring !== undefined && ring.state === 'held' && ring.holder === seat ? { bearer: ring.bearer, corruption: ring.corruption } : null;
  }

  get canViewBoards(): boolean {
    return this.inGame && (this.show.kind === 'council' || this.show.kind === 'planning');
  }

  get canWatchFights(): boolean {
    const { show, fights } = this;
    return this.inGame && (show.kind === 'fight' || ((show.kind === 'results' || show.kind === 'waiting') && fights.own === null));
  }

  canViewBoard(seat: number): boolean {
    if (this.canWatchFights) return this.fights.canWatch(seat) || (seat === this.you && this.fights.watched !== null);
    return this.canViewBoards && (this.state!.players[seat]?.placement === null || (seat === this.you && this.boardSeat !== null));
  }

  viewBoard(seat: number | null): void {
    if (seat === null || seat === this.you) {
      this.boardSeat = null;
      this.fights.stopWatching();
    } else if (!this.canViewBoard(seat)) return;
    else if (this.canViewBoards) {
      this.boardSeat = seat;
      if (this.out) this.fights.follow(seat);
    } else if (!this.fights.watch(seat)) cue('denied');
  }

  private watchOn(): void {
    if (this.state !== null) this.fights.watchOn(this.seatsByStanding());
  }

  private boardToOpen(): number | null {
    return this.out ? (this.fights.preferred(this.seatsByStanding()).find((seat) => seat !== this.you && this.canViewBoard(seat)) ?? null) : null;
  }

  private seatsByStanding(): number[] {
    return standings(this.state!.players).map((p) => p.seat);
  }

  viewed(): PublicPlayer | null {
    const { watched } = this.fights;
    if (watched !== null) return this.shownView().players[watched.seat]!;
    return this.boardSeat !== null && this.canViewBoard(this.boardSeat) ? this.state!.players[this.boardSeat]! : null;
  }

  shownView(): MatchView {
    const { show, planned, state } = this;
    const hidden = show.kind === 'fight' || ((show.kind === 'results' || show.kind === 'waiting') && state!.me.placement !== null);
    const fought = hidden && planned !== null && planned.stage === show.round.stage && planned.round === show.round.round;
    if (!fought) return state!;
    if (this.masked?.state !== state || this.masked.planned !== planned) {
      const before = (p: PublicPlayer) => planned.players[p.seat] ?? p;
      const outcome = { hp: planned.me.hp, streak: planned.me.streak, placement: planned.me.placement };
      const view: MatchView = {
        ...state!,
        me: { ...state!.me, ...outcome },
        players: state!.players.map((p) => ({ ...p, hp: before(p).hp, streak: before(p).streak, placement: before(p).placement, forgeHeat: before(p).forgeHeat })),
      };
      this.masked = { state, planned, view };
    }
    return this.masked.view;
  }

  forgeHeat(): number {
    const { planned, state } = this;
    const fighting = state!.step.kind === 'fight' && planned !== null && planned.stage === state!.stage && planned.round === state!.round;
    return fighting ? planned.me.forgeHeat : state!.me.forgeHeat;
  }

  trackedTeam(): TrackedTeam {
    return this.show.kind === 'fight' ? this.fights.own!.side : this.me();
  }

  planners(): number[] {
    const seats = this.lobby?.seats;
    return this.state!.players.filter((p) => p.placement === null && seats?.[p.seat]?.kind === 'person' && seats[p.seat]!.connected).map((p) => p.seat);
  }

  councilWaiting(): number[] {
    const council = this.state?.council;
    if (council === null || council === undefined) return [];
    return (council.groups[council.group] ?? []).filter((seat) => seat !== this.you && !council.options.some((o) => o.pickedBy === seat));
  }

  seatName(seat: number): string {
    return seat === this.you ? 'You' : (this.lobby?.seats[seat]?.name ?? `Seat ${seat + 1}`);
  }

  secondsLeft(now: number): number | null {
    return this.timed ? this.clock.secondsLeft(now) : null;
  }

  timerShare(now: number): number | null {
    return this.timed ? this.clock.share(now) : null;
  }

  private get timed(): boolean {
    return this.show.kind === 'council' || this.show.kind === 'planning';
  }

  get waitsForYou(): boolean {
    return this.alone && this.inGame && !this.out;
  }

  private get fought(): RoundRecord | null {
    return 'round' in this.show ? this.show.round : null;
  }

  private showsRound({ stage, round }: { readonly stage: number; readonly round: number }): boolean {
    return this.fought?.stage === stage && this.fought.round === round;
  }

  private pickUp(state: MatchView, now: number): void {
    this.rejoining = false;
    this.refusals++;
    const away = this.clock.release(now);
    const { show } = this;
    if (state.step.kind !== 'fight' || !this.showsRound(state)) return;
    this.roundAt = now;
    if (show.kind === 'results') this.show = { ...show, until: show.until + away };
    else if (show.kind === 'fight') this.show = { ...show, at: show.at + away };
    else if (show.kind === 'waiting' && !this.out && !state.ready.includes(this.you)) this.show = { ...show, kind: 'results', until: now + TIMERS.slack * 1000 };
    if (state.step.ms !== null) this.seek(state.step.ms);
  }

  decidedFight(): DecidedFight | null {
    const { state, fought: round } = this;
    if (state === null || state.step.kind !== 'fight' || round === null || !this.showsRound(state)) return null;
    if (this.show.kind === 'fight' && this.shownView() !== state) return null;
    const earned = round.gold.find((g) => g.seat === this.you);
    const left = state.players.filter((p) => p.placement === null && !round.eliminated.includes(p.seat)).length;
    return { gold: { win: earned?.win ?? 0, streak: earned?.streak ?? 0, loot: earned?.loot ?? 0, rings: earned?.rings ?? 0 }, goesOn: left > 1 };
  }

  lastTaken(): number | null {
    let last: RoundChange | undefined;
    for (const change of this.changes.values()) last = change;
    return last === undefined ? null : last.hp.before - last.hp.after;
  }

  shownRound(): { readonly stage: number; readonly round: number } {
    return this.fought ?? this.state!;
  }

  results(round: RoundRecord, waiting: boolean): RoundResults {
    const { you, state } = this;
    const fight = yourFight(round, you)!;
    const out = round.eliminated.indexOf(you);
    return {
      stage: round.stage,
      round: round.round,
      type: roundType(round.stage, round.round),
      outcome: outcomeText(fight.result.outcome, yourTeam(fight, you)),
      taken: round.damage.find((d) => d.seat === you)?.amount ?? 0,
      change: this.changes.get(`${round.stage}-${round.round}`) ?? this.roundChange(round),
      knockedOut: out === -1 ? null : (round.places[out] ?? null),
      victor: victorOf(fight, you),
      waiting: waiting && state!.me.placement === null,
      unshown: this.fights.isUnshown(you),
    };
  }

  private follow(next: MatchView, previous: MatchView | null): void {
    if (next.step.kind !== 'fight') {
      if (this.show.kind === 'fight') this.recordResult(this.show.round);
      this.fights.end();
    }
    switch (next.step.kind) {
      case 'over':
        this.show = { kind: 'over' };
        this.boardSeat = null;
        return;
      case 'council':
      case 'planning':
        if (this.out && !this.playedByPeople) {
          this.show = { kind: 'over' };
          this.boardSeat = null;
        } else if (this.show.kind !== next.step.kind || newRound(previous, next)) {
          this.show = { kind: next.step.kind };
          this.boardSeat = null;
          this.boardSeat = this.boardToOpen();
        }
        return;
      case 'fight':
        return;
    }
  }

  private seek(ms: number): void {
    const { show } = this;
    if (show.kind !== 'fight' && (show.kind !== 'waiting' || this.fights.own !== null)) return;
    const seconds = fightReached(show.round, ms);
    if (Math.abs(seconds - this.fights.seconds) <= APART_SECONDS) return;
    this.fights.seek(seconds);
    if (show.kind === 'fight') this.show = { ...show, playback: this.fights.own!.playback };
  }

  private startRound(round: RoundRecord, now: number): void {
    this.boardSeat = null;
    this.roundAt = now;
    const own = this.fights.start(round, this.you);
    if (yourFight(round, this.you) === null) {
      this.show = { kind: 'waiting', round };
      this.watchOn();
      return;
    }
    if (own === null) {
      this.showResults(round, now);
      return;
    }
    this.recap = { round, events: own.replayed };
    this.show = { kind: 'fight', round, fight: own.fight, playback: own.playback, at: now };
  }

  private roundChange(round: RoundRecord): RoundChange {
    const { state } = this;
    const paid = !(state!.step.kind === 'fight' && state!.stage === round.stage && state!.round === round.round);
    const left = state!.players.filter((p) => p.placement === null && !round.eliminated.includes(p.seat)).length;
    return roundChange(round, state!.me, paid, left > 1);
  }

  showResults(round: RoundRecord, now: number): void {
    this.fights.stopWatching();
    this.recordResult(round);
    this.show = { kind: 'results', round, until: now + TIMERS.results * 1000 };
  }

  private recordResult(round: RoundRecord): void {
    const fight = yourFight(round, this.you)!;
    const key = `${round.stage}-${round.round}`;
    this.outcomes.set(key, outcomeText(fight.result.outcome, yourTeam(fight, this.you)));
    if (this.state !== null) this.changes.set(key, this.roundChange(round));
  }
}
