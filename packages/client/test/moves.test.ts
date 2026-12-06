import { boardSlot, type OwnedUnit } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { SentAction, afterMove, afterSale } from '../src/moves.js';

const unit = (id: number): OwnedUnit => ({ id, unitId: 'gimli', star: 1, items: [] }) as unknown as OwnedUnit;

function player() {
  const board: (OwnedUnit | null)[] = Array(28).fill(null);
  const bench: (OwnedUnit | null)[] = Array(9).fill(null);
  board[boardSlot({ col: 3, row: 0 })] = unit(1);
  bench[2] = unit(2);
  return { seat: 0, gold: 7, board, bench };
}

describe('afterMove', () => {
  it('moves a unit from the bench to an empty hex', () => {
    const p = player();
    const moved = afterMove(p, { bench: 2 }, { col: 4, row: 1 });
    expect(moved.bench[2]).toBeNull();
    expect(moved.board[boardSlot({ col: 4, row: 1 })]?.id).toBe(2);
    expect(moved.gold).toBe(7);
  });

  it('swaps two units, as the game does', () => {
    const p = player();
    const moved = afterMove(p, { col: 3, row: 0 }, { bench: 2 });
    expect(moved.bench[2]?.id).toBe(1);
    expect(moved.board[boardSlot({ col: 3, row: 0 })]?.id).toBe(2);
  });

  it('leaves the player it was given as it was', () => {
    const p = player();
    afterMove(p, { bench: 2 }, { col: 4, row: 1 });
    expect(p.bench[2]?.id).toBe(2);
    expect(p.board[boardSlot({ col: 4, row: 1 })]).toBeNull();
  });
});

describe('afterSale', () => {
  it('takes the sold unit off the board or the bench, and leaves the rest', () => {
    const p = player();
    const fromBoard = afterSale(p, { col: 3, row: 0 });
    expect(fromBoard.board[boardSlot({ col: 3, row: 0 })]).toBeNull();
    expect(fromBoard.bench[2]?.id).toBe(2);
    const fromBench = afterSale(p, { bench: 2 });
    expect(fromBench.bench[2]).toBeNull();
    expect(fromBench.board[boardSlot({ col: 3, row: 0 })]?.id).toBe(1);
  });

  it('leaves the player it was given as it was', () => {
    const p = player();
    afterSale(p, { bench: 2 });
    expect(p.bench[2]?.id).toBe(2);
  });
});

describe('SentAction', () => {
  const hex = { col: 4, row: 1 };

  it('draws a move made on every view until the game has made it, then gives way', () => {
    const sent = new SentAction({ type: 'move', from: { bench: 2 }, to: hex }, 2, 0);
    const before = player();
    const shown = sent.show(before, 0)!;
    expect(shown.board[boardSlot(hex)]?.id).toBe(2);
    expect(sent.show(before, 0)).toBe(shown);
    // A view from someone else's action, before the game has made the move: still drawn made.
    const other = { ...player(), gold: 9 };
    const again = sent.show(other, 0)!;
    expect(again.board[boardSlot(hex)]?.id).toBe(2);
    expect(again.gold).toBe(9);
    // The game has made it: the unit has left the bench.
    expect(sent.show(afterMove(player(), { bench: 2 }, hex), 0)).toBeNull();
  });

  it('draws a sale made until the unit has gone', () => {
    const sent = new SentAction({ type: 'sell', from: { col: 3, row: 0 } }, 1, 0);
    expect(sent.show(player(), 0)?.board[boardSlot({ col: 3, row: 0 })]).toBeNull();
    expect(sent.show(afterSale(player(), { col: 3, row: 0 }), 0)).toBeNull();
  });

  it('gives way once the game refuses an action', () => {
    const sent = new SentAction({ type: 'move', from: { bench: 2 }, to: hex }, 2, 3);
    expect(sent.show(player(), 3)).not.toBeNull();
    expect(sent.show(player(), 4)).toBeNull();
  });
});
