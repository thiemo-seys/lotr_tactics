import type { CouncilState } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { FreshPicks, councilOrder, initials } from '../src/council.js';

const option = (pickedBy: number | null) => ({ unitId: 'sam' as const, item: 'bow' as const, ring: false, pickedBy });

function council(group: number, picks: (number | null)[]): CouncilState {
  return { options: picks.map(option), groups: [[5, 2], [0, 7], [3, 1]], group } as unknown as CouncilState;
}

describe('the Council pick order', () => {
  it('seals a name with its first and last words’ first letters, or its first two letters', () => {
    expect(initials('Bot 3')).toBe('B3');
    expect(initials('Ann Lee Smith')).toBe('AS');
    expect(initials('frodo')).toBe('FR');
    expect(initials('  ')).toBe('·');
    expect(initials('Éowyn')).toBe('ÉO');
  });

  it('gives each group whether its turn is over, now or to come, and what each seat took', () => {
    const order = councilOrder(council(1, [5, null, 2, 7, null]), 0, (seat) => (seat === 0 ? 'You' : `Bot ${seat}`));
    expect(order.map((g) => g.state)).toEqual(['done', 'now', 'next']);
    expect(order[0]!.seats.map((s) => [s.seat, s.option])).toEqual([[5, 0], [2, 2]]);
    expect(order[1]!.seats).toEqual([
      { seat: 0, name: 'You', initials: 'YO', you: true, option: null },
      { seat: 7, name: 'Bot 7', initials: 'B7', you: false, option: 3 },
    ]);
  });

  it('stamps only the picks made since the last view of the same Council', () => {
    const fresh = new FreshPicks();
    // Opening mid-Council stamps nothing.
    expect([...fresh.update('2-4', council(1, [5, null, 2, null]))]).toEqual([]);
    expect([...fresh.update('2-4', council(1, [5, 7, 2, null]))]).toEqual([1]);
    expect([...fresh.update('2-4', council(1, [5, 7, 2, null]))]).toEqual([]);
    // A new Council starts afresh.
    expect([...fresh.update('3-4', council(0, [4, null, null, null]))]).toEqual([]);
  });
});
