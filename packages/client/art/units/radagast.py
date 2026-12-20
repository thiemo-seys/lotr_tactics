import importlib
import math
import os
import sys
from itertools import pairwise

import bpy
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from clips import fit, robed
from kit import (
    BOOTS,
    EYES,
    LEATHER,
    WOOD,
    V,
    bent_tube,
    bone,
    box,
    cone,
    ellipse,
    finish,
    icosphere,
    loft,
    lump,
    material,
    mirror,
    nearest_on_polyline,
    part,
    reset,
    stoop,
    stooped,
    strand,
    team_material,
    trim_material,
)
from rig import Rig, hold, joint

gandalf = importlib.import_module('gandalf')
M = gandalf.M

ROBE = 0x7B6346
LINING = 0x5A4632
MOSS = 0x5F6A45
LEAVES = 0x76844F
HAIR = 0x9C8B76
SKIN = 0xD3A182
PLUMAGE = 0x9E9080
WING = 0x6E6152
BREAST = 0xE2D3B5
BEAK = 0x3B3129
SOLE = 0x261E19


def make_materials():
    M.update(
        team=team_material(),
        robe=material('robe', ROBE, roughness=0.9),
        lining=material('lining', LINING, roughness=0.95),
        moss=material('moss', MOSS, roughness=0.9),
        leaves=material('leaves', LEAVES, roughness=0.85),
        hair=material('hair', HAIR, roughness=0.9),
        skin=material('skin', SKIN, roughness=0.85),
        eyes=material('eyes', EYES, roughness=0.6),
        boots=material('boots', BOOTS, roughness=0.9),
        sole=material('sole', SOLE, roughness=0.95),
        leather=material('leather', LEATHER, roughness=0.85),
        wood=material('wood', WOOD, roughness=0.85),
        plumage=material('plumage', PLUMAGE, roughness=0.9),
        wing=material('wing', WING, roughness=0.9),
        breast=material('breast', BREAST, roughness=0.9),
        beak=material('beak', BEAK, roughness=0.6),
        trim=trim_material(),
    )


STOOP_FROM, STOOP_TO, STOOP = 0.6, 1.15, 0.06


def bent(point):
    return stooped(point, STOOP_FROM, STOOP_TO, STOOP)


def since(before):
    return [o for o in bpy.context.scene.objects if o not in before]


def carry(objects, offset):
    for obj in objects:
        obj.data.transform(Matrix.Translation(offset))


def tilt(objects, pivot, back, side=0.0):
    rotation = Matrix.Rotation(math.radians(side), 4, 'Y') @ Matrix.Rotation(math.radians(-back), 4, 'X')
    turning = Matrix.Translation(pivot) @ rotation @ Matrix.Translation(-pivot)
    for obj in objects:
        obj.data.transform(turning)


BIRD_RINGS = [(-0.044, 0.024, 0.026, 0.012), (-0.004, 0.043, 0.044, 0.0), (0.034, 0.036, 0.04, 0.01)]
BIRD_TAIL, BIRD_NECK = (-0.068, 0.014), (0.056, 0.03)
BIRD_SIDES = 6
BIRD_HEAD, BIRD_HEAD_R = (0.052, 0.044), 0.034
BIRD_FOLDED = [(0.03, 0.04, 0.022), (0.012, 0.049, -0.008), (-0.088, 0.021, 0.012), (-0.03, 0.035, 0.032)]
BIRD_TAIL_FAN = [(-0.05, 0.012, 0.014), (-0.05, -0.012, 0.014), (-0.12, -0.036, 0.052), (-0.104, 0.0, 0.034),
                 (-0.12, 0.036, 0.052)]
BIRD_SPREAD = [(0.026, 0.0, 0.0), (0.012, 0.06, 0.7), (-0.02, 0.112, 1.0), (-0.066, 0.084, 0.62),
               (-0.05, 0.05, 0.34), (-0.035, 0.0, 0.0)]
SPREAD_FACES = [(0, 1, 5), (1, 4, 5), (1, 2, 4), (2, 3, 4)]


