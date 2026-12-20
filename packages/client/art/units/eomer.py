import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from clips import tweened
from kit import (
    BOOTS,
    EYES,
    LEATHER,
    MOUNTED_BUDGET,
    STEEL,
    WOOD,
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
    strand,
    team_material,
    trim_material,
    tube,
    wind,
)
from mounts import Surface, horse
from rig import Rig, hold, joint

COAT = 0xA8845A
POINTS = 0x3B2F27
SKIN = 0xDDA684
HAIR = 0xB08A4A
STUBBLE = 0x8E6A4E
SCALE = 0x4A4A44
PLUME = 0xE6E1D4
BLAZE = 0xE6E1D4
TUNIC = 0x5A6B44
STRAP = 0x2C231C
SOLE = 0x241C17
FULLER = 0x7F8A95

M = {}


def make_materials():
    M.update(
        team=team_material(),
        steel=material('steel', STEEL, roughness=0.5, metallic=0.1),
        fuller=material('fuller', FULLER, roughness=0.45, metallic=0.1),
        scale=material('scale', SCALE, roughness=0.6, metallic=0.1),
        stubble=material('stubble', STUBBLE, roughness=0.9),
        skin=material('skin', SKIN, roughness=0.85),
        hair=material('hair', HAIR, roughness=0.9),
        plume=material('plume', PLUME, roughness=0.9),
        tunic=material('tunic', TUNIC, roughness=0.9),
        leather=material('leather', LEATHER, roughness=0.85),
        strap=material('strap', STRAP, roughness=0.85),
        boots=material('boots', BOOTS, roughness=0.9),
        sole=material('sole', SOLE, roughness=0.9),
        wood=material('wood', WOOD, roughness=0.85),
        eyes=material('eyes', EYES, roughness=0.6),
        trim=trim_material(),
    )


LEAN = 6
PIVOT = V(0, 0.05, 0.80)
LEANING = Matrix.Translation(PIVOT) @ Matrix.Rotation(math.radians(LEAN), 4, 'X') @ Matrix.Translation(-PIVOT)

HIP, KNEE, ANKLE = V(0.115, 0.03, 0.83), V(0.305, -0.11, 0.665), V(0.31, -0.025, 0.43)
KNEE_OVERLAP = 0.03
THIGH = [(0.0, 0.08), (1.0, 0.067)]
BOOT = [(0.0, 0.06), (1.0, 0.05)]
CUFF = [(-0.02, 0.07), (0.2, 0.068)]
FOOT_WAY = V(0.25, -1, -0.1)
HEEL_DROP = V(0, -0.05, -0.03)
FOOT_HALF = 0.08
FOOT = [
    (-0.1, 0.04, 0.026, 0.05),
    (0.03, 0.043, 0.03, 0.03),
    (0.085, 0.032, 0.018, 0.016),
]
STIRRUP_TREAD, STIRRUP_EYE = 0.352, 0.47
STIRRUP_HALF, STIRRUP_BAR = 0.062, 0.014


def mirrored(p, s):
    return V(s * p.x, p.y, p.z)


def rider_legs():
    for s in (-1, 1):
        side = 'l' if s > 0 else 'r'
        hip, knee, ankle = (mirrored(p, s) for p in (HIP, KNEE, ANKLE))
        down = (ankle - knee).normalized()
        out = (knee - hip).normalized()
        with bone(f'thigh_{side}'):
            tube(f'thigh-{s}', hip, knee + KNEE_OVERLAP * out, THIGH, M['tunic'], n=8, phase=22.5)
        with bone(f'shin_{side}'):
            tube(f'boot-{s}', knee - KNEE_OVERLAP * down, ankle, BOOT, M['boots'], n=8, phase=22.5)
            tube(f'cuff-{s}', knee, ankle, CUFF, M['leather'], phase=30)
        ahead = mirrored(FOOT_WAY, s).normalized()
        heel = ankle + HEEL_DROP
        with bone(f'foot_{side}'):
            foot(s, heel, ahead)
            stirrup(s, heel, ahead)
        joint(f'hip_{side}', hip)
        joint(f'knee_{side}', knee)
        joint(f'ankle_{side}', ankle)
        joint(f'toe_{side}', heel + FOOT_HALF * ahead)


