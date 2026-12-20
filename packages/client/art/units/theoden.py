import importlib
import math
import os
import sys
from dataclasses import dataclass

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from clips import fit, hanging
from kit import (
    BOOTS,
    BRASS,
    EYES,
    LEATHER,
    MAIL,
    MOUNTED_BUDGET,
    STEEL,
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
    mirror,
    nearest_on_polyline,
    part,
    reset,
    strand,
    team_material,
    trim_material,
    tube,
    wind,
)
from mounts import horse
from rig import Rig, hold, joint

eomer = importlib.import_module('eomer')
M = eomer.M

COAT = 0xA9A8A3
POINTS = 0x5A5B5D
SKIN = 0xD6A283
HAIR = 0xDEDBD2
TUNIC = 0x5A6B44
STRAP = 0x2C231C
SOLE = 0x241C17
FULLER = 0x7F8A95
GRIP = 0x3B2A1E


def make_materials():
    M.clear()
    M.update(
        team=team_material(),
        steel=material('steel', STEEL, roughness=0.5, metallic=0.1),
        fuller=material('fuller', FULLER, roughness=0.45, metallic=0.1),
        mail=material('mail', MAIL, roughness=0.8, metallic=0.05),
        skin=material('skin', SKIN, roughness=0.85),
        hair=material('hair', HAIR, roughness=0.9),
        tunic=material('tunic', TUNIC, roughness=0.9),
        leather=material('leather', LEATHER, roughness=0.85),
        strap=material('strap', STRAP, roughness=0.85),
        grip=material('grip', GRIP, roughness=0.9),
        boots=material('boots', BOOTS, roughness=0.9),
        sole=material('sole', SOLE, roughness=0.9),
        gold=material('gold', BRASS, roughness=0.55, metallic=0.1),
        wood=material('wood', WOOD, roughness=0.85),
        eyes=material('eyes', EYES, roughness=0.6),
        trim=trim_material(),
    )


LEAN = 4
PIVOT = V(0, 0.05, 0.80)


@dataclass(frozen=True)
class Seat:
    lean: float
    right: tuple
    left: tuple
    sword: Vector

    @property
    def leaning(self):
        tip = Matrix.Rotation(math.radians(self.lean), 4, 'X')
        return Matrix.Translation(PIVOT) @ tip @ Matrix.Translation(-PIVOT)


R_SHOULDER, R_ELBOW = V(-0.225, 0.05, 1.15), V(-0.36, 0.05, 1.27)
R_WRIST, R_FIST = V(-0.465, 0.005, 1.395), V(-0.483, -0.002, 1.43)
L_SHOULDER, L_ELBOW = V(0.225, 0.05, 1.15), V(0.30, 0.04, 0.975)
L_WRIST, L_FIST = V(0.205, -0.08, 0.935), V(0.16, -0.125, 0.928)
SWORD = V(-0.1, -0.1, 1.0).normalized()
REINS = V(0.3, -0.5, 0.8)
SEAT = Seat(LEAN, (R_SHOULDER, R_ELBOW, R_WRIST, R_FIST), (L_SHOULDER, L_ELBOW, L_WRIST, L_FIST), SWORD)
LEANING = SEAT.leaning

PELVIS, WAIST = V(0, 0.05, 0.80), V(0, 0.05, 0.94)
BELT = [(0.915, 0.176, 0.128, 0.05), (0.967, 0.18, 0.13, 0.05)]
CHEST = [
    (0.925, 0.165, 0.112, 0.05),
    (1.08, 0.207, 0.133, 0.04),
    (1.245, 0.075, 0.07, 0.06),
]

