import { Autopilot, BOT, FIRST_GAME_BOT_TUNING, createGame, type Action, type ActionResult, type Game, type GameSeed } from '@lotr-tactics/sim';
import { Chronicle, type GameSummary } from './chronicle.js';
import { MATCH, TIMERS, longestShown } from './config.js';
import { CouncilPace } from './council-pace.js';
import type { Host } from './host.js';
import { SILENT, type Logger } from './log.js';
import type { ServerMessage } from './protocol.js';
import { matchView, roundRecord, type MatchView, type RoundRecord, type StepKind } from './view.js';

export interface MatchOptions {
  readonly seed: GameSeed;
  readonly people: readonly boolean[];
  readonly connected: readonly boolean[];
  readonly host: Host;
  readonly send: (seat: number, message: ServerMessage) => void;
  readonly log?: Logger;
  readonly testStart?: TestStart;
  readonly firstGame?: boolean;
}

export interface TestStart {
  readonly stage: number;
  readonly round: number;
  readonly gold: number;
}

export type MatchInput =
  | { readonly kind: 'start'; readonly at: number }
  | { readonly kind: 'act'; readonly at: number; readonly seat: number; readonly action: Action }
  | { readonly kind: 'ready'; readonly at: number; readonly seat: number }
  | { readonly kind: 'connect'; readonly at: number; readonly seat: number; readonly connected: boolean }
  | { readonly kind: 'leave'; readonly at: number; readonly seat: number }
  | { readonly kind: 'timeout'; readonly at: number }
  | { readonly kind: 'botPick'; readonly at: number }
  | { readonly kind: 'step'; readonly at: number };

export interface MatchRecord {
  readonly seed: GameSeed;
  readonly people: readonly boolean[];
  readonly connected: readonly boolean[];
  readonly testStart?: TestStart;
  readonly firstGame?: boolean;
  readonly inputs: readonly MatchInput[];
  readonly complete: boolean;
}

type Input = MatchInput extends infer I ? (I extends MatchInput ? Omit<I, 'at'> : never) : never;

interface Step {
  readonly kind: StepKind;
  readonly endsAt: number | null;
  readonly startedAt: number;
}

const OK: ActionResult = { ok: true };

function fail(reason: string): ActionResult {
  return { ok: false, reason };
}

export class Match {
  readonly game: Game;
  private readonly autopilot: Autopilot;
  private readonly people: boolean[];
  private readonly connected: boolean[];
  private step: Step = { kind: 'council', endsAt: null, startedAt: 0 };
  private round: RoundRecord | null = null;
  private readonly readySeats = new Set<number>();
  private readonly pace: CouncilPace;
  private readonly chronicle: Chronicle;
  private readonly madeAt: number;
  private readonly inputs: MatchInput[] = [];
  private complete = true;
  private handling: number | null = null;
  private readonly log: Logger;
  private finishLogged = false;
  private readonly firstGame: boolean;
  private readonly handedOver = new Set<number>();
  private readonly activeAt = new Map<number, number>();
  private pausedAt: number | null = null;

  constructor(private readonly options: MatchOptions) {
    const seats = options.people.length;
    this.madeAt = options.host.now();
    this.log = options.log ?? SILENT;
    this.game = createGame({ seed: options.seed, players: seats });
    this.firstGame = options.firstGame === true;
    this.autopilot = new Autopilot(this.game, options.seed, (seat) => (this.firstGame && !options.people[seat] ? FIRST_GAME_BOT_TUNING : BOT));
    this.people = [...options.people];
    this.chronicle = new Chronicle(this.game.state, options.people);
    this.connected = options.people.map((person, seat) => person && options.connected[seat] === true);
    this.pace = new CouncilPace(this.game, (seat) => this.botControlled(seat));
  }

  start(): void {
    this.handle({ kind: 'start' }, () => {
      this.log({
        level: 'info',
        event: 'match-started',
        seed: this.options.seed,
        people: this.options.people.filter((person) => person).length,
        bots: this.options.people.filter((person) => !person).length,
      });
      const test = this.options.testStart;
      if (test !== undefined) {
        const reached = () => {
          const { stage, round, phase } = this.game.state;
          return phase !== 'fight' && (stage > test.stage || (stage === test.stage && round >= test.round));
        };
        this.autopilot.playUntil(reached);
        if (!this.game.isOver()) this.people.forEach((person, seat) => person && this.game.grantGold(seat, test.gold));
      }
      this.enter();
      this.broadcast();
    });
  }