def bird(name, seat, facing, size=1.0, wings=0.0, tilt_up=18.0):
    f = V(facing[0], facing[1], 0).normalized()
    u = V(0, 0, 1)
    s = f.cross(u)
    tip = Matrix.Rotation(math.radians(tilt_up), 3, s)
    centre = Vector(seat) + 0.044 * size * u

    def at(a, w, h):
        return centre + tip @ (size * (a * f + w * s + h * u))

    rings = []
    for a, w, h, lift in BIRD_RINGS:
        rings.append([at(a, w * math.cos(t), lift + h * math.sin(t))
                      for t in (math.radians(90 + 360 * k / BIRD_SIDES) for k in range(BIRD_SIDES))])
    verts, faces, _ = loft(rings)
    n, last = BIRD_SIDES, (len(rings) - 1) * BIRD_SIDES
    verts += [at(BIRD_TAIL[0], 0, BIRD_TAIL[1]), at(BIRD_NECK[0], 0, BIRD_NECK[1])]
    faces += [(i, (i + 1) % n, len(verts) - 2) for i in range(n)]
    faces += [(last + i, last + (i + 1) % n, len(verts) - 1) for i in range(n)]
    ahead, up = tip @ f, tip @ u
    middle = at(0, 0, 0)
    face_mats = []
    for face in faces:
        c = sum((verts[i] for i in face), Vector()) / len(face) - middle
        face_mats.append(1 if c.dot(ahead) > -0.01 * size and c.dot(up) < 0.004 * size else 0)
    part(f'{name}-body', verts, faces, [M['plumage'], M['breast']], face_mats, inside=middle)

    head = at(BIRD_HEAD[0], 0, BIRD_HEAD[1])
    unit, faces = icosphere(0)
    radius = BIRD_HEAD_R * size
    verts = [head + radius * (tip @ (p.x * f + p.y * s + p.z * u)) for p in unit]
    face_mats = []
    for face in faces:
        c = sum((unit[i] for i in face), Vector()) / 3
        face_mats.append(1 if c.x > 0.3 and c.z < -0.15 else 0)
    part(f'{name}-head', verts, faces, [M['plumage'], M['breast']], face_mats, inside=head)
    for k in (-1, 1):
        look = (tip @ (0.45 * f + k * 0.85 * s + 0.25 * u)).normalized()
        face = max(faces, key=lambda fc: (sum((verts[i] for i in fc), Vector()) / 3 - head).normalized().dot(look))
        corners = [verts[i] for i in face]
        mid = sum(corners, Vector()) / 3
        eye = [mid.lerp(p, 0.32) + 0.0015 * look for p in corners]
        part(f'{name}-eye-{k}', eye, [(0, 1, 2)], M['eyes'], outward=look)
    cone(f'{name}-beak', head + 0.026 * size * (tip @ f), head + size * (tip @ (0.066 * f - 0.006 * u)),
         0.014 * size, M['beak'], n=4, phase=45, back=None)

    verts = [at(a, w, h) for a, w, h in BIRD_TAIL_FAN]
    part(f'{name}-tail', verts, [(0, 1, 3), (1, 2, 3), (0, 3, 4)], M['wing'], outward=up - 0.4 * ahead)

    for k in (-1, 1):
        if wings > 0:
            verts = [at(a, k * (0.03 + w), 0.026 + lift * wings / size) for a, w, lift in BIRD_SPREAD]
            part(f'{name}-wing-{k}', verts, SPREAD_FACES, M['wing'], outward=k * (tip @ s))
        else:
            verts = [at(a, k * w, h) for a, w, h in BIRD_FOLDED]
            part(f'{name}-wing-{k}', verts, [(0, 1, 2, 3)], M['wing'], outward=k * (tip @ s))


RIGHT_ANKLE, RIGHT_YAW = V(-0.105, -0.16, 0.10), -14
LEFT_ANKLE, LEFT_YAW = V(0.11, -0.14, 0.10), 10
BOOT_RINGS = [
    (0.0, [(0.076, -0.02), (0.064, 0.07), (0.06, -0.146)]),
    (0.024, [(0.077, -0.018), (0.065, 0.07), (0.061, -0.142)]),
    (0.066, [(0.075, -0.01), (0.064, 0.068), (0.056, -0.108)]),
    (0.13, [(0.07, 0.0), (0.06, 0.066), (0.054, -0.06)]),
]
SOLE_BAND = 0
HIP_X, HIP_Z, KNEE_AHEAD = 0.09, 0.62, 0.025


def boot(name, ankle, yaw):
    s = 'r' if ankle.x < 0 else 'l'
    turn = Matrix.Rotation(math.radians(yaw), 3, 'Z')
    at = V(ankle.x, ankle.y, 0)
    rings = []
    for z, (side, heel, toe) in BOOT_RINGS:
        outline = [side, heel, (-heel[0], heel[1]), (-side[0], side[1]), (-toe[0], toe[1]), toe]
        rings.append([at + turn @ V(x, y, z) for x, y in outline])
    verts, faces, bands = loft(rings)
    face_mats = [1 if b == SOLE_BAND else 0 for b in bands]
    with bone(f'foot_{s}'):
        part(name, verts, faces, [M['boots'], M['sole']], face_mats, inside=at + V(0, 0, 0.07))
    hip = V(math.copysign(HIP_X, ankle.x), 0.0, HIP_Z)
    joint(f'hip_{s}', hip)
    joint(f'knee_{s}', hip.lerp(ankle, 0.5) + KNEE_AHEAD * (turn @ V(0, -1, 0)))
    joint(f'ankle_{s}', ankle)
    joint(f'toe_{s}', at + turn @ V(0, -0.13, 0.025))


N_ROBE = 14
SKIRT = [
    (0.72, 0.19, 0.166, 0.0, 0.0),
    (0.5, 0.222, 0.196, 0.006, 0.012),
    (0.27, 0.246, 0.22, 0.012, 0.016),
]
HEM = [
    (0.36, 0.238, 0.213, 0.012, 0.014),
    (0.14, 0.27, 0.244, 0.016, 0.026),
    (0.0, 0.288, 0.262, 0.02, 0.036),
]
HEM_RAGS = [0.0, 0.03, 0.0, 0.012, 0.0, 0.026, 0.0, 0.016, 0.0, 0.032, 0.0, 0.01, 0.0, 0.022]
OUTER = [HEM[2], HEM[1], HEM[0], SKIRT[1], SKIRT[0]]
ROBE_TOP, ROBE_FOOT = V(0, 0.012, 0.36), V(0, 0.02, 0.0)

