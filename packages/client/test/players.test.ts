import type { RingView, UnitId } from '@lotr-tactics/sim';
import type { PublicPlayer, SeatView } from '@lotr-tactics/server';
import { describe, expect, it } from 'vitest';
import { LIVERY } from '../src/livery.js';
import { crestOf, hpBand, medal, playerRows } from '../src/players.js';

const player = (seat: number, hp: number, placement: number | null = null, streak = 0, board: UnitId[] = [], gifts: string[] = []): PublicPlayer =>
  ({ seat, hp, level: 3 + seat, streak, placement, gifts, board: board.map((unitId) => ({ unitId, items: [] })) }) as unknown as PublicPlayer;

describe('the players list', () => {
  it('orders by standings and marks you, bots, people away and the Ring holder', () => {
    const seats: SeatView[] = [
      { kind: 'person', name: 'Ann', account: false, connected: true },
      { kind: 'person', name: 'Bo', account: false, connected: false },
      { kind: 'bot', name: 'Bot 2', account: false, connected: false },
    ];
    const ring: RingView = { state: 'held', holder: 2, bearer: null, corruption: 3, hobbitFights: 0 };
    const bot = player(2, 85, null, 4, ['beregond', 'sam'], ['shire-folk']);
    const rows = playerRows([player(0, 40, null, -2), player(1, 0, 3), bot], seats, 0, ring, (s) => (s === 0 ? 'You' : seats[s]!.name));
    expect(rows.map((r) => r.seat)).toEqual([2, 0, 1]);
    expect(rows[0]).toMatchObject({ name: 'Bot 2', bot: true, away: false, ringHolder: true, hpBand: 'high', streak: { kind: 'win', length: 4 }, crest: { origin: 'hobbit', colour: LIVERY.factions.hobbit } });
    expect(rows[1]).toMatchObject({ name: 'You', you: true, bot: false, away: false, hpShare: 0.4, hpBand: 'mid', streak: { kind: 'loss', length: 2 }, crest: null });
    expect(rows[2]).toMatchObject({ away: true, placement: 3, hpShare: 0, hpBand: 'low' });
  });

  it('marks the opponent of the fight on screen, and a ghost of a board apart (game-spec.md section 12.6)', () => {
    const marks = (foe?: { seat: number; ghost: boolean }) => playerRows([player(0, 40), player(1, 30)], undefined, 0, { state: 'out' } as unknown as RingView, String, foe).map((r) => r.foe);
    expect(marks()).toEqual([null, null]);
    expect(marks({ seat: 1, ghost: false })).toEqual([null, 'player']);
    expect(marks({ seat: 1, ghost: true })).toEqual([null, 'ghost']);
  });

  it('gives each player the crest of the faction their board leans on, in its livery', () => {
    const unit = (unitId: UnitId) => ({ unitId, items: [] });
    expect(crestOf([unit('beregond'), null, unit('sam'), unit('merry')], [])).toEqual({ origin: 'hobbit', colour: LIVERY.factions.hobbit });
    expect(crestOf([unit('sam'), unit('beregond')], [])?.origin).toBe('gondor');
    expect(crestOf([null, null], [])).toBeNull();
    expect(crestOf([null, null], ['shire-folk'])).toBeNull();
  });

  it('bands HP and gives the top three medals', () => {
    expect([hpBand(1), hpBand(0.61), hpBand(0.6), hpBand(0.31), hpBand(0.3), hpBand(0)]).toEqual(['high', 'high', 'mid', 'mid', 'low', 'low']);
    expect([1, 2, 3, 4, null].map(medal)).toEqual(['gold', 'silver', 'bronze', null, null]);
  });
});
