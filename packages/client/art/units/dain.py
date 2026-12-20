import importlib
import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from clips import both_hands, fit, hanging
from kit import (
    CLOTH,
    EYES,
    LEATHER,
    STEEL,
    WOOD,
    V,
    bent_tube,
    bone,
    ellipse,
    finish,
    lean,
    loft,
    material,
    mirror,
    newell,
    part,
    reset,
    segment,
    strand,
    team_material,
    trim_material,
    tube,
    wind,
)
from rig import Rig, hold, joint

gimli = importlib.import_module('gimli')
buckle, hand, outline, ring_band, rivet = gimli.buckle, gimli.hand, gimli.outline, gimli.ring_band, gimli.rivet

BEARD = 0xA8442A
SKIN = 0xCF9878
IRON = 0x62666C
PLATE = 0x777D86
DARK = 0x3A3A36
GOLD = 0xC9A23A
STRAP = 0x3B2A1F
SOLE = 0x211915

M = {}


def make_materials():
    M.update(
        team=team_material(),
        mail=material('mail', DARK, roughness=0.8, metallic=0.05),
        iron=material('iron', IRON, roughness=0.55, metallic=0.12),
        plate=material('plate', PLATE, roughness=0.45, metallic=0.12),
        steel=material('steel', STEEL, roughness=0.5, metallic=0.1),
        gold=material('gold', GOLD, roughness=0.5, metallic=0.1),
        trim=trim_material(),
        beard=material('beard', BEARD, roughness=0.9),
        skin=material('skin', SKIN, roughness=0.85),
        leather=material('leather', LEATHER, roughness=0.85),
        strap=material('strap', STRAP, roughness=0.85),
        sole=material('sole', SOLE, roughness=0.9),
        cloth=material('cloth', CLOTH, roughness=0.9),
        wood=material('wood', WOOD, roughness=0.85),
        eyes=material('eyes', EYES, roughness=0.6),
    )
    gimli.M.update(M)


def chamfered(u, v, half_u, half_v, cut=0.3):
    corners = [(1, cut), (cut, 1), (-cut, 1), (-1, cut), (-1, -cut), (-cut, -1), (cut, -1), (1, -cut)]
    return [a * half_u * u + b * half_v * v for a, b in corners]


def prism(name, stations, u, v, mats, band_mats=None, cap=None):
    rings = [[c + p for p in chamfered(u, v, hu, hv)] for c, hu, hv in stations]
    verts, faces, bands = loft(rings)
    face_mats = [band_mats[b] for b in bands] if band_mats else [0] * len(faces)
    middle = sum((c for c, _, _ in stations), Vector()) / len(stations)
    if cap is not None:
        last = 8 * (len(rings) - 1)
        faces.append(tuple(range(last, last + 8)))
        face_mats.append(cap)
    faces = wind(verts, faces, inside=middle)
    return part(name, verts, faces, mats, face_mats)


LEAN = 3

RIGHT_ANKLE, RIGHT_YAW = V(-0.175, 0.05, 0.10), -14
LEFT_ANKLE, LEFT_YAW = V(0.175, -0.055, 0.10), 12

SOLE_OUTLINE = [(0.0, -0.152), (0.074, -0.128), (0.094, -0.02), (0.08, 0.078), (0.0, 0.094)]
BOOT_RINGS = [
    (0.0, SOLE_OUTLINE),
    (0.03, SOLE_OUTLINE),
    (0.075, [(0.0, -0.118), (0.07, -0.1), (0.09, -0.012), (0.078, 0.074), (0.0, 0.088)]),
    (0.15, [(0.0, -0.06), (0.066, -0.046), (0.082, 0.0), (0.072, 0.07), (0.0, 0.082)]),
]
BOOT_BANDS = [0, 1, 1]
TOE_RIDGE = 0.012
CUFF = [(0.11, 1.2, 1.18, 0.0), (0.19, 1.26, 1.22, 0.012)]


