import importlib
import math
import os
import random
import sys

import bpy
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import (
    EYES,
    LEATHER,
    V,
    bent_tube,
    bone,
    box,
    cone,
    finish,
    icosphere,
    lean,
    loft,
    material,
    mirror,
    newell,
    part,
    reset,
    team_material,
    trim_material,
    tube,
)
from rig import Rig, hold, joint

frodo = importlib.import_module('frodo')
heading, mirrored, onto, surface, triangles = frodo.heading, frodo.mirrored, frodo.onto, frodo.surface, frodo.triangles

SKIN = 0xDCA27D
HAIR = 0xC4A066
BROWS = 0x8A6A40
SHIRT = 0xE8E2D2
STRAW = 0xDECB8E
BREECHES = 0x5F5944
CANVAS = 0x93805C
ROPE = 0xA4A39A
IRON = 0x474543
BLADE = 0xCED3D6
FULLER = 0x8C969E
MOUTH = 0x6A4434
WHITES = 0xEDE7DC

M = {}


def make_materials():
    M.update(
        team=team_material(),
        skin=material('skin', SKIN, roughness=0.85),
        hair=material('hair', HAIR, roughness=0.9),
        brows=material('brows', BROWS, roughness=0.9),
        shirt=material('shirt', SHIRT, roughness=0.9),
        straw=material('straw', STRAW, roughness=0.95),
        breeches=material('breeches', BREECHES, roughness=0.9),
        leather=material('leather', LEATHER, roughness=0.85),
        canvas=material('canvas', CANVAS, roughness=0.9),
        rope=material('rope', ROPE, roughness=0.9),
        iron=material('iron', IRON, roughness=0.6, metallic=0.1),
        steel=material('steel', BLADE, roughness=0.4, metallic=0.1),
        fuller=material('fuller', FULLER, roughness=0.45, metallic=0.1),
        trim=trim_material(),
        eyes=material('eyes', EYES, roughness=0.6),
        whites=material('whites', WHITES, roughness=0.6),
        mouth=material('mouth', MOUTH, roughness=0.8),
    )


LEAN = 5
HIPS = V(0, 0, 0.27)


def front_of(tree, x, z, lift):
    return onto(tree, V(x, -0.5, z), V(0, 1, 0), lift)[0]


R_ANKLE, R_YAW = V(-0.128, 0.035, 0.0), -16
L_ANKLE, L_YAW = V(0.132, -0.03, 0.0), 15

FOOT = [
    [(0.01, 0.08, 0.0), (0.044, 0.058, 0.0), (0.054, -0.03, 0.0), (0.066, -0.118, 0.0), (0.058, -0.166, 0.0),
     (0.026, -0.18, 0.0), (-0.01, -0.176, 0.0), (-0.044, -0.16, 0.0), (-0.066, -0.116, 0.0),
     (-0.062, -0.03, 0.0), (-0.05, 0.052, 0.0), (-0.02, 0.077, 0.0)],
    [(0.01, 0.074, 0.046), (0.042, 0.053, 0.046), (0.052, -0.03, 0.04), (0.062, -0.114, 0.034),
     (0.054, -0.16, 0.03), (0.026, -0.173, 0.03), (-0.01, -0.169, 0.028), (-0.042, -0.154, 0.026),
     (-0.062, -0.112, 0.03), (-0.058, -0.03, 0.038), (-0.047, 0.047, 0.046), (-0.02, 0.071, 0.046)],
    [(0.0, 0.05, 0.104), (0.028, 0.038, 0.102), (0.038, 0.0, 0.094), (0.038, -0.04, 0.082), (0.028, -0.066, 0.072),
     (0.008, -0.074, 0.068), (-0.012, -0.074, 0.068), (-0.03, -0.066, 0.072), (-0.039, -0.04, 0.082),
     (-0.039, 0.0, 0.094), (-0.029, 0.036, 0.102), (-0.01, 0.05, 0.104)],
]
FOOT_SCALE = 1.16
TOE_TAPER = 0.72
TOES = [
    ((0.038, -0.182, 0.018), (0.026, 0.018, 0.017)),
    ((0.007, -0.186, 0.014), (0.021, 0.013, 0.013)),
    ((-0.022, -0.178, 0.013), (0.019, 0.012, 0.012)),
    ((-0.047, -0.16, 0.012), (0.016, 0.011, 0.011)),
]
FOOT_HAIR = [(0.036, -0.074), (0.046, -0.118), (0.028, -0.106), (0.018, -0.138), (0.002, -0.112), (-0.014, -0.136),
             (-0.026, -0.106), (-0.042, -0.12), (-0.038, -0.07)]
FOOT_HAIR_MIDDLE = (0.0, -0.088)


