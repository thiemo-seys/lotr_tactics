"""Alatar: his 2★ model, with his gear (docs/viewer-spec.md section 4, "Star levels").

The 1★ Alatar (alatar.py), the Blue Wizard in his sea-blue robe and falling cap with his driftwood
staff, plus one piece of gear: a case of scrolls slung across his back, the lore he gathered on the
roads of the East, on a strap of dark leather from his right shoulder across his chest, under his
beard, to his left hip. The case is a long tube of the same leather, capped at each end with `trim`,
its top standing up behind his right shoulder with the rolled end of a scroll showing, so it reads
from behind, from above and against his outline from in front. The client colours the caps iron,
silver or gold by star level, as every fitting.

It is rigged as the 1★ is: this script imports alatar.py, builds him with the case on (alatar.build()),
the case and the strap bound to his spine, as a quiver is, so they lean and turn with his back, and
finishes him with the 1★'s rig, so he has the same bones and clips and moves as he does at 1★
(../README.md, Gear models).

    blender --background --factory-startup --python-exit-code 1 --python alatar-2.py [-- <out.glb>]

Coordinates are Blender's: z up, the model faces -Y, so his right hand, on the staff, is at -X.
"""

import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import GEAR_BUDGET, V, bone, cone, finish, loft, material, on_surface, part, tube  # noqa: E402

alatar = importlib.import_module('alatar')  # the 1★ model, which this one is with his gear
M = alatar.M  # his materials, made as he builds

STRAP = 0x4A3A2E  # dark leather
PARCHMENT = 0xE2D6B8

# The case on his back: from its foot behind his left hip to its top behind his right shoulder.
CASE_FOOT, CASE_TOP, CASE_R = V(0.15, 0.19, 0.74), V(-0.17, 0.2, 1.24), 0.05
CAP_LEN = 0.04  # how far each end's cap of trim runs along the case

# The strap across his chest, from over his right shoulder to his left hip, and down his back: (x, z)
# on the front of his robe, then (x, y, z) behind.
STRAP_FRONT = [(-0.115, 1.11), (-0.04, 1.02), (0.06, 0.93), (0.15, 0.85)]
STRAP_BACK = [V(-0.15, 0.06, 1.145), V(-0.14, 0.16, 1.1)]
STRAP_HALF = 0.022


def strap_band(points, out):
    """A flat band along `points`, STRAP_HALF either side, square to `out` and the way it runs."""
    left, right = [], []
    for i, p in enumerate(points):
        a, b = points[max(i - 1, 0)], points[min(i + 1, len(points) - 1)]
        side = (b - a).cross(out).normalized()
        left.append(p + STRAP_HALF * side)
        right.append(p - STRAP_HALF * side)
    return [[l, r] for l, r in zip(left, right)]


def scroll_case():
    """The case and its strap, made on his back and chest (alatar.build())."""
    M['strap'] = material('strap', STRAP, roughness=0.85)
    M['parchment'] = material('parchment', PARCHMENT, roughness=0.9)
    with bone('spine'):
        # The strap: on the front of his robe, standing just proud of it, then over his shoulder.
        surface = alatar.front_triangles(alatar.torso_rings())
        front = [V(x, on_surface(surface, x, z) - 0.008, z) for x, z in STRAP_FRONT]
        rings = strap_band(STRAP_BACK[::-1] + front, V(0, -1, 0.3))
        verts, faces, _ = loft(rings, closed=False)
        part('strap', verts, faces, M['strap'], outward=V(0, -1, 0.4))

        # The case, its caps of trim and the scroll's rolled end out of its top.
        axis = (CASE_TOP - CASE_FOOT).normalized()
        tube('case', CASE_FOOT + CAP_LEN * axis, CASE_TOP - CAP_LEN * axis,
             [(0, CASE_R), (1, CASE_R)], M['strap'], n=6)
        tube('case-foot', CASE_FOOT, CASE_FOOT + 1.2 * CAP_LEN * axis, [(0, CASE_R + 0.006), (1, CASE_R + 0.006)],
             M['trim'], n=6)
        cone('case-end', CASE_FOOT, CASE_FOOT - 0.02 * axis, CASE_R + 0.006, M['trim'], n=6, back=None)
        tube('case-mouth', CASE_TOP - 1.2 * CAP_LEN * axis, CASE_TOP, [(0, CASE_R + 0.006), (1, CASE_R + 0.008)],
             M['trim'], n=6)
        tube('scroll', CASE_TOP - 0.03 * axis, CASE_TOP + 0.06 * axis, [(0, 0.032), (1, 0.032)], M['parchment'], n=5)
        cone('scroll-end', CASE_TOP + 0.06 * axis, CASE_TOP + 0.075 * axis, 0.032, M['parchment'], n=5, back=None)


def main():
    rig = alatar.build(gear=scroll_case)  # the 1★ Alatar, with the case of scrolls
    finish('alatar-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
