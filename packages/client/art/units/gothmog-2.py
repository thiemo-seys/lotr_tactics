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
    (0.9, 0.25, 0.16, 0.035, True),
    (0.66, 0.25, 0.19, 0.02, True),
    (0.36, 0.35, 0.27, 0.03, False),
    (0.0, 0.48, 0.38, 0.04, False),
]
CLOAK_ANGLES = [15 + 18.75 * k for k in range(9)]
CLOAK_FOLD = 0.035
CLOAK_HEM = [0.13, 0.04, 0.1, 0.03, 0.09, 0.03, 0.1, 0.04, 0.13]


def hung(p):
    return 'root' if p.z < 0.5 else None


def cloak():
    M['cloak'] = material('cloak', BLACK, roughness=0.95)
    rows = []
    for k, (z, rx, ry, cy, upright) in enumerate(CLOAK_RINGS):
        row = []
        for i, a in enumerate(CLOAK_ANGLES):
            a = math.radians(a)
            fold = 1 + (CLOAK_FOLD / rx if k >= 2 and i % 2 else 0)
            p = V(fold * rx * math.cos(a), cy + fold * ry * math.sin(a), CLOAK_HEM[i] if k == 3 else z)
            row.append(hunched(p) if upright else p)
        rows.append(row)
    verts, faces, _ = loft(rows, closed=False)
    with bone('spine', follows=hung):
        part('cloak', verts, faces, M['cloak'], inside=lambda c: V(0, 0.03, c.z))


def main():
    rig = gothmog.build(cloak=cloak)
    finish('gothmog-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