def torso(seat):
    with bone('hips'):
        for s in (-1, 1):
            rings = [eomer.skirt_half(s, *level, k == len(eomer.SKIRT) - 1, seat)
                     for k, level in enumerate(eomer.SKIRT)]
            verts, faces, _ = loft(rings, closed=False)
            part(f'skirt-{s}', verts, faces, M['mail'], inside=lambda c: V(0, 0.05, c.z - 0.08))
        rings = [ellipse(0, cy, z, rx, ry, 12, 15) for z, rx, ry, cy in BELT]
        verts, faces, _ = loft(rings)
        part('belt', verts, faces, M['leather'], inside=lambda c: V(0, 0.05, c.z))
        front = BELT[0][3] - BELT[1][2] - 0.008
        box('buckle', V(0, front, 0.941), [V(0, -1, 0), V(1, 0, 0), V(0, 0, 1)], (0.01, 0.034, 0.03), M['trim'], 0.75)
    rings = [ellipse(0, cy, z, rx, ry, 10, 18) for z, rx, ry, cy in CHEST]
    verts, faces, _ = loft(rings)
    with bone('spine'):
        part('chest', verts, faces, M['mail'], inside=lambda c: V(0, 0.05, c.z))
    joint('pelvis', PELVIS)
    joint('waist', WAIST)


SLEEVE = [(-0.04, 0.082), (0.55, 0.077), (1.1, 0.066)]
FOREARM = [(-0.15, 0.06), (0.3, 0.064)]
BRACER = [(0.26, 0.069), (0.36, 0.073), (1.02, 0.064)]


def arm(side, shoulder, elbow, wrist, fist, grip):
    s = side[0]
    with bone(f'upper_arm_{s}'):
        tube(f'sleeve-{side}', shoulder, elbow, SLEEVE, M['mail'], n=8, phase=22.5)
    with bone(f'forearm_{s}'):
        tube(f'forearm-{side}', elbow, wrist, FOREARM, M['tunic'])
        tube(f'bracer-{side}', elbow, wrist, BRACER, [M['strap'], M['leather']], [0, 1], phase=30)
    with bone(f'hand_{s}'):
        eomer.hand(side, fist, grip, wrist - elbow)
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', elbow)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', fist)


def arms(seat):
    arm('right', *seat.right, seat.sword)
    arm('left', *seat.left, REINS)


HEAD_Y = 0.03
NECK = V(0, 0.05, 1.25)
SKIN_COLUMNS = [set(range(12)), {0, 1, 2, 3, 8, 9, 10, 11}, {0, 1, 2, 3, 8, 9, 10, 11}, {0, 1, 2, 9, 10, 11},
                {0, 1, 2, 9, 10, 11}]


def head(long=True):
    with bone('head'):
        skull()
        face()
        helm()
    with bone('beard'):
        beard()
    if long:
        with bone('hair'):
            hair()
    joint('neck', NECK)
    joint('crown', HELM_TOP)
    joint('beard_root', BEARD_ROOT)
    joint('beard_tip', BEARD_TIP)
    joint('hair_root', HAIR_ROOT)
    joint('hair_tip', HAIR_TIP)


def skull():
    rings = eomer.head_rings()
    n = len(rings[0])
    verts, faces, bands = loft(rings)
    face_mats = [0 if k % n in SKIN_COLUMNS[b] else 1 for k, b in enumerate(bands)]
    part('head', verts, faces, [M['skin'], M['hair']], face_mats, inside=V(0, eomer.FACE_Y, 1.3))


def on_face(x, z, lift):
    return eomer.on_face(eomer.face_triangles(), x, z, lift)


NOSE = [V(0, -0.0806, 1.388), V(0, -0.0985, 1.355), V(0, -0.112, 1.318), V(0, -0.0905, 1.305),
        V(0.0225, -0.0802, 1.31), V(0.0132, -0.0778, 1.366)]
