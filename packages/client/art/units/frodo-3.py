import importlib
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from book import stance
from kit import BOOK_BUDGET, V, bone, box, cone, finish, loft, material, part
from rig import joint

frodo = importlib.import_module('frodo')
M = frodo.M

MITHRIL = 0xD2D3CF
MAIL = 0x969893
PEARL = 0xE4DECF
CRYSTAL = 0xEEEFEA
CLOAK = 0x6B7A64
LINING = 0x465041
LEAF = 0x3F8A4A


def make_materials():
    M.update(
        mithril=material('mithril', MITHRIL, roughness=0.25, metallic=0.15),
        mail=material('mail', MAIL, roughness=0.35, metallic=0.15),
        pearl=material('pearl', PEARL, roughness=0.35),
        crystal=material('crystal', CRYSTAL, roughness=0.15, metallic=0.05),
        cloak=material('cloak', CLOAK, roughness=0.9),
        lining=material('lining', LINING, roughness=0.9),
        leaf=material('leaf', LEAF, roughness=0.6),
    )


COAT_BANDS = [1, 0, 1, 0, 1, 0]
SKIRT = [
    (0.33, 0.168, 0.15, -0.014),
    (0.27, 0.174, 0.152, 0.002),
    (0.215, 0.18, 0.158, 0.012),
]
SKIRT_BANDS = [0, 1]
N_SKIRT = 16
HEM_JAG = 0.022
HEM_RISE = 0.03


def coat(rings):
    make_materials()
    verts, faces, bands = loft(rings)
    part('coat', verts, faces, [M['mithril'], M['mail']], [COAT_BANDS[b] for b in bands], inside=frodo.chest_inside)
    fronts(rings)
    frodo.shirt_collar()
    with bone('hips'):
        skirt()
        belt()


def skirt_ring(z, rx, ry, cy, hem=False):
    ring = []
    for i in range(N_SKIRT):
        a = math.tau * i / N_SKIRT - math.pi / 2
        drop = HEM_JAG * (i % 2) - HEM_RISE * max(0.0, -math.sin(a)) if hem else 0.0
        ring.append(V(rx * math.cos(a), cy + ry * math.sin(a), z - drop))
    return ring


def skirt():
    rings = [skirt_ring(*level, hem=k == len(SKIRT) - 1) for k, level in enumerate(SKIRT)]
    verts, faces, bands = loft(rings)
    part('coat-skirt', verts, faces, [M['mithril'], M['mail']], [SKIRT_BANDS[b] for b in bands],
         inside=lambda c: V(0, 0, c.z))


BELT = (0.322, 0.176, 0.156, -0.012)
BEADS = 12
BEAD = (0.011, 0.008, 0.019)


def belt():
    z, rx, ry, cy = BELT
    for k in range(BEADS):
        a = -math.pi / 2 + math.tau * (k + 0.5) / BEADS
        at = V(rx * math.cos(a), cy + ry * math.sin(a), z)
        out = V(math.cos(a) / rx, math.sin(a) / ry, 0).normalized()
        radius, rise, depth = BEAD
        cone(f'bead-{k}', at + rise * out, at + depth * out, radius, M['crystal' if k % 2 else 'pearl'], n=4, phase=45,
             back=at)
    box('coat-buckle', V(0, cy - ry - 0.004, z), [V(1, 0, 0), V(0, 0, 1), V(0, 1, 0)], (0.028, 0.024, 0.008),
        M['trim'], 0.85)


FRONT_LEVELS = [1, 2, 3, 4, 5]
FRONT_SPAN = [1, 2, 3]
FRONT_LIFT = 0.006
FRONT_OPEN = 0.014
FRONT_POINT = 0.03


def lifted(p, axis_y, lift):
    return p + lift * V(p.x, p.y - axis_y, 0).normalized()


def fronts(rings):
    for s, span in ((1, FRONT_SPAN), (-1, [len(rings[0]) - i for i in FRONT_SPAN])):
        rows = []
        for level in FRONT_LEVELS:
            _, _, _, cy = frodo.CHEST[level]
            ring = rings[level]
            rows.append([lifted(ring[i], cy, FRONT_LIFT + (FRONT_OPEN if k == 0 else 0.0)) for k, i in enumerate(span)])
        rows[0][0] = rows[0][0] - V(0, 0, FRONT_POINT)
        verts, faces, _ = loft(rows, closed=False)
        part(f'waistcoat-front-{s}', verts, faces, M['team'], inside=lambda c: V(0, -0.01, c.z))