  get stepKind(): StepKind {
    return this.step.kind;
  }

  isOver(): boolean {
    return this.step.kind === 'over';
  }

  get waiting(): boolean {
    return this.pausedAt !== null;
  }

  view(seat: number): MatchView {
    const due = this.awaited().length > 0 ? null : this.dueAt();
    const ms = due === null ? null : Math.max(0, due - this.options.host.now());
    return matchView(this.game.state, seat, { kind: this.step.kind, ms }, this.readySeats, this.firstGame);
  }

  record(): MatchRecord {
    return {
      seed: this.options.seed,
      people: [...this.options.people],
      connected: this.options.people.map((person, seat) => person && this.options.connected[seat] === true),
      ...(this.options.testStart === undefined ? {} : { testStart: this.options.testStart }),
      ...(this.firstGame ? { firstGame: true } : {}),
      inputs: [...this.inputs],
      complete: this.complete,
    };
  }

  summary(): GameSummary {
    return this.chronicle.summary();
  }

  get seconds(): number {
    return Math.round((this.options.host.now() - this.madeAt) / 1000);
  }

  get failedInput(): number | null {
    return this.handling;
  }

  replay(input: MatchInput): void {
    switch (input.kind) {
      case 'start':
        this.start();
        return;
      case 'act':
        this.act(input.seat, input.action);
        return;
      case 'ready':
        this.ready(input.seat);
        return;
      case 'connect':
        this.setConnected(input.seat, input.connected);
        return;
      case 'leave':
        this.leave(input.seat);
        return;
      case 'timeout':
        this.timeout();
        return;
      case 'botPick':
        this.botPick();
        return;
      case 'step':
        this.playStep();
        return;
    }
  }

  act(seat: number, action: Action): ActionResult {
    if (this.step.kind === 'over') return fail('The game is over.');
    return this.handle({ kind: 'act', seat, action }, () => {
      const before = this.game.state.turn;
      const result = this.game.act(seat, action);
      if (!result.ok) return result;
      if (action.type === 'reroll') this.chronicle.rerolled(seat);
      this.heard(seat, true);
      if (this.game.state.turn !== before) this.enter();
      this.broadcast();
      return OK;
    });
  }

  ready(seat: number): ActionResult {
    if (this.step.kind !== 'planning' && this.step.kind !== 'fight') return fail('There is nothing to be Ready for now.');
    if (this.game.state.players[seat]?.placement !== null) return fail('You are out of the game.');
    return this.handle({ kind: 'ready', seat }, () => {
      this.heard(seat, this.step.kind === 'planning');
      this.readySeats.add(seat);
      this.endEarly();
      this.broadcast();
      return OK;
    });
  }

  setConnected(seat: number, connected: boolean): void {
    if (!this.people[seat] || this.connected[seat] === connected) return;
    this.handle({ kind: 'connect', seat, connected }, () => {
      this.connected[seat] = connected;
      this.chronicle.connected(seat, connected);
      if (connected) {
        this.resume();
        this.heard(seat, !this.firstGame);
      } else this.waitIfAlone();
      const step = this.step;
      this.endEarly();
      if (connected && this.step === step) this.resend(seat);
      else this.broadcast();
    });
  }

  private waitIfAlone(): void {
    const playing = this.seats().filter((seat) => this.people[seat] && this.inGame(seat));
    if (playing.length === 1 && !this.connected.includes(true)) this.pausedAt = this.options.host.now();
  }

  private resume(): void {
    if (this.pausedAt === null) return;
    const now = this.options.host.now();
    const away = now - this.pausedAt;
    this.pausedAt = null;
    const { kind, endsAt, startedAt } = this.step;
    const least = kind === 'fight' ? 0 : TIMERS.rejoined * 1000;
    this.step = { kind, endsAt: endsAt === null ? null : Math.max(endsAt + away, now + least), startedAt: startedAt + away };
    this.pace.delay(away);
  }

