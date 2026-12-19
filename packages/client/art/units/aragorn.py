import math
import os
import sys

from mathutils import Matrix, Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from clips import Body, Keys, arc, braced, fit, grounded
from kit import (
    BOOTS,
    CLOTH,
    EYES,
    STEEL,
    UNIT_BUDGET,
    WOOD,
    V,
    bent_tube,
    bone,
    box,
    cone,
    ellipse,
    finish,
    loft,
    material,
    part,
    reset,
    segment,
    team_material,
    trim_material,
    tube,
)
from rig import MAX_BYTES, Clip, Rig, hold, joint

SKIN = 0xC48C6C
HAIR = 0x332D28
COAT = 0x3A2E24
JERKIN = 0x5B5A40
LEATHER = 0x6B4A2E
SABLE = 0x2B2B30
MITHRIL = 0xE3E5E7
FULLER = 0x7F8A95
LINING = 0x1A1714
SCABBARD = 0x221D19
STRAP = 0x2C231C
GRIP = 0x3B2A1E

M = {}


def make_materials():
    M.update(
        team=team_material(),
        lining=material('lining', LINING, roughness=0.95),
        coat=material('coat', COAT, roughness=0.8),
        jerkin=material('jerkin', JERKIN, roughness=0.9),
        sable=material('sable', SABLE, roughness=0.9),
        mithril=material('mithril', MITHRIL, roughness=0.45, metallic=0.1),
        steel=material('steel', STEEL, roughness=0.5, metallic=0.1),
        fuller=material('fuller', FULLER, roughness=0.45, metallic=0.1),
        skin=material('skin', SKIN, roughness=0.85),
        hair=material('hair', HAIR, roughness=0.9),
        leather=material('leather', LEATHER, roughness=0.85),
        bracer=material('bracer', LEATHER, roughness=0.8),
        strap=material('strap', STRAP, roughness=0.85),
        scabbard=material('scabbard', SCABBARD, roughness=0.75),
        grip=material('grip', GRIP, roughness=0.9),
        boots=material('boots', BOOTS, roughness=0.9),
        cloth=material('cloth', CLOTH, roughness=0.9),
        wood=material('wood', WOOD, roughness=0.85),
        eyes=material('eyes', EYES, roughness=0.6),
        trim=trim_material(),
    )


def flat(name, points, faces, mat, normal, lift=0.0):
    normal = Vector(normal).normalized()
    verts = [Vector(p) + lift * normal for p in points]
    return part(name, verts, faces, mat, outward=normal)


def mirror(p):
    return V(-p.x, p.y, p.z)


def strand(name, root, tip, width, out, bulge=0.0, ridge=0.012):
    root, tip, out = Vector(root), Vector(tip), Vector(out).normalized()
    side = out.cross(tip - root).normalized()
    middle = root.lerp(tip, 0.45) + bulge * out
    verts = [root, middle - width * side, middle + ridge * out, middle + width * side, tip]
    faces = [(0, 1, 2), (0, 2, 3), (1, 4, 2), (2, 4, 3)]
    return part(name, verts, faces, M['hair'], outward=out)


R_HIP, R_ANKLE, R_YAW = V(-0.092, 0.02, 0.66), V(-0.155, 0.075, 0.11), -12
L_HIP, L_ANKLE, L_YAW = V(0.092, -0.005, 0.66), V(0.15, -0.08, 0.11), 10

FOOT = [
    (0.0, [(0.074, -0.016), (0.062, 0.082), (0.056, -0.172)]),
    (0.07, [(0.074, -0.008), (0.064, 0.084), (0.056, -0.132)]),
    (0.17, [(0.068, 0.004), (0.06, 0.068), (0.054, -0.054)]),
]
SHAFT = [(0.27, 0.07), (0.39, 0.078)]
CUFF = [(0.345, 0.086), (0.435, 0.103)]
STRAP_BAND = [(0.372, 0.096), (0.398, 0.099)]
KNEE_Z, KNEE_AHEAD = 0.385, 0.012


