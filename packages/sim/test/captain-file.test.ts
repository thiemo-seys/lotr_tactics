// The Captain's file (docs/design.md section 4, docs/sim-spec.md sections 5, 9.1 and 12.3): a unit
// standing in the file of a living allied Captain, other than itself, deals +10% / +20% / +35%
// damage, checked from both units' hexes when the damage is dealt; summons count; Captains don't
// stack. `inFile(c, h)` gives the geometry.
//
// Boards are in board coordinates: `b` places a team B unit by its board hex (sim-spec 5).

import { describe, expect, it } from 'vitest';
import { Fight, type CombatInput, type PlacedUnit, type UnitState } from '../src/combat/combat.js';
import { finalDamage } from '../src/combat/damage.js';
import type { UnitId } from '../src/data/units.js';
import { BOARD_HEXES, add, fromOffset, hexEquals, inFile, isOnBoard, mirror, type Hex } from '../src/hex.js';
import type { Team } from '../src/types.js';
import { input, mirrorMatch, ofType, placed, stepTo } from './helpers.js';

const at = (col: number, row: number): Hex => fromOffset({ col, row });
const b = (unitId: UnitId, col: number, row: number): PlacedUnit => placed(unitId, 6 - col, 7 - row);

/** The board hexes in the file of `c`, as board (col, row), sorted by row then column. */
function fileOf(c: Hex): string[] {
  return BOARD_HEXES.filter((h) => inFile(c, h)).map((h) => {
    const off = BOARD_HEXES.indexOf(h);
    return `${off % 7},${Math.floor(off / 7)}`;
  });
}

describe('inFile', () => {
  it('runs one or two hexes wide in front of the hex and behind it, across the whole board', () => {
    // (3, 2) is axial (2, 2). |2 dq + dr| ≤ 1 (sim-spec 5, File): one row ahead (1, 3) and (2, 3),
    // two rows ahead (1, 4), three (0, 5) and (1, 5), and so on; behind, (2, 1) and (3, 1), then (3, 0).
    expect(fileOf(at(3, 2))).toEqual(['3,0', '2,1', '3,1', '2,3', '3,3', '3,4', '2,5', '3,5', '3,6', '2,7', '3,7']);
  });

  it('holds 5 hexes on a front-row hex’s own half, and runs on into the enemy’s', () => {
    // (3, 3) is axial (2, 3).
    const file = fileOf(at(3, 3));
    expect(file.filter((h) => Number(h.split(',')[1]) <= 3)).toEqual(['3,0', '4,0', '3,1', '3,2', '4,2']);
    expect(file.filter((h) => Number(h.split(',')[1]) >= 4)).toEqual(['3,4', '4,4', '3,5', '3,6', '4,6', '3,7']);
  });

  it('leaves out the hex itself, its row, and hexes off the board', () => {
    const c = at(3, 3);
    expect(inFile(c, c)).toBe(false);
    for (let col = 0; col < 7; col++) expect(inFile(c, at(col, 3))).toBe(false);
    // Along the left edge, (0, 0)'s file is the rest of column 0; axial (−1, 1) is off the board.
    expect(fileOf(at(0, 0))).toEqual(['0,1', '0,2', '0,3', '0,4', '0,5', '0,6', '0,7']);
    const off = { q: -1, r: 1 };
    expect(isOnBoard(off)).toBe(false);
    expect(inFile(at(0, 0), off)).toBe(false);
  });

  it('is the hexes k rows ahead reached by k forward steps, left and right as evenly as can be', () => {
    // In team A's perspective the forward directions are (0, +1) and (−1, +1) (sim-spec 5, File).
    for (const c of BOARD_HEXES) {
      const ahead = new Set<number>();
      for (let k = 1; k < 8; k++) {
        for (let left = 0; left <= k; left++) {
          const right = k - left;
          if (Math.abs(left - right) > 1) continue;
          const h = add(c, { q: -left, r: k });
          if (isOnBoard(h)) ahead.add(BOARD_HEXES.findIndex((x) => hexEquals(x, h)));
        }
      }
      const found = BOARD_HEXES.flatMap((h, i) => (h.r > c.r && inFile(c, h) ? [i] : []));
      expect(found).toEqual([...ahead].sort((x, y) => x - y));
    }
  });

  it('is symmetric, and the same for team B on the mirrored board', () => {
    for (const c of BOARD_HEXES) {
      for (const h of BOARD_HEXES) {
        expect(inFile(h, c)).toBe(inFile(c, h));
        expect(inFile(mirror(c), mirror(h))).toBe(inFile(c, h));
      }
    }
  });
});

function unitOf(fight: Fight, unitId: string, team: Team): UnitState {
  return fight.state.units.find((u) => u.unitId === unitId && u.team === team)!;
}

