import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import GEAR_BUDGET, V, bone, cone, finish, loft, material, on_surface, part, tube

alatar = importlib.import_module('alatar')
M = alatar.M

STRAP = 0x4A3A2E
PARCHMENT = 0xE2D6B8

CASE_FOOT, CASE_TOP, CASE_R = V(0.15, 0.19, 0.74), V(-0.17, 0.2, 1.24), 0.05
CAP_LEN = 0.04

STRAP_FRONT = [(-0.115, 1.11), (-0.04, 1.02), (0.06, 0.93), (0.15, 0.85)]
STRAP_BACK = [V(-0.15, 0.06, 1.145), V(-0.14, 0.16, 1.1)]
STRAP_HALF = 0.022


def strap_band(points, out):
    left, right = [], []
    for i, p in enumerate(points):
        a, b = points[max(i - 1, 0)], points[min(i + 1, len(points) - 1)]
        side = (b - a).cross(out).normalized()
        left.append(p + STRAP_HALF * side)
        right.append(p - STRAP_HALF * side)
    return [[a, b] for a, b in zip(left, right)]


def scroll_case():
    M['strap'] = material('strap', STRAP, roughness=0.85)
    M['parchment'] = material('parchment', PARCHMENT, roughness=0.9)
    with bone('spine'):
        surface = alatar.front_triangles(alatar.torso_rings())
        front = [V(x, on_surface(surface, x, z) - 0.008, z) for x, z in STRAP_FRONT]
        rings = strap_band(STRAP_BACK[::-1] + front, V(0, -1, 0.3))
        verts, faces, _ = loft(rings, closed=False)
        part('strap', verts, faces, M['strap'], outward=V(0, -1, 0.4))

        axis = (CASE_TOP - CASE_FOOT).normalized()
        tube('case', CASE_FOOT + CAP_LEN * axis, CASE_TOP - CAP_LEN * axis,
             [(0, CASE_R), (1, CASE_R)], M['strap'], n=6)
        tube('case-foot', CASE_FOOT, CASE_FOOT + 1.2 * CAP_LEN * axis, [(0, CASE_R + 0.006), (1, CASE_R + 0.006)],
             M['trim'], n=6)
        cone('case-end', CASE_FOOT, CASE_FOOT - 0.02 * axis, CASE_R + 0.006, M['trim'], n=6, back=None)
        tube('case-mouth', CASE_TOP - 1.2 * CAP_LEN * axis, CASE_TOP, [(0, CASE_R + 0.006), (1, CASE_R + 0.008)],
             M['trim'], n=6)
        tube('scroll', CASE_TOP - 0.03 * axis, CASE_TOP + 0.06 * axis, [(0, 0.032), (1, 0.032)], M['parchment'], n=5)
        cone('scroll-end', CASE_TOP + 0.06 * axis, CASE_TOP + 0.075 * axis, 0.032, M['parchment'], n=5, back=None)


def main():
    rig = alatar.build(gear=scroll_case)
    finish('alatar-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
