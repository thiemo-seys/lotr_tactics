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
    V,
    bent_tube,
    bone,
    box,
    cone,
    ellipse,
    finish,
    icosphere,
    lean,
    loft,
    lump,
    material,
    mirror,
    part,
    reset,
    team_material,
    trim_material,
    tube,
)
from rig import Rig, joint

frodo = importlib.import_module('frodo')
mirrored, triangles, surface, onto = frodo.mirrored, frodo.triangles, frodo.surface, frodo.onto
front_of, heading, round_ring, jacket_ring = frodo.front_of, frodo.heading, frodo.round_ring, frodo.jacket_ring

SKIN = 0xE6B48F
HAIR = 0x8A6A44
SHIRT = 0xE8E2D2
JACKET = 0x5D6A7C
FACING = 0x46505E
BREECHES = 0x7A6C55
STONE = 0x9C978C
LEATHER = 0x8E6B48
CORD = 0x5A4430
MOUTH = 0x6A4434
BROWS = 0x5E4630
WHITES = 0xEDE7DC

M = {}


def make_materials():
    M.update(
        team=team_material(),
        skin=material('skin', SKIN, roughness=0.85),
        hair=material('hair', HAIR, roughness=0.9),
        shirt=material('shirt', SHIRT, roughness=0.9),
        jacket=material('jacket', JACKET, roughness=0.9),
        facing=material('facing', FACING, roughness=0.9),
        breeches=material('breeches', BREECHES, roughness=0.9),
        leather=material('leather', LEATHER, roughness=0.85),
        cord=material('cord', CORD, roughness=0.9),
        stone=material('stone', STONE, roughness=0.8),
        trim=trim_material(),
        eyes=material('eyes', EYES, roughness=0.5),
        whites=material('whites', WHITES, roughness=0.6),
        mouth=material('mouth', MOUTH, roughness=0.8),
        brows=material('brows', BROWS, roughness=0.9),
    )


LEAN = 3
HIPS = V(0, 0, 0.28)
TWIST = -16
TWIST_LOW, TWIST_HIGH = 0.3, 0.52


def twisted(point, low=TWIST_LOW, high=TWIST_HIGH, degrees=TWIST):
    t = min(max((point.z - low) / (high - low), 0.0), 1.0)
    a = math.radians(degrees) * t * t * (3 - 2 * t)
    c, s = math.cos(a), math.sin(a)
    return V(point.x * c - point.y * s, point.x * s + point.y * c, point.z)


def twist(objects, low=TWIST_LOW, high=TWIST_HIGH, degrees=TWIST):
    for obj in objects:
        for v in obj.data.vertices:
            v.co = twisted(v.co, low, high, degrees)


R_ANKLE, R_YAW = V(-0.125, 0.085, 0.0), -28
L_ANKLE, L_YAW = V(0.105, -0.095, 0.0), 12
FOOT_SCALE = 1.08


def foot(side, ankle, yaw, inner):
    turn = Matrix.Rotation(math.radians(yaw), 3, 'Z')
    at = V(ankle.x, ankle.y, 0)

    def place(p):
        return at + turn @ V(FOOT_SCALE * inner * p[0], FOOT_SCALE * p[1], p[2])

    rings = [[place(p) for p in ring] for ring in frodo.FOOT]
    verts, faces, _ = loft(rings)
    a, b = place((0, 0.03, 0.03)), place((0, -0.12, 0.012))

    def axis(c):
        d = (b - a).normalized()
        return a + d * max(0.0, min((b - a).length, (c - a).dot(d)))

    faces = triangles(verts, faces, axis)
    part(f'foot-{side}', verts, faces, M['skin'], inside=axis)
    toes(side, place, turn, inner)
    tree = surface(verts, faces)
    edge = [onto(tree, place((x, y, 0.3)), V(0, 0, -1), 0.003)[0] for x, y in frodo.FOOT_HAIR]
    middle = onto(tree, place((*frodo.FOOT_HAIR_MIDDLE, 0.3)), V(0, 0, -1), 0.01)[0]
    fan = [(i, i + 1, len(edge)) for i in range(len(edge) - 1)]
    part(f'foot-hair-{side}', edge + [middle], fan, M['hair'], outward=V(0, 0, 1))
    joint(f'toe_{"r" if inner > 0 else "l"}', place((0, -0.19, 0.02)))


