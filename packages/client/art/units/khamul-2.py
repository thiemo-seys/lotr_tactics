import importlib
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import MOUNTED_GEAR_BUDGET, V, cone, finish, loft, material, part, tube

khamul = importlib.import_module('khamul')
M = khamul.M

SHAFT = 0x3A3533


LANCE = khamul.SWORD
POINT = 0.075 + khamul.BLADE_LENGTH
BUTT = -0.27
SOCKET = 0.05
HEAD = [(0.0, 0.024, 0.017), (0.06, 0.04, 0.014), (0.16, 0.022, 0.01)]
HEAD_LENGTH = 0.24
TOP = POINT - HEAD_LENGTH - SOCKET
SHAFT_RADII = (0.02, 0.022, 0.014)
SHOE = 0.07
PENNON_HEIGHT, PENNON_LENGTH, LOWER_TAIL = 0.13, 0.26, 0.9
PENNON_FLY = 60


def lance(grip):
    M['shaft'] = material('shaft', SHAFT, roughness=0.7)
    butt, socket = grip + BUTT * LANCE, grip + TOP * LANCE
    hand = (-BUTT + 0.08) / (TOP - BUTT)
    tube('lance-shaft', butt, socket, [(0, SHAFT_RADII[0]), (hand, SHAFT_RADII[1]), (1, SHAFT_RADII[2])],
         M['shaft'], n=5)
    neck = socket + SOCKET * LANCE
    tube('lance-socket', socket - 0.01 * LANCE, neck, [(0, 0.019), (1, 0.024)], M['trim'], n=6)
    cone('lance-shoe', butt + 0.01 * LANCE, butt - SHOE * LANCE, 0.021, M['trim'], n=5)

    width = LANCE.cross(V(0, 1, 0)).normalized()
    side = LANCE.cross(width).normalized()
    rings = []
    for t, w, th in HEAD:
        c = neck + t * LANCE
        rings.append([c + w * width, c + th * side, c - w * width, c - th * side])
    verts, faces, _ = loft(rings)
    tip, last = len(verts), (len(rings) - 1) * 4
    verts.append(neck + HEAD_LENGTH * LANCE)
    faces += [(last + i, last + (i + 1) % 4, tip) for i in range(4)]
    part('lance-head', verts, faces, M['blade'], inside=lambda c: neck + (c - neck).dot(LANCE) * LANCE)

    fly = V(math.sin(math.radians(PENNON_FLY)), math.cos(math.radians(PENNON_FLY)), 0)
    fly -= fly.dot(LANCE) * LANCE
    fly.normalize()
    top = socket - 0.015 * LANCE
    foot = top - PENNON_HEIGHT * LANCE
    upper = top + PENNON_LENGTH * fly - 0.025 * LANCE
    lower = foot + LOWER_TAIL * PENNON_LENGTH * fly - 0.03 * LANCE
    notch = top.lerp(foot, 0.5) + 0.6 * PENNON_LENGTH * fly - 0.02 * LANCE
    part('lance-pennon', [top, foot, upper, notch, lower], [(0, 3, 2), (0, 1, 3), (1, 4, 3)], M['team'],
         outward=LANCE.cross(fly).normalized())


def main():
    rig = khamul.build(lance=lance)
    finish('khamul-2', budget=MOUNTED_GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
