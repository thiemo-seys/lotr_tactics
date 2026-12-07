# Mordor study: high-poly backdrops

Five designs of the Mordor arena, the slopes of Orodruin (`../arenas/mordor.py`), each at a higher
level of fidelity than the last, so the person choosing can see what more triangles buy before the
game's arenas go past their budget. This is a study, like `../arena-study/`: nothing here changes
the game. Today's arena is 21,716 triangles, flat-shaded, within the 48,000-triangle budget
(`../arena.py`, ARENA_BUDGET).

Every design keeps what the arena is and where things are: the floor of cracked basalt slabs, the
two rivers of fire (the far side and the right), the glowing cracks, spurs of black rock and the Orc
stakes, Mount Doom burning off to the left and Barad-dûr in the haze behind, under the same lights,
fog and grade (`ARENAS.mordor` in `src/look.ts`). They keep the room the game needs: nothing taller
than a pebble in the court round the board and bench, nothing above the knee in the band round it
(`../arena.py`, COURT and LOW_BAND; `test/arena.test.ts`).

## The tiers

| Design | Fidelity | Ceiling | Built | File | Shading |
|---|---|---|---|---|---|
| `mordor-1.py` | Faceted, refined | 100,000 | 84,436 | 1.8 MB | flat, as today |
| `mordor-2.py` | Faceted, fine | 250,000 | 235,893 | 5.2 MB | flat |
| `mordor-2b.py` | Faceted, fine, refined | 250,000 | 217,796 | 5.0 MB | flat |
| `mordor-3.py` | Sculpted | 500,000 | 486,764 | 14.2 MB | smooth ground, ash and lava; slabs and made things flat |
| `mordor-4.py` | Detailed | 1,000,000 | 940,830 | 27.3 MB | smooth, edges sharper than 38° kept hard |
| `mordor-5.py` | Cinematic | 2,000,000 | 1,851,573 | 69.0 MB | smooth, edges sharper than 36° kept hard |

The ceiling is each design's budget, passed to `finish_hd()`. Every design builds the same bytes
each time. The comparison page (`index.html`) shows them in the viewer, with a wipe between any two,
and gives each one's load, frame and build time.

## The pick: design 2, refined as 2b

The person picked design 2 and asked for it to be refined. `mordor-2b.py` is the refinement, kept
beside the original for before and after:

- the floor laid as a pavement: slabs of mixed sizes in staggered courses, great flags spanning two
  courses, pale worn bevels that read from the fight camera, wear growing away from the board, a
  kerb of big stones framing it, and broken pieces of the courses in the ash beyond;
- 11 fissures instead of many, running in from the rivers of fire, their glow following the heat
  and fading to dark hairlines within 1.5 of a hex or the bench;
- the lava banks as broken, slumped shelves of cooled basalt that glow at the waterline, with
  blocks calved off into the fire, instead of long continuous bands;
- two Orc gate pillars at the far corners, outside the band, one standing and one snapped, and
  banners of the Red Eye on them and on the stakes;
- bones and broken gear in a few small scenes and stones in clusters beyond the kerb, instead of
  scattered evenly;
- Mount Doom and Barad-dûr cut to plain silhouettes (10,200 triangles to 2,600), since no camera
  sees them.

## In the game

Designs 2 and 2b went into the game beside today's Mordor, for playtesting to pick one of the
three, built with `finish_arena()` and a budget of 250,000 triangles. Playtesting picked 2b on
7 December 2026: it is now the game's Mordor, `../arenas/mordor.py`, the script to change, and the
other two left the game (they are in the history). `mordor-2.py` and `mordor-2b.py` here stay as
they were picked. Where this study speaks of today's arena, `mordor.py` and its 21,716 triangles,
it means the low-poly Mordor that 2b replaced.

## What it found

- From the fight camera the gains stop at about design 2: past it the board and its floor look
  much the same, and the extra detail shows in the low and close views, at the floor's ragged edge
  and in the lava.
- In software rendering, a frame of today's arena takes about 0.36 s, most of it the blur and grade
  over the whole screen; design 5 takes about 1.05 s. Its file takes about 1.6 s to arrive even
  from the same machine.
- None of the game's cameras sees Mount Doom or Barad-dûr: the camera draws nothing past 100 units
  (`src/scene.ts`) and can't tilt to the horizon (`CAMERA_LIMITS` in `src/look.ts`), and both
  stand 90 to 100 units out. The designs spend 3,000 to 173,000 triangles on them.
- Colour comes per face, since the vertex colours hold the baked occlusion: on the fine smooth
  grids of designs 3 to 5, where two colours meet, the edge shows small stair-steps up close.

## Files

- `hd.py`: `finish_hd()`, which ends a design's script: `arena.finish_arena()` with the design's
  own budget, smooth shading for the materials it names, and export with normals when any are
  smooth, to `out/<design>.glb`.
- `mordor-<n>.py`: one Blender script per design.
- `make.sh [design ...]`: builds designs into `out/` with Blender 4.5 LTS (`BLENDER=` for a binary
  not on the PATH) and prints each one's summary and build time.
- `render.mjs <out dir> <design> ... [--port=N]`: renders designs in the real fight viewer, each
  served in place of `public/arenas/mordor.glb`, from the fight camera, the arena study's low view
  and a close view of the far edge of the floor; `now` renders today's arena. It prints the file's
  size and load time and the time a frame takes to draw, in software. The viewer shades
  arenas flat; for these renders only, a mesh exported with normals is drawn with them.
- `renders/`: each design's three pictures, and today's arena's (`now-*.jpg`), as `.jpg`.
- `index.html`: the comparison page.
- `out/`: the built `.glb` files and build logs, left out of git; the larger designs are tens of
  megabytes.

## Taking one into the game

A design past the budget needs, besides its script in `../arenas/`: a budget per arena (`ARENA_BUDGET`
and `BUDGET` in `test/arena.test.ts`), normals in the export, and `src/arena.ts` leaving a mesh with
normals smooth-shaded, as `render.mjs` patches it to. The larger designs also want thought about
download size (Draco or meshopt compression) and phones (`docs/game-spec.md` section 12), perhaps a
lighter arena for the compact layout.
