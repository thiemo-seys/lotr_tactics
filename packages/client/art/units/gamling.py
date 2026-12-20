import importlib
import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from clips import fit, hanging
from kit import (
    BOOTS,
    EYES,
    LEATHER,
    MAIL,
    MOUNTED_BUDGET,
    STEEL,
    V,
    bent_tube,
    bone,
    box,
    cone,
    ellipse,
    finish,
    loft,
    material,
    mirror,
    part,
    path_rings,
    reset,
    strand,
    team_material,
    trim_material,
    tube,
    wind,
)
from mounts import head_ring, head_row, horse
from rig import Rig, hold, joint

eomer = importlib.import_module('eomer')
M = eomer.M

COAT = 0x5C3B27
POINTS = 0x231D1A
STAR = 0xE6E1D4
SKIN = 0xD39C7E
HAIR = 0x9C978F
TUNIC = 0x56653F
IVORY = 0xDDD0AE
STRAP = 0x2C231C
SOLE = 0x241C17


def make_materials():
    M.update(
        team=team_material(),
        steel=material('steel', STEEL, roughness=0.5, metallic=0.1),
        mail=material('mail', MAIL, roughness=0.8, metallic=0.05),
        skin=material('skin', SKIN, roughness=0.85),
        hair=material('hair', HAIR, roughness=0.9),
        tunic=material('tunic', TUNIC, roughness=0.9),
        leather=material('leather', LEATHER, roughness=0.85),
        strap=material('strap', STRAP, roughness=0.85),
        boots=material('boots', BOOTS, roughness=0.9),
        sole=material('sole', SOLE, roughness=0.9),
        horn=material('horn', IVORY, roughness=0.6),
        hollow=material('hollow', EYES, roughness=0.9),
        eyes=material('eyes', EYES, roughness=0.6),
        trim=trim_material(),
    )


LEAN = 3
PIVOT = V(0, 0.05, 0.80)


def leant(degrees):
    return Matrix.Translation(PIVOT) @ Matrix.Rotation(math.radians(degrees), 4, 'X') @ Matrix.Translation(-PIVOT)


LEANING = leant(LEAN)

SKIRT = [
    (0.94, 0.168, 0.122, 0.05, 0.0),
    (0.86, 0.198, 0.148, 0.05, 0.01),
    (0.785, 0.228, 0.172, 0.055, 0.018),
]
BELT = [(0.915, 0.176, 0.128, 0.05), (0.967, 0.18, 0.13, 0.05)]
CHEST = [
    (0.925, 0.164, 0.112, 0.05),
    (1.08, 0.205, 0.132, 0.04),
    (1.245, 0.072, 0.068, 0.06),
]
PELVIS, WAIST = V(0, 0.05, 0.80), V(0, 0.05, 0.94)
POUCH = V(-0.205, 0.07, 0.888)


def torso(seat):
    with bone('hips'):
        for s in (-1, 1):
            rings = [eomer.skirt_half(s, *level, k == len(SKIRT) - 1, seat) for k, level in enumerate(SKIRT)]
            verts, faces, _ = loft(rings, closed=False)
            part(f'skirt-{s}', verts, faces, M['tunic'], inside=lambda c: V(0, 0.05, c.z - 0.08))
        belt()
    rings = [ellipse(0, cy, z, rx, ry, 12, 15) for z, rx, ry, cy in CHEST]
    verts, faces, _ = loft(rings)
    with bone('spine'):
        part('chest', verts, faces, M['tunic'], inside=lambda c: V(0, 0.05, c.z))
    joint('pelvis', PELVIS)
    joint('waist', WAIST)


