import importlib
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import GEAR_BUDGET, V, bone, box, cone, finish, loft, material, part, tube

alatar = importlib.import_module('alatar')
gandalf = alatar.gandalf
M = alatar.M

STRAP = 0x4A3A2E
PARCHMENT = 0xE2D6B8

CASE_FOOT, CASE_TOP, CASE_R = V(0.15, 0.19, 0.74), V(-0.17, 0.2, 1.24), 0.05
CAP_LEN = 0.04
CASE_BANDS = [0.3, 0.7]

STRAP_FRONT = [(-0.118, 1.11), (-0.06, 1.04), (0.02, 0.965), (0.1, 0.9), (0.15, 0.86)]
STRAP_BACK = [V(-0.16, 0.145, 1.13), V(-0.162, 0.07, 1.15)]
STRAP_TAIL = [(-24, 0.855), (6, 0.845), (32, 0.83), (56, 0.8)]
STRAP_HALF = 0.021
STRAP_LIFT = 0.008
BUCKLE_AT = 3


def strap_band(points, out):
    left, right = [], []
    for i, p in enumerate(points):
        a, b = points[max(i - 1, 0)], points[min(i + 1, len(points) - 1)]
        side = (b - a).cross(out).normalized()
        left.append(p + STRAP_HALF * side)
        right.append(p - STRAP_HALF * side)
    return [[a, b] for a, b in zip(left, right)]


def strap(name, points, out):
    verts, faces, _ = loft(strap_band(points, out), closed=False)
    part(name, verts, faces, M['strap'], outward=out)


def scroll_case():
    M['strap'] = material('strap', STRAP, roughness=0.85)
    M['parchment'] = material('parchment', PARCHMENT, roughness=0.9)
    with bone('spine'):
        surface = gandalf.front_triangles(alatar.torso_rings())
        front = [gandalf.on_front(surface, x, z, STRAP_LIFT) for x, z in STRAP_FRONT]
        strap('strap', STRAP_BACK + front, V(0, -1, 0.3))
        strap('strap-tail', [front[-1]] + [round_waist(a, z) for a, z in STRAP_TAIL], V(0.6, 0.2, 0.1))
        p, q = front[BUCKLE_AT], front[BUCKLE_AT + 1]
        along = (q - p).normalized()
        out = V(0, -1, 0.2).normalized()
        box('strap-buckle', p.lerp(q, 0.5) + 0.004 * out, [along, along.cross(out), out], (0.016, 0.026, 0.005),
            M['trim'], 0.8)
        case()


def round_waist(degrees, z):
    _, rx, ry, cy = alatar.SASH_RINGS[-1]
    a = math.radians(degrees)
    return V((rx + STRAP_LIFT) * math.cos(a), cy + (ry + STRAP_LIFT) * math.sin(a), z)


def case():
    axis = (CASE_TOP - CASE_FOOT).normalized()
    body = [(0, CASE_R), (1, CASE_R)]
    tube('case', CASE_FOOT + CAP_LEN * axis, CASE_TOP - CAP_LEN * axis, body, M['strap'], n=6)
    for k, t in enumerate(CASE_BANDS):
        at = CASE_FOOT.lerp(CASE_TOP, t)
        tube(f'case-band-{k}', at - 0.012 * axis, at + 0.012 * axis, [(0, CASE_R + 0.004), (1, CASE_R + 0.004)],
             M['trim'], n=6)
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
