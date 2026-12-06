/* global console, process */
// The size ratchet: source files may not grow past a cap, and the ones already past it may only
// shrink (CLAUDE.md, Conventions; docs/sim-spec.md section 3, Where new code goes). `pnpm lint`
// runs it, so CI and `pnpm check` do too.
//
//   node scripts/size-ratchet.mjs            check every source file against the cap and the budget
//   node scripts/size-ratchet.mjs --update   lower budgets to the files' current counts, drop the
//                                            files now within the cap, then check
//
// It counts every line, blank lines and comments included, as an editor numbers them. The budget,
// size-budget.json next to this script, lists each file already over the cap with its count. Only
// `--update` writes it, and it never raises a budget or adds a file: a file over its budget or over
// the cap is split instead. Raising one by hand is a decision for the review of that change.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * The most lines a source file may have unless the budget lists it. About the 90th percentile of the
 * source files when the ratchet came in (median 109 lines): every module written as one part of the
 * game fits, and the ones past it are the few that had taken on many parts, plus big tables.
 */
export const CAP = 500;

/**
 * Where the source files are, from the repository's root: each package's `src` and `scripts`, and
 * these scripts. Tests aren't counted: each follows its module and grows with its cases. Nor is
 * `packages/client/art`, which the game never loads: its Python scripts each build one model, arena
 * or piece of music offline, so their length is that thing's detail; its item designs are drawings,
 * one item to a function; and its studies are finished, kept as a record.
 */
export const ROOTS = ['packages/*/src', 'packages/*/scripts', 'scripts'];

/** The kinds of source file counted. */
export const EXTENSIONS = ['.ts', '.mts', '.js', '.mjs', '.css'];

/** Folders never looked into. */
const SKIPPED = new Set(['node_modules', 'dist', 'coverage']);

const ROOT = path.resolve(import.meta.dirname, '..');
const BUDGET_FILE = path.join(import.meta.dirname, 'size-budget.json');
const COMMAND = 'pnpm size --update';

/** A file's lines as an editor numbers them: a last line without a newline counts, a final newline starts none. */
export function countLines(text) {
  if (text.length === 0) return 0;
  let lines = 0;
  for (let i = text.indexOf('\n'); i !== -1; i = text.indexOf('\n', i + 1)) lines++;
  return text.endsWith('\n') ? lines : lines + 1;
}

/**
 * What breaks the ratchet, by file in path order: `counts` maps each source file's path to its lines
 * and `budget` each budgeted file's path to its budget. Each problem has the file's `path`, its
 * `kind`, and a `message` that says what to do.
 */
export function checkSizes(counts, budget, cap = CAP) {
  const problems = [];
  const paths = [...new Set([...Object.keys(counts), ...Object.keys(budget)])].sort();
  for (const file of paths) {
    const lines = counts[file];
    const allowed = budget[file];
    if (allowed === undefined) {
      if (lines > cap) {
        problems.push({
          path: file,
          kind: 'overCap',
          message: `${file} has ${lines} lines, over the cap of ${cap}. Split it: move a part that stands on its own into a module of its own. New files aren't added to the budget.`,
        });
      }
    } else if (lines === undefined) {
      problems.push({
        path: file,
        kind: 'missing',
        message: `${file} is in the budget but is gone. Run \`${COMMAND}\` to drop it, and budget nothing in its place: the files that took its code keep to the cap.`,
      });
    } else if (lines > allowed) {
      problems.push({
        path: file,
        kind: 'grew',
        message: `${file} has ${lines} lines, over its budget of ${allowed}: it grew by ${lines - allowed}. It may only shrink. Put the new code in a module of its own, or take as many lines out of it as you add.`,
      });
    } else if (lines <= cap) {
      problems.push({
        path: file,
        kind: 'withinCap',
        message: `${file} has ${lines} lines, within the cap of ${cap}, so it needs no budget. Run \`${COMMAND}\` to drop it from the budget.`,
      });
    } else if (lines < allowed) {
      problems.push({
        path: file,
        kind: 'shrank',
        message: `${file} has ${lines} lines, under its budget of ${allowed}. Lock in the gain: run \`${COMMAND}\` to lower its budget to ${lines}, in the same change.`,
      });
    }
  }
  return problems;
}

/**
 * The budget `--update` writes: each budgeted file still over the cap at the lower of its budget and
 * its lines, in path order. Files gone or now within the cap drop out. It never raises a budget and
 * never adds a file, so a file that grew or a new one over the cap still fails the check.
 */
export function lowerBudget(counts, budget, cap = CAP) {
  const lowered = {};
  for (const file of Object.keys(budget).sort()) {
    const lines = counts[file];
    if (lines === undefined || lines <= cap) continue;
    lowered[file] = Math.min(budget[file], lines);
  }
  return lowered;
}

/** The folders a root's pattern names under `base`, where `*` is any one folder. */
function expandRoot(base, root) {
  let dirs = [base];
  for (const part of root.split('/')) {
    dirs = dirs.flatMap((dir) => {
      if (part !== '*') {
        const next = path.join(dir, part);
        return fs.existsSync(next) && fs.statSync(next).isDirectory() ? [next] : [];
      }
      return fs
        .readdirSync(dir, { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && !SKIPPED.has(entry.name))
        .map((entry) => path.join(dir, entry.name));
    });
  }
  return dirs;
}

/** Every source file under the roots, by path relative to `base` with `/` between folders, with its lines. */
export function sourceCounts(base = ROOT, roots = ROOTS) {
  const counts = {};
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (SKIPPED.has(entry.name)) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (EXTENSIONS.includes(path.extname(entry.name))) {
        counts[path.relative(base, full).split(path.sep).join('/')] = countLines(fs.readFileSync(full, 'utf8'));
      }
    }
  };
  for (const root of roots) for (const dir of expandRoot(base, root)) walk(dir);
  return counts;
}

function readBudget() {
  return fs.existsSync(BUDGET_FILE) ? JSON.parse(fs.readFileSync(BUDGET_FILE, 'utf8')) : {};
}

function main(args) {
  const update = args.includes('--update');
  const counts = sourceCounts();
  let budget = readBudget();
  if (update) {
    const lowered = lowerBudget(counts, budget);
    if (JSON.stringify(lowered) !== JSON.stringify(budget)) {
      fs.writeFileSync(BUDGET_FILE, `${JSON.stringify(lowered, null, 2)}\n`);
      console.log(`Updated ${path.relative(ROOT, BUDGET_FILE)}: budgets lowered and files within the cap dropped.`);
    }
    budget = lowered;
  }
  const problems = checkSizes(counts, budget);
  if (problems.length === 0) {
    const files = Object.keys(counts).length;
    console.log(`Size ratchet: ${files} source files within the cap of ${CAP} lines or their budgets.`);
    return 0;
  }
  console.error('Size ratchet (scripts/size-ratchet.mjs) failed:');
  for (const { message } of problems) console.error(`  - ${message}`);
  console.error('Where new code goes instead: CLAUDE.md, Conventions, and docs/sim-spec.md section 3.');
  return 1;
}

if (process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
