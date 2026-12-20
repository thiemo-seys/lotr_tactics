import importlib
import math
import os
import sys
from itertools import pairwise

import bpy
from mathutils import Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import (
    LEATHER,
    V,
    bent_tube,
    bone,
    box,
    cone,
    finish,
    lean,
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
from rig import Rig, hold, joint

frodo = importlib.import_module('frodo')
M = frodo.M

SKIN = 0xE0AA86
HAIR = 0xD5D2C9
GREY = 0xA8A499
SHIRT = 0xD8CDB2
WAISTCOAT = 0x45634A
BREECHES = 0x6E5A43
LINING = 0x394536
BLADE = 0xCED3D6
FULLER = 0x8C969E
MOUTH = 0x6A4434
IRIS_COLOUR = 0x3A2F27
WHITES = 0xE9E3D6


def make_materials():
    M.update(
        team=team_material(),
        skin=material('skin', SKIN, roughness=0.85),
        hair=material('hair', HAIR, roughness=0.9),
        foot_hair=material('foot-hair', GREY, roughness=0.9),
        shirt=material('shirt', SHIRT, roughness=0.9),
        waistcoat=material('waistcoat', WAISTCOAT, roughness=0.85),
        breeches=material('breeches', BREECHES, roughness=0.9),
        leather=material('leather', LEATHER, roughness=0.85),
        lining=material('lining', LINING, roughness=0.9),
        steel=material('steel', BLADE, roughness=0.4, metallic=0.1),
        fuller=material('fuller', FULLER, roughness=0.45, metallic=0.1),
        trim=trim_material(),
        eyes=material('eyes', IRIS_COLOUR, roughness=0.5),
        whites=material('whites', WHITES, roughness=0.6),
        mouth=material('mouth', MOUTH, roughness=0.8),
    )


LEAN = 8
HIPS = V(0, 0, 0.265)
COCK = -7
NECK = V(0, -0.02, 0.6)


def lerp(a, b, t):
    return a + (b - a) * t


R_ANKLE, R_YAW = V(-0.112, 0.07, 0.0), -22
L_ANKLE, L_YAW = V(0.105, -0.065, 0.0), 12
R_HIP, L_HIP = V(-0.08, 0.008, 0.265), V(0.08, 0.0, 0.265)
R_KNEE, L_KNEE = V(-0.115, 0.012, 0.172), V(0.11, -0.08, 0.174)


def feet():
    hair = M['hair']
    M['hair'] = M['foot_hair']
    with bone('foot_r'):
        frodo.foot('right', R_ANKLE, R_YAW, 1)
    with bone('foot_l'):
        frodo.foot('left', L_ANKLE, L_YAW, -1)
    M['hair'] = hair


def legs():
    frodo.leg('right', R_HIP, R_KNEE, R_ANKLE)
    frodo.leg('left', L_HIP, L_KNEE, L_ANKLE)
    feet()


SEAT = [
    (0.205, 0.134, 0.116, 0.018),
    (0.24, 0.153, 0.134, 0.01),
    (0.27, 0.166, 0.148, 0.002),
    (0.256, 0.18, 0.164, -0.002),
]
SEAT_TOP, SEAT_LIFT = 0.335, 0.003
SEAT_CLOTH = ['breeches', 'breeches', 'waistcoat', 'waistcoat']
HEM = 3
FRONT = {0, 9}
POINT_DROP = 0.05
CHEST = [
    (0.29, 0.168, 0.15, -0.008),
    (0.355, 0.192, 0.178, -0.032),
    (0.4, 0.196, 0.184, -0.044),
    (0.442, 0.184, 0.164, -0.032),
    (0.48, 0.164, 0.138, -0.02),
    (0.512, 0.138, 0.11, -0.007),
    (0.534, 0.1, 0.082, 0.0),
]
OPEN = [set(), set(), set(), set(), {0, 9}, {0, 1, 8, 9}]
BODY = SEAT[HEM:] + [level for level in CHEST if level[0] > SEAT_TOP]
PELVIS, WAIST = V(0, 0.008, 0.255), V(0, -0.004, 0.3)
BUTTONS = [0.318, 0.382, 0.444]
CINCH = [58, 77, 103, 122]
CINCH_Z, CINCH_HALF = 0.372, 0.011


def ring_at(levels, z):
    for (z0, *low), (z1, *high) in pairwise(levels):
        if z0 <= z <= z1:
            t = (z - z0) / (z1 - z0)
            return [lerp(a, b, t) for a, b in zip(low, high)]
    raise ValueError(z)


def clear(p, gap):
    if not BODY[0][0] <= p.z <= BODY[-1][0]:
        return p
    rx, ry, cy = ring_at(BODY, p.z)
    ax, ay = rx + gap, ry + gap
    if abs(p.x) >= ax:
        return p
    reach = ay * math.sqrt(1 - (p.x / ax) ** 2)
    return p if abs(p.y - cy) >= reach else V(p.x, cy + math.copysign(reach, p.y - cy), p.z)


def button(name, tree, z, x=0.0):
    at, normal = frodo.onto(tree, V(x, -0.5, z), V(0, 1, 0), 0.0)
    cone(name, at - 0.002 * normal, at + 0.008 * normal, 0.013, M['trim'], n=6, back=None)


def seat(front=None):
    rx, ry, cy = ring_at(CHEST, SEAT_TOP)
    levels = SEAT + [(SEAT_TOP, rx + SEAT_LIFT, ry + SEAT_LIFT, cy)]
    rings = [frodo.round_ring(*level) for level in levels]
    n = len(rings[0])
    verts, faces, bands = loft(rings)
    names = []
    for k, b in enumerate(bands):
        cloth = SEAT_CLOTH[b]
        if front is not None and cloth == 'waistcoat' and k % n in FRONT:
            cloth = front(b)
        names.append(cloth)
    if front is None:
        hem = rings[HEM]
        for a, b in ((0, 1), (n - 1, 0)):
            p = hem[a].lerp(hem[b], 0.5)
            out = V(p.x, p.y - SEAT[HEM][3], 0).normalized()
            verts.append(p + 0.006 * out - V(0, 0, POINT_DROP))
            faces.append((a + HEM * n, b + HEM * n, len(verts) - 1))
            names.append('waistcoat')
    used = list(dict.fromkeys(names))
    with bone('hips'):
        part('seat', verts, faces, [M[name] for name in used], [used.index(name) for name in names],
             inside=lambda c: V(0, 0, c.z))
        if front is None:
            button('button-0', frodo.surface(verts, faces), BUTTONS[0])


def on_body(tree, z, degrees, lift):
    way = frodo.heading(degrees + 90)
    return frodo.onto(tree, V(0, -0.02, z) + 0.5 * way, -way, lift)


def waistcoat(rings):
    n = len(rings[0])
    verts, faces, bands = loft(rings)
    mats = [1 if k % n in OPEN[b] else 0 for k, b in enumerate(bands)]
    part('chest', verts, faces, [M['waistcoat'], M['shirt']], mats, inside=lambda c: V(0, -0.01, min(c.z, 0.5)))
    tree = frodo.surface(verts, faces)
    for k, z in enumerate(BUTTONS[1:]):
        button(f'button-{k + 1}', tree, z)
    for s in (-1, 1):
        edge = [rings[4][0], rings[5][1 if s > 0 else n - 1], rings[6][2 if s > 0 else n - 2]]
        inner = [rings[4][1 if s > 0 else n - 1], rings[5][2 if s > 0 else n - 2], rings[6][3 if s > 0 else n - 3]]
        strip = []
        for p, q in zip(edge, inner):
            out = V(p.x, p.y + 0.01, 0).normalized()
            strip += [p + 0.003 * out, p.lerp(q, 0.3) + 0.003 * out]
        part(f'facing-{s}', strip, [(0, 1, 3, 2), (2, 3, 5, 4)], M['lining'], outward=V(s * 0.3, -1, 0.3))
    cinch(tree)


def cinch(tree):
    strip = []
    for a in CINCH:
        strip += [on_body(tree, CINCH_Z + CINCH_HALF, a, 0.003)[0], on_body(tree, CINCH_Z - CINCH_HALF, a, 0.003)[0]]
    faces = [(2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2) for k in range(len(CINCH) - 1)]
    part('cinch', strip, faces, M['lining'], outward=V(0, 1, 0))
    at, normal = on_body(tree, CINCH_Z, 90, 0.003)
    cone('cinch-buckle', at - 0.002 * normal, at + 0.008 * normal, 0.017, M['trim'], n=4, phase=45, back=None)


def torso(coat=None):
    if coat is None:
        seat()
        with bone('spine'):
            waistcoat([frodo.round_ring(*level) for level in CHEST])
    else:
        coat()
    with bone('head'):
        tube('neck', V(0, 0.009, 0.5), V(0, -0.015, 0.63), [(0, 0.05), (1, 0.047)], M['skin'])
    joint('pelvis', PELVIS)
    joint('waist', WAIST)


HEAD = [
    (0.59, [(0, -0.094), (0.03, -0.09), (0.054, -0.072), (0.067, -0.034), (0.065, 0.012), (0.043, 0.043),
            (0, 0.05)]),
    (0.617, [(0, -0.118), (0.036, -0.114), (0.076, -0.094), (0.102, -0.045), (0.1, 0.025), (0.067, 0.066),
             (0, 0.076)]),
    (0.647, [(0, -0.128), (0.042, -0.125), (0.092, -0.104), (0.123, -0.045), (0.121, 0.039), (0.083, 0.091),
             (0, 0.102)]),
    (0.68, [(0, -0.131), (0.05, -0.132), (0.103, -0.11), (0.133, -0.042), (0.13, 0.048), (0.09, 0.104),
            (0, 0.115)]),
    (0.713, [(0, -0.131), (0.045, -0.121), (0.098, -0.107), (0.132, -0.04), (0.132, 0.052), (0.092, 0.108),
             (0, 0.12)]),
    (0.75, [(0, -0.134), (0.048, -0.132), (0.098, -0.11), (0.128, -0.04), (0.13, 0.054), (0.09, 0.108),
            (0, 0.12)]),
    (0.792, [(0, -0.122), (0.048, -0.118), (0.092, -0.096), (0.118, -0.035), (0.12, 0.05), (0.085, 0.1),
             (0, 0.112)]),
]
SKULL_TOP = V(0, -0.002, 0.836)
HAIRED = [set(), {4, 5, 6, 7}, {4, 5, 6, 7}, {4, 5, 6, 7}, {4, 5, 6, 7}, set(range(2, 10))]
CROWN_SKIN = {0, 11}


def skull():
    rings = [frodo.mirrored(z, half) for z, half in HEAD]
    n = len(rings[0])
    verts, faces, bands = loft(rings)
    mats = [1 if k % n in HAIRED[b] else 0 for k, b in enumerate(bands)]
    top, last = len(verts), (len(rings) - 1) * n
    verts.append(SKULL_TOP)
    faces += [(last + i, last + (i + 1) % n, top) for i in range(n)]
    mats += [0 if i in CROWN_SKIN else 1 for i in range(n)]

    def middle(c):
        return V(0, -0.005, min(max(c.z, 0.63), 0.75))

    split, split_mats = [], []
    for face, mat in zip(faces, mats):
        pieces = frodo.triangles(verts, [face], middle)
        split += pieces
        split_mats += [mat] * len(pieces)
    part('head', verts, split, [M['skin'], M['hair']], split_mats, inside=middle)
    return frodo.surface(verts, split)


NOSE = {'top': V(0, -0.136, 0.73), 'bridge': V(0, -0.15, 0.703), 'tip': V(0, -0.168, 0.68),
        'under': V(0, -0.146, 0.664), 'wing': V(0.027, -0.133, 0.67), 'cheek': V(0.015, -0.134, 0.708),
        'bulb': V(0.016, -0.156, 0.676)}
EYE = [(0.02, 0.72), (0.031, 0.73), (0.054, 0.733), (0.07, 0.72), (0.058, 0.709), (0.034, 0.709)]
IRIS = [(0.034, 0.729), (0.052, 0.731), (0.056, 0.719), (0.047, 0.71), (0.036, 0.713)]
BAG = [(0.026, 0.704), (0.05, 0.703), (0.07, 0.711), (0.048, 0.695)]
LID = [(0.018, 0.722), (0.032, 0.735), (0.056, 0.739), (0.075, 0.724), (0.056, 0.731), (0.032, 0.728)]
BROW = [(0.012, 0.744), (0.014, 0.756), (0.046, 0.768), (0.08, 0.762), (0.098, 0.772), (0.086, 0.75),
        (0.046, 0.753)]
BROW_RAISED = 0.009
LIPS = [(-0.03, 0.656), (-0.012, 0.651), (0.0, 0.652), (0.014, 0.653), (0.035, 0.665), (0.004, 0.643)]


def face(tree):
    def at(x, z, lift):
        return frodo.front_of(tree, x, z, lift)

    nose = NOSE
    verts = [nose['top'], nose['bridge'], nose['tip'], nose['under'], nose['wing'], nose['cheek'], nose['bulb'],
             mirror(nose['wing']), mirror(nose['cheek']), mirror(nose['bulb'])]
    faces = [(0, 5, 1), (5, 4, 1), (1, 4, 6), (1, 6, 2), (4, 3, 6), (6, 3, 2),
             (0, 1, 8), (8, 1, 7), (1, 9, 7), (1, 2, 9), (7, 9, 3), (9, 2, 3)]
    part('nose', verts, faces, M['skin'], inside=V(0, -0.11, 0.7))

    for s in (-1, 1):
        raised = BROW_RAISED if s > 0 else 0.0
        verts = [at(s * x, z, 0.003) for x, z in EYE]
        part(f'eye-{s}', verts, [(0, 1, 5), (1, 2, 4, 5), (2, 3, 4)], M['whites'], outward=V(0, -1, 0))
        verts = [at(s * x, z, 0.0045) for x, z in IRIS]
        part(f'iris-{s}', verts, [(0, 1, 2), (0, 2, 3), (0, 3, 4)], M['eyes'], outward=V(0, -1, 0))
        verts = [at(s * x, z + (0.4 * raised if k in (1, 2) else 0.0), 0.0055 if k < 4 else 0.005)
                 for k, (x, z) in enumerate(LID)]
        part(f'lid-{s}', verts, [(0, 1, 5), (1, 2, 4, 5), (2, 3, 4)], M['skin'], outward=V(0, -1, 0.4))
        verts = [at(s * x, z, 0.0012 if k == 3 else 0.003) for k, (x, z) in enumerate(BAG)]
        part(f'bag-{s}', verts, [(0, 1, 3), (1, 2, 3)], M['skin'], outward=V(0, -1, -0.3))
        verts = [at(s * x, z + raised, 0.008 if k in (1, 2, 3, 4) else 0.004) for k, (x, z) in enumerate(BROW)]
        part(f'brow-{s}', verts, [(0, 1, 2, 6), (6, 2, 3, 5), (3, 4, 5)], M['hair'], outward=V(0, -1, 0.3))

    verts = [at(x, z, 0.003) for x, z in LIPS]
    part('mouth', verts, [(0, 1, 5), (1, 2, 5), (2, 3, 5), (3, 4, 5)], M['mouth'], outward=V(0, -1, 0))


EAR = [(0.124, -0.016, 0.7), (0.133, -0.012, 0.67), (0.145, 0.004, 0.66), (0.152, 0.032, 0.688),
       (0.165, 0.046, 0.728), (0.18, 0.05, 0.768), (0.152, 0.004, 0.738)]
EAR_HOLLOW = V(0.138, 0.016, 0.708)


def ears():
    for s in (-1, 1):
        rim = [V(s * x, y, z) for x, y, z in EAR]
        hollow = V(s * EAR_HOLLOW.x, EAR_HOLLOW.y, EAR_HOLLOW.z)
        n = len(rim)
        faces = [(i, (i + 1) % n, n) for i in range(n)]
        part(f'ear-{s}', rim + [hollow], faces, M['skin'], outward=V(s, -0.4, 0.2))


HAIR_CENTRE = V(0, -0.006, 0.722)
CLUMPS = [
    (0, 74, 0.112, (0.058, 0.052, 0.034)), (130, 70, 0.116, (0.062, 0.058, 0.038)),
    (230, 70, 0.116, (0.062, 0.058, 0.038)),
    (-24, 56, 0.126, (0.044, 0.036, 0.03)), (24, 56, 0.126, (0.044, 0.036, 0.03)),
    (58, 44, 0.134, (0.054, 0.048, 0.034)), (302, 44, 0.134, (0.054, 0.048, 0.034)),
    (100, 40, 0.138, (0.056, 0.05, 0.036)), (260, 40, 0.138, (0.056, 0.05, 0.036)),
    (150, 38, 0.138, (0.06, 0.05, 0.036)), (210, 38, 0.138, (0.06, 0.05, 0.036)),
    (66, 18, 0.134, (0.044, 0.04, 0.03)), (294, 18, 0.134, (0.044, 0.04, 0.03)),
    (122, 10, 0.132, (0.05, 0.048, 0.034)), (238, 10, 0.132, (0.05, 0.048, 0.034)),
    (180, 12, 0.13, (0.056, 0.05, 0.036)),
    (150, -16, 0.12, (0.05, 0.044, 0.032)), (210, -16, 0.12, (0.05, 0.044, 0.032)),
    (180, -36, 0.106, (0.05, 0.04, 0.03)),
]


def hair():
    for k, (phi, rise, reach, radii) in enumerate(CLUMPS):
        way = way_of(phi, rise)
        frodo.clump(f'curl-{k}', HAIR_CENTRE + reach * way, radii, way, k)


TUFTS = [(84, 8, 0.02), (276, 8, 0.02), (128, 0, 0.022), (232, 0, 0.022), (164, -22, 0.02), (196, -22, 0.02)]
TUFT_ROOT, TUFT_TIP, TUFT_DROOP = 0.118, 0.176, 16


def way_of(phi, rise):
    e = math.radians(rise)
    return frodo.heading(phi) * math.cos(e) + V(0, 0, math.sin(e))


def tufts():
    for k, (phi, rise, width) in enumerate(TUFTS):
        root = HAIR_CENTRE + TUFT_ROOT * way_of(phi, rise)
        tip = HAIR_CENTRE + TUFT_TIP * way_of(phi, rise - TUFT_DROOP)
        strand(f'tuft-{k}', root, tip, width, way_of(phi, rise + 60), M['hair'], bulge=0.006, ridge=0.008)


def head():
    tree = skull()
    face(tree)
    ears()
    hair()
    tufts()


R_SHOULDER, R_ELBOW, R_WRIST = V(-0.14, 0.0, 0.49), V(-0.218, -0.008, 0.39), V(-0.222, -0.135, 0.31)
L_SHOULDER, L_ELBOW, L_WRIST = V(0.14, 0.0, 0.49), V(0.278, -0.01, 0.44), V(0.272, -0.06, 0.622)
ELBOW = 0.02
SLEEVE = [(0.0, 0.054), (0.5, 0.061)]
FOREARM = [(0.48, 0.058), (0.8, 0.044), (1.0, 0.048)]
SLEEVES = ('shirt', 'shirt', 'shirt')
FOREARM_BANDS = [0, 0, 1]


def arm(side, shoulder, elbow, wrist, grip, sleeves=SLEEVES):
    s = side[0]
    upper, *lower = sleeves
    cloth = list(dict.fromkeys(lower))
    with bone(f'upper_arm_{s}'):
        past = 1 + ELBOW / (elbow - shoulder).length
        tube(f'sleeve-{side}', shoulder, elbow, SLEEVE + [(past, 0.052)], M[upper], phase=30)
    with bone(f'forearm_{s}'):
        before = -ELBOW / (wrist - elbow).length
        tube(f'forearm-{side}', elbow, wrist, [(before, 0.052)] + FOREARM, [M[name] for name in cloth],
             [cloth.index(lower[b]) for b in FOREARM_BANDS], phase=30)
    ahead = (wrist - elbow).normalized()
    fist = wrist + 0.03 * ahead
    if grip is not None:
        with bone(f'hand_{s}'):
            frodo.hand(side, fist, grip, ahead)
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', elbow)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', fist + 0.038 * ahead)
    return fist, ahead


