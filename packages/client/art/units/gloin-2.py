"""Glóin: his 2★ model, with his gear (docs/viewer-spec.md section 4, "Star levels").

The 1★ Glóin (gloin.py), the old Dwarf in his travelling hood with his forked beard and broad axe,
plus one piece of gear: pauldrons of Erebor, a domed steel cop over each shoulder, over the mantle of
his cloak, with a lame under it and a rolled rim of `trim` along the cop's lower edge, so his shoulders
read broad and armoured from in front, from behind and from above. The client colours the rims iron,
silver or gold by star level, as every fitting.

It is rigged as the 1★ is: this script imports gloin.py, builds him with the pauldrons on
(gloin.build()), each bound to the upper arm it covers, as Aragorn's spaulders are, so they turn with
his arms, and finishes him with the 1★'s rig, so he has the same bones and clips and moves as he does at
1★ (../README.md, Gear models).

    blender --background --factory-startup --python-exit-code 1 --python gloin-2.py [-- <out.glb>]

Coordinates are Blender's: z up, the model faces -Y, so his right hand, with the axe, is at -X.
"""

import importlib
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import GEAR_BUDGET, V, bone, finish, loft, part  # noqa: E402

gloin = importlib.import_module('gloin')  # the 1★ model, which this one is with his gear
M = gloin.M  # his materials, made as he builds

# Each piece: from and to how far along the upper arm from the shoulder, its radius there, and its
# material; an arc of ARC points over the top and the outside of the arm, SPAN degrees either side of
# the way out and up from it.
PIECES = [
    ('cop', (-0.05, 0.155), (0.075, 0.15), 'steel'),
    ('rim', (0.07, 0.158), (0.095, 0.156), 'trim'),
    ('lame', (0.085, 0.142), (0.135, 0.13), 'steel'),
]
ARC = 7
SPAN = 100


def pauldron(s, shoulder, elbow):
    axis = (elbow - shoulder).normalized()
    out = V(s, 0, 0.9)
    out = (out - out.dot(axis) * axis).normalized()
    side = axis.cross(out)
    with bone(f'upper_arm_{"l" if s > 0 else "r"}'):
        for name, (t0, r0), (t1, r1), mat in PIECES:
            rings = []
            for t, r in ((t0, r0), (t1, r1)):
                ring = []
                for i in range(ARC):
                    a = math.radians(-SPAN + 2 * SPAN * i / (ARC - 1))
                    ring.append(shoulder + t * axis + r * (math.cos(a) * out + math.sin(a) * side))
                rings.append(ring)
            if name == 'cop':  # domed over the point of the shoulder
                top = shoulder - 0.1 * axis
                rings.insert(0, [top + 0.55 * (p - (shoulder + t0 * axis)) for p in rings[0]])
            verts, faces, _ = loft(rings, closed=False)
            part(f'pauldron-{name}-{s}', verts, faces, M[mat], inside=lambda c, a=axis, o=shoulder: o + (c - o).dot(a) * a)


def pauldrons():
    """The pauldrons, made on his shoulders over the mantle (gloin.build())."""
    pauldron(-1, gloin.R_SHOULDER, gloin.R_ELBOW)
    pauldron(1, gloin.L_SHOULDER, gloin.L_ELBOW)


def main():
    rig = gloin.build(pauldrons=pauldrons)  # the 1★ Glóin, with the pauldrons
    finish('gloin-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
