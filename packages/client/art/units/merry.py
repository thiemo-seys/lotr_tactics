import importlib
import math
import os
import sys

import bpy
from mathutils import Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from clips import made
from kit import (
    EYES,
    LEATHER,
    V,
    bent_tube,
    bone,
    box,
    cone,
    finish,
    lean,
    loft,
    lump,
    material,
    mirror,
    nearest_on_line,
    part,
    reset,
    team_material,
    trim_material,
    tube,
)
from rig import Rig, hold, joint

frodo = importlib.import_module('frodo')
M = frodo.M

SKIN = 0xE0AA85
HAIR = 0x8A6A44
BROWS = 0x6E4F30
SHIRT = 0xE8E2D2
JACKET = 0x4F6B3A
FACING = 0x3D5430
BREECHES = 0x6B5843
GOLD = 0xC49A45
BLADE = 0xCED3D6
MOUTH = 0x6A4434
WHITES = 0xEDE7DC


def make_materials():
    M.update(
        team=team_material(),
        skin=material('skin', SKIN, roughness=0.85),
        hair=material('hair', HAIR, roughness=0.9),
        brows=material('brows', BROWS, roughness=0.9),
        shirt=material('shirt', SHIRT, roughness=0.9),
        jacket=material('jacket', JACKET, roughness=0.9),
        facing=material('facing', FACING, roughness=0.9),
        breeches=material('breeches', BREECHES, roughness=0.9),
        leather=material('leather', LEATHER, roughness=0.85),
        steel=material('steel', BLADE, roughness=0.4, metallic=0.1),
        gold=material('gold', GOLD, roughness=0.5, metallic=0.1),
        trim=trim_material(),
        eyes=material('eyes', EYES, roughness=0.5),
        whites=material('whites', WHITES, roughness=0.6),
        mouth=material('mouth', MOUTH, roughness=0.8),
    )


LEAN = 20
HIPS = V(0, 0, 0.18)
DROP = 0.035
NOD = 15
NECK = V(0, -0.005, 0.55)
SWING = 10


def tipped(point, pivot, degrees):
    tip = Matrix.Rotation(math.radians(degrees), 4, 'X')
    return (Matrix.Translation(pivot) @ tip @ Matrix.Translation(-pivot)) @ point


def leaned(point):
    return tipped(point - V(0, 0, DROP), HIPS, LEAN)


def since(before):
    return [o for o in bpy.context.scene.objects if o not in before]


def cut(verts, faces, mats, inside):
    split, split_mats = [], []
    for face, mat in zip(faces, mats):
        pieces = frodo.triangles(verts, [face], inside)
        split += pieces
        split_mats += [mat] * len(pieces)
    return split, split_mats


L_ANKLE, L_YAW = V(0.175, -0.12, 0.0), 24
R_ANKLE, R_YAW = V(-0.19, 0.13, 0.0), -30
L_HIP, R_HIP = V(0.08, -0.005, 0.18), V(-0.08, 0.01, 0.18)
THIGH, SHIN = 0.13, 0.15
ANKLE_Z = 0.06


def knee(hip, ankle, out):
    d = ankle - hip
    length = d.length
    d = d.normalized()
    a = (THIGH**2 - SHIN**2 + length**2) / (2 * length)
    h = math.sqrt(max(THIGH**2 - a**2, 0.0))
    out = out - out.dot(d) * d
    return hip + a * d + h * out.normalized()


def legs():
    for side, hip, ankle, out in (('left', L_HIP, L_ANKLE, V(0.5, -1, 0)), ('right', R_HIP, R_ANKLE, V(-0.7, -1, 0))):
        frodo.leg(side, hip, knee(hip, V(ankle.x, ankle.y, ANKLE_Z), out), ankle)
    with bone('foot_l'):
        frodo.foot('left', L_ANKLE, L_YAW, -1)
    with bone('foot_r'):
        frodo.foot('right', R_ANKLE, R_YAW, 1)


