import importlib
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import GEAR_BUDGET, V, cone, ellipse, finish, loft, part

gimli = importlib.import_module('gimli')
M = gimli.M


CAP = [
    (0.925, 0.2),
    (0.992, 0.2),
    (0.998, 0.183),
    (1.092, 0.172),
    (1.168, 0.118),
]
CAP_TOP = 1.212
SPIKE = 0.055
RIVETS = [215, 245, 295, 325, 150, 30]
SKIRT = [
    (226, 0.245, 0.835),
    (200, 0.24, 0.83),
    (165, 0.238, 0.84),
    (128, 0.242, 0.858),
    (90, 0.246, 0.876),
    (52, 0.242, 0.858),
    (15, 0.238, 0.84),
    (-20, 0.24, 0.83),
    (-46, 0.245, 0.835),
]
NASAL = [(-0.185, 0.975, 0.017), (-0.226, 0.93, 0.014), (-0.243, 0.886, 0.01)]


def war_cap():
    rings = [ellipse(0, 0.015, z, r, r * 0.97, 8, 0) for z, r in CAP]
    verts, faces, bands = loft(rings)
    face_mats = [0 if b < 2 else 1 for b in bands]
    apex, last = len(verts), (len(CAP) - 1) * 8
    verts.append(V(0, 0.015, CAP_TOP))
    faces += [(last + i, last + (i + 1) % 8, apex) for i in range(8)]
    face_mats += [1] * 8
    part('war-cap', verts, faces, [M['trim'], M['steel']], face_mats, inside=V(0, 0.015, 0.95))
    peak = V(0, 0.015, CAP_TOP)
    cone('spike', peak - V(0, 0, 0.03), peak + V(0, 0, SPIKE), 0.028, M['trim'], n=4, back=None)

    for a in RIVETS:
        r = math.radians(a)
        out = V(math.cos(r), math.sin(r), 0)
        at = V(0.2 * math.cos(r), 0.015 + 0.2 * 0.97 * math.sin(r), 0.9585)
        cone(f'rivet-{a}', at - 0.004 * out, at + 0.011 * out, 0.016, M['trim'], n=4, phase=45, back=None)

    def point(a, r, z):
        return V(r * math.cos(math.radians(a)), 0.015 + r * 0.97 * math.sin(math.radians(a)), z)

    top = [point(a, 0.19, 0.94) for a, _, _ in SKIRT]
    hem = [point(a, r, z) for a, r, z in SKIRT]
    verts, faces, _ = loft([top, hem], closed=False)
    part('skirt', verts, faces, M['steel'], inside=lambda c: V(0, 0.015, c.z + 0.05))

    verts = []
    for y, z, w in NASAL:
        verts += [V(-w, y + 0.012, z), V(-w, y, z), V(w, y, z), V(w, y + 0.012, z)]
    faces = []
    for k in range(len(NASAL) - 1):
        a, b = 4 * k, 4 * (k + 1)
        faces += [(a, a + 1, b + 1, b), (a + 1, a + 2, b + 2, b + 1), (a + 2, a + 3, b + 3, b + 2)]
    faces.append((b, b + 1, b + 2, b + 3))
    part('nasal', verts, faces, M['steel'], inside=lambda c: V(0, c.y + 0.03, c.z + 0.01))


def main():
    rig = gimli.build(cap=war_cap)
    finish('gimli-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