def leg(side, hip, ankle, yaw):
    s = side[0]
    out = 1 if hip.x > 0 else -1
    turn = Matrix.Rotation(math.radians(yaw), 3, 'Z')
    at = V(ankle.x, ankle.y, 0)
    up = hip - ankle

    def axis(z):
        return ankle + up * ((z - ankle.z) / up.z) if z > ankle.z else V(at.x, at.y, z)

    def around(z, r, n=6, phase=0.0):
        c = axis(z)
        return [c + turn @ V(r * math.cos(a), r * math.sin(a), 0)
                for a in (math.radians(phase + 360 * i / n) for i in range(n))]

    rings = []
    for z, (side_, heel, toe) in FOOT:
        outline = [side_, heel, (-heel[0], heel[1]), (-side_[0], side_[1]), (-toe[0], toe[1]), toe]
        rings.append([at + turn @ V(x, y, z) for x, y in outline])
    rings += [around(z, r) for z, r in SHAFT]
    with bone(f'foot_{s}'):
        verts, faces, _ = loft(rings[:3])
        part(f'boot-{side}', verts, faces, M['boots'], inside=lambda c: axis(c.z))
    with bone(f'shin_{s}'):
        verts, faces, _ = loft(rings[2:])
        part(f'shaft-{side}', verts, faces, M['boots'], inside=lambda c: axis(c.z))
        verts, faces, _ = loft([around(z, r, 6, 30) for z, r in CUFF])
        part(f'cuff-{side}', verts, faces, M['leather'], inside=lambda c: axis(c.z))
        verts, faces, _ = loft([around(z, r, 6, 30) for z, r in STRAP_BAND])
        part(f'strap-{side}', verts, faces, M['strap'], inside=lambda c: axis(c.z))
        outward = turn @ V(out, 0, 0)
        middle = axis(0.385) + 0.1 * outward
        box(f'boot-buckle-{side}', middle, [outward, V(0, 0, 1), outward.cross(V(0, 0, 1))], (0.006, 0.018, 0.016),
            M['trim'])
    with bone(f'thigh_{s}'):
        tube(f'thigh-{side}', hip, axis(0.37), [(0, 0.094), (1, 0.072)], M['cloth'])
    joint(f'hip_{s}', hip)
    joint(f'knee_{s}', axis(KNEE_Z) + KNEE_AHEAD * (turn @ V(0, -1, 0)))
    joint(f'ankle_{s}', ankle)
    joint(f'toe_{s}', at + turn @ V(0, -0.15, 0.03))


def legs():
    leg('right', R_HIP, R_ANKLE, R_YAW)
    leg('left', L_HIP, L_ANKLE, L_YAW)


SKIRT = [
    (0.725, 0.171, 0.127, -0.004, 10, 0.0),
    (0.645, 0.2, 0.154, 0.0, 12, 0.006),
    (0.5, 0.246, 0.202, 0.01, 18, 0.014),
    (0.335, 0.284, 0.246, 0.016, 27, 0.022),
]
N_SKIRT = 13
BELT = [(0.7, 0.181, 0.136, -0.004), (0.762, 0.184, 0.138, -0.004)]
BELT_DROP = 0.018
CHEST = [
    (0.73, 0.17, 0.125, -0.004),
    (0.89, 0.228, 0.158, -0.01),
    (0.985, 0.222, 0.138, 0.0),
    (1.0, 0.07, 0.066, 0.01),
]
CHEST_OPEN = [{8}, {7, 8, 9}, {7, 8, 9}]
PELVIS, WAIST = V(0, 0.0, 0.64), V(0, -0.004, 0.73)


def skirt_ring(z, rx, ry, cy, gap, fold, hem=False):
    ring = []
    for i in range(N_SKIRT):
        a = math.radians(-90 + gap + (360 - 2 * gap) * i / (N_SKIRT - 1))
        k = 1 + (fold / ry if i % 2 else 0)
        drop = 0.03 * (1 + math.sin(a)) / 2 + (0.012 if i % 2 else 0) if hem else 0.0
        ring.append(V(k * rx * math.cos(a), cy + k * ry * math.sin(a), z - drop))
    return ring


def belt_drop(p):
    return p - V(0, 0, BELT_DROP * p.x / 0.18)


