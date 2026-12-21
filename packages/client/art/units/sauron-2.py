import importlib
import math
import os
import sys

from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import LARGE_GEAR_BUDGET, V, bone, finish, part, wind

sauron = importlib.import_module('sauron')
M = sauron.M


HAUTE_AXIS = V(0, 0.02, 0)
HAUTE_ARC = (-44, 50)
HAUTE_STEPS = 10
HAUTE_FOOT = 1.45
HAUTE_TOP = (1.82, 1.71)
HAUTE_LAME = 0.13
HAUTE_SECTION = [(0.25, None, 0.0), (0.25, 0.0, 0.0), (0.287, 0.014, 0.0), (0.28, -0.032, 0.0),
                 (0.277, -1.0, -0.004), (0.288, -1.0, -0.012), (0.284, None, 0.0)]
HAUTE_BANDS = [0, 1, 1, 0, 0, 0]
HAUTE_RIVETS = (2, 5, 8)


def section_point(out, top, r, dz, drop):
    if dz is None:
        z = HAUTE_FOOT
    elif dz == -1.0:
        z = top - HAUTE_LAME + drop
    else:
        z = top + dz
    return HAUTE_AXIS + r * out + V(0, 0, z)


def haute_pieces():
    n = len(HAUTE_SECTION)
    for side, s in (('right', -1), ('left', 1)):
        verts, sections, tops = [], [], []
        for k in range(HAUTE_STEPS + 1):
            t = k / HAUTE_STEPS
            a = math.radians(HAUTE_ARC[0] + (HAUTE_ARC[1] - HAUTE_ARC[0]) * t)
            out = V(s * math.cos(a), math.sin(a), 0)
            top = HAUTE_TOP[0] + (HAUTE_TOP[1] - HAUTE_TOP[0]) * abs(2 * t - 1) ** 1.5
            sections.append(out)
            tops.append(top)
            verts += [section_point(out, top, *point) for point in HAUTE_SECTION]
        faces, face_mats = [], []
        for k in range(HAUTE_STEPS):
            middle = HAUTE_AXIS + 0.268 * (sections[k] + sections[k + 1]).normalized()
            for j in range(n - 1):
                quad = (k * n + j, (k + 1) * n + j, (k + 1) * n + j + 1, k * n + j + 1)
                centre = sum((verts[i] for i in quad), Vector()) / 4
                faces += wind(verts, [quad], inside=V(middle.x, middle.y, centre.z - 0.02))
                face_mats.append(HAUTE_BANDS[j])
        for k, ahead in ((0, -1), (HAUTE_STEPS, 1)):
            tangent = V(0, 0, 1).cross(sections[k]) * s * ahead
            faces += wind(verts, [tuple(range(k * n, k * n + n))], outward=tangent)
            face_mats.append(0)
        with bone('spine'):
            part(f'haute-{side}', verts, faces, [M['iron'], M['trim']], face_mats)
            for k in HAUTE_RIVETS:
                out = sections[k]
                at = HAUTE_AXIS + 0.287 * out + V(0, 0, tops[k] - HAUTE_LAME - 0.045)
                sauron.rivet(f'haute-rivet-{side}-{k}', at, out, 0.012)


def main():
    rig = sauron.build(haute=haute_pieces)
    finish('sauron-2', budget=LARGE_GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
