import math
import os
import random
import sys

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from kit import (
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
    part,
    reset,
    team_material,
    trim_material,
    tube,
)
from rig import Rig, hold, joint

SKIN = 0xE3B08C
HAIR = 0x3A2A1E
SHIRT = 0xE8E2D2
JACKET = 0x7A6A4A
FACING = 0x5C4F37
BREECHES = 0x5A5040
BRACES = 0x4A3426
BLADE = 0xCED3D6
FULLER = 0x8C969E
GRIP = 0x3B2A1E
MOUTH = 0x8A5040
IRIS_COLOUR = 0x26303C
WHITES = 0xEDE7DC

M = {}


def make_materials():
    M.update(
        team=team_material(),
        skin=material('skin', SKIN, roughness=0.85),
        hair=material('hair', HAIR, roughness=0.9),
        shirt=material('shirt', SHIRT, roughness=0.9),
        jacket=material('jacket', JACKET, roughness=0.95),
        facing=material('facing', FACING, roughness=0.95),
        breeches=material('breeches', BREECHES, roughness=0.9),
        leather=material('leather', LEATHER, roughness=0.85),
        braces=material('braces', BRACES, roughness=0.85),
        steel=material('steel', BLADE, roughness=0.4, metallic=0.1),
        fuller=material('fuller', FULLER, roughness=0.45, metallic=0.1),
        grip=material('grip', GRIP, roughness=0.9),
        trim=trim_material(),
        eyes=material('eyes', IRIS_COLOUR, roughness=0.5),
        whites=material('whites', WHITES, roughness=0.6),
        mouth=material('mouth', MOUTH, roughness=0.8),
    )


LEAN = 7
HIPS = V(0, 0, 0.27)


def lerp(a, b, t):
    return a + (b - a) * t


def mirrored(z, half):
    left = [V(x, y, z) for x, y in half]
    return left + [mirror(p) for p in reversed(left[1:-1])]


def triangles(verts, faces, inside):
    split = []
    for face in faces:
        if len(face) == 3:
            split.append(face)
            continue
        a, b, c, d = face
        ac = (verts[a] + verts[c]) / 2
        bd = (verts[b] + verts[d]) / 2
        if (ac - inside(ac)).length >= (bd - inside(bd)).length:
            split += [(a, b, c), (a, c, d)]
        else:
            split += [(a, b, d), (b, c, d)]
    return split


def surface(verts, faces):
    return BVHTree.FromPolygons([tuple(v) for v in verts], [tuple(f) for f in faces])


def onto(tree, origin, way, lift=0.0):
    hit, normal, _, _ = tree.ray_cast(Vector(origin), Vector(way))
    if hit is None:
        raise ValueError(f'nothing from {tuple(origin)} along {tuple(way)}')
    if normal.dot(way) > 0:
        normal = -normal
    return hit + lift * normal, normal


R_ANKLE, R_YAW = V(-0.105, -0.05, 0.0), -14
L_ANKLE, L_YAW = V(0.115, 0.075, 0.0), 18

FOOT = [
    [(0.01, 0.08, 0.0), (0.042, 0.06, 0.0), (0.05, -0.02, 0.0), (0.064, -0.104, 0.0), (0.056, -0.148, 0.0),
     (0.022, -0.16, 0.0), (-0.012, -0.156, 0.0), (-0.044, -0.138, 0.0), (-0.064, -0.098, 0.0),
     (-0.058, -0.02, 0.0), (-0.046, 0.055, 0.0), (-0.02, 0.078, 0.0)],
    [(0.01, 0.074, 0.046), (0.04, 0.054, 0.046), (0.048, -0.02, 0.04), (0.06, -0.1, 0.034), (0.052, -0.142, 0.03),
     (0.022, -0.153, 0.03), (-0.012, -0.149, 0.028), (-0.042, -0.132, 0.026), (-0.06, -0.095, 0.03),
     (-0.054, -0.02, 0.038), (-0.043, 0.05, 0.046), (-0.02, 0.072, 0.046)],
    [(0.0, 0.05, 0.102), (0.026, 0.038, 0.1), (0.036, 0.0, 0.092), (0.036, -0.036, 0.08), (0.026, -0.058, 0.07),
     (0.008, -0.066, 0.066), (-0.01, -0.066, 0.066), (-0.028, -0.058, 0.07), (-0.037, -0.036, 0.08),
     (-0.037, 0.0, 0.092), (-0.027, 0.036, 0.1), (-0.01, 0.05, 0.102)],
]
FOOT_SCALE = 1.12
TOE_TAPER = 0.72
TOES = [
    ((0.036, -0.166, 0.017), (0.024, 0.017, 0.016)),
    ((0.006, -0.168, 0.013), (0.019, 0.012, 0.012)),
    ((-0.021, -0.16, 0.012), (0.017, 0.011, 0.011)),
    ((-0.045, -0.143, 0.011), (0.015, 0.01, 0.01)),
]
FOOT_HAIR = [(0.034, -0.07), (0.044, -0.112), (0.026, -0.1), (0.016, -0.13), (0.002, -0.106), (-0.014, -0.128),
             (-0.024, -0.1), (-0.04, -0.112), (-0.036, -0.068)]
