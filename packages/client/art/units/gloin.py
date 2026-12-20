import importlib
import math
import os
import sys

import bpy
from mathutils import Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from clips import fit, made, resting
from footwork import on_foot
from kit import (
    BOOTS,
    EYES,
    LEATHER,
    STEEL,
    WOOD,
    V,
    bent_tube,
    bone,
    box,
    cone,
    ellipse,
    finish,
    flat,
    lean,
    loft,
    material,
    mirror,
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

BEARD = 0xA25A3A
GREY = 0xB4ACA2
SKIN = 0xD49C7E
COAT = 0x4F3E31
BREECHES = 0x4E4339
STRAP = 0x3B2A1F
SOLE = 0x211915
LINING = 0x33281F

M = {}


def make_materials():
    M.update(
        team=team_material(),
        lining=material('lining', LINING, roughness=0.95),
        steel=material('steel', STEEL, roughness=0.5, metallic=0.1),
        beard=material('beard', BEARD, roughness=0.9),
        grey=material('grey', GREY, roughness=0.9),
        skin=material('skin', SKIN, roughness=0.85),
        coat=material('coat', COAT, roughness=0.8),
        leather=material('leather', LEATHER, roughness=0.85),
        strap=material('strap', STRAP, roughness=0.85),
        boots=material('boots', BOOTS, roughness=0.9),
        sole=material('sole', SOLE, roughness=0.9),
        cloth=material('cloth', BREECHES, roughness=0.9),
        trim=trim_material(),
        wood=material('wood', WOOD, roughness=0.85),
        eyes=material('eyes', EYES, roughness=0.6),
    )
    gimli.M.update(M)


LEAN = 4
PIVOT = V(0, 0, 0.33)

RIGHT_ANKLE, RIGHT_YAW = V(-0.17, 0.05, 0.10), -18
LEFT_ANKLE, LEFT_YAW = V(0.175, -0.045, 0.10), 16

SOLE_OUTLINE = [(0.0, -0.156), (0.066, -0.134), (0.094, -0.02), (0.078, 0.076), (0.0, 0.092)]
BOOT_RINGS = [
    (0.0, SOLE_OUTLINE),
    (0.028, SOLE_OUTLINE),
    (0.078, [(0.0, -0.116), (0.064, -0.104), (0.09, -0.014), (0.075, 0.072), (0.0, 0.088)]),
    (0.15, [(0.0, -0.058), (0.064, -0.046), (0.083, 0.0), (0.07, 0.068), (0.0, 0.082)]),
]
BOOT_BANDS = [0, 1, 1]
CUFF = [(0.102, 1.3, 1.22, 0.008), (0.182, 1.2, 1.2, 0.0)]


def boot(s, ankle, yaw):
    turn = Matrix.Rotation(math.radians(yaw), 3, 'Z')
    at = V(ankle.x, ankle.y, 0)
    joint(f'toe_{s}', at + turn @ V(0, -0.127, 0.025))
    rings = [[at + turn @ V(x, y, z) for x, y in outline(half)] for z, half in BOOT_RINGS]
    ring_band(f'boot-{s}', rings, [M['sole'], M['boots']], BOOT_BANDS, at + V(0, 0, 0.07))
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


LEGS = [('r', V(-0.11, 0.02, 0.36), RIGHT_ANKLE, RIGHT_YAW), ('l', V(0.11, 0.0, 0.36), LEFT_ANKLE, LEFT_YAW)]
KNEE_AHEAD = 0.014
OVERLAP = 0.035


def legs():
    for s, hip, ankle, yaw in LEGS:
        ahead = Matrix.Rotation(math.radians(yaw), 3, 'Z') @ V(0, -1, 0)
        knee = hip.lerp(ankle, 0.5) + KNEE_AHEAD * ahead
        thigh, shin = (knee - hip).length, (ankle - knee).length
        with bone(f'thigh_{s}'):
            tube(f'thigh-{s}', hip, knee, [(0, 0.092), (1 + OVERLAP / thigh, 0.08)], M['cloth'])
        with bone(f'shin_{s}'):
            tube(f'shin-{s}', knee, ankle, [(-OVERLAP / shin, 0.076), (1, 0.068)], M['cloth'])
        with bone(f'foot_{s}'):
            boot(s, ankle, yaw)
        joint(f'hip_{s}', hip)
        joint(f'knee_{s}', knee)
        joint(f'ankle_{s}', ankle)


N_COAT = 13
SKIRT = [
    (0.235, 0.304, 0.264, 0.0, 21, 0.016),
    (0.268, 0.298, 0.258, 0.0, 19, 0.014),
    (0.345, 0.278, 0.242, -0.004, 14, 0.01),
    (0.405, 0.288, 0.256, -0.016, 8, 0.004),
    (0.45, 0.298, 0.264, -0.02, 5, 0.0),
]
SKIRT_BANDS = [1, 0, 0, 0]
HEM_DROP = 0.014
PANEL = [[(-0.12, -0.2, 0.25), (0.0, -0.212, 0.244), (0.12, -0.2, 0.25)],
         [(-0.06, -0.234, 0.43), (0.0, -0.24, 0.43), (0.06, -0.234, 0.43)]]
BELT = [(0.428, 0.302, 0.268, -0.02), (0.496, 0.31, 0.274, -0.022)]
CHEST = [
    (0.44, 0.285, 0.25, -0.02),
    (0.53, 0.322, 0.284, -0.032),
    (0.62, 0.326, 0.276, -0.024),
    (0.715, 0.3, 0.205, 0.005),
]
PELVIS, WAIST = V(0, 0, 0.33), V(0, 0.02, 0.46)
STUDS = [40, 115, 150]
BUCKLE_AT = V(0, -0.285, 0.462)
POUCH = (215, 0.392)


def skirt_ring(z, rx, ry, cy, gap, fold, hem=False):
    ring = []
    for i in range(N_COAT):
        a = math.radians(-90 + gap + (360 - 2 * gap) * i / (N_COAT - 1))
        k = 1 + (fold / ry if i % 2 else 0)
        drop = HEM_DROP if hem and i % 2 else 0.0
        ring.append(V(k * rx * math.cos(a), cy + k * ry * math.sin(a), z - drop))
    return ring


def torso():
    rings = [skirt_ring(*level, hem=k == 0) for k, level in enumerate(SKIRT)]
    verts, faces, bands = loft(rings, closed=False)
    with bone('hips'):
        part('skirt', verts, faces, [M['coat'], M['leather']], [SKIRT_BANDS[b] for b in bands],
             inside=lambda c: V(0, 0, c.z))
        verts, faces, _ = loft([[V(*p) for p in row] for row in PANEL], closed=False)
        part('panel', verts, faces, M['cloth'], outward=V(0, -1, 0))
        rings = [ellipse(0, cy, z, rx, ry, 12, 15) for z, rx, ry, cy in BELT]
        verts, faces, _ = loft(rings)
        part('belt', verts, faces, M['leather'], inside=lambda c: V(0, 0, c.z))
        belt_fittings()
    rings = [ellipse(0, cy, z, rx, ry, 12, 15) for z, rx, ry, cy in CHEST]
    verts, faces, _ = loft(rings)
    with bone('spine'):
        part('chest', verts, faces, M['coat'], inside=lambda c: V(0, -0.02, c.z))
    joint('pelvis', PELVIS)
    joint('waist', WAIST)


def on_belt(degrees, lift=0.004):
    z0, rx0, ry0, cy0 = BELT[0]
    z1, rx1, ry1, cy1 = BELT[1]
    rx, ry, cy = (rx0 + rx1) / 2 + lift, (ry0 + ry1) / 2 + lift, (cy0 + cy1) / 2
    r = math.radians(degrees)
    return V(rx * math.cos(r), cy + ry * math.sin(r), (z0 + z1) / 2), V(math.cos(r) / rx, math.sin(r) / ry, 0)


def belt_fittings():
    for a in STUDS:
        for s in (-1, 1):
            at, out = on_belt(270 + s * a)
            rivet(f'stud-{s}-{a}', at, out, 0.013, 0.01)
    buckle('buckle', BUCKLE_AT, (0.05, 0.042), (0.028, 0.021), 0.014)
    pouch()


def pouch():
    degrees, z = POUCH
    at, out = on_belt(degrees, 0.024)
    out = out.normalized()
    side = V(0, 0, 1).cross(out).normalized()
    at = V(at.x, at.y, z)
    box('pouch', at, [V(0, 0, -1), side, out], (0.05, 0.048, 0.024), M['leather'], 0.86)
    box('pouch-flap', at + V(0, 0, 0.03) + 0.014 * out, [V(0, 0, -1), side, out], (0.024, 0.052, 0.014),
        M['strap'], 0.9)
    rivet('pouch-stud', at + V(0, 0, 0.022) + 0.028 * out, out, 0.011, 0.008)


R_SHOULDER, R_ELBOW = V(-0.30, 0.02, 0.64), V(-0.39, 0.0, 0.47)
R_WRIST, R_FIST = V(-0.397, -0.11, 0.497), V(-0.397, -0.162, 0.505)
L_SHOULDER, L_ELBOW = V(0.30, 0.02, 0.64), V(0.45, 0.05, 0.52)
L_WRIST, L_FIST = V(0.35, -0.04, 0.45), V(0.31, -0.07, 0.44)
L_KNUCKLES = V(0.3, 0.2, -1.0)

SLEEVE = [(0, 0.108), (0.55, 0.104), (1.12, 0.088)]
FOREARM = [(-0.22, 0.076), (0.45, 0.084)]
TURN_BACK = [(0.3, 0.092), (1.0, 0.103)]
ELBOW_CAP = 0.035
CUFF_STUD = 0.7


def arm(side, shoulder, elbow, wrist, fist, grip):
    s = side[0]
    with bone(f'upper_arm_{s}'):
        tube(f'sleeve-{side}', shoulder, elbow, SLEEVE, M['coat'], n=8, phase=22.5)
        end = shoulder.lerp(elbow, SLEEVE[-1][0])
        cone(f'elbow-{side}', end, end + ELBOW_CAP * (elbow - shoulder).normalized(), SLEEVE[-1][1], M['coat'], n=8,
             phase=22.5, back=None)
    with bone(f'forearm_{s}'):
        tube(f'forearm-{side}', elbow, wrist, FOREARM, M['coat'], n=8, phase=22.5)
        tube(f'turn-back-{side}', elbow, wrist, TURN_BACK, M['leather'], n=8, phase=22.5)
        ahead = (wrist - elbow).normalized()
        out = V(1 if shoulder.x > 0 else -1, 0, 0)
        out = (out - out.dot(ahead) * ahead).normalized()
        rivet(f'cuff-stud-{side}', elbow.lerp(wrist, CUFF_STUD) + 0.098 * out, out, 0.012, 0.009)
    with bone(f'hand_{s}'):
        hand(side, fist, grip, wrist - elbow, True)
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', elbow)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', fist)