CHEST = [(0.70, 0.2, 0.172, 0.0), (0.86, 0.218, 0.18, 0.004), (1.02, 0.22, 0.156, 0.012)]
N_CHEST = 8
PELVIS, WAIST = V(0, 0.0, 0.62), V(0, 0.1, 0.74)
PATCH_SKIRT, PATCH_HEM = N_ROBE + 11, 4
PATCH = [(0.12, 0.32), (0.88, 0.28), (0.84, 0.66), (0.16, 0.7)]


def skirt_at(z, degrees, out=0.0):
    for (z0, rx0, ry0, cy0, p0), (z1, rx1, ry1, cy1, p1) in pairwise(OUTER):
        if z0 <= z <= z1:
            t = (z - z0) / (z1 - z0)
            rx, ry, cy, pleat = rx0 + t * (rx1 - rx0), ry0 + t * (ry1 - ry0), cy0 + t * (cy1 - cy0), p0 + t * (p1 - p0)
    a = math.radians(degrees)
    return V((rx + pleat + out) * math.cos(a), cy + (ry + pleat + out) * math.sin(a), z)


def pleated(z, rx, ry, cy, pleat, rags=None):
    ring = []
    for i in range(N_ROBE):
        a = math.tau * i / N_ROBE
        k = pleat if i % 2 else -0.3 * pleat
        ring.append(V((rx + k) * math.cos(a), cy + (ry + k) * math.sin(a), z + (rags[i] if rags else 0.0)))
    return ring


def patch(name, verts, faces, index, mat):
    corners = [verts[i] for i in faces[index]]
    centre = sum(corners, Vector()) / len(corners)
    normal = (corners[2] - corners[0]).cross(corners[3] - corners[1]).normalized()
    if normal.dot(centre - V(0, 0.01, centre.z)) < 0:
        normal = -normal
    a, b, c, d = corners
    points = [a.lerp(b, u).lerp(d.lerp(c, u), v) + 0.004 * normal for u, v in PATCH]
    part(name, points, [(0, 1, 2, 3)], mat, outward=normal)


def robe():
    with bone('spine'):
        verts, faces, _ = loft([ellipse(0, cy, z, rx, ry, N_CHEST, 22.5) for z, rx, ry, cy in CHEST])
        part('robe', verts, faces, M['robe'], inside=lambda c: V(0, 0.01, c.z))
    joint('pelvis', PELVIS)
    joint('waist', WAIST)

    with bone('robe'):
        rings = [pleated(*level, rags=HEM_RAGS if k == len(HEM) - 1 else None) for k, level in enumerate(HEM)]
        verts, faces, _ = loft(rings)
        part('robe-hem', verts, faces, M['robe'], inside=lambda c: V(0, 0.01, c.z))
        patch('patch-hem', verts, faces, PATCH_HEM, M['lining'])
    with bone('hips'):
        verts, faces, _ = loft([pleated(*level) for level in SKIRT])
        part('skirt', verts, faces, M['robe'], inside=lambda c: V(0, 0.01, c.z))
        patch('patch-skirt', verts, faces, PATCH_SKIRT, M['moss'])
    joint('robe_top', ROBE_TOP)
    joint('robe_foot', ROBE_FOOT)


N_SASH = 12
SASH = [(0.675, 0.212, 0.19, 0.0), (0.74, 0.226, 0.202, 0.006), (0.805, 0.214, 0.186, 0.0)]
KNOT = 212
SASH_ENDS = [
    (-5, 0.43, 7),
    (9, 0.5, 6),
]
SASH_LEVELS = 4
RING_ANGLE, RING = 232, (0.034, 0.016)


def sash_ring(z, rx, ry, ridge):
    ring = []
    for i in range(N_SASH):
        a = math.tau * (i + 0.5) / N_SASH
        k = ridge if i % 2 else -0.5 * ridge
        ring.append(V((rx + k) * math.cos(a), (ry + k) * math.sin(a), z + (0.004 if i % 2 else 0.0)))
    return ring


def flat_ring(name, centre, out, up, outer, inner):
    out = out.normalized()
    up = (up - up.dot(out) * out).normalized()
    across = up.cross(out)
    corners = [(1, 1), (-1, 1), (-1, -1), (1, -1)]
    verts = [centre + outer * (a * across + b * up) for a, b in corners]
    verts += [centre + inner * (a * across + b * up) for a, b in corners]
    faces = [(i, (i + 1) % 4, 4 + (i + 1) % 4, 4 + i) for i in range(4)]
    part(name, verts, faces, M['trim'], outward=out)