def belt():
    rings = [ellipse(0, cy, z, rx, ry, 12, 15) for z, rx, ry, cy in BELT]
    verts, faces, _ = loft(rings)
    part('belt', verts, faces, M['leather'], inside=lambda c: V(0, 0.05, c.z))
    front = BELT[0][3] - BELT[1][2] - 0.008
    box('buckle', V(0, front, 0.941), [V(0, -1, 0), V(1, 0, 0), V(0, 0, 1)], (0.01, 0.03, 0.028), M['trim'], 0.75)
    out = V(-1, 0.25, 0).normalized()
    axes = [V(0, 0, -1), out.cross(V(0, 0, 1)), out]
    box('pouch', POUCH, axes, (0.04, 0.036, 0.02), M['leather'], 0.85)
    box('pouch-flap', POUCH + V(0, 0, 0.024) + 0.01 * out, axes, (0.016, 0.039, 0.012), M['strap'], 0.9)


R_SHOULDER, R_ELBOW = V(-0.225, 0.05, 1.15), V(-0.29, 0.03, 0.965)
R_WRIST, R_FIST = V(-0.19, -0.085, 0.93), V(-0.15, -0.13, 0.925)
REIN_GRIP = V(-0.3, -0.5, 0.8)
L_SHOULDER = V(0.225, 0.05, 1.16)
UPPER_ARM, FOREARM = 0.2, 0.2
L_POLE = V(1, 0.35, -0.45)
SLEEVE = [(-0.04, 0.08), (0.55, 0.075), (1.1, 0.064)]
CUFF = [(-0.2, 0.058), (0.3, 0.062)]
BRACER = [(0.26, 0.068), (0.36, 0.072), (1.0, 0.062)]


def elbow(shoulder, fist, pole):
    d = fist - shoulder
    reach = min(d.length, UPPER_ARM + FOREARM - 1e-3)
    along = (UPPER_ARM**2 - FOREARM**2 + reach**2) / (2 * reach)
    out = math.sqrt(max(UPPER_ARM**2 - along**2, 0.0))
    d.normalize()
    bend = (pole - pole.dot(d) * d).normalized()
    return shoulder + along * d + out * bend


def arm(side, shoulder, elbow, wrist, fist, grip):
    s = side[0]
    with bone(f'upper_arm_{s}'):
        tube(f'sleeve-{side}', shoulder, elbow, SLEEVE, M['mail'], n=8, phase=22.5)
    with bone(f'forearm_{s}'):
        tube(f'forearm-{side}', elbow, wrist, CUFF, M['tunic'])
        tube(f'bracer-{side}', elbow, wrist, BRACER, [M['strap'], M['leather']], [0, 1], phase=30)
    with bone(f'hand_{s}'):
        eomer.hand(side, fist, grip, wrist - elbow)
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', elbow)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', fist)


HEAD_Y = 0.03
SKULL_Y = 0.01
NECK = V(0, 0.05, 1.25)
MOUTH = V(0, -0.167, 1.288)
BEARD_ROOT, BEARD_TIP = V(0, -0.07, 1.30), V(0, -0.164, 0.895)
HAIR_ROOT, HAIR_TIP = V(0, 0.05, 1.40), V(0, 0.31, 1.0)
HEAD = [
    (1.225, [(0, -0.074), (0.036, -0.07), (0.062, -0.05), (0.074, -0.01), (0.072, 0.04), (0.052, 0.078), (0, 0.09)]),
    (1.27, [(0, -0.112), (0.04, -0.104), (0.078, -0.076), (0.098, -0.02), (0.097, 0.05), (0.07, 0.1), (0, 0.114)]),
    (1.31, [(0, -0.118), (0.042, -0.112), (0.084, -0.084), (0.11, -0.026), (0.112, 0.06), (0.086, 0.112),
            (0, 0.128)]),
    (1.343, [(0, -0.118), (0.042, -0.117), (0.1, -0.104), (0.12, -0.03), (0.118, 0.062), (0.092, 0.116),
             (0, 0.132)]),
    (1.372, [(0, -0.114), (0.04, -0.099), (0.09, -0.097), (0.118, -0.028), (0.118, 0.064), (0.094, 0.118),
             (0, 0.134)]),
    (1.41, [(0, -0.09), (0.046, -0.084), (0.084, -0.058), (0.112, -0.014), (0.112, 0.06), (0.088, 0.106),
            (0, 0.118)]),
]
SKIN_COLUMNS = [set(), set(), {0, 1, 2, 9, 10, 11}, {0, 1, 2, 9, 10, 11}, {0, 1, 2, 9, 10, 11}]


