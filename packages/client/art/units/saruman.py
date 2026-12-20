import importlib
import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from clips import fit, hanging, robed
from kit import (
    EYES,
    V,
    bone,
    box,
    ellipse,
    finish,
    loft,
    lump,
    material,
    mirror,
    nearest_on_line,
    nearest_on_polyline,
    part,
    reset,
    segment,
    stoop,
    strand,
    team_material,
    trim_material,
    tube,
)
from rig import Rig, hold, joint

gandalf = importlib.import_module('gandalf')
front_triangles, on_front, pleated = gandalf.front_triangles, gandalf.on_front, gandalf.pleated
head_ring, hair_ring, hand = gandalf.head_ring, gandalf.hair_ring, gandalf.hand

ROBE = 0xD9D3C6
LINING = 0xB3AC9F
HAIR = 0xEAE8E2
STREAK = 0x2E2A27
SKIN = 0xD6A88C
LEATHER = 0x37312C
SOLE = 0x1F1C1A
BLACK = 0x33302D
STONE = 0xEFEEE8
GLOBE = 0x353331

M = gandalf.M


def make_materials():
    M.clear()
    M.update(
        team=team_material(),
        robe=material('robe', ROBE, roughness=0.9),
        lining=material('lining', LINING, roughness=0.95),
        hair=material('hair', HAIR, roughness=0.9),
        streak=material('streak', STREAK, roughness=0.9),
        skin=material('skin', SKIN, roughness=0.85),
        eyes=material('eyes', EYES, roughness=0.6),
        leather=material('leather', LEATHER, roughness=0.8),
        sole=material('sole', SOLE, roughness=0.95),
        staff=material('staff', BLACK, roughness=0.55, metallic=0.1),
        trim=trim_material(),
        stone=material('stone', STONE, roughness=0.4, emission=STONE, emission_strength=1.0),
        palantir=material('palantir', GLOBE, roughness=0.25),
    )


SKIRT = [
    (0.80, 0.166, 0.14, 0.0, 0.0),
    (0.60, 0.19, 0.165, 0.003, 0.01),
    (0.42, 0.21, 0.186, 0.006, 0.017),
]
SKIRT_INSIDE = (0.33, 0.21, 0.186, 0.007, 0.02)
HEM = [
    (0.42, 0.21, 0.186, 0.006, 0.017),
    (0.18, 0.238, 0.214, 0.009, 0.026),
    (0.035, 0.258, 0.236, 0.012, 0.03),
    (0.0, 0.258, 0.236, 0.012, 0.032),
]
HEM_SCALLOP = 0.016
HEM_LIP = 0.007
ROBE_TOP, ROBE_FOOT = V(0, 0.006, 0.40), V(0, 0.012, 0.0)

TORSO = [
    (0.79, 0.164, 0.138, 0.0),
    (0.9, 0.186, 0.15, 0.002),
    (1.0, 0.205, 0.152, 0.006),
    (1.075, 0.212, 0.148, 0.01),
    (1.15, 0.13, 0.112, 0.016),
    (1.21, 0.086, 0.082, 0.02),
]
N_TORSO = 8
GIRDLE = [(0.772, 0.176, 0.15, 0.0), (0.834, 0.184, 0.156, 0.0)]
N_GIRDLE = 12
BUCKLE = 270
PELVIS, WAIST = V(0, 0.0, 0.68), V(0, 0.09, 0.80)


def skirt_rings():
    return [pleated(*level) for level in SKIRT]


def hem_rings():
    rings = []
    for k, level in enumerate(HEM):
        z, rx, ry, cy, pleat = level
        lip = HEM_LIP if k == len(HEM) - 2 else 0.0
        rings.append(pleated(z, rx + lip, ry + lip, cy, pleat, HEM_SCALLOP if k == len(HEM) - 1 else 0.0))
    return rings


def torso_rings():
    return [ellipse(0, cy, z, rx, ry, N_TORSO, 22.5) for z, rx, ry, cy in TORSO]


def girdle_rings():
    return [ellipse(0, cy, z, rx, ry, N_GIRDLE, 15) for z, rx, ry, cy in GIRDLE]


def robe():
    with bone('robe'):
        verts, faces, _ = loft(hem_rings())
        part('robe-hem', verts, faces, M['robe'], inside=lambda c: V(0, 0.01, c.z))
    with bone('hips'):
        verts, faces, _ = loft([pleated(*SKIRT_INSIDE)] + skirt_rings()[::-1])
        part('skirt', verts, faces, M['robe'], inside=lambda c: V(0, 0.01, c.z))
        girdle()
    joint('robe_top', ROBE_TOP)
    joint('robe_foot', ROBE_FOOT)

    with bone('spine'):
        verts, faces, _ = loft(torso_rings())
        part('torso', verts, faces, M['robe'], inside=lambda c: V(0, 0.01, c.z))
    joint('pelvis', PELVIS)
    joint('waist', WAIST)