def sash():
    a = math.radians(KNOT)
    out = V(math.cos(a), math.sin(a), 0)
    _, rx, ry, _ = SASH[1]
    knot = V(rx * math.cos(a), ry * math.sin(a), 0.742) + 0.016 * out
    with bone('hips'):
        verts, faces, _ = loft([sash_ring(*level) for level in SASH])
        part('sash', verts, faces, M['team'], inside=lambda c: V(0, 0.01, c.z))
        lump('sash-knot', knot, (0.046, 0.036, 0.04), M['team'], seed=5, rough=0.12, angles=(0, 0, KNOT))
        for k, (turn, bottom, half) in enumerate(SASH_ENDS):
            levels = []
            for j in range(SASH_LEVELS):
                t = j / (SASH_LEVELS - 1)
                z = 0.71 + t * (bottom - 0.71)
                middle = KNOT + turn * t
                fork = 0.03 if j == SASH_LEVELS - 1 else 0.0
                out_here = 0.016 + 0.01 * t
                levels.append([
                    skirt_at(z, middle - half, out_here),
                    skirt_at(z + fork, middle, out_here + 0.008),
                    skirt_at(z, middle + half, out_here),
                ])
            verts, faces, _ = loft(levels, closed=False)
            part(f'sash-end-{k}', verts, faces, M['team'], outward=out)

        r = math.radians(RING_ANGLE)
        _, rx, ry, ridge = SASH[1]
        normal = V(math.cos(r) / rx, math.sin(r) / ry, 0).normalized()
        centre = V((rx + ridge) * math.cos(r), (ry + ridge) * math.sin(r), 0.742) + 0.006 * normal
        flat_ring('sash-ring', centre, normal, V(0, 0, 1), *RING)


def pouch():
    a = math.radians(140)
    out = V(math.cos(a), math.sin(a), 0)
    along = V(-math.sin(a), math.cos(a), 0)
    up = V(0, 0, 1)
    centre = skirt_at(0.6, 140, 0.026)
    with bone('hips'):
        box('pouch', centre, [out, along, up], (0.03, 0.058, 0.062), M['leather'], 0.72)
        face = centre + 0.033 * out
        verts = [face + 0.044 * along + 0.0446 * up, face - 0.044 * along + 0.0446 * up,
                 face - 0.044 * along + 0.004 * up, face - 0.026 * up, face + 0.044 * along + 0.004 * up]
        part('pouch-flap', verts, [(0, 1, 2, 3, 4)], M['boots'], outward=out)
        clasp = face - 0.013 * up
        cone('pouch-clasp', clasp - 0.002 * out, clasp + 0.018 * out, 0.023, M['trim'], n=4, back=None)
        top = centre + 0.02 * out + 0.062 * up
        verts = [top - 0.016 * along, top + 0.016 * along, top + 0.016 * along + 0.07 * up + 0.012 * out,
                 top - 0.016 * along + 0.07 * up + 0.012 * out]
        part('pouch-strap', verts, [(0, 1, 2, 3)], M['leather'], outward=out)


N_MANTLE = 16
MANTLE = [
    ((0.925, 0.9, 0.895), 0.31, 0.24, 0.025, 0.022, 0.02),
    ((1.02, 1.035, 1.06), 0.285, 0.21, 0.02, 0.01, 0.0),
    ((1.13, 1.15, 1.175), 0.13, 0.12, 0.02, 0.0, 0.0),
]
TONGUES = [0.065, 0.05, 0.072, 0.056, 0.068, 0.052, 0.07, 0.058]
TONGUE_OUT = 0.02


def mantle_rings():
    rings = []
    for (front, side, back), rx, ry, cy, fold, dip in MANTLE:
        ring = []
        for i in range(N_MANTLE):
            a = math.tau * i / N_MANTLE
            s = math.sin(a)
            z = side + (back - side) * s if s > 0 else side + (front - side) * -s
            ridge = i % 2
            k = 1 + (fold / ry if ridge else -0.3 * fold / ry)
            ring.append(V(k * rx * math.cos(a), cy + k * ry * s, z - (dip if ridge else 0.0)))
        rings.append(ring)
    return rings


def mantle():
    rings = mantle_rings()
    verts, faces, _ = loft(rings)
    hem = rings[0]
    for k, i in enumerate(range(1, N_MANTLE, 2)):
        mid = hem[i]
        out = V(mid.x, mid.y - 0.025, 0).normalized()
        verts.append(mid + TONGUE_OUT * out - V(0, 0, TONGUES[k]))
        tip = len(verts) - 1
        faces += [(i - 1, i, tip), (i, (i + 1) % N_MANTLE, tip)]
    with bone('spine'):
        part('mantle', verts, faces, M['moss'], inside=V(0, 0.02, 0.95))


HEAD = V(0, 0, 1.33)
NECK, CROWN_TOP = V(0, 0.015, 1.15), V(0, 0.0, 1.46)
SKULL = [
    (1.226, [(0, -0.136), (0.044, -0.128), (0.088, -0.1), (0.112, -0.035), (0.11, 0.06), (0, 0.118)]),
    (1.285, [(0, -0.148), (0.05, -0.142), (0.104, -0.114), (0.13, -0.032), (0.128, 0.07), (0, 0.14)]),
    (1.336, [(0, -0.158), (0.044, -0.126), (0.096, -0.12), (0.134, -0.03), (0.133, 0.075), (0, 0.15)]),
    (1.384, [(0, -0.155), (0.05, -0.152), (0.102, -0.132), (0.136, -0.03), (0.134, 0.077), (0, 0.152)]),
    (1.428, [(0, -0.133), (0.05, -0.128), (0.098, -0.11), (0.13, -0.02), (0.128, 0.075), (0, 0.144)]),
    (1.468, [(0, -0.09), (0.046, -0.086), (0.082, -0.068), (0.102, -0.01), (0.1, 0.06), (0, 0.108)]),
]
SKULL_TOP = V(0, 0.01, 1.49)
FACE_QUADS = {0, 1, 2, 7, 8, 9}
SKIN_QUADS = [FACE_QUADS, FACE_QUADS, FACE_QUADS, FACE_QUADS, {0, 1, 8, 9}]


