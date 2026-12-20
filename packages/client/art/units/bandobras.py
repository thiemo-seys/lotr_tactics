import importlib
import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from clips import Body, Keys, Steed, arc, fit, frames_for, seated, timed
from kit import (
    EYES,
    LEATHER,
    MOUNTED_BUDGET,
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
    path_rings,
    reset,
    team_material,
    trim_material,
    tube,
    wind,
)
from mounts import horse
from rig import Clip, Rig, hold, joint

frodo = importlib.import_module('frodo')
M = frodo.M

COAT = 0xC9A566
POINTS = 0xE9E0C8
BLAZE = 0xF0ECE2
SKIN = 0xE0AA86
HAIR = 0x6A4128
SHIRT = 0xE8E2D2
BREECHES = 0x5E5242
CUDGEL = 0x5A4130
KNOT = 0x4A3426
MOUTH = 0x7A4436
IRIS_COLOUR = 0x3A2C22
WHITES = 0xEDE7DC


def make_materials():
    M.update(
        team=team_material(),
        skin=material('skin', SKIN, roughness=0.85),
        hair=material('hair', HAIR, roughness=0.9),
        shirt=material('shirt', SHIRT, roughness=0.9),
        breeches=material('breeches', BREECHES, roughness=0.9),
        leather=material('leather', LEATHER, roughness=0.85),
        club=material('club', CUDGEL, roughness=0.9),
        knot=material('knot', KNOT, roughness=0.9),
        trim=trim_material(),
        eyes=material('eyes', EYES, roughness=0.6),
        iris=material('iris', IRIS_COLOUR, roughness=0.5),
        whites=material('whites', WHITES, roughness=0.6),
        mouth=material('mouth', MOUTH, roughness=0.8),
    )


HIPS, SEAT, GROW = V(0, 0, 0.27), V(0, 0.033, 0.66), 1.1
CARRY = Matrix.Translation(SEAT) @ Matrix.Scale(GROW, 4) @ Matrix.Translation(-HIPS)
LEAN = 4
LEANING = Matrix.Translation(SEAT) @ Matrix.Rotation(math.radians(LEAN), 4, 'X') @ Matrix.Translation(-SEAT)


def carried(p):
    return CARRY @ Vector(p)


def grown(objects, about, k=GROW):
    scale = Matrix.Translation(about) @ Matrix.Scale(k, 4) @ Matrix.Translation(-Vector(about))
    for obj in objects:
        obj.data.transform(scale)


def made_since(before):
    return [obj for obj in bpy.context.scene.objects if obj not in before]


SEAT_RINGS = [
    (0.215, 0.128, 0.105, 0.015),
    (0.285, 0.155, 0.13, 0.004),
    (0.325, 0.165, 0.145, -0.01),
]
SEAT_BANDS = [0, 1]
OPEN = [set(), set(), set(), {0, 9}, {0, 1, 8, 9}, set(range(10))]
PELVIS, WAIST = V(0, 0.005, 0.26), V(0, -0.003, 0.305)
BUTTONS = [0.312, 0.342, 0.372]
FACING = [(0.0, 0.446), (0.068, 0.446), (0.062, 0.494), (0.114, 0.494), (0.1, 0.539), (0.092, 0.539)]
FACING_FACES = [(0, 1, 2), (0, 2, 5), (2, 3, 4), (2, 4, 5)]


def seat():
    rings = [frodo.round_ring(*level) for level in SEAT_RINGS]
    verts, faces, bands = loft(rings)
    with bone('hips'):
        part('seat', verts, faces, [M['breeches'], M['leather']], [SEAT_BANDS[b] for b in bands],
             inside=lambda c: V(0, 0, c.z))
        front = rings[1][0].lerp(rings[2][0], 0.5)
        axes = [V(1, 0, 0), V(0, 0, 1), V(0, 1, 0)]
        box('buckle', front + V(0, -0.006, 0), axes, (0.028, 0.024, 0.006), M['trim'], 0.85)


