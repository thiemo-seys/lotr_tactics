import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import GEAR_BUDGET, V, bone, cone, finish, loft, nearest_on_line, part, tube

beregond = importlib.import_module('beregond')
M = beregond.M

L_FIST = beregond.on_shield(0, 0.05, -0.066)

SPEAR = V(0.31, 0.37, 1.0).normalized()
SPEAR_BUTT, SPEAR_SOCKET, SPEAR_HEAD, SPEAR_TIP = -0.4, 1.0, 1.045, 1.26
SHAFT = [(0, 0.017), (0.5, 0.02), (1, 0.018)]
FERRULE = (0.05, 0.019)
SOCKET = [(0.0, 0.024), (0.6, 0.02), (1.0, 0.017)]
COLLAR = 0.03
BLADE = [(SPEAR_HEAD, 0.014, 0.011, 0.009), (1.1, 0.046, 0.013, 0.004), (1.2, 0.024, 0.009, 0.003)]


def spear(direction=SPEAR, butt=SPEAR_BUTT):
    with bone('hand_l'):
        return spear_parts(direction, butt)


def spear_parts(direction=SPEAR, butt=SPEAR_BUTT):
    d, f = direction, L_FIST
    across = d.cross(V(0, 1, 0)).normalized()
    thick = across.cross(d).normalized()
    foot, top = f + butt * d, f + SPEAR_SOCKET * d
    tube('shaft', foot + FERRULE[0] * d, top + 0.01 * d, SHAFT, M['wood'])
    tube('ferrule', foot, foot + FERRULE[0] * d, [(0, FERRULE[1]), (1, FERRULE[1])], M['steel'])
    cone('butt', foot, foot - 0.04 * d, FERRULE[1], M['steel'], back=None)
    socket = top - 0.02 * d
    tube('socket', socket, f + SPEAR_HEAD * d + 0.012 * d, SOCKET, M['trim'])
    tube('collar', socket - 0.012 * d, socket + 0.012 * d, [(0, COLLAR * 0.8), (0.5, COLLAR), (1, COLLAR * 0.8)],
         M['trim'], phase=30)
    rings = []
    for t, w, k, e in BLADE:
        c = f + t * d
        rings.append([c + w * across, c + e * across + k * thick, c - e * across + k * thick, c - w * across,
                      c - e * across - k * thick, c + e * across - k * thick])
    verts, faces, _ = loft(rings)
    tip = f + SPEAR_TIP * d
    verts.append(tip)
    last = (len(rings) - 1) * 6
    faces += [(last + i, last + (i + 1) % 6, len(verts) - 1) for i in range(6)]
    part('spear-head', verts, faces, M['steel'], inside=nearest_on_line(f, f + d))
    return tip


def main():
    rig = beregond.build(spear=spear)
    finish('beregond-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
