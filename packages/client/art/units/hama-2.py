import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import GEAR_BUDGET, bone, finish, tube

hama = importlib.import_module('hama')
M = hama.M


SPAULDER = [(0.0, 0.1), (0.13, 0.17), (0.4, 0.158), (0.47, 0.145)]
SPAULDER_BANDS = [0, 0, 1]


def spaulders():
    for side, shoulder, elbow in (('right', hama.R_SHOULDER, hama.R_ELBOW), ('left', hama.L_SHOULDER, hama.L_ELBOW)):
        with bone(f'upper_arm_{side[0]}'):
            tube(f'spaulder-{side}', shoulder, elbow, SPAULDER, [M['steel'], M['trim']], SPAULDER_BANDS, n=8,
                 phase=22.5)


def main():
    rig = hama.build(spaulders=spaulders)
    finish('hama-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