KNUCKLES = V(-1, 0, 0)
FINGER_TILT = 35
FINGER = [(-0.01, 0.0125), (0.036, 0.0115), (0.066, 0.0095)]
FINGER_CURL = 0.006
FINGER_TIP = 0.009


def riddle_hand(sleeves=SLEEVES):
    fist, forearm = arm('left', L_SHOULDER, L_ELBOW, L_WRIST, KNUCKLES, sleeves)
    along = KNUCKLES.normalized()
    ahead = (forearm - forearm.dot(along) * along).normalized()
    palm = ahead.cross(along)
    if palm.x * fist.x > 0:
        palm = -palm
    tilt = math.radians(FINGER_TILT)
    point = math.cos(tilt) * ahead + math.sin(tilt) * along
    root = fist + 0.03 * ahead + 0.026 * along - 0.004 * palm
    points = [root + d * point + (FINGER_CURL * palm if k == len(FINGER) - 1 else V(0, 0, 0))
              for k, (d, _) in enumerate(FINGER)]
    tip = points[-1] + FINGER_TIP * (points[-1] - points[-2]).normalized()
    with bone('hand_l'):
        bent_tube('finger', points, [r for _, r in FINGER], M['skin'], n=4, phase=45, side=palm, end=tip)


KNIFE = V(-0.32, -0.9, 0.3).normalized()
KNIFE_ROLL = 60
SEAX = {'back': (0.0, 0.026), 'break': (0.15, 0.034), 'point': (0.245, -0.008), 'belly': (0.178, -0.031),
        'edge': (0.0, -0.029), 'ridge': (0.0, -0.006), 'shoulder': (0.158, 0.004)}