def face_ring(z, half):
    left = [V(x, y, z) for x, y in half]
    return left + [mirror(p) for p in reversed(left[1:-1])]


def head_rings():
    return [face_ring(z, half) for z, half in HEAD]


def skull_point(z, column, depth=0.0):
    rings = head_rings()
    for lo, hi in zip(rings, rings[1:]):
        if lo[0].z <= z <= hi[0].z:
            t = (z - lo[0].z) / (hi[0].z - lo[0].z)
            c = min(int(column), 5)
            u = column - c
            p = lo[c].lerp(lo[c + 1], u).lerp(hi[c].lerp(hi[c + 1], u), t)
            return p + depth * V(p.x, p.y - SKULL_Y, 0).normalized()
    raise ValueError(f'no head at {z}')


def face_triangles():
    rings = head_rings()
    triangles = []
    for lo, hi in zip(rings, rings[1:]):
        for a, b in ((11, 0), (0, 1), (10, 11), (1, 2), (9, 10), (2, 3)):
            triangles += [(lo[a], lo[b], hi[b]), (lo[a], hi[b], hi[a])]
    return triangles


def head(crest=None):
    with bone('head'):
        skull()
        face()
        moustache()
        helm()
        if crest is not None:
            crest()
    with bone('beard'):
        beard()
    with bone('hair'):
        hair()
    joint('neck', NECK)
    joint('crown', HELM_TOP)
    joint('mouth', MOUTH)
    joint('beard_root', BEARD_ROOT)
    joint('beard_tip', BEARD_TIP)
    joint('hair_root', HAIR_ROOT)
    joint('hair_tip', HAIR_TIP)


def skull():
    rings = head_rings()
    n = len(rings[0])
    verts, faces, bands = loft(rings)
    face_mats = [0 if k % n in SKIN_COLUMNS[b] else 1 for k, b in enumerate(bands)]
    part('head', verts, faces, [M['skin'], M['hair']], face_mats, inside=V(0, SKULL_Y, 1.32))


NOSE = (V(0, -0.105, 1.39), V(0, -0.143, 1.352), V(0, -0.156, 1.316), V(0, -0.128, 1.303),
        V(0.03, -0.113, 1.31), V(0.018, -0.108, 1.364))
EYE = [(0.02, 1.37), (0.045, 1.377), (0.07, 1.371), (0.046, 1.364)]
BROW = [(0.01, 1.384, 0.012), (0.04, 1.397, 0.016), (0.076, 1.396, 0.014), (0.104, 1.378, 0.008),
        (0.096, 1.37, 0.004), (0.074, 1.381, 0.005), (0.042, 1.384, 0.005), (0.014, 1.375, 0.005)]


def face():
    top, bridge, tip, under, wing, cheek = NOSE
    verts = [top, bridge, tip, under, wing, cheek, mirror(wing), mirror(cheek)]
    faces = [(0, 5, 1), (5, 4, 1), (1, 4, 2), (4, 3, 2), (0, 1, 7), (7, 1, 6), (1, 2, 6), (6, 2, 3)]
    part('nose', verts, faces, M['skin'], inside=V(0, -0.08, 1.34))

    triangles = face_triangles()
    for s in (-1, 1):
        verts = [eomer.on_face(triangles, s * x, z, 0.003) for x, z in EYE]
        part(f'eye-{s}', verts, [(0, 1, 2, 3)], M['eyes'], outward=V(0, -1, 0))
        verts = [eomer.on_face(triangles, s * x, z, lift) for x, z, lift in BROW]
        part(f'brow-{s}', verts, [(0, 1, 6, 7), (1, 2, 5, 6), (2, 3, 4, 5)], M['hair'], outward=V(0, -1, 0.4))