FOOT_HAIR_MIDDLE = (0.0, -0.084)


def foot(side, ankle, yaw, inner):
    turn = Matrix.Rotation(math.radians(yaw), 3, 'Z')
    at = V(ankle.x, ankle.y, 0)

    def place(p):
        return at + turn @ V(FOOT_SCALE * inner * p[0], FOOT_SCALE * p[1], p[2])

    rings = [[place(p) for p in ring] for ring in FOOT]
    verts, faces, _ = loft(rings)
    middle = [place((0, 0.03, 0.03)), place((0, -0.12, 0.012))]

    def axis(c):
        a, b = middle
        d = (b - a).normalized()
        return a + d * max(0.0, min((b - a).length, (c - a).dot(d)))

    faces = triangles(verts, faces, axis)
    part(f'foot-{side}', verts, faces, M['skin'], inside=axis)
    toes(side, place, turn, inner)
    tree = surface(verts, faces)
    edge = [onto(tree, place((x, y, 0.3)), V(0, 0, -1), 0.003)[0] for x, y in FOOT_HAIR]
    middle = onto(tree, place((*FOOT_HAIR_MIDDLE, 0.3)), V(0, 0, -1), 0.01)[0]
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


R_HIP, L_HIP = V(-0.078, 0.0, 0.27), V(0.078, 0.01, 0.27)
R_KNEE, L_KNEE = V(-0.1, -0.085, 0.19), V(0.102, 0.014, 0.18)
ANKLE_Z = 0.06
SHIN_TOP = 0.02
CUFF = [(-0.004, 0.066), (0.036, 0.062)]
SHIN = [(0.32, 0.048), (1, 0.034)]


def leg(side, hip, knee, ankle):
    s = side[0]
    ankle = V(ankle.x, ankle.y, ANKLE_Z)
    shin = (ankle - knee).normalized()
    length = (ankle - knee).length
    with bone(f'thigh_{s}'):
        bent_tube(f'thigh-{side}', [hip, knee, knee + 0.02 * shin], [0.078, 0.064, 0.06], M['breeches'], n=8,
                  phase=22.5)
        tube(f'knee-cuff-{side}', knee, ankle, [(t / length, r) for t, r in CUFF], M['breeches'], phase=30)
        out = V(1 if hip.x > 0 else -1, 0, 0)
        out = (out - out.dot(shin) * shin).normalized()
        at = knee + 0.016 * shin + 0.064 * out
        cone(f'knee-button-{side}', at - 0.002 * out, at + 0.007 * out, 0.009, M['trim'], n=4, back=None)
    with bone(f'shin_{s}'):
        tube(f'shin-{side}', knee, ankle, [(-SHIN_TOP / length, 0.046)] + SHIN, M['skin'])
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
    (0.2, 0.13, 0.11, 0.015),
    (0.25, 0.15, 0.124, 0.008),
    (0.285, 0.155, 0.13, 0.004),
    (0.325, 0.165, 0.145, -0.01),
]
SEAT_BANDS = [0, 0, 1]
CHEST = [
    (0.295, 0.148, 0.124, 0.0),
    (0.355, 0.17, 0.155, -0.022),
    (0.405, 0.18, 0.168, -0.036),
    (0.45, 0.17, 0.15, -0.026),
    (0.495, 0.152, 0.124, -0.012),
    (0.535, 0.128, 0.098, 0.0),
    (0.575, 0.062, 0.058, -0.006),
]
ROUND = [-90, -68, -44, -15, 40, 90]
OPEN = [set(), set(), set(), {0, 9}, {0, 1, 8, 9}, set(range(10))]
PELVIS, WAIST = V(0, 0.005, 0.26), V(0, -0.003, 0.305)
BUTTONS = [0.318, 0.354, 0.39, 0.426]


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
        front = rings[2][0].lerp(rings[3][0], 0.5)
        axes = [V(1, 0, 0), V(0, 0, 1), V(0, 1, 0)]
        box('buckle', front + V(0, -0.006, 0), axes, (0.026, 0.023, 0.006), M['trim'], 0.85)
        box('buckle-bar', front + V(0, -0.0125, 0), axes, (0.004, 0.017, 0.0016), M['leather'])