SEAX_THICK = 0.009
GROOVE = [(0.02, 0.016), (0.13, 0.021), (0.13, 0.013), (0.02, 0.009)]


def blade_frame(along, roll):
    level = V(along.y, -along.x, 0).normalized()
    upright = level.cross(along).normalized()
    if upright.z < 0:
        upright = -upright
    roll = math.radians(roll)
    width = math.cos(roll) * upright + math.sin(roll) * level
    return width, along.cross(width).normalized()


def knife(made=None, sleeves=SLEEVES, sword=None):
    elbow, wrist, along = sword or (R_ELBOW, R_WRIST, KNIFE)
    fist, _ = arm('right', R_SHOULDER, elbow, wrist, along, sleeves)
    with bone('hand_r'):
        point, edge = (made or seax)(fist, along)
    hold('r', fist, point, point + edge)


def seax_at(fist, along, name, side=0.0):
    width, flat = blade_frame(along, KNIFE_ROLL)
    u, v = SEAX[name]
    return fist + (0.056 + u) * along + v * width + side * SEAX_THICK * flat


def seax_tip(fist, along):
    return seax_at(fist, along, 'point'), -blade_frame(along, KNIFE_ROLL)[0]


def seax(fist, along):
    width, flat = blade_frame(along, KNIFE_ROLL)
    guard = fist + 0.056 * along

    def at(name, side=0.0):
        return seax_at(fist, along, name, side)

    verts = [at('back', 1), at('back', -1), at('break', 1), at('break', -1), at('ridge', 1), at('ridge', -1),
             at('shoulder', 1), at('shoulder', -1), at('point'), at('belly'), at('edge')]
    faces = []
    for side, d in ((0, 1), (1, -1)):
        back, brk, ridge, shoulder = side, 2 + side, 4 + side, 6 + side
        faces += wind(verts, [(back, brk, shoulder, ridge), (brk, 8, shoulder), (ridge, shoulder, 9, 10),
                              (shoulder, 8, 9)], outward=d * flat)
    faces += wind(verts, [(0, 2, 3, 1), (2, 8, 3)], outward=width)
    part('blade', verts, faces, M['steel'])
    for d in (1, -1):
        groove = [guard + u * along + v * width + d * (SEAX_THICK + 0.0012) * flat for u, v in GROOVE]
        part(f'groove-{d}', groove, [(0, 1, 2, 3)], M['fuller'], outward=d * flat)

    box('guard', guard, [along, width, flat], (0.009, 0.046, 0.016), M['trim'], 0.75)
    end = fist - 0.056 * along
    tube('grip', end, guard, [(0, 0.016), (1, 0.015)], M['leather'], n=6)
    cone('pommel', end + 0.004 * along, end - 0.028 * along, 0.022, M['trim'], n=4, phase=45,
         back=end + 0.012 * along)
    return seax_tip(fist, along)