def toes(side, place, turn, inner):
    ahead, across, up = turn @ V(0, -1, 0), turn @ V(inner, 0, 0), V(0, 0, 1)
    for k, (centre, (length, width, height)) in enumerate(frodo.TOES):
        middle = place(centre)
        verts = []
        for along, size in ((-FOOT_SCALE * length, 1.0), (FOOT_SCALE * length, frodo.TOE_TAPER)):
            for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                verts.append(middle + along * ahead + size * (a * FOOT_SCALE * width * across + b * height * up))
        faces = [(4, 5, 6, 7), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
        part(f'toe-{side}-{k}', verts, faces, M['skin'], inside=middle)


R_HIP, L_HIP = V(-0.072, 0.01, 0.28), V(0.072, 0.0, 0.28)
R_KNEE, L_KNEE = V(-0.108, 0.03, 0.185), V(0.1, -0.085, 0.19)
ANKLE_Z = 0.06
SHIN_TOP = 0.02
THIGH = [0.07, 0.06, 0.057]
CUFF = [(-0.004, 0.061), (0.034, 0.058)]
SHIN = [(0.3, 0.045), (1, 0.032)]


def leg(side, hip, knee, ankle):
    s = side[0]
    ankle = V(ankle.x, ankle.y, ANKLE_Z)
    shin = (ankle - knee).normalized()
    length = (ankle - knee).length
    with bone(f'thigh_{s}'):
        bent_tube(f'thigh-{side}', [hip, knee, knee + 0.015 * shin], THIGH, M['breeches'], phase=30)
        tube(f'knee-cuff-{side}', knee, ankle, [(t / length, r) for t, r in CUFF], M['breeches'], phase=30)
        out = V(1 if hip.x > 0 else -1, 0, 0)
        out = (out - out.dot(shin) * shin).normalized()
        at = knee + 0.015 * shin + 0.06 * out
        cone(f'knee-button-{side}', at - 0.002 * out, at + 0.007 * out, 0.008, M['trim'], n=4, back=None)
    with bone(f'shin_{s}'):
        tube(f'shin-{side}', knee, ankle, [(-SHIN_TOP / length, 0.043)] + SHIN, M['skin'])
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
    (0.205, 0.12, 0.1, 0.014),
    (0.25, 0.132, 0.11, 0.008),
    (0.29, 0.138, 0.118, 0.004),
    (0.33, 0.146, 0.128, -0.006),
]
SEAT_BANDS = [0, 0, 1]
CHEST = [
    (0.3, 0.128, 0.11, 0.0),
    (0.4, 0.153, 0.14, -0.022),
    (0.45, 0.148, 0.128, -0.016),
    (0.495, 0.136, 0.11, -0.008),
    (0.53, 0.112, 0.088, 0.0),
    (0.566, 0.06, 0.055, -0.006),
]
OPEN = [set(), set(), set(), {0, 9}, set(range(10))]
PELVIS, WAIST = V(0, 0.008, 0.27), V(0, -0.002, 0.31)
BUTTONS = [0.33, 0.366, 0.402, 0.438]


def seat():
    rings = [round_ring(*level) for level in SEAT]
    verts, faces, bands = loft(rings)
    part('seat', verts, faces, [M['breeches'], M['leather']], [SEAT_BANDS[b] for b in bands],
         inside=lambda c: V(0, 0, c.z))
    front = rings[2][0].lerp(rings[3][0], 0.5)
    axes = [V(1, 0, 0), V(0, 0, 1), V(0, 1, 0)]
    box('buckle', front + V(0, -0.006, 0), axes, (0.025, 0.022, 0.006), M['trim'], 0.85)


def chest_inside(c):
    return V(0, -0.01, min(c.z, 0.545))


