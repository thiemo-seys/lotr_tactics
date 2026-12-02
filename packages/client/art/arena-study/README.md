# Arena study

What the board stands in. Today's arena, the ruins (`../arenas/ruins.py`, `docs/viewer-spec.md` section 3, Arena), is one warm sandstone brown everywhere: paving to the edge of the fog and a flat brown beyond, which feels dull. This study builds five other arenas, each with its own lights, fog, background colour and grade, and shows them in the game's own fight viewer so one can be chosen. The comparison page is [`results/index.html`](results/index.html).

**Not chosen yet.** Nothing in `src/` or `public/` changes until one is.

## The options

| Option | Script | What it is | Triangles |
|---|---|---|---|
| 1 · Osgiliath at dusk | `osgiliath.py` | today's ruined court on the bank of the Anduin: grass and reeds, the river along the far side and the left, a broken bridge, ruined towers and cypresses across the water; low orange sun, dusk-blue fog | 39,026 |
| 2 · The terrace of Edoras | `edoras.py` | a paved terrace on a green hilltop: golden grassland falling away, a great hall's gable with gilded horse-head beams, green banners, the White Mountains in a pale sky-blue haze | 26,295 |
| 3 · The Dwarrowdelf | `moria.py` | a dark stone platform over a sheer drop, bridges to vast pillars rising out of the deep, braziers, glowing silver inlay; near-black fog, warm firelight | 11,692 |
| 4 · The woods of Lothlórien | `lothlorien.py` | a glade of pale elven stone among silver mallorn trunks, golden leaves above and underfoot, elanor and niphredil, blue-white lanterns, a flet; cool blue-green fog | 24,054 |
| 5 · The slopes of Orodruin | `mordor.py` | cracked black basalt, rivers of fire, glowing cracks, jagged spurs and Orc stakes, Mount Doom burning and Barad-dûr in the red haze | 21,716 |

All keep the rules for the room the game needs (`check.mjs`): nothing above 0.3 in the court round the board and bench, nothing above 1.2 in the band round it, and within the 48,000-triangle budget. They are built from `../arena.py` and `../kit.py` like the ruins, with what they share here in `common.py`; Osgiliath reuses the ruins' own columns, walls and statue.

## What choosing one would change

- the arena script moves to `../arenas/` and its `.glb` to `public/arenas/`, and `look.ts` names it;
- `ATMOSPHERE`, `LIGHTS` and `GRADE` in `look.ts` take the option's values from `options.json` (each option has its own, and they are what make the biggest difference);
- Moria, Lothlórien and Mordor have glowing materials (fire, lava, lanterns, inlay), which the client draws as they come in the file;
- `docs/viewer-spec.md` section 3, Arena, describes the new arena, lights and fog.

The board's hexes, the units and the camera's limits stay as they are.

## Files

- `build.sh [id ...]`: builds the options into `arenas/<id>.glb` with Blender 4.5 LTS.
- `check.mjs [id ...]`: checks the room round the board and the budget.
- `options.json`: each option's name, file, and the `look.ts` values it puts in place (colours as `"#rrggbb"`).
- `render.mjs <out dir> [id ...]`: renders each option in the real fight viewer (Vite and headless Chromium, with the Playwright installed on the machine), swapping in its `.glb` and its `look.ts` values as the page loads them, from the fight camera and from a low view from the near left at the tilt limit, with the same fight paused at the same tick.
- `results/`: the comparison page and its pictures (`img/`).
