// Plays many 8-bot games and prints statistics for balancing, then what is outside its target
// (docs/game-spec.md section 11, Balance runner and Balance targets).
//
//   pnpm balance [games] [first seed] [--strict] [--json <file>]
//
// --strict exits with 1 if anything is outside its target; --json writes the results to a file.

import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
// The match runner's step timers, for the game length. The sim can't depend on the server, which
// depends on it, so this script reaches for the one file it needs, which imports nothing.
import { TIMERS, fightLeadSeconds } from '../../server/src/config.js';
import { playBotGame } from '../src/bots/autopilot.js';
import { traitLevels } from '../src/combat/traits.js';
import { isCombined, isRingOfPower } from '../src/combat/items.js';
import type { PlacedUnit } from '../src/combat/combat.js';
import { BALANCE } from '../src/data/balance.js';
import { TICKS_PER_SECOND } from '../src/data/rules.js';
import { GIFTS, type GiftId } from '../src/data/gifts.js';
import { ITEMS, type ItemId } from '../src/data/items.js';
import { TRAITS, type TraitId } from '../src/data/traits.js';
import { UNITS, type UnitId } from '../src/data/units.js';
import { anyOutside, gameSeconds, judge, judgeGameLength, outsideTargets, Tally, timedRounds, type Category, type Row } from './targets.js';

const args = process.argv.slice(2);
const strict = args.includes('--strict');
const jsonAt = args.indexOf('--json');
const jsonFile = jsonAt >= 0 ? args[jsonAt + 1] : undefined;
if (jsonAt >= 0 && (jsonFile === undefined || jsonFile.startsWith('--'))) throw new Error('--json needs a file.');
const positional = args.filter((arg, i) => !arg.startsWith('--') && !(jsonAt >= 0 && i === jsonAt + 1));
const games = Number(positional[0] ?? 100);
const firstSeed = Number(positional[1] ?? 1);

/** Running totals of placements for each name, with the group the targets compare it within. */
class Placements {
  private readonly totals = new Map<string, { group: string | null; tally: Tally }>();

  constructor(private readonly category: Category) {}

  add(label: string, group: string | null, placement: number): void {
    const t = this.totals.get(label) ?? { group, tally: new Tally() };
    t.tally.add(placement);
    this.totals.set(label, t);
  }

  rows(): Row[] {
    return [...this.totals].map(([name, { group, tally }]) => ({ category: this.category, name, group, tally }));
  }

  print(title: string, minCount = 1): void {
    console.log(`\n${title}`);
    console.log('  average  top 4    win  count  name');
    const rows = [...this.totals].map(([label, { tally }]) => [label, tally] as const).filter(([, t]) => t.count >= minCount);
    rows.sort(([, a], [, b]) => a.sum / a.count - b.sum / b.count);
    for (const [label, t] of rows) {
      const pct = (n: number) => `${Math.round((100 * n) / t.count)}%`.padStart(5);
      console.log(`  ${(t.sum / t.count).toFixed(2).padStart(7)}  ${pct(t.top4)}  ${pct(t.wins)}  ${String(t.count).padStart(5)}  ${label}`);
    }
  }
}

const units = new Placements('units');
const traits = new Placements('traits');
const items = new Placements('items');
const rings = new Placements('rings');
const gifts = new Placements('gifts');
// Not judged: the focus traits are the bots' choice.
const focus = new Placements('traits');
/** Each game's length in seconds with every step running its full time. */
const lengths: number[] = [];
const endStages = new Map<number, number>();
const pve = new Map<string, { won: number; fought: number }>();
/** Per stage: the games that reach it, totals over living players after planning in its first round, and eliminations. */
const stages = new Map<number, { round: string; games: number; alive: number; hp: number; level: number; gold: number; out: number }>();
let rounds = 0;
let millis = 0;

