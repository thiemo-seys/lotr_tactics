// A fight's lead-in (docs/viewer-spec.md section 5, The lead-in): its board stands still, then each
// side's Gifts take their turns one after another, both sides at once, and the fight starts at tick 0
// as the last turn ends. When each turn comes, in ticks of display time. No Three.js, no DOM.

import { TICKS_PER_SECOND, type CombatEvent } from '@lotr-tactics/sim';
import { TIMERS, giftTurns } from '@lotr-tactics/server';

/** How a fight opens, in seconds: the still board, then each Gift's turn. */
export interface OpeningTimes {
  readonly still: number;
  readonly turn: number;
}

/** No lead-in: the fight starts at once, its Gifts all at tick 0. */
export const NO_OPENING: OpeningTimes = { still: 0, turn: 0 };

/** The lead-in both pages give a fight, which the server's fight step allows for (`fightLeadSeconds`). */
export const FIGHT_OPENING: OpeningTimes = { still: TIMERS.fightLead, turn: TIMERS.giftTurn };

export class Opening {
  /** How long the lead-in lasts, in ticks: display time starts this far below 0. */
  readonly leadTicks: number;
  /** Whether its Gifts take turns, rather than all coming at tick 0. */
  readonly turned: boolean;
  private readonly turns: number;
  private readonly turnTicks: number;

  constructor(events: readonly CombatEvent[], times: OpeningTimes = NO_OPENING) {
    this.turns = giftTurns(events);
    this.turnTicks = times.turn * TICKS_PER_SECOND;
    this.turned = this.turnTicks > 0;
    this.leadTicks = times.still * TICKS_PER_SECOND + this.turns * this.turnTicks;
  }

  /**
   * When the Gift in `slot` of its side's turns starts, in ticks: its side's `gift` events in order,
   * from 0, each a turn after the one before, the first as the still board ends.
   */
  giftTick(slot: number): number {
    return this.turned ? (slot - this.turns) * this.turnTicks : 0;
  }
}