def waistcoat(rings):
    verts, faces, bands = loft(rings)
    mats = [1 if k % len(rings[0]) in OPEN[b] else 0 for k, b in enumerate(bands)]
    tree = surface(verts, faces)
    part('chest', verts, faces, [M['team'], M['shirt']], mats, inside=chest_inside)
    for k, z in enumerate(BUTTONS):
        at, normal = onto(tree, V(0, -0.5, z), V(0, 1, 0), 0.0)
        cone(f'button-{k}', at - 0.002 * normal, at + 0.006 * normal, 0.0095, M['trim'], n=4, back=None)


COLLAR_POINT = [(0.008, -0.068, 0.582), (0.05, -0.056, 0.578), (0.04, -0.09, 0.536), (0.01, -0.084, 0.552)]


def shirt_collar():
    for s in (-1, 1):
        verts = [V(s * x, y, z) for x, y, z in COLLAR_POINT]
        part(f'collar-{s}', verts, [(0, 1, 2, 3)], M['shirt'], outward=V(0, -1, 0.6))


JACKET_RINGS = [
    (0.325, 0.15, 0.132, -0.006, 64, 0.004, 118),
    (0.4, 0.163, 0.152, -0.022, 60, 0.006, 90),
    (0.455, 0.162, 0.14, -0.016, 52, 0.006, 56),
    (0.51, 0.148, 0.118, -0.006, 42, 0.004, 42),
    (0.552, 0.11, 0.09, 0.0, 34, 0.0, 34),
    (0.58, 0.07, 0.066, 0.002, 38, 0.0, 38),
]
JACKET_COLLAR = [(0.58, 0.072, 0.068, 0.004, 52), (0.616, 0.07, 0.066, 0.012, 58)]
N_COLLAR = 9
SKIRT = [
    (0.362, 0.152, 0.136, -0.008, 64, 0.003, 108),
    (0.3, 0.155, 0.14, 0.002, 66, 0.006, 112),
    (0.232, 0.158, 0.144, 0.013, 68, 0.008, 114),
]
N_JACKET = 13
VENT = 0.036
HALF_BELT = [56, 78, 102, 124]
HALF_BELT_Z = 0.338
POCKET = [(0.322, -30), (0.322, -4), (0.284, -4), (0.28, -30)]


def swept_ring(z, rx, ry, cy, gap, fold, swept):
    ring = []
    for i in range(N_JACKET):
        a = math.radians(gap - 90 + (360 - gap - swept) * i / (N_JACKET - 1))
        k = 1 + (fold / ry if i % 2 else 0)
        ring.append(V(k * rx * math.cos(a), cy + k * ry * math.sin(a), z))
    return ring


def behind(ring):
    return min(range(len(ring)), key=lambda i: math.atan2(-ring[i].x, ring[i].y) ** 2)


def middle_of(low, high):
    return lambda c: V(0, -0.01, min(max(c.z, low), high))


def on_shell(tree, z, degrees, lift):
    way = heading(degrees + 90)
    return onto(tree, V(0, -0.01, z) + 0.5 * way, -way, lift)


def jacket():
    rings = [swept_ring(*level) for level in JACKET_RINGS]
    verts, faces, _ = loft(rings, closed=False)
    inside = middle_of(0.36, 0.52)
    faces = triangles(verts, faces, inside)
    part('jacket', verts, faces, M['jacket'], inside=inside)
    tree = surface(verts, faces)
    rings = [jacket_ring(z, rx, ry, cy, gap, 0.0, N_COLLAR) for z, rx, ry, cy, gap in JACKET_COLLAR]
    verts, faces, _ = loft(rings, closed=False)
    part('jacket-collar', verts, faces, M['facing'], inside=V(0, 0.0, 0.59))
    edge = [swept_ring(*JACKET_RINGS[k])[0] + V(0.002, -0.004, 0) for k in (3, 5)]
    lapel = edge + [on_shell(tree, 0.53, -28, 0.005)[0], on_shell(tree, 0.47, -36, 0.005)[0]]
    for s in (-1, 1):
        side = lapel if s > 0 else [mirror(p) for p in lapel]
        part(f'jacket-lapel-{s}', side, [(0, 1, 2), (0, 2, 3)], M['facing'], outward=V(s * 0.3, -1, 0.3))


