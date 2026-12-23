# Swapping out the Lord of the Rings

The game's content follows The Lord of the Rings: J.R.R. Tolkien's books and the films made from them. The repository's MIT licence doesn't cover any of it (`NOTICE.md`). This document lists everywhere the game carries it and says, step by step, how to replace each kind, for example after a takedown request. Nothing here needs doing now: the game keeps its names and art.

Most of it is a matter of replacing files in known places:

- **Display names** are in one file, `packages/sim/src/data/names.ts`.
- **The game's name, tagline and notice** are in one file, `packages/client/src/brand.json`.
- **Models, portraits, item art, arenas and music** are files in `packages/client/public/`, one folder for each kind, named by content id. `packages/client/src/assets.ts` is the only code that knows the folders and builds their URLs.

The rest, the concept names written into the interface's sentences and the docs, is listed below with the commands that find it.

## The rules for any swap

- **Keep the ids.** A unit's, trait's, item's, Gift's, monster's or summon's id, such as `gimli` or `anduril`, is part of the online protocol, and the client's files are named by it. A swap replaces what an id shows, never the id. Renaming ids is a separate, optional last step (Ids, below).
- **Fights don't change.** Names and art are only shown; no rule reads them. The one exception: a `cast` event carries its ability's name (`sim-spec.md` section 14), so renaming an ability changes the golden hashes in `packages/sim/test/golden.test.ts` though no fight's outcome. Update them with `vitest -u` in the same change and say so in the pull request.
- **Write it down.** A swap someone would notice adds its line to `CHANGELOG.md`; `docs/design.md` and the other docs use the new names (Docs, below), and `docs/glossary.md` its terms.

## Inventory

