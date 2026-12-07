import { describe, expect, it } from 'vitest';
import { simulateCombat } from '@lotr-tactics/sim';
import { last, testMatch, timeOut } from './helpers.js';

describe('views', () => {
  it("hide other players' shops, shop locks and XP, the pool and the seed", () => {
    const t = testMatch(21, [0, 2]);
    timeOut(t);
    const view = t.match.view(0);
    expect(view.me.shop).toHaveLength(5);
    expect(view.me).toHaveProperty('xp');
    for (const p of view.players) {
      expect(p).not.toHaveProperty('shop');
      expect(p).not.toHaveProperty('shopLocked');
      expect(p).not.toHaveProperty('xp');
      // Everyone sees how many Smith's Tongs each player has (section 6; game-spec section 2).
      expect(p.tongs).toBe(1);
    }
    expect(view.me.tongs).toBe(1);
    expect(view.ring).toEqual({ state: 'waiting', holder: null, bearer: null, corruption: 0, hobbitFights: 0 });
    const json = JSON.stringify(view);
    expect(json).not.toContain('pool');
    expect(json).not.toContain('seed');
    // Each person gets their own view.
    expect(last(t.inbox[2]!, 'state')!.state.you).toBe(2);
  });

  it('show every player the forge of Erebor’s heat, from 0', () => {
    // server-spec 6: PublicPlayer passes PlayerView.forgeHeat on as it is (game-spec 5).
    const t = testMatch(25, [0, 2]);
    const view = t.match.view(0);
    expect(view.me.forgeHeat).toBe(0);
    expect(view.players.map((p) => p.forgeHeat)).toEqual(view.players.map(() => 0));
    expect(view.players).toHaveLength(8);
  });

  it('show every player the breeding pits’ stacks, from 0, each seat its own', () => {
    // server-spec 6: PublicPlayer passes PlayerView.pitsStacks on as it is (game-spec 5).
    const t = testMatch(25, [0, 2]);
    const view = t.match.view(0);
    expect(view.me.pitsStacks).toBe(0);
    expect(view.players.map((p) => p.pitsStacks)).toEqual(view.players.map(() => 0));
    // Different stacks on two seats, set on the game's players: each seat's view shows its own as
    // `me`, and every view shows each player's in their row.
    const stacks = [3, 0, 1, 0, 0, 0, 0, 0];
    t.match.game.state.players.forEach((player, seat) => Object.assign(player, { pitsStacks: stacks[seat] }));
    for (const seat of [0, 2]) {
      const seen = t.match.view(seat);
      expect(seen.me.pitsStacks, `seat ${seat}`).toBe(stacks[seat]);
      expect(seen.players.map((p) => [p.seat, p.pitsStacks]), `seat ${seat}`).toEqual(stacks.map((n, s) => [s, n]));
    }
  });

  it("hide other players' Gift offers", () => {
    const t = testMatch(24, [0]);
    while (!(t.match.game.state.stage === 2 && t.match.stepKind === 'planning')) timeOut(t);
    const view = t.match.view(0);
    expect(view.me.giftOffer).toHaveLength(3);
    expect(view.me.giftRerolled).toBe(false);
    for (const p of view.players) {
      expect(p).not.toHaveProperty('giftOffer');
      expect(p).not.toHaveProperty('giftRerolled');
      expect(p).toHaveProperty('gifts');
    }
    // The bots have already picked theirs.
    expect(view.players.filter((p) => p.seat !== 0).every((p) => p.gifts.length === 1)).toBe(true);
  });

  it("show every player's Gift records, as copies (game-spec section 9.10, Records)", () => {
    const t = testMatch(24, [0]);
    while (!(t.match.game.state.stage === 2 && t.match.stepKind === 'planning')) timeOut(t);
    expect(t.match.act(0, { type: 'gift', option: 0 }).ok).toBe(true);
    const view = t.match.view(0);
    const records = t.match.game.state.players.map((p) => p.giftRecords);
    expect(view.me.giftRecords).toEqual(records[0]);
    expect(view.me.giftRecords.map((r) => r.gift)).toEqual(view.me.gifts);
    for (const p of view.players) {
      expect(p.giftRecords).toEqual(records[p.seat]);
      expect(p.giftRecords).toHaveLength(1);
      // Copies: not the game's own records or their lists.
      const own = records[p.seat]![0]!;
      expect(p.giftRecords[0]).not.toBe(own);
      expect(p.giftRecords[0]!.items).not.toBe(own.items);
      expect(p.giftRecords[0]!.units).not.toBe(own.units);
    }
  });

  it("are copies that don't change as the game goes on", () => {
    const t = testMatch(22, [0]);
    const start = t.match.view(0);
    expect(t.match.act(0, { type: 'reroll' }).ok).toBe(true);
    timeOut(t);
    expect([start.phase, t.match.view(0).phase]).toEqual(['planning', 'fight']);
    expect([start.me.gold, t.match.view(0).me.gold]).toEqual([3, 1]);
  });

  it('send rounds without events, and replaying a fight gives the recorded result', () => {
    const t = testMatch(23, [0]);
    timeOut(t);
    timeOut(t);
    const round = last(t.inbox[0]!, 'round')!.round;
    expect(round.fights.length).toBeGreaterThan(0);
    for (const fight of round.fights) {
      expect(fight.result).not.toHaveProperty('events');
      const replay = simulateCombat(fight.input);
      expect({ outcome: replay.outcome, survivors: replay.survivors, finalTick: replay.finalTick }).toEqual(fight.result);
    }
  });
});
