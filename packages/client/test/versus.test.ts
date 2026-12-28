import type { FightRecord } from '@lotr-tactics/server';
import { describe, expect, it } from 'vitest';
import { FIGHT_OPENING } from '../src/opening.js';
import { VERSUS, foeOf, sideName, versusFrame } from '../src/versus.js';

const fight = (kind: FightRecord['kind'], home: number, away: number | null) => ({ kind, home, away }) as FightRecord;

describe('the versus card (game-spec.md section 12.9)', () => {
  it('names the other side of a fight, whichever side it is seen from, and says when it is a ghost', () => {
    expect(foeOf(fight('pvp', 2, 5), 2)).toEqual({ seat: 5, ghost: false });
    expect(foeOf(fight('pvp', 2, 5), 5)).toEqual({ seat: 2, ghost: false });
    expect(foeOf(fight('ghost', 2, 5), 2)).toEqual({ seat: 5, ghost: true });
    expect(foeOf(fight('pve', 2, null), 2)).toBeNull();
  });

  it('says whose ghost a side is, the person\'s own included', () => {
    expect(sideName('Bot 5', false, false)).toEqual({ lead: null, name: 'Bot 5' });
    expect(sideName('Bot 5', true, false)).toEqual({ lead: 'Ghost of', name: 'Bot 5' });
    expect(sideName('You', true, true)).toEqual({ lead: null, name: 'Your ghost' });
  });

  it('slides in, holds and fades within the still second of the lead-in', () => {
    expect(VERSUS.seconds).toBe(FIGHT_OPENING.still);
    expect(versusFrame(0)).toEqual({ opacity: 0, apart: 1 });
    expect(versusFrame(VERSUS.enter)).toEqual({ opacity: 1, apart: 0 });
    expect(versusFrame(VERSUS.seconds - VERSUS.leave)?.opacity).toBeCloseTo(1);
    expect(versusFrame(VERSUS.seconds - VERSUS.leave / 2)?.opacity).toBeCloseTo(1 / 2);
    expect(versusFrame(VERSUS.seconds)).toBeNull();
  });

  it('stands still for the whole second under reduced motion', () => {
    for (const seconds of [0, VERSUS.enter / 2, VERSUS.seconds - VERSUS.leave / 2]) expect(versusFrame(seconds, true)).toEqual({ opacity: 1, apart: 0 });
    expect(versusFrame(VERSUS.seconds, true)).toBeNull();
  });
});
