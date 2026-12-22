import importlib
import math
import os
import sys

import bpy
from mathutils import Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from book import stance
from character.book.balin import hung
from character.book.gothmog import CLOTHS, TAILS, warlord
from kit import BOOK_BUDGET, V, bone, cone, finish, loft, part, tube, turn
from rig import joint

gothmog = importlib.import_module('gothmog')
gear = importlib.import_module('gothmog-2')
M = gothmog.M
h = gothmog.h

N_HELM = 12
HELM_RIM = (0.205, 0.05)
HELM = [
    (0.0, 0.178, 0.17, 0.01),
    (0.045, 0.18, 0.172, 0.01),
    (0.33, 0.148, 0.15, 0.02),
    (0.43, 0.094, 0.1, 0.03),
]
HELM_TOP = (0, 0.045, 0.53)
HELM_INSIDE = (0, 0.01, 0.3)
HELM_COCK = 12
HELM_LIFT = 0.012
HELM_BANDS = [1, 0, 0]
HELM_RIVETS = (1, 4, 7, 10)
CREST = [
    ((0, -0.1, 0.33), (0, -0.2, 0.44), 0.03),
    ((0, -0.045, 0.42), (0, -0.1, 0.58), 0.032),
    ((0, 0.04, 0.47), (0, 0.065, 0.72), 0.042),
    ((0, 0.105, 0.42), (0, 0.2, 0.58), 0.032),
    ((0, 0.14, 0.33), (0, 0.28, 0.44), 0.03),
]
FITTED = ('skull', 'brow', 'growth-0', 'growth-1')

GREAT_TOP = 2.0
GREAT_BAR = 1.93
GREAT_BAR_HALF = 0.28
GREAT_RADIUS = (0.027, 0.022)
GREAT_SPIKE = (0.06, 0.25, 0.048)
GREAT_FLAG = [-0.22, -0.13, 0.0, 0.13, 0.22]
GREAT_FOLD = [0.035, 0.0, 0.0, 0.0, 0.035]
GREAT_ROWS = [(1.915, 0.5), (1.56, 1.0)]
GREAT_HEM = [1.27, 1.33, 1.24, 1.33, 1.28]
GREAT_RAGS = [1.16, 1.2, 1.19, 1.15]
GREAT_MOON = (1.7, 0.12)
STREAMER_U = 0.262
STREAMER_Y = gothmog.FLAG_Y + 0.045
STREAMER = [(GREAT_BAR, 0.036, 0.0), (1.5, 0.036, 0.012), (1.16, 0.033, 0.028)]
STREAMER_TAILS = (1.0, 1.1)

LOWER_LAME = [(0.198, 0.193, -0.07), (0.236, 0.229, -0.15)]
LOWER_EDGE = [(0.235, 0.228, -0.148), (0.243, 0.236, -0.17)]
BACK_SPIKE = ((0.03, 0.15, 0.0), (0.08, 0.33, 0.1), 0.04)
REREBRACE = [(0.3, 0.094), (0.9, 0.084)]
CLOAK_SPAN = (-14, 194)
CLOAK_FOLD, CLOAK_FOOT = V(0, -0.05, 0.5), V(0, 0.4, 0.02)
STREAMER_FOLD = 1.5
BOOK_BONES = {
    'cape': ('hips', 'cape_top', 'cape_hem'),
    'flag': ('hand_l', 'flag_bar', 'flag_fold'),
    'flag_hem': ('flag', 'flag_fold', 'flag_foot'),
    'streamer_l': ('hand_l', 'streamer_l_bar', 'streamer_l_fold'),
    'streamer_l_end': ('streamer_l', 'streamer_l_fold', 'streamer_l_foot'),
    'streamer_r': ('hand_l', 'streamer_r_bar', 'streamer_r_fold'),
    'streamer_r_end': ('streamer_r', 'streamer_r_fold', 'streamer_r_foot'),
}


def cocked(p):
    pivot = h(*HELM_INSIDE)
    return pivot + Matrix.Rotation(math.radians(-HELM_COCK), 3, 'Y') @ (p - pivot)


def rim_z(a):
    middle, dip = HELM_RIM
    return middle - dip * math.sin(a)


def helm_ring(tris, dz, rx, ry, cy, rim):
    ring = []
    for i in range(N_HELM):
        a = math.tau * i / N_HELM
        z = rim_z(a) + dz if rim else dz
        centre = cocked(h(0, cy, z))
        point = cocked(h(rx * math.cos(a), cy + ry * math.sin(a), z))
        way = (point - centre).normalized()
        hit = gothmog.cast(tris, centre, way)
        if hit is not None and (hit - centre).length + HELM_LIFT > (point - centre).length:
            point = centre + ((hit - centre).length + HELM_LIFT) * way
        ring.append(point)
    return ring