def foot(side, ankle, yaw, inner):
    turn = Matrix.Rotation(math.radians(yaw), 3, 'Z')
    at = V(ankle.x, ankle.y, 0)

    def place(p):
        return at + turn @ V(FOOT_SCALE * inner * p[0], FOOT_SCALE * p[1], p[2])

    rings = [[place(p) for p in ring] for ring in FOOT]
    verts, faces, _ = loft(rings)
    middle = [place((0, 0.03, 0.03)), place((0, -0.13, 0.012))]

    def axis(c):
        a, b = middle
        d = (b - a).normalized()
        return a + d * max(0.0, min((b - a).length, (c - a).dot(d)))

    faces = triangles(verts, faces, axis)
    part(f'foot-{side}', verts, faces, M['skin'], inside=axis)
    toes(side, place, turn, inner)
    tree = surface(verts, faces)
    edge = [onto(tree, place((x, y, 0.3)), V(0, 0, -1), 0.003)[0] for x, y in FOOT_HAIR]
    middle = onto(tree, place((*FOOT_HAIR_MIDDLE, 0.3)), V(0, 0, -1), 0.012)[0]
    fan = [(i, i + 1, len(edge)) for i in range(len(edge) - 1)]
    part(f'foot-hair-{side}', edge + [middle], fan, M['hair'], outward=V(0, 0, 1))
    joint(f'toe_{"r" if inner > 0 else "l"}', place((0, -0.19, 0.02)))


