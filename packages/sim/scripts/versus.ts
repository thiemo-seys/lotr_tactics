// Plays 8-bot games with two sets of bot numbers in alternating seats and prints how each set
// places (docs/game-spec.md section 11, Head to head).
//
//   pnpm --filter @lotr-tactics/sim versus [games] [first seed] [changes]
//
// Side A plays by `BOT` (data/bots.ts); side B by `BOT` with `changes`, a JSON object of top-level
// fields, such as '{"tongsMinItems":4}'. A plays the even seats in even seeds and the odd seats in
// odd seeds, so each side sits in every seat equally often over an even number of games.

import { playBotGame } from '../src/bots/autopilot.js';
import { BOT, type BotTuning } from '../src/data/bots.js';

const games = Number(process.argv[2] ?? 100);
const firstSeed = Number(process.argv[3] ?? 1);
const changes = JSON.parse(process.argv[4] ?? '{}') as Record<string, unknown>;
for (const key of Object.keys(changes)) if (!(key in BOT)) throw new Error(`BOT has no field ${key}.`);
const sides = { A: BOT, B: { ...BOT, ...changes } as BotTuning };

const totals = { A: { sum: 0, count: 0, top4: 0, wins: 0 }, B: { sum: 0, count: 0, top4: 0, wins: 0 } };
const sideOf = (seed: number, seat: number): 'A' | 'B' => ((seed + seat) % 2 === 0 ? 'A' : 'B');

for (let seed = firstSeed; seed < firstSeed + games; seed++) {
  const { game } = playBotGame(seed, 8, undefined, (seat) => sides[sideOf(seed, seat)]);
  for (const player of game.state.players) {
    const t = totals[sideOf(seed, player.seat)];
    t.sum += player.placement!;
    t.count++;
    if (player.placement! <= 4) t.top4++;
    if (player.placement === 1) t.wins++;
  }
}

console.log(`${games} games from seed ${firstSeed}; B changes ${JSON.stringify(changes)}`);
console.log('  side  average  top 4    win  count');
for (const [side, t] of Object.entries(totals)) {
  const pct = (n: number) => `${Math.round((100 * n) / t.count)}%`.padStart(5);
  console.log(`  ${side.padEnd(4)}  ${(t.sum / t.count).toFixed(2).padStart(7)}  ${pct(t.top4)}  ${pct(t.wins)}  ${String(t.count).padStart(5)}`);
}
