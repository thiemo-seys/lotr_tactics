import importlib
import math
import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from book import stance
from clips import fit
from kit import BOOK_BUDGET, V, bone, ellipse, finish, loft, material, part
from rig import hold, joint

pippin = importlib.import_module('pippin')
gear = importlib.import_module('pippin-2')
M = pippin.M

SURCOAT = 0x29282A
HAUBERK = 0x4B4C4E
BREECHES = 0x4A443D
LEAF = 0x6D8A4F
MITHRIL = 0xC5C7C6
SILVER = 0xE4E4E0
FEATHER = 0xF0EEE6


def make_materials():
    M.update(
        surcoat=material('surcoat', SURCOAT, roughness=0.9),
        hauberk=material('hauberk', HAUBERK, roughness=0.45, metallic=0.15),
        mithril=material('mithril', MITHRIL, roughness=0.35, metallic=0.12),
        silver=material('silver', SILVER, roughness=0.3, metallic=0.1),
        feathers=material('feathers', FEATHER, roughness=0.7),
        leaf=material('leaf', LEAF, roughness=0.6),
    )


COAT_BANDS = [0, 0, 0, 0, 1]


def coat(rings):
    make_materials()
    verts, faces, bands = loft(rings)
    surface = pippin.surface(verts, faces)
    part('surcoat', verts, faces, [M['surcoat'], M['hauberk']], [COAT_BANDS[b] for b in bands],
         inside=pippin.chest_inside)
    white_tree(surface)
    with bone('hips'):
        hauberk()


TREE_TRUNK = [(-0.2, 0.0), (0.2, 0.0), (0.05, 0.12), (0.045, 0.44), (-0.045, 0.44), (-0.05, 0.12)]
TREE_HUB = (0.0, 0.66)


def _boughs(centres=(-4, 45, 90, 135, 184), half=10, notch=0.78):
    points = []
    for k, c in enumerate(centres):
        points += [(c - half, 1.0), (c + half, 1.0)]
        if k < len(centres) - 1:
            points.append(((c + centres[k + 1]) / 2, notch))
    return [(0.5 * r * math.cos(math.radians(a)), 0.66 + 0.34 * r * math.sin(math.radians(a))) for a, r in points]


TREE_CROWN = _boughs()
TREE_POINTS = TREE_TRUNK + [TREE_HUB] + TREE_CROWN
_OUTLINE = list(range(7, 7 + len(TREE_CROWN))) + [4, 3]
TREE_FACES = [(0, 1, 2, 5), (5, 2, 3, 4)] + [(6, a, b) for a, b in zip(_OUTLINE, _OUTLINE[1:] + _OUTLINE[:1])]
TREE_SIZE = 0.104, 0.122
TREE_FOOT = 0.352


def white_tree(surface):
    w, h = TREE_SIZE
    verts = [pippin.front_of(surface, w * u, TREE_FOOT + h * v, 0.004) for u, v in TREE_POINTS]
    part('tree', verts, TREE_FACES, M['silver'], outward=V(0, -1, 0))


MAIL = [(0.288, 0.142, 0.122, 0.004), (0.252, 0.15, 0.13, 0.009), (0.212, 0.158, 0.138, 0.014)]
N_MAIL = 16
HEM_JAG = 0.02
HEM_RISE = 0.016


def mail_ring(z, rx, ry, cy, hem=False):
    ring = []
    for i in range(N_MAIL):
        a = math.tau * i / N_MAIL - math.pi / 2
        drop = HEM_JAG * (i % 2) - HEM_RISE * max(0.0, -math.sin(a)) if hem else 0.0
        ring.append(V(rx * math.cos(a), cy + ry * math.sin(a), z - drop))
    return ring


def hauberk():
    rings = [mail_ring(*level, hem=k == len(MAIL) - 1) for k, level in enumerate(MAIL)]
    verts, faces, _ = loft(rings)
    part('hauberk-skirt', verts, faces, M['hauberk'], inside=lambda c: V(0, 0, c.z))


MANTLE = [
    (0.43, 0.475, 0.205, 0.156, 0.014, 30, 0.013),
    (0.472, 0.515, 0.208, 0.158, 0.014, 26, 0.004),
    (0.512, 0.552, 0.156, 0.126, 0.012, 14, 0.0),
    (0.548, 0.588, 0.086, 0.078, 0.01, 6, 0.0),
]
N_MANTLE = 13
MANTLE_TUCK = 0.011


