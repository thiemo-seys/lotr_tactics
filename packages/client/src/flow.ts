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
import { allFoughtAt, victorOf, yourFight, yourTeam, type Victor } from './fights.js';
import { FIGHT_OPENING, Playback } from './playback.js';
import { replayDifferences, type ReplayMismatch } from './replay.js';
import { actionCue, cue } from './sound.js';
import type { DecidedFight } from './hud.js';
import type { StarredHolder } from './traits.js';

const FIGHT_END_TICKS = TIMERS.fightHold * TICKS_PER_SECOND;

export type Show =
  | { kind: 'menu' }
  | { kind: 'lobby' }
  | { kind: 'council' }
  | { kind: 'planning' }
  | { kind: 'fight'; round: RoundRecord; fight: FightRecord; playback: Playback; at: number }
  | { kind: 'results'; round: RoundRecord; until: number }
  | { kind: 'waiting'; round: RoundRecord }
  | { kind: 'over' };

export interface TrackedTeam {
  readonly board: readonly (StarredHolder | null)[];
  readonly bench?: readonly (StarredHolder | null)[];
  readonly gifts: readonly GiftId[];
}

const NO_GIFTS: readonly GiftId[] = [];

export interface PlanningRing {
  readonly bearer: number | null;
  readonly corruption: number;
}

export type IncomeSource = 'win' | 'winStreak' | 'lossStreak' | 'loot' | 'rings' | 'interest' | 'base';

export interface IncomeLine {
  readonly source: IncomeSource;
  readonly amount: number;
  readonly label: string;
  readonly detail: string | null;
}

export interface RoundChange {
  readonly hp: { readonly before: number; readonly after: number };
  readonly gold: { readonly from: number; readonly lines: readonly IncomeLine[]; readonly forged: readonly ItemId[] } | null;
}


export function forgedFor(round: RoundRecord, seat: number): readonly ItemId[] {
  return round.forged.find((f) => f.seat === seat)?.items ?? [];
}

export interface RoundResults {
  readonly stage: number;
  readonly round: number;
  readonly type: RoundType;
  readonly outcome: 'Victory' | 'Defeat' | 'Draw' | 'No fight';
  readonly taken: number;
  readonly change: RoundChange;
  readonly knockedOut: number | null;
  readonly victor: Victor | null;
  readonly waiting: boolean;
  readonly unshown: boolean;
}

export interface FlowHooks {
  send(message: ClientMessage): void;
  fight(playback: Playback, team: Team): void;
  menu(message: string): void;
  joinable(code: string): void;
  mismatch(mismatch: ReplayMismatch): void;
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
  private stateAt = 0;
  private planned: MatchView | null = null;
  private masked: { readonly state: MatchView | null; readonly planned: MatchView; readonly view: MatchView } | null = null;
  private fightTeam: { readonly fight: FightRecord; readonly team: TrackedTeam } | null = null;
  private timerKey = '';
  private timerMs = 0;
  private outcomes = new Map<string, 'Victory' | 'Defeat' | 'Draw'>();
  private changes = new Map<string, RoundChange>();
  private recap: { round: RoundRecord; events: readonly CombatEvent[] } | null = null;
  private unshown: RoundRecord | null = null;
  fightEvents: readonly CombatEvent[] = [];
  private finished: Playback | null = null;

