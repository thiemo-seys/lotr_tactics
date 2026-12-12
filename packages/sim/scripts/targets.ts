// The balance runner's targets at work (docs/game-spec.md section 11, Balance targets): which
// names are outside their bands, and how long a game takes at the match runner's timers. Pure
// functions, so the tests can check them without playing games.

import { BALANCE, type BalanceStat, type BalanceTarget, type BalanceTargets } from '../src/data/balance.js';
import { GIFT_ROUNDS } from '../src/data/gifts.js';
import { COUNCIL } from '../src/data/rounds.js';
import { TICKS_PER_SECOND } from '../src/data/rules.js';
import { nextRound, roundType } from '../src/game/schedule.js';

/** Running totals of the final places of the players a name appeared for. */
export class Tally {
  sum = 0;
  sumSq = 0;
  count = 0;
  top4 = 0;
  wins = 0;

  add(place: number): void {
    this.sum += place;
    this.sumSq += place * place;
    this.count++;
    if (place <= 4) this.top4++;
    if (place === 1) this.wins++;
  }

  merge(other: Tally): void {
    this.sum += other.sum;
    this.sumSq += other.sumSq;
    this.count += other.count;
    this.top4 += other.top4;
    this.wins += other.wins;
  }
}

/** The kinds of name the targets judge, each with its target in `BalanceTargets`. */
export const CATEGORIES = ['units', 'traits', 'items', 'rings', 'gifts'] as const;
export type Category = (typeof CATEGORIES)[number];

/** A name's tally, and the group of names it is compared with, or null if it isn't judged. */
export interface Row {
  readonly category: Category;
  readonly name: string;
  readonly group: string | null;
  readonly tally: Tally;
}

export type Verdict = 'inside' | 'strong' | 'weak' | 'too few';

export interface Judgement {
  readonly category: Category;
  readonly name: string;
  readonly group: string;
  readonly stat: BalanceStat;
  readonly count: number;
  readonly value: number;
  /** The standard error of `value`. */
  readonly se: number;
  /** The pooled figure of the others in the group, or null if they are too few to judge against. */
  readonly reference: number | null;
  readonly low: number | null;
  readonly high: number | null;
  readonly verdict: Verdict;
}

export function statValue(tally: Tally, stat: BalanceStat): number {
  return stat === 'averagePlace' ? tally.sum / tally.count : (100 * tally.top4) / tally.count;
}

/** The standard error of `statValue`: the spread of final places over √n, or a proportion's. */
export function standardError(tally: Tally, stat: BalanceStat): number {
  const n = tally.count;
  if (stat === 'averagePlace') {
    const mean = tally.sum / n;
    return Math.sqrt(Math.max(0, tally.sumSq / n - mean * mean) / n);
  }
  const p = tally.top4 / n;
  return 100 * Math.sqrt((p * (1 - p)) / n);
}

/**
 * Judges each row that has a group against the pooled figure of the other rows in its category
 * and group: outside the band `within` either side of it, the name is strong or weak. Rows with
 * fewer than `minSample` appearances, or whose others have fewer, are 'too few'. In the order given.
 */
export function judge(rows: readonly Row[], targets: BalanceTargets = BALANCE): Judgement[] {
  const pools = new Map<string, Tally>();
  const key = (row: Row) => `${row.category}\n${row.group}`;
  for (const row of rows) {
    if (row.group === null) continue;
    const pool = pools.get(key(row)) ?? new Tally();
    pool.merge(row.tally);
    pools.set(key(row), pool);
  }
  const judgements: Judgement[] = [];
  for (const row of rows) {
    if (row.group === null || row.tally.count === 0) continue;
    const target: BalanceTarget = targets[row.category];
    const { stat, within } = target;
    const pool = pools.get(key(row))!;
    const others = new Tally();
    others.merge(pool);
    others.sum -= row.tally.sum;
    others.sumSq -= row.tally.sumSq;
    others.count -= row.tally.count;
    others.top4 -= row.tally.top4;
    others.wins -= row.tally.wins;
    const value = statValue(row.tally, stat);
    const reference = others.count >= targets.minSample ? statValue(others, stat) : null;
    const low = reference === null ? null : reference - within;
    const high = reference === null ? null : reference + within;
    let verdict: Verdict = 'inside';
    if (reference === null || row.tally.count < targets.minSample) verdict = 'too few';
    else if (value < low!) verdict = stat === 'averagePlace' ? 'strong' : 'weak';
    else if (value > high!) verdict = stat === 'averagePlace' ? 'weak' : 'strong';
    judgements.push({
      category: row.category,
      name: row.name,
      group: row.group,
      stat,
      count: row.tally.count,
      value,
      se: standardError(row.tally, stat),
      reference,
      low,
      high,
      verdict,
    });
  }
  return judgements;
}

// Game length

/** The match runner's step timers in seconds (`TIMERS` in packages/server/src/config.ts). */
export interface StepTimers {
  readonly councilPick: number;
  readonly planning: number;
  readonly giftOffer: number;
  readonly fightHold: number;
  readonly results: number;
  readonly slack: number;
}

/** A round as the match runner times it: a Council's groups, or planning and the fight step. */
export type TimedRound =
  | { readonly kind: 'council'; readonly groups: number }
  /** `longestTicks`: the longest fight with its lead-in, as the match runner times the fight step. */
  | { readonly kind: 'fights'; readonly giftOffer: boolean; readonly longestTicks: number };

