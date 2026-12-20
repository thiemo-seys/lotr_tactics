import importlib
import math
import os
import sys
from itertools import pairwise

from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from clips import fit, robed
from kit import (
    EYES,
    V,
    bone,
    box,
    cone,
    finish,
    loft,
    material,
    mirror,
    nearest_on_polyline,
    part,
    reset,
    segment,
    strand,
    team_material,
    trim_material,
    tube,
)
from rig import Rig, hold, joint

legolas = importlib.import_module('legolas')
ringwraith = importlib.import_module('ringwraith')
Shell, heading, around_head, line_at, head_ring = (
    legolas.Shell, legolas.heading, legolas.around_head, legolas.line_at, legolas.head_ring)
bend, limb, outward = legolas.bend, ringwraith.limb, ringwraith.outward
FOLD_VALLEY = ringwraith.FOLD_VALLEY

GOWN = 0xDDD8CC
HAIR = 0xC4923E
BROWS = 0x8E6A38
SKIN = 0xE8C8AC
LIGHT = 0xF7F5EC
LIPS = 0xA8705F
SLIPPERS = 0xA9A397
SOLE = 0x6E685E

M = {}
CAP = {}


def make_materials():
    M.update(
        team=team_material(),
        gown=material('gown', GOWN, roughness=0.9),
        hair=material('hair', HAIR, roughness=0.7),
        brows=material('brows', BROWS, roughness=0.8),
        skin=material('skin', SKIN, roughness=0.85),
        eyes=material('eyes', EYES, roughness=0.6),
        lips=material('lips', LIPS, roughness=0.8),
        light=material('light', LIGHT, roughness=0.5, emission=LIGHT, emission_strength=1.0),
        slippers=material('slippers', SLIPPERS, roughness=0.85),
        sole=material('sole', SOLE, roughness=0.95),
        trim=trim_material(),
    )


def interpolate(table, x):
    for (x0, y0), (x1, y1) in pairwise(table):
        if x0 <= x <= x1:
            return y0 + (y1 - y0) * (x - x0) / (x1 - x0)
    raise ValueError(f'{x} is outside the table')


def surface(verts, faces):
    return BVHTree.FromPolygons([tuple(v) for v in verts], [tuple(f) for f in faces])


def merged(*meshes):
    verts, faces = [], []
    for mesh_verts, mesh_faces in meshes:
        faces += [tuple(i + len(verts) for i in f) for f in mesh_faces]
        verts += list(mesh_verts)
    return verts, faces


def layered(*meshes):
    return surface(*merged(*meshes))


def onto(tree, start, way, lift=0.0):
    way = Vector(way).normalized()
    hit = tree.ray_cast(Vector(start), way)[0]
    if hit is None:
        raise ValueError(f'nothing under {tuple(start)}')
    return hit - lift * way


def front_of(tree, x, z, lift=0.0):
    return onto(tree, V(x, -0.6, z), V(0, 1, 0), lift)


def back_of(tree, x, z, lift=0.0):
    return onto(tree, V(x, 0.6, z), V(0, -1, 0), lift)


FEET = [(V(-0.08, -0.125, 0), -7), (V(0.08, -0.125, 0), 7)]
HIP_Z, KNEE_Z, ANKLE_Z = 0.8, 0.44, 0.065
SLIPPER = [
    (0.0, [(0.042, -0.008), (0.034, 0.056), (0.011, -0.144)]),
    (0.013, [(0.045, -0.006), (0.037, 0.059), (0.012, -0.146)]),
    (0.058, [(0.039, 0.004), (0.032, 0.05), (0.011, -0.084)]),
]
SLIPPER_BANDS = [1, 0]


def slippers():
    for at, yaw in FEET:
        s = 'r' if at.x < 0 else 'l'
        turn = Matrix.Rotation(math.radians(yaw), 3, 'Z')
        outlines = [(z, [side, heel, (-heel[0], heel[1]), (-side[0], side[1]), (-toe[0], toe[1]), toe])
                    for z, (side, heel, toe) in SLIPPER]
        rings = [[at + turn @ V(x, y, z) for x, y in ring] for z, ring in outlines]
        verts, faces, bands = loft(rings)
        face_mats = [SLIPPER_BANDS[b] for b in bands]
        with bone(f'foot_{s}'):
            part(f'slipper-{s}', verts, faces, [M['slippers'], M['sole']], face_mats, inside=at + V(0, 0, 0.025))
        ankle = at + turn @ V(0, 0.01, ANKLE_Z)
        hip = V(at.x, 0.0, HIP_Z)
        joint(f'hip_{s}', hip)
        joint(f'knee_{s}', hip.lerp(ankle, (HIP_Z - KNEE_Z) / (HIP_Z - ANKLE_Z)) + V(0, -0.03, 0))
        joint(f'ankle_{s}', ankle)
        joint(f'toe_{s}', at + turn @ V(0, -0.14, 0.02))