def waistcoat():
    rings = [frodo.round_ring(*level) for level in frodo.CHEST]
    verts, faces, bands = loft(rings)
    mats = [1 if k % len(rings[0]) in OPEN[b] else 0 for k, b in enumerate(bands)]
    tree = frodo.surface(verts, faces)
    part('chest', verts, faces, [M['team'], M['shirt']], mats, inside=frodo.chest_inside)
    for s in (-1, 1):
        verts = [frodo.front_of(tree, s * x, z, 0.005) for x, z in FACING]
        part(f'facing-{s}', verts, FACING_FACES, M['team'], outward=V(0, -1, 0.3))
    for k, z in enumerate(BUTTONS):
        at, normal = frodo.onto(tree, V(0, -0.5, z), V(0, 1, 0), 0.0)
        cone(f'button-{k}', at - 0.002 * normal, at + 0.007 * normal, 0.011, M['trim'], n=4, back=None)
    frodo.shirt_collar()


def torso():
    seat()
    with bone('spine'):
        waistcoat()
    with bone('head'):
        tube('neck', V(0, 0.005, 0.55), V(0, -0.015, 0.64), [(0, 0.05), (1, 0.048)], M['skin'])
    joint('pelvis', PELVIS)
    joint('waist', WAIST)


HEAD = [
    (0.598, [(0, -0.1), (0.033, -0.097), (0.06, -0.077), (0.074, -0.035), (0.07, 0.012), (0.046, 0.044),
             (0, 0.052)]),
    (0.625, [(0, -0.122), (0.04, -0.118), (0.082, -0.097), (0.108, -0.045), (0.104, 0.026), (0.069, 0.068),
             (0, 0.078)]),
    (0.655, [(0, -0.131), (0.045, -0.129), (0.097, -0.107), (0.127, -0.045), (0.123, 0.04), (0.084, 0.092),
             (0, 0.103)]),
    (0.688, [(0, -0.132), (0.053, -0.136), (0.105, -0.113), (0.135, -0.042), (0.131, 0.048), (0.09, 0.104),
             (0, 0.115)]),
    (0.722, [(0, -0.132), (0.045, -0.121), (0.099, -0.109), (0.133, -0.04), (0.132, 0.052), (0.092, 0.108),
             (0, 0.12)]),
    (0.758, [(0, -0.136), (0.05, -0.135), (0.099, -0.111), (0.128, -0.04), (0.13, 0.054), (0.09, 0.108),
             (0, 0.12)]),
    (0.8, [(0, -0.122), (0.048, -0.118), (0.092, -0.096), (0.118, -0.035), (0.12, 0.05), (0.085, 0.1),
           (0, 0.112)]),
]
SKULL_TOP = V(0, 0.0, 0.845)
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
        return V(0, -0.005, min(max(c.z, 0.64), 0.76))

    split, split_mats = [], []
    for face, mat in zip(faces, mats):
        pieces = frodo.triangles(verts, [face], middle)
        split += pieces
        split_mats += [mat] * len(pieces)
    part('head', verts, split, [M['skin'], M['hair']], split_mats, inside=middle)
    return frodo.surface(verts, split)


NOSE = [V(0, -0.138, 0.74), V(0, -0.152, 0.712), V(0, -0.168, 0.69), V(0, -0.147, 0.673), V(0.03, -0.136, 0.681),
        V(0.016, -0.137, 0.718)]
EYE = [(0.022, 0.731), (0.033, 0.743), (0.055, 0.745), (0.07, 0.731), (0.058, 0.721), (0.035, 0.721)]
IRIS = [(0.035, 0.741), (0.053, 0.743), (0.057, 0.731), (0.048, 0.722), (0.037, 0.724)]
BROW = [(0.012, 0.758), (0.044, 0.772), (0.084, 0.766), (0.082, 0.752), (0.046, 0.758), (0.016, 0.746)]
LIPS = [(-0.036, 0.668), (-0.016, 0.66), (0.0, 0.661), (0.016, 0.66), (0.036, 0.668), (0.018, 0.65), (0.0, 0.648),
        (-0.018, 0.65)]