def torso():
    rings = [skirt_ring(*level, hem=k == len(SKIRT) - 1) for k, level in enumerate(SKIRT)]
    verts, faces, _ = loft(rings, closed=False)
    with bone('hips'):
        part('skirt', verts, faces, M['coat'], inside=lambda c: V(0, 0.01, c.z))
        apron = [[V(x, -0.128 - 0.01 * (1 - abs(x) / 0.07), z) for x in (-0.07, 0.0, 0.07)] for z in (0.72, 0.565)]
        apron[1][1] = apron[1][1] - V(0, 0, 0.025)
        verts, faces, _ = loft(apron, closed=False)
        part('apron', verts, faces, M['jerkin'], outward=V(0, -1, 0))

        rings = [[belt_drop(p) for p in ellipse(0, cy, z, rx, ry, 12, 15)] for z, rx, ry, cy in BELT]
        verts, faces, _ = loft(rings)
        part('belt', verts, faces, M['leather'], inside=lambda c: V(0, 0, c.z))
        axes = [V(0, -1, 0), V(1, 0, 0), V(0, 0, 1)]
        box('buckle', V(0, -0.142, 0.731), axes, (0.012, 0.03, 0.034), M['trim'], 0.75)
        scabbard()
        pouch()

    rings = [ellipse(0, cy, z, rx, ry, 12, 15) for z, rx, ry, cy in CHEST]
    verts, faces, bands = loft(rings)
    face_mats = [1 if k % 12 in CHEST_OPEN[b] else 0 for k, b in enumerate(bands)]
    with bone('spine'):
        part('chest', verts, faces, [M['coat'], M['jerkin']], face_mats, inside=lambda c: V(0, 0, c.z))
    joint('pelvis', PELVIS)
    joint('waist', WAIST)


SCABBARD_MOUTH, SCABBARD_CHAPE = V(0.205, -0.02, 0.69), V(0.355, 0.11, 0.33)


def scabbard():
    along = (SCABBARD_CHAPE - SCABBARD_MOUTH).normalized()
    flat_way = V(0, 0, 1).cross(along).normalized()
    sheath = [(0.0, (0.034, 0.016)), (0.86, (0.028, 0.014)), (1.0, (0.012, 0.01))]
    points = [SCABBARD_MOUTH.lerp(SCABBARD_CHAPE, t) for t, _ in sheath]
    bent_tube('scabbard', points, [r for _, r in sheath], M['scabbard'], n=4, phase=0, side=flat_way, start='cap')
    for name, t, length in (('locket', 0.0, 0.05), ('chape', 0.86, 0.14)):
        start = SCABBARD_MOUTH.lerp(SCABBARD_CHAPE, t) - 0.006 * along
        end = start + length * along
        w = 0.039 if t == 0 else 0.032
        tube(name, start, end, [(0, w), (1, w * 0.82)], M['trim'], n=4, phase=45, squash=0.5)


def pouch():
    at = belt_drop(V(-0.165, -0.085, 0.665))
    out = V(-0.7, -0.7, 0).normalized()
    box('pouch', at, [V(0, 0, -1), out.cross(V(0, 0, 1)), out], (0.045, 0.04, 0.022), M['leather'], 0.85)
    box('pouch-flap', at + V(0, 0, 0.028) + 0.012 * out, [V(0, 0, -1), out.cross(V(0, 0, 1)), out],
        (0.018, 0.043, 0.014), M['strap'], 0.9)


HEAD = [
    (1.03, [(0, -0.062), (0.035, -0.058), (0.06, -0.04), (0.076, -0.008), (0.076, 0.03), (0.056, 0.064), (0, 0.078)]),
    (1.09, [(0, -0.126), (0.04, -0.116), (0.08, -0.084), (0.104, -0.03), (0.102, 0.04), (0.072, 0.084), (0, 0.096)]),
    (1.16, [(0, -0.134), (0.042, -0.128), (0.088, -0.1), (0.12, -0.03), (0.12, 0.05), (0.09, 0.096), (0, 0.11)]),
    (1.215, [(0, -0.13), (0.042, -0.128), (0.098, -0.108), (0.128, -0.034), (0.128, 0.052), (0.1, 0.1),
             (0, 0.118)]),
    (1.265, [(0, -0.128), (0.042, -0.11), (0.092, -0.104), (0.13, -0.03), (0.13, 0.056), (0.103, 0.104),
             (0, 0.122)]),
    (1.305, [(0, -0.136), (0.046, -0.134), (0.094, -0.112), (0.13, -0.026), (0.13, 0.058), (0.104, 0.105),
             (0, 0.124)]),
    (1.36, [(0, -0.122), (0.046, -0.117), (0.088, -0.098), (0.125, -0.02), (0.125, 0.06), (0.1, 0.1), (0, 0.12)]),
    (1.405, [(0, -0.08), (0.04, -0.076), (0.07, -0.06), (0.095, -0.005), (0.095, 0.05), (0.075, 0.085), (0, 0.1)]),
]
CROWN = V(0, 0.016, 1.425)
NECK = V(0, 0.01, 1.04)
SKIN_COLUMNS = [set(), set(), {0, 1, 10, 11}, {0, 1, 2, 9, 10, 11}, {0, 1, 2, 9, 10, 11}, {0, 1, 10, 11},
                set()]


def head_ring(z, half):
    left = [V(x, y, z) for x, y in half]
    right = [mirror(p) for p in reversed(left[1:-1])]
    return left + right


