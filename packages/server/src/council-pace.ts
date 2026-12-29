import type { Game } from '@lotr-tactics/sim';
import { TIMERS } from './config.js';

export class CouncilPace {
  at: number | null = null;
  private readonly asked = new Set<number>();

  constructor(
    private readonly game: Pick<Game, 'state'>,
    private readonly bot: (seat: number) => boolean,
  ) {}

  start(now: number): void {
    this.asked.clear();
    this.schedule(now);
  }

  stop(): void {
    this.at = null;
  }

  delay(ms: number): void {
    if (this.at !== null) this.at += ms;
  }

  take(): number | null {
    const seat = this.next();
    if (seat !== null) this.asked.add(seat);
    return seat;
  }

  schedule(from: number): void {
    this.at = this.next() === null ? null : from + Math.ceil(TIMERS.councilBotPick * 1000);
  }

  private next(): number | null {
    const council = this.game.state.council;
    if (council === null) return null;
    return council.groups[council.group]!.find((s) => this.bot(s) && !this.asked.has(s) && !council.options.some((o) => o.pickedBy === s)) ?? null;
  }
}
