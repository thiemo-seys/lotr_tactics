// The balance runner's targets (docs/game-spec.md section 11, Balance targets).

import { describe, expect, it } from 'vitest';
import {
  anyOutside,
  gameSeconds,
  judge,
  judgeGameLength,
  outsideTargets,
  roundSeconds,
  standardError,
  statValue,
  Tally,
  timedRounds,
  type Category,
  type ReportTiming,
  type Row,
  type StepTimers,
} from '../scripts/targets.js';
import type { BalanceTargets } from '../src/data/balance.js';
import { TICKS_PER_SECOND } from '../src/data/rules.js';
import { nextRound, roundType } from '../src/game/schedule.js';

const TARGETS: BalanceTargets = {
  minSample: 10,
  units: { stat: 'averagePlace', within: 0.5 },
  traits: { stat: 'averagePlace', within: 0.5 },
  items: { stat: 'top4Pct', within: 10 },
  rings: { stat: 'top4Pct', within: 10 },
  gifts: { stat: 'top4Pct', within: 10 },
  gameSeconds: { target: 1800, within: 300 },
};

const TIMERS: StepTimers = { councilPick: 15, planning: 30, giftOffer: 15, fightHold: 1, results: 4, slack: 2 };

/** A tally of the given final places. */
function tally(places: readonly number[]): Tally {
  const t = new Tally();
  for (const place of places) t.add(place);
  return t;
}

/** `n` appearances at each of the given places. */
function repeat(places: readonly number[], n: number): number[] {
  return places.flatMap((place) => Array<number>(n).fill(place));
}

function row(category: Category, name: string, group: string | null, places: readonly number[]): Row {
  return { category, name, group, tally: tally(places) };
}

const verdicts = (rows: Row[]) => Object.fromEntries(judge(rows, TARGETS).map((j) => [j.name, j.verdict]));

describe('tallies', () => {
  it('give the average place and the top-4 rate in percent, with their standard errors', () => {
    const t = tally([1, 2, 5, 8]);
    expect([t.count, t.top4, t.wins]).toEqual([4, 2, 1]);
    expect(statValue(t, 'averagePlace')).toBe(4);
    expect(statValue(t, 'top4Pct')).toBe(50);
    // Places 1, 2, 5, 8 spread by √7.5 around 4; over √4.
    expect(standardError(t, 'averagePlace')).toBeCloseTo(Math.sqrt(7.5) / 2, 10);
    // √(0.5 × 0.5 / 4) = 0.25.
    expect(standardError(t, 'top4Pct')).toBeCloseTo(25, 10);
  });
});