def mantle_ring(front, back, rx, ry, cy, gap, fold):
    ring = []
    for i in range(N_MANTLE):
        a = math.radians(-90 + gap + (360 - 2 * gap) * i / (N_MANTLE - 1))
        ridge = fold and i % 2
        k = 1 + (fold / ry if ridge else 0.0)
        z = front + (back - front) * (1 + math.sin(a)) / 2 - (MANTLE_TUCK if ridge else 0.0)
        ring.append(V(k * rx * math.cos(a), cy + k * ry * math.sin(a), z))
    return ring


def mantle():
    rings = [mantle_ring(*level) for level in MANTLE]
    verts, faces, _ = loft(rings, closed=False)
    part('mantle', verts, faces, M['team'], inside=V(0, 0.01, 0.45))


CAPE = [
    (0.505, 0.475, 0.18, 0.138, 0.018, 14, 22, 0.0),
    (0.4, 0.38, 0.196, 0.158, 0.02, 10, 56, 0.015),
    (0.255, 0.285, 0.212, 0.176, 0.028, 8, 76, 0.028),
]
N_CAPE = 13


def cape():
    rings = []
    for k, (middle, edge, rx, ry, cy, left, right, fold) in enumerate(CAPE):
        ring = []
        for i in range(N_CAPE):
            a = math.radians(left + (180 - left - right) * i / (N_CAPE - 1))
            ridge = i % 2
            r = 1 + (fold / ry if ridge else -0.35 * fold / ry)
            z = edge + (middle - edge) * math.sin(a) ** 2
            if k == len(CAPE) - 1:
                z -= 0.01 if ridge else -0.004
            ring.append(V(r * rx * math.cos(a), cy + r * ry * math.sin(a), z))
        rings.append(ring)
    verts, faces, _ = loft(rings, closed=False)
    part('cape', verts, faces, M['team'], inside=lambda c: V(0, 0, c.z))


LEAF_AT = V(0, -0.088, 0.548)
LEAF_SHAPE = [(0.0, 0.03), (0.017, 0.007), (0.011, -0.014), (0.0, -0.023), (-0.011, -0.014), (-0.017, 0.007)]
LEAF_RIB = 0.005
SETTING = 1.3


def clasp():
    up, across, out = V(0, 0, 1), V(1, 0, 0), V(0, -1, 0)
    rim = [LEAF_AT + x * across + z * up for x, z in LEAF_SHAPE]
    rib = [LEAF_AT + z * up + LEAF_RIB * out for z in (0.014, -0.007)]
    faces = [(0, 1, 6), (1, 2, 7, 6), (2, 3, 7), (3, 4, 7), (4, 5, 6, 7), (5, 0, 6)]
    part('leaf', rim + rib, faces, M['leaf'], outward=out)
    setting = [LEAF_AT - 0.003 * out + SETTING * (x * across + z * up) for x, z in LEAF_SHAPE]
    part('leaf-setting', setting + [LEAF_AT + 0.004 * out], [(i, (i + 1) % 6, 6) for i in range(6)], M['trim'],
         outward=out)


CAPE_BONES = {'cape': ('spine', 'cape_top', 'cape_hem')}


def cloak():
    mantle()
    with bone('cape'):
        cape()
    clasp()
    joint('cape_top', V(0, 0.12, 0.52))
    joint('cape_hem', V(0, 0.2, 0.255))


HELM = [
    (0.798, 0.153, 0.149, -0.008),
    (0.826, 0.155, 0.151, -0.008),
    (0.834, 0.143, 0.139, -0.006),
    (0.93, 0.13, 0.126, -0.002),
    (1.0, 0.092, 0.089, 0.002),
    (1.045, 0.048, 0.047, 0.004),
]
HELM_SIDES = 10
HELM_TOP = V(0, 0.006, 1.085)
STAR = 0.03, 0.024, 0.008, 0.012


def helm():
    rings = [ellipse(0, cy, z, rx, ry, HELM_SIDES, -90) for z, rx, ry, cy in HELM]
    verts, faces, _ = loft(rings)
    apex, last = len(verts), (len(rings) - 1) * HELM_SIDES
    verts.append(HELM_TOP)
    faces += [(last + i, last + (i + 1) % HELM_SIDES, apex) for i in range(HELM_SIDES)]
    part('helm', verts, faces, M['mithril'], inside=lambda c: V(0, 0.0, min(c.z, 0.95)))

    z, ry, cy = (HELM[0][0] + HELM[1][0]) / 2, HELM[1][2], HELM[1][3]
    centre = V(0, cy - ry - 0.003, z)
    up, across, out = V(0, 0, 1), V(1, 0, 0), V(0, -1, 0)
    tips = [centre + STAR[0] * up, centre - STAR[1] * across, centre - STAR[0] * up, centre + STAR[1] * across]
    notches = [centre + STAR[2] * (up + across), centre + STAR[2] * (up - across),
               centre - STAR[2] * (up + across), centre - STAR[2] * (up - across)]
    verts = [centre + STAR[3] * out] + tips + notches
    faces = []
    for t, c, n in [(1, 6, 2), (2, 7, 3), (3, 8, 4), (4, 5, 1)]:
        faces += [(0, t, c), (0, c, n)]
    part('star', verts, faces, M['silver'], outward=out)

    for side in (-1, 1):
        wing(side)


