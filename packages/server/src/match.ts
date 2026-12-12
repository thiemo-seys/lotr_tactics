// One game on the server: steps, timers, bots and Ready votes (docs/server-spec.md section 5), and
// the record of its inputs that plays it again (section 13.1).

import { Autopilot, createGame, type Action, type ActionResult, type Game } from '@lotr-tactics/sim';
import { MATCH, TIMERS, longestShown } from './config.js';
import { CouncilPace } from './council-pace.js';
import type { Host } from './host.js';
import { SILENT, type Logger } from './log.js';
import type { ServerMessage } from './protocol.js';
import { matchView, roundRecord, type MatchView, type RoundRecord, type StepKind } from './view.js';

export interface MatchOptions {
  readonly seed: number;
  /** One entry per seat: true for a person, false for a bot. */
  readonly people: readonly boolean[];
  /** One entry per seat: whether its person is connected at the start. */
  readonly connected: readonly boolean[];
  readonly host: Host;
  /** Delivers a message to the connected person in a seat. */
  readonly send: (seat: number, message: ServerMessage) => void;
  /** Where the match logs its start and its end. Nothing by default. */
  readonly log?: Logger;
  /** Starts the game at a later round, for testing (section 5.4). */
  readonly testStart?: TestStart;
}

/**
 * A test start (`docs/game-spec.md` section 12, Test starts): the game is played with a bot in every
 * seat, people's too, until the round `stage`-`round` begins, and then each person gets `gold` more.
 */
export interface TestStart {
  readonly stage: number;
  readonly round: number;
  readonly gold: number;
}

/**
 * Something that moved the match on, in the order it came (section 13.1). The seed, the seats and
 * these inputs play the match again, bots and all. `at` is when it came, in milliseconds since the
 * match was made, and only says when: a step's time running out is an input of its own.
 */
export type MatchInput =
  | { readonly kind: 'start'; readonly at: number }
  | { readonly kind: 'act'; readonly at: number; readonly seat: number; readonly action: Action }
  | { readonly kind: 'ready'; readonly at: number; readonly seat: number }
  | { readonly kind: 'connect'; readonly at: number; readonly seat: number; readonly connected: boolean }
  | { readonly kind: 'leave'; readonly at: number; readonly seat: number }
  /** The step's time ran out. */
  | { readonly kind: 'timeout'; readonly at: number }
  /** A bot's time to pick in a Council turn came (section 5.1). */
  | { readonly kind: 'botPick'; readonly at: number }
  /**
   * Every person is out, and the bots played a step of the rest of the game (section 5.1). Each
   * step is an input of its own, so a replay doesn't depend on how the updates sliced them.
   */
  | { readonly kind: 'step'; readonly at: number };

/** Everything that plays a match again, as plain data. */
export interface MatchRecord {
  readonly seed: number;
  readonly people: readonly boolean[];
  readonly connected: readonly boolean[];
  /** The match's test start, if it had one (section 5.4), which its start plays before the first step. */
  readonly testStart?: TestStart;
  /** The inputs the match acted on, oldest first. Those it refused changed nothing and aren't kept. */
  readonly inputs: readonly MatchInput[];
  /** False once the match has had more inputs than it keeps (`MATCH.maxInputs`): it plays again only that far. */
  readonly complete: boolean;
}

/** A match input without its time, which the match adds. */
type Input = MatchInput extends infer I ? (I extends MatchInput ? Omit<I, 'at'> : never) : never;

interface Step {
  readonly kind: StepKind;
  /** When the step ends, in host milliseconds, or null once the game is over. */
  readonly endsAt: number | null;
}

const OK: ActionResult = { ok: true };

function fail(reason: string): ActionResult {
  return { ok: false, reason };
}

export class Match {
  readonly game: Game;
  /** Each seat's bot, which plays it while no connected person does. */
  private readonly autopilot: Autopilot;
  /** Seats with a person who hasn't left. */
  private readonly people: boolean[];
  private readonly connected: boolean[];
  private step: Step = { kind: 'council', endsAt: null };
  /** The round shown during a fight step. */
  private round: RoundRecord | null = null;
  private readonly readySeats = new Set<number>();
  /** When the bots pick in a Council turn people watch. */
  private readonly pace: CouncilPace;
  /** When the match was made, in host milliseconds. */
  private readonly madeAt: number;
  private readonly inputs: MatchInput[] = [];
  private complete = true;
  /** The index in `inputs` of the input being handled. It stays set if handling it throws. */
  private handling: number | null = null;
  private readonly log: Logger;
  private finishLogged = false;

  constructor(private readonly options: MatchOptions) {
    const seats = options.people.length;
    this.madeAt = options.host.now();
    this.log = options.log ?? SILENT;
    this.game = createGame({ seed: options.seed, players: seats });
    this.autopilot = new Autopilot(this.game, options.seed);
    this.people = [...options.people];
    this.connected = options.people.map((person, seat) => person && options.connected[seat] === true);
    this.pace = new CouncilPace(this.game, (seat) => this.botControlled(seat));
  }

