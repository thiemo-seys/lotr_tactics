// The bots' picks in a Council turn while people watch (docs/server-spec.md section 5.1): one at a
// time, in seat order, each `TIMERS.councilBotPick` after the turn starts or the pick before it.

import type { Game } from '@lotr-tactics/sim';
import { TIMERS } from './config.js';

export class CouncilPace {
  /** When the next bot picks, in host milliseconds, or null if no bot is left to. */
  at: number | null = null;
  /** Seats whose bots have had their turn, so one that took nothing isn't asked again. */
  private readonly asked = new Set<number>();

  /** `bot` says whether a seat's bot plays it now. */
  constructor(
    private readonly game: Pick<Game, 'state'>,
    private readonly bot: (seat: number) => boolean,
  ) {}

  /** A group's turn starts at `now`. */
  start(now: number): void {
    this.asked.clear();
    this.schedule(now);
  }

  stop(): void {
    this.at = null;
  }

  /** The seat whose bot picks next, which counts as asked. */
  take(): number | null {
    const seat = this.next();
    if (seat !== null) this.asked.add(seat);
    return seat;
  }

  /**
   * Sets when the next bot picks, counted from `from`, or that none will. Counting from the last
   * pick's due time keeps the pace when updates come late.
   */
  schedule(from: number): void {
    this.at = this.next() === null ? null : from + Math.ceil(TIMERS.councilBotPick * 1000);
  }

  /** The first seat in the group, in seat order, whose bot plays it, hasn't picked and hasn't been asked to. */
  private next(): number | null {
    const council = this.game.state.council;
    if (council === null) return null;
    const group = [...council.groups[council.group]!].sort((a, b) => a - b);
    return group.find((s) => this.bot(s) && !this.asked.has(s) && !council.options.some((o) => o.pickedBy === s)) ?? null;
  }
}
