import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from clips import fit
from kit import (
    BOOTS,
    EYES,
    LEATHER,
    MAIL,
    STEEL,
    WOOD,
    V,
    bent_tube,
    bone,
    box,
    cone,
    finish,
    frame,
    lean,
    loft,
    material,
    mirror,
    newell,
    part,
    reset,
    strand,
    team_material,
    trim_material,
    tube,
)
from rig import Rig, hold, joint

SKIN = 0xE4B999
HAIR = 0xDCB767
BROWS = 0x9C7642
LIPS = 0xA46D5C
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
        mail=material('mail', MAIL, roughness=0.8, metallic=0.05),
        skin=material('skin', SKIN, roughness=0.85),
        hair=material('hair', HAIR, roughness=0.75),
        brows=material('brows', BROWS, roughness=0.8),
        lips=material('lips', LIPS, roughness=0.8),
        eyes=material('eyes', EYES, roughness=0.6),
        tunic=material('tunic', TUNIC, roughness=0.9),
        paint=material('paint', TUNIC, roughness=0.8),
        leather=material('leather', LEATHER, roughness=0.85),
        strap=material('strap', STRAP, roughness=0.85),
        boots=material('boots', BOOTS, roughness=0.9),
        sole=material('sole', SOLE, roughness=0.9),
        wood=material('wood', WOOD, roughness=0.85),
        trim=trim_material(),
    )


def triangles(verts, faces, keep=lambda centre: True):
    found = []
    for face in faces:
        points = [verts[i] for i in face]
        if keep(sum(points, Vector()) / len(points)):
            found += [(points[0], points[k], points[k + 1]) for k in range(1, len(points) - 1)]
    return found


def surface_y(found, x, z, side):
    best = None
    for a, b, c in found:
        det = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z)
        if abs(det) < 1e-12:
            continue
        u = ((x - a.x) * (c.z - a.z) - (c.x - a.x) * (z - a.z)) / det
        v = ((b.x - a.x) * (z - a.z) - (x - a.x) * (b.z - a.z)) / det
        if u >= -1e-9 and v >= -1e-9 and u + v <= 1 + 1e-9:
            y = a.y + u * (b.y - a.y) + v * (c.y - a.y)
            if best is None or (y - best) * side > 0:
                best = y
    if best is None:
        raise ValueError(f'nothing at ({x}, {z})')
    return best


R_HIP, R_ANKLE, R_YAW = V(-0.08, 0.02, 0.64), V(-0.125, 0.085, 0.10), -14
L_HIP, L_ANKLE, L_YAW = V(0.08, -0.01, 0.64), V(0.12, -0.095, 0.10), 10

FOOT = [
    (0.0, [(0.057, -0.012), (0.047, 0.066), (0.042, -0.144)]),
    (0.022, [(0.06, -0.012), (0.05, 0.07), (0.045, -0.149)]),
    (0.068, [(0.06, -0.006), (0.052, 0.07), (0.045, -0.11)]),
    (0.15, [(0.055, 0.004), (0.048, 0.056), (0.043, -0.046)]),
]
SOLE_BANDS = 1
SHAFT = [(0.26, 0.054), (0.40, 0.064)]
ANKLE_STRAP = [(0.178, 0.0585), (0.206, 0.0595)]
KNEE_AHEAD = 0.012
THIGH = (0.072, 0.05)
THIGH_INTO_BOOT = 0.045