CAPE_RINGS = [
    (0.214, 0.128, 0.016, 28, 0.456, 0.452, 0.426, 0.024),
    (0.222, 0.132, 0.016, 25, 0.482, 0.477, 0.45, 0.012),
    (0.226, 0.135, 0.016, 22, 0.505, 0.5, 0.47, 0.004),
    (0.17, 0.138, 0.014, 12, 0.565, 0.585, 0.53, 0.0),
    (0.09, 0.084, 0.012, 6, 0.6, 0.62, 0.565, 0.0),
    (0.088, 0.08, 0.016, 7, 0.626, 0.645, 0.59, 0.0),
]
CAPE_GAPS = [0.012, 0.02, 0.028, 0.0, 0.0, 0.0]
N_CAPE = 13
HEM_DIP = 0.01
FACING = 0.24
FACED = 4


def cape_ring(rx, ry, cy, gap, side, back, front, fold, clearance, hem=False):
    ring = []
    for i in range(N_CAPE):
        a = math.radians(270 + gap + (360 - 2 * gap) * i / (N_CAPE - 1))
        sin = math.sin(a)
        z = side + (back - side) * max(sin, 0) + (front - side) * max(-sin, 0)
        p = clear(V(rx * math.cos(a), cy + ry * sin, z), clearance)
        ridge = i % 2 == 1
        if fold and ridge:
            p += fold * V(p.x, p.y - cy, 0).normalized()
        if hem and ridge:
            p.z -= HEM_DIP
        ring.append(p)
    return ring


