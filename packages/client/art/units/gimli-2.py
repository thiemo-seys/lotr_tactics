import importlib
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import GEAR_BUDGET, V, cone, ellipse, finish, loft, part

gimli = importlib.import_module('gimli')
M = gimli.M

N_CAP = 12
CAP = [
    (0.925, 0.2),
    (0.992, 0.203),
    (0.998, 0.184),
    (1.045, 0.18),
    (1.1, 0.163),
    (1.15, 0.128),
    (1.19, 0.072),
]
CAP_TOP = 1.212
CAP_Y = 0.015
SPIKE = 0.055
RIVETS = [215, 245, 295, 325, 150, 30, 90, 270]
GUARD_FROM, GUARD_TO, N_GUARD = 226, -46, 13
GUARD = [(0.19, 0.94, 0.0), (0.236, 0.885, 0.0), (0.247, 0.842, 0.016)]
GUARD_RISE = 0.032
NASAL = [(-0.19, 0.975, 0.018), (-0.214, 0.93, 0.015), (-0.226, 0.9, 0.012), (-0.232, 0.884, 0.008)]
NASAL_DEPTH = 0.011


def at_angle(degrees, r, z):
    a = math.radians(degrees)
    return V(r * math.cos(a), CAP_Y + r * 0.97 * math.sin(a), z)


def dome():
    rings = [ellipse(0, CAP_Y, z, r, r * 0.97, N_CAP, 0) for z, r in CAP]
    verts, faces, bands = loft(rings)
    face_mats = [0 if b < 2 else 1 for b in bands]
    apex, last = len(verts), (len(CAP) - 1) * N_CAP
    verts.append(V(0, CAP_Y, CAP_TOP))
    faces += [(last + i, last + (i + 1) % N_CAP, apex) for i in range(N_CAP)]
    face_mats += [1] * N_CAP
    part('war-cap', verts, faces, [M['trim'], M['steel']], face_mats, inside=V(0, CAP_Y, 0.95))
    peak = V(0, CAP_Y, CAP_TOP)
    cone('spike', peak - V(0, 0, 0.03), peak + V(0, 0, SPIKE), 0.028, M['trim'], n=6, back=None)
    for a in RIVETS:
        r = math.radians(a)
        out = V(math.cos(r), math.sin(r), 0)
        at = at_angle(a, 0.203, 0.9585)
        cone(f'rivet-{a}', at - 0.004 * out, at + 0.011 * out, 0.016, M['trim'], n=4, phase=45, back=None)


def neck_guard():
    rings = []
    for k, (r, z, scallop) in enumerate(GUARD):
        ring = []
        for i in range(N_GUARD):
            a = GUARD_FROM + (GUARD_TO - GUARD_FROM) * i / (N_GUARD - 1)
            back = max(0.0, math.sin(math.radians(a)))
            lobe = scallop if i % 2 else 0.0
            ring.append(at_angle(a, r, z + GUARD_RISE * back * k / (len(GUARD) - 1) - lobe))
        rings.append(ring)
    verts, faces, _ = loft(rings, closed=False)
    part('neck-guard', verts, faces, M['steel'], inside=lambda c: V(0, CAP_Y, c.z + 0.05))


def nasal():
    verts = []
    for y, z, w in NASAL:
        verts += [V(-w, y + NASAL_DEPTH, z), V(-w, y, z), V(w, y, z), V(w, y + NASAL_DEPTH, z)]
    faces = []
    for k in range(len(NASAL) - 1):
        a, b = 4 * k, 4 * (k + 1)
        faces += [(a, a + 1, b + 1, b), (a + 1, a + 2, b + 2, b + 1), (a + 2, a + 3, b + 3, b + 2)]
    faces.append((b, b + 1, b + 2, b + 3))
    part('nasal', verts, faces, M['steel'], inside=lambda c: V(0, c.y + 0.03, c.z + 0.01))
    y, z, _ = NASAL[0]
    at = V(0, y - 0.001, z - 0.012)
    cone('nasal-rivet', at, at + V(0, -0.01, 0), 0.011, M['trim'], n=4, phase=45, back=None)


def war_cap():
    dome()
    neck_guard()
    nasal()


def main():
    rig = gimli.build(cap=war_cap)
    finish('gimli-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
