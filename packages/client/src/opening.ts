import { TICKS_PER_SECOND, type CombatEvent } from '@lotr-tactics/sim';
import { TIMERS, giftTurns } from '@lotr-tactics/server';

export interface OpeningTimes {
  readonly still: number;
  readonly turn: number;
}

export const NO_OPENING: OpeningTimes = { still: 0, turn: 0 };

export const FIGHT_OPENING: OpeningTimes = { still: TIMERS.fightLead, turn: TIMERS.giftTurn };

export class Opening {
  readonly leadTicks: number;
  readonly turned: boolean;
  private readonly turns: number;
  private readonly turnTicks: number;

  constructor(events: readonly CombatEvent[], times: OpeningTimes = NO_OPENING) {
    this.turns = giftTurns(events);
    this.turnTicks = times.turn * TICKS_PER_SECOND;
    this.turned = this.turnTicks > 0;
    this.leadTicks = times.still * TICKS_PER_SECOND + this.turns * this.turnTicks;
  }

  giftTick(slot: number): number {
    return this.turned ? (slot - this.turns) * this.turnTicks : 0;
  }
}