  /** Starts the first step and sends everyone their view. */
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

  view(seat: number): MatchView {
    const { kind, endsAt } = this.step;
    const ms = endsAt === null ? null : Math.max(0, endsAt - this.options.host.now());
    return matchView(this.game.state, seat, { kind, ms }, this.readySeats);
  }

  /** What plays this match again: its seed, its seats and its inputs so far (section 13.1). */
  record(): MatchRecord {
    return {
      seed: this.options.seed,
      people: [...this.options.people],
      connected: this.options.people.map((person, seat) => person && this.options.connected[seat] === true),
      ...(this.options.testStart === undefined ? {} : { testStart: this.options.testStart }),
      inputs: [...this.inputs],
      complete: this.complete,
    };
  }

  /** The index in `record().inputs` of the input whose handling threw, or null if none did. */
  get failedInput(): number | null {
    return this.handling;
  }

  /** Acts on an input from a record as the match first did (section 13.4). */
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

  /**
   * Applies a person's action: in a Council turn, in planning, or while the fights play, when the
   * game's rules allow shopping and the bench but not the board.
   */
  act(seat: number, action: Action): ActionResult {
    if (this.step.kind === 'over') return fail('The game is over.');
    return this.handle({ kind: 'act', seat, action }, () => {
      const before = this.game.state.turn;
      const result = this.game.act(seat, action);
      if (!result.ok) return result;
      // The last pick of a group moves the Council on.
      if (this.game.state.turn !== before) this.enter();
      this.broadcast();
      return OK;
    });
  }

  /** A person is Ready: in planning, to end it; in a fight step, having finished watching. */
  ready(seat: number): ActionResult {
    if (this.step.kind !== 'planning' && this.step.kind !== 'fight') return fail('There is nothing to be Ready for now.');
    if (this.game.state.players[seat]?.placement !== null) return fail('You are out of the game.');
    return this.handle({ kind: 'ready', seat }, () => {
      this.readySeats.add(seat);
      this.endEarly();
      this.broadcast();
      return OK;
    });
  }

  /** A person connects or disconnects. While they are away, the seat's bot plays it. */
  setConnected(seat: number, connected: boolean): void {
    if (!this.people[seat] || this.connected[seat] === connected) return;
    this.handle({ kind: 'connect', seat, connected }, () => {
      this.connected[seat] = connected;
      if (connected) {
        this.resend(seat);
        return;
      }
      this.takeOver(seat);
      this.endEarly();
      this.broadcast();
    });
  }

  /** Sends a seat what it needs to catch up: the round during a fight step, unless the bots are finishing the game, then the state. */
  resend(seat: number): void {
    if (this.step.kind === 'fight' && !this.everyoneOut()) this.options.send(seat, { type: 'round', round: this.round! });
    this.options.send(seat, { type: 'state', state: this.view(seat) });
  }

  /** A person leaves for good, and the seat's bot plays the rest of the game. */
  leave(seat: number): void {
    if (!this.people[seat]) return;
    this.handle({ kind: 'leave', seat }, () => {
      this.people[seat] = false;
      this.connected[seat] = false;
      this.readySeats.delete(seat);
      this.takeOver(seat);
      // With nobody left to watch a Council turn, the bots still to pick in it pick at once.
      if (this.everyoneOut() && this.step.kind === 'council') this.enter();
      // Once nobody is left to play, `update()` plays the rest of the game.
      if (!this.everyoneOut()) this.endEarly();
      this.broadcast();
    });
  }

  /** Whether every person is out and the bots are playing the rest of the game. */
  isFinishing(): boolean {
    return this.step.kind !== 'over' && this.everyoneOut();
  }

  /**
   * Ends the step if its time is up. Call it about every 100 ms. Once every person is out, it
   * plays the rest of the game instead, a step at a time, until the game is over or the `Host`'s
   * clock reaches `deadline`, and sends one state after them; by default, to the end at once.
   */
  update(deadline = Infinity): void {
    if (this.isFinishing()) {
      if (this.options.host.now() >= deadline) return;
      do this.playStep();
      while (this.step.kind !== 'over' && this.options.host.now() < deadline);
      this.broadcast();
      return;
    }
    // Bots whose time has come pick first, so a step that ran out waited for them as it would have.
    while (this.step.kind === 'council' && this.pace.at !== null && this.options.host.now() >= this.pace.at) this.botPick();
    const { endsAt } = this.step;
    if (endsAt === null || this.options.host.now() < endsAt) return;
    this.timeout();
  }

  /** The next bot in the Council group picks, and the next one's time is set, or the next group starts. */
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

  /** The step's time has run out. */
  private timeout(): void {
    if (this.step.kind === 'over') return;
    this.handle({ kind: 'timeout' }, () => {
      this.endStep();
      this.broadcast();
    });
  }

  /** The bots play a step of a game whose people are all out. `update()` sends the state after its steps. */
  private playStep(): void {
    if (this.step.kind === 'over') return;
    this.handle({ kind: 'step' }, () => this.endStep());
  }

  // Inputs (section 13.1)