def left_arm():
    arm('left', L_SHOULDER, L_ELBOW, L_WRIST, L_FIST, L_KNUCKLES)


NECK = V(0, 0.02, 0.79)
HEAD = [
    (0.78, [(0.0, -0.13), (0.055, -0.125), (0.105, -0.09), (0.134, -0.02), (0.132, 0.065), (0.094, 0.13),
            (0.0, 0.15)]),
    (0.848, [(0.0, -0.174), (0.056, -0.167), (0.112, -0.12), (0.144, -0.03), (0.142, 0.072), (0.1, 0.14),
             (0.0, 0.16)]),
    (0.878, [(0.0, -0.178), (0.064, -0.177), (0.125, -0.145), (0.152, -0.035), (0.146, 0.075), (0.104, 0.143),
             (0.0, 0.163)]),
    (0.905, [(0.0, -0.181), (0.056, -0.153), (0.117, -0.137), (0.151, -0.035), (0.146, 0.077), (0.105, 0.144),
             (0.0, 0.164)]),
    (0.935, [(0.0, -0.185), (0.062, -0.179), (0.121, -0.145), (0.152, -0.035), (0.147, 0.078), (0.106, 0.145),
             (0.0, 0.165)]),
    (0.975, [(0.0, -0.169), (0.058, -0.164), (0.112, -0.132), (0.142, -0.032), (0.138, 0.074), (0.1, 0.138),
             (0.0, 0.158)]),
    (1.012, [(0.0, -0.142), (0.05, -0.137), (0.097, -0.11), (0.123, -0.028), (0.12, 0.066), (0.086, 0.12),
             (0.0, 0.138)]),
]
SKULL_TOP = V(0, 0.0, 1.05)
SKIN_COLUMNS = [set(), {0, 1, 10, 11}, {0, 1, 2, 9, 10, 11}, {0, 1, 2, 9, 10, 11}, {0, 1, 10, 11}, {0, 11}]
BEARD_BANDS = 2
JAW_COLUMNS = {0, 1, 2, 9, 10, 11}


