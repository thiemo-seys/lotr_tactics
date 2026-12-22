import importlib
import math
import os
import random
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from book import stance
from kit import BOOK_BUDGET, V, bone, finish, loft, material, part
from rig import joint

saruman = importlib.import_module('saruman')
gear = importlib.import_module('saruman-2')
M = saruman.M

HUES = {
    'ochre': 0xDFCFAC,
    'sage': 0xC9D2B7,
    'dove': 0xD3D0CB,
    'lavender': 0xD4CCD6,
    'gold': 0xE5D8AE,
}

N_GREAT = 13
GREAT_CLOAK = [
    (1.0, 0.98, 0.25, 0.175, 0.02, 30, 0.0),
    (0.78, 0.78, 0.276, 0.214, 0.024, 20, 0.014),
    (0.55, 0.57, 0.3, 0.255, 0.03, 12, 0.025),
    (0.1, 0.14, 0.33, 0.31, 0.06, 2, 0.035),
    (0.0, 0.0, 0.35, 0.42, 0.11, -2, 0.04),
]
GREAT_HEM = 0.016
LINING_IN = 0.007

CLOAK_SPLITS = (0.7, 0.3)
CLOAK_BONES = {'cape': ('hips', 'cape_top', 'cape_fold'), 'cape_low': ('cape', 'cape_fold', 'cape_hem')}
CLOAK_JOINTS = {'cape_top': V(0, 0.12, 0.8), 'cape_fold': V(0, 0.13, 0.5), 'cape_hem': V(0, 0.4, 0.02)}

LONG_STOLE = saruman.STOLE[:5] + [
    (0.56, 0.069, 0.106, 0.142),
    (0.38, 0.068, 0.106, 0.144),
    (0.34, 0.068, 0.106, 0.144),
]


def great_ring(middle, edge, rx, ry, cy, spread, fold, hem=False, inset=0.0):
    ring = []
    for i in range(N_GREAT):
        a = math.radians(spread + (180 - 2 * spread) * i / (N_GREAT - 1))
        ridge = i % 2
        k = 1 + (fold / ry if ridge else -0.35 * fold / ry)
        z = edge + (middle - edge) * math.sin(a) ** 2
        if hem and not ridge:
            z += GREAT_HEM
        ring.append(V((k * rx - inset) * math.cos(a), cy + (k * ry - inset) * math.sin(a), z))
    return ring


def great_rings(inset=0.0):
    last = len(GREAT_CLOAK) - 1
    return [great_ring(*level, hem=k == last, inset=inset) for k, level in enumerate(GREAT_CLOAK)]


def on_cloak(p):
    return 'spine' if p.z > CLOAK_SPLITS[0] else 'cape' if p.z > CLOAK_SPLITS[1] else 'cape_low'


def great_cloak():
    with bone('spine', follows=on_cloak):
        verts, faces, _ = loft(great_rings(), closed=False)
        part('great-cloak', verts, faces, M['robe'], inside=lambda c: V(0, 0, c.z))
        inner = great_rings(LINING_IN)
        for side, columns in (('left', slice(0, 2)), ('right', slice(N_GREAT - 2, N_GREAT))):
            verts, faces, _ = loft([ring[columns] for ring in inner], closed=False)
            part(f'great-lining-{side}', verts, faces, M['lining'], inside=lambda c: V(0, 0, c.z))
    for name, point in CLOAK_JOINTS.items():
        joint(name, point)


def weave(seed=5):
    hues = [material(f'robe-{name}', colour, roughness=0.8) for name, colour in HUES.items()]
    pick = random.Random(seed)
    for obj in sorted(bpy.context.scene.objects, key=lambda o: o.name):
        if obj.type != 'MESH':
            continue
        mesh = obj.data
        names = [m.name for m in mesh.materials]
        if 'robe' not in names:
            continue
        robe, first = names.index('robe'), len(names)
        for m in hues:
            mesh.materials.append(m)
        sharing = {}
        for poly in mesh.polygons:
            for key in poly.edge_keys:
                sharing.setdefault(key, []).append(poly.index)
        for poly in mesh.polygons:
            if poly.material_index != robe:
                continue
            taken = {mesh.polygons[n].material_index for key in poly.edge_keys for n in sharing[key]}
            poly.material_index = pick.choice([first + k for k in range(len(hues)) if first + k not in taken])


def many_coloured():
    rig = saruman.build(collar=gear.collar, cloak=great_cloak, stole_rows=LONG_STOLE)
    weave()
    return rig


def main():
    from character.book.gandalf import billowing
    from character.book.saruman import of_many_colours
    from clips import tweened

    moment = stance(many_coloured)
    rig = many_coloured()
    rig.bones.update(CLOAK_BONES)
    rig.specs = billowing(tweened(rig.specs, only=('death',)))
    finish('saruman-3', budget=BOOK_BUDGET, rig=rig.booked(moment, adjust=of_many_colours))


if __name__ == '__main__':
    main()