def skull_rings():
    return [gandalf.head_ring(z, half) for z, half in SKULL]


def face():
    with bone('head'):
        skull()
        features()


def skull():
    rings = skull_rings()
    n = len(rings[0])
    verts, faces, bands = loft(rings)
    face_mats = [0 if k % n in SKIN_QUADS[b] else 1 for k, b in enumerate(bands)]
    apex, last = len(verts), (len(rings) - 1) * n
    verts.append(SKULL_TOP)
    faces += [(last + i, last + (i + 1) % n, apex) for i in range(n)]
    face_mats += [1] * n
    part('head', verts, faces, [M['skin'], M['hair']], face_mats, inside=V(0, 0.0, 1.32))


EYE = [(0.032, 1.341), (0.058, 1.35), (0.086, 1.342), (0.06, 1.33)]
LID = [(0.03, 1.334, 0.002), (0.088, 1.335, 0.002), (0.06, 1.32, 0.006)]
NOSE = dict(top=V(0, -0.152, 1.386), bridge=V(0, -0.18, 1.356), hump=V(0, -0.204, 1.322),
            tip=V(0, -0.236, 1.28), ball=V(0.026, -0.222, 1.272), under=V(0, -0.196, 1.252),
            wing=V(0.044, -0.172, 1.262), cheek=V(0.024, -0.156, 1.33))
BROW = [
    [(0.012, -0.16, 1.398), (0.012, -0.216, 1.374), (0.012, -0.164, 1.35)],
    [(0.088, -0.148, 1.412), (0.092, -0.21, 1.394), (0.09, -0.144, 1.356)],
]
BROW_TIP = (0.172, -0.16, 1.392)
BROW_TUFTS = [((0.05, -0.214, 1.39), (0.13, -0.206, 1.43), 0.022), ((0.11, -0.19, 1.4), (0.19, -0.15, 1.418), 0.02)]


def features():
    front = gandalf.front_triangles(skull_rings())
    for s in (-1, 1):
        corners = [gandalf.on_front(front, s * x, z, 0.004) for x, z in EYE]
        part(f'eye-{s}', corners, [(0, 1, 2, 3)], M['eyes'], outward=V(0, -1, 0))
        lid = [gandalf.on_front(front, s * x, z, lift) for x, z, lift in LID]
        part(f'lid-{s}', lid, [(0, 1, 2)], M['skin'], outward=V(0, -1, 0.4))
        brow(s)
    nose()


def nose():
    n = NOSE
    left = [n['top'], n['bridge'], n['hump'], n['tip'], n['under'], n['wing'], n['cheek'], n['ball']]
    verts = left + [mirror(n['wing']), mirror(n['cheek']), mirror(n['ball'])]
    top, bridge, hump, tip, under, wing, cheek, ball, wing_r, cheek_r, ball_r = range(11)
    faces = []
    for w, c, b in ((wing, cheek, ball), (wing_r, cheek_r, ball_r)):
        faces += [(top, c, bridge), (bridge, c, hump), (c, w, hump), (hump, w, b), (hump, b, tip), (b, w, under),
                  (tip, b, under)]
    part('nose', verts, faces, M['skin'], inside=V(0, -0.14, 1.3))


def brow(s):
    inner = [V(s * x, y, z) for x, y, z in BROW[0]]
    middle = [V(s * x, y, z) for x, y, z in BROW[1]]
    tip = V(s * BROW_TIP[0], BROW_TIP[1], BROW_TIP[2])
    verts = inner + middle + [tip]
    faces = [(0, 1, 4, 3), (1, 2, 5, 4), (2, 0, 3, 5), (3, 4, 6), (4, 5, 6), (5, 3, 6), (0, 2, 1)]
    part(f'brow-{s}', verts, faces, M['hair'], inside=sum(verts, Vector()) / len(verts))
    for k, (root, end, width) in enumerate(BROW_TUFTS):
        strand(f'brow-tuft-{s}-{k}', V(s * root[0], root[1], root[2]), V(s * end[0], end[1], end[2]), width,
               V(s * 0.3, -1, 0.5), M['hair'], bulge=0.006, ridge=0.008)


TACHE = [
    [(0.008, -0.206, 1.258), (0.008, -0.222, 1.24), (0.008, -0.19, 1.23)],
    [(0.068, -0.2, 1.238), (0.072, -0.226, 1.212), (0.068, -0.19, 1.198)],
]
TACHE_TIP = (0.124, -0.204, 1.15)
TACHE_LOCK = ((0.03, -0.228, 1.234), (0.092, -0.226, 1.152), 0.018)