MANTLE = [
    (0.452, 0.5, 0.224, 0.17, 0.016, 30, 0.014),
    (0.497, 0.545, 0.228, 0.174, 0.016, 28, 0.004),
    (0.54, 0.585, 0.17, 0.139, 0.014, 14, 0.0),
    (0.574, 0.62, 0.092, 0.086, 0.012, 6, 0.0),
]
N_MANTLE = 13
MANTLE_TUCK = 0.012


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
    part('mantle', verts, faces, M['cloak'], inside=V(0, 0.01, 0.47))


CAPE = [
    (0.53, 0.5, 0.196, 0.15, 0.02, 14, 22, 0.0),
    (0.42, 0.4, 0.212, 0.172, 0.022, 10, 56, 0.016),
    (0.25, 0.28, 0.23, 0.192, 0.03, 8, 76, 0.03),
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
    part('cape', verts, faces, M['cloak'], inside=lambda c: V(0, 0, c.z))


HOOD = [
    (V(0, 0.104, 0.632), V(0.078, 0.046, 0.606), 2.0),
    (V(0, 0.158, 0.608), V(0.094, 0.066, 0.6), 2.0),
    (V(0, 0.214, 0.624), V(0.112, 0.088, 0.606), 2.0),
    (V(0, 0.246, 0.58), V(0.134, 0.13, 0.566), 1.7),
    (V(0, 0.262, 0.5), V(0.148, 0.19, 0.505), 1.6),
    (V(0, 0.254, 0.425), V(0.1, 0.224, 0.44), 1.5),
]
HOOD_PEAK = V(0, 0.25, 0.35)
HOOD_LINED = 2
HOOD_SEAM = 0.016


def hood():
    rings = []
    for k, (centre, end, q) in enumerate(HOOD):
        ring = []
        for i in range(7):
            u = (i - 3) / 3
            w = 1 - abs(u) ** q
            p = V(u * end.x, end.y + (centre.y - end.y) * w, end.z + (centre.z - end.z) * w)
            if i == 3 and k > HOOD_LINED:
                p.y += HOOD_SEAM
            ring.append(p)
        rings.append(ring)
    verts, faces, bands = loft(rings, closed=False)
    face_mats = [1 if b < HOOD_LINED else 0 for b in bands]
    last = (len(rings) - 1) * 7
    verts.append(HOOD_PEAK)
    faces += [(last + i, last + i + 1, len(verts) - 1) for i in range(6)]
    face_mats += [0] * 6
    part('hood', verts, faces, [M['cloak'], M['lining']], face_mats, inside=V(0, 0.13, 0.5))


LEAF_AT = V(0, -0.126, 0.55)
LEAF_SHAPE = [(0.0, 0.034), (0.019, 0.008), (0.012, -0.016), (0.0, -0.026), (-0.012, -0.016), (-0.019, 0.008)]
LEAF_RIB = 0.005
SETTING = 1.3


def clasp():
    up, across, out = V(0, 0, 1), V(1, 0, 0), V(0, -1, 0)
    rim = [LEAF_AT + x * across + z * up for x, z in LEAF_SHAPE]
    rib = [LEAF_AT + z * up + LEAF_RIB * out for z in (0.016, -0.008)]
    faces = [(0, 1, 6), (1, 2, 7, 6), (2, 3, 7), (3, 4, 7), (4, 5, 6, 7), (5, 0, 6)]
    part('leaf', rim + rib, faces, M['leaf'], outward=out)
    setting = [LEAF_AT - 0.003 * out + SETTING * (x * across + z * up) for x, z in LEAF_SHAPE]
    part('leaf-setting', setting + [LEAF_AT + 0.004 * out], [(i, (i + 1) % 6, 6) for i in range(6)], M['trim'],
         outward=out)
    stem = LEAF_AT + LEAF_SHAPE[3][1] * up
    cone('leaf-stem', stem + 0.002 * out, stem - 0.014 * up + 0.004 * out, 0.004, M['trim'], n=3, back=None)


CAPE_BONES = {'cape': ('spine', 'cape_top', 'cape_hem')}


def cloak():
    mantle()
    with bone('cape'):
        cape()
        hood()
    clasp()
    joint('cape_top', V(0, 0.11, 0.575))
    joint('cape_hem', V(0, 0.22, 0.27))


RAISED = (V(-0.2, -0.165, 0.39), V(-0.4, -0.74, 0.56).normalized())
SLEEVES = ('mail', 'shirt', 'shirt', 'shirt')


def main():
    moment = stance(lambda: frodo.build(coat=coat, sleeves=SLEEVES, cloak=cloak, raised=RAISED))
    rig = frodo.build(coat=coat, sleeves=SLEEVES, cloak=cloak)
    rig.bones.update(CAPE_BONES)
    finish('frodo-3', budget=BOOK_BUDGET, rig=rig.booked(moment))


if __name__ == '__main__':
    main()
