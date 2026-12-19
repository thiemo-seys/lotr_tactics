# Aragorn at three budgets

Aragorn's 1★ model made three times, at three visual budgets, to see what each costs and what it
buys on the board: the house style refined (a), a stylized hand-painted model (b), and a realistic
one built the way console and PC games build their characters (c). This is a study, like
`film-study/`, kept as it was. Design a became his model (`../units/aragorn.py`); b and c change
nothing in the game.

All three keep the look the film study chose for him (Strider at Bree,
`../film-study/designs.json`): shaggy shoulder-length dark hair, a short beard, a long dark leather
coat over a jerkin, high boots, and a hooded ranger's cloak in his livery, with Andúril raised in
his right hand and the White Tree banner in his left. They follow the films' costume, never an
actor's likeness.

## The designs

| | Before | a: Faceted | b: Stylized | c: Realistic |
|---|---|---|---|---|
| Style | Faceted | Faceted, more cuts | Smooth, painted | Physically based |
| Triangles | 734 | 1,472 | 13,364 | 94,969 |
| Textures | None | None | 2 colour maps | 17 maps |
| File | 193 KB | 271 KB | 1.2 MB | 12.2 MB |
| Rig | 17 bones, 7 clips | The same | None, posed | None, posed |
| Build, on 4 cores | Seconds | Seconds | 12 minutes | 27 minutes |

- **a** reworks the model before it within twice the unit budget (1,600): a cut face with
  brows, cheekbones and a beard of planes, layered hair, a hood with a lining, the coat's skirts
  split for the stride, laced bracers, a buckled sword belt and scabbard, and Andúril and the
  banner remade. It keeps the rig and every clip, and `../clash.py` finds 9 clashes against
  the old model's 14. `../units/aragorn.py` is `aragorn-a.py` with the game's file limit for him,
  and `../units/aragorn-2.py` adds his steel spaulders to it, as it did to the old model.
- **b** is sculpted, decimated to about 13,000 triangles and shaded smooth, with a 2048² colour
  map for the figure and a 1024² one for the cloak. The light and the shadow in its folds are
  painted into those maps, as a hand-painted game character's are, so it reads the same under any
  light. The head, hands and sword are scaled up (1.2, 1.3 and 1.12 times), as stylized characters'
  are. Up close its eyes read half shut, where the painted occlusion darkens the lids.
- **c** is sculpted at full size, decimated to about 95,000 triangles, and textured the way such
  games do it: each of body, cloak and skin has a colour map, an ORM map (occlusion, roughness and
  metalness) and a normal map baked from the sculpt; the hair is about 1,000 alpha-clipped cards;
  the eyes are spheres with an iris map. Its proportions are a real man's.

## What it shows

- **At the game's camera, the budget barely shows.** A hero stands about 85 px tall at 1080p
  (`src/look.ts`). At that size the silhouette, the livery and the pose carry the unit; b's painted
  folds and c's leather grain and pores are a pixel or less, and c's dark, matte realism reads
  muddier than the flat colours around it and its real proportions thinner (`renders/board.webp`).
  The budgets show only when the camera comes close (`renders/*/closeup.webp`).
- **The rig can't take b or c.** `rig.py` skins rigidly: every vertex follows one bone at full
  weight (`check_parts`), which suits faceted parts that meet at hard joints. A smooth skin bends
  at the joints and a cloak sways, so b or c would need weighted skinning in `rig.py` and in the
  client's clips, and cloak bones or a cloth simulation. Until then they are posed.
- **The scene has no environment map,** so steel is a light grey with a metalness of 0.15 or less
  (`docs/viewer-spec.md` section 4, Models), and c keeps to that. Its steel and wet leather would
  need image-based light to look like c's genre, which costs a map per arena and a heavier shader.