def leg(side, hip, ankle, yaw):
    s = side[0]
    out = 1 if hip.x > 0 else -1
    turn = Matrix.Rotation(math.radians(yaw), 3, 'Z')
    at = V(ankle.x, ankle.y, 0)
    up = hip - ankle

    def axis(z):
        return ankle + up * ((z - ankle.z) / up.z) if z > ankle.z else V(at.x, at.y, z)

    def around(z, r, n=6, phase=0.0):
        c = axis(z)
        return [c + turn @ V(r * math.cos(a), r * math.sin(a), 0)
                for a in (math.radians(phase + 360 * i / n) for i in range(n))]

    rings = []
    for z, (side_, heel, toe) in FOOT:
        outline = [side_, heel, (-heel[0], heel[1]), (-side_[0], side_[1]), (-toe[0], toe[1]), toe]
        rings.append([at + turn @ V(x, y, z) for x, y in outline])
    rings += [around(z, r) for z, r in SHAFT]
    ankle_ring = len(FOOT) - 1
    with bone(f'foot_{s}'):
        verts, faces, bands = loft(rings[:ankle_ring + 1])
        part(f'foot-{side}', verts, faces, [M['boots'], M['sole']], [1 if b < SOLE_BANDS else 0 for b in bands],
             inside=lambda c: axis(c.z))
    with bone(f'shin_{s}'):
        verts, faces, _ = loft(rings[ankle_ring:])
        part(f'boot-{side}', verts, faces, M['boots'], inside=lambda c: axis(c.z))
        verts, faces, _ = loft([around(z, r, 6, 30) for z, r in ANKLE_STRAP])
        part(f'ankle-strap-{side}', verts, faces, M['strap'], inside=lambda c: axis(c.z))
        outward = turn @ V(out, 0, 0)
        middle = axis(0.192) + 0.058 * outward
        box(f'boot-buckle-{side}', middle, [outward, V(0, 0, 1), outward.cross(V(0, 0, 1))], (0.005, 0.016, 0.014),
            M['trim'])
    knee = axis(SHAFT[-1][0]) + KNEE_AHEAD * (turn @ V(0, -1, 0))
    with bone(f'thigh_{s}'):
        tube(f'thigh-{side}', hip, knee, [(0.0, THIGH[0]), (1 + THIGH_INTO_BOOT / (knee - hip).length, THIGH[1])],
             M['tunic'])
    joint(f'hip_{s}', hip)
    joint(f'knee_{s}', knee)
    joint(f'ankle_{s}', ankle)
    joint(f'toe_{s}', at + turn @ V(0, -0.13, 0.03))


def legs():
    leg('right', R_HIP, R_ANKLE, R_YAW)
    leg('left', L_HIP, L_ANKLE, L_YAW)


N_KIRTLE = 15
KIRTLE = [
    (0.64, 0.15, 0.12, 0.0, 2, 0.0),
    (0.555, 0.176, 0.15, 0.003, 2, 0.008),
    (0.46, 0.206, 0.182, 0.007, 4, 0.018),
    (0.37, 0.234, 0.212, 0.012, 7, 0.03),
]
KIRTLE_HEM = (0.018, 0.014)


def skirt_ring(z, rx, ry, cy, gap, fold, n, hem=None):
    ring = []
    for i in range(n):
        a = math.radians(-90 + gap + (360 - 2 * gap) * i / (n - 1))
        ridge = i % 2
        k = 1 + (fold / ry if ridge else -0.3 * fold / ry)
        drop = 0.0
        if hem is not None:
            back, low = hem
            drop = back * (1 + math.sin(a)) / 2 + (low if ridge else 0.0)
        ring.append(V(k * rx * math.cos(a), cy + k * ry * math.sin(a), z - drop))
    return ring


def skirt(name, levels, hem, mats, band_mats=None, n=N_KIRTLE):
    rings = [skirt_ring(*level, n, hem if k == len(levels) - 1 else None) for k, level in enumerate(levels)]
    verts, faces, bands = loft(rings, closed=False)
    face_mats = [band_mats[b] for b in bands] if band_mats else None
    return part(name, verts, faces, mats, face_mats, inside=lambda c: V(0, 0.005, c.z))


def kirtle(made=None):
    with bone('hips'):
        (made or kirtle_part)()
    joint('pelvis', PELVIS)


def kirtle_part():
    skirt('kirtle', KIRTLE, KIRTLE_HEM, M['tunic'])


N_BODY = 12
MAIL_SKIRT = [
    (0.578, 0.2, 0.17, 0.004),
    (0.665, 0.172, 0.138, 0.0),
    (0.75, 0.14, 0.106, -0.004),
]
MAIL_DAG = 0.016
BELT = [(0.742, 0.146, 0.114, -0.004), (0.794, 0.142, 0.11, -0.004)]
BUCKLE = V(0, -0.122, 0.768)
CHEST = [
    (0.76, 0.128, 0.098, -0.004, 0.0),
    (0.83, 0.142, 0.106, -0.004, 0.0),
    (0.9, 0.162, 0.114, -0.004, 0.02),
    (0.968, 0.172, 0.106, 0.008, 0.0),
    (1.008, 0.058, 0.054, 0.012, 0.0),
]
PELVIS, WAIST = V(0, 0.0, 0.64), V(0, -0.004, 0.77)