EYE = [(0.023, 1.364), (0.044, 1.371), (0.064, 1.365), (0.045, 1.359)]
BROW = [(0.01, 1.383), (0.046, 1.395), (0.086, 1.384), (0.094, 1.366), (0.05, 1.379), (0.014, 1.373)]
BROW_LIFT = [0.009, 0.01, 0.008, 0.004, 0.004, 0.004]
LIPS = [(-0.022, 1.277), (0.0, 1.279), (0.022, 1.277), (0.016, 1.273), (0.0, 1.274), (-0.016, 1.273)]
TACHE = [(0.0, 1.303, 0.006), (0.024, 1.3, 0.007), (0.046, 1.282, 0.009), (0.06, 1.236, 0.03),
         (0.036, 1.272, 0.014), (0.0, 1.29, 0.01)]


def face():
    top, bridge, tip, under, wing, cheek = NOSE
    verts = [top, bridge, tip, under, wing, cheek, mirror(wing), mirror(cheek)]
    faces = [(0, 5, 1), (5, 4, 1), (1, 4, 2), (4, 3, 2), (0, 1, 7), (7, 1, 6), (1, 2, 6), (6, 2, 3)]
    part('nose', verts, faces, M['skin'], inside=V(0, -0.05, 1.34))
    for s in (-1, 1):
        part(f'eye-{s}', [on_face(s * x, z, 0.002) for x, z in EYE], [(0, 1, 2, 3)], M['eyes'], outward=V(0, -1, 0))
        verts = [on_face(s * x, z, lift) for (x, z), lift in zip(BROW, BROW_LIFT)]
        part(f'brow-{s}', verts, [(0, 1, 4, 5), (1, 2, 3, 4)], M['hair'], outward=V(0, -1, 0.3))
    part('mouth', [on_face(x, z, 0.002) for x, z in LIPS], [(0, 1, 4, 5), (1, 2, 3, 4)], M['eyes'],
         outward=V(0, -1, 0))
    verts = [on_face(x, z, lift) for x, z, lift in TACHE]
    verts += [mirror(p) for p in verts[1:5]]
    faces = [(0, 1, 4, 5), (1, 2, 4), (2, 3, 4), (0, 5, 9, 6), (6, 9, 7), (7, 9, 8)]
    part('moustache', verts, faces, M['hair'], outward=V(0, -1, 0))


BEARD_ROOT, BEARD_TIP = V(0, -0.07, 1.31), V(0, -0.17, 0.92)
BEARD_FACE = [
    [(1.372, 3.05, 0.004), (1.31, 2.5, 0.006), (1.284, 1.7, 0.006), (1.266, 0.85, 0.006), (1.262, 0.0, 0.006)],
    [(1.29, 3.1, 0.012), (1.256, 2.45, 0.018), (1.236, 1.6, 0.022), (1.228, 0.8, 0.024), (1.226, 0.0, 0.024)],
]
BEARD_FALL = [
    [(0.102, -0.004, 1.215), (0.095, -0.06, 1.196), (0.073, -0.102, 1.182), (0.038, -0.124, 1.175), (0, -0.13, 1.172)],
    [(0.1, -0.05, 1.118), (0.092, -0.1, 1.1), (0.069, -0.133, 1.09), (0.036, -0.148, 1.085), (0, -0.153, 1.083)],
    [(0.076, -0.084, 1.022), (0.068, -0.114, 1.004), (0.051, -0.136, 0.995), (0.026, -0.147, 0.99), (0, -0.15, 0.989)],
    [(0.05, -0.1, 0.958), (0.043, -0.123, 0.944), (0.032, -0.137, 0.932), (0.016, -0.143, 0.922), (0, -0.144, 0.93)],
]
BEARD_RAGGED = [0.03, 0.0, 0.04, 0.0, 0.0, 0.0, 0.04, 0.0, 0.03]
BEARD_LOCKS = [
    (V(0.052, -0.122, 1.19), V(0.038, -0.149, 1.0), 0.018, 0.008),
    (V(0.017, -0.137, 1.17), V(0.01, -0.153, 0.95), 0.016, 0.01),
]


def beard_row(left):
    return [mirror(p) for p in left] + left[-2::-1]