def boot(s, ankle, yaw):
    turn = Matrix.Rotation(math.radians(yaw), 3, 'Z')
    at = V(ankle.x, ankle.y, 0)
    joint(f'toe_{s}', at + turn @ V(0, -0.13, 0.025))
    rings = []
    for k, (z, half) in enumerate(BOOT_RINGS):
        ring = [at + turn @ V(x, y, z) for x, y in outline(half)]
        if k == 2:
            ring[0] = ring[0] + V(0, 0, TOE_RIDGE)
        rings.append(ring)
    ring_band(f'boot-{s}', rings, [M['sole'], M['iron']], BOOT_BANDS, at + V(0, 0, 0.07))
    top = outline(BOOT_RINGS[-1][1])
    cuff = []
    for z, fold, plain, ragged in CUFF:
        ring = []
        for i, (x, y) in enumerate(top):
            k = fold if i % 2 else plain
            ring.append(at + turn @ V(k * x, k * y + 0.006, z + (ragged if i % 2 == 0 else 0)))
        cuff.append(ring)
    verts, faces, _ = loft(cuff)
    part(f'cuff-{s}', verts, faces, M['leather'], inside=at + V(0, 0, 0.14))


LEGS = [('r', V(-0.115, 0.02, 0.34), RIGHT_ANKLE, RIGHT_YAW), ('l', V(0.115, 0.0, 0.34), LEFT_ANKLE, LEFT_YAW)]
KNEE_AHEAD = 0.014
OVERLAP = 0.035


def legs():
    for s, hip, ankle, yaw in LEGS:
        ahead = Matrix.Rotation(math.radians(yaw), 3, 'Z') @ V(0, -1, 0)
        knee = hip.lerp(ankle, 0.5) + KNEE_AHEAD * ahead
        thigh, shin = (knee - hip).length, (ankle - knee).length
        with bone(f'thigh_{s}'):
            tube(f'thigh-{s}', hip, knee, [(0, 0.09), (1 + OVERLAP / thigh, 0.079)], M['cloth'])
        with bone(f'shin_{s}'):
            tube(f'shin-{s}', knee, ankle, [(-OVERLAP / shin, 0.08), (1, 0.072)], M['plate'], phase=30)
        with bone(f'foot_{s}'):
            boot(s, ankle, yaw)
        joint(f'hip_{s}', hip)
        joint(f'knee_{s}', knee)
        joint(f'ankle_{s}', ankle)


N_BODY = 12
BODY_PHASE = 15
BACK = 1.15
SKIRT = [
    (0.19, 0.3, 0.255, 0.0),
    (0.36, 0.263, 0.222, 0.0),
    (0.43, 0.275, 0.234, -0.005),
    (0.50, 0.283, 0.242, -0.005),
]
SKIRT_BANDS = [0, 0, 1]
HEM_DAG = 0.016
TABARD = [210, 225, 255, 285, 315, 330]
TABARD_HEM = [0.035, 0.07, 0.092, 0.092, 0.07, 0.035]
TABARD_LIFT = 0.006
CHEST = [
    (0.38, 0.246, 0.207, -0.005, 0.0),
    (0.61, 0.31, 0.238, 0.0, 0.03),
    (0.71, 0.293, 0.2, 0.01, 0.018),
    (0.79, 0.215, 0.16, 0.015, 0.0),
    (0.865, 0.15, 0.132, 0.02, 0.0),
]
CHEST_BANDS = [0, 0, 0, 1]
PELVIS, WAIST = V(0, 0, 0.33), V(0, 0.15, 0.465)
STUDS = [70, 125]
BUCKLE_AT = V(0, -0.252, 0.465)


def body_ring(z, rx, ry, cy, phase=BODY_PHASE, zs=None):
    ring = ellipse(0, cy, z, rx, ry, N_BODY, phase, zs)
    for p in ring:
        p.y = cy + (p.y - cy) * (BACK if p.y > cy else 1.0)
    return ring


def torso():
    rings = []
    for k, (z, rx, ry, cy) in enumerate(SKIRT):
        zs = [z - (HEM_DAG if k == 0 and i % 2 else 0.0) for i in range(N_BODY)]
        rings.append(body_ring(z, rx, ry, cy, zs=zs))
    with bone('hips'):
        ring_band('skirt', rings, [M['mail'], M['leather']], SKIRT_BANDS, lambda c: V(0, 0, c.z))
        tabard()
        belt_fittings()
    rings = []
    for z, rx, ry, cy, keel in CHEST:
        ring = body_ring(z, rx, ry, cy, phase=0)
        ring[9] = ring[9] + V(0, -keel, 0)
        rings.append(ring)
    with bone('spine'):
        ring_band('breastplate', rings, [M['plate'], M['gold']], CHEST_BANDS, lambda c: V(0, 0.02, c.z))
    joint('pelvis', PELVIS)
    joint('waist', WAIST)