def head(hood_made=None):
    with bone('head'):
        features()
        (hood_made or hood)()
        beard()
    joint('neck', NECK)
    joint('crown', V(0, 0.1, 1.16))


def head_ring(z, half):
    left = [V(x, y, z) for x, y in half]
    return left + [mirror(p) for p in reversed(left[1:-1])]


def features():
    skull()
    nose()
    for s in (-1, 1):
        part(f'eye-{s}', [V(s * x, y, z) for x, y, z in EYE], [(0, 1, 2, 3)], M['eyes'], outward=V(0, -1, 0))
        sections = [[V(s * x, y, z) for x, y, z in section] for section in BROW]
        verts, faces, _ = loft(sections, closed=False)
        tuft = len(verts)
        verts.append(V(s * BROW_TUFT[0], BROW_TUFT[1], BROW_TUFT[2]))
        faces += [(0, 1, 2), (6, 7, tuft), (7, 8, tuft)]
        part(f'brow-{s}', verts, faces, M['grey'], inside=V(s * 0.07, -0.15, 0.93))


def skull():
    rings = [head_ring(z, half) for z, half in HEAD]
    n = len(rings[0])
    verts, faces, bands = loft(rings)
    face_mats = []
    for k, b in enumerate(bands):
        if b < len(SKIN_COLUMNS) and k % n in SKIN_COLUMNS[b]:
            face_mats.append(0)
        else:
            face_mats.append(1 if b < BEARD_BANDS and k % n in JAW_COLUMNS else 2)
    apex, last = len(verts), (len(rings) - 1) * n
    verts.append(SKULL_TOP)
    faces += [(last + i, last + (i + 1) % n, apex) for i in range(n)]
    face_mats += [2] * n
    part('head', verts, faces, [M['skin'], M['beard'], M['grey']], face_mats, inside=V(0, 0.0, 0.88))


