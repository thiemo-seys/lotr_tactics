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

| Design | Fidelity | Triangles | Shading |
|---|---|---|---|
| `mordor-1.py` | Faceted, refined | about 100,000 | flat, as today |
| `mordor-2.py` | Faceted, fine | about 250,000 | flat |
| `mordor-3.py` | Sculpted | about 500,000 | smooth ground, ash and lava; hard props flat |
| `mordor-4.py` | Detailed | about 1,000,000 | smooth, with hard edges on rock |
| `mordor-5.py` | Cinematic | about 2,000,000 | smooth, with hard edges on rock |

The triangle counts are each design's ceiling, passed to `finish_hd()`. The results page
(`results/index.html`) gives each design's real count, file size and load time.

## Files

- `hd.py`: `finish_hd()`, which ends a design's script: `arena.finish_arena()` with the design's
  own budget, smooth shading for the materials it names, and export with normals when any are
  smooth, to `out/<design>.glb`.
- `mordor-<n>.py`: one Blender script per design.
- `make.sh [design ...]`: builds designs into `out/` with Blender 4.5 LTS (`BLENDER=` for a binary
  not on the PATH) and prints each one's summary and build time.
- `render.mjs <out dir> <design> ... [--port=N]`: renders designs in the real fight viewer, each
  served in place of `public/arenas/mordor.glb`, from the fight camera, the arena study's low view
  and a close view of the far edge of the floor; `now` renders today's arena. The viewer shades
  arenas flat; for these renders only, a mesh exported with normals is drawn with them.
- `renders/`: each design's three pictures, as `.jpg`.
- `results/`: the comparison page.
- `out/`: the built `.glb` files and build logs, left out of git; the larger designs are tens of
  megabytes.

## Taking one into the game

A design past the budget needs, besides its script in `../arenas/`: a budget per arena (`ARENA_BUDGET`
and `BUDGET` in `test/arena.test.ts`), normals in the export, and `src/arena.ts` leaving a mesh with
normals smooth-shaded, as `render.mjs` patches it to. The larger designs also want thought about
download size (Draco or meshopt compression) and phones (`docs/game-spec.md` section 12), perhaps a
lighter arena for the compact layout.
