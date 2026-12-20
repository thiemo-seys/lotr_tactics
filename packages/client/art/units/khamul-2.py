import importlib
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import MOUNTED_GEAR_BUDGET, V, cone, finish, loft, material, part, tube

khamul = importlib.import_module('khamul')
ringwraith = khamul.ringwraith
M = khamul.M

SHAFT = 0x3A3533


LANCE = khamul.SWORD
POINT = khamul.GUARD + khamul.BLADE_LENGTH
BUTT = -0.27
SOCKET = 0.05
HEAD = [(0.0, 0.022, 0.01, 0.013), (0.25, 0.04, 0.014, 0.012), (0.67, 0.022, 0.009, 0.008)]
HEAD_LENGTH = 0.24
TOP = POINT - HEAD_LENGTH - SOCKET
SHAFT_RADII = (0.02, 0.022, 0.014)
SHOE = 0.07
BINDING = (0.01, 0.024)
PENNON_HEIGHT, PENNON_LENGTH, LOWER_TAIL = 0.13, 0.26, 0.9
PENNON_FLY = 60
PENNON_COLUMNS = (0.0, 0.3, 0.6)
PENNON_TAPER = 0.12
PENNON_NOTCH = 0.74
RIPPLE = 0.016


def lance(grip):
    M['shaft'] = material('shaft', SHAFT, roughness=0.7)
    butt, socket = grip + BUTT * LANCE, grip + TOP * LANCE
    hand = (-BUTT + 0.08) / (TOP - BUTT)
    tube('lance-shaft', butt, socket, [(0, SHAFT_RADII[0]), (hand, SHAFT_RADII[1]), (1, SHAFT_RADII[2])],
         M['shaft'], n=6, phase=30)
    neck = socket + SOCKET * LANCE
    tube('lance-socket', socket - 0.01 * LANCE, neck, [(0, 0.019), (1, 0.024)], M['trim'], n=6, phase=30)
    cone('lance-shoe', butt + 0.01 * LANCE, butt - SHOE * LANCE, 0.021, M['trim'], n=6, phase=30)
    width = LANCE.cross(V(0, 1, 0)).normalized()
    side = LANCE.cross(width).normalized()
    ringwraith.blade('lance-head', neck, LANCE, width, side, HEAD_LENGTH, HEAD, [M['blade'], M['fuller']])
    pennon(socket)


def pennon(socket):
    fly = V(math.sin(math.radians(PENNON_FLY)), math.cos(math.radians(PENNON_FLY)), 0)
    fly -= fly.dot(LANCE) * LANCE
    fly.normalize()
    normal = LANCE.cross(fly).normalized()
    top = socket - 0.015 * LANCE
    long, radius = BINDING
    tube('lance-binding', top - (PENNON_HEIGHT + long) * LANCE, top - (PENNON_HEIGHT - long) * LANCE,
         [(0, radius), (1, radius)], M['trim'], n=6, phase=30)

    def place(u, v):
        droop = PENNON_TAPER * u
        ripple = RIPPLE * math.sin(math.pi * 1.5 * u)
        return top + u * PENNON_LENGTH * fly - (droop + (1 - 2 * droop) * (1 - v)) * PENNON_HEIGHT * LANCE \
            + ripple * normal

    columns = [[place(u, v) for v in (0.0, 0.5, 1.0)] for u in PENNON_COLUMNS]
    verts, faces, _ = loft(columns, closed=False)
    last = (len(columns) - 1) * 3
    tips = [place(1.0, 1.0), place(PENNON_NOTCH, 0.5), place(LOWER_TAIL, 0.0)]
    verts += tips
    upper, notch, lower = last + 3, last + 4, last + 5
    faces += [(last + 2, upper, notch), (last + 2, notch, last + 1), (last + 1, notch, last), (last, notch, lower)]
    part('lance-pennon', verts, faces, M['team'], outward=normal)


def main():
    rig = khamul.build(lance=lance)
    finish('khamul-2', budget=MOUNTED_GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