def girdle():
    verts, faces, _ = loft(girdle_rings())
    part('girdle', verts, faces, M['leather'], inside=lambda c: V(0, 0.01, c.z))
    (z0, rx0, ry0, _), (z1, rx1, ry1, _) = GIRDLE
    a = math.radians(BUCKLE)
    rx, ry = (rx0 + rx1) / 2 + 0.006, (ry0 + ry1) / 2 + 0.006
    out = V(math.cos(a) / rx, math.sin(a) / ry, 0).normalized()
    centre = V(rx * math.cos(a), ry * math.sin(a), (z0 + z1) / 2)
    along = V(0, 0, 1).cross(out)
    box('buckle', centre, [out, along, V(0, 0, 1)], (0.008, 0.03, 0.036), M['trim'], 0.7)


SHOES = [(V(-0.085, -0.13, 0), -10), (V(0.09, -0.12, 0), 12)]
SHOE = [
    (0.0, [(0.0, 0.034), (0.046, 0.002), (0.05, -0.07), (0.0, -0.142)]),
    (0.016, [(0.0, 0.036), (0.048, 0.002), (0.052, -0.07), (0.0, -0.146)]),
    (0.1, [(0.0, 0.03), (0.042, 0.0), (0.04, -0.05), (0.0, -0.064)]),
]
SOLE_BAND = 0
HIP_X, HIP_Z, KNEE_AHEAD = 0.09, 0.68, 0.025


def shoes():
    for k, (at, yaw) in enumerate(SHOES):
        s = 'r' if at.x < 0 else 'l'
        turn = Matrix.Rotation(math.radians(yaw), 3, 'Z')
        rings = []
        for z, half in SHOE:
            outline = half + [(-x, y) for x, y in reversed(half[1:-1])]
            rings.append([at + turn @ V(x, y, z) for x, y in outline])
        verts, faces, bands = loft(rings)
        face_mats = [1 if b == SOLE_BAND else 0 for b in bands]
        with bone(f'foot_{s}'):
            part(f'shoe-{k}', verts, faces, [M['leather'], M['sole']], face_mats, inside=at + V(0, -0.04, 0.03))
        ankle = at + turn @ V(0, -0.02, 0.06)
        hip = V(math.copysign(HIP_X, at.x), 0.0, HIP_Z)
        joint(f'hip_{s}', hip)
        joint(f'knee_{s}', hip.lerp(ankle, 0.5) + KNEE_AHEAD * (turn @ V(0, -1, 0)))
        joint(f'ankle_{s}', ankle)
        joint(f'toe_{s}', at + turn @ V(0, -0.12, 0.015))


N_CAPE = 17
CAPE = [
    (1.155, 1.175, 0.135, 0.125, 0.015, 0.0, 34),
    (1.12, 1.142, 0.212, 0.166, 0.013, 0.004, 37),
    (1.062, 1.088, 0.268, 0.198, 0.012, 0.008, 40),
    (0.92, 0.83, 0.292, 0.224, 0.02, 0.024, 44),
]
CAPE_HEM = 0.018
LINING_IN = 0.006
CLASP = (0.026, 0.034, 0.012)


def cape_ring(front, back, rx, ry, cy, fold, opening, hem=False, out=0.0):
    ring = []
    for i in range(N_CAPE):
        a = math.radians(-90 + opening + (360 - 2 * opening) * i / (N_CAPE - 1))
        ridge = i % 2
        k = 1 + (fold / ry if ridge else -0.35 * fold / ry)
        z = front + (back - front) * (1 + math.sin(a)) / 2
        if hem and not ridge:
            z += CAPE_HEM
        ring.append(V((k * rx + out) * math.cos(a), cy + (k * ry + out) * math.sin(a), z))
    return ring


def cape_rings(out=0.0):
    last = len(CAPE) - 1
    return [cape_ring(*level, hem=k == last, out=out) for k, level in enumerate(CAPE)]


def cape():
    rings = cape_rings()
    verts, faces, _ = loft(rings, closed=False)
    with bone('spine'):
        part('cape', verts, faces, M['team'], inside=lambda c: V(0, 0.01, c.z))
        inner = cape_rings(-LINING_IN)
        for side, columns in (('left', slice(0, 2)), ('right', slice(N_CAPE - 2, N_CAPE))):
            verts, faces, _ = loft([ring[columns] for ring in inner[1:]], closed=False)
            part(f'cape-lining-{side}', verts, faces, M['lining'], inside=lambda c: V(0, 0.01, c.z))
        clasps(rings)


