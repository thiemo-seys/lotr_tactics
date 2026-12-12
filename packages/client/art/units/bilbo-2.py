import importlib
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import (
    GEAR_BUDGET,
    box,
    cone,
    finish,
    loft,
    nearest_on_line,
    part,
    tube,
)

bilbo = importlib.import_module('bilbo')
M = bilbo.M


STING_LENGTH = 0.30
STING_STATIONS = [(0.0, 0.026, 0.009), (0.55, 0.022, 0.008), (0.86, 0.013, 0.006)]


def sting(fist):
    along = bilbo.KNIFE
    level = bilbo.V(along.y, -along.x, 0).normalized()
    upright = level.cross(along).normalized()
    if upright.z < 0:
        upright = -upright
    roll = math.radians(bilbo.KNIFE_ROLL)
    width = math.cos(roll) * upright + math.sin(roll) * level
    flat = along.cross(width).normalized()

    guard = fist + 0.055 * along
    rings = []
    for t, w, th in STING_STATIONS:
        c = guard + t * STING_LENGTH * along
        rings.append([c + w * width, c + th * flat, c - w * width, c - th * flat])
    verts, faces, _ = loft(rings)
    tip, last = len(verts), (len(rings) - 1) * 4
    point = guard + STING_LENGTH * along
    verts.append(point)
    faces += [(last + i, last + (i + 1) % 4, tip) for i in range(4)]
    part('blade', verts, faces, M['steel'], inside=nearest_on_line(guard, guard + along))

    box('guard', guard, [along, width, flat], (0.011, 0.058, 0.016), M['trim'], 0.8)
    end = fist - 0.06 * along
    tube('grip', end, guard, [(0, 0.015), (1, 0.015)], M['leather'], n=4, phase=45)
    cone('pommel', end, end - 0.032 * along, 0.024, M['trim'], n=4, phase=45, back=end + 0.012 * along)

    u, v = bilbo.SEAX['point']
    seax_guard = fist + 0.056 * along
    return seax_guard + u * along + v * width + 0 * bilbo.SEAX_THICK * flat, -width


def main():
    rig = bilbo.build(blade=sting)
    finish('bilbo-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