for (let seed = firstSeed; seed < firstSeed + games; seed++) {
  const seen = new Set<number>();
  const start = performance.now();
  const { game, bots, reports } = playBotGame(seed, 8, (state) => {
    if (seen.has(state.stage)) return;
    seen.add(state.stage);
    const s = stages.get(state.stage) ?? { round: `${state.stage}-${state.round}`, games: 0, alive: 0, hp: 0, level: 0, gold: 0, out: 0 };
    s.games++;
    for (const p of state.players) {
      if (p.placement !== null) continue;
      s.alive++;
      s.hp += p.hp;
      s.level += p.level;
      s.gold += p.gold;
    }
    stages.set(state.stage, s);
  });
  millis += performance.now() - start;
  rounds += reports.length;
  lengths.push(gameSeconds(timedRounds(reports, game.state.players.length, (f) => fightLeadSeconds(f.result.events) * TICKS_PER_SECOND), TIMERS));
  const last = reports[reports.length - 1]!;
  endStages.set(last.stage, (endStages.get(last.stage) ?? 0) + 1);
  for (const report of reports) stages.get(report.stage)!.out += report.eliminated.length;

  // Each player's board in their last fight, which is the one they finished with.
  // And the Gifts they had then, since an eliminated player's Gifts are gone.
  const giftsOf = new Map<number, readonly GiftId[]>();
  const boards = new Map<number, readonly PlacedUnit[]>();
  for (const report of reports) {
    for (const fight of report.fights) {
      boards.set(fight.home, fight.input.teams.A);
      giftsOf.set(fight.home, fight.input.gifts?.A ?? []);
      if (fight.kind === 'pvp') {
        boards.set(fight.away!, fight.input.teams.B);
        giftsOf.set(fight.away!, fight.input.gifts?.B ?? []);
      }
      if (fight.kind === 'pve') {
        const key = report.stage >= 6 ? '6-7 on' : `${report.stage}-${report.round}`;
        const p = pve.get(key) ?? { won: 0, fought: 0 };
        p.fought++;
        if (fight.result.outcome === 'A') p.won++;
        pve.set(key, p);
      }
    }
  }
  for (const player of game.state.players) {
    const placement = player.placement!;
    const board = boards.get(player.seat) ?? [];
    const ids = board.map((u) => u.unitId as UnitId);
    for (const id of new Set(ids)) units.add(UNITS[id].name, `${UNITS[id].cost}-cost`, placement);
    for (const id of new Set<ItemId>(board.flatMap((u) => u.items))) {
      if (isRingOfPower(id)) rings.add(ITEMS[id].name, 'Rings of Power', placement);
      else items.add(ITEMS[id].name, isCombined(id) ? 'combined' : null, placement);
    }
    for (const id of giftsOf.get(player.seat) ?? []) gifts.add(GIFTS[id].name, GIFTS[id].tier, placement);
    for (const [trait, level] of Object.entries(traitLevels(ids))) {
      const def = TRAITS[trait as TraitId];
      traits.add(`${def.name} ${def.breakpoints[level]}`, `breakpoint ${level + 1}`, placement);
    }
    const names = bots[player.seat]!.focus.map((t) => TRAITS[t].name);
    focus.add(names.sort().join(' + '), null, placement);
  }
}

console.log(`${games} games from seed ${firstSeed}: ${(millis / games).toFixed(0)} ms and ${(rounds / games).toFixed(1)} rounds per game`);
console.log(`Games ending in stage: ${[...endStages].sort(([a], [b]) => a - b).map(([s, n]) => `${s}: ${n}`).join(', ')}`);
console.log(`PvE win rate: ${[...pve].map(([k, p]) => `${k} ${Math.round((100 * p.won) / p.fought)}%`).join(', ')}`);

console.log("\nStages: players alive after planning in the first round and out during the stage, per game; living players' average HP, level and gold");
console.log('  round  games  alive    out     HP  level   gold');
for (const [, s] of [...stages].sort(([a], [b]) => a - b)) {
  const cells = [
    s.round.padStart(5),
    String(s.games).padStart(5),
    (s.alive / s.games).toFixed(2).padStart(5),
    (s.out / s.games).toFixed(2).padStart(5),
    (s.hp / s.alive).toFixed(0).padStart(5),
    (s.level / s.alive).toFixed(2).padStart(5),
    (s.gold / s.alive).toFixed(1).padStart(5),
  ];
  console.log(`  ${cells.join('  ')}`);
}

units.print('Units on final boards, by average placement');
traits.print('Active traits on final boards, by average placement');
items.print('Items on final boards, by average placement');
rings.print('Rings of Power on final boards, by average placement');
gifts.print('Gifts, by average placement');
focus.print('Bot focus traits, by average placement', 3);

const judgements = judge([units, traits, items, rings, gifts].flatMap((p) => p.rows()), BALANCE);
const length = judgeGameLength(lengths, BALANCE);
console.log();
for (const line of outsideTargets(judgements, length, BALANCE)) console.log(line);

if (jsonFile !== undefined) {
  // pnpm runs the script in packages/sim, so a relative path is taken from where pnpm was run.
  const path = resolve(process.env.INIT_CWD ?? process.cwd(), jsonFile);
  const outside = judgements.filter((j) => j.verdict === 'strong' || j.verdict === 'weak');
  const results = { games, firstSeed, msPerGame: millis / games, roundsPerGame: rounds / games, targets: BALANCE, gameLength: length, outside, judgements };
  writeFileSync(path, `${JSON.stringify(results, null, 2)}\n`);
}
if (strict && anyOutside(judgements, length)) process.exitCode = 1;
