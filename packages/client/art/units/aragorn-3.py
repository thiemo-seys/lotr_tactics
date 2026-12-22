import importlib
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from book import stance
from kit import BOOK_BUDGET, V, bone, finish, loft, material, part, segment, tube
from rig import joint

aragorn = importlib.import_module('aragorn')
M = aragorn.M

PEARL = 0xEFEBE1
SILVER = 0xB0B5BB
GEM = 0xF6F4EE

N_HELM = 12
HELM = [
    (1.318, 0.174, 0.168, 0.014, 0.026),
    (1.382, 0.177, 0.171, 0.014, 0.02),
    (1.394, 0.165, 0.159, 0.016, 0.018),
    (1.5, 0.16, 0.155, 0.02, 0.006),
    (1.6, 0.132, 0.13, 0.024, 0.0),
    (1.68, 0.082, 0.084, 0.028, 0.0),
]
HELM_TOP = V(0, 0.032, 1.728)
HELM_BANDS = [0, 0, 1, 1, 1]
CIRCLET = (0.1755, 0.1695, 0.014, 1.35, 0.023)
GEM_SIZE = 0.014

WING = [
    (0.0, 0.0, 0.0), (0.0, 0.12, 0.0), (0.08, 0.22, 0.004), (0.3, 0.33, 0.0), (0.235, 0.265, 0.01),
    (0.3, 0.235, 0.0), (0.215, 0.19, 0.012), (0.27, 0.145, 0.0), (0.18, 0.115, 0.01), (0.21, 0.06, 0.0),
    (0.1, 0.045, 0.006), (0.09, 0.13, 0.022),
]
COVERTS = [(0, 10, 11), (10, 8, 11), (8, 6, 11), (6, 4, 11), (4, 2, 11), (2, 1, 11), (1, 0, 11)]
FEATHERS = [(2, 3, 4), (4, 5, 6), (6, 7, 8), (8, 9, 10)]
WING_ROOT = V(0.166, 0.045, 1.388)
WING_SWEEP = 32
WING_LIFT = 0.28
WING_SCALE = 1.15

POLE_TOP = 2.04
FLAG = [(0.02, 0.0, 2.0, 1.46), (0.1, 0.022, 1.998, 1.457), (0.3, -0.012, 1.99, 1.45), (0.46, 0.018, 1.975, 1.44)]
FLAG_NOTCH = 0.39
FLAG_JOINTS = (0.1, 0.3)
FLAG_MIDDLE = 1.72
FLAG_BONES = {'flag_1': ('hand_l', 'flag_root', 'flag_fold'), 'flag_2': ('flag_1', 'flag_fold', 'flag_end')}
FLYING = {'flag_1': (9, 0.0, 40), 'flag_2': (14, 0.2, 14)}
DEVICE_U, DEVICE_RISE, DEVICE_LIFT = 0.2, 0.117, 0.005


def make_materials():
    M.update(
        pearl=material('pearl', PEARL, roughness=0.35, metallic=0.05),
        silver=material('silver', SILVER, roughness=0.4, metallic=0.15),
        gem=material('gem', GEM, roughness=0.15, emission=GEM, emission_strength=0.6),
    )


def helm_ring(z, rx, ry, cy, dip):
    angles = [math.tau * i / N_HELM for i in range(N_HELM)]
    return [V(rx * math.cos(a), cy + ry * math.sin(a), z - dip * (1 + math.sin(a)) / 2) for a in angles]


def helm():
    rings = [helm_ring(*level) for level in HELM]
    verts, faces, bands = loft(rings)
    face_mats = [HELM_BANDS[b] for b in bands]
    apex, last = len(verts), (len(rings) - 1) * N_HELM
    verts.append(HELM_TOP)
    faces += [(last + i, last + (i + 1) % N_HELM, apex) for i in range(N_HELM)]
    face_mats += [1] * N_HELM
    part('helm', verts, faces, [M['silver'], M['pearl']], face_mats, inside=lambda c: V(0, 0.02, c.z))


def gem(name, centre, out, size):
    out = out.normalized()
    a = out.cross(V(0, 0, 1)).normalized()
    b = out.cross(a).normalized()
    verts = [centre + size * a, centre + size * b, centre - size * a, centre - size * b, centre + size * out]
    part(name, verts, [(i, (i + 1) % 4, 4) for i in range(4)], M['gem'], inside=centre - 0.02 * out)


