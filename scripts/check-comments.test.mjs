import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = path.join(path.dirname(fileURLToPath(import.meta.url)), 'check-comments.py');

function check(source, name = 'example.py') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'comments-'));
  const file = path.join(dir, name);
  fs.writeFileSync(file, source);
  const result = spawnSync('python3', ['-I', script, file], { encoding: 'utf8' });
  fs.rmSync(dir, { recursive: true });
  return result;
}

describe('check-comments: Python', () => {
  it('passes code without comments or docstrings, with a # in a string and a string assigned', () => {
    const result = check('COLOUR = "#aa3322"\nx = f"{1}#"\nUSAGE = """usage: x"""\nprint("a")\n');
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

  it('fails a module, function or class docstring', () => {
    const result = check('"""The module."""\n\n\ndef f():\n    """What f does."""\n    return 1\n\n\nclass C:\n    """A C."""\n');
    assert.equal(result.status, 1);
    assert.match(result.stdout, /example\.py:1: docstring 'The module\.'/);
    assert.match(result.stdout, /example\.py:5: docstring 'What f does\.'/);
    assert.match(result.stdout, /example\.py:10: docstring 'A C\.'/);
  });

  it('fails a bare string anywhere else, such as under an assignment', () => {
    const result = check('x = 1\n"""What x is."""\n');
    assert.equal(result.status, 1);
    assert.match(result.stdout, /example\.py:2: docstring 'What x is\.'/);
  });
});

describe('check-comments: other languages', () => {
  it('passes a shell script with only its shebang, a ${#array} and a quoted colour', () => {
    const result = check('#!/bin/sh\necho "${#names[@]}" \'#aa3322\'\n', 'build.sh');
    assert.equal(result.status, 0, result.stdout + result.stderr);
  });

  it('fails a # comment in a shell script, after code too', () => {
    const result = check('#!/bin/sh\n# what it does\ncp a b  # why\n', 'build.sh');
    assert.equal(result.status, 1);
    assert.match(result.stdout, /build\.sh:2: comment '# what it does'/);
    assert.match(result.stdout, /build\.sh:3: comment '# why'/);
  });

  it('fails a # comment in YAML, a Dockerfile, a Caddyfile and an ignore file', () => {
    for (const name of ['ci.yml', 'Dockerfile', 'Caddyfile', '.gitignore']) {
      const result = check('a: 1\n  # note\n', name);
      assert.equal(result.status, 1, name);
      assert.match(result.stdout, new RegExp(`${name.replace('.', '\\.')}:2: comment '# note'`));
    }
  });

  it('fails a CSS comment', () => {
    const result = check('a {\n  color: red; /* why */\n}\n', 'style.css');
    assert.equal(result.status, 1);
    assert.match(result.stdout, /style\.css:2: comment '\/\* why \*\/'/);
  });

  it('passes HTML with a URL in a script', () => {
    const result = check('<p>a</p>\n<script>\nconst url = "https://example.com";\n</script>\n', 'page.html');
    assert.equal(result.status, 0, result.stdout + result.stderr);
  });

  it('fails an HTML comment and comments in its style and script', () => {
    const result = check('<!-- the page -->\n<style>\n/* layout */\n</style>\n<script>\nconst a = 1; // why\n</script>\n', 'page.html');
    assert.equal(result.status, 1);
    assert.match(result.stdout, /page\.html:1: comment '<!-- the page -->'/);
    assert.match(result.stdout, /page\.html:3: comment '\/\* layout \*\/'/);
    assert.match(result.stdout, /page\.html:6: comment '\/\/ why'/);
  });

  it('fails a comment in JSON, as a tsconfig allows', () => {
    const result = check('{\n  // why\n  "a": 1\n}\n', 'tsconfig.json');
    assert.equal(result.status, 1);
    assert.match(result.stdout, /tsconfig\.json:2: not plain JSON/);
  });
});