def skirt_point(degrees, z):
    for (z0, rx0, ry0, cy0), (z1, rx1, ry1, cy1) in zip(SKIRT, SKIRT[1:]):
        if z <= z1:
            t = (z - z0) / (z1 - z0)
            break
    rx, ry, cy = rx0 + t * (rx1 - rx0), ry0 + t * (ry1 - ry0), cy0 + t * (cy1 - cy0)
    side = 360 / N_BODY
    off = (degrees - BODY_PHASE) % side - side / 2
    r = math.cos(math.radians(side / 2)) / math.cos(math.radians(off))
    out = V(math.cos(math.radians(degrees)), math.sin(math.radians(degrees)), 0)
    return V(r * rx * out.x, cy + r * ry * out.y, z) + TABARD_LIFT * out


def tabard():
    levels = [0.432, 0.36, SKIRT[0][0]]
    rows = [[skirt_point(a, z) for a in TABARD] for z in levels]
    rows.append([p + V(0, 0, -drop) + 0.012 * V(p.x, p.y, 0).normalized() for p, drop in zip(rows[-1], TABARD_HEM)])
    verts, faces, _ = loft(rows, closed=False)
    part('tabard', verts, faces, M['team'], inside=lambda c: V(0, 0, c.z))


def belt_fittings():
    z0, rx0, ry0, cy0 = SKIRT[2]
    z1, rx1, ry1, cy1 = SKIRT[3]
    z, rx, ry, cy = (z0 + z1) / 2, (rx0 + rx1) / 2, (ry0 + ry1) / 2, (cy0 + cy1) / 2
    for a in STUDS:
        for s in (-1, 1):
            r = math.radians(270 + s * a)
            at = V(rx * math.cos(r), cy + ry * math.sin(r) * (BACK if math.sin(r) > 0 else 1.0), z)
            rivet(f'stud-{s}-{a}', at, V(math.cos(r) / rx, math.sin(r) / ry, 0), 0.016, 0.012)
    buckle('buckle', BUCKLE_AT, (0.056, 0.044), (0.032, 0.022), 0.016)


NECK, CROWN = V(0, 0.02, 0.79), V(0, 0.015, 1.152)

HEAD = [
    (0.83, [(0.0, -0.15), (0.06, -0.145), (0.115, -0.105), (0.148, -0.02), (0.142, 0.075), (0.1, 0.14),
            (0.0, 0.155)]),
    (0.875, [(0.0, -0.168), (0.062, -0.166), (0.132, -0.13), (0.158, -0.03), (0.152, 0.08), (0.11, 0.152),
             (0.0, 0.17)]),
    (0.905, [(0.0, -0.178), (0.058, -0.152), (0.124, -0.14), (0.16, -0.032), (0.156, 0.085), (0.114, 0.158),
             (0.0, 0.178)]),
    (0.94, [(0.0, -0.182), (0.062, -0.178), (0.126, -0.146), (0.162, -0.032), (0.16, 0.088), (0.118, 0.162),
            (0.0, 0.184)]),
    (0.995, [(0.0, -0.166), (0.06, -0.16), (0.122, -0.124), (0.16, -0.02), (0.158, 0.085), (0.12, 0.152),
             (0.0, 0.178)]),
    (1.055, [(0.0, -0.126), (0.052, -0.12), (0.1, -0.094), (0.13, -0.015), (0.13, 0.07), (0.098, 0.124),
             (0.0, 0.146)]),
]
SKULL_TOP = V(0, 0.012, 1.1)
BEARD_COLUMNS = [{1, 2, 3, 4, 5, 6, 7, 8, 9, 10}, {2, 3, 8, 9}, set(), set(), set()]


def head(crown=None):
    with bone('head'):
        skull()
        features()
        crest()
        if crown is not None:
            crown()
    joint('neck', NECK)
    joint('crown', CROWN)


def head_ring(z, half):
    left = [V(x, y, z) for x, y in half]
    return left + [mirror(p) for p in reversed(left[1:-1])]


def skull():
    rings = [head_ring(z, half) for z, half in HEAD]
    n = len(rings[0])
    verts, faces, bands = loft(rings)
    face_mats = [1 if k % n in BEARD_COLUMNS[b] else 0 for k, b in enumerate(bands)]
    apex, last = len(verts), (len(rings) - 1) * n
    verts.append(SKULL_TOP)
    faces += [(last + i, last + (i + 1) % n, apex) for i in range(n)]
    face_mats += [0] * n
    part('skull', verts, faces, [M['skin'], M['beard']], face_mats, inside=V(0, 0.01, 0.95))