def face(tree):
    def at(x, z, lift):
        return frodo.front_of(tree, x, z, lift)

    top, bridge, tip, under, wing, cheek = NOSE
    verts = [top, bridge, tip, under, wing, cheek, mirror(wing), mirror(cheek)]
    faces = [(0, 5, 1), (5, 4, 1), (1, 4, 2), (4, 3, 2), (0, 1, 7), (7, 1, 6), (1, 2, 6), (6, 2, 3)]
    part('nose', verts, faces, M['skin'], inside=V(0, -0.11, 0.71))

    for s in (-1, 1):
        verts = [at(s * x, z, 0.003) for x, z in EYE]
        part(f'eye-{s}', verts, [(0, 1, 5), (1, 2, 4, 5), (2, 3, 4)], M['whites'], outward=V(0, -1, 0))
        verts = [at(s * x, z, 0.0045) for x, z in IRIS]
        part(f'iris-{s}', verts, [(0, 1, 2), (0, 2, 3), (0, 3, 4)], M['iris'], outward=V(0, -1, 0))
        verts = [at(s * x, z, 0.006 if k < 3 else 0.004) for k, (x, z) in enumerate(BROW)]
        part(f'brow-{s}', verts, [(0, 1, 4, 5), (1, 2, 3, 4)], M['hair'], outward=V(0, -1, 0.2))

    verts = [at(x, z, 0.003) for x, z in LIPS]
    part('mouth', verts, [(0, 1, 7), (1, 2, 6, 7), (2, 3, 5, 6), (3, 4, 5)], M['mouth'], outward=V(0, -1, 0))


HAIR_CENTRE = V(0, 0.0, 0.736)
CLUMPS = [
    (0, 76, 0.116, (0.066, 0.062, 0.04)), (120, 72, 0.118, (0.064, 0.06, 0.04)), (240, 72, 0.118, (0.064, 0.06, 0.04)),
    (40, 46, 0.136, (0.06, 0.054, 0.038)), (95, 42, 0.14, (0.058, 0.052, 0.038)), (150, 38, 0.14, (0.062, 0.052, 0.038)),
    (210, 38, 0.14, (0.062, 0.052, 0.038)), (265, 42, 0.14, (0.058, 0.052, 0.038)), (320, 46, 0.136, (0.06, 0.054, 0.038)),
    (-24, 28, 0.132, (0.056, 0.036, 0.034)), (24, 28, 0.132, (0.056, 0.036, 0.034)),
    (62, 16, 0.138, (0.052, 0.046, 0.034)), (298, 16, 0.138, (0.052, 0.046, 0.034)),
    (116, 6, 0.136, (0.058, 0.054, 0.038)), (244, 6, 0.136, (0.058, 0.054, 0.038)),
    (180, 6, 0.132, (0.064, 0.056, 0.04)),
    (154, -24, 0.12, (0.058, 0.05, 0.036)), (206, -24, 0.12, (0.058, 0.05, 0.036)),
]


def hair():
    for k, (phi, rise, reach, radii) in enumerate(CLUMPS):
        e = math.radians(rise)
        way = frodo.heading(phi) * math.cos(e) + V(0, 0, math.sin(e))
        frodo.clump(f'curl-{k}', HAIR_CENTRE + reach * way, radii, way, k)


def head():
    tree = skull()
    face(tree)
    frodo.ears()
    hair()


