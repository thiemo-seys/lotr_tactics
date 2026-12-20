import math
import os
import sys
from collections import namedtuple
from itertools import pairwise

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from clips import fit
from kit import (
    BOOTS,
    EYES,
    LEATHER,
    STEEL,
    V,
    bone,
    box,
    cone,
    ellipse,
    finish,
    frame,
    loft,
    material,
    mirror,
    nearest_on_polyline,
    on_surface,
    part,
    path_rings,
    reset,
    segment,
    strand,
    team_material,
    trim_material,
    tube,
    turn,
    wind,
)
from rig import Rig, hold, joint

SKIN = 0xD4A07E
HAIR = 0x2E2722
TUNIC = 0x4F5C3C
BUCKSKIN = 0x6B5540
MASK = 0x6F7D52
GAUNTLET = 0x5C6B44
BOW = 0xAD8656
FEATHER = 0xC6CEA0
LINING = 0x3E4632
STRAP = 0x3B2C20
SOLE = 0x231B16

M = {}


def make_materials():
    M.update(
        team=team_material(),
        lining=material('lining', LINING, roughness=0.95),
        skin=material('skin', SKIN, roughness=0.85),
        hair=material('hair', HAIR, roughness=0.9),
        tunic=material('tunic', TUNIC, roughness=0.9),
        buckskin=material('buckskin', BUCKSKIN, roughness=0.88),
        mask=material('mask', MASK, roughness=0.9),
        gauntlet=material('gauntlet', GAUNTLET, roughness=0.8),
        boots=material('boots', BOOTS, roughness=0.9),
        sole=material('sole', SOLE, roughness=0.9),
        leather=material('leather', LEATHER, roughness=0.85),
        strap=material('strap', STRAP, roughness=0.85),
        wood=material('wood', BOW, roughness=0.7),
        feather=material('feather', FEATHER, roughness=0.9),
        steel=material('steel', STEEL, roughness=0.5, metallic=0.1),
        eyes=material('eyes', EYES, roughness=0.6),
        trim=trim_material(),
    )


HIPS_YAW = -14
TORSO_YAW = -22
HEAD_YAW = 36
AIM_YAW = 52
ELEVATION = 12
CANT = 5
NECK = V(0, 0.01, 1.0)
CROWN = V(0, -0.01, 1.43)


def yaw(degrees):
    return Matrix.Rotation(math.radians(degrees), 3, 'Z')


def turned(point, degrees, pivot=(0, 0, 0)):
    return Vector(pivot) + yaw(degrees) @ (Vector(point) - Vector(pivot))


def new_objects(before):
    return [o for o in bpy.context.scene.objects if o not in before]


def jointed(name, points, radii, mats, band_mats, pieces, n=6):
    rings = path_rings(points, radii, n)
    line = nearest_on_polyline(points)
    for bone_name, first, last in pieces:
        verts, faces, bands = loft(rings[first:last + 1])
        with bone(bone_name):
            part(f'{name}-{bone_name}', verts, wind(verts, faces, inside=line), mats, [band_mats[first + b] for b in bands])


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


Stance = namedtuple('Stance', 'hips torso head legs')

HIP_Z = 0.66
THIGH, SHIN = 0.31, 0.3
LEGS = {
    'right': (V(-0.088, 0.0, HIP_Z), V(-0.15, 0.125, 0.09), -40),
    'left': (V(0.088, 0.0, HIP_Z), V(0.165, -0.12, 0.09), 18),
}
ARCHER = Stance(HIPS_YAW, TORSO_YAW, HEAD_YAW, LEGS)

LEG = [(0.0, 0.096), (0.5, 0.09), (1.0, 0.074)]
SHANK = [(0.14, 0.072), (0.48, 0.075), (1.0, 0.062)]
CUFF = [(0.07, 0.072), (0.1, 0.084), (0.31, 0.095)]
BOOT_STRAP = [(0.18, 0.093), (0.235, 0.096)]
FOOT = [
    (0.0, [(0.07, -0.016), (0.058, 0.08), (0.05, -0.168)]),
    (0.024, [(0.07, -0.014), (0.058, 0.08), (0.05, -0.166)]),
    (0.072, [(0.065, -0.008), (0.056, 0.077), (0.045, -0.124)]),
    (0.16, [(0.064, 0.004), (0.056, 0.064), (0.05, -0.05)]),
]
FOOT_BANDS = [0, 1, 1]


