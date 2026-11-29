#!/bin/sh
# Builds film-look concept models and renders them for review (README.md).
#
#   make.sh <id>-<letter> ...   builds <id>-<letter>.py into out/<letter>/<id>.glb and renders it to renders/<id>-<letter>.png
#   make.sh now <id> ...        renders the unit's current 1★ model, public/models/<id>.glb, to renders/<id>-now.png
#
# The .glb is named after the unit so preview.py draws its `team` material in the unit's livery.
cd "$(dirname "$0")" || exit 1
log=$(mktemp)
trap 'rm -f "$log"' EXIT
render() { # <glb> <png>
  dir=$(mktemp -d)
  if ! blender --background --factory-startup --python-exit-code 1 --python ../preview.py -- "$1" "$dir" --quick --fit --size=640 > "$log" 2>&1; then
    tail -n 20 "$log" >&2; echo "FAILED render $1" >&2; rm -rf "$dir"; return 1
  fi
  mv "$dir/hero.png" "$2"; rm -rf "$dir"; echo "RENDER $2"
}
if [ "$1" = now ]; then
  shift
  for id in "$@"; do render "../../public/models/$id.glb" "renders/$id-now.png" || exit 1; done
  exit 0
fi
for name in "$@"; do
  id=${name%-*}; letter=${name##*-}
  mkdir -p "out/$letter" renders
  if ! blender --background --factory-startup --python-exit-code 1 --python "$name.py" -- "out/$letter/$id.glb" > "$log" 2>&1; then
    tail -n 30 "$log" >&2; echo "FAILED build $name" >&2; exit 1
  fi
  grep -E '^(MODEL|WARNING)' "$log"
  render "out/$letter/$id.glb" "renders/$name.png" || exit 1
done