NOSE = {
    'root': V(0, -0.18, 0.935),
    'bridge': V(0, -0.212, 0.91),
    'top': V(0, -0.25, 0.882),
    'tip': V(0, -0.268, 0.86),
    'under': V(0, -0.246, 0.842),
    'base': V(0, -0.205, 0.843),
}
NOSE_SIDE = {
    'cheek': V(0.03, -0.174, 0.925),
    'side': V(0.025, -0.206, 0.905),
    'ball': V(0.045, -0.24, 0.862),
    'wing': V(0.056, -0.212, 0.85),
    'alar': V(0.056, -0.176, 0.866),
}
NOSE_FACES = [
    ('root', 'side', 'bridge'), ('root', 'cheek', 'side'), ('bridge', 'side', 'ball'), ('bridge', 'ball', 'top'),
    ('top', 'ball', 'tip'), ('tip', 'ball', 'under'), ('ball', 'wing', 'under'), ('under', 'wing', 'base'),
    ('side', 'cheek', 'alar'), ('side', 'alar', 'ball'), ('ball', 'alar', 'wing'),
]

EYE = [(0.026, -0.178, 0.909), (0.06, -0.164, 0.921), (0.1, -0.15, 0.911), (0.062, -0.166, 0.898)]
BROW = [
    [(0.016, -0.194, 0.94), (0.018, -0.21, 0.926), (0.02, -0.194, 0.914)],
    [(0.072, -0.188, 0.958), (0.07, -0.204, 0.94), (0.068, -0.184, 0.926)],
    [(0.132, -0.158, 0.97), (0.134, -0.172, 0.953), (0.13, -0.156, 0.936)],
]
BROW_TUFT = (0.165, -0.13, 0.982)
EAR = [(0.152, -0.012, 0.945), (0.19, 0.022, 0.968), (0.202, 0.076, 0.915), (0.18, 0.048, 0.85),
       (0.155, 0.006, 0.862)]
EAR_HOLLOW = (0.178, 0.03, 0.91)
EAR_INSIDE = (0.16, 0.035, 0.905)
EAR_ROOT = (0.14, 0.035, 0.905)


def features():
    verts = list(NOSE.values())
    index = {(name, 0): i for i, name in enumerate(NOSE)}
    for s in (1, -1):
        for name, p in NOSE_SIDE.items():
            index[(name, s)] = len(verts)
            verts.append(V(s * p.x, p.y, p.z))
    faces = [tuple(index[(k, 0 if k in NOSE else s)] for k in corners) for s in (1, -1) for corners in NOSE_FACES]
    part('nose', verts, faces, M['skin'], inside=V(0, -0.165, 0.89))

    for s in (-1, 1):
        part(f'eye-{s}', [V(s * x, y, z) for x, y, z in EYE], [(0, 1, 2, 3)], M['eyes'], outward=V(0, -1, 0))
        sections = [[V(s * x, y, z) for x, y, z in section] for section in BROW]
        verts, faces, _ = loft(sections, closed=False)
        tuft = len(verts)
        verts.append(V(s * BROW_TUFT[0], BROW_TUFT[1], BROW_TUFT[2]))
        faces += [(0, 1, 2), (6, 7, tuft), (7, 8, tuft)]
        part(f'brow-{s}', verts, faces, M['beard'], inside=V(s * 0.07, -0.16, 0.94))
        ear(s)


def ear(s):
    rim = [V(s * x, y, z) for x, y, z in EAR]
    hollow, root = V(s * EAR_HOLLOW[0], *EAR_HOLLOW[1:]), V(s * EAR_ROOT[0], *EAR_ROOT[1:])
    verts = rim + [hollow, root]
    faces = [(i, i + 1, 5) for i in range(4)] + [(i, i + 1, 6) for i in range(4)]
    part(f'ear-{s}', verts, faces, M['skin'], inside=V(s * EAR_INSIDE[0], *EAR_INSIDE[1:]))