def jacket_skirt():
    rings = [swept_ring(*level) for level in SKIRT]
    rings[-1][behind(rings[-1])].z += VENT
    verts, faces, _ = loft(rings, closed=False)
    inside = middle_of(0.25, 0.34)
    faces = triangles(verts, faces, inside)
    part('jacket-skirt', verts, faces, M['jacket'], inside=inside)
    tree = surface(verts, faces)
    pocket = [on_shell(tree, z, a, 0.004)[0] for z, a in POCKET]
    part('pocket', pocket, [(0, 1, 2, 3)], M['facing'], outward=V(0.6, -1, 0.1))
    strip = []
    for a in HALF_BELT:
        strip += [on_shell(tree, HALF_BELT_Z + 0.013, a, 0.004)[0], on_shell(tree, HALF_BELT_Z - 0.013, a, 0.004)[0]]
    faces = [(2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2) for k in range(len(HALF_BELT) - 1)]
    part('half-belt', strip, faces, M['facing'], outward=V(0, 1, 0))
    for k, a in enumerate((HALF_BELT[0] + 7, HALF_BELT[-1] - 7)):
        at, normal = on_shell(tree, HALF_BELT_Z, a, 0.004)
        cone(f'belt-button-{k}', at - 0.002 * normal, at + 0.007 * normal, 0.008, M['trim'], n=4, back=None)


def torso(coat=None, cloak=None):
    with bone('hips'):
        seat()
        if coat is None:
            jacket_skirt()
    with bone('spine'):
        (coat or waistcoat)([round_ring(*level) for level in CHEST])
        if coat is None:
            jacket()
            shirt_collar()
        if cloak is not None:
            cloak()
    with bone('head'):
        tube('neck', V(0, 0.005, 0.54), V(0, -0.012, 0.625), [(0, 0.045), (1, 0.043)], M['skin'])
    joint('pelvis', PELVIS)
    joint('waist', WAIST)


HEAD = [
    (0.584, [(0, -0.092), (0.026, -0.088), (0.048, -0.07), (0.06, -0.032), (0.058, 0.01), (0.04, 0.04), (0, 0.048)]),
    (0.61, [(0, -0.115), (0.032, -0.111), (0.068, -0.09), (0.094, -0.043), (0.093, 0.022), (0.063, 0.062),
            (0, 0.072)]),
    (0.64, [(0, -0.125), (0.04, -0.121), (0.087, -0.099), (0.114, -0.043), (0.113, 0.036), (0.078, 0.086),
            (0, 0.097)]),
    (0.672, [(0, -0.126), (0.047, -0.127), (0.095, -0.105), (0.123, -0.04), (0.122, 0.044), (0.085, 0.098),
             (0, 0.108)]),
    (0.704, [(0, -0.125), (0.042, -0.117), (0.092, -0.102), (0.123, -0.038), (0.123, 0.048), (0.087, 0.102),
             (0, 0.113)]),
    (0.74, [(0, -0.128), (0.045, -0.126), (0.092, -0.104), (0.12, -0.038), (0.121, 0.05), (0.085, 0.102),
            (0, 0.113)]),
    (0.782, [(0, -0.116), (0.045, -0.112), (0.086, -0.09), (0.11, -0.033), (0.112, 0.047), (0.08, 0.094),
             (0, 0.105)]),
]
SKULL_TOP = V(0, 0.0, 0.826)
HAIRED = [{4, 5, 6, 7}, {4, 5, 6, 7}, {4, 5, 6, 7}, {4, 5, 6, 7}, {4, 5, 6, 7}, set(range(2, 10))]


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
        return V(0, -0.005, min(max(c.z, 0.625), 0.74))

    split, split_mats = [], []
    for face, mat in zip(faces, mats):
        pieces = triangles(verts, [face], middle)
        split += pieces
        split_mats += [mat] * len(pieces)
    part('head', verts, split, [M['skin'], M['hair']], split_mats, inside=middle)
    return surface(verts, split)


