import { playBotGame } from '../src/bots/autopilot.js';
import { alternating, firstGame, firstGameVerdict, sideTable, tallyPlaces } from './head-to-head.js';
import { Tally } from './targets.js';

const PLAYERS = 8;
const isFirstGame = process.argv.includes('--first-game');
const args = process.argv.slice(2).filter((arg) => arg !== '--first-game');
const games = Number(args[0] ?? 100);
const firstSeed = Number(args[1] ?? 1);
const matchup = isFirstGame ? firstGame(PLAYERS) : alternating(JSON.parse(args[2] ?? '{}') as Record<string, unknown>);

const totals = { A: new Tally(), B: new Tally() };
const started = performance.now();
for (let seed = firstSeed; seed < firstSeed + games; seed++) {
  const { game } = playBotGame(seed, PLAYERS, undefined, (seat) => matchup.tuning[matchup.sideOf(seed, seat)]);
  tallyPlaces(matchup, seed, game.state.players.map((p) => ({ seat: p.seat, placement: p.placement! })), totals);
}
const seconds = (performance.now() - started) / 1000;

console.log(`${games} games from seed ${firstSeed}; ${matchup.title}`);
for (const line of sideTable(totals)) console.log(line);
if (isFirstGame) for (const line of firstGameVerdict(totals.A)) console.log(line);
console.log(`${seconds.toFixed(1)} s, ${((1000 * seconds) / games).toFixed(0)} ms a game`);
