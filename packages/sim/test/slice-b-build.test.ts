import { describe, expect, it } from 'vitest';
import { preyOf } from '../src/combat/fighters.js';
import { UNITS } from '../src/data/units.js';
import { createGame } from '../src/game/game.js';
import { Autopilot } from '../src/bots/autopilot.js';
import { placed } from './helpers.js';

describe('preyOf with the breeding pits (sim-spec 14)', () => {
  it('takes the team’s stacks after the stage, and they break a tie by max Health', () => {
    expect(UNITS.sharku.template).toBe(UNITS.gamling.template);
    expect(UNITS.sharku.cost).toBe(UNITS.gamling.cost);
    const board = [placed('gamling', 0, 3), placed('sharku', 1, 3), placed('lurtz', 2, 0)];
    expect(preyOf(board, [], 1, 0)).toBe(0);
    expect(preyOf(board, [], 1, 5)).toBe(1);
    expect(preyOf(board.slice(0, 2), [], 1, 5)).toBe(0);
  });
});

describe('the breeding pits in a game’s fights (game-spec 9.4)', () => {
  it('give every fight both teams’ stacks as `pits`, 0 for a team with none', () => {
    const game = createGame({ seed: 3, players: 8 });
    const reports = new Autopilot(game, 3).playUntil(() => game.state.stage === 3);
    const fights = reports.flatMap((r) => r.fights);
    expect(fights.length).toBeGreaterThan(0);
    for (const fight of fights) {
      expect(fight.input.pits).toBeDefined();
      expect(Number.isInteger(fight.input.pits!.A) && Number.isInteger(fight.input.pits!.B)).toBe(true);
      if (fight.kind === 'pve') expect(fight.input.pits!.B).toBe(0);
    }
  });
});