SEAT = [
    (0.135, 0.13, 0.11, 0.02),
    (0.2, 0.162, 0.14, 0.006),
    (0.262, 0.158, 0.138, -0.006),
]
CHEST = [
    (0.255, 0.15, 0.128, -0.002),
    (0.31, 0.172, 0.155, -0.022),
    (0.36, 0.182, 0.168, -0.036),
    (0.405, 0.172, 0.152, -0.026),
    (0.445, 0.158, 0.128, -0.012),
    (0.478, 0.13, 0.1, 0.0),
    (0.505, 0.07, 0.062, -0.004),
]
OPEN = [set(), {0, 9}, {0, 9}, {0, 9}, {0, 9}, set(range(10))]
RECESS = 0.012
PELVIS, WAIST = V(0, 0.003, 0.205), V(0, -0.006, 0.27)


def chest_inside(c):
    return V(0, -0.01, min(max(c.z, 0.27), 0.48))


def torso(coat=None):
    with bone('hips'):
        rings = [frodo.round_ring(*level) for level in SEAT]
        verts, faces, _ = loft(rings)
        part('seat', verts, faces, M['breeches'], inside=lambda c: V(0, 0, c.z))
    (coat or jacket)([frodo.round_ring(*level) for level in CHEST])
    with bone('head'):
        tube('neck', V(0, 0.005, 0.47), V(0, -0.015, 0.58), [(0, 0.048), (1, 0.046)], M['skin'])
    joint('pelvis', PELVIS)
    joint('waist', WAIST)
    joint('neck', NECK)


LAPEL = [(0.058, 0.372), (0.06, 0.45), (0.114, 0.452), (0.082, 0.404)]
BUTTONS = [0.3, 0.335, 0.37]
BUTTON_X = -0.084


def jacket(rings):
    for ring in rings[1:5]:
        ring[0] = ring[0] + V(0, RECESS, 0)
    verts, faces, bands = loft(rings)
    mats = [1 if k % len(rings[0]) in OPEN[b] else 0 for k, b in enumerate(bands)]
    faces, mats = cut(verts, faces, mats, chest_inside)
    tree = frodo.surface(verts, faces)
    with bone('spine'):
        part('chest', verts, faces, [M['jacket'], M['shirt']], mats, inside=chest_inside)
        for s in (-1, 1):
            points = [frodo.front_of(tree, s * x, z, 0.004) for x, z in LAPEL]
            part(f'lapel-{s}', points, [(0, 1, 2), (0, 2, 3)], M['facing'], outward=V(s * 0.3, -1, 0.3))
        for k, z in enumerate(BUTTONS):
            at, normal = frodo.onto(tree, V(BUTTON_X, -0.5, z), V(0, 1, 0))
            cone(f'button-{k}', at - 0.002 * normal, at + 0.007 * normal, 0.01, M['trim'], n=4, back=None)
    with bone('hips'):
        pockets(skirt(M['jacket']))
        belt()


SKIRT = [
    (0.272, 0.17, 0.15, -0.01, 10, 0.0),
    (0.222, 0.176, 0.156, 0.0, 14, 0.006),
    (0.172, 0.178, 0.158, 0.01, 20, 0.012),
]
HEM_RISE = 0.03
HEM_JAG = 0.008
POCKET = [(0.246, -64), (0.246, -38), (0.222, -36), (0.22, -62)]


def around(tree, z, degrees, lift):
    way = frodo.heading(degrees + 90)
    return frodo.onto(tree, V(0, 0.0, z) + 0.5 * way, -way, lift)


def skirt(cloth):
    rings = [frodo.jacket_ring(*level) for level in SKIRT]
    _, _, ry, cy, _, _ = SKIRT[-1]
    for i, p in enumerate(rings[-1]):
        p.z += HEM_RISE * max(0.0, (cy - p.y) / ry) - (HEM_JAG if i % 2 else 0.0)
    verts, faces, _ = loft(rings, closed=False)

    def middle(c):
        return V(0, 0.0, min(max(c.z, 0.18), 0.26))

    faces = frodo.triangles(verts, faces, middle)
    part('skirt', verts, faces, cloth, inside=middle)
    return frodo.surface(verts, faces)


def pockets(tree):
    pocket = [around(tree, z, a, 0.004)[0] for z, a in POCKET]
    for s in (-1, 1):
        flap = pocket if s > 0 else [mirror(p) for p in pocket]
        part(f'pocket-{s}', flap, [(0, 1, 2), (0, 2, 3)], M['facing'], outward=V(s * 0.6, -1, 0.1))