describe('judging names', () => {
  it('flags an average place further than the band from the others of its group', () => {
    const rows = [
      row('units', 'Even', 'cost 1', repeat([4, 5], 10)),
      row('units', 'Other', 'cost 1', repeat([4, 5], 10)),
      row('units', 'Strong', 'cost 1', repeat([3, 4], 10)),
      row('units', 'Weak', 'cost 1', repeat([5, 6], 10)),
    ];
    const judged = judge(rows, TARGETS);
    expect(Object.fromEntries(judged.map((j) => [j.name, j.verdict]))).toEqual({ Even: 'inside', Other: 'inside', Strong: 'strong', Weak: 'weak' });
    // Strong's others: Even, Other and Weak, averaging (4.5 + 4.5 + 5.5) / 3.
    const strong = judged.find((j) => j.name === 'Strong')!;
    expect(strong.reference).toBeCloseTo(14.5 / 3, 10);
    expect([strong.low, strong.high]).toEqual([strong.reference! - 0.5, strong.reference! + 0.5]);
    expect([strong.value, strong.count, strong.stat]).toEqual([3.5, 20, 'averagePlace']);
  });

  it("leaves a name out of its own reference, so it can't pull its band towards itself", () => {
    // With itself in, the reference would be 4.85 and its 5.2 inside the band; against 4.5 alone it is out.
    const rows = [row('units', 'Even', 'cost 1', repeat([4, 5], 10)), row('units', 'Worse', 'cost 1', repeat([5, 5, 5, 5, 6], 4))];
    expect(judge(rows, TARGETS).find((j) => j.name === 'Worse')).toMatchObject({ value: 5.2, reference: 4.5, verdict: 'weak' });
  });

  it('judges a top-4 rate, where a higher rate is the stronger', () => {
    const rows = [
      row('items', 'Even', 'combined', repeat([3, 6], 20)),
      row('items', 'Strong', 'combined', repeat([2, 3, 4, 6], 10)),
      row('items', 'Weak', 'combined', repeat([3, 6, 7, 8], 10)),
    ];
    expect(verdicts(rows)).toEqual({ Even: 'inside', Strong: 'strong', Weak: 'weak' });
  });

  it('compares only within the same kind and group', () => {
    const rows = [
      row('units', 'Cheap', 'cost 1', repeat([6], 20)),
      row('units', 'Cheap too', 'cost 1', repeat([6], 20)),
      row('units', 'Dear', 'cost 5', repeat([2], 20)),
      row('units', 'Dear too', 'cost 5', repeat([2], 20)),
      row('traits', 'Same group name', 'cost 1', repeat([1], 20)),
      row('traits', 'Its other', 'cost 1', repeat([1], 20)),
    ];
    expect(new Set(Object.values(verdicts(rows)))).toEqual(new Set(['inside']));
  });

  it("doesn't judge names below the minimum sample, nor names whose others are below it", () => {
    const rows = [
      row('gifts', 'Rare', 'silver', repeat([8], 9)),
      row('gifts', 'Common', 'silver', repeat([1], 40)),
      row('gifts', 'Alone', 'mithril', repeat([8], 40)),
      row('gifts', 'Its few others', 'mithril', repeat([1], 9)),
    ];
    const judged = judge(rows, TARGETS);
    expect(Object.fromEntries(judged.map((j) => [j.name, j.verdict]))).toEqual({
      Rare: 'too few',
      Common: 'too few',
      Alone: 'too few',
      'Its few others': 'too few',
    });
    expect(judged.find((j) => j.name === 'Alone')).toMatchObject({ reference: null, low: null, high: null });
    // Rare has a reference but too few appearances; Common has 40, but its only other has 9.
    expect(judged.find((j) => j.name === 'Rare')!.reference).toBe(100);
    expect(judged.find((j) => j.name === 'Common')!.reference).toBeNull();
  });

  it('leaves out names without a group', () => {
    const rows = [row('items', 'Blade', null, repeat([8], 40)), row('items', 'Andúril', 'combined', repeat([1], 40))];
    expect(judge(rows, TARGETS).map((j) => j.name)).toEqual(['Andúril']);
  });
});

