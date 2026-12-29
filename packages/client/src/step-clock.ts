import { TIMERS, type MatchView, type RoundRecord } from '@lotr-tactics/server';
import { shownSeconds } from './fights.js';

export class StepClock {
  at = 0;
  private ms: number | null = null;
  private fullMs = 0;
  private step = '';
  private heldAt: number | null = null;

  reset(): void {
    this.ms = null;
    this.fullMs = 0;
    this.step = '';
    this.heldAt = null;
  }

  see(state: MatchView, now: number): void {
    const step = `${state.stage}-${state.round}-${state.step.kind}-${state.council?.group ?? ''}`;
    const ms = state.step.ms ?? 0;
    this.fullMs = step === this.step ? Math.max(this.fullMs, ms) : ms;
    this.step = step;
    this.ms = state.step.ms;
    this.at = now;
  }

  get held(): boolean {
    return this.heldAt !== null;
  }

  hold(now: number): void {
    this.heldAt ??= now;
  }

  release(now: number): number {
    const away = this.heldAt === null ? 0 : now - this.heldAt;
    this.heldAt = null;
    return away;
  }

  secondsLeft(now: number): number | null {
    const ms = this.msLeft(now);
    return ms === null ? null : Math.ceil(ms / 1000);
  }

  share(now: number): number | null {
    const ms = this.msLeft(now);
    return ms === null || this.fullMs <= 0 ? null : Math.min(1, ms / this.fullMs);
  }

  private msLeft(now: number): number | null {
    return this.ms === null ? null : Math.max(0, this.ms - ((this.heldAt ?? now) - this.at));
  }
}

export function fightReached(round: RoundRecord, msLeft: number): number {
  return Math.max(0, shownSeconds(round) + TIMERS.fightHold + TIMERS.results + TIMERS.slack - msLeft / 1000);
}