N_GOWN = 18
TRAIN_SWEEP = 20
FRONT_FOLD = 0.3
FRONT_SPAN = 60
HEM_LIFT = 0.014

HEM = (0.0, 0.282, 0.262, 0.02, 0.036, 0.15)
HEM_BAND = (0.04, 0.266, 0.247, 0.018, 0.034, 0.104)
LOW = (0.11, 0.255, 0.236, 0.016, 0.03, 0.05)
SHIN = (0.34, 0.198, 0.18, 0.008, 0.01, 0.0)
KNEES_INSIDE = (0.27, 0.207, 0.189, 0.01, 0.008, 0.0)
THIGH = (0.55, 0.168, 0.146, 0.004, 0.014, 0.0)
HIPS = (0.74, 0.138, 0.108, 0.0, 0.006, 0.0)
WAIST = (0.855, 0.106, 0.083, 0.0, 0.0, 0.0)
ROBE_TOP, ROBE_FOOT = V(0, 0.008, 0.34), V(0, 0.02, 0.0)


def gown_ring(z, rx, ry, cy, fold, train, hem=False):
    ring = []
    for i in range(N_GOWN):
        off = 360 * i / N_GOWN
        a = math.radians(-90 + off)
        depth = fold * (FRONT_FOLD + (1 - FRONT_FOLD) * min(1.0, min(off, 360 - off) / FRONT_SPAN))
        k = 1 + (depth / ry if i % 2 else -FOLD_VALLEY * depth / ry)
        back = train * max(0.0, math.sin(a + math.radians(TRAIN_SWEEP))) ** 2
        lift = HEM_LIFT if hem and i % 2 == 0 and back < 0.02 else 0.0
        ring.append(V(k * rx * math.cos(a), cy + k * ry * math.sin(a) + back, z + lift))
    return ring


def gown_rings(levels, hem=False):
    return [gown_ring(*level, hem=hem and k == 0) for k, level in enumerate(levels)]


def gown():
    centred = ringwraith.around(V(0, 0.01, 0))
    with bone('robe'):
        verts, faces, _ = loft(gown_rings([HEM, HEM_BAND, LOW, SHIN], hem=True))
        part('robe', verts, faces, M['gown'], inside=centred)
    joint('robe_top', ROBE_TOP)
    joint('robe_foot', ROBE_FOOT)
    with bone('hips'):
        verts, faces, _ = loft(gown_rings([KNEES_INSIDE, SHIN, THIGH, HIPS, WAIST]))
        part('skirt', verts, faces, M['gown'], inside=centred)
        girdle()
    verts, faces, _ = loft(gown_rings([HEM, LOW, SHIN, THIGH, HIPS, WAIST]))
    return surface(verts, faces)


GIRDLE = [(0.846, 0.113, 0.09), (0.896, 0.109, 0.086)]
GIRDLE_DIP = 0.02
N_GIRDLE = 16
KNOT = V(0.01, -0.097, 0.858)


def girdle():
    rings = []
    for z, rx, ry in GIRDLE:
        ring = []
        for i in range(N_GIRDLE):
            a = math.radians(-90 + 360 * i / N_GIRDLE)
            ring.append(V(rx * math.cos(a), ry * math.sin(a), z - GIRDLE_DIP * max(0.0, -math.sin(a)) ** 2))
        rings.append(ring)
    verts, faces, _ = loft(rings)
    part('girdle', verts, faces, M['team'], inside=lambda c: V(0, 0, c.z))
    axes = [V(0, -1, 0), V(1, 0, 0), V(0, 0, 1)]
    box('knot', KNOT, axes, (0.016, 0.03, 0.03), M['team'], 0.75)
    at = KNOT + V(0, -0.016, 0)
    cone('girdle-clasp', at, at + V(0, -0.015, 0), 0.026, M['trim'], n=8, phase=22.5, back=at + V(0, 0.01, 0))


GIRDLE_ENDS = [
    ('girdle-end-left', [(0.004, 0.044, 0.85), (0.016, 0.054, 0.66), (0.026, 0.062, 0.44)], (0.044, 0.33)),
    ('girdle-end-right', [(-0.028, 0.014, 0.85), (-0.032, 0.008, 0.68), (-0.036, 0.0, 0.52)], (-0.018, 0.44)),
]
GIRDLE_END_LIFT = 0.012


def girdle_ends(tree):
    with bone('hips'):
        for name, rows, (tx, tz) in GIRDLE_ENDS:
            verts = []
            for x0, x1, z in rows:
                verts += [front_of(tree, x, z, GIRDLE_END_LIFT) for x in (x0, x1)]
            faces = [(2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2) for k in range(len(rows) - 1)]
            verts.append(front_of(tree, tx, tz, GIRDLE_END_LIFT))
            n = len(verts)
            faces.append((n - 3, n - 2, n - 1))
            part(name, verts, faces, M['team'], outward=V(0, -1, 0))
            tip = verts[-1]
            cone(f'{name}-tag', tip + V(0, 0, 0.026), tip - V(0, 0.002, 0.03), 0.009, M['trim'], n=4,
                 back=tip + V(0, 0, 0.04))


