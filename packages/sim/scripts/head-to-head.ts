import { BALANCE, type FirstGameTarget } from '../src/data/balance.js';
import { BOT, FIRST_GAME_BOT_TUNING, type BotTuning } from '../src/data/bots.js';
import { statValue, Tally } from './targets.js';

export type Side = 'A' | 'B';

export interface Matchup {
  readonly title: string;
  readonly sides: readonly Side[];
  readonly sideOf: (seed: number, seat: number) => Side;
  readonly tuning: Readonly<Record<Side, BotTuning>>;
}

export function withChanges(changes: Readonly<Record<string, unknown>>): BotTuning {
  for (const key of Object.keys(changes)) if (!(key in BOT)) throw new Error(`BOT has no field ${key}.`);
  return { ...BOT, ...changes } as BotTuning;
}

export function alternating(changes: Readonly<Record<string, unknown>>): Matchup {
  return {
    title: `B changes ${JSON.stringify(changes)}`,
    sides: ['A', 'B'],
    sideOf: (seed, seat) => ((seed + seat) % 2 === 0 ? 'A' : 'B'),
    tuning: { A: BOT, B: withChanges(changes) },
  };
}

export function loneSeat(seed: number, players: number): number {
  return seed % players;
}

export function firstGame(players: number): Matchup {
  return {
    title: `A plays by BOT alone, B by FIRST_GAME_BOTS in the other ${players - 1} seats`,
    sides: ['A', 'B'],
    sideOf: (seed, seat) => (seat === loneSeat(seed, players) ? 'A' : 'B'),
    tuning: { A: BOT, B: FIRST_GAME_BOT_TUNING },
  };
}

export function tallyPlaces(matchup: Matchup, seed: number, places: readonly { seat: number; placement: number }[], totals: Record<Side, Tally>): void {
  for (const { seat, placement } of places) totals[matchup.sideOf(seed, seat)].add(placement);
}

export function sideTable(totals: Readonly<Record<Side, Tally>>): string[] {
  const lines = ['  side  average  top 4    win  count'];
  for (const [side, t] of Object.entries(totals)) {
    const pct = (n: number) => `${Math.round((100 * n) / t.count)}%`.padStart(5);
    lines.push(`  ${side.padEnd(4)}  ${statValue(t, 'averagePlace').toFixed(2).padStart(7)}  ${pct(t.top4)}  ${pct(t.wins)}  ${String(t.count).padStart(5)}`);
  }
  return lines;
}

export function firstGameVerdict(lone: Tally, target: FirstGameTarget = BALANCE.firstGame): string[] {
  const place = statValue(lone, 'averagePlace');
  const top4 = statValue(lone, 'top4Pct');
  const { min, max } = target.averagePlace;
  const placeVerdict = place < min ? 'outside, the first-game bots are too gentle' : place > max ? 'outside, the first-game bots are too strong' : 'inside';
  const top4Verdict = top4 < target.minTop4Pct ? 'outside, the first-game bots are too strong' : 'inside';
  return [
    `Target for A, the lone BOT bot:`,
    `  average place ${place.toFixed(2)}, target ${min} to ${max}: ${placeVerdict}`,
    `  top-4 rate ${top4.toFixed(1)}%, target at least ${target.minTop4Pct}%: ${top4Verdict}`,
    `  win rate ${((100 * lone.wins) / lone.count).toFixed(1)}%`,
  ];
}