def clasps(rings):
    _, _, rx, ry, cy, _, _ = CAPE[2]
    w, h, d = CLASP
    for k, edge in enumerate((rings[2][0], rings[2][-1])):
        out = V(edge.x / rx**2, (edge.y - cy) / ry**2, 0).normalized()
        across = V(0, 0, 1).cross(out)
        centre = edge + V(0, 0, -0.03) + 0.004 * out
        verts = [centre + w * across, centre + h * V(0, 0, 1), centre - w * across, centre - h * V(0, 0, 1),
                 centre + d * out, centre - 0.006 * out]
        faces = [(i, (i + 1) % 4, 4) for i in range(4)] + [(i, (i + 1) % 4, 5) for i in range(4)]
        part(f'clasp-{k}', verts, faces, M['trim'], inside=centre)


STOLE = [
    (1.15, 0.058, 0.08, 0.102),
    (1.09, 0.075, 0.104, 0.133),
    (1.03, 0.09, 0.126, 0.162),
    (0.92, 0.082, 0.117, 0.152),
    (0.81, 0.07, 0.105, 0.14),
    (0.64, 0.069, 0.106, 0.142),
    (0.5, 0.068, 0.106, 0.144),
    (0.46, 0.068, 0.106, 0.144),
]
STOLE_OFF = 0.012
STOLE_SPLIT, STOLE_TUCK = 4, (0.85, 0.004)
STOLE_FRINGE = 0.03


def stole(rows=STOLE):
    upper = front_triangles(torso_rings()) + front_triangles(girdle_rings())
    lower = front_triangles(skirt_rings()) + front_triangles(hem_rings())
    (z1, *x1), (z2, *x2) = rows[STOLE_SPLIT - 1], rows[STOLE_SPLIT]
    tuck_z, tuck_back = STOLE_TUCK
    t = (tuck_z - z2) / (z1 - z2)
    tuck = (tuck_z, *[b + t * (a - b) for a, b in zip(x1, x2)])
    for s in (-1, 1):
        def ring(z, xs, off):
            surface = upper if z >= 0.8 else lower
            points = [on_front(surface, s * x, z, off) for x in xs]
            return points if s > 0 else list(reversed(points))

        rings = [ring(z, xs, STOLE_OFF) for z, *xs in rows]
        with bone('spine'):
            verts, faces, _ = loft(rings[:STOLE_SPLIT + 1], closed=False)
            part(f'stole-{s}', verts, faces, M['team'], outward=V(0, -1, 0))
        with bone('hips'):
            first = ring(tuck[0], tuck[1:], STOLE_OFF - tuck_back)
            lower_rings = [first] + rings[STOLE_SPLIT + 1:]
            verts, faces, bands = loft(lower_rings, closed=False)
            end = len(lower_rings) - 2
            face_mats = [1 if b == end else 0 for b in bands]
            last = lower_rings[-1]
            n = len(verts)
            drop = V(0, 0, STOLE_FRINGE)
            verts += [last[0] - drop, last[0].lerp(last[1], 0.5) - 0.4 * drop, last[1] - drop,
                      last[1].lerp(last[2], 0.5) - 0.4 * drop, last[2] - drop]
            base = n - 3
            faces += [(base, n, n + 1), (base, n + 1, base + 1), (base + 1, n + 1, n + 2), (base + 1, n + 2, n + 3),
                      (base + 1, n + 3, base + 2), (base + 2, n + 3, n + 4)]
            face_mats += [1] * 6
            part(f'stole-end-{s}', verts, faces, [M['team'], M['trim']], face_mats, outward=V(0, -1, 0))


HEAD_RAISE = (1.2, 1.49, -0.012)
NECK, CROWN_TOP = V(0, 0.01, 1.19), V(0, 0.012, 1.488)
SKULL = [
    (1.205, [(0, -0.124), (0.04, -0.118), (0.076, -0.094), (0.098, -0.035), (0.096, 0.055), (0, 0.105)]),
    (1.262, [(0, -0.138), (0.044, -0.13), (0.088, -0.106), (0.116, -0.034), (0.118, 0.066), (0, 0.13)]),
    (1.312, [(0, -0.15), (0.044, -0.14), (0.1, -0.122), (0.13, -0.03), (0.13, 0.074), (0, 0.146)]),
    (1.352, [(0, -0.158), (0.043, -0.126), (0.094, -0.122), (0.133, -0.028), (0.133, 0.078), (0, 0.152)]),
    (1.398, [(0, -0.157), (0.048, -0.152), (0.1, -0.128), (0.134, -0.028), (0.132, 0.078), (0, 0.154)]),
    (1.445, [(0, -0.138), (0.05, -0.132), (0.096, -0.108), (0.128, -0.018), (0.126, 0.076), (0, 0.146)]),
    (1.482, [(0, -0.09), (0.045, -0.086), (0.08, -0.068), (0.1, -0.01), (0.098, 0.06), (0, 0.108)]),
]
SKULL_TOP = V(0, 0.01, 1.494)
FACE_QUADS = {0, 1, 2, 7, 8, 9}
SKIN_QUADS = [FACE_QUADS, FACE_QUADS, FACE_QUADS, FACE_QUADS, {0, 1, 8, 9}, {0, 9}]