def foot(s, heel, ahead):
    across = ahead.cross(V(0, 0, 1)).normalized()
    up = across.cross(ahead).normalized()
    rings = []
    for t, wide, low, high in FOOT:
        c = heel + t * ahead
        rings.append([c - low * up + wide * across, c + 0.4 * high * up + wide * across, c + high * up + 0.5 * wide
                      * across, c + high * up - 0.5 * wide * across, c + 0.4 * high * up - wide * across,
                      c - low * up - wide * across])
    verts, faces, _ = loft(rings)
    face_mats = [1 if k % 6 == 5 else 0 for k in range(len(faces))]
    faces += [(0, 1, 2, 3, 4, 5), (12, 13, 14, 15, 16, 17)]
    face_mats += [0, 0]
    faces = wind(verts, faces, inside=nearest_on_polyline([heel - 0.05 * ahead, heel + 0.06 * ahead]))
    part(f'foot-{s}', verts, faces, [M['boots'], M['sole']], face_mats)


def stirrup(s, heel, ahead):
    across = V(1, s * 0.25, 0).normalized()
    ball = heel + 0.03 * ahead
    centre = V(ball.x, ball.y, 0)
    outer = [centre + V(0, 0, STIRRUP_EYE)] + [centre + k * STIRRUP_HALF * across + V(0, 0, STIRRUP_TREAD)
                                              for k in (-1, 1)]
    outer.insert(2, centre + V(0, 0, STIRRUP_TREAD - 0.004))
    inner = [centre + V(0, 0, STIRRUP_EYE - 1.6 * STIRRUP_BAR)]
    inner += [centre + k * (STIRRUP_HALF - STIRRUP_BAR) * across + V(0, 0, STIRRUP_TREAD + STIRRUP_BAR)
              for k in (-1, 1)]
    inner.insert(2, centre + V(0, 0, STIRRUP_TREAD + STIRRUP_BAR - 0.004))
    faces = [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    part(f'stirrup-{s}', outer + inner, faces, M['trim'], outward=ahead)


SKIRT = [
    (0.94, 0.168, 0.122, 0.05, 0.0),
    (0.86, 0.196, 0.146, 0.05, 0.008),
    (0.785, 0.226, 0.17, 0.055, 0.016),
]
N_SKIRT = 9
SKIRT_SPLIT = 9
SKIRT_HEM = 0.014
THIGH_CLEAR = 0.092
SEAT_CLEAR = 0.012
BELT = [(0.915, 0.176, 0.128, 0.05), (0.967, 0.18, 0.13, 0.05)]
CHEST = [
    (0.925, 0.165, 0.112, 0.05),
    (1.08, 0.207, 0.133, 0.04),
    (1.245, 0.075, 0.07, 0.06),
]
PELVIS, WAIST = V(0, 0.05, 0.80), V(0, 0.05, 0.94)
SCALE_ROWS = [(1.064, 6, 0.0), (1.03, 7, 0.5), (0.996, 6, 0.0)]
SCALE_PITCH, SCALE_LONG = 0.05, 0.046


def off_thighs(p):
    for s in (-1, 1):
        a, b = mirrored(HIP, s), mirrored(KNEE, s)
        for _ in range(80):
            t = min(max((p - a).dot(b - a) / (b - a).length_squared, 0.0), 1.0)
            if (p - a.lerp(b, t)).length >= THIGH_CLEAR:
                break
            p = p + V(0, 0, 0.002)
    return p


def skirt_half(s, z, rx, ry, cy, fold, hem, seat):
    ring = []
    for i in range(N_SKIRT):
        a = math.radians(-90 + SKIRT_SPLIT + (180 - 2 * SKIRT_SPLIT) * i / (N_SKIRT - 1))
        k = 1 + (fold / ry if i % 2 else 0)
        drop = (SKIRT_HEM if i % 2 else 0.0) if hem else 0.0
        p = V(s * k * rx * math.cos(a), cy + k * ry * math.sin(a), z - drop)
        if hem:
            p = off_thighs(p)
            top = seat.tree.ray_cast(V(p.x, p.y, 3.0), V(0, 0, -1))[0]
            if top is not None:
                p.z = max(p.z, top.z + SEAT_CLEAR)
        ring.append(p)
    return ring


def torso(seat):
    with bone('hips'):
        for s in (-1, 1):
            rings = [skirt_half(s, *level, k == len(SKIRT) - 1, seat) for k, level in enumerate(SKIRT)]
            verts, faces, _ = loft(rings, closed=False)
            part(f'skirt-{s}', verts, faces, M['scale'], inside=lambda c: V(0, 0.05, c.z - 0.08))
        rings = [ellipse(0, cy, z, rx, ry, 12, 15) for z, rx, ry, cy in BELT]
        verts, faces, _ = loft(rings)
        part('belt', verts, faces, M['leather'], inside=lambda c: V(0, 0.05, c.z))
        front = BELT[0][3] - BELT[1][2] - 0.008
        box('buckle', V(0, front, 0.941), [V(0, -1, 0), V(1, 0, 0), V(0, 0, 1)], (0.01, 0.032, 0.03), M['trim'],
            0.75)
    rings = [ellipse(0, cy, z, rx, ry, 12, 15) for z, rx, ry, cy in CHEST]
    verts, faces, _ = loft(rings)
    with bone('spine'):
        part('chest', verts, faces, M['scale'], inside=lambda c: V(0, 0.05, c.z))
        scales(rings)
    joint('pelvis', PELVIS)
    joint('waist', WAIST)


def front_triangles(rings):
    triangles = []
    for lo, hi in zip(rings, rings[1:]):
        n = len(lo)
        for i in range(n):
            j = (i + 1) % n
            if lo[i].y < 0.04 and lo[j].y < 0.04:
                triangles += [(lo[i], lo[j], hi[j]), (lo[i], hi[j], hi[i])]
    return triangles


def surface_point(triangles, x, z, lift):
    for a, b, c in triangles:
        det = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z)
        if abs(det) < 1e-9:
            continue
        u = ((x - a.x) * (c.z - a.z) - (c.x - a.x) * (z - a.z)) / det
        v = ((b.x - a.x) * (z - a.z) - (x - a.x) * (b.z - a.z)) / det
        if u >= -1e-6 and v >= -1e-6 and u + v <= 1 + 1e-6:
            p = a + u * (b - a) + v * (c - a)
            normal = (b - a).cross(c - a).normalized()
            if normal.y > 0:
                normal = -normal
            return p + lift * normal
    raise ValueError(f'nothing in front at ({x}, {z})')


