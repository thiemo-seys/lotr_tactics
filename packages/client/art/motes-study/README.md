# Motes study: ambient motion for Mordor

The arenas are still: nothing in them moves. This study tries five ambient layers in Mordor, the
default arena (`../arenas/mordor.py`), with the game's own board, lights, fog, blur and grade
(`src/look.ts`, `src/post.ts`) and a few idling units with their health bars, so the person choosing
can mix and tune them and pick. Nothing here changes the game: the layers picked move into `src/`,
with their numbers in `ambient-looks.ts` per arena, so the other arenas can follow with data alone.

**Picked:** embers (600, rising at 1.1×, at full size), falling ash (2,000, 10% of it over the board,
at 80% size), the breathing lava (60% glow, 1 px shimmer, with the heat shimmer and the firelight on
its banks), and smoke and steam (75, at 70% thickness), on a wind of 0.45 a second. The ash gusts
weren't picked. They are in the game as Mordor's ambience (`docs/viewer-spec.md` section 3, Ambience).

## The layers

| # | Layer | What moves | Drawn as |
|---|---|---|---|
| 1 | Embers | sparks lift off the rivers of fire and the hottest cracks, cool from yellow to red as they rise and drift with the wind | additive points spawned on the `lava`, `lavahot` and `crack` faces of the arena |
| 2 | Falling ash | pale faceted flakes fall through the scene, turning, a few lit by the fire | points wrapped in a box round the board, thinned where they're seen over the board |
| 3 | Breathing lava | the fire and cracks swell and flow; heat shimmer over the rivers; firelight flickering on their banks | the glowing materials' emission waved in their shader; a distortion of the graded frame masked by the lava and sheets over it, hidden behind nearer things; six point lights, too short to reach the board |
| 4 | Smoke and steam | dark banks roll along with the wind, lit red over the fire; steam rises off the rivers | soft camera-facing quads with noise worked out in the shader |
| 5 | Ash gusts | dust skates along the ground in fronts that sweep across with the wind, stopping at the board | points on a height map of the arena's ground, read from its faces |

Every layer is worked out on the GPU from the time alone, so a frame costs the CPU nothing per
particle, and holds still when the time does (the page's Freeze, as reduced motion would have it).
Each keeps clear of the board and bench: points are faded where the ray from the camera through
them meets the ground on the board, so nothing floats over the units unless the Over the board
slider allows it.

## What it found

- Mount Doom and Barad-dûr never show: the camera's limits (60° from straight down at most) keep
  them out of every view, so motion there, such as a plume from the crater or the Eye's glow,
  would go unseen. The fifth layer is the ash gusts instead.
- From the fight camera, the only scenery beyond the board in view is the far river's near bank
  and the right river's edge, at the top of the frame. Layers near the board or the camera (ash,
  gusts, the cracks' sparks) show most there; the rivers' embers and smoke show more in the
  planning view and when the camera is turned.
- Orange embers vanish against the lava itself: they read once they rise against dark rock, so
  they need to be bright, and the blur round the board spreads the far ones into soft dots.

## Files

- `index.html`, `study.ts`: the page. In `pnpm dev`, open `/art/motes-study/index.html`. The panel
  remembers the choice in the browser and gives it in words to copy.
- `layers.ts`: the five layers, and what they read from the arena.
- `shipped.ts`: for the copy built with `--json`, fetches each file and decodes it into a binary glTF in three.js's file cache, since a host that forbids fetching data URIs refuses the loader's own fetch of the embedded data.
- `build.mjs <out dir> [--json]`: builds the page into a folder that stands alone, with the arena
  and the shown units' models, to share (`node art/motes-study/build.mjs <out dir>` from
  `packages/client`). `--json` writes the models as glTF in JSON with their data embedded, for a
  host that serves JSON but not `.glb`, as the shared copy of this page is.
