#!/bin/sh
# Builds the arena study's options (README.md) with Blender 4.5 LTS into arenas/<id>.glb.
#
#   build.sh [id ...]    every option when no id is given
cd "$(dirname "$0")" || exit 1
[ $# -eq 0 ] && set -- osgiliath edoras moria lothlorien mordor
mkdir -p arenas
log=$(mktemp)
trap 'rm -f "$log"' EXIT
for id in "$@"; do
  if ! blender --background --factory-startup --python-exit-code 1 --python "$id.py" -- "arenas/$id.glb" > "$log" 2>&1; then
    tail -n 20 "$log" >&2
    echo "FAILED $id" >&2
    exit 1
  fi
  grep -E '^(MODEL|Warning)' "$log"
done