N_BODICE = 12
BODICE = [
    (0.84, 0.098, 0.076, 0.0, 0.0),
    (0.95, 0.103, 0.077, 0.0, 0.0),
    (1.03, 0.124, 0.086, -0.004, 0.022),
    (1.105, 0.146, 0.084, 0.004, 0.0),
    (1.17, 0.049, 0.046, 0.008, 0.0),
]
NECKLINE = (0.034, 50)


def bodice():
    rings = []
    for k, (z, rx, ry, cy, bust) in enumerate(BODICE):
        ring = []
        for i in range(N_BODICE):
            off = 360 * i / N_BODICE
            ahead = min(off, 360 - off)
            a = math.radians(-90 + off)
            forward = bust * max(0.0, 1 - ahead / 50)
            dip = NECKLINE[0] * max(0.0, 1 - ahead / NECKLINE[1]) if k == 3 else 0.0
            ring.append(V(rx * math.cos(a), cy + ry * math.sin(a) - forward, z - dip))
        rings.append(ring)
    verts, faces, bands = loft(rings)
    face_mats = [1 if b == 3 and sum(verts[i].y for i in f) / 4 < -0.03 else 0 for f, b in zip(faces, bands)]
    with bone('spine'):
        part('bodice', verts, faces, [M['gown'], M['skin']], face_mats, inside=lambda c: V(0, 0, c.z))
    joint('pelvis', V(0, 0.0, 0.8))
    joint('waist', V(0, 0.0, 0.885))


N_MANTLE = 19
MANTLE = [
    (0.054, 0.052, 0.01, 22, [(0, 1.212), (90, 1.185), (180, 1.15)], 0.0),
    (0.19, 0.114, 0.006, 34, [(0, 1.122), (90, 1.108), (180, 1.1)], 0.004),
    (0.214, 0.142, 0.018, 46, [(0, 0.93), (90, 0.94), (180, 0.96)], 0.014),
    (0.228, 0.158, 0.026, 51, [(0, 0.74), (70, 0.765), (120, 0.81), (180, 0.84)], 0.022),
    (0.24, 0.175, 0.036, 56, [(0, 0.54), (70, 0.58), (120, 0.64), (180, 0.7)], 0.032),
]
MANTLE_HEM = (0.012, 0.004)
FACING = 0.32
FACING_LIFT = 0.003


def mantle_ring(rx, ry, cy, gap, heights, fold, hem=False):
    start, end = 270.0 + gap, 630.0 - gap
    points = []
    for i in range(N_MANTLE):
        a = start + (end - start) * i / (N_MANTLE - 1)
        z = interpolate(heights, abs(a - 450.0))
        ridge = i % 2
        k = 1 + (fold / ry if ridge else -FOLD_VALLEY * fold / ry)
        if hem:
            z += -MANTLE_HEM[0] if ridge else MANTLE_HEM[1]
        r = math.radians(a)
        points.append(V(k * rx * math.cos(r), cy + k * ry * math.sin(r), z))
    return points


def mantle_rings():
    return [mantle_ring(*level, hem=k == len(MANTLE) - 1) for k, level in enumerate(MANTLE)]


def mantle():
    rings = mantle_rings()
    verts, faces, _ = loft(rings, closed=False)
    centred = ringwraith.around(V(0, 0, 0))
    with bone('spine'):
        part('mantle', verts, faces, M['team'], inside=centred)
        for name, edge, inner in (('facing-left', 0, 1), ('facing-right', N_MANTLE - 1, N_MANTLE - 2)):
            rows = []
            for ring in rings:
                a, b = ring[edge], ring[edge].lerp(ring[inner], FACING)
                rows.append([p + FACING_LIFT * outward(p, centred) for p in (a, b)])
            fv, ff, _ = loft(rows, closed=False)
            part(name, fv, ff, M['gown'], inside=centred)
        brooches(rings)
    return verts, faces


BROOCH = (0.72, 0.024, 0.013)
CHAIN = [0.0, 0.25, 0.5, 0.75, 1.0]
CHAIN_SAG = 0.03


def brooches(rings):
    collar, shoulders = rings[0], rings[1]
    along, radius, rise = BROOCH
    pins = []
    for i in (0, N_MANTLE - 1):
        at = collar[i].lerp(shoulders[i], along) + V(0, -0.008, 0)
        out = V(0.3 * math.copysign(1.0, at.x), -1, 0.3).normalized()
        cone(f'brooch-{i}', at, at + rise * out, radius, M['trim'], n=8, phase=22.5, back=at - 0.006 * out)
        pins.append(at)
    left, right = pins
    points = [left.lerp(right, t) + V(0, -0.006 * math.sin(math.pi * t), -CHAIN_SAG * math.sin(math.pi * t))
              for t in CHAIN]
    verts = [p + V(0, 0, 0.005) for p in points] + [p - V(0, 0, 0.005) for p in points]
    n = len(points)
    faces = [(k, k + 1, n + k + 1, n + k) for k in range(n - 1)]
    part('chain', verts, faces, M['trim'], outward=V(0, -1, 0))


