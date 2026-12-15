#!/usr/bin/env bash
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
out="${1:?usage: render.sh <out dir> [option ...]}"
shift
options=("$@")
if [ ${#options[@]} -eq 0 ]; then
  options=()
  for f in "$here"/options/*.json; do options+=("$(basename "$f" .json)"); done
fi
for option in "${options[@]}"; do
  spec="$here/options/$option.json"
  node "$here/../board.mjs" "$out/$option/all" --stars "$spec" >/dev/null
  count=$(node -e "console.log(JSON.parse(require('fs').readFileSync('$spec','utf8')).units.length)")
  for ((u = 0; u < count; u++)); do
    node "$here/../board.mjs" "$out/$option/unit-$u" --stars "$spec" --unit=$u >/dev/null
  done
  echo "RENDERED $option"
done