def scales(rings):
    triangles = front_triangles(rings)
    for row, (top, count, shift) in enumerate(SCALE_ROWS):
        for k in range(count):
            x = (k - (count - 1) / 2) * SCALE_PITCH
            left = surface_point(triangles, x - SCALE_PITCH / 2, top, 0.003)
            right = surface_point(triangles, x + SCALE_PITCH / 2, top, 0.003)
            middle = surface_point(triangles, x, top, 0.006)
            tip = surface_point(triangles, x, top - SCALE_LONG, 0.011)
            part(f'scale-{row}-{k}', [left, middle, right, tip], [(0, 1, 3), (1, 2, 3)], M['scale'],
                 outward=V(0, -1, 0))


R_SHOULDER, R_ELBOW = V(-0.225, 0.05, 1.15), V(-0.30, 0.06, 0.975)
R_WRIST, R_FIST = V(-0.305, -0.075, 0.99), V(-0.305, -0.128, 0.995)
L_SHOULDER, L_ELBOW = V(0.225, 0.05, 1.15), V(0.29, 0.03, 0.965)
L_WRIST, L_FIST = V(0.19, -0.085, 0.93), V(0.15, -0.13, 0.925)
SPEAR = V(-0.04, -0.3, 0.95).normalized()
REIN_GRIP = V(0.2, -0.35, 0.9)
SLEEVE = [(-0.04, 0.082), (0.55, 0.077), (1.1, 0.066)]
FOREARM = [(-0.15, 0.06), (0.3, 0.064)]
BRACER = [(0.26, 0.069), (0.36, 0.073), (1.02, 0.064)]
FIST = [(-0.046, -0.046), (0.026, -0.052), (0.05, -0.022), (0.046, 0.039), (0.017, 0.052), (-0.046, 0.046)]
FIST_HALF = 0.052


def arm(side, shoulder, elbow, wrist, fist, grip):
    s = side[0]
    with bone(f'upper_arm_{s}'):
        tube(f'sleeve-{side}', shoulder, elbow, SLEEVE, M['scale'], n=8, phase=22.5)
    with bone(f'forearm_{s}'):
        tube(f'forearm-{side}', elbow, wrist, FOREARM, M['tunic'])
        tube(f'bracer-{side}', elbow, wrist, BRACER, [M['strap'], M['leather']], [0, 1], phase=30)
    with bone(f'hand_{s}'):
        hand(side, fist, grip, wrist - elbow)
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', elbow)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', fist)