NOSE = {
    'root': V(0, -0.188, 0.926),
    'bridge': V(0, -0.214, 0.9),
    'top': V(0, -0.248, 0.873),
    'tip': V(0, -0.262, 0.85),
    'under': V(0, -0.24, 0.834),
    'base': V(0, -0.2, 0.836),
}
NOSE_SIDE = {
    'cheek': V(0.031, -0.176, 0.915),
    'side': V(0.026, -0.204, 0.9),
    'ball': V(0.046, -0.236, 0.854),
    'wing': V(0.058, -0.211, 0.843),
    'alar': V(0.057, -0.177, 0.86),
}
NOSE_FACES = gimli.NOSE_FACES

EYE = [(0.026, -0.173, 0.9), (0.058, -0.163, 0.911), (0.097, -0.149, 0.903), (0.06, -0.165, 0.893)]
BROW = [
    [(0.014, -0.19, 0.942), (0.016, -0.207, 0.928), (0.018, -0.191, 0.914)],
    [(0.068, -0.185, 0.958), (0.066, -0.202, 0.94), (0.064, -0.181, 0.925)],
    [(0.13, -0.154, 0.962), (0.134, -0.17, 0.945), (0.128, -0.151, 0.93)],
]
BROW_TUFT = (0.172, -0.142, 0.922)