CREST = [
    (-0.13, 1.03, 0.036, 0.03, 0.0),
    (-0.095, 1.068, 0.05, 0.085, 0.03),
    (-0.045, 1.092, 0.058, 0.13, 0.05),
    (0.01, 1.1, 0.062, 0.152, 0.07),
    (0.065, 1.088, 0.062, 0.15, 0.09),
    (0.12, 1.058, 0.058, 0.13, 0.1),
    (0.165, 1.0, 0.05, 0.095, 0.1),
]
CREST_RAGGED = 0.024
CREST_TIPS = [V(0, 0.37, 0.99), V(0.055, 0.335, 0.915), V(-0.055, 0.335, 0.915)]
SIDE_LOCK = [
    (-0.105, 1.06, 0.03, 0.04, 0.01),
    (-0.05, 1.085, 0.04, 0.085, 0.03),
    (0.01, 1.092, 0.044, 0.1, 0.05),
    (0.07, 1.078, 0.044, 0.095, 0.06),
    (0.125, 1.045, 0.04, 0.08, 0.06),
]
SIDE_LOCK_X, SIDE_LOCK_LEAN = 0.04, 0.55
SIDE_LOCK_TIP = V(0.07, 0.29, 0.95)


def crest():
    sections = []
    for k, (y, z, w, h, back) in enumerate(CREST):
        ragged = 0.0 if k in (0, len(CREST) - 1) else CREST_RAGGED * (1.0 if k % 2 else -0.4)
        out = V(0, y - 0.012, z - 0.93).normalized()
        foot = V(0, y, z) - 0.012 * out
        ridge = foot + (h + ragged) * out + V(0, back, 0)
        flank = foot + 0.55 * h * out + V(0, 0.5 * back, 0)
        sections.append([foot + V(-w, 0, -0.018), flank + V(-0.62 * w, 0, 0), ridge, flank + V(0.62 * w, 0, 0),
                         foot + V(w, 0, -0.018)])
    verts, faces, _ = loft(sections, closed=False)
    faces += [(0, 1, 2), (0, 2, 3), (0, 3, 4)]
    last = 5 * (len(sections) - 1)
    a, b, c = range(len(verts), len(verts) + len(CREST_TIPS))
    verts += CREST_TIPS
    faces += [(last + 1, last + 2, a), (last + 2, last + 3, a), (last, last + 1, c), (last + 3, last + 4, b),
              (last + 1, a, c), (last + 3, b, a)]
    part('crest', verts, faces, M['beard'], inside=lambda p: V(0, 0.02, min(p.z, 1.0) - 0.05))
    for s in (-1, 1):
        side_lock(s)


def side_lock(s):
    rings = []
    for y, z, w, h, back in SIDE_LOCK:
        out = V(s * SIDE_LOCK_LEAN, y - 0.012, z - 0.93).normalized()
        foot = V(s * SIDE_LOCK_X, y, z) - 0.014 * out
        rings.append([foot + V(-w, 0, -0.012), foot + h * out + V(0, back, 0), foot + V(w, 0, -0.012)])
    verts, faces, _ = loft(rings, closed=False)
    last = 3 * (len(rings) - 1)
    verts.append(V(s * SIDE_LOCK_TIP.x, SIDE_LOCK_TIP.y, SIDE_LOCK_TIP.z))
    faces += [(0, 1, 2), (last, last + 1, last + 3), (last + 1, last + 2, last + 3)]
    part(f'side-lock-{s}', verts, faces, M['beard'], inside=lambda p: V(0, 0.02, min(p.z, 1.0) - 0.05))


BEARD_ROOT, BEARD_TIP = V(0, -0.27, 0.72), V(0, -0.28, 0.37)