def cape():
    rings = [cape_ring(*ring, clearance, hem=k == 0) for k, (ring, clearance) in enumerate(zip(CAPE_RINGS, CAPE_GAPS))]
    verts, faces, _ = loft(rings, closed=False)
    part('cape', verts, faces, M['team'], inside=V(0, 0.015, 0.45))
    for s, (edge, next_) in ((1, (0, 1)), (-1, (N_CAPE - 1, N_CAPE - 2))):
        strip = []
        for ring in rings[:FACED]:
            p, q = ring[edge], ring[next_]
            out = V(p.x, p.y, 0).normalized()
            strip += [p + 0.003 * out, p.lerp(q, FACING) + 0.003 * out]
        faces = [(2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2) for k in range(FACED - 1)]
        part(f'cape-facing-{s}', strip, faces, M['lining'], outward=V(s * 0.3, -1, 0.2))
    clasp(rings)


CLASP = 0.022
CLASP_BOSS = 0.012


def clasp(rings):
    top = (rings[4][0] + rings[4][-1]) / 2
    low = (rings[3][0] + rings[3][-1]) / 2
    c = top.lerp(low, 0.3) + V(0, -0.008, 0)
    down = (top - low).normalized()
    out = V(1, 0, 0).cross(down).normalized()
    rim = [c + CLASP * (math.cos(a) * V(1, 0, 0) + math.sin(a) * down)
           for a in (math.tau * (i + 0.5) / 6 for i in range(6))]
    boss = [c + 0.006 * out + CLASP_BOSS * (math.cos(a) * V(1, 0, 0) + math.sin(a) * down)
            for a in (math.tau * i / 6 for i in range(6))]
    verts = rim + boss + [c + 0.011 * out]
    faces = [(i, (i + 1) % 6, 6 + (i + 1) % 6, 6 + i) for i in range(6)] + [(6 + i, 6 + (i + 1) % 6, 12)
                                                                         for i in range(6)]
    part('clasp', verts, faces, M['trim'], inside=c - 0.01 * out)