def nose():
    verts = list(NOSE.values())
    index = {(name, 0): i for i, name in enumerate(NOSE)}
    for s in (1, -1):
        for name, p in NOSE_SIDE.items():
            index[(name, s)] = len(verts)
            verts.append(V(s * p.x, p.y, p.z))
    faces = [tuple(index[(k, 0 if k in NOSE else s)] for k in corners) for s in (1, -1) for corners in NOSE_FACES]
    part('nose', verts, faces, M['skin'], inside=V(0, -0.16, 0.88))


N_HOOD = 13
HOOD = [
    (0.162, 0.8, 1.012, -0.084, -0.066, 0.0),
    (0.192, 0.8, 1.048, -0.128, -0.098, 0.004),
    (0.218, 0.8, 1.088, -0.045, -0.025, 0.012),
    (0.22, 0.79, 1.106, 0.065, 0.06, 0.016),
    (0.192, 0.775, 1.128, 0.15, 0.15, 0.012),
]
HOOD_LINED = 1
HOOD_PEAK = V(0, 0.17, 1.165)
HOOD_NAPE = V(0, 0.248, 0.8)

FRINGE = (-76, 76, 9, [
    (1.042, 0.122, 0.128, 0.0, 0.0, 0.0),
    (1.017, 0.146, 0.164, 0.0, 0.008, 0.0),
    (0.993, 0.152, 0.172, 0.0, 0.008, 0.022),
])
SIDE_LOCKS = [(V(0.148, -0.092, 0.982), V(0.168, -0.114, 0.878), 0.022)]


def hood_arc(width, base, top, y_top, y_side, fold):
    arc = []
    for i in range(N_HOOD):
        a = math.radians(-90 + 180 * i / (N_HOOD - 1))
        out = V(math.sin(a), 0, math.cos(a))
        k = fold if i % 2 else 0.0
        y = y_top + (y_side - y_top) * math.sin(a) ** 2
        arc.append(V(width * math.sin(a), y, base + (top - base) * math.cos(a)) + k * out)
    return arc


