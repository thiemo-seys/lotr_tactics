# Unit Animation Plan

How the units get rigs and animations, who does what, and in what order. The rules are in `viewer-spec.md`: section 4 (Models, and Rigs and clips) and section 5 (Animation). This plan doesn't repeat them.

## Status

- [x] Workflow 1, the pilot: the rig kit and clip library, Gimli, and the client loading models and playing clips.
- [x] The user reviews Gimli, and decides six things (Review below).
- [x] Workflow 2: the other 35 units, in three runs: 2a, 2b and 2c.
- [x] The 2★ gear models: Gimli's, Éomer's and Treebeard's as the pattern, then the other 33 in five batches, and a play-test.
- [x] The `attack` and `cast` clips retimed to the sim's wind-ups and melee blows (Retiming below).
- [x] Blows that reach into the room an `attack` or `cast` has ahead of the hex (Blows that reach ahead below).
- [x] The 19 units furthest from their film versions remade after the films, at every star level, and their rigs checked again (The film look below).
- [x] Workflow 3: models and rigs for the 7 monsters and 2 summons (Workflow 3 below). Run 3a is done: the goblin, the goblin archer, the Orc grunt and the Eye's Nazgûl, rigged with six clips each, and the client drawing them (`art/README.md`, Monsters and summons). So is run 3b: the warg, Sharku's warg built riderless from a shared module (`art/beasts.py`) and rigged as a beast with the mounted styles' mount half and a bite and howl of its own, and the Cave Troll, a Large figure with its club in both hands (`art/README.md`, Beasts and Cave Troll). And run 3c: the Balrog, a Large figure of shadow whose fire is faceted emissive faces, with a sword of flame and a whip of flame on bones of its own, its attack a bolt of fire flung from the sword (its range of 2 makes it a ranged attack in the sim), its cast the whip cracked across the cone ahead, and its victory a fiery rearing-up (`art/README.md`, Balrog). And run 3d: the Mûmak, a Large beast (`'large-beast'`) with a low howdah on its back, so a unit behind it still shows and a trunk and ears on bones of its own, which `trunked()` moves in every clip, its cast a new beast style, `stampede`, that rears through Trample's wind-up and sets off on its dash at the release, and its death another, `founder`, that keeps it low and in its hex; and the Watcher in the Water, a creature of its own shape (a new rig kind, `'large-creature'`: `root`, `body` and six arms of four bones), its pool on `root`, its clips all its own, its attack an arm flung forward that looses its bolt from the fingers (`art/README.md`, Mûmak and Watcher in the Water). Run 3e checked them: every PvE round's board on either side, the summons in a full fight, `clash.py`, and a play-test of the PvE rounds in the viewer and the play page, which found each model drawn in its livery and playing the right clip on the fight's ticks, with no pawns once loaded and a clean console. Two things it found are in Later.
- [x] Workflow 4: every unit's `idle` and `victory` remade in its own character, livelier than the library's, from two studies, and the client playing a victory out after the fight, then holding it, giving way to `idle` and bringing it back now and then while the other fights finish (Workflow 4 below).
- [x] Shelob, with roster slice D of `docs/roster-plan.md`: a Large spider on a creature's rig, `'large-creature'`, as the Watcher's is, with 30 bones and clips all her own, at 1★ and 2★, with a static 3★ book model and a portrait (Shelob below). Her 2★ and 3★ designs are proposals for the user, and her play-test is still to do.

All 36 units are rigged at 1★: Gimli; in run 2a, Éomer and Sharku on their mounts, Frodo, Sam and Merry, Aragorn, Boromir, Faramir and Beregond, and Balin and Dáin; in run 2b, the Ringwraith, Éowyn and Háma, Legolas, Haldir, Elrond and Galadriel, Gandalf, Saruman and Radagast, Gorbag, Grishnákh, Uglúk, Lurtz and Gothmog, Gamling, Théoden, Khamûl and the Witch-king on their horses, Pippin, Bilbo and Gollum, and Treebeard and Sauron. Run 2c checked them with full boards, a clash check and a play-test, and fixed what it found (Run 2c below). Slice B of `docs/roster-plan.md` brought in four more, rigged at 1★ and 2★ with idles and victories of their own and static book models: Gríma and the Mouth of Sauron robed as the Istari are, Shagrat on Gorbag's rig with a sweep of his own, and the Olog-hai Large with a hammer blow and Troll's grip of its own; and Uglúk took up the bow, rigged as an archer at the draw. A table in `rig.py` timed their attacks and casts until the sim had them; now the sim's data does, as for every unit (`art/README.md`, Timing). Slice C brought in four more the same way, rigged at 1★ and 2★ with idles and victories of their own and static book models: Glóin on Gimli's pattern with a Captain's rally, Alatar robed as the Istari are, Bandobras on a horse 0.82 the size of the Men's (`art/mounts.py`, `horse(..., scale=...)`) with a full swing of his club of his own, and Arwen on white Asfaloth with a raised open hand of her own for Evenstar (`art/README.md`, Roster slice C); a table in `rig.py` timed Glóin until the sim had them, and it has gone. Slice D brought in Shelob, a Large spider rigged at 1★ and 2★ on the Watcher's kind of rig, with clips all her own, and a static book model (Shelob below). After it, Dáin's two-handed blows were redesigned, Faramir's stun was fixed, and the last blows that swung out of the hex between frames were brought in, so no 1★ model warns now (`art/README.md`, Fitting clips to what a model holds, and Checking clashes).