N_HOOD = 10
HOOD_RIM = (V(0, 0.14, 0.593), 0.118, 0.03, 0.8)
HOOD_ROLL = (V(0, 0.15, 0.577), 0.13, 0.036, 0.7)
HOOD_BAG = (V(0, 0.182, 0.49), 0.142, 0.042, 0.7)
HOOD_TAPER = (V(0, 0.192, 0.385), 0.066, 0.03, 0.4)
HOOD_SEAM = 0.01
HOOD_HOLLOW = V(0, 0.136, 0.578)
HOOD_POINT = V(0, 0.176, 0.29)
TASSEL = V(0, 0.172, 0.235)


def hood_ring(centre, rx, ry, tilt, seam=0.0):
    ring = []
    for i in range(N_HOOD):
        a = math.radians(-90 + 360 * i / N_HOOD)
        y = ry * math.sin(a)
        back = seam if i == N_HOOD // 2 else 0.0
        ring.append(centre + V(rx * math.cos(a), y + back, -tilt * y))
    return ring


def hood():
    rings = [hood_ring(*HOOD_RIM), hood_ring(*HOOD_ROLL), hood_ring(*HOOD_BAG, seam=HOOD_SEAM),
             hood_ring(*HOOD_TAPER, seam=HOOD_SEAM)]
    n = N_HOOD
    verts, faces, _ = loft(rings)
    point = len(verts)
    verts.append(HOOD_POINT)
    last = (len(rings) - 1) * n
    faces += [(last + i, last + (i + 1) % n, point) for i in range(n)]
    middle = [V(0, 0.15, 0.58), V(0, 0.19, 0.48), V(0, 0.186, 0.38), V(0, 0.17, 0.3)]
    part('hood', verts, faces, M['team'], inside=nearest_on_polyline(middle))
    part('hood-lining', rings[0] + [HOOD_HOLLOW], [(i, (i + 1) % n, n) for i in range(n)], M['lining'],
         outward=V(0, 0.6, 0.8))
    cone('tassel', HOOD_POINT + V(0, 0, 0.012), TASSEL, 0.022, M['trim'], n=4, back=HOOD_POINT + V(0, 0, 0.03))


