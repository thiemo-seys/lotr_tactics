import importlib
import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from clips import fit
from kit import (
    BOOTS,
    CLOTH,
    EYES,
    LEATHER,
    STEEL,
    V,
    bent_tube,
    bone,
    box,
    cone,
    ellipse,
    finish,
    lean,
    loft,
    lump,
    material,
    nearest_on_line,
    nearest_on_polyline,
    part,
    reset,
    segment,
    stoop,
    stooped,
    team_material,
    trim_material,
    tube,
    turn,
)
from rig import Rig, hold, joint

gorbag = importlib.import_module('gorbag')
cast, triangles, on_front = gorbag.cast, gorbag.triangles, gorbag.on_front

SKIN = 0x8A8670
WITHERED = 0x77735F
RAW = 0x8A4A40
MILKY = 0xCFC7A4
HAIR = 0x25201C
IRON = 0x2E2E31
BONE = 0xD5CAA8
POLE = 0x4F3B2A
CLAWS = 0x2E2924
STRAP = 0x33271E

M = {}


def make_materials():
    M.update(
        team=team_material(),
        trim=trim_material(),
        skin=material('skin', SKIN, roughness=0.85),
        withered=material('withered', WITHERED, roughness=0.9),
        raw=material('raw', RAW, roughness=0.7),
        milky=material('milky', MILKY, roughness=0.5),
        hair=material('hair', HAIR, roughness=0.95),
        iron=material('iron', IRON, roughness=0.45, metallic=0.12),
        steel=material('steel', STEEL, roughness=0.5, metallic=0.1),
        leather=material('leather', LEATHER, roughness=0.85),
        strap=material('strap', STRAP, roughness=0.85),
        boots=material('boots', BOOTS, roughness=0.9),
        cloth=material('cloth', CLOTH, roughness=0.9),
        bone=material('bone', BONE, roughness=0.7),
        claws=material('claws', CLAWS, roughness=0.6),
        wood=material('wood', POLE, roughness=0.85),
        eyes=material('eyes', EYES, roughness=0.6),
    )


def new_objects(before):
    return [o for o in bpy.context.scene.objects if o not in before]


def bend(root, end, upper, lower, pole):
    root, end, pole = Vector(root), Vector(end), Vector(pole)
    axis = end - root
    reach = min(axis.length, upper + lower - 1e-3)
    axis.normalize()
    along = (upper * upper - lower * lower + reach * reach) / (2 * reach)
    out = math.sqrt(max(upper * upper - along * along, 0.0))
    side = pole - root
    side = (side - side.dot(axis) * axis).normalized()
    return root + along * axis + out * side


def rivet(name, at, out, size=0.009):
    out = Vector(out).normalized()
    cone(name, at - 0.004 * out, at + size * out, size, M['trim'], n=3, phase=90, back=None)


PIVOT = V(0, 0.03, 0.5)
LEAN = 10
HUNCH = (0.62, 0.98, 0.15, 0.06)


def leaned(p):
    return PIVOT + Matrix.Rotation(math.radians(LEAN), 3, 'X') @ (Vector(p) - PIVOT)


def hunched(p):
    return stooped(leaned(p), *HUNCH)


R_HIP, R_KNEE, R_ANKLE, R_YAW = V(-0.11, 0.06, 0.5), V(-0.25, 0.03, 0.29), V(-0.215, 0.11, 0.1), -24
L_HIP, L_KNEE, L_ANKLE, L_YAW = V(0.11, 0.0, 0.5), V(0.25, -0.1, 0.3), V(0.2, -0.08, 0.1), 16

SOLE = [
    (0.0, [(0.097, -0.02), (0.082, 0.093), (0.064, -0.183)]),
    (0.028, [(0.097, -0.017), (0.082, 0.091), (0.064, -0.18)]),
]
BOOT_RINGS = [
    (0.024, [(0.09, -0.02), (0.076, 0.086), (0.058, -0.174)]),
    (0.07, [(0.093, -0.01), (0.081, 0.083), (0.052, -0.136)]),
    (0.16, [(0.08, 0.0), (0.072, 0.075), (0.06, -0.055)]),
]
THIGH = [(-0.1, 0.1), (1.1, 0.078)]
GREAVE = [(-0.1, 0.076), (1.3, 0.06)]
GREAVE_RIDGE = 0.016
GREAVE_STRAP = [(0.6, 0.081), (0.7, 0.08)]


def outline(side, heel, toe):
    return [side, heel, (-heel[0], heel[1]), (-side[0], side[1]), (-toe[0], toe[1]), toe]


def boot(side, ankle, yaw):
    spin = Matrix.Rotation(math.radians(yaw), 3, 'Z')
    at = V(ankle.x, ankle.y, 0)

    def rings(levels):
        return [[at + spin @ V(x, y, z) for x, y in outline(*ring)] for z, ring in levels]

    verts, faces, _ = loft(rings(SOLE))
    part(f'sole-{side}', verts, faces, M['strap'], inside=at + V(0, 0, 0.013))
    verts, faces, _ = loft(rings(BOOT_RINGS))
    part(f'boot-{side}', verts, faces, M['boots'], inside=at + V(0, 0, 0.07))


def leg_front(hip, knee, ankle):
    forward = knee - (hip + ankle) / 2
    return V(forward.x, forward.y - 0.1, 0).normalized()


def greave(side, knee, ankle, front):
    rings = segment(knee, ankle, GREAVE, 6, 0)
    for ring in rings:
        k = max(range(6), key=lambda i: (ring[i] - knee).dot(front))
        ring[k] = ring[k] + GREAVE_RIDGE * front
    verts, faces, _ = loft(rings)
    part(f'greave-{side}', verts, faces, M['iron'], inside=nearest_on_line(knee, ankle))
    tube(f'greave-strap-{side}', knee, ankle, GREAVE_STRAP, M['strap'], n=6, phase=30)


def knee_cop(side, knee, front):
    rim, dome = segment(knee, knee + front, [(0, 0.075), (0.05, 0.05)], 5, 90)
    tip = knee + 0.14 * front + V(0, 0, 0.02)
    verts = rim + dome + [tip]
    faces = [(i, (i + 1) % 5, 5 + (i + 1) % 5, 5 + i) for i in range(5)]
    faces += [(5 + i, 5 + (i + 1) % 5, 10) for i in range(5)]
    part(f'knee-{side}', verts, faces, M['iron'], inside=knee)


