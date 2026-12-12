import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import GEAR_BUDGET, V, bone, finish, loft, part

saruman = importlib.import_module('saruman')
M = saruman.M
CAPE, cape_ring = saruman.CAPE, saruman.cape_ring


COLLAR = [
    (1.22, 1.31, 0.17, 0.192, 0.042, 0.0, 58),
    (1.28, 1.43, 0.192, 0.21, 0.05, 0.008, 62),
    (1.30, 1.46, 0.196, 0.214, 0.052, 0.008, 63),
]
COLLAR_BANDS = [0, 0, 1]
COLLAR_FOOT = 0.35
HEM = (0.885, 0.795, 0.293, 0.223, 0.02, 0.018, 44)


def collar():
    neckline, shoulders = cape_ring(*CAPE[0]), cape_ring(*CAPE[1])
    foot = [a.lerp(b, COLLAR_FOOT) for a, b in zip(neckline, shoulders)]
    rings = [foot] + [cape_ring(*level) for level in COLLAR]
    with bone('spine'):
        verts, faces, bands = loft(rings, closed=False)
        face_mats = [COLLAR_BANDS[b] for b in bands]
        part('collar', verts, faces, [M['team'], M['trim']], face_mats, inside=lambda c: V(0, 0.01, c.z))
        verts, faces, _ = loft([cape_ring(*CAPE[-1]), cape_ring(*HEM)], closed=False)
        part('hem', verts, faces, M['trim'], inside=lambda c: V(0, 0.01, c.z))


def main():
    rig = saruman.build(collar=collar)
    finish('saruman-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
