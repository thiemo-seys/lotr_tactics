import importlib
import math
import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from book import Stance
from character.book.lurtz import rebound, trailing
from character.book.shagrat import CLOTHS, red_blade
from kit import BOOK_BUDGET, V, finish, loft, lump, material, part, tube
from rig import joint

shagrat = importlib.import_module('shagrat')
gear = importlib.import_module('shagrat-2')
M = shagrat.M

ELVEN_GREY = 0x6F7568
MITHRIL = 0xE3E8EE
LEAF = 0x5E7A52

ROLL = V(0.0, 0.31, 0.585)
ROLL_TILT = 8
ROLL_SIDES = 8
ROLL_STATIONS = [(-0.2, 0.066), (-0.17, 0.08), (0.0, 0.086), (0.17, 0.08), (0.2, 0.066)]
ROLL_FOLD = 0.01
CORDS = (-0.1, 0.1)
CORD = (0.022, 0.099)
SHIRT = V(-0.215, 0.0, 0.004)
SHIRT_RADII = (0.04, 0.062, 0.056)
SHIRT_FALL = [(-0.2, -0.03, -0.035), (-0.215, 0.045, -0.035), (-0.205, 0.04, -0.13), (-0.19, -0.02, -0.11)]
BROOCH = V(0.05, 0.0, 0.0)
CAPE_TOP, CAPE_HEM, CAPE_BACK = V(0, 0.2, 1.0), V(0, 0.29, 0.62), 0.06
TABARDS = {'front': (-1, V(0, -0.2, 0.68), V(0, -0.26, 0.38)), 'back': (1, V(0, 0.2, 0.68), V(0, 0.26, 0.39))}
BONES = {'cape': ('spine', 'cape_top', 'cape_hem'), 'tabard_front': ('hips', 'tabard_front_top', 'tabard_front_hem'),
         'tabard_back': ('hips', 'tabard_back_top', 'tabard_back_hem')}
BROOCH_LEAF = [(0.0, 0.03), (0.016, 0.0), (0.0, -0.03), (-0.016, 0.0)]


def make_materials():
    M['elven'] = material('elven-cloak', ELVEN_GREY, roughness=0.9)
    M['mithril'] = material('mithril', MITHRIL, roughness=0.35, metallic=0.12)
    M['leaf'] = material('leaf', LEAF, roughness=0.5, metallic=0.1)


def roll_frame():
    tilt = math.radians(ROLL_TILT)
    along = V(math.cos(tilt), 0, math.sin(tilt))
    back = V(0, 1, 0)
    return along, back, along.cross(back).normalized()


def on_roll(x, y, z):
    along, back, up = roll_frame()
    return ROLL + x * along + y * back + z * up


def roll():
    along, back, up = roll_frame()
    rings = []
    for x, r in ROLL_STATIONS:
        ring = []
        for i in range(ROLL_SIDES):
            a = math.tau * (i + 0.5) / ROLL_SIDES
            k = r + (ROLL_FOLD if i % 2 else 0.0) * (r / ROLL_STATIONS[2][1])
            ring.append(on_roll(x, k * math.cos(a), k * math.sin(a)))
        rings.append(ring)
    verts, faces, _ = loft(rings)
    last = len(verts) - ROLL_SIDES
    faces += [tuple(range(ROLL_SIDES)), tuple(range(last, last + ROLL_SIDES))]
    part('bundle', verts, faces, M['elven'], inside=lambda c: ROLL + (c - ROLL).dot(along) * along)
    for k, x in enumerate(CORDS):
        half, r = CORD
        tube(f'bundle-cord-{k}', on_roll(x - half, 0, 0), on_roll(x + half, 0, 0), [(0, r), (1, r)], M['leather'],
             n=ROLL_SIDES, phase=360 / ROLL_SIDES / 2)


def mithril():
    lump('bundle-mithril', on_roll(*SHIRT), SHIRT_RADII, M['mithril'], seed=7, rough=0.14)
    verts = [on_roll(*p) for p in SHIRT_FALL]
    part('bundle-mithril-fall', verts, [(0, 1, 2, 3)], M['mithril'], outward=V(-1, 0.4, 0))


def brooch():
    _, back, up = roll_frame()
    top = ROLL_STATIONS[2][1] + 0.004
    verts = [on_roll(BROOCH.x + u, top, v) for u, v in BROOCH_LEAF]
    part('bundle-brooch', verts, [(0, 1, 2, 3)], M['leaf'], outward=back)


def bundle():
    make_materials()
    with shagrat.bone('hips'):
        roll()
        mithril()
        brooch()


def loose_cloth():
    top = shagrat.hunched(CAPE_TOP)
    rebound('cape', 'cape', lambda p: p.z < top.z + 0.03 and p.y > CAPE_BACK)
    for name in [o.name for o in bpy.data.objects if o.name.startswith('bundle')]:
        rebound(name, 'cape', lambda p: True)
    joint('cape_top', top)
    joint('cape_hem', shagrat.hunched(CAPE_HEM))
    for name, (side, high, low) in TABARDS.items():
        rebound(f'tabard-{side}', f'tabard_{name}', lambda p: p.z < 0.66)
        joint(f'tabard_{name}_top', shagrat.hunched(high))
        joint(f'tabard_{name}_hem', shagrat.hunched(low))


def main():
    rig = shagrat.build(helm=gear.helm, bundle=bundle)
    loose_cloth()
    rig.bones.update(BONES)
    rig.specs = trailing(rig.specs, CLOTHS)
    finish('shagrat-3', budget=BOOK_BUDGET, rig=rig.booked(Stance(), adjust=red_blade))


if __name__ == '__main__':
    main()