def legs():
    for side, hip, knee, ankle, yaw in (('right', R_HIP, R_KNEE, R_ANKLE, R_YAW),
                                        ('left', L_HIP, L_KNEE, L_ANKLE, L_YAW)):
        s = side[0]
        front = leg_front(hip, knee, ankle)
        with bone(f'thigh_{s}'):
            tube(f'thigh-{side}', hip, knee, THIGH, M['cloth'])
        with bone(f'shin_{s}'):
            greave(side, knee, ankle, front)
            knee_cop(side, knee, front)
        with bone(f'foot_{s}'):
            boot(side, ankle, yaw)
        joint(f'hip_{s}', hip)
        joint(f'knee_{s}', knee)
        joint(f'ankle_{s}', ankle)
        joint(f'toe_{s}', V(ankle.x, ankle.y, 0) + Matrix.Rotation(math.radians(yaw), 3, 'Z') @ V(0, -0.15, 0.03))


N_BODY, BODY_PHASE = 10, 18
INSIDE_BELT = (0.585, 0.198, 0.152, 0.02)
CUIRASS = [
    INSIDE_BELT + (0.0,),
    (0.62, 0.218, 0.168, 0.02, 0.004),
    (0.77, 0.278, 0.198, 0.02, 0.016),
    (0.92, 0.282, 0.182, 0.04, 0.014),
    (1.0, 0.13, 0.12, 0.01, 0.0),
]
BELT = [(0.55, 0.216, 0.17, 0.02), (0.625, 0.224, 0.176, 0.02)]
BUCKLE = (0.587, 0.012)
STUDS = (215, 325, 50, 130)

N_SKIRT = 13
SKIRT_GAP = 16
SKIRT = [
    [(0.6, 0.206, 0.16, 0.02, 0.0), (0.455, 0.234, 0.19, 0.02, 0.006)],
    [(0.485, 0.226, 0.182, 0.02, 0.004), (0.36, 0.258, 0.214, 0.022, 0.012)],
]
SKIRT_DIP = 0.035

LAMES = [(0.625, 0.685, 0.012), (0.675, 0.738, 0.014)]
LAME_ARC = (200, 340)
LAME_COLUMNS = 7


def body_ring(z, rx, ry, cy, hump):
    ring = ellipse(0, cy, z, rx, ry, N_BODY, BODY_PHASE)
    for i, share in ((1, 0.6), (2, 1.0), (3, 0.6)):
        ring[i].y += share * hump
    return ring


def body_at(z):
    for (z0, *low), (z1, *high) in zip(CUIRASS, CUIRASS[1:]):
        if z <= z1:
            t = (z - z0) / (z1 - z0)
            return [a + (b - a) * t for a, b in zip(low, high)]
    return CUIRASS[-1][1:]


def skirt_ring(z, rx, ry, cy, fold, hem=False):
    ring = []
    for i in range(N_SKIRT):
        a = math.radians(-90 + SKIRT_GAP + (360 - 2 * SKIRT_GAP) * i / (N_SKIRT - 1))
        k = 1 + (fold / ry if i % 2 else -0.3 * fold / ry)
        drop = SKIRT_DIP * (0.5 + 0.5 * ((i * 5) % 3) / 2) if hem and i % 2 else 0.0
        ring.append(V(k * rx * math.cos(a), cy + k * ry * math.sin(a), z - drop))
    return ring


def torso():
    def inside(c):
        return V(0, 0.02, min(max(c.z, 0.42), 0.95))

    with bone('hips'):
        for k, tier in enumerate(SKIRT):
            rings = [skirt_ring(*level, hem=j == len(tier) - 1) for j, level in enumerate(tier)]
            verts, faces, _ = loft(rings, closed=False)
            part(f'skirt-{k}', verts, faces, M['iron'], inside=lambda c: V(0, 0.02, c.z))
        verts, faces, _ = loft([ellipse(0, cy, z, rx, ry, N_BODY, BODY_PHASE) for z, rx, ry, cy in BELT])
        part('belt', verts, faces, M['leather'], inside=inside)
        belt_fittings()
    with bone('spine'):
        rings = [body_ring(*level) for level in CUIRASS]
        verts, faces, _ = loft(rings)
        face_mats = [0] * len(faces)
        faces.append(tuple(range(len(verts) - N_BODY, len(verts))))
        face_mats.append(1)
        part('cuirass', verts, faces, [M['iron'], M['skin']], face_mats, inside=inside)
        lames()
    z, rx, ry, cy = INSIDE_BELT
    joint('pelvis', PIVOT)
    joint('waist', V(0, cy, z))


def belt_point(a, z, lift):
    (z0, rx0, ry0, cy), (z1, rx1, ry1, _) = BELT
    t = (z - z0) / (z1 - z0)
    rx, ry = rx0 + (rx1 - rx0) * t + lift, ry0 + (ry1 - ry0) * t + lift
    a = math.radians(a)
    return V(rx * math.cos(a), cy + ry * math.sin(a), z), V(math.cos(a), math.sin(a), 0)


def belt_fittings():
    z, proud = BUCKLE
    centre, out = belt_point(270, z, proud)
    box('buckle', centre, [out, V(1, 0, 0), V(0, 0, 1)], (0.012, 0.042, 0.034), M['trim'], 0.75)
    for k, a in enumerate(STUDS):
        at, out = belt_point(a, z, 0.0)
        rivet(f'belt-stud-{k}', at, out, 0.011)


def lames():
    a0, a1 = LAME_ARC
    angles = [math.radians(a0 + (a1 - a0) * i / (LAME_COLUMNS - 1)) for i in range(LAME_COLUMNS)]

    def row(z, lift):
        rx, ry, cy, hump = body_at(z)
        return [V((rx + lift) * math.cos(a), cy + (ry + lift) * math.sin(a), z) for a in angles]

    for k, (low, high, lift) in enumerate(LAMES):
        rows = [row(high, lift - 0.008), row(low, lift)]
        verts, faces, _ = loft(rows, closed=False)
        part(f'lame-{k}', verts, faces, M['iron'], inside=lambda c: V(0, 0.02, c.z))
        for end in (1, LAME_COLUMNS - 2):
            at = rows[0][end].lerp(rows[1][end], 0.6)
            rivet(f'lame-{k}-rivet-{end}', at, V(at.x, at.y - 0.02, 0))