NECK = V(0, 0.008, 1.17)
CROWN = V(0, 0.004, 1.522)
HEAD_CENTRE = V(0, 0.004, 1.36)
HEAD = [
    (1.205, [(0, -0.094), (0.014, -0.088), (0.026, -0.064), (0.041, -0.03), (0.05, 0.02), (0.04, 0.052), (0, 0.062)]),
    (1.228, [(0, -0.112), (0.015, -0.107), (0.031, -0.09), (0.05, -0.046), (0.063, 0.028), (0.053, 0.07),
             (0, 0.084)]),
    (1.25, [(0, -0.115), (0.018, -0.11), (0.039, -0.092), (0.06, -0.043), (0.075, 0.036), (0.061, 0.084),
            (0, 0.098)]),
    (1.276, [(0, -0.123), (0.022, -0.114), (0.05, -0.093), (0.072, -0.04), (0.085, 0.044), (0.068, 0.094),
             (0, 0.109)]),
    (1.31, [(0, -0.127), (0.027, -0.115), (0.064, -0.092), (0.086, -0.036), (0.093, 0.05), (0.074, 0.101),
            (0, 0.117)]),
    (1.342, [(0, -0.129), (0.031, -0.119), (0.075, -0.095), (0.097, -0.032), (0.099, 0.054), (0.076, 0.105),
             (0, 0.121)]),
    (1.376, [(0, -0.128), (0.034, -0.117), (0.075, -0.094), (0.098, -0.028), (0.1, 0.056), (0.078, 0.108),
             (0, 0.124)]),
    (1.412, [(0, -0.129), (0.038, -0.123), (0.076, -0.099), (0.099, -0.026), (0.1, 0.058), (0.078, 0.11),
             (0, 0.125)]),
    (1.468, [(0, -0.116), (0.038, -0.109), (0.072, -0.086), (0.092, -0.022), (0.094, 0.054), (0.074, 0.102),
             (0, 0.118)]),
]
SKULL_TOP = V(0, 0.006, 1.51)
JAW = {0, 1, 2, 3, 8, 9, 10, 11}
FACE = {0, 1, 2, 9, 10, 11}
SKIN_COLUMNS = [JAW] * 3 + [FACE] * 5

EYE = [(0.021, 1.378), (0.036, 1.387), (0.059, 1.39), (0.078, 1.385), (0.06, 1.375), (0.037, 1.373)]
EYE_FACES = [(0, 1, 5), (1, 2, 4, 5), (2, 3, 4)]
BROW = [(0.02, 1.414, 0.006), (0.05, 1.421, 0.007), (0.084, 1.413, 0.005)]
BROW_LIFT = (0.008, 0.003)
UPPER_LIP = [(-0.021, 1.274), (-0.008, 1.28), (0.0, 1.278), (0.008, 1.28), (0.021, 1.274), (0.0, 1.272)]
UPPER_LIP_FACES = [(0, 1, 5), (1, 2, 5), (2, 3, 5), (3, 4, 5)]
LOWER_LIP = [(-0.018, 1.272), (0.0, 1.271), (0.018, 1.272), (0.01, 1.262), (-0.01, 1.262)]
LOWER_LIP_FACES = [(0, 1, 4), (1, 3, 4), (1, 2, 3)]
EAR = [V(0.096, 0.0, 1.328), V(0.11, 0.018, 1.318), V(0.122, 0.052, 1.37), V(0.152, 0.054, 1.448),
       V(0.114, 0.018, 1.41), V(0.097, -0.008, 1.385), V(0.105, 0.028, 1.36), V(0.094, 0.046, 1.362)]
EAR_FACES = [(0, 1, 6), (1, 2, 6), (2, 3, 6), (3, 4, 6), (4, 5, 6), (1, 2, 7), (2, 3, 7)]


def head(circlet=None):
    with bone('head'):
        shell = skull()
        nose()
        eyes(shell)
        brows(shell)
        lips(shell)
        ears()
        tube('neck', V(0, 0.012, 1.12), V(0, 0.0, 1.27), [(0, 0.044), (1, 0.04)], M['skin'])
        hair_cap(shell)
        cheek_locks(shell)
        if circlet is not None:
            circlet()
    joint('neck', NECK)
    joint('crown', CROWN)
    return shell


def skull():
    rings = [head_ring(z, half) for z, half in HEAD]
    n = len(rings[0])
    verts, faces, bands = loft(rings)
    face_mats = [0 if k % n in SKIN_COLUMNS[b] else 1 for k, b in enumerate(bands)]
    apex, last = len(verts), (len(rings) - 1) * n
    verts.append(SKULL_TOP)
    faces += [(last + i, last + (i + 1) % n, apex) for i in range(n)]
    face_mats += [1] * n
    part('skull', verts, faces, [M['skin'], M['hair']], face_mats, inside=HEAD_CENTRE - V(0, 0, 0.04))
    CAP.update(skull=(verts, faces))
    return Shell(verts, faces, HEAD_CENTRE)