def hand(side, fist, grip, forearm):
    along = Vector(grip).normalized()
    ahead = (forearm - forearm.dot(along) * along).normalized()
    palm = ahead.cross(along)
    if palm.x * fist.x > 0:
        palm = -palm
    rings = [[fist + h * along + a * ahead + p * palm for a, p in FIST] for h in (-FIST_HALF, FIST_HALF)]
    verts, faces, _ = loft(rings)
    faces += [(0, 1, 2, 3, 4, 5), (6, 7, 8, 9, 10, 11)]
    part(f'fist-{side}', verts, faces, M['skin'], inside=fist)
    base = fist - 0.03 * ahead + 0.044 * palm + 0.028 * along
    end = fist + 0.032 * ahead + 0.053 * palm + 0.04 * along
    way = (end - base).normalized()
    box(f'thumb-{side}', base.lerp(end, 0.5), [way, along, palm], ((end - base).length / 2, 0.014, 0.013), M['skin'],
        0.75)


def arms():
    arm('right', R_SHOULDER, R_ELBOW, R_WRIST, R_FIST, SPEAR)
    arm('left', L_SHOULDER, L_ELBOW, L_WRIST, L_FIST, REIN_GRIP)


HEAD_Y = 0.03
NECK = V(0, 0.05, 1.25)
FACE_Y, FACE_SCALE = 0.024, 0.78
HEAD = [
    (1.2025, [(0, -0.062), (0.035, -0.058), (0.06, -0.04), (0.076, -0.008), (0.076, 0.03), (0.056, 0.064),
              (0, 0.078)]),
    (1.2445, [(0, -0.126), (0.04, -0.116), (0.08, -0.084), (0.104, -0.03), (0.102, 0.04), (0.072, 0.084),
              (0, 0.096)]),
    (1.2935, [(0, -0.134), (0.042, -0.128), (0.088, -0.1), (0.12, -0.03), (0.12, 0.05), (0.09, 0.096),
              (0, 0.11)]),
    (1.332, [(0, -0.13), (0.042, -0.128), (0.098, -0.108), (0.128, -0.034), (0.128, 0.052), (0.1, 0.1),
             (0, 0.118)]),
    (1.367, [(0, -0.128), (0.042, -0.11), (0.092, -0.104), (0.13, -0.03), (0.13, 0.056), (0.103, 0.104),
             (0, 0.122)]),
    (1.402, [(0, -0.134), (0.046, -0.132), (0.094, -0.11), (0.13, -0.026), (0.13, 0.058), (0.104, 0.105),
             (0, 0.124)]),
]
SKIN_COLUMNS = [set(range(12)), {0, 1, 2, 9, 10, 11}, {0, 1, 2, 9, 10, 11}, {0, 1, 2, 9, 10, 11},
                {0, 1, 2, 3, 8, 9, 10, 11}]
STUBBLE_COLUMNS = [set(), {0, 1, 2, 3, 8, 9, 10, 11}, {2, 3, 8, 9}, {3, 8}, set()]


def head_ring(z, half):
    left = [V(FACE_SCALE * x, FACE_Y + FACE_SCALE * y, z) for x, y in half]
    return left + [mirror(p) for p in reversed(left[1:-1])]


def head_rings():
    return [head_ring(z, half) for z, half in HEAD]


def skull_point(z, column, depth=0.0, drop=0.0):
    rings = head_rings()
    for lo, hi in zip(rings, rings[1:]):
        if lo[0].z <= z <= hi[0].z:
            t = (z - lo[0].z) / (hi[0].z - lo[0].z)
            c = min(int(column), 5)
            u = column - c
            p = lo[c].lerp(lo[c + 1], u).lerp(hi[c].lerp(hi[c + 1], u), t)
            out = V(p.x, p.y - FACE_Y, 0).normalized()
            return p + depth * out - V(0, 0, drop)
    raise ValueError(f'no head at {z}')


def head(crown=None):
    with bone('head'):
        skull()
        face()
        beard()
        hair()
        helm()
        plume()
        if crown is not None:
            crown()
    joint('neck', NECK)
    joint('crown', HELM_TOP)


def skull():
    rings = head_rings()
    n = len(rings[0])
    verts, faces, bands = loft(rings)
    face_mats = [0 if k % n in SKIN_COLUMNS[b] else 2 if k % n in STUBBLE_COLUMNS[b] else 1
                 for k, b in enumerate(bands)]
    part('head', verts, faces, [M['skin'], M['hair'], M['stubble']], face_mats, inside=V(0, FACE_Y, 1.3))


def face_triangles():
    rings = head_rings()
    triangles = []
    for lo, hi in zip(rings, rings[1:]):
        for a, b in ((11, 0), (0, 1), (10, 11), (1, 2), (9, 10), (2, 3)):
            triangles += [(lo[a], lo[b], hi[b]), (lo[a], hi[b], hi[a])]
    return triangles


def on_face(triangles, x, z, lift):
    return V(x, on_surface(triangles, x, z) - lift, z)


