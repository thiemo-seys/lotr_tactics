# The Mordor arena

Mordor's painting (`public/key-art/mordor.webp`) as a place in 3D: smooth ground that wears the
painting, and the painting's own rocks, banners and Dark Tower cut out and stood up on it. From where
the locked camera stands every piece lines up with the painting, so the picture there is the painting;
as the free camera moves, the pieces turn with it, so it always sees their painted side.
`docs/viewer-spec.md` section 3, Arena, says which of the other arenas' rules it keeps.

## How it works

- **Wider than the painting.** `sources/wide.webp` is the painting with more land and sky painted
  round it, for wider windows and for the free camera. The original is untouched inside it, but for
  five pixels at its edge.
- **The land** is shaped by hand rather than guessed from the picture: the flat ledge the board stands
  on, a short bank down to the plain, and the cliff at the far side. It wears the painting with the
  rocks painted out; where the painter couldn't see it, it wears the volcanic plain
  (`sources/plain.webp`). Its mesh is fine where the ground bends and coarse where it is flat.
- **The rocks.** `sources/crags.png` numbers the painting's 76 crags, traced with Segment Anything 2.1
  and grouped by hand. Each stands on the land where its foot is painted, on a mesh about 12 cells
  wide (`CELLS`) that bulges as its shading suggests, and carries on behind the crags that hide part
  of it. Copies of the grey ones line the ledge's edge, and show only once the camera has moved.
- **The Dark Tower** is a piece of its own, the Eye's glow with it, so the two stay together.
- **Thin things.** Banners, poles, stakes and chains are cut out (`sources/cutout.png`, traced by
  hand), five slices deep (`SLICES`), and share the rocks' picture. The banners turn with the camera;
  the fences stay where they stand.
- **Round the rest.** `sources/horizon.webp` carries the horizon on to both sides, on a sphere. The
  land behind the player is the land before them, mirrored at `MIRROR` in `canvas.py`.
- **What hides what.** Near the painter's view, a piece is sorted by the painting's order rather than
  by its own shape, since coarse meshes that touch would otherwise cut through each other. The third
  number of `_SIZE` holds how much nearer or further each point counts; it fades out as the camera
  moves away, where the shapes themselves are right.
- **Small numbers.** Positions are floats; everything else at a point is a 16-bit fraction, pivots and
  sizes of `REACH` (`glb.py`), which `painted-arena.ts` repeats.
- **In the client** (`src/painted-arena.ts`) the pieces turn, the lava glows, the Eye flickers and the
  cloth sways. A piece that comes between the free camera and the board, or too near the camera, fades
  out whole.

## Files

- `canvas.py`: sizes, the painting's camera and shared helpers.
- `widen.py`: paints `sources/wide.webp`, tile by tile, and heals the seams.
- `depth.py`, `relief.py`: how far each part of the picture seems, which shapes the rocks' bulges, and
  the picture without its thin things.
- `land.py`, `crags.py`, `tower.py`, `pieces.py`: the land, the rocks, the Dark Tower and the thin
  things.
- `horizon.py`, `ground.py`: the horizon and the plain's texture.
- `build.py`, `glb.py`: the model and its pictures.
- `paint.py`, `fill.py`: the two models that paint, one for new areas and one for gaps.

## Building

With Python 3.11, `numpy`, `opencv-python`, `scipy`, `torch`, `transformers`, `diffusers`,
`optimum-quanto` and `pillow`, on a Mac with an Apple GPU:

    python depth.py && python relief.py && python build.py && python horizon.py && python ground.py

`relief.py`, `build.py` and `widen.py` call [LaMa](https://github.com/advimman/lama), which needs an
environment of its own with torch 2.6: `LAMA_PYTHON` is that environment's Python and `LAMA_MODEL` the
model's `big-lama.pt`. `MORDOR_WORK` is where files between the steps go, `/tmp/mordor-arena` unless
set, and `MORDOR_PUBLIC` where the result goes, `packages/client/public` unless set.

`sources/` keeps what was painted, since the model that painted it gives slightly different pictures
on another machine. To paint one again, delete it, run `python paint.py encode` once, then `widen.py`,
`horizon.py` or `ground.py`. A tile takes one to two minutes; `FLUX_MODEL` is a folder with the model,
if it isn't to be downloaded.
