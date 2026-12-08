import type { OwnedUnit, Star, UnitId } from '@lotr-tactics/sim';
import type { PublicPlayer } from '@lotr-tactics/server';
import { describe, expect, it } from 'vitest';
import { LastBoards, endPlayers, podiumOrder, strongestFirst } from '../src/end.js';

let nextId = 1;
const unit = (unitId: UnitId, star: Star = 1): OwnedUnit => ({ id: nextId++, unitId, star, items: [] });

const player = (seat: number, hp: number, placement: number | null, board: (OwnedUnit | null)[] = [], gifts: string[] = [], level = 5): PublicPlayer =>
  ({ seat, hp, level, placement, gifts, board }) as unknown as PublicPlayer;

describe('the end of the game', () => {
  it("remembers a player's board from while they were in, once theirs has gone back to the pool", () => {
    const boards = new LastBoards();
    const sam = unit('sam');
    const gimli = unit('gimli', 2);
    boards.see('ABCD', [player(0, 20, null, [sam, null, gimli], ['shire-folk'], 6), player(1, 80, null, [unit('legolas')])]);
    // Seat 0 is out: their board is empty now, and their Gifts gone.
    const out = player(0, -4, 2, [null, null, null], [], 6);
    boards.see('ABCD', [out, player(1, 80, 1, [unit('legolas')])]);
    expect(boards.of(out)).toEqual({ units: [sam, gimli], gifts: ['shire-folk'], level: 6 });
    // A player still in, or the winner, shows the board they have.
    const winner = player(1, 80, 1, [unit('aragorn')]);
    expect(boards.of(winner).units.map((u) => u.unitId)).toEqual(['aragorn']);
  });

  it('forgets the boards of the last game when a new one starts, and shows nothing for a player not seen in', () => {
    const boards = new LastBoards();
    boards.see('ABCD', [player(0, 20, null, [unit('sam')])]);
    boards.see('WXYZ', [player(0, 100, null, [])]);
    expect(boards.of(player(0, 0, 8, [])).units).toEqual([]);
    boards.see(null, null);
    expect(boards.of(player(3, 0, 5, [])).units).toEqual([]);
  });

  it('lists units by cost, then star level, then name', () => {
    const order = strongestFirst([unit('sam'), unit('legolas'), unit('merry', 2), unit('gimli'), unit('gandalf'), unit('pippin')]);
    // Gandalf costs 5, Legolas 4, Gimli 3; of the Hobbits, Merry is 2★, then Pippin and Sam by name.
    expect(order.map((u) => u.unitId)).toEqual(['gandalf', 'legolas', 'gimli', 'merry', 'pippin', 'sam']);
  });

  it('gives each player in standings order their active traits, furthest along first', () => {
    const boards = new LastBoards();
    const players = [
      player(0, 0, 3, [null, null, null], [], 4),
      player(1, 30, null, [unit('beregond'), unit('sam')]),
      player(2, 55, null, [unit('legolas')]),
    ];
    const ends = endPlayers(players, boards);
    expect(ends.map((p) => p.seat)).toEqual([2, 1, 0]);
    // Seat 0's board went back to the pool before this page saw it: nothing to show.
    expect(ends[2]).toMatchObject({ placement: 3, units: [], traits: [], level: 4 });
    // Two Guardians are active; one Gondor and one Hobbit aren't, so they are left out.
    expect(ends[1]!.traits).toEqual([{ trait: 'guardian', count: 2 }]);
    const hobbits = endPlayers([player(0, 10, null, [unit('sam'), unit('merry'), unit('pippin')])], boards)[0]!;
    expect(hobbits.traits[0]).toEqual({ trait: 'hobbit', count: 3 });
  });

  it('stands the top three on the podium second, first, third', () => {
    expect(podiumOrder(['a', 'b', 'c'])).toEqual(['b', 'a', 'c']);
    expect(podiumOrder(['a', 'b'])).toEqual(['b', 'a']);
    expect(podiumOrder(['a'])).toEqual(['a']);
  });
});