BELT = [(0.25, 0.179, 0.157, -0.01), (0.29, 0.178, 0.157, -0.016)]


def belt():
    rings = [frodo.round_ring(*level) for level in BELT]
    verts, faces, _ = loft(rings)
    part('belt', verts, faces, M['leather'], inside=lambda c: V(0, 0, c.z))
    front = rings[0][0].lerp(rings[1][0], 0.5)
    axes = [V(1, 0, 0), V(0, 0, 1), V(0, 1, 0)]
    box('buckle', front + V(0, -0.006, 0), axes, (0.026, 0.021, 0.006), M['trim'], 0.85)


HEAD = [
    (0.556, [(0, -0.1), (0.033, -0.096), (0.06, -0.077), (0.074, -0.036), (0.07, 0.012), (0.046, 0.044),
             (0, 0.052)]),
    (0.583, [(0, -0.122), (0.04, -0.118), (0.083, -0.097), (0.11, -0.046), (0.106, 0.026), (0.07, 0.068),
             (0, 0.078)]),
    (0.613, [(0, -0.131), (0.046, -0.128), (0.099, -0.106), (0.129, -0.045), (0.125, 0.04), (0.085, 0.092),
             (0, 0.103)]),
    (0.646, [(0, -0.132), (0.052, -0.135), (0.104, -0.112), (0.135, -0.042), (0.132, 0.048), (0.091, 0.104),
             (0, 0.115)]),
    (0.68, [(0, -0.131), (0.046, -0.123), (0.099, -0.108), (0.133, -0.04), (0.132, 0.052), (0.092, 0.108),
            (0, 0.12)]),
    (0.716, [(0, -0.134), (0.048, -0.132), (0.098, -0.11), (0.128, -0.04), (0.13, 0.054), (0.09, 0.108),
             (0, 0.12)]),
    (0.758, [(0, -0.122), (0.048, -0.118), (0.092, -0.096), (0.118, -0.035), (0.12, 0.05), (0.085, 0.1),
             (0, 0.112)]),
]
SKULL_TOP = V(0, 0.0, 0.803)
HAIRED = [set(), {4, 5, 6, 7}, {4, 5, 6, 7}, {4, 5, 6, 7}, {4, 5, 6, 7}, set(range(2, 10))]


def skull():
    rings = [frodo.mirrored(z, half) for z, half in HEAD]
    n = len(rings[0])
    verts, faces, bands = loft(rings)
    mats = [1 if k % n in HAIRED[b] else 0 for k, b in enumerate(bands)]
    top, last = len(verts), (len(rings) - 1) * n
    verts.append(SKULL_TOP)
    faces += [(last + i, last + (i + 1) % n, top) for i in range(n)]
    mats += [1] * n

    def middle(c):
        return V(0, -0.005, min(max(c.z, 0.6), 0.72))

    faces, mats = cut(verts, faces, mats, middle)
    part('head', verts, faces, [M['skin'], M['hair']], mats, inside=middle)
    return frodo.surface(verts, faces)


NOSE = [V(0, -0.136, 0.696), V(0, -0.147, 0.672), V(0, -0.16, 0.652), V(0, -0.143, 0.637), V(0.027, -0.136, 0.643),
        V(0.015, -0.134, 0.676)]
EYE = [(0.02, 0.689), (0.032, 0.701), (0.055, 0.705), (0.071, 0.694), (0.059, 0.679), (0.034, 0.678)]
IRIS = [(0.034, 0.7), (0.053, 0.702), (0.057, 0.689), (0.048, 0.679), (0.036, 0.682)]
BROW = [(0.014, 0.711), (0.046, 0.727), (0.084, 0.733), (0.082, 0.724), (0.047, 0.718), (0.018, 0.703)]
LIPS = [(-0.027, 0.621), (-0.01, 0.615), (0.0, 0.616), (0.012, 0.618), (0.03, 0.629), (0.003, 0.607)]