def skull_rings():
    return [head_ring(z, half) for z, half in SKULL]


def skull():
    rings = skull_rings()
    n = len(rings[0])
    verts, faces, bands = loft(rings)
    face_mats = [0 if k % n in SKIN_QUADS[b] else 1 for k, b in enumerate(bands)]
    apex, last = len(verts), (len(rings) - 1) * n
    verts.append(SKULL_TOP)
    faces += [(last + i, last + (i + 1) % n, apex) for i in range(n)]
    face_mats += [1] * n
    part('head', verts, faces, [M['skin'], M['hair']], face_mats, inside=V(0, 0.0, 1.33))


EYE = [(0.028, 1.342), (0.056, 1.354), (0.088, 1.355), (0.06, 1.337)]
LID = [(0.028, 1.336, 0.002), (0.088, 1.342, 0.002), (0.058, 1.322, 0.006)]
NOSE = dict(top=V(0, -0.158, 1.39), bridge=V(0, -0.177, 1.36), hump=V(0, -0.2, 1.322),
            tip=V(0, -0.228, 1.272), under=V(0, -0.188, 1.25), wing=V(0.03, -0.17, 1.256),
            cheek=V(0.022, -0.153, 1.33))
BROW = [
    [(0.012, 1.382, 0.008), (0.012, 1.371, 0.02), (0.012, 1.36, 0.01)],
    [(0.07, 1.404, 0.006), (0.072, 1.394, 0.019), (0.07, 1.383, 0.008)],
]
BROW_TIP = (0.116, 1.412, 0.005)


def face():
    with bone('head'):
        skull()
        features()


def features():
    front = front_triangles(skull_rings())
    for s in (-1, 1):
        corners = [on_front(front, s * x, z, 0.004) for x, z in EYE]
        part(f'eye-{s}', corners, [(0, 1, 2, 3)], M['eyes'], outward=V(0, -1, 0))
        lid = [on_front(front, s * x, z, lift) for x, z, lift in LID]
        part(f'lid-{s}', lid, [(0, 1, 2)], M['skin'], outward=V(0, -1, 0.4))
        brow(s, front)
    nose()


def nose():
    n = NOSE
    left = [n['top'], n['bridge'], n['hump'], n['tip'], n['under'], n['wing'], n['cheek']]
    verts = left + [mirror(n['wing']), mirror(n['cheek'])]
    top, bridge, hump, tip, under, wing, cheek, wing_r, cheek_r = range(9)
    faces = []
    for w, c in ((wing, cheek), (wing_r, cheek_r)):
        faces += [(top, c, bridge), (bridge, c, hump), (c, w, hump), (hump, w, tip), (tip, w, under)]
    part('nose', verts, faces, M['skin'], inside=V(0, -0.14, 1.3))


def brow(s, front):
    inner, middle = ([on_front(front, s * x, z, lift) for x, z, lift in row] for row in BROW)
    x, z, lift = BROW_TIP
    verts = inner + middle + [on_front(front, s * x, z, lift)]
    faces = [(0, 1, 4, 3), (1, 2, 5, 4), (2, 0, 3, 5), (3, 4, 6), (4, 5, 6), (5, 3, 6), (0, 2, 1)]
    part(f'brow-{s}', verts, faces, M['streak'], inside=sum(verts, Vector()) / len(verts))


HAIR_CAP = (56, 15, [
    (1.494, 0.064, 0.072, 0.014, 0.0, 0.0),
    (1.465, 0.136, 0.15, 0.012, 0.01, 0.0),
    (1.39, 0.154, 0.17, 0.012, 0.012, 0.03),
])
HAIR_FALL = (70, 13, [
    (1.43, 0.146, 0.16, 0.014, 0.0, 0.0),
    (1.3, 0.162, 0.174, 0.02, 0.012, 0.0),
    (1.15, 0.17, 0.178, 0.04, 0.016, 0.045),
])
HAIR_GATHERED = (70, 13, [
    (1.43, 0.146, 0.16, 0.014, 0.0, 0.0),
    (1.32, 0.158, 0.164, 0.016, 0.01, 0.0),
    (1.215, 0.156, 0.146, 0.02, 0.012, 0.03),
])
SIDE_LOCKS = [
    (V(0.124, -0.086, 1.42), V(0.168, -0.062, 1.15), 0.03, 0.026),
    (V(0.146, -0.04, 1.43), V(0.188, -0.02, 1.13), 0.032, 0.026),
]
BACK_LOCKS = [
    (V(0.0, 0.17, 1.42), V(0.0, 0.226, 1.1), 0.038, 0.02),
    (V(0.086, 0.15, 1.42), V(0.118, 0.206, 1.12), 0.034, 0.02),
]
EDGE_TUCK = 0.014
N_FALL = 9
FALL = [
    (1.30, 0.096, 0.15, 0.158, 0.0),
    (1.19, 0.106, 0.172, 0.18, 0.006),
    (1.08, 0.116, 0.236, 0.255, 0.01),
    (0.96, 0.098, 0.256, 0.274, 0.012),
]
FALL_RAGGED = 0.04