def nose():
    top, bridge, tip, under = V(0, -0.131, 1.394), V(0, -0.139, 1.354), V(0, -0.148, 1.322), V(0, -0.134, 1.309)
    wing, cheek = V(0.016, -0.126, 1.313), V(0.012, -0.129, 1.36)
    verts = [top, bridge, tip, under, wing, cheek, mirror(wing), mirror(cheek)]
    faces = [(0, 5, 1), (5, 4, 1), (1, 4, 2), (4, 3, 2), (0, 1, 7), (7, 1, 6), (1, 2, 6), (6, 2, 3)]
    part('nose', verts, faces, M['skin'], inside=V(0, -0.1, 1.34))


def eyes(shell):
    for s in (-1, 1):
        corners = [shell.front(s * x, z) for x, z in EYE]
        part(f'eye-{s}', corners, EYE_FACES, M['eyes'], outward=V(0, -1, 0))


def brows(shell):
    for s in (-1, 1):
        top = [shell.front(s * x, z + h / 2, BROW_LIFT[0]) for x, z, h in BROW]
        low = [shell.front(s * x, z - h / 2, BROW_LIFT[1]) for x, z, h in BROW]
        part(f'brow-{s}', top + low[::-1], [(0, 1, 4, 5), (1, 2, 3, 4)], M['brows'], outward=V(0, -1, 0.3))


def lips(shell):
    part('upper-lip', [shell.front(x, z, 0.002) for x, z in UPPER_LIP], UPPER_LIP_FACES, M['lips'],
         outward=V(0, -1, 0))
    part('lower-lip', [shell.front(x, z, 0.003) for x, z in LOWER_LIP], LOWER_LIP_FACES, M['lips'],
         outward=V(0, -1, -0.2))


def ears():
    for s in (-1, 1):
        verts = [V(s * p.x, p.y, p.z) for p in EAR]
        part(f'ear-{s}', verts, EAR_FACES, M['skin'], inside=V(0, 0.01, 1.36))


HAIRLINE = [(0, 54), (16, 47), (34, 32), (54, 14), (70, -8), (86, -46), (120, -40), (154, -30), (180, -26)]
CAP_LEVELS = [(0.0, 0.008), (0.38, 0.014), (0.72, 0.016)]
CAP_RIDGE, CAP_TIPS = 0.004, 8
PARTING = 0.007


def hair_cap(shell):
    edge = around_head(HAIRLINE)
    rings = []
    for share, lift in CAP_LEVELS:
        ring = []
        for k, (phi, low) in enumerate(edge):
            el = low + share * (90 - low)
            if share == 0 and k % 2 and 60 < abs(phi) < 100:
                el -= CAP_TIPS
            ridge = CAP_RIDGE if share and k % 2 else 0.0
            parting = PARTING if share and k == 0 else 0.0
            ring.append(shell.out(phi, el, lift + ridge - parting))
        rings.append(ring)
    n = len(edge)
    verts, faces, _ = loft(rings)
    last = (len(rings) - 1) * n
    verts.append(shell.out(0, 90, CAP_LEVELS[-1][1]))
    faces += [(last + i, last + (i + 1) % n, len(verts) - 1) for i in range(n)]
    part('hair-cap', verts, faces, M['hair'], inside=HEAD_CENTRE)
    CAP.update(hair=(verts, faces))


CHEEK_LOCKS = [((40, 34), (70, -44), 0.017), ((54, 20), (82, -56), 0.019)]


def cheek_locks(shell):
    for s in (-1, 1):
        for k, ((phi0, el0), (phi1, el1), width) in enumerate(CHEEK_LOCKS):
            root = shell.out(s * phi0, el0, 0.016)
            tip = shell.out(s * phi1, el1, 0.02)
            out = heading(s * (phi0 + phi1) / 2, (el0 + el1) / 2)
            strand(f'cheek-lock-{s}-{k}', root, tip, width, out, M['hair'], bulge=0.008, ridge=0.007)


FALL_PHIS = [104 + 15.2 * k for k in range(11)]
FALL_NAPE = 0.4
FALL_TOP = 0.005
FALL_ROWS = [(1.1, 0.14, 0.016), (0.96, 0.128, 0.016), (0.84, 0.104, 0.014)]
FALL_RIDGE = 0.009
FALL_TIPS = [0.11, 0.05, 0.085, 0.035, 0.1, 0.06, 0.09, 0.03, 0.08, 0.055]
HAIR_CLASP_Z = 1.08