def body_ring(z, rx, ry, cy, forward=0.0, dag=0.0):
    ring = []
    for i in range(N_BODY):
        a = math.tau * (i + 0.5) / N_BODY
        push = forward * max(0.0, -math.sin(a)) ** 2
        ring.append(V(rx * math.cos(a), cy + ry * math.sin(a) - push, z - (dag if i % 2 else 0.0)))
    return ring


def torso():
    with bone('hips'):
        rings = [body_ring(*level, dag=MAIL_DAG if k == 0 else 0.0) for k, level in enumerate(MAIL_SKIRT)]
        verts, faces, _ = loft(rings)
        part('mail-skirt', verts, faces, M['mail'], inside=lambda c: V(0, 0, c.z))
        verts, faces, _ = loft([body_ring(*level) for level in BELT])
        part('belt', verts, faces, M['leather'], inside=lambda c: V(0, 0, c.z))
        axes = [V(0, -1, 0), V(1, 0, 0), V(0, 0, 1)]
        box('buckle', BUCKLE, axes, (0.01, 0.026, 0.03), M['trim'], 0.75)
        belt_end()
        pouch()
    rings = [body_ring(*level) for level in CHEST]
    verts, faces, _ = loft(rings)
    with bone('spine'):
        part('chest', verts, faces, M['mail'], inside=lambda c: V(0, 0, c.z))
    joint('waist', WAIST)


def belt_end():
    top = BUCKLE + V(0.03, 0.006, -0.004)
    path = [top, top + V(0.014, -0.012, -0.05), top + V(0.02, -0.01, -0.11)]
    verts = []
    for p in path:
        verts += [p + V(-0.012, 0, 0), p + V(0.012, 0, 0)]
    part('belt-end', verts, [(0, 1, 3, 2), (2, 3, 5, 4)], M['leather'], outward=V(0, -1, 0))


def pouch():
    at = V(-0.14, -0.086, 0.715)
    out = V(-0.62, -0.78, 0).normalized()
    axes = [V(0, 0, -1), out.cross(V(0, 0, 1)), out]
    box('pouch', at, axes, (0.036, 0.032, 0.018), M['leather'], 0.85)
    box('pouch-flap', at + V(0, 0, 0.022) + 0.01 * out, axes, (0.015, 0.035, 0.012), M['strap'], 0.9)


HEAD = [
    (1.0, [(0, -0.046), (0.026, -0.042), (0.044, -0.024), (0.052, 0.006), (0.05, 0.034), (0.034, 0.05),
           (0, 0.056)]),
    (1.09, [(0, -0.104, -0.012), (0.026, -0.1, -0.008), (0.056, -0.076), (0.078, -0.03), (0.08, 0.032),
            (0.06, 0.07), (0, 0.084)]),
    (1.148, [(0, -0.121), (0.03, -0.116), (0.072, -0.09), (0.1, -0.034), (0.104, 0.046), (0.082, 0.09),
             (0, 0.104)]),
    (1.205, [(0, -0.124), (0.034, -0.12), (0.088, -0.103), (0.114, -0.034), (0.118, 0.05), (0.094, 0.1),
             (0, 0.116)]),
    (1.25, [(0, -0.123), (0.036, -0.108), (0.084, -0.1), (0.12, -0.03), (0.124, 0.054), (0.1, 0.104),
            (0, 0.122)]),
    (1.286, [(0, -0.127), (0.042, -0.122), (0.088, -0.106), (0.122, -0.026), (0.126, 0.056), (0.102, 0.106),
             (0, 0.124)]),
    (1.345, [(0, -0.117), (0.044, -0.112), (0.086, -0.094), (0.12, -0.018), (0.122, 0.058), (0.1, 0.1),
             (0, 0.12)]),
    (1.392, [(0, -0.078), (0.04, -0.074), (0.07, -0.058), (0.092, -0.006), (0.092, 0.05), (0.072, 0.084),
             (0, 0.098)]),
]
SKIN_COLUMNS = [set(range(12))] + [{0, 1, 2, 9, 10, 11}] * 4 + [{0, 1, 10, 11}, set()]
NECK = V(0, 0.012, 1.02)
CROWN = V(0, 0.015, 1.414)


def head_ring(z, half):
    left = [V(p[0], p[1], z + (p[2] if len(p) > 2 else 0.0)) for p in half]
    return left + [mirror(p) for p in reversed(left[1:-1])]


def head_rings():
    return [head_ring(z, half) for z, half in HEAD]