  /**
   * Keeps an input and handles it. An input that `work` refuses, by returning ok: false, changed
   * nothing and isn't kept. If `work` throws, the input stays kept and `failedInput` points to it.
   */
  private handle<T>(input: Input, work: () => T): T {
    const index = this.keep(input);
    this.handling = index;
    const result = work();
    this.handling = null;
    if (index !== null && isRefusal(result)) this.inputs.pop();
    return result;
  }

  /** Adds an input to the record, with its time, and returns its index, or null once the record is full. */
  private keep(input: Input): number | null {
    if (this.inputs.length >= MATCH.maxInputs) {
      this.complete = false;
      return null;
    }
    this.inputs.push({ ...input, at: Math.round(this.options.host.now() - this.madeAt) } as MatchInput);
    return this.inputs.length - 1;
  }

  // Steps (section 5.1)

  /** Starts the step for where the game is now: a Council turn, planning, or the end. */
  private enter(): void {
    this.readySeats.clear();
    this.round = null;
    for (;;) {
      if (this.game.isOver()) {
        this.over();
        return;
      }
      if (this.game.state.phase === 'council') {
        // With nobody left to watch, the bots pick at once, and if they complete the group, the next
        // group or planning starts. Otherwise they pick one by one (section 5.1).
        if (this.everyoneOut() && this.autopilot.pick((seat) => this.botControlled(seat))) continue;
        this.step = { kind: 'council', endsAt: this.after(TIMERS.councilPick) };
        this.pace.start(this.options.host.now());
        return;
      }
      this.pace.stop();
      this.plan();
      // Bots have picked their Gifts by now, so this is a person with an offer.
      const offers = this.game.state.players.some((p) => p.giftOffer !== null);
      this.step = { kind: 'planning', endsAt: this.after(TIMERS.planning + (offers ? TIMERS.giftOffer : 0)) };
      return;
    }
  }

  private endStep(): void {
    switch (this.step.kind) {
      case 'council':
        // advance() picks for everyone in the group who hasn't.
        this.game.advance();
        this.enter();
        return;
      case 'planning': {
        // The game stays in the round while its fights play, so people can shop.
        const report = this.game.fight();
        const record = roundRecord(report);
        // The longest fight with its lead-in, so nobody's opening is cut short.
        const longest = longestShown(report.fights);
        this.readySeats.clear();
        this.round = record;
        this.step = { kind: 'fight', endsAt: this.after(longest + TIMERS.fightHold + TIMERS.results + TIMERS.slack) };
        // Nobody watches the fights of a game the bots are finishing; its states show the standings.
        if (!this.everyoneOut()) for (const seat of this.audience()) this.options.send(seat, { type: 'round', round: record });
        return;
      }
      case 'fight':
        // The fights' gold and loot are paid, and the next round starts, unless they ended the game.
        if (this.game.state.phase === 'fight') this.game.advance();
        this.enter();
        return;
      case 'over':
        return;
    }
  }

  /** Ends planning or a fight step once every connected person still in the game is Ready. */
  private endEarly(): void {
    if (this.step.kind !== 'planning' && this.step.kind !== 'fight') return;
    const voters = this.seats().filter((seat) => this.people[seat] && this.connected[seat] && this.inGame(seat));
    if (voters.length > 0 && voters.every((seat) => this.readySeats.has(seat))) this.endStep();
  }

  /** The game is over. The match logs how it ended, once, however it ended. */
  private over(): void {
    this.step = { kind: 'over', endsAt: null };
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

  // Seats (section 5.2)

  /** A seat's bot acts at once when it takes over in planning or in the seat's Council turn. */
  private takeOver(seat: number): void {
    if (this.step.kind === 'planning') {
      this.autopilot.bots[seat]!.plan(this.game);
    } else if (this.step.kind === 'council' && this.autopilot.pick((s) => s === seat)) {
      this.enter();
    }
  }

  /** Bots plan in an order that starts one seat later each round. */
  private plan(): void {
    this.autopilot.plan((seat) => this.botControlled(seat));
  }

  private seats(): number[] {
    return this.people.map((_, seat) => seat);
  }

  private botControlled(seat: number): boolean {
    return !this.people[seat] || !this.connected[seat];
  }

  private inGame(seat: number): boolean {
    return this.game.state.players[seat]!.placement === null;
  }

  private everyoneOut(): boolean {
    return !this.seats().some((seat) => this.people[seat] && this.inGame(seat));
  }

  /** Connected people, in the game or out of it. */
  private audience(): number[] {
    return this.seats().filter((seat) => this.people[seat] && this.connected[seat]);
  }

  private broadcast(): void {
    for (const seat of this.audience()) this.options.send(seat, { type: 'state', state: this.view(seat) });
  }

  /** A time some seconds from now, in whole milliseconds. */
  private after(seconds: number): number {
    return this.options.host.now() + Math.ceil(seconds * 1000);
  }
}

/** Whether a handler's result is an action it refused. */
function isRefusal(result: unknown): boolean {
  return typeof result === 'object' && result !== null && (result as { ok?: unknown }).ok === false;
}