def toes(side, place, turn, inner):
    ahead, across, up = turn @ V(0, -1, 0), turn @ V(inner, 0, 0), V(0, 0, 1)
    for k, (centre, (length, width, height)) in enumerate(TOES):
        middle = place(centre)
        verts = []
        for along, size in ((-FOOT_SCALE * length, 1.0), (FOOT_SCALE * length, TOE_TAPER)):
            for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                verts.append(middle + along * ahead + size * (a * FOOT_SCALE * width * across + b * height * up))
        faces = [(4, 5, 6, 7), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
        part(f'toe-{side}-{k}', verts, faces, M['skin'], inside=middle)


R_HIP, L_HIP = V(-0.088, 0.005, 0.27), V(0.088, 0.0, 0.27)
R_KNEE, L_KNEE = V(-0.128, -0.035, 0.172), V(0.134, -0.08, 0.172)
ANKLE_Z = 0.06
SHIN_TOP = 0.02
THIGH = [0.082, 0.068, 0.064]
CUFF = [(-0.004, 0.07), (0.036, 0.066)]
SHIN = [(1, 0.037)]


def leg(side, hip, knee, ankle):
    s = side[0]
    ankle = V(ankle.x, ankle.y, ANKLE_Z)
    shin = (ankle - knee).normalized()
    length = (ankle - knee).length
    with bone(f'thigh_{s}'):
        bent_tube(f'thigh-{side}', [hip, knee, knee + 0.02 * shin], THIGH, M['breeches'], n=8, phase=22.5)
        tube(f'knee-cuff-{side}', knee, ankle, [(t / length, r) for t, r in CUFF], M['breeches'], phase=30)
        out = V(1 if hip.x > 0 else -1, -0.3, 0)
        out = (out - out.dot(shin) * shin).normalized()
        at = knee + 0.014 * shin + 0.066 * out
        cone(f'knee-button-{side}', at - 0.002 * out, at + 0.007 * out, 0.009, M['trim'], n=4, back=None)
    with bone(f'shin_{s}'):
        tube(f'shin-{side}', knee, ankle, [(-SHIN_TOP / length, 0.048)] + SHIN, M['skin'])
    joint(f'hip_{s}', hip)
    joint(f'knee_{s}', knee)
    joint(f'ankle_{s}', ankle)


def legs():
    leg('right', R_HIP, R_KNEE, R_ANKLE)
    leg('left', L_HIP, L_KNEE, L_ANKLE)
    with bone('foot_r'):
        foot('right', R_ANKLE, R_YAW, 1)
    with bone('foot_l'):
        foot('left', L_ANKLE, L_YAW, -1)


SEAT = [
    (0.205, 0.136, 0.112, 0.016),
    (0.285, 0.172, 0.144, 0.0),
    (0.325, 0.188, 0.164, -0.016),
]
SEAT_BANDS = [0, 1]
CHEST = [
    (0.295, 0.166, 0.14, -0.004),
    (0.35, 0.194, 0.174, -0.03),
    (0.405, 0.206, 0.186, -0.044),
    (0.455, 0.196, 0.17, -0.034),
    (0.5, 0.174, 0.14, -0.016),
    (0.535, 0.142, 0.108, -0.002),
    (0.585, 0.066, 0.062, -0.006),
]
ROUND = [-90, -68, -44, -15, 40, 90]
OPEN = [set(), set(), set(), {0, 9}, {0, 9}, {0, 9}]
PELVIS, WAIST = V(0, 0.005, 0.26), V(0, -0.006, 0.305)
BUTTONS = [0.338, 0.374, 0.41, 0.444]


def round_ring(z, rx, ry, cy):
    half = [(0.0 if abs(a) == 90 else rx * math.cos(math.radians(a)), cy + ry * math.sin(math.radians(a)))
            for a in ROUND]
    return mirrored(z, half)


def seat():
    rings = [round_ring(*level) for level in SEAT]
    verts, faces, bands = loft(rings)
    with bone('hips'):
        part('seat', verts, faces, [M['breeches'], M['leather']], [SEAT_BANDS[b] for b in bands],
             inside=lambda c: V(0, 0, c.z))
        low, high = rings[1][0], rings[2][0]
        up = (high - low).normalized()
        out = V(1, 0, 0).cross(up)
        front = low.lerp(high, 0.5)
        axes = [V(1, 0, 0), up, out]
        box('buckle', front + 0.006 * out, axes, (0.027, 0.022, 0.006), M['trim'], 0.85)
        bar = [front + 0.0125 * out + a * 0.004 * axes[0] + b * 0.016 * up for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        part('buckle-bar', bar, [(0, 1, 2, 3)], M['leather'], outward=out)


def chest_rings():
    return [round_ring(*level) for level in CHEST]


def chest_inside(c):
    return V(0, -0.01, min(c.z, 0.55))


def chest_surface(rings):
    verts, faces, bands = loft(rings)
    n = len(rings[0])
    split, mats = [], []
    for k, (face, b) in enumerate(zip(faces, bands)):
        pieces = triangles(verts, [face], chest_inside)
        split += pieces
        mats += [1 if k % n in OPEN[b] else 0] * len(pieces)
    return verts, split, mats


def torso():
    seat()
    with bone('spine'):
        waistcoat(chest_rings())
        shirt_collar()
    joint('pelvis', PELVIS)
    joint('waist', WAIST)


LAPEL = [(0.0, 0.446), (0.024, 0.506), (0.05, 0.566), (0.078, 0.448), (0.086, 0.5), (0.096, 0.55)]


def waistcoat(rings):
    verts, faces, mats = chest_surface(rings)
    tree = surface(verts, faces)
    part('chest', verts, faces, [M['team'], M['shirt']], mats, inside=chest_inside)
    for s in (-1, 1):
        verts = [front_of(tree, s * x, z, 0.005) for x, z in LAPEL]
        part(f'lapel-{s}', verts, [(0, 1, 4, 3), (1, 2, 5, 4)], M['team'], outward=V(0, -1, 0.3))
    for k, z in enumerate(BUTTONS):
        at, normal = onto(tree, V(0, -0.5, z), V(0, 1, 0), 0.0)
        cone(f'button-{k}', at - 0.002 * normal, at + 0.006 * normal, 0.0105, M['trim'], n=4, back=None)


COLLAR_POINT = [(0.008, -0.068, 0.6), (0.058, -0.056, 0.594), (0.046, -0.098, 0.55), (0.01, -0.09, 0.568)]


def shirt_collar():
    for s in (-1, 1):
        verts = [V(s * x, y, z) for x, y, z in COLLAR_POINT]
        part(f'collar-{s}', verts, [(0, 1, 2, 3)], M['shirt'], outward=V(0, -1, 0.6))


HEAD = [
    (0.598, [(0, -0.1), (0.034, -0.096), (0.062, -0.076), (0.076, -0.036), (0.072, 0.012), (0.046, 0.044),
             (0, 0.052)]),
    (0.625, [(0, -0.122), (0.04, -0.119), (0.084, -0.097), (0.111, -0.045), (0.106, 0.026), (0.07, 0.068),
             (0, 0.078)]),
    (0.655, [(0, -0.131), (0.046, -0.13), (0.1, -0.107), (0.131, -0.045), (0.126, 0.04), (0.086, 0.092),
             (0, 0.103)]),
    (0.688, [(0, -0.132), (0.052, -0.137), (0.106, -0.113), (0.137, -0.042), (0.134, 0.048), (0.093, 0.104),
             (0, 0.115)]),
    (0.722, [(0, -0.132), (0.046, -0.123), (0.1, -0.109), (0.135, -0.04), (0.135, 0.052), (0.094, 0.108),
             (0, 0.12)]),
    (0.758, [(0, -0.134), (0.048, -0.132), (0.098, -0.11), (0.13, -0.04), (0.131, 0.054), (0.091, 0.108),
             (0, 0.12)]),
    (0.8, [(0, -0.122), (0.048, -0.118), (0.092, -0.096), (0.119, -0.035), (0.12, 0.05), (0.085, 0.1),
           (0, 0.112)]),
]
SKULL_TOP = V(0, 0.0, 0.845)
HAIRED = [set(), {4, 5, 6, 7}, {4, 5, 6, 7}, {4, 5, 6, 7}, {3, 4, 5, 6, 7, 8}, set(range(2, 10))]


def skull():
    rings = [mirrored(z, half) for z, half in HEAD]
    n = len(rings[0])
    verts, faces, bands = loft(rings)
    mats = [1 if k % n in HAIRED[b] else 0 for k, b in enumerate(bands)]
    top, last = len(verts), (len(rings) - 1) * n
    verts.append(SKULL_TOP)
    faces += [(last + i, last + (i + 1) % n, top) for i in range(n)]
    mats += [1] * n

    def middle(c):
        return V(0, -0.005, min(max(c.z, 0.64), 0.76))

    split, split_mats = [], []
    for face, mat in zip(faces, mats):
        pieces = triangles(verts, [face], middle)
        split += pieces
        split_mats += [mat] * len(pieces)
    part('head', verts, split, [M['skin'], M['hair']], split_mats, inside=middle)
    return surface(verts, split)


NOSE = [V(0, -0.137, 0.738), V(0, -0.15, 0.712), V(0, -0.165, 0.692), V(0, -0.148, 0.675), V(0.029, -0.137, 0.683),
        V(0.015, -0.137, 0.716)]
EYE = [(0.02, 0.733), (0.031, 0.746), (0.054, 0.749), (0.07, 0.733), (0.058, 0.72), (0.034, 0.72)]
IRIS = [(0.033, 0.744), (0.053, 0.746), (0.057, 0.732), (0.048, 0.721), (0.036, 0.724)]
BROW = [(0.012, 0.761), (0.044, 0.773), (0.082, 0.762), (0.08, 0.752), (0.045, 0.763), (0.016, 0.752)]
LIPS = [(-0.03, 0.667), (-0.012, 0.659), (0.0, 0.66), (0.012, 0.659), (0.03, 0.667), (0.0, 0.65)]


def face(tree):
    def at(x, z, lift):
        return front_of(tree, x, z, lift)

    top, bridge, tip, under, wing, cheek = NOSE
    verts = [top, bridge, tip, under, wing, cheek, mirror(wing), mirror(cheek)]
    faces = [(0, 5, 1), (5, 4, 1), (1, 4, 2), (4, 3, 2), (0, 1, 7), (7, 1, 6), (1, 2, 6), (6, 2, 3)]
    part('nose', verts, faces, M['skin'], inside=V(0, -0.11, 0.71))

    for s in (-1, 1):
        verts = [at(s * x, z, 0.003) for x, z in EYE]
        part(f'eye-{s}', verts, [(0, 1, 5), (1, 2, 4, 5), (2, 3, 4)], M['whites'], outward=V(0, -1, 0))
        verts = [at(s * x, z, 0.0045) for x, z in IRIS]
        part(f'iris-{s}', verts, [(0, 1, 2), (0, 2, 3), (0, 3, 4)], M['eyes'], outward=V(0, -1, 0))
        verts = [at(s * x, z, 0.004) for x, z in BROW]
        part(f'brow-{s}', verts, [(0, 1, 4, 5), (1, 2, 3, 4)], M['brows'], outward=V(0, -1, 0.2))

    verts = [at(x, z, 0.003) for x, z in LIPS]
    part('mouth', verts, [(0, 1, 5), (1, 2, 5), (2, 3, 5), (3, 4, 5)], M['mouth'], outward=V(0, -1, 0))


EAR = [(0.13, -0.014, 0.708), (0.146, -0.006, 0.684), (0.156, 0.036, 0.698), (0.167, 0.048, 0.736),
       (0.178, 0.05, 0.772), (0.156, 0.008, 0.744)]
EAR_HOLLOW = V(0.142, 0.02, 0.722)


def ears():
    for s in (-1, 1):
        rim = [V(s * x, y, z) for x, y, z in EAR]
        hollow = V(s * EAR_HOLLOW.x, EAR_HOLLOW.y, EAR_HOLLOW.z)
        n = len(rim)
        faces = [(i, (i + 1) % n, n) for i in range(n)]
        part(f'ear-{s}', rim + [hollow], faces, M['skin'], outward=V(s, -0.4, 0.2))


HAIR_CENTRE = V(0, -0.006, 0.735)
CLUMPS = [
    (10, 78, 0.112, (0.066, 0.06, 0.038)), (130, 72, 0.116, (0.064, 0.058, 0.038)),
    (240, 72, 0.116, (0.064, 0.058, 0.038)),
    (30, 46, 0.134, (0.06, 0.052, 0.036)), (88, 42, 0.14, (0.058, 0.05, 0.038)), (145, 40, 0.14, (0.06, 0.05, 0.036)),
    (215, 40, 0.14, (0.06, 0.05, 0.036)), (272, 42, 0.14, (0.058, 0.05, 0.038)), (330, 46, 0.134, (0.06, 0.052, 0.036)),
    (-18, 30, 0.13, (0.05, 0.03, 0.03)), (30, 28, 0.13, (0.044, 0.03, 0.03)), (4, 36, 0.128, (0.042, 0.03, 0.03)),
    (64, 16, 0.137, (0.048, 0.042, 0.032)), (296, 16, 0.137, (0.048, 0.042, 0.032)),
    (116, 8, 0.134, (0.052, 0.048, 0.034)), (244, 8, 0.134, (0.052, 0.048, 0.034)), (180, 10, 0.13, (0.058, 0.05, 0.036)),
    (148, -16, 0.122, (0.05, 0.044, 0.032)), (212, -16, 0.122, (0.05, 0.044, 0.032)),
    (166, -36, 0.108, (0.046, 0.038, 0.03)), (194, -36, 0.108, (0.046, 0.038, 0.03)),
]
CLUMP_ROUGH = 0.07


def clump(name, centre, radii, out, seed):
    out = Vector(out).normalized()
    across = V(0, 0, 1).cross(out)
    across = across.normalized() if across.length > 1e-6 else V(1, 0, 0)
    up = out.cross(across)
    unit, faces = icosphere()
    jitter = random.Random(seed)
    ra, rb, rc = radii
    verts = []
    for p in unit:
        k = 1 + jitter.uniform(-CLUMP_ROUGH, CLUMP_ROUGH)
        verts.append(centre + k * (p.x * ra * across + p.z * rb * up + p.y * rc * out))
    kept = []
    for face in faces:
        middle = sum((verts[i] for i in face), Vector()) / 3
        if (middle - centre).dot(out) > -0.35 * rc:
            kept.append(face)
    part(name, verts, kept, M['hair'], inside=centre)


def hair():
    for k, (phi, rise, reach, radii) in enumerate(CLUMPS):
        e = math.radians(rise)
        way = heading(phi) * math.cos(e) + V(0, 0, math.sin(e))
        clump(f'curl-{k}', HAIR_CENTRE + reach * way, radii, way, k)


def head():
    tube('neck', V(0, 0.005, 0.55), V(0, -0.015, 0.64), [(0, 0.052), (1, 0.05)], M['skin'])
    tree = skull()
    face(tree)
    ears()
    hair()


R_SHOULDER, R_ELBOW, R_WRIST = V(-0.152, 0.0, 0.5), V(-0.245, 0.02, 0.385), V(-0.262, -0.118, 0.415)
L_SHOULDER, L_ELBOW, L_WRIST = V(0.156, 0.0, 0.5), V(0.25, 0.02, 0.375), V(0.272, -0.12, 0.38)
ELBOW = 0.02
SLEEVE = [(0.0, 0.058), (0.75, 0.064)]
ROLL = [(0.7, 0.069)]
FOREARM = [(1.0, 0.039)]


def arm(side, shoulder, elbow, wrist, grip):
    s = side[0]
    with bone(f'upper_arm_{s}'):
        past = 1 + ELBOW / (elbow - shoulder).length
        tube(f'sleeve-{side}', shoulder, elbow, SLEEVE, M['shirt'], phase=30)
        tube(f'roll-{side}', shoulder, elbow, ROLL + [(past + 0.03, 0.064)], M['shirt'], phase=30)
    with bone(f'forearm_{s}'):
        before = -ELBOW / (wrist - elbow).length
        tube(f'forearm-{side}', elbow, wrist, [(before, 0.049)] + FOREARM, M['skin'], phase=30)
    ahead = (wrist - elbow).normalized()
    fist = wrist + 0.03 * ahead
    with bone(f'hand_{s}'):
        hand(side, fist, grip, ahead)
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', elbow)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', fist + 0.04 * ahead)
    return fist


FIST = [(-0.042, -0.04), (0.023, -0.045), (0.044, -0.019), (0.041, 0.034), (0.015, 0.045), (-0.042, 0.04)]
FIST_RINGS = [(-0.043, 0.86), (0.004, 1.05), (0.043, 0.97)]


def hand(side, fist, grip, forearm):
    along = Vector(grip).normalized()
    ahead = (forearm - forearm.dot(along) * along).normalized()
    palm = ahead.cross(along)
    if palm.x * fist.x > 0:
        palm = -palm
    rings = [[fist + h * along + k * (a * ahead + p * palm) for a, p in FIST] for h, k in FIST_RINGS]
    verts, faces, _ = loft(rings)
    last = (len(rings) - 1) * len(FIST)
    faces += [tuple(range(len(FIST))), tuple(range(last, last + len(FIST)))]
    part(f'fist-{side}', verts, faces, M['skin'], inside=fist)
    base = fist - 0.026 * ahead + 0.039 * palm + 0.023 * along
    end = fist + 0.029 * ahead + 0.047 * palm + 0.035 * along
    way = (end - base).normalized()
    box(f'thumb-{side}', base.lerp(end, 0.5), [way, along, palm], ((end - base).length / 2, 0.0125, 0.0115),
        M['skin'], 0.75)


PAN_UP = V(0.1, 0.02, 1.0).normalized()
PAN_TURN = 22
PAN_RADIUS = 0.148
PAN_REACH = 0.212
PAN = [(0.0, 0.052), (0.106, 0.052), (PAN_RADIUS, 0.0), (0.14, -0.007), (0.1, 0.043), (0.0, 0.043)]
PAN_POINTS = 10
HANDLE = 0.016, 0.011


def pan():
    fist = arm('left', L_SHOULDER, L_ELBOW, L_WRIST, PAN_UP)
    with bone('hand_l'):
        centre, out = iron(fist)
    hold('l', fist, centre, centre + out)


def iron(fist):
    along = PAN_UP
    turn = math.radians(PAN_TURN)
    ahead = V(math.sin(turn), -math.cos(turn), 0)
    out = (ahead - ahead.dot(along) * along).normalized()
    across = along.cross(out)
    centre = fist + PAN_REACH * along

    n = PAN_POINTS
    rings = []
    for r, w in PAN[1:-1]:
        rings.append([centre + r * (math.cos(a) * along + math.sin(a) * across) + w * out
                      for a in (math.tau * (i + 0.5) / n for i in range(n))])
    verts, faces, _ = loft(rings)
    bottom, inside = len(verts), len(verts) + 1
    verts += [centre + PAN[0][1] * out, centre + PAN[-1][1] * out]
    last = (len(rings) - 1) * n
    faces += [(i, (i + 1) % n, bottom) for i in range(n)]
    faces += [(last + (i + 1) % n, last + i, inside) for i in range(n)]
    if newell([verts[i] for i in faces[len(faces) - 2 * n]]).dot(out) < 0:
        faces = [tuple(reversed(f)) for f in faces]
    part('pan', verts, faces, M['iron'])

    start, end = fist - 0.065 * along, centre - (PAN_RADIUS - 0.012) * along
    width, depth = HANDLE
    box('pan-handle', (start + end) / 2, [along, across, out], ((end - start).length / 2, width, depth),
        M['iron'], 1.25)
    rivet = end - 0.018 * along - (depth + 0.001) * out
    cone('pan-rivet', rivet + 0.003 * out, rivet - 0.005 * out, 0.007, M['iron'], n=4, back=None)
    return centre, out


SWORD = V(-0.26, -0.16, 0.95).normalized()
SWORD_LENGTH = 0.36
SWORD_BLADE = [(0.0, 0.03, 0.012, 0.0075), (0.08, 0.034, 0.013, 0.008), (0.62, 0.03, 0.012, 0.0075),
               (0.86, 0.019, 0.007, 0.005)]
FULLER_BANDS = 2
GUARD = 0.064


def sword():
    fist = arm('right', R_SHOULDER, R_ELBOW, R_WRIST, SWORD)
    with bone('hand_r'):
        point, edge = blade(fist)
        hilt(fist)
    hold('r', fist, point, point + edge)


def sword_frame():
    width = V(1, 0, 0)
    width = (width - width.dot(SWORD) * SWORD).normalized()
    return width, SWORD.cross(width).normalized()


def blade(fist):
    width, flat = sword_frame()
    guard = fist + 0.055 * SWORD

    def section(t, w, f, d):
        c = guard + t * SWORD_LENGTH * SWORD
        return [c + w * width, c + f * width + d * flat, c - f * width + d * flat, c - w * width,
                c - f * width - d * flat, c + f * width - d * flat]

    rings = [section(*s) for s in SWORD_BLADE]
    verts, faces, bands = loft(rings)
    mats = [1 if k % 6 in (1, 4) and b < FULLER_BANDS else 0 for k, b in enumerate(bands)]
    tip = guard + SWORD_LENGTH * SWORD
    verts.append(tip)
    last = (len(rings) - 1) * 6
    faces += [(last + i, last + (i + 1) % 6, len(verts) - 1) for i in range(6)]
    mats += [0] * 6
    part('blade', verts, faces, [M['steel'], M['fuller']], mats,
         inside=lambda c: guard + (c - guard).dot(SWORD) * SWORD)
    return tip, -width


def hilt(fist):
    width, flat = sword_frame()
    guard = fist + 0.055 * SWORD
    points = [guard - GUARD * width + 0.006 * SWORD, guard, guard + GUARD * width + 0.006 * SWORD]
    radii = [(0.011, 0.008), (0.016, 0.012), (0.011, 0.008)]
    ends = [points[0] - 0.008 * width, points[-1] + 0.008 * width]
    bent_tube('guard', points, radii, M['trim'], n=4, phase=45, side=flat, start=ends[0], end=ends[1])
    end = fist - 0.06 * SWORD
    tube('grip', end, guard, [(0, 0.0155), (1, 0.0155)], M['leather'], n=6)
    cone('pommel', end + 0.004 * SWORD, end - 0.032 * SWORD, 0.024, M['trim'], n=6, back=end + 0.014 * SWORD)


HAT_AT = V(0.04, 0.342, 0.55)
HAT_OUT = V(0.2, 1, 0.15).normalized()
HAT_BRIM, HAT_CROWN, HAT_HIGH = 0.17, 0.08, 0.065
HAT_POINTS = 10
HAT_RINGS = [(HAT_BRIM, 0.012, 0.016), (HAT_CROWN, 0.004, 0.0), (0.84 * HAT_CROWN, HAT_HIGH, 0.0)]
HAT_DENT = 0.058
BAND = [(1.03 * HAT_CROWN, 0.01), (0.99 * HAT_CROWN, 0.028)]


def hat_frame():
    out = HAT_OUT
    u = out.cross(V(0, 0, 1)).normalized()
    return out, u, out.cross(u)


def hat_ring(radius, lift, droop=0.0, wave=0.0):
    out, u, w = hat_frame()
    points = []
    for i in range(HAT_POINTS):
        a = math.tau * (i + 0.5) / HAT_POINTS
        d = math.cos(a) * u + math.sin(a) * w
        rise = lift - droop * (1 + math.sin(a)) / 2 + (wave if i % 2 else 0.0)
        points.append(HAT_AT + radius * d + rise * out)
    return points


def straw_hat():
    out = HAT_OUT
    rings = [hat_ring(r, lift, droop, 0.006 if k == 0 else 0.0) for k, (r, lift, droop) in enumerate(HAT_RINGS)]
    verts, faces, _ = loft(rings)
    top = len(verts)
    verts.append(HAT_AT + HAT_DENT * out)
    last = (len(rings) - 1) * HAT_POINTS
    faces += [(last + i, last + (i + 1) % HAT_POINTS, top) for i in range(HAT_POINTS)]
    part('hat', verts, faces, M['straw'],
         inside=lambda c: HAT_AT - 0.02 * out if (c - HAT_AT).dot(out) < 0.008 else HAT_AT + 0.02 * out)
    band = loft([hat_ring(r, lift) for r, lift in BAND])
    part('hat-band', band[0], band[1], M['leather'], inside=HAT_AT + 0.02 * out)


PACK = [
    (0.3, 0.104, 0.19, 0.3, 0.014),
    (0.41, 0.14, 0.185, 0.35, 0.03),
    (0.55, 0.136, 0.186, 0.338, 0.028),
    (0.594, 0.124, 0.19, 0.318, 0.024),
]
PACK_CORNER = 0.03
FLAP_COLUMNS = [-0.112, -0.056, 0.0, 0.056, 0.112]
FLAP_ROWS = [(0.215, 0.7), (0.3, 0.7), (0.33, 0.57), (0.345, 0.5)]
FLAP_POINT = 0.455
FLAP_LIFT = 0.004
COIL = V(0, 0.282, 0.611), (0.092, 0.06), 0.024
COIL_POINTS = 10
COIL_TWIST = 0.006


def pack_ring(z, w, front, back, wrap):
    c = PACK_CORNER
    return [V(w, front + c, z), V(w, back - c, z), V(w - c, back, z), V(0, back + 0.008, z), V(c - w, back, z),
            V(-w, back - c, z), V(-w, front + c, z), V(-0.72 * w, front - wrap, z), V(0, front, z),
            V(0.72 * w, front - wrap, z)]


def pack():
    rings = [pack_ring(*level) for level in PACK]
    n = len(rings[0])
    verts, faces, _ = loft(rings)
    last = (len(rings) - 1) * n
    middle = V(0, 0.27, 0.44)
    faces = triangles(verts, faces, lambda c: middle) + [tuple(range(last, last + n))]
    part('pack', verts, faces, M['canvas'], inside=middle)
    tree = surface(verts, faces)
    flap(tree)
    coil()


def flap(tree):
    rows = []
    for y, z in FLAP_ROWS:
        if z > 0.6:
            rows.append([onto(tree, V(x, y, 0.8), V(0, 0, -1), FLAP_LIFT)[0] for x in FLAP_COLUMNS])
        else:
            rows.append([onto(tree, V(x, 0.6, z), V(0, -1, 0), FLAP_LIFT)[0] for x in FLAP_COLUMNS])
    tip = onto(tree, V(0, 0.6, FLAP_POINT), V(0, -1, 0), FLAP_LIFT)[0]
    verts = [p for row in rows for p in row] + [tip]
    faces = []
    for r in range(len(rows) - 1):
        for i in range(len(FLAP_COLUMNS) - 1):
            k = r * len(FLAP_COLUMNS) + i
            faces.append((k, k + 1, k + 1 + len(FLAP_COLUMNS), k + len(FLAP_COLUMNS)))
    edge = (len(rows) - 1) * len(FLAP_COLUMNS)
    faces += [(edge + i, edge + i + 1, len(verts) - 1) for i in range(len(FLAP_COLUMNS) - 1)]
    part('flap', verts, faces, M['leather'], outward=V(0, 1, 0.6))
    low = onto(tree, V(0, 0.6, 0.36), V(0, -1, 0), FLAP_LIFT)[0]
    strap = [tip + V(-0.012, 0, 0.02), tip + V(0.012, 0, 0.02), low + V(0.012, 0, 0), low + V(-0.012, 0, 0)]
    part('flap-strap', strap, [(0, 1, 2, 3)], M['leather'], outward=V(0, 1, 0))
    buckle('flap-buckle', tip + V(0, 0.003, -0.006), V(0, 0, 1), V(0, 1, 0))


def coil():
    centre, (rx, ry), thick = COIL
    n = COIL_POINTS
    rings = []
    for i in range(n):
        a = math.tau * (i + 0.5) / n
        out = V(math.cos(a), math.sin(a), 0)
        twist = COIL_TWIST if i % 2 else -COIL_TWIST
        at = centre + V(rx * out.x, ry * out.y, twist)
        rings.append([at + thick * out, at + V(0, 0, thick), at - thick * out])
    verts = [p for ring in rings for p in ring]
    faces = []
    for i in range(n):
        j = (i + 1) % n
        faces += [(3 * i + k, 3 * j + k, 3 * j + k + 1, 3 * i + k + 1) for k in range(2)]

    def core(c):
        d = V((c.x - centre.x) / rx, (c.y - centre.y) / ry, 0).normalized()
        return centre + V(rx * d.x, ry * d.y, -0.01)

    part('coil', verts, faces, M['rope'], inside=core)


STRAP = [V(0.095, 0.11, 0.582), V(0.1, 0.05, 0.588), V(0.106, -0.02, 0.568), V(0.114, -0.076, 0.528),
         V(0.126, -0.12, 0.478), V(0.142, -0.15, 0.43), V(0.17, -0.16, 0.39)]
STRAP_HALF, STRAP_LIFT = 0.021, 0.005
STRAP_BUCKLE = 5
BUCKLE = 0.022, 0.018


def onto_body(tree, p, lift):
    inside = V(0, -0.01, min(p.z, 0.5))
    way = (p - inside).normalized()
    return onto(tree, inside + 0.5 * way, -way, lift)


def straps(cover=()):
    verts, faces, _ = chest_surface(chest_rings())
    for obj in cover:
        base = len(verts)
        verts += [v.co.copy() for v in obj.data.vertices]
        faces += [tuple(base + i for i in poly.vertices) for poly in obj.data.polygons]
    tree = surface(verts, faces)
    for s in (-1, 1):
        path = [V(s * p.x, p.y, p.z) for p in STRAP]
        middle = [path[0]] + [onto_body(tree, p, STRAP_LIFT)[0] for p in path[1:]]
        verts = [path[0] - V(STRAP_HALF, 0, 0), path[0] + V(STRAP_HALF, 0, 0)]
        for k in range(1, len(middle)):
            ahead = middle[min(k + 1, len(middle) - 1)] - middle[k - 1]
            normal = onto_body(tree, middle[k], 0)[1]
            across = ahead.cross(normal).normalized()
            if across.x < 0:
                across = -across
            verts += [onto_body(tree, middle[k] + d * STRAP_HALF * across, STRAP_LIFT)[0] for d in (-1, 1)]
        faces = [(2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2) for k in range(len(path) - 1)]
        part(f'strap-{s}', verts, faces, M['leather'], inside=V(s * 0.05, 0.0, 0.45))
        k = STRAP_BUCKLE
        at = middle[k - 1].lerp(middle[k], 0.5)
        buckle(f'strap-buckle-{s}', at, middle[k] - middle[k - 1], onto_body(tree, at, 0)[1])


def buckle(name, centre, along, out):
    out = out.normalized()
    along = (along - along.dot(out) * out).normalized()
    across = along.cross(out)
    w, h = BUCKLE
    centre = centre + 0.006 * out
    rim = [centre + w * across + h * along, centre - w * across + h * along,
           centre - w * across - h * along, centre + w * across - h * along]
    part(name, rim, [(0, 1, 2, 3)], M['trim'], outward=out)
    tongue = [centre + 0.004 * out + 0.004 * across + h * along, centre + 0.004 * out - 0.004 * across + h * along,
              centre + 0.004 * out - 0.004 * across - 0.2 * h * along,
              centre + 0.004 * out + 0.004 * across - 0.2 * h * along]
    part(name + '-tongue', tongue, [(0, 1, 2, 3)], M['leather'], outward=out)


NECK, CROWN = V(0, 0.0, 0.585), V(0, -0.006, 0.876)

RIG = Rig(
    clips={
        'move': ('run', {'heavy': 0.25, 'stride': 0.7, 'lift': 0.45, 'off': 'high'}),
        'attack': ('overhand', {'wide': 0.45, 'reach': 1.34, 'slant': 22, 'drop': 24}),
        'cast': ('brace', {}),
        'stun': ('dazed', {}),
        'death': ('knees', {'lay': 0.34}),
    },
)


PACK_IN, PACK_TIP = 0.045, 0.025


def build(cloak=None, left=None, right=None, hat=True):
    reset()
    make_materials()
    legs()
    lower = set(bpy.context.scene.objects)
    torso()
    with bone('head'):
        head()
    joint('neck', NECK)
    joint('crown', CROWN)
    with bone('spine'):
        before = set(bpy.context.scene.objects)
        if cloak is not None:
            cloak()
        cover = [o for o in bpy.context.scene.objects if o not in before]
        before = set(bpy.context.scene.objects)
        pack()
        if hat:
            straw_hat()
        for obj in set(bpy.context.scene.objects) - before:
            for v in obj.data.vertices:
                v.co.y -= PACK_IN + PACK_TIP * (v.co.z - 0.3) / 0.3
        straps(cover)
    (left or pan)()
    (right or sword)()
    lean([o for o in bpy.context.scene.objects if o not in lower], HIPS, LEAN)
    return RIG


def main():
    finish('sam', rig=build())


if __name__ == '__main__':
    main()