WING = [(0, 0), (0, 0.1), (0.09, 0.2), (0.25, 0.28), (0.17, 0.19), (0.25, 0.15), (0.14, 0.11),
        (0.2, 0.06), (0.08, 0.035)]
WING_FACES = [(0, 8, 6), (0, 6, 4), (0, 4, 2), (0, 2, 1), (2, 4, 3), (4, 6, 5), (6, 8, 7)]
WING_ROOT = V(0.14, 0.012, 0.845)
WING_OUT, WING_UP = 0.42, 0.58
WING_SWEEP = 35
WING_LIFT = 0.12


def wing(side):
    sweep = math.radians(WING_SWEEP)
    out = V(side * math.cos(sweep), math.sin(sweep), 0)
    root = V(side * WING_ROOT.x, WING_ROOT.y, WING_ROOT.z)
    rise = V(side * WING_LIFT, 0, 1)
    verts = [root + WING_OUT * s * out + WING_UP * t * rise for s, t in WING]
    part(f'wing-{side}', verts, WING_FACES, M['feathers'], outward=out.cross(rise) * side)


L_ELBOW, L_WRIST = V(0.185, -0.06, 0.345), V(0.205, -0.185, 0.36)
BLADE_ALONG = V(0.6, -0.15, 0.78).normalized()
SLEEVES = ('hauberk', 'hauberk', 'surcoat', 'shirt')


def untwisted(point):
    return pippin.twisted(point, degrees=-pippin.TWIST)


def raised_blade():
    with bone('hand_l'):
        gear.blade_at(L_WRIST + 0.03 * (L_WRIST - L_ELBOW).normalized(), BLADE_ALONG)


def lowered_blade():
    wrist, end = pippin.twisted(pippin.L_WRIST), pippin.twisted(pippin.L_FIST)
    fist = wrist + 0.03 * (end - wrist).normalized()
    along, width, _ = gear.blade_frame(gear.BLADE_ALONG)
    point = fist + (gear.GUARD + gear.BLADE_LENGTH) * along
    with bone('hand_l'):
        gear.blade_at(fist, gear.BLADE_ALONG)
    hold('l', fist, point, point + width)


FIST = ('fist-left', 'thumb-left')


def onto_hand(objects):
    for obj in objects:
        if obj.name in FIST:
            obj.vertex_groups[0].name = 'hand_l'


GROW = 0.045
GROW_LOW, GROW_HIGH = 0.07, 0.56
RIGID = ('blade', 'guard', 'grip', 'pommel')


def grown(point):
    t = min(max((point.z - GROW_LOW) / (GROW_HIGH - GROW_LOW), 0.0), 1.0)
    return V(point.x, point.y, point.z + GROW * t)


def grow(objects):
    rigid = [o for o in objects if o.name.split('.')[0] in RIGID]
    grip = next(o for o in rigid if o.name.startswith('grip'))
    anchor = sum((v.co for v in grip.data.vertices), V(0, 0, 0)) / len(grip.data.vertices)
    lift = grown(anchor) - anchor
    for obj in objects:
        for v in obj.data.vertices:
            v.co = v.co + lift if obj in rigid else grown(v.co)


def dressed(blade, raised=None):
    rig = pippin.build(blade=blade, coat=coat, sleeves=SLEEVES, cloak=cloak, helm=helm, raised=raised)
    objects = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    onto_hand(objects)
    grow(objects)
    return rig


def held_up(rig):
    rig.specs.update(fit({name: rig.specs[name] for name in ('death',)}))
    return rig


RAISED_NEARER, RAISED_ELBOW = V(0.03, 0.06, -0.05), V(0.8, 0.5, -0.6)


def tucked(rig):
    return {'hand_l_at': rig.book['hand_l_at'] + RAISED_NEARER, 'elbow_l': RAISED_ELBOW}


def main():
    pippin.BREECHES = BREECHES
    moment = stance(lambda: dressed(raised_blade, (untwisted(L_ELBOW), untwisted(L_WRIST), BLADE_ALONG)))
    rig = dressed(lowered_blade)
    rig.bones.update(CAPE_BONES)
    finish('pippin-3', budget=BOOK_BUDGET, rig=held_up(rig).booked(moment, adjust=tucked))


if __name__ == '__main__':
    main()