def hair_fall(shell, mantle_mesh):
    cloak = surface(*mantle_mesh)
    n = len(FALL_PHIS)
    top = [shell.out(phi, line_at(HAIRLINE, phi if phi <= 180 else 360 - phi), FALL_TOP) for phi in FALL_PHIS]
    rows = []
    for z, half, lift in FALL_ROWS:
        rows.append([back_of(cloak, half * (1 - 2 * k / (n - 1)), z, lift + (FALL_RIDGE if k % 2 else 0.0))
                     for k in range(n)])
    nape = [a.lerp(b, FALL_NAPE) + V(0, 0.012, 0) for a, b in zip(top, rows[0])]
    rows = [top, nape] + rows
    verts, faces, _ = loft(rows, closed=False)
    last = (len(rows) - 1) * n
    for k in range(n - 1):
        middle = verts[last + k].lerp(verts[last + k + 1], 0.5)
        verts.append(back_of(cloak, middle.x, middle.z - FALL_TIPS[k], 0.014))
        faces.append((last + k, last + k + 1, len(verts) - 1))
    sheet = layered((verts, faces), CAP['hair'], mantle_mesh)
    with bone('spine', follows=lambda p: 'head' if p.z > 1.3 else None):
        part('hair-fall', verts, faces, M['hair'], inside=lambda c: V(0, 0.0, c.z))
        back_locks(sheet)
        centre = back_of(sheet, 0, HAIR_CLASP_Z)
        down = back_of(sheet, 0, HAIR_CLASP_Z - 0.05) - centre
        out = down.cross(V(1, 0, 0)).normalized()
        if out.y < 0:
            out = -out
        up = V(1, 0, 0).cross(out)
        box('hair-clasp', centre + 0.008 * out, [out, V(1, 0, 0), up], (0.01, 0.05, 0.018), M['trim'], 0.8)
    return sheet


BACK_LOCKS = [
    ([(0.0, 1.36), (0.004, 1.22), (0.0, 1.11)], 0.03),
    ([(0.05, 1.36), (0.07, 1.12), (0.085, 0.9)], 0.026),
    ([(-0.05, 1.36), (-0.075, 1.1), (-0.09, 0.86)], 0.026),
    ([(0.09, 1.34), (0.122, 1.06), (0.118, 0.94)], 0.022),
    ([(-0.09, 1.34), (-0.124, 1.04), (-0.12, 0.92)], 0.022),
    ([(0.03, 1.02), (0.04, 0.9), (0.036, 0.8)], 0.024),
    ([(-0.03, 1.02), (-0.036, 0.9), (-0.044, 0.81)], 0.024),
]
LOCK_LIFT, LOCK_RIDGE = 0.008, 0.007


def lock(name, points, width, out):
    root, middle, tip = points
    side = out.cross(tip - root).normalized()
    verts = [root, middle - width * side, middle + LOCK_RIDGE * out, middle + width * side, tip]
    part(name, verts, [(0, 1, 2), (0, 2, 3), (1, 4, 2), (2, 4, 3)], M['hair'], outward=out)


def back_locks(sheet):
    for k, (points, width) in enumerate(BACK_LOCKS):
        placed = [back_of(sheet, x, z, LOCK_LIFT) for x, z in points]
        out = V(3 * points[1][0], 1, 0).normalized()
        lock(f'back-lock-{k}', placed, width, out)


FRONT_LOCK = [
    (1.3, [(0.086, -0.052), (0.108, -0.034), (0.12, -0.004)]),
    (1.2, [(0.088, -0.07), (0.114, -0.076), (0.138, -0.052)]),
    (1.1, [(0.1, -0.108), (0.126, -0.118), (0.152, -0.102)]),
    (0.99, [(0.094, -0.13), (0.118, -0.14), (0.14, -0.126)]),
]
FRONT_LOCK_TIPS = [(0.098, -0.134, 0.9), (0.13, -0.136, 0.93)]
FRONT_STRAND = (V(0.124, -0.03, 1.25), V(0.162, -0.09, 1.0), 0.014)


def front_lock():
    verts, faces = [], []
    for z, points in FRONT_LOCK:
        verts += [V(x, y, z) for x, y in points]
    rows = len(FRONT_LOCK)
    faces = [(3 * r + c, 3 * r + c + 1, 3 * r + c + 4, 3 * r + c + 3) for r in range(rows - 1) for c in range(2)]
    last = 3 * (rows - 1)
    for k, tip in enumerate(FRONT_LOCK_TIPS):
        verts.append(V(*tip))
        faces.append((last + k, last + k + 1, len(verts) - 1))
    with bone('spine', follows=lambda p: 'head' if p.z > 1.25 else None):
        part('front-lock', verts, faces, M['hair'], outward=V(0.3, -1, 0.2))
        root, tip, width = FRONT_STRAND
        strand('front-strand', root, tip, width, V(0.6, -0.8, 0.1), M['hair'], bulge=0.008, ridge=0.006)


R_SHOULDER, L_SHOULDER = V(-0.148, 0.004, 1.09), V(0.148, 0.004, 1.09)
UPPER_ARM, FOREARM = 0.25, 0.22
R_WRIST = V(-0.245, -0.19, 1.48)
L_WRIST = V(0.37, -0.15, 0.72)
SLEEVE = [(-0.1, 0.052), (0.5, 0.047), (1.06, 0.042)]
BELL = 8
BELL_FOLD = 0.12


