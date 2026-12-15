#!/bin/sh

cd "$(dirname "$0")" || exit 1
BLENDER=${BLENDER:-blender}
[ $# -eq 0 ] && set -- $(ls mordor-*.py | sed 's|\.py$||')
mkdir -p out
for id in "$@"; do
  log="out/$id.log"
  start=$(date +%s)
  if ! "$BLENDER" --background --factory-startup --python-exit-code 1 --python "$id.py" > "$log" 2>&1; then
    tail -n 25 "$log" >&2
    echo "FAILED $id" >&2
    exit 1
  fi
  grep -E '^(MODEL|WARNING|EXPORTED)' "$log"
  echo "TIME $id: $(( $(date +%s) - start ))s"
done
