"""Lurtz, design b of the film-look study: Under a helm (README.md, designs.json).

Design a (lurtz-a.py), the films' Uruk-hai archer with his dark skin, bare arms, chest plate and
huge black bow, under the Uruk-hai's helm: a deep bowl of dark iron that covers his skull and his
face down to the nose, with a keel along its crown that juts forward over the brow, two slanted
eye-holes his pale eyes glint in, and the White Hand painted on its front, the palm over the face
plate and the fingers spread up the bowl. His heavy jaw shows under it. It imports design a and
builds its head in place of the bald one; the rig and clips are the 1★ model's.

    blender --background --factory-startup --python-exit-code 1 --python lurtz-b.py -- <out.glb>
"""

import importlib
import os
import sys

sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]  # the kit, and design a beside this one
from kit import V, finish, loft, material, part  # noqa: E402

A = importlib.import_module('lurtz-a')
M = A.M
h = A.h

HELM_IRON = 0x3A3A36  # the helm's dark iron

# The jaw under the helm: the first three rings of design a's skull, from under the jaw to the eyes.
JAW = A.SKULL[:3]

# The helm, in rings from its lower edge up, as the skull's: the height of each above HEAD (or each
# point's, for the lower edge, which comes down over the nape behind), then the left half as (x, y):
# the side, the back corner, the back, the front corner and the front.
HELM = [
    ((0.115, 0.07, 0.04, 0.115, 0.085), (0.168, -0.02), (0.125, 0.115), 0.15, (0.128, -0.158), -0.212),
    (0.19, (0.168, 0.0), (0.125, 0.12), 0.152, (0.128, -0.14), -0.2),  # the face plate, nearly upright
    (0.265, (0.155, 0.012), (0.115, 0.12), 0.15, (0.112, -0.11), -0.165),
    (0.335, (0.122, 0.02), (0.092, 0.105), 0.132, (0.08, -0.07), -0.11),
    (0.385, (0.074, 0.03), (0.056, 0.078), 0.092, (0.046, -0.03), -0.055),
]
HELM_TOP = (0, 0.025, 0.41)
# The keel along its crown, from the nape to where it juts out over the brow: (y, z) of its ridge,
# standing above the bowl, and how far down its sides come.
KEEL = [(0.155, 0.32), (0.09, 0.47), (-0.02, 0.5), (-0.13, 0.455), (-0.235, 0.345)]
KEEL_WIDTH = 0.024
KEEL_DEPTH = 0.11  # how far down into the bowl its foot goes

# The eye-holes, slanted, on the face plate: (x, z) of each corner on his left; the right mirrors it.
EYE_HOLE = [(0.028, 0.165), (0.112, 0.2), (0.106, 0.172), (0.04, 0.145)]

# The White Hand on the helm, as design a has it on his face, moved up the face plate.
HELM_PALM = [(0.12, 0.085), (0.15, 0.098), (0.185, 0.1), (0.215, 0.094)]
HELM_FINGERS = [
    ((-0.066, 0.215), (-0.1, 0.33), 0.024, 0.018),
    ((-0.023, 0.215), (-0.036, 0.385), 0.023, 0.018),
    ((0.023, 0.215), (0.032, 0.39), 0.023, 0.018),
    ((0.066, 0.215), (0.096, 0.34), 0.024, 0.018),
]
HELM_THUMB = ((-0.08, 0.135), (-0.142, 0.19), 0.026, 0.018)


def rings_of(table):
    rings = []
    for z, side, corner, back, front_corner, front in table:
        ring = [side, corner, (0, back), (-corner[0], corner[1]), (-side[0], side[1]),
                (-front_corner[0], front_corner[1]), (0, front), front_corner]
        zs = z if isinstance(z, tuple) else (z,) * 5
        # The heights by point: the sides, the back corners, the back, the front corners and the front.
        by_point = [zs[0], zs[1], zs[2], zs[1], zs[0], zs[3], zs[4], zs[3]]
        rings.append([h(x, y, zp) for (x, y), zp in zip(ring, by_point)])
    return rings


