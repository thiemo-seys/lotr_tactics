/* global console, process */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const CAP = 500;

export const ROOTS = ['packages/*/src', 'packages/*/scripts', 'scripts'];

export const EXTENSIONS = ['.ts', '.mts', '.js', '.mjs', '.css'];

const SKIPPED = new Set(['node_modules', 'dist', 'coverage']);

const ROOT = path.resolve(import.meta.dirname, '..');
const BUDGET_FILE = path.join(import.meta.dirname, 'size-budget.json');
const COMMAND = 'pnpm size --update';

export function countLines(text) {
  if (text.length === 0) return 0;
  let lines = 0;
  for (let i = text.indexOf('\n'); i !== -1; i = text.indexOf('\n', i + 1)) lines++;
  return text.endsWith('\n') ? lines : lines + 1;
}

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

export function lowerBudget(counts, budget, cap = CAP) {
  const lowered = {};
  for (const file of Object.keys(budget).sort()) {
    const lines = counts[file];
    if (lines === undefined || lines <= cap) continue;
    lowered[file] = Math.min(budget[file], lines);
  }
  return lowered;
}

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
