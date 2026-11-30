#!/usr/bin/env bash
# Checks the study's models for clashes in idle and victory (../clash.py), one line per clip with a clash:
# how many frames and half frames, and the deepest.
cd "$(dirname "$0")"
for style in ${@:-bold swagger berserker bounce warden}; do
  blender --background --factory-startup --python ../clash.py -- "models/gimli-$style.glb" mail --clips=idle,victory \
    2>&1 | awk -v s="$style" '/^CLASH/ { c=$2; n[c]++; d=$7+0; if (d>m[c]) { m[c]=d; w[c]=$0 } }
      END { if (!length(n)) print s ": no clashes"; for (c in n) print s " " c ": " n[c] " frames, deepest " m[c] " mm: " w[c] }'
done