def moustache():
    with bone('head'):
        for s in (-1, 1):
            root = [V(s * x, y, z) for x, y, z in TACHE[0]]
            middle = [V(s * x, y, z) for x, y, z in TACHE[1]]
            verts = root + middle + [V(s * TACHE_TIP[0], TACHE_TIP[1], TACHE_TIP[2])]
            faces = [(0, 1, 4, 3), (1, 2, 5, 4), (2, 0, 3, 5), (3, 4, 6), (4, 5, 6), (5, 3, 6)]
            part(f'moustache-{s}', verts, faces, M['hair'], inside=sum(verts, Vector()) / len(verts))
            root, end, width = TACHE_LOCK
            strand(f'moustache-lock-{s}', V(s * root[0], root[1], root[2]), V(s * end[0], end[1], end[2]), width,
                   V(s * 0.4, -1, 0.1), M['hair'], bulge=0.008, ridge=0.006)


HAIR_FALL = (50, 13, [
    (1.45, 0.13, 0.136, 0.012, 0.0, 0.0),
    (1.3, 0.168, 0.17, 0.016, 0.014, 0.0),
    (1.13, 0.184, 0.176, 0.045, 0.018, 0.06),
])
HAIR_SHAG = (64, 11, [
    (1.44, 0.144, 0.15, 0.012, 0.0, 0.0),
    (1.27, 0.184, 0.186, 0.02, 0.016, 0.045),
])
SIDE_LOCKS = [
    (V(0.12, -0.085, 1.38), V(0.19, -0.065, 1.14), 0.03, 0.03),
    (V(0.14, -0.03, 1.4), V(0.205, -0.005, 1.12), 0.034, 0.035),
    (V(0.13, 0.05, 1.4), V(0.2, 0.09, 1.1), 0.034, 0.03),
]
BACK_LOCKS = [
    (V(0.0, 0.17, 1.4), V(0.0, 0.25, 1.06), 0.04, 0.02),
    (V(0.085, 0.15, 1.4), V(0.13, 0.225, 1.07), 0.036, 0.02),
]


def hair():
    with bone('head'):
        gandalf.hair_layer('hair-fall', HAIR_FALL)
        gandalf.hair_layer('hair-shag', HAIR_SHAG)
        for s in (-1, 1):
            for k, (root, tip, width, bulge) in enumerate(SIDE_LOCKS):
                strand(f'lock-{s}-{k}', V(s * root.x, root.y, root.z), V(s * tip.x, tip.y, tip.z), width,
                       V(s * 0.9, -0.4, 0.1), M['hair'], bulge=bulge)
        for k, (root, tip, width, bulge) in enumerate(BACK_LOCKS):
            for s in ((1,) if root.x == 0 else (-1, 1)):
                strand(f'back-lock-{k}-{s}', V(s * root.x, root.y, root.z), V(s * tip.x, tip.y, tip.z), width,
                       V(s * 0.3, 1, 0), M['hair'], bulge=bulge)
    joint('neck', NECK)
    joint('crown', CROWN_TOP)


BEARD = [
    [(0.135, -0.07, 1.31), (0.132, -0.1, 1.272), (0.118, -0.126, 1.246), (0.08, -0.144, 1.232),
     (0.04, -0.152, 1.225), (0.0, -0.154, 1.222)],
    [(0.188, -0.08, 1.14), (0.184, -0.14, 1.13), (0.16, -0.19, 1.12), (0.11, -0.218, 1.112),
     (0.055, -0.234, 1.108), (0.0, -0.238, 1.105)],
    [(0.16, -0.12, 0.97), (0.156, -0.178, 0.962), (0.14, -0.218, 0.956), (0.095, -0.238, 0.952),
     (0.045, -0.25, 0.948), (0.0, -0.255, 0.945)],
    [(0.09, -0.13, 0.85), (0.088, -0.162, 0.84), (0.075, -0.19, 0.832), (0.05, -0.206, 0.826),
     (0.025, -0.213, 0.822), (0.0, -0.216, 0.82)],
]
BEARD_RIDGE = 0.008
BEARD_RAGGED = 0.032
BEARD_LOCKS = [
    (V(0.07, -0.236, 1.06), V(0.06, -0.22, 0.83), 0.028, 0.012),
    (V(0.13, -0.2, 1.07), V(0.1, -0.19, 0.86), 0.026, 0.01),
]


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
    with bone('head'):
        verts, faces, _ = loft([beard_ring(level, k) for k, level in enumerate(BEARD)], closed=False)
        part('beard', verts, faces, M['hair'], inside=lambda c: V(0, -0.05, c.z))
        for k, (root, tip, width, bulge) in enumerate(BEARD_LOCKS):
            for s in (-1, 1):
                strand(f'beard-lock-{k}-{s}', V(s * root.x, root.y, root.z), V(s * tip.x, tip.y, tip.z), width,
                       V(s * 0.3, -1, 0), M['hair'], bulge=bulge)


