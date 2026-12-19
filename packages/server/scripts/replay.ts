import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PROTOCOL_VERSION, findMatchReport, fingerprint, replayRecord, type GameReport, type MatchInput } from '../src/index.js';

const args = process.argv.slice(2);
const viewAt = args.indexOf('--view');
const viewFile = viewAt >= 0 ? args.splice(viewAt, 2)[1] : undefined;
if (args.length !== 1 || (viewAt >= 0 && viewFile === undefined)) {
  console.error('Usage: pnpm replay <report.json> [--view <file>]');
  process.exit(2);
}
const where = (path: string) => resolve(process.env.INIT_CWD ?? process.cwd(), path);

const report = readReport(where(args[0]!));
const record = report.match!;
const usable = (() => {
  try {
    replayRecord(record, 0);
    return true;
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    return false;
  }
})();
if (!usable) process.exit(2);
const version = (JSON.parse(readFileSync(new URL('../../../package.json', import.meta.url), 'utf8')) as { version: string }).version;

console.log(`Report from ${report.source}: version ${report.version}, protocol ${report.protocol}${report.lobby === null ? '' : `, lobby ${report.lobby}`}`);
if (report.version !== version || report.protocol !== PROTOCOL_VERSION) {
  console.log(`  This checkout is version ${version}, protocol ${PROTOCOL_VERSION}: check out the report's version if the replay goes differently.`);
}
const people = record.people.flatMap((person, seat) => (person ? [seat] : []));
console.log(`Game: seed ${record.seed}, ${record.people.length} seats, people in ${people.length === 0 ? 'none' : people.join(', ')}, ${record.inputs.length} inputs${record.firstGame === true ? ', a first game' : ''}${record.complete ? '' : ' (the record was full, so it stops early)'}`);
if (report.at !== null) console.log(`Reported at ${report.at.stage}-${report.at.round}, ${report.at.step}`);
if (people.length === 1 && people[0] === 0) console.log(`Its start in the browser, on a server that takes chosen seeds (pnpm dev): play.html#${record.firstGame === true ? 'first' : 'bots'}&seed=${record.seed}`);
const failing = report.error?.input ?? null;
if (report.error !== null) {
  console.log(`Threw ${report.error.name}: ${report.error.message}`);
  console.log(failing === null ? '  It came from outside the match.' : `  It was thrown handling input ${failing}: ${describe(record.inputs[failing])}`);
}

const before = replayRecord(record, failing ?? record.inputs.length);
const { state } = before.match.game;
const seat = report.seat ?? people[0] ?? 0;
const seen = viewFile === undefined ? null : before.match.view(seat);
console.log(`\nPlayed ${before.played} inputs: ${state.stage}-${state.round}, ${before.match.stepKind}`);
if (before.error !== null) {
  console.log(`Input ${before.played - 1} threw before the reported point: ${before.error.name}: ${before.error.message}`);
  if (before.error.stack !== null) console.log(before.error.stack);
  finish(1);
}

if (failing === null) {
  const same = fingerprint(state) === report.fingerprint;
  console.log(same ? 'The game is as the report has it (same fingerprint).' : `The game is not as the report has it: fingerprint ${fingerprint(state)}, reported ${report.fingerprint}.`);
  finish(same ? 0 : 1);
}

console.log(`Rerunning input ${failing}: ${describe(record.inputs[failing])}`);
try {
  before.match.replay(record.inputs[failing]!);
  console.log('It went through: the error did not happen again.');
  finish(1);
} catch (error) {
  const thrown = error instanceof Error ? error : new Error(String(error));
  const same = thrown.message === report.error!.message;
  console.log(same ? 'It threw the same error again:' : 'It threw a different error:');
  console.log(thrown.stack ?? `${thrown.name}: ${thrown.message}`);
  finish(same ? 0 : 1);
}

function finish(code: number): never {
  if (viewFile !== undefined) {
    writeFileSync(where(viewFile), JSON.stringify(seen, null, 2));
    console.log(`Wrote seat ${seat}'s view to ${viewFile}.`);
  }
  process.exit(code);
}

function describe(input: MatchInput | undefined): string {
  if (input === undefined) return '(missing)';
  const { kind, at, ...rest } = input;
  return `${kind} at ${(at / 1000).toFixed(1)} s ${JSON.stringify(rest)}`;
}

function readReport(path: string): GameReport {
  let text: string;
  try {
    text = readFileSync(path, 'utf8');
  } catch (error) {
    console.error(`Can't read ${path}: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(2);
  }
  let found: GameReport | null = null;
  try {
    found = findMatchReport(JSON.parse(text));
  } catch {
    const lines = text.split('\n').filter((line) => line.trim() !== '');
    let count = 0;
    for (const line of lines) {
      try {
        const report = findMatchReport(JSON.parse(line));
        if (report !== null) {
          found = report;
          count++;
        }
      } catch {}
    }
    if (count > 1) console.log(`${count} lines hold a game report; playing the last.`);
  }
  if (found === null) {
    console.error(`${path} holds no game report with a match record. A page's report on an online game has one only as the server logged it.`);
    process.exit(2);
  }
  return found;
}