NECK, CROWN = V(0, 0.0, 0.58), V(0, -0.006, 0.878)
N_CAPE = 13
CAPE = [
    (0.567, 0.56, 0.15, 0.12, 0.0, 26, 0.0),
    (0.5, 0.51, 0.176, 0.152, 0.004, 20, 0.008),
    (0.4, 0.425, 0.196, 0.18, 0.01, 15, 0.016),
    (0.3, 0.33, 0.206, 0.196, 0.016, 11, 0.026),
]
CAPE_RAG = 0.014
CAPE_PIN = 0.012


def cape():
    rings = []
    for k, (middle, edge, rx, ry, cy, spread, fold) in enumerate(CAPE):
        ring = []
        for i in range(N_CAPE):
            a = math.radians(spread + (180 - 2 * spread) * i / (N_CAPE - 1))
            ridge = i % 2
            r = 1 + (fold / ry if ridge else -0.35 * fold / ry)
            z = edge + (middle - edge) * math.sin(a) ** 2
            if k == len(CAPE) - 1:
                z -= CAPE_RAG if ridge else -0.004
            ring.append(V(r * rx * math.cos(a), cy + r * ry * math.sin(a), z))
        rings.append(ring)
    verts, faces, _ = loft(rings, closed=False)
    with bone('cape'):
        part('cape', verts, faces, M['team'], inside=lambda c: V(0, 0.0, c.z))
        for corner in (rings[0][0], rings[0][-1]):
            out = V(corner.x, corner.y, 0).normalized()
            at = corner + V(0, -0.006, -0.012)
            cone(f'cape-pin-{corner.x:.2f}', at, at + CAPE_PIN * (out + V(0, -0.6, 0.4)).normalized(), 0.012,
                 M['trim'], n=3, back=None)
    joint('cape_top', V(0, 0.1, 0.55))
    joint('cape_hem', V(0, 0.2, 0.3))


KNEE, ANKLE = V(0.27, -0.09, 0.54), V(0.29, -0.04, 0.405)
THIGH = [(0.0, 0.074), (1.0, 0.06)]
KNEE_OVERLAP = 0.025
CUFF = [(-0.004, 0.066), (0.05, 0.061)]
SHIN = [(1.0, 0.037)]
SHIN_TOP = 0.02
FOOT_WAY = V(0.2, -1, -0.3)
FOOT_SIZE = 0.76
TOE_COUNT = 3


def legs():
    for s in (-1, 1):
        flip = V(s, 1, 1)
        side = 'l' if s > 0 else 'r'
        hip = carried(V(s * 0.078, 0.005, 0.27))
        knee, ankle = (Vector(p * flip) for p in (KNEE, ANKLE))
        down = (ankle - knee).normalized()
        length = (ankle - knee).length
        with bone(f'thigh_{side}'):
            tube(f'thigh-{s}', hip, knee + KNEE_OVERLAP * (knee - hip).normalized(), THIGH, M['breeches'], n=8,
                 phase=22.5)
            tube(f'knee-cuff-{s}', knee, ankle, [(t / length, r) for t, r in CUFF], M['breeches'], phase=30)
            out = V(s, 0, 0)
            out = (out - out.dot(down) * down).normalized()
            at = knee + 0.02 * down + 0.064 * out
            cone(f'knee-button-{s}', at - 0.002 * out, at + 0.008 * out, 0.01, M['trim'], n=4, back=None)
        with bone(f'shin_{side}'):
            tube(f'shin-{s}', knee, ankle, [(-SHIN_TOP / length, 0.05)] + SHIN, M['skin'])
        ahead = V(s * 0.2, -1, -0.25).normalized()
        heel = ankle + V(0, 0.01, -0.03)
        toe = heel + 0.1 * ahead
        with bone(f'foot_{side}'):
            foot(s, ankle)
        joint(f'hip_{side}', hip)
        joint(f'knee_{side}', knee)
        joint(f'ankle_{side}', ankle)
        joint(f'toe_{side}', toe)