def head(crown=None):
    with bone('head'):
        skull()
        face()
        beard()
        hair()
        if crown is not None:
            crown()
    joint('neck', NECK)
    joint('crown', CROWN)


def skull():
    rings = [head_ring(z, half) for z, half in HEAD]
    n = len(rings[0])
    verts, faces, bands = loft(rings)
    face_mats = [0 if k % n in SKIN_COLUMNS[b] else 1 for k, b in enumerate(bands)]
    apex, last = len(verts), (len(rings) - 1) * n
    verts.append(CROWN)
    faces += [(last + i, last + (i + 1) % n, apex) for i in range(n)]
    face_mats += [1] * n
    part('head', verts, faces, [M['skin'], M['hair']], face_mats, inside=V(0, 0.0, 1.22))


def face():
    top, bridge, tip = V(0, -0.132, 1.29), V(0, -0.152, 1.245), V(0, -0.172, 1.204)
    under = V(0, -0.146, 1.188)
    wing, cheek = V(0.027, -0.134, 1.196), V(0.016, -0.13, 1.262)
    verts = [top, bridge, tip, under, wing, cheek, mirror(wing), mirror(cheek)]
    faces = [(0, 5, 1), (5, 4, 1), (1, 4, 2), (4, 3, 2), (0, 1, 7), (7, 1, 6), (1, 2, 6), (6, 2, 3)]
    part('nose', verts, faces, M['skin'], inside=V(0, -0.1, 1.24))

    for s in (-1, 1):
        corners = [V(s * 0.03, -0.122, 1.262), V(s * 0.056, -0.119, 1.274), V(s * 0.082, -0.11, 1.265),
                   V(s * 0.056, -0.121, 1.256)]
        part(f'eye-{s}', corners, [(0, 1, 2, 3)], M['eyes'], outward=V(0, -1, 0))
        brow = [V(s * 0.016, -0.142, 1.29), V(s * 0.058, -0.143, 1.304), V(s * 0.104, -0.118, 1.302),
                V(s * 0.1, -0.124, 1.288), V(s * 0.058, -0.146, 1.291), V(s * 0.02, -0.145, 1.279)]
        part(f'brow-{s}', brow, [(0, 1, 4, 5), (1, 2, 3, 4)], M['hair'], outward=V(0, -1, 0.3))

    tache = [V(0, -0.15, 1.171), V(0.026, -0.147, 1.168), V(0.05, -0.137, 1.146), V(0.058, -0.128, 1.118),
             V(0.04, -0.144, 1.142), V(0, -0.153, 1.153)]
    tache += [mirror(p) for p in tache[1:5]]
    faces = [(0, 1, 4, 5), (1, 2, 4), (2, 3, 4), (0, 5, 9, 6), (6, 9, 7), (7, 9, 8)]
    part('moustache', tache, faces, M['hair'], outward=V(0, -1, 0))


BEARD = [
    [(0.124, -0.034, 1.25), (0.11, -0.09, 1.19), (0.074, -0.124, 1.142), (0.04, -0.14, 1.126), (0, -0.144, 1.122)],
    [(0.129, -0.03, 1.17), (0.114, -0.092, 1.11), (0.078, -0.13, 1.08), (0.04, -0.149, 1.07), (0, -0.153, 1.066)],
    [(0.104, 0.008, 1.088), (0.09, -0.052, 1.05), (0.064, -0.094, 1.034), (0.032, -0.114, 1.028), (0, -0.118, 1.026)],
]


def beard():
    rings = []
    for row in BEARD:
        left = [V(*p) for p in row]
        rings.append([mirror(p) for p in left] + left[-2::-1])
    verts, faces, _ = loft(rings, closed=False)
    part('beard', verts, faces, M['hair'], inside=V(0, -0.02, 1.16))


HAIR_CAP = (60, 15, [
    (1.4, 0.07, 0.066, 0.014, 0.0, 0.0),
    (1.315, 0.152, 0.142, 0.012, 0.012, 0.0),
    (1.205, 0.158, 0.15, 0.018, 0.008, 0.035),
])
HAIR_FALL = (78, 13, [
    (1.28, 0.142, 0.13, 0.014, 0.0, 0.0),
    (1.15, 0.168, 0.156, 0.02, 0.014, 0.0),
    (1.035, 0.17, 0.16, 0.026, 0.01, 0.04),
])
CAP_FRONT_RISE = 0.07
FALL_BACK_RISE = 0.05