def helmed():
    """The head under the helm, in place of design a's features(): his jaw, the helm with its keel,
    eye-holes and the White Hand."""
    # The jaw, from under it to inside the helm, with the mouth on it.
    rings = rings_of(JAW)
    verts, faces, _ = loft(rings)
    faces.append(tuple(range(8)))  # under the jaw
    part('jaw', verts, faces, M['skin'], inside=A.h(0, -0.02, 0.08))
    jaw = A.triangles(verts, faces)

    def on(tris, x, z, lift):
        p = h(x, 0, z)
        return V(p.x, A.frontmost(tris, p.x, p.z) - lift, p.z)

    outline = [(0.1, 0.035), (0.04, 0.06), (-0.04, 0.06), (-0.1, 0.035), (-0.04, 0.042), (0.04, 0.042)]
    verts = [on(jaw, x, z, 0.005) for x, z in outline]
    part('mouth', verts, [(0, 1, 5), (1, 2, 4, 5), (2, 3, 4)], M['jerkin'], outward=V(0, -1, 0))
    # Short tusks from the lower jaw, up past the lip to the helm's edge.
    for s in (-1, 1):
        x = s * 0.085
        base = on(jaw, x, 0.025, 0.0)
        y = (base.y - A.HEAD.y) / A.HEAD_SCALE
        verts = [h(x - 0.026, y + 0.008, 0.012), h(x + 0.026, y + 0.008, 0.012), h(x, y + 0.04, 0.008),
                 h(x + s * 0.012, y - 0.03, 0.1)]
        part(f'tusk-{s}', verts, [(0, 1, 3), (1, 2, 3), (2, 0, 3)], M['bone'], inside=h(x, y + 0.01, 0.04))

    # The helm: a deep bowl of dark iron, closed at the top.
    rings = rings_of(HELM)
    verts, faces, _ = loft(rings)
    verts.append(h(*HELM_TOP))
    last = len(verts) - 9
    faces += [(last + i, last + (i + 1) % 8, len(verts) - 1) for i in range(8)]
    part('helm', verts, faces, M['helm'], inside=h(0, -0.01, 0.2))
    bowl = A.triangles(verts, faces)
    # A rolled rim round its lower edge, flaring out a little, in trim.
    edge = rings[0]
    centre = h(0, 0.0, 0.08)
    out = [centre + 1.07 * (p - centre) - V(0, 0, 0.022) for p in edge]
    verts, faces, _ = loft([out, [centre + 1.03 * (p - centre) + V(0, 0, 0.02) for p in edge]])
    part('helm-rim', verts, faces, M['trim'], inside=lambda c: V(centre.x, centre.y, c.z))

    # The keel along its crown, a blade of iron standing up from the bowl and jutting over the brow.
    top = [h(0, y, z) for y, z in KEEL]
    foot = [h(0, y * 0.88, z - KEEL_DEPTH) for y, z in KEEL]
    verts = []
    for t, f in zip(top, foot):
        verts += [t, f + V(KEEL_WIDTH, 0, 0), f - V(KEEL_WIDTH, 0, 0)]
    faces = []
    for k in range(len(KEEL) - 1):
        a, b = 3 * k, 3 * (k + 1)
        faces += [(a, b, b + 1, a + 1), (a, a + 2, b + 2, b)]
    faces += [(0, 1, 2), (len(verts) - 3, len(verts) - 2, len(verts) - 1)]
    part('keel', verts, faces, M['helm'], inside=lambda c: V(0, c.y, c.z - 0.01))

    # The White Hand on its front, then the eye-holes over it, dark, and his eyes glinting in them.
    A.PAINT_PALM, A.PAINT_FINGERS, A.PAINT_THUMB = HELM_PALM, HELM_FINGERS, HELM_THUMB
    A.paint(bowl)
    for s in (-1, 1):
        hole = [on(bowl, s * x, z, 0.011) for x, z in EYE_HOLE]
        part(f'eye-hole-{s}', hole, [(0, 1, 2, 3)], M['jerkin'], outward=V(0, -1, 0))
        glint = [on(bowl, s * x, z, 0.014) for x, z in ((0.05, 0.166), (0.096, 0.186), (0.085, 0.168))]
        part(f'eye-{s}', glint, [(0, 1, 2)], M['eyes'], outward=V(0, -1, 0))


def main():
    A.features = helmed
    A.TOP = HELM_TOP  # the crown joint, at the top of the bowl

    make = A.make_materials

    def materials():
        make()
        M['helm'] = material('helm', HELM_IRON, roughness=0.45, metallic=0.12)

    A.make_materials = materials
    finish('lurtz', budget=800, rig=A.build())


if __name__ == '__main__':
    main()