def head():
    with bone('head'):
        rings = head_rings()
        skull(rings)
        face(rings)
        cap()
    joint('neck', NECK)
    joint('crown', CROWN)
    return rings


def skull(rings):
    n = len(rings[0])
    verts, faces, bands = loft(rings)
    face_mats = [0 if k % n in SKIN_COLUMNS[b] else 1 for k, b in enumerate(bands)]
    apex, last = len(verts), (len(rings) - 1) * n
    verts.append(CROWN)
    faces += [(last + i, last + (i + 1) % n, apex) for i in range(n)]
    face_mats += [1] * n
    part('head', verts, faces, [M['skin'], M['hair']], face_mats, inside=V(0, 0.01, 1.22))


def face_triangles(rings):
    found = []
    for lo, hi in zip(rings[1:], rings[2:]):
        for a, b in ((9, 10), (10, 11), (11, 0), (0, 1), (1, 2), (2, 3)):
            found += [(lo[a], lo[b], hi[b]), (lo[a], hi[b], hi[a])]
    return found


def on_face(found, x, z, lift):
    return V(x, surface_y(found, x, z, -1) - lift, z)


EYE = [(0.024, 1.251), (0.046, 1.263), (0.078, 1.258), (0.06, 1.248), (0.04, 1.246)]
BROW = [(0.018, 1.274, 0.005), (0.05, 1.289, 0.006), (0.088, 1.283, 0.005), (0.086, 1.276, 0.004),
        (0.05, 1.281, 0.005), (0.02, 1.268, 0.004)]
UPPER_LIP = [(-0.027, 1.147), (-0.011, 1.154), (0.0, 1.151), (0.011, 1.154), (0.027, 1.147), (0.0, 1.145)]
LOWER_LIP = [(-0.021, 1.144), (0.0, 1.145), (0.021, 1.144), (0.0, 1.133)]


def face(rings):
    found = face_triangles(rings)
    top, cheek = on_face(found, 0.0, 1.27, -0.002), on_face(found, 0.014, 1.236, -0.002)
    wing, under = on_face(found, 0.02, 1.188, -0.001), on_face(found, 0.0, 1.181, -0.001)
    bridge, tip = V(0, top.y - 0.011, 1.232), V(0, under.y - 0.02, 1.196)
    verts = [top, bridge, tip, under, wing, cheek, mirror(wing), mirror(cheek)]
    faces = [(0, 5, 1), (5, 4, 1), (1, 4, 2), (4, 3, 2), (0, 1, 7), (7, 1, 6), (1, 2, 6), (6, 2, 3)]
    part('nose', verts, faces, M['skin'], inside=V(0, -0.09, 1.22))
    for s in (-1, 1):
        verts = [on_face(found, s * x, z, 0.003) for x, z in EYE]
        part(f'eye-{s}', verts, [(0, 1, 4), (1, 3, 4), (1, 2, 3)], M['eyes'], outward=V(0, -1, 0))
        verts = [on_face(found, s * x, z, lift) for x, z, lift in BROW]
        part(f'brow-{s}', verts, [(0, 1, 4, 5), (1, 2, 3, 4)], M['brows'], outward=V(0, -1, 0.3))
    verts = [on_face(found, x, z, 0.003) for x, z in UPPER_LIP]
    part('lip-upper', verts, [(0, 1, 5), (1, 2, 5), (2, 3, 5), (3, 4, 5)], M['lips'], outward=V(0, -1, 0))
    verts = [on_face(found, x, z, 0.0045 if k == 1 else 0.003) for k, (x, z) in enumerate(LOWER_LIP)]
    part('lip-lower', verts, [(0, 1, 3), (1, 2, 3)], M['lips'], outward=V(0, -1, -0.3))


N_CAP = 13
CAP_TOP = V(0, 0.026, 1.423)
CAP = [
    (1.398, 0.106, 0.106, 0.016, 7, 0.006, 0.0, 0.004),
    (1.336, 0.136, 0.137, 0.01, 30, 0.012, 0.0, 0.0),
    (1.232, 0.144, 0.146, 0.016, 49, 0.014, 0.0, 0.0),
    (1.132, 0.144, 0.15, 0.024, 57, 0.012, 0.032, 0.0),
]
PARTED = 0.93


