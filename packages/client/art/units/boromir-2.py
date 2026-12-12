import importlib
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import GEAR_BUDGET, V, finish, loft, part

boromir = importlib.import_module('boromir')
M = boromir.M


HELM = [
    ((1.318, 1.288, 1.25), 0.166, 0.168, 0.004),
    ((1.352, 1.324, 1.29), 0.164, 0.166, 0.004),
    ((1.43, 1.43, 1.43), 0.158, 0.16, 0.008),
    ((1.52, 1.52, 1.52), 0.132, 0.136, 0.012),
    ((1.588, 1.588, 1.588), 0.08, 0.084, 0.016),
]
HELM_TOP = V(0, 0.018, 1.628)
HELM_BANDS = [1, 0, 0, 0]
NECK_GUARD = (0.075, 0.045)


def helm_ring(heights, rx, ry, cy):
    front, side, back = heights
    ring = []
    for i in range(8):
        a = math.radians(22.5 + 45 * i)
        s = math.sin(a)
        z = side + (front - side) * -s if s < 0 else side + (back - side) * s
        ring.append(V(rx * math.cos(a), cy + ry * s, z))
    return ring


def helm():
    rings = [helm_ring(*r) for r in HELM]
    verts, faces, bands = loft(rings)
    face_mats = [HELM_BANDS[b] for b in bands]
    apex, last = len(verts), (len(rings) - 1) * 8
    verts.append(HELM_TOP)
    faces += [(last + i, last + (i + 1) % 8, apex) for i in range(8)]
    face_mats += [0] * 8
    part('helm', verts, faces, [M['steel'], M['trim']], face_mats, inside=lambda c: V(0, 0.01, c.z))

    down, out = NECK_GUARD
    edge = [rings[0][i] for i in (0, 1, 2, 3)]
    flare = [p + V(0, 0, -down) + out * V(p.x, p.y - 0.004, 0).normalized() for p in edge]
    verts, faces, _ = loft([edge, flare], closed=False)
    part('neck-guard', verts, faces, M['steel'], inside=lambda c: V(0, 0.0, c.z + 0.05))


def main():
    rig = boromir.build(helm=helm)
    finish('boromir-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
