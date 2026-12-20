import importlib
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import GEAR_BUDGET, V, bone, finish, loft, part

gloin = importlib.import_module('gloin')
M = gloin.M

PIECES = [
    ('cop', [(-0.05, 0.157), (0.066, 0.152)], 'steel'),
    ('rim', [(0.062, 0.162), (0.088, 0.16)], 'trim'),
    ('lame-0', [(0.082, 0.146), (0.124, 0.139)], 'steel'),
    ('lame-1', [(0.118, 0.136), (0.154, 0.129)], 'steel'),
]
CAP = (-0.1, 0.55)
ARC = 9
SPAN = 100
RIVETS = [(-50, 0.03), (0, 0.03), (50, 0.03)]


def pauldron(s, shoulder, elbow):
    axis = (elbow - shoulder).normalized()
    out = V(s, 0, 0.9)
    out = (out - out.dot(axis) * axis).normalized()
    side = axis.cross(out)

    def at(t, r, a):
        return shoulder + t * axis + r * (math.cos(a) * out + math.sin(a) * side)

    def ring(t, r):
        return [at(t, r, math.radians(-SPAN + 2 * SPAN * i / (ARC - 1))) for i in range(ARC)]

    with bone(f'upper_arm_{"l" if s > 0 else "r"}'):
        for name, stations, mat in PIECES:
            rings = [ring(t, r) for t, r in stations]
            if name == 'cop':
                top, k = CAP
                first = shoulder + stations[0][0] * axis
                rings.insert(0, [shoulder + top * axis + k * (p - first) for p in rings[0]])
            verts, faces, _ = loft(rings, closed=False)
            part(f'pauldron-{name}-{s}', verts, faces, M[mat],
                 inside=lambda c, a=axis, o=shoulder: o + (c - o).dot(a) * a)
        for k, (a, t) in enumerate(RIVETS):
            base = at(t, 0.156, math.radians(a))
            normal = (base - (shoulder + t * axis)).normalized()
            gloin.rivet(f'pauldron-rivet-{s}-{k}', base, normal, 0.013, 0.01)


def pauldrons():
    pauldron(-1, gloin.R_SHOULDER, gloin.R_ELBOW)
    pauldron(1, gloin.L_SHOULDER, gloin.L_ELBOW)


def main():
    rig = gloin.build(pauldrons=pauldrons)
    finish('gloin-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