def cap_ring(z, rx, ry, cy, start, ridge, ragged, parted):
    ring = []
    for i in range(N_CAP):
        phi = math.radians(start + (360 - 2 * start) * i / (N_CAP - 1))
        edge = i in (0, N_CAP - 1)
        out = PARTED if edge and parted else 1 + (ridge / rx if i % 2 else -0.3 * ridge / rx)
        tip = (ragged * (0.6 + 0.4 * ((i * 7) % 5) / 4) if i % 2 else -0.25 * ragged)
        ring.append(V(out * rx * math.sin(phi), cy - out * ry * math.cos(phi), z - tip - (parted if edge else 0.0)))
    return ring


FRINGE = (V(0.016, -0.094, 1.394), V(0.118, -0.096, 1.24), 0.022, 0.02)


def cap():
    verts, faces, _ = loft([cap_ring(*level) for level in CAP], closed=False)
    verts.append(CAP_TOP)
    faces += [(i, i + 1, len(verts) - 1) for i in range(N_CAP - 1)]
    part('hair-cap', verts, faces, M['hair'], inside=lambda c: V(0, 0.01, min(c.z, 1.3)))
    root, tip, width, bulge = FRINGE
    for s in (-1, 1):
        strand(f'fringe-{s}', V(s * root.x, root.y, root.z), V(s * tip.x, tip.y, tip.z), width, V(s * 0.5, -0.85, 0.15),
               M['hair'], bulge=bulge)


LOCK = [
    (1.236, [(0.09, -0.074), (0.11, -0.062), (0.13, -0.036), (0.142, -0.004)]),
    (1.12, [(0.094, -0.086), (0.12, -0.082), (0.144, -0.052), (0.154, -0.012)]),
    (1.02, [(0.096, -0.104), (0.126, -0.108), (0.152, -0.082), (0.164, -0.04)]),
]
LOCK_ON_MANTLE = (0.935, [(0.1, 0.008), (0.128, 0.016), (0.156, 0.012), (0.17, 0.008)])
LOCK_TIPS = [(0.108, -0.15, 0.858), (0.136, -0.16, 0.83), (0.16, -0.13, 0.872)]
LOCK_STRANDS = [(V(0.1, -0.08, 1.2), V(0.09, -0.14, 0.9), 0.016, 0.012)]


def side_locks(front):
    with bone('spine', follows=under_cap):
        locks(front)


def locks(front):
    for s in (-1, 1):
        rows = [[V(s * x, y, z) for x, y in row] for z, row in LOCK]
        z, row = LOCK_ON_MANTLE
        rows.append([V(s * x, surface_y(front, s * x, z, -1) - lift, z) for x, lift in row])
        verts, faces, _ = loft(rows, closed=False)
        last = len(verts) - 4
        for k, (x, y, z) in enumerate(LOCK_TIPS):
            verts.append(V(s * x, y, z))
            faces.append((last + k, last + k + 1, len(verts) - 1))
        part(f'lock-{s}', verts, faces, M['hair'], inside=lambda c: V(0, 0.0, c.z))
        for k, (root, tip, width, bulge) in enumerate(LOCK_STRANDS):
            strand(f'lock-strand-{s}-{k}', V(s * root.x, root.y, root.z), V(s * tip.x, tip.y, tip.z), width,
                   V(s * 0.3, -1, 0), M['hair'], bulge=bulge)


N_MANTLE = 16
MANTLE = [
    (0.912, 0.9, 0.878, 0.242, 0.16, 0.008, 0.014, 0.016),
    (0.975, 0.955, 0.932, 0.25, 0.165, 0.008, 0.006, 0.0),
    (1.012, 1.016, 0.962, 0.172, 0.132, 0.01, 0.0, 0.0),
    (1.03, 1.06, 1.0, 0.068, 0.064, 0.012, 0.0, 0.0),
]


def mantle_ring(side, back, front, rx, ry, cy, fold, drop):
    ring = []
    for i in range(N_MANTLE):
        a = math.tau * i / N_MANTLE
        s = math.sin(a)
        z = side + (back - side) * max(0.0, s) ** 2 + (front - side) * max(0.0, -s) ** 2
        ridge = i % 2
        k = 1 + (fold / ry if ridge else 0.0)
        ring.append(V(k * rx * math.cos(a), cy + k * ry * s, z - (drop if ridge else 0.0)))
    return ring


def mantle_rings():
    return [mantle_ring(*level) for level in MANTLE]