- **Files.** The client loads every unit's 1★ model at the start (`src/models.ts`); all 144 models
  came to 25 MB. a is over the foot rig's file limit by a fifth (`rig.MAX_BYTES`, raised in
  `aragorn-a.py` for the study), so the game gave Aragorn a Large unit's (`docs/viewer-spec.md`
  section 4, Limits). b is about 6 times the old model's file and c about 63 times, so 144
  models like c would come to about 1.8 GB. Textures are nearly two thirds of c, the hair atlas the
  largest at 2 MB; meshopt compression would take its geometry from 4.5 MB to about 1 MB.
- **Livery.** The client multiplies the `team` material's colour by the livery, texture and all
  (`src/models.ts`), so b and c bake their cloaks pale grey and let the livery tint them.
- **Cloth simulation was tried for c's cloak and dropped.** Once the cloak met the body Blender took
  two seconds a frame, and it crumpled onto the coat. The cloak is sculpted instead (`cloak.py`):
  a shell over the body whose folds deepen towards the hem.
- **Judge a model in three.js, not only in Cycles.** c's face looked right under the stage's soft
  light and like a doll in three.js: a wide jaw, pink lips and a moustache of cards that read as
  feathers. It was reworked until it held up in three.js.
- **UVs.** Blender's Smart UV Project cut the decimated meshes into thousands of islands and used
  under a fifth of the body's texture. xatlas uses about half, so the same map holds nearly three
  times the detail.

## How b and c are built

Python only, in Blender 4.5, with no textures, scans or meshes from outside.

1. Sculpt: each part is a signed distance field in numpy (`sculpt.py`), meshed with surface nets
   and smoothed. `figure.py` has the body and costume, `gear.py` Andúril and the banner with its
   emblem, `cloak.py` the cloak and hood, and `face.py` the head.
2. Decimate the sculpt to each part's budget (`BUDGET` in each script) and unwrap it with xatlas
   (`blend.py`).
3. Bake from the sculpt with Cycles. c bakes colour, roughness, metalness, normals and occlusion
   (`paint.py`); b bakes colour, occlusion and a key light, and paints them into its maps
   (`stylized.py`). b's cloak is only the outer side of its sculpted shell, shaded from its own
   decimated folds: decimated as a thin shell, its two sides crossed and the inner one showed
   through as dark streaks, and rays from it to the sculpt landed on the wrong side.
4. Hair: c's are cards (`hair.py`), grown from the scalp as strands that collide with the head and
   shoulders, on an atlas of strands drawn in numpy. Its beard is sculpted into the head as a shell
   with a strand-like grain, baked like the skin, with cards only along the jaw and chin, where
   they break the outline: over the face, alpha-clipped cards read as specks or feathers. b's hair
   is sculpted locks (`stylized.py`).
5. Scale to the game's height and export glTF with WEBP textures. `build.py` holds what b and c
   share.

## Files

- `aragorn-a.py`, `aragorn-b.py`, `aragorn-c.py`: the designs. `aragorn-c.py --draft` builds c at
  half the resolution, in about five minutes.
- `stage.py`: renders a model on a studio stage with Cycles, as the renders here are:
  `blender -b -P stage.py -- <model.glb> <out dir> [--views=hero,back] [--closeup] [--format=webp]`.
- `make.sh now a b c draft board`: builds the designs into `out/<letter>/aragorn.glb` and renders
  them into `renders/<letter>/`; `now` renders the model a replaced, which it takes from git as
  `main` had it before, and `board` lines the four up on the game's board with `../board.mjs` into
  `out/board/`. b and c need xatlas in Blender's Python, which
  `make.sh` installs into `lib/`.
- `renders/`: the renders, as `.webp`. The board's are copies of `out/board/`, and `a/sheet.webp`
  is `../preview.py`'s sheet of a. The models in `out/` and `lib/` are left out of git.

## Choices left

- a: Andúril's length, which the attack and cast clips would need re-tuning for; the hood
  lining's colour; what to spend the 128 spare triangles on; and whether to remake his 3★ book
  model in a's look, within its budget of 2,000 triangles.
- b and c: whether the game wants weighted skinning, image-based light and compressed models. Each
  is a change to the client and to `rig.py`, and they are what would let either go further.
