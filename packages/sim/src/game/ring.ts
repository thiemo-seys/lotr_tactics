import { RING } from '../data/ring.js';
import { UNITS, type UnitId } from '../data/units.js';
import type { FightReport } from './game.js';

export type RingState = 'waiting' | 'offered' | 'held' | 'destroyed';

export interface RingView {
  readonly state: RingState;
  readonly holder: number | null;
  readonly bearer: number | null;
  readonly corruption: number;
  readonly hobbitFights: number;
}

export class Ring implements RingView {
  #state: RingState = 'waiting';
  #holder: number | null = null;
  #bearer: number | null = null;
  #corruption = 0;
  #hobbitRounds = 0;
  #hobbitFights = 0;

  get state(): RingState {
    return this.#state;
  }

  get holder(): number | null {
    return this.#holder;
  }

  get bearer(): number | null {
    return this.#bearer;
  }

  get corruption(): number {
    return this.#corruption;
  }

  get hobbitFights(): number {
    return this.#hobbitFights;
  }

  get unworn(): number | null {
    return this.#state === 'held' && this.#bearer === null ? this.#holder : null;
  }

  isBorneBy(seat: number, unitId: number): boolean {
    return this.#state === 'held' && this.#holder === seat && this.#bearer === unitId;
  }

  offer(stage: number): boolean {
    if (this.#state !== 'waiting' || stage < RING.firstStage) return false;
    this.#state = 'offered';
    return true;
  }

  take(seat: number, bearer: number | null): void {
    this.expect('offered');
    this.#state = 'held';
    this.#holder = seat;
    this.#bearer = bearer;
  }

  decline(): void {
    this.expect('offered');
    this.release(false);
  }

  corrupt(bearerIsHobbit: boolean): boolean {
    this.expect('held');
    if (bearerIsHobbit) {
      this.#hobbitRounds++;
      if (this.#hobbitRounds % RING.hobbitRoundsPerCorruption === 0) this.#corruption++;
    } else {
      this.#corruption++;
    }
    if (this.#corruption < RING.consumedAt) return false;
    this.release(true);
    return true;
  }

  bear(unitId: number): void {
    this.expect('held');
    this.#bearer = unitId;
  }

  unitSold(seat: number, unitId: number): void {
    if (this.isBorneBy(seat, unitId)) this.#bearer = null;
  }

  unitsMerged(seat: number, from: number, into: number): void {
    if (this.isBorneBy(seat, from)) this.#bearer = into;
  }

  foughtByHobbit(): void {
    this.expect('held');
    this.#hobbitFights++;
  }

  steal(seat: number, bearer: number | null): void {
    this.expect('held');
    this.#holder = seat;
    this.#bearer = bearer;
  }

  afterFights(fights: readonly FightReport[], gollumOf: (seat: number) => number | null): void {
    if (this.#state !== 'held') return;
    const holder = this.#holder!;
    for (const fight of fights) {
      const side = fight.home === holder ? 'A' : fight.kind === 'pvp' && fight.away === holder ? 'B' : null;
      if (side === null) continue;
      const bearer = fight.input.teams[side].find((p) => p.ring !== undefined);
      if (bearer !== undefined && UNITS[bearer.unitId as UnitId].origin === 'hobbit') this.foughtByHobbit();
      if (fight.kind !== 'pvp') continue;
      const thief = side === 'A' ? fight.away! : fight.home;
      if (!fight.result.survivors[side === 'A' ? 'B' : 'A'].some((s) => s.unitId === 'gollum')) continue;
      this.steal(thief, gollumOf(thief));
      return;
    }
  }

  destroy(): void {
    this.expect('held');
    this.#state = 'destroyed';
    this.#holder = null;
    this.#bearer = null;
  }

  holderOut(seat: number): void {
    if (this.#state === 'held' && this.#holder === seat) this.release(false);
  }

  private release(reset: boolean): void {
    this.#state = 'waiting';
    this.#holder = null;
    this.#bearer = null;
    if (reset) {
      this.#corruption = 0;
      this.#hobbitRounds = 0;
      this.#hobbitFights = 0;
    }
  }

  private expect(state: RingState): void {
    if (this.#state !== state) throw new Error(`The One Ring is ${this.#state}, not ${state}.`);
  }
}