Alongside it, the star-level rollout (`art/star-study/ROLLOUT.md`) gave every unit a gear model at 2★ and a book model at 3★, `trim` fittings coloured by star level, and a base, since dropped for a health bar framed in the star level's colour (`viewer-spec.md` section 4, Star levels). Merging the two kept every 1★ model's rig and clips, apart from a few millimetres where a new fitting changed what a hand holds, as on Gandalf's staff, and added the rollout's fittings to it, each bound to the bone of what it is fixed to (`art/README.md`, Rigging). The between-frame warnings and the clashes are as before. The 2★ and 3★ models came in static, and the client draws a model still unless it has a rig and all seven clips. The label now clears the attack and cast clips, which settled the weapons some of them raised into it (Run 2c below).

Then the 2★ gear models were rigged, so every unit is rigged at 2★ too. Each is its unit's rigged 1★ model with the gear on, finished with the 1★ model's rig, so it has the same bones and clips and moves as the 1★ model does (`art/README.md`, Gear models). Gimli's, Éomer's and Treebeard's set the pattern, and five batches did the other 33: the Hobbits; the Dwarves and Gondor; the Elves and the Istari; the Orcs and Sauron; and Rohan and the Nazgûl.
- Each builds without warnings, inside its gear budget and a gear model's size limit (`viewer-spec.md` section 4, Limits). Its clips are the 1★ model's key for key, Khamûl's but for rounding and, since its sword was stood up (Blows that reach ahead below), the Ringwraith's but for its death, and every 1★ and 3★ model rebuilt byte for byte.
- Where the 1★ clips took a piece as main drew it out of the hex, or into the body or the ground, the piece changed, not the clips, and its script says why.
- A play-test found every 2★ unit playing its clips as its 1★ does, a clean swap from 1★ to 2★ as units merge, and no console errors.
- The 3★ book models stay static, as the user chose.

Still open (Later below):
- how smooth full boards are on a real GPU, since run 2c and the 2★ play-test only had software WebGL;
- rigging the 3★ book models, which stay static for now.

Then the sim gave abilities their wind-ups and melee blows their delay, and the `attack` and `cast` clips of every rigged model, 1★ and 2★, were retimed to them (Retiming below). And an `attack` or `cast` was given room ahead of the hex, which the blows of 19 units now reach into (Blows that reach ahead below).

---

## Where it starts

- **Models:** the 36 units' models are static: one mesh each, exported without a rig or animations (`art/kit.py`, `finish()`).
- **Client:** it draws pawns, which turn to face their targets, slide from hex to hex, lunge to strike, fade when untargetable, and sink and fade when they die (`playback.ts`, `scene.ts`).
- **Sim:** its events already say everything animation needs: `move`, `dash`, `attack`, `cast`, `status` (for stuns), `death` and `end`. Nothing changes in the sim, so every fight plays out exactly as before. The sim has moved on since: blows and abilities land after a wind-up, with new event fields (`sim-spec.md` sections 9, 10.6 and 14), and the clips followed (Retiming below).
- **Blender:** 4.5.15 LTS, whose glTF add-on (4.5.51) matches the one the committed models were exported with, and which rebuilds them byte for byte. It is installed in the cloud session's container at `/usr/local/bin/blender`. CI has no Blender, so the `.glb` files stay committed.

## Approach

- **Rigs in the scripts.** Each unit's script already places its joints. The kit builds a skeleton of 16 named bones there, binds each part to one bone as it is made, and exports the skin with the clips. This is rigid skinning: the faceted parts move as solid pieces. The rest pose is the model as built, so no model is rebuilt in a T-pose; a part that has to bend becomes two that overlap where it bends (`viewer-spec.md` section 4).
- **Clips from a library.** Each unit has seven clips: `idle`, `move`, `attack`, `cast`, `stun`, `death` and `victory`. A shared library keyframes them in Python from the rig's proportions. Each unit picks the styles that fit its weapon and ability, or adds its own.
- **The client plays them in fight time.**
  - `models.ts` loads each model once and gives every unit its own copy.
  - `animation.ts` works out which clip each unit plays and how far in, from the events and display time alone.
  - `scene.ts` sets a Three.js `AnimationMixer` to that pose each frame.
  - So pause, step and speed apply to animation too, and the frame rate changes nothing.
- **Pawns stay** for any model that is missing or still loading; monsters and summons were pawns until Workflow 3. A model without a rig is drawn static.

## Work and owners

| Work | Agent | Files |
|---|---|---|
| Rig kit: skeleton, binding, export, checks | `low-poly-artist` | `art/kit.py`, new `art/rig.py` |
| Clip library and clip previews | `low-poly-artist` | new `art/clips.py`, `art/preview.py` |
| Gimli rigged and animated: the pilot | `low-poly-artist` | `art/units/gimli.py`, `public/models/gimli.glb` |
| Tests from the spec | `spec-test-writer` | `test/animation.test.ts`, `test/models.test.ts`, `test/playback.test.ts` |
| Models in the client | `client-engineer` | new `src/models.ts`, `src/scene.ts` |
| Animation in the client | `client-engineer` | new `src/animation.ts`, `src/playback.ts`, `src/scene.ts` |
| Play-testing | `playtester` | none |
| Docs kept consistent | `design-keeper` | `docs/`, `CLAUDE.md`, `art/README.md` |
| The other 35 units | `low-poly-artist`, in batches | `art/units/*.py`, `art/mounts.py`, `public/models/*.glb` |

- Paths under `art/`, `public/`, `src/` and `test/` are in `packages/client`.
- The client-engineer loads the models this time. It follows the low-poly-artist's rules for loading: load once, give each unit a copy with its own materials, and fall back to the pawn.

---

## Workflow 1: the pilot

Agents share one checkout and run two at a time. Each keeps to its own files and none of them commits. The orchestrator reviews the whole change, runs `pnpm check`, then commits and pushes.