def hair_ring(z, rx, ry, cy, ridge, ragged, start, n, last):
    ring = []
    for i in range(n):
        phi = math.radians(start + (360 - 2 * start) * i / (n - 1))
        out = 1 + (ridge / rx if i % 2 else -0.3 * ridge / rx)
        front = max(0.0, math.cos(phi))
        tip = (ragged * (0.6 + 0.4 * ((i * 7) % 5) / 4) if i % 2 else -0.25 * ragged) if last else 0.0
        lift = CAP_FRONT_RISE * front if start < 70 and last else 0.0
        if start >= 70 and last:
            lift = FALL_BACK_RISE * max(0.0, -math.cos(phi)) ** 2
        ring.append(V(out * rx * math.sin(phi), cy - out * ry * math.cos(phi), z - tip + lift))
    return ring


def hair_layer(name, spec):
    start, n, levels = spec
    rings = [hair_ring(*level, start, n, k == len(levels) - 1) for k, level in enumerate(levels)]
    verts, faces, _ = loft(rings, closed=False)
    part(name, verts, faces, M['hair'], inside=lambda c: V(0, 0.01, min(c.z, 1.3)))


def hair():
    hair_layer('hair-fall', HAIR_FALL)
    hair_layer('hair-cap', HAIR_CAP)
    for s in (-1, 1):
        for k, (root, tip, width, bulge) in enumerate((
            (V(s * 0.035, -0.094, 1.382), V(s * 0.142, -0.082, 1.14), 0.036, 0.045),
            (V(s * 0.08, -0.07, 1.378), V(s * 0.166, -0.03, 1.06), 0.04, 0.05),
            (V(s * 0.012, -0.1, 1.38), V(s * 0.082, -0.128, 1.322), 0.026, 0.012),
        )):
            strand(f'lock-{s}-{k}', root, tip, width, V(s * 0.9, -0.45, 0.3), bulge=bulge)


def mantle():
    with bone('spine'):
        shoulders()
        hood()


MANTLE = [
    (0.885, 0.296, 0.204, 0.008, 22, 0.02),
    (0.955, 0.305, 0.21, 0.008, 18, 0.0),
    (1.015, 0.22, 0.165, 0.01, 14, 0.0),
    (1.065, 0.104, 0.098, 0.012, 11, 0.0),
]
N_MANTLE = 13


def mantle_ring(z, rx, ry, cy, gap, fold, rise):
    ring = []
    for i in range(N_MANTLE):
        a = math.radians(-90 + gap + (360 - 2 * gap) * i / (N_MANTLE - 1))
        k = 1 + (fold / ry if i % 2 else 0)
        lift = rise * (1 + math.sin(a)) / 2 - (0.018 if fold and i % 2 else 0)
        ring.append(V(k * rx * math.cos(a), cy + k * ry * math.sin(a), z + lift))
    return ring


def shoulders():
    rises = [0.02, 0.02, 0.035, 0.03]
    rings = [mantle_ring(*level, rise) for level, rise in zip(MANTLE, rises)]
    verts, faces, _ = loft(rings, closed=False)
    part('mantle', verts, faces, M['team'], inside=V(0, 0.01, 0.9))
    at = V(0, -0.102, 1.05)
    cone('clasp', at, at + V(0, -0.02, 0.004), 0.022, M['trim'], n=6, phase=90, back=at + V(0, 0.012, 0))


HOOD = [
    (V(0, 0.122, 1.104), V(0.108, 0.03, 1.08), 2.0),
    (V(0, 0.2, 1.062), V(0.124, 0.046, 1.07), 2.0),
    (V(0, 0.272, 1.094), V(0.142, 0.062, 1.082), 2.0),
    (V(0, 0.3, 1.044), V(0.172, 0.088, 1.05), 1.7),
    (V(0, 0.312, 0.95), V(0.2, 0.172, 0.948), 1.6),
    (V(0, 0.29, 0.852), V(0.13, 0.228, 0.866), 1.5),
]
HOOD_PEAK = V(0, 0.262, 0.74)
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
    part('hood', verts, faces, [M['team'], M['lining']], face_mats, inside=V(0, 0.12, 0.98))


def cloak():
    with bone('cape'):
        folds()
    joint('cape_top', V(0, 0.19, 0.94))
    joint('cape_hem', V(0, 0.32, 0.3))


CLOAK = [
    (0.94, 0.94, 0.27, 0.178, 0.02, 24, 0.0),
    (0.74, 0.75, 0.288, 0.214, 0.018, 17, 0.024),
    (0.52, 0.54, 0.31, 0.252, 0.02, 10, 0.038),
    (0.29, 0.33, 0.338, 0.29, 0.025, 5, 0.054),
]
N_CLOAK = 13


