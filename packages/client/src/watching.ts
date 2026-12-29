import { createCombat, simulateCombat, type CombatEvent, type GiftId, type Team } from '@lotr-tactics/sim';
import type { FightRecord, RoundRecord } from '@lotr-tactics/server';
import { victorOf, yourFight, yourTeam } from './fights.js';
import { FIGHT_OPENING, Playback } from './playback.js';
import { replayDifferences, type ReplayMismatch } from './replay.js';
import type { StarredHolder } from './traits.js';

export interface TrackedTeam {
  readonly board: readonly (StarredHolder | null)[];
  readonly bench?: readonly (StarredHolder | null)[];
  readonly gifts: readonly GiftId[];
}

export interface ShownFight {
  readonly seat: number;
  readonly fight: FightRecord;
  readonly team: Team;
  readonly side: TrackedTeam;
  readonly playback: Playback;
  readonly replayed: readonly CombatEvent[];
}

export interface FightHooks {
  fight(playback: Playback, team: Team): void;
  noFight(): void;
  mismatch(mismatch: ReplayMismatch): void;
}

const NO_EVENTS: readonly CombatEvent[] = [];

export class RoundFights {
  own: ShownFight | null = null;
  watched: ShownFight | null = null;
  private round: RoundRecord | null = null;
  seconds = 0;
  private lastWatched: number | null = null;
  private beatenBy: number | null = null;
  private readonly unshown = new WeakSet<FightRecord>();

  constructor(private readonly hooks: FightHooks) {}

  start(round: RoundRecord, seat: number): ShownFight | null {
    this.end();
    this.round = round;
    const fight = this.fightOf(seat);
    if (fight !== null) this.beatenBy = victorOf(fight, seat)?.seat ?? null;
    this.own = this.join(seat);
    this.showOwn();
    return this.own;
  }

  end(): void {
    this.round = null;
    this.own = null;
    this.watched = null;
    this.seconds = 0;
  }

  reset(): void {
    this.end();
    this.lastWatched = null;
    this.beatenBy = null;
  }

  watchOn(standings: readonly number[]): void {
    this.preferred(standings).find((seat) => this.watch(seat));
  }

  preferred(standings: readonly number[]): number[] {
    return [this.lastWatched, this.beatenBy, ...standings].filter((seat) => seat !== null);
  }

  follow(seat: number): void {
    this.lastWatched = seat;
  }

  canWatch(seat: number): boolean {
    const fight = this.fightOf(seat);
    return fight !== null && !this.unshown.has(fight);
  }

  isUnshown(seat: number): boolean {
    const fight = this.fightOf(seat);
    return fight !== null && this.unshown.has(fight);
  }

  watch(seat: number): boolean {
    if (this.watched?.seat === seat) return true;
    const joined = this.join(seat);
    if (joined === null) return false;
    this.watched = joined;
    this.lastWatched = seat;
    this.hooks.fight(joined.playback, joined.team);
    return true;
  }

  stopWatching(): void {
    if (this.watched === null) return;
    this.watched = null;
    this.showOwn();
  }

  advance(seconds: number): readonly CombatEvent[] {
    const { own, watched } = this;
    const speed = own?.playback.speed ?? 1;
    this.seconds += seconds * speed;
    const events = own?.playback.advance(seconds) ?? NO_EVENTS;
    if (watched === null) return events;
    watched.playback.speed = speed;
    return watched.playback.advance(seconds);
  }

  seek(seconds: number): void {
    const { own, watched } = this;
    this.seconds = seconds;
    if (own !== null) this.own = this.join(own.seat);
    if (watched !== null) this.watched = this.join(watched.seat);
    if (this.watched !== null) this.hooks.fight(this.watched.playback, this.watched.team);
    else if (own !== null) this.showOwn();
  }

  private showOwn(): void {
    if (this.own === null) this.hooks.noFight();
    else this.hooks.fight(this.own.playback, this.own.team);
  }

  private fightOf(seat: number): FightRecord | null {
    return this.round === null ? null : yourFight(this.round, seat);
  }

  private join(seat: number): ShownFight | null {
    const { round } = this;
    const fight = this.fightOf(seat);
    if (round === null || fight === null || this.unshown.has(fight)) return null;
    const replay = simulateCombat(fight.input);
    const differences = replayDifferences(fight.result, replay);
    if (differences.length > 0) {
      this.unshown.add(fight);
      this.hooks.mismatch({ stage: round.stage, round: round.round, fight, differences });
      return null;
    }
    const playback = new Playback(createCombat(fight.input), FIGHT_OPENING);
    playback.advance(this.seconds);
    const team = yourTeam(fight, seat);
    const side = { board: fight.input.teams[team], gifts: fight.input.gifts?.[team] ?? [] };
    return { seat, fight, team, side, playback, replayed: replay.events };
  }
}