def face(tree):
    def at(x, z, lift):
        return frodo.front_of(tree, x, z, lift)

    top, bridge, tip, under, wing, cheek = NOSE
    verts = [top, bridge, tip, under, wing, cheek, mirror(wing), mirror(cheek)]
    faces = [(0, 5, 1), (5, 4, 1), (1, 4, 2), (4, 3, 2), (0, 1, 7), (7, 1, 6), (1, 2, 6), (6, 2, 3)]
    part('nose', verts, faces, M['skin'], inside=V(0, -0.11, 0.668))
    for s in (-1, 1):
        verts = [at(s * x, z, 0.003) for x, z in EYE]
        part(f'eye-{s}', verts, [(0, 1, 5), (1, 2, 4, 5), (2, 3, 4)], M['whites'], outward=V(0, -1, 0))
        verts = [at(s * x, z, 0.0045) for x, z in IRIS]
        part(f'iris-{s}', verts, [(0, 1, 2), (0, 2, 3), (0, 3, 4)], M['eyes'], outward=V(0, -1, 0))
        verts = [at(s * x, z, 0.004) for x, z in BROW]
        part(f'brow-{s}', verts, [(0, 1, 4, 5), (1, 2, 3, 4)], M['brows'], outward=V(0, -1, 0.2))
    verts = [at(x, z, 0.003) for x, z in LIPS]
    part('mouth', verts, [(0, 1, 5), (1, 2, 5), (2, 3, 5), (3, 4, 5)], M['mouth'], outward=V(0, -1, 0))


EAR = [(0.13, -0.014, 0.666), (0.146, -0.006, 0.642), (0.157, 0.036, 0.656), (0.168, 0.048, 0.694),
       (0.182, 0.05, 0.733), (0.156, 0.008, 0.704)]
EAR_HOLLOW = V(0.142, 0.02, 0.68)


def ears():
    for s in (-1, 1):
        rim = [V(s * x, y, z) for x, y, z in EAR]
        hollow = V(s * EAR_HOLLOW.x, EAR_HOLLOW.y, EAR_HOLLOW.z)
        n = len(rim)
        faces = [(i, (i + 1) % n, n) for i in range(n)]
        part(f'ear-{s}', rim + [hollow], faces, M['skin'], outward=V(s, -0.4, 0.2))


HAIR_CENTRE = V(0, -0.004, 0.693)
CLUMPS = [
    (0, 76, 0.112, (0.066, 0.06, 0.044)), (120, 70, 0.116, (0.064, 0.058, 0.044)),
    (236, 70, 0.116, (0.064, 0.058, 0.044)),
    (36, 46, 0.136, (0.06, 0.054, 0.046)), (94, 40, 0.142, (0.058, 0.054, 0.046)),
    (146, 40, 0.14, (0.064, 0.058, 0.044)), (204, 36, 0.14, (0.064, 0.058, 0.044)),
    (262, 42, 0.142, (0.058, 0.054, 0.046)), (322, 46, 0.136, (0.06, 0.054, 0.046)),
    (-36, 22, 0.132, (0.052, 0.036, 0.036)), (-8, 28, 0.134, (0.05, 0.034, 0.034)),
    (22, 32, 0.132, (0.046, 0.032, 0.032)),
    (64, 12, 0.142, (0.05, 0.05, 0.04)), (296, 12, 0.142, (0.05, 0.05, 0.04)),
    (116, 10, 0.142, (0.058, 0.056, 0.042)), (232, 14, 0.142, (0.058, 0.056, 0.042)),
    (172, 16, 0.138, (0.064, 0.06, 0.042)),
    (140, -14, 0.13, (0.058, 0.054, 0.036)), (202, -12, 0.13, (0.06, 0.054, 0.036)),
    (172, -34, 0.116, (0.058, 0.048, 0.034)),
]


def hair():
    curls = []
    for k, (phi, rise, reach, radii) in enumerate(CLUMPS):
        e = math.radians(rise)
        way = frodo.heading(phi) * math.cos(e) + V(0, 0, math.sin(e))
        before = set(bpy.context.scene.objects)
        frodo.clump(f'curl-{k}', HAIR_CENTRE + reach * way, radii, way, k)
        curls += since(before)
    return curls


def head(helm=None):
    before = set(bpy.context.scene.objects)
    with bone('head'):
        tree = skull()
        face(tree)
        ears()
        curls = hair()
        if helm is not None:
            helm(curls)
    return since(before)


