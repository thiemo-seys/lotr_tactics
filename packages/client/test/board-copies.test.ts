// The art scripts, which run in Blender or a bare page and can't import the client, copy the board's
// size and colours. These checks keep each copy the same as the client's.

import { BOARD_COLS, BOARD_ROWS } from '@lotr-tactics/sim';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HEX_RADIUS } from '../src/layout.js';
import { BOARD_COLOURS, PAWN_COLOUR, TEAM_COLOURS } from '../src/look.js';

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const hex = (colour: number) => `0x${colour.toString(16).padStart(6, '0')}`;

/** The one match of a pattern in a file's text, which must be there. */
function find(text: string, pattern: RegExp): RegExpMatchArray {
  const match = text.match(pattern);
  expect(match, String(pattern)).not.toBeNull();
  return match!;
}

describe('copies of the board in the art scripts and the page styles', () => {
  it('style.css has the sides colours as --team-near and --team-far', () => {
    const css = read('src/style.css');
    expect(find(css, /--team-near:\s*#([0-9a-f]{6});/i)[1]!.toLowerCase()).toBe(hex(TEAM_COLOURS.A).slice(2));
    expect(find(css, /--team-far:\s*#([0-9a-f]{6});/i)[1]!.toLowerCase()).toBe(hex(TEAM_COLOURS.B).slice(2));
  });

  it('board.mjs draws the board the client draws', () => {
    const board = read('art/board.mjs');
    expect(find(board, /const TEAM_COLOURS = \{ A: (0x[0-9a-f]+), B: (0x[0-9a-f]+) \};/).slice(1)).toEqual([hex(TEAM_COLOURS.A), hex(TEAM_COLOURS.B)]);
    expect(find(board, /const PAWN_COLOUR = (0x[0-9a-f]+);/)[1]).toBe(hex(PAWN_COLOUR));
    const colours = find(board, /const BOARD_COLOURS = \{ A: \[(0x[0-9a-f]+), (0x[0-9a-f]+)\], B: \[(0x[0-9a-f]+), (0x[0-9a-f]+)\] \};/).slice(1);
    expect(colours).toEqual([...BOARD_COLOURS.A, ...BOARD_COLOURS.B].map(hex));
    expect(Number(find(board, /new THREE\.CylinderGeometry\(([\d.]+), ([\d.]+),/)[1])).toBe(HEX_RADIUS);
    expect(Number(find(board, /SQRT3 \* \((\d+) - 0\.5\)/)[1])).toBe(BOARD_COLS);
    expect(Number(find(board, /1\.5 \* \((\d+) - 1\)/)[1])).toBe(BOARD_ROWS);
  });

  it('the Blender scripts use the board size and hex radius the client does', () => {
    const arena = read('art/arena.py');
    expect(Number(find(arena, /^BOARD_COLS = (\d+)$/m)[1])).toBe(BOARD_COLS);
    expect(Number(find(arena, /^BOARD_ROWS = (\d+)$/m)[1])).toBe(BOARD_ROWS);
    const kit = read('art/kit.py');
    expect(Number(find(kit, /^HEX_RADIUS = ([\d.]+)$/m)[1])).toBe(HEX_RADIUS);
    expect(find(kit, /^TEAM_BLUE = (0x[0-9A-Fa-f]+)$/m)[1]!.toLowerCase()).toBe(hex(TEAM_COLOURS.A));
    expect(Number(find(read('art/preview.py'), /primitive_cylinder_add\(vertices=6, radius=([\d.]+),/)[1])).toBe(HEX_RADIUS);
  });
});
