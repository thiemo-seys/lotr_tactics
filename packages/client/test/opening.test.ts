import { TICKS_PER_SECOND, createCombat, type CombatEvent } from '@lotr-tactics/sim';
import { TIMERS, fightLeadSeconds } from '@lotr-tactics/server';
import { describe, expect, it } from 'vitest';
import { fightBoards } from '../src/boards.js';
import { FIGHT_OPENING, NO_OPENING, Opening } from '../src/opening.js';
import { Playback } from '../src/playback.js';

const T = TICKS_PER_SECOND;
const gift = (team: 'A' | 'B'): CombatEvent => ({ type: 'gift', tick: 0, team, gift: 'beorns-honey', units: [] });

describe('a fight’s lead-in', () => {
  it('stands the board still, then gives each side’s Gifts a turn, both sides at once, ending at tick 0', () => {
    // Team A has two Gifts, team B three: three turns after the still board.
    const opening = new Opening([gift('A'), gift('B'), gift('A'), gift('B'), gift('B')], { still: 1, turn: 0.5 });
    expect(opening.leadTicks).toBe(T + 3 * 0.5 * T);
    expect(opening.turned).toBe(true);
    // Each side's first Gift as the still board ends, the next a turn later; the last turn ends at tick 0.
    expect([0, 1, 2].map((slot) => opening.giftTick(slot))).toEqual([-1.5 * T, -T, -0.5 * T]);
  });

  it('is only the still board for a fight without Gifts, and nothing without an opening', () => {
    expect(new Opening([], FIGHT_OPENING).leadTicks).toBe(TIMERS.fightLead * T);
    const none = new Opening([gift('A'), gift('A')], NO_OPENING);
    expect([none.leadTicks, none.turned, none.giftTick(0), none.giftTick(1)]).toEqual([0, false, 0, 0]);
  });

  it('lasts as long as the server’s fight step allows for, and the playback starts that far before tick 0', () => {
    const combat = createCombat({ seed: 1, stage: 2, teams: fightBoards('full', 'traits', 1), gifts: { A: ['beorns-honey', 'light-of-valinor'], B: ['horn-of-helm'] } });
    const p = new Playback(combat, FIGHT_OPENING);
    expect(p.opening.leadTicks).toBe(fightLeadSeconds(combat.events) * T);
    expect(p.opening.leadTicks).toBe((TIMERS.fightLead + 2 * TIMERS.giftTurn) * T);
    expect([p.time, p.poseTime]).toEqual([-p.opening.leadTicks, -p.opening.leadTicks]);
  });
});