MOUSTACHE = [
    (V(0.006, -0.121, 1.306), 0.012, 0.016),
    (V(0.04, -0.119, 1.292), 0.014, 0.018),
    (V(0.068, -0.132, 1.262), 0.012, 0.018),
]
MOUSTACHE_TIP = V(0.088, -0.16, 1.205)


def moustache():
    for s in (-1, 1):
        verts = []
        for centre, high, deep in MOUSTACHE:
            c = V(s * centre.x, centre.y, centre.z)
            verts += [c + V(0, 0.004, high), c + V(0, -deep, 0.0), c + V(0, 0.002, -high)]
        verts.append(V(s * MOUSTACHE_TIP.x, MOUSTACHE_TIP.y, MOUSTACHE_TIP.z))
        faces = [(0, 1, 4, 3), (1, 2, 5, 4), (3, 4, 7, 6), (4, 5, 8, 7), (6, 7, 9), (7, 8, 9), (8, 6, 9)]
        part(f'moustache-{s}', verts, faces, M['hair'], inside=sum(verts, Vector()) / len(verts))


BEARD_FACE = [
    [(1.37, 3.0, 0.004), (1.342, 2.4, 0.006), (1.312, 1.7, 0.008), (1.29, 0.9, 0.008), (1.28, 0.0, 0.008)],
    [(1.298, 3.1, 0.016), (1.268, 2.5, 0.022), (1.25, 1.65, 0.026), (1.24, 0.8, 0.028), (1.237, 0.0, 0.028)],
]
BEARD_FALL = [
    [(0.122, -0.062, 1.198), (0.112, -0.128, 1.18), (0.078, -0.162, 1.172), (0.04, -0.178, 1.168),
     (0.0, -0.183, 1.166)],
    [(0.1, -0.106, 1.084), (0.092, -0.164, 1.074), (0.064, -0.19, 1.066), (0.032, -0.199, 1.062),
     (0.0, -0.201, 1.06)],
    [(0.066, -0.126, 0.986), (0.06, -0.166, 0.978), (0.042, -0.18, 0.974), (0.02, -0.186, 0.971),
     (0.0, -0.187, 0.97)],
    [(0.03, -0.136, 0.945), (0.028, -0.158, 0.922), (0.018, -0.168, 0.932), (0.01, -0.166, 0.906),
     (0.0, -0.165, 0.895)],
]
BEARD_RIDGE = 0.01
BEARD_LOCKS = [
    (V(0.112, -0.1, 1.25), V(0.112, -0.152, 1.06), 0.024, 0.02),
    (V(0.07, -0.168, 1.17), V(0.05, -0.19, 0.95), 0.022, 0.012),
]


def beard():
    rings = []
    for row in BEARD_FACE:
        left = [skull_point(z, column, depth) for z, column, depth in row]
        rings.append([mirror(p) for p in left] + left[-2::-1])
    for row in BEARD_FALL:
        left = [V(*p) for p in row]
        ring = [mirror(p) for p in left] + left[-2::-1]
        back = ring[0].y + 0.02
        rings.append([p + BEARD_RIDGE * V(p.x, p.y - back, 0).normalized() if i % 2 else p for i, p in enumerate(ring)])
    verts, faces, _ = loft(rings, closed=False)
    part('beard', verts, faces, M['hair'], inside=lambda c: V(0, -0.06 if c.z > 1.2 else -0.1, c.z))
    for s in (-1, 1):
        for k, (root, tip, width, bulge) in enumerate(BEARD_LOCKS):
            strand(f'beard-lock-{s}-{k}', V(s * root.x, root.y, root.z), V(s * tip.x, tip.y, tip.z), width,
                   V(s * 0.6, -1, 0), M['hair'], bulge=bulge)


