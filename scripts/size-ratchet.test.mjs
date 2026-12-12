import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { WORDS, checkSizes, countLines, countWords, docCounts, lowerBudget, sourceCounts } from './size-ratchet.mjs';

const CAP = 500;
const kinds = (problems) => problems.map(({ path: file, kind }) => [file, kind]);

describe('countLines', () => {
  it('counts lines as an editor numbers them', () => {
    assert.equal(countLines(''), 0);
    assert.equal(countLines('a'), 1);
    assert.equal(countLines('a\n'), 1);
    assert.equal(countLines('a\nb'), 2);
    assert.equal(countLines('a\n\n'), 2);
    assert.equal(countLines('a\r\nb\r\n'), 2);
  });
});

describe('checkSizes', () => {
  it('passes files within the cap and budgeted files at their budget', () => {
    assert.deepEqual(checkSizes({ 'small.ts': 500, 'big.ts': 900 }, { 'big.ts': 900 }, CAP), []);
  });

  it('fails a file over the cap that the budget doesn’t list', () => {
    const problems = checkSizes({ 'new.ts': 501 }, {}, CAP);
    assert.deepEqual(kinds(problems), [['new.ts', 'overCap']]);
    assert.match(problems[0].message, /new\.ts has 501 lines, over the cap of 500\. Split it/);
  });

  it('fails a budgeted file that grew past its budget', () => {
    const problems = checkSizes({ 'big.ts': 901 }, { 'big.ts': 900 }, CAP);
    assert.deepEqual(kinds(problems), [['big.ts', 'grew']]);
    assert.match(problems[0].message, /over its budget of 900: it grew by 1\. It may only shrink/);
  });

  it('fails a budgeted file that shrank, until its budget is lowered', () => {
    const problems = checkSizes({ 'big.ts': 899 }, { 'big.ts': 900 }, CAP);
    assert.deepEqual(kinds(problems), [['big.ts', 'shrank']]);
    assert.match(problems[0].message, /run `pnpm size --update` to lower its budget to 899/);
  });

  it('fails a budgeted file that is now within the cap, until it leaves the budget', () => {
    assert.deepEqual(kinds(checkSizes({ 'big.ts': 500 }, { 'big.ts': 900 }, CAP)), [['big.ts', 'withinCap']]);
    assert.deepEqual(kinds(checkSizes({ 'big.ts': 400 }, { 'big.ts': 400 }, CAP)), [['big.ts', 'withinCap']]);
  });

  it('fails a budgeted file that is gone', () => {
    assert.deepEqual(kinds(checkSizes({}, { 'gone.ts': 900 }, CAP)), [['gone.ts', 'missing']]);
  });

  it('lists every problem, in path order', () => {
    const counts = { 'd.ts': 700, 'c.ts': 950, 'a.ts': 600 };
    const budget = { 'c.ts': 900, 'b.ts': 800, 'd.ts': 800 };
    assert.deepEqual(kinds(checkSizes(counts, budget, CAP)), [
      ['a.ts', 'overCap'],
      ['b.ts', 'missing'],
      ['c.ts', 'grew'],
      ['d.ts', 'shrank'],
    ]);
  });
});

describe('lowerBudget', () => {
  it('lowers budgets to the files’ counts', () => {
    assert.deepEqual(lowerBudget({ 'big.ts': 850 }, { 'big.ts': 900 }, CAP), { 'big.ts': 850 });
  });

  it('never raises a budget, so a file that grew still fails', () => {
    const counts = { 'big.ts': 950 };
    const lowered = lowerBudget(counts, { 'big.ts': 900 }, CAP);
    assert.deepEqual(lowered, { 'big.ts': 900 });
    assert.deepEqual(kinds(checkSizes(counts, lowered, CAP)), [['big.ts', 'grew']]);
  });

  it('never adds a file, so a new file over the cap still fails', () => {
    const counts = { 'new.ts': 600 };
    const lowered = lowerBudget(counts, {}, CAP);
    assert.deepEqual(lowered, {});
    assert.deepEqual(kinds(checkSizes(counts, lowered, CAP)), [['new.ts', 'overCap']]);
  });

  it('drops files that are gone or within the cap', () => {
    assert.deepEqual(lowerBudget({ 'small.ts': 500 }, { 'small.ts': 900, 'gone.ts': 900 }, CAP), {});
  });

  it('leaves a budget that passes the check', () => {
    const counts = { 'a.ts': 520, 'b.ts': 100, 'c.ts': 700 };
    const lowered = lowerBudget(counts, { 'c.ts': 800, 'b.ts': 800, 'a.ts': 520 }, CAP);
    assert.deepEqual(Object.keys(lowered), ['a.ts', 'c.ts']);
    assert.deepEqual(checkSizes(counts, lowered, CAP), []);
  });
});

