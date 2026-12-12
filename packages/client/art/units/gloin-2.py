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
    ('cop', (-0.05, 0.155), (0.075, 0.15), 'steel'),
    ('rim', (0.07, 0.158), (0.095, 0.156), 'trim'),
    ('lame', (0.085, 0.142), (0.135, 0.13), 'steel'),
]
ARC = 7
SPAN = 100


def pauldron(s, shoulder, elbow):
    axis = (elbow - shoulder).normalized()
    out = V(s, 0, 0.9)
    out = (out - out.dot(axis) * axis).normalized()
    side = axis.cross(out)
    with bone(f'upper_arm_{"l" if s > 0 else "r"}'):
        for name, (t0, r0), (t1, r1), mat in PIECES:
            rings = []
            for t, r in ((t0, r0), (t1, r1)):
                ring = []
                for i in range(ARC):
                    a = math.radians(-SPAN + 2 * SPAN * i / (ARC - 1))
                    ring.append(shoulder + t * axis + r * (math.cos(a) * out + math.sin(a) * side))
                rings.append(ring)
            if name == 'cop':
                top = shoulder - 0.1 * axis
                rings.insert(0, [top + 0.55 * (p - (shoulder + t0 * axis)) for p in rings[0]])
            verts, faces, _ = loft(rings, closed=False)
            part(f'pauldron-{name}-{s}', verts, faces, M[mat], inside=lambda c, a=axis, o=shoulder: o + (c - o).dot(a) * a)


def pauldrons():
    pauldron(-1, gloin.R_SHOULDER, gloin.R_ELBOW)
    pauldron(1, gloin.L_SHOULDER, gloin.L_ELBOW)


def main():
    rig = gloin.build(pauldrons=pauldrons)
    finish('gloin-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