N_HAIR = 13
HAIR_FALL = [
    (1.412, 0.117, 0.117, HEAD_Y, 66, 0.0, 0.0),
    (1.3, 0.136, 0.152, 0.048, 70, 0.012, 0.0),
    (1.17, 0.15, 0.206, 0.05, 96, 0.016, 0.0),
    (1.05, 0.118, 0.255, 0.05, 124, 0.012, 0.05),
]
HAIR_LOCKS = [
    (V(0.116, 0.0, 1.37), V(0.152, 0.03, 1.2), 0.026, 0.016),
    (V(0.1, 0.07, 1.36), V(0.13, 0.17, 1.12), 0.028, 0.02),
]


def hair_ring(z, rx, ry, cy, start, ridge, ragged, last):
    ring = []
    for i in range(N_HAIR):
        phi = math.radians(start + (360 - 2 * start) * i / (N_HAIR - 1))
        out = 1 + (ridge / rx if i % 2 else -0.3 * ridge / rx)
        tip = (ragged * (0.6 + 0.4 * ((i * 7) % 5) / 4) if i % 2 else -0.25 * ragged) if last else 0.0
        ring.append(V(out * rx * math.sin(phi), cy - out * ry * math.cos(phi), z - tip))
    return ring


def hair():
    rings = [hair_ring(*level, k == len(HAIR_FALL) - 1) for k, level in enumerate(HAIR_FALL)]
    verts, faces, _ = loft(rings, closed=False)
    part('hair', verts, faces, M['hair'], inside=lambda c: V(0, 0.04, min(c.z, 1.36)))
    for s in (-1, 1):
        for k, (root, tip, width, bulge) in enumerate(HAIR_LOCKS):
            strand(f'hair-lock-{s}-{k}', V(s * root.x, root.y, root.z), V(s * tip.x, tip.y, tip.z), width,
                   V(s, 0.3, 0.2), M['hair'], bulge=bulge)


N_HELM = 12
HELM = [
    (1.398, 1.4, 1.404, 0.127, 0.0),
    (1.447, 1.447, 1.451, 0.128, 0.0),
    (1.452, 1.452, 1.456, 0.117, 0.006),
    (1.535, 1.535, 1.537, 0.096, 0.007),
    (1.6, 1.6, 1.6, 0.054, 0.005),
]
HELM_BANDS = [1, 0, 0, 0]
HELM_TOP = V(0, HEAD_Y, 1.642)
SPANGEN = (0, 3, 6, 9)


def helm_ring(z_side, z_back, z_front, r, ridge):
    ring = []
    for i in range(N_HELM):
        a = math.tau * i / N_HELM
        back, front = max(0.0, math.sin(a)) ** 2, max(0.0, -math.sin(a)) ** 2
        z = z_side + (z_back - z_side) * back + (z_front - z_side) * front
        k = r + (ridge if i in SPANGEN else 0.0)
        ring.append(V(k * math.cos(a), HEAD_Y + k * math.sin(a), z))
    return ring


def helm():
    rings = [helm_ring(*level) for level in HELM]
    verts, faces, bands = loft(rings)
    face_mats = [HELM_BANDS[b] for b in bands]
    apex, last = len(verts), (len(rings) - 1) * N_HELM
    verts.append(HELM_TOP)
    faces += [(last + i, last + (i + 1) % N_HELM, apex) for i in range(N_HELM)]
    face_mats += [0] * N_HELM
    part('helm', verts, faces, [M['steel'], M['trim']], face_mats, inside=V(0, HEAD_Y, 1.45))
    cone('helm-spike', HELM_TOP - V(0, 0, 0.022), HELM_TOP + V(0, 0, 0.066), 0.022, M['trim'], n=6, back=None)


MANTLE = [
    (1.072, 0.302, 0.198, 0.05, 9, 0.018, 0.012),
    (1.135, 0.312, 0.207, 0.05, 8, 0.0, 0.012),
    (1.202, 0.236, 0.172, 0.05, 7, 0.0, 0.022),
    (1.205, 0.116, 0.11, 0.055, 10, 0.0, 0.062),
]
BROOCHES = (-55, -125)


