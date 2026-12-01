# Roster study: Berserker idles and victories for every unit

The first study (`../README.md`) tried five styles of `idle` and `victory` on Gimli, and the user chose **Berserker**: a low, wide crouch, bouncing on his toes, axe cocked and shield up, eyes darting; then a roar with the arms flung wide that shakes him, the axe beaten twice on the shield, and raised. This study takes that direction to every unit of the roster, with two options each for the user to choose from. Nothing here changes the game: the client still loads `public/models/`.

## The two options

Both options have the Berserker's energy: an idle that is plainly ready to fight, never a polite breath, and a victory that is a big, readable moment of two or three beats, seen at the game camera's distance. Neither is subtle.

- **A, Berserker:** Gimli's Berserker (`../study_clips.py`, `berserker_idle` and `berserker_victory`) carried over to the unit, fitted to what it holds and how it is built: the crouch, the bounce, the weapon cocked, the roar with the arms flung wide and the shaking, then a signature strike of its own in place of the axe on the shield (a blade struck on a shield or a bracer, a staff slammed on the ground, a bow brandished, a mount rearing as its rider roars), and the weapon raised to finish.
- **B, In character:** the same energy in the unit's own way, from who it is in the books and the films: Sam's grit, Pippin's cheek, Gandalf's command, Legolas's poise, Gollum's glee, Sauron's menace, an Orc's jeer, Treebeard's slow rage, a Rider's charge. A different idle and a different victory from A, not A with other numbers.

Gimli's A is the Berserker as chosen.

## How a unit's options are written

Each unit has two files here, written for this study:

- `clips_<id>.py`: `OPTIONS = {'a': {'idle': spec, 'victory': spec}, 'b': {...}}`, each spec as `Rig` takes it: a style's name with options, or a function of the rig that returns a `Clip` (`../../clips.py`). A unit whose script fits or wraps its clips (`fit()`, `tweened()`, `both_hands()`, `hanging()`, `resting()`, `robed()`, `swaying()`, `draped()` in its `units/<id>.py`) wraps its new clips the same way, so a haft held in both hands, a robe, a staff stood on the ground or a beard keep working. A new clip function can be written here or borrowed from `../study_clips.py` (its helpers `bob`, `bump`, `feet`, `axe_up` and `shield_at` work on any figure's rig).
- `notes_<id>.json`: `{"a": {"name": ..., "idle": ..., "victory": ...}, "b": {...}}`, a short name for each option and one sentence each on what its idle and its victory do, as the page shows them.

`build.py` builds the unit with one option's `idle` and `victory` and its other five clips as they ship. For this study an idle may last up to 4 s and a model may be 30% over its size limit; a victory may last up to 3 s, as the client now allows (`docs/viewer-spec.md` section 4).

## Rules for the clips

- `idle` loops and ends where it starts; `victory` plays once and ends on a held pose. `finish()` checks both.
- Keep within the room: no warnings about the hex or the ground in `build.sh`'s output, apart from what the shipped model already has.
- Clashes: `check.sh <id> <chest material>` runs `../../clash.py` on today's model and both options. An option should clash no deeper than today's model does in its other clips, and close renders should show nothing through the body or head at game size.
- Mounted units move their mount as well as their rider (the `Steed` styles in `../../clips.py`: `saddle`, `rear`). Large units keep their weight: big, slow beats rather than a bounce.
- Lengths: idle 1.5 to 4 s, victory 1.5 to 3 s.

## Commands

- `./build.sh <id> ...` builds both options of each unit named into `models/<id>-a.glb` and `models/<id>-b.glb` with Blender 4.5 LTS, printing the clips, the size and any warnings.
- `./check.sh <id> <chest material>[,<material>...] [--targets=...]` checks clashes, next to today's model.
- `blender --background --factory-startup --python-exit-code 1 --python ../../preview.py -- models/<id>-a.glb <out dir> --clips=idle,victory --size=180` renders contact sheets (`--frames=` picks frames). Add `--livery=#rrggbb` with the unit's colour from `manifest.json`, since `<id>-a` is no unit's name and would get the default livery.
- `python3 manifest.py` writes `manifest.json` for the page, `index.html`, which plays today's model and both options of the unit picked.

## Where it got to

All 36 units have both options, built by six artists working in parallel, one group each: the Dwarves and Hobbits, the other Hobbits with Gollum and Gondor, the archers with Rohan and the Ringwraith, the Istari and Elves with Treebeard, the Orcs with Sauron, and the Riders. Every model rebuilds from its `clips_<id>.py` byte for byte, with no warning about the hex or the ground, and no option clashes deeper than its unit's shipped model does in its other clips. Some clip helpers are shared between units, so a file can't be dropped on its own: the Hobbits' and Dwarves' in `clips_frodo.py`, the archers' in `clips_faramir.py`, the staff-holders' in `clips_gandalf.py`, and the Riders' in `clips_eomer.py`.

What the chosen options will need before they ship:

- **Bytes.** Longer clips cost about 8 to 10 KB a second on a Rider or a Large unit, and a little less on foot. 18 units have an option over their real limit, within this study's 30%: on foot, the B options of Merry, Beregond, Gorbag, Haldir, Faramir, Balin, Lurtz, Bilbo, Legolas, Dáin, Saruman, Gothmog and Gandalf (201 to 216 KB of 200), and both of Radagast's (207 and 221 KB); Éomer's B, both of Théoden's and both of Gamling's (up to 322 KB of 300); and both of Treebeard's (313 and 317 KB of 300). Shorter idles, raised limits or compressed animation would bring them in.
- **Readability at the game's camera.** Under a robe or gown the crouch barely shows, so the casters' Berserkers read through the bounce, the arms and the staff. Khamûl and the Witch-king are black on black. A staff or long weapon tipped towards the front nearly vanishes down the camera's line of sight, so the idles tip them out to the side. The Riders' A and B victories both rear, told apart by the rider's gesture.
- **Fit.** Faramir's and Haldir's Berserker idles hold the string a fifth off full draw rather than at half draw, which put Faramir's hand through his face; Dáin's hammer is beaten on his forearm plate, since one-handed it can't reach the ground in the hex; Balin's banner waves only a little, for the same reason.