def chest_inside(c):
    return V(0, -0.01, min(c.z, 0.55))


def torso(coat=None):
    seat()
    with bone('spine'):
        (coat or waistcoat)([round_ring(*level) for level in CHEST])
    joint('pelvis', PELVIS)
    joint('waist', WAIST)


def front_of(tree, x, z, lift):
    return onto(tree, V(x, -0.5, z), V(0, 1, 0), lift)[0]


LAPEL = [(0.0, 0.447), (0.05, 0.53), (0.088, 0.522), (0.024, 0.44)]
BRACE = [(0.042, 0.462), (0.048, 0.51), (0.056, 0.566)]
BRACE_WIDTH = 0.009


def waistcoat(rings):
    verts, faces, bands = loft(rings)
    mats = [1 if k % len(rings[0]) in OPEN[b] else 0 for k, b in enumerate(bands)]
    tree = surface(verts, faces)
    part('chest', verts, faces, [M['team'], M['shirt']], mats, inside=chest_inside)
    for s in (-1, 1):
        verts = [front_of(tree, s * x, z, 0.004) for x, z in LAPEL]
        part(f'lapel-{s}', verts, [(0, 1, 2, 3)], M['team'], outward=V(0, -1, 0.3))
        edges = []
        for x, z in BRACE:
            edges += [front_of(tree, s * (x - BRACE_WIDTH), z, 0.002), front_of(tree, s * (x + BRACE_WIDTH), z, 0.002)]
        faces = [(0, 1, 3, 2), (2, 3, 5, 4)]
        part(f'brace-{s}', edges, faces, M['braces'], outward=V(0, -1, 0.2))
    for k, z in enumerate(BUTTONS):
        at, normal = onto(tree, V(0, -0.5, z), V(0, 1, 0), 0.0)
        cone(f'button-{k}', at - 0.002 * normal, at + 0.006 * normal, 0.01, M['trim'], n=4, back=None)


COLLAR_POINT = [(0.008, -0.07, 0.596), (0.054, -0.058, 0.592), (0.044, -0.096, 0.548), (0.01, -0.09, 0.566)]


def shirt_collar():
    for s in (-1, 1):
        verts = [V(s * x, y, z) for x, y, z in COLLAR_POINT]
        part(f'collar-{s}', verts, [(0, 1, 2, 3)], M['shirt'], outward=V(0, -1, 0.6))