def hood():
    arcs = [hood_arc(*level) for level in HOOD]
    arcs[-1][N_HOOD // 2] = HOOD_PEAK
    verts, faces, bands = loft(arcs, closed=False)
    face_mats = [1 if b < HOOD_LINED else 0 for b in bands]
    last = (len(arcs) - 1) * N_HOOD
    verts.append(HOOD_NAPE)
    faces += [(last + i, last + i + 1, len(verts) - 1) for i in range(N_HOOD - 1)]
    face_mats += [0] * (N_HOOD - 1)
    part('hood', verts, faces, [M['team'], M['lining']], face_mats, inside=V(0, 0.03, 0.93))
    hair_front()


def hair_ring(z, rx, ry, cy, ridge, ragged, start, end, n, last):
    ring = []
    for i in range(n):
        phi = math.radians(start + (end - start) * i / (n - 1))
        out = 1 + (ridge / rx if i % 2 else -0.3 * ridge / rx)
        tip = (ragged * (0.6 + 0.4 * ((i * 7) % 5) / 4) if i % 2 else -0.25 * ragged) if last else 0.0
        ring.append(V(out * rx * math.sin(phi), cy - out * ry * math.cos(phi), z - tip))
    return ring


def hair_layer(name, spec, mat=None):
    start, end, n, levels = spec
    rings = [hair_ring(*level, start, end, n, k == len(levels) - 1) for k, level in enumerate(levels)]
    verts, faces, _ = loft(rings, closed=False)
    part(name, verts, faces, mat or M['grey'], inside=lambda c: V(0, 0.0, min(c.z, 0.95)))


def side_locks(locks=SIDE_LOCKS):
    for s in (-1, 1):
        for k, (root, tip, width) in enumerate(locks):
            strand(f'lock-{s}-{k}', V(s * root.x, root.y, root.z), V(s * tip.x, tip.y, tip.z), width,
                   V(s * 0.8, -0.6, 0), M['grey'], bulge=0.01, ridge=0.01)


def hair_front():
    hair_layer('fringe', FRINGE)
    side_locks()


BEARD_ROWS = [
    [(0.158, -0.03, 0.95), (0.15, -0.088, 0.905), (0.137, -0.13, 0.872), (0.1, -0.162, 0.85),
     (0.05, -0.18, 0.84), (0.0, -0.198, 0.832)],
    [(0.178, -0.06, 0.815), (0.172, -0.152, 0.79), (0.146, -0.21, 0.776), (0.104, -0.244, 0.768),
     (0.052, -0.258, 0.764), (0.0, -0.276, 0.76)],
    [(0.166, -0.13, 0.715), (0.158, -0.236, 0.698), (0.13, -0.288, 0.688), (0.09, -0.316, 0.68),
     (0.045, -0.318, 0.676), (0.0, -0.33, 0.67)],
    [(0.126, -0.2, 0.632), (0.124, -0.29, 0.616), (0.108, -0.33, 0.602), (0.074, -0.352, 0.594),
     (0.036, -0.342, 0.61), (0.0, -0.336, 0.645)],
]
BEARD_RIDGE = 0.008
GREYING = {(0, 0), (0, 1), (0, 8), (0, 9), (1, 0), (1, 9)}
MOUSTACHE = [
    [(0.008, -0.204, 0.848), (0.008, -0.238, 0.83), (0.008, -0.21, 0.814)],
    [(0.066, -0.22, 0.842), (0.068, -0.256, 0.818), (0.066, -0.226, 0.798)],
    [(0.118, -0.242, 0.79), (0.122, -0.27, 0.77), (0.116, -0.248, 0.752)],
]
MOUSTACHE_TIP = (0.146, -0.272, 0.71)
FORK = [(0.07, -0.292, 0.69), (0.086, -0.334, 0.615), (0.094, -0.35, 0.54), (0.093, -0.348, 0.465),
        (0.087, -0.34, 0.395)]
FORK_RADII = [(0.064, 0.04), (0.062, 0.04), (0.056, 0.036), (0.048, 0.032), (0.038, 0.026)]
FORK_BANDS = [0, 0, 1, 1]
FORK_TIP = (0.08, -0.33, 0.33)
FORK_CLASP = 0.5


def beard():
    rings = []
    for k, row in enumerate(BEARD_ROWS):
        half = [V(-x, y, z) for x, y, z in row]
        ring = half + [mirror(p) for p in reversed(half[:-1])]
        if k:
            ring = [p + BEARD_RIDGE * V(p.x, p.y + 0.05, 0).normalized() if i % 2 else p
                    for i, p in enumerate(ring)]
        rings.append(ring)
    verts, faces, bands = loft(rings, closed=False)
    n = len(rings[0]) - 1
    face_mats = [1 if (b, k % n) in GREYING else 0 for k, b in enumerate(bands)]
    part('beard', verts, faces, [M['beard'], M['grey']], face_mats, inside=lambda c: V(0, -0.05, c.z))
    moustache()
    for s in (-1, 1):
        fork(s)


def moustache():
    for s in (-1, 1):
        sections = [[V(s * x, y, z) for x, y, z in section] for section in MOUSTACHE]
        verts, faces, _ = loft(sections)
        tip = len(verts)
        verts.append(V(s * MOUSTACHE_TIP[0], MOUSTACHE_TIP[1], MOUSTACHE_TIP[2]))
        faces += [(6, 7, tip), (7, 8, tip), (8, 6, tip)]
        part(f'moustache-{s}', verts, faces, M['grey'], inside=V(s * 0.07, -0.2, 0.81))


def fork(s):
    points = [V(s * x, y, z) for x, y, z in FORK]
    end = V(s * FORK_TIP[0], FORK_TIP[1], FORK_TIP[2])
    bent_tube(f'fork-{s}', points, FORK_RADII, [M['beard'], M['grey']], FORK_BANDS, n=6, phase=90,
              side=V(1, 0, 0), end=end)
    a, b = points[1], points[2]
    at = a.lerp(b, FORK_CLASP)
    way = (b - a).normalized()
    tube(f'fork-clasp-{s}', at - 0.022 * way, at + 0.022 * way, [(0, 0.072), (1, 0.068)],
         M['trim'], n=6, phase=30, squash=0.66)


N_MANTLE = 16
MANTLE = [
    (0.396, 0.283, 0.025, 0.022, 0.014),
    (0.412, 0.296, 0.025, 0.014, 0.0),
    (0.322, 0.242, 0.03, 0.0, 0.0),
    (0.17, 0.165, 0.035, 0.0, 0.0),
]
BROOCH = (V(0.19, -0.214, 0.712), V(0.3, -0.7, 0.65))


def mantle_z(k, a):
    back, front = max(0.0, math.sin(a)), max(0.0, -math.sin(a))
    shoulder = 0.69 + 0.03 * back + 0.005 * front
    neck = 0.8225 + 0.0275 * math.sin(a)
    return [shoulder - 0.05, shoulder, neck - 0.042, neck][k]


def mantle(pauldrons=None):
    with bone('spine'):
        shoulders()
    if pauldrons is not None:
        pauldrons()


def shoulders():
    rings = []
    for k, (rx, ry, cy, fold, drop) in enumerate(MANTLE):
        ring = []
        for i in range(N_MANTLE):
            a = math.tau * i / N_MANTLE
            r = 1 + (fold / ry if i % 2 else 0.0)
            ring.append(V(r * rx * math.cos(a), cy + r * ry * math.sin(a), mantle_z(k, a) - (drop if i % 2 else 0.0)))
        rings.append(ring)
    verts, faces, _ = loft(rings)
    part('mantle', verts, faces, M['team'], inside=V(0, 0.03, 0.6))
    at, out = BROOCH
    out = out.normalized()
    cone('brooch', at, at + 0.022 * out, 0.03, M['trim'], n=6, phase=30, back=at - 0.008 * out)


def cape():
    with bone('cape'):
        folds()
    joint('cape_top', V(0, 0.2, 0.70))
    joint('cape_hem', V(0, 0.4, 0.16))


CAPE = [
    (0.70, 0.70, 0.35, 0.245, 0.03, 30, 0.0),
    (0.52, 0.535, 0.356, 0.29, 0.024, 23, 0.026),
    (0.33, 0.362, 0.372, 0.326, 0.026, 16, 0.044),
    (0.14, 0.205, 0.39, 0.352, 0.03, 11, 0.062),
]
N_CAPE = 13


def folds():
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
    verts, faces, _ = loft(rings, closed=False)
    part('cape', verts, faces, M['team'], inside=lambda c: V(0, 0, c.z))


HAFT = V(-0.02, -0.22, 1.0).normalized()
BLADE_OUT = V(-math.cos(math.radians(12)), -math.sin(math.radians(12)), 0)
HAFT_BELOW, HAFT_ABOVE = 0.2, 0.6
WRAP = 0.14

BLADE = [
    ((0.032, 0.06), 0.02),
    ((0.115, 0.08), 0.016),
    ((0.2, 0.16), 0.0),
    ((0.25, 0.08), 0.0),
    ((0.266, -0.02), 0.0),
    ((0.246, -0.14), 0.0),
    ((0.17, -0.27), 0.0),
    ((0.09, -0.12), 0.016),
    ((0.032, -0.06), 0.02),
]
BLADE_SCALE = 1.22
BEVEL = [(0.165, 0.125), (0.2, 0.07), (0.214, -0.02), (0.196, -0.12), (0.138, -0.19)]
INLAY = [(0.06, 0.0), (0.105, 0.034), (0.15, -0.01), (0.1, -0.05)]
EYE_AT = 0.5


def axe():
    with bone('hand_r'):
        axe_parts()
    arm('right', R_SHOULDER, R_ELBOW, R_WRIST, R_FIST, HAFT)
    eye = R_FIST + EYE_AT * HAFT
    hold('r', R_FIST, eye, eye + 0.2 * (BLADE_OUT - BLADE_OUT.dot(HAFT) * HAFT).normalized())


def axe_parts():
    grip = R_FIST
    along = HAFT
    out = (BLADE_OUT - BLADE_OUT.dot(along) * along).normalized()
    across = out.cross(along)

    end, top = grip - HAFT_BELOW * along, grip + HAFT_ABOVE * along
    wrap = WRAP / (HAFT_BELOW + HAFT_ABOVE)
    tube('haft', end, top, [(0, 0.031), (wrap, 0.031), (1, 0.027)], [M['strap'], M['wood']], [0, 1])
    ring = segment(top, top + along, [(0, 0.027)], 6)[0]
    part('finial', ring + [top + 0.035 * along], [(i, (i + 1) % 6, 6) for i in range(6)], M['trim'], inside=top)
    ring = segment(end, end + along, [(0, 0.039)], 6, 30)[0]
    verts = ring + [end - 0.044 * along, end + 0.03 * along]
    faces = [(i, (i + 1) % 6, 6) for i in range(6)] + [(i, (i + 1) % 6, 7) for i in range(6)]
    part('pommel', verts, faces, M['trim'], inside=end)

    eye = grip + EYE_AT * along
    tube('socket', eye - 0.075 * along, eye + 0.075 * along, [(0, 0.045), (0.5, 0.051), (1, 0.045)], M['trim'],
         phase=30)

    def at(u, v, w):
        return eye + BLADE_SCALE * (u * out + v * along) + w * across

    verts, index, bevel = [], {}, {}
    for k, ((u, v), t) in enumerate(BLADE):
        if t == 0:
            index[k] = (len(verts), len(verts))
            verts.append(at(u, v, 0))
        else:
            index[k] = (len(verts), len(verts) + 1)
            verts += [at(u, v, t), at(u, v, -t)]
    for k, (u, v) in enumerate(BEVEL):
        bevel[k] = (len(verts), len(verts) + 1)
        verts += [at(u, v, 0.011), at(u, v, -0.011)]
    sides = []
    for side in (0, 1):
        p = {k: index[k][side] for k in index}
        q = {k: bevel[k][side] for k in bevel}
        cheek = [(p[0], p[1], q[0], q[1], q[2], q[3], q[4], p[7], p[8])]
        edge = [(p[1], p[2], q[0]), (q[4], p[6], p[7])]
        edge += [(q[k], p[2 + k], p[3 + k], q[k + 1]) for k in range(4)]
        sides.append(cheek + edge)
    f0, b0 = index[0]
    f1, b1 = index[1]
    f7, b7 = index[7]
    f8, b8 = index[8]
    walls = [(f0, f1, b1, b0), (f1, index[2][0], b1), (f7, f8, b8, b7), (index[6][0], f7, b7)]
    faces = wind(verts, sides[0], outward=across) + wind(verts, sides[1], outward=-across)
    faces += wind(verts, walls, inside=eye + 0.12 * out)
    part('blade', verts, faces, M['steel'])
    for s in (1, -1):
        points = [at(u, v, s * 0.0125) for u, v in INLAY]
        flat(f'inlay-{s}', points, [(0, 1, 2, 3)], M['trim'], s * across, lift=0.001)


def attack(rig):
    return on_foot(rig, made(rig, 'attack', 'overhand'), crouch=True)


CLIPS = resting(fit({
    'move': ('run', {'heavy': 1.0}),
    'attack': attack,
    'cast': 'overhand',
    'stun': ('dazed', {}),
    'death': ('knees', {'lay': 0.45}),
}, between=True))


def build(pauldrons=None, hood_made=None, attire=None):
    reset()
    make_materials()
    legs()
    lower = set(bpy.context.scene.objects)
    torso()
    head(hood_made)
    mantle(pauldrons)
    cape()
    left_arm()
    axe()
    if attire is not None:
        attire()
    lean([o for o in bpy.context.scene.objects if o not in lower], PIVOT, LEAN)
    return Rig(bones={'cape': ('spine', 'cape_top', 'cape_hem')}, clips=CLIPS)


def main():
    finish('gloin', rig=build())


if __name__ == '__main__':
    main()
