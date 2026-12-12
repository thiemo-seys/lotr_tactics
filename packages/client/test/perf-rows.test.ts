import { createCombat } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { fightBoards } from '../src/boards.js';
import { fightRows, gameRows } from '../src/perf-rows.js';
import { Playback } from '../src/playback.js';

describe('the performance stats rows', () => {
  it("gives a fight's units standing on each side and its events, and the tick only where asked", () => {
    const playback = new Playback(createCombat({ seed: 1, stage: 2, teams: fightBoards('full', 'traits', 1) }));
    const { units } = playback.combat.state;
    const standing = `${units.filter((u) => u.team === 'A' && u.alive).length} and ${units.filter((u) => u.team === 'B' && u.alive).length}`;
    expect(fightRows(playback, false)).toEqual([
      ['Units standing', standing],
      ['Events', String(playback.combat.events.length)],
    ]);
    expect(fightRows(playback, true)[0]![0]).toBe('Tick');
  });

  it('gives the lobby and seat only in a lobby, saying when it is against bots', () => {
    expect(gameRows('menu', null, 0, false)).toEqual([['Showing', 'menu']]);
    expect(gameRows('planning', 'ABCDE', 3, true)).toEqual([
      ['Showing', 'planning'],
      ['Lobby', 'ABCDE, against bots'],
      ['Seat', '3'],
    ]);
  });
});