HEAD = [
    (0.598, [(0, -0.098), (0.03, -0.094), (0.055, -0.075), (0.068, -0.035), (0.066, 0.012), (0.044, 0.044),
             (0, 0.052)]),
    (0.625, [(0, -0.12), (0.036, -0.116), (0.076, -0.095), (0.103, -0.045), (0.101, 0.026), (0.068, 0.068),
             (0, 0.078)]),
    (0.655, [(0, -0.13), (0.042, -0.127), (0.093, -0.105), (0.123, -0.045), (0.121, 0.04), (0.083, 0.092),
             (0, 0.103)]),
    (0.688, [(0, -0.131), (0.05, -0.133), (0.101, -0.111), (0.132, -0.042), (0.13, 0.048), (0.09, 0.104),
             (0, 0.115)]),
    (0.722, [(0, -0.131), (0.045, -0.122), (0.098, -0.108), (0.132, -0.04), (0.132, 0.052), (0.092, 0.108),
             (0, 0.12)]),
    (0.758, [(0, -0.134), (0.048, -0.132), (0.098, -0.11), (0.128, -0.04), (0.13, 0.054), (0.09, 0.108),
             (0, 0.12)]),
    (0.8, [(0, -0.122), (0.048, -0.118), (0.092, -0.096), (0.118, -0.035), (0.12, 0.05), (0.085, 0.1),
           (0, 0.112)]),
]
SKULL_TOP = V(0, 0.0, 0.845)
HAIRED = [set(), {4, 5, 6, 7}, {4, 5, 6, 7}, {4, 5, 6, 7}, {4, 5, 6, 7}, set(range(2, 10))]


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


EYE = [(0.02, 0.733), (0.031, 0.746), (0.054, 0.749), (0.07, 0.733), (0.058, 0.72), (0.034, 0.72)]
IRIS = [(0.033, 0.744), (0.053, 0.746), (0.057, 0.732), (0.048, 0.721), (0.036, 0.724)]


def face(tree):
    def at(x, z, lift):
        return front_of(tree, x, z, lift)

    top, bridge, tip, under = V(0, -0.137, 0.738), V(0, -0.149, 0.712), V(0, -0.162, 0.692), V(0, -0.144, 0.678)
    wing, cheek = V(0.024, -0.134, 0.684), V(0.014, -0.135, 0.718)
    verts = [top, bridge, tip, under, wing, cheek, mirror(wing), mirror(cheek)]
    faces = [(0, 5, 1), (5, 4, 1), (1, 4, 2), (4, 3, 2), (0, 1, 7), (7, 1, 6), (1, 2, 6), (6, 2, 3)]
    part('nose', verts, faces, M['skin'], inside=V(0, -0.11, 0.71))

    for s in (-1, 1):
        verts = [at(s * x, z, 0.003) for x, z in EYE]
        part(f'eye-{s}', verts, [(0, 1, 5), (1, 2, 4, 5), (2, 3, 4)], M['whites'], outward=V(0, -1, 0))
        verts = [at(s * x, z, 0.0045) for x, z in IRIS]
        part(f'iris-{s}', verts, [(0, 1, 2), (0, 2, 3), (0, 3, 4)], M['eyes'], outward=V(0, -1, 0))
        brow = [(0.014, 0.764), (0.044, 0.774), (0.08, 0.764), (0.078, 0.756), (0.045, 0.766), (0.018, 0.757)]
        verts = [at(s * x, z, 0.004) for x, z in brow]
        part(f'brow-{s}', verts, [(0, 1, 4, 5), (1, 2, 3, 4)], M['hair'], outward=V(0, -1, 0.2))

    lips = [(-0.026, 0.664), (-0.01, 0.658), (0.0, 0.659), (0.01, 0.658), (0.026, 0.664), (0.0, 0.65)]
    verts = [at(x, z, 0.003) for x, z in lips]
    part('mouth', verts, [(0, 1, 5), (1, 2, 5), (2, 3, 5), (3, 4, 5)], M['mouth'], outward=V(0, -1, 0))


EAR = [(0.126, -0.014, 0.71), (0.142, -0.006, 0.686), (0.152, 0.036, 0.7), (0.163, 0.048, 0.738),
       (0.176, 0.05, 0.775), (0.152, 0.008, 0.746)]
EAR_HOLLOW = V(0.138, 0.02, 0.724)


def ears():
    for s in (-1, 1):
        rim = [V(s * x, y, z) for x, y, z in EAR]
        hollow = V(s * EAR_HOLLOW.x, EAR_HOLLOW.y, EAR_HOLLOW.z)
        n = len(rim)
        faces = [(i, (i + 1) % n, n) for i in range(n)]
        part(f'ear-{s}', rim + [hollow], faces, M['skin'], outward=V(s, -0.4, 0.2))


