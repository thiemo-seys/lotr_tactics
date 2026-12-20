import importlib
import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import GEAR_BUDGET, finish, material

eowyn = importlib.import_module('eowyn')
M = eowyn.M

CORSLET = 0xA7B0B9

SKIRT = [
    (0.64, 0.15, 0.12, 0.0, 2, 0.0),
    (0.5, 0.206, 0.176, 0.004, 3, 0.008),
    (0.372, 0.24, 0.212, 0.01, 5, 0.013),
    (0.358, 0.258, 0.23, 0.012, 5, 0.015),
    (0.3, 0.266, 0.238, 0.012, 6, 0.016),
]
SKIRT_HEM = (0.012, 0.0)
SKIRT_BANDS = [0, 0, 1, 1]


def corslet():
    M['corslet'] = material('corslet', CORSLET, roughness=0.55, metallic=0.1)
    M['mail'] = M['corslet']
    for side in ('left', 'right'):
        bpy.data.objects[f'thigh-{side}'].data.materials[0] = M['corslet']
    eowyn.skirt('corslet-skirt', SKIRT, SKIRT_HEM, [M['corslet'], M['trim']], SKIRT_BANDS)


def main():
    rig = eowyn.build(corslet=corslet)
    finish('eowyn-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