def fall_ring(z, half, side_y, middle_y, ridge, last):
    ring = []
    for i in range(N_FALL):
        t = 2 * i / (N_FALL - 1) - 1
        x = half * t
        y = side_y + (middle_y - side_y) * (1 - t * t) + (ridge if i % 2 else 0.0)
        tip = (FALL_RAGGED * (0.5 + 0.5 * ((i * 3) % 4) / 3) if i % 2 else 0.0) if last else 0.0
        ring.append(V(x, y, z - tip))
    return ring


def hair_layer(name, spec):
    start, n, levels = spec
    rings = []
    for k, (z, rx, ry, cy, ridge, ragged) in enumerate(levels):
        ring = hair_ring(z, rx, ry, cy, ridge, ragged, start, n, k == len(levels) - 1)
        for i in (0, n - 1):
            p = ring[i]
            way = V(p.x, p.y - cy, 0).normalized()
            ring[i] = p - EDGE_TUCK * way
        rings.append(ring)
    verts, faces, _ = loft(rings, closed=False)
    part(name, verts, faces, M['hair'], inside=lambda c: V(0, 0.01, min(c.z, 1.32)))


def hair(fall=True):
    with bone('head'):
        hair_layer('hair-fall', HAIR_FALL if fall else HAIR_GATHERED)
        hair_layer('hair-cap', HAIR_CAP)
        for s in (-1, 1):
            for k, (root, tip, width, bulge) in enumerate(SIDE_LOCKS):
                strand(f'lock-{s}-{k}', V(s * root.x, root.y, root.z), V(s * tip.x, tip.y, tip.z), width,
                       V(s * 0.9, -0.4, 0.1), M['hair'], bulge=bulge)
        for k, (root, tip, width, bulge) in enumerate(BACK_LOCKS if fall else []):
            for s in ((1,) if root.x == 0 else (-1, 1)):
                strand(f'back-lock-{k}-{s}', V(s * root.x, root.y, root.z), V(s * tip.x, tip.y, tip.z), width,
                       V(s * 0.3, 1, 0), M['hair'], bulge=bulge)
    joint('neck', NECK)
    joint('crown', CROWN_TOP)
    if not fall:
        return

    last = len(FALL) - 1
    rings = [fall_ring(*level, k == last) for k, level in enumerate(FALL)]
    verts, faces, _ = loft(rings, closed=False)
    with bone('spine', follows=lambda p: 'head' if p.z > 1.25 else None):
        part('fall', verts, faces, M['hair'], inside=lambda c: V(0, 0.0, c.z))


TACHE = [
    [(0.008, -0.198, 1.256), (0.008, -0.212, 1.24), (0.008, -0.186, 1.232)],
    [(0.058, -0.19, 1.236), (0.062, -0.212, 1.214), (0.058, -0.178, 1.2)],
]
TACHE_TIP = (0.09, -0.194, 1.14)
TACHE_LOCK = ((0.03, -0.216, 1.236), (0.078, -0.21, 1.16), 0.016)


def moustache():
    with bone('head'):
        for s in (-1, 1):
            root = [V(s * x, y, z) for x, y, z in TACHE[0]]
            middle = [V(s * x, y, z) for x, y, z in TACHE[1]]
            verts = root + middle + [V(s * TACHE_TIP[0], TACHE_TIP[1], TACHE_TIP[2])]
            faces = [(0, 1, 4, 3), (1, 2, 5, 4), (2, 0, 3, 5), (3, 4, 6), (4, 5, 6), (5, 3, 6)]
            part(f'moustache-{s}', verts, faces, M['streak'], inside=sum(verts, Vector()) / len(verts))
            root, end, width = TACHE_LOCK
            strand(f'moustache-lock-{s}', V(s * root[0], root[1], root[2]), V(s * end[0], end[1], end[2]), width,
                   V(s * 0.4, -1, 0.1), M['streak'], bulge=0.006, ridge=0.005)