1. **Build,** in two lanes at once:
   - Art: the rig kit and clip library, then Gimli rigged with all seven clips, a contact sheet of each clip from Blender, and the README.
   - Client: the spec-test-writer writes the tests from the spec first. Then the client-engineer loads the models and builds `animation.ts` until those tests pass.
2. **Integrate:** a client-engineer plays Gimli's clips in the viewer and on the play page, and fixes what doesn't fit.
3. **Play-test:** the playtester plays both pages in a browser. It checks the models, Gimli's clips at every speed, pause and step, reduced motion, console errors, and smoothness with full boards.
4. **Fix:** what the playtester found, by owner (art or client).
5. **Docs:** the design-keeper checks the docs against what was built, and updates the status above.

**Done when:**

- `pnpm check` passes, and rebuilding every model changes no `.glb` but Gimli's.
- Gimli's `.glb` has the 16 bones, the seven clips and the limits in `viewer-spec.md` section 4, and the models test checks them.
- Both pages draw every unit as its model: Gimli animated, the rest static, and monsters and summons as pawns.
- Fights are the same as before apart from how the units look: the same results and the same event log.

## Review: Gimli

Before workflow 2, the user looks at Gimli in three ways: the contact sheets, screenshots from the viewer, and a page that plays each clip. Things to decide then:

- whether the clips read at game size, above all the strike, the cast and the death;
- how lively `idle` and `victory` should be;
- anything to change in the library before 35 more units use it.

The user approved Gimli and decided, from what the play-test found (`viewer-spec.md` sections 4 and 5 now say so):

1. **Facing:** a unit faces the way it goes while a step or dash moves it, and turns back to its target after, each turn taking 3 ticks. Facing the target throughout made 42% of steps run sideways or backwards.
2. **Cuts:** `attack`, `cast` and a dash's held stride start at full weight. The 3-tick fade blended away most of the chop's wind-up. Every other change still fades. With dashes that take time, the design has since dropped the held stride: a dash will run `move` from when it sets off (`viewer-spec.md` section 5).
3. **Death:** the sink and fade start halfway through the `death` clip, so a body is fading when another unit steps into its hex, which happened in a third of deaths. (The effects have since replaced the sink with shards at the same point: `viewer-spec.md` section 5, Effects.)
4. **Stun:** an attack or cast on the tick a stun starts plays before the stun shows.
5. **Size:** under 200,000 bytes, or 300,000 for Riders and Large units, which have more triangles and bones. (Workflow 4 has since raised them to 225,000 and 330,000, for its longer idles and victories.)
6. **Liveliness:** `idle` and `victory` stay as subtle as Gimli's. (Workflow 4 has since made them livelier, at the user's wish.)

## Workflow 2: the other 35

Starts once the user has approved Gimli. It runs as three workflows, each reviewed and committed before the next:

- **2a:**
  - The client takes the review's decisions: the spec-test-writer updates the tests, then the client-engineer builds them.
  - The mounts: the horse in `art/mounts.py` and Sharku's warg get their rig and gait, with Éomer as the reference rider, and Sharku, whose warg is built in his own script. The `mount_…` bone names go into `viewer-spec.md` section 4.
  - Batches: Hobbits (Frodo, then Sam and Merry), Gondor (Aragorn, then Boromir, Faramir and Beregond) and Dwarves (Balin and Dáin, after Gimli).
- **2b:** batches:
  - Hobbits (Pippin, Bilbo and Gollum, after Frodo);
  - Elves (Legolas, then Haldir, Elrond and Galadriel);
  - Istari (Gandalf, then Saruman and Radagast);
  - Orcs (Gorbag, then Grishnákh, Uglúk, Lurtz and Gothmog);
  - the Ringwraith with Rohan on foot (Éowyn and Háma);
  - Riders, after the mount (Gamling, Théoden, Khamûl and the Witch-king, following Éomer);
  - Large (Treebeard and Sauron).
- **2c:** the check:
  - The models test requires every unit to be rigged.
  - The client-engineer looks at full boards.
  - The playtester plays both pages, and what it finds is fixed.
  - The design-keeper updates the docs.

Each batch owns its own scripts and `.glb` files, rigs its reference model first (`art/README.md`) so the others follow it, and rebuilds only its own models (`pnpm models <ids>`).

The kit and the library stay as they are for models already rigged. A batch may add a style, or an option whose default gives what it gave before. It doesn't change what an existing style or the kit does: Gimli and every model rigged before it must rebuild byte for byte. The mount may add to the kit for riders on the same terms. Run 2c's fixes were the exception: they changed models already rigged, Gimli's attack among them, where the check found faults.

## Run 2c: the check

**Full boards.** The client-engineer checked both pages with full boards in headless Chromium. It draws WebGL in software (SwiftShader): at 1600×900 a frame waits about 79 ms on the 217 draw calls of 18 rigged units, and still 54 ms at 480×270. So its frame rate, 11 to 18 a second, says nothing about a real GPU. It compared the page's own work before and after instead, on the same machine:

| With 18 rigged units at 1× | Before | After |
|---|---|---|
| The client's own allocation on a frame between ticks | about 7 KB | none |
| JavaScript in a frame that swaps pawns for models | 43 to 85 ms | 14 to 23 ms |
| The longest task while models load | 32 ms | 6.5 ms |
| Models ready after the page opens | 2.2 to 2.4 s | 1.3 to 1.6 s |
| A restart: creating the units | about 14 ms | about 2 ms |
| A restart: looking up shaders | 12 ms | 0.1 ms |