BEARD_ROWS = [
    [(0.164, -0.03, 0.948), (0.158, -0.085, 0.905), (0.142, -0.13, 0.872), (0.1, -0.166, 0.852),
     (0.05, -0.186, 0.846), (0.0, -0.2, 0.842)],
    [(0.18, -0.07, 0.8), (0.172, -0.165, 0.78), (0.146, -0.215, 0.77), (0.1, -0.244, 0.765),
     (0.05, -0.256, 0.762), (0.0, -0.272, 0.758)],
    [(0.165, -0.13, 0.72), (0.156, -0.228, 0.705), (0.128, -0.266, 0.695), (0.09, -0.286, 0.69),
     (0.045, -0.294, 0.688), (0.0, -0.304, 0.686)],
    [(0.142, -0.17, 0.655), (0.13, -0.262, 0.648), (0.105, -0.288, 0.642), (0.07, -0.302, 0.638),
     (0.03, -0.296, 0.655), (0.0, -0.282, 0.68)],
]
BEARD_LOCKS = [
    (V(0.162, -0.2, 0.75), V(0.158, -0.21, 0.605), 0.03),
    (V(0.122, -0.262, 0.72), V(0.13, -0.272, 0.6), 0.026),
]
FORK = [
    (0.072, -0.262, 0.73, (0.066, 0.042)),
    (0.084, -0.288, 0.64, (0.062, 0.04)),
    (0.094, -0.292, 0.555, (0.054, 0.035)),
    (0.1, -0.29, 0.485, (0.04, 0.028)),
    (0.104, -0.286, 0.44, (0.05, 0.032)),
]
FORK_TIP = (0.108, -0.278, 0.37)
FORK_SWAY = 0.012
N_FORK = 4
FORK_CLASP = (0.5, 0.455, (0.05, 0.036), (0.048, 0.034))
TUSK = [
    (0.022, -0.214, 0.852, 0.032),
    (0.08, -0.25, 0.828, 0.039),
    (0.148, -0.256, 0.842, 0.031),
    (0.198, -0.23, 0.898, 0.036),
    (0.212, -0.196, 0.96, 0.028),
    (0.21, -0.182, 0.995, 0.034),
]
TUSK_TIP = (0.2, -0.168, 1.045)
N_TUSK = 4
TUSK_CLASP = 0.034


def beard():
    with bone('head'):
        chin()
        tusks()
    with bone('beard'):
        forks()
    joint('beard_root', BEARD_ROOT)
    joint('beard_tip', BEARD_TIP)


def chin():
    rings = []
    for row in BEARD_ROWS:
        right = [V(-x, y, z) for x, y, z in row]
        rings.append(right + [mirror(p) for p in reversed(right[:-1])])
    verts, faces, _ = loft(rings, closed=False)
    part('beard', verts, faces, M['beard'], inside=lambda c: V(0, -0.06, c.z))
    for k, (root, tip, width) in enumerate(BEARD_LOCKS):
        for s in (-1, 1):
            strand(f'beard-lock-{k}-{s}', V(s * root.x, root.y, root.z), V(s * tip.x, tip.y, tip.z), width,
                   V(s * 0.6, -1, 0), M['beard'], bulge=0.008, ridge=0.012)


def plait(name, points, radii, end, sway):
    inner = range(1, len(points) - 1)
    swayed = [p + (sway if k % 2 else -sway) * V(1, 0, 0) if k in inner else p for k, p in enumerate(points)]
    return bent_tube(name, swayed, radii, M['beard'], n=N_FORK, phase=90, end=end)


def forks():
    for s in (-1, 1):
        points = [V(s * x, y, z) for x, y, z, _ in FORK]
        plait(f'fork-{s}', points, [r for *_, r in FORK], V(s * FORK_TIP[0], *FORK_TIP[1:]), FORK_SWAY * s)
        top, low, r_top, r_low = FORK_CLASP
        clasp = [V(s * 0.099, -0.291, top), V(s * 0.102, -0.29, low)]
        bent_tube(f'clasp-{s}', clasp, [r_top, r_low], M['trim'], n=N_FORK, phase=90)


def tusks():
    for s in (-1, 1):
        points = [V(s * x, y, z) for x, y, z, _ in TUSK]
        bent_tube(f'tusk-{s}', points, [r for *_, r in TUSK], M['beard'], n=N_TUSK, phase=0,
                  end=V(s * TUSK_TIP[0], *TUSK_TIP[1:]))
        clasp = [points[-3].lerp(points[-2], 0.1), points[-2].lerp(points[-1], 0.5)]
        bent_tube(f'tusk-clasp-{s}', clasp, [TUSK_CLASP, TUSK_CLASP - 0.002], M['trim'], n=N_TUSK, phase=0)


SHIELD_CENTRE = V(0.0, 0.275, 0.665)
SHIELD_TURN = Matrix.Rotation(math.radians(180), 3, 'Z')
N_SHIELD = 12
SHIELD = [
    (0.29, 0.0),
    (0.284, -0.034),
    (0.258, -0.03),
    (0.088, -0.048),
    (0.064, -0.094),
]
SHIELD_BANDS = [1, 1, 0, 1]
SHIELD_BOSS = -0.114
SHIELD_RIVETS = 6