BEARD = [
    [(0.128, -0.07, 1.315), (0.126, -0.1, 1.275), (0.11, -0.126, 1.245), (0.076, -0.142, 1.228),
     (0.038, -0.15, 1.22), (0.0, -0.153, 1.217)],
    [(0.14, -0.08, 1.2), (0.136, -0.135, 1.18), (0.118, -0.175, 1.168), (0.08, -0.198, 1.16),
     (0.04, -0.21, 1.156), (0.0, -0.214, 1.154)],
    [(0.142, -0.095, 1.08), (0.134, -0.16, 1.07), (0.112, -0.2, 1.065), (0.075, -0.222, 1.06),
     (0.036, -0.232, 1.058), (0.0, -0.236, 1.056)],
    [(0.11, -0.12, 0.93), (0.104, -0.17, 0.926), (0.088, -0.2, 0.922), (0.06, -0.218, 0.92),
     (0.03, -0.228, 0.918), (0.0, -0.232, 0.916)],
    [(0.066, -0.135, 0.79), (0.062, -0.165, 0.786), (0.052, -0.185, 0.782), (0.036, -0.196, 0.78),
     (0.018, -0.202, 0.778), (0.0, -0.205, 0.776)],
    [(0.024, -0.145, 0.665), (0.022, -0.156, 0.662), (0.018, -0.163, 0.66), (0.012, -0.167, 0.658),
     (0.006, -0.169, 0.656), (0.0, -0.17, 0.655)],
]
BEARD_RIDGE = 0.008
BEARD_RAGGED = 0.03
BEARD_SPLIT, TUCK, TUCK_BACK = 1, 0.4, 0.01
BEARD_ROOT, BEARD_TIP = V(0, -0.1, 1.2), V(0, -0.168, 0.655)
BEARD_LOCKS = [
    (V(0.07, -0.226, 1.05), V(0.05, -0.214, 0.8), 0.026, 0.01),
    (V(0.118, -0.19, 1.06), V(0.08, -0.19, 0.86), 0.024, 0.01),
]
STREAKS = [
    ((-0.074, 1.19), 0.034, (-0.056, 0.99)),
    ((0.072, 1.18), 0.03, (0.062, 1.04)),
    ((-0.02, 1.13), 0.022, (-0.014, 1.03)),
]
STREAK_ROWS = 4
STREAK_LIFT = 0.012


def beard_ring(level, k):
    half = [V(*p) for p in level]
    last = k == len(BEARD) - 1
    ring = []
    for i, p in enumerate(half):
        ridge = (len(half) - 1 - i) % 2 == 0
        if k > 0 and ridge:
            p = p + V(0, -BEARD_RIDGE, 0)
        if last and not ridge:
            p = p + V(0, 0, BEARD_RAGGED)
        ring.append(p)
    return [mirror(p) for p in ring] + ring[-2::-1]


def beard():
    rings = [beard_ring(level, k) for k, level in enumerate(BEARD)]
    top, lower = rings[:BEARD_SPLIT + 1], rings[BEARD_SPLIT:]
    tuck = [a.lerp(b, TUCK) + V(0, TUCK_BACK, 0) for a, b in zip(rings[BEARD_SPLIT], rings[BEARD_SPLIT - 1])]
    with bone('head'):
        verts, faces, _ = loft(top, closed=False)
        part('beard', verts, faces, M['hair'], inside=lambda c: V(0, -0.05, c.z))
    with bone('beard'):
        verts, faces, _ = loft([tuck] + lower, closed=False)
        part('beard-lower', verts, faces, M['hair'], inside=lambda c: V(0, -0.05, c.z))
        for k, (root, tip, width, bulge) in enumerate(BEARD_LOCKS):
            for s in (-1, 1):
                strand(f'beard-lock-{k}-{s}', V(s * root.x, root.y, root.z), V(s * tip.x, tip.y, tip.z), width,
                       V(s * 0.3, -1, 0), M['hair'], bulge=bulge)
        streaks(rings)
    joint('beard_root', BEARD_ROOT)
    joint('beard_tip', BEARD_TIP)


def streaks(rings):
    surface = front_triangles(rings, closed=False)
    for k, ((x, z), width, (px, pz)) in enumerate(STREAKS):
        verts, faces = [], []
        for r in range(STREAK_ROWS):
            t = r / STREAK_ROWS
            cx, cz, w = x + (px - x) * t, z + (pz - z) * t, width * (1 - t) / 2
            verts += [on_front(surface, cx + dx, cz, STREAK_LIFT) for dx in (-w, w)]
            if r:
                faces.append((2 * r - 2, 2 * r - 1, 2 * r + 1, 2 * r))
        verts.append(on_front(surface, px, pz, STREAK_LIFT))
        faces.append((len(verts) - 3, len(verts) - 2, len(verts) - 1))
        part(f'streak-{k}', verts, faces, M['streak'], outward=V(0, -1, 0))