def face():
    top, bridge, tip = V(0, -0.0806, 1.386), V(0, -0.0946, 1.353), V(0, -0.1106, 1.323)
    under = V(0, -0.0906, 1.311)
    wing, cheek = V(0.0215, -0.0805, 1.317), V(0.0128, -0.0775, 1.365)
    verts = [top, bridge, tip, under, wing, cheek, mirror(wing), mirror(cheek)]
    faces = [(0, 5, 1), (5, 4, 1), (1, 4, 2), (4, 3, 2), (0, 1, 7), (7, 1, 6), (1, 2, 6), (6, 2, 3)]
    part('nose', verts, faces, M['skin'], inside=V(0, -0.05, 1.34))

    triangles = face_triangles()
    for s in (-1, 1):
        corners = [(s * 0.022, 1.366), (s * 0.044, 1.374), (s * 0.064, 1.368), (s * 0.044, 1.36)]
        part(f'eye-{s}', [on_face(triangles, x, z, 0.003) for x, z in corners], [(0, 1, 2, 3)], M['eyes'],
             outward=V(0, -1, 0))
        brow = [(s * 0.012, 1.386), (s * 0.046, 1.394), (s * 0.08, 1.392), (s * 0.078, 1.384), (s * 0.046, 1.384),
                (s * 0.016, 1.378)]
        verts = [on_face(triangles, x, z, 0.006 if k in (0, 1, 2) else 0.003) for k, (x, z) in enumerate(brow)]
        part(f'brow-{s}', verts, [(0, 1, 4, 5), (1, 2, 3, 4)], M['stubble'], outward=V(0, -1, 0.3))

    lips = [(-0.026, 1.276), (0.0, 1.279), (0.026, 1.276), (0.02, 1.27), (0.0, 1.272), (-0.02, 1.27)]
    part('mouth', [on_face(triangles, x, z, 0.002) for x, z in lips], [(0, 1, 4, 5), (1, 2, 3, 4)], M['eyes'],
         outward=V(0, -1, 0))

    tache = [(0.0, 1.302, 0.006), (0.022, 1.3, 0.006), (0.04, 1.283, 0.005), (0.046, 1.264, 0.004),
             (0.03, 1.281, 0.008), (0.0, 1.289, 0.008)]
    verts = [on_face(triangles, x, z, lift) for x, z, lift in tache]
    verts += [mirror(p) for p in verts[1:5]]
    faces = [(0, 1, 4, 5), (1, 2, 4), (2, 3, 4), (0, 5, 9, 6), (6, 9, 7), (7, 9, 8)]
    part('moustache', verts, faces, M['stubble'], outward=V(0, -1, 0))


BEARD_ROWS = [
    [(1.33, 3.0, 0.004), (1.3, 2.45, 0.005), (1.27, 1.6, 0.005), (1.258, 0.8, 0.005), (1.256, 0.0, 0.005)],
    [(1.27, 3.05, 0.008), (1.245, 2.4, 0.01), (1.23, 1.55, 0.011), (1.224, 0.8, 0.012), (1.222, 0.0, 0.012)],
    [(1.23, 3.1, 0.002), (1.215, 2.5, 0.004), (1.208, 1.6, 0.008), (1.206, 0.8, 0.012), (1.206, 0.0, 0.012)],
]


def beard():
    rings = []
    for row in BEARD_ROWS:
        left = [skull_point(z, column, depth) for z, column, depth in row]
        rings.append([mirror(p) for p in left] + left[-2::-1])
    verts, faces, _ = loft(rings, closed=False)
    part('beard', verts, faces, M['stubble'], inside=V(0, FACE_Y, 1.29))


N_HAIR = 13
HAIR_START = 56
HAIR_FALL = [
    (1.42, 0.114, 0.112, HEAD_Y, 0.0, 0.0),
    (1.29, 0.136, 0.156, 0.05, 0.01, 0.0),
    (1.17, 0.168, 0.226, 0.07, 0.012, 0.03),
]
HAIR_SIDE_RISE = 0.062
HAIR_LOCKS = [
    (V(0.11, 0.035, 1.31), V(0.165, 0.07, 1.228), 0.022, 0.01),
]


def hair_ring(z, rx, ry, cy, ridge, ragged, last):
    ring = []
    for i in range(N_HAIR):
        phi = math.radians(HAIR_START + (360 - 2 * HAIR_START) * i / (N_HAIR - 1))
        out = 1 + (ridge / rx if i % 2 else -0.3 * ridge / rx)
        tip = (ragged * (0.6 + 0.4 * ((i * 7) % 5) / 4) if i % 2 else -0.25 * ragged) if last else 0.0
        rise = HAIR_SIDE_RISE * max(0.0, math.sin(phi)) ** 2 if last else 0.0
        ring.append(V(out * rx * math.sin(phi), cy - out * ry * math.cos(phi), z - tip + rise))
    return ring


