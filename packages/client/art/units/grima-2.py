import importlib
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import GEAR_BUDGET, V, bone, box, finish

grima = importlib.import_module('grima')
M = grima.M

ENDS = V(-0.135, -0.165, 1.085), V(0.135, -0.165, 1.085)
LOW = V(0, -0.205, 0.96)
LINKS = 9
LINK = (0.02, 0.012, 0.016)


def along(t):
    a, b = ENDS
    x = a.x + (b.x - a.x) * t
    sag = math.sin(math.pi * t)
    return V(x, a.y + (LOW.y - a.y) * sag, a.z + (LOW.z - a.z) * sag)


def chain():
    with bone('spine'):
        for k in range(LINKS):
            t = (k + 0.5) / LINKS
            p = along(t)
            way = (along(min(t + 0.02, 1.0)) - along(max(t - 0.02, 0.0))).normalized()
            out = V(0, -1, 0)
            box(f'chain-{k}', p, [way, out, way.cross(out)], LINK, M['trim'])
        pendant = LOW + V(0, -0.004, -0.045)
        box('pendant', pendant, [V(0, 0, 1), V(0, -1, 0), V(1, 0, 0)], (0.035, 0.012, 0.03), M['trim'], 0.6)


def main():
    rig = grima.build(chain=chain)
    finish('grima-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