describe('sourceCounts', () => {
  it('counts the source files under the roots, and nothing else', () => {
    const base = fs.mkdtempSync(path.join(os.tmpdir(), 'size-ratchet-'));
    const write = (file, text) => {
      fs.mkdirSync(path.dirname(path.join(base, file)), { recursive: true });
      fs.writeFileSync(path.join(base, file), text);
    };
    try {
      write('packages/sim/src/combat/combat.ts', 'a\nb\n');
      write('packages/client/src/style.css', 'a\n');
      write('packages/sim/scripts/balance.ts', 'a\nb\nc\n');
      write('scripts/tool.mjs', 'a');
      write('packages/client/src/livery.json', '{}\n');
      write('packages/sim/test/combat.test.ts', 'a\n');
      write('packages/client/art/units/gimli.py', 'a\n');
      write('packages/client/art/items/items.mjs', 'a\n');
      write('packages/sim/src/node_modules/x/index.ts', 'a\n');
      write('packages/client/dist/assets/index.js', 'a\n');
      assert.deepEqual(sourceCounts(base, ['packages/*/src', 'packages/*/scripts', 'scripts']), {
        'packages/client/src/style.css': 1,
        'packages/sim/scripts/balance.ts': 3,
        'packages/sim/src/combat/combat.ts': 2,
        'scripts/tool.mjs': 1,
      });
    } finally {
      fs.rmSync(base, { recursive: true, force: true });
    }
  });
});

describe('countWords', () => {
  it('counts words as wc -w does, split on any whitespace', () => {
    assert.equal(countWords(''), 0);
    assert.equal(countWords('  \n'), 0);
    assert.equal(countWords('one'), 1);
    assert.equal(countWords('two words\n'), 2);
    assert.equal(countWords('| a | `b`, c.\n\n- d'), 7);
  });
});

describe('checkSizes for docs, in words', () => {
  it('fails a doc over the cap that the budget doesn’t list, telling it to say less', () => {
    const problems = checkSizes({ 'docs/new.md': 3001 }, {}, 3000, WORDS);
    assert.deepEqual(kinds(problems), [['docs/new.md', 'overCap']]);
    assert.match(problems[0].message, /docs\/new\.md has 3001 words, over the cap of 3000\. Say it in fewer words/);
  });

  it('fails a doc that grew past its budget, saying a rule may raise it by hand', () => {
    const problems = checkSizes({ 'docs/spec.md': 9010 }, { 'docs/spec.md': 9000 }, 3000, WORDS);
    assert.deepEqual(kinds(problems), [['docs/spec.md', 'grew']]);
    assert.match(problems[0].message, /it grew by 10\. Take out as many words as you add/);
    assert.match(problems[0].message, /raise its budget in scripts\/doc-budget\.json by hand in the same change/);
  });

  it('passes a doc whose budget was raised to its count', () => {
    assert.deepEqual(checkSizes({ 'docs/spec.md': 9010 }, { 'docs/spec.md': 9010 }, 3000, WORDS), []);
  });
});

describe('docCounts', () => {
  it('counts the words of the Markdown files under the roots and the root docs, and nothing else', () => {
    const base = fs.mkdtempSync(path.join(os.tmpdir(), 'doc-budget-'));
    const write = (file, text) => {
      fs.mkdirSync(path.dirname(path.join(base, file)), { recursive: true });
      fs.writeFileSync(path.join(base, file), text);
    };
    try {
      write('docs/design.md', 'one two three\n');
      write('docs/reports/study.md', 'one two\n');
      write('packages/client/art/README.md', 'one\n');
      write('packages/client/art/style-study/results/README.md', 'one two\n');
      write('.claude/agents/playtester.md', 'one two three four\n');
      write('CLAUDE.md', 'one two\n');
      write('CHANGELOG.md', 'one two three\n');
      write('docs/table.json', '{}\n');
      write('packages/client/art/node_modules/x/README.md', 'one\n');
      assert.deepEqual(docCounts(base, ['docs', 'packages/client/art', '.claude/agents'], ['CLAUDE.md', 'README.md']), {
        '.claude/agents/playtester.md': 4,
        'CLAUDE.md': 2,
        'docs/design.md': 3,
        'docs/reports/study.md': 2,
        'packages/client/art/README.md': 1,
        'packages/client/art/style-study/results/README.md': 2,
      });
    } finally {
      fs.rmSync(base, { recursive: true, force: true });
    }
  });
});