- A frame takes about 5 ms of JavaScript, most of it Three.js's render (3.3 to 3.8 ms, nearly all of it the draw calls, since each model has its own materials). The play page's late fights, with 15 to 19 units, take 4 to 5 ms. After each frame the browser spends about 2.7 ms on style, layout and paint for the moving labels.
- Steady-state frame time didn't change measurably: before and after are within the machine's run-to-run noise of ±20%.
- Three.js's renderer, mixers and label renderer and the sim's ticks still allocate about 185 KB a frame at 1×, the sim about 20 KB of it. Garbage collection takes 0 to 0.5 ms a frame.
- The page's first frame still takes 90 to 120 ms to compile shaders. The first rigged model took another 40 to 50 ms, so the scene now compiles the models' shader ahead (`viewer-spec.md` section 4), though headless Chromium can't show the gain.

**Big models.** Heads stay below the label in every clip, and in `victory` the label rises clear of the weapon. Some attacks and casts raised a weapon into it, until the merge with star levels set the label clear of the highest point of `attack` and `cast` (`viewer-spec.md` section 4, Star levels). It clears heights, not what the camera sees, so with the camera zoomed right in a standard held behind a unit can still seem to reach it. Projectiles flew at a height of 0.9, over a Hobbit's head and into Treebeard's thighs; they now fly from chest to chest (`viewer-spec.md` section 5).

**Clashes.** `art/clash.py` joined the kit (`art/README.md`, Checking clashes). Run on Gimli and run 2a's 11 units, and judged from close renders, it found clashes that show at game size in nine clips. Six are fixed: Sam's and Boromir's attacks, Aragorn's cast, Dáin's stun and victory, and Faramir's victory. Three remained, Dáin's attack and cast and Faramir's stun, and were fixed after the run (Status above). Gimli's hits are all hidden.

**Between frames.** The play-test found fast blows swinging out of the hex between keyframes, which the viewer shows: Sauron's mace reached 1.43 from his centre. `finish()` now checks quarter frames as three.js poses them, and `fit(between=True)` or `tweened()` draws such blows in (`art/README.md`, Fitting clips to what a model holds). Those fixes, with new options on `smash`, `rally` and the drawn `shot`, changed 20 models, Gimli's attack among them. Every model stays within 0.94 of its centre on every whole frame. In all, run 2c changed the clips of 21 models and no geometry, so their triangles and sizes are as before.

**Play-test.** Both pages, with every unit rigged, showed no console errors, warnings or failed requests, and the same fight URL gave the same result every time. It found two older bugs in the client, both fixed: ending planning while dragging a unit hid the person's fight, and the HUD and players list showed the round's outcome while the fight still played (`game-spec.md` section 12, Fights).

---

## Retiming

The sim now lands a melee blow 0.22 s after its attack and an ability at the end of its wind-up, 0.35 to 0.6 s after its cast, striking or loosing again every 0.1 s for several hits, and a dash or charge sets off then (`sim-spec.md` sections 9 and 10.6). Every rigged model's `attack` and `cast`, 1★ and 2★, were retimed to them (`art/README.md`, The clip library, Timing):