describe('game length', () => {
  /** Reports for each round from 1-1 that isn't a Council, up to and including `last`, with fights of `ticks`. */
  function reports(last: string, ticks: number, eliminated: Record<string, number[]> = {}): ReportTiming[] {
    const out: ReportTiming[] = [];
    let [stage, round] = [1, 1];
    for (;;) {
      const key = `${stage}-${round}`;
      if (roundType(stage, round) !== 'council') {
        out.push({ stage, round, fights: [{ result: { finalTick: ticks } }, { result: { finalTick: ticks / 2 } }], eliminated: eliminated[key] ?? [] });
      }
      if (key === last) return out;
      [stage, round] = nextRound(stage, round);
    }
  }

  it('puts the Councils between the reports, a turn for each group of living players', () => {
    const rounds = timedRounds(reports('3-5', 600, { '2-2': [3, 4, 5] }), 8);
    // 3 rounds in stage 1, 7 in stage 2 and 5 in stage 3.
    expect(rounds).toHaveLength(15);
    // 2-4 with 5 players alive: groups of 2, 2 and 1. 3-4 the same.
    expect(rounds[6]).toEqual({ kind: 'council', groups: 3 });
    expect(rounds[13]).toEqual({ kind: 'council', groups: 3 });
    expect(rounds.filter((r) => r.kind === 'council')).toHaveLength(2);
    expect(rounds[0]).toEqual({ kind: 'fights', giftOffer: false, longestTicks: 600 });
  });

  it('times each round’s longest fight with its lead-in, as the match runner does', () => {
    // Each fight gets 30 ticks of lead-in for every 100 ticks it lasts: 600 ticks lead in 180.
    const rounds = timedRounds(reports('1-3', 600), 8, (f) => (3 * f.result.finalTick) / 10);
    expect(rounds[0]).toEqual({ kind: 'fights', giftOffer: false, longestTicks: 780 });
  });

  it('adds the Gift offer time in the rounds that offer Gifts (docs/game-spec.md section 9.10)', () => {
    const rounds = timedRounds(reports('4-2', 0), 8);
    const offered = rounds.flatMap((r, i) => (r.kind === 'fights' && r.giftOffer ? [i] : []));
    // 2-1, 3-2 and 4-2: the 4th, 12th and 19th rounds.
    expect(offered).toEqual([3, 11, 18]);
  });

  it("throws if a round that isn't a Council has no report", () => {
    const missing = reports('2-3', 0).filter((r) => !(r.stage === 2 && r.round === 2));
    expect(() => timedRounds(missing, 8)).toThrow();
  });

  it('times each step at its full length, as the match runner does (docs/server-spec.md section 5.1)', () => {
    expect(roundSeconds({ kind: 'council', groups: 4 }, TIMERS)).toBe(60);
    // 30 s of planning, a 20 s fight, then 1 + 4 + 2 s.
    expect(roundSeconds({ kind: 'fights', giftOffer: false, longestTicks: 20 * TICKS_PER_SECOND }, TIMERS)).toBe(57);
    expect(roundSeconds({ kind: 'fights', giftOffer: true, longestTicks: 0 }, TIMERS)).toBe(52);
    const rounds = [
      { kind: 'fights', giftOffer: false, longestTicks: 20 * TICKS_PER_SECOND },
      { kind: 'council', groups: 4 },
    ] as const;
    expect(gameSeconds(rounds, TIMERS)).toBe(117);
  });

  it('judges the average game against the target', () => {
    expect(judgeGameLength([1500, 2100], TARGETS)).toMatchObject({ games: 2, mean: 1800, shortest: 1500, longest: 2100, low: 1500, high: 2100, verdict: 'inside' });
    expect(judgeGameLength([1400, 1500], TARGETS).verdict).toBe('short');
    expect(judgeGameLength([2200, 2300], TARGETS).verdict).toBe('long');
  });
});

describe('the report', () => {
  const rows = [
    row('units', 'Even', 'cost 1', repeat([4, 5], 10)),
    row('units', 'Other', 'cost 1', repeat([4, 5], 10)),
    row('units', 'Strong', 'cost 1', repeat([3, 4], 10)),
    row('gifts', 'Rare', 'silver', repeat([8], 3)),
  ];

  it('lists the game length, each name outside its band with its figure, band and sample, and the names too few to judge', () => {
    const lines = outsideTargets(judge(rows, TARGETS), judgeGameLength([1800], TARGETS), TARGETS);
    expect(lines[0]).toMatch(/^Outside targets/);
    expect(lines[1]).toContain('30.0 min');
    expect(lines[1]).toContain('on target');
    // Strong's others average 4.5, so its band is 4.00 to 5.00.
    expect(lines).toContainEqual(expect.stringMatching(/units\s+Strong\s+strong\s+average place 3\.50, band 4\.00 to 5\.00, 20 appearances/));
    expect(lines.some((line) => line.includes('Even'))).toBe(false);
    expect(lines).toContainEqual(expect.stringMatching(/Too few to judge, gifts: Rare \(3\)/));
  });

  it('says when nothing is outside, and --strict fails only when something is', () => {
    const inside = judge(rows.filter((r) => r.name !== 'Strong'), TARGETS);
    const onTarget = judgeGameLength([1800], TARGETS);
    expect(outsideTargets(inside, onTarget, TARGETS)).toContain('  No name is outside its band.');
    expect(anyOutside(inside, onTarget)).toBe(false);
    expect(anyOutside(inside, judgeGameLength([3000], TARGETS))).toBe(true);
    expect(anyOutside(judge(rows, TARGETS), onTarget)).toBe(true);
  });
});
