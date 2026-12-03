# Arena study

What the board stands in. The first arena, the ruins (`../arenas/ruins.py`), is one warm sandstone brown everywhere: paving to the edge of the fog and a flat brown beyond, which felt dull. This study built five other arenas, each with its own lights, fog, background colour and grade, and showed them in the game's own fight viewer so they could be compared. The comparison page is [`results/index.html`](results/index.html).

**Chosen on 3 December 2026: all five.** Each went into the game beside the ruins, and the person picks one in the settings (`docs/viewer-spec.md` section 3, Arena). Their scripts are now in `../arenas/`, their `.glb` files in `public/arenas/`, and their lights, fog and grade in `ARENAS` in `src/look.ts`.

## The arenas

| Arena | Script | What it is | Triangles |
|---|---|---|---|
| Osgiliath at dusk | `osgiliath.py` | the ruins' court on the bank of the Anduin: grass and reeds, the river along the far side and the left, a broken bridge, ruined towers and cypresses across the water; low orange sun, dusk-blue fog | 39,026 |
| The terrace of Edoras | `edoras.py` | a paved terrace on a green hilltop: golden grassland falling away, a great hall's gable with gilded horse-head beams, green banners, the White Mountains in a pale sky-blue haze | 26,295 |
| The Dwarrowdelf | `moria.py` | a dark stone platform over a sheer drop, bridges to vast pillars rising out of the deep, braziers, glowing silver inlay; near-black fog, warm firelight | 11,692 |
| The woods of Lothlórien | `lothlorien.py` | a glade of pale elven stone among silver mallorn trunks, golden leaves above and underfoot, elanor and niphredil, blue-white lanterns, a flet; cool blue-green fog | 24,054 |
| The slopes of Orodruin | `mordor.py` | cracked black basalt, rivers of fire, glowing cracks, jagged spurs and Orc stakes, Mount Doom burning and Barad-dûr in the red haze | 21,716 |

All keep the room the game needs round the board and bench, and the 48,000-triangle budget, which `test/arena.test.ts` checks for every arena.

## Files

- `render.mjs <out dir> [arena ...]`: renders arenas in the real fight viewer (Vite and headless Chromium, with the Playwright installed on the machine), each chosen through the setting, from the fight camera and from a low view from the near left at the tilt limit, with the same fight paused at the same tick.
- `results/`: the comparison page and its pictures (`img/`), as they were when the arenas were compared.