- **The kit.** The styles keep their keys, and `made()` fits each style's attack and cast to the unit's timing, which `rig.timing()` reads from the sim's data. A melee attack draws back over its first 4 frames and lands the blow on frame 7; a shot still leaves on frame 3. A cast gathers slowly through its wind-up and strikes, looses or stamps at its own pace into its height, on frame 11, 12, 15 or 18; a dash or charge springs then, and `move` carries it on. `finish()` fails a clip that is off, and the models test checks the frames, written into each armature's extras, against the sim.
- **As built.** Melee attacks are 0.67 or 0.73 s, the blow on frame 7; ranged attacks as before, 0.6 s (Pippin's 0.67), the shot on frame 3. Casts are 0.97 or 1 s: at their height on frame 12 for the 0.4 s wind-ups, 11 for the four dashes (Grishnákh, Khamûl, Théoden, the Witch-king), 15 for Elrond, Radagast, Saruman, the Ringwraith, Treebeard and Sauron, and 18 for Gandalf and Galadriel; Legolas's Flurry looses again on 15, 18, 21 and 24, and Gorbag's Volley and Gollum's My precious strike again on 15 and 18.
- **Units that changed.** Gorbag's and Gollum's hits come every 3 frames, as the sim's do, where they had 4 and 5. Haldir's Lórien volley looses its three arrows together, so his cast is a heavy shot from the draw rather than three in a row. Sauron's `reap` and Treebeard's `heave` begin drawn back (`begin` 1), since easing in from rest put the mace and the boulder through their bodies. Treebeard's idle is 2.6 s rather than 3.0, to keep his longer clips within his size: 298,432 of 300,000 bytes, and his gear model 336,616 of 337,500.
- **Limits.** Every model builds without a warning: inside the hex and out of the ground on every frame and between them, under its size (Radagast's 199,460 of 200,000 bytes is the closest on foot), with its death low. The 3★ book models and the arena rebuilt byte for byte. The label clears the new attack and cast poses as before, since it is worked out from the clips as a model loads.
- **Clashes.** `clash.py` on the attack and cast of all 72, against the clips before the retime: the same clashes, as deep, on later frames, but for grazes of 4 to 7 mm as the clips ease in from rest (Gothmog's cast, Khamûl's and Sharku's attacks, Merry's cast), Gandalf's sword hand 7 mm deeper into his chest as he heaves the staff slowly up, and Radagast's bird 11 mm deeper into his head as it leaves his fist. Treebeard's hurled boulder still waits inside him until he tears up another.

## Blows that reach ahead

An `attack` or `cast` may reach 1.3 ahead, within 30 degrees of straight ahead, while every other clip keeps to the hex (`viewer-spec.md` section 4, Size). Its blows now use that room (`art/README.md`, Fitting clips to what a model holds):

- **The kit.** `fit()`, `kept()`, `kept_between()` and `tweened()` keep what the hands hold in an attack's or cast's room rather than the hex, measuring a point in the wedge ahead against 1.3 (`rig.measured()`), with the same margin inside it as `room` keeps inside the hex: 1.27 ahead, 0.92 elsewhere. The drawn `shot`, `flurry` and `heave` do the same. The build prints how far each model's attack and cast reach.
- **What changed.** 19 units' blows, 1★ and 2★ alike: those drawn in for the hex now reach 0.95 to 1.27 from the centre (1.28 for Grishnákh's stab since he was remade, The film look below), most of them between frames as a blade comes over the top or is lifted back past level, where they reached 0.92 to 0.94. Where an option only kept a blow in the hex it is gone, and the blow takes its style's own arc: Aragorn's chop and rally, Éowyn's chop, Khamûl's cut, the lift after Sauron's smash and Gorbag's fresh arrow. Merry's Barrow-blade and Grishnákh's Sneak lunge to the full stretch of the arm, more nearly level. Grishnákh and Radagast are fitted between frames too, where their stab and their pointed staff swung out past the side of the hex. Sauron's `drop` and `coil` stayed until his blow took `onto` (below); Sharku's `across` and `early` and Lurtz's `wide` stay, since without them the blow or the arrow still swings out past the side of the hex.
- **Judged on the board.** A melee attack lunges 0.52 at its blow, so the blades that reach 1.03 to 1.08 ahead on the blow's frame (Éowyn and the Ringwraith, and Grishnákh until he was remade) go about 0.1 into a Man in the next hex, and the chops that reach 1.11 to 1.12 between frames cut down through his head and shoulder on the way to the ground: they read as hits, so `kit.AHEAD_REACH` stays 1.3. Since he was remade, Grishnákh's knife reaches 1.28 and goes about 0.3 into the Man (The film look below). Casts don't lunge, so Éowyn's riposte, at 1.19, stops short of the foe's face.
- **Gear pieces.** Three 2★ pieces cut down or bent for the hex were looked at again (`art/README.md`, Gear models). The Ringwraith's sword stands almost upright, a little back, where it leaned back over its shoulder: the Black Breath thrusts its point at the foe's face in the room ahead, and its death turns the arm up by up to 74 degrees to keep the point out of the ground, so it flings the sword out to its side as it sinks. Khamûl's lance and Treebeard's crown gain less, since what held them in was out to the side, outside the wedge ahead: the lance's point stays where the sword's is, since 10 cm further drew his arm in by up to 58 degrees as he charges, so it reads as a lance by its make (a slim head, a tapering shaft and a pennon in the team colour) and is 5 cm longer at the butt; and the crown's shoots from his head keep their full size, swept back 40 degrees, and its boughs 0.85 of theirs, where both were 0.8, kept in by his heave and his death. None of the three grows less at 2★, since none reaches further as it stands. Treebeard's crown has since given way to two young boughs from his shoulders (The film look below).
- **Sauron's blow on the foe.** His `smash` came down steep by his right knee, 0.65 from his centre, so with the lunge it stopped about 0.7 short of a foe in the next hex. With `smash`'s new `onto` it comes down before him by his middle, inside the wedge ahead, and its head lands on the head and shoulder of a Man there on frame 7: 0.85 ahead of his centre, 1.37 with the lunge, its front 1.57. It reached 1.26 between frames 6 and 7, it no longer needed `drop` and `coil`, and his right pauldron had its front rivet back (`art/README.md`, The Large units). `clash.py` found nothing, as before, in his 1★ and 2★ models. Remade after the films, he has spiked pauldrons without rivets, the head is 0.91 ahead and 1.30 up on frame 7, the blow reaches 1.29, and `clash.py` finds his fist 12 mm into his helm's hull on frame 6 (The film look below).
- **Checks.** Every model builds without a warning. `clash.py` on the attack and cast of the 19 finds the same clashes, within a few millimetres, or fewer: Aragorn's fist no longer goes into his head as the chop and rally come over (until his remake gave him hair that hangs by his cheek, The film look below), nor Éowyn's into her hair, Haldir's string no longer brushes his head as he nocks, and Merry's and the Witch-king's grazes are gone. Gimli's attack is among those that changed: his axe comes down as far as 0.99 ahead between frames 6 and 7, where `tweened()` had drawn it in to 0.94, so his `.glb` is no longer byte for byte as it was. No geometry changed, so the triangles are as they were, and the files' sizes are within 4 bytes of what they were.

## Ranged attacks that read

The ranged units' attacks barely read at the game camera's distance: the drawn shot's frames 0 to 3 were nearly the same and its loose a twitch, and `point` and `bolt` lifted a staff or a hand without a thrust at the foe. Their styles now wind up from frame 0, which plays at full weight, loose decisively on frame 3, hold the follow-through and recover to where idle starts, with the shot still on frame 3 and the clips as long as they were (`art/README.md`, The clip library):

- **The drawn shot** (Faramir, Haldir, Lurtz, Legolas, Gorbag) takes `jolt`, 1 for an attack and 0 for a heavy cast's shot, which is as it was. From frame 0 the string is drawn 0.2 more of its travel (`JOLT_DRAW`), the bow raised and pushed out and the body crouched and leaning into it; on the loose the body jolts back, the bow arm kicks up as the bow rolls 32 degrees forward over it, the drawing hand flies well back and out to its side (Legolas's and Gorbag's out from under the chin), the head follows, and all of it is held a frame longer before the hand fetches the next arrow.
- **`point`** (Gandalf, Saruman, Radagast) draws the staff back over the shoulder with the body rocked back on frame 0, swings it most of the way over by frame 2, and thrusts it out at the foe on frame 3, 55 degrees from upright where it was 38, the hand pushed 0.3 of the arm ahead (`thrust`), the body lunging in (`lunge`) and the other hand flung back. Turned 18 degrees across the front, its head stays in the wedge ahead, and swinging over before frame 2 keeps it in its room between frames.
- **`bolt`** (Elrond, Galadriel) draws the hand back behind the shoulder, the body turned away and rocked back, and punches it out on frame 3 with the arm straight, the shoulder driven after it by the lunge and the other hand flung back (Elrond's keeps his staff planted).
- **`pelt`** (Pippin) already read: unchanged.
- **The muzzle.** Each ranged style names where its shot leaves, and the export writes it into the armature's extras as `muzzle`, in the client's frame (`viewer-spec.md` section 4, Rigs and clips), for the client to fly its projectiles from: the arrow's rest on the bow, the staff's head, the palm or the light, and the stone in the fingers. All 22 rigged ranged models carry it, 1★ and 2★.
- **Checks.** Every model builds without a warning; Radagast's 1★ is 199,492 bytes of 200,000. `clash.py` on the attacks finds what it found before, within a few millimetres, but for drawing hands at the chin or chest a frame or two longer as the draw deepens (Haldir 13 mm on frames 0 to 2, Legolas 6 to 9 mm on frame 2, 4 to 5 mm since he was remade), which close renders show at the chin as built, and Gandalf's beard over his fist on Glamdring's hilt as he lunges (39 mm, frames 2.5 to 3.5, where it took 9), which renders show hidden behind the beard. The test of the models' extras passes.

## The film look

The 19 units whose models were furthest from their film versions were remade after the films' costume and creature design, never an actor's likeness: Aragorn, Boromir, Legolas, Éomer, Frodo, Sam, Merry, Pippin, Gollum, Balin, Dáin, Treebeard, Sauron, Lurtz, Uglúk, Gothmog, Gorbag, Grishnákh and Sharku. A study built three designs of each (`art/film-study/`), the user picked one, and its rollout (`art/film-study/ROLLOUT.md`) made the pick each unit's 1★ model, with its 2★ gear model on it and its 3★ book model restyled to the same look, the book moment kept (`viewer-spec.md` section 4, Star levels).

- **Rigs.** Each 1★ model keeps its people's rig and styles, and each 2★ the 1★ model's rig, its clips key for key. Frodo lost his `cape` bone with his cloak, and Sauron his `robe` and `cape` with his robe and cape: he has the 16 bones, and his clips need neither `robed()` nor `draped()`. A few clips changed with the bodies: Balin's chop comes down across his front (`out` −45, `steep` 20, `wide` 0.4, `clear` 0.6), Gothmog's hunched chop is led by the elbow (`elbow` 0.25), Grishnákh droops as he is dazed (`droop` 0.4) and Pippin's empty left hand falls by his knee as he dies (`dropped`).
- **Gear.** Sam's piece is now his elven cloak, since his 1★ wears none, and Treebeard's is two young boughs growing from his shoulders. The other pieces were fitted to the new bodies: Gorbag's helm without the scalp-lock, Grishnákh's bandolier over his harness, Legolas's quiver between his knives, Sauron's haute-pieces clear of his helm, Gollum's rope in a darker grey and Pippin's blade in his new fist (`art/README.md`, Gear models).
- **Reaches.** Grishnákh's longer arms take his stab to 1.28 on frame 7, within the 1.3 ahead; with the lunge it goes about 0.3 into a Man in the next hex. Gothmog's hooked blade reaches 1.11, Uglúk's cleaver 1.02, Treebeard's swat 1.05 and Sauron's mace 1.29 (`art/README.md`, Fitting clips to what a model holds).
- **Clashes.** `clash.py` on the 1★ and 2★ models, against what `art/README.md` had for them, finds hands meeting the new hair and faces: Aragorn's sword fist at the hair by his cheek (up to 45 mm into his head's hull), Legolas's drawing hand at his braid (7 mm), Dáin's fists at the braided tusks of his moustache (up to 18 mm), Sharku's blade fist at his big right ear (up to 26 mm) and Boromir's horn at his lips (up to 10 mm). Sauron's fist goes 12 mm into his helm's hull, and Lurtz's arrow up to 95 mm into his chest as he falls and his bow fist up to 61 mm into his chest plate's hull as he is dazed, since `fit()` draws it in for the longer bow. Gollum, Grishnákh and Uglúk have none. `art/README.md` gives the frames.
- **Checks.** Every model is within its budget and size limit, and the models test passes.

## Workflow 3: monsters and summons

The user gave the go-ahead on 25 November 2026 for models of the PvE monsters (`data/monsters.ts`) and the two summons (`data/units.ts`, `SUMMONS`), and decided five things:

1. **Rig kinds:** a figure on foot or Large keeps the 16 bones; a beast with no rider, the warg and the Mûmak, has a mount's bones, driven by the beast half of the mounted clips; the Watcher has tentacle chains and clips of its own (`viewer-spec.md` section 4, Rigs and clips).
2. **No `cast` without an ability:** the goblins, goblin archers, wargs and both summons never cast, so their models have six clips, and the client plays a model with all the clips it needs.
3. **Livery:** each monster wears a colour of its own, in `livery.json` as a unit's is; summons wear their faction's (`viewer-spec.md` section 4, Livery).
4. **The hex:** Large monsters keep to the hex and the room ahead of it as every unit does, for now. The Mûmak is stylised to fit.
5. **Rigged from the start:** every monster and summon is rigged as it is built, none static first.

Monsters are always 1★, so each has one script, `units/<id>.py`, and no gear or book model. Their looks are in `viewer-spec.md` section 4, Models, drawn from the books.

| Run | What | Owner |
|---|---|---|
| 3a | The rig kit reads monsters' and summons' timing (a monster's range from its own stats, its ability from `data/monsters.ts`; summons are melee and have none) and builds a model without `cast`; the goblin and goblin archer from one script, the archer with a bow; the Orc grunt, of Gorbag's family; the Eye's Nazgûl, built on the Ringwraith | `low-poly-artist` |
| 3a, alongside | The client loads monsters' and summons' models (summons were always pawns), plays a model without `cast` for a monster or summon with no ability, and colours monsters' livery from `livery.json`; tests | `client-engineer` |
| 3b | The warg, with Sharku's warg moved into a shared module and a beast style in the clip library from the mount half of the mounted clips; the Cave Troll, Large, on Treebeard's pattern | `low-poly-artist` |
| 3c | The Balrog: fire as faceted emissive faces, the whip's cone in its cast's room ahead | `low-poly-artist` |
| 3d | The Mûmak, a Large beast whose Trample dashes; the Watcher, its pool and tentacles | `low-poly-artist` |
| 3e | The check: every PvE round's board and full boards with summons, `clash.py`, a play-test of the PvE rounds | `low-poly-artist`, `playtester` |

After run 3e the user kept the models as they are: the Balrog and the Watcher stay ranged, at range 2; the Eye's Nazgûl keeps the Nazgûl's black and its red eyes; the warg keeps its coat; and the Mûmak keeps its low howdah and its crimson.

On 26 November 2026 the user had the Balrog rebuilt after the films, from five static concepts: a hunched, horned demon of cracked lava hide with wings raised behind it, digitigrade legs and a tail, rigged on the same Large-figure rig with the same seven clips and timing, and three bones more, `tail_1` to `tail_3` (`art/README.md`, Balrog).

Since then the film look (above) remade Sharku with a warg of his own in his script, so `beasts.py` keeps the warg he rode before for the riderless one alone.

The runs that change the rig kit or the clip library go one at a time, since they share `rig.py`, `clips.py` and `kit.py`, and every roster model must still rebuild byte for byte after each.

## Workflow 4: idle and victory in character

The library's `idle` (`ready`, a breath and a shift of weight) and `victory` (`raise`, the weapon thrust up) were as subtle as the Gimli review chose. At the user's wish they were remade, livelier, in two studies:

1. **Gimli, five ways** (`art/anim-study/`): bold, swagger, berserker, bounce and warden, played side by side on a page. The user chose **Berserker**: a low, wide crouch bouncing on his toes, axe cocked and shield up; then a roar with the arms flung wide that shakes him, the axe beaten twice on the shield, and raised.
2. **Every unit, two ways** (`art/anim-study/roster/`): A, the Berserker carried over to the unit, and B, the same energy in the unit's own way, written by six artists in parallel, one group of units each. The user chose **B for every unit**.

Each unit's B is now its `idle` and `victory`, in a module of its own in `art/character/` (`art/README.md`, Idle and victory), which `Rig.build()` takes where the unit's script gives none. The 36 1★ models rebuilt byte for byte as the study built them, their 2★ gear models with them; the monsters and summons keep the library's. An idle may now last up to 4 s and a victory up to 3 s, and the size limits rose by about a tenth to hold the longer clips (Risks below; `viewer-spec.md` section 4, Limits).

A victory longer than a second needed the client to play it out: units' clips now follow a pose time that runs on after the fight's afterglow, while the finished fight stays on screen through its results (`viewer-spec.md` section 5, Animation).

The shop's portraits, which had been posed 0.4 s into each unit's `idle`, now draw the model in its rest pose, so they no longer change with its clips (`viewer-spec.md` section 4, Portraits).

Still open: what reads weakly at the game's camera, which the study's README records: the crouch under a robe, Khamûl and the Witch-king black on black, and Riders whose two victories both rear.

## Shelob

Roster slice D brings Shelob, the first unit that is neither a figure nor a rider: a huge spider, Large, a Mordor Burglar at 5-cost (`design.md` section 5). Her look, bones and clips are in `viewer-spec.md` section 4 (Models, and Rigs and clips); `art/README.md` (Roster slice D) says how she is built. The Watcher in the Water was the precedent: a creature of its own shape, with clips all its own (Workflow 3, run 3d).

1. **Her rig, on the Watcher's kind, `'large-creature'`:** `root`, `body`, `fang_l` and `fang_r`, `abdomen` and `sting`, and eight legs of three bones, `leg_<n>_<k>_l` and `leg_<n>_<k>_r`: 30 bones, within a Large unit's 32. The plan was a kind of her own, `'large-spider'`, but the creature's kind already takes a script's own bones and clips, rigid binding and the checks in `finish()`, so the kit needed nothing new, and every model rigged before her rebuilds byte for byte. What a spider needs that the Watcher didn't, placing a leg by its claw, is IK in her script (`units/shelob.py`): each leg's foot laid along its line to the claw, its femur and tibia reaching the ankle, its knee bent the pose's way.
2. **Her clips, all her own,** in her script, timed from the sim's data as every unit's are (`rig.timing()`): the blow of her `attack` on frame 7, as a melee unit's; her `cast`, the sting driven forward from her curled abdomen, at its height on frame 15, Sting of Shelob's 0.5 s wind-up; a scuttling `move` of two sets of four legs, one cycle a hex; a `death` that curls her legs under and beside her, ending 1.11 tall in the hex. Her `idle` and `victory` are in her character (Workflow 4), a crouch that tests the ground leg by leg and a rearing drum of her forelegs.
3. **Her room:** her legs splay to 0.88 as she stands and keep to the hex in every clip, on frames and between them, and her fangs reach 1.05 into the room ahead in her `attack`. Her long legs set the limits: her body can rise only about 0.2 before her knees leave the hex, so her cast rears her and raises her first two pairs of legs, lifting her abdomen against her rear before it swings under her, and its sting reaches 0.93, the edge of her hex, rather than into the room ahead (`viewer-spec.md` section 4, Rigs and clips).
4. **Gear and book models:** her 2★ on her rig, with the leavings of her prey in her web; her 3★ static, that model posed on her rig rearing over a bundle in her cords, with her eyes lit brighter. Both are proposals for the user, as slice C's 2★ and 3★ designs were.
5. **Checks:** her 1★ at 314,308 bytes of 330,000 and her 2★ at 356,784 of 371,250; the models test with her bones (`viewer-spec.md` section 7); `clash.py` taught a creature's body (`--chest-on=body`), checking her legs against her body and abdomen and her sting and abdomen against her legs (`art/README.md`, Roster slice D); her portrait framed by hand, since she has no `hips` or `head` bone (`viewer-spec.md` section 4, Portraits). Still to do: a play-test in the viewer's `lair` preset and on the play page, once the client's slice D work is in.

| Run | What | Owner | Done |
|---|---|---|---|
| D1 | Shelob's 1★ on the creature's rig with her seven clips, idle and victory in character, livery, portrait | `low-poly-artist` | yes |
| D1, alongside | The models test for her bones; the client plays her as any rigged model, so it needs nothing for her rig | `low-poly-artist` | yes |
| D2 | Her 2★ gear model on her rig and her 3★ book model, for the user to confirm; the check and a play-test | `low-poly-artist`, `playtester` | the models and the check; the play-test is to do |

## Risks

- **Blender versions** export differently. Keep to 4.5 LTS. The models test checks the committed files, since CI can't rebuild them.
- **Blows in step with the sim.** A melee blow lands 0.22 s after its attack and an ability at the end of its wind-up, 0.35 to 0.6 s after its cast (`sim-spec.md` sections 9 and 10.6), and the clips strike then (Retiming below). The kit reads the times from the sim's data, so a changed wind-up or blow delay needs only a rebuild, and `finish()` fails a clip that is off; the models test checks the committed files against the sim. A wind-up of more than 0.6 s, or a multi-hit ability with more hits, would leave a cast less room in its second (`LONGEST`).
- **Fast attackers,** with stacks, attack up to about 2.5 times a second, faster than an attack clip lasts. Each attack restarts the clip, so every one still shows its strike.
- **Room in a hex.** Death clips end low rather than lying full length. A fast blow can swing out of the hex between two frames that are both inside it, since the viewer turns each bone the short way round from one frame to the next. `finish()` checks between frames too, and `fit(between=True)` or `tweened()` draws such blows in, with options on the blows where that wasn't enough. No rigged model reaches outside the hex now, on frames or between them. Since then an `attack` or `cast` has more room ahead, up to 1.3 from the centre within 30 degrees of straight ahead, while every other clip keeps to the hex (`viewer-spec.md` section 4, Size), and `finish()` checks each clip against its own room, and `fit()`, `tweened()` and the styles that keep what the hands hold in their room keep an attack or cast in it, so 19 units' blows now reach ahead (Blows that reach ahead above). A 2★ model grows by how it stands, not by its clips, as the user chose, so its clips may reach up to 10% past their room (`viewer-spec.md` section 4, Star levels). Capped by its clips, as it was before, 28 of the 36 gear models grew about 2% at most, since most clips come near the hex's edge to the side or behind, in `move`, `stun` and `death` as well as in blows; now 21 grow the full 10% and the other 15 by 1 to 10%.
- **Size and speed.** A rigged model stays under 225,000 bytes, or 330,000 for Riders and Large units, and a rigged gear model under 253,125 or 371,250, with one mixer per unit (raised by about a tenth in Workflow 4, for its longer clips). Run 2c checked full boards with software WebGL only, so how smooth they are on a real GPU is still to check (Later).
- **Robes to the ground.** Gandalf, Saruman, Radagast, Galadriel, Elrond and the Ringwraith wear robes that would glide when the legs run, as Sauron did until he was remade in plate, since a part follows one bone. Each robe is in three pieces: the chest on `spine`, the skirt on `hips`, and the robe below the knees on a bone of its own, `robe`, hanging from `root`. `robed()` moves that bone after the hips, keeps it hanging upright, and twists it and lifts its hem with the knees, so the stride shows through it (`art/README.md`, The Nazgûl). Gandalf's cloak is split the same way. Khamûl's and the Witch-king's robes split only at the waist, since mounted clips don't move a rider's legs.
- **One checkout.** Agents keep to their own files, rebuild only their own models, and only the orchestrator commits.

## Later

- **Smoothness on a real GPU.** Someone, the playtester or the user, plays both pages with full boards on a machine with a GPU. Run 2c only had software WebGL, and so did the 2★ play-test, in which rigging the 2★ models cost about 5 to 7% of the frame rate and 1.5 to 2.3 ms more of the main thread a frame.
- **The 3★ book models,** still to rig. They stay static for now, as the user chose.
- **An attack cut short by a cast.** The swing doesn't hold the attacker (`sim-spec.md` section 9), so an `attack` one or two ticks before a `cast` is cut short by it, and its blow lands unseen. Which clip should win is for the user. Run 3e raised it with a stun during a wind-up, which the sim then let go off, so a cast could land while its model stood dazed; that is settled, since a stun in a wind-up now interrupts the cast and `stun` takes over from it (`sim-spec.md` section 10.6, Interrupts; `viewer-spec.md` section 5, Animation).
- **Cross-fades out of the room.** Each clip keeps to its room, but a cross-fade between two, or a hit-stop's catch-up, can take a Large model a little past it for a tick, or up to 3 cm into the board (the Mûmak from `move` into `idle`).
- Reactions to hits, a second attack, and channelled casts.