HAIR_CENTRE = V(0, -0.004, 0.735)
CLUMPS = [
    (0, 78, 0.114, (0.064, 0.06, 0.038)), (125, 72, 0.117, (0.062, 0.058, 0.038)), (235, 72, 0.117, (0.062, 0.058, 0.038)),
    (35, 46, 0.135, (0.058, 0.052, 0.036)), (95, 42, 0.138, (0.056, 0.05, 0.036)), (150, 40, 0.138, (0.06, 0.05, 0.036)),
    (210, 40, 0.138, (0.06, 0.05, 0.036)), (265, 42, 0.138, (0.056, 0.05, 0.036)), (325, 46, 0.135, (0.058, 0.052, 0.036)),
    (-24, 30, 0.13, (0.046, 0.03, 0.03)), (24, 30, 0.13, (0.046, 0.03, 0.03)), (0, 38, 0.128, (0.04, 0.03, 0.03)),
    (62, 18, 0.135, (0.046, 0.04, 0.032)), (298, 18, 0.135, (0.046, 0.04, 0.032)),
    (118, 10, 0.132, (0.05, 0.048, 0.034)), (242, 10, 0.132, (0.05, 0.048, 0.034)), (180, 12, 0.13, (0.056, 0.05, 0.036)),
    (150, -14, 0.122, (0.05, 0.046, 0.032)), (210, -14, 0.122, (0.05, 0.046, 0.032)),
    (168, -34, 0.11, (0.046, 0.04, 0.03)), (196, -34, 0.11, (0.046, 0.04, 0.03)),
]
CLUMP_ROUGH = 0.07


def heading(phi):
    r = math.radians(phi)
    return V(math.sin(r), -math.cos(r), 0)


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
    tube('neck', V(0, 0.005, 0.55), V(0, -0.015, 0.64), [(0, 0.048), (1, 0.046)], M['skin'])
    tree = skull()
    face(tree)
    ears()
    hair()


JACKET_RINGS = [
    (0.245, 0.172, 0.15, 0.012, 54, 0.01),
    (0.36, 0.194, 0.178, -0.022, 52, 0.007),
    (0.405, 0.2, 0.188, -0.034, 48, 0.006),
    (0.46, 0.188, 0.165, -0.02, 40, 0.005),
    (0.515, 0.162, 0.13, -0.004, 32, 0.003),
    (0.56, 0.115, 0.095, 0.0, 30, 0.0),
    (0.59, 0.074, 0.07, 0.002, 36, 0.0),
]
N_JACKET = 13
JACKET_COLLAR = [(0.59, 0.076, 0.072, 0.004, 52), (0.628, 0.074, 0.07, 0.012, 58)]
N_COLLAR = 9
VENT = 0.04
HALF_BELT = [56, 78, 102, 124]
HALF_BELT_Z = 0.335
POCKET = [(0.338, -33), (0.338, -6), (0.302, -6), (0.298, -33)]


def jacket_ring(z, rx, ry, cy, gap, fold, n=N_JACKET):
    ring = []
    for i in range(n):
        a = math.radians(gap - 90 + (360 - 2 * gap) * i / (n - 1))
        k = 1 + (fold / ry if i % 2 else 0)
        ring.append(V(k * rx * math.cos(a), cy + k * ry * math.sin(a), z))
    return ring