/**
 * The first blow `attacker` lands on tick 8, with everyone else stunned, and the damage it should
 * deal with `ampPct` (sim-spec 9.1).
 */
function firstBlow(fightInput: CombatInput, attacker: string, team: Team = 'A') {
  const fight = new Fight(fightInput);
  const source = unitOf(fight, attacker, team);
  for (const unit of fight.state.units) if (unit.unitId !== attacker) fight.applyStatus(unit.id, unit.id, { kind: 'stun', seconds: 2 });
  const hit = ofType(stepTo(fight, 8), 'damage').find((e) => e.source === source.id && e.kind === 'attack')!;
  expect(hit.tick).toBe(8);
  const target = fight.state.units[hit.target]!;
  const raw = (source.stats.attackDamage * (hit.crit ? source.stats.critDamagePct : 100)) / 100;
  const amp = (ampPct: number) => finalDamage(raw, 'physical', target.stats, { ampPct, overtimePct: 100, reductionPct: 0 });
  return { amount: hit.amount, amp };
}

describe('the Captain amp', () => {
  /** Sam on (3, 3), axial (2, 3), hits Gimli next to him. Balin and Boromir make the trait active (+10%). */
  const samWith = (balin: [number, number], boromir: [number, number] = [6, 0]) =>
    firstBlow(input([placed('sam', 3, 3), placed('balin', ...balin), placed('boromir', ...boromir)], [b('gimli', 3, 4)]), 'sam');

  it.each([
    ['right behind', [3, 2], 10],
    ['behind on the other side', [4, 2], 10],
    ['two rows behind', [3, 1], 10],
    ['in the back row', [3, 0], 10],
    ['beside him, in his row', [2, 3], 0],
    ['two rows behind, off to the side', [2, 1], 0],
  ] as const)('lifts a unit in the file of a Captain %s, at %j: +%i per cent', (_, balin, ampPct) => {
    const { amount, amp } = samWith([balin[0], balin[1]]);
    expect(amount).toBe(amp(ampPct));
  });

  it('doesn’t stack: two Captains whose files hold the unit give +10%', () => {
    const { amount, amp } = samWith([3, 2], [4, 2]);
    expect(amount).toBe(amp(10));
  });

  it('gives +20% at 4 Captains', () => {
    // Balin behind Sam; Boromir, Faramir and Gothmog off his file.
    const { amount, amp } = firstBlow(
      input([placed('sam', 3, 3), placed('balin', 3, 2), placed('boromir', 6, 0), placed('faramir', 0, 0), placed('gothmog', 6, 1)], [b('gimli', 3, 4)]),
      'sam',
    );
    expect(amount).toBe(amp(20));
  });

  it('doesn’t lift the Captain itself, only from another Captain’s file', () => {
    // Balin on (3, 3) hits Gimli. Boromir on (6, 0) is off his file; on (3, 2) he is behind him.
    const alone = firstBlow(input([placed('balin', 3, 3), placed('boromir', 6, 0)], [b('gimli', 3, 4)]), 'balin');
    expect(alone.amount).toBe(alone.amp(0));
    const lifted = firstBlow(input([placed('balin', 3, 3), placed('boromir', 3, 2)], [b('gimli', 3, 4)]), 'balin');
    expect(lifted.amount).toBe(lifted.amp(10));
  });

  it('lifts summons in the file', () => {
    // Gothmog on (3, 3), axial (2, 3), is the first Orc; the grunt goes on his first free
    // neighbour, (+1, 0): (4, 3), axial (3, 3), next to Sam on (4, 4). Balin on (4, 2), axial (3, 2),
    // is right behind the grunt; on (2, 1) he is off its file.
    const grunt = (balin: [number, number]) =>
      firstBlow(input([placed('gothmog', 3, 3), placed('grishnakh', 0, 0), placed('balin', ...balin)], [b('sam', 4, 4)]), 'orc-grunt');
    const inside = grunt([4, 2]);
    expect(inside.amount).toBe(inside.amp(10));
    const outside = grunt([2, 1]);
    expect(outside.amount).toBe(outside.amp(0));
  });

  it('works the same for team B on the mirrored board', () => {
    for (const [balin, ampPct] of [
      [[3, 1], 10],
      [[2, 1], 0],
    ] as const) {
      const board = [placed('sam', 3, 3), placed('balin', balin[0], balin[1]), placed('boromir', 6, 0)];
      for (const team of ['A', 'B'] as const) {
        const { amount, amp } = firstBlow(mirrorMatch(board, 1), 'sam', team);
        expect(amount, `${team} ${balin.join(',')}`).toBe(amp(ampPct));
      }
    }
  });
});
