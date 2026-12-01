import type { FightRecord } from '@lotr-tactics/server';
import type { CombatInput, Outcome, Survivor } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { victorOf } from '../src/fights.js';

/** A finished fight with only what victorOf reads. */
function fight(kind: FightRecord['kind'], outcome: Outcome, survivors: { A?: Survivor[]; B?: Survivor[] }, away: number | null = 3): FightRecord {
  return {
    kind,
    home: 0,
    away: kind === 'pve' ? null : away,
    input: {} as CombatInput,
    result: { outcome, survivors: { A: survivors.A ?? [], B: survivors.B ?? [] }, finalTick: 100 },
  };
}

describe('victorOf', () => {
  it('is null unless the other side won', () => {
    expect(victorOf(fight('pvp', 'A', { A: [{ unitId: 'sam', star: 1 }] }), 0)).toBeNull();
    expect(victorOf(fight('pvp', 'draw', {}), 0)).toBeNull();
    // The away seat plays team B, so A winning beats it.
    expect(victorOf(fight('pvp', 'B', { B: [{ unitId: 'sam', star: 1 }] }), 3)).toBeNull();
  });

  it('names the opponent, from either side', () => {
    expect(victorOf(fight('pvp', 'B', { B: [{ unitId: 'sam', star: 1 }] }), 0)?.seat).toBe(3);
    expect(victorOf(fight('pvp', 'A', { A: [{ unitId: 'sam', star: 1 }] }), 3)?.seat).toBe(0);
    expect(victorOf(fight('ghost', 'B', { B: [{ unitId: 'sam', star: 1 }] }, 5), 0)?.seat).toBe(5);
    expect(victorOf(fight('pve', 'B', { B: [{ unitId: 'goblin', star: 1 }] }), 0)?.seat).toBeNull();
  });

  it('shows the strongest survivor: by cost, then star level, then the first in action-slot order', () => {
    const won = (B: Survivor[]) => victorOf(fight('pvp', 'B', { B }), 0)?.unit;
    expect(won([{ unitId: 'sam', star: 3 }, { unitId: 'aragorn', star: 1 }])).toEqual({ unitId: 'aragorn', star: 1 });
    expect(won([{ unitId: 'aragorn', star: 1 }, { unitId: 'sam', star: 3 }])).toEqual({ unitId: 'aragorn', star: 1 });
    expect(won([{ unitId: 'sam', star: 1 }, { unitId: 'sam', star: 2 }])).toEqual({ unitId: 'sam', star: 2 });
    expect(won([{ unitId: 'sam', star: 1 }, { unitId: 'pippin', star: 1 }])).toEqual({ unitId: 'sam', star: 1 });
    expect(victorOf(fight('pve', 'B', { B: [{ unitId: 'goblin', star: 1 }, { unitId: 'cave-troll', star: 1 }] }), 0)?.unit?.unitId).toBe('cave-troll');
  });

  it('has no unit when none of the winners is left standing', () => {
    expect(victorOf(fight('pvp', 'B', {}), 0)).toEqual({ seat: 3, unit: null });
  });
});
