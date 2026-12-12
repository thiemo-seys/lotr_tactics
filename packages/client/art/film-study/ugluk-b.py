"""Uglúk, design b of the film-look study: Armoured (README.md, designs.json).

Design a's Uruk (ugluk-a.py), dark-skinned with the heavy cleaver, in plate and under the Uruk-hai's
helm, as Lurtz's design b has it (lurtz-b.py): a deep bowl of dark iron over his skull and his face
down to the nose, a keel along its crown jutting forward over the brow, slanted eye-holes his pale
eyes glint in, a rim of trim, and the White Hand painted on its front. His cuirass and pauldrons are
dark plate in place of the studded leather, and his tall shield bears the White Hand as before. The
team colour is the shield's face and the panels of his tabard below the belt. It imports design a
and builds its head and armour in place of the bare head, mane and leather; the rig and clips are
the 1★ model's.

    blender --background --factory-startup --python-exit-code 1 --python ugluk-b.py -- <out.glb>
"""

import importlib
import os
import sys

sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import V, finish, loft, material, part

A = importlib.import_module('ugluk-a')
M = A.M
h = A.h

PLATE = 0x3A3A36

JAW = A.SKULL[:3]

HELM = [
    ((0.115, 0.07, 0.04, 0.115, 0.085), (0.176, -0.02), (0.13, 0.12), 0.155, (0.136, -0.158), -0.214),
    (0.19, (0.172, 0.0), (0.13, 0.125), 0.158, (0.132, -0.14), -0.2),
    (0.265, (0.158, 0.012), (0.12, 0.125), 0.155, (0.114, -0.11), -0.165),
    (0.335, (0.124, 0.02), (0.095, 0.11), 0.136, (0.082, -0.07), -0.11),
    (0.385, (0.076, 0.03), (0.058, 0.08), 0.094, (0.046, -0.03), -0.055),
]
HELM_TOP = (0, 0.025, 0.41)
KEEL = [(0.16, 0.32), (0.09, 0.47), (-0.02, 0.5), (-0.13, 0.455), (-0.235, 0.345)]
KEEL_WIDTH = 0.024
KEEL_DEPTH = 0.11

EYE_HOLE = [(0.028, 0.165), (0.112, 0.2), (0.106, 0.172), (0.04, 0.145)]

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
        by_point = [zs[0], zs[1], zs[2], zs[1], zs[0], zs[3], zs[4], zs[3]]
        rings.append([h(x, y, zp) for (x, y), zp in zip(ring, by_point)])
    return rings


def helmed():
    """The head under the helm, in place of design a's features(): his jaw with its mouth and short
    tusks, the helm with its rim, keel, eye-holes and the White Hand."""
    rings = rings_of(JAW)
    verts, faces, _ = loft(rings)
    faces.append(tuple(range(8)))
    part('jaw', verts, faces, M['skin'], inside=h(0, -0.02, 0.08))
    jaw = A.triangles(verts, faces)

    def on(tris, x, z, lift):
        p = h(x, 0, z)
        return V(p.x, A.frontmost(tris, p.x, p.z) - lift, p.z)

    outline = [(0.1, 0.035), (0.042, 0.058), (-0.042, 0.058), (-0.1, 0.035), (-0.042, 0.042), (0.042, 0.042)]
    verts = [on(jaw, x, z, 0.005) for x, z in outline]
    part('mouth', verts, [(0, 1, 5), (1, 2, 4, 5), (2, 3, 4)], M['mouth'], outward=V(0, -1, 0))
    for s in (-1, 1):
        x = s * 0.088
        base = on(jaw, x, 0.025, 0.0)
        y = (base.y - A.HEAD.y) / A.HEAD_SCALE
        verts = [h(x - 0.028, y + 0.008, 0.012), h(x + 0.028, y + 0.008, 0.012), h(x, y + 0.042, 0.008),
                 h(x + s * 0.014, y - 0.035, 0.11)]
        part(f'tusk-{s}', verts, [(0, 1, 3), (1, 2, 3), (2, 0, 3)], M['bone'], inside=h(x, y + 0.01, 0.04))

    rings = rings_of(HELM)
    verts, faces, _ = loft(rings)
    verts.append(h(*HELM_TOP))
    last = len(verts) - 9
    faces += [(last + i, last + (i + 1) % 8, len(verts) - 1) for i in range(8)]
    part('helm', verts, faces, M['helm'], inside=h(0, -0.01, 0.2))
    bowl = A.triangles(verts, faces)
    edge = rings[0]
    centre = h(0, 0.0, 0.08)
    out = [centre + 1.07 * (p - centre) - V(0, 0, 0.022) for p in edge]
    verts, faces, _ = loft([out, [centre + 1.03 * (p - centre) + V(0, 0, 0.02) for p in edge]])
    part('helm-rim', verts, faces, M['trim'], inside=lambda c: V(centre.x, centre.y, c.z))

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

    A.PAINT_PALM, A.PAINT_FINGERS, A.PAINT_THUMB = HELM_PALM, HELM_FINGERS, HELM_THUMB
    A.paint(bowl)
    for s in (-1, 1):
        hole = [on(bowl, s * x, z, 0.011) for x, z in EYE_HOLE]
        part(f'eye-hole-{s}', hole, [(0, 1, 2, 3)], M['mouth'], outward=V(0, -1, 0))
        glint = [on(bowl, s * x, z, 0.014) for x, z in ((0.05, 0.166), (0.096, 0.186), (0.085, 0.168))]
        part(f'eye-{s}', glint, [(0, 1, 2)], M['eyes'], outward=V(0, -1, 0))


def main():
    A.features = helmed
    A.mane = lambda tied=False: None
    A.TOP = HELM_TOP
    A.STUDS = []
    make = A.make_materials

    def materials():
        make()
        M['helm'] = M['studded'] = material('plate', PLATE, roughness=0.45, metallic=0.12)

    A.make_materials = materials
    finish('ugluk', rig=A.build())


if __name__ == '__main__':
    main()