R_SHOULDER, R_ELBOW, R_WRIST = V(-0.205, 0.005, 1.065), V(-0.325, 0.04, 0.885), V(-0.385, -0.085, 0.985)
L_SHOULDER, L_ELBOW, L_WRIST = V(0.205, 0.005, 1.065), V(0.33, 0.05, 0.875), V(0.29, -0.12, 0.86)
SLEEVE = [(0, 0.08), (1.1, 0.07)]
BELL = [(-0.12, 0.066), (0.5, 0.084), (1.0, 0.12)]
BELL_LINING = [(0.6, 0.088), (1.0, 0.112)]
BELL_DROOP = 0.07
N_BELL = 8


def drooped(rings, cuff, reach):
    for p in rings[-1]:
        drop = cuff.z - p.z
        if drop > 0:
            p.z -= BELL_DROOP * drop / reach
    return rings


def sleeve(side, shoulder, elbow, wrist, fist):
    s = side[0]
    with bone(f'upper_arm_{s}'):
        tube(f'sleeve-{side}', shoulder, elbow, SLEEVE, M['robe'])
    with bone(f'forearm_{s}'):
        cuff = elbow.lerp(wrist, 0.92)
        rings = drooped(segment(elbow, cuff, BELL, N_BELL, 22.5), cuff, BELL[-1][1])
        verts, faces, _ = loft(rings)
        part(f'bell-{side}', verts, faces, M['robe'], inside=nearest_on_line(elbow, cuff))
        rings = drooped(segment(elbow, cuff, BELL_LINING, N_BELL, 22.5), cuff, BELL[-1][1])
        verts, faces, _ = loft(rings)
        part(f'bell-lining-{side}', verts, faces, M['lining'], inside=nearest_on_line(elbow, cuff))
        tube(f'wrist-{side}', elbow.lerp(wrist, 0.55), fist, [(0, 0.032), (1, 0.03)], M['skin'], n=4, phase=45)
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', elbow)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', fist)


STAFF_GRIP = V(-0.40, -0.125, 1.005)
STAFF_UP = V(-0.035, -0.012, 1.0).normalized()
FERRULE = 0.075
STAFF = [
    (None, 0.021),
    ('ferrule', 0.025),
    (0.0, 0.025),
    (0.6, 0.027),
    (0.622, 0.036),
    (0.655, 0.047),
    (0.688, 0.034),
    (0.71, 0.026),
    (0.735, 0.03),
    (0.79, 0.056),
]
STAFF_BANDS = [1, 0, 0, 1, 1, 1, 1, 1, 1]
STONE_AT, STONE_R, STONE_H = 0.83, 0.05, 0.075
N_CROWN = 12
CROWN = [(0.79, 0.056, 0.056), (0.875, 0.046, 0.06)]
CROWN_DIP = 0.065
CRYSTAL = [(-0.065, 0.0), (-0.03, 0.036), (0.035, 0.04), (STONE_H, 0.0)]


def staff():
    with bone('hand_r'):
        staff_parts()
        hand('right', STAFF_GRIP, STAFF_UP, R_WRIST - R_ELBOW)
    sleeve('right', R_SHOULDER, R_ELBOW, R_WRIST, STAFF_GRIP)
    top = STAFF_GRIP + (STONE_AT + STONE_H) * STAFF_UP
    hold('r', STAFF_GRIP, top, top + V(0, -0.1, 0))


def staff_parts():
    points, radii = [], []
    foot = -STAFF_GRIP.z / STAFF_UP.z
    for t, r in STAFF:
        if t is None:
            t = foot
        elif t == 'ferrule':
            t = foot + FERRULE
        points.append(STAFF_GRIP + t * STAFF_UP)
        radii.append(r)
    rings = [segment(p, p + STAFF_UP, [(0, r)], 6, 0)[0] for p, r in zip(points, radii)]
    rings[0] = [V(p.x, p.y, 0.0) for p in rings[0]]
    verts, faces, bands = loft(rings)
    face_mats = [STAFF_BANDS[b] for b in bands]
    part('staff', verts, faces, [M['staff'], M['trim']], face_mats, inside=nearest_on_polyline(points))

    (base_t, base_r, _), (tip_t, tip_r, low_r) = CROWN
    axis = STAFF_GRIP + base_t * STAFF_UP
    base = segment(STAFF_GRIP + base_t * STAFF_UP, STAFF_GRIP + tip_t * STAFF_UP, [(0, base_r)], N_CROWN, 0)[0]
    tips = segment(STAFF_GRIP + base_t * STAFF_UP, STAFF_GRIP + tip_t * STAFF_UP, [(1, tip_r)], N_CROWN, 0)[0]
    for i in range(1, N_CROWN, 2):
        tips[i] = base[i] + (tip_t - base_t - CROWN_DIP) * STAFF_UP + (low_r / base_r - 1) * (base[i] - axis)
    verts, faces, _ = loft([base, tips])
    part('crown', verts, faces, M['trim'], inside=nearest_on_line(STAFF_GRIP, STAFF_GRIP + STAFF_UP))

    centre = STAFF_GRIP + STONE_AT * STAFF_UP
    rings = segment(centre, centre + STAFF_UP, CRYSTAL, 6, 30)
    verts = [rings[0][0].lerp(rings[0][3], 0.5)] + rings[1] + rings[2] + [rings[3][0].lerp(rings[3][3], 0.5)]
    faces = [(0, 1 + (i + 1) % 6, 1 + i) for i in range(6)]
    faces += [(1 + i, 1 + (i + 1) % 6, 7 + (i + 1) % 6, 7 + i) for i in range(6)]
    faces += [(7 + i, 7 + (i + 1) % 6, 13) for i in range(6)]
    part('stone', verts, faces, M['stone'], inside=centre)


