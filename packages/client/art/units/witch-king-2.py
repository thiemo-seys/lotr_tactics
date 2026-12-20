import importlib
import math
import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import MOUNTED_GEAR_BUDGET, V, bone, cone, finish, loft, nearest_on_line, part, wind
from mounts import Surface

witch_king = importlib.import_module('witch-king')
M = witch_king.M
R_SHOULDER, L_SHOULDER = witch_king.R_SHOULDER, witch_king.L_SHOULDER


PAULDRON_LINES = {
    'right': (R_SHOULDER, V(-0.37, 0.06, 1.10)),
    'left': (L_SHOULDER, V(0.35, 0.0, 1.04)),
}
ARCH = 9
ARCH_SPAN = 105
ARCH_UP = 0.35
CREST = 0.008
COP = [(0.1, 0.07), (0.3, 0.15), (0.55, 0.149)]
LAMES = [
    ([(0.48, 0.14), (0.7, 0.137)], [0]),
    ([(0.64, 0.13), (0.8, 0.127), (0.88, 0.126)], [0, 1]),
]
RIVETS = [(0.5, 0.149, (-62, 0, 62)), (0.66, 0.137, (-45, 45))]
RIVET = (0.011, 0.009)
PAULDRON_CLEAR = 0.014


def frame(start, end, up):
    axis = (end - start).normalized()
    top = (up - up.dot(axis) * axis).normalized()
    return axis, top, axis.cross(top)


def arch_point(start, end, t, r, angle, up, crest=0.0):
    _, top, side = frame(start, end, up)
    a = math.radians(angle)
    return start.lerp(end, t) + (r + crest) * (math.cos(a) * top + math.sin(a) * side)


def arches(start, end, stations, up):
    spread = [-ARCH_SPAN + 2 * ARCH_SPAN * k / (ARCH - 1) for k in range(ARCH)]
    return [[arch_point(start, end, t, r, a, up, CREST * (k == ARCH // 2)) for k, a in enumerate(spread)]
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
        with bone(f'upper_arm_{side[0]}'):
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
                part(name, verts, faces, [M['steel'], M['trim']], mats)
            rivets(side, start, end, up, clear)


def rivets(side, start, end, up, clear):
    radius, rise = RIVET
    for t, r, angles in RIVETS:
        for k, angle in enumerate(angles):
            base = clear(arch_point(start, end, t, r, angle, up))
            out = (base - nearest_on_line(start, end)(base)).normalized()
            cone(f'rivet-{side}-{t}-{k}', base - 0.002 * out, base + rise * out, radius, M['trim'], n=4, back=None)


def main():
    rig = witch_king.build(pauldrons=pauldrons)
    finish('witch-king-2', budget=MOUNTED_GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