def beard():
    rows = [beard_row([eomer.skull_point(z, column, depth) for z, column, depth in row]) for row in BEARD_FACE]
    rows += [beard_row([V(*p) for p in row]) for row in BEARD_FALL]
    verts, faces, _ = loft(rows, closed=False)
    last = (len(rows) - 1) * len(rows[0])
    for i, drop in enumerate(BEARD_RAGGED[:-1]):
        if drop:
            a, b = verts[last + i], verts[last + i + 1]
            verts.append((a + b) / 2 - V(0, 0, drop))
            faces.append((last + i, last + i + 1, len(verts) - 1))
    middle = nearest_on_polyline([V(0, -0.02, 1.32), V(0, -0.05, 1.18), V(0, -0.08, 0.95)])
    part('beard', verts, wind(verts, faces, inside=middle), M['hair'])
    for s in (-1, 1):
        for k, (root, tip, width_, bulge) in enumerate(BEARD_LOCKS):
            strand(f'beard-lock-{s}-{k}', eomer.mirrored(root, s), eomer.mirrored(tip, s), width_, V(0.3 * s, -1, 0),
                   M['hair'], bulge=bulge)


HAIR_ROOT, HAIR_TIP = V(0, 0.05, 1.40), V(0, 0.31, 1.0)
HAIR_UNDER = (66, 11, [
    (1.405, 1.405, 0.12, 0.116, 0.03, 0.0, 0.0),
    (1.29, 1.34, 0.136, 0.152, 0.04, 0.016, 0.0),
    (1.16, 1.27, 0.146, 0.2, 0.05, 0.02, 0.0),
    (1.04, 1.24, 0.14, 0.235, 0.055, 0.022, 0.05),
])
HAIR_OVER = (80, 7, [
    (1.403, 1.403, 0.126, 0.122, 0.03, 0.0, 0.0),
    (1.31, 1.35, 0.146, 0.165, 0.04, 0.018, 0.0),
    (1.21, 1.3, 0.15, 0.215, 0.05, 0.02, 0.055),
])
HAIR_LOCKS = [
    (V(0.112, -0.03, 1.392), V(0.15, -0.065, 1.245), 0.024, 0.016),
    (V(0.124, 0.02, 1.395), V(0.172, 0.0, 1.24), 0.024, 0.014),
]


def hair_ring(z_back, z_side, rx, ry, cy, ridge, ragged, start, n, last):
    ring = []
    for i in range(n):
        phi = math.radians(start + (360 - 2 * start) * i / (n - 1))
        out = 1 + (ridge / rx if i % 2 else -0.3 * ridge / rx)
        back = max(0.0, -math.cos(phi)) ** 1.5
        z = z_side + (z_back - z_side) * back
        tip = (ragged * (0.6 + 0.4 * ((i * 7) % 5) / 4) if i % 2 else -0.25 * ragged) if last else 0.0
        ring.append(V(out * rx * math.sin(phi), cy - out * ry * math.cos(phi), z - tip))
    return ring


def hair_layer(name, spec, cover):
    start, n, levels = spec
    rings = [hair_ring(*level, start, n, k == len(levels) - 1) for k, level in enumerate(levels)]
    rings = [rings[0]] + [[lying(p, cover, HAIR_CLEAR) for p in ring] for ring in rings[1:]]
    verts, faces, _ = loft(rings, closed=False)
    part(name, verts, faces, M['hair'], inside=lambda c: V(0, HEAD_Y, min(c.z, 1.34)))


HAIR_CLEAR = 0.012


def lying(p, cover, clear):
    at, normal, _, _ = cover.find_nearest(p)
    gap = (p - at).dot(normal)
    return p if gap >= clear else p + (clear - gap) * normal


def shell(*sheets):
    verts, faces = [], []
    for rings, inside in sheets:
        sheet, quads, _ = loft(rings, closed=False)
        base = len(verts)
        verts += sheet
        faces += [tuple(base + i for i in f) for f in wind(sheet, quads, inside=inside)]
    return BVHTree.FromPolygons(verts, faces)