def jacket():
    rings = [jacket_ring(*level) for level in JACKET_RINGS]
    rings[0][N_JACKET // 2].z += VENT
    verts, faces, _ = loft(rings, closed=False)

    def middle(c):
        return V(0, -0.01, min(max(c.z, 0.3), 0.52))

    faces = triangles(verts, faces, middle)
    part('jacket', verts, faces, M['jacket'], inside=middle)
    tree = surface(verts, faces)

    def on_jacket(z, degrees, lift):
        way = heading(degrees + 90)
        return onto(tree, V(0, -0.01, z) + 0.5 * way, -way, lift)

    rings = [jacket_ring(z, rx, ry, cy, gap, 0.0, N_COLLAR) for z, rx, ry, cy, gap in JACKET_COLLAR]
    verts, faces, _ = loft(rings, closed=False)
    part('jacket-collar', verts, faces, M['facing'], inside=V(0, 0.0, 0.6))
    edge = [jacket_ring(*JACKET_RINGS[k])[0] + V(0.002, -0.004, 0) for k in (4, 6)]
    lapel = edge + [on_jacket(0.535, -30, 0.005)[0], on_jacket(0.48, -36, 0.005)[0]]
    pocket = [on_jacket(z, a, 0.005)[0] for z, a in POCKET]
    for s in (-1, 1):
        side = lapel if s > 0 else [mirror(p) for p in lapel]
        part(f'jacket-lapel-{s}', side, [(0, 1, 2), (0, 2, 3)], M['facing'], outward=V(s * 0.3, -1, 0.3))
        side = pocket if s > 0 else [mirror(p) for p in pocket]
        part(f'pocket-{s}', side, [(0, 1, 2, 3)], M['facing'], outward=V(s * 0.6, -1, 0.1))
    strip = []
    for a in HALF_BELT:
        strip += [on_jacket(HALF_BELT_Z + 0.014, a, 0.004)[0], on_jacket(HALF_BELT_Z - 0.014, a, 0.004)[0]]
    faces = [(2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2) for k in range(len(HALF_BELT) - 1)]
    part('half-belt', strip, faces, M['facing'], outward=V(0, 1, 0))
    for k, a in enumerate((HALF_BELT[0] + 7, HALF_BELT[-1] - 7)):
        at, normal = on_jacket(HALF_BELT_Z, a, 0.004)
        cone(f'belt-button-{k}', at - 0.002 * normal, at + 0.007 * normal, 0.009, M['trim'], n=4, back=None)


R_SHOULDER, R_ELBOW, R_WRIST = V(-0.138, 0.0, 0.495), V(-0.212, -0.035, 0.39), V(-0.205, -0.17, 0.33)
L_SHOULDER, L_ELBOW, L_WRIST = V(0.138, 0.0, 0.495), V(0.235, -0.012, 0.4), V(0.3, -0.115, 0.415)
L_GRIP = V(0.17, 0.3, 0.94)
ELBOW = 0.02
SLEEVE = [(0.0, 0.058), (0.55, 0.055)]
FOREARM = [(0.54, 0.047), (0.58, 0.056), (0.84, 0.054), (0.92, 0.038)]
FOREARM_BANDS = [0, 1, 1, 2]
SLEEVES = ('jacket', 'jacket', 'facing', 'shirt')


def arm(side, shoulder, elbow, wrist, grip, sleeves=SLEEVES):
    s = side[0]
    upper, *lower = sleeves
    cloth = list(dict.fromkeys(lower))
    with bone(f'upper_arm_{s}'):
        past = 1 + ELBOW / (elbow - shoulder).length
        tube(f'sleeve-{side}', shoulder, elbow, SLEEVE + [(past, 0.05)], M[upper], phase=30)
    with bone(f'forearm_{s}'):
        before = -ELBOW / (wrist - elbow).length
        tube(f'forearm-{side}', elbow, wrist, [(before, 0.052)] + FOREARM, [M[name] for name in cloth],
             [cloth.index(lower[b]) for b in FOREARM_BANDS], phase=30)
    ahead = (wrist - elbow).normalized()
    fist = wrist + 0.03 * ahead
    with bone(f'hand_{s}'):
        hand(side, fist, grip, ahead)
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', elbow)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', fist + 0.038 * ahead)
    return fist


FIST = [(-0.04, -0.038), (0.022, -0.043), (0.042, -0.018), (0.039, 0.032), (0.014, 0.043), (-0.04, 0.038)]
FIST_RINGS = [(-0.042, 0.86), (0.004, 1.05), (0.042, 0.97)]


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
    base = fist - 0.025 * ahead + 0.037 * palm + 0.022 * along
    end = fist + 0.028 * ahead + 0.045 * palm + 0.034 * along
    way = (end - base).normalized()
    box(f'thumb-{side}', base.lerp(end, 0.5), [way, along, palm], ((end - base).length / 2, 0.012, 0.011), M['skin'],
        0.75)


STING = V(-0.45, -0.84, 0.3).normalized()
STING_LENGTH = 0.33
STING_ROLL = 65
STING_BLADE = [(0.0, 0.021, 0.008, 0.0065), (0.32, 0.027, 0.01, 0.007), (0.7, 0.02, 0.0075, 0.0055),
               (0.88, 0.011, 0.004, 0.004)]
