# Film-look study

Concept models for 19 units whose 1★ models don't look like their film versions, three designs
each, so the person choosing can see them instead of reading about them. The designs are in
`designs.json` (unit, what's off now, and designs a, b and c with a description and a rough
palette). This is a study, like `style-study/` and `star-study/`: nothing here changes the game.

## Files

- `designs.json`: the 57 designs to build.
- `<id>-<letter>.py`: one Blender script per design, such as `legolas-a.py`.
- `make.sh <id>-<letter> ...`: builds a design's script into `out/<letter>/<id>.glb` and renders it
  to `renders/<id>-<letter>.png` with `../preview.py --quick --fit --size=640`. The `.glb` is named
  after the unit so the `team` material is drawn in the unit's livery.
- `make.sh now <id> ...`: renders the unit's current 1★ model the same way, to `renders/<id>-now.png`.
- `renders/`: every design's render and each unit's model before the study, kept as `.webp`; the
  full-size `.png` files and the built models in `out/` are left out of git.
The project owner picked design a for every unit but Sharku, who got c, and the picks became the
units' models in `../units/`. Since then the unit scripts have moved on, so a design script that
imports one (`gothmog-b.py` imports `units/sharku.py`) may no longer build.

## How a design script is made

- Start from the unit's 1★ script, `../units/<id>.py`: copy it to `<id>-<letter>.py` and change
  what the design changes, or import it (as the 2★ scripts do, README.md in `art/`, Gear models)
  when the change is only an added piece. A copied script finds the kit already, because it puts
  its parent folder, `art/`, on the path; to import a unit's script, also put `../units` on it.
- Keep to the Faceted style (`docs/viewer-spec.md` section 4) and the kit's helpers, and keep the
  unit's rig when the script is a copy, so the model is still drawn in its rest pose like the others.
- `finish()` needs a material named `team`. A design that moves the team colour (tagged
  `livery` in `designs.json`) gives the part that changes its own colour and keeps `team` on a
  smaller part, such as a brooch, a belt or a strap.
- Stay within the unit's triangle budget when you can. If a design can't, use the next budget up
  and say so: it tells whoever builds the real model what it costs.
- Every design keeps the unit's gameplay prop (bow, banner, horn, boulder and so on).
- Follow the films' costume and creature design, but never an actor's likeness.