BRIM_Z = 1.45
N_BRIM = 14
BRIM = [(0.145, 0.0, 0.0), (0.218, -0.017, 0.28), (0.288, -0.04, 0.64), (0.345, -0.062, 1.0)]
BRIM_WAVE = (-0.012, 0.016)
HAT_TILT, HAT_SIDE = 6, -4
N_CROWN = 10
CROWN = [
    (-0.015, 0.153, 0.151, 0.0, 0.0, 0.0),
    (0.036, 0.158, 0.156, 0.0, 0.0, 0.0),
    (0.039, 0.151, 0.149, 0.0, 0.0, 0.0),
    (0.1, 0.157, 0.153, -0.008, 0.006, 0.01),
    (0.148, 0.124, 0.12, -0.02, 0.012, 0.018),
    (0.171, 0.072, 0.07, -0.028, 0.015, 0.006),
]
HATBAND_BANDS = {0, 1}
HAT_TOP = V(-0.032, 0.016, BRIM_Z + 0.182)
BROOCH_Z = 0.012


def droop(a):
    front = -math.sin(a)
    return 0.06 * max(front, 0.0) ** 2 - 0.05 * (1 - abs(front)) - 0.07 * max(-front, 0.0)


def hat():
    with bone('head'):
        felt()


def felt():
    rings = []
    for r, dz, share in BRIM:
        ring = []
        for i in range(N_BRIM):
            a = math.tau * (i + 0.5) / N_BRIM
            wave = BRIM_WAVE[i % 2] * share ** 2
            ring.append(V(r * math.cos(a), r * math.sin(a), BRIM_Z + dz + droop(a) * share + wave))
        rings.append(ring)
    verts, faces, _ = loft(rings)
    part('brim', verts, faces, M['team'], outward=V(0, 0, 1))

    rings = []
    for dz, rx, ry, cx, cy, dent in CROWN:
        ring = []
        for i in range(N_CROWN):
            a = math.radians(18) + math.tau * i / N_CROWN
            p = V(cx + rx * math.cos(a), cy + ry * math.sin(a), BRIM_Z + dz)
            if i == 7:
                p.y += dent
            ring.append(p)
        rings.append(ring)
    verts, faces, bands = loft(rings)
    face_mats = [1 if b in HATBAND_BANDS else 0 for b in bands]
    apex = len(verts)
    verts.append(HAT_TOP)
    last = (len(CROWN) - 1) * N_CROWN
    faces += [(last + i, last + (i + 1) % N_CROWN, apex) for i in range(N_CROWN)]
    face_mats += [0] * N_CROWN
    axis = [V(cx, cy, BRIM_Z + dz) for dz, _, _, cx, cy, _ in CROWN] + [HAT_TOP]
    part('crown', verts, faces, [M['team'], M['moss']], face_mats, inside=nearest_on_polyline(axis))

    base = V(0, -CROWN[1][2] - 0.002, BRIM_Z + BROOCH_Z)
    cone('hat-brooch', base, base - V(0, 0.016, 0), 0.022, M['trim'], n=6, phase=30, back=None)

    bird('bird-hat', HAT_TOP - V(0, 0, 0.012), (1.0, 0.12), size=1.5)


L_SHOULDER, L_ELBOW, L_WRIST = V(0.205, 0.0, 1.02), V(0.33, 0.01, 0.85), V(0.405, -0.105, 0.932)
R_SHOULDER, R_ELBOW, R_WRIST = V(-0.205, 0.0, 1.02), V(-0.345, 0.03, 0.88), V(-0.43, -0.13, 1.03)
R_FIST = V(-0.45, -0.175, 1.05)


def perch(reach=None, perched=None):
    elbow, wrist, fist = reach or (R_ELBOW, R_WRIST, R_FIST)
    ahead = (fist - elbow).normalized()
    up = (V(0, 0, 1) - ahead.z * ahead).normalized()
    gandalf.arm('right', bent(R_SHOULDER), elbow, wrist, fist, up)
    top = fist + 0.056 * up
    if perched is not None:
        perched(top)
        return
    seat = top - V(0, 0, 0.01)
    with bone('bird'):
        bird('bird-hand', seat, (0.9, 0.2), size=1.6)
    joint('bird_seat', seat)
    joint('bird_top', seat + V(0, 0, 0.12))


STAFF_GRIP = V(0.43, -0.15, 0.955)
STAFF_UP = V(0.07, 0.03, 1.0).normalized()
STAFF = [
    (None, 0.027, V(0, 0, 0)),
    ('ferrule', 0.031, V(0, 0, 0)),
    (-0.6, 0.034, V(-0.012, 0.004, 0)),
    (-0.3, 0.029, V(-0.022, 0.006, 0)),
    (0.0, 0.031, V(0.0, 0.0, 0)),
    (0.17, 0.035, V(0.012, -0.004, 0)),
    (0.38, 0.026, V(-0.026, 0.014, 0)),
    (0.5, 0.035, V(0.011, -0.003, 0)),
    (0.56, 0.035, V(0.03, -0.012, 0)),
    (0.70, 0.022, V(0, 0, 0)),
]
STAFF_BANDS = [1, 0, 0, 0, 0, 0, 0, 1, 0]
FERRULE = 0.07
STAFF_TWIST = 22
SHOOT = [V(0, 0, 0), V(0.05, -0.008, 0.045), V(0.1, -0.015, 0.075)]

