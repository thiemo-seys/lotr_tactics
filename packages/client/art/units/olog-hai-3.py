import importlib
import math
import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from book import Stance
from character.book.lurtz import rebound, trailing
from character.book.olog_hai import CLOTHS, onset
from kit import LARGE_BOOK_BUDGET, MAIL, V, finish, loft, material, part
from rig import joint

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

RAG_TOP, RAG_HEM = 1.74, 1.3
LOINS = {'front': -1, 'back': 1}
LOIN_TOP, LOIN_HEM = 1.03, 0.55
BONES = {'cape': ('spine', 'cape_top', 'cape_hem'), 'loin_front': ('hips', 'loin_front_top', 'loin_front_hem'),
         'loin_back': ('hips', 'loin_back_top', 'loin_back_hem')}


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


def behind(z):
    return olog.SCALE * olog.hunched(olog.body_point(90, z, 0.05))


def loose_cloth():
    top = behind(RAG_TOP)
    rebound('back-rag', 'cape', lambda p: p.z < top.z and p.y > top.y - 0.3)
    joint('cape_top', top)
    joint('cape_hem', behind(RAG_HEM))
    foot = sorted(v.co.z for v in bpy.data.objects['aventail'].data.vertices)[AVENTAIL_COLUMNS - 1]
    rebound('aventail', 'spine', lambda p: p.z <= foot)
    for name, side in LOINS.items():
        rebound(f'loincloth-{name}', f'loin_{name}', lambda p: p.z < olog.SCALE * LOIN_TOP)
        y = olog.surface_y(0, LOIN_TOP, side, 0.006)
        joint(f'loin_{name}_top', olog.SCALE * olog.hunched(V(0, y, LOIN_TOP)))
        joint(f'loin_{name}_hem', olog.SCALE * olog.hunched(V(0, y + side * 0.08, LOIN_HEM)))


def main():
    rig = olog.build(gear=gear.spikes, book=mail)
    loose_cloth()
    rig.bones.update(BONES)
    rig.specs = trailing(rig.specs, CLOTHS)
    finish('olog-hai-3', budget=LARGE_BOOK_BUDGET, rig=rig.booked(Stance(), adjust=onset))


if __name__ == '__main__':
    main()
