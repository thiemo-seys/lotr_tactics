import ast
import io
import subprocess
import sys
import tokenize


def comments(source):
    return [
        (token.start[0], 'comment', token.string)
        for token in tokenize.generate_tokens(io.StringIO(source).readline)
        if token.type == tokenize.COMMENT
    ]


def bare_strings(source):
    return [
        (node.lineno, 'docstring', node.value.value.strip().splitlines()[0] if node.value.value.strip() else '')
        for node in ast.walk(ast.parse(source))
        if isinstance(node, ast.Expr) and isinstance(node.value, ast.Constant) and isinstance(node.value.value, str)
    ]


def tracked_python_files():
    listed = subprocess.check_output(['git', 'ls-files', '-z', '*.py'])
    return [name for name in listed.decode('utf-8').split('\0') if name]


def main(paths):
    found = []
    for path in paths or tracked_python_files():
        with open(path, encoding='utf-8') as file:
            source = file.read()
        found += [(path, *finding) for finding in sorted(comments(source) + bare_strings(source))]
    for path, line, kind, text in found:
        print(f'{path}:{line}: {kind} {text!r}')
    if found:
        print(
            f'\n{len(found)} comment(s) or docstring(s) in Python files. Python scripts carry neither: '
            'rename or extract a helper instead.',
            file=sys.stderr,
        )
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