EYE = [(0.02, 0.713), (0.031, 0.724), (0.054, 0.727), (0.069, 0.715), (0.057, 0.703), (0.034, 0.702)]
IRIS = [(0.034, 0.722), (0.052, 0.724), (0.056, 0.713), (0.047, 0.704), (0.037, 0.706)]
BROW = [(0.014, 0.744), (0.044, 0.757), (0.08, 0.75), (0.078, 0.742), (0.045, 0.749), (0.018, 0.737)]
LIPS = [(-0.04, 0.656), (-0.016, 0.643), (0.0, 0.644), (0.016, 0.643), (0.04, 0.656), (0.0, 0.63)]
NOSE = [V(0, -0.135, 0.718), V(0, -0.149, 0.692), V(0, -0.163, 0.672), V(0, -0.142, 0.66), V(0.024, -0.131, 0.667),
        V(0.014, -0.134, 0.698)]


def face(tree):
    def at(x, z, lift):
        return front_of(tree, x, z, lift)

    top, bridge, tip, under, wing, cheek = NOSE
    verts = [top, bridge, tip, under, wing, cheek, mirror(wing), mirror(cheek)]
    faces = [(0, 5, 1), (5, 4, 1), (1, 4, 2), (4, 3, 2), (0, 1, 7), (7, 1, 6), (1, 2, 6), (6, 2, 3)]
    part('nose', verts, faces, M['skin'], inside=V(0, -0.11, 0.69))

    for s in (-1, 1):
        verts = [at(s * x, z, 0.003) for x, z in EYE]
        part(f'eye-{s}', verts, [(0, 1, 5), (1, 2, 4, 5), (2, 3, 4)], M['whites'], outward=V(0, -1, 0))
        verts = [at(s * x, z, 0.0045) for x, z in IRIS]
        part(f'iris-{s}', verts, [(0, 1, 2), (0, 2, 3), (0, 3, 4)], M['eyes'], outward=V(0, -1, 0))
        verts = [at(s * x, z, 0.004) for x, z in BROW]
        part(f'brow-{s}', verts, [(0, 1, 4, 5), (1, 2, 3, 4)], M['brows'], outward=V(0, -1, 0.2))

    verts = [at(x, z, 0.003) for x, z in LIPS]
    part('mouth', verts, [(0, 1, 5), (1, 2, 5), (2, 3, 5), (3, 4, 5)], M['mouth'], outward=V(0, -1, 0))


EAR = [(0.118, -0.016, 0.69), (0.134, -0.008, 0.666), (0.144, 0.032, 0.68), (0.155, 0.044, 0.716),
       (0.168, 0.046, 0.754), (0.144, 0.006, 0.726)]
EAR_HOLLOW = V(0.13, 0.018, 0.704)


def ears():
    for s in (-1, 1):
        rim = [V(s * x, y, z) for x, y, z in EAR]
        hollow = V(s * EAR_HOLLOW.x, EAR_HOLLOW.y, EAR_HOLLOW.z)
        n = len(rim)
        faces = [(i, (i + 1) % n, n) for i in range(n)]
        part(f'ear-{s}', rim + [hollow], faces, M['skin'], outward=V(s, -0.4, 0.2))


HAIR_CENTRE = V(0, -0.006, 0.714)
CLUMPS = [
    (0, 76, 0.112, (0.064, 0.06, 0.038)), (122, 70, 0.115, (0.062, 0.058, 0.038)),
    (238, 70, 0.115, (0.062, 0.058, 0.038)),
    (34, 46, 0.133, (0.058, 0.052, 0.036)), (92, 40, 0.137, (0.058, 0.05, 0.036)), (144, 34, 0.138, (0.062, 0.052, 0.036)),
    (214, 42, 0.136, (0.058, 0.05, 0.036)), (268, 40, 0.137, (0.058, 0.05, 0.036)), (326, 46, 0.133, (0.058, 0.052, 0.036)),
    (-30, 32, 0.128, (0.048, 0.032, 0.03)), (14, 31, 0.127, (0.05, 0.03, 0.03)), (-8, 42, 0.126, (0.042, 0.03, 0.03)),
    (58, 16, 0.133, (0.048, 0.042, 0.032)), (300, 14, 0.133, (0.048, 0.042, 0.032)),
    (116, 6, 0.13, (0.052, 0.05, 0.034)), (244, 6, 0.13, (0.052, 0.05, 0.034)), (188, 14, 0.13, (0.064, 0.056, 0.038)),
    (152, -12, 0.122, (0.054, 0.048, 0.032)), (210, -20, 0.12, (0.05, 0.046, 0.032)),
    (168, -34, 0.108, (0.05, 0.044, 0.03)), (198, -30, 0.11, (0.046, 0.04, 0.03)),
]
CLUMP_ROUGH = 0.08
CAPPED = 0.805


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


