"""Uglúk, design c of the film-look study: Bare-headed veteran (README.md, designs.json).

Design a's Uruk (ugluk-a.py), dark-skinned in studded leather with the heavy cleaver, his black mane
tied back: drawn into one thick tail from the back of his head, bound at the nape with a ring of trim,
with no locks over his shoulders. His face is bare of paint, to show an old fighter's scars, pale on
his dark skin: a gash down through his left brow and eye to the cheek, one across his right cheek and
one up his forehead into his hair. His left tusk is broken off short. He carries a round shield in
place of the tall one, the White Hand on its face. The team colour is the shield's face and the
panels of his tabard below the belt. It imports design a; the rig and clips are the 1★ model's.

    blender --background --factory-startup --python-exit-code 1 --python ugluk-c.py -- <out.glb>
"""

import importlib
import math
import os
import sys

import bpy

sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]  # the kit, and design a beside this one
from kit import V, bone, finish, material, part, tube  # noqa: E402
from mathutils import Vector  # noqa: E402
from rig import hold  # noqa: E402

A = importlib.import_module('ugluk-a')
M = A.M
h = A.h

SCAR = 0xB08A76  # old scars, pale on his dark skin

# His skull rounded over the crown, his hair drawn tight over it, with design a's ring under the top
# that the mane's budget left out.
A.SKULL = A.SKULL + [(0.365, (0.076, 0.035), (0.058, 0.082), 0.094, (0.042, -0.02), -0.04)]
A.TOP = (0, 0.03, 0.392)
_hair_face = A.hair_face
A.hair_face = lambda band, i: _hair_face(band, i) or band >= 4
# The cleaver a little shorter than design a's, so its arc keeps to the hex between frames.
A.SPINE = [(-0.055, 0.08), (-0.06, 0.49)]
A.BEVEL = [(0.035, 0.08), (0.07, 0.53)]
A.EDGE = [(0.075, 0.06), (0.125, 0.575)]

# The mane drawn back into one thick tail, narrower than design a's fall.
A.MANE_FALL = ([V(0, 0.007, 1.33), V(0, 0.12, 1.21), V(0, 0.215, 1.04), V(0, 0.245, 0.88)],
               [(0.075, 0.06), (0.06, 0.05), (0.07, 0.045), (0.065, 0.04)], V(0, 0.24, 0.72))
CLASP = (0.08, 0.3)  # how far along the tail's second stretch, from the back of his head down, its ring is

# His scars, in the head's measure (x across, z up from under the jaw): each from one end to the other.
SCARS = [
    ((0.035, 0.245), (0.13, 0.07)),  # down through his left brow and eye to the cheek
    ((-0.05, 0.05), (-0.14, 0.12)),  # across his right cheek
    ((-0.03, 0.17), (0.02, 0.3)),  # up his forehead into his hair
]
SCAR_WIDTH = 0.016

# A round shield in place of the tall one: its outline, twelve points round a circle of SHIELD_R from
# the bottom of its left side up and round, so the face's strips pair them as the tall one's did.
SHIELD_R = 0.27
A.SHIELD_W = SHIELD_R
A.OUTLINE = [(SHIELD_R * math.cos(math.radians(a)), SHIELD_R * math.sin(math.radians(a)))
             for a in range(-15, 330, 30)]


def round_shield():
    with bone('hand_l'):
        A.boards()
    top = A.on_shield(0, SHIELD_R, 0)
    hold('l', A.on_shield(0, 0, -0.072), top, top + A.SHIELD_TURN @ V(0, -0.1, 0))


def scars(tris):
    """In place of the painted hand: his scars, each a strip laid on his face that tapers to its ends."""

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
    part('scars', verts, faces, M['scar'], outward=V(0, -1, 0))


tusks = A.tusks
mane = A.mane


def main():
    A.paint = scars
    A.tusks = lambda on, broken=(): tusks(on, broken=(1,))

    def tied(tied=False):
        mane(tied=True)
        # The ring that binds the tail at his nape, in trim, on his head with the tail's top.
        points = A.MANE_FALL[0]
        a, b = (points[1].lerp(points[2], t) for t in CLASP)
        with bone('spine', follows=lambda p: 'head' if p.z > A.MANE_SPLIT else None):
            tube('mane-clasp', a, b, [(0, 0.07), (1, 0.066)], M['trim'], n=6)

    A.mane = tied
    A.shield = round_shield
    make = A.make_materials

    def materials():
        make()
        M['scar'] = material('scar', SCAR, roughness=0.7)

    A.make_materials = materials
    rig = A.build()
    # His nose, white with the palm in design a, is bare.
    bpy.data.objects['nose'].data.materials[0] = M['skin']
    finish('ugluk', rig=rig)


if __name__ == '__main__':
    main()
