#!/usr/bin/env bash
# Checks a unit's two options for clashes in idle and victory (../../clash.py), next to its shipped
# model's, which some clothes or hair already hide: one summary line per clip with a clash.
#   ./check.sh <id> <chest material>[,<material>...] [clash.py's other options, such as --targets=beard]
set -uo pipefail
cd "$(dirname "$0")"
unit=$1
shift
for model in "../../../public/models/$unit.glb" "models/$unit-a.glb" "models/$unit-b.glb"; do
  echo "== $(basename "$model")"
  blender --background --factory-startup --python ../../clash.py -- "$model" "$@" --clips=idle,victory 2>&1 \
    | grep -E '^(CLIP|CHECKED)|Error'
done