def hair():
    cover = shell((mantle_rings(), MANTLE_INSIDE), (cape_rings(), cape_inside))
    hair_layer('hair-under', HAIR_UNDER, cover)
    hair_layer('hair-over', HAIR_OVER, cover)
    for s in (-1, 1):
        for k, (root, tip, width, bulge) in enumerate(HAIR_LOCKS):
            tip = lying(eomer.mirrored(tip, s), cover, HAIR_CLEAR + 0.01)
            strand(f'lock-{s}-{k}', eomer.mirrored(root, s), tip, width, V(s, -0.2, 0.3), M['hair'], bulge=bulge)


HELM = [
    (1.396, 1.392, 1.402, 0.128, 0.0),
    (1.452, 1.452, 1.456, 0.13, 0.0),
    (1.535, 1.535, 1.537, 0.104, 0.012),
    (1.59, 1.59, 1.59, 0.062, 0.01),
]
HELM_BANDS = [1, 0, 0]
HELM_TOP = V(0, HEAD_Y, 1.618)
TINES = 8
TINE_HALF, TINE_FRONT, TINE_HIGH = 0.03, 0.1, 0.074


def helm():
    rings = [eomer.helm_ring(*level) for level in HELM]
    verts, faces, bands = loft(rings)
    face_mats = [HELM_BANDS[b] for b in bands]
    apex, last = len(verts), (len(rings) - 1) * eomer.N_HELM
    verts.append(HELM_TOP)
    faces += [(last + i, last + (i + 1) % eomer.N_HELM, apex) for i in range(eomer.N_HELM)]
    face_mats += [0] * eomer.N_HELM
    part('helm', verts, faces, [M['steel'], M['gold']], face_mats, inside=V(0, HEAD_Y, 1.45))
    z0, r0 = HELM[1][0], HELM[1][3]
    for k in range(TINES):
        a = math.radians(270 + 360 * k / TINES)
        out = V(math.cos(a), math.sin(a), 0)
        along = V(-math.sin(a), math.cos(a), 0)
        rise = TINE_FRONT if k == 0 else TINE_HIGH
        foot = V(0, HEAD_Y, z0 + (0.004 if k == 0 else 0.0)) + (r0 - 0.002) * out
        verts = [foot + TINE_HALF * along, foot - 0.018 * out, foot - TINE_HALF * along,
                 foot + 0.006 * out + V(0, 0, 0.45 * rise), foot - 0.006 * out + V(0, 0, rise)]
        faces = [(0, 3, 4), (3, 2, 4), (2, 1, 4), (1, 0, 4)]
        part(f'tine-{k}', verts, faces, M['gold'], inside=foot - 0.01 * out + V(0, 0, 0.02))


MANTLE = [
    (1.072, 0.303, 0.2, 0.05, 30, 0.018, 0.012),
    (1.135, 0.312, 0.207, 0.05, 28, 0.0, 0.012),
    (1.205, 0.236, 0.172, 0.05, 26, 0.0, 0.022),
    (1.2, 0.118, 0.112, 0.055, 30, 0.0, 0.065),
]
MANTLE_INSIDE = V(0, 0.05, 1.08)
CLASP_AT, CLASP_DOWN = 0.45, 0.3


def mantle_rings():
    return [eomer.mantle_ring(*level) for level in MANTLE]


def mantle():
    rings = mantle_rings()
    with bone('spine'):
        verts, faces, _ = loft(rings, closed=False)
        part('mantle', verts, faces, M['team'], inside=MANTLE_INSIDE)
        for s, (i, j) in ((1, (0, 1)), (-1, (-1, -2))):
            high = rings[2][i].lerp(rings[2][j], CLASP_AT)
            low = rings[1][i].lerp(rings[1][j], CLASP_AT)
            centre = high.lerp(low, 1 - CLASP_DOWN)
            out = (centre - V(0, MANTLE_INSIDE.y, centre.z)).normalized()
            cone(f'clasp-{s}', centre + 0.004 * out, centre + 0.02 * out, 0.022, M['trim'], n=6, phase=90,
                 back=centre - 0.01 * out)