SCARF = [
    (0.448, 0.158, 0.13, -0.008, 0.0),
    (0.474, 0.154, 0.132, -0.01, 0.008),
    (0.497, 0.13, 0.114, -0.012, 0.0),
    (0.52, 0.114, 0.102, -0.014, 0.007),
    (0.548, 0.064, 0.06, -0.016, 0.0),
]
N_SCARF = 10
SCARF_TWIST = 15
KNOT = V(0.046, -0.15, 0.49)
HANGING = [V(0.048, -0.164, 0.468), V(0.056, -0.198, 0.42), V(0.064, -0.218, 0.37), V(0.068, -0.208, 0.318)]
HANGING_RADII = [(0.034, 0.012), (0.038, 0.012), (0.042, 0.011), (0.046, 0.01)]
OVER = [V(0.064, -0.152, 0.508), V(0.104, -0.096, 0.535), V(0.122, 0.0, 0.54), V(0.106, 0.1, 0.518),
        V(0.08, 0.142, 0.47)]
OVER_RADII = [(0.03, 0.012), (0.034, 0.012), (0.036, 0.012), (0.036, 0.012), (0.036, 0.012)]


def scarf_ring(k, z, rx, ry, cy, fold):
    ring = []
    for i in range(N_SCARF):
        a = math.radians(SCARF_TWIST * k + 360 * i / N_SCARF)
        r = 1 + (fold / ry if i % 2 else 0.0)
        ring.append(V(r * rx * math.cos(a), cy + r * ry * math.sin(a), z))
    return ring


def scarf():
    rings = [scarf_ring(k, *level) for k, level in enumerate(SCARF)]
    verts, faces, _ = loft(rings)

    def middle(c):
        return V(0, -0.01, c.z)

    faces = frodo.triangles(verts, faces, middle)
    part('scarf', verts, faces, M['team'], inside=middle)
    lump('scarf-knot', KNOT, (0.04, 0.03, 0.036), M['team'], seed=5, rough=0.08)
    bent_tube('scarf-end', HANGING, HANGING_RADII, M['team'], n=4, phase=45, side=V(1, 0, 0), end='cap')
    bent_tube('scarf-over', OVER, OVER_RADII, M['team'], n=4, phase=45, side=V(1, 0, 0), end='cap')


COLLAR = V(0, 0.155, 0.505)
CAPE_HEM = V(0, 0.2, 0.28)
TAIL = [V(0.07, 0.13, 0.472), V(0.058, 0.116, 0.42), V(0.05, 0.13, 0.36), V(0.046, 0.136, 0.31),
        V(0.044, 0.154, 0.262)]
TAIL_RADII = [(0.036, 0.012), (0.04, 0.012), (0.043, 0.011), (0.046, 0.011), (0.048, 0.01)]


def tail():
    before = set(bpy.context.scene.objects)
    hung = [tipped(p, COLLAR, SWING) for p in TAIL]
    bent_tube('scarf-tail', hung, TAIL_RADII, M['team'], n=4, phase=45, side=V(1, 0, 0), end='cap')
    return since(before)


SHOULDER = 0.135, 0.45
R_ELBOW, R_WRIST = V(-0.235, -0.08, 0.285), V(-0.24, -0.21, 0.23)
L_ELBOW, L_WRIST = V(0.225, -0.15, 0.3), V(0.175, -0.275, 0.38)
SLEEVES = ('jacket', 'jacket', 'facing', 'shirt')

BLADE_DIR = V(-0.66, -0.66, 0.36).normalized()
BLADE_LENGTH = 0.5
BLADE_ROLL = 65
BLADE_STATIONS = [(0.0, 0.019, 0.006, 0.0065), (0.3, 0.031, 0.008, 0.0075), (0.58, 0.044, 0.01, 0.008),
                  (0.8, 0.032, 0.007, 0.0065), (0.92, 0.017, 0.003, 0.005)]
INLAID = 2
GUARD = [(-0.062, 0.012, 0.006), (0.0, 0.0, 0.014), (0.062, 0.012, 0.006)]


def blade_frame():
    level = V(BLADE_DIR.y, -BLADE_DIR.x, 0).normalized()
    upright = level.cross(BLADE_DIR).normalized()
    if upright.z < 0:
        upright = -upright
    roll = math.radians(BLADE_ROLL)
    width = math.cos(roll) * upright + math.sin(roll) * level
    flat = BLADE_DIR.cross(width).normalized()
    if flat.z < 0:
        flat = -flat
    return width, flat