def hair():
    rings = [hair_ring(*level, k == len(HAIR_FALL) - 1) for k, level in enumerate(HAIR_FALL)]
    verts, faces, _ = loft(rings, closed=False)
    part('hair', verts, faces, M['hair'], inside=lambda c: V(0, HEAD_Y, min(c.z, 1.34)))
    for s in (-1, 1):
        for k, (root, tip, width, bulge) in enumerate(HAIR_LOCKS):
            strand(f'lock-{s}-{k}', mirrored(root, s), mirrored(tip, s), width, V(s, 0.2, 0.3), M['hair'],
                   bulge=bulge)


N_HELM = 12
HELM = [
    (1.398, 1.394, 1.404, 0.127, 0.0),
    (1.447, 1.447, 1.451, 0.128, 0.0),
    (1.452, 1.452, 1.456, 0.117, 0.0),
    (1.53, 1.53, 1.532, 0.106, 0.012),
    (1.59, 1.59, 1.59, 0.066, 0.01),
]
HELM_BANDS = [1, 0, 0, 0]
HELM_TOP = V(0, HEAD_Y, 1.628)
CHEEK_GUARD = [
    (V(0.129, 0.068, 1.402), V(0.126, -0.074, 1.402)),
    (V(0.125, 0.058, 1.322), V(0.12, -0.084, 1.318)),
    (V(0.113, 0.032, 1.248), V(0.108, -0.052, 1.236)),
]
CHEEK_THICK = 0.01
NASAL = [(1.43, 0.016, -0.1), (1.35, 0.013, -0.115), (1.298, 0.019, -0.128)]
NASAL_RIDGE = 0.008
NECK_GUARD = [math.radians(a) for a in (18, 42, 66, 90, 114, 138, 162)]


def helm_ring(z_side, z_back, z_front, r, ridge):
    ring = []
    for i in range(N_HELM):
        a = math.tau * i / N_HELM
        back, front = max(0.0, math.sin(a)) ** 2, max(0.0, -math.sin(a)) ** 2
        z = z_side + (z_back - z_side) * back + (z_front - z_side) * front
        k = r + (ridge if i in (3, 9) else 0.0)
        ring.append(V(k * math.cos(a), HEAD_Y + k * math.sin(a), z))
    return ring


def helm():
    rings = [helm_ring(*level) for level in HELM]
    verts, faces, bands = loft(rings)
    face_mats = [HELM_BANDS[b] for b in bands]
    apex, last = len(verts), (len(rings) - 1) * N_HELM
    verts.append(HELM_TOP)
    faces += [(last + i, last + (i + 1) % N_HELM, apex) for i in range(N_HELM)]
    face_mats += [0] * N_HELM
    part('helm', verts, faces, [M['steel'], M['trim']], face_mats, inside=V(0, HEAD_Y, 1.45))
    cheek_guards()
    nasal()
    neck_guard()
    rings = [ellipse(0, HEAD_Y + 0.012, z, 0.024, 0.03, 4, 45) for z in (1.6, 1.64)]
    verts, faces, _ = loft(rings)
    faces.append((4, 5, 6, 7))
    part('crest-socket', verts, faces, M['trim'], inside=V(0, HEAD_Y + 0.012, 1.62))


def cheek_guards():
    for s in (-1, 1):
        outer = [mirrored(p, s) for row in CHEEK_GUARD for p in row]
        inner = [p - V(s * CHEEK_THICK, 0, 0) for p in outer]
        verts = outer + inner
        faces = wind(verts, [(0, 1, 3, 2), (2, 3, 5, 4)], outward=V(s, 0, 0))
        faces += wind(verts, [(6, 7, 9, 8), (8, 9, 11, 10)], outward=V(-s, 0, 0))
        faces += wind(verts, [(1, 7, 9, 3), (3, 9, 11, 5)], outward=V(0, -1, 0))
        faces += wind(verts, [(0, 2, 8, 6), (2, 4, 10, 8)], outward=V(0, 1, 0))
        faces += wind(verts, [(4, 5, 11, 10)], outward=V(0, 0, -1))
        part(f'cheek-guard-{s}', verts, faces, M['steel'])


def nasal():
    rows = [[V(-half, y, z), V(0, y - NASAL_RIDGE, z), V(half, y, z)] for z, half, y in NASAL]
    verts, faces, _ = loft(rows, closed=False)
    part('nasal', verts, faces, M['steel'], outward=V(0, -1, 0))


