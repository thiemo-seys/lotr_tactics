// The forge of Erebor, the Dwarf trait outside the fight (docs/design.md section 4, docs/game-spec.md
// sections 5, 9.4 and 9.9): at the start of each round's own fight, a player whose Dwarf trait is
// active gains 1 or 2 heat, kept for the rest of the game; every 4 heat makes a component, drawn
// with the game generator after every player's loot, in seat order, for players above 0 HP, and paid
// when the fight phase ends.

import { describe, expect, it } from 'vitest';
import { COMPONENTS } from '../src/data/items.js';
import type { UnitId } from '../src/data/units.js';
import { createGame, type Game, type RoundReport } from '../src/game/game.js';
import type { Star } from '../src/types.js';
import { field, nextPlanning, playerOf, skipTo } from './fixtures.js';

const heatOf = (game: Game, seat: number): number => game.state.players[seat]!.forgeHeat;

function setHeat(game: Game, seat: number, heat: number): void {
  Object.assign(playerOf(game, seat), { forgeHeat: heat });
}

/** A game at the planning of round stage-round, with every player's bench, board, items and Gifts cleared. */
function gameAt(seed: number, players: number, stage: number, round: number): Game {
  const game = createGame({ seed, players });
  skipTo(game, stage, round);
  for (let seat = 0; seat < players; seat++) playerOf(game, seat).returnEverything();
  return game;
}

/** Puts units on a player's front row, from column 0. */
function board(game: Game, seat: number, units: readonly UnitId[], star: Star = 1): void {
  units.forEach((unitId, col) => field(game, seat, unitId, { col, row: 3 }, { star }));
}

const fightSeeds = (report: RoundReport) => report.fights.map((f) => f.input.seed);

describe('the forge of Erebor: heat', () => {
  it('starts at 0 for every player, in their public view', () => {
    const game = createGame({ seed: 1, players: 8 });
    expect(game.state.players.map((p) => p.forgeHeat)).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
  });

  it.each([
    [['gimli'], [], 0],
    [['gimli', 'balin'], [], 1],
    [['gimli'], ['sons-of-durin'], 1],
    [['gimli', 'balin', 'dain'], [], 2],
  ] as const)('rises at the start of a PvP fight with %j and Gifts %j: +%i', (dwarves, gifts, gain) => {
    const game = gameAt(31, 2, 2, 1);
    board(game, 0, dwarves);
    board(game, 1, ['legolas']);
    playerOf(game, 0).gifts.push(...gifts);
    expect(heatOf(game, 0)).toBe(0);
    game.fight();
    expect(heatOf(game, 0)).toBe(gain);
    expect(heatOf(game, 1)).toBe(0);
  });

  it('rises in PvE rounds too', () => {
    const game = gameAt(32, 2, 1, 2);
    board(game, 0, ['gimli', 'balin']);
    game.fight();
    expect(heatOf(game, 0)).toBe(1);
  });

  it('rises once a round for each player, never for a ghost of their board', () => {
    // Three players: one of them also fights as a ghost.
    const game = gameAt(33, 3, 2, 1);
    for (const seat of [0, 1, 2]) board(game, seat, ['gimli', 'dain']);
    const report = game.fight();
    expect(report.fights.map((f) => f.kind).sort()).toEqual(['ghost', 'pvp']);
    expect([0, 1, 2].map((seat) => heatOf(game, seat))).toEqual([1, 1, 1]);
  });

  it('doesn’t rise in a Council round', () => {
    const game = gameAt(34, 2, 2, 3);
    board(game, 0, ['gimli', 'balin']);
    // A full board, so a unit from the Council isn't moved onto it before the fights.
    playerOf(game, 0).level = 2;
    game.fight();
    expect(heatOf(game, 0)).toBe(1);
    nextPlanning(game);
    expect([game.state.stage, game.state.round, game.state.phase]).toEqual([2, 5, 'planning']);
    expect(heatOf(game, 0)).toBe(1);
    game.fight();
    expect(heatOf(game, 0)).toBe(2);
  });

  it('is kept while the trait is inactive', () => {
    const game = gameAt(35, 2, 2, 1);
    board(game, 0, ['gimli']);
    setHeat(game, 0, 3);
    game.fight();
    game.advance();
    expect(heatOf(game, 0)).toBe(3);
  });

  it('draws nothing from any generator while no component is made', () => {
    // The same game with 0 or 2 heat before a fight that raises it by 1 (2 Dwarves): 1 or 3, so
    // neither makes a component, and both play on alike apart from the heat; the next round's fights
    // are set up before any forging, so they get the same seeds too.
    const play = (heat: number) => {
      const game = gameAt(36, 2, 2, 1);
      board(game, 0, ['gimli', 'balin']);
      board(game, 1, ['legolas', 'aragorn']);
      setHeat(game, 0, heat);
      const first = game.fight();
      const heatAfter = heatOf(game, 0);
      game.advance();
      // Without the units' ids, which the fixture numbers on from one game to the next.
      const players = JSON.parse(JSON.stringify(game.state.players.map((p) => ({ ...p, forgeHeat: 0 })), (key, value: unknown) => (key === 'id' ? undefined : value))) as unknown;
      const next = game.fight();
      return { first, heatAfter, players, next };
    };
    const [cold, warm] = [play(0), play(2)];
    expect([cold.heatAfter, warm.heatAfter]).toEqual([1, 3]);
    expect(warm.first).toEqual(cold.first);
    expect(warm.players).toEqual(cold.players);
    expect(fightSeeds(warm.next)).toEqual(fightSeeds(cold.next));
  });
});