def legs(stance):
    for side, (hip, ankle, foot_yaw) in stance.legs.items():
        s = side[0]
        hip = turned(hip, stance.hips)
        ahead = turned(V(0, -1, 0), foot_yaw)
        knee = bend(hip, ankle, THIGH, SHIN, (hip + ankle) / 2 + 0.3 * ahead)
        leg(side, hip, knee, ankle, foot_yaw)
        joint(f'hip_{s}', hip)
        joint(f'knee_{s}', knee)
        joint(f'ankle_{s}', ankle)
        joint(f'toe_{s}', V(ankle.x, ankle.y, 0) + yaw(foot_yaw) @ V(0, -0.14, 0.03))


def leg(side, hip, knee, ankle, foot_yaw):
    s = side[0]
    top = hip + V(0, 0, 0.05)
    points = [top.lerp(knee, t) for t, _ in LEG] + [knee.lerp(ankle, t) for t, _ in SHANK]
    radii = [r for _, r in LEG] + [r for _, r in SHANK]
    jointed(f'leg-{side}', points, radii, [M['buckskin'], M['boots']], [0, 0, 0, 1, 1],
            [(f'thigh_{s}', 0, 2), (f'shin_{s}', 2, 5)])
    with bone(f'shin_{s}'):
        tube(f'cuff-{side}', knee, ankle, CUFF, M['leather'], n=8, phase=22.5)
        tube(f'boot-strap-{side}', knee, ankle, BOOT_STRAP, M['strap'], n=8, phase=22.5)
        down = (ankle - knee).normalized()
        out = yaw(foot_yaw) @ V(1 if hip.x > 0 else -1, 0, 0)
        out = (out - out.dot(down) * down).normalized()
        middle = knee.lerp(ankle, 0.2075) + 0.098 * out
        box(f'boot-buckle-{side}', middle, [out, down, out.cross(down)], (0.006, 0.019, 0.016), M['trim'])
    with bone(f'foot_{s}'):
        boot(side, ankle, foot_yaw)


def boot(side, ankle, foot_yaw):
    facing = yaw(foot_yaw)
    at = V(ankle.x, ankle.y, 0)
    rings = []
    for z, (flank, heel, toe) in FOOT:
        outline = [flank, heel, (-heel[0], heel[1]), (-flank[0], flank[1]), (-toe[0], toe[1]), toe]
        rings.append([at + facing @ V(x, y, z) for x, y in outline])
    verts, faces, bands = loft(rings)
    part(f'boot-{side}', verts, faces, [M['sole'], M['boots']], [FOOT_BANDS[b] for b in bands],
         inside=at + V(0, 0, 0.07))


INSIDE_BELT = (0.725, 0.165, 0.128, -0.004)
SKIRT = [
    (0.735, 0.17, 0.131, -0.004, 6, 0.0),
    (0.64, 0.19, 0.149, 0.0, 9, 0.006),
    (0.552, 0.204, 0.167, 0.0, 13, 0.012),
    (0.47, 0.216, 0.184, 0.0, 18, 0.018),
]
N_SKIRT = 13
BELT = [(0.695, 0.181, 0.138, -0.004), (0.755, 0.184, 0.14, -0.004)]
CHEST = [INSIDE_BELT, (0.88, 0.236, 0.16, -0.01), (0.97, 0.232, 0.14, 0.0), (0.995, 0.074, 0.07, 0.01)]
N_CHEST = 12
CHEST_PHASE = 15


def skirt_ring(z, rx, ry, cy, gap, fold, hem=False, n=N_SKIRT):
    ring = []
    for i in range(n):
        a = math.radians(-90 + gap + (360 - 2 * gap) * i / (n - 1))
        k = 1 + (fold / ry if i % 2 else 0)
        drop = 0.018 * (1 + math.sin(a)) / 2 + (0.012 if i % 2 else 0.0) if hem else 0.0
        ring.append(V(k * rx * math.cos(a), cy + k * ry * math.sin(a), z - drop))
    return ring


def skirt(name, levels, mats, band_mats=None, n=N_SKIRT):
    rings = [skirt_ring(*level, hem=k == len(levels) - 1, n=n) for k, level in enumerate(levels)]
    verts, faces, bands = loft(rings, closed=False)
    face_mats = [band_mats[b] for b in bands] if band_mats else None
    part(name, verts, faces, mats, face_mats, inside=lambda c: V(0, 0.01, c.z))


