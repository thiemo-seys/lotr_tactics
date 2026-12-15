#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p models
units=("$@")
if [ ${#units[@]} -eq 0 ]; then
  for f in clips_*.py; do units+=("${f#clips_}"); done
  units=("${units[@]%.py}")
fi
for unit in "${units[@]}"; do
  for option in a b; do
    echo "== $unit $option"
    blender --background --factory-startup --python-exit-code 1 --python build.py -- "models/$unit-$option.glb" "$unit" "$option" \
      | grep -E '^(MODEL|WARNING)|Error|Traceback|line [0-9]+' | grep -v triangles
  done
done