  resend(seat: number): void {
    if (this.step.kind === 'fight' && !this.everyoneOut()) this.options.send(seat, { type: 'round', round: this.round! });
    this.options.send(seat, { type: 'state', state: this.view(seat) });
  }

  leave(seat: number): void {
    if (!this.people[seat]) return;
    this.handle({ kind: 'leave', seat }, () => {
      this.chronicle.left(seat);
      this.people[seat] = false;
      this.connected[seat] = false;
      this.readySeats.delete(seat);
      this.pausedAt = null;
      this.takeOver(seat);
      this.waitIfAlone();
      if (this.everyoneOut() && this.step.kind === 'council') this.enter();
      if (!this.everyoneOut()) this.endEarly();
      this.broadcast();
    });
  }

  isFinishing(): boolean {
    return this.step.kind !== 'over' && this.everyoneOut();
  }

  update(deadline = Infinity): void {
    if (this.waiting) return;
    if (this.isFinishing()) {
      if (this.options.host.now() >= deadline) return;
      do this.playStep();
      while (this.step.kind !== 'over' && this.options.host.now() < deadline);
      this.broadcast();
      return;
    }
    while (this.step.kind === 'council' && this.pace.at !== null && this.options.host.now() >= this.pace.at) this.botPick();
    const due = this.dueAt();
    if (due === null || this.options.host.now() < due) return;
    this.timeout();
  }

  private botPick(): void {
    if (this.step.kind !== 'council') return;
    this.handle({ kind: 'botPick' }, () => {
      const due = this.pace.at ?? this.options.host.now();
      const seat = this.pace.take();
      if (seat !== null) {
        if (this.autopilot.pick((s) => s === seat)) {
          this.enter();
          this.broadcast();
          return;
        }
      }
      this.pace.schedule(due);
      this.broadcast();
    });
  }

  private timeout(): void {
    if (this.step.kind === 'over') return;
    this.handle({ kind: 'timeout' }, () => {
      const step = this.step;
      const owing = this.owing();
      if (this.firstGame || step.kind === 'planning') for (const seat of owing) this.handedOver.add(seat);
      for (const seat of owing) this.takeOver(seat);
      if (this.step === step) this.endStep();
      this.waitIfAlone();
      this.broadcast();
    });
  }

  private playStep(): void {
    if (this.step.kind === 'over') return;
    this.handle({ kind: 'step' }, () => this.endStep());
  }

  private handle<T>(input: Input, work: () => T): T {
    const index = this.keep(input);
    this.handling = index;
    const result = work();
    this.handling = null;
    if (index !== null && isRefusal(result)) this.inputs.pop();
    return result;
  }

  private keep(input: Input): number | null {
    if (this.inputs.length >= MATCH.maxInputs) {
      this.complete = false;
      return null;
    }
    this.inputs.push({ ...input, at: Math.round(this.options.host.now() - this.madeAt) } as MatchInput);
    return this.inputs.length - 1;
  }

  private enter(): void {
    this.readySeats.clear();
    this.round = null;
    for (;;) {
      if (this.game.isOver()) {
        this.over();
        return;
      }
      if (this.game.state.phase === 'council') {
        this.chronicle.council();
        if (this.everyoneOut() && this.autopilot.pick((seat) => this.botControlled(seat))) continue;
        this.step = this.stepOf('council', TIMERS.councilPick);
        this.pace.start(this.options.host.now());
        return;
      }
      this.pace.stop();
      this.plan();
      const offers = this.game.state.players.some((p) => p.giftOffer !== null);
      this.step = this.stepOf('planning', TIMERS.planning + (offers ? TIMERS.giftOffer : 0));
      return;
    }
  }