def belt(levels=BELT):
    rings = [ellipse(0, cy, z, rx, ry, 12, 15) for z, rx, ry, cy in levels]
    verts, faces, _ = loft(rings)
    part('belt', verts, faces, M['leather'], inside=lambda c: V(0, 0, c.z))
    z = (levels[0][0] + levels[1][0]) / 2
    front = levels[1][3] - levels[1][2]
    axes = [V(0, -1, 0), V(1, 0, 0), V(0, 0, 1)]
    box('buckle', V(0, front - 0.006, z), axes, (0.012, 0.032, 0.033), M['trim'], 0.75)
    box('buckle-tongue', V(0, front - 0.019, z), axes, (0.003, 0.006, 0.026), M['leather'])


def pouch():
    at = V(-0.168, -0.088, 0.66)
    out = V(-0.62, -0.78, 0).normalized()
    axes = [V(0, 0, -1), out.cross(V(0, 0, 1)), out]
    box('pouch', at, axes, (0.044, 0.04, 0.022), M['leather'], 0.85)
    box('pouch-flap', at + V(0, 0, 0.026) + 0.012 * out, axes, (0.018, 0.043, 0.013), M['strap'], 0.9)


def chest_rings(levels=CHEST):
    return [ellipse(0, cy, z, rx, ry, N_CHEST, CHEST_PHASE) for z, rx, ry, cy in levels]


def chest(mat=None, levels=CHEST):
    verts, faces, _ = loft(chest_rings(levels))
    part('chest', verts, faces, mat or M['buckskin'], inside=lambda c: V(0, 0, c.z))


def chest_point(degrees, z, out=0.0, levels=CHEST):
    rings = chest_rings(levels)
    for lo, hi in pairwise(rings):
        if lo[0].z <= z <= hi[0].z:
            t = (z - lo[0].z) / (hi[0].z - lo[0].z)
            ring = [a.lerp(b, t) for a, b in zip(lo, hi)]
            break
    else:
        raise ValueError(f'no chest at {z}')
    step = ((degrees - CHEST_PHASE) % 360) / (360 / N_CHEST)
    i = int(step)
    a, b = ring[i], ring[(i + 1) % N_CHEST]
    p = a.lerp(b, step - i)
    normal = V(b.y - a.y, a.x - b.x, 0).normalized()
    if normal.dot(p - V(0, levels[0][3], p.z)) < 0:
        normal = -normal
    return p + out * normal


LACES = [0.778, 0.808, 0.838, 0.926, 0.954]


def laces():
    rows = [[chest_point(a, z, 0.003) for a in (268.5, 271.5)] for z in (0.758, 0.88, 0.968)]
    verts, faces, _ = loft(rows, closed=False)
    part('placket', verts, faces, M['strap'], inside=lambda c: V(0, 0, c.z))
    for k, z in enumerate(LACES):
        rise = 0.008 if k % 2 else -0.008
        tie = [chest_point(a, z + dz, 0.005) for a, dz in
               ((264, -rise - 0.003), (276, rise - 0.003), (276, rise + 0.003), (264, -rise + 0.003))]
        part(f'lace-{k}', tie, [(0, 1, 2, 3)], M['strap'], inside=V(0, 0, z))


def torso():
    with bone('hips'):
        skirt('skirt', SKIRT, M['tunic'])
        belt()
        pouch()
    with bone('spine'):
        chest()
        laces()
    joint('pelvis', V(0, 0, 0.64))
    z, _, _, cy = INSIDE_BELT
    joint('waist', V(0, cy, z))


BALDRIC = [(202.5, 0.952), (225, 0.937), (247.5, 0.915), (270, 0.879), (292.5, 0.84), (315, 0.806),
           (337.5, 0.78), (0, 0.766), (22.5, 0.758)]
BALDRIC_WIDTH = 0.027


def baldric():
    rows = [[chest_point(a, z + dz, 0.007) for a, z in BALDRIC] for dz in (-BALDRIC_WIDTH, BALDRIC_WIDTH)]
    verts, faces, _ = loft(rows, closed=False)
    with bone('spine'):
        part('baldric', verts, faces, M['strap'], inside=lambda c: V(0, 0, c.z))
        (a0, z0), (a1, z1) = BALDRIC[2], BALDRIC[4]
        along = (chest_point(a1, z1) - chest_point(a0, z0)).normalized()
        centre = chest_point(270, BALDRIC[3][1], 0.016)
        out = (centre - chest_point(270, BALDRIC[3][1])).normalized()
        across = along.cross(out).normalized()
        box('strap-buckle', centre, [out, along, across], (0.009, 0.024, 0.036), M['trim'], 0.7)
        box('strap-tongue', centre + 0.009 * out, [out, along, across], (0.003, 0.03, 0.005), M['strap'])