def upper_sleeve(side, shoulder, elbow):
    tube(f'upper-arm-{side}', shoulder, elbow, SLEEVE, M['gown'])


def bell(name, rings, centres):
    folded = []
    for ring, c in zip(rings, centres):
        folded.append([c + (1 + BELL_FOLD * (1 if i % 2 else -FOLD_VALLEY)) * (p - c) for i, p in enumerate(ring)])
    verts, faces, _ = loft(folded)
    part(name, verts, faces, M['gown'], inside=nearest_on_polyline(centres))


def hanging_sleeve(elbow, ahead, down):
    starts = [elbow + 0.045 * ahead, elbow + 0.04 * down, elbow + 0.11 * down, elbow + 0.125 * down]
    stations = [0.05, 0.068, 0.088, 0.093]
    drops = [0.0, 0.05, 0.14, 0.15]
    rings = []
    for k, (c, r, drop) in enumerate(zip(starts, stations, drops)):
        ring = segment(c, c + down, [(0, r)], BELL, 22.5)[0]
        if k:
            ring = [p + V(0, 0, -drop * max(0.0, -(p - c).normalized().z) - 0.01 * k) for p in ring]
        rings.append(ring)
    bell('sleeve-right', rings, starts)


def open_sleeve(elbow, wrist, ahead):
    starts = [elbow - 0.01 * ahead, elbow.lerp(wrist, 0.5), wrist - 0.01 * ahead, wrist + 0.008 * ahead]
    stations = [0.048, 0.064, 0.088, 0.092]
    drops = [0.0, 0.05, 0.17, 0.18]
    rings = []
    for c, r, drop in zip(starts, stations, drops):
        ring = segment(c, c + ahead, [(0, r)], BELL, 22.5)[0]
        rings.append([p + V(0, 0, -drop * max(0.0, -(p - c).normalized().z)) for p in ring])
    bell('sleeve-left', rings, starts)


FIST = [(-0.037, -0.034), (0.014, -0.041), (0.034, -0.031), (0.042, -0.007), (0.039, 0.02), (0.024, 0.039),
        (-0.012, 0.042), (-0.037, 0.036)]
FIST_HALF = 0.036
FIST_ROUND = [(-1.0, 0.9), (0.0, 1.0), (1.0, 0.88)]


def fist(side, at, along, forearm, inward):
    along = Vector(along).normalized()
    ahead = (forearm - forearm.dot(along) * along).normalized()
    palm = ahead.cross(along)
    if palm.dot(inward) < 0:
        palm = -palm
    rings = [[at + h * FIST_HALF * along + k * (a * ahead + p * palm) for a, p in FIST] for h, k in FIST_ROUND]
    verts, faces, _ = loft(rings)
    n = len(FIST)
    faces += [tuple(range(n)), tuple(range(2 * n, 3 * n))]
    part(f'fist-{side}', verts, faces, M['skin'], inside=at)
    base = at - 0.022 * ahead + 0.036 * palm + 0.02 * along
    end = at + 0.024 * ahead + 0.042 * palm - 0.004 * along
    way = (end - base).normalized()
    box(f'thumb-{side}', base.lerp(end, 0.5), [way, along, palm], ((end - base).length / 2, 0.011, 0.01),
        M['skin'], 0.75)


ARMLET = [(0, 0.04), (0.5, 0.046), (1, 0.039)]


def raised_arm():
    shoulder, wrist = R_SHOULDER, R_WRIST
    elbow = bend(shoulder, wrist, UPPER_ARM, FOREARM, shoulder + V(-0.3, -0.05, -0.1))
    ahead = (wrist - elbow).normalized()
    down = (shoulder - elbow).normalized()
    with bone('upper_arm_r'):
        upper_sleeve('right', shoulder, elbow)
    with bone('forearm_r'):
        hanging_sleeve(elbow, ahead, down)
        tube('forearm-right', elbow, wrist, [(-0.05, 0.039), (0.55, 0.034), (1.0, 0.029)], M['skin'])
        tube('armlet', elbow.lerp(wrist, 0.24), elbow.lerp(wrist, 0.42), ARMLET, M['trim'], n=8, phase=22.5)
    grip = wrist + 0.035 * ahead
    with bone('hand_r'):
        fist('right', grip, V(0, 0, 1).cross(ahead), wrist - elbow, V(0, -1, 0))
        top = star_glass(grip + 0.075 * ahead)
    joint('shoulder_r', shoulder)
    joint('elbow_r', elbow)
    joint('wrist_r', wrist)
    joint('fist_r', wrist + 0.071 * ahead)
    hold('r', grip, top, top + V(0, -0.1, 0))


CRYSTAL = [(-0.046, 0.0), (-0.006, 0.033), (0.028, 0.026), (0.082, 0.0)]
RAYS = [(45 + 90 * k, 0.0, 0.135) for k in range(4)] + [(90 * k, 42.0, 0.085) for k in range(4)]
RAY_WIDTH = 0.017


