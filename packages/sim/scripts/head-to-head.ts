// Plays bots tuned by `BOT` against a variant of them in alternating seats, and prints how each
// placed (docs/game-spec.md section 11). Each seed is played twice, with the seats swapped, so
// neither side gains from its seats.
//
//   pnpm head-to-head [variant] [games] [first seed]
//
// The variants turn off parts of how bots play, so a change can be measured against the bots
// without it. `old` turns off everything slice A1 of docs/roster-plan.md added beyond placement
// and items by template, which plays as the bots did before it.

import { playBotGame } from '../src/bots/autopilot.js';
import { Bot } from '../src/bots/bot.js';
import { BOT, type BotTuning } from '../src/data/bots.js';

const VARIANTS: Readonly<Record<string, BotTuning>> = {
  old: { ...BOT, guardPrey: false, captainLead: 0, dwarfEarly: [0], dwarfPerHeat: 0 },
  'no-guard': { ...BOT, guardPrey: false },
  'no-captains': { ...BOT, captainLead: 0 },
  'no-dwarf': { ...BOT, dwarfEarly: [0], dwarfPerHeat: 0 },
};

const name = process.argv[2] ?? 'old';
const games = Number(process.argv[3] ?? 100);
const firstSeed = Number(process.argv[4] ?? 1);
const variant = VARIANTS[name];
if (variant === undefined) throw new Error(`Unknown variant ${name}; one of ${Object.keys(VARIANTS).join(', ')}`);

const sides = { current: [] as number[], [name]: [] as number[] };
for (let seed = firstSeed; seed < firstSeed + games; seed++) {
  for (const parity of [0, 1]) {
    const isCurrent = (seat: number) => seat % 2 === parity;
    const { game } = playBotGame(seed, 8, undefined, (seat, s) => new Bot(seat, s, isCurrent(seat) ? BOT : variant));
    for (const p of game.state.players) sides[isCurrent(p.seat) ? 'current' : name]!.push(p.placement!);
  }
}

console.log(`${games} seeds from ${firstSeed}, each played with the seats both ways: BOT against "${name}"`);
console.log('  average  ±2 SE  top 4    win  count  bots');
for (const [label, placements] of Object.entries(sides)) {
  const n = placements.length;
  const mean = placements.reduce((a, b) => a + b, 0) / n;
  const variance = placements.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1);
  const pct = (k: number) => `${Math.round((100 * k) / n)}%`.padStart(5);
  const cells = [
    mean.toFixed(2).padStart(7),
    (2 * Math.sqrt(variance / n)).toFixed(2).padStart(5),
    pct(placements.filter((p) => p <= 4).length),
    pct(placements.filter((p) => p === 1).length),
    String(n).padStart(5),
    label,
  ];
  console.log(`  ${cells.join('  ')}`);
}
