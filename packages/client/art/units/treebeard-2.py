import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import LARGE_GEAR_BUDGET, V, bone, finish, material

treebeard = importlib.import_module('treebeard')
M = treebeard.M

BRANCHES_BARK = 0x6E5A40


BOUGHS = [
    ([V(-0.42, 0.32, 1.92), V(-0.44, 0.37, 2.08), V(-0.41, 0.42, 2.21), V(-0.36, 0.5, 2.29)], [0.034, 0.028, 0.021]),
    ([V(-0.44, 0.37, 2.08), V(-0.47, 0.45, 2.13), V(-0.47, 0.5, 2.16)], [0.02, 0.014]),
    ([V(-0.41, 0.42, 2.21), V(-0.32, 0.47, 2.2), V(-0.25, 0.5, 2.18)], [0.017, 0.012]),
    ([V(0.46, 0.3, 1.98), V(0.48, 0.36, 2.12), V(0.45, 0.41, 2.25), V(0.39, 0.48, 2.33)], [0.036, 0.029, 0.022]),
    ([V(0.48, 0.36, 2.12), V(0.5, 0.45, 2.17), V(0.5, 0.5, 2.21)], [0.02, 0.014]),
    ([V(0.45, 0.41, 2.25), V(0.35, 0.47, 2.24), V(0.28, 0.5, 2.22)], [0.017, 0.012]),
]
SIDES = [6, 4, 4, 6, 4, 4]
YOUNG_LEAVES = [
    (V(-0.36, 0.5, 2.3), (0.14, 0.12, 0.1), 61),
    (V(-0.46, 0.5, 2.16), (0.09, 0.08, 0.08), 62),
    (V(-0.24, 0.5, 2.18), (0.1, 0.09, 0.08), 63),
    (V(0.39, 0.48, 2.34), (0.15, 0.12, 0.11), 64),
    (V(0.49, 0.5, 2.21), (0.09, 0.08, 0.08), 65),
    (V(0.27, 0.5, 2.22), (0.1, 0.09, 0.08), 66),
]


def young_branches():
    M['branches'] = material('branches', BRANCHES_BARK, roughness=0.9)
    with bone('spine'):
        for k, (points, radii) in enumerate(BOUGHS):
            treebeard.limb(f'branch-{k}', points, radii, [M['branches'], M['bark']], n=SIDES[k], stripes=True)
        for k, (centre, size, seed) in enumerate(YOUNG_LEAVES):
            treebeard.leaf_clump(f'young-leaves-{k}', centre, size, seed, 40 * k)


def main():
    rig = treebeard.build(branches=young_branches)
    finish('treebeard-2', budget=LARGE_GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
