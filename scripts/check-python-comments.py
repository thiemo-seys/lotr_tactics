"""Fail when a Python file in the repository has a comment.

The Python scripts carry no comments: names, helpers and docstrings say what the code does
(CLAUDE.md, Conventions). `pnpm lint` runs this, so CI and `pnpm check` do too.

    python3 scripts/check-python-comments.py            check every Python file git tracks
    python3 scripts/check-python-comments.py FILE...    check these files

It reads each file with Python's own tokenizer, so a `#` inside a string is not a comment.
"""

import io
import subprocess
import sys
import tokenize


def comments(source):
    return [
        (token.start[0], token.string)
        for token in tokenize.generate_tokens(io.StringIO(source).readline)
        if token.type == tokenize.COMMENT
    ]


def tracked_python_files():
    listed = subprocess.check_output(['git', 'ls-files', '-z', '*.py'])
    return [name for name in listed.decode('utf-8').split('\0') if name]


def main(paths):
    found = []
    for path in paths or tracked_python_files():
        with open(path, encoding='utf-8') as file:
            source = file.read()
        found += [(path, line, text) for line, text in comments(source)]
    for path, line, text in found:
        print(f'{path}:{line}: comment {text!r}')
    if found:
        print(
            f'\n{len(found)} comment(s) in Python files. Python scripts carry no comments: '
            'rename, extract a helper or write a docstring instead.',
            file=sys.stderr,
        )
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