def foot_frame(s):
    ahead = V(s * FOOT_WAY.x, FOOT_WAY.y, FOOT_WAY.z).normalized()
    up = (V(0, 0, 1) - V(0, 0, 1).dot(ahead) * ahead).normalized()
    across = V(1, 0, 0)
    across = (across - across.dot(ahead) * ahead - across.dot(up) * up).normalized()
    return ahead, across, up


def foot(s, ankle):
    ahead, across, up = foot_frame(s)
    inner = -s
    k = FOOT_SIZE * frodo.FOOT_SCALE

    def place(p):
        x, y, z = p
        return ankle + k * (inner * x * across - y * ahead + (z - frodo.ANKLE_Z) * up)

    rings = [[place(p) for p in ring] for ring in frodo.FOOT]
    verts, faces, _ = loft(rings)
    middle = [place((0, 0.03, 0.03)), place((0, -0.12, 0.012))]
    axis = nearest_on_polyline(middle)
    faces = frodo.triangles(verts, faces, axis)
    part(f'foot-{s}', verts, faces, M['skin'], inside=axis)
    for n, (centre, (length, width, height)) in enumerate(frodo.TOES[:TOE_COUNT]):
        mid = place(centre)
        corners = []
        for along, size in ((-k * length, 1.0), (k * length, frodo.TOE_TAPER)):
            for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                corners.append(mid + along * ahead + size * (a * k * width * inner * across + b * k * height * up))
        quads = [(4, 5, 6, 7), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
        part(f'toe-{s}-{n}', corners, quads, M['skin'], inside=mid)
    tree = frodo.surface(verts, faces)
    edge = [frodo.onto(tree, place((x, y, 0.3)), -up, 0.003)[0] for x, y in frodo.FOOT_HAIR]
    centre = frodo.onto(tree, place((*frodo.FOOT_HAIR_MIDDLE, 0.3)), -up, 0.01)[0]
    fan = [(i, i + 1, len(edge)) for i in range(len(edge) - 1)]
    part(f'foot-hair-{s}', edge + [centre], fan, M['hair'], outward=up)


SHOULDER_R, SHOULDER_L = carried(V(-0.138, 0.0, 0.495)), carried(V(0.138, 0.0, 0.495))
R_ELBOW, R_WRIST = V(-0.24, 0.06, 0.78), V(-0.25, -0.07, 0.77)
L_ELBOW, L_WRIST = V(0.24, -0.02, 0.8), V(0.15, -0.17, 0.79)
ELBOW = 0.02
BELLY_Y = -0.007
FIST_HALF, FIST_SHIFT = 0.04, 0.006
CLUB_UP = V(-0.12, -0.32, 0.94).normalized()
REIN_UP = V(0.2, -0.6, 0.8)
SLEEVE = [(-0.03, 0.062), (0.5, 0.068)]
FOREARM = [(0.8, 0.05), (1.0, 0.055)]


def arm(side, shoulder, elbow, wrist, up, clear=0.0):
    s = side[0]
    with bone(f'upper_arm_{s}'):
        past = 1 + ELBOW / (elbow - shoulder).length
        tube(f'sleeve-{side}', shoulder, elbow, SLEEVE + [(past, 0.056)], M['shirt'], phase=30)
    with bone(f'forearm_{s}'):
        before = -ELBOW / (wrist - elbow).length
        tube(f'cuff-{side}', elbow, wrist, [(before, 0.058)] + FOREARM, M['shirt'], phase=30)
    ahead = (wrist - elbow).normalized()
    fist = wrist + 0.032 * ahead
    with bone(f'hand_{s}'):
        before = set(bpy.context.scene.objects)
        frodo.hand(side, fist, up, ahead)
        away = V(fist.x, fist.y - BELLY_Y, 0).normalized()
        made = made_since(before)
        grown(made, fist - clear * FIST_HALF * away)
        for obj in made:
            obj.data.transform(Matrix.Translation(clear * FIST_SHIFT * away))
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', elbow)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', fist + 0.04 * ahead)
    return fist