def shield(centre=SHIELD_CENTRE):
    def ring(r, y):
        angles = (math.tau * (i + 0.5) / N_SHIELD for i in range(N_SHIELD))
        return [V(r * math.cos(a), y, r * math.sin(a)) for a in angles]

    verts, faces, bands = loft([ring(r, y) for r, y in SHIELD])
    face_mats = [SHIELD_BANDS[b] for b in bands]
    apex, last = len(verts), (len(SHIELD) - 1) * N_SHIELD
    verts.append(V(0, SHIELD_BOSS, 0))
    faces += [(last + i, last + (i + 1) % N_SHIELD, apex) for i in range(N_SHIELD)]
    face_mats += [1] * N_SHIELD
    faces.append(tuple(reversed(range(N_SHIELD))))
    face_mats.append(2)
    if newell([verts[i] for i in faces[-2]]).y > 0:
        faces = [tuple(reversed(f)) for f in faces]
    verts = [centre + SHIELD_TURN @ v for v in verts]
    with bone('spine'):
        part('shield', verts, faces, [M['team'], M['trim'], M['wood']], face_mats)
        for k in range(SHIELD_RIVETS):
            a = math.tau * k / SHIELD_RIVETS
            at = centre + SHIELD_TURN @ V(0.21 * math.cos(a), -0.033, 0.21 * math.sin(a))
            rivet(f'shield-rivet-{k}', at, SHIELD_TURN @ V(0, -1, 0), 0.014, 0.01)


R_SHOULDER, R_ELBOW = V(-0.30, 0.02, 0.64), V(-0.37, -0.05, 0.45)
L_SHOULDER, L_ELBOW = V(0.30, 0.02, 0.64), V(0.40, -0.10, 0.55)
R_FIST = V(-0.17, -0.33, 0.40)
HAFT = V(math.cos(math.radians(40)), -0.03, math.sin(math.radians(40))).normalized()
L_GRIP = 0.5
HEAD_AT = 0.9
BUTT_AT = -0.2
HEAD_TURN = -10
GRIP = (R_ELBOW, L_ELBOW, R_FIST, HAFT, L_GRIP, HEAD_AT, BUTT_AT, HEAD_TURN)

SLEEVE = [(0.0, 0.106), (1.12, 0.086)]
FOREARM = [(-0.2, 0.074), (0.84, 0.088), (1.0, 0.096)]
FOREARM_BANDS = [0, 1]
N_FOREARM = 6
VAMBRACE_STUDS = (0.5, 0.7)


def arm(side, shoulder, elbow, fist, grip):
    s = side[0]
    with bone(f'upper_arm_{s}'):
        sleeve = shoulder.lerp(elbow, 1.12)
        points = [shoulder.lerp(sleeve, t) for t, _ in SLEEVE]
        bent_tube(f'sleeve-{side}', points, [r for _, r in SLEEVE], M['mail'], n=8, phase=22.5, end='cap')
        pauldron(side, shoulder)
    ahead = fist - elbow
    wrist = fist - 0.05 * ahead.normalized()
    with bone(f'forearm_{s}'):
        tube(f'forearm-{side}', elbow, wrist, FOREARM, [M['plate'], M['gold']], FOREARM_BANDS,
             n=N_FOREARM, phase=30)
        along = (wrist - elbow).normalized()
        out = V(1 if shoulder.x > 0 else -1, 0, 0)
        out = (out - out.dot(along) * along).normalized()
        for k, t in enumerate(VAMBRACE_STUDS):
            rivet(f'vambrace-stud-{side}-{k}', elbow.lerp(wrist, t) + 0.088 * out, out, 0.013, 0.01)
    with bone(f'hand_{s}'):
        hand(side, fist, grip, wrist - elbow, True)
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', elbow)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', fist)


N_PAULDRON = 7
PAULDRON = [
    (-0.1, 0.052, 0.168),
    (-0.076, 0.05, 0.18),
    (-0.01, 0.044, 0.178),
    (0.06, 0.012, 0.13),
]
PAULDRON_BANDS = [1, 0, 0]
PAULDRON_TOP = (0.104, -0.02)


