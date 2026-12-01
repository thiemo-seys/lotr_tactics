import { describe, expect, it } from 'vitest';
import { combinesWith, tongsCount, trayAction, trayContents } from '../src/tray.js';

// The item tray (docs/game-spec.md section 12, Shop bar and Drag and drop).

describe('the item tray', () => {
  it("puts Smith's Tongs first while there are any, as one chip, then the One Ring, then the items", () => {
    expect(trayContents({ items: ['blade', 'sting'], tongs: 2 }, true)).toEqual(['tongs', 'ring', 0, 1]);
    expect(trayContents({ items: ['blade'], tongs: 1 }, false)).toEqual(['tongs', 0]);
    expect(trayContents({ items: ['blade'], tongs: 0 }, true)).toEqual(['ring', 0]);
    expect(trayContents({ items: [], tongs: 0 }, false)).toEqual([]);
    expect(trayContents({ items: [], tongs: 3 }, false)).toEqual(['tongs']);
  });

  it("counts Smith's Tongs in the chip's corner only when there are more than one", () => {
    expect(tongsCount(1)).toBeNull();
    expect(tongsCount(2)).toBe('2');
    expect(tongsCount(5)).toBe('5');
  });

  it("takes a unit's items off when Smith's Tongs are dropped on it, and gives it an item or the Ring", () => {
    const bench = { bench: 2 };
    const board = { col: 3, row: 1 };
    expect(trayAction('tongs', bench)).toEqual({ type: 'removeItems', from: bench });
    expect(trayAction('tongs', board)).toEqual({ type: 'removeItems', from: board });
    expect(trayAction('ring', board)).toEqual({ type: 'ring', to: board });
    expect(trayAction(1, bench)).toEqual({ type: 'equip', item: 1, to: bench });
  });

  it("combines only an item with another item: Smith's Tongs and the Ring over a chip do nothing", () => {
    expect(combinesWith(0, 1)).toBe(1);
    expect(combinesWith(1, 1)).toBeNull();
    expect(combinesWith(0, null)).toBeNull();
    expect(combinesWith('tongs', 0)).toBeNull();
    expect(combinesWith('ring', 0)).toBeNull();
  });
});