def mantle():
    with bone('spine'):
        rings = [eomer.mantle_ring(*level) for level in MANTLE]
        verts, faces, _ = loft(rings, closed=False)
        part('mantle', verts, faces, M['team'], inside=V(0, 0.05, 1.08))
        for k, angle in enumerate(BROOCHES):
            brooch(f'brooch-{k}', angle)


def mantle_at(level, degrees):
    z, rx, ry, cy, _, _, rise = level
    a = math.radians(degrees)
    return V(rx * math.cos(a), cy + ry * math.sin(a), z + rise * (1 + math.sin(a)) / 2)


def brooch(name, degrees):
    top, edge = mantle_at(MANTLE[2], degrees), mantle_at(MANTLE[1], degrees)
    out = V(edge.x, edge.y - 0.05, 0).normalized()
    normal = (out * (top.z - edge.z) + V(0, 0, (edge - top).to_2d().length)).normalized()
    at = top.lerp(edge, 0.45)
    cone(name, at - 0.004 * normal, at + 0.018 * normal, 0.032, M['trim'], n=6, back=None)


N_CAPE = 13
CAPE = [
    (1.13, 1.13, 0.27, 0.2, 0.05, 30, 0.0),
    (1.03, 1.045, 0.25, 0.2, 0.058, 26, 0.014),
    (0.93, 0.955, 0.232, 0.204, 0.064, 22, 0.024),
    (0.83, 0.86, 0.222, 0.208, 0.07, 18, 0.034),
]


def cape(hem=None):
    levels = CAPE + list(hem or [])
    with bone('cape'):
        rings = []
        for k, (middle, edge, rx, ry, cy, spread, fold) in enumerate(levels):
            ring = []
            for i in range(N_CAPE):
                a = math.radians(spread + (180 - 2 * spread) * i / (N_CAPE - 1))
                ridge = i % 2
                r = 1 + (fold / ry if ridge else -0.35 * fold / ry)
                z = edge + (middle - edge) * math.sin(a) ** 2
                if k == len(levels) - 1:
                    z -= 0.012 if ridge else -0.004
                ring.append(V(r * rx * math.cos(a), cy + r * ry * math.sin(a), z))
            rings.append(ring)
        verts, faces, _ = loft(rings, closed=False)
        part('cape', verts, faces, M['team'], inside=lambda c: V(0, 0.05, c.z))
    joint('cape_top', V(0, 0.2, 1.13))
    joint('cape_hem', V(0, 0.27, 0.83))


HORN_CURVE = [V(0.22, -0.14, 1.37), V(0.42, -0.13, 1.27), V(0.58, -0.05, 1.43), V(0.65, 0.09, 1.73)]
HORN = [
    (0.0, 0.017, True),
    (0.04, 0.021, True),
    (0.08, 0.02, False),
    (0.33, 0.03, False),
    (0.555, 0.044, True),
    (0.625, 0.05, False),
    (0.875, 0.069, True),
    (0.94, 0.077, True),
    (1.0, 0.096, None),
]
HORN_GRIP = 0.33
HORN_SIDES = 8
HOLLOW = 0.07