SHOULDERS = {s: V(s * 0.29, 0.035, 0.9) for s in (-1, 1)}
PAULDRON_TIP = 28
PAULDRON = [
    [(0.0, 0.0, 0.1), (0.118, 0.115, 0.072), (0.168, 0.163, 0.018)],
    [(0.16, 0.156, 0.03), (0.198, 0.193, -0.05)],
    [(0.197, 0.192, -0.048), (0.207, 0.202, -0.083)],
]
PAULDRON_RIVETS = [(0.172, 0.166, 0.006, 30), (0.172, 0.166, 0.006, -30), (0.2, 0.195, -0.04, 0)]


def pauldron_frame(s):
    tip = Matrix.Rotation(math.radians(s * PAULDRON_TIP), 3, 'Y')
    c = SHOULDERS[s]

    def at(x, y, z):
        return c + tip @ V(x, y, z)

    def ring(rx, ry, z, n=8):
        return [at(rx * math.cos(a), ry * math.sin(a), z) for a in (math.tau * i / n for i in range(n))]

    return at, ring


def pauldron(s):
    with bone('spine'):
        shell(s)


def shell(s):
    at, ring = pauldron_frame(s)
    (apex, cap, brim), (lame, foot), (rim, edge) = PAULDRON
    verts, faces, _ = loft([ring(*brim), ring(*cap)])
    verts.append(at(*apex))
    faces += [(8 + i, 8 + (i + 1) % 8, 16) for i in range(8)]
    part(f'pauldron-{s}', verts, faces, M['iron'], inside=at(0, 0, -0.08))
    verts, faces, _ = loft([ring(*foot), ring(*lame)], closed=True)
    part(f'pauldron-lame-{s}', verts, faces, M['iron'], inside=at(0, 0, -0.08))
    verts, faces, _ = loft([ring(*edge), ring(*rim)])
    part(f'pauldron-rim-{s}', verts, faces, M['trim'], inside=at(0, 0, -0.07))
    for k, (rx, ry, z, a) in enumerate(PAULDRON_RIVETS):
        a = math.radians(a)
        p = at(rx * math.cos(a), ry * math.sin(a), z)
        rivet(f'pauldron-rivet-{s}-{k}', p, p - at(0, 0, -0.04))
    cone(f'spike-up-{s}', at(0.03, 0, 0.07), at(0.11, 0.0, 0.27), 0.045, M['iron'], n=4, back=None)
    cone(f'spike-out-{s}', at(0.14, 0, 0.0), at(0.31, 0.0, 0.04), 0.04, M['iron'], n=4, back=None)


N_MANTLE = 14
MANTLE_FOLD = (0.0, 0.008, 0.02)
TONGUES = [0.06, 0.09, 0.14, 0.19, 0.17, 0.12, 0.08, 0.06, 0.07, 0.05, 0.08, 0.06, 0.08, 0.05]


def mantle_angles():
    return [math.tau * i / N_MANTLE for i in range(N_MANTLE)]


def collar_z(a):
    return 1.0025 + 0.0475 * math.sin(a)


def hem_z(a):
    s = math.sin(a)
    return 0.8 - 0.16 * max(s, 0.0) ** 1.5 + 0.03 * max(-s, 0.0)


def mantle_ring(rx, ry, cy, zs, fold):
    ring = []
    for i, (a, z) in enumerate(zip(mantle_angles(), zs)):
        k = 1 + (fold / ry if i % 2 else -0.3 * fold / ry)
        ring.append(V(k * rx * math.cos(a), cy + k * ry * math.sin(a), z))
    return ring


def mantle():
    angles = mantle_angles()
    collar = mantle_ring(0.152, 0.142, 0.01, [collar_z(a) for a in angles], MANTLE_FOLD[0])
    dome = mantle_ring(0.27, 0.205, 0.025, [collar_z(a) - 0.065 for a in angles], MANTLE_FOLD[0])
    middle = mantle_ring(0.29, 0.232, 0.022, [(collar_z(a) - 0.065 + hem_z(a)) / 2 for a in angles],
                         MANTLE_FOLD[1])
    hem = mantle_ring(0.303, 0.254, 0.02, [hem_z(a) for a in angles], MANTLE_FOLD[2])
    verts, faces, _ = loft([hem, middle, dome, collar])
    for i, drop in enumerate(TONGUES):
        a, b = hem[i], hem[(i + 1) % N_MANTLE]
        mid = a.lerp(b, 0.4 + 0.1 * (i % 3))
        out = V(mid.x, mid.y - 0.02, 0).normalized()
        verts.append(mid + 0.012 * out - V(0, 0, drop))
        faces.append((i, (i + 1) % N_MANTLE, len(verts) - 1))
    with bone('spine'):
        part('mantle', verts, faces, M['team'], inside=lambda c: V(0, 0.02, min(c.z, 0.9) - 0.12))


TABARD_Z = 0.565
TABARD_COLUMNS = (-0.135, -0.081, -0.027, 0.027, 0.081, 0.135)
TABARD_FOLD = (0.0, 0.008, 0.014)
TABARD_HEM = (0.21, 0.255, 0.19, 0.24, 0.185, 0.235)
TABARD_RAGS = (0.155, 0.2, 0.14, 0.175, 0.15)


def tabard():
    (z0, rx, ry, cy), _ = BELT
    top = []
    for x in TABARD_COLUMNS:
        y = cy - ry * math.sqrt(max(1 - (x / rx) ** 2, 0.0)) - 0.004
        top.append(leaned(V(x, y, TABARD_Z)))
    rows = [top]
    for row, (scale, drop, zs) in enumerate(((0.96, 0.035, [0.38] * 6), (0.9, 0.04, TABARD_HEM)), start=1):
        rows.append([V(scale * p.x, p.y - drop - (TABARD_FOLD[row] if k % 2 else 0.0), z)
                     for k, (p, z) in enumerate(zip(top, zs))])
    verts, faces, _ = loft(rows, closed=False)
    hem = rows[-1]
    first = len(verts) - len(hem)
    for i, z in enumerate(TABARD_RAGS):
        mid = hem[i].lerp(hem[i + 1], 0.5)
        verts.append(V(mid.x, mid.y - 0.006, z))
        faces.append((first + i, first + i + 1, len(verts) - 1))
    with bone('hips'):
        part('tabard', verts, faces, M['team'], outward=V(0, -1, 0))


