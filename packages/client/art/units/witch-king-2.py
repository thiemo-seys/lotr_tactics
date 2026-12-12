import importlib
import math
import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import MOUNTED_GEAR_BUDGET, V, bone, finish, loft, nearest_on_line, part, wind
from mounts import Surface

witch_king = importlib.import_module('witch-king')
M = witch_king.M
R_SHOULDER, L_SHOULDER = witch_king.R_SHOULDER, witch_king.L_SHOULDER


PAULDRON_LINES = {
    'right': (R_SHOULDER, V(-0.37, 0.06, 1.10)),
    'left': (L_SHOULDER, V(0.35, 0.0, 1.04)),
}
ARCH = 7
ARCH_SPAN = 105
ARCH_UP = 0.35
COP = [(0.1, 0.07), (0.3, 0.15), (0.55, 0.149)]
LAMES = [
    ([(0.48, 0.14), (0.7, 0.137)], [0]),
    ([(0.64, 0.13), (0.8, 0.127), (0.88, 0.126)], [0, 1]),
]
PAULDRON_CLEAR = 0.014


def arches(start, end, stations, up):
    axis = (end - start).normalized()
    top = (up - up.dot(axis) * axis).normalized()
    side = axis.cross(top)
    spread = [math.radians(-ARCH_SPAN + 2 * ARCH_SPAN * k / (ARCH - 1)) for k in range(ARCH)]
    return [[start.lerp(end, t) + r * (math.cos(a) * top + math.sin(a) * side) for a in spread]
            for t, r in stations]


def pauldrons():
    surface = Surface(*(bpy.data.objects[n] for n in ('mantle', 'sleeve-right', 'sleeve-left')))
    for side, (start, end) in PAULDRON_LINES.items():
        up = V(math.copysign(ARCH_UP, end.x), 0, 1).normalized()
        line = nearest_on_line(start, end)

        def clear(p, line=line):
            inside = line(p)
            try:
                hit = surface.onto(inside, p - inside, PAULDRON_CLEAR)
            except ValueError:
                return p
            return hit if (hit - inside).length > (p - inside).length else p

        parts = [(f'cop-{side}', COP, [0])] + [(f'lame-{side}-{k}', *lame) for k, lame in enumerate(LAMES)]
        for name, stations, band_mats in parts:
            rows = [[clear(p) for p in row] for row in arches(start, end, stations, up)]
            verts, faces, bands = loft(rows, closed=False)
            faces = wind(verts, faces, inside=line)
            mats = [band_mats[min(b, len(band_mats) - 1)] for b in bands]
            if name.endswith(f'-{len(LAMES) - 1}'):
                last = len(verts) - ARCH
                verts.append(start.lerp(end, stations[-1][0]))
                cap = [(last + k, last + k + 1, len(verts) - 1) for k in range(ARCH - 1)]
                faces += wind(verts, cap, outward=end - start)
                mats += [1] * (ARCH - 1)
            with bone(f'upper_arm_{side[0]}'):
                part(name, verts, faces, [M['steel'], M['trim']], mats)


def main():
    rig = witch_king.build(pauldrons=pauldrons)
    finish('witch-king-2', budget=MOUNTED_GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
