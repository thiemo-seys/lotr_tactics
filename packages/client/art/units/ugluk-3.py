"""Uglúk, captain of the Uruk-hai of Isengard: his 3★ model, the book moment (docs/viewer-spec.md
section 4, "Star levels").

Uglúk at his height, captain of the Uruk-hai on the hunt across Rohan and at his last stand at the
eaves of Fangorn (The Two Towers, III 3): the same Uruk as ugluk.py, in the same studded leather and
livery, the White Hand painted across his face and his mane falling from under his helm down his back
and in a lock over each shoulder, the yew bow of the Uruk-hai drawn, and the war-horn of his 2★ model
(ugluk-2.py) at his left hip. His helm is a captain's great helm of black iron, deep, down over the
back of his skull, its S-rune of white metal large on the brow, and a raised comb along its ridge
from brow to nape, the captain's mark, in `trim`, so at 3★ a line of gold rises over his head from in
front and runs down the back of the helm from behind.

The helm is the one his book model wore as a Guardian, the shield and the sword raised over his
shoulder given up for the bow he took up. This script builds the 1★ model with the 2★ horn and the
helm (ugluk.build()) and finishes it static, without its rig (kit.unbound()), as the book models are.
Fittings use `trim`: the helm's comb, the bow's ferrules, the quiver's mouth, the buckle, the rivets
on his pauldrons and the studs across his chest, and the horn's mouthpiece and bell.

    blender --background --factory-startup --python-exit-code 1 --python ugluk-3.py [-- <out.glb>]

Coordinates are Blender's: z up, the model faces -Y, so his right hand, at the string, is at -X.
"""

import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import BOOK_BUDGET, V, ellipse, finish, loft, part, unbound  # noqa: E402

ugluk = importlib.import_module('ugluk')  # the 1★ model
gear = importlib.import_module('ugluk-2')  # his 2★ model, for the war-horn
M = ugluk.M
h, HEAD, HEAD_SCALE = ugluk.h, ugluk.HEAD, ugluk.HEAD_SCALE

AIM_YAW = 60  # degrees to his left of straight ahead that the arrow points, as at 1★

# The captain's great helm: rings of eight, deep and tall, of black iron, flat on the brow for a
# larger S-rune, with a comb along its ridge. Each ring: the height above HEAD, its half-width,
# half-depth and centre y, in the head's measure. The rim comes down lower at the sides and lowest
# behind, over the back of his skull: RIM_Z is its height at each point, from his left (+X) round
# behind to his brow.
HELM = [
    (0.16, 0.182, 0.2, 0.0),  # the rim
    (0.27, 0.186, 0.203, 0.0),  # the top of the brow-band
    (0.345, 0.16, 0.176, 0.01),  # the bowl
    (0.395, 0.1, 0.112, 0.016),  # the crown
]
RIM_Z = [0.1, 0.075, 0.075, 0.1, 0.135, 0.16, 0.16, 0.135]
RIDGE = [(0, -0.078, 0.424), (0, 0.11, 0.42)]  # the ridge along the crown, under the comb: its ends
RUNE = [(-0.056, 0.245), (0.043, 0.22), (-0.043, 0.2), (0.056, 0.176)]  # the S-rune, (x, z), from its top
RUNE_WIDTH = 0.016
# The comb along the crown from brow to nape, the captain's mark: its edge and its foot, sunk in the
# helm, as (y, z) from front to back, and half its thickness.
COMB_TOP = [(-0.2, 0.29), (-0.174, 0.38), (-0.112, 0.452), (-0.02, 0.494), (0.07, 0.496),
            (0.142, 0.462), (0.197, 0.382), (0.214, 0.29)]
COMB_FOOT = [(-0.178, 0.28), (-0.145, 0.34), (-0.085, 0.385), (-0.02, 0.41), (0.07, 0.41), (0.12, 0.39),
             (0.165, 0.34), (0.18, 0.28)]
COMB_HALF = 0.016


def helm():
    """The helm, made on his head as it is built, square and upright, before it turns with him."""
    rings = [[h(p.x, p.y, z) for p in ellipse(0, cy, 0, rx, ry, 8, 22.5)] for z, rx, ry, cy in HELM]
    rings[0] = [h((p.x - HEAD.x) / HEAD_SCALE, (p.y - HEAD.y) / HEAD_SCALE, z) for p, z in zip(rings[0], RIM_Z)]
    verts, faces, _ = loft(rings)
    # The crown's points are 0 and 7 on his left, 1 and 2 behind, 3 and 4 on his right and 5 and 6 in
    # front: a gable at each end of the ridge, and a roof down each side.
    c = (len(HELM) - 1) * 8
    f, b = len(verts), len(verts) + 1
    verts += [h(*p) for p in RIDGE]
    faces += [(c + 5, c + 6, f), (c + 1, c + 2, b), (c + 6, c + 7, f), (c + 7, c, b, f), (c, c + 1, b),
              (c + 2, c + 3, b), (c + 3, c + 4, f, b), (c + 4, c + 5, f)]
    part('helm', verts, faces, M['iron'], inside=h(0, 0.0, 0.2))

    # The rune, laid just proud of the brow-band's flat front.
    z0, _, ry0, _ = HELM[0]
    z1, _, ry1, _ = HELM[1]

    def on_band(x, z):
        t = (z - z0) / (z1 - z0)
        ry = ry0 + t * (ry1 - ry0)
        return h(x, -0.924 * ry - 0.005, z)

    verts, faces = [], []
    for k, (x, z) in enumerate(RUNE):
        verts += [on_band(x, z + RUNE_WIDTH), on_band(x, z - RUNE_WIDTH)]
        if k:
            faces.append((2 * k - 2, 2 * k - 1, 2 * k + 1, 2 * k))
    part('rune', verts, faces, M['steel'], outward=V(0, -1, 0))
    comb()


def comb():
    """The comb: a raised fin of trim along the helm's ridge, a little thinner at its edge."""
    n = len(COMB_TOP)
    foot = [[h(side * COMB_HALF, y, z) for y, z in COMB_FOOT] for side in (-1, 1)]
    edge = [[h(side * COMB_HALF * 0.8, y, z) for y, z in COMB_TOP] for side in (-1, 1)]
    verts = foot[0] + foot[1] + edge[0] + edge[1]
    faces = []
    for k in range(n - 1):
        faces.append((k, k + 1, 2 * n + k + 1, 2 * n + k))  # its right side
        faces.append((n + k, n + k + 1, 3 * n + k + 1, 3 * n + k))  # its left side
        faces.append((2 * n + k, 2 * n + k + 1, 3 * n + k + 1, 3 * n + k))  # its edge
    faces.append((0, n, 3 * n, 2 * n))  # its front end; the back one, against the nape, is left out
    part('comb', verts, faces, M['trim'], inside=lambda c: h(0, (c.y - HEAD.y) / HEAD_SCALE, 0.3))


def main():
    ugluk.build(horn=gear.war_horn, helm=helm)
    unbound()
    finish('ugluk-3', budget=BOOK_BUDGET)


if __name__ == '__main__':
    main()