HEAD = hunched(V(0, 0.01, 1.0)) + V(0, -0.1, -0.06)
HEAD_SCALE = 1.12
HEAD_PITCH = 14
TOP = (0.01, 0.03, 0.385)
SKULL_CENTRE = (0, -0.01, 0.17)

SKULL = [
    (-0.01, [(0, -0.176), (0.056, -0.172), (0.104, -0.146), (0.126, -0.088), (0.118, -0.02), (0.074, 0.035),
             (0, 0.05)]),
    (0.035, [(0, -0.212), (0.066, -0.205), (0.12, -0.168), (0.148, -0.095), (0.15, -0.02), (0.102, 0.062),
             (0, 0.082)]),
    (0.085, [(0, -0.19), (0.068, -0.186), (0.128, -0.156), (0.158, -0.084), (0.158, 0.0), (0.114, 0.09),
             (0, 0.114)]),
    (0.13, [(0, -0.168), (0.062, -0.17), (0.128, -0.142), (0.156, -0.068), (0.154, 0.014), (0.116, 0.106),
            (0, 0.132)]),
    (0.178, [(0, -0.156), (0.058, -0.155), (0.114, -0.124), (0.147, -0.054), (0.147, 0.022), (0.113, 0.114),
             (0, 0.14)]),
    (0.232, [(0, -0.11), (0.055, -0.108), (0.1, -0.087), (0.134, -0.034), (0.136, 0.032), (0.104, 0.116),
             (0, 0.141)]),
    (0.29, [(0, -0.074), (0.048, -0.071), (0.088, -0.055), (0.115, -0.014), (0.118, 0.046), (0.092, 0.108),
            (0, 0.128)]),
    (0.345, [(0, -0.034), (0.034, -0.032), (0.062, -0.021), (0.08, 0.01), (0.082, 0.05), (0.064, 0.086),
             (0, 0.096)]),
]
SKULL_TOP = (0.012, 0.03, 0.384)
SKULL_BASE = (0, -0.04, -0.022)
SWELL = {3: 1.05, 4: 1.12, 5: 1.16, 6: 1.12, 7: 1.06}
LUMPS = [(5, 2, (0.006, -0.008, 0.01)), (6, 1, (0.004, -0.006, 0.008)), (7, 9, (-0.006, 0.0, 0.008)),
         (4, 6, (0.0, 0.01, 0.0)), (2, 10, (-0.006, -0.004, 0.0)), (6, 7, (-0.004, 0.006, 0.006))]
HAIR_FACES = {1: {5, 6}, 2: {4, 5, 6, 7}, 3: {4, 5, 6, 7}, 4: {4, 5, 6, 7}, 5: {5, 6}}


def h(x, y, z):
    return HEAD + HEAD_SCALE * V(x, y, z)


def head(helm=None):
    with bone('head'):
        features(helm)
    joint('neck', h(0, 0.06, 0.05))
    joint('crown', h(*TOP))


def head_ring(z, half, swell):
    left = [h(x * swell, y, z) for x, y in half]
    right = [h(-x, y, z) for x, y in reversed(half[1:-1])]
    return left + right


def skull():
    rings = [head_ring(z, half, SWELL.get(k, 1.0)) for k, (z, half) in enumerate(SKULL)]
    for ring, point, offset in LUMPS:
        rings[ring][point] += HEAD_SCALE * V(*offset)
    n = len(rings[0])
    verts, faces, bands = loft(rings)
    face_mats = [1 if k % n in HAIR_FACES.get(b, ()) else 0 for k, b in enumerate(bands)]
    top, last = len(verts), (len(rings) - 1) * n
    verts += [h(*SKULL_TOP), h(*SKULL_BASE)]
    faces += [(last + i, last + (i + 1) % n, top) for i in range(n)]
    faces += [((i + 1) % n, i, top + 1) for i in range(n)]
    face_mats += [0] * (2 * n)
    obj = part('skull', verts, faces, [M['skin'], M['hair']], face_mats, inside=h(*SKULL_CENTRE))
    return triangles([obj])


def on_skull(tris, direction, lift=0.0):
    d = V(*direction).normalized()
    hit = cast(tris, h(*SKULL_CENTRE), d)
    if hit is None:
        raise ValueError(f'nothing of the skull along {direction}')
    return hit + lift * d, d


def on_face(tris, x, z, lift):
    p = h(x, 0, z)
    return on_front(tris, p.x, p.z, lift)


BROW = [
    (0.14, 0.24, 0.224, 0.2, 0.012),
    (0.112, 0.264, 0.242, 0.206, 0.04),
    (0.07, 0.258, 0.232, 0.198, 0.05),
    (0.025, 0.232, 0.212, 0.184, 0.044),
    (-0.012, 0.216, 0.196, 0.176, 0.04),
    (-0.05, 0.214, 0.192, 0.17, 0.05),
    (-0.096, 0.214, 0.19, 0.166, 0.052),
    (-0.122, 0.205, 0.182, 0.162, 0.03),
    (-0.138, 0.194, 0.176, 0.16, 0.008),
]


def brow(tris):
    sections = [[on_face(tris, x, top, -0.004), on_face(tris, x, front, depth), on_face(tris, x, under, -0.004)]
                for x, top, front, under, depth in BROW]
    verts, faces, _ = loft(sections, closed=False)
    last = len(verts) - 3
    faces += [(0, 1, 2), (last, last + 1, last + 2)]
    part('brow', verts, faces, M['skin'], inside=h(0, -0.09, 0.19))


NOSE = [(0, -0.158, 0.17), (0, -0.198, 0.136), (0, -0.228, 0.1), (0, -0.2, 0.078), (0.046, -0.19, 0.088),
        (0.033, -0.168, 0.14)]
NOSE_FACES = [(0, 5, 1), (5, 4, 1), (1, 4, 2), (4, 3, 2)]


def nose():
    middle = [h(*p) for p in NOSE[:4]]
    left = [h(*p) for p in NOSE[4:]]
    right = [h(-x, y, z) for x, y, z in NOSE[4:]]
    verts = middle + left + right

    def mirrored(face):
        return tuple(i if i < 4 else i + 2 for i in reversed(face))

    faces = NOSE_FACES + [mirrored(f) for f in NOSE_FACES]
    part('nose', verts, faces, M['skin'], inside=h(0, -0.15, 0.12))
    for s, wing in ((1, left[0]), (-1, right[0])):
        a, b, c = wing, middle[3], middle[2]
        centre = (a + b + c) / 3
        nostril = [centre.lerp(p, 0.55) - V(0, 0, 0.003) for p in (a, b, c)]
        part(f'nostril-{s}', nostril, [(0, 1, 2)], M['eyes'], outward=V(0, -0.4, -1))