  constructor(private readonly hooks: FlowHooks) {}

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
        return;
    }
  }

  update(seconds: number, now: number): void {
    const { show } = this;
    this.fightEvents = [];
    if (show.kind === 'fight') {
      const { combat } = show.playback;
      this.fightEvents = show.playback.advance(seconds);
      if (combat.isOver() && show.playback.time >= combat.tick + FIGHT_END_TICKS && (show.playback.speed > 1 || now >= allFoughtAt(show.round, this.state, this.stateAt, show.at))) this.showResults(show.round, now);
    } else if (show.kind === 'results' || show.kind === 'waiting') {
      this.finished?.advance(seconds);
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
    const { show } = this;
    if (show.kind === 'planning') return true;
    if (this.state === null || this.state.me.placement !== null) return false;
    const watching = show.kind === 'fight' || show.kind === 'results' || show.kind === 'waiting';
    return watching && this.state.step.kind === 'fight' && show.round.stage === this.state.stage && show.round.round === this.state.round;
  }

  ready(): void {
    if (this.show.kind !== 'planning' || this.state!.ready.includes(this.you)) return;
    cue('ready');
    this.hooks.send({ type: 'ready' });
  }

  meterFight(): { readonly events: readonly CombatEvent[]; readonly team: Team } | null {
    const { show } = this;
    if (show.kind === 'fight') return { events: show.playback.combat.events, team: yourTeam(show.fight, this.you) };
    if (show.kind !== 'results' && show.kind !== 'waiting') return null;
    const fight = yourFight(show.round, this.you);
    if (fight === null || this.unshown === show.round) return null;
    if (this.recap?.round !== show.round) this.recap = { round: show.round, events: simulateCombat(fight.input).events };
    return { events: this.recap.events, team: yourTeam(fight, this.you) };
  }

  fightInput(): CombatInput | null {
    const { show } = this;
    if (show.kind === 'fight') return show.fight.input;
    if (show.kind !== 'results' && show.kind !== 'waiting') return null;
    return yourFight(show.round, this.you)?.input ?? null;
  }

  get inGame(): boolean {
    return this.state !== null && this.show.kind !== 'menu' && this.show.kind !== 'lobby';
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

  canViewBoard(seat: number): boolean {
    return this.canViewBoards && this.state!.players[seat]?.placement === null;
  }

  viewBoard(seat: number | null): void {
    if (seat === null || seat === this.you) this.boardSeat = null;
    else if (this.canViewBoard(seat)) this.boardSeat = seat;
  }

  viewed(): PublicPlayer | null {
    return this.boardSeat !== null && this.canViewBoard(this.boardSeat) ? this.state!.players[this.boardSeat]! : null;
  }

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

  forgeHeat(): number {
    const { planned, state } = this;
    const fighting = state!.step.kind === 'fight' && planned !== null && planned.stage === state!.stage && planned.round === state!.round;
    return fighting ? planned.me.forgeHeat : state!.me.forgeHeat;
  }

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
    const ms = this.msLeft(now);
    return ms === null ? null : Math.ceil(ms / 1000);
  }

  timerShare(now: number): number | null {
    const ms = this.msLeft(now);
    return ms === null || this.timerMs <= 0 ? null : Math.min(1, ms / this.timerMs);
  }

  private msLeft(now: number): number | null {
    const ms = this.state?.step.ms ?? null;
    if ((this.show.kind !== 'council' && this.show.kind !== 'planning') || ms === null) return null;
    return Math.max(0, ms - (now - this.stateAt));
  }

  private startTimer(state: MatchView): void {
    const key = `${state.stage}-${state.round}-${state.step.kind}-${state.council?.group ?? ''}`;
    const ms = state.step.ms ?? 0;
    this.timerMs = key === this.timerKey ? Math.max(this.timerMs, ms) : ms;
    this.timerKey = key;
  }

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

  lastTaken(): number | null {
    let last: RoundChange | undefined;
    for (const change of this.changes.values()) last = change;
    return last === undefined ? null : last.hp.before - last.hp.after;
  }

  shownRound(): { readonly stage: number; readonly round: number } {
    const { show } = this;
    return show.kind === 'fight' || show.kind === 'results' || show.kind === 'waiting' ? show.round : this.state!;
  }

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
          this.boardSeat = null;
        }
        return;
      case 'fight':
        return;
    }
  }

  private startRound(round: RoundRecord, now: number): void {
    this.boardSeat = null;
    this.finished = null;
    const fight = yourFight(round, this.you);
    if (fight === null) {
      this.showResults(round, now);
      return;
    }
    const replay = simulateCombat(fight.input);
    const differences = replayDifferences(fight.result, replay);
    if (differences.length > 0) {
      this.unshown = round;
      this.hooks.mismatch({ stage: round.stage, round: round.round, fight, differences });
      this.showResults(round, now);
      return;
    }
    this.recap = { round, events: replay.events };
    const playback = new Playback(createCombat(fight.input), FIGHT_OPENING);
    this.hooks.fight(playback, yourTeam(fight, this.you));
    this.show = { kind: 'fight', round, fight, playback, at: now };
  }

  private roundChange(round: RoundRecord): RoundChange {
    const { state } = this;
    const paid = !(state!.step.kind === 'fight' && state!.stage === round.stage && state!.round === round.round);
    const left = state!.players.filter((p) => p.placement === null && !round.eliminated.includes(p.seat)).length;
    return roundChange(round, state!.me, paid, left > 1);
  }

  showResults(round: RoundRecord, now: number): void {
    const { show } = this;
    this.finished = show.kind === 'fight' && show.playback.combat.isOver() ? show.playback : null;
    const fight = yourFight(round, this.you);
    const key = `${round.stage}-${round.round}`;
    if (fight !== null) this.outcomes.set(key, outcomeText(fight.result.outcome, yourTeam(fight, this.you)));
    if (this.state !== null) this.changes.set(key, this.roundChange(round));
    this.show = { kind: 'results', round, until: now + TIMERS.results * 1000 };
  }
}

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

const MAX_COINS = 24;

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

function heldBefore(gold: number, base: number, gifts: readonly GiftId[]): number {
  for (let held = gold - base; held >= 0 && held >= gold - base - 10; held--) if (held + interestOn(held, gifts) + base === gold) return held;
  return Math.max(0, gold - base);
}

export function outcomeText(outcome: Outcome, team: Team): 'Victory' | 'Defeat' | 'Draw' {
  return outcome === 'draw' ? 'Draw' : outcome === team ? 'Victory' : 'Defeat';
}

export function standings<P extends { readonly placement: number | null; readonly hp: number }>(players: readonly P[]): P[] {
  return [...players].sort((a, b) => (a.placement ?? 0) - (b.placement ?? 0) || b.hp - a.hp);
}

export function ordinal(n: number): string {
  return `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`;
}

function newRound(previous: MatchView | null, next: MatchView): boolean {
  return previous !== null && (previous.stage !== next.stage || previous.round !== next.round);
}