def hair(capped=False):
    for k, (phi, rise, reach, radii) in enumerate(CLUMPS):
        e = math.radians(rise)
        if capped and HAIR_CENTRE.z + reach * math.sin(e) > CAPPED:
            continue
        way = heading(phi) * math.cos(e) + V(0, 0, math.sin(e))
        clump(f'curl-{k}', HAIR_CENTRE + reach * way, radii, way, k)


def head(helm=None):
    tree = skull()
    face(tree)
    ears()
    hair(capped=helm is not None)
    if helm is not None:
        helm()


R_SHOULDER, R_ELBOW, R_WRIST = twisted(V(-0.125, 0.005, 0.5)), V(-0.245, 0.045, 0.6), V(-0.27, 0.05, 0.745)
L_SHOULDER, L_ELBOW = V(0.125, 0.005, 0.5), V(0.2, 0.012, 0.395)
L_WRIST, L_FIST = V(0.215, -0.05, 0.31), V(0.212, -0.09, 0.296)
L_GRIP = V(0.45, -0.45, 0.77)
R_GRIP = V(-0.15, 1.0, 0.0)
ELBOW = 0.02
SLEEVE = [(0.0, 0.054), (0.55, 0.052)]
FOREARM = [(0.5, 0.045), (0.56, 0.053), (0.82, 0.051), (0.9, 0.037)]
FOREARM_BANDS = [0, 1, 1, 2]
SLEEVES = ('jacket', 'jacket', 'facing', 'shirt')


def sleeve(side, shoulder, elbow, wrist, sleeves):
    s = side[0]
    upper, *lower = sleeves
    cloth = list(dict.fromkeys(lower))
    with bone(f'upper_arm_{s}'):
        past = 1 + ELBOW / (elbow - shoulder).length
        tube(f'sleeve-{side}', shoulder, elbow, SLEEVE + [(past, 0.047)], M[upper], phase=30)
    with bone(f'forearm_{s}'):
        before = -ELBOW / (wrist - elbow).length
        tube(f'forearm-{side}', elbow, wrist, [(before, 0.049)] + FOREARM, [M[name] for name in cloth],
             [cloth.index(lower[b]) for b in FOREARM_BANDS], phase=30)


def hand(side, fist, grip, forearm):
    along = Vector(grip).normalized()
    ahead = (forearm - forearm.dot(along) * along).normalized()
    palm = ahead.cross(along)
    if palm.x * fist.x > 0:
        palm = -palm
    rings = [[fist + h * along + k * (a * ahead + p * palm) for a, p in frodo.FIST] for h, k in frodo.FIST_RINGS]
    verts, faces, _ = loft(rings)
    n = len(frodo.FIST)
    last = (len(rings) - 1) * n
    faces += [tuple(range(n)), tuple(range(last, last + n))]
    part(f'fist-{side}', verts, faces, M['skin'], inside=fist)
    base = fist - 0.025 * ahead + 0.037 * palm + 0.022 * along
    end = fist + 0.028 * ahead + 0.045 * palm + 0.034 * along
    way = (end - base).normalized()
    box(f'thumb-{side}', base.lerp(end, 0.5), [way, along, palm], ((end - base).length / 2, 0.012, 0.011), M['skin'],
        0.75)


def left_arm(fist_bone='hand_l', sleeves=SLEEVES, raised=None):
    elbow, wrist, grip = raised or (L_ELBOW, L_WRIST, L_GRIP)
    ahead = (wrist - elbow).normalized() if raised else (L_FIST - L_WRIST).normalized()
    sleeve('left', L_SHOULDER, elbow, wrist, sleeves)
    with bone(fist_bone):
        hand('left', wrist + 0.03 * ahead, grip, ahead)
    for name, point in (('shoulder', L_SHOULDER), ('elbow', L_ELBOW), ('wrist', L_WRIST),
                        ('fist', L_WRIST + 0.068 * (L_FIST - L_WRIST).normalized())):
        joint(f'{name}_l', point)


