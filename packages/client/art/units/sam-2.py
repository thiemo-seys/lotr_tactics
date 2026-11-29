"""Samwise Gamgee, the Hobbit: his 2★ model, with his gear (docs/viewer-spec.md section 4, "Star
levels").

The 1★ Sam (sam.py) in the elven cloak of Lórien. From The Fellowship of the Ring, II 8, "Farewell to
Lórien": each of the Company was given a hood and cloak of the grey stuff the Galadhrim wove, made to
his size, light and warm, of a hue hard to name, grey and green under the trees; and each cloak was
fastened about the neck with a brooch like a green leaf veined with silver. Here it is the films'
grey-green: a cowl round his shoulders, pinned at his throat with a long bright-green leaf on a stem
of `trim`, and the cloak from under the cowl to above his knees, worn under the pack, so it shows
either side of the pack and below it from behind. Its hood is not drawn: the pack sits against his
back, where it would lie. With the cloak the Shire's gardener of his 1★ model becomes one of the
Fellowship.

Everything else is as at 1★: the team colour on his waistcoat, which shows between the cowl's hem and
his belt, and `trim` on his fittings: the sword's cross-guard and pommel, the buckles on the pack's
straps, under the cowl now, and the buckle that fastens its flap. The straw hat stays tied to the pack.

It is rigged as the 1★ is: this script imports sam.py, builds him with the cloak on his spine
(sam.build()), and finishes him with the 1★'s rig, so he has the same bones and clips and moves as he
does at 1★ (../README.md, Gear models). The cloak moves with his spine, as the pack does, so its back
stays inside the pack in every clip; the straps that lie on his waistcoat at 1★ run under the cowl.
The piece was the hood of his cloak drawn up over his curls while his 1★ model wore the cloak; his 1★
model now wears none, so the piece is the cloak.

    blender --background --factory-startup --python-exit-code 1 --python sam-2.py [-- <out.glb>]

Coordinates are Blender's: z up, the model faces -Y, so his right hand is at -X.
"""

import importlib
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import GEAR_BUDGET, V, bone, ellipse, finish, loft, material, part  # noqa: E402

sam = importlib.import_module('sam')  # the 1★ model, which this one is with its gear
M = sam.M  # its materials, made as it builds

CLOAK = 0x6B7A64  # the grey-green elven cloak
LEAF = 0x3F8A4A  # the brooch, a bright green leaf of Lórien, so it reads on the grey-green


# The gear for 2 stars: the elven cloak -------------------------------------------------------------


def cowl():
    # The cowl round his neck and over his shoulders, eight points round from his left (+X); it
    # rises behind the neck and dips in front to the brooch. Its back is inside the pack.
    neck_z = [0.61, 0.622, 0.63, 0.622, 0.61, 0.595, 0.582, 0.595]
    neck = ellipse(0, 0.01, 0, 0.094, 0.088, 8, 0, neck_z)
    dome = ellipse(0, 0.008, 0, 0.18, 0.152, 8, 0, [z - 0.036 for z in neck_z])
    shoulder_z = [0.52, 0.54, 0.55, 0.54, 0.52, 0.505, 0.498, 0.505]
    shoulder = ellipse(0, 0.004, 0, 0.238, 0.19, 8, 0, shoulder_z)
    hem = ellipse(0, 0.0, 0, 0.228, 0.196, 8, 0, [z - 0.045 for z in shoulder_z])
    verts, faces, _ = loft([hem, shoulder, dome, neck])
    part('cowl', verts, faces, M['cloak'], inside=V(0, 0.01, 0.45))

    # The brooch at his throat, a long leaf pointing down, its two halves folded along the midrib.
    y = -0.104
    verts = [V(0, y + 0.004, 0.608), V(0.03, y, 0.574), V(0, y + 0.002, 0.516), V(-0.03, y, 0.574),
             V(0, y - 0.012, 0.57)]
    part('brooch', verts, [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], M['leaf'], inside=V(0, 0, 0.56))
    # Its stem, a little setting at the top of the leaf.
    y += 0.006
    verts = [V(0, y, 0.62), V(0.016, y, 0.602), V(0, y, 0.59), V(-0.016, y, 0.602)]
    part('brooch-stem', verts, [(0, 1, 2, 3)], M['trim'], outward=V(0, -1, 0))


# The cloak from under the cowl to above his knees, over his back under the pack, in three folds,
# the hem lowest in the middle. Each level: z in the middle and at the edges, half-width,
# half-depth, centre y, how far short of the sides it stops (degrees) and how deep the folds are.
CAPE = [
    (0.53, 0.51, 0.205, 0.158, 0.012, -8, 0.0),
    (0.4, 0.41, 0.224, 0.17, 0.012, 4, 0.014),
    (0.222, 0.255, 0.244, 0.184, 0.024, 10, 0.026),
]
CAPE_POINTS = 7


def cape():
    rings = []
    for middle, edge, rx, ry, cy, spread, fold in CAPE:
        ring = []
        for i in range(CAPE_POINTS):
            a = math.radians(spread + (180 - 2 * spread) * i / (CAPE_POINTS - 1))
            k = 1 + (fold / ry if i % 2 else 0)
            z = edge + (middle - edge) * math.sin(a) ** 2
            ring.append(V(k * rx * math.cos(a), cy + k * ry * math.sin(a), z))
        rings.append(ring)
    verts, faces, _ = loft(rings, closed=False)
    part('cape', verts, faces, M['cloak'], inside=lambda c: V(0, 0, c.z))


def cloak():
    """The cloak, on his spine as the pack is: called after the pack and its straps, before he
    leans."""
    M['cloak'] = material('cloak', CLOAK, roughness=0.9)
    M['leaf'] = material('leaf', LEAF, roughness=0.6)
    with bone('spine'):
        cowl()
        cape()


def main():
    rig = sam.build(cloak=cloak)  # the 1★ Sam, in the cloak
    finish('sam-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
