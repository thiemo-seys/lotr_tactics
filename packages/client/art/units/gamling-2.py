import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import MOUNTED_GEAR_BUDGET, V, bent_tube, bone, cone, finish, material, part, tube

gamling = importlib.import_module('gamling')
M = gamling.M

SCABBARD_LEATHER = 0xA08360
GRIP_LEATHER = 0x3B2A1E


SWORD_GUARD = V(0.255, 0.075, 0.905)
SWORD_DOWN = V(0.19, 0.12, -0.56).normalized()
SCABBARD = [(0.012, (0.029, 0.016)), (0.3, (0.026, 0.015)), (0.56, (0.023, 0.013)), (0.6, (0.022, 0.013))]
SCABBARD_TIP = 0.645
LOCKET, CHAPE = (0.006, 0.085, 0.034), (0.5, 0.6, 0.028)
GUARD = [(-0.098, 0.022, 0.007), (-0.07, 0.004, 0.01), (0.0, 0.0, 0.013), (0.07, 0.004, 0.01), (0.098, 0.022, 0.007)]
GRIP, POMMEL = 0.115, 0.135
HANGER, HANGER_AT = V(0.172, 0.08, 0.928), 0.045


def sword_frame():
    down = SWORD_DOWN
    across = V(1, 0, 0) - V(1, 0, 0).dot(down) * down
    across.normalize()
    return down, across, down.cross(across)


def sword():
    M['scabbard'] = material('scabbard', SCABBARD_LEATHER, roughness=0.8)
    M['grip'] = material('grip', GRIP_LEATHER, roughness=0.9)
    down, across, deep = sword_frame()
    guard = SWORD_GUARD
    with bone('hips'):
        points = [guard + t * down for t, _ in SCABBARD]
        bent_tube('scabbard', points, [r for _, r in SCABBARD], M['scabbard'], n=6, side=across,
                  end=guard + SCABBARD_TIP * down)
        for name, (start, end, wide) in (('locket', LOCKET), ('chape', CHAPE)):
            tube(name, guard + start * down, guard + end * down, [(0, wide), (1, wide * 0.9)], M['trim'], n=6,
                 squash=0.58)
        hilt(guard, down, across, deep)
        hanger(guard, down, across)


def hilt(guard, down, across, deep):
    points = [guard + x * across + drop * down for x, drop, _ in GUARD]
    radii = [(r, r * 0.8) for _, _, r in GUARD]
    ends = [points[0] + 0.012 * (points[0] - points[1]).normalized(),
            points[-1] + 0.012 * (points[-1] - points[-2]).normalized()]
    bent_tube('cross-guard', points, radii, M['trim'], n=4, phase=45, side=deep, start=ends[0], end=ends[1])
    tube('grip', guard - 0.008 * down, guard - GRIP * down, [(0, 0.016), (0.5, 0.018), (1, 0.015)], M['grip'], n=6)
    pommel = guard - POMMEL * down
    cone('pommel', pommel - 0.018 * down, pommel + 0.03 * down, 0.03, M['trim'], n=6, back=pommel - 0.05 * down)


def hanger(guard, down, across):
    end = guard + HANGER_AT * down - 0.024 * across
    way = (end - HANGER).normalized()
    side = 0.011 * way.cross(V(0, 0, 1)).normalized()
    verts = [HANGER - side, HANGER + side, end + side, end - side]
    part('hanger', verts, [(0, 1, 2, 3)], M['strap'], outward=V(0.5, 0, 1))


def main():
    rig = gamling.build(sword=sword)
    finish('gamling-2', budget=MOUNTED_GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