def star_glass(centre):
    tall = V(0, 0, 1)
    (low, _), *middle, (high, _) = CRYSTAL
    rings = [segment(centre + h * tall, centre + (h + 1) * tall, [(0, r)], 6, 30)[0] for h, r in middle]
    verts, faces, _ = loft(rings)
    verts += [centre + low * tall, centre + high * tall]
    faces += [(i, (i + 1) % 6, len(verts) - 2) for i in range(6)]
    faces += [(6 + i, 6 + (i + 1) % 6, len(verts) - 1) for i in range(6)]
    part('phial', verts, faces, M['light'], inside=centre)
    verts, faces, _ = loft(segment(centre - 0.05 * tall, centre - 0.004 * tall, [(0, 0.018), (1, 0.037)], 6, 30))
    faces.append(tuple(range(6)))
    part('phial-cup', verts, faces, M['trim'], inside=centre - 0.03 * tall)
    for k, (azimuth, elevation, length) in enumerate(RAYS):
        way = heading(azimuth, elevation)
        cone(f'ray-{k}', centre + 0.018 * way, centre + length * way, RAY_WIDTH, M['light'], n=4, back=None)
    cone('ray-up', centre + 0.03 * tall, centre + 0.2 * tall, RAY_WIDTH, M['light'], n=4, back=None)
    return centre + 0.2 * tall


FINGERS = [(-0.024, 0.04), (-0.008, 0.045), (0.008, 0.043), (0.023, 0.036)]
FINGER_CURL = (0.006, 0.014)
PALM = [(-0.04, -0.024), (0.0, -0.03), (0.032, -0.03), (0.032, 0.03), (0.0, 0.032), (-0.04, 0.026)]
PALM_HALF = 0.011


def open_hand(wrist, ahead):
    fingers = (ahead + V(0.25, 0.0, -0.5)).normalized()
    palm = (V(0.35, -1, 0) - V(0.35, -1, 0).dot(fingers) * fingers).normalized()
    across = fingers.cross(palm)
    outer = across if across.x > 0 else -across
    hand = wrist + 0.03 * ahead + 0.05 * fingers
    rings = [[hand + f * fingers + a * outer + h * palm for f, a in PALM] for h in (-PALM_HALF, PALM_HALF)]
    verts, faces, _ = loft(rings)
    faces += [tuple(range(6)), tuple(range(6, 12))]
    part('hand-left', verts, faces, M['skin'], inside=hand)
    for k, (a, length) in enumerate(FINGERS):
        base = hand + 0.026 * fingers + a * outer
        knuckle = base + 0.5 * length * fingers + FINGER_CURL[0] * palm
        tip = base + length * fingers + FINGER_CURL[1] * palm
        limb(f'finger-left-{k}', [base, knuckle, tip], [0.0085, 0.0075, 0.0], M['skin'], n=3, phase=90)
    base = hand - 0.022 * fingers + 0.026 * outer
    bend_at = base + 0.028 * outer + 0.012 * fingers + 0.006 * palm
    tip = bend_at + 0.014 * outer + 0.022 * fingers + 0.008 * palm
    limb('thumb-left', [base, bend_at, tip], [0.01, 0.0085, 0.0], M['skin'], n=3, phase=90)
    return hand, fingers


def open_arm():
    shoulder, wrist = L_SHOULDER, L_WRIST
    elbow = bend(shoulder, wrist, UPPER_ARM, FOREARM, shoulder + V(0.3, -0.05, -0.15))
    ahead = (wrist - elbow).normalized()
    with bone('upper_arm_l'):
        upper_sleeve('left', shoulder, elbow)
    with bone('forearm_l'):
        open_sleeve(elbow, wrist, ahead)
        tube('wrist-left', wrist - 0.05 * ahead, wrist + 0.03 * ahead, [(0, 0.031), (1, 0.028)], M['skin'])
    with bone('hand_l'):
        hand, fingers = open_hand(wrist, ahead)
    joint('shoulder_l', shoulder)
    joint('elbow_l', elbow)
    joint('wrist_l', wrist)
    joint('fist_l', hand + 0.054 * fingers)


CLIPS = robed(fit({
    'move': ('run', {'heavy': 0.1, 'stride': 0.42, 'lift': 0.32, 'lean': 6.0}),
    'attack': ('bolt', {}),
    'cast': ('beacon', {}),
    'stun': ('dazed', {'low': 0.6}),
    'death': ('knees', {'dropped': True}),
}))


def build(circlet=None, left=None):
    reset()
    make_materials()
    slippers()
    skirt = gown()
    girdle_ends(skirt)
    bodice()
    cloak = mantle()
    shell = head(circlet)
    hair_fall(shell, cloak)
    front_lock()
    raised_arm()
    (left or open_arm)()
    return Rig(bones={'robe': ('root', 'robe_top', 'robe_foot')}, clips=CLIPS)


def main():
    finish('galadriel', rig=build())


if __name__ == '__main__':
    main()