| What | Where | Carries |
|---|---|---|
| The game's name | `packages/client/src/brand.json` (`name`), into the pages' titles, the menu, the loading screen and the top bar; the server's start-up line in `packages/server/src/main.ts`; `README.md`, `CLAUDE.md`, `LICENSE`'s copyright line, `NOTICE.md` and the docs; the npm scope `@lotr-tactics/*`, the Docker image tag `lotr-tactics` and the browser's storage keys `lotr-tactics-*` (`packages/client/src`), which players don't see | "LOTR", an abbreviation of the books' title |
| The tagline | `brand.json` (`tagline`), into the menu and the loading screen | "Middle-earth" |
| The notice | `brand.json` (`notice`), into the About panel; `README.md`, `NOTICE.md` | the owners' names |
| Display names | `packages/sim/src/data/names.ts`: the 45 units and their abilities, the 2 summons, the 7 PvE monsters and their abilities, the 18 traits, the 32 items and Rings of Power, and the 41 Gifts | characters, places, peoples, items and events |
| Concept names in the interface | Sentences and headings in `packages/client/play.html` (Mount Doom, Council of Elrond, Gifts of Lothlórien) and `packages/client/src` (`tips.ts`, `traits.ts`, `items.ts`, `hud.ts`, `flow.ts`, `log.ts`, `meter.ts`, `ring.ts`, `ui/labels.ts`, `ui/unit-card.ts`, `play/hud-bar.ts`, `play/panels.ts`, `play/results.ts`, the Compendium's Lórien look, named in `ui/compendium-choice.ts` and others); the reasons an action is refused, in `packages/sim/src/game/rules.ts`; the loading screen's line in `packages/client/src/loading.ts` | the One Ring, Mount Doom, the Council of Elrond, the Gifts of Lothlórien, the Eye's Nazgûl, Middle-earth, and trait names in trait descriptions |
| The mentor | `packages/client/src/mentor.json`: the unit whose name and portrait the first game's mentor takes (`gandalf`), and the lessons' lines (`game-spec.md` section 12.19) | Gandalf and his voice, and concept names in the lines |
| Unit, monster and summon models | `packages/client/public/models/<id>.glb`, `<id>-2.glb` and `<id>-3.glb`, built by `packages/client/art/units/<id>.py` (and `-2.py`, `-3.py`), with each unit's `idle` and `victory` in `art/character/<id>.py`; the studies in `art/film-study/`, `art/anim-study/`, `art/star-study/`, `art/style-study/` and `art/aragorn-study/` | the characters' looks, 19 of them after the films' costume and creature design (`art/film-study/`), and the 3★ models' moments from the books |
| Portraits | `packages/client/public/portraits/<unit id>.webp`, rendered from the 1★ models by `art/portraits/` | the models' looks |
| Profile pictures | `PICTURES` in `packages/server/src/account.ts`, the unit ids to choose from, and `HEADS` in `packages/client/src/pictures.ts`, where each one's head is in its portrait | the portraits' looks; a new portrait needs its head found again |
| Key art | `packages/client/public/key-art/menu.webp`, rendered from the 3★ models of Gandalf, Aragorn, Legolas, Gimli, Frodo and Éowyn and the Balrog's by `art/key-art/` | the models' looks, and the Fellowship before the Balrog |
| Item art | `packages/client/public/items/<item id>.svg`, `one-ring-<tier>.svg` and `smiths-tongs.svg`, written by `art/items/` from the designs in `art/items/designs/` that `art/items/picks.json` picks | the items' looks, the One Ring's among them |
| Arenas | `packages/client/public/arenas/<arena id>.glb`, built by `art/arenas/<arena id>.py`, Mordor's by `art/mordor/` with its pictures in `packages/client/public/arena-skins/`; the paintings in `packages/client/public/key-art/<arena id>.webp`; their display names in `ARENAS` in `packages/client/src/look.ts`; the studies in `art/arena-study/` and `art/mordor-study/` | Osgiliath, Edoras, Moria, Lothlórien and Mordor, their names and looks |
| Icons | `packages/client/src/icons.ts` (the `one-ring` icon, and the origins' icons, each a people's emblem), the app icon in `packages/client/public/icons/` (a gold ring) | the One Ring, the peoples' emblems |
| Music | `packages/client/public/music/` (`calm`, `fight-start`, `victory`, `defeat`, `battle-clash`, `battle-gallop`), from the scores in `art/music/` | nothing: composed for the game, with plain names |
| Sounds | `packages/client/src/ability-sounds.ts` and `art/sound-study/takes.ts`: synthesized; the takes' names are only in `art/sound-study/` (`takes.ts` and its README) | only the takes' names, such as "Flame of the West", which players don't see |
| Livery and looks | `packages/client/src/livery.json`, `ABILITY_LOOKS` and `SHOT_LOOKS` in `unit-looks.ts`, `AIM_YAWS` in `aim.ts` | nothing: colours and angles, keyed by id |
| Docs | `docs/design.md`, the specs, `docs/glossary.md`, `CHANGELOG.md`, `CLAUDE.md`, and the art READMEs, which cite the books and the films | everything above |

`git grep -n -i -E "middle-earth|tolkien|lotr|lord of the rings"` finds the game's name and setting. To find the concept names, grep for each, such as `git grep -n "Mount Doom"`; names in `names.ts` are found the same way once changed there, in the docs and tests that quote them.

## How to swap each kind

### The game's name, tagline and notice

1. Edit `packages/client/src/brand.json`: `name`, `tagline`, and `notice` if the owners named in it change. `source` is the repository's address, for the About panel's links.
2. Edit the server's start-up line in `packages/server/src/main.ts`, and the name in `README.md`, `CLAUDE.md`, `NOTICE.md` and `LICENSE`'s copyright line.
3. Leave the npm scope, the image tag and the storage keys, which players don't see: renaming a storage key loses each player's saved name and settings.
4. `pnpm build`, and check the built `dist/play.html` and `dist/index.html` say the new name.

### Display names

1. Edit `packages/sim/src/data/names.ts`. Keep each key, the content's id; change only the strings. `test/names.test.ts` checks every definition still takes its name from there and that names in a table differ.
2. If an ability's name changed, run `pnpm --filter @lotr-tactics/sim exec vitest run test/golden.test.ts -u` and check that only the hashes of fights with that unit's casts moved.
3. Replace the old names in the tests that quote them (`git grep -n "<old name>" packages/*/test`), in the docs (Docs, below) and in the concept sentences that mention a unit or trait by name (`packages/client/src/traits.ts`, `tips.ts`).
4. Add a line to `CHANGELOG.md`. A name change is no protocol change: the client and the server look names up by id in their own data.

### Concept names in the interface

1. Find each with `git grep -n "<name>" packages/client packages/sim/src` and replace it in the strings players see: `play.html`'s headings and buttons, the tooltips and panels in `packages/client/src`, and the reasons in `packages/sim/src/game/rules.ts`.
2. Check the client's tests, which quote some of the sentences (`git grep -n "<name>" packages/client/test`).
3. Rename the concept in `docs/design.md`, `docs/game-spec.md` and `docs/glossary.md`, and add a line to `CHANGELOG.md`.

### The mentor

1. Edit `packages/client/src/mentor.json`: `unit`, the id of the unit who mentors, whose display name and portrait the lessons show, and the lines, rewritten in the new mentor's voice. Content and numbers in a line are placeholders filled from the data, so a display name changed in `names.ts` reaches the lines without this step.
2. Check the client's tests that quote the lines (`git grep -n "<old line>" packages/client/test`), and add a line to `CHANGELOG.md`.

### A unit's, monster's or summon's model

Either:

- **Replace the file.** Put a glTF binary at `packages/client/public/models/<id>.glb` (and `<id>-2.glb`, `<id>-3.glb` for a unit's 2★ and 3★, or leave those out and the client uses the level below). It must pass `packages/client/test/models.test.ts`: one mesh with a material named `team` for the livery, and for a rigged model the 16 bones, the clips and the budgets that `art/README.md` lists. A model the test doesn't require can be static. Or delete the file, and the unit is drawn as a pawn.
- **Or rewrite its script.** Edit `packages/client/art/units/<id>.py` (and its `-2.py`, `-3.py` and `art/character/<id>.py`), then `pnpm models <id>` with Blender 4.5 LTS. `art/README.md` is the guide.

Then render its portrait again (next).

### A portrait

1. `pnpm portraits <id>` renders `packages/client/public/portraits/<id>.webp` from the 1★ model; or put any 384 × 384 WebP there. `test/portraits.test.ts` checks the size.
2. Or delete it, and the shop card shows the unit's origin icon instead.

### The key art

1. Change who stands where in `FIGURES` in `packages/client/art/key-art/render.ts`, then `pnpm key-art` renders `packages/client/public/key-art/menu.webp` from their models; or put any WebP there, figures on a clear background, wider than tall.
2. The menu's news (`packages/client/src/news.ts`) names its posts' units by id, so their cards follow their display names and portraits, but its posts' titles and text are written by hand, with content names in them: rewrite them.

### An item's art

1. Change the design: add or edit a design in `packages/client/art/items/designs/`, pick it in `art/items/picks.json`, and run `pnpm items` (`pnpm items --gallery` shows every design side by side). Or put any SVG on the 64-unit grid at `packages/client/public/items/<id>.svg`.
2. `test/item-art.test.ts` checks every item has its file, that they all differ, and that the folder holds nothing else.

### An arena

1. Replace `packages/client/public/arenas/<id>.glb`, from a new `art/arenas/<id>.py` and `pnpm models <id>`, or with any static glTF binary; the client shades it flat and takes its lights, fog and grade from `ARENAS` in `look.ts`. For Mordor, also take `painted` out of its entry there and delete its pictures in `packages/client/public/arena-skins/`. Replace the arena's painting, `packages/client/public/key-art/<id>.webp`, too.
2. Change its display name in `ARENAS` in `packages/client/src/look.ts`. Keep the id: it is what each player's browser remembers as their choice.
3. To drop an arena, remove it from `ARENAS`, `art/arenas/` and `public/arenas/`; a player who had chosen it gets the default.

### Music and sounds

1. The music carries nothing to swap. To change a track, edit its score in `packages/client/art/music/` and run `pnpm music`, or put an MP3 at `packages/client/public/music/<track>.mp3`; a missing file is skipped.
2. The ability sounds are code (`ability-sounds.ts`), which carries no names to swap; the takes are named only in `art/sound-study/` (`takes.ts` and its README).

### Icons

1. Redraw an icon in `packages/client/src/icons.ts`, keeping its key. `test/icons.test.ts` checks every trait, Gift tier and round type still has one.
2. Replace `packages/client/public/icons/icon.svg` and its PNG render, `icon-192.png`.

### Ids

Only if the ids themselves must go, after everything above. An id is a protocol change (`PROTOCOL-CHANGELOG.md`): rename it in the sim's types and data, every file named by it (models, portraits, item art, the scripts in `art/`), `livery.json`, the client's tables keyed by it, the tests and the docs, then raise `PROTOCOL_VERSION` and add the line to `PROTOCOL-CHANGELOG.md`. Arena ids and music track names aren't in the protocol, but renaming an arena id resets each player's choice.

### Docs

`docs/design.md` is the source of truth for content, so a rename goes there first, then the specs, `docs/glossary.md` and `CLAUDE.md`, in the same change as the code. The art READMEs and the studies record how the art was made, after the books and the films; when a model is replaced, its script and its notes go with it.
