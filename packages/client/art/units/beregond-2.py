import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import GEAR_BUDGET, V, bone, cone, finish, loft, nearest_on_line, part, tube

beregond = importlib.import_module('beregond')
M = beregond.M

L_FIST = beregond.on_shield(0, 0.05, -0.066)


SPEAR = V(0.29, 0.35, 1.0).normalized()
SPEAR_BUTT, SPEAR_SOCKET, SPEAR_HEAD, SPEAR_WIDE, SPEAR_TIP = -0.4, 1.0, 1.045, 1.1, 1.26


def spear():
    with bone('hand_l'):
        spear_parts()


def spear_parts():
    d, f = SPEAR, L_FIST
    across = d.cross(V(0, 1, 0)).normalized()
    thick = across.cross(d).normalized()
    butt, top = f + SPEAR_BUTT * d, f + SPEAR_SOCKET * d
    tube('shaft', butt, top + 0.01 * d, [(0, 0.017), (0.5, 0.02), (1, 0.019)], M['wood'])
    cone('butt', butt, butt - 0.045 * d, 0.019, M['steel'], back=None)
    tube('socket', top - 0.02 * d, f + SPEAR_HEAD * d + 0.012 * d, [(0, 0.025), (1, 0.017)], M['trim'])
    rings = []
    for t, w, k in ((SPEAR_HEAD, 0.016, 0.011), (SPEAR_WIDE, 0.046, 0.013)):
        c = f + t * d
        rings.append([c + w * across, c + k * thick, c - w * across, c - k * thick])
    verts, faces, _ = loft(rings)
    verts.append(f + SPEAR_TIP * d)
    faces += [(4 + i, 4 + (i + 1) % 4, 8) for i in range(4)]
    part('spear-head', verts, faces, M['steel'], inside=nearest_on_line(f, f + d))


def main():
    rig = beregond.build(spear=spear)
    finish('beregond-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