CLOAK = [
    (1.03, 1.085, 0.172, 0.165, 0.014, 0.0, 26),
    (0.99, 1.035, 0.244, 0.183, 0.012, 0.004, 29),
    (0.935, 0.96, 0.292, 0.197, 0.012, 0.01, 33),
    (0.866, 0.818, 0.31, 0.213, 0.018, 0.02, 37),
    (0.8, 0.68, 0.326, 0.231, 0.026, 0.034, 40),
]
N_CLOAK = 15


def cloak_ring(front, back, rx, ry, cy, fold, opening, hem=False, n=N_CLOAK):
    ring = []
    for i in range(n):
        a = math.radians(-90 + opening + (360 - 2 * opening) * i / (n - 1))
        z = front + (back - front) * (1 + math.sin(a)) / 2
        ridge = i % 2
        k = 1 + (fold / ry if ridge else -0.3 * fold / ry)
        if hem:
            z -= 0.014 if ridge else -0.004
        ring.append(V(k * rx * math.cos(a), cy + k * ry * math.sin(a), z))
    return ring


def cloak(levels=CLOAK):
    rings = [cloak_ring(*level, hem=k == len(levels) - 1) for k, level in enumerate(levels)]
    verts, faces, _ = loft(rings, closed=False)
    with bone('spine'):
        part('cloak', verts, faces, M['team'], inside=lambda c: V(0, 0.02, c.z))
        facings(rings)
        clasp(rings[0][0])


def facings(rings, width=0.4, lift=0.003):
    for name, edge, inner in (('left', 0, 1), ('right', -1, -2)):
        rows = []
        for ring in rings:
            a, b = ring[edge], ring[edge].lerp(ring[inner], width)
            out = V(a.x, a.y - 0.02, 0).normalized()
            rows.append([a + lift * out, b + lift * out])
        verts, faces, _ = loft(rows, closed=False)
        part(f'facing-{name}', verts, faces, M['lining'], inside=lambda c: V(0, 0.02, c.z))


def clasp(edge):
    z, y = edge.z - 0.016, edge.y - 0.006
    box('clasp-bar', V(0, y, z), [V(1, 0, 0), V(0, 1, 0), V(0, 0, 1)], (edge.x + 0.008, 0.007, 0.008), M['trim'])
    at = V(0, y - 0.006, z)
    cone('clasp', at, at + V(0, -0.022, 0), 0.026, M['trim'], n=6, phase=90, back=at + V(0, 0.01, 0))


QUIVER_FOOT, QUIVER_TOP = V(0.11, 0.282, 0.68), V(-0.1, 0.232, 1.18)
QUIVER = [(0.0, 0.064), (0.1, 0.066), (0.11, 0.061), (0.56, 0.069), (0.6, 0.073), (0.64, 0.073), (0.68, 0.07),
          (1.0, 0.074)]
QUIVER_BANDS = [0, 1, 1, 2, 2, 2, 1]
QUIVER_RIM = [(-0.06, 0.078), (-0.02, 0.086), (0.01, 0.083)]
ARROWS = [(0.034, 0.0, 0.16, 0.19), (-0.026, 0.026, -0.13, 0.17), (-0.012, -0.034, -0.04, 0.18),
          (0.016, 0.036, 0.08, 0.16), (0.0, 0.004, 0.02, 0.2), (-0.038, -0.006, -0.2, 0.15)]


def quiver():
    with bone('spine'):
        arrows()
    joint('quiver_mouth', QUIVER_TOP)
    joint('quiver_foot', QUIVER_FOOT)


def arrows():
    foot, top = QUIVER_FOOT, QUIVER_TOP
    along = (top - foot).normalized()
    tube('quiver', foot, top, QUIVER, [M['trim'], M['leather'], M['strap']], QUIVER_BANDS, n=6)
    ring = segment(foot, top, [(0, 0.064)], 6)[0]
    part('quiver-foot', ring + [foot - 0.04 * along], [(i, (i + 1) % 6, 6) for i in range(6)], M['trim'], inside=foot)
    length = (top - foot).length
    rim = segment(foot, top, [(1 + t / length, r) for t, r in QUIVER_RIM], 6)
    verts, faces, _ = loft(rim)
    faces.append(tuple(range(12, 18)))
    part('quiver-rim', verts, faces, [M['trim'], M['strap']], [0] * 12 + [1], inside=top - 0.02 * along)
    across, other = frame(along)
    for k, (du, dv, tilt, length) in enumerate(ARROWS):
        base = top + du * across + dv * other
        up = (along + tilt * across + 0.5 * tilt * other).normalized()
        fletching(f'fletching-{k}', base, up, length, 0.032)