CLUB = [
    (-0.08, 0.021),
    (0.0, 0.024),
    (0.22, 0.03),
    (0.34, 0.045),
    (0.4, 0.05),
    (0.43, 0.05),
    (0.5, 0.058),
    (0.56, 0.042),
]
CLUB_BANDS = [0, 0, 0, 0, 1, 0, 0]
CLUB_BEND = [(0.22, 0.004, 0.0), (0.34, -0.004, 0.003), (0.5, 0.005, -0.004)]
WRAP = [(-0.07, 0.027), (0.07, 0.029)]
KNOTS = [(0.48, 60, 0.03), (0.52, 200, 0.032), (0.29, 300, 0.022), (0.37, 130, 0.024)]


def club_radius(t):
    for (t0, r0), (t1, r1) in zip(CLUB, CLUB[1:]):
        if t0 <= t <= t1:
            return r0 + (r1 - r0) * (t - t0) / (t1 - t0)
    raise ValueError(t)


def club(fist):
    along = CLUB_UP
    u = along.cross(V(1, 0, 0)).normalized()
    w = along.cross(u)
    bend = {t: a * u + b * w for t, a, b in CLUB_BEND}
    points = [fist + t * along + bend.get(t, V(0, 0, 0)) for t, _ in CLUB]
    radii = [r for _, r in CLUB]
    rings = path_rings(points, radii, 6)
    verts, faces, bands = loft(rings)
    face_mats = [CLUB_BANDS[b] for b in bands]
    tip = fist + (CLUB[-1][0] + 0.03) * along
    butt = fist + (CLUB[0][0] - 0.012) * along
    verts += [tip, butt]
    last = (len(rings) - 1) * 6
    faces += [(last + i, last + (i + 1) % 6, len(verts) - 2) for i in range(6)]
    faces += [(i, (i + 1) % 6, len(verts) - 1) for i in range(6)]
    face_mats += [0] * 12
    with bone('hand_r'):
        faces = wind(verts, faces, inside=nearest_on_polyline([butt + 0.01 * along] + points + [tip - 0.01 * along]))
        part('club', verts, faces, [M['club'], M['trim']], face_mats)
        tube('club-wrap', fist + WRAP[0][0] * along, fist + WRAP[1][0] * along,
             [(0, WRAP[0][1]), (1, WRAP[1][1])], M['leather'], phase=30)
        for k, (t, a, size) in enumerate(KNOTS):
            r = club_radius(t)
            out = math.cos(math.radians(a)) * u + math.sin(math.radians(a)) * w
            base = fist + t * along + bend.get(t, V(0, 0, 0)) + 0.7 * r * out
            cone(f'knot-{k}', base, base + (size + 0.3 * r) * out, size, M['knot'], n=4, back=None)
    return tip


def reins(mount, fist):
    hand = LEANING @ fist
    for s, bit in zip((-1, 1), mount.bits):
        mid = mount.turned(V(s * 0.125, -0.52, 0.92))
        held = hand + V(-s * 0.012, 0.0, -0.01)
        path = [bit, mid, held]
        width = V(0, 0, 0.01)
        verts = [p + width for p in path] + [p - width for p in path]
        faces = [(0, 1, 4, 3), (1, 2, 5, 4)]

        def end(p, bit=bit, held=held):
            return 'mount_head' if (p - bit).length < 0.02 else 'hand_l' if (p - held).length < 0.02 else None

        with bone('mount_neck', follows=end):
            part(f'rein-{s}', verts, faces, M['leather'], outward=V(s, 0, 0))