def neck_guard():
    brim = [V(0.124 * math.cos(a), HEAD_Y + 0.124 * math.sin(a), 1.402) for a in NECK_GUARD]
    flare = [V(0.142 * math.cos(a), HEAD_Y + 0.152 * math.sin(a), 1.338 - 0.008 * (k % 2))
             for k, a in enumerate(NECK_GUARD)]
    verts, faces, _ = loft([brim, flare], closed=False)
    part('neck-guard', verts, faces, M['steel'], inside=V(0, HEAD_Y, 1.42))


PLUME_LINE = [V(0, HEAD_Y + 0.012, 1.63), V(0, 0.1, 1.676), V(0, 0.18, 1.642), V(0.004, 0.24, 1.55),
              V(0.008, 0.27, 1.42)]
PLUME_RADII = [(0.026, 0.024), (0.046, 0.04), (0.056, 0.046), (0.06, 0.047), (0.064, 0.046)]
PLUME_GROOVE = 0.8
PLUME_LOCKS = [(-0.034, 0.3, 0.026, 0.02, 0.04), (0.0, 0.34, 0.03, 0.026, 0.0), (0.034, 0.27, 0.026, 0.022, 0.03)]


def plume():
    rings = path_rings(PLUME_LINE, PLUME_RADII, 6, 90, V(1, 0, 0))
    for ring in rings:
        centre = sum(ring, Vector()) / len(ring)
        for i in (1, 3, 5):
            ring[i] = centre.lerp(ring[i], PLUME_GROOVE)
    verts, faces, _ = loft(rings)
    last = (len(rings) - 1) * 6
    faces.append(tuple(range(last, last + 6)))
    faces = wind(verts, faces, inside=nearest_on_polyline(PLUME_LINE))
    part('plume', verts, faces, M['plume'])
    end = PLUME_LINE[-1]
    for k, (x, length, width, bulge, back) in enumerate(PLUME_LOCKS):
        root = end + V(x, 0.0, 0.05)
        tip = end + V(1.6 * x, 0.024 + back, -length)
        strand(f'plume-lock-{k}', root, tip, width, V(0.3 * x / 0.034, 1, 0), M['plume'], bulge=bulge, ridge=0.016)


N_MANTLE = 13
MANTLE = [
    (1.072, 0.303, 0.2, 0.05, 14, 0.018, 0.012),
    (1.135, 0.312, 0.207, 0.05, 12, 0.0, 0.012),
    (1.205, 0.236, 0.172, 0.05, 11, 0.0, 0.022),
    (1.2, 0.118, 0.112, 0.055, 16, 0.0, 0.065),
]
CLASP = V(0, -0.155, 1.16)


def mantle_ring(z, rx, ry, cy, gap, fold, rise):
    ring = []
    for i in range(N_MANTLE):
        a = math.radians(-90 + gap + (360 - 2 * gap) * i / (N_MANTLE - 1))
        k = 1 + (fold / ry if i % 2 else 0)
        lift = rise * (1 + math.sin(a)) / 2 - (0.016 if fold and i % 2 else 0)
        ring.append(V(k * rx * math.cos(a), cy + k * ry * math.sin(a), z + lift))
    return ring


def mantle():
    with bone('spine'):
        rings = [mantle_ring(*level) for level in MANTLE]
        verts, faces, _ = loft(rings, closed=False)
        part('mantle', verts, faces, M['team'], inside=V(0, 0.05, 1.08))
        cone('clasp', CLASP, CLASP + V(0, -0.018, 0.004), 0.022, M['trim'], n=6, phase=90,
             back=CLASP + V(0, 0.012, 0))


N_CAPE = 13
CAPE = [
    (1.13, 1.13, 0.27, 0.2, 0.05, 30, 0.0),
    (1.03, 1.045, 0.25, 0.2, 0.058, 26, 0.014),
    (0.93, 0.955, 0.232, 0.204, 0.064, 22, 0.024),
    (0.83, 0.86, 0.222, 0.208, 0.07, 18, 0.034),
]