  private endStep(): void {
    switch (this.step.kind) {
      case 'council':
        this.game.advance();
        this.enter();
        return;
      case 'planning': {
        this.chronicle.fighting(this.readySeats);
        const report = this.game.fight();
        this.chronicle.fought(report);
        const record = roundRecord(report);
        const longest = longestShown(report.fights);
        this.readySeats.clear();
        this.round = record;
        this.step = this.stepOf('fight', longest + TIMERS.fightHold + TIMERS.results + TIMERS.slack);
        if (!this.everyoneOut()) for (const seat of this.audience()) this.options.send(seat, { type: 'round', round: record });
        return;
      }
      case 'fight':
        if (this.game.state.phase === 'fight') this.game.advance();
        this.enter();
        return;
      case 'over':
        return;
    }
  }

  private endEarly(): void {
    if (this.step.kind !== 'planning' && this.step.kind !== 'fight') return;
    const counts = (seat: number) => this.connected[seat] || (this.step.kind === 'planning' && !this.handedOver.has(seat));
    const voters = this.seats().filter((seat) => this.people[seat] && this.inGame(seat) && counts(seat));
    if (voters.some((seat) => this.connected[seat]) && voters.every((seat) => this.readySeats.has(seat))) this.endStep();
  }

  private over(): void {
    this.step = this.stepOf('over', null);
    this.pace.stop();
    if (this.finishLogged) return;
    this.finishLogged = true;
    const { state } = this.game;
    this.log({
      level: 'info',
      event: 'match-finished',
      stage: state.stage,
      round: state.round,
      places: state.players.map((p) => p.placement),
      people: this.options.people.flatMap((person, seat) => (person ? [seat] : [])),
      ms: Math.round(this.options.host.now() - this.madeAt),
    });
  }

  private takeOver(seat: number): void {
    if (this.step.kind === 'planning') {
      this.autopilot.bots[seat]!.plan(this.game);
    } else if (this.step.kind === 'council' && this.autopilot.pick((s) => s === seat)) {
      this.enter();
    }
  }

  private plan(): void {
    this.autopilot.plan((seat) => this.botControlled(seat));
  }

  private seats(): number[] {
    return this.people.map((_, seat) => seat);
  }

  private botControlled(seat: number): boolean {
    return !this.people[seat] || this.handedOver.has(seat);
  }

  private awaited(): number[] {
    return this.firstGame ? this.owing() : [];
  }

  private owing(): number[] {
    const { council } = this.game.state;
    const order = this.step.kind === 'council' ? council!.groups[council!.group]! : this.autopilot.order;
    return order.filter((seat) => (this.firstGame || !this.connected[seat]) && !this.botControlled(seat) && this.inGame(seat) && this.owes(seat));
  }

  private owes(seat: number): boolean {
    const { council } = this.game.state;
    switch (this.step.kind) {
      case 'council':
        return council!.groups[council!.group]!.includes(seat) && !council!.options.some((o) => o.pickedBy === seat);
      case 'planning':
      case 'fight':
        return !this.readySeats.has(seat);
      case 'over':
        return false;
    }
  }

  private dueAt(): number | null {
    const awaited = this.awaited();
    if (awaited.length === 0) return this.step.endsAt;
    const idleMs = TIMERS.firstGameIdle * 1000;
    return Math.min(...awaited.map((seat) => Math.max(this.step.startedAt, this.activeAt.get(seat) ?? -Infinity) + idleMs));
  }

  private heard(seat: number, back: boolean): void {
    this.activeAt.set(seat, this.options.host.now());
    if (back) this.handedOver.delete(seat);
  }

  private stepOf(kind: StepKind, seconds: number | null): Step {
    return { kind, endsAt: seconds === null ? null : this.after(seconds), startedAt: this.options.host.now() };
  }

  private inGame(seat: number): boolean {
    return this.game.state.players[seat]!.placement === null;
  }

  private everyoneOut(): boolean {
    return !this.seats().some((seat) => this.people[seat] && this.inGame(seat));
  }

  private audience(): number[] {
    return this.seats().filter((seat) => this.people[seat] && this.connected[seat]);
  }

  private broadcast(): void {
    for (const seat of this.audience()) this.options.send(seat, { type: 'state', state: this.view(seat) });
  }

  private after(seconds: number): number {
    return this.options.host.now() + Math.ceil(seconds * 1000);
  }
}

function isRefusal(result: unknown): boolean {
  return typeof result === 'object' && result !== null && (result as { ok?: unknown }).ok === false;
}
