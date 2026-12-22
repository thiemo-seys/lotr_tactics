# Models

The game's 3D models of units, monsters and summons, in the Faceted style. Each model is a Blender 4.5 LTS script that exports a glTF binary to `packages/client/public/models/<id>.glb`, named by its id in `packages/sim`. The scripts are the source. The `.glb` files are committed, because CI and other machines don't have Blender. The client's pages load them, with a 2★ `<id>-2.glb` and a 3★ `<id>-3.glb` when they exist (Star levels below), and play a rigged model's clips from the fight's events (`packages/client/src/models.ts` and `animation.ts`). `packages/client/test/models.test.ts` checks the committed files.

`docs/viewer-spec.md` section 4 is the spec: the look, the heights, each clip's room, livery, trim, the bones, the clips and their timing, the limits and the star levels. This file doesn't repeat it. It says how the scripts meet it, how to check them, and why models are built as they are.

- `kit.py`: what the models share: the authoring colour of the `team` material, the budgets, the palette, materials, the geometry helpers, `bone()` to bind parts to a bone as they are made, and `finish()`, which joins, checks and exports a model, with its rig if it has one. Its helpers pose parts built upright: `lean()` forward, `turn()` sideways and `stoop()`, a bend that grows with height.
- `rig.py`: the rig kit (Rigging below): the 16 bones every model has, joint marks, what a hand holds, the IK that poses arms and legs, and the armature, clips, checks and export that `finish()` adds for a rigged model, and `Mount`, the bones a rider's mount adds to its rig (Riders and mounts below).
- `clips.py`: the clip library (The clip library below): the seven clips as keyframes worked out from a rig's proportions, in styles a script picks, for figures on foot, for riders and their mounts, and for beasts with no rider.
- `book.py`: works out a 3★ model's book pose from its two builds (Book models below).
- `mounts.py`: the horse the Riders sit on (all but Sharku, whose warg is in `units/sharku.py`). `horse()` returns where the rider sits, where his feet hang and where the reins start; `units/eomer.py` shows how to seat him. With `rigged=True` it binds its parts to its own bones and returns its `rig.Mount` (Riders and mounts below).
- `beasts.py`: the warg that runs riderless in the Moria warband (`units/warg.py`); Sharku's own is in `units/sharku.py`. `warg(materials, ...)` builds it on its own bones (`mount_…`, with a biting `mount_jaw`) and returns a `Warg`: where a rider sits, where a rein is tied, and its `rig.Mount`. Its options (`turn`, `lower`, `neck`, `tail`, `back`) make the wild one.
- `preview.py`: renders a model with Cycles for review, or a rigged model's clips as contact sheets (Previewing below); `--livery=#rrggbb` tries a colour that isn't in `livery.json` yet.
- `livery.py`: each unit's livery colour for `preview.py`, from `packages/client/src/livery.json`, which the client reads too; `python3 livery.py <model.glb>` prints a model's unit and colour.
- `clash.py`: checks a rigged model's clips for what its hands carry passing through its head or its chest (Checking clashes below).
- `build.sh`: what `pnpm models` runs (Building a model below).
- `character/`: each unit's idle and victory clips, chosen in the two `anim-study/` comparisons, and in `book/` its 3★ model's.
- `strike-study/`: the Orc grunt's Heavy chop and two alternatives.
- `units/`: three scripts per unit, named by its id: `<id>.py`, `<id>-2.py` and `<id>-3.py`, one for each star level. Gimli (`gimli.py`) is the reference model and the reference rig, and each people has one that the others follow: Frodo for Hobbits, Legolas for Elves, Aragorn for Gondor, Éomer for Rohan, Gandalf for the Istari, Gorbag for Orcs and the Ringwraith for the Nazgûl. Monsters and summons have one script each, `<id>.py`, since they are always 1★ (Monsters and summons below).
- `arena.py` and `arenas/`: the arenas the board stands in (Arenas below).
- `arena-study/`, `style-study/`, `star-study/`, `film-study/` and `aragorn-study/`: the studies that built the arenas after the ruins and Aragorn's model, and chose the style, how star levels show and the film look of 19 units, kept as they were, each with its README.

## Star levels

A unit shows its star level on its model (`docs/viewer-spec.md` section 4, Star levels), so each unit has three scripts:

- `units/<id>.py`, its 1★ model. Its fittings, such as buckles, clasps, sword guards and the horse's browband, use `trim_material()`, which the client colours iron, silver or gold by star level.
- `units/<id>-2.py`, its 2★ gear model: the 1★ model with one piece of gear added (Gear models below). Its budget is `GEAR_BUDGET`, `MOUNTED_GEAR_BUDGET` or `LARGE_GEAR_BUDGET`.
- `units/<id>-3.py`, its 3★ book model. The moment, its scene, pose and props, comes from the books. The unit wears the same look as at 1★, so for the 19 units remade after the films (`film-study/`) its hair, face, build and costume are the films'. Its budget is `BOOK_BUDGET`, `MOUNTED_BOOK_BUDGET` or `LARGE_BOOK_BUDGET`.

Frodo, Aragorn and Éomer, from the star-level study, are the references. A new unit can start with its 1★ model alone: until it has the others, the client uses the level below.

Every model is rigged (Rigging below).

### Book models (3★)

A 3★ model is its unit's 1★ model in its book outfit, on the 1★ model's rig, with the 1★ clips but for an `idle` and a `victory` of its own, and an eighth clip, `moment`: its book pose, which it strikes as its star-up's shell cracks off (`docs/viewer-spec.md` section 4, Star-up). Gimli (an arm posed), Aragorn (a banner that flies) and Théoden (the whole body and mount posed, and a long cloak) are the pattern.

- **Two stances.** The 3★ script builds the unit twice: first in its book pose, which `stance()` (`book.py`) records, then in the 1★ stance with the outfit on, which is the model. `rig.booked(moment)` works out each bone's turn from one to the other, from the parts that share a name and a vertex count in both, so `rig.book` holds the book pose as a clip's channels. The build prints which bones miss it by more than 0.02; an arm whose bones differ in length between the two does, and only its look matters.

```python
def main():
    moment = stance(lambda: gimli.build(cap=gear.war_cap, axe_hand=RAISED, notch=NOTCH))
    rig = gimli.build(cap=gear.war_cap, notch=NOTCH)
    finish('gimli-3', budget=BOOK_BUDGET, rig=rig.booked(moment))
```

- **The outfit** is bound as gear is (Gear models below), and must hang right in the 1★ stance. A part that only makes sense in the book pose is built for each: Théoden's cloak lies on the croup in one and streams in the other, with the same rows, so its bones carry it from one to the other.
- **What the parts can't tell:** `Stance.move()` moves a whole book build; `marked_leg()` gives a mount's leg in the book pose; `booked(adjust=...)` takes a function of the rig that returns channels to put in place of those worked out.
- **Banners and long cloaks** get bones of their own, two or three down the cloth, each on `rig.bones` with its joints marked. `booked(flags={bone: (swing, phase, stream)})` waves them in every clip, in degrees, streams them back in `move`, and furls them when they would leave the hex. A device on the cloth stays on one bone.
- **Clips** come from `character/book/<id>.py` (with `_` for `-`), whose `CLIPS` holds `idle` and `victory`, and any other clip the outfit needs changed, as a tall crown its `death`. `into_book()` ends a `victory` in the book pose. `moment` is the library's `pose`; where the book pose is near the fight stance, `struck()` (`eomer.py`) arrives at it with a beat 0.9 to 1.4 s in, since the star-up's light hides the first second. `hung()` (`balin.py`) swings cloth from a bar or the shoulders, `billowing()` (`gandalf.py`) blows a robe and cape, and `dangling()` (`arwen.py`) hangs a prop from a hand.

### Gear models (2★)

A rigged 2★ model is its unit's rigged 1★ model with its gear on, finished with the 1★ model's rig, so it has the same bones and clips. Gimli (on foot), Éomer (mounted) and Treebeard (Large) are the pattern.

- **The 1★ script** builds its model in `build()`. In a fresh scene, it makes every part, bound to its bone, marks the joints, and returns the rig to finish it with. `main()` finishes it, and the script ends with `if __name__ == '__main__': main()`, so another script can import it without building it.
  - `build()` takes the gear as a keyword argument: a function that makes it. The build calls it where the gear goes, before the model is leaned, stooped or scaled, so the gear is posed with the parts it sits on.
  - With nothing passed, `build()` makes the 1★ model exactly as before, and its `.glb` comes out byte for byte the same.
  - Gimli's `build(cap=...)` makes what he wears on his head in place of the round cap, inside its `with bone('head'):`, and keeps the crown joint where the cap's point is.
- **The 2★ script**, `units/gimli-2.py` in short below, adds `art/` and its own folder to `sys.path` for the kit and the 1★ script. It imports the 1★ script with `importlib`, which a name with a hyphen, such as `witch-king`, needs. It makes its piece with the 1★ module's materials (`M`, adding any of its own once the build has reset the scene). It binds each part of the piece to the bone it moves with: a helm on `head`, shoulder plates on `spine` or the upper arms, a mantle on `spine`, a shield strapped to a forearm on that forearm, branches on the bone of what they grow out of. It finishes with the gear budget and the 1★ model's rig, `geared()`, which gives it a gear model's size limit, 12.5% more than the 1★ model's, as the triangles.

```python
import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import GEAR_BUDGET, finish

gimli = importlib.import_module('gimli')
M = gimli.M


def war_cap():
    ...


def main():
    rig = gimli.build(cap=war_cap)
    finish('gimli-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
```

- **Fit the piece to the 1★ model.** Keep the 1★ model's parts, so the joints and the rig stay the same, and fit the piece to them. Where the piece leaves the hex, or is struck by what the hands carry, in the 1★ model's clips, change the piece, not the clips, and say why in its row of the table below, as Gothmog's cloak does. The table gives the pieces whose shape, place or bone the clips set; each `-2.py` script makes its piece.
- **Checks.**
  - The build: no warnings, within the gear budget and the gear model's size limit.
  - The clips: compare them with the 1★ model's. They come out the same unless the piece changes what the styles measure: the parts on a hand and below it (`kept()`, `fit()`), the convex hulls of everything on `head` and on `spine` (`kept_between()`), and the lowest parts of the body as it goes to the ground (`grounded()`). A piece in a hand that reaches further may rightly change them.
  - `clash.py` with the piece on, against the 1★ model's report, with `--carried=forearm_l` for a shield strapped to that forearm, judged from close renders. Then contact sheets of the clips where the piece could show a problem, as a head lolls or tips back under a helm, an arm slumps with a shield, or the body bows under a crown.
  - The 1★ and 3★ models come out byte for byte as before (`pnpm models <id>` builds all three).
  - The models test checks every unit's gear model unless `test/pending.ts` lists it (`PENDING.gearModel`): rigged as a 1★ model is, with the 1★ model's bones, each hanging from the same one, its clips, each as long, and within the gear model's size limit.
- **Scale.** The client draws a 2★ model bigger by how far it reaches as it stands, up to 10% (`docs/viewer-spec.md` section 4, Star levels). Its clips grow with it, so a grown model's clips may reach up to 10% past their room. Most gear models reach 0.85 or less as they stand and grow the full 10%. The 17 that reach further, with a long weapon, a wide build or a mount, grow less: Sauron's the least, 1.014 times, and Merry's the most, 1.098 times.