def cape():
    with bone('cape'):
        rings = []
        for k, (middle, edge, rx, ry, cy, spread, fold) in enumerate(CAPE):
            ring = []
            for i in range(N_CAPE):
                a = math.radians(spread + (180 - 2 * spread) * i / (N_CAPE - 1))
                ridge = i % 2
                r = 1 + (fold / ry if ridge else -0.35 * fold / ry)
                z = edge + (middle - edge) * math.sin(a) ** 2
                if k == len(CAPE) - 1:
                    z -= 0.012 if ridge else -0.004
                ring.append(V(r * rx * math.cos(a), cy + r * ry * math.sin(a), z))
            rings.append(ring)
        verts, faces, _ = loft(rings, closed=False)
        part('cape', verts, faces, M['team'], inside=lambda c: V(0, 0.05, c.z))
    joint('cape_top', V(0, 0.2, 1.13))
    joint('cape_hem', V(0, 0.27, 0.83))


SHAFT_BACK, SHAFT_UP, POINT = 0.46, 0.7, 0.3
SOCKET, SOCKET_LONG = [(0.0, 0.021), (1.0, 0.017)], 0.07
BLADE = [(0.07, 0.016, 0.006, 0.013), (0.13, 0.05, 0.014, 0.012), (0.23, 0.032, 0.008, 0.008)]


def spear(banner=None):
    with bone('hand_r'):
        point, u = (banner or spear_parts)()
    hold('r', LEANING @ R_FIST, point, point + 0.1 * u)


def spear_parts(up=SHAFT_UP):
    grip = LEANING @ R_FIST
    along = SPEAR
    butt, top = grip - SHAFT_BACK * along, grip + up * along
    tube('shaft', butt, top, [(0, 0.019), (1, 0.017)], M['wood'])
    cone('butt', butt, butt - 0.06 * along, 0.021, M['steel'], n=6, back=butt + 0.02 * along)
    tube('socket', top, top + SOCKET_LONG * along, SOCKET, M['trim'], n=6, phase=30)
    u, v = frame(along)
    return spearhead(top, along, u, v), u


def spearhead(top, along, u, v):
    rings = []
    for t, wide, flat_, thick in BLADE:
        c = top + t * along
        rings.append([c + wide * u, c + flat_ * u + thick * v, c - flat_ * u + thick * v, c - wide * u,
                      c - flat_ * u - thick * v, c + flat_ * u - thick * v])
    verts, faces, _ = loft(rings)
    face_mats = [1 if k % 6 in (1, 4) else 0 for k in range(len(faces))]
    point, last = top + POINT * along, (len(rings) - 1) * 6
    verts.append(point)
    faces += [(last + i, last + (i + 1) % 6, len(verts) - 1) for i in range(6)]
    face_mats += [0] * 6
    faces += [tuple(range(6))]
    face_mats += [0]
    faces = wind(verts, faces, inside=nearest_on_polyline([top - 0.01 * along, point]))
    part('spearhead', verts, faces, [M['steel'], M['fuller']], face_mats)
    return point


def reins(mount):
    hand_at = LEANING @ L_FIST
    for s, bit in zip((-1, 1), mount.bits):
        mid = mount.turned(V(s * 0.125, -0.52, 0.92))
        held = hand_at + V(-s * 0.012, 0.0, -0.01)
        path = [bit, mid, held]
        width = V(0, 0, 0.012)
        verts = [p + width for p in path] + [p - width for p in path]
        faces = [(0, 1, 4, 3), (1, 2, 5, 4)]

        def end(p, bit=bit, held=held):
            return 'mount_head' if (p - bit).length < 0.02 else 'hand_l' if (p - held).length < 0.02 else None

        with bone('mount_neck', follows=end):
            part(f'rein-{s}', verts, faces, M['leather'], outward=V(s, 0, 0))


CLIPS = tweened({
    'move': ('gallop', {}),
    'attack': ('spear', {'long_step': True}),
    'cast': ('spear', {}),
    'stun': ('reel', {}),
    'death': ('fall', {}),
})


def seat_surface():
    return Surface(*(bpy.data.objects[name] for name in ('horse-body', 'horse-cloth')))


def build(shield=None, crown=None, banner=None, rigged=True):
    reset()
    make_materials()
    mount = horse(COAT, POINTS, blaze=BLAZE, stripe=True, tack='saddle-cloth', raised='left', turn=20, rigged=rigged)
    rider_legs()
    fixed = set(bpy.context.scene.objects)
    torso(seat_surface())
    arms()
    if shield is not None:
        shield()
    head(crown)
    mantle()
    cape()
    for obj in bpy.context.scene.objects:
        if obj not in fixed:
            obj.data.transform(LEANING)
    spear(banner)
    reins(mount)
    return Rig(kind='mounted', mount=mount.rig, bones={'cape': ('spine', 'cape_top', 'cape_hem')}, clips=CLIPS)


def main():
    finish('eomer', budget=MOUNTED_BUDGET, rig=build())


if __name__ == '__main__':
    main()
