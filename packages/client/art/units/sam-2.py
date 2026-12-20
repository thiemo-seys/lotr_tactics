import importlib
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import GEAR_BUDGET, V, bone, cone, finish, loft, material, part

sam = importlib.import_module('sam')
elven = importlib.import_module('frodo-3')
M = sam.M

CLOAK = 0x6B7A64
LEAF = 0x3F8A4A


def make_materials():
    M.update(
        cloak=material('cloak', CLOAK, roughness=0.9),
        leaf=material('leaf', LEAF, roughness=0.6),
    )


MANTLE = [
    (0.455, 0.482, 0.258, 0.2, -0.004, 36, 0.016),
    (0.49, 0.535, 0.252, 0.18, 0.006, 30, 0.006),
    (0.545, 0.59, 0.19, 0.15, -0.006, 16, 0.0),
    (0.585, 0.63, 0.096, 0.09, -0.004, 6, 0.0),
]


def mantle():
    rings = [elven.mantle_ring(*level) for level in MANTLE]
    verts, faces, _ = loft(rings, closed=False)
    part('mantle', verts, faces, M['cloak'], inside=V(0, 0.0, 0.47))


CAPE = [
    (0.53, 0.505, 0.21, 0.162, 0.004, 22, 0.0),
    (0.42, 0.4, 0.236, 0.186, 0.008, 16, 0.014),
    (0.32, 0.31, 0.246, 0.198, 0.014, 13, 0.022),
    (0.235, 0.262, 0.254, 0.208, 0.022, 10, 0.032),
]
N_CAPE = 13
HEM_DROP = 0.01


def cape_ring(k, middle, edge, rx, ry, cy, side, fold):
    ring = []
    for i in range(N_CAPE):
        a = math.radians(side + (180 - 2 * side) * i / (N_CAPE - 1))
        ridge = i % 2
        r = 1 + (fold / ry if ridge else -0.35 * fold / ry)
        z = edge + (middle - edge) * math.sin(a) ** 2
        if k == len(CAPE) - 1:
            z -= HEM_DROP if ridge else -0.4 * HEM_DROP
        ring.append(V(r * rx * math.cos(a), cy + r * ry * math.sin(a), z))
    return ring


def cape():
    rings = [cape_ring(k, *level) for k, level in enumerate(CAPE)]
    verts, faces, _ = loft(rings, closed=False)
    part('cape', verts, faces, M['cloak'], inside=lambda c: V(0, 0, c.z))


LEAF_AT = V(0, -0.132, 0.556)


def clasp():
    up, across, out = V(0, 0, 1), V(1, 0, 0), V(0, -1, 0)
    rim = [LEAF_AT + x * across + z * up for x, z in elven.LEAF_SHAPE]
    rib = [LEAF_AT + z * up + elven.LEAF_RIB * out for z in (0.016, -0.008)]
    faces = [(0, 1, 6), (1, 2, 7, 6), (2, 3, 7), (3, 4, 7), (4, 5, 6, 7), (5, 0, 6)]
    part('leaf', rim + rib, faces, M['leaf'], outward=out)
    setting = [LEAF_AT - 0.003 * out + elven.SETTING * (x * across + z * up) for x, z in elven.LEAF_SHAPE]
    part('leaf-setting', setting + [LEAF_AT + 0.004 * out], [(i, (i + 1) % 6, 6) for i in range(6)], M['trim'],
         outward=out)
    stem = LEAF_AT + elven.LEAF_SHAPE[3][1] * up
    cone('leaf-stem', stem + 0.002 * out, stem - 0.014 * up + 0.004 * out, 0.004, M['trim'], n=3, back=None)


def cloak():
    make_materials()
    with bone('spine'):
        mantle()
        cape()
        clasp()


def main():
    rig = sam.build(cloak=cloak)
    finish('sam-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
