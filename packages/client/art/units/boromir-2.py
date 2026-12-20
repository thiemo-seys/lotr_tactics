import importlib
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import GEAR_BUDGET, V, finish, loft, part

boromir = importlib.import_module('boromir')
M = boromir.M


N_HELM = 12
HELM = [
    ((1.316, 1.282, 1.244), 0.182, 0.186, 0.016),
    ((1.352, 1.32, 1.286), 0.182, 0.186, 0.016),
    ((1.352, 1.32, 1.286), 0.174, 0.176, 0.014),
    ((1.44, 1.44, 1.44), 0.166, 0.166, 0.014),
    ((1.53, 1.53, 1.53), 0.136, 0.138, 0.016),
    ((1.6, 1.6, 1.6), 0.082, 0.086, 0.018),
]
HELM_TOP = V(0, 0.02, 1.638)
HELM_BANDS = [1, 1, 0, 0, 0]
NECK_GUARD = (0.08, 0.058)


def helm_ring(heights, rx, ry, cy):
    front, side, back = heights
    ring = []
    for i in range(N_HELM):
        a = math.radians(15 + 30 * i)
        s = math.sin(a)
        z = side + (front - side) * -s if s < 0 else side + (back - side) * s
        ring.append(V(rx * math.cos(a), cy + ry * s, z))
    return ring


def helm():
    rings = [helm_ring(*r) for r in HELM]
    verts, faces, bands = loft(rings)
    face_mats = [HELM_BANDS[b] for b in bands]
    apex, last = len(verts), (len(rings) - 1) * N_HELM
    verts.append(HELM_TOP)
    faces += [(last + i, last + (i + 1) % N_HELM, apex) for i in range(N_HELM)]
    face_mats += [0] * N_HELM
    part('helm', verts, faces, [M['steel'], M['trim']], face_mats, inside=lambda c: V(0, 0.01, c.z - 0.05))

    down, out = NECK_GUARD
    edge = [p for p in rings[0] if p.y > 0.03]
    flare = [p + V(0, 0, -down) + out * V(p.x, p.y - 0.004, 0).normalized() for p in edge]
    verts, faces, _ = loft([edge, flare], closed=False)
    part('neck-guard', verts, faces, M['steel'], inside=lambda c: V(0, 0.0, c.z + 0.05))


def main():
    rig = boromir.build(helm=helm)
    finish('boromir-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