def pauldron(side, shoulder):
    s = 1 if side == 'left' else -1
    rings = []
    for z, out, r in PAULDRON:
        rings.append([V(shoulder.x + s * out + r * math.cos(a), shoulder.y + 0.88 * r * math.sin(a), shoulder.z + z)
                      for a in (math.radians(90 * s + 360 * i / N_PAULDRON) for i in range(N_PAULDRON))])
    verts, faces, bands = loft(rings)
    face_mats = [PAULDRON_BANDS[b] for b in bands]
    last = (len(rings) - 1) * N_PAULDRON
    verts.append(V(shoulder.x + s * PAULDRON_TOP[1], shoulder.y, shoulder.z + PAULDRON_TOP[0]))
    faces += [(last + i, last + (i + 1) % N_PAULDRON, len(verts) - 1) for i in range(N_PAULDRON)]
    face_mats += [0] * N_PAULDRON
    part(f'pauldron-{side}', verts, faces, [M['plate'], M['gold']], face_mats,
         inside=V(shoulder.x, shoulder.y, shoulder.z - 0.05))


def hammer(grip=GRIP):
    r_elbow, l_elbow, r_fist, along, l_grip, head_at, butt_at, head_turn = grip
    with bone('hand_r'):
        centre, out = hammer_parts(r_fist, along, head_at, butt_at, head_turn)
    arm('right', R_SHOULDER, r_elbow, r_fist, along)
    arm('left', L_SHOULDER, l_elbow, r_fist + l_grip * along, along)
    hold('r', r_fist, centre, centre + 0.1 * out)


HAFT_WRAP = (-0.12, 0.62)
HAFT_BANDS = (0.66, 0.74)
HEAD_LENGTH = 0.085


def hammer_parts(fist, along, head_at, butt_at, head_turn):
    butt, top = fist + butt_at * along, fist + (head_at + 0.08) * along
    span = head_at + 0.08 - butt_at

    def t(at):
        return (at - butt_at) / span

    a, b = (t(x) for x in HAFT_WRAP)
    tube('haft', butt, top, [(0, 0.032), (a, 0.034), (b, 0.033), (1, 0.029)], [M['wood'], M['strap']], [0, 1, 0])
    ring = segment(butt, butt + along, [(0, 0.04)], 6, 30)[0]
    collar = segment(butt, butt + along, [(0.05, 0.036)], 6, 30)[0]
    verts = ring + collar + [butt - 0.034 * along]
    faces = [(i, (i + 1) % 6, 6 + (i + 1) % 6, 6 + i) for i in range(6)] + [(i, (i + 1) % 6, 12) for i in range(6)]
    part('butt', verts, faces, M['trim'], inside=butt + 0.02 * along)
    lo, hi = (fist + x * along for x in HAFT_BANDS)
    tube('haft-band', lo, hi, [(0, 0.037), (1, 0.035)], M['trim'], n=6, phase=30)

    centre = fist + head_at * along
    out = V(0, 1, 0).cross(along).normalized()
    out = (Matrix.Rotation(math.radians(head_turn), 3, along) @ out).normalized()
    depth = along.cross(out)
    prism('socket', [(centre - HEAD_LENGTH * along, 0.058, 0.055), (centre + HEAD_LENGTH * along, 0.058, 0.055)],
          out, depth, M['trim'], cap=0)
    prism('hammer', [(centre + 0.045 * out, 0.07, 0.066), (centre + 0.075 * out, 0.076, 0.071),
                     (centre + 0.21 * out, 0.088, 0.082)], along, depth, [M['steel'], M['trim']], [1, 0], cap=0)
    prism('back-hammer', [(centre - 0.045 * out, 0.064, 0.06), (centre - 0.16 * out, 0.078, 0.072)], along, depth,
          M['steel'], cap=0)
    return centre, out


CLIPS = hanging(both_hands(fit({
    'move': ('run', {'carry': 'brace', 'heavy': 1.0}),
    'attack': ('smite', {'beard': True}),
    'cast': ('slam', {'beard': True}),
    'stun': ('dazed', {'low': 1.0}),
    'death': ('knees', {'dropped': True}),
}, between=True)))


def build(sword=None, crown=None, cloak=None, raven=None, grip=GRIP, shield_at=SHIELD_CENTRE):
    reset()
    make_materials()
    legs()
    lower = set(bpy.context.scene.objects)
    torso()
    head(crown)
    beard()
    shield(shield_at)
    hammer(grip)
    for extra in (sword, cloak, raven):
        if extra is not None:
            extra()
    lean([o for o in bpy.context.scene.objects if o not in lower], V(0, 0, 0.33), LEAN)
    return Rig(bones={'beard': ('head', 'beard_root', 'beard_tip')}, clips=CLIPS)


def main():
    finish('dain', rig=build())


if __name__ == '__main__':
    main()