def bullroarer(rig, seconds=0.8, height=4):
    b = Body(rig, 'r')
    m = Steed(rig)
    n = frames_for(seconds)
    k = Keys(lag={'head': 1, 'cape': 2, 'mount_head': 1, 'mount_tail': 2})
    k.key(0, **seated(b, m, legs=False))

    def swing(theta, at, elbow, yaw, tilt=0.0):
        aim, face = arc(theta, b.yaw(yaw), -b.yaw(tilt))
        return b.arm('r', b.near(*at), rig.aim('r', aim, face), elbow, world=1.0)

    rein = b.arm(b.off, b.wrist(b.off, 0.0, 0.04, 0.03))
    k.key(0, **swing(-75, (0.5, 0.25, 0.18), (0.8, 0.4, 0.2), -60), spine=V(-4, 0, b.yaw(30)), hips=V(-2, 0, b.yaw(10)),
          head=V(8, 0, b.yaw(-24)), cape=V(-4, 0, 0), mount_neck=V(-4, 0, 0), **rein)
    k.key(2, 'in', **swing(-135, (0.6, 0.1, -0.02), (0.8, 0.4, -0.1), -35, 20), spine=V(4, 0, b.yaw(16)),
          hips=V(0, 0, b.yaw(6)))
    k.key(height, 'in', **swing(-200, (0.62, -0.4, -0.12), (0.6, 0.4, -0.4), 18, 25), spine=V(14, 0, b.yaw(-2)),
          hips=V(3, 0, b.yaw(-2)), head=V(10, 0, b.yaw(6)), cape=V(10, 0, 0), mount_neck=V(-6, 0, 4),
          mount_head=V(-4, 0, 0), mount_tail=V(8, 0, 0))
    k.key(height + 2, 'out', **swing(-250, (0.4, -0.5, 0.1), (0.7, 0.4, -0.3), 8, 10), spine=V(6, 0, b.yaw(-14)),
          hips=V(1, 0, b.yaw(-6)))
    k.key(height + 5, 'out', **swing(-295, (0.18, -0.36, 0.45), (0.8, 0.3, -0.2), 0), spine=V(-4, 0, b.yaw(-22)),
          hips=V(-1, 0, b.yaw(-8)), head=V(-14, 0, b.yaw(-8)), cape=V(4, 0, 0))
    k.key(height + 12, 'smooth', **swing(-305, (0.16, -0.32, 0.5), (0.8, 0.3, -0.2), 0), spine=V(-5, 0, b.yaw(-18)),
          head=V(-16, 0, b.yaw(-6)))
    k.key(n, **seated(b, m, legs=False))
    k.key(n, hand_r_world=1.0)
    return timed(rig, 'cast', Clip(n, k, marks={'height': height}))


CLIPS = fit({
    'move': ('gallop', {}),
    'attack': ('cut', {'out': 1.4}),
    'cast': bullroarer,
    'stun': ('reel', {}),
    'death': ('fall', {}),
}, between=True)


def build(gear=None, raised=None):
    reset()
    make_materials()
    mount = horse(COAT, POINTS, blaze=BLAZE, tack='saddle-cloth', raised=raised, turn=20, rigged=raised is None,
                  scale=0.82)
    legs()
    fixed = set(bpy.context.scene.objects)
    torso()
    with bone('head'):
        head()
    joint('neck', NECK)
    joint('crown', CROWN)
    cape()
    for obj in set(bpy.context.scene.objects) - fixed:
        obj.data.transform(CARRY)
    left = arm('left', SHOULDER_L, L_ELBOW, L_WRIST, REIN_UP, clear=1.0)
    right = arm('right', SHOULDER_R, R_ELBOW, R_WRIST, CLUB_UP)
    top = club(right)
    hold('r', right, top, top + 0.1 * V(-1, 0, 0))
    if gear is not None:
        gear()
    for obj in set(bpy.context.scene.objects) - fixed:
        obj.data.transform(LEANING)
    reins(mount, left)
    if mount.rig is None:
        return None
    return Rig(kind='mounted', mount=mount.rig, bones={'cape': ('spine', 'cape_top', 'cape_hem')}, clips=CLIPS)


def main():
    finish('bandobras', budget=MOUNTED_BUDGET, rig=build())


if __name__ == '__main__':
    main()