def fletching(name, base, up, length, width):
    a, b = frame(up)
    verts, faces = [], []
    for w in (a, b):
        n = len(verts)
        verts += [base, base + 0.42 * length * up + width * w, base + length * up,
                  base + 0.42 * length * up - width * w]
        faces.append((n, n + 1, n + 2, n + 3))
    part(name, verts, faces, M['feather'])


FACE = [
    (1.346, [(0, -0.13), (0.035, -0.128), (0.07, -0.118), (0.1, -0.096), (0.118, -0.07)]),
    (1.29, [(0, -0.138), (0.03, -0.147), (0.062, -0.143), (0.095, -0.124), (0.122, -0.082)]),
    (1.255, [(0, -0.15), (0.03, -0.126), (0.06, -0.12), (0.095, -0.112), (0.124, -0.076)]),
    (1.218, [(0, -0.163), (0.032, -0.146), (0.064, -0.141), (0.098, -0.122), (0.126, -0.08)]),
]
MASKED = [
    (1.213, [(0, -0.17), (0.032, -0.153), (0.064, -0.148), (0.098, -0.128), (0.127, -0.084)]),
    (1.18, [(0, -0.175), (0.032, -0.154), (0.068, -0.141), (0.1, -0.118), (0.127, -0.078)]),
    (1.125, [(0, -0.155), (0.034, -0.15), (0.07, -0.135), (0.1, -0.11), (0.122, -0.07)]),
    (1.07, [(0, -0.149), (0.032, -0.143), (0.064, -0.125), (0.092, -0.098), (0.112, -0.062)]),
    (1.036, [(0, -0.112), (0.03, -0.108), (0.06, -0.096), (0.084, -0.076), (0.1, -0.05)]),
]
BARE = [
    (1.18, [(0, -0.152), (0.032, -0.144), (0.068, -0.136), (0.1, -0.116), (0.127, -0.078)]),
    (1.13, [(0, -0.148), (0.032, -0.141), (0.066, -0.128), (0.098, -0.106), (0.122, -0.07)]),
    (1.08, [(0, -0.147), (0.03, -0.139), (0.06, -0.118), (0.088, -0.094), (0.11, -0.062)]),
    (1.036, [(0, -0.112), (0.03, -0.108), (0.058, -0.096), (0.08, -0.076), (0.098, -0.05)]),
]
EYE = [(0.024, 1.256), (0.052, 1.264), (0.082, 1.257), (0.052, 1.249)]
BROW = [(0.014, 1.288, 0.009), (0.058, 1.297, 0.009), (0.104, 1.29, 0.006)]


def face_row(z, half):
    left = [V(x, y, z) for x, y in half]
    return [mirror(p) for p in reversed(left[1:])] + left


def surface(rows):
    triangles = []
    for lo, hi in pairwise(rows):
        for i in range(len(lo) - 1):
            triangles += [(lo[i], lo[i + 1], hi[i + 1]), (lo[i], hi[i + 1], hi[i])]
    return triangles


def face(masked=True):
    lower = MASKED if masked else BARE
    rows = [face_row(z, half) for z, half in FACE + lower]
    verts, faces, bands = loft(rows, closed=False)
    skin_bands = len(FACE) - 1
    face_mats = [0 if b < skin_bands or not masked else 1 for b in bands]
    part('face', verts, faces, [M['skin'], M['mask']], face_mats, inside=V(0, -0.02, 1.2))
    on_face = surface(rows[:len(FACE)])
    for s in (-1, 1):
        corners = [V(s * x, on_surface(on_face, s * x, z) - 0.003, z) for x, z in EYE]
        part(f'eye-{s}', corners, [(0, 1, 2, 3)], M['eyes'], outward=V(0, -1, 0))
        top = [V(s * x, on_surface(on_face, s * x, z) - 0.004, z) for x, z, _ in BROW]
        low = [V(s * x, on_surface(on_face, s * x, z - h) - 0.006, z - h) for x, z, h in BROW]
        part(f'brow-{s}', top + low[::-1], [(0, 1, 4, 5), (1, 2, 3, 4)], M['hair'], outward=V(0, -1, 0.3))
    return rows