def folds():
    rings = []
    for k, (middle, edge, rx, ry, cy, spread, fold) in enumerate(CLOAK):
        ring = []
        for i in range(N_CLOAK):
            a = math.radians(spread + (180 - 2 * spread) * i / (N_CLOAK - 1))
            ridge = i % 2
            r = 1 + (fold / ry if ridge else -0.35 * fold / ry)
            z = edge + (middle - edge) * math.sin(a) ** 2
            if k == len(CLOAK) - 1:
                z -= 0.01 if ridge else -0.004
            ring.append(V(r * rx * math.cos(a), cy + r * ry * math.sin(a), z))
        rings.append(ring)
    verts, faces, _ = loft(rings, closed=False)
    part('cloak', verts, faces, M['team'], inside=lambda c: V(0, 0, c.z))


R_SHOULDER, R_ELBOW = V(-0.215, 0.015, 0.955), V(-0.38, 0.0, 1.1)
R_WRIST, R_FIST = V(-0.485, -0.04, 1.26), V(-0.503, -0.046, 1.3)
L_SHOULDER, L_ELBOW = V(0.215, 0.015, 0.955), V(0.325, 0.04, 0.76)
POLE = V(0.375, -0.12, 0.0)
L_FIST = V(POLE.x, POLE.y, 0.87)
L_WRIST = L_FIST + (L_ELBOW - L_FIST).normalized() * 0.045


def arm(side, shoulder, elbow, wrist, fist, grip):
    s = side[0]
    with bone(f'upper_arm_{s}'):
        tube(f'sleeve-{side}', shoulder, elbow, [(0, 0.08), (0.5, 0.074), (1.1, 0.066)], M['coat'])
    with bone(f'forearm_{s}'):
        tube(f'forearm-{side}', elbow, wrist, [(-0.15, 0.06), (0.45, 0.064)], M['coat'])
        tube(f'bracer-{side}', elbow, wrist, [(0.36, 0.072), (0.7, 0.074), (1.02, 0.066)], M['bracer'], phase=30)
    with bone(f'hand_{s}'):
        hand(side, fist, grip, wrist - elbow)
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', elbow)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', fist)


FIST = [(-0.05, -0.05), (0.028, -0.056), (0.054, -0.024), (0.05, 0.042), (0.018, 0.056), (-0.05, 0.05)]


def hand(side, fist, grip, forearm):
    along = Vector(grip).normalized()
    ahead = (forearm - forearm.dot(along) * along).normalized()
    palm = ahead.cross(along)
    if palm.x * fist.x > 0:
        palm = -palm
    rings = [[fist + h * along + a * ahead + p * palm for a, p in FIST] for h in (-0.057, 0.057)]
    verts, faces, _ = loft(rings)
    faces += [(0, 1, 2, 3, 4, 5), (6, 7, 8, 9, 10, 11)]
    part(f'fist-{side}', verts, faces, M['skin'], inside=fist)
    base = fist - 0.032 * ahead + 0.048 * palm + 0.03 * along
    end = fist + 0.036 * ahead + 0.058 * palm + 0.044 * along
    way = (end - base).normalized()
    box(f'thumb-{side}', base.lerp(end, 0.5), [way, along, palm], ((end - base).length / 2, 0.015, 0.014), M['skin'],
        0.75)


SWORD = V(-0.05, -0.08, 1.0).normalized()
GUARD = 0.075
BLADE_LENGTH = 0.64
BLADE = [(0.0, 0.038, 0.012, 0.011), (0.74, 0.032, 0.0095, 0.009), (0.86, 0.022, 0.004, 0.007)]


def anduril():
    with bone('hand_r'):
        point, edge = blade()
        hilt()
    arm('right', R_SHOULDER, R_ELBOW, R_WRIST, R_FIST, SWORD)
    hold('r', R_FIST, point, point + 0.1 * edge)


def sword_frame():
    along = SWORD
    across = along.cross(V(0, 1, 0)).normalized()
    return along, across, across.cross(along)


