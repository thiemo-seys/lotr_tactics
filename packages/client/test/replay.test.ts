import type { FightRecord } from '@lotr-tactics/server';
import { simulateCombat, type CombatInput } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { replayDifferences } from '../src/replay.js';

const input: CombatInput = {
  seed: 7,
  stage: 2,
  teams: { A: [{ unitId: 'aragorn', star: 1, col: 3, row: 0, items: [] }], B: [{ unitId: 'gimli', star: 1, col: 3, row: 0, items: [] }] },
};

/** The result as the server sends it: through JSON, without its events. */
function sent(): FightRecord['result'] {
  const { outcome, survivors, finalTick } = simulateCombat(input);
  const result = { outcome, survivors, finalTick };
  return JSON.parse(JSON.stringify(result)) as FightRecord['result'];
}

describe('the replay check', () => {
  it('finds nothing when the replay ends as the result says, whatever the order of its keys', () => {
    const replay = simulateCombat(input);
    expect(replayDifferences(sent(), replay)).toEqual([]);
    const reordered = JSON.parse(JSON.stringify({ finalTick: replay.finalTick, survivors: { B: replay.survivors.B, A: replay.survivors.A }, outcome: replay.outcome }));
    expect(replayDifferences(reordered, replay)).toEqual([]);
  });

  it('names each field of the result that the replay disagrees with', () => {
    const replay = simulateCombat(input);
    const result = sent();
    expect(replayDifferences({ ...result, finalTick: result.finalTick + 1 }, replay)).toEqual([
      { field: 'finalTick', sent: result.finalTick + 1, replayed: replay.finalTick },
    ]);
    const winner = replay.outcome === 'A' ? 'A' : 'B';
    const survivors = { ...result.survivors, [winner]: [] };
    expect(replayDifferences({ ...result, outcome: 'draw', survivors }, replay).map((d) => d.field)).toEqual(['outcome', 'survivors']);
    // A survivor at another star level.
    const starred = { ...result.survivors, [winner]: result.survivors[winner].map((s) => ({ ...s, star: 2 })) };
    expect(replayDifferences({ ...result, survivors: starred }, replay).map((d) => d.field)).toEqual(['survivors']);
  });

  it('checks a field the server sends that the replay lacks, and leaves out what it sends no longer', () => {
    const replay = simulateCombat(input);
    const result = { ...sent(), damage: 12 } as FightRecord['result'];
    expect(replayDifferences(result, replay)).toEqual([{ field: 'damage', sent: 12, replayed: undefined }]);
    // The events, which the server never sends, aren't compared.
    expect(replayDifferences(sent(), { ...replay, events: [] })).toEqual([]);
  });
});
