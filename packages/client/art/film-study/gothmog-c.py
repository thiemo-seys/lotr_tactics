"""Gothmog, design c of the film-look study: Before the walls (README.md, designs.json).

Design a's Gothmog (gothmog-a.py), hunched, his left arm withered on the war-banner's pole and his
pale, swollen head bare, here wrapped in a long black cloak that hangs from under his red mantle to
the ground and round to his sides, in place of the spiked pauldrons; his skull scarred as well as
swollen, with dark old cuts across his crown and face; and directing his troops before the walls,
his hooked blade thrust out ahead of him, pointing the way, from beside the Morgul banner. The team
colour stays on the banner, the mantle and the tabard. It imports design a; the rig and clips are
the 1★ model's.

    blender --background --factory-startup --python-exit-code 1 --python gothmog-c.py -- <out.glb>
"""

import importlib
import math
import os
import sys

import bpy

sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]  # the kit, and design a beside this one
from kit import V, bone, finish, loft, material, part  # noqa: E402
from mathutils import Vector  # noqa: E402

A = importlib.import_module('gothmog-a')
M = A.M
h = A.h

BLACK = 0x1D1F24  # his cloak
SCARRED = 0x5E3A30  # old cuts, dark on his pale skin

# The hooked blade thrust out ahead of him and up, pointing the way.
A.R_FIST = V(-0.36, -0.3, 1.04)
A.HAFT = V(-0.1, -0.42, 0.9).normalized()

# Rings round him that the cloak is lofted through, from before his left side round his back to before
# his right: z, half-width, half-depth and centre y, and whether the ring is on the upright body and
# hunches with it. The top ring is hidden in his shoulders under the mantle; the next comes out under
# the mantle's hem; the lower two hang down, flaring past his skirt to the ground.
CLOAK_RINGS = [
    (0.9, 0.27, 0.17, 0.035, True),
    (0.66, 0.29, 0.21, 0.02, True),
    (0.36, 0.41, 0.31, 0.03, False),
    (0.0, 0.56, 0.45, 0.04, False),
]
# A high collar standing up behind his neck from the cloak, flaring out, from his left shoulder round
# the back to his right: its foot inside the mantle's collar and its top, as rings on the upright body
# that hunch with it (z, half-width, half-depth, centre y), and its columns in degrees from his left.
COLLAR = [(0.99, 0.17, 0.15, 0.03), (1.25, 0.27, 0.22, 0.06)]
COLLAR_ANGLES = [-10, 40, 90, 140, 190]
CLOAK_ANGLES = [-25 + 28.75 * k for k in range(9)]  # degrees round from his left side (90 is behind him)
CLOAK_FOLD = 0.035  # how far every other column stands out below the mantle, in folds
CLOAK_HEM = [0.1, 0.03, 0.09, 0.02, 0.08, 0.02, 0.09, 0.03, 0.1]  # the ragged hem's height at each

# His scars, in the head's measure (x across, z up from under the jaw): each from one end to the other.
SCARS = [
    ((-0.11, 0.3), (0.0, 0.2)),  # across his right brow
    ((-0.13, 0.2), (-0.06, 0.05)),  # down his right cheek past his mouth
    ((-0.02, 0.33), (0.05, 0.29)),  # over his crown
]
SCAR_WIDTH = 0.014


def hung(p):
    """The bone a point of the cloak follows: his spine on his body, and the root where it flares to
    the ground, as the 2★ cloak does (../units/gothmog-2.py)."""
    return 'root' if p.z < 0.5 else None


def cloak():
    rows = []
    for k, (z, rx, ry, cy, upright) in enumerate(CLOAK_RINGS):
        row = []
        for i, a in enumerate(CLOAK_ANGLES):
            a = math.radians(a)
            fold = 1 + (CLOAK_FOLD / rx if k >= 2 and i % 2 else 0)
            p = V(fold * rx * math.cos(a), cy + fold * ry * math.sin(a), CLOAK_HEM[i] if k == 3 else z)
            row.append(A.hunched(p) if upright else p)
        rows.append(row)
    verts, faces, _ = loft(rows, closed=False)
    with bone('spine', follows=hung):
        part('cloak', verts, faces, M['cloak'], inside=lambda c: V(0, 0.03, c.z))
    rows = [[A.hunched(V(rx * math.cos(math.radians(a)), cy + ry * math.sin(math.radians(a)), z))
             for a in COLLAR_ANGLES] for z, rx, ry, cy in COLLAR]
    verts, faces, _ = loft(rows, closed=False)
    centre = A.hunched(V(0, 0.03, 1.1))
    with bone('spine'):
        part('collar', verts, faces, M['cloak'], inside=lambda c: V(centre.x, centre.y, c.z))


swollen = A.features


def scarred():
    """Design a's swollen head, with dark old cuts laid across it."""
    swollen()
    skull = bpy.data.objects['skull'].data
    tris = A.triangles([v.co for v in skull.vertices], [tuple(p.vertices) for p in skull.polygons])

    def at(x, z, lift=0.006):
        p = h(x, 0, z)
        return V(p.x, A.frontmost(tris, p.x, p.z) - lift, p.z)

    verts, faces = [], []
    for (x0, z0), (x1, z1) in SCARS:
        along = Vector((x1 - x0, z1 - z0))
        across = Vector((-along.y, along.x)).normalized() * SCAR_WIDTH
        steps = max(2, round(along.length / 0.05))
        first = len(verts)
        verts.append(at(x0, z0))
        for i in range(1, steps):
            t = i / steps
            cx, cz = x0 + t * along.x, z0 + t * along.y
            verts += [at(cx - across.x, cz - across.y), at(cx + across.x, cz + across.y)]
        verts.append(at(x1, z1))
        last = len(verts) - 1
        faces.append((first, first + 1, first + 2))
        for i in range(steps - 2):
            a = first + 1 + 2 * i
            faces.append((a, a + 1, a + 3, a + 2))
        faces.append((last - 2, last - 1, last))
    part('scars', verts, faces, M['scarred'], outward=V(0, -1, 0))


def main():
    A.pauldron = lambda s: None  # the cloak over his shoulders in place of the spiked pauldrons
    A.features = scarred
    make = A.make_materials

    def materials():
        make()
        M['cloak'] = material('cloak', BLACK, roughness=0.95)
        M['scarred'] = material('scarred', SCARRED, roughness=0.8)

    A.make_materials = materials
    finish('gothmog', rig=A.build(cloak=cloak))


if __name__ == '__main__':
    main()
