import { TRAITS } from '@lotr-tactics/sim';
import { SERVER, pastSeats, type ActiveTrait, type MatchView, type PastSeat, type PlayedGame, type ServerMessage } from '@lotr-tactics/server';
import { describe, expect, it } from 'vitest';
import { LastBoards, endPlayers, type EndPlayer } from '../src/end.js';
import { giftName, itemName, traitName, unitCost, unitName } from '../src/past-content.js';
import { gameLength, outcomeLabel, pastGameWords, pastPlayer, pastTraits, pastUnits } from '../src/past-game.js';
import { ServerGame, fakeHost, flush } from './server-game.js';

const ME = 'me';

async function wholeGame(seed: number): Promise<{ end: readonly EndPlayer[]; past: readonly EndPlayer[] }> {
  const boards = new LastBoards();
  const games: PlayedGame[] = [];
  let state: MatchView | null = null;
  const aStepPerUpdate = SERVER.finishingSeconds * 600;
  const host = { ...fakeHost(), now() { return (this.time += aStepPerUpdate); } };
  const message = (m: ServerMessage) => {
    if (m.type !== 'state') return;
    state = m.state;
    boards.see('ABCD', state.players);
  };
  const game = new ServerGame(seed, { message, closed: () => {} }, host, false, (played) => games.push(played));
  while (games.length === 0) {
    game.send({ type: 'ready' });
    host.time += 5000;
    game.update();
    await flush();
  }
  const stored = games[0]!.summary.seats.map((seat) => ({
    ...seat, player_id: seat.person ? ME : null, player_deleted: false, name: seat.person ? 'Frodo' : null,
    left_stage: seat.left?.stage ?? null, left_round: seat.left?.round ?? null,
  }));
  return { end: endPlayers(state!.players, boards), past: pastSeats(stored, ME).map(pastPlayer) };
}

describe('a past game (accounts-spec section 8)', () => {
  it('shows every player with the place, level, units and traits the end screen showed, in its order', async () => {
    const seen = (players: readonly EndPlayer[]) =>
      players.map(({ seat, placement, level, units, traits }) => ({ seat, placement, level, units: units.map(({ unitId, star, items }) => ({ unitId, star, items })), traits }));
    for (const seed of [3, 11]) {
      const { end, past } = await wholeGame(seed);
      expect(end.map((p) => p.placement)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
      expect(end[7]!.units.length).toBeGreaterThan(0);
      expect(seen(past)).toEqual(seen(end));
    }
  });

  it('says how a player ended: a place, where they left, or that they were still in', () => {
    expect(outcomeLabel({ place: 2, left: null })).toBe('2nd');
    expect(outcomeLabel({ place: null, left: { stage: 4, round: 2 } })).toBe('Left in 4-2');
    expect(outcomeLabel({ place: null, left: null })).toBe('Still in');
  });

  it('labels a game against bots only in words', () => {
    const game = { startedAt: '2026-12-22T12:00:00Z', seconds: 1830, botsOnly: false };
    expect(pastGameWords(game)).toMatch(/ · 31 min$/);
    expect(pastGameWords({ ...game, botsOnly: true })).toMatch(/ · 31 min · Bots only$/);
    expect(gameLength(12)).toBe('1 min');
  });

  it('still reads with a unit, item, trait or Gift that has left the game, or a trait that lost a level', () => {
    const removed = { unitId: 'tom-bombadil', star: 2, items: ['horn-of-the-mark'] } as unknown as PastSeat['board'][number];
    expect(pastUnits([removed, { unitId: 'sam', star: 1, items: [] }]).map((u) => u.unitId)).toEqual(['sam', 'tom-bombadil']);
    expect([unitName('tom-bombadil'), itemName('horn-of-the-mark'), giftName('gift-of-the-sea'), traitName('river-folk')]).toEqual(['Tom Bombadil', 'Horn of the Mark', 'Gift of the Sea', 'River Folk']);
    expect(unitCost('tom-bombadil')).toBe(0);
    expect(unitName('constructor')).toBe('Constructor');
    const gone = pastTraits([{ trait: 'river-folk', count: 4, level: 1 } as unknown as ActiveTrait, { trait: 'guardian', count: 9, level: TRAITS.guardian.breakpoints.length }]);
    expect(gone.map((t) => t.trait).sort()).toEqual(['guardian', 'river-folk']);
    for (const t of gone) expect(t.level).toBeLessThan(t.levels);
  });
});
