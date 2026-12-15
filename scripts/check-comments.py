import ast
import io
import json
import re
import subprocess
import sys
import tokenize
from pathlib import Path

HASH_NAMES = {'Dockerfile', 'Caddyfile', '.gitignore', '.dockerignore'}
HASH_SUFFIXES = {'.sh', '.yml', '.yaml', '.toml'}
MARKUP_SUFFIXES = {'.html', '.svg'}
HASH_COMMENT = re.compile(r'(?:^|\s)(#.*)')
BLOCK_COMMENT = re.compile(r'/\*.*?(?:\*/|$)')
LINE_COMMENT = re.compile(r'(?:^|[\s;,{}()\[\]])(//.*)')
MARKUP_COMMENT = re.compile(r'<!--.*?(?:-->|$)')
EMBEDDED = re.compile(r'<(style|script)\b[^>]*>(.*?)</\1>', re.S)


def python_comments(source):
    return [
        (token.start[0], 'comment', token.string)
        for token in tokenize.generate_tokens(io.StringIO(source).readline)
        if token.type == tokenize.COMMENT
    ]


def python_bare_strings(source):
    return [
        (node.lineno, 'docstring', node.value.value.strip().splitlines()[0] if node.value.value.strip() else '')
        for node in ast.walk(ast.parse(source))
        if isinstance(node, ast.Expr) and isinstance(node.value, ast.Constant) and isinstance(node.value.value, str)
    ]


def hash_comments(source):
    found = []
    for number, line in enumerate(source.splitlines(), 1):
        if number == 1 and line.startswith('#!'):
            continue
        match = HASH_COMMENT.search(line)
        if match:
            found.append((number, 'comment', match.group(1)))
    return found


def matches(pattern, text, first_line):
    return [
        (first_line + text.count('\n', 0, match.start()), 'comment', match.group(match.lastindex or 0).strip())
        for match in pattern.finditer(text)
    ]


def css_comments(source, first_line=1):
    return matches(re.compile(BLOCK_COMMENT.pattern, re.S), source, first_line)


def script_comments(source, first_line=1):
    found = css_comments(source, first_line)
    for number, line in enumerate(source.splitlines(), first_line):
        match = LINE_COMMENT.search(line)
        if match:
            found.append((number, 'comment', match.group(1)))
    return found


def markup_comments(source):
    found = matches(re.compile(MARKUP_COMMENT.pattern, re.S), source, 1)
    for match in EMBEDDED.finditer(source):
        first_line = source.count('\n', 0, match.start(2)) + 1
        body = match.group(2)
        found += css_comments(body, first_line) if match.group(1) == 'style' else script_comments(body, first_line)
    return found


def json_comments(source):
    try:
        json.loads(source)
    except json.JSONDecodeError as error:
        return [(error.lineno, 'not plain JSON', error.msg)]
    return []


def python_findings(source):
    return python_comments(source) + python_bare_strings(source)


def checker(path):
    name, suffix = Path(path).name, Path(path).suffix
    if suffix in HASH_SUFFIXES or name in HASH_NAMES:
        return hash_comments
    if suffix in MARKUP_SUFFIXES:
        return markup_comments
    return {'.py': python_findings, '.css': css_comments, '.json': json_comments}.get(suffix)


def tracked_files():
    listed = subprocess.check_output(['git', 'ls-files', '-z'])
    return [name for name in listed.decode('utf-8').split('\0') if name]


def main(paths):
    found = []
    for path in paths or tracked_files():
        check = checker(path)
        if check is None:
            continue
        with open(path, encoding='utf-8') as file:
            source = file.read()
        found += [(path, *finding) for finding in sorted(check(source))]
    for path, line, kind, text in found:
        print(f'{path}:{line}: {kind} {text!r}')
    if found:
        print(
            f'\n{len(found)} comment(s) or docstring(s). The code carries none: say what it does with names and '
            'helpers, and write why in the docs (CLAUDE.md, Conventions). ESLint checks JavaScript and TypeScript.',
            file=sys.stderr,
        )
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
