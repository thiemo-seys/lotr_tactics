import { describe, expect, it } from 'vitest';
import { CLICK_SLOP, isClick } from '../src/press.js';

describe('a click on a unit, which takes it in hand, and a drag (game-spec 12.5)', () => {
  it('tells them apart by how far the pointer moved, whichever way', () => {
    const from = { x: 100, y: 100 };
    expect(isClick(from, from)).toBe(true);
    expect(isClick(from, { x: 100 - CLICK_SLOP, y: 100 })).toBe(true);
    expect(isClick(from, { x: 100, y: 100 + CLICK_SLOP + 1 })).toBe(false);
    expect(isClick(from, { x: 100 + CLICK_SLOP, y: 100 + CLICK_SLOP })).toBe(false);
  });
});
