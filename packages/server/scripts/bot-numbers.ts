import { fork } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { Match } from '../src/match.js';
import { playStats, playedSeat, type BotNumbers, type PlayedSeat } from '../src/stats/index.js';

const DEFAULT_GAMES = 1000;
const FEWEST_BOARDS = 20;
const SEATS = 8;
const FILE = new URL('../../client/src/stats/bot-numbers.json', import.meta.url);

const [first, count] = process.argv.slice(2).map(Number);
if (process.send === undefined) await write(first ?? DEFAULT_GAMES);
else process.send(seatsOf(first!, count!), () => process.disconnect!());

function seatsOf(firstSeed: number, games: number): PlayedSeat[] {
  const everyone = Array.from({ length: SEATS }, () => false);
  const seats: PlayedSeat[] = [];
  for (let seed = firstSeed; seed < firstSeed + games; seed++) {
    let time = 0;
    const host = { now: () => time, random: () => 0, token: () => '' };
    const match = new Match({ seed, people: everyone, connected: everyone, host, send: () => undefined });
    match.start();
    while (!match.isOver()) {
      time += 1000;
      match.update();
    }
    for (const seat of match.summary().seats) seats.push(playedSeat({ ...seat, person: true })!);
  }
  return seats;
}

async function write(games: number): Promise<void> {
  const parts = Math.min(games, Math.max(1, Math.floor(availableParallelism() / 2)));
  const from = (part: number) => Math.floor((part * games) / parts);
  const seats = (await Promise.all(Array.from({ length: parts }, (_, part) => played(1 + from(part), from(part + 1) - from(part))))).flat();
  const { version } = JSON.parse(readFileSync(new URL('../../../package.json', import.meta.url), 'utf8')) as { version: string };
  const stats = playStats(seats);
  const numbers: BotNumbers = { version, games, stats: { ...stats, boards: stats.boards.filter((board) => board.count >= FEWEST_BOARDS) } };
  writeFileSync(FILE, `${JSON.stringify(numbers, (_, value: unknown) => (typeof value === 'number' ? Math.round(value * 100) / 100 : value), 1)}\n`);
  console.log(`Wrote the numbers of ${games} games between bots to ${fileURLToPath(FILE)}.`);
}

function played(firstSeed: number, games: number): Promise<PlayedSeat[]> {
  return new Promise((done, fail) => {
    const child = fork(fileURLToPath(import.meta.url), [String(firstSeed), String(games)]);
    child.once('message', (seats) => done(seats as PlayedSeat[]));
    child.once('error', fail);
    child.once('exit', (code) => code !== 0 && fail(new Error(`Games from seed ${firstSeed} on ended with code ${code}.`)));
  });
}