HOOD = [
    [(0, -0.128, 1.354), (0.068, -0.118, 1.336), (0.106, -0.1, 1.292), (0.12, -0.086, 1.22), (0.118, -0.088, 1.15),
     (0.094, -0.104, 1.082), (0, -0.122, 1.05)],
    [(0, -0.158, 1.358), (0.078, -0.146, 1.34), (0.122, -0.122, 1.294), (0.136, -0.108, 1.22), (0.134, -0.11, 1.146),
     (0.106, -0.126, 1.072), (0, -0.143, 1.036)],
    [(0, -0.17, 1.375), (0.09, -0.156, 1.355), (0.143, -0.127, 1.3), (0.158, -0.111, 1.22), (0.154, -0.113, 1.142),
     (0.122, -0.128, 1.062), (0, -0.143, 1.018)],
    [(0, -0.166, 1.396), (0.104, -0.15, 1.368), (0.164, -0.116, 1.302), (0.18, -0.096, 1.22), (0.174, -0.098, 1.138),
     (0.14, -0.112, 1.052), (0, -0.127, 1.0)],
    [(0, -0.09, 1.44), (0.124, -0.07, 1.398), (0.186, -0.03, 1.31), (0.2, -0.012, 1.2), (0.18, -0.016, 1.106),
     (0.158, -0.022, 1.024), (0, -0.04, 0.99)],
    [(0, 0.03, 1.442), (0.12, 0.048, 1.39), (0.176, 0.074, 1.3), (0.168, 0.088, 1.19), (0.164, 0.084, 1.086),
     (0.132, 0.076, 1.006), (0, 0.068, 0.976)],
    [(0, 0.112, 1.41), (0.092, 0.122, 1.362), (0.13, 0.136, 1.29), (0.134, 0.142, 1.19), (0.122, 0.138, 1.1),
     (0.1, 0.13, 1.03), (0, 0.12, 0.998)],
]
HOOD_TAIL = V(0, 0.218, 1.34)
HOOD_LINED = 1


def hood_ring(half):
    left = [V(*p) for p in half]
    return left + [mirror(p) for p in reversed(left[1:-1])]


def hood():
    rings = [hood_ring(half) for half in HOOD]
    n = len(rings[0])
    verts, faces, bands = loft(rings)
    face_mats = [1 if b < HOOD_LINED else 0 for b in bands]
    last = (len(rings) - 1) * n
    verts.append(HOOD_TAIL)
    faces += [(last + i, last + (i + 1) % n, len(verts) - 1) for i in range(n)]
    face_mats += [0] * n
    part('hood', verts, faces, [M['team'], M['lining']], face_mats, inside=V(0, 0.0, 1.2))


LOCKS = [
    (V(-0.03, -0.128, 1.358), V(-0.05, -0.142, 1.316), 0.017, V(0, -1, 0.3), 0.006),
    (V(0.044, -0.124, 1.356), V(0.07, -0.134, 1.318), 0.016, V(0, -1, 0.3), 0.006),
    (V(-0.092, -0.106, 1.33), V(-0.12, -0.1, 1.226), 0.016, V(-0.5, -1, 0), 0.008),
    (V(0.094, -0.106, 1.33), V(0.121, -0.1, 1.23), 0.016, V(0.5, -1, 0), 0.008),
    (V(-0.108, -0.094, 1.29), V(-0.13, -0.086, 1.168), 0.014, V(-0.6, -1, 0), 0.008),
    (V(0.108, -0.094, 1.29), V(0.13, -0.086, 1.172), 0.014, V(0.6, -1, 0), 0.008),
]


def locks(spec=LOCKS):
    for k, (root, tip, width, out, bulge) in enumerate(spec):
        strand(f'lock-{k}', root, tip, width, out, M['hair'], bulge=bulge)


def head(bare=None):
    with bone('head'):
        face(masked=bare is None)
        locks()
        if bare is None:
            hood()
        else:
            bare()
    joint('neck', NECK)
    joint('crown', CROWN)


SHOULDER = V(0.218, 0.015, 0.955)
UPPER_ARM, FOREARM = 0.28, 0.27
DRAW = 0.6
REST = 0.04

AIM = V(math.sin(math.radians(AIM_YAW)) * math.cos(math.radians(ELEVATION)),
        -math.cos(math.radians(AIM_YAW)) * math.cos(math.radians(ELEVATION)),
        math.sin(math.radians(ELEVATION)))