def blade(sleeves=SLEEVES):
    x, z = SHOULDER
    fist = frodo.arm('right', leaned(V(-x, 0.0, z)), R_ELBOW, R_WRIST, BLADE_DIR, sleeves)
    with bone('hand_r'):
        point, edge = barrow_blade(fist)
        hilt(fist)
    hold('r', fist, point, point + edge)


def barrow_blade(fist):
    width, flat = blade_frame()
    guard = fist + 0.055 * BLADE_DIR

    def section(t, w, f, d):
        c = guard + t * BLADE_LENGTH * BLADE_DIR
        return [c + w * width, c + f * width + d * flat, c - f * width + d * flat, c - w * width,
                c - f * width - d * flat, c + f * width - d * flat]

    rings = [section(*s) for s in BLADE_STATIONS]
    verts, faces, bands = loft(rings)
    mats = [1 if k % 6 in (1, 4) and b < INLAID else 0 for k, b in enumerate(bands)]
    tip = guard + BLADE_LENGTH * BLADE_DIR
    verts.append(tip)
    last = (len(rings) - 1) * 6
    faces += [(last + i, last + (i + 1) % 6, len(verts) - 1) for i in range(6)]
    mats += [0] * 6
    part('blade', verts, faces, [M['steel'], M['gold']], mats, inside=nearest_on_line(guard, tip))
    return tip, width


def hilt(fist):
    width, flat = blade_frame()
    guard = fist + 0.055 * BLADE_DIR
    points = [guard + a * width + b * BLADE_DIR for a, b, _ in GUARD]
    radii = [(r, 0.012) for _, _, r in GUARD]
    bent_tube('guard', points, radii, M['trim'], n=4, phase=45, side=flat, start='cap', end='cap')
    end = fist - 0.06 * BLADE_DIR
    tube('grip', end, guard, [(0, 0.0145), (1, 0.016)], M['leather'], n=6)
    cone('pommel', end + 0.004 * BLADE_DIR, end - 0.03 * BLADE_DIR, 0.024, M['trim'], n=6,
         back=end + 0.016 * BLADE_DIR)


def guard_arm(sleeves=SLEEVES):
    x, z = SHOULDER
    return frodo.arm('left', leaned(V(x, 0.0, z)), L_ELBOW, L_WRIST, V(0, 0, 1), sleeves)


CROWN = V(0, -0.01, 0.84)

RUN_RISE = 0.016


def run(rig):
    clip = made(rig, 'move', ('run', {'heavy': 0.25, 'stride': 0.7, 'lift': 0.45}))

    def raised(f):
        ch = clip.pose(f)
        ch['hips_at'] = ch['hips_at'] + V(0, 0, RUN_RISE)
        return ch

    return clip.with_pose(raised)


RIG = Rig(
    bones={'cape': ('spine', 'cape_top', 'cape_hem')},
    clips={
        'move': run,
        'attack': ('swing', {'draw_back': True, 'wide': 0.2, 'ahead': 0.35}),
        'cast': ('lunge', {'reach': 1.0, 'rise': 10, 'wide': 0.5}),
        'stun': ('dazed', {'droop': 0.1}),
        'death': ('knees', {'dropped': True}),
    },
)


def build(shield=None, coat=None, sleeves=SLEEVES, helm=None, cloak=None):
    reset()
    make_materials()
    legs()
    lower = set(bpy.context.scene.objects)
    torso(coat)
    nodded = head(helm)
    lean(nodded + [joint('crown', CROWN)], NECK, -NOD)
    with bone('spine'):
        scarf()
        if cloak is not None:
            cloak()
    with bone('cape'):
        hung = tail()
    joint('cape_top', COLLAR)
    hung.append(joint('cape_hem', CAPE_HEM))
    upper = [o for o in bpy.context.scene.objects if o not in lower]
    for o in upper:
        o.data.transform(Matrix.Translation(V(0, 0, -DROP)))
    lean(upper, HIPS, LEAN)
    lean(hung, leaned(COLLAR), -SWING)
    blade(sleeves)
    fist = guard_arm(sleeves)
    if shield is not None:
        shield(fist)
    return RIG


def main():
    finish('merry', rig=build())


if __name__ == '__main__':
    main()
