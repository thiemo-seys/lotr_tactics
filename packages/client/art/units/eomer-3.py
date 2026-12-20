import importlib
import math
import os
import sys

from mathutils import Vector
from mathutils.geometry import tessellate_polygon

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import MOUNTED_BOOK_BUDGET, V, ellipse, finish, loft, material, part, unbound

eomer = importlib.import_module('eomer')
M = eomer.M

BANNER = 0x40593A

N_CROWN = 12
CROWN_Z, CROWN_R, CROWN_HIGH = 1.436, 0.133, 0.036
TINES = [0.105, 0.07] * 4
TINE_HALF = 0.03


def crown():
    centre = eomer.HEAD_Y
    rings = [ellipse(0, centre, z, r, r, N_CROWN, 0) for z, r in ((CROWN_Z, CROWN_R),
                                                                     (CROWN_Z + CROWN_HIGH, CROWN_R - 0.003))]
    verts, faces, _ = loft(rings)
    part('circlet', verts, faces, M['trim'], inside=V(0, centre, CROWN_Z))
    top = CROWN_Z + CROWN_HIGH
    for k, rise in enumerate(TINES):
        a = math.radians(-90 + 360 * k / len(TINES))
        out = V(math.cos(a), math.sin(a), 0)
        side = V(-out.y, out.x, 0)
        base = V(0, centre, top) + (CROWN_R - 0.003) * out
        tip = V(0, centre, top + rise) + (CROWN_R - 0.014) * out
        part(f'tine-{k}', [base - TINE_HALF * side, base + TINE_HALF * side, tip], [(0, 1, 2)], M['trim'],
             outward=out)


SHAFT_UP = 0.9
HORSE = [
    (0.04, 0.63), (0.07, 0.57), (0.16, 0.62), (0.25, 0.56), (0.33, 0.44),
    (0.25, 0.41), (0.20, 0.30), (0.14, 0.25), (0.18, 0.22), (0.25, 0.29), (0.31, 0.35),
    (0.39, 0.34), (0.42, 0.10), (0.47, 0.10), (0.46, 0.33),
    (0.63, 0.34), (0.75, 0.19), (0.85, 0.10), (0.89, 0.13), (0.80, 0.24), (0.80, 0.40),
    (0.86, 0.42), (0.95, 0.26), (0.94, 0.47),
    (0.81, 0.58), (0.55, 0.56), (0.43, 0.61),
    (0.29, 0.80), (0.23, 0.86), (0.22, 0.95), (0.18, 0.86), (0.11, 0.78),
]
BANNER_WIDE, BANNER_HIGH = 0.5, 0.42
BANNER_OUT = V(-0.86, 0.5, 0).normalized()
BANNER_FROM = 0.42
BANNER_COLUMNS = (0.0, 0.2, 0.4, 0.6, 0.8, 1.0)
BANNER_ROWS = (0.0, 0.5, 1.0)
WAVE = 0.03
FLY_DROP = 0.03
DEVICE_LIFT = 0.006


def royal_banner():
    point, u = eomer.spear_parts(up=SHAFT_UP)
    along = eomer.SPEAR
    hoist = eomer.LEANING @ eomer.R_FIST + BANNER_FROM * along
    normal = along.cross(BANNER_OUT).normalized()

    def place(s, t, lift=0.0):
        ripple = WAVE * math.sin(math.pi * 1.6 * s)
        sag = -FLY_DROP * s * (1 - t)
        return hoist + s * BANNER_WIDE * BANNER_OUT + (t * BANNER_HIGH + sag) * along + (ripple + lift) * normal

    columns = [[place(s, t) for t in BANNER_ROWS] for s in BANNER_COLUMNS]
    verts, faces, _ = loft(columns, closed=False)
    M['banner'] = material('banner', BANNER, roughness=0.9)
    part('banner', verts, faces, M['banner'], outward=normal)

    outline = [Vector((s, t)) for s, t in HORSE]
    triangles = [tuple(t) for t in tessellate_polygon([outline])]
    for side, lift in (('front', -DEVICE_LIFT), ('back', DEVICE_LIFT)):
        verts = [place(s, t, lift) for s, t in HORSE]
        part(f'white-horse-{side}', verts, triangles, M['plume'], outward=normal * math.copysign(1, lift))
    return point, u


def main():
    eomer.build(crown=crown, banner=royal_banner, rigged=False)
    unbound()
    finish('eomer-3', budget=MOUNTED_BOOK_BUDGET)


if __name__ == '__main__':
    main()