def mantle():
    verts, faces, _ = loft(mantle_rings())
    part('mantle', verts, faces, M['team'], inside=V(0, 0.01, 0.9))
    brooches()
    return triangles(verts, faces, lambda c: c.y > 0.03), triangles(verts, faces, lambda c: c.y < -0.03)


def brooches():
    for side, shoulder, elbow in (('right', R_SHOULDER, R_ELBOW), ('left', L_SHOULDER, L_ELBOW)):
        top, normal = shoulder_top(shoulder, elbow)
        cone(f'brooch-{side}', top - 0.004 * normal, top + 0.016 * normal, 0.028, M['trim'], n=6, back=None)


def shoulder_top(shoulder, elbow):
    _, v = frame(elbow - shoulder)
    up = -v if v.z < 0 else v
    return shoulder + 0.05 * up, (up + V(0, 0, 1)).normalized()


N_CAPE = 13
CAPE = [
    (0.93, 0.93, 0.218, 0.152, 0.012, 30, 0.0),
    (0.8, 0.815, 0.222, 0.164, 0.018, 27, 0.012),
    (0.68, 0.71, 0.228, 0.177, 0.026, 22, 0.022),
    (0.57, 0.62, 0.234, 0.19, 0.032, 18, 0.034),
]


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
                z -= 0.012 if ridge else -0.004
            ring.append(V(r * rx * math.cos(a), cy + r * ry * math.sin(a), z))
        rings.append(ring)
    verts, faces, _ = loft(rings, closed=False)
    part('cape', verts, faces, M['team'], inside=lambda c: V(0, 0.0, c.z))
    return triangles(verts, faces)


FALL_TOP = (1.29, 0.122, 0.11, 0.022, 80)
FALL_NAPE = (1.1, 0.14, 0.12, 0.03, 84)
FALL = [(0.95, 0.132), (0.82, 0.106)]
FALL_LIFT = (0.008, 0.026, 0.012, 0.03, 0.014, 0.03, 0.012, 0.026, 0.008)
FALL_TIPS = [(0.75, 0.742, 0.02), (0.25, 0.7, 0.022), (-0.25, 0.722, 0.022), (-0.75, 0.75, 0.02)]
OVER_TOP = (1.2, 0.1, 0.158)
OVER = [(0.98, 0.094, 0.036), (0.86, 0.07, 0.04)]
OVER_TIPS = [(0.5, 0.78, 0.042), (-0.5, 0.762, 0.042)]
UNDER_CAP = 1.15
BACK_STRANDS = (V(0.05, 0.172, 1.16), (0.064, 0.74, 0.05), 0.022, 0.02)


def fall_arc(across, z, rx, ry, cy, wrap, lift=None):
    lift = lift or [0.0] * len(across)
    return [V(rx * math.sin(math.radians(f * wrap)), cy + (ry + o) * math.cos(math.radians(f * wrap)), z)
            for f, o in zip(across, lift)]


def under_cap(p):
    return 'head' if p.z > UNDER_CAP else None


def hair_fall(back):
    with bone('spine', follows=under_cap):
        fall(back)


def fall(back):
    columns = len(FALL_LIFT)
    across = [1 - 2 * k / (columns - 1) for k in range(columns)]

    def on_back(x, z, out):
        return V(x, surface_y(back, x, z, 1) + out, z)

    rows = [fall_arc(across, *FALL_TOP), fall_arc(across, *FALL_NAPE, FALL_LIFT)]
    for z, half in FALL:
        rows.append([on_back(f * half, z, o) for f, o in zip(across, FALL_LIFT)])
    verts, faces, _ = loft(rows, closed=False)
    last = len(verts) - columns
    for k, (f, z, out) in enumerate(FALL_TIPS):
        verts.append(on_back(f * FALL[-1][1], z, out))
        faces += [(last + 2 * k, last + 2 * k + 1, len(verts) - 1), (last + 2 * k + 1, last + 2 * k + 2,
                                                                     len(verts) - 1)]
    part('hair-fall', verts, faces, M['hair'], inside=lambda c: V(0, 0.0, c.z))

    spread = (1, 0.5, 0, -0.5, -1)
    z, half, y = OVER_TOP
    rows = [[V(f * half, y, z) for f in spread]]
    rows += [[on_back(f * half, z, out) for f in spread] for z, half, out in OVER]
    verts, faces, _ = loft(rows, closed=False)
    last = len(verts) - 5
    for k, (f, z, out) in enumerate(OVER_TIPS):
        verts.append(on_back(f * OVER[-1][1], z, out))
        faces += [(last + 2 * k, last + 2 * k + 1, len(verts) - 1), (last + 2 * k + 1, last + 2 * k + 2,
                                                                     len(verts) - 1)]
    part('hair-over', verts, faces, M['hair'], inside=lambda c: V(0, 0.0, c.z))
    root, (x, z, out), width, bulge = BACK_STRANDS
    for s in (-1, 1):
        strand(f'back-strand-{s}', V(s * root.x, root.y, root.z), on_back(s * x, z, out), width, V(s * 0.3, 1, 0),
               M['hair'], bulge=bulge)


