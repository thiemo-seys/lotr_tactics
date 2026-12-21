import { Match, type MatchView } from '@lotr-tactics/server';
import { BOARD_COLS, MAX_ITEMS, TEAM_ROWS, UNIT_IDS, createRng, type OwnedUnit, type UnitId } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { boardShort, carryOf, linesOf, placingOf, shootsFar } from '../src/placing.js';

function firstView(): MatchView {
  const rng = createRng(7);
  const people = Array.from({ length: 8 }, (_, seat) => seat === 0);
  const match = new Match({ seed: 7, people, connected: people, host: { now: () => 0, random: () => rng(), token: () => 'token' }, send: () => {}, firstGame: true });
  match.start();
  return match.view(0);
}

const view = firstView();
const unit = (id: number, unitId: UnitId): OwnedUnit => ({ id, unitId, star: 1, items: [] });
const bench = (...units: OwnedUnit[]) => view.me.bench.map((_, i) => units[i] ?? null);
const board = (at: Readonly<Record<number, OwnedUnit>> = {}) => view.me.board.map((_, i) => at[i] ?? null);
const FRONT = TEAM_ROWS - 1;

describe('where the mentor would place a unit (game-spec 12.19)', () => {
  it('marks a free middle hex: at the front for a unit that fights up close, at the back for one that shoots', () => {
    const hexFor = (unitId: UnitId, on = board()) => placingOf({ ...view.me, level: 3, bench: bench(unit(1, unitId)), board: on })?.points[1];
    expect([shootsFar('sam'), shootsFar('haldir')]).toEqual([false, true]);
    expect(hexFor('sam')).toEqual({ kind: 'hex', place: { col: 3, row: FRONT } });
    expect(hexFor('haldir')).toEqual({ kind: 'hex', place: { col: 3, row: 0 } });
    expect(hexFor('sam', board({ [FRONT * BOARD_COLS + 3]: unit(2, 'merry') }))).toEqual({ kind: 'hex', place: { col: 2, row: FRONT } });
  });

  it('has nothing to place with an empty bench or a full board', () => {
    expect(placingOf({ ...view.me, bench: bench(), board: board() })).toBeNull();
    expect(placingOf({ ...view.me, level: 1, bench: bench(unit(1, 'sam')), board: board({ 0: unit(2, 'merry') }) })).toBeNull();
  });

  it('points at the unit that fights up close furthest back and the one that shoots furthest forward, until all that shoot stand behind', () => {
    const [near, far, back] = [unit(1, 'sam'), unit(2, 'haldir'), unit(3, 'haldir')];
    const at = (row: number, col: number) => row * BOARD_COLS + col;
    expect(linesOf({ ...view.me, board: board({ [at(1, 2)]: near, [at(2, 4)]: far, [at(0, 0)]: back }) })).toEqual([{ id: 1, place: { col: 2, row: 1 } }, { id: 2, place: { col: 4, row: 2 } }]);
    expect(linesOf({ ...view.me, board: board({ [at(1, 2)]: near, [at(1, 4)]: far }) })).not.toBeNull();
    expect(linesOf({ ...view.me, board: board({ [at(1, 2)]: near, [at(0, 4)]: far }) })).toBeNull();
    expect(linesOf({ ...view.me, board: board({ 4: far }), bench: bench(near) })).toBeNull();
    expect(UNIT_IDS.some(shootsFar) && !UNIT_IDS.every(shootsFar)).toBe(true);
  });

  it('gives items to the unit that deals damage and holds most already, then the one worth most, never to a Tank, a Support or a full one', () => {
    const [tank, cheap, strong] = [unit(1, 'sam'), unit(2, 'haldir'), { ...unit(3, 'haldir'), star: 2 as const }];
    const carry = (...units: OwnedUnit[]) => carryOf({ ...view.me, board: board(Object.fromEntries(units.map((u, i) => [i, u]))) })?.id;
    expect(carry(tank, cheap, strong)).toBe(3);
    expect(carry(tank, { ...cheap, items: ['bow'] }, strong)).toBe(2);
    expect(carry(tank, { ...cheap, items: Array.from({ length: MAX_ITEMS }, () => 'bow' as const) }, strong)).toBe(3);
    expect(carry(tank)).toBeUndefined();
  });

  it('calls the board short when units could be bought for room the bench would leave', () => {
    const me = { ...view.me, level: 2, gold: 3, bench: bench(unit(1, 'sam')), board: board() };
    expect(boardShort({ ...view, me })).toBe(true);
    expect(boardShort({ ...view, me: { ...me, gold: 0 } })).toBe(false);
    expect(boardShort({ ...view, me: { ...me, bench: bench(unit(1, 'sam'), unit(2, 'merry')) } })).toBe(false);
  });
});