def cock(objects, pivot, degrees):
    tip = Matrix.Rotation(math.radians(degrees), 4, 'Y')
    turning = Matrix.Translation(pivot) @ tip @ Matrix.Translation(-pivot)
    for obj in objects:
        obj.data.transform(turning)


HEAD_TURN, CROWN = V(0, -0.005, 0.585), V(0, -0.004, 0.856)
CAPE_TOP, CAPE_HEM = V(0, 0.13, 0.6), HOOD_POINT

RIG = Rig(
    bones={'cape': ('spine', 'cape_top', 'cape_hem')},
    clips={
        'move': ('run', {'heavy': 0.25, 'stride': 0.7, 'lift': 0.45, 'off': 'steady'}),
        'attack': ('thrust', {'wide': 0.45, 'out': 20.0}),
        'cast': ('riddle', {}),
        'stun': ('dazed', {'off_low': 1.0}),
        'death': ('knees', {'dropped': True, 'slump': 0.75}),
    },
)


def build(blade=None, coat=None, sleeves=SLEEVES, hand=None, sword=None):
    reset()
    make_materials()
    legs()
    lower = set(bpy.context.scene.objects)
    torso(coat)
    body = set(bpy.context.scene.objects)
    with bone('head'):
        head()
    joint('neck', HEAD_TURN)
    joint('crown', CROWN)
    cock([o for o in bpy.context.scene.objects if o not in body], NECK, COCK)
    with bone('spine'):
        cape()
    with bone('cape'):
        hood()
    joint('cape_top', CAPE_TOP)
    joint('cape_hem', CAPE_HEM)
    (hand or riddle_hand)(sleeves)
    knife(blade, sleeves, sword)
    lean([o for o in bpy.context.scene.objects if o not in lower], HIPS, LEAN)
    return RIG


def main():
    finish('bilbo', rig=build())


if __name__ == '__main__':
    main()
