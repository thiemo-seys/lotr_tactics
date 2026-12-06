"""The Olog-hai at the Black Gate: its 3★ model, the book moment (docs/viewer-spec.md section 4, "Star
levels").

The same troll as olog-hai.py, with the spikes of its 2★ model (olog-hai-2.py), as the trolls of
Gorgoroth came to the battle before the Morannon, "clad in mail" (The Return of the King, V 10): a
hauberk of grey mail hangs from under its breastplate past its belt nearly to its knees, flaring over
its hips, under the ragged loincloth of its livery, and a hood of mail falls from under its iron cap
over the back of its neck to its gorget. The grey of the mail breaks the dark stone of its body and
legs, so it reads as armoured from every side.

This script builds the 1★ model with the 2★ spikes and the mail (olog-hai.build()) and finishes it
static, without its rig (kit.unbound()), as the book models are. Its fittings use `trim` as on the
1★ model.

    blender --background --factory-startup --python-exit-code 1 --python olog-hai-3.py [-- <out.glb>]

Coordinates are Blender's: z up, the model faces -Y, so its right hand is at -X.
"""

import importlib
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import LARGE_BOOK_BUDGET, MAIL, V, finish, loft, material, part, unbound  # noqa: E402

olog = importlib.import_module('olog-hai')  # the 1★ model
gear = importlib.import_module('olog-hai-2')  # its 2★ model, for the spikes
M = olog.M

# The hauberk's skirt, in rings of ten round it at the measure it is built in, before it stoops: z,
# half-width, half-depth and centre y, from under the belt down, flaring over the hips to its hem.
SKIRT = [(1.02, 0.44, 0.33, -0.01), (0.86, 0.45, 0.33, 0.0), (0.66, 0.47, 0.34, 0.01)]
# The hood of mail, falling from under the cap's rim at the back of its head to the gorget: its rows,
# each the head's measure (olog.h()) from its left round behind to its right.
HOOD_TOP = [(0.17, 0.0, 0.25), (0.13, 0.12, 0.25), (0.0, 0.17, 0.25), (-0.13, 0.12, 0.25), (-0.17, 0.0, 0.25)]


def mail():
    """The hauberk's skirt, on its hips, and the hood of mail, on its head; made once its arms are on
    (olog-hai.build())."""
    M['mail'] = material('mail', MAIL, roughness=0.8, metallic=0.05)
    rings = [[olog.hunched(p) for p in olog.ellipse(0, cy, z, rx, ry, olog.SIDES, 18)] for z, rx, ry, cy in SKIRT]
    verts, faces, _ = loft(rings)
    with olog.bone('hips'):
        part('hauberk', verts, faces, M['mail'], inside=lambda c: V(0, 0.0, c.z))
    # The hood: from under the cap's rim behind, down and out to the top of the gorget.
    top = [olog.h(x, y, z) for x, y, z in HOOD_TOP]
    neck = olog.hunched(olog.NECK)
    low = []
    for x, y, _ in HOOD_TOP:
        a = math.atan2(y, x)
        low.append(neck + V(0.3 * math.cos(a), 0.03 + 0.28 * math.sin(a), 0.06))
    verts, faces, _ = loft([top, low], closed=False)
    with olog.bone('head'):
        part('hood', verts, faces, M['mail'], inside=olog.h(0, 0.0, 0.1))


def main():
    olog.build(gear=gear.spikes, book=mail)
    unbound()
    finish('olog-hai-3', budget=LARGE_BOOK_BUDGET)


if __name__ == '__main__':
    main()
