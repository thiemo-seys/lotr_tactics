import type { CouncilState, Game } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { TIMERS } from '../src/config.js';
import { CouncilPace } from '../src/council-pace.js';

/** A Council turn for the group `[4, 2, 6]`, with options taken by the seats in `picks`. */
function game(picks: (number | null)[]): Pick<Game, 'state'> {
  const council = { options: picks.map((pickedBy) => ({ unitId: 'sam', item: 'bow', ring: false, pickedBy })), groups: [[4, 2, 6]], group: 0 } as unknown as CouncilState;
  return { state: { council } } as unknown as Pick<Game, 'state'>;
}

const step = Math.ceil(TIMERS.councilBotPick * 1000);

describe('the bots’ pace in a Council turn', () => {
  it("asks the bots in the group's own order, skipping people and those who picked", () => {
    const pace = new CouncilPace(game([2, null, null]), (seat) => seat !== 4);
    pace.start(1000);
    expect(pace.at).toBe(1000 + step);
    expect(pace.take()).toBe(6);
  });

  it('does not ask again a bot that took nothing, and stops once every bot has been asked', () => {
    const pace = new CouncilPace(game([null, null, null]), () => true);
    pace.start(0);
    expect(pace.take()).toBe(4);
    // Seat 4 took nothing; the next due time counts from its own.
    pace.schedule(step);
    expect(pace.at).toBe(2 * step);
    expect(pace.take()).toBe(2);
    pace.schedule(2 * step);
    expect(pace.take()).toBe(6);
    pace.schedule(3 * step);
    expect(pace.at).toBeNull();
    expect(pace.take()).toBeNull();
  });
});
