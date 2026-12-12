import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import LARGE_GEAR_BUDGET, V, bone, cone, finish

olog = importlib.import_module('olog-hai')
M = olog.M

HUMP_SPIKES = [
    (V(0, 0.27, 1.8), V(0, 0.45, 0.9), 0.17, 0.05),
    (V(0, 0.33, 1.67), V(0, 0.6, 0.8), 0.2, 0.055),
    (V(0, 0.35, 1.52), V(0, 0.75, 0.66), 0.17, 0.05),
]
HORN = 0.2


def spikes():
    with bone('spine'):
        for k, (at, way, length, radius) in enumerate(HUMP_SPIKES):
            base = olog.hunched(at - 0.03 * way.normalized())
            tip = olog.hunched(at + length * way.normalized())
            cone(f'hump-spike-{k}', base, tip, radius, M['iron'], n=4, back=None)
    for side, s in (('right', -1), ('left', 1)):
        shoulder = olog.SHOULDERS[s]
        base = shoulder + V(s * 0.09, 0.02, 0.15)
        with bone(f'upper_arm_{"l" if s == 1 else "r"}'):
            cone(f'pauldron-horn-{side}', base, base + HORN * V(s * 0.45, 0.1, 0.89).normalized(), 0.045,
                 M['iron'], n=4, back=None)


def main():
    rig = olog.build(gear=spikes)
    finish('olog-hai-2', budget=LARGE_GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
