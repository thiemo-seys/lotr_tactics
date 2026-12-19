#!/bin/sh
cd "$(dirname "$0")" || exit 1
log=$(mktemp)
trap 'rm -f "$log"' EXIT
run() {
  if ! blender --background --factory-startup --python-exit-code 1 --python "$@" > "$log" 2>&1; then
    tail -n 30 "$log" >&2
    return 1
  fi
}
library() {
  [ -d lib ] && return 0
  blender --background --factory-startup --python-expr \
    "import subprocess, sys; sys.exit(subprocess.call([sys.executable, '-m', 'pip', 'install', '--target', 'lib', 'xatlas==0.0.11']))" \
    > "$log" 2>&1 || { tail -n 20 "$log" >&2; rm -rf lib; echo "FAILED installing xatlas" >&2; exit 1; }
}
shoot() {
  run stage.py -- "$1" "renders/$2" --views=hero,back --size=600x800 --samples=64 --closeup --format=webp \
    || { echo "FAILED render $2" >&2; exit 1; }
  echo "RENDER renders/$2"
}
replaced() {
  mkdir -p out/now
  git show f2e186715c4245d9cd52a647d29c1da7e65dff48:packages/client/public/models/aragorn.glb > out/now/aragorn.glb \
    || { echo "FAILED reading the replaced model from git" >&2; exit 1; }
}
build() {
  mkdir -p "out/$2"
  run "aragorn-$1.py" -- "out/$2/aragorn.glb" $3 || { echo "FAILED build $2" >&2; exit 1; }
  grep -E '^(MODEL|WARNING|BUILD)' "$log"
}
[ $# -gt 0 ] || set -- now a b c board
for name in "$@"; do
  case $name in
    now) replaced && shoot out/now/aragorn.glb now ;;
    a) build a a && shoot out/a/aragorn.glb a ;;
    b | c) library && build "$name" "$name" && shoot "out/$name/aragorn.glb" "$name" ;;
    draft) library && build c c-draft --draft && shoot out/c-draft/aragorn.glb c-draft ;;
    board)
      replaced && node ../board.mjs out/board --lineup out/now/aragorn.glb out/a/aragorn.glb \
        out/b/aragorn.glb out/c/aragorn.glb --scale=2 || exit 1
      for shot in board board-zoom; do
        ffmpeg -loglevel error -y -i "out/board/$shot.png" -quality 88 "renders/$shot.webp" || exit 1
      done ;;
    *) echo "usage: make.sh [now] [a] [b] [c] [draft] [board]" >&2; exit 1 ;;
  esac
done
