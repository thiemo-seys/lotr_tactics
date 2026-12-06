// Checks that each commit in a range that changes a golden hash says so in a Golden trailer
// (golden-trailer.ts, docs/sim-spec.md section 15, Determinism). CI runs it over a pull request's
// commits, which land on main as they are. Plain Node, which strips the types, and git; no packages.
//
//   pnpm --filter @lotr-tactics/sim golden-trailers [base] [head]
//
// base defaults to origin/main and head to HEAD; it checks the commits in base..head, merges apart.

import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import {
  TRAILER,
  compareSnapshots,
  describeChange,
  extractSnapshots,
  goldenTrailer,
  isGoldenFile,
  suggestTrailer,
  trailerProblems,
  type GoldenChange,
  type Snapshot,
} from './golden-trailer.ts';

const base = process.argv[2] ?? 'origin/main';
const head = process.argv[3] ?? 'HEAD';
const NO_BLOB = /^0+$/;

function git(...args: string[]): string {
  return execFileSync('git', args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
}

/** The golden hashes a commit changes, from the golden files it touches, before and after it. */
function goldenChanges(commit: string): GoldenChange[] {
  // Raw, NUL-separated: ":oldmode newmode oldblob newblob status", then the path.
  const fields = git('diff-tree', '-r', '-z', '--root', '--no-renames', '--no-commit-id', commit).split('\0');
  const before: Snapshot[] = [];
  const after: Snapshot[] = [];
  for (let i = 0; i + 1 < fields.length; i += 2) {
    const [, , oldBlob, newBlob] = fields[i]!.split(' ');
    const path = fields[i + 1]!;
    if (!isGoldenFile(path)) continue;
    if (!NO_BLOB.test(oldBlob!)) before.push(...extractSnapshots(path, git('cat-file', 'blob', oldBlob!)));
    if (!NO_BLOB.test(newBlob!)) after.push(...extractSnapshots(path, git('cat-file', 'blob', newBlob!)));
  }
  return compareSnapshots(before, after);
}

let commits: string[];
try {
  commits = git('rev-list', '--reverse', '--no-merges', `${base}..${head}`, '--').split('\n').filter((c) => c !== '');
} catch {
  console.log(`Can't list the commits in ${base}..${head}: both must be in the clone, with the history between them.`);
  process.exit(2);
}
const summary: string[] = [];
let failures = 0;

for (const commit of commits) {
  const changes = goldenChanges(commit);
  if (changes.length === 0) continue;
  const message = git('log', '-1', '--format=%B', commit);
  const subject = `${commit.slice(0, 7)} ${message.split('\n')[0]}`;
  const problems = trailerProblems(message, changes);
  console.log(`\n${subject}`);
  for (const change of changes) console.log(`  ${describeChange(change)}`);
  summary.push(`### ${subject}`, '', ...changes.map((c) => `- ${describeChange(c)}`), '');
  if (problems.length === 0) {
    const trailer = `${TRAILER}: ${goldenTrailer(message)}`;
    console.log(`  ${trailer}`);
    summary.push(`> ${trailer}`, '');
    continue;
  }
  failures++;
  const why = `Commit ${subject} changes golden hashes, but ${problems.join('; ')}.`;
  console.log(process.env.GITHUB_ACTIONS === 'true' ? `::error title=Golden trailer::${why}` : `  ${why}`);
  console.log(
    [
      `  Add a ${TRAILER} trailer to the trailers at the end of its message, in their paragraph, naming each changed`,
      '  key and saying why the hashes change, such as:',
      '',
      `    ${suggestTrailer(changes)}`,
      '',
      '  then reword the commit (git commit --amend, or reword in git rebase -i).',
    ].join('\n'),
  );
  summary.push(`**Fails:** ${problems.join('; ')}.`, '');
}

if (summary.length === 0) console.log(`No commit in ${base}..${head} changes a golden hash.`);
else if (process.env.GITHUB_STEP_SUMMARY !== undefined) appendFileSync(process.env.GITHUB_STEP_SUMMARY, ['## Golden hashes', '', ...summary].join('\n'));
if (failures > 0) {
  console.log(`\n${failures} commit${failures === 1 ? '' : 's'} change${failures === 1 ? 's' : ''} golden hashes without a ${TRAILER} trailer naming them.`);
  process.exit(1);
}
