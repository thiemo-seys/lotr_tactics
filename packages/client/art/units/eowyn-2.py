import importlib
import math
import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import GEAR_BUDGET, V, finish, loft, material, part

eowyn = importlib.import_module('eowyn')
M = eowyn.M

CORSLET = 0xA7B0B9


SKIRT = [
    (0.64, 0.15, 0.12, 0.0, 0.0),
    (0.5, 0.208, 0.178, 0.004, 0.01),
    (0.355, 0.244, 0.214, 0.01, 0.015),
    (0.348, 0.262, 0.232, 0.012, 0.016),
    (0.3, 0.268, 0.238, 0.012, 0.016),
]
SKIRT_BANDS = [0, 0, 1, 1]


def corslet():
    M['corslet'] = material('corslet', CORSLET, roughness=0.55, metallic=0.1)
    M['mail'] = M['corslet']
    for side in ('left', 'right'):
        bpy.data.objects[f'thigh-{side}'].data.materials[0] = M['corslet']
    rings = []
    for z, rx, ry, cy, fold in SKIRT:
        ring = []
        for i in range(12):
            a = math.tau * i / 12
            k = fold if i % 2 else 0.0
            ring.append(V((rx + k) * math.cos(a), cy + (ry + k) * math.sin(a), z))
        rings.append(ring)
    verts, faces, bands = loft(rings)
    face_mats = [SKIRT_BANDS[b] for b in bands]
    part('corslet-skirt', verts, faces, [M['corslet'], M['trim']], face_mats, inside=lambda c: V(0, 0.005, c.z))


def main():
    rig = eowyn.build(corslet=corslet)
    finish('eowyn-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