| 2★ | Piece, and why it is so |
|---|---|
| Treebeard | Young branches in leaf, rising behind his head from the twigs on his shoulders, no wider than the moss and twigs they grow from (The Large units below) |
| Frodo | Faramir's staff in his free left fist, 0.75 long, its foot 0.2 under the fist, leaning a little out and back. The clips swing it low as he sways in `stun`, so it is short enough to stay out of the ground, and up behind his head as he ducks in `cast`, so it leans back to rise over his head rather than through it |
| Sam | His elven cloak of Lórien, pinned with a leaf of `trim`, to above his knees under the pack, its hood not drawn; its back stays inside the pack in every clip |
| Merry | The small round shield of Rohan in his guard fist, turned out 30 degrees, tipped up 30 and held 3.5 cm above its middle, clear of his jaw, so it comes to rest on the ground as he dies rather than in it |
| Pippin | The barrow-blade through his 1★ left fist, up, forward and out to his left, its flat to the front. The fist and the blade are on `forearm_l`, the wrist stiff (`build(blade=...)`): the clips turn the empty hand over by his knee as he dies, which on the hand put the point into the ground |
| Bilbo | Sting in place of the seax, along its line, 0.30 from the guard to the point, so it stays out of the ground as his sword hand droops in `stun`; what the hand holds (`hold()`) stays the seax's |
| Gollum | Sam's elven rope round his left ankle, trailing to a coil on the ground, darker than his skin, so its turns show. The turns are on `shin_l` and the rest on `root`, so it stretches from his ankle to where it lies, and the coil stays put |
| Balin | The jewelled belt, worn under his beard, without the clasp the beard would hide. His beard swings over his hips on its own bone, so a girdle over it would cut through it. The beard stays as long as at 1★: a longer one reaches the ground as he kneels, where `grounded()` would stop him, changing the 1★ model's `death` |
| Dáin | The short broad sword, behind his left hip and slung back across his skirt. At his side, his arm went through the hilt and the chape into the ground as his hips sank; behind the hip it clears both in every frame |
| Aragorn | Steel spaulders over his coat's sleeves, which turn with his arms, so the raised sword arm carries its spaulder up beside his head |
| Faramir | The long sword at his left hip, hung far back and swept back 50 degrees from upright. Steeper, his thigh and drooping bow arm went through the hilt and the chape into the ground as his hips sank |
| Beregond | The long spear of the Guard in his shield hand, leaning back against his shoulder, its butt near his fist, so the shaft clears his helm's wing as he draws the shield in to bash, and the butt the ground as his hand droops in his daze |
| Legolas | The quiver of the Galadhrim in place of his own, along his own quiver's line between his twin knives, so it doesn't swallow his right knife. His arrows are still fetched and put away at his own quiver's mouth and foot, inside this one (`quiver_mouth` and `quiver_foot` kept, as Gimli's crown is) |
| Haldir | A coil of hithlain over his right shoulder and across his body to his left hip, on `spine`, and on `cape` where it lies on his cloak's back, so it lifts with the cloak rather than sinking into it |
| Elrond | A long sword of the Noldor at his left hip, under the 1★ mantle rather than lifting its hem, the scabbard short enough, its chape 0.3 above the ground, to stay out of the ground as he kneels in `death` |
| Gandalf | Glamdring drawn, point up past his shoulder, in the 1★ left fist that rests on the hilt at his hip, since a gear model keeps the 1★ arm; the scabbard left empty |
| Saruman | His cape as a mantle with a high collar, his hair gathered inside it (`build(collar=...)`). The collar rises low at the back and stands back, so his head stays out of it as he tips it back in `cast`, `death` and `victory` |
| Radagast | A badger at his right heel, on `root`, so it stands where it is as he moves, is dazed or falls, and goes where the viewer moves him |
| Grishnákh | A bandolier of knives over his left shoulder and the cape, lying over his harness's strap in front, so his bare chest still shows two straps crossed. Its knives are built a fifth shorter, since `lanky()` draws them out with him |
| Uglúk | The war-horn at his left hip, on a baldric, at his left since his quiver hangs at his right |
| Shelob | The leavings of her prey in grey web, with an Orc's helm on her left flank and a broken spear on her right, set back and up, clear of her hind tibiae (Roster slice D below). Each wad round a femur is on that femur's bone |
| Lurtz | The sword of the Uruk-hai, bare at his left hip, its blade 0.33 long: his hips drop 0.2 as he kneels in `death`, and `grounded()` would stop his fall on a longer blade |
| Gothmog | The long black cloak of a captain of Morgul, to the ground round his back from behind his left side to behind his right (15 to 165 degrees), its top bent with his hunch. Its flare rides the root, not his hips, and it leaves his front open, so nothing he moves or holds goes through it in any clip. Its top is on `spine` and its flare and hem on `root` (`follows`), so it stretches between them |
| Sauron | Haute-pieces standing up from his pauldrons round his neck and helm, from 44 degrees in front of his sides to 50 behind, 1.71 high, so his helm's cheek stays out of them as his head lolls in `stun` |
| Éowyn | The fair corslet, a long hauberk in place of the kirtle (`build(corslet=...)`), its steel also on her thighs, whose 1★ green would show through the skirt's front as she strides and kneels |
| Háma | Steel shoulder-guards down each upper arm, which turn with his arms, so the raised spear arm carries its guard up beside his helm |
| Théoden | A king's long cloak in place of the 1★ cape, over the horse's croup (`build(cloak=...)`). It is made once he leans, since it lies on the horse too, and the cape's bone stays. It is one sheet, its top rows on `cape`, so it streams as the cape does, the row at the saddle on `hips` and the rows over the croup on `mount_body`, stretching between them |
| Ringwraith | A long sword in its left hand in place of the claw, almost upright beside the hood, a little out and back. Leaned forward, its point left the hex in the Black Breath and went into the ground in `death`; leaned back over the shoulder, the hood hid it from the side. Upright, only `death` draws the arm in, as `fit()` turns it up to keep the point out of the ground |
| Khamûl | A black lance in place of the sword, along its line in the 1★ fist, 1.08 long, with a pennon in the team colour flying back over his left, so it reads as a lance by its make, not its length. The 1★ clips already hold the sword's point at the edge of its room, so a longer lance made `fit()` draw his arm in, undoing the cut and the charge, and put its butt through his hood in `stun`. What the hand holds (`hold()`) stays the sword's |

## Units

Triangles, Budget and Rig are the 1★ model's; 2★ and 3★ are the triangles of the gear and book models.

| Unit | People | Script | Triangles | Budget | Rig | 2★ | 3★ |
|---|---|---|---|---|---|---|---|
| Bilbo | Hobbit | `units/bilbo.py` | 1,599 | 1,600 | 17 bones, 7 clips | 1,654 | 1,768 |
| Frodo | Hobbit | `units/frodo.py` | 1,584 | 1,600 | 16 bones, 7 clips | 1,702 | 1,781 |
| Gollum | Hobbit | `units/gollum.py` | 1,592 | 1,600 | 16 bones, 7 clips | 1,772 | 1,794 |
| Merry | Hobbit | `units/merry.py` | 1,598 | 1,600 | 17 bones, 7 clips | 1,764 | 1,946 |
| Pippin | Hobbit | `units/pippin.py` | 1,588 | 1,600 | 17 bones, 7 clips | 1,734 | 1,776 |
| Sam | Hobbit | `units/sam.py` | 1,596 | 1,600 | 16 bones, 7 clips | 1,757 | 1,741 |
| Bandobras | Hobbit | `units/bandobras.py` | 2,395 | 2,400 | 33 bones, 7 clips | 2,549 | 2,473 |
| Elrond | Elf | `units/elrond.py` | 1,594 | 1,600 | 17 bones, 7 clips | 1,792 | 1,862 |
| Galadriel | Elf | `units/galadriel.py` | 1,596 | 1,600 | 17 bones, 7 clips | 1,737 | 1,951 |
| Haldir | Elf | `units/haldir.py` | 1,584 | 1,600 | 19 bones, 7 clips | 1,752 | 1,783 |
| Legolas | Elf | `units/legolas.py` | 1,571 | 1,600 | 18 bones, 7 clips | 1,695 | 1,711 |
| Arwen | Elf | `units/arwen.py` | 2,391 | 2,400 | 34 bones, 7 clips | 2,483 | 2,417 |
| Balin | Dwarf | `units/balin.py` | 1,548 | 1,600 | 17 bones, 7 clips | 1,628 | 1,893 |
| Dáin | Dwarf | `units/dain.py` | 1,583 | 1,600 | 17 bones, 7 clips | 1,737 | 1,819 |
| Gimli | Dwarf | `units/gimli.py` | 1,594 | 1,600 | 17 bones, 7 clips | 1,736 | 1,742 |
| Glóin | Dwarf | `units/gloin.py` | 1,578 | 1,600 | 17 bones, 7 clips | 1,762 | 1,977 |
| Aragorn | Gondor | `units/aragorn.py` | 1,472 | 1,600 | 17 bones, 7 clips | 1,600 | 1,650 |
| Beregond | Gondor | `units/beregond.py` | 1,559 | 1,600 | 17 bones, 7 clips | 1,679 | 1,734 |
| Boromir | Gondor | `units/boromir.py` | 1,578 | 1,600 | 17 bones, 7 clips | 1,720 | 1,724 |
| Faramir | Gondor | `units/faramir.py` | 1,584 | 1,600 | 18 bones, 7 clips | 1,772 | 1,656 |
| Éomer | Rohan | `units/eomer.py` | 2,363 | 2,400 | 33 bones, 7 clips | 2,585 | 2,483 |
| Éowyn | Rohan | `units/eowyn.py` | 1,594 | 1,600 | 16 bones, 7 clips | 1,622 | 1,499 |
| Gamling | Rohan | `units/gamling.py` | 2,381 | 2,400 | 35 bones, 7 clips | 2,525 | 2,643 |
| Háma | Rohan | `units/hama.py` | 1,600 | 1,600 | 17 bones, 7 clips | 1,760 | 1,836 |
| Théoden | Rohan | `units/theoden.py` | 2,392 | 2,400 | 35 bones, 7 clips | 2,424 | 2,520 |
| Gandalf | Istari | `units/gandalf.py` | 1,571 | 1,600 | 18 bones, 7 clips | 1,601 | 1,363 |
| Radagast | Istari | `units/radagast.py` | 1,558 | 1,600 | 18 bones, 7 clips | 1,746 | 1,735 |
| Saruman | Istari | `units/saruman.py` | 1,573 | 1,600 | 18 bones, 7 clips | 1,641 | 1,753 |
| Alatar | Istari | `units/alatar.py` | 1,487 | 1,600 | 18 bones, 7 clips | 1,600 | 1,743 |
| Gorbag | Orc | `units/gorbag.py` | 1,578 | 1,600 | 18 bones, 7 clips | 1,734 | 1,848 |
| Gothmog | Orc | `units/gothmog.py` | 1,546 | 1,600 | 16 bones, 7 clips | 1,690 | 1,834 |
| Grishnákh | Orc | `units/grishnakh.py` | 1,562 | 1,600 | 16 bones, 7 clips | 1,762 | 1,986 |
| Lurtz | Orc | `units/lurtz.py` | 1,556 | 1,600 | 18 bones, 7 clips | 1,654 | 1,808 |
| Sharku | Orc | `units/sharku.py` | 2,375 | 2,400 | 33 bones, 7 clips | 2,493 | 2,727 |
| Shagrat | Orc | `units/shagrat.py` | 1,579 | 1,600 | 16 bones, 7 clips | 1,703 | 1,835 |
| Uglúk | Orc | `units/ugluk.py` | 1,556 | 1,600 | 18 bones, 7 clips | 1,714 | 1,828 |
| Gríma | Man | `units/grima.py` | 1,552 | 1,600 | 18 bones, 7 clips | 1,708 | 1,816 |
| Mouth of Sauron | Man | `units/mouth-of-sauron.py` | 1,568 | 1,600 | 17 bones, 7 clips | 1,576 | 1,719 |
| Khamûl | Nazgûl | `units/khamul.py` | 2,391 | 2,400 | 32 bones, 7 clips | 2,417 | 2,498 |
| Ringwraith | Nazgûl | `units/ringwraith.py` | 1,468 | 1,600 | 17 bones, 7 clips | 1,514 | 1,746 |
| Witch-king | Nazgûl | `units/witch-king.py` | 2,396 | 2,400 | 32 bones, 7 clips | 2,612 | 2,270 |
| Treebeard | Ent | `units/treebeard.py` | 3,849 | 4,000 | 19 bones, 7 clips | 4,153 | 3,972 |
| Sauron | Dark Lord | `units/sauron.py` | 3,774 | 4,000 | 16 bones, 7 clips | 4,052 | 4,112 |
| Olog-hai | Troll | `units/olog-hai.py` | 2,837 | 4,000 | 16 bones, 7 clips | 2,881 | 2,977 |
| Shelob | Spider | `units/shelob.py` | 3,812 | 4,000 | 30 bones, 7 clips | 4,399 | 4,692 |


## Monsters and summons

The PvE monsters (`packages/sim/src/data/monsters.ts`) and the two summons (`SUMMONS` in `packages/sim/src/data/units.ts`) get models of their own, rigged from the start (`docs/viewer-spec.md` section 4, Models). Each is always 1★, so it has one script, `units/<id>.py`, and no gear or book model. It is built at its full size, so the client draws its model unscaled.

- **One script each, on a reference.** A monster or summon follows its people's reference as a unit does: the goblins and the Orc grunt Gorbag (`units/gorbag.py`), and the Eye's Nazgûl the Ringwraith (`units/ringwraith.py`).
  - `units/goblin.py` builds a Moria goblin in `build()`, as a 1★ script does. Its body is built in the measure of Gorbag's, more stooped (`hunched()`), and shrunk to its size at the end (`SCALE`), joints and all, so the clips are made for it as it stands. `units/orc-grunt.py` is built the same way.
  - `units/goblin-archer.py` imports `goblin.py` with `importlib`, as a gear model imports its 1★ script, and passes `build(bow=...)` a function that makes the quiver, the bow and the arms that hold it, in place of the blade, the shield and their arms. It is an archer at the draw, as Gorbag is (An archer at the draw below). It draws under its chin, as Gorbag does; with the nock higher, against its jaw, the string went into the jaw.
  - `units/warg.py` is a beast (Beasts below): the shared warg (`beasts.py`) in colours of its own, its livery round its neck (`war_collar()`), finished with `Rig(kind='beast')`.
  - `units/cave-troll.py` and `units/balrog.py` follow Treebeard, the Large pattern (The Large units below): Large figures with the 16 bones and `Rig(kind='large')` (Cave Troll and Balrog below).
  - `units/mumak.py` is a Large beast and `units/watcher.py` a creature of its own shape (Mûmak and Watcher in the Water below).
  - `units/eye-nazgul.py` imports `ringwraith.py` and builds it with `build(blade=...)`, which makes a long pale blade in place of the Morgul-knife. It then stoops the whole of it with `kit.stoop()`, joints and all, so its hood is thrust out low, and finishes it with the Ringwraith's bones and clips of its own.