def gems():
    rx, ry, cy, z, dip = CIRCLET
    for k in range(7):
        a = math.radians(270 + 45 * (k + 1))
        at = V(rx * math.cos(a), cy + ry * math.sin(a), z - dip * (1 + math.sin(a)) / 2)
        gem(f'gem-{k}', at, V(math.cos(a) / rx, math.sin(a) / ry, 0), GEM_SIZE)

    centre = V(0, CIRCLET[2] - CIRCLET[1] - 0.003, CIRCLET[3])
    up, across, out = V(0, 0, 1), V(1, 0, 0), V(0, -1, 0)
    tips = [centre + 0.046 * up, centre - 0.034 * across, centre - 0.034 * up, centre + 0.034 * across]
    inner = [centre + 0.01 * (up + across), centre + 0.01 * (up - across),
             centre - 0.01 * (up + across), centre - 0.01 * (up - across)]
    verts = [centre + 0.012 * out] + tips + inner
    faces = []
    for t, c, n in [(1, 6, 2), (2, 7, 3), (3, 8, 4), (4, 5, 1)]:
        faces += [(0, t, c), (0, c, n)]
    part('elendilmir', verts, faces, M['gem'], outward=out)

    base = HELM_TOP - V(0, 0, 0.012)
    ring = [base + V(0.02 * math.cos(math.radians(a)), 0.02 * math.sin(math.radians(a)), 0.01)
            for a in (45, 135, 225, 315)]
    verts = ring + [base + V(0, 0, 0.105), base - V(0, 0, 0.012)]
    faces = [(i, (i + 1) % 4, 4) for i in range(4)] + [((i + 1) % 4, i, 5) for i in range(4)]
    part('summit', verts, faces, M['gem'], inside=base + V(0, 0, 0.02))


def wing(side):
    sweep = math.radians(WING_SWEEP)
    out = V(side * math.cos(sweep), math.sin(sweep), 0)
    rise = V(side * WING_LIFT, 0, 1)
    normal = out.cross(rise).normalized() * side
    root = V(side * WING_ROOT.x, WING_ROOT.y, WING_ROOT.z)
    verts = [root + WING_SCALE * (s * out + t * rise) + c * normal for s, t, c in WING]
    mats = [0] * len(COVERTS) + [1] * len(FEATHERS)
    part(f'wing-{side}', verts, COVERTS + FEATHERS, [M['pearl'], M['silver']], mats, outward=normal)


def crown():
    make_materials()
    helm()
    gems()
    for side in (-1, 1):
        wing(side)


def flag_y(u):
    for (u0, y0, _, _), (u1, y1, _, _) in zip(FLAG, FLAG[1:]):
        if u <= u1:
            return y0 + (y1 - y0) * (u - u0) / (u1 - u0)
    return FLAG[-1][1]


def on_flag(u, z, lift=0.0):
    pole = aragorn.POLE
    return V(pole.x + u, pole.y + flag_y(u) + lift, z)


def standard():
    pole = aragorn.POLE
    tube('pole', pole, pole + V(0, 0, POLE_TOP), [(0, 0.021), (1, 0.018)], M['wood'])
    top = pole + V(0, 0, POLE_TOP)
    ring = segment(top, top + V(0, 0, 1), [(0, 0.036)], 4, 0)[0]
    verts = ring + [top + V(0, 0, 0.12), top - V(0, 0, 0.035)]
    faces = [(i, (i + 1) % 4, 4) for i in range(4)] + [(i, (i + 1) % 4, 5) for i in range(4)]
    part('finial', verts, faces, M['trim'], inside=top + V(0, 0, 0.02))

    def panel(p):
        u = p.x - pole.x
        return 'hand_l' if u < FLAG_JOINTS[0] - 0.01 else 'flag_1' if u < FLAG_JOINTS[1] + 0.01 else 'flag_2'

    columns = []
    for k, (u, _, high, low) in enumerate(FLAG):
        middle = FLAG_NOTCH if k == len(FLAG) - 1 else u
        columns.append([on_flag(u, high), on_flag(middle, (high + low) / 2), on_flag(u, low)])
    verts, faces, _ = loft(columns, closed=False)
    with bone('hand_l', follows=panel):
        part('flag', verts, faces, M['sable'], outward=V(0, -1, 0))

    for side, lift, normal in (('front', -DEVICE_LIFT, V(0, -1, 0)), ('back', DEVICE_LIFT, V(0, 1, 0))):
        for name, points, faces in aragorn.emblem():
            placed = [on_flag(DEVICE_U + u, z + DEVICE_RISE, lift) for u, z in points]
            with bone('flag_1'):
                part(f'{name}-{side}', placed, faces, M['mithril'], outward=normal)
    for name, u in (('flag_root', FLAG[0][0]), ('flag_fold', FLAG_JOINTS[1]), ('flag_end', FLAG[-1][0])):
        joint(name, on_flag(u, FLAG_MIDDLE))


def main():
    moment = stance(lambda: aragorn.build(crown=crown, flag=standard))
    rig = aragorn.build(crown=crown, flag=standard)
    rig.bones.update(FLAG_BONES)
    finish('aragorn-3', budget=BOOK_BUDGET, rig=rig.booked(moment, flags=FLYING))


if __name__ == '__main__':
    main()