R_SHOULDER, L_SHOULDER = V(-0.16, 0.005, 0.962), V(0.16, 0.005, 0.962)
R_ELBOW, R_WRIST, R_FIST = V(-0.37, 0.035, 0.88), V(-0.4, -0.045, 1.09), V(-0.405, -0.058, 1.128)
L_ELBOW = V(0.28, 0.04, 0.82)
SLEEVE = [(0.0, 0.058), (0.6, 0.055), (1.1, 0.048)]
FOREARM = [(-0.15, 0.044), (0.35, 0.048)]
BRACER = [(0.3, 0.053), (0.66, 0.056), (1.0, 0.049)]
BRACER_STRAP = [(0.48, 0.0585), (0.56, 0.0585)]
FIST = [(-0.045, -0.045), (0.025, -0.05), (0.049, -0.022), (0.045, 0.038), (0.016, 0.05), (-0.045, 0.045)]
FIST_HALF = 0.051


def arm(side, shoulder, elbow, wrist, fist, grip):
    s = side[0]
    with bone(f'upper_arm_{s}'):
        tube(f'sleeve-{side}', shoulder, elbow, SLEEVE, M['mail'], n=8, phase=22.5)
    with bone(f'forearm_{s}'):
        tube(f'forearm-{side}', elbow, wrist, FOREARM, M['tunic'])
        tube(f'bracer-{side}', elbow, wrist, BRACER, M['leather'], phase=30)
        if s == 'r':
            tube(f'bracer-strap-{side}', elbow, wrist, BRACER_STRAP, M['strap'], phase=30)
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
    base = fist - 0.029 * ahead + 0.043 * palm + 0.027 * along
    end = fist + 0.032 * ahead + 0.052 * palm + 0.04 * along
    way = (end - base).normalized()
    box(f'thumb-{side}', base.lerp(end, 0.5), [way, along, palm], ((end - base).length / 2, 0.013, 0.012), M['skin'],
        0.75)


SWORD = V(-0.32, -0.06, 1.0).normalized()
GUARD = 0.062
BLADE_LENGTH = 0.58
BLADE = [(0.0, 0.04, 0.012, 0.011), (0.76, 0.034, 0.0095, 0.009), (0.88, 0.024, 0.004, 0.007)]


def sword_frame():
    along = SWORD
    across = along.cross(V(0, 1, 0)).normalized()
    return along, across, across.cross(along)


def sword():
    with bone('hand_r'):
        point, edge = blade()
        hilt()
    hold('r', R_FIST, point, point + 0.1 * edge)
    arm('right', R_SHOULDER, R_ELBOW, R_WRIST, R_FIST, SWORD)


def blade():
    along, across, thick = sword_frame()
    guard = R_FIST + GUARD * along

    def section(t, w, f, d):
        c = guard + t * BLADE_LENGTH * along
        return [c + w * across, c + f * across + d * thick, c - f * across + d * thick, c - w * across,
                c - f * across - d * thick, c + f * across - d * thick]

    rings = [section(*s) for s in BLADE]
    verts, faces, _ = loft(rings)
    face_mats = [1 if k % 6 in (1, 4) else 0 for k in range(len(faces))]
    tip = guard + BLADE_LENGTH * along
    verts.append(tip)
    last = (len(rings) - 1) * 6
    faces += [(last + i, last + (i + 1) % 6, len(verts) - 1) for i in range(6)]
    face_mats += [0] * 6
    part('blade', verts, faces, [M['steel'], M['fuller']], face_mats,
         inside=lambda c: guard + (c - guard).dot(along) * along)
    return tip, across