RIGHT_OF_AIM = V(-math.cos(math.radians(AIM_YAW)), -math.sin(math.radians(AIM_YAW)), 0)
_UP = (V(0, 0, 1) - AIM.z * AIM).normalized()
BOW_UP = math.cos(math.radians(CANT)) * _UP + math.sin(math.radians(CANT)) * RIGHT_OF_AIM
NOCK = turned(V(-0.11, -0.1, 1.15), HEAD_YAW, NECK)
GRIP = NOCK + DRAW * AIM - REST * BOW_UP

STAVE = [
    (-0.76, 0.315, 0.0),
    (-0.67, 0.255, 0.028),
    (-0.56, 0.19, 0.033),
    (-0.42, 0.115, 0.037),
    (-0.27, 0.05, 0.04),
    (-0.155, 0.02, 0.048),
    (-0.1, 0.012, 0.048),
    (0.1, 0.012, 0.048),
    (0.155, 0.02, 0.048),
    (0.27, 0.05, 0.04),
    (0.42, 0.115, 0.037),
    (0.56, 0.19, 0.033),
    (0.67, 0.255, 0.028),
    (0.76, 0.315, 0.0),
]
STAVE_BANDS = [0, 0, 0, 0, 2, 1, 2, 0, 0, 0, 0]
NOCK_HORN = 0.07

LOOSE = NOCK + (DRAW - STAVE[-1][1]) * AIM


def stave(grip, up, string, stations=STAVE, bands=STAVE_BANDS):
    side = string.cross(up).normalized()
    centres = [grip + u * up + w * string for u, w, _ in stations]
    rings = []
    for k, (_u, _w, t) in enumerate(stations):
        if t == 0:
            continue
        ahead = (centres[k + 1] - centres[k - 1]).normalized()
        back = side.cross(ahead)
        c = centres[k]
        rings.append([c + t * back, c + 0.85 * t * side, c - t * back, c - 0.85 * t * side])
    verts, faces, ring_bands = loft(rings)
    face_mats = [bands[b] for b in ring_bands]
    for tip, ring_start in ((centres[0], 0), (centres[-1], 4 * (len(rings) - 1))):
        verts.append(tip)
        faces += [(ring_start + i, ring_start + (i + 1) % 4, len(verts) - 1) for i in range(4)]
        face_mats += [0] * 4
    part('bow', verts, faces, [M['wood'], M['leather'], M['trim']], face_mats, inside=nearest_on_polyline(centres))
    for name, tip, inner in (('horn-top', centres[-1], centres[-2]), ('horn-bottom', centres[0], centres[1])):
        way = (tip - inner).normalized()
        start = tip - NOCK_HORN * way
        tube(name, start, tip, [(0, 0.017), (0.8, 0.014), (1, 0.003)], M['trim'], n=4, phase=45)
    return centres


def bow():
    with bone('hand_l', follows=lambda p: 'string' if (p - NOCK).length < 0.02 else None):
        centres = stave(GRIP, BOW_UP, -AIM)
        top, bottom = centres[-1] - 0.03 * BOW_UP, centres[0] + 0.03 * BOW_UP
        for name, a, b in (('string-top', NOCK, top), ('string-bottom', NOCK, bottom)):
            tube(name, a, b, [(0, 0.008), (1, 0.008)], M['feather'], n=3)
    point = GRIP + REST * BOW_UP + 0.1 * AIM
    tip = point + 0.08 * AIM
    with bone('arrow'):
        nocked(tip)
    hold('l', GRIP, centres[-1], GRIP + AIM)
    joint('nock', NOCK)
    joint('loose', LOOSE)
    joint('arrow_point', tip)


def nocked(tip):
    side = AIM.cross(BOW_UP).normalized()
    point = tip - 0.08 * AIM
    tube('arrow', NOCK - 0.02 * AIM, point, [(0, 0.01), (1, 0.01)], M['wood'], n=3)
    ring = [point + 0.03 * side, point + 0.01 * BOW_UP, point - 0.03 * side, point - 0.01 * BOW_UP]
    verts = ring + [tip]
    faces = [(i, (i + 1) % 4, 4) for i in range(4)] + [(3, 2, 1, 0)]
    part('arrowhead', verts, faces, M['steel'], inside=point + 0.02 * AIM)
    fletching('fletching-nocked', NOCK + 0.05 * AIM, AIM, 0.11, 0.022)


SLEEVE = [(0, 0.08), (0.5, 0.076), (1.1, 0.063)]
FOREARM_SLEEVE = [(-0.12, 0.061), (0.4, 0.063)]
BRACER = [(0.3, 0.068), (0.36, 0.077), (0.72, 0.067), (1.02, 0.056)]
BRACER_STRAP = [(0.6, 0.0715), (0.67, 0.0705)]


