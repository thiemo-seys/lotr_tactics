import importlib
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from book import stance
from character.book.balin import CLOTHS, TAILS, hung, lord_of_moria
from kit import BOOK_BUDGET, V, bone, cone, finish, loft, material, mirror, part
from rig import joint

balin = importlib.import_module('balin')
M = balin.M

MITHRIL = 0xC9CBC8
MAIL = 0x7F827F
GOLD = 0xC4A04A
GEM = 0xF4F2EC


def dress():
    M.update(
        mithril=material('mithril', MITHRIL, roughness=0.3, metallic=0.15),
        mail=material('mail', MAIL, roughness=0.5, metallic=0.15),
        gold=material('gold', GOLD, roughness=0.45, metallic=0.15),
        gem=material('gem', GEM, roughness=0.15, emission=GEM, emission_strength=0.4),
    )
    M.update(sleeve=M['mithril'], cuff=M['leather'])


HAUBERK = [
    (0.17, 0.322, 0.282, 0.01),
    (0.25, 0.298, 0.262, 0.004),
    (0.31, 0.278, 0.24, 0.0),
    (0.37, 0.262, 0.222, 0.0),
    (0.43, 0.276, 0.24, -0.005),
    (0.505, 0.286, 0.246, -0.005),
    (0.6, 0.31, 0.243, 0.0),
    (0.715, 0.29, 0.198, 0.01),
    (0.79, 0.144, 0.12, 0.02),
]
HEM_DAG = 0.03
SKIRT_LEVELS = 6
TUCKED = [(0.38, 0.236, 0.2, -0.005), (0.515, 0.297, 0.248, -0.004)]


def mail(name, bone_name, levels, first, dagged=False):
    rings = [balin.coat_ring(*level, 0.0) for level in levels]
    for i, p in enumerate(rings[0]):
        p.z -= HEM_DAG * (i % 2) if dagged else 0.0
    verts, faces, bands = loft(rings)
    with bone(bone_name):
        part(name, verts, faces, [M['mithril'], M['mail']], [(b + first) % 2 for b in bands],
             inside=lambda c: V(0, 0, c.z))


def hauberk(belt=True):
    mail('hauberk-skirt', 'hips', HAUBERK[:SKIRT_LEVELS], 0, dagged=True)
    mail('hauberk', 'spine', TUCKED + HAUBERK[SKIRT_LEVELS:], 4)
    joint('pelvis', balin.PELVIS)
    joint('waist', balin.WAIST)


def hauberk_at(z):
    rings = [balin.coat_ring(*level, 0.0) for level in HAUBERK]
    for k, (low, high) in enumerate(zip(HAUBERK, HAUBERK[1:])):
        if low[0] <= z <= high[0]:
            t = (z - low[0]) / (high[0] - low[0])
            return [p.lerp(q, t) for p, q in zip(rings[k], rings[k + 1])]
    raise ValueError(z)


GIRDLE = [
    (0.325, 1.05, [(-0.13, -0.292), (-0.07, -0.332), (0.0, -0.348)]),
    (0.4, 1.1, [(-0.142, -0.314), (-0.08, -0.356), (0.0, -0.374)]),
    (0.475, 1.05, [(-0.15, -0.322), (-0.09, -0.366), (0.0, -0.386)]),
]
GIRDLE_BACK = [10, 11, 0, 1, 2, 3, 4, 5, 6, 7]
GEM_FACES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 13, 14]
CLASP = 0.4


def girdle():
    with bone('hips'):
        girdle_parts()


def girdle_parts():
    rings = []
    for z, grow, front in GIRDLE:
        coat = hauberk_at(z)
        ring = [V(grow * coat[k].x, grow * coat[k].y, z) for k in GIRDLE_BACK]
        ring += [V(x, y, z) for x, y in front] + [mirror(V(x, y, z)) for x, y in reversed(front[:-1])]
        rings.append(ring)
    verts, faces, _ = loft(rings)
    part('girdle', verts, faces, M['trim'], inside=lambda c: V(0, -0.06 if c.y < -0.22 else 0.0, c.z))

    middle, n = rings[1], len(rings[1])
    for k in GEM_FACES:
        a, b = middle[k], middle[(k + 1) % n]
        at = (a + b) / 2
        out = V(b.y - a.y, a.x - b.x, 0).normalized()
        if out.dot(V(at.x, at.y + 0.06, 0)) < 0:
            out = -out
        cone(f'setting-{k}', at - 0.004 * out, at + 0.012 * out, 0.04, M['trim'], n=4, back=None)
        cone(f'gem-{k}', at + 0.004 * out, at + 0.032 * out, 0.024, M['gem'], n=4, back=None)

    at, out = V(0, -0.376, CLASP), V(0, -1, 0)
    cone('clasp', at, at + 0.024 * out, 0.07, M['trim'], n=6, phase=30, squash=0.9, back=at - 0.008 * out)
    cone('clasp-gem', at + 0.014 * out, at + 0.054 * out, 0.032, M['gem'], n=4, back=None)


N_MANTLE = 15
MANTLE = [
    (0.6, 0.418, 0.292, 0.025, 38, 0.02),
    (0.69, 0.412, 0.29, 0.025, 36, 0.0),
    (0.75, 0.306, 0.228, 0.025, 30, 0.0),
    (0.79, 0.172, 0.152, 0.025, 26, 0.0),
]
MANTLE_DROP = 0.024
MANTLE_RISE = 0.03