- **No `cast` without an ability.** A monster or summon with no ability (the goblins, the goblin archer, the warg, the Orc grunt and the Eye's Nazgûl) never casts, so its `Rig` names six clips, without `cast`. `rig.timing()` gives it no release (`Timing.ability` is false), `Timing.wanted()` is the six, and `finish()` fails a model whose clips aren't exactly those: a `cast` for a fighter with no ability fails as an extra clip, and a missing one for a fighter with one, as for a unit. Its armature's extras have `strike`, `reach` and, if ranged, `muzzle`, but no `hits`. One with an ability, the Cave Troll, the Watcher, the Mûmak and the Balrog, has all seven, timed to its ability as a unit's are.
- **The same rules as a unit:** fittings in `trim` (iron, at their one star level), and a unit's budgets, size limits and rooms, a Large unit's for a Large monster.

The goblins, grunt and Eye’s Nazgûl use `fit()` with `between`. The grunt pairs `low_run` with `axe_strike` (Heavy chop). The Eye’s Nazgûl also uses `robed()`.

### Beasts

A beast with no rider, the warg and the Mûmak, is rigged as a mount alone (`docs/viewer-spec.md` section 4, Rigs and clips). `Rig(kind='beast', mount=...)`, or `'large-beast'` for a Large one, takes the beast's `rig.Mount` as a rider's `Rig` does, with a unit's budgets on foot or a Large unit's. `Rig.solve()` poses the mount's bones and stops. Its clips move `mount_body` (`mount_body_at`), and none moves `root`.

Its clips are the mounted styles' mount half. `saddle`, `gallop`, `reel`, `fall` and `rear` leave out the rider's channels when the rig is a beast's (`rider()` gives no `Body`, and `seated()` the mount alone), so a rider's clips are unchanged by it. `saddle`'s `pant` works a jaw (`mount_jaw`) as a wolf pants. Four styles are a beast's own. They are written from a mount's measurements alone (`Steed`), so they serve a warg and a heavy Large beast: a jaw is optional, and `heavy` (0 to 1) scales their turns down.

- `maul` (attack): it springs off its hind feet (`leap`, 0 to keep the forefeet down) and snaps its jaws shut at full stretch, its body thrown forward `reach` of a share of its height, then lands and worries what it bit. Without a jaw it is a lunge of the head, as a gore with tusks.
- `howl` (victory): it settles back on its haunches (`sit`) and throws its head up with its jaws open. Without a jaw it is a great beast trumpeting.
- `stampede` (cast), for an ability that dashes: reared, then crashing down on its forefeet and surging forward. It marks that frame `off` and `height`, since the dash sets off there (`timed()` puts it at the release). A stamp and a settle follow, which show only if no dash carries it off. `rear`, `surge` and `heavy` scale it.
- `founder` (death): its forelegs buckle (`kneel` degrees), then its hind legs fold, until it lies on its belly sunk `sink` of its height and rolled `roll` degrees onto its left. It keeps over its own legs, where `fall` pitches a mount forward onto its knees, so a long head or a load on its back ends low and inside the hex.

A mount's bones that its script moves itself, such as the Mûmak's trunk, are its `rig.Mount`'s `free` (`mount_rig(free=...)`). `mount_grounded()` doesn't hold the body up by them, so the script keeps them out of the ground itself.

A beast's clips are `tweened()`, as Sharku's are, so its feet keep out of the ground between frames. The warg's `howl` is 1.0 s, so it is howling by the time the play page's results open, a second after the end. A beast holds nothing in hands, so `clash.py` has nothing to check.

### Cave Troll

The Cave Troll (`units/cave-troll.py`) is a Large figure on Treebeard's pattern, with the 16 bones and `Rig(kind='large')`. Its body is hunched (`hunched()`), as a goblin's is, and grown to its size at the end (`SCALE`, 1.06), joints and all. It bends where its parts overlap, at the knee, the waist and the elbow. Its great club is held in both hands, its head well clear of its face (`HAFT`, 48 degrees up), and `both_hands()` keeps the left hand on the haft in `idle`, `move`, `attack`, `cast` and `victory`.

Its blows are its own, each a path drawn with the library's `haft_blow()` and timed with `timed()`. A Dwarf's `smite` and `slam` keep his hands before his chest; a troll's would have to reach past its arms for that, and the club would swing out of its hex. So its paths keep the hands behind its head as the club is heaved up, and close in as it comes over, so the club never passes level far ahead between frames. Its recovery turns the club down, then out to its left and up to where it rests, over three keys, rather than swinging it round in one.

- `attack`, `overhead()`: on the strike the club's head is 0.96 ahead and about 0.5 off the ground, so with the lunge it lands on the head and shoulders of a Man in the next hex.
- `cast`, `smash()` (Smash): slammed into the ground before it at the release.
- `victory`, `victory()`: the club thrust up over its head in both hands and held from frame 16, since `haft_blow()` would bring it down again. The library's `raise` swung its long right arm out of its hex as it lifted the club one-handed.

`clash.py` overstates what it reports for the troll (Checking clashes below): the hull of its hunched upper body takes in the room before its belly where its fists hold the club, and the hull of its head its ears.

### Balrog

The Balrog (`units/balrog.py`) follows the films' Balrog, as faithfully as the Faceted style allows (`docs/viewer-spec.md` section 4, Models). It is a Large figure on Treebeard's pattern, built at full size and already hunched, with the 16 bones and nine of its own.

- **Its horns** are drawn in from the concept, and the head set further back, so they stay in the hex as the body bows and turns.
- **Its hide** has here and there a facet of `ember` glowing through (`lava()`). It is seeded, so every build is the same.
- **Fire** is faceted faces in emissive materials, flat shaded like the rest. Each tongue (`flame()`) differs a little in length and lean, seeded by its name, so the fire flickers rather than standing in a crown. Tongues lean back only about 20 degrees, so both game cameras see them at the same slant: leaned further back, they showed as orange diamonds from behind.
- **Its livery** is the crust on its shoulders, which shows from the front and from above, the plates down its spine, which show from behind (the lowest on `hips`), and its girdle.
- **Its wings** are each on a bone of its own from `spine`, taking back half the body's bow (`swaying()`, `share` 0.5). They reach almost to the hex's edge, so they lift and fold but never spread: `relieved()` turns a wing, in any frame where it must, by as little as it takes to keep it 0.03 inside its room.
- **Its legs are digitigrade.** The rig's ankle is the hock, so `foot_l` and `foot_r` carry the shank and the foot together, and the library's IK plants them as it plants any foot.
- **Its tail** is on a chain of three bones, each point following the bone of the length it is nearest (`bone(follows=...)`). `tail_1` hangs from `root`, not `hips`, so it is no part of the trunk and `grounded()` lets the hips sink past it. `tailed()` carries it where the hips take its root, as `robed()` carries a robe, and rests it on the ground where the hips would take it under. `relieved()` keeps it in the hex.
- **Its whip** is on a chain of three bones from `hand_l`. In every clip but its cast it hangs and trails after the hand (`swaying()` with `share` 1 and `lag` 2).
- **Its sword** is 1.02 from the fist to its point, shorter than the concept's: a longer blade, swung over and down before its hunched shoulders, took the slash out of its room ahead, and the fitting drew the fist back into its shoulder.
- **Held in.** Its shoulders are broad and its arms long, so an elbow that points out takes the arm out of its hex. Its blows point each elbow square to the line from shoulder to fist, not out to the side. `steadied()` keeps a share of the library's turns of the head and spine where they would swing the horns out of the hex, and both blows turn the head against the body so it keeps looking ahead.
- **Its size.** To keep within its budget and size limit, its horns have five sides, its small flames three and its wing fingers are single points, and its `idle` is 2.2 s and its `stun` 1.3 s.

Its attack is ranged in the sim, so its shot leaves on frame 3 and its `muzzle` is the sword's point. Its attack, cast and victory are its own, written with the library's `Keys` and `Body`, since its weapons are held one in each hand and the whip needs its bones turned:

- `attack`, `slash()`: the sword raised before its right shoulder, outside the horn, then slashed down steep at the foe as the bolt leaves its point.
- `cast`, `lash()` (Whip of flame): the whip swung up outside its left horn, then cracked out across the front at the release. `lashed()` turns each length of the whip, kept 0.1 inside its room, so it stays there between frames too.
- `victory`, `rearing()`: the sword thrust high behind its right horn, held from frame 16.
- `death` is `knees` with both elbows tucked in (`tucked()`). As it dies, `steadied()` throws its head back, so its horns go up rather than out ahead, and sinks its hips as far as its body stays off the ground, so it ends under four fifths of its height.

Most of what `clash.py` reports for it is its fists by the bases of its horns, which stand out over its shoulders. Raised further out, the arm left the hex.

### Mûmak

The Mûmak (`units/mumak.py`) is a Large beast, from Sam's sight of one in Ithilien (The Two Towers, Of Herbs and Stewed Rabbit), not the films. It is chunky so that it fits its hex, its head carried straight before it and drawn in (`HEAD_BACK`) so its tusks and trunk keep inside. It is built low and raised once built (`raise_up()`, `RAISE`): its legs stretched and all above them lifted, joints and all, so it stands tall under its howdah, which is built after.

The howdah, its war-tower, is open, kept low and light, so the beast is the main mass and what stands behind it shows over it, as the goblin archer two rows behind it in round 5-7 (`data/pve.ts`) does.

- **Its bones** are a mount's 16, built for it rather than the warg's or the horse's, and its trunk and ears on `mount_head`. The trunk's rings each follow the bone of the length they are on (`bone(follows=...)`, as the Balrog's whip's do). Its knees bend forward on all four legs, as an elephant's do.
- **`trunked()`** moves the trunk and the ears in every clip. The trunk's first length hangs from the face as built whatever the head does (its parent's tilt taken back, as `swaying()` hangs a beard), trailing a frame behind. `trunk_pose()` curls and swings it for each clip; `coiled()` curls it up from the tip, so it never swings out straight. Where a length's end would go under the ground or out of its room, it is turned as little as keeps it in, and no more than 30 degrees past its last frame's turn where it can, so it doesn't flip from one way to the other. The trunk bones are the mount's `free`, so `mount_grounded()` leaves them to it.

Its clips are the beasts' styles, `tweened()`, then `trunked()`. Its cast, Trample, is `stampede`, setting off at the end of its wind-up, where `move` carries the charge on.

### Watcher in the Water

The Watcher (`units/watcher.py`) is from the book (The Fellowship of the Ring, A Journey in the Dark), not the films, where nothing of the thing itself is seen but its arms out of dark water. So it is a pool on its hex, its rim in its livery, a dark mass in the middle, and six faintly emissive arms. The rim is darker and duller than the arms, so the two read apart.

- **Rigged as a creature** (`Rig(kind='large-creature', bones=...)`): the pool and its rim are on `root`, so they go where the viewer moves it, and each arm is a chain of bones from `body` out, `n` 1 ahead, then round to its left. Every ring of an arm follows the bone of the length it is on, so it bends where its bones turn.
- **Its clips are its own,** written in the script. Each arm bends in its own plane at each of its lengths (`arm_turn()`), with a bend straight ahead added where a clip wants one (`forward_turn()`). Loops are waves running up each arm in its own phase (`writhe()`), one-shot clips keys (`keyed()`). `kept()` bends each length less where the arm beyond it would go under the ground or out of its room, and lifts the mass where it tips into the ground. Its attack and cast are keyed on their frames, the shot on frame 3 and the cast's height on its release from `rig.timing()`, rather than retimed.

| Clip | Watcher |
|---|---|
| `idle` | a slow writhing, a wave running up each arm, its mass rising and sinking |
| `move` | a gliding ripple, one a hex, its arms tipped back and streaming |
| `attack` | its foremost arm flung forward as the bolt leaves its fingers (its `muzzle`) |
| `cast` | Tentacles: every arm reared up and spread through its wind-up, then slammed down before it at the release |
| `stun` | its arms sagging over its mass, swaying |
| `death` | its arms flail up, then collapse over its mass |
| `victory` | every arm raised high and spread, then held |

It holds nothing in hands, so `clash.py` has nothing to check.

## Building a model

```bash
blender --background --factory-startup --python-exit-code 1 --python packages/client/art/units/gimli.py
```

This writes `packages/client/public/models/gimli.glb`. Add `-- <out.glb>` to write it somewhere else. `pnpm models` (`build.sh`) rebuilds every model and arena, and `pnpm models gimli frodo` only those, with their 2★ and 3★ models; it prints each one's summary line and any warnings. The builds are reproducible, so rebuilding an unchanged script leaves its `.glb` as it was.

`finish()` fails a model over its triangle budget, without a `team` material, with an image texture or with a material more metallic than 0.15 (`MAX_METALLIC`), or one that marks joints or binds parts without a rig. It warns when the model doesn't stand on the origin, reaches outside its hex or has no `trim` material.

For a rigged model it also fails when:

- a joint isn't marked, or is marked twice, or a limb is straight in the rest pose;
- a bone is misnamed or the bones are over the budget (`rig.MAX_BONES`), a part is bound to no bone of the rig, or a vertex doesn't follow exactly one bone with weight 1;
- a clip is missing or extra (a `cast` for a fighter with no ability among them, Monsters and summons above), outside its length, or doesn't loop where it should, or a looping clip ends away from where it starts;
- the attack doesn't strike, or the cast isn't at its height or doesn't strike or loose again, on the frames its unit's timing gives, or a cast whose ability dashes doesn't spring then (Timing below);
- the `.glb` is over its size limit: `rig.MAX_BYTES` by its kind, with 12.5% more for a gear model (`rig.GEAR_BYTES`, `docs/viewer-spec.md` section 4, Rigs and clips, Limits).

It warns, naming the frames and the bone, when a frame of a clip reaches outside its room or under the ground (`FLOOR`, which is rounding), and when the death ends taller than four fifths of the model standing (`DEATH_LOW`). A clip's room is the hex (`kit.HEX_RADIUS`), or for `attack` and `cast`, up to `kit.AHEAD_REACH` ahead within `kit.AHEAD_ANGLE` of straight ahead and the hex to the sides and behind (`rig.crowding()`, `docs/viewer-spec.md` section 4, Size).

