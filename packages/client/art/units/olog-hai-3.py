import importlib
import math
import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import LARGE_BOOK_BUDGET, MAIL, V, finish, loft, material, part, unbound

olog = importlib.import_module('olog-hai')
gear = importlib.import_module('olog-hai-2')
M = olog.M

SKIRT_TOP = (1.0, 0.012)
SKIRT = [(0.86, 0.47, 0.35, 0.0), (0.7, 0.5, 0.37, 0.01)]
SKIRT_HEM = 0.012
AVENTAIL_ARC = (36, 144)
AVENTAIL_COLUMNS = 9
AVENTAIL_SAG = 0.025
AVENTAIL_FOOT = (1.86, 0.25, 0.235, 0.03)


def ring_of(z, grow=0.0, row=None):
    return [olog.hunched(olog.body_point(360 * i / olog.N_BODY, z, grow, row)) for i in range(olog.N_BODY)]


def hauberk():
    rings = [ring_of(*SKIRT_TOP)] + [ring_of(row[0], row=row) for row in SKIRT]
    hem = [p + V(0, 0, SKIRT_HEM if i % 2 else -SKIRT_HEM) for i, p in enumerate(rings[-1])]
    verts, faces, _ = loft(rings[:-1] + [hem])
    with olog.bone('hips'):
        part('hauberk', verts, faces, M['mail'], inside=lambda c: V(0, 0.0, c.z))


def aventail():
    tris = olog.triangles([bpy.data.objects[name] for name in ('skull', 'brow')])
    angles = [math.radians(AVENTAIL_ARC[0] + (AVENTAIL_ARC[1] - AVENTAIL_ARC[0]) * k / (AVENTAIL_COLUMNS - 1))
              for k in range(AVENTAIL_COLUMNS)]
    top = [olog.helm_surface(tris, a, olog.h(0, 0, olog.rim_z(a) - 0.01).z, olog.HELM_LIFT) for a in angles]
    z, rx, ry, cy = AVENTAIL_FOOT
    foot = [olog.hunched(V(rx * math.cos(a), cy + ry * math.sin(a), z)) for a in angles]
    middle = []
    for p, q, a in zip(top, foot, angles):
        sag = V(math.cos(a), math.sin(a), 0) * AVENTAIL_SAG
        middle.append(p.lerp(q, 0.5) + sag)
    verts, faces, _ = loft([top, middle, foot], closed=False)
    with olog.bone('head'):
        part('aventail', verts, faces, M['mail'], inside=olog.h(0, 0.02, 0.05))


def mail():
    M['mail'] = material('mail', MAIL, roughness=0.8, metallic=0.05)
    hauberk()
    aventail()


def main():
    olog.build(gear=gear.spikes, book=mail)
    unbound()
    finish('olog-hai-3', budget=LARGE_BOOK_BUDGET)


if __name__ == '__main__':
    main()