LEAVES_OUT = [
    ('clump', 0.11, 20, 0.35),
    ('clump', 0.11, 80, 0.1),
    ('clump', 0.11, 140, 0.3),
    ('clump', 0.11, 200, 0.2),
    ('clump', 0.11, 255, 0.45),
    ('clump', 0.1, 320, 0.15),
    ('tuft', 0.068, -30, 0.5),
    ('tuft', 0.068, 70, 0.2),
    ('tuft', 0.064, 170, 0.4),
]
IVY = [(0.26, 40, 0.05), (0.33, 200, 0.045), (0.43, 110, 0.05)]


def leaf(name, base, tip, width=0.034):
    along = tip - base
    side = along.cross(V(0, 0, 1)).normalized()
    lift = side.cross(along).normalized()
    if lift.z < 0:
        lift = -lift
    mid = base.lerp(tip, 0.42)
    verts = [base, mid + width * side + 0.012 * lift, tip, mid - width * side + 0.012 * lift]
    part(name, verts, [(0, 1, 2), (0, 2, 3)], M['leaves'], outward=lift)


def staff_stations():
    stations = []
    foot = -STAFF_GRIP.z / STAFF_UP.z
    for t, r, kink in STAFF:
        if t is None:
            t = foot
        elif t == 'ferrule':
            t = foot + FERRULE
        stations.append((STAFF_GRIP + t * STAFF_UP + kink, r))
    return stations


def staff():
    with bone('hand_l'):
        top = branch()
    gandalf.arm('left', bent(L_SHOULDER), L_ELBOW, L_WRIST, STAFF_GRIP, STAFF_UP)
    hold('l', STAFF_GRIP, top, top + V(0, -0.1, 0))


def branch():
    stations = staff_stations()
    rings = gandalf.rod_rings(stations, 5, STAFF_TWIST)
    rings[0] = [V(p.x, p.y, 0.0) for p in rings[0]]
    verts, faces, bands = loft(rings)
    face_mats = [STAFF_BANDS[b] for b in bands]
    axis = [p for p, _ in stations]
    part('staff', verts, faces, [M['wood'], M['trim']], face_mats, inside=nearest_on_polyline(axis))

    top = STAFF_GRIP + STAFF[-1][0] * STAFF_UP
    fork = stations[-2][0]
    clump = top + 0.03 * STAFF_UP
    lump('leaves', clump, (0.125, 0.115, 0.095), M['leaves'], seed=7, rough=0.22)
    shoot = [fork + p for p in SHOOT]
    bent_tube('shoot', shoot, [0.02, 0.017, 0.013], M['wood'], n=4)
    tuft = shoot[-1] + V(0.025, 0, 0.015)
    lump('leaves-shoot', tuft, (0.078, 0.072, 0.062), M['leaves'], seed=11, rough=0.22)
    for k, (centre, reach, degrees, dip) in enumerate(LEAVES_OUT):
        c = clump if centre == 'clump' else tuft
        a = math.radians(degrees)
        out = V(math.cos(a), math.sin(a), -dip).normalized()
        leaf(f'leaf-{k}', c + 0.6 * reach * out, c + (reach + 0.075) * out)
    for k, (t, degrees, length) in enumerate(IVY):
        a = math.radians(degrees)
        out = V(math.cos(a), math.sin(a), -0.3).normalized()
        base = STAFF_GRIP + t * STAFF_UP + 0.024 * out
        leaf(f'ivy-{k}', base, base + length * out, width=0.018)

    bird('bird-staff', clump + V(0, 0, 0.07), (-0.55, -0.8), size=1.45, wings=0.11)
    return top


CLIPS = robed(fit({
    'move': ('run', {'hand': 'l', 'heavy': 0.2, 'stride': 0.4, 'lift': 0.2, 'lean': 8.0, 'off': 'steady'}),
    'attack': ('point', {'hand': 'l'}),
    'cast': ('flock', {'hand': 'l'}),
    'stun': ('dazed', {'hand': 'l'}),
    'death': ('knees', {'hand': 'l', 'slump': 0.8, 'dropped': True, 'behind': -0.06}),
}, pole='l', free=('attack', 'cast'), ahead=1.0, between=True))
RIG = Rig(bones={'robe': ('root', 'robe_top', 'robe_foot'), 'bird': ('hand_r', 'bird_seat', 'bird_top')}, clips=CLIPS)


def build(badger=None, reach=None, perched=None):
    reset()
    make_materials()
    boot('boot-right', RIGHT_ANKLE, RIGHT_YAW)
    boot('boot-left', LEFT_ANKLE, LEFT_YAW)

    before = set(bpy.context.scene.objects)
    robe()
    sash()
    pouch()
    mantle()
    hair()
    face()
    moustache()
    stoop(since(before), STOOP_FROM, STOOP_TO, STOOP)

    before = set(bpy.context.scene.objects)
    beard()
    carry(since(before), V(0, -STOOP, 0))

    before = set(bpy.context.scene.objects)
    hat()
    hat_parts = since(before)
    tilt(hat_parts, HEAD, HAT_TILT, HAT_SIDE)
    carry(hat_parts, V(0, -STOOP, 0))

    staff()
    perch(reach, perched)
    if badger is not None:
        badger()
    return RIG


def main():
    finish('radagast', rig=build())


if __name__ == '__main__':
    main()
