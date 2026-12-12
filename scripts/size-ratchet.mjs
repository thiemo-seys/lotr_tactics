/* global console, process */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const CAP = 500;

export const ROOTS = ['packages/*/src', 'packages/*/scripts', 'scripts'];

export const EXTENSIONS = ['.ts', '.mts', '.js', '.mjs', '.css'];

export const DOC_CAP = 3000;

export const DOC_ROOTS = ['docs', 'packages/client/art', '.claude/agents'];

export const ROOT_DOCS = ['CLAUDE.md', 'README.md'];

const SKIPPED = new Set(['node_modules', 'dist', 'coverage']);

const ROOT = path.resolve(import.meta.dirname, '..');
const BUDGET_FILE = path.join(import.meta.dirname, 'size-budget.json');
const DOC_BUDGET_FILE = path.join(import.meta.dirname, 'doc-budget.json');
const COMMAND = 'pnpm size --update';

export function countLines(text) {
  if (text.length === 0) return 0;
  let lines = 0;
  for (let i = text.indexOf('\n'); i !== -1; i = text.indexOf('\n', i + 1)) lines++;
  return text.endsWith('\n') ? lines : lines + 1;
}

export const LINES = {
  noun: 'lines',
  split: 'Split it: move a part that stands on its own into a module of its own. New files aren\'t added to the budget.',
  gone: 'the files that took its code keep to the cap',
  grew: 'It may only shrink. Put the new code in a module of its own, or take as many lines out of it as you add.',
};

export const WORDS = {
  noun: 'words',
  split: 'Say it in fewer words, or move a part that stands on its own into a doc of its own. New docs aren\'t added to the budget.',
  gone: 'the docs that took its text keep to the cap',
  grew: 'Take out as many words as you add: text that restates the code, a check or another doc, history, or work that is finished. If a rule or a generated table needs the words, raise its budget in scripts/doc-budget.json by hand in the same change, and say why in the commit message.',
};

export function countWords(text) {
  return text.split(/\s+/).filter((word) => word.length > 0).length;
}

export function checkSizes(counts, budget, cap = CAP, unit = LINES) {
  const { noun } = unit;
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
          message: `${file} has ${lines} ${noun}, over the cap of ${cap}. ${unit.split}`,
        });
      }
    } else if (lines === undefined) {
      problems.push({
        path: file,
        kind: 'missing',
        message: `${file} is in the budget but is gone. Run \`${COMMAND}\` to drop it, and budget nothing in its place: ${unit.gone}.`,
      });
    } else if (lines > allowed) {
      problems.push({
        path: file,
        kind: 'grew',
        message: `${file} has ${lines} ${noun}, over its budget of ${allowed}: it grew by ${lines - allowed}. ${unit.grew}`,
      });
    } else if (lines <= cap) {
      problems.push({
        path: file,
        kind: 'withinCap',
        message: `${file} has ${lines} ${noun}, within the cap of ${cap}, so it needs no budget. Run \`${COMMAND}\` to drop it from the budget.`,
      });
    } else if (lines < allowed) {
      problems.push({
        path: file,
        kind: 'shrank',
        message: `${file} has ${lines} ${noun}, under its budget of ${allowed}. Lock in the gain: run \`${COMMAND}\` to lower its budget to ${lines}, in the same change.`,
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

export function docCounts(base = ROOT, roots = DOC_ROOTS, rootDocs = ROOT_DOCS) {
  const counts = {};
  const count = (full) => {
    counts[path.relative(base, full).split(path.sep).join('/')] = countWords(fs.readFileSync(full, 'utf8'));
  };
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (SKIPPED.has(entry.name)) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (path.extname(entry.name) === '.md') count(full);
    }
  };
  for (const root of roots) for (const dir of expandRoot(base, root)) walk(dir);
  for (const file of rootDocs) if (fs.existsSync(path.join(base, file))) count(path.join(base, file));
  return counts;
}

function readBudget(file) {
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
}

function ratchet({ counts, file, cap, unit, update }) {
  let budget = readBudget(file);
  if (update) {
    const lowered = lowerBudget(counts, budget, cap);
    if (JSON.stringify(lowered) !== JSON.stringify(budget)) {
      fs.writeFileSync(file, `${JSON.stringify(lowered, null, 2)}\n`);
      console.log(`Updated ${path.relative(ROOT, file)}: budgets lowered and files within the cap dropped.`);
    }
    budget = lowered;
  }
  return checkSizes(counts, budget, cap, unit);
}

function main(args) {
  const update = args.includes('--update');
  const counts = sourceCounts();
  const docs = docCounts();
  const problems = ratchet({ counts, file: BUDGET_FILE, cap: CAP, unit: LINES, update });
  const docProblems = ratchet({ counts: docs, file: DOC_BUDGET_FILE, cap: DOC_CAP, unit: WORDS, update });
  if (problems.length === 0 && docProblems.length === 0) {
    console.log(
      `Size ratchet: ${Object.keys(counts).length} source files within the cap of ${CAP} lines or their budgets, and ${Object.keys(docs).length} docs within the cap of ${DOC_CAP} words or theirs.`,
    );
    return 0;
  }
  console.error('Size ratchet (scripts/size-ratchet.mjs) failed:');
  for (const { message } of [...problems, ...docProblems]) console.error(`  - ${message}`);
  if (problems.length > 0) console.error('Where new code goes instead: CLAUDE.md, Conventions, and docs/sim-spec.md section 3.');
  if (docProblems.length > 0) console.error('What a doc keeps: CLAUDE.md, Conventions (Docs stay lean).');
  return 1;
}

if (process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