def blade():
    along, across, thick = sword_frame()
    guard = R_FIST + GUARD * along

    def section(t, w, f, d):
        c = guard + t * BLADE_LENGTH * along
        return [c + w * across, c + f * across + d * thick, c - f * across + d * thick, c - w * across,
                c - f * across - d * thick, c + f * across - d * thick]

    rings = [section(*s) for s in BLADE]
    verts, faces, _ = loft(rings)
    face_mats = [1 if k % 6 in (1, 4) else 0 for k in range(len(faces))]
    tip = guard + BLADE_LENGTH * along
    verts.append(tip)
    last = (len(rings) - 1) * 6
    faces += [(last + i, last + (i + 1) % 6, len(verts) - 1) for i in range(6)]
    face_mats += [0] * 6
    part('blade', verts, faces, [M['steel'], M['fuller']], face_mats,
         inside=lambda c: guard + (c - guard).dot(along) * along)
    return tip, across


def hilt():
    along, across, thick = sword_frame()
    guard = R_FIST + GUARD * along
    arms = [guard + s * 0.068 * across + 0.004 * along for s in (-1, 1)]
    tips = [guard + s * 0.112 * across + 0.042 * along for s in (-1, 1)]
    points = [tips[0], arms[0], guard, arms[1], tips[1]]
    radii = [(0.009, 0.008), (0.014, 0.011), (0.02, 0.014), (0.014, 0.011), (0.009, 0.008)]
    ends = [tip + 0.016 * (tip - arm).normalized() for tip, arm in zip(tips, arms)]
    bent_tube('guard', points, radii, M['trim'], n=4, phase=45, side=thick, start=ends[0], end=ends[1])
    tube('grip', R_FIST - 0.07 * along, guard, [(0, 0.017), (1, 0.015)], M['grip'])
    knob = R_FIST - 0.082 * along
    cone('pommel', knob, knob - 0.024 * along, 0.024, M['trim'], n=6, back=knob + 0.016 * along)


POLE_TOP = 1.93
BAR = 1.85
FLAG = [-0.19, -0.135, 0.0, 0.135, 0.19]
FLAG_ROWS = [1.85, 1.66, 1.48]
FLAG_HEM = [1.31, 1.335, 1.37, 1.335, 1.31]
FLAG_FOLD = [0.035, 0.0, 0.0, 0.0, 0.035]
FLAG_Y = POLE.y - 0.028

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
TREE_AT, TREE_SIZE = (0.0, 1.38), (0.2, 0.25)

STAR = [(0.0, 1.0), (0.28, 0.0), (0.0, -1.0), (-0.28, 0.0), (1.0, 0.0), (0.0, 0.28), (-1.0, 0.0), (0.0, -0.28)]
STAR_FACES = [(0, 1, 2), (0, 2, 3), (4, 5, 6), (4, 6, 7)]
STARS_AT, STARS_RADIUS, STAR_SIZE = (0.0, 1.57), 0.135, 0.021

CROWN_OUTLINE = [(-0.046, 1.742), (0.046, 1.742), (0.052, 1.787), (0.034, 1.768), (0.022, 1.8), (0.01, 1.773),
                 (0.0, 1.826), (-0.01, 1.773), (-0.022, 1.8), (-0.034, 1.768), (-0.052, 1.787)]
CROWN_HUB = (0.0, 1.758)


def standard(flag=None):
    with bone('hand_l'):
        (flag or banner)()
    arm('left', L_SHOULDER, L_ELBOW, L_WRIST, L_FIST, V(0, 0, 1))
    top = POLE + V(0, 0, POLE_TOP)
    hold('l', L_FIST, top, top + V(0, -0.1, 0))


def emblem():
    (tx, tz), (tw, th) = TREE_AT, TREE_SIZE
    shapes = [('tree', [(tx + tw * u, tz + th * v) for u, v in TREE_POINTS], TREE_FACES)]
    for k in range(7):
        a = math.radians(18 + 144 * k / 6)
        cx, cz = STARS_AT[0] + STARS_RADIUS * math.cos(a), STARS_AT[1] + STARS_RADIUS * math.sin(a)
        size = STAR_SIZE * (1.2 if k == 3 else 1.0)
        shapes.append((f'star-{k}', [(cx + size * u, cz + size * v) for u, v in STAR], STAR_FACES))
    outline = [CROWN_HUB] + CROWN_OUTLINE
    n = len(CROWN_OUTLINE)
    shapes.append(('crown', outline, [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)]))
    return shapes


