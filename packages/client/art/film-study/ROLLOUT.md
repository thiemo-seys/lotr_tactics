# Rolling out the film look

The project owner picked one design per unit from this study (`designs.json`, the page of renders),
and the picks become the units' models. Hobbits keep their livery on the waistcoat (Frodo, Sam,
Pippin) or the scarf (Merry), as the designs have it. Liveries in `livery.json` don't change.

| Unit | Pick | Study script |
|---|---|---|
| aragorn | a, Strider at Bree | `aragorn-a.py` |
| boromir | a, With the Fellowship | `boromir-a.py` |
| legolas | a, With the Fellowship | `legolas-a.py` |
| eomer | a, Marshal of the Riddermark, with the nasal added after the pick | `eomer-a.py` |
| frodo | a, In the Shire | `frodo-a.py` |
| sam | a, Gardener of Bag End | `sam-a.py` |
| merry | a, In the Shire | `merry-a.py` |
| pippin | a, In the Shire | `pippin-a.py` |
| gollum | a, In the Emyn Muil | `gollum-a.py` |
| balin | a, Thorin's company | `balin-a.py` |
| dain | a, Lord of the Iron Hills | `dain-a.py` |
| treebeard | a, Oak-like | `treebeard-a.py` |
| sauron | a, In the prologue | `sauron-a.py` |
| lurtz | a, Hunting at Amon Hen | `lurtz-a.py` |
| ugluk | a, Leader of the hunt | `ugluk-a.py` |
| gothmog | a, At the Pelennor | `gothmog-a.py` |
| gorbag | a, Morgul orc | `gorbag-a.py` |
| grishnakh | a, Lanky and pale | `grishnakh-a.py` |
| sharku | c, Grizzled warg | `sharku-c.py` (built on `sharku-a.py`) |

## For each unit

1. **1★, `units/<id>.py`:** becomes the picked design. Start from the study script and make it the
   unit's own, standalone script (fold in anything it imports from another study script), keeping
   the interface its 2★ script uses: `build()` takes the gear as a keyword argument and, with nothing
   passed, builds the 1★ model. Its docstring describes the unit as it now is, after the films'
   costume and creature design (never an actor's likeness), in the voice of the other unit scripts,
   without mentioning the study. It must meet every 1★ rule with no warning from `finish()`: the
   triangle budget, the size limit (200,000 bytes on foot, 300,000 for a Rider or a Large unit), the
   bone budget, the hex, the ground, the death's height. The study scripts were allowed to break some
   of these; where yours did, fix it now.
2. **2★, `units/<id>-2.py`:** the 1★ model with one piece of gear, rigged with the 1★ rig
   (`art/README.md`, Gear models). Check that the unit's current piece still suits and fits the new
   look. If it no longer makes sense (for example a hood for a cloak the new 1★ doesn't wear), pick
   one piece that does, preferably one from the unit's other designs in `designs.json`, and say why.
3. **3★, `units/<id>-3.py`:** the book model, static. Keep its moment from the books (the scene, the
   pose, the props, as its docstring describes them), but restyle the unit to the new look so it is
   recognisably the same unit as its 1★: hair, face, skin, build and costume. Within the book budget.
4. Build all three into `public/models/` with `art/build.sh <id>`, run `clash.py` on the 1★ and 2★
   models and compare with what `art/README.md` reports for them, look at renders of all three from
   every side (`preview.py`), and run `pnpm vitest run test/models.test.ts` in `packages/client`.
