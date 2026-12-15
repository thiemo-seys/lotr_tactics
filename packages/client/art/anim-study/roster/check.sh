#!/usr/bin/env bash
set -uo pipefail
cd "$(dirname "$0")"
unit=$1
shift
for model in "../../../public/models/$unit.glb" "models/$unit-a.glb" "models/$unit-b.glb"; do
  echo "== $(basename "$model")"
  blender --background --factory-startup --python ../../clash.py -- "$model" "$@" --clips=idle,victory 2>&1 \
    | grep -E '^(CLIP|CHECKED)|Error'
done
