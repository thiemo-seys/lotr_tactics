// Roster slice D in the game: the pool's copies and the bots (docs/design.md section 8; docs/game-spec.md
// sections 11 and 13, roster slice D), from game-spec 13's roster slice D item.
//
// Written from the spec before the build: `shelob` is read through casts so that this file compiles
// before the data has it.

import { describe, expect, it } from 'vitest';
import { Autopilot } from '../src/bots/autopilot.js';
import { POOL_COPIES } from '../src/data/economy.js';
import { UNITS, type Cost, type UnitId } from '../src/data/units.js';
import { createGame, type Game } from '../src/game/game.js';
import { boardPlace } from '../src/game/places.js';
import { Pool, UNIT_IDS, copiesIn } from '../src/game/pool.js';
import { playerOf, poolOf } from './fixtures.js';

const SHELOB = 'shelob' as string as UnitId;

/** Copies of each unit anywhere: pool, shops, Council options and owned units (as game.test.ts counts them). */
function copies(game: Game): Map<UnitId, number> {
  const total = new Map(UNIT_IDS.map((id) => [id, game.state.pool.count(id)]));
  const add = (id: UnitId, n: number) => total.set(id, total.get(id)! + n);
  for (const p of game.state.players) {
    for (const id of p.shop) if (id !== null) add(id, 1);
    for (const unit of [...p.bench, ...p.board]) if (unit !== null) add(unit.unitId, copiesIn(unit.star));
    for (const id of p.waiting) add(id, 1);
  }
  for (const option of game.state.council?.options ?? []) if (option.pickedBy === null) add(option.unitId, 1);
  return total;
}

describe('the pool with roster slice D (design 8)', () => {
  it('starts at 702 copies: 9 units at every cost, with the copies per cost unchanged, Shelob’s 9 among the 5-costs', () => {
    // 9 × 22 + 9 × 20 + 9 × 17 + 9 × 10 + 9 × 9 = 198 + 180 + 153 + 90 + 81 = 702.
    const pool = new Pool();
    const costs: Cost[] = [1, 2, 3, 4, 5];
    expect(costs.map((cost) => POOL_COPIES[cost])).toEqual([22, 20, 17, 10, 9]);
    expect(costs.map((cost) => pool.countOfCost(cost))).toEqual([198, 180, 153, 90, 81]);
    expect(costs.reduce((sum, cost) => sum + pool.countOfCost(cost), 0)).toBe(702);
    expect(pool.count(SHELOB)).toBe(9);
  });
});

describe('bots with roster slice D (game-spec 11)', () => {
  it('place Shelob, a Bruiser with Range 1, at the front, and Alatar, a Caster with Range 4, at the back', () => {
    const game = createGame({ seed: 6, players: 2 });
    const autopilot = new Autopilot(game, 6);
    autopilot.playUntil(() => game.state.stage === 2 && game.state.round === 1 && game.state.phase === 'planning');
    const me = playerOf(game, 0);
    me.returnEverything();
    me.level = 4;
    for (const [slot, id] of [SHELOB, 'alatar' as UnitId].entries()) {
      poolOf(game).take(id, copiesIn(1));
      me.bench[slot] = { id: 700 + slot, unitId: id, star: 1, items: [] };
    }
    autopilot.bots[0]!.plan(game);
    const rows = game.state.players[0]!.board.flatMap((u, i) => (u === null ? [] : [[u.unitId as string, boardPlace(i).row] as const]));
    expect(Object.fromEntries(rows)).toEqual({ shelob: 3, alatar: 0 });
  });

  it('finish a full 8-bot game with the 45 units, conserving copies and giving out every place once', () => {
    const game = createGame({ seed: 11, players: 8 });
    const starting = new Map(UNIT_IDS.map((id) => [id, POOL_COPIES[UNITS[id].cost]]));
    expect(UNIT_IDS).toHaveLength(45);
    expect(UNIT_IDS).toContain(SHELOB);
    expect([...starting.values()].reduce((sum, n) => sum + n, 0)).toBe(702);
    new Autopilot(game, 11).playUntil(undefined, () => expect(copies(game)).toEqual(starting));
    expect(game.isOver()).toBe(true);
    expect(game.state.players.map((p) => p.placement).sort()).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(copies(game)).toEqual(starting);
  });
});