FULLER_BANDS = 2


def sting_frame(along):
    level = V(along.y, -along.x, 0).normalized()
    upright = level.cross(along).normalized()
    if upright.z < 0:
        upright = -upright
    roll = math.radians(STING_ROLL)
    width = math.cos(roll) * upright + math.sin(roll) * level
    return along, width, along.cross(width).normalized()


def sting(sleeves=SLEEVES, raised=None):
    wrist, along = raised or (R_WRIST, STING)
    fist = arm('right', R_SHOULDER, R_ELBOW, wrist, along, sleeves)
    with bone('hand_r'):
        point, edge = blade(fist, along)
        hilt(fist, along)
    hold('r', fist, point, point + edge)


def blade(fist, along):
    along, width, flat = sting_frame(along)
    guard = fist + 0.055 * along

    def section(t, w, f, d):
        c = guard + t * STING_LENGTH * along
        return [c + w * width, c + f * width + d * flat, c - f * width + d * flat, c - w * width,
                c - f * width - d * flat, c + f * width - d * flat]

    rings = [section(*s) for s in STING_BLADE]
    verts, faces, bands = loft(rings)
    mats = [1 if k % 6 in (1, 4) and b < FULLER_BANDS else 0 for k, b in enumerate(bands)]
    tip = guard + STING_LENGTH * along
    verts.append(tip)
    last = (len(rings) - 1) * 6
    faces += [(last + i, last + (i + 1) % 6, len(verts) - 1) for i in range(6)]
    mats += [0] * 6
    part('blade', verts, faces, [M['steel'], M['fuller']], mats,
         inside=lambda c: guard + (c - guard).dot(along) * along)
    return tip, width


def hilt(fist, along):
    along, width, flat = sting_frame(along)
    guard = fist + 0.055 * along
    arms = [guard + s * 0.034 * width - 0.002 * along for s in (-1, 1)]
    tips = [guard + s * 0.054 * width + 0.026 * along for s in (-1, 1)]
    points = [tips[0], arms[0], guard, arms[1], tips[1]]
    radii = [(0.005, 0.005), (0.009, 0.008), (0.013, 0.011), (0.009, 0.008), (0.005, 0.005)]
    ends = [tip + 0.012 * (tip - a).normalized() for tip, a in zip(tips, arms)]
    bent_tube('guard', points, radii, M['trim'], n=4, phase=45, side=flat, start=ends[0], end=ends[1])
    end = fist - 0.06 * along
    tube('grip', end, guard, [(0, 0.0145), (1, 0.015)], M['grip'], n=6)
    cone('pommel', end + 0.004 * along, end - 0.032 * along, 0.022, M['trim'], n=6, back=end + 0.014 * along)


NECK, CROWN = V(0, 0.0, 0.58), V(0, -0.006, 0.878)

RIG = Rig(
    clips={
        'move': ('run', {'heavy': 0.25, 'stride': 0.7, 'lift': 0.45}),
        'attack': ('swing', {'wide': 0.2, 'ahead': 0.35}),
        'cast': ('duck', {}),
        'stun': ('dazed', {}),
        'death': ('knees', {}),
    },
)


def build(staff=None, coat=None, sleeves=SLEEVES, cloak=None, raised=None):
    reset()
    make_materials()
    legs()
    lower = set(bpy.context.scene.objects)
    torso(coat)
    with bone('head'):
        head()
    joint('neck', NECK)
    joint('crown', CROWN)
    with bone('spine'):
        if coat is None:
            jacket()
            shirt_collar()
        if cloak is not None:
            cloak()
    grip = Matrix.Rotation(math.radians(-LEAN), 3, 'X') @ L_GRIP
    fist = arm('left', L_SHOULDER, L_ELBOW, L_WRIST, grip, sleeves)
    if staff is not None:
        staff(fist)
    sting(sleeves, raised)
    lean([o for o in bpy.context.scene.objects if o not in lower], HIPS, LEAN)
    return RIG


def main():
    finish('frodo', rig=build())


if __name__ == '__main__':
    main()