GLOBE_R = 0.066
CUP = [(0.0, 0.034), (0.016, 0.018), (0.03, 0.022), (0.044, 0.05), (0.056, 0.064)]
CUP_SEAT = 0.028
PALM = [(-0.05, 0.034, 0.016, 0.0), (0.0, 0.05, 0.022, 0.0), (0.048, 0.05, 0.02, 0.004),
        (0.078, 0.046, 0.016, 0.02), (0.098, 0.04, 0.012, 0.046)]
THUMB = ((-0.012, 0.03, 0.048), (0.03, 0.06, 0.07), 0.016)


def open_hand(palm, ahead, up, across):
    rings = []
    for t, w, d, lift in PALM:
        c = palm + t * ahead + lift * up
        rings.append([c + x * w * across + y * d * up for x, y in
                      ((1, 0), (0.6, 1), (-0.6, 1), (-1, 0), (-0.6, -1), (0.6, -1))])
    verts, faces, _ = loft(rings)
    last = (len(rings) - 1) * 6
    faces += [tuple(range(6)), tuple(range(last, last + 6))]
    part('palm', verts, faces, M['skin'], inside=nearest_on_polyline([palm - 0.05 * ahead, palm + 0.1 * ahead]))
    (a0, u0, c0), (a1, u1, c1), width = THUMB
    root = palm + a0 * ahead + u0 * up - c0 * across
    tip = palm + a1 * ahead + u1 * up - c1 * across
    strand('thumb-left', root, tip, width, -across, M['skin'], bulge=0.012, ridge=0.014)


def palantir():
    ahead = L_WRIST - L_ELBOW
    ahead = V(ahead.x, ahead.y, 0).normalized()
    up = V(0, 0, 1)
    across = ahead.cross(up)
    palm = L_WRIST + 0.045 * ahead
    sleeve('left', L_SHOULDER, L_ELBOW, L_WRIST, palm)
    with bone('hand_l'):
        open_hand(palm, ahead, up, across)
        foot = palm + 0.022 * up
        height = CUP[-1][0]
        tube('palantir-cup', foot, foot + height * up, [(h / height, r) for h, r in CUP], M['trim'], phase=30)
        globe = foot + (CUP_SEAT + GLOBE_R) * up
        lump('palantir', globe, GLOBE_R, M['palantir'], seed=3, rough=0.0, subdivisions=1, angles=(10, 20, 0))


CLIPS = robed(hanging(fit({
    'move': ('run', {'heavy': 0.2, 'stride': 0.4, 'lift': 0.2, 'lean': 8.0, 'off': 'steady'}),
    'attack': ('point', {}),
    'cast': ('hurl', {}),
    'stun': ('dazed', {}),
    'death': ('knees', {'slump': 0.8, 'dropped': True, 'behind': -0.06}),
}, pole='r', free=('attack', 'cast'), ahead=1.0)))
RIG = Rig(bones={'robe': ('root', 'robe_top', 'robe_foot'), 'beard': ('head', 'beard_root', 'beard_tip')}, clips=CLIPS)


def build(collar=None, cloak=None, stole_rows=STOLE):
    reset()
    make_materials()
    shoes()
    robe()
    cape()
    if collar is not None:
        collar()
    if cloak is not None:
        cloak()
    stole(stole_rows)
    built = set(bpy.context.scene.objects)
    face()
    hair(fall=collar is None)
    moustache()
    beard()
    stoop([o for o in bpy.context.scene.objects if o not in built], *HEAD_RAISE)
    staff()
    palantir()
    return RIG


def main():
    finish('saruman', rig=build())


if __name__ == '__main__':
    main()
