import importlib
import math
import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from book import stance
from kit import BOOK_BUDGET, V, finish, loft, part
from rig import hold, joint

gandalf = importlib.import_module('gandalf')
gear = importlib.import_module('gandalf-2')
M = gandalf.M

WHITE = {'robe': 0xD9D3C6, 'cloak': 0xC9C2B4, 'lining': 0xA8A193, 'hair': 0xECEAE4, 'wood': 0xD3CBBA}
UPRIGHT = 0.03

L_ELBOW = V(0.37, 0.045, 0.93)
L_FIST = V(0.40, -0.10, 1.16)
SWORD_UP = V(0.22, -0.14, 1.0).normalized()

N_CAP = 12
CAP = [
    ((1.445, 1.4, 1.38), (0.148, 0.134, 0.162), 0.012),
    ((1.488, 1.47, 1.458), (0.118, 0.1, 0.13), 0.008),
]
CAP_TOP = V(0, 0.012, 1.518)


def cap_ring(z, r, ridge):
    (front, side, back), (rx, ry_front, ry_back) = z, r
    ring = []
    for i in range(N_CAP):
        a = math.radians(-90) + math.tau * i / N_CAP
        s = math.sin(a)
        k = 1 + (ridge / rx if i % 2 else 0.0)
        height = side + (back - side) * s if s > 0 else side + (front - side) * -s
        ry = ry_back if s > 0 else ry_front
        ring.append(V(k * rx * math.cos(a), 0.012 + k * ry * s, height))
    return ring


def bare_head():
    rings = [cap_ring(*level) for level in CAP]
    verts, faces, _ = loft(rings)
    apex, last = len(verts), (len(rings) - 1) * N_CAP
    verts.append(CAP_TOP)
    faces += [(last + i, last + (i + 1) % N_CAP, apex) for i in range(N_CAP)]
    part('hair-crown', verts, faces, M['hair'], inside=V(0, 0.01, 1.34))


def livery_mantle():
    gandalf.mantle(M['team'])


CLOAK_BONES = {'cape': ('hips', 'cape_top', 'cape_fold'), 'cape_low': ('cape', 'cape_fold', 'cape_hem')}
CLOAK_JOINTS = {'cape_top': V(0, 0.12, 0.8), 'cape_fold': V(0, 0.13, 0.46), 'cape_hem': V(0, 0.33, 0.02)}


def rebound(name, follows):
    for obj in bpy.context.scene.objects:
        if not obj.name.startswith(name):
            continue
        obj.vertex_groups.clear()
        for v in obj.data.vertices:
            to = follows(v.co)
            group = obj.vertex_groups.get(to) or obj.vertex_groups.new(name=to)
            group.add([v.index], 1.0, 'REPLACE')


def flowing_cloak():
    for piece, to in (('hips', 'cape'), ('robe', 'cape_low')):
        for name in (f'cloak-{piece}', f'lining-{piece}'):
            rebound(name, lambda p, to=to: to)
    for name, point in CLOAK_JOINTS.items():
        joint(name, point)


def raised(fist):
    gear.glamdring(fist, SWORD_UP)
    tip = fist + (gear.GUARD + gear.BLADE_LENGTH) * SWORD_UP
    hold('l', fist, tip, tip + V(0, -0.1, 0))


def white_rider(arm=None):
    rig = gandalf.build(sword=raised, grip=SWORD_UP, raised=arm, colours=WHITE, hat=bare_head, collar=livery_mantle,
                        bowed=UPRIGHT)
    flowing_cloak()
    return rig


def main():
    from character.book.gandalf import billowing

    moment = stance(lambda: white_rider((L_ELBOW, L_FIST)))
    rig = white_rider()
    rig.bones.update(CLOAK_BONES)
    rig.specs = billowing(rig.specs)
    finish('gandalf-3', budget=BOOK_BUDGET, rig=rig.booked(moment))


if __name__ == '__main__':
    main()
