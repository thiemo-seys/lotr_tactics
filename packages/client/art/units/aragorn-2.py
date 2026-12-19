import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import GEAR_BUDGET, bone, finish, tube

aragorn = importlib.import_module('aragorn')
M = aragorn.M


UPPER_LAME = [(0.0, 0.1), (0.12, 0.152), (0.36, 0.142)]
LOWER_LAME = [(0.3, 0.13), (0.52, 0.124), (0.6, 0.124)]


def spaulders():
    for side, shoulder, elbow in (('right', aragorn.R_SHOULDER, aragorn.R_ELBOW),
                                  ('left', aragorn.L_SHOULDER, aragorn.L_ELBOW)):
        with bone(f'upper_arm_{side[0]}'):
            tube(f'spaulder-{side}', shoulder, elbow, UPPER_LAME, M['steel'], n=8, phase=22.5)
            tube(f'lame-{side}', shoulder, elbow, LOWER_LAME, [M['steel'], M['trim']], [0, 1], n=8, phase=22.5)


def main():
    rig = aragorn.build(spaulders=spaulders)
    finish('aragorn-2', budget=2 * GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