def hilt():
    along, across, thick = sword_frame()
    guard = R_FIST + GUARD * along
    arms = [guard + s * 0.05 * across - 0.002 * along for s in (-1, 1)]
    tips = [guard + s * 0.086 * across + 0.016 * along for s in (-1, 1)]
    points = [tips[0], arms[0], guard, arms[1], tips[1]]
    radii = [(0.01, 0.012), (0.009, 0.009), (0.014, 0.013), (0.009, 0.009), (0.01, 0.012)]
    ends = [tip + 0.01 * (tip - arm).normalized() for tip, arm in zip(tips, arms)]
    bent_tube('guard', points, radii, M['trim'], n=4, phase=45, side=thick, start=ends[0], end=ends[1])
    tube('grip', R_FIST - 0.066 * along, guard, [(0, 0.015), (1, 0.013)], M['leather'])
    knob = R_FIST - 0.072 * along
    cone('pommel', knob, knob - 0.024 * along, 0.022, M['trim'], n=6, back=knob + 0.014 * along)


SHIELD_CENTRE = V(0.27, -0.21, 0.815)
SHIELD_TURN = Matrix.Rotation(math.radians(34), 3, 'Z') @ Matrix.Rotation(math.radians(-12), 3, 'X')
SHIELD_RADIUS = 0.245
N_SHIELD = 16
SHIELD = [(SHIELD_RADIUS, 0.0), (0.243, -0.03), (0.222, -0.026), (0.148, -0.034), (0.1, -0.038), (0.066, -0.042)]
SHIELD_BANDS = [1, 1, 0, 2, 0]
PAINTED = 3
BOSS = -0.094


def shield():
    with bone('hand_l'):
        board()
    top = SHIELD_CENTRE + SHIELD_TURN @ V(0, 0, SHIELD_RADIUS)
    fist = SHIELD_CENTRE + SHIELD_TURN @ V(0, 0.05, 0)
    hold('l', fist, top, top + SHIELD_TURN @ V(0, -0.1, 0))
    wrist = fist + (L_ELBOW - fist).normalized() * 0.04
    arm('left', L_SHOULDER, L_ELBOW, wrist, fist, SHIELD_TURN @ V(0, 0, 1))


def board():
    n = N_SHIELD

    def ring(r, y):
        angles = (math.tau * (i + 0.5) / n for i in range(n))
        return [V(r * math.cos(a), y, r * math.sin(a)) for a in angles]

    verts, faces, bands = loft([ring(r, y) for r, y in SHIELD])
    face_mats = [SHIELD_BANDS[b] if b != PAINTED or k % 2 else 0 for k, b in enumerate(bands)]
    apex, last = len(verts), (len(SHIELD) - 1) * n
    verts.append(V(0, BOSS, 0))
    faces += [(last + i, last + (i + 1) % n, apex) for i in range(n)]
    face_mats += [1] * n
    faces.append(tuple(reversed(range(n))))
    face_mats.append(3)
    if newell([verts[i] for i in faces[-2]]).y > 0:
        faces = [tuple(reversed(f)) for f in faces]
    verts = [SHIELD_CENTRE + SHIELD_TURN @ v for v in verts]
    part('shield', verts, faces, [M['team'], M['trim'], M['paint'], M['wood']], face_mats)


LEAN = 4
PIVOT = V(0, 0, 0.62)

CLIPS = fit({
    'move': ('run', {'heavy': 0.3, 'lead': 'r', 'lean': 10.0, 'off': 'high'}),
    'attack': ('overhand', {'wide': 0.44, 'reach': 1.14, 'slant': 29, 'drop': 24}),
    'cast': ('riposte', {}),
    'stun': ('dazed', {'low': 1.0}),
    'death': ('knees', {'slump': 0.8}),
}, between=True)


def build(corslet=None, gown=None, dress=None, cloak=None, left=None, leaning=LEAN):
    reset()
    make_materials()
    if dress is not None:
        dress()
    if gown is None:
        legs()
        kirtle(corslet)
    else:
        gown()
    lower = set(bpy.context.scene.objects)
    torso()
    head()
    with bone('spine'):
        back, front = mantle()
        side_locks(front)
        back += (cloak or cape)()
        hair_fall(back)
    sword()
    (left or shield)()
    lean([o for o in bpy.context.scene.objects if o not in lower], PIVOT, leaning)
    return Rig(clips=CLIPS)


def main():
    finish('eowyn', rig=build())


if __name__ == '__main__':
    main()
