// Tests for the Python comment check (check-python-comments.py), run by `pnpm test` with Node's own test runner.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = path.join(path.dirname(fileURLToPath(import.meta.url)), 'check-python-comments.py');

function check(source) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'py-comments-'));
  const file = path.join(dir, 'example.py');
  fs.writeFileSync(file, source);
  const result = spawnSync('python3', ['-I', script, file], { encoding: 'utf8' });
  fs.rmSync(dir, { recursive: true });
  return result;
}

describe('check-python-comments', () => {
  it('passes code without comments, a # in a string and a docstring included', () => {
    const result = check('"""A docstring."""\nCOLOUR = "#aa3322"\nx = f"{1}#"\n');
    assert.equal(result.status, 0, result.stdout + result.stderr);
  });

  it('fails a comment on a line of its own', () => {
    const result = check('x = 1\n# why x is 1\n');
    assert.equal(result.status, 1);
    assert.match(result.stdout, /example\.py:2: comment '# why x is 1'/);
  });

  it('fails a comment after code, a noqa included', () => {
    const result = check('import os  # noqa: F401\n');
    assert.equal(result.status, 1);
    assert.match(result.stdout, /example\.py:1: comment '# noqa: F401'/);
  });
});