def arm(side, shoulder, elbow, wrist, fist):
    s = side[0]
    with bone(f'upper_arm_{s}'):
        tube(f'sleeve-{side}', shoulder, elbow, SLEEVE, M['tunic'])
    with bone(f'forearm_{s}'):
        tube(f'forearm-{side}', elbow, wrist, FOREARM_SLEEVE, M['tunic'])
        tube(f'bracer-{side}', elbow, wrist, BRACER, M['gauntlet'], phase=30)
        tube(f'bracer-strap-{side}', elbow, wrist, BRACER_STRAP, M['strap'], phase=30)
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', elbow)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', fist)


FIST = [(-0.05, -0.05), (0.028, -0.056), (0.054, -0.024), (0.05, 0.042), (0.018, 0.056), (-0.05, 0.05)]


def hand(side, fist, grip, forearm, inward):
    along = Vector(grip).normalized()
    ahead = (forearm - forearm.dot(along) * along).normalized()
    palm = ahead.cross(along)
    if palm.dot(inward) < 0:
        palm = -palm
    rings = [[fist + h * along + a * ahead + p * palm for a, p in FIST] for h in (-0.055, 0.055)]
    verts, faces, _ = loft(rings)
    faces += [(0, 1, 2, 3, 4, 5), (6, 7, 8, 9, 10, 11)]
    part(f'fist-{side}', verts, faces, M['gauntlet'], inside=fist)
    base = fist - 0.032 * ahead + 0.048 * palm + 0.03 * along
    end = fist + 0.036 * ahead + 0.058 * palm + 0.044 * along
    way = (end - base).normalized()
    box(f'thumb-{side}', base.lerp(end, 0.5), [way, along, palm], ((end - base).length / 2, 0.015, 0.014),
        M['gauntlet'], 0.75)


def archer():
    left_shoulder = turned(SHOULDER, TORSO_YAW)
    right_shoulder = turned(V(-SHOULDER.x, SHOULDER.y, SHOULDER.z), TORSO_YAW)

    fist = GRIP
    reach = (fist - left_shoulder).normalized()
    wrist = fist - 0.05 * reach
    elbow = bend(left_shoulder, wrist, UPPER_ARM, FOREARM, (left_shoulder + wrist) / 2 + V(0.1, 0.05, -0.3))
    arm('left', left_shoulder, elbow, wrist, fist)
    with bone('hand_l'):
        hand('left', fist, BOW_UP, wrist - elbow, RIGHT_OF_AIM)

    fist = NOCK - 0.016 * AIM - 0.014 * BOW_UP
    wrist = fist - 0.06 * AIM + V(-0.02, 0.02, -0.01)
    pole = right_shoulder - 0.4 * AIM + V(-0.1, 0.0, 0.45)
    elbow = bend(right_shoulder, wrist, UPPER_ARM, FOREARM, pole)
    arm('right', right_shoulder, elbow, wrist, fist)
    with bone('hand_r'):
        hand('right', fist, BOW_UP, wrist - elbow, V(1, 0, 0))
    bow()


def ranger():
    torso()
    baldric()
    cloak()
    quiver()


CLIPS = fit({
    'move': ('run', {'hand': 'l', 'heavy': 0.3, 'lean': 10.0, 'carry': 'steady'}),
    'attack': ('shot', {'drawn': True}),
    'cast': ('shot', {}),
    'stun': ('dazed', {'hand': 'l', 'low': 0.6, 'off_ahead': 0.3}),
    'death': ('knees', {'hand': 'l', 'dropped': True, 'fall': (0.0, 0.15, -0.25)}),
}, bow='l', between=True)
BONES = {'string': ('hand_l', 'nock', 'loose'), 'arrow': ('hand_l', 'nock', 'arrow_point')}


def build(sword=None, stance=None, garb=None, bare=None, hands=None):
    reset()
    make_materials()
    stance = stance or ARCHER
    legs(stance)
    before = set(bpy.context.scene.objects)
    (garb or ranger)()
    if sword is not None:
        sword()
    turn(new_objects(before), V(0, 0, 0), stance.torso)
    before = set(bpy.context.scene.objects)
    head(bare)
    turn(new_objects(before), NECK, stance.head)
    (hands or archer)()
    return Rig(bones=BONES, clips=CLIPS)


def main():
    finish('faramir', rig=build())


if __name__ == '__main__':
    main()