/** What `timedRounds` needs of a round report. */
export interface ReportTiming {
  readonly stage: number;
  readonly round: number;
  readonly fights: readonly { readonly result: { readonly finalTick: number } }[];
  readonly eliminated: readonly number[];
}

/**
 * The rounds of a game from its reports, in order from 1-1, with the Councils between them, which
 * have no report: a Council has a turn for each group of living players. `leadTicks` is a fight's
 * lead-in before tick 0 (`fightLeadSeconds` in packages/server/src/config.ts).
 */
export function timedRounds<R extends ReportTiming>(
  reports: readonly R[],
  players: number,
  leadTicks: (fight: R['fights'][number]) => number = () => 0,
): TimedRound[] {
  const rounds: TimedRound[] = [];
  let [stage, round] = [1, 1];
  let alive = players;
  for (const report of reports) {
    while (stage !== report.stage || round !== report.round) {
      if (roundType(stage, round) !== 'council') throw new Error(`Round ${stage}-${round} has no report.`);
      rounds.push({ kind: 'council', groups: Math.ceil(alive / COUNCIL.groupSize) });
      [stage, round] = nextRound(stage, round);
    }
    rounds.push({
      kind: 'fights',
      giftOffer: GIFT_ROUNDS[`${stage}-${round}`] !== undefined,
      longestTicks: Math.max(0, ...report.fights.map((f) => leadTicks(f) + f.result.finalTick)),
    });
    alive -= report.eliminated.length;
    [stage, round] = nextRound(stage, round);
  }
  return rounds;
}

/**
 * A round's length with every step running its full time (docs/server-spec.md section 5.1): each
 * Council group's turn; or planning, longer when Gifts are offered, since a person still in the
 * game has an offer, then the fight step, the longest fight with its lead-in and the hold, results and slack.
 */
export function roundSeconds(round: TimedRound, timers: StepTimers): number {
  if (round.kind === 'council') return round.groups * timers.councilPick;
  const planning = timers.planning + (round.giftOffer ? timers.giftOffer : 0);
  return planning + round.longestTicks / TICKS_PER_SECOND + timers.fightHold + timers.results + timers.slack;
}

export function gameSeconds(rounds: readonly TimedRound[], timers: StepTimers): number {
  return rounds.reduce((total, round) => total + roundSeconds(round, timers), 0);
}

export interface GameLength {
  readonly games: number;
  /** The average, shortest and longest game, in seconds. */
  readonly mean: number;
  readonly shortest: number;
  readonly longest: number;
  readonly low: number;
  readonly high: number;
  readonly verdict: 'inside' | 'short' | 'long';
}

/** Judges the average of games' lengths in seconds against the target. */
export function judgeGameLength(seconds: readonly number[], targets: BalanceTargets = BALANCE): GameLength {
  const { target, within } = targets.gameSeconds;
  const mean = seconds.reduce((a, b) => a + b, 0) / seconds.length;
  const low = target - within;
  const high = target + within;
  return {
    games: seconds.length,
    mean,
    shortest: Math.min(...seconds),
    longest: Math.max(...seconds),
    low,
    high,
    verdict: mean < low ? 'short' : mean > high ? 'long' : 'inside',
  };
}

// The report

const minutes = (seconds: number) => (seconds / 60).toFixed(1);

function figure(stat: BalanceStat, value: number): string {
  return stat === 'averagePlace' ? value.toFixed(2) : `${Math.round(value)}%`;
}

/** The "Outside targets" section: the game length, each name outside its band, and what wasn't judged. */
export function outsideTargets(judgements: readonly Judgement[], length: GameLength, targets: BalanceTargets = BALANCE): string[] {
  const lines = [`Outside targets: names with at least ${targets.minSample} appearances, against the others of their cost, breakpoint, kind or tier`];
  const lengthMark = length.verdict === 'inside' ? 'on target' : `too ${length.verdict}`;
  lines.push(
    `  Game length at full timers: ${minutes(length.mean)} min on average (${minutes(length.shortest)} to ${minutes(length.longest)}), ` +
      `target ${minutes(length.low)} to ${minutes(length.high)} min, ${length.games} games: ${lengthMark}`,
  );
  const outside = judgements.filter((j) => j.verdict === 'strong' || j.verdict === 'weak');
  if (outside.length === 0) lines.push('  No name is outside its band.');
  const width = Math.max(0, ...outside.map((j) => j.name.length));
  for (const j of outside) {
    const what = j.stat === 'averagePlace' ? 'average place' : 'top 4';
    lines.push(
      `  ${j.category.padEnd(6)}  ${j.name.padEnd(width)}  ${j.verdict.padEnd(6)}  ${what} ${figure(j.stat, j.value)}, ` +
        `band ${figure(j.stat, j.low!)} to ${figure(j.stat, j.high!)}, ${j.count} appearances`,
    );
  }
  for (const category of CATEGORIES) {
    const few = judgements.filter((j) => j.category === category && j.verdict === 'too few').sort((a, b) => b.count - a.count);
    if (few.length > 0) lines.push(`  Too few to judge, ${category}: ${few.map((j) => `${j.name} (${j.count})`).join(', ')}`);
  }
  return lines;
}

/** Whether anything is outside its target, for `--strict`. */
export function anyOutside(judgements: readonly Judgement[], length: GameLength): boolean {
  return length.verdict !== 'inside' || judgements.some((j) => j.verdict === 'strong' || j.verdict === 'weak');
}
