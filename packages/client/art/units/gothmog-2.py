import importlib
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import GEAR_BUDGET, V, bone, finish, loft, material, part

gothmog = importlib.import_module('gothmog')
M = gothmog.M
hunched = gothmog.hunched

BLACK = 0x2A2627

CLOAK_RINGS = [
    (0.9, 0.25, 0.16, 0.035, True, 0.0),
    (0.66, 0.25, 0.19, 0.02, True, 0.008),
    (0.46, 0.316, 0.243, 0.027, False, 0.02),
    (0.22, 0.4, 0.313, 0.034, False, 0.034),
    (0.0, 0.48, 0.38, 0.04, False, 0.048),
]
CLOAK_SPAN = (15, 165)
CLOAK_COLUMNS = 17
CLOAK_HEM = (0.03, 0.1)
CLOAK_RAGS = [0.05, 0.02, 0.06, 0.03, 0.045, 0.015, 0.055, 0.025, 0.05, 0.02, 0.06, 0.03, 0.045, 0.02, 0.055, 0.03]
HUNG = 0.5


def cloak_angles(span):
    a0, a1 = span
    return [math.radians(a0 + (a1 - a0) * i / (CLOAK_COLUMNS - 1)) for i in range(CLOAK_COLUMNS)]


def hem_z(i, a):
    low, rise = CLOAK_HEM
    return low + rise * math.cos(a) ** 2 + (0.03 if i % 2 == 0 else 0.0)


def cloak_ring(k, z, rx, ry, cy, upright, fold, span):
    ring = []
    for i, a in enumerate(cloak_angles(span)):
        r = 1 + (fold / ry if i % 2 else -0.3 * fold / ry)
        p = V(r * rx * math.cos(a), cy + r * ry * math.sin(a), hem_z(i, a) if k == len(CLOAK_RINGS) - 1 else z)
        ring.append(hunched(p) if upright else p)
    return ring


def cloak(span=CLOAK_SPAN, hem_bone='root'):
    M['cloak'] = material('cloak', BLACK, roughness=0.95)
    rows = [cloak_ring(k, *level, span) for k, level in enumerate(CLOAK_RINGS)]
    verts, faces, _ = loft(rows, closed=False)
    hem = rows[-1]
    first = len(verts) - len(hem)
    for i, rag in enumerate(CLOAK_RAGS):
        mid = hem[i].lerp(hem[i + 1], 0.5)
        out = V(mid.x, mid.y, 0).normalized()
        verts.append(V(mid.x, mid.y, 0) + 0.008 * out + V(0, 0, max(min(hem[i].z, hem[i + 1].z) - rag, 0.004)))
        faces.append((first + i, first + i + 1, len(verts) - 1))
    with bone('spine', follows=lambda p: hem_bone if p.z < HUNG else None):
        part('cloak', verts, faces, M['cloak'], inside=lambda c: V(0, 0.03, c.z))


def main():
    rig = gothmog.build(cloak=cloak)
    finish('gothmog-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