def horn_at(t, curve=HORN_CURVE):
    a, b, c, d = curve
    p = (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t**3 * d
    ahead = 3 * (1 - t) ** 2 * (b - a) + 6 * (1 - t) * t * (c - b) + 3 * t * t * (d - c)
    return p, ahead.normalized()


def great_horn(curve=HORN_CURVE, stations=HORN, shoulder=L_SHOULDER, pole=L_POLE):
    points = [horn_at(t, curve)[0] for t, _, _ in stations]
    radii = [r for _, r, _ in stations]
    band_mats = [0 if fitting else 1 for _, _, fitting in stations[:-1]]
    bell, ahead = horn_at(1.0, curve)
    with bone('hand_l'):
        bent_tube('horn', points, radii, [M['trim'], M['horn']], band_mats, n=HORN_SIDES, phase=22.5, start='cap')
        verts = path_rings(points, radii, HORN_SIDES, 22.5)[-1] + [bell - HOLLOW * ahead]
        faces = wind(verts, [(i, (i + 1) % HORN_SIDES, HORN_SIDES) for i in range(HORN_SIDES)], outward=ahead)
        part('horn-hollow', verts, faces, M['hollow'])

    fist, along = horn_at(HORN_GRIP, curve)
    bend = elbow(shoulder, fist, pole)
    wrist = fist + (bend - fist).normalized() * 0.05
    arm('left', shoulder, bend, wrist, fist, along)
    axis = (bell - fist).normalized()
    piece = curve[0] - fist
    away = -(piece - piece.dot(axis) * axis).normalized()
    hold('l', fist, bell, bell + 0.1 * away)
    joint('mouthpiece', curve[0])


def reins(mount, leaning=LEANING):
    hand = leaning @ R_FIST
    for s, bit in zip((-1, 1), mount.bits):
        mid = mount.turned(V(s * 0.125, -0.52, 0.92))
        held = hand + V(-s * 0.012, 0.0, -0.01)
        path = [bit, mid, held]
        width = V(0, 0, 0.012)
        verts = [p + width for p in path] + [p - width for p in path]
        faces = [(0, 1, 4, 3), (1, 2, 5, 4)]

        def end(p, bit=bit, held=held):
            return 'mount_head' if (p - bit).length < 0.02 else 'hand_r' if (p - held).length < 0.02 else None

        with bone('mount_neck', follows=end):
            part(f'rein-{s}', verts, faces, M['leather'], outward=V(s, 0, 0))


def star(mount):
    top = head_ring(*head_row(0.37), grow=0.006)
    middle = head_ring(*head_row(0.42), grow=0.006)
    bottom = head_ring(*head_row(0.47), grow=0.006)
    verts = [top[0], middle[0].lerp(middle[1], 0.28), bottom[0], middle[0].lerp(middle[5], 0.28)]
    verts = [mount.turned(p) for p in verts]
    out = mount.turned(middle[0]) - mount.turned(head_ring(*head_row(0.43))[3])
    with bone('mount_head'):
        part('horse-star', verts, wind(verts, [(0, 1, 2), (0, 2, 3)], outward=out),
             material('blaze', STAR, roughness=0.9))


CLIPS = hanging(hanging(fit({
    'move': ('gallop', {'hand': 'l'}),
    'attack': ('trample', {'hand': 'l'}),
    'cast': ('sound', {'hand': 'l'}),
    'stun': ('reel', {'hand': 'l', 'low': 1.0}),
    'death': ('fall', {'hand': 'l', 'roll': -1.0}),
}, between=True)), bone='hair')


def ride():
    return horse(COAT, POINTS, tack='saddle-cloth', raised=None, turn=-18, rigged=True)


def build(sword=None, steed=None, lean=LEAN, corslet=None, crest=None, horn=None, hem=None):
    reset()
    make_materials()
    if corslet is not None:
        corslet()
    mount = (steed or ride)()
    star(mount)
    eomer.rider_legs()
    fixed = set(bpy.context.scene.objects)
    torso(eomer.seat_surface())
    arm('right', R_SHOULDER, R_ELBOW, R_WRIST, R_FIST, REIN_GRIP)
    head(crest)
    mantle()
    cape(hem)
    great_horn(**(horn or {}))
    if sword is not None:
        sword()
    leaning = leant(lean)
    for obj in bpy.context.scene.objects:
        if obj not in fixed:
            obj.data.transform(leaning)
    reins(mount, leaning)
    bones = {'cape': ('spine', 'cape_top', 'cape_hem'), 'beard': ('head', 'beard_root', 'beard_tip'),
             'hair': ('head', 'hair_root', 'hair_tip')}
    return Rig(kind='mounted', mount=mount.rig, bones=bones, clips=CLIPS)


def main():
    finish('gamling', budget=MOUNTED_BUDGET, rig=build())


if __name__ == '__main__':
    main()