It checks between frames too, as the client shows them. Three.js turns each bone the short way round from one frame's turn to the next (`Rig.between()`). So a bone that turns far in one frame, as an arm does in a blow, swings what hangs from it in an arc that can leave its room where neither frame does. `finish()` poses each clip at quarter frames that way (`BETWEEN`) and warns when one leaves its room, or goes more than `BETWEEN_FLOOR` under the ground, which a foot rolling on the ground may. With `both_hands()` (Dwarves below) it also warns when the other hand can't reach the haft.

The build prints what it checked, and the export writes into the armature's glTF extras:

- `strike` and `hits`: the frame its attack strikes on and the frames its cast's hits are struck or loosed on, for `test/models.test.ts` to check against the sim (Timing below).
- `reach`: the furthest it reaches, on frames or between them, which the client bounds its meshes by (`docs/viewer-spec.md` section 4, Models).
- `muzzle`, for a ranged attack: where its shot leaves (`docs/viewer-spec.md` section 4, Rigs and clips). Each ranged attack style names it (`Clip.muzzle`: a bone and a point it carries): the arrow's rest on the bow (the drawn `shot`), the staff's head (`point`), a little before the palm or the light (`bolt`), or the stone in the fingers (`pelt` and `skim`). The export poses the strike frame and writes the point in glTF's frame, y up and +z the way the model faces, so Blender's (x, y, z) is (x, z, −y) (`Rig.muzzle()`). A melee model has none. The models test checks that it is ahead of the model, above the ground and within its `reach`.

## Rigging

A rigged model is one mesh skinned to one armature, rigidly: every vertex follows one bone with weight 1, so the faceted parts move as solid pieces (`docs/viewer-spec.md` section 4, Rigs and clips). The rest pose is the model as built. Gimli (`units/gimli.py`) shows all of it.