def banner():
    tube('pole', POLE, POLE + V(0, 0, POLE_TOP), [(0, 0.021), (1, 0.018)], M['wood'])
    top = POLE + V(0, 0, POLE_TOP)
    ring = segment(top, top + V(0, 0, 1), [(0, 0.032)], 4, 0)[0]
    verts = ring + [top + V(0, 0, 0.1), top - V(0, 0, 0.03)]
    faces = [(i, (i + 1) % 4, 4) for i in range(4)] + [(i, (i + 1) % 4, 5) for i in range(4)]
    part('finial', verts, faces, M['trim'], inside=top + V(0, 0, 0.02))
    tube('bar', POLE + V(-0.2, -0.012, BAR), POLE + V(0.2, -0.012, BAR), [(0, 0.014), (1, 0.014)],
         M['wood'], n=4, phase=45)

    rows = [[V(POLE.x + u, FLAG_Y + f, z) for u, f in zip(FLAG, FLAG_FOLD)] for z in FLAG_ROWS]
    rows.append([V(POLE.x + u, FLAG_Y + f, z) for u, f, z in zip(FLAG, FLAG_FOLD, FLAG_HEM)])
    verts, faces, _ = loft(rows, closed=False)
    part('banner', verts, faces, M['sable'], outward=V(0, -1, 0))

    for side, lift, normal in (('front', -0.004, V(0, -1, 0)), ('back', 0.004, V(0, 1, 0))):
        for name, points, faces in emblem():
            placed = [V(POLE.x + u, FLAG_Y + lift, z) for u, z in points]
            flat(f'{name}-{side}', placed, faces, M['mithril'], normal)


def sword_cut(rig, rally=False):
    b = Body(rig)
    hit = rig.timing.release if rally else rig.timing.strike
    end = hit + (18 if rally else 15)
    k = Keys()
    k.key(0, **b.still())

    def blade_at(at, angle, yaw, tilt, roll=0):
        axis, edge = arc(angle, yaw, tilt)
        aim = rig.aim('r', axis, edge.lerp(edge.cross(axis), roll))
        return b.arm('r', V(*at), aim, (0.85, 0.25, -0.65), world=1.0)

    k.key(hit - 4, **blade_at((-0.41, 0.06, 1.25), -38 if rally else -22, 5, -24, 0.45),
          hips=V(-2, 0, -6), spine=V(-6, 0, -14), head=V(5, 0, 13), cape=V(-5, 0, 0))
    k.key(hit - 2, 'in', **blade_at((-0.4, -0.17, 1.23), 21, 8, -27, 0.2),
          hips=V(1, 0, 2), spine=V(0, 0, -3), head=V(1, 0, 4))
    k.key(hit - 1, 'linear', **blade_at((-0.32, -0.36, 1.13), 54, 11, -30))
    k.key(hit, 'linear', **blade_at((-0.21, -0.48, 0.96), 90, 14, -30),
          hips=V(3, 0, 6), spine=V(9, 0, 12), head=V(-7, 0, -11), cape=V(8, 0, 0))
    k.key(hit + 3, 'out', **blade_at((-0.12, -0.43, 0.78), 119, 17, -30),
          spine=V(12, 0, 17), head=V(-9, 0, -14), cape=V(12, 0, 0))
    k.key(hit + 6, **blade_at((-0.15, -0.41, 0.77), 121, 15, -27))
    k.key(hit + 9, **blade_at((-0.34, -0.27, 0.88), 92, 12, -22, 0.25),
          hips=V(1, 0, 2), spine=V(6, 0, 5), head=V(-3, 0, -4), cape=V(4, 0, 0))
    k.key(hit + 12, 'linear', **blade_at((-0.44, -0.16, 1.09), 37, 10, -14, 0.62))
    k.key(end, **b.still())
    if rally:
        k.key(hit + 15, 'linear', **blade_at((-0.35, -0.09, 1.34), -5, 0, -6, 1),
              spine=V(-7, 0, -3), head=V(-9, 0, 0), cape=V(5, 0, 0))
        return Clip(end, grounded(rig, k), marks={'height': hit})
    return braced(rig, Clip(end, k, marks={'strike': hit}))


CLIPS = fit({
    'move': ('run', {'heavy': 0.3, 'lean': 10.0}),
    'attack': sword_cut,
    'cast': lambda rig: sword_cut(rig, rally=True),
    'stun': ('dazed', {'low': 1.0}),
    'death': ('knees', {}),
}, pole='l', between=True)


def build(spaulders=None, crown=None, flag=None):
    reset()
    make_materials()
    legs()
    torso()
    head(crown)
    mantle()
    cloak()
    anduril()
    standard(flag)
    if spaulders is not None:
        spaulders()
    return Rig(bones={'cape': ('spine', 'cape_top', 'cape_hem')}, clips=CLIPS, max_bytes=MAX_BYTES['large'])


def main():
    finish('aragorn', budget=2 * UNIT_BUDGET, rig=build())


if __name__ == '__main__':
    main()
