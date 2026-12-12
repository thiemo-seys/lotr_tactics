import importlib
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import GEAR_BUDGET, V, bone, ellipse, finish, loft, material, part

sam = importlib.import_module('sam')
M = sam.M

CLOAK = 0x6B7A64
LEAF = 0x3F8A4A


def cowl():
    neck_z = [0.61, 0.622, 0.63, 0.622, 0.61, 0.595, 0.582, 0.595]
    neck = ellipse(0, 0.01, 0, 0.094, 0.088, 8, 0, neck_z)
    dome = ellipse(0, 0.008, 0, 0.18, 0.152, 8, 0, [z - 0.036 for z in neck_z])
    shoulder_z = [0.52, 0.54, 0.55, 0.54, 0.52, 0.505, 0.498, 0.505]
    shoulder = ellipse(0, 0.004, 0, 0.238, 0.19, 8, 0, shoulder_z)
    hem = ellipse(0, 0.0, 0, 0.228, 0.196, 8, 0, [z - 0.045 for z in shoulder_z])
    verts, faces, _ = loft([hem, shoulder, dome, neck])
    part('cowl', verts, faces, M['cloak'], inside=V(0, 0.01, 0.45))

    y = -0.104
    verts = [V(0, y + 0.004, 0.608), V(0.03, y, 0.574), V(0, y + 0.002, 0.516), V(-0.03, y, 0.574),
             V(0, y - 0.012, 0.57)]
    part('brooch', verts, [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], M['leaf'], inside=V(0, 0, 0.56))
    y += 0.006
    verts = [V(0, y, 0.62), V(0.016, y, 0.602), V(0, y, 0.59), V(-0.016, y, 0.602)]
    part('brooch-stem', verts, [(0, 1, 2, 3)], M['trim'], outward=V(0, -1, 0))


CAPE = [
    (0.53, 0.51, 0.205, 0.158, 0.012, -8, 0.0),
    (0.4, 0.41, 0.224, 0.17, 0.012, 4, 0.014),
    (0.222, 0.255, 0.244, 0.184, 0.024, 10, 0.026),
]
CAPE_POINTS = 7


def cape():
    rings = []
    for middle, edge, rx, ry, cy, spread, fold in CAPE:
        ring = []
        for i in range(CAPE_POINTS):
            a = math.radians(spread + (180 - 2 * spread) * i / (CAPE_POINTS - 1))
            k = 1 + (fold / ry if i % 2 else 0)
            z = edge + (middle - edge) * math.sin(a) ** 2
            ring.append(V(k * rx * math.cos(a), cy + k * ry * math.sin(a), z))
        rings.append(ring)
    verts, faces, _ = loft(rings, closed=False)
    part('cape', verts, faces, M['cloak'], inside=lambda c: V(0, 0, c.z))


def cloak():
    M['cloak'] = material('cloak', CLOAK, roughness=0.9)
    M['leaf'] = material('leaf', LEAF, roughness=0.6)
    with bone('spine'):
        cowl()
        cape()


def main():
    rig = sam.build(cloak=cloak)
    finish('sam-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