describe('the forge of Erebor: components', () => {
  it('spends 4 heat on a component, paid with the round’s items when the fight phase ends', () => {
    const game = gameAt(37, 2, 2, 1);
    board(game, 0, ['gimli', 'balin']);
    setHeat(game, 0, 3);
    const report = game.fight();
    expect(heatOf(game, 0)).toBe(0);
    expect(playerOf(game, 0).items).toEqual([]);
    game.advance();
    const items = playerOf(game, 0).items;
    expect(items).toHaveLength(1);
    expect(COMPONENTS).toContain(items[0]);
    // The round's report names it, for the player alone.
    expect(report.forged).toEqual([{ seat: 0, items }]);
  });

  it.each([
    // [heat before, Dwarves, components, heat after]
    [5, ['gimli', 'balin'], 1, 2],
    [6, ['gimli', 'balin', 'dain'], 2, 0],
    [2, ['gimli', 'balin', 'dain'], 1, 0],
  ] as const)('with %i heat and %j: %i components, %i heat left', (before, dwarves, components, after) => {
    const game = gameAt(38, 2, 2, 1);
    board(game, 0, dwarves);
    setHeat(game, 0, before);
    game.fight();
    expect(heatOf(game, 0)).toBe(after);
    game.advance();
    expect(playerOf(game, 0).items).toHaveLength(components);
    for (const item of playerOf(game, 0).items) expect(COMPONENTS).toContain(item);
  });

  it('draws after every player’s loot, in seat order, only for players whose heat reaches 4', () => {
    // 1-2 is a PvE round with 1 component of loot each. With the forge for seat 1 alone, its
    // component is the first draw after the loot, as seat 0's is when both forge.
    const play = (forging: readonly number[]) => {
      const game = gameAt(39, 2, 1, 2);
      for (const seat of [0, 1]) {
        board(game, seat, forging.includes(seat) ? ['gimli', 'balin'] : ['legolas']);
        if (forging.includes(seat)) setHeat(game, seat, 3);
      }
      const { forged } = game.fight();
      game.advance();
      return { forged, items: [0, 1].map((seat) => [...playerOf(game, seat).items]) };
    };
    const none = play([]);
    const both = play([0, 1]);
    const second = play([1]);
    // The report names only what the forge made, in seat order.
    expect(none.forged).toEqual([]);
    expect(both.forged).toEqual([0, 1].map((seat) => ({ seat, items: [both.items[seat]![1]] })));
    expect(second.forged).toEqual([{ seat: 1, items: [second.items[1]![1]] }]);
    for (const items of none.items) expect(items).toHaveLength(1);
    // The loot is drawn first, so it is the same whoever forges.
    for (const seat of [0, 1]) {
      expect(both.items[seat]![0]).toBe(none.items[seat]![0]);
      expect(second.items[seat]![0]).toBe(none.items[seat]![0]);
    }
    expect(both.items.map((items) => items.length)).toEqual([2, 2]);
    expect(second.items.map((items) => items.length)).toEqual([1, 2]);
    expect(second.items[1]![1]).toBe(both.items[0]![1]);
  });

  it('draws nothing for a player the round knocks out', () => {
    // Seat 0, on 1 HP with two Dwarves, loses to a stronger board and is knocked out. With 3 heat
    // or none, nothing is drawn, so the next round's fights get the same seeds.
    const play = (heat: number) => {
      const game = gameAt(40, 3, 2, 1);
      board(game, 0, ['gimli', 'balin']);
      for (const seat of [1, 2]) board(game, seat, ['sauron', 'gandalf', 'legolas'], 2);
      playerOf(game, 0).hp = 1;
      setHeat(game, 0, heat);
      const first = game.fight();
      expect(playerOf(game, 0).hp).toBeLessThanOrEqual(0);
      game.advance();
      return { first, next: game.fight() };
    };
    const [cold, warm] = [play(0), play(3)];
    expect(fightSeeds(warm.first)).toEqual(fightSeeds(cold.first));
    expect(fightSeeds(warm.next)).toEqual(fightSeeds(cold.next));
  });
});