def helm():
    tris = gothmog.triangles([bpy.data.objects[name] for name in FITTED])
    rings = [helm_ring(tris, *level, rim=k < 2) for k, level in enumerate(HELM)]
    verts, faces, bands = loft(rings)
    face_mats = [HELM_BANDS[b] for b in bands]
    apex, last = len(verts), (len(rings) - 1) * N_HELM
    verts.append(cocked(h(*HELM_TOP)))
    faces += [(last + i, last + (i + 1) % N_HELM, apex) for i in range(N_HELM)]
    face_mats += [0] * N_HELM
    inside = cocked(h(*HELM_INSIDE))
    shell = part('helm', verts, faces, [M['iron'], M['trim']], face_mats, inside=inside)
    for k in HELM_RIVETS:
        at = rings[1][k].lerp(rings[2][k], 0.12)
        gothmog.rivet(f'helm-rivet-{k}', at, at - inside)
    surface = gothmog.triangles([shell])
    for k, (base, tip, radius) in enumerate(CREST):
        way = (cocked(h(*base)) - inside).normalized()
        foot = gothmog.cast(surface, inside, way) - 0.01 * way
        cone(f'crest-{k}', foot, foot + cocked(h(*tip)) - cocked(h(*base)), radius * gothmog.HEAD_SCALE, M['iron'],
             n=4, back=None)


def war_gear():
    with bone('spine'):
        for s in (-1, 1):
            at, ring = gothmog.pauldron_frame(s)
            for name, (low, high), mat in (('lower', LOWER_LAME, 'iron'), ('edge', LOWER_EDGE, 'trim')):
                verts, faces, _ = loft([ring(*high), ring(*low)])
                part(f'pauldron-{name}-{s}', verts, faces, M[mat], inside=at(0, 0, -0.1))
            base, tip, radius = BACK_SPIKE
            cone(f'spike-back-{s}', at(*base), at(*tip), radius, M['iron'], n=4, back=None)


def streamers():
    x0 = gothmog.POLE_FOOT.x
    for side in (-1, 1):
        rows = []
        for z, half, out in STREAMER:
            u = side * (STREAMER_U + out)
            rows.append([V(x0 + u - half, STREAMER_Y, z), V(x0 + u + half, STREAMER_Y, z)])
        verts, faces, _ = loft(rows, closed=False)
        tails, notch = STREAMER_TAILS
        left, right = verts[-2], verts[-1]
        verts += [V(left.x, STREAMER_Y, tails), V(right.x, STREAMER_Y, tails),
                  V((left.x + right.x) / 2, STREAMER_Y, notch)]
        last = len(verts) - 5
        faces += [(last, last + 1, last + 4), (last, last + 4, last + 2), (last + 4, last + 1, last + 3)]
        name = f'streamer_{"l" if side > 0 else "r"}'
        with bone('hand_l', follows=hanging(GREAT_BAR, name, STREAMER_FOLD, f'{name}_end')):
            part(f'streamer-{side}', verts, faces, M['cloak'], outward=V(0, -1, 0))
        for where, (z, _, out) in zip(('bar', 'fold', 'foot'), STREAMER):
            joint(f'{name}_{where}', V(x0 + side * (STREAMER_U + out), STREAMER_Y, z))


def hanging(bar, upper, fold, lower):
    def follows(p):
        return None if p.z > bar - 0.02 else upper if p.z > fold - 0.02 else lower

    return follows


def great_cloth():
    (bar, _), (fold, _) = GREAT_ROWS
    with bone('hand_l', follows=hanging(bar, 'flag', fold, 'flag_hem')):
        cloth = gothmog.flag(GREAT_FLAG, GREAT_FOLD, GREAT_ROWS, GREAT_HEM, GREAT_RAGS, gothmog.FLAG_Y)
    with bone('flag'):
        gothmog.moon(*GREAT_MOON, cloth)
    for name, z in (('flag_bar', bar), ('flag_fold', fold), ('flag_foot', GREAT_HEM[2])):
        joint(name, V(gothmog.POLE_FOOT.x, gothmog.FLAG_Y, z))


def great_standard():
    gothmog.pole(GREAT_TOP, 'iron', GREAT_RADIUS, GREAT_SPIKE)
    before = set(bpy.context.scene.objects)
    gothmog.crossbar(GREAT_BAR, GREAT_BAR_HALF)
    great_cloth()
    streamers()
    turn(gothmog.new_objects(before), gothmog.POLE_FOOT, gothmog.BANNER_TURN)


def rerebrace():
    shoulder = gothmog.hunched(gothmog.R_SHOULDER)
    reach = (gothmog.R_FIST - shoulder).normalized()
    elbow = gothmog.bend(shoulder, gothmog.R_FIST - 0.05 * reach, gothmog.UPPER_ARM, gothmog.FOREARM,
                         shoulder + gothmog.R_POLE)
    with bone('upper_arm_r'):
        tube('rerebrace-right', shoulder, elbow, REREBRACE, M['iron'], n=6, phase=30)


def great_cloak():
    gear.cloak(CLOAK_SPAN, 'cape')
    joint('cape_top', CLOAK_FOLD)
    joint('cape_hem', CLOAK_FOOT)


def lieutenant():
    rig = gothmog.build(cloak=great_cloak, helm=helm, standard=great_standard, war_gear=war_gear)
    rerebrace()
    rig.bones.update(BOOK_BONES)
    rig.specs = hung(rig.specs, CLOTHS, TAILS)
    return rig


def main():
    moment = stance(lieutenant)
    rig = lieutenant()
    finish('gothmog-3', budget=BOOK_BUDGET, rig=rig.booked(moment, adjust=warlord))


if __name__ == '__main__':
    main()