- **Bones.** Every model has the 16 in `rig.BONES` (`docs/viewer-spec.md` section 4, Rigs and clips). A script adds its own with `Rig(bones={'cape': ('spine', 'cape_top', 'cape_hem')})`: the parent and the joints at the bone's head and tail. Name a bone of its own in lower case, with digits and underscores, after what it moves. Gimli has 17: the 16 and his cape.
- **Joints.** `rig.joint(name, point)` marks a joint as the parts round it are built: `pelvis`, `waist` (where the spine bends), `neck`, `crown` (the top of the head), and for each side `shoulder`, `elbow`, `wrist`, `fist` (the end of the hand), `hip`, `knee`, `ankle` and `toe`. A mark is a point that `lean()`, `turn()` and `stoop()` carry with the parts, so make it where those parts are made and the bones sit where the joints end up. `finish()` reads the marks and removes them. Bend each elbow and knee a little in the rest pose, so the IK knows which way it bends.
- **Binding.** Make each part inside `with bone('hand_r'):`, which every helper in `kit.py` honours. A part that has to bend, such as a leg at the knee or a body at the waist, is two parts that overlap where they meet, so nothing stretches: Gimli's legs are a thigh and a shin, and his mail is a skirt on his hips and a chest on his spine that starts inside his belt. Split a part at a ring it already has, so the rig costs no triangles. Weapons, shields and staffs follow the hand that holds them. A robe or long coat to the ground keeps its part below the knees on a bone of its own, hanging from `root`, which `robed()` moves (The Nazgûl below). For the rare vertex that should follow another bone, `bone(name, follows=...)` takes a function of the vertex's position giving that bone, such as the middle of a bowstring following the drawing hand.
- **Fittings.** A part in `trim` (Star levels above) rides the bone of what it is fixed to:
  - a buckle or belt stud rides `hips` with its belt;
  - a clasp, brooch or boss rides the cloth it pins: `spine` for a mantle or cloak (Háma's brooches), or a cape's own bone;
  - a pauldron's rivets and rims ride `spine`, an armlet or bracer band the forearm, and a weapon's, staff's or bow's fittings the hand that holds it;
  - a hair clasp or clip rides the bone its hair rides (`head`, or `spine` for long hair down the back), and a beard clasp `beard`;
  - on a mount, the browband rides `mount_head`, a caparison's bosses `mount_body` and a rein ring `mount_neck`. A rider's stirrups ride `foot_*`, not the mount: the hips turn a few degrees against the saddle, so a stirrup on `mount_body` would cut through the boot.
- **Paying for fittings.** Where `trim` parts take a rigged model over its budget, it leaves out faces nobody sees, inside a garment that closes round them, rather than changing anything that shows. Balin's brows are open at the back, where they lie on the brow. Gandalf's robe stops at his shoulders, under the mantle and the scarf. Radagast's staff and its side shoot are open at their ends, inside their leaves. The Witch-king's cloak leaves out the faces his mantle hides (`UNDER_MANTLE`). Gimli's axe socket stays open at its ends, now in `trim`.
- **What the hands hold.** `rig.hold(hand, grip, tip, face)` says what a hand holds: from its grip to its business end, and the way its edge or front faces. Clips use it to aim the weapon, the shield or the staff.
- **The rig.** End with `finish(id, rig=Rig(clips={...}))`, picking a style from the clip library for each clip. Its `kind` sets the bone budget and size limit: `'foot'`, `'large'` or `'mounted'`; `'beast'` and `'large-beast'` for a beast with no rider, a mount alone (Beasts above); `'large-creature'` for a creature of its own shape, with `root` and its script's own `bones` alone and a Large model's budgets (Watcher in the Water above, and Shelob, Roster slice D below).

The models test checks each rigged model against `docs/viewer-spec.md` section 4: its mesh, armature, bones, their names and budget, its clips and their frames, and its size limit.

### Riders and mounts

A Rider and its mount are one model on one armature. The mount's builder binds its parts to bones of its own, named `mount_…` (`docs/viewer-spec.md` section 4 lists them), marks their joints and returns a `rig.Mount`, which the rider's `Rig` takes; the rider's hips then hang from the mount's body. Éomer (`units/eomer.py`) is the reference rider:

```python
mount = horse(COAT, POINTS, blaze=BLAZE, stripe=True, raised='left', turn=20, rigged=True)
...  # the rider, his parts bound to the 16 bones as on foot
finish('eomer', budget=MOUNTED_BUDGET, rig=Rig(kind='mounted', mount=mount.rig, bones={'cape': ...}, clips=CLIPS))
```

- **The horse.** `horse(..., rigged=True)` (`mounts.py`) binds each part to the mount bone it moves with. It builds the legs standing, each in three parts on three bones (`jointed_leg()`), each part carrying the unrigged leg's rings on along its bands to overlap the next, so the bands, and the triangles, are the same. A `raised` foreleg is a pose the clips give it (`Mount.raised`) rather than built. `scale` builds it smaller, every part and joint and its seat, stirrups and bits scaled about its origin, for a smaller rider: Bandobras's is 0.82 of the Men's horse.
- **Sharku's warg** (`warg()` in `units/sharku.py`) is built the same way, with a `mount_jaw` for its bite. It is then drawn 1.06 times broader and 1.12 times taller, but no longer, so it stays in the hex (`big()`). Its legs bend the other way (`Mount.bends`): a warg's elbow back and stifle forward, a horse's knee forward and hock back.
- **The rider.** Its parts bind to the 16 bones as on foot, split at rings they already have or overlapping, at the knee and the belt, so the rig costs no triangles. Reins run from the bit (`mount_head`) past the neck (`mount_neck`) to the hand, `bone('mount_neck', follows=...)` putting each end on what holds it. A rider's own frame is its mount's body, so its hands' paths drawn in the model's frame (`hand_r_world`) go with the mount.
- **Clips.** The library's mounted styles move both, with `Steed` doing for the mount what `Body` does for a figure on foot. `seated()` is a mounted one-shot clip's first and last key. The rider's legs hang as built, so they have no tracks, and a clip that doesn't move the mount's body leaves its standing legs unposed, so they have none either. That keeps a rider within its size limit.

| Clip | Mounted styles |
|---|---|
| `idle` | `saddle`: the mount breathing and shifting its weight, a raised foreleg held up; the rider breathing and looking round |
| `move` | `gallop`: a stride a hex, at full stretch in the air a quarter of the way through (the leap a dash holds); `bound` brings each pair of feet down together, the body lower: a warg's lope |
| `attack` | `spear`: a spear stabbed down beside the mount's shoulder. `cut`: a blade, axe or mace swung down on its own side; its `across` and `early` turn it in across the front, so a long blade passes level pointing ahead rather than out of the hex between frames (Fitting clips to what a model holds below). Both land on frame 3. `trample`: for a rider whose hands hold no weapon, the mount half-rears and strikes its forefeet down on the foe ahead on frame 3 |
| `cast` | `spear`: a harder stab as the mount rises and slams down. `bite`: the mount lunging, its head turned to keep inside the hex. `charge`: gathered on its haunches, then springing out (frame 1, `off`, where a dash sets off) and landing on its forefeet as the blade is levelled at the line, at its height on frame 4; `stretch` is how far it reaches, `out` how far to its side the blade points, and `wide` draws the blade out past a big hood. `leap`: springing (frame 1, `off`), then down with a crash as the weapon is slammed down (`spring`, `out`). `sound`: a horn put to the lips as the mount half-rears, needing the joints `mouth` and `mouthpiece` |
| `stun` | `reel`: the mount's head hanging, the rider slumped; `low` lets a weapon held up high hang by the thigh |
| `death` | `fall`: the mount's forelegs buckle, then its hind legs fold, until it lies on its belly with the rider slumped over its neck; `roll` −1 curls the mount's head round to its right, for a head turned that way, which would otherwise sweep out of the hex; `mount_grounded()` keeps every frame out of the ground |
| `victory` | `rear`: the mount rears and comes down to stand proud while the rider holds the weapon high; `rear` is how high, and `out` how far out from the shoulder the fist goes, as `raise`'s, more to clear a big hood. Take it in 1.0 s (`seconds` 1.0), not its default 1.2, so it is standing by the time the play page's results open over the fight, 1 s after the end |

### The other Riders

Gamling, Théoden, Khamûl and the Witch-king ride the shared horse as Éomer does: `horse(..., rigged=True)` with their own arguments, the rider's parts bound to the 16 bones. Khamûl and the Witch-king take the Ringwraith's look on it.

- **They bend at rings they had,** at the knee and inside the belt or waist (`WAIST_INSIDE`). The pelvis is at the lean's pivot, and every torso and arm joint is marked before the lean.
- **The Nazgûl** are rigged as the Ringwraith is (The Nazgûl below), but their skirts, over the thighs and the horse's back, ride `hips`: mounted clips give a rider's legs no tracks and turn the hips only a few degrees, so they need no `robed()`. The Witch-king's thighs are built only for the skirts to clear and then removed, so his `thigh_*` bones carry nothing and his boots ride `shin_*`.
- **Long beards and hair hang** from `head` on bones of their own, `beard` and `hair`, each turned by `hanging()`: `hanging(hanging(fit({...})), bone='hair')`. Left on `head`, the hair swung up off the back as the head bowed in `reel` and `fall`.
- **Gamling's horn.** His `mouth` is marked just in front of his moustache, so the mouthpiece doesn't sink into his face in `sound`. He holds it up in `rear` with `out` 0.35, since its mouthpiece points in at his helm.
- **Kept in the hex.** All four are `fit()`, since a long blade carried tipped forward at the gallop, or levelled in the charge, reached past the hex, and `kept()` works for a rider. They take `between`, as Éomer and Sharku are `tweened()`: a blade's arc reached out of its room between frames, and a hind hoof dipped into the ground between frames as the legs folded in `fall`, so the horse is lifted whole there. A head turned to the horse's right (Théoden's, the Witch-king's and Gamling's) swept across the front and out of the hex as `fall` curled it to the left, so those three fall with `roll` −1.
- **Clear of a big hood.** Khamûl's fist went into his hood as he drew back a blow, so his `cut` has `out` 1.4 and his `charge` `wide` 0.15. Both Nazgûl hold their weapons up with `rear`'s `out` 0.35.
- **A `charge` or `leap` cast has a dash.** The dash sets off at the end of the cast's wind-up and plays `move` (`docs/sim-spec.md` section 10.6, `docs/viewer-spec.md` section 5). So the cast is a wind-up to it: the mount gathered on its haunches, the weapon drawn back, through the wind-up, and springing on its style's `off` (Timing below), where `move` takes over. The landing and the blow the style keys after it show only if the unit doesn't move.

### Hobbits

Frodo (`units/frodo.py`) is the Hobbits' reference rig. Sam, Merry, Pippin and Bilbo follow him.

- **Bends, for no triangles.** The body meets at the belt: the breeches and the belt on `hips`, and the waistcoat on `spine` from a ring inside the belt. A full sleeve is two tubes that overlap past the elbow, and the bare shin starts up inside the breeches' cuff, so the knee bends without a gap. Bilbo's body bends under his round belly: the breeches, the waistcoat's lower band and its points are on `hips`, and the rest of the waistcoat on `spine` from a ring deep inside that band. A knee is set forward of the line from hip to ankle, so the IK bends it that way.
- **Bones.** Frodo and Sam have the 16, since neither wears a cloak: Frodo's open jacket and Sam's pack ride `spine` with the waistcoat. Merry's `cape` swings the long end of his scarf down his back, and Bilbo's carries Dwalin's hood. Pippin has `stone` (A thrower of stones below).
- **What the hands hold.** Sam's pan goes from its handle to its middle, its bottom to the enemy, as a shield.
- **One people, one way of moving.** Every Hobbit runs `run` with `heavy` 0.25, `stride` 0.7 and `lift` 0.45: a light, quick run with a long, high step for short legs. Merry's `run()` lifts his hips 1.6 cm, so his bent knee clears the ground. Big curls and round bellies need room: weapons go up and back `wide` of the curls (`swing`, `chop`, and `raise` with `out` 0.35) and follow through `ahead` of the belly.

#### A thrower of stones

Pippin throws stones from a hand he holds cocked by his head. The stone is on a bone of its own, `stone`, which hangs from `hand_r` (`stone_mid` to `stone_top`). The joint `pouch` marks where a stone waits inside the pouch at his hip. `Stone` (`clips.py`) puts the stone in the pouch from the frame it is let go until the hand comes down to the pouch, and then back in the fingers, so the stone in the pouch stands in for the one the viewer flies, as a loosed arrow goes into the quiver. `Stone.dip()` brings the hand into the pouch from outside it, clear of the belly, and `stone_throw()` draws the hand's path for both his throws and the fetch.

#### Gollum

Gollum (`units/gollum.py`) is a Hobbit but no runner. He crouches on bent legs like a frog, his left hand flat on the ground and his right lifted and clawed. He has the 16 bones and styles of his own (The clip library below), which keep that hand (`paw`) down in the model's own frame (`pinned()`) or set it pawing.

- **Bends.** His arms and legs are two pieces each. The upper piece closes in a bony point just past the elbow or knee, and the lower in one inside it, because his limbs fold too far for open ends to stay hidden. His body bends at the thin waist, and his head and long neck turn where the neck leaves his shoulders.
- **The ground.** The loincloth's front flap hangs nearly to the ground on `hips`, so every clip that moves his hips is `grounded()`. In the stun, the claw is kept off the ground by measuring its own parts.
- **`paw_down(clips, paw='l', held=...)`** keeps the paw flat on the ground, and the body out of it, in a library style (his `raise`).

### Dwarves

Balin and Dáin follow Gimli: his heavy `run` and his `knees` death, with the legs split at the knee and the body split at the belt: Balin's coat a skirt and a chest, and Dáin's mail skirt on his hips and his breastplate on his spine.

- **A long beard** is in two parts: the top on `head`, the rest on `beard`, which hangs from the chin (`Rig(bones={'beard': ('head', 'beard_root', 'beard_tip')})`). `hanging(clips)` takes back most of the head's nod and tilt (`share`, 0.8), so the beard hangs down the chest as the head nods, looks up or lolls, and rests it on the ground where it would go under. A lower beard that starts with a band tucked under the top opens no seam.
- **A standard.** Balin carries his as Aragorn does, with `fit(pole='l')`, and `free=('cast',)` leaves it to his cast, `plant`. Balin swings his walking axe across his front with `overhand` (`wide` 0.4, `slant` 25) so the haft clears his coat.
- **A weapon in both hands.** Dáin's war hammer is bound to the hand low on the haft. `both_hands(fit(clips))` keeps the other hand on the haft in `idle`, `move`, `attack` and `cast`. The hand slides along the haft as far as it must to reach (`Haft.on()`), and lets go in `stun`, `death` and `victory`. His blows, `smite` and `slam`, key the middle of the two hands and the way the haft points (`haft_blow()`). From fist to head, the haft is about as long as the hex's radius, so the blows come down in an arc on the other hand's side, where they also show past the body from behind.
- **Blows before a long beard.** Dáin's arms are short for his long beard: his hands can't meet on the haft before it, and bending over a blow brings his head down onto them. So his `smite` and `slam` take `beard`: his hands stay beside and past his beard, the haft is heaved up on his left, past his face rather than over his head, and brought down in front of his beard, and his hips are held back so his beard stays behind the haft.
- **Bending without gaps.** A piece that tucks into the next goes in deep enough to stay there as the body bends, as Balin's chest does inside his belt. Dáin's `waist` is marked at the back of his body, so his spine bends about the back of his waist and the back of his armour stays closed under his shield as he slumps. Dáin's sleeves are closed past the elbow, so their hollow doesn't show as his elbows fold to the haft.

### Gondor

Aragorn is Gondor's reference rig, and Boromir, Faramir and Beregond share his run (`heavy` 0.3, `lean` 10). Each has a `cape` bone except Faramir, whose hooded cloak is on his spine and who has `string` and `arrow` instead. Their boots, legs and arms, and Aragorn's long coat, Boromir's jerkin, Faramir's tunic and Beregond's surcoat, bend at rings they already had, so the rigs cost no triangles. Aragorn's standard is a pole (`fit(pole='l')`).

### An archer at the draw

Every bow archer in the roster is built at the draw, so `shot` with `drawn` is theirs. `shot` without it draws from a rest pose they don't have. Faramir (`units/faramir.py`) is the reference.

A rigid bow can't let its string down, so two bones of the model's own do it, both hanging from the bow hand:

- `string`, from the nock (`nock`) to where the string's middle rests let down (`loose`), on the straight line between the bow's tips. The string's two halves are bound to the bow hand, with their ends at the nock following `string` (`bone('hand_l', follows=...)`).
- `arrow`: the nocked arrow, from the nock to its point (`arrow_point`).

The script also needs `hold('l', grip, top, grip + aim)`, the bow from its grip to its upper end, facing where it shoots; the joints `quiver_mouth` and `quiver_foot`; and `Rig(bones={'string': ('hand_l', 'nock', 'loose'), 'arrow': ('hand_l', 'nock', 'arrow_point')}, clips=fit({...}, bow='l'))`. `fit(bow=...)` keeps the drawing hand on the string in `idle` and `move`. In `stun`, `death` and `victory` it lets the string down over the first frames; the arrow stays in the drawing hand's fingers, and in a death falls with the bow.

The clips:

- The shot (`('shot', {'drawn': True})`) is loosed on frame 3 with a jolt (`jolt` below). The loosed arrow goes into the quiver, standing in for the one the viewer flies, and the hand fetches a fresh arrow over the shoulder, nocks it and draws again.
- The cast `shot` raises the bow `rise` degrees and looses on its height frame, with a harder kick (`recoil`).
- `aloft` holds the bow up at arm's length, its face out to its side, so its curve shows from behind and the string clears the head (`out`, `height`, `lean`). Its `clench` is where the drawing hand goes: down to the chest by default, out in front for a chest turned under the hand.
- For a stun, `dazed` with the bow hand and `low` lowers the bow. The string is let down and the arrow stays in the drawing hand's fingers, so a drawing hand at the cheek takes `off_ahead`: it comes down off the string, out before the chest, and turns the arrow down past the bow (`let_down()`). Sagging by the body would take it into the chest and the arrow, still pointing where it was drawn, out of the hex.
- For a death, use `knees` with the bow hand and `dropped`. The bow's top falls forward as the knees give; `fall` sags the bow arm back and down then, so it stays in the hex between frames.
- The drawn shot, and the cast `shot`, take more options:
  - `deeper` is how far past its draw the string is pulled before the loose, as a share of its travel. About 1 draws an archer built half drawn fully, as Legolas is.
  - `quiver='hip'` fetches the arrow from a quiver at the drawing hand's hip, which rides on `hips` (Haldir); the arrow comes up out of it point first.
  - `anchor='chin'` is for an archer that draws to under its chin, ahead of its face (Legolas), where flying back past the ear would go through the face. The hand flies out past the front of its shoulder and fetches the arrow well clear of the head.
  - `jolt` (0 to 1) is how hard the loose reads at the game camera's distance: the body, the bow, the drawing hand and the head thrown back. The attack takes 0.65 and the cast `shot` 0, a light loose.
  - `wide` is how far out to its side the fresh arrow swings on its way to the string.
  - `point` and `gather` are for a bow drawn close before the face (Gorbag). As the fresh arrow is nocked, the bow tips forward `point` degrees about the nock, its arrow pointing at the ground. It comes in only a share `gather` of the way its slack string would bring it, so its upper limb and the arrow keep clear of the face. `flurry` takes `point` too.
- `flurry` is a cast of arrows loosed as fast as they can be nocked: `shots` of them, `every` few frames from its height, as the sim looses them. The hand snaps to `snap` at each loose and is back on the string with a fresh arrow the next frame; each loosed arrow goes into the quiver. `sweep` turns the body across them for a volley.

### The Nazgûl

The Ringwraith (`units/ringwraith.py`) is the Nazgûl's reference rig. Khamûl and the Witch-king follow its look on their horses.

- **The hood is the head.** It turns at `neck`, inside the mantle's collar, up to `crown` at the hood's peak.
- **A robe to the ground, in three pieces.** The black cloak and the grey robe in its opening split at rings they had, each piece reaching inside the next:
  - the chest on `spine`, from a ring inside the waist;
  - the skirt on `hips`, down to a ring below the knees, inside the lower robe;
  - the robe below the knees, with its ragged hem, on a bone of the script's own, `robe`, which hangs from `root`: `Rig(bones={'robe': ('root', 'robe_top', 'robe_foot')})`.

  `robed(clips)` (`clips.py`) moves the lower robe in every frame:
  - it goes where the hips take it and turns as they turn about the upright;
  - it takes back 0.8 of their pitch and tilt (`share`), so it hangs upright;
  - it twists after the knees (`sway`), and its hem lifts on the side of the knee that comes forward (`kick`), so the stride shows through it;
  - it rests on the ground wherever the hips would take it under.

  Because it hangs from the root it is not part of the trunk, so `grounded()` lets the hips sink into it, and the death goes down into its own robes.
- **Boots under the hem.** The legs are hidden. A pair of dark boots (on the foot bones, with a short leg on each shin) shows under the grey robe as it runs; the robe's hem is raised for them.
- **Sleeves** bend at the elbow: the upper sleeve runs on past it and the lower starts above it, at rings the sleeve had, so they cost nothing.

### Rohan on foot

Éowyn and Háma follow Éomer's remade look. They run as Men do, with Aragorn's run (`heavy` 0.3, `lean` 10), and hold the shield up as they run (`off='high'`), as Beregond does. Their boots bend at the ring round the ankle and their mail at the belt, at rings they already had.

- **Éowyn** (`units/eowyn.py`), 16 bones. Her thighs, which the kirtle hid, are added as green hose from the hip down into the boot, so strides and kneels show legs. Her hair's cap and the tops of her locks ride her head, the rest and her short cloak her spine.
- **Háma** (`units/hama.py`), 17 bones with a `cape`. His knee is at the top of his boot's cuff, where his leg already went into it, so his rig costs no triangles. His hair and braids ride his spine. His spear is a pole planted beside him, as Aragorn's standard is: `fit(pole='r', free=('attack', 'victory'))`. A spear 1.93 long held by its middle can't be thrust level in a hex 1.88 across. So `thrust`'s `rise` (55) points it up over the shield, `out` (35) turns it to his right so the blow shows from in front and from behind, and `wide` (0.15) draws the wind-up clear of his chest.

### Elves

Legolas (`units/legolas.py`) is the Elves' reference rig. Haldir, Elrond and Galadriel follow his run.

- **One people, one way of moving.** Every Elf runs `run` with `heavy` 0.1, `stride` 0.42, `lift` 0.32 and `lean` 6: a light, upright run with long strides, unlike the Dwarves'.
- **Bends, for no triangles.** Legolas's and Haldir's tunics are a skirt and belt (Haldir's sash) on `hips`, and a chest (Legolas's leather jerkin) on `spine` from a ring inside the belt. Long hair lies on `spine` with its top ring following `head` (`bone('spine', follows=...)`), so it stretches between them as the head turns.
- **Archers** (An archer at the draw above).
  - Legolas stands half drawn and anchors under his chin. His shot draws fully first (`deeper` 1.0), and with `anchor='chin'` his drawing hand flies out past his shoulder and fetches the next arrow well clear of his head. His cast, Flurry, is `flurry`: five arrows.
  - Haldir's quiver hangs at his right hip, on `hips` (`quiver='hip'`). His cast, Lórien volley, looses its three arrows together, so it is a heavy `shot` from the draw, raised 10 degrees (`rise`), rather than a `flurry`.
  - Legolas's drawing hand rests across his chest. Falling, he kneels on his bow, held upright in his left hand, and reaches to the ground with his right (`knees` with `hand='r'`), rather than dropping the bow.
- **Robes to the ground.** Elrond's robe and Galadriel's gown are built as the Ringwraith's robe is (The Nazgûl above), and move with `robed()`. Their legs are hidden, with only the joints marked, and their shoes show under the hem as they stride.
- **Sorcerers.** Elrond's open hand is described with `hold()` from the wrist to the fingertips, the palm as its face; Galadriel's star-glass from the fist to the top of its light. So `bolt` punches them out at the foe, and its shot leaves from their middle, a little before the palm or the light (its `muzzle`, Building a model above). Elrond's staff is a pole (`fit(pole='l', free=('cast',))`), and his cast, Healer of Rivendell, is `plant`. Galadriel's cast, Light of the Eldar, is `beacon`.

### The Istari

Gandalf (`units/gandalf.py`) is the Istari's reference rig. Saruman and Radagast share his run and his styles, so the wizards move alike.

- **One people, one way of moving.** Every wizard runs `run` with `heavy` 0.2, `stride` 0.4, `lift` 0.2, `lean` 8 and `off='steady'`: a short, low run under the robe, the other hand kept where it rests.
- **A staff stood beside him** is a pole: `fit(..., pole='r', free=('attack', 'cast', 'victory'), ahead=1.0)`. As he falls it topples straight ahead of him (`ahead` 1.0) across the hex. His attack, cast and victory move it themselves. Radagast holds his in his left hand: `pole='l'`, and every style with `hand='l'`.
- **Robes to the ground** are built as the Ringwraith's are, and move with `robed()`. Gandalf's grey cloak to the ground is split the same way, in three pieces on `spine`, `hips` and `robe`. Their legs are hidden, with only their joints marked, and the boots on the foot bones step out from under the hem. `waist` is marked at the back of the waist, so the chest stays inside the belt as the spine bends. They die with `knees` and `behind` -0.06, which tucks the feet under the robe rather than out behind it.
- **Long beards.** Gandalf's and Saruman's hang from the chin on `beard`, as Balin's does (`hanging()`), starting with a band tucked under the top. Radagast's is short enough to stay on `head`.
- **The other hand.** Gandalf's left rests on Glamdring's hilt, sheathed at his hip, as he stands, runs and shoots (`resting()`). Saruman's palantir drops by his knee as he falls (`dropped`). Radagast's bird is on a bone of the model's own, `bird`, from `hand_r` up through the bird from its feet, so it can fly off in his cast.

### Orcs

Gorbag (`units/gorbag.py`) is the Orcs' reference rig. Grishnákh, Uglúk, Lurtz, Gothmog and Shagrat follow his run.

- **One people, one way of moving.** Roster Orcs use `run` with `heavy` 0.7, `stride` 0.3, `lift` 0.25 and `lean` 6: low and quick, the knees well bent and the body over them. The stoop is in the rest pose, as Gothmog's deeper hunch is, so the Uruk-hai, Uglúk and Lurtz, who are built upright, move the same way standing taller.
- **Bends, for no triangles.** Each body is split at the belt: the breeches, skirt or mail and the belt on `hips`, and the jerkin, cuirass, chest plate or bare chest on `spine` from a ring inside the belt. Legs and arms built as a thigh and a shin, or an upper arm and a forearm, overlap at the knee and the elbow. Grishnákh's limbs are two pieces that overlap at the joint's ring (`jointed()` in his script): the upper reaches past it, a little wider, and the lower starts before it, inside. Uglúk's mane rides `head` above his nape and `spine` below it, so it falls from his head onto his back as he turns. Cowls, capes, mantles, pauldrons and quivers ride `spine`; loincloths, kilts and tabards hanging from the belt ride `hips`.
- **Archers** (An archer at the draw above).
  - Lurtz draws to his jaw as Faramir draws to his cheek, and takes Faramir's shot. His cast, Piercing arrow, is the heavy cast `shot`. His drawing hand rests under his jaw, before his chest, so when dazed it sags in front of the chest (`dazed`'s `off_back` 0) rather than swinging back into it.
  - Uglúk draws the yew bow of the Uruk-hai in his left hand to his jaw as Lurtz does, and fetches his arrows from a quiver at his right hip (`quiver='hip'`, as Haldir's). His cast, Bred for war, is a shout of his own (`shout()` in his script).
  - Gorbag draws a short bow close before his jutting face, to under his chin (`anchor='chin'`). As the fresh arrow is nocked his bow tips forward (`point` 35) and comes in only a share of the way (`gather` 0.3), and his hand snaps out to his side from the loose (`snap`). His cast, Volley, is `flurry`: three shots `every` 3 frames, his hand snapping out and a little down, so it comes back to the string under his jaw rather than through it.
- **Gothmog's hooked blade** goes from his fist up the haft to the top of its hook (`hooked_blade()`), its edge out from his head (`edge_out()`), and his war-banner is a pole (`fit(pole='l', free=('cast',))`). His `overhand` swing starts wide of his ears (`wide` 0.51) and turns across his front (`slant` 24). The hook drops another 30 degrees after impact.
  - His rally (`plant`) takes the blade up beside his head (`out` 0.45).
  - Falling, he keeps it upright beside him as the banner topples: `knees` with `hand='l'`, where `holding()` lays the banner down, and the blade is in the hand `knees` rests upright.
- **Shagrat** is hunched and long-armed, a big Orc of Mordor. His cast, Captain of the Tower, is a sweep of his own (`captain()` in his script): the blade swept level round his front, low under his hunched head, out to either side and back, the shield braced after it. The library's `sweep` swings at an upright body's shoulder height and took the blade through his head.

### Men of the Enemy

Gríma (`units/grima.py`) and the Mouth of Sauron (`units/mouth-of-sauron.py`) are robed to the ground and rigged as the robed Elves and the Istari are, with `robed()`. They run the Elves' run under the robe (`off='steady'`), Gríma stooped forward (`lean` 12).

- **Gríma**, 18 bones: the 16, `robe` and `knife`. His knife rides its own bone from his right hand, so his attack is `pelt` with `stone='knife'`: the knife flicked overhand at the foe and another drawn from the sheath at his hip (the joint `pouch`), as Pippin's stones are. His cast, Wormtongue, is a whisper of his own (`whisper()` in his script): he leans in, a hand cupped at his mouth.
- **The Mouth of Sauron**, 17 bones: the 16 and `robe`. His right hand is raised and open: his attack is `bolt`, thrust out from it. His left fist holds up the mithril coat, which he raises high overhead for his cast, The Herald's tokens (`beacon`, `hand='l'`).

### The Large units

Treebeard (`units/treebeard.py`) and Sauron (`units/sauron.py`) are built at full size and rigged with `Rig(kind='large')`. Each is the only unit of his people, so each is his own reference. Both are slow and heavy, with a heavy run.

- **Treebeard**, 19 bones: the 16, `beard`, `leaves` and `boulder`.
  - **Bends, for no triangles.** His legs, trunk and arms split as the troll's do, each lower piece inside the upper and a little narrower; the belly ring is dropped for the trunk's. Its ridges wind alike in both, so they line up, and the spine bends about the back of the waist. The shin's flare ends above the ankle, so it stays out of the ground as the shin tilts.
  - **His beard and leaves sway.** The beard hangs from the chin on `beard`, its top along the cheeks following `head`; the crown of leafy branches on his head is on `leaves`. `swaying()` makes both trail after the head, and the beard hang from the chin as he bows or rears (`share` 0.6).
  - **His lichen,** his `trim`, is in five patches, each bound to the piece of bark it lies on and placed clear of the knees and the waist's seam. Each patch is flat facets, where his 3★ model has low domes (`domes=True`): flat-shaded and skinned, every facet has vertices of its own, so his rigged models spend them on detail. His 2★ model is built on this one, so its lichen is flat too.
  - **His size.** For the same reason, his clumps and the tips of his fingers, toes and twigs are quads, each pair of triangles sharing one facet's shading (`paired()`), and faces wholly inside a solid part on the same bone are left out (`leave_out_unseen()`).
  - **His 2★ boughs** (`units/treebeard-2.py`) are on `spine` and spread no wider than the moss and twigs on his shoulders, inside the hull of everything on his 1★ spine. So his hands, which his clips keep out of that hull (`kept_between()`), move as they do at 1★.
  - **The boulder** is on `boulder`, hanging from the right hand, for his cast, `heave`, which needs the joint `boulder_inside`, where the hurled boulder waits inside his chest until he tears up another. His open left hand swats (`swing`, `hand='l'`).
- **Sauron**, the 16 bones and none of his own: in black spiked plate from head to foot, he wears no cape or robe.
  - **His legs show** and bend at the knee. His skirt of long iron lames hangs from the belt to below the knee: its two front panels are tassets, each on its thigh, so they move with his legs, and the rest is on `hips` with the belt.
  - **The mace** is about as long as the hex is wide. Sweep uses `reap`. His open left hand bears the Ring and drops by his hip when dazed (`off_low` 0.7).
  - **His basic attack** (`forward_strike` in `character/sauron.py`) raises the Ring, turns his right shoulder forward and drives the mace into the next foe’s chest on frame 7 of 27. He holds it there through frame 12 and recovers wide of his breastplate. The lunge and `bounding_step` supply the stride. Reach stays within 1.3 in the forward 30 degrees (`docs/viewer-spec.md` section 4, Size).
- **Deep slumps:** both use `knees` with `back` 0.15, which settles the hips back as they fall, so their heads stay inside the hex.
- **The Olog-hai** (`units/olog-hai.py`), from roster slice B, is Large too, rigged with `Rig(kind='large')` and the 16 bones, on the Cave Troll's pattern. It holds a war-hammer in its right fist and a round shield on its left forearm. The shield is bound to `hand_l`, so `fit()` keeps it in its room with the hand. Its attack is a blow of its own (`hammer_blow()` in its script), since the library's `smash` swung its elbows out past its hex. Its cast, Troll's grip, is its own too (`grip()`): its left hand clutching far ahead at the release, hauled back as the foe is dragged in, and the hammer brought down 8 frames later. It dies to its knees, slumping back (`slump` 0.8, `back` 0.25).

### Roster slice C

Glóin, Alatar, Bandobras and Arwen joined with roster slice C (`docs/viewer-spec.md` section 4, Models), each with an idle and victory of its own in `character/`. All four are `fit()` with `between`.

- **Glóin** (`units/gloin.py`) rests his fist on his hip. His attack offsets the viewer’s lunge for each gear size, planting the left boot through impact and landing on his right boot afterward. `gloin-3.py` models the envoy.
- **Alatar** (`units/alatar.py`), 18 bones: the 16, `robe` and `beard`. Robed on Saruman's pattern. His 3★ is set out on the road into the East, a blue flame held up on his open left hand (`alatar-3.py`).
- **Bandobras** (`units/bandobras.py`), 33 bones: the 16, `cape` and the horse's 16. Frodo's body and head built 1.1 times bigger, on a horse 0.82 the size of the Men's (`horse(..., scale=0.82)`). His cast, Bullroarer, is his own (`bullroarer()`): the club drawn far back, its plane tilted out so it clears his leg and the horse, and swung round through the foe ahead. His 3★ is the Battle of the Green Fields (`bandobras-3.py`).
- **Arwen** (`units/arwen.py`), 34 bones: the 16, `cape`, `hair` and the horse's 16. Her long hair hangs from her head (`hanging(..., bone='hair')`). She rides without reins, her left hand resting on her thigh. Her cast, Evenstar, is her own (`evenstar()`): her hand drawn in to her breast, then lifted high and open over her allies. Her 3★ is Queen Arwen giving the Evenstar (`arwen-3.py`).

### Roster slice D

Shelob joined with roster slice D (`docs/viewer-spec.md` section 4, Models), her idle and victory in her script with her other clips (her bones and clips: `docs/viewer-spec.md` section 4, Rigs and clips).

- **Shelob** (`units/shelob.py`) is a creature of her own shape, rigged as the Watcher is with `Rig(kind='large-creature', bones=...)`, so the kit needed nothing new. The body's bone turns at her waist, so her fore-body rears without tipping her abdomen into the ground. Her clips are her script's own functions, posed with IK of her own (`channels()`): a pose gives each leg's claw, the way its foot lies and the way its knee bends, as offsets from where it stands or outright. `keyed()` eases between poses with every leg's values worked out first, so a leg passes smoothly from one to the next.
- **Her room.** Legs long enough to splay to 0.88 in a hex of 0.94 set her limits: her body can rise only about 0.2 before her knees leave the hex. So when she rears, in `attack`, `cast` and `victory`, her first two pairs of legs rise with their knees bent up and back over her. Her cast lifts her abdomen against her rear as she rears before swinging it down and forward under her, its sting reaching the edge of her hex at the release, where a longer abdomen would have struck the ground or her legs.
- **Her legs keep out of her body.** Her raised forelegs bend their knees up and back, not inward, and spread as she lunges. Her hind legs stand splayed, clear of her flanks, and curl beside her abdomen as she dies. Bent inward, or closer in, they crossed through her fore-body, her abdomen and her flanks.
- **Her 2★** (`shelob-2.py`) has the leavings of her prey in grey web (Gear models above). **Her 3★** (`shelob-3.py`) has the bundle bound in her cords on a bone of its own, `prey`: on her back as she fights, and flung down at the front of her hex in `moment` and `victory`, where she rears over it as Sam found her over Frodo, her eyes' glow raised.
- **Checking her clashes.** `clash.py` checks her with her fore-body as the chest (`chitin --chest-on=body`): her tibiae and feet as carried (`--carried=leg_1_2_l,...,leg_4_2_r`) against her body and abdomen (`--targets=abdomen`), and her sting and her abdomen as carried against all 24 leg bones.

## The clip library

`clips.py` keyframes each clip on every frame, at 30 frames a second, from a few channels a style gives for each frame: the hips' movement and each bone's turn, and for arms and legs a target the IK reaches. The channels, all optional, are:

- `hips_at`: where the hips move to, as an offset from where they stand;
- a bone's name (`hips`, `spine`, `head`, `cape`, ...): its turn from its parent, (pitch, tilt, yaw) in degrees: pitch about X tips the top forward (towards -Y), tilt about Y tips it towards the model's left (+X), yaw about Z turns the front towards the model's left;
- `hand_r_at`: where the right wrist reaches, a point that moves with the chest, posed by IK; `elbow_r` is where the elbow points; `hand_r_aim` turns the hand and what it holds from its rest, most easily `rig.aim('r', axis, face)`; `hand_r_world` (0 to 1) moves all three from the chest's frame to the model's own;
- `foot_r_at`: where the right ankle goes on the ground, posed by IK, with `knee_r` where the knee points and `foot_r` the foot's turn on the ground;
- the same for the left (`_l`). An arm or leg without a target turns bone by bone.

Arms reach with the chest or, for a weapon's path drawn where it goes, in the model's own frame. Feet are placed on the ground, so they stay planted while the body moves above them. A script picks a style by name, with options, or writes its own function:

```python
Rig(clips={'idle': 'ready', 'move': ('run', {'heavy': 1.0}), 'attack': ('chop', {}), 'cast': my_cast, ...})
```

The styles for figures on foot, and their options, are below. The mounted styles are under Riders and mounts, the beasts' under Beasts, and the archers' options under An archer at the draw.

| Clip | Styles and their options |
|---|---|
| `idle` | `ready`: two breaths and a slow shift of weight a loop. `lurk`: crouched like a creature, one hand flat on the ground, quick shallow breaths and a darting look |
| `move` | `run` plants each foot at board speed for part of a stride. `support()` lowers the hips or mount to keep the feet within reach. `heavy` deepens the crouch and softens the bounce. `lead` sets the starting foot. Arms use `high`, `pump`, `brace` or `steady`. `scuttle` adds a third contact on one hand, with `flat` for long feet and `splay` for wide knees. |
| `attack` | `overhand` carries the grip forward through a four-frame downswing. `wide` sets the wind-up width and `reach` the forward wrist target in arm lengths. `slant` turns the cut across the body and `drop` lowers the blade after impact, both in degrees. The film study retains `chop`. `swing` uses `wide` as above, `ahead` for belly clearance and `draw_back` to retract before lifting. `thrust`: `guard` keeps the shield still before the body, `out` turns it to its side, `wide` draws it back clear of a body `out` turns it into, and `rise` points it up, as a long spear is thrust over a shield. `shot` with `drawn`, for an archer built at the draw (An archer at the draw above). `throw`. `bolt`, a sorcerer's: an open hand (described from the wrist to the fingertips, its palm as its face) or a light drawn back behind the shoulder and punched out at the foe as the body lunges after it (`lunge`, 0 to 1), its target `reach` of the arm beyond where the arm can go. `point`, a sorcerer's shot from a staff stood beside the body: drawn back over the shoulder (`back`), then thrust out at the foe `tip` degrees from upright and `inward` across the front, which keeps its head in the wedge ahead, the hand pushed `thrust` of the arm ahead as the body lunges (`lunge`). `smite`, for a weapon held in both hands (Dwarves above); `beard` keeps the hands and the haft before a long beard. `pelt`: a stone thrown overhand from a hand cocked by the head, then the next fetched (`Stone`, A thrower of stones above), or with `stone='knife'` a knife. `rake`: a claw raked down. `smash`, for a weapon too long to swing level in the hex: over the top and down steep by the knee; `onto` brings it down before the body by its middle instead, onto the foe ahead, the weapon's shoulder turned forward; `drop`, `coil` and `slow` keep its swing in (Fitting clips to what a model holds below) |
| `cast` | `sweep`: a wide, level sweep round the front, with `guard` the shield up after. `staff`: a staff raised high. Glóin’s `overhand` cast adds a high salute after the blow. The film study retains `rally`. `horn`: a horn sounded, the head thrown back (needs the joints `mouth` and `mouthpiece`). `bash`: the shield on the other arm driven forward. `shot`: a heavy shot from the draw, raised `rise` degrees. `plant`: a standard heaved up and planted with a stamp as the weapon is thrust high, `out` taking it past a big head. `slam`: `smite`'s blow slammed into the ground, with `beard` as `smite`'s. `duck`: down and away into the cloak, an escape. `brace`: what the other hand holds thrust up before the face as a shield. `lunge`: a lunging stab, with `reach` and `rise` for a long blade and `wide` to clear a round belly. `grasp`: the free hand thrust out at the enemy's face. `riposte`: the shield up, then swept aside as the blade is driven past it, `out` to its own side. `flurry`: arrows loosed as fast as they are nocked. `beacon`: a light lifted high overhead. `bar`: a staff struck down on the ground `ahead` of the body, the other hand thrust out (`thrust`). `hurl`: a staff raised as the other hand holds what it carries up before the face (`gaze`), then swept down to point at a foe far off. `flock`: the other fist flung up, so that a bird on it (`bird`) flies out towards the foe and back. `riddle`: `lunge`'s stab under a raised finger, drawn back clear of a round belly. `skim`: a stone skimmed side-arm, then the next fetched. `bites`: bites as fast as the jaws snap. `heave`: a boulder lobbed from behind the shoulder, then another torn up from the ground (a `boulder` bone, and the joint `boulder_inside` where the hurled one waits). `reap`: a weapon too long to swing level, swept round the front by the turning body, tipped `drop` degrees down and `turn` degrees either way |
| `stun` | `dazed`: knees soft, swaying, the head lolling, the weapon drooping; `low` and `off_low` bring what either hand holds up high down to hang by the hip; `off_back` is how far back the other hand swings, 0 for a drawing hand resting before the chest; `off_ahead` brings a drawing hand at the cheek down off the string and out before the chest. `cowed`: dazed on all fours |
| `death` | `knees`: down on the knees and slumping forward, the weapon dropped in front; `lay` is how high it comes to rest; `dropped` lets the other hand's horn or banner fall by the knee instead of resting it upright as a shield; `behind` is how far behind the pelvis the feet are tucked, below 0 keeping them under a robe; `back` settles the hips back, so a tall body that slumps deep keeps its head in the hex; `fall` is where the weapon hand goes as the knees give, back and down for a long bow whose top falls forward. `sprawl`: reared back, then flat on the belly |
| `victory` | `raise`: the weapon thrust up high and held; `out` is how far out from the shoulder the fist goes up, and `lean` tips a long-hafted weapon out to its side. `aloft`: an archer's bow held up at arm's length, its `clench` moving the drawing hand |

Each style was tuned on the units that use it; the sections above name them. No unit uses `throw`, `staff` or `shot` without `drawn`: they have only been tried on Gimli's rig. No unit uses `draped()`, `chop`'s `early` and `slow`, `rally`'s `lead` and `elbow`, or `smash`'s `drop`, `coil` and `slow` either: they kept blows in the hex between frames before attacks and casts had their room ahead (Fitting clips to what a model holds below).

A new style joins the library by being written in `clips.py` with `@style(clip, name)`. It gets the rig, whose measurements (joints, how far each arm and leg reaches, what each hand holds, the rest pose, and the parts on each bone with `points()` and `lowest()`) size the motion. It returns a `Clip`: its length in frames, whether it loops, the frames it marks (`strike`, `height`, and `off` for a cast that sets off on a dash), the frames a cast with several hits strikes or looses on (`hits`) and its channels at each frame, keyed in its own time and retimed by `made()` (Timing below). `Keys` builds a one-shot clip from key poses with an easing into each, and lets a head or cape follow a frame or two behind. Loops are sums of sines that come back to where they start.

Nothing goes under the ground. A foot placed on it rises by `sole_lift()`, measured on the foot's own parts, so every corner of its sole stays out of the ground as it rolls. A keyed clip that brings the body down to the ground, as `knees` does, is wrapped in `grounded()`, which stops the feet and the hips where their parts touch it instead of letting them pass through.

The viewer moves one hex per cycle and blends a move into an immediate attack over two ticks. `long_step` adds push-off and landing for long melee. One-shots except `death` and `victory` return to rest.

### Idle and victory

Every unit takes `idle` and `victory` from `character/<id>.py` (with `_` for `-`), not from the styles above. Each module's `CLIPS` gives the two as a unit's `Rig` takes them, wrapped as its script wraps its other clips, and `Rig.build()` takes them where the script gives none of its own (`rig.character_clips()`), so a unit's 1★ model and its 2★ gear model share them. They are in the unit's own character and big enough to read at the game's camera (`docs/viewer-spec.md` section 4, Rigs and clips). They were chosen in a study (`anim-study/roster/`), whose README says what each does and what still reads weakly. An idle lasts 1.5 to 4 s and a victory up to 3 s, and their files are bigger for it (`rig.MAX_BYTES`).

- Some modules hold helpers other units import: `frodo.py` the Hobbits' and Dwarves', `faramir.py` the archers', `gandalf.py` those with a staff, and `eomer.py` the Riders'; `common.py` the helpers several share.
- The monsters and summons keep the library's styles, named in their scripts, and Shelob has hers in her script. A unit's script that names its own `idle` or `victory` keeps it, as a study's build does.

### Timing

Every style keys its clip in its own time: an attack's blow or shot on frame 3, and a cast's height on a frame of its own, 3 to 6, after a few frames of wind-up from a first frame already drawn back. The sim lands a melee blow 7 frames after its attack, and an ability at the end of its wind-up, 11 to 18 frames after its cast, striking or loosing again every 3 frames for several hits (`docs/viewer-spec.md` section 4, Rigs and clips). `made()` fits each style's attack and cast to them (`timed()`), so every unit's timing comes from the sim:

- `rig.timing(unit)` reads them from `packages/sim/src/data`: whether its template is a melee one (`MELEE_TEMPLATES` in `templates.ts`), whatever its Range; its ability's `windupSeconds`, `hits` and whether it dashes; and `meleeHitSeconds` and `multiHitSeconds` (`rules.ts`), with the viewer's `SHOT_DELAY_TICKS` (`src/playback.ts`). A gear model takes its unit's. A monster's range is its own stats' (`monsters.ts`), and a summon's the stats it is made with (`rig.SUMMON_STATS`). A change to these in the sim needs only a rebuild.
- **Ranged attacks** brace before frame 3, then follow through. Drawn bows use their own string and recoil keys.
- **Melee attacks** start 12% into the first key. `footwork.py` matches steps to the viewer’s lunge at each gear scale. Boots and hooves plant through frame 7. A `landing` mark preserves custom steps. Shelob alternates claw pairs during her return.
- **A cast** reaches the frame it releases on at the end of its wind-up: its height, or for an ability that dashes or charges the frame its style springs on, which it marks `off` (`lunge`'s frame 2, `charge`'s and `leap`'s frame 1), since `move` carries it on from the release (`docs/viewer-spec.md` section 5). It starts `BEGIN` of the way into its first key and eases into it, and the frames it keys before its last 2 (`FAST`) play slowly over the rest of the wind-up, the staff raised or the bow drawn at leisure. Its last 2 frames, the blow, the loose or the stamp, its hits, and 4 frames after the last (`FOLLOW`) play at their own pace, so a flurry still looses every 3 frames. The recovery is drawn in only as far as it must be to keep the clip within its longest (`LONGEST`).
- An attack's or a cast's spec may give `begin`, how far into its first key it begins instead, 1 for already there: for a style whose first key can't be reached from rest without what the hand holds passing through the body. Sauron's `reap` and Treebeard's `heave` take `begin` 1: eased in from rest, the mace tipped steeply down swung through Sauron's chest, and the boulder went through Treebeard's trunk on its way behind his shoulder.
- `finish()` fails a model whose attack doesn't strike, or whose cast isn't at its height or doesn't strike or loose again, on its unit's frames. The export writes them into the armature's extras as `strike` and `hits`, which `test/models.test.ts` checks against the sim. The test also checks that the attack plays on more than 3 frames past its strike, and the cast more than 3 past its last hit, so each recovers. A script's own clip function times its own clip.
- **Out of step.** A unit whose template or ability changes in the sim before its models are rebuilt is listed in `PENDING.modelTiming` (`test/pending.ts`), with why. The models test skips its timing and muzzle there, and fails once its models fit the sim again, so the entry comes off.

### Fitting clips to what a model holds

A style moves a figure as it would move anyone. `fit()` fits a `Rig`'s clips to what the model holds:

```python
CLIPS = fit({'idle': ('ready', {}), 'attack': ('chop', {'steep': 22.0, 'out': 40.0}), ...}, pole='l')
```

- **In every frame** it draws in a hand whose item would reach out of the clip's room, keeping it 0.92 (`room`) from the centre. In `attack` and `cast` (`rig.ACTIONS`) it measures against their room ahead (`rig.measured()`: a point in the wedge ahead counts `HEX_RADIUS / AHEAD_REACH` of its distance), so what a hand holds may reach 1.27 straight ahead, the same share of that room. The drawn `shot`, `flurry` and `heave` keep what the hands hold in the same room, and `heave`'s boulder flies on as far as it lets it. It also lifts an item that would go under the ground.
- **`between=True`** keeps what the hands hold in the clip's room and out of the ground between frames too, as the client shows them (`kept_between()`), and a mount's feet out of the ground. Where a fast blow's arc would reach out of its room between two frames, the arm is moved by the same few degrees on both: the elbow bent further (`tuck`), the hand turned about the elbow's axis (`wrist`), or the whole arm turned about the chest's upright (`swing`). So the arc keeps its shape and only comes in. Re-placing the hand by IK would change how far each bone turns, and a blow that turns near half a circle in a frame would then swing the short way round, backwards over the head. No move may take what the hand holds out further between other frames, or deeper into the convex hull of the head, or of everything on `spine`, than the clip already did, by more than 5 mm (`GIVE`). So a blow drawn back close by the head can stay a little outside its room between frames, and `finish()` says so. A hand whose item would dip more than 5 mm into the ground between frames (`SUNK`) is lifted on the frames either side, and a mount whose hooves would is lifted whole with its rider.
- **`tweened(clips)`** does the same for a script that doesn't `fit()` its clips (Gimli, Éomer and Sharku), or for those in `only`.
- **Keeping a long blade's swing in.** The older `chop` and `rally` styles swing through a wide arc in the last frame before contact. These options share the swing over the frames before the blow, or keep the blade pointing in as it passes:
  - `chop`'s and `rally`'s `elbow` (0 to 1) brings the elbow forward and down on the frame before the blow, leading the blade, so the upper arm turns about a third less in the frame the blow comes down in.
  - `chop`'s and `cut`'s `early` turn the blade further down on the frame before the blow, and `cut`'s `across` turns it in across the front there, so it comes over level pointing ahead.
  - `smash`'s `coil` keeps the body turned to the weapon's side into the frame before the blow, so it uncoils into it and the arm swings less about the shoulder.
  - `chop`'s and `smash`'s `slow` lift the weapon back that many frames later, so the recovery, where it swings past level ahead, is eased over more frames.
  - The drawn `shot`'s `wide` swings a fresh arrow out less on its way to the string.
- **Blows that reach ahead.** With their room ahead, most blows don't need those options, since the arc they kept in passes ahead of the model, so they take the styles' own arcs. Sharku's cut keeps `across` and `early`, and Lurtz's shot `wide`, since without them the blow or the arrow still swings out past the side of the hex between frames. `lunge`'s `reach` and `rise` keep a long blade in the hex too: Merry's Barrow-blade and Grishnákh's Sneak go to the full stretch of the arm (`reach` 1), rising 10 degrees.
- **How far a blow may go.** A melee attack lunges 0.52 towards a target in the next hex at the blow (`docs/viewer-spec.md` section 5). So a blade reaching about 1.05 ahead on its strike goes about 0.1 into a Man standing there, and a chop passing about 1.1 ahead between frames cuts down through his head and shoulder. At game size both read as hits, so `kit.AHEAD_REACH` need be no lower. Casts don't lunge, so a cast's blade can stop short of the foe.
- **`pole='l'`** is for a pole stood on the ground beside the model: a standard, banner or staff, which `hold()` describes from the grip up to its top.
  - It stays planted in `idle`, `attack`, `cast` and `stun`.
  - It is carried upright and clear of the ground in `move`.
  - In `death` it tips over across the hex, to 48 degrees, so a 2-metre standard stays inside it.
  - It is lifted in `victory`.
  - Clips named in `free` leave the pole to their style.
- **`bow='l'`** is for an archer at full draw (An archer at the draw above).
- It works for riders too: `kept()` draws a rider's hand in, in the mount's frame.

Other wrappers fit clips to a model's own parts in the same way:

- `resting(clips)` keeps a hand on a part the hips carry, such as a sword's hilt at the hip, in `idle`, `move` and `attack` (Gandalf). `staff_at()` and `staff_way()` pose a staff's hand from where its grip goes and which way the staff points, for styles that move a staff stood beside the body.
- `hanging(clips)` hangs a beard or long hair from the head (Dwarves above), `robed(clips)` a robe from the hips (The Nazgûl above), and `paw_down(clips)` keeps a hand flat on the ground (Gollum above).
- `swaying(clips, bone)` makes a bone of the script's own trail after its parent, such as a beard or leaves, and hang (`share`). `draped(clips)` fits a long cape: it swings `share` of what a style gives it and never swings in under the body, under the ground or out of the hex. `placed()` puts a bone of the script's own where a clip wants it, in the model's frame.

## Previewing

```bash
blender --background --factory-startup --python-exit-code 1 --python packages/client/art/preview.py -- packages/client/public/models/gimli.glb /tmp/models/gimli
```

This writes a PNG per view and `sheet.png` with all of them. Add `--quick` to render only the three-quarter view, and `--fit` to frame the model alone instead of in the box every model shares. Add `--culled` to draw every material single-sided, as three.js would if the client culled back faces: a face wound inside out, which the double-sided export hides, shows as a hole. A rigged model is drawn in its rest pose.

### Previewing clips

```bash
blender --background --factory-startup --python-exit-code 1 --python packages/client/art/preview.py -- packages/client/public/models/gimli.glb /tmp/models/gimli --clips
```

`--clips` renders a rigged model's clips instead, as `<clip>.png` for each: a contact sheet of its frames, numbered with their times, seen from the game camera's 45 degrees from the front, the right and behind. Longer clips show a dozen frames, but every frame round an attack's strike and a cast's hits. `--clips=attack,cast` renders only those, `--frames=0,3,8` picks the frames, and `--size=400` renders each frame bigger for a closer look. A model taller than 1.5, a Large one or a rider, is framed with room above it for what it raises over its head.

Look for parts that come apart, a weapon through the body or the head, and feet through the floor. `finish()` already warns about frames outside the room or under the ground, and about the poses between them, and `clash.py` points to frames where a weapon may go through the head or the chest.

### Checking clashes

```bash
blender --background --factory-startup --python packages/client/art/clash.py -- packages/client/public/models/gimli.glb mail
```

`clash.py` looks for what a model's hands carry passing through its head or its chest, in every frame of every clip and the half frames between, and in the rest pose. What the hands carry is the parts on `hand_l` and `hand_r` and on every bone below them, such as an archer's `string` and `arrow`, Pippin's `stone`, Radagast's `bird` and Treebeard's `boulder`. The head is every part on `head`. The chest is the largest piece of the chest material on `spine`, the torso's material, so a quiver or a pauldron in the same material is left out; a chest in two materials takes both.

- `--clips=attack,cast` checks only those clips.
- `--leave=team` leaves materials out of the head, the chest and any other target, such as a wizard's `team` hat, whose brim stands out from the head.
- `--carried=forearm_l` tests the parts on more bones as carried, such as a shield strapped to a forearm, and `--targets=beard` tests the carried parts against more bones' parts.
- `--chest-on=body` names the bone the chest is on, for a creature with no `spine`, such as Shelob; a model with nothing on `head` has no head to test.

For each frame with a clash it prints the deepest point of each carried bone in each target, how deep and the materials involved, then each clip's deepest clash. A `CLASH rest` line is the model as built. It exits 0 whatever it finds.

A point counts when it is more than 4 mm inside the target's convex hull and under its surface by the nearest face. That overstates for wide parts, such as pauldrons, hoods, capes, a hunched chest or a head with big ears, whose hull takes in the space between them and the body, and for a mouthpiece at the lips or a hand drawn to the cheek, which are in the head by design. A real clash can be hidden too, such as a fist in a big beard or the butt of a haft inside the body behind the hand that holds it. It samples edges, not faces, so a flat blade's middle can pass through a thin part unseen, and it doesn't look for what the hands carry in the arms, the legs, the other hand or a mount. So check a report against a close render (`preview.py --clips=attack --frames=1,2,3 --size=400`), seen from the game camera's front and back, before changing anything.

Chest materials the models were checked with:

- On foot: Gimli `mail`; Aragorn `coat,jerkin`, his open coat over his jerkin; Boromir `jerkin,burgundy`, his jerkin laced over his tunic; Beregond `sable`; Faramir `buckskin`; Pippin `team,shirt`; Dáin `plate` with `--targets=beard`; Glóin `coat`; Alatar `team`; Lurtz `plate`; Uglúk `studded-leather`; Gorbag `leather`; Shagrat `mail,plate`; Gríma `robe`; the Mouth of Sauron `robe,armour`; Gandalf's gear model `cloak` with `--leave=team` and `--targets=beard`; Éowyn `mail`, her gear model `corslet`; Radagast `robe`; Saruman's book model `robe-ochre,robe-sage,robe-dove,robe-lavender,robe-gold`.
- Riders: Éomer `scale`, with `--carried=forearm_l`; Sharku `leather`, with the warg's head, jaw, neck and body as `--targets`; Bandobras `team,shirt` and Arwen `gown`, each with the horse's neck, head and body as `--targets`, and Arwen her hair and cape too.
- Large: Treebeard `bark,furrows`, his upper trunk (its moss is `moss`, and his `team` colour is on his leaves); Sauron `iron`; the Olog-hai `hide,iron`; Shelob `chitin` with `--chest-on=body` (Roster slice D above).
- Monsters and summons: the goblins `skin`; the Orc grunt `jerkin`; the Eye's Nazgûl `cloak`, with `--targets=spine`; the Cave Troll `hide,scales,belly`; the Balrog `hide,crust,ember,fire`, with `--targets=wing_l,wing_r,mane`.

Some reports are expected, and close renders show them as grazes or by design: Treebeard's hurled boulder waiting inside his chest until he grips another; Boromir's horn at his lips; an archer's string and arrow by the head as it draws and nocks; Dáin's fists brushing the braided tusks of his moustache.

## On the board

```bash
node packages/client/art/board.mjs <out dir> <model.glb> [--toon] [--scale=2]
node packages/client/art/board.mjs <out dir> --lineup <a.glb> <b.glb> ... [--scale=2]
node packages/client/art/board.mjs <out dir> --stars <study.json> [--unit=N] [--scale=2]
```

`board.mjs` renders models on the game's board with three.js in headless Chromium, so a model is judged at the size and colour it is played in. It uses the camera, lights and board of `src/scene.ts` and `look.ts`, without the arena, the blur or the grade, and recolours each model's `team` material in its unit's livery (`src/livery.json`) as the client does. The unit is the file's name without `.glb` and a star level's `-2` or `-3`; a file named after no unit, such as a study's, gets the default livery. The models stand next to today's pawn, in its stone colour, for scale.

- **Outputs:** `board.png` (the game's default camera, 1600×900), `board-zoom.png` (the same angle, closer) and `labels.json` (where each model is in both pictures).
- **`--lineup`:** puts each model, up to 7, in its own column, seen from behind on the near side and from the front on the far side. Without it, one model stands in a small fight.
- **`--toon`:** draws three-step toon shading, and any material named `outline` unlit, as a client could.
- **`--scale=2`:** renders at twice the pixel density.
- **`--stars`:** lays out a star-level study (`star-study/README.md`; `star-study/options/chosen.json` is an example): three units at 1★, 2★ and 3★ with the growth and trim the client gives them, the near side seen from behind and the far side from the front, each with the game's label (`docs/viewer-spec.md` section 4, Star levels). It also writes `board-far.png`, from behind the red side, and the scale, reach and height of each model in `labels.json`.
- **`--unit=N`:** with `--stars`, shows only the Nth unit, close up, in rows 2 and 5.

A `--stars` study file says how each star shows, with model paths relative to it:

```json
{
  "units": [{ "name": "Frodo", "models": ["frodo.glb", "frodo.glb", "frodo-3.glb"], "rider": false }],
  "grow": [100, 110, 120],
  "riderGrow": [100, 103, 103],
  "fit": true,
  "base": "rim",
  "trim": true,
  "aura": [false, false, true]
}
```

- `grow`: the scale at each star, in percent; `riderGrow` the same for Riders and Large units.
- `fit`: never grow a model past the hex's 0.94 radius.
- `base`: a low stand, `"rim"` (a silver and gold rim), `"pips"`, `"rim+pips"`, `"team"` (the team colour) or `null`.
- `trim`: colour the `trim` material iron, silver and gold.
- `aura`: a faint glow at each star.

Playwright isn't one of the repo's dependencies: `board.mjs` uses the copy installed on the machine.

## Portraits

The shop's unit cards show each unit's portrait, rendered from its 1★ model (`docs/viewer-spec.md` section 4, Portraits), into `packages/client/public/portraits/<id>.webp`, committed like the models. Render them again after a unit's 1★ model or its livery changes:

```bash
pnpm portraits            # every unit
pnpm portraits frodo sam  # some
```

- `portraits/portraits.mjs` serves the client with Vite, opens `portraits/index.html` in headless Chromium, with the Playwright installed on the machine as `board.mjs` uses, and writes what it draws.
- `portraits/render.ts` loads the models with the client's own `src/models.ts`, in their livery and trim, draws a rigged one in its rest pose, as built, so a portrait doesn't change when a clip does, and frames its head and shoulders from its `head` and `hips` bones. `SPAN` and `LIFT` at its top set how much of the model shows and where.
- `portraits/framing.ts` moves or zooms the frame for a unit the bones frame badly, such as an Orc that hunches, or one without them, framed by its height, such as Shelob. Judge a change on the cards in the client (`pnpm dev`), where the card crops the square image to its own shape and lays the name over its foot.

## Arenas

The arena is the ground the board stands on and what stands round it (`docs/viewer-spec.md` section 3, Arena). Each is a Blender script in `arenas/`, named by its id, that exports `packages/client/public/arenas/<id>.glb`, committed like the models. `ARENAS` in `packages/client/src/look.ts` lists them, with each one's lights, fog and grade, and the person picks the one the client loads. `pnpm models` builds them with the models, and `pnpm models <id>` one alone:

```bash
pnpm models ruins
```

- `arena.py`: what arenas share: where the board is and the room an arena leaves round it (`COURT`, `LOW_BAND` and `zone()`), the floor's height (`FLOOR_TOP`, below the hexes' tops at 0), shapes for squared and broken stone (`block()`, `drum()`, `rock()`, `hex_prism()`, `hex_frame()`) and grass (`tuft()`), and shapes for open country (`ground()`, `slab_floor()`, `cone()`, `frustum()`, `blob()`, `water()`, `mountain()`, `pine()`, `leaves()`) and fire (`flame()`). Its `finish_arena()` joins the arena, checks its budget (`ARENA_BUDGET`) and materials as `finish()` does a model's, bakes ambient occlusion into its vertex colours with Cycles, and exports it without normals, since the client shades it flat. The same script builds the same file, byte for byte.
- `arenas/ruins.py`, `osgiliath.py`, `edoras.py`, `moria.py` and `lothlorien.py`: one arena each. The ruins are paved under the board too, since its hexes are translucent, and dressed on all four sides, since the camera looks from behind either team's back row.
- `arenas/mordor.py`: cracked black basalt, rivers of fire and glowing cracks, jagged spurs and Orc stakes, Mount Doom and Barad-dûr. It is high-poly, the Mordor study's design 2b (`mordor-study/`), picked in playtesting, within a budget of 250,000 triangles (`CEILING`, passed to `finish_arena()`) instead of `ARENA_BUDGET`. It is built into a few accumulators rather than one Blender object per part, so it builds in under a minute.

Blender's −Y is the game's +Z, towards team A's back row. Keep the court round the board and the bench clear and the band round it low; `packages/client/test/arena.test.ts` checks both, and that nothing under a hex reaches its top. To judge an arena, look at it in the client (`pnpm dev`), from both sides and in planning, since the blur, grade and fog are the client's (`src/post.ts`).
