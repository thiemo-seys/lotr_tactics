import importlib
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import GEAR_BUDGET, V, bone, box, cone, finish, on_surface

grima = importlib.import_module('grima')
M = grima.M

END_X, END_Z, LOW_Z = 0.135, 1.085, 0.96
CLEAR = 0.032
LINKS = 11
LINK = (0.017, 0.011, 0.0045)
PENDANT_DROP, PENDANT_R = 0.05, 0.028


def along(t, surface):
    x = -END_X + 2 * END_X * t
    z = END_Z + (LOW_Z - END_Z) * math.sin(math.pi * t)
    return V(x, on_surface(surface, x, z) - CLEAR, z)


def chain():
    surface = grima.upper_front()
    with bone('spine'):
        for k in range(LINKS):
            t = (k + 0.5) / LINKS
            p = along(t, surface)
            way = (along(min(t + 0.02, 1.0), surface) - along(max(t - 0.02, 0.0), surface)).normalized()
            out = V(0, -1, 0)
            across = way.cross(out)
            axes = [way, out, across] if k % 2 else [way, across, out]
            box(f'chain-{k}', p, axes, LINK, M['trim'])
        low = along(0.5, surface)
        bail = low + V(0, 0, -0.018)
        box('bail', bail, [V(0, 0, 1), V(1, 0, 0), V(0, -1, 0)], (0.012, 0.006, 0.005), M['trim'])
        centre = low + V(0, -0.002, -PENDANT_DROP)
        cone('pendant', centre, centre + V(0, -0.012, 0), PENDANT_R, M['trim'], n=6, phase=90,
             back=centre + V(0, 0.006, 0))


def main():
    rig = grima.build(chain=chain)
    finish('grima-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