CAPE_TOP, CAPE_HEM = V(0, 0.2, 1.13), V(0, 0.27, 0.83)
N_CAPE = 13
CAPE = [
    (1.13, 1.13, 0.27, 0.2, 0.05, 30, 0.0),
    (1.03, 1.045, 0.25, 0.2, 0.058, 26, 0.014),
    (0.93, 0.955, 0.232, 0.204, 0.064, 22, 0.024),
    (0.83, 0.86, 0.222, 0.208, 0.07, 18, 0.034),
]


def cape_inside(c):
    return V(0, 0.05, c.z)


def cape_rings():
    rings = []
    for k, (middle, edge, rx, ry, cy, spread, fold) in enumerate(CAPE):
        ring = []
        for i in range(N_CAPE):
            a = math.radians(spread + (180 - 2 * spread) * i / (N_CAPE - 1))
            ridge = i % 2
            r = 1 + (fold / ry if ridge else -0.35 * fold / ry)
            z = edge + (middle - edge) * math.sin(a) ** 2
            if k == len(CAPE) - 1:
                z -= 0.012 if ridge else -0.004
            ring.append(V(r * rx * math.cos(a), cy + r * ry * math.sin(a), z))
        rings.append(ring)
    return rings


def cape(folded=True):
    if folded:
        with bone('cape'):
            verts, faces, _ = loft(cape_rings(), closed=False)
            part('cape', verts, faces, M['team'], inside=cape_inside)
    joint('cape_top', CAPE_TOP)
    joint('cape_hem', CAPE_HEM)


SHIELD_CENTRE = V(0.27, -0.1, 0.975)
SHIELD_TURN = Matrix.Rotation(math.radians(35), 3, 'Z') @ Matrix.Rotation(math.radians(-10), 3, 'X')
SHIELD_SIDES = 12
SHIELD_PROFILE = [
    (0.198, 0.014),
    (0.208, -0.006),
    (0.19, -0.022),
    (0.062, -0.042),
]
SHIELD_BANDS = [3, 3, 0]
SHIELD_BOSS = -0.1


def round_shield():
    n = SHIELD_SIDES

    def ring(r, y):
        angles = (math.tau * (i + 0.5) / n for i in range(n))
        return [V(r * math.cos(a), y, r * math.sin(a)) for a in angles]

    verts, faces, bands = loft([ring(r, y) for r, y in SHIELD_PROFILE])
    face_mats = [SHIELD_BANDS[b] for b in bands]
    apex, last = len(verts), (len(SHIELD_PROFILE) - 1) * n
    verts.append(V(0, SHIELD_BOSS, 0))
    faces += [(last + i, last + (i + 1) % n, apex) for i in range(n)]
    face_mats += [1] * n
    faces.append(tuple(reversed(range(n))))
    face_mats.append(2)
    placed = [SHIELD_CENTRE + SHIELD_TURN @ v for v in verts]
    with bone('forearm_l'):
        part('shield', placed, faces, [M['gold'], M['steel'], M['wood'], M['trim']], face_mats, inside=SHIELD_CENTRE)


GUARD, BLADE_LENGTH = 0.075, 0.59
BLADE = [(0.0, 0.046, 0.013, 0.012), (0.78, 0.038, 0.01, 0.009), (0.9, 0.026, 0.005, 0.007)]
QUILLON, QUILLON_RISE = 0.1, 0.022


def herugrim(seat):
    with bone('hand_r'):
        grip, point, edge = sword(seat)
    hold('r', grip, point, point + 0.1 * edge)


