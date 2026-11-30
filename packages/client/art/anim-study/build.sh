#!/usr/bin/env bash
# Builds the study's models into models/, all five styles or those named (README.md).
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p models
cp ../../public/models/gimli.glb models/gimli-today.glb  # today's Gimli, to compare with
for style in "${@:-bold swagger berserker bounce warden}"; do
  for s in $style; do
    blender --background --factory-startup --python-exit-code 1 --python build_gimli.py -- "models/gimli-$s.glb" "$s" \
      | grep -E '^(MODEL|WARNING|EXPORTED)' | grep -v triangles
  done
done