RIGHT_EYE = [(-0.026, 0.152), (-0.064, 0.166), (-0.106, 0.158), (-0.068, 0.142)]
RIGHT_LID = [(-0.022, 0.138), (-0.07, 0.13), (-0.112, 0.144), (-0.068, 0.143)]
LEFT_LID = [(0.02, 0.15), (0.074, 0.158), (0.13, 0.14), (0.124, 0.084), (0.082, 0.066), (0.036, 0.086)]
LEFT_EYE = [(0.036, 0.13), (0.08, 0.134), (0.118, 0.118), (0.096, 0.09), (0.056, 0.096)]
PUPIL = [(0.084, 0.118), (0.104, 0.112), (0.092, 0.1)]


def fan(name, rim, rise, mat):
    centre = sum(rim, Vector()) / len(rim) - V(0, rise, 0)
    faces = [(i, (i + 1) % len(rim), len(rim)) for i in range(len(rim))]
    part(name, rim + [centre], faces, mat, outward=V(0, -1, 0))


def eyes(tris):
    fan('eye-right', [on_face(tris, x, z, 0.005) for x, z in RIGHT_EYE], 0.008, M['eyes'])
    corners = [on_face(tris, x, z, 0.003) for x, z in RIGHT_LID]
    part('eye-bag', corners, [(0, 1, 3), (1, 2, 3)], M['withered'], outward=V(0, -1, 0))
    fan('eye-lid', [on_face(tris, x, z, 0.004) for x, z in LEFT_LID], 0.012, M['raw'])
    lid = triangles([bpy.data.objects['eye-lid']]) + tris
    fan('eye-left', [on_face(lid, x, z, 0.004) for x, z in LEFT_EYE], 0.004, M['milky'])
    corners = [on_face(lid, x, z, 0.007) for x, z in PUPIL]
    part('pupil', corners, [(0, 1, 2)], M['eyes'], outward=V(0, -1, 0))


MOUTH = [(0.108, 0.062), (0.06, 0.076), (0.02, 0.07), (-0.022, 0.078), (-0.066, 0.072), (-0.112, 0.054),
         (-0.064, 0.036), (-0.008, 0.03), (0.056, 0.038)]
MOUTH_CENTRE = (0.0, 0.054)
LIP = 6
LOWER_TEETH = [(-0.072, 0.024), (-0.03, 0.018), (0.014, 0.026), (0.058, 0.018)]
UPPER_TEETH = [(-0.044, 0.018), (0.034, 0.02)]
TOOTH = 0.0105


def edge_z(edge, x):
    points = sorted(edge)
    for (x0, z0), (x1, z1) in zip(points, points[1:]):
        if x0 <= x <= x1:
            return z0 + (z1 - z0) * (x - x0) / (x1 - x0)
    return points[0][1] if x < points[0][0] else points[-1][1]