def sword(seat):
    leaning = seat.leaning
    grip = leaning @ seat.right[3]
    along = (leaning.to_3x3() @ seat.sword).normalized()
    across = along.cross(V(0, 1, 0)).normalized()
    thick = across.cross(along)
    guard = grip + GUARD * along

    def section(t, w, f, d):
        c = guard + t * BLADE_LENGTH * along
        return [c + w * across, c + f * across + d * thick, c - f * across + d * thick, c - w * across,
                c - f * across - d * thick, c + f * across - d * thick]

    rings = [section(*s) for s in BLADE]
    verts, faces, _ = loft(rings)
    face_mats = [1 if k % 6 in (1, 4) else 0 for k in range(len(faces))]
    point = guard + BLADE_LENGTH * along
    verts.append(point)
    last = (len(rings) - 1) * 6
    faces += [(last + i, last + (i + 1) % 6, len(verts) - 1) for i in range(6)]
    face_mats += [0] * 6
    part('blade', verts, faces, [M['steel'], M['fuller']], face_mats,
         inside=lambda c: guard + (c - guard).dot(along) * along)
    tips = [guard + s * QUILLON * across + QUILLON_RISE * along for s in (-1, 1)]
    points = [tips[0], guard - 0.004 * along, tips[1]]
    ends = [tip + 0.014 * (tip - guard).normalized() for tip in tips]
    bent_tube('guard', points, [(0.009, 0.008), (0.018, 0.013), (0.009, 0.008)], M['trim'], n=4, phase=45,
              side=thick, start=ends[0], end=ends[1])
    tube('grip', grip - 0.064 * along, guard, [(0, 0.017), (1, 0.015)], M['grip'])
    knob = grip - 0.074 * along
    cone('pommel', knob, knob - 0.03 * along, 0.026, M['trim'], n=6, back=knob + 0.014 * along)
    return grip, point, across


def reins(mount, seat):
    hand = seat.leaning @ seat.left[3]
    for s, bit in zip((-1, 1), mount.bits):
        mid = mount.turned(V(s * 0.125, -0.52, 0.92))
        held = hand + V(-s * 0.012, 0.0, -0.01)
        path = [bit, mid, held]
        width = V(0, 0, 0.012)
        verts = [p + width for p in path] + [p - width for p in path]
        faces = [(0, 1, 4, 3), (1, 2, 5, 4)]

        def end(p, bit=bit, held=held):
            return 'mount_head' if (p - bit).length < 0.02 else 'hand_l' if (p - held).length < 0.02 else None

        with bone('mount_neck', follows=end):
            part(f'rein-{s}', verts, faces, M['leather'], outward=V(s, 0, 0))


CLIPS = hanging(hanging(fit({
    'move': ('gallop', {}),
    'attack': ('cut', {}),
    'cast': ('charge', {}),
    'stun': ('reel', {'low': 1.0}),
    'death': ('fall', {'roll': -1.0}),
}, between=True)), bone='hair')


def snowmane():
    return horse(COAT, POINTS, blaze=None, stripe=False, tack='saddle-cloth', raised='right', turn=-28, rigged=True)


def build(cloak=None, shield=None, hair=None, mount=None, seat=SEAT):
    reset()
    make_materials()
    steed = (mount or snowmane)()
    eomer.rider_legs()
    fixed = set(bpy.context.scene.objects)
    torso(eomer.seat_surface())
    arms(seat)
    head(hair is None)
    mantle()
    cape(folded=cloak is None)
    (shield or round_shield)()
    for obj in bpy.context.scene.objects:
        if obj not in fixed:
            obj.data.transform(seat.leaning)
    if hair is not None:
        hair()
    if cloak is not None:
        cloak()
    herugrim(seat)
    reins(steed, seat)
    bones = {'cape': ('spine', 'cape_top', 'cape_hem'), 'beard': ('head', 'beard_root', 'beard_tip'),
             'hair': ('head', 'hair_root', 'hair_tip')}
    return Rig(kind='mounted', mount=steed.rig, bones=bones, clips=CLIPS)


def main():
    finish('theoden', budget=MOUNTED_BUDGET, rig=build())


if __name__ == '__main__':
    main()
