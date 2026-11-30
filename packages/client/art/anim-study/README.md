# Animation study: livelier idle and victory

Gimli's `idle` and `victory` in five styles less subtle than the library's `ready` and `raise`, as a proof of concept, for the user to choose a direction from before any other unit gets one. The Gimli review decided that `idle` and `victory` stay "as subtle as Gimli's" (`docs/animation-plan.md`, Review: Gimli); this study tries the other way. Nothing here changes the game: the client still loads `public/models/gimli.glb`.

Open `index.html` through any static server in this folder, such as `python3 -m http.server`. It plays today's Gimli and the five styles side by side, in step, with the client's lights, livery and 1★ trim. Its modes are the idle loop, the victory, or the fight's end: two seconds of idle, then the victory fading in over 3 ticks as the viewer does (`docs/viewer-spec.md` section 5, Animation). Each stage has a strip that shows its victory against the second the game shows a finished fight today.

## The styles

| Style | `idle` | `victory` | `.glb` |
|---|---|---|---|
| Today | `ready`, 2.4 s: two breaths and a slight shift of weight | `raise`, 0.8 s: a dip, the axe thrust up and held | 182.1 KB |
| Bold | 2.4 s: `ready` turned up, deep breaths, a big shift of weight, a look round | 1.6 s: a crouch, a leap with the axe up, the axe pumped twice, the shield arm flung wide | 188.3 KB |
| Swagger | 3.0 s: the axe on his shoulder, chest out, rocking on his heels, the axe hefted twice | 2.2 s: the axe planted head down to lean on, a hand on his hip, a belly laugh | 194.9 KB |
| Berserker | 1.6 s: a low, wide crouch, bouncing on his toes, axe cocked, shield up | 2.2 s: a roar with the arms flung wide, the axe beaten twice on the shield, raised | 186.3 KB |
| Bounce | 2.0 s: a springy bob, rolling side to side, the axe and shield swinging | 2.2 s: a hop, the axe twirled twice at his side, a hero's pose | 189.6 KB |
| Warden | 3.2 s: the axe stood head down by his boot, a slow look across the field, a knock of the axe | 2.4 s: three stamps with the axe thrust up on each, a war cry | 201.0 KB |

## What the chosen style would need

- **Time to play.** The finished board stays on screen through the results and the wait for the other fights, until the fight step ends: at least 7 seconds, since the step is the round's longest fight plus 7 (`docs/server-spec.md` section 5.3). But the fight's display time stops 30 ticks after its end (`AFTERGLOW_TICKS` in `src/playback.ts`), and the clips follow it, so every unit freezes in the pose it has reached a second after the end: today's 0.8 s victory has finished by then, and every new one, 1.6 to 2.4 s, would freeze part way. So the client would have to keep the units' animation running after the fight ends while the fight itself stays stopped, which also lets a victory play at its own pace when the fight was watched at 2× or 4×; and `rig.LENGTHS` would allow a longer `victory` (0.5 to 1 s today). The results panel stands over the middle of the board while it is open, so it hides some of the winners.
- **Bytes.** Longer clips are bigger files: 4 to 19 KB more than today. Warden is over Gimli's 200 KB limit, and units already near their limit, such as Treebeard (292 of 300 KB), have no room for more. Rolling a style out needs the limits raised or the animation compressed.
- **Clashes.** `../clash.py` finds the axe hand 2 to 4 cm into the mail in Swagger's and Berserker's idles and Berserker's beats on the shield, and the shield hand 2 cm in during Warden's stamps. Shipped Gimli's attack and cast have deeper ones that his mantle and beard hide, so these are judged on the page, not by the check alone. Bold and Bounce have none.
- **The other units.** Each style here is written for Gimli's axe and shield. The chosen one becomes library styles with options, as `ready` and `raise` are, and each unit picks or adapts it.

## Files

- `study_clips.py`: the five pairs of clips, as clip styles (functions of the rig).
- `build_gimli.py`: builds Gimli with one style's `idle` and `victory`, his other clips as they ship. It widens `rig.LENGTHS` and Gimli's size limit for its own build only.
- `build.sh [style ...]`: builds the models into `models/` with Blender 4.5 LTS.
- `check.sh [style ...]`: runs `../clash.py` on the study's clips, one line per clip with a clash.
- `models/`: the five built models and `gimli-today.glb`, a copy of the shipped `public/models/gimli.glb`.
- `index.html`: the comparison page.
