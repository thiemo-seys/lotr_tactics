import { checkAction, fromPlacement, type ActionContext, type Place, type PlayerView, type SpawnEvent, type Team } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { canPickUp, combinesWith, fighterPlace, tongsCount, trayAction, trayContents, trayTarget } from '../src/tray.js';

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

  describe('while the fights play', () => {
    const board: Place = { col: 2, row: 1 };
    const bench: Place = { bench: 0 };
    const spawn = (team: Team, place: { col: number; row: number }, extra: Partial<SpawnEvent> = {}): SpawnEvent => ({
      type: 'spawn',
      tick: 0,
      unit: 3,
      unitId: 'gimli',
      team,
      hex: fromPlacement(team, place),
      star: 1,
      summon: false,
      owner: null,
      ...extra,
    });

    it("finds where one of the person's fighters stands in the game, on either side, but not the other side's or a summon", () => {
      expect(fighterPlace(spawn('A', { col: 2, row: 1 }), 'A')).toEqual(board);
      expect(fighterPlace(spawn('B', { col: 5, row: 3 }), 'B')).toEqual({ col: 5, row: 3 });
      expect(fighterPlace(spawn('B', { col: 2, row: 1 }), 'A')).toBeNull();
      expect(fighterPlace(spawn('A', { col: 2, row: 1 }, { summon: true, owner: 0 }), 'A')).toBeNull();
      expect(fighterPlace(undefined, 'A')).toBeNull();
    });

    it("takes a chip dropped on a fighter or on its hex to the unit's place on the board, for the rules to refuse", () => {
      const occupied = (place: Place) => 'bench' in place || (place.col === board.col && place.row === board.row);
      expect(trayTarget({ own: null, fighter: board, ground: { col: 0, row: 0 } }, occupied)).toEqual(board);
      expect(trayTarget({ own: null, fighter: null, ground: board }, occupied)).toEqual(board);
      expect(trayTarget({ own: bench, fighter: null, ground: board }, occupied)).toEqual(bench);
      // An empty hex is no target.
      expect(trayTarget({ own: null, fighter: null, ground: { col: 0, row: 0 } }, occupied)).toBeNull();
      expect(trayTarget({ own: null, fighter: null, ground: null }, occupied)).toBeNull();

      // The rules give the reason the dragged chip shows (game-spec.md section 9.4).
      const fight = { type: 'pvp', phase: 'fight', council: null, ring: null } as unknown as ActionContext;
      const player = { placement: null } as unknown as PlayerView;
      const to = trayTarget({ own: null, fighter: board, ground: null }, occupied)!;
      for (const item of ['tongs', 0] as const) expect(checkAction(player, fight, trayAction(item, to))).toEqual({ ok: false, reason: 'Units on the board are fighting.' });
    });

    it('picks up only units on the bench, while a unit on the board can be picked up in planning', () => {
      expect(canPickUp(bench, false)).toBe(true);
      expect(canPickUp(board, false)).toBe(false);
      expect(canPickUp(board, true)).toBe(true);
    });
  });
});