def throwing_arm(sleeves=SLEEVES):
    sleeve('right', R_SHOULDER, R_ELBOW, R_WRIST, sleeves)
    ahead = (R_WRIST - R_ELBOW).normalized()
    back = V(0, 1, 0)
    up = (back - back.dot(ahead) * ahead).normalized()
    fist = R_WRIST + 0.03 * ahead
    with bone('hand_r'):
        hand('right', fist, R_GRIP, ahead)
    stone = fist + 0.06 * ahead + 0.016 * up
    with bone('stone'):
        lump('stone', stone, (0.062, 0.058, 0.054), M['stone'], seed=3, rough=0.12)
    joint('shoulder_r', R_SHOULDER)
    joint('elbow_r', R_ELBOW)
    joint('wrist_r', R_WRIST)
    joint('fist_r', fist + 0.038 * ahead)
    joint('stone_mid', stone)
    joint('stone_top', stone + 0.05 * ahead)


POUCH = V(-0.165, -0.05, 0.31)
POUCH_SIDES = 6
POUCH_PROFILE = [(0.0, 0.046), (-0.014, 0.034), (-0.034, 0.058), (-0.066, 0.068), (-0.094, 0.058), (-0.11, 0.032)]
POUCH_RING = [(-0.006, 0.047), (-0.026, 0.05)]
POUCH_SQUASH = 0.82
LOOP = V(-0.142, -0.046, 0.336)


def pouch():
    def rings_of(profile):
        return [ellipse(POUCH.x, POUCH.y, POUCH.z + dz, r, r * POUCH_SQUASH, POUCH_SIDES, 0) for dz, r in profile]

    rings = rings_of(POUCH_PROFILE)
    verts, faces, _ = loft(rings)
    last = (len(rings) - 1) * POUCH_SIDES
    faces.append(tuple(range(last, last + POUCH_SIDES)))
    part('pouch', verts, faces, M['leather'], inside=lambda c: V(POUCH.x, POUCH.y, max(c.z, POUCH.z - 0.1)))
    verts, faces, _ = loft(rings_of(POUCH_RING))
    part('pouch-ring', verts, faces, M['cord'], inside=lambda c: V(POUCH.x, POUCH.y, c.z))
    box('pouch-loop', LOOP, [V(0.25, 0, 1), V(1, 0, -0.25), V(0, 1, 0)], (0.03, 0.011, 0.006), M['leather'])
    lump('pebble-1', POUCH + V(-0.014, -0.008, 0.014), 0.035, M['stone'], seed=7, rough=0.15)
    lump('pebble-2', POUCH + V(0.026, 0.012, 0.008), 0.03, M['stone'], seed=11, rough=0.15)
    joint('pouch', POUCH + V(0, 0, -0.06))


NECK, CROWN = V(0, 0.0, 0.575), V(0, -0.006, 0.86)

RIG = Rig(
    bones={'stone': ('hand_r', 'stone_mid', 'stone_top')},
    clips={
        'move': ('run', {'heavy': 0.25, 'stride': 0.7, 'lift': 0.45, 'carry': 'steady'}),
        'attack': ('pelt', {}),
        'cast': ('skim', {}),
        'stun': ('dazed', {'low': 0.6}),
        'death': ('knees', {'dropped': True}),
    },
)


def build(blade=None, coat=None, sleeves=SLEEVES, cloak=None, helm=None, raised=None):
    reset()
    make_materials()
    legs()
    lower = set(bpy.context.scene.objects)
    torso(coat, cloak)
    left_arm('hand_l' if blade is None else 'forearm_l', sleeves, raised)
    twist([o for o in bpy.context.scene.objects if o not in lower])
    with bone('head'):
        head(helm)
    joint('neck', NECK)
    joint('crown', CROWN)
    throwing_arm(sleeves)
    with bone('hips'):
        pouch()
    if blade is not None:
        blade()
    lean([o for o in bpy.context.scene.objects if o not in lower], HIPS, LEAN)
    return RIG


def main():
    finish('pippin', rig=build())


if __name__ == '__main__':
    main()