def mantle_ring(z, rx, ry, cy, gap, fold):
    ring = []
    for i in range(N_MANTLE):
        a = math.radians(-90 + gap + (360 - 2 * gap) * i / (N_MANTLE - 1))
        k = 1 + (fold / ry if i % 2 else 0.0)
        drop = MANTLE_DROP if fold and i % 2 else 0.0
        rise = MANTLE_RISE * (1 + math.sin(a)) / 2 if fold else 0.0
        ring.append(V(k * rx * math.cos(a), cy + k * ry * math.sin(a), z - drop + rise))
    return ring


def mantle():
    with bone('spine'):
        mantle_parts()


def mantle_parts():
    rings = [mantle_ring(*level) for level in MANTLE]
    verts, faces, _ = loft(rings, closed=False)
    part('mantle', verts, faces, M['coat'], inside=V(0, 0.025, 0.62))
    for s in (-1, 1):
        edge = mantle_ring(*MANTLE[1])[0 if s < 0 else -1]
        at = edge + V(0, -0.004, -0.01)
        cone(f'brooch-{s}', at, at + V(0, -0.022, 0), 0.03, M['gold'], n=6, back=at + V(0, 0.01, 0))


CROWN_BAND = [(1.018, 0.012), (1.046, 0.022), (1.074, 0.014)]
CROWN_Y = 0.02
POINTS = 7
POINT_RISE = 0.08
POINT_FLARE = 0.014
POINT_WIDTH = 0.03
STAR_GEM = 0.016


def skull_at(z):
    rings = [balin.head_ring(h, half) for h, half in balin.HEAD]
    for k, ((low, _), (high, _)) in enumerate(zip(balin.HEAD, balin.HEAD[1:])):
        if low <= z <= high:
            t = (z - low) / (high - low)
            return [p.lerp(q, t) for p, q in zip(rings[k], rings[k + 1])]
    raise ValueError(z)


def at_angle(ring, centre, degrees):
    d = V(math.cos(math.radians(degrees)), math.sin(math.radians(degrees)), 0)
    for a, b in zip(ring, ring[1:] + ring[:1]):
        e, w = b - a, a - centre
        det = d.x * -e.y - d.y * -e.x
        if abs(det) < 1e-9:
            continue
        t = (w.x * -e.y - w.y * -e.x) / det
        u = (d.x * w.y - d.y * w.x) / det
        if t > 0 and 0 <= u <= 1:
            return a.lerp(b, u)
    raise ValueError(degrees)


def crown():
    band = []
    for z, proud in CROWN_BAND:
        band.append([p + proud * V(p.x, p.y - CROWN_Y, 0).normalized() for p in skull_at(z)])
    verts, faces, _ = loft(band)
    part('crown', verts, faces, M['gold'], inside=lambda c: V(0, CROWN_Y, c.z))

    top, centre = band[-1], V(0, CROWN_Y, 0)
    for k in range(POINTS):
        degrees = -90 + 360 * k / POINTS
        foot = at_angle(top, centre, degrees)
        out = V(foot.x - centre.x, foot.y - centre.y, 0).normalized()
        along = V(-out.y, out.x, 0)
        tip = foot + V(0, 0, POINT_RISE) + POINT_FLARE * out
        verts = [foot - POINT_WIDTH * along - 0.004 * out, foot + POINT_WIDTH * along - 0.004 * out,
                 foot - 0.026 * out, tip]
        faces = [(0, 1, 3), (1, 2, 3), (2, 0, 3)]
        part(f'point-{k}', verts, faces, M['gold'], inside=foot - 0.012 * out + V(0, 0, 0.02))
        cone(f'star-{k}', tip - V(0, 0, 0.006), tip + V(0, 0, 0.032), STAR_GEM, M['gem'], n=4,
             phase=45 + degrees, back=tip - V(0, 0, 0.024))


BEARD_END = [(0.07, -0.212, 0.27), (0.068, -0.26, 0.2), (0.066, -0.288, 0.168), (0.045, -0.29, 0.19),
             (0.022, -0.292, 0.24), (0.0, -0.3, 0.29)]


FLAG_BONES = {'flag': ('hand_l', 'flag_bar', 'flag_foot'), 'flag_tail': ('flag', 'flag_fold', 'flag_end')}
FLAG_FOLD_U = 0.25


def cloth(p):
    if p.z > balin.FLAG_ROWS[0] - 0.01:
        return 'hand_l'
    return 'flag_tail' if p.x - balin.POLE.x > FLAG_FOLD_U else 'flag'


def flag_joints():
    top, middle, foot = balin.FLAG_ROWS
    for name, u, z in (('flag_bar', balin.FLAG_TAIL / 2, top), ('flag_foot', balin.FLAG_TAIL / 2, foot),
                       ('flag_fold', balin.FLAG_U[2], middle), ('flag_end', balin.FLAG_TAIL, foot)):
        joint(name, balin.POLE + V(u, 0, z))


def lord():
    rig = balin.build(girdle=girdle, coat=hauberk, dress=dress, mantle=mantle, crown=crown,
                      beard_rows=balin.BEARD_ROWS[:-1] + [BEARD_END], cloth=cloth)
    flag_joints()
    rig.bones.update(FLAG_BONES)
    rig.specs = hung(rig.specs, CLOTHS, TAILS)
    return rig


def main():
    moment = stance(lord)
    rig = lord()
    finish('balin-3', budget=BOOK_BUDGET, rig=rig.booked(moment, adjust=lord_of_moria))


if __name__ == '__main__':
    main()