def mouth(tris):
    verts = [on_face(tris, x, z, 0.004) for x, z in [MOUTH_CENTRE] + MOUTH]
    n = len(MOUTH)
    part('mouth', verts, [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)], M['eyes'], outward=V(0, -1, 0))
    upper, lower = MOUTH[:LIP], MOUTH[LIP - 1:] + MOUTH[:1]
    teeth = []
    for row, sign, edge in ((LOWER_TEETH, 1, lower), (UPPER_TEETH, -1, upper)):
        for x, size in row:
            base = edge_z(edge, x)
            teeth += [(x - TOOTH, base - sign * 0.004), (x + TOOTH, base - sign * 0.004), (x, base + sign * size)]
    verts = [on_face(tris, x, z, 0.007) for x, z in teeth]
    part('teeth', verts, [(3 * k, 3 * k + 1, 3 * k + 2) for k in range(len(teeth) // 3)], M['bone'],
         outward=V(0, -1, 0))


TUSKS = {1: ((0.074, 0.02), (0.012, -0.022, 0.052), (0.026, -0.012, 0.096), 0.021),
         -1: ((-0.076, 0.02), (-0.014, -0.026, 0.066), (-0.034, -0.016, 0.134), 0.022)}


def tusks(tris):
    for s, ((x, z), middle, tip, radius) in TUSKS.items():
        base = on_face(tris, x, z, -0.01)
        points = [base, base + HEAD_SCALE * V(*middle)]
        bent_tube(f'tusk-{s}', points, [radius * HEAD_SCALE, 0.7 * radius * HEAD_SCALE], M['bone'], n=3, phase=90,
                  end=base + HEAD_SCALE * V(*tip))


EARS = {
    1: ((0.15, 0.01, 0.14), (0.22, 0.13, 0.19), (0.4, -0.88, 0.25), 0.27,
        [(0.0, 0.056, -0.05), (0.055, 0.064, -0.052), (0.11, 0.048, -0.04), (0.165, 0.032, -0.025),
         (0.215, 0.02, -0.013)]),
    -1: ((-0.14, 0.01, 0.14), (-0.22, 0.13, 0.19), (-0.4, -0.88, 0.25), 0.27,
         [(0.0, 0.056, -0.05), (0.055, 0.062, -0.05), (0.105, 0.03, -0.042), (0.155, 0.038, -0.027),
          (0.21, 0.019, -0.015)]),
}
EAR_CUP = 0.016


def ears():
    for s, (root, along, facing, length, rows) in EARS.items():
        u = V(*along).normalized()
        n = V(*facing)
        n = (n - n.dot(u) * u).normalized()
        v = n.cross(u)
        if v.z < 0:
            v = -v
        origin = h(*root)
        verts = []
        for k, (t, up, low) in enumerate(rows):
            cup = EAR_CUP if 0 < k < len(rows) - 1 else 0.0
            for w, sink in ((up, 0.0), ((up + low) / 2, cup), (low, 0.0)):
                verts.append(origin + HEAD_SCALE * (t * u + w * v - sink * n))
        verts.append(origin + HEAD_SCALE * length * u)
        tip = len(verts) - 1
        faces = []
        for k in range(len(rows) - 1):
            a, b = 3 * k, 3 * (k + 1)
            faces += [(a, b, b + 1, a + 1), (a + 1, b + 1, b + 2, a + 2)]
        last = 3 * (len(rows) - 1)
        faces += [(last, tip, last + 1), (last + 1, tip, last + 2)]
        part(f'ear-{s}', verts, faces, M['skin'], outward=n)


GROWTHS = [
    ((0.72, -0.5, 0.62), (0.078, 0.07, 0.074), 3, 0.45),
    ((0.82, -0.72, -0.12), (0.052, 0.048, 0.05), 5, 0.4),
    ((0.12, 0.1, 1.0), (0.06, 0.06, 0.044), 8, 0.4),
    ((-0.55, 0.42, 0.75), (0.048, 0.052, 0.042), 11, 0.4),
]
TOP_GROWTHS = (2, 3)


def growths(tris, helmed=False):
    for k, (way, radii, seed, sink) in enumerate(GROWTHS):
        if helmed and k in TOP_GROWTHS:
            continue
        hit, d = on_skull(tris, way)
        r = [HEAD_SCALE * x for x in radii]
        lump(f'growth-{k}', hit - sink * min(r) * d, r, M['skin'], seed, rough=0.18)


SCARS = [
    [(-0.25, -0.75, 0.75), (-0.5, -0.45, 0.85), (-0.72, -0.05, 0.7), (-0.8, 0.35, 0.45)],
    [(-0.42, -1.0, -0.38), (-0.25, -1.0, -0.6)],
]
SCAR_WIDTH = 0.011


def scars(tris, helmed=False):
    for k, line in enumerate(SCARS):
        if helmed and k == 0:
            continue
        points = [on_skull(tris, d, 0.004) for d in line]
        verts = []
        for i, (p, out) in enumerate(points):
            ahead = points[min(i + 1, len(points) - 1)][0] - points[max(i - 1, 0)][0]
            across = ahead.cross(out).normalized()
            w = SCAR_WIDTH * (0.5 if i in (0, len(points) - 1) else 1.0)
            verts += [p + w * across, p - w * across]
        faces = [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(len(points) - 1)]
        part(f'scar-{k}', verts, faces, M['raw'], inside=h(*SKULL_CENTRE))


LOCKS = [
    ((0.78, 0.5, 0.2), (0.03, 0.03, -0.2), 0.04),
    ((0.45, 0.82, 0.22), (0.02, 0.045, -0.25), 0.046),
    ((0.05, 0.96, 0.18), (0.0, 0.05, -0.27), 0.05),
    ((-0.38, 0.85, 0.24), (-0.015, 0.045, -0.24), 0.046),
    ((-0.76, 0.52, 0.22), (-0.035, 0.03, -0.19), 0.04),
    ((0.25, 0.55, 0.8), (0.03, 0.1, -0.16), 0.034),
    ((-0.22, 0.5, 0.82), (-0.035, 0.1, -0.15), 0.032),
]
NAPE_LOCKS = (1, 2, 3)
LOCK_PEEL = (0.018, 0.045)


def lock(name, root, out, hang, width):
    hang = HEAD_SCALE * Vector(hang)
    across = out.cross(hang).normalized()
    middle = root + 0.5 * hang + LOCK_PEEL[0] * out
    tip = root + hang + LOCK_PEEL[1] * out
    verts = [root - 0.5 * width * across - 0.004 * out, root + 0.004 * out, root + 0.5 * width * across - 0.004 * out,
             middle - 0.35 * width * across, middle + 0.006 * out, middle + 0.35 * width * across, tip]
    faces = [(0, 3, 4, 1), (1, 4, 5, 2), (3, 6, 4), (4, 6, 5)]
    part(name, verts, faces, M['hair'], outward=out)


def hair(tris, helmed=False):
    for k, (root_way, hang, width) in enumerate(LOCKS):
        if helmed and k not in NAPE_LOCKS:
            continue
        root, out = on_skull(tris, root_way, 0.0)
        lock(f'lock-{k}', root, out, hang, width * HEAD_SCALE)


def features(helm=None):
    tris = skull()
    helmed = helm is not None
    brow(tris)
    nose()
    eyes(tris)
    mouth(tris)
    tusks(tris)
    ears()
    growths(tris, helmed)
    scars(tris, helmed)
    hair(tris, helmed)
    if helmed:
        helm()


UPPER_ARM, FOREARM = 0.28, 0.29
UPPER = [(-0.1, 0.082), (1.08, 0.066)]
ARMBAND = [(0.5, 0.088), (0.6, 0.086)]
VAMBRACE = [(0.3, 0.078), (1.02, 0.072)]
FIST = [(-0.046, -0.05), (0.03, -0.054), (0.052, -0.02), (0.05, 0.044), (0.016, 0.054), (-0.046, 0.05)]
FIST_HALF = 0.05
CLAW_ROWS = (-0.034, -0.011, 0.012, 0.035)
CLAW = 0.024
FIST_SCALE = 0.9
WITHERED_FIST = 0.78
WITHERED_CLAW = 0.05


def claw_fist(side, fist, grip_way, forearm, scale=1.0, mat='skin', claws='claws', claw=CLAW):
    along = Vector(grip_way).normalized()
    ahead = (forearm - forearm.dot(along) * along).normalized()
    palm = ahead.cross(along)
    if palm.x * fist.x > 0:
        palm = -palm
    half = scale * FIST_HALF
    rings = [[fist + hh * along + scale * (a * ahead + p * palm) for a, p in FIST] for hh in (-half, half)]
    verts, faces, _ = loft(rings)
    faces += [(0, 1, 2, 3, 4, 5), (6, 7, 8, 9, 10, 11)]
    part(f'fist-{side}', verts, faces, M[mat], inside=fist)
    base = fist + scale * (-0.03 * ahead + 0.046 * palm + 0.032 * along)
    end = fist + scale * (0.034 * ahead + 0.056 * palm + 0.046 * along)
    way = (end - base).normalized()
    size = ((end - base).length / 2, 0.015 * scale, 0.014 * scale)
    box(f'thumb-{side}', base.lerp(end, 0.5), [way, along, palm], size, M[mat], 0.75)
    hook = (0.5 * ahead + palm).normalized()
    for k, hh in enumerate(CLAW_ROWS):
        root = fist + scale * (hh * along + 0.036 * ahead + 0.044 * palm)
        cone(f'claw-{side}-{k}', root, root + claw * hook - 0.008 * ahead, 0.009 * scale, M[claws], n=3, phase=90,
             back=None)


def arm(side, shoulder, fist, pole, grip, withered=False):
    s = side[0]
    reach = (fist - shoulder).normalized()
    elbow = bend(shoulder, fist - 0.05 * reach, UPPER_ARM, FOREARM, pole)
    wrist = fist - 0.05 * (fist - elbow).normalized()
    point = ((elbow - shoulder).normalized() + (elbow - wrist).normalized()).normalized()
    if withered:
        with bone(f'upper_arm_{s}'):
            tube(f'upper-arm-{side}', shoulder, elbow, [(-0.1, 0.06), (0.45, 0.048), (1.08, 0.036)], M['withered'],
                 n=5)
        with bone(f'forearm_{s}'):
            tube(f'forearm-{side}', elbow, wrist, [(-0.1, 0.038), (0.55, 0.03), (1.05, 0.026)], M['withered'], n=5)
            cone(f'elbow-{side}', elbow - 0.02 * point, elbow + 0.05 * point, 0.038, M['withered'], n=4, back=None)
            tube(f'wrap-{side}', elbow, wrist, [(0.62, 0.034), (0.8, 0.032)], M['cloth'], n=5, phase=36)
        with bone(f'hand_{s}'):
            claw_fist(side, fist, grip, fist - elbow, WITHERED_FIST, 'withered', 'bone', WITHERED_CLAW)
    else:
        with bone(f'upper_arm_{s}'):
            tube(f'upper-arm-{side}', shoulder, elbow, UPPER, M['skin'])
            tube(f'armband-{side}', shoulder, elbow, ARMBAND, M['strap'], phase=30)
        with bone(f'forearm_{s}'):
            tube(f'forearm-{side}', elbow, wrist, [(-0.12, 0.064), (0.35, 0.07)], M['skin'])
            tube(f'vambrace-{side}', elbow, wrist, VAMBRACE, M['iron'], phase=30)
            tube(f'vambrace-band-{side}', elbow, wrist, [(0.36, 0.08), (0.46, 0.0795)], M['trim'], phase=30)
            cone(f'elbow-{side}', elbow - 0.02 * point, elbow + 0.12 * point, 0.06, M['iron'], n=4, back=None)
        with bone(f'hand_{s}'):
            claw_fist(side, fist, grip, fist - elbow, FIST_SCALE, claw=CLAW)
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', elbow)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', fist)
    return elbow


R_SHOULDER, R_POLE = V(-0.255, 0.03, 0.86), V(-0.35, 0.08, -0.05)
R_FIST = V(-0.46, -0.14, 1.18)
HAFT = V(-0.18, 0.06, 1.0).normalized()
EDGE_TURN = 20

HOOK = [(0.0, 0.08, 0.075, 0.016), (0.006, 0.42, 0.08, 0.015), (0.05, 0.565, 0.07, 0.013),
        (0.125, 0.615, 0.055, 0.011), (0.19, 0.575, 0.036, 0.009)]
HOOK_TIP, HOOK_TOP = (0.205, 0.5), (0.125, 0.64)
BEVEL = 0.32
GRIP = (-0.12, 0.09)


def hooked_blade():
    with bone('hand_r'):
        blade()
    shoulder = hunched(R_SHOULDER)
    arm('right', shoulder, R_FIST, shoulder + R_POLE, HAFT)
    out = edge_out()
    top = R_FIST + HOOK_TOP[0] * out + HOOK_TOP[1] * HAFT
    hold('r', R_FIST, top, top + 0.1 * out)


def edge_out():
    out = V(-math.cos(math.radians(EDGE_TURN)), -math.sin(math.radians(EDGE_TURN)), 0)
    return (out - out.dot(HAFT) * HAFT).normalized()


def blade():
    along = HAFT
    out = edge_out()
    flat = along.cross(out)

    def at(u, v, w=0.0):
        return R_FIST + u * out + v * along + w * flat

    middle = [Vector((u, v)) for u, v, _, _ in HOOK] + [Vector(HOOK_TIP)]
    rings = []
    for k, (u, v, width, thick) in enumerate(HOOK):
        ahead = (middle[k + 1] - middle[max(k - 1, 0)]).normalized()
        e = Vector((ahead.y, -ahead.x))
        c = Vector((u, v))
        edge, bevel, back = c + 0.5 * width * e, c + (0.5 - BEVEL) * width * e, c - 0.5 * width * e
        rings.append([at(*edge), at(*bevel, 0.75 * thick), at(*back, thick), at(*back, -thick),
                      at(*bevel, -0.75 * thick)])
    verts, faces, _ = loft(rings)
    face_mats = [1 if k % 5 == 2 else 0 for k in range(len(faces))]
    verts.append(at(*HOOK_TIP))
    last = len(verts) - 6
    faces += [(last + i, last + (i + 1) % 5, len(verts) - 1) for i in range(5)]
    face_mats += [0, 0, 1, 0, 0]
    faces.append((0, 1, 2, 3, 4))
    face_mats.append(1)
    path = [at(*p) for p in middle]
    part('hooked-blade', verts, faces, [M['steel'], M['iron']], face_mats, inside=nearest_on_polyline(path))
    low, high = GRIP
    tube('haft', at(0, low), at(0, high), [(0, 0.023), (1, 0.023)], M['leather'], n=6)
    tube('haft-wrap', at(0, low), at(0, high), [(0.12, 0.027), (0.22, 0.027)], M['strap'], n=6, phase=30)
    cone('pommel', at(0, low), at(0, low - 0.05), 0.036, M['trim'], n=4)
    box('blade-band', at(0.0, 0.085), [along, out, flat], (0.022, 0.05, 0.032), M['trim'], 0.8)


POLE_FOOT = V(0.5, -0.12, 0.0)
POLE_TOP = 1.9
BAR = 1.82
BAR_HALF = 0.225
FLAG = [-0.2, -0.13, 0.0, 0.13, 0.2]
FLAG_FOLD = [0.03, 0.0, 0.0, 0.0, 0.03]
FLAG_ROWS = [(1.805, 0.5), (1.58, 1.0)]
FLAG_HEM = [1.33, 1.375, 1.3, 1.38, 1.34]
FLAG_RAGS = [1.245, 1.27, 1.25, 1.24]
FLAG_Y = POLE_FOOT.y - 0.03
MOON = (1.62, 0.106)
MOON_SIDES = 12
MOON_EYE = [(0.014, 0.03), (0.042, 0.054), (0.072, 0.032), (0.058, -0.004), (0.022, -0.002)]
MOON_NOSE = [(0, -0.012), (0.017, -0.04), (-0.017, -0.04)]
MOON_GAPS = [(-0.056, -0.032), (-0.022, -0.005), (0.005, 0.022), (0.032, 0.056)]
MOON_JAW = (-0.074, -0.05)
SPIKE = (0.0, 0.13, 0.034)
LASHING = (0.7, 0.76)
BANNER_TURN = 20
L_FIST = V(POLE_FOOT.x, POLE_FOOT.y, 0.86)


def banner(standard=None):
    with bone('hand_l'):
        (standard or war_banner)()
    shoulder = hunched(V(0.255, 0.03, 0.86))
    arm('left', shoulder, L_FIST, shoulder + V(0.12, 0.12, -0.4), V(0, 0, 1), withered=True)
    top = POLE_FOOT + V(0, 0, POLE_TOP)
    hold('l', L_FIST, top, top + Matrix.Rotation(math.radians(BANNER_TURN), 3, 'Z') @ V(0, -0.1, 0))


def pole(top_z, mat='wood', radius=(0.025, 0.02), spike=SPIKE):
    top = POLE_FOOT + V(0, 0, top_z)
    tube('pole', POLE_FOOT, top, [(0, radius[0]), (1, radius[1])], M[mat], n=6)
    tube('pole-foot', POLE_FOOT, POLE_FOOT + V(0, 0, 0.09), [(0, 0.03), (1, 0.03)], M['iron'], n=6, phase=30)
    tube('pole-lashing', POLE_FOOT + V(0, 0, LASHING[0]), POLE_FOOT + V(0, 0, LASHING[1]), [(0, 0.03), (1, 0.03)],
         M['strap'], n=6)
    base, tip, width = spike
    cone('pole-spike', top + V(0, 0, base), top + V(0, 0, tip), width, M['trim'], n=4, phase=45,
         back=top - V(0, 0, 0.02))


def crossbar(z, half):
    bar = [POLE_FOOT + V(-half, -0.012, z), POLE_FOOT + V(half, -0.012, z)]
    tube('bar', bar[0], bar[1], [(0, 0.016), (1, 0.016)], M['iron'], n=4, phase=45)
    for k, (end, out) in enumerate(((bar[0], V(-1, 0, 0.35)), (bar[1], V(1, 0, 0.35)))):
        cone(f'bar-spike-{k}', end, end + 0.08 * out.normalized(), 0.022, M['trim'], n=4, phase=45)


def flag(columns, folds, rows, hem, rags, y, name='banner'):
    x0 = POLE_FOOT.x
    grid = [[V(x0 + u, y + f * deepen, z) for u, f in zip(columns, folds)] for z, deepen in rows]
    grid.append([V(x0 + u, y + 1.3 * f, z) for u, f, z in zip(columns, folds, hem)])
    verts, faces, _ = loft(grid, closed=False)
    first = len(verts) - len(columns)
    for i, z in enumerate(rags):
        verts.append(V(x0 + (columns[i] + columns[i + 1]) / 2, y + 0.65 * (folds[i] + folds[i + 1]), z))
        faces.append((first + i, first + i + 1, len(verts) - 1))
    return part(name, verts, faces, M['team'], outward=V(0, -1, 0))


def moon(centre_z, radius, cloth):
    x0 = POLE_FOOT.x
    k = radius / 0.106
    tris = triangles([cloth])
    for name, sign in (('front', -1), ('back', 1)):

        def at(u, v, lift=0.0, sign=sign):
            p = V(x0 + k * u, POLE_FOOT.y, centre_z + k * v)
            hit = cast(tris, p + V(0, sign, 0), V(0, -sign, 0))
            return hit + V(0, sign * (0.004 + lift), 0)

        step = math.tau / MOON_SIDES
        disc = [at(0.106 * math.cos(step * (i + 0.5)), 0.106 * math.sin(step * (i + 0.5))) for i in range(MOON_SIDES)]
        part(f'moon-{name}', disc + [at(0, 0)], [(i, (i + 1) % MOON_SIDES, MOON_SIDES) for i in range(MOON_SIDES)],
             M['bone'], outward=V(0, sign, 0))
        shapes = [[(s * u, v) for u, v in MOON_EYE] for s in (-1, 1)] + [MOON_NOSE]
        low, high = MOON_JAW
        shapes += [[(x0, high), (x1, high), (x1, low), (x0, low)] for x0, x1 in MOON_GAPS]
        for j, outline_ in enumerate(shapes):
            verts = [at(u, v, 0.003) for u, v in outline_]
            faces = [(0, i, i + 1) for i in range(1, len(verts) - 1)]
            part(f'moon-face-{name}-{j}', verts, faces, M['eyes'], outward=V(0, sign, 0))


def war_banner():
    pole(POLE_TOP)
    before = set(bpy.context.scene.objects)
    crossbar(BAR, BAR_HALF)
    cloth = flag(FLAG, FLAG_FOLD, FLAG_ROWS, FLAG_HEM, FLAG_RAGS, FLAG_Y)
    moon(*MOON, cloth)
    turn(new_objects(before), POLE_FOOT, BANNER_TURN)


CLIPS = fit({
    'move': ('run', {'seconds': 0.43, 'heavy': 0.7, 'stride': 0.3, 'lift': 0.25, 'lean': 6.0}),
    'attack': ('overhand', {'wide': 0.51, 'reach': 1.06, 'slant': 24, 'drop': 30}),
    'cast': ('plant', {'out': 0.45}),
    'stun': ('dazed', {'low': 1.0}),
    'death': ('knees', {'hand': 'l'}),
}, pole='l', free=('cast',), between=True)


def build(cloak=None, helm=None, standard=None, war_gear=None):
    reset()
    make_materials()
    legs()
    before = set(bpy.context.scene.objects)
    torso()
    for s in (-1, 1):
        pauldron(s)
    if war_gear is not None:
        war_gear()
    mantle()
    lean(new_objects(before), PIVOT, LEAN)
    stoop(new_objects(before), *HUNCH)
    tabard()
    if cloak is not None:
        cloak()
    before = set(bpy.context.scene.objects)
    head(helm)
    lean(new_objects(before), h(0, 0.04, 0.04), -HEAD_PITCH)
    hooked_blade()
    banner(standard)
    return Rig(clips=CLIPS)


def main():
    finish('gothmog', rig=build())


if __name__ == '__main__':
    main()
