import math
import os
import sys
from dataclasses import dataclass
from itertools import pairwise

import bpy
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from clips import tweened
from gorbag import cast, on_front, triangles
from kit import (
    BOOTS,
    CLOTH,
    EYES,
    MOUNTED_BUDGET,
    STEEL,
    V,
    bent_tube,
    bone,
    box,
    cone,
    ellipse,
    finish,
    loft,
    material,
    mirror,
    nearest_on_polyline,
    part,
    path_rings,
    reset,
    segment,
    team_material,
    trim_material,
    tube,
    wind,
)
from mounts import leg_pieces, mount_rig
from rig import Rig, hold, joint

SKIN = 0x8E8B7F
HAIR = 0xE0DCCF
CREASE = 0x6C685D
MANTLE = 0x7A7464
JERKIN = 0x5A4630
IRON = 0x5D6166
BONE = 0xD5CAA8
FUR = 0x5A5246
DARK_FUR = 0x2A2A28
PALE_FUR = 0x8A7A64
WARG_SCAR = 0x8E6458
GLARE = 0xC4AA62
STRAP = 0x33271E
CLAWS = 0x2E2924

M = {}


def make_materials():
    M.update(
        team=team_material(),
        skin=material('skin', SKIN, roughness=0.85),
        hair=material('hair', HAIR, roughness=0.95),
        crease=material('crease', CREASE, roughness=0.9),
        mantle=material('mantle', MANTLE, roughness=0.95),
        iron=material('iron', IRON, roughness=0.6, metallic=0.1),
        steel=material('steel', STEEL, roughness=0.5, metallic=0.1),
        leather=material('leather', JERKIN, roughness=0.85),
        strap=material('strap', STRAP, roughness=0.85),
        boots=material('boots', BOOTS, roughness=0.9),
        cloth=material('cloth', CLOTH, roughness=0.9),
        bone=material('bone', BONE, roughness=0.7),
        claws=material('claws', CLAWS, roughness=0.6),
        eyes=material('eyes', EYES, roughness=0.6),
        fur=material('fur', FUR, roughness=0.95),
        dark_fur=material('dark-fur', DARK_FUR, roughness=0.95),
        pale_fur=material('pale-fur', PALE_FUR, roughness=0.95),
        glare=material('warg-eyes', GLARE, roughness=0.5),
        warg_scar=material('warg-scar', WARG_SCAR, roughness=0.8),
        trim=trim_material(),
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


def tufts(name, spikes, mats, tuft_mats=None):
    verts, faces, face_mats = [], [], []
    for k, (base, tip) in enumerate(spikes):
        first = len(verts)
        base = [Vector(p) for p in base]
        verts += base + [Vector(tip)]
        inside = (sum(base, Vector()) / 3).lerp(Vector(tip), 0.02)
        sides = [(first + i, first + (i + 1) % 3, first + 3) for i in range(3)]
        faces += wind(verts, sides, inside=inside)
        face_mats += [tuft_mats[k] if tuft_mats else 0] * 3
    return part(name, verts, faces, mats, face_mats)


def spike(c, back, out, wide, length, lift=0.0):
    across = out.cross(back).normalized()
    base = [c + wide * across + 0.4 * wide * back, c - wide * across + 0.4 * wide * back, c - 0.8 * wide * back
            - 0.3 * wide * out]
    return base, c + length * (back + lift * out).normalized()


def strip(name, points, widths, normal, mat, lift=0.0):
    normal = Vector(normal).normalized()
    verts = []
    for k, p in enumerate(points):
        ahead = points[min(k + 1, len(points) - 1)] - points[max(k - 1, 0)]
        across = ahead.cross(normal).normalized() * widths[k]
        verts += [p + across + lift * normal, p - across + lift * normal]
    faces = [(2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2) for k in range(len(points) - 1)]
    return part(name, verts, faces, mat, outward=normal)


BIG_X, BIG_Z = 1.06, 1.12


def big(p):
    return V(BIG_X * p.x, p.y, BIG_Z * p.z)


C8 = math.cos(math.pi / 8)


def ring8(y, top, bottom, half, k_top=1.0, k_bottom=1.0, grow=0.0):
    cz = (top + bottom) / 2
    rz = (top - bottom) / 2 / C8 + grow
    rx = half / C8 + grow
    ring = []
    for i in range(8):
        a = math.radians(22.5 + 45 * i)
        s = math.sin(a)
        k = k_top if s > 0.7 else k_bottom if s < -0.7 else 1.0
        ring.append(V(k * rx * math.cos(a), y, cz + rz * s))
    return ring


BODY = [
    (-0.5, 0.62, 0.34, 0.14, 0.7, 0.6),
    (-0.45, 0.7, 0.29, 0.205, 0.66, 0.55),
    (-0.37, 0.735, 0.25, 0.235, 0.6, 0.5),
    (-0.18, 0.695, 0.265, 0.24, 0.85, 0.6),
    (0.03, 0.625, 0.34, 0.18, 1.0, 0.8),
    (0.2, 0.6, 0.37, 0.16, 1.0, 0.8),
    (0.35, 0.585, 0.36, 0.165, 0.85, 0.7),
    (0.46, 0.54, 0.39, 0.105, 0.7, 0.7),
]
BREAST, RUMP = V(0, -0.545, 0.48), V(0, 0.505, 0.46)
BARREL = (90, 54, 16, -22, -60, -90)
N_BARREL = 2 * len(BARREL) - 2
SPINE = [(-0.5, 0.0), (-0.4, 0.016), (-0.3, 0.012), (0.0, 0.0), (0.35, 0.01), (0.46, 0.0)]
SHOULDER = [(-0.5, 0.0), (-0.4, 0.016), (-0.3, 0.02), (-0.2, 0.004), (0.0, 0.0), (0.3, 0.012), (0.4, 0.008),
            (0.46, 0.0)]
DORSAL = {0, N_BARREL - 1}
BELLY = {N_BARREL // 2 - 1, N_BARREL // 2}
MANGE = {(1, 2), (2, 7), (3, 1), (4, 8), (4, 3), (5, 6), (6, 2), (2, 3)}


def rows_at(table, y):
    y = min(max(y, table[0][0]), table[-1][0])
    for a, b in pairwise(table):
        if a[0] <= y <= b[0]:
            t = (y - a[0]) / (b[0] - a[0])
            return tuple(p + t * (q - p) for p, q in zip(a, b))
    raise ValueError(f'nothing at y = {y}')


def body_row(y):
    if not BODY[0][0] <= y <= BODY[-1][0]:
        raise ValueError(f'no body at y = {y}')
    return rows_at(BODY, y)


def barrel(y, top, bottom, half, k_top=1.0, k_bottom=1.0, grow=0.0):
    cz, rz = (top + bottom) / 2, (top - bottom) / 2 + grow
    rx = half / max(math.cos(math.radians(a)) for a in BARREL) + grow
    bulge = rows_at(SHOULDER, y)[1]
    side = []
    for a in BARREL:
        s = math.sin(math.radians(a))
        k = k_top if s > 0.6 else k_bottom if s < -0.6 else 1.0
        swell = bulge if 0.1 < s < 0.9 else 0.0
        side.append(V(k * rx * math.cos(math.radians(a)) + swell, y, cz + rz * s))
    side[0].z += rows_at(SPINE, y)[1]
    return side + [mirror(p) for p in reversed(side[1:-1])]


def under_cloth(band, face):
    return 3 <= band <= 4 and (face in (0, 1, 2) or face in (N_BARREL - 3, N_BARREL - 2, N_BARREL - 1))


def warg_body():
    rings = [barrel(*row) for row in BODY]
    verts, faces, bands = loft(rings)
    face_mats = []
    for f, b in enumerate(bands):
        k = f % N_BARREL
        face_mats.append(2 if k in DORSAL or (b, k) in MANGE else 1 if k in BELLY else 0)

    def inside(c):
        y = min(max(c.y, BODY[0][0]), BODY[-1][0])
        row = body_row(y)
        return V(0, y, (row[1] + row[2]) / 2)

    faces = wind(verts, faces, inside=inside)
    kept = [f for f, b in enumerate(bands) if not under_cloth(b, f % N_BARREL)]
    faces = [faces[f] for f in kept]
    face_mats = [face_mats[f] for f in kept]
    front, back, last = len(verts), len(verts) + 1, (len(rings) - 1) * N_BARREL
    verts += [BREAST, RUMP]
    faces += wind(verts, [(i, (i + 1) % N_BARREL, front) for i in range(N_BARREL)],
                  inside=V(0, BODY[0][0] + 0.02, 0.46))
    faces += wind(verts, [(last + i, last + (i + 1) % N_BARREL, back) for i in range(N_BARREL)],
                  inside=V(0, BODY[-1][0] - 0.02, 0.48))
    face_mats += [1] * N_BARREL + [0] * N_BARREL
    return part('warg-body', verts, faces, [M['fur'], M['pale_fur'], M['dark_fur']], face_mats)


NECK = [
    ((-0.30, 0.72), (-0.46, 0.3), 0.18),
    ((-0.48, 0.78), (-0.6, 0.43), 0.165),
    ((-0.59, 0.8), (-0.67, 0.55), 0.14),
]
NECK_ROWS = [
    ((-0.28, 0.725), (-0.45, 0.3), 0.185),
    ((-0.39, 0.765), (-0.54, 0.36), 0.178),
    ((-0.48, 0.785), (-0.6, 0.43), 0.165),
    ((-0.6, 0.81), (-0.68, 0.56), 0.138),
]
NECK_SIDES = ((0.22, 0.86), (0.5, 1.0), (0.78, 0.8))


def neck_ring8(crest, throat, half):
    c, t = V(0, *crest), V(0, *throat)
    sides = [c.lerp(t, down) + w * half * V(1, 0, 0) for down, w in NECK_SIDES]
    return [c] + sides + [t] + [mirror(p) for p in reversed(sides)]


def neck_centre(k):
    crest, throat, _ = NECK[k]
    return (V(0, *crest) + V(0, *throat)) / 2


def warg_neck():
    rings = [neck_ring8(*row) for row in NECK_ROWS]
    verts, faces, _ = loft(rings)
    face_mats = [1 if f % 8 in (3, 4) else 2 if f % 8 in (0, 7) else 0 for f in range(len(faces))]
    axis = [(V(0, *c) + V(0, *t)) / 2 for c, t, _ in NECK_ROWS]
    return part('warg-neck', verts, faces, [M['fur'], M['pale_fur'], M['dark_fur']], face_mats,
                inside=nearest_on_polyline(axis))


SKULL_BACK, NOSE = V(0, -0.56, 0.79), V(0, -0.88, 0.62)
ALONG = NOSE - SKULL_BACK
FORE = ALONG.normalized()
SIDE = V(1, 0, 0)
UP = FORE.cross(SIDE)
SKULL = [
    (0.0, [(0.098, 0.0), (0.088, 0.064), (0.036, 0.11), (-0.032, 0.112), (-0.084, 0.07), (-0.11, 0.0)]),
    (0.13, [(0.124, 0.0), (0.112, 0.08), (0.05, 0.142), (-0.024, 0.158), (-0.072, 0.13), (-0.1, 0.0)]),
    (0.26, [(0.118, 0.0), (0.1, 0.09), (0.034, 0.16), (-0.034, 0.166), (-0.068, 0.132), (-0.088, 0.0)]),
    (0.43, [(0.098, 0.0), (0.084, 0.064), (0.036, 0.108), (-0.024, 0.122), (-0.058, 0.112), (-0.068, 0.0)]),
    (0.66, [(0.086, 0.0), (0.075, 0.048), (0.032, 0.082), (-0.018, 0.098), (-0.046, 0.09), (-0.054, 0.0)]),
    (0.88, [(0.076, 0.0), (0.066, 0.042), (0.028, 0.07), (-0.014, 0.082), (-0.036, 0.076), (-0.042, 0.0)]),
    (1.0, [(0.066, 0.0), (0.056, 0.036), (0.022, 0.06), (-0.012, 0.066), (-0.03, 0.058), (-0.036, 0.0)]),
]
N_SKULL = 2 * len(SKULL[0][1]) - 2
MUZZLE_BAND = 3
NOSE_TIP = NOSE + 0.03 * FORE - 0.006 * UP


def hp(t, up, side):
    return SKULL_BACK + t * ALONG + up * UP + side * SIDE


def skull_ring(t, half, grow=0.0):
    left = [hp(t, up + math.copysign(grow, up), side + (grow if side else 0.0)) for up, side in half]
    return left + [mirror(p) for p in reversed(left[1:-1])]


def skull_at(t, grow=0.0):
    for (t0, a), (t1, b) in pairwise(SKULL):
        if t0 <= t <= t1:
            f = (t - t0) / (t1 - t0)
            half = [(p[0] + f * (q[0] - p[0]), p[1] + f * (q[1] - p[1])) for p, q in zip(a, b)]
            return skull_ring(t, half, grow)
    raise ValueError(f'no skull at t = {t}')


def on_skull(t, i, j, f, lift):
    ring, axis = skull_at(t), SKULL_BACK + t * ALONG
    p = ring[i].lerp(ring[j], f)
    return p + lift * (p - axis).normalized()


HINGE = hp(0.17, -0.085, 0)
GAPE = 38
OPEN = Matrix.Translation(HINGE) @ Matrix.Rotation(math.radians(GAPE), 4, 'X') @ Matrix.Translation(-HINGE)

JAW = [
    (0.14, -0.065, -0.175, 0.128),
    (0.36, -0.062, -0.158, 0.116),
    (0.62, -0.056, -0.132, 0.098),
    (0.95, -0.052, -0.108, 0.072),
]


def jaw_ring(t, top, bottom, half):
    mid = (top + bottom) / 2
    left = [hp(t, top, half), hp(t, mid, 1.06 * half), hp(t, bottom, 0.55 * half)]
    return left + [mirror(p) for p in reversed(left)]


def warg_head():
    rings = [skull_ring(t, half) for t, half in SKULL]
    verts, faces, bands = loft(rings)
    face_mats = []
    for f, b in enumerate(bands):
        k = f % N_SKULL
        palate = k in (4, 5) and b >= 2
        lip = k in (3, 6) and b >= MUZZLE_BAND
        bridge = k in (1, 2, 7, 8) and b >= MUZZLE_BAND
        face_mats.append(1 if palate else 3 if lip else 2 if bridge else 0)
    faces = wind(verts, faces, inside=nearest_on_polyline([SKULL_BACK - 0.1 * FORE, NOSE]))
    last = (len(rings) - 1) * N_SKULL
    verts.append(NOSE_TIP)
    faces += wind(verts, [(last + i, last + (i + 1) % N_SKULL, len(verts) - 1) for i in range(N_SKULL)],
                  inside=NOSE - 0.01 * FORE)
    face_mats += [1] * N_SKULL
    part('warg-head', verts, faces, [M['fur'], M['eyes'], M['pale_fur'], M['dark_fur']], face_mats)

    rings = [jaw_ring(*row) for row in JAW]
    verts, faces, bands = loft(rings)
    face_mats = [1 if f % 6 == 5 else 2 if f % 6 in (0, 4) else 0 for f in range(len(faces))]
    axis = [hp(t, (top + bottom) / 2, 0) for t, top, bottom, _ in JAW]
    faces = wind(verts, faces, inside=nearest_on_polyline(axis))
    last = (len(rings) - 1) * 6
    chin = hp(1.0, -0.085, 0)
    verts.append(chin)
    faces += wind(verts, [(last + i, last + (i + 1) % 6, len(verts) - 1) for i in range(6)], inside=axis[-1])
    face_mats += [0] * 6
    with bone('mount_jaw'):
        jaw = part('warg-jaw', verts, faces, [M['pale_fur'], M['eyes'], M['dark_fur']], face_mats)
    jaw.data.transform(OPEN)
    joint('mount_hinge', HINGE)
    joint('mount_chin', OPEN @ hp(0.95, -0.07, 0))

    teeth()
    warg_ears()
    brows_and_eyes()
    cheeks()
    scars()


WARG_UPPER_TEETH = [(0.83, 0.016, 0.11), (0.7, 0.012, 0.045), (0.6, 0.01, 0.04), (0.5, 0.01, 0.035)]
WARG_LOWER_TEETH = [(0.88, 0.016, 0.09), (0.74, 0.011, 0.04), (0.6, 0.01, 0.035)]


def teeth():
    upper, lower = [], []
    for s in (-1, 1):
        for t, w, length in WARG_UPPER_TEETH:
            ring = skull_at(t)
            lip, cheek = (4, 3) if s > 0 else (N_SKULL - 4, N_SKULL - 3)
            root = ring[lip].lerp(ring[cheek], 0.1) - 0.012 * s * SIDE + 0.008 * UP
            upper.append(([root + w * FORE, root - w * FORE + 0.8 * w * s * SIDE, root - w * FORE - w * s * SIDE],
                          root - length * UP + 0.15 * length * FORE))
        for t, w, length in WARG_LOWER_TEETH:
            _, top, _, half = rows_at(JAW, t)
            low = hp(t, top - 0.01, s * (half - 0.014))
            base = [low + w * FORE, low - w * FORE + 0.8 * w * s * SIDE, low - w * FORE - w * s * SIDE]
            lower.append(([OPEN @ p for p in base], OPEN @ (low + length * UP)))
    tufts('warg-fangs', upper, M['bone'])
    with bone('mount_jaw'):
        tufts('warg-jaw-fangs', lower, M['bone'])


EAR = (0.12, 0.084, 0.1)


def warg_ears():
    for s in (-1, 1):
        t, up, side = EAR
        root = hp(t, up, s * side)
        back = (-FORE + 0.35 * UP).normalized()
        out = (s * SIDE + 0.5 * UP).normalized()
        rise = (0.55 * UP - 0.6 * FORE + 0.45 * s * SIDE).normalized()
        base = [root + 0.05 * FORE + 0.012 * out, root - 0.04 * FORE + 0.03 * s * SIDE,
                root - 0.035 * FORE - 0.035 * s * SIDE, root + 0.03 * FORE - 0.03 * s * SIDE]
        tip = root + 0.13 * rise
        cup = root + 0.045 * rise + 0.012 * back - 0.01 * out
        verts = base + [tip, cup]
        faces = [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 5), (0, 4, 5), (3, 5, 4)]
        mats = [0, 0, 0, 1, 1, 1]
        part(f'warg-ear-{s}', verts, wind(verts, faces, inside=root + 0.04 * rise - 0.02 * out),
             [M['dark_fur'], M['eyes']], mats)


WARG_EYE = [(0.33, 0.5), (0.37, 0.42), (0.42, 0.55), (0.38, 0.64)]


def brows_and_eyes():
    for s in (-1, 1):
        i = 2 if s > 0 else N_SKULL - 2
        j = 1 if s > 0 else N_SKULL - 1
        a, b, c, d = (on_skull(t, i, j, f, 0.003) for t, f in WARG_EYE)
        part(f'warg-eye-{s}', [a, b, c, d], [(0, 1, 2, 3)], M['glare'], outward=s * SIDE + 0.6 * UP)
        ridge = [on_skull(0.27, j, j - s if s > 0 else (j + 1) % N_SKULL, 0.1, 0.004),
                 on_skull(0.45, i, j, 0.85, 0.004),
                 on_skull(0.36, i, j, 0.98, 0.03)]
        part(f'warg-brow-{s}', ridge, [(0, 1, 2)], M['dark_fur'], outward=UP + 0.5 * s * SIDE)


def cheeks():
    spikes, mats = [], []
    for s in (-1, 1):
        for t, up, length, droop in ((0.1, -0.02, 0.13, -0.05), (0.22, -0.06, 0.12, -0.1)):
            c = hp(t, up, s * 0.14)
            back = (-FORE + droop * UP + 0.5 * s * SIDE).normalized()
            spikes.append(spike(c, back, s * SIDE, 0.035, length))
            mats.append(1 if up < -0.04 else 0)
    tufts('warg-cheeks', spikes, [M['fur'], M['pale_fur']], mats)


SCARS = [((0.56, 1, 0.3), (0.68, 2, 0.6), (0.78, 3, 0.4), (0.86, 3, 0.9)), ((0.5, 0, 0.7), (0.62, 1, 0.4),
                                                                              (0.76, 1, 0.1))]


def scars():
    for k, line in enumerate(SCARS):
        points = [on_skull(t, i, i + 1, f, 0.006) for t, i, f in line]
        verts = []
        for i, p in enumerate(points):
            ahead = points[min(i + 1, len(points) - 1)] - points[max(i - 1, 0)]
            out = p - (SKULL_BACK + ALONG * line[i][0])
            across = ahead.cross(out).normalized() * (0.006 if i in (0, len(points) - 1) else 0.011)
            verts += [p + across, p - across]
        faces = [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(len(points) - 1)]
        part(f'warg-scar-{k}', verts, faces, M['warg_scar'], inside=nearest_on_polyline([SKULL_BACK, NOSE]))


CREST = [(0.03, 0.12), (0.5, 0.16), (1.2, 0.1), (1.8, 0.14), (2.5, 0.11), (3.1, 0.13), (3.7, 0.1), (4.4, 0.11)]


def hackles():
    crest = [hp(0.04, 0.105, 0)] + [V(0, *row[0]) for row in reversed(NECK_ROWS)] + [V(0, -0.2, 0.71),
                                                                                       V(0, -0.1, 0.7)]
    spikes = []
    for f, h in CREST:
        i = min(int(f), len(crest) - 2)
        c = crest[i].lerp(crest[i + 1], f - i)
        back = (crest[i + 1] - crest[i]).normalized()
        up = SIDE.cross(back)
        if up.z < 0:
            up = -up
        base = [c + 0.05 * SIDE + 0.025 * back, c - 0.05 * SIDE + 0.025 * back, c - 0.06 * back - 0.01 * up]
        spikes.append((base, c + h * up + 0.08 * back))
    tufts('warg-hackles', spikes, M['dark_fur'])


RUFF = [(1, 0.11, 0.12), (2, 0.1, 0.1)]


def ruff():
    spikes, mats = [], []
    for row, out_len, back_len in RUFF:
        ring = neck_ring8(*NECK_ROWS[row])
        centre = sum(ring, Vector()) / 8
        nxt = sum(neck_ring8(*NECK_ROWS[row - 1]), Vector()) / 8
        back = (nxt - centre).normalized()
        for i in range(8):
            if i in (0, 7) or (row == 2 and i in (3, 4)):
                continue
            a, b = ring[i], ring[(i + 1) % 8]
            mid = (a + b) / 2
            out = (mid - centre).normalized()
            spikes.append(([a.lerp(mid, 0.1), b.lerp(mid, 0.1), mid + 0.06 * back - 0.02 * out],
                           mid + out_len * out + back_len * back + (0.02 * row) * V(0, 0, -1)))
            mats.append(1 if i in (3, 4) else 2 if i in (0, 7) else 0)
    tufts('warg-ruff', spikes, [M['fur'], M['pale_fur'], M['dark_fur']], mats)


COLLAR = (0.25, 0.8, 1.15, 1.18)


def collar_ring(f, grow):
    a, b = neck_ring8(*NECK_ROWS[2]), neck_ring8(*NECK_ROWS[3])
    centre = (sum(a, Vector()) / 8).lerp(sum(b, Vector()) / 8, f)
    return [centre + (p.lerp(q, f) - centre) * grow for p, q in zip(a, b)]


def collar():
    start, end, grow_back, grow_front = COLLAR
    back, front = collar_ring(start, grow_back), collar_ring(end, grow_front)
    verts, faces, _ = loft([back, front])
    knot = (verts[4] + verts[12]) / 2
    for side, length in ((1, 0.2), (-1, 0.15)):
        top = [knot + V(side * 0.005, 0.0, 0.0), knot + V(side * 0.06, 0.02, 0.0)]
        bottom = [p + V(side * 0.012, 0.03, -length) for p in top]
        first = len(verts)
        verts += top + bottom + [(bottom[0] + bottom[1]) / 2 + V(0, 0.01, -0.06)]
        faces += [(first, first + 1, first + 3, first + 2), (first + 2, first + 3, first + 4)]
    for i, drop in ((1, V(0.02, 0.03, -0.08)), (6, V(-0.02, 0.03, -0.08)), (2, V(0.02, 0.03, -0.06))):
        a, b = i, 8 + i
        verts.append((verts[a] + verts[b]) / 2 + drop)
        faces.append((a, b, len(verts) - 1))
    axis = [neck_centre(1), neck_centre(2)]
    part('collar', verts, faces, M['team'], inside=nearest_on_polyline(axis))
    return back[1].lerp(front[2], 0.5)


TURN = 34
TURN_FROM, TURN_TO = -0.3, -0.58


def turned(p, turn=TURN):
    p = Vector(p)
    f = min(max((TURN_FROM - p.y) / (TURN_FROM - TURN_TO), 0.0), 1.0)
    a = math.radians(turn) * f
    x, y = p.x, p.y - TURN_FROM
    return V(x * math.cos(a) - y * math.sin(a), TURN_FROM + x * math.sin(a) + y * math.cos(a), p.z)


FORELEG = [V(0, -0.34, 0.47), V(0.01, -0.3, 0.28), V(0.012, -0.33, 0.11), V(0.02, -0.37, 0.04)]
HINDLEG = [V(0, 0.33, 0.5), V(0.025, 0.2, 0.3), V(0.015, 0.43, 0.14), V(0.02, 0.40, 0.04)]
LEGS = [
    ('fore-right', FORELEG, -0.135, 0.0),
    ('fore-left', FORELEG, 0.135, -0.07),
    ('hind-right', HINDLEG, -0.125, 0.03),
    ('hind-left', HINDLEG, 0.125, -0.02),
]
LEG_OVERLAP = 0.03
PAW = (0.056, 0.074, 0.032, 0.012)
FORE_SHAPE = [
    ('upper', [((0, 0.0, 0.0), 0.11, 0.125, 0.0, 0.0), ((1, 0.0, LEG_OVERLAP), 0.062, 0.068, 0.0, 0.0)], [0]),
    ('lower', [((1, 0.0, -LEG_OVERLAP), 0.07, 0.075, 0.0, 0.0), ((1, 0.0, 0.0), 0.066, 0.07, 0.0, 0.022),
               ((2, 0.0, LEG_OVERLAP), 0.046, 0.05, 0.0, 0.0)], [0, 0]),
    ('foot', [((2, 0.0, -LEG_OVERLAP), 0.05, 0.054, 0.0, 0.0), ((2, 0.0, 0.0), 0.05, 0.056, 0.0, 0.01)], [0, 1]),
]
HIND_SHAPE = [
    ('upper', [((0, 0.0, 0.0), 0.11, 0.135, 0.0, 0.0), ((0, 0.5, 0.0), 0.09, 0.115, 0.012, 0.0),
               ((1, 0.0, LEG_OVERLAP), 0.06, 0.07, 0.0, 0.0)], [0, 0]),
    ('lower', [((1, 0.0, -LEG_OVERLAP), 0.072, 0.082, 0.0, 0.0), ((1, 0.0, 0.0), 0.068, 0.08, 0.016, 0.0),
               ((2, 0.0, LEG_OVERLAP), 0.044, 0.052, 0.0, 0.0)], [0, 0]),
    ('foot', [((2, 0.0, -LEG_OVERLAP), 0.048, 0.056, 0.0, 0.0), ((2, 0.0, 0.0), 0.046, 0.06, 0.0, 0.024)],
     [0, 1]),
]
PAW_CLAWS = (-0.6, -0.2, 0.2, 0.6)
CLAW_RISE, CLAW_LENGTH = 0.016, 0.03


def sole(points):
    way = (points[-1] - points[2]).normalized()
    reach = -points[-1].z / way.z
    return reach, points[-1] + reach * way


def warg_leg(name, leg, points, shape):
    kind, side = leg.split('_')
    reach, _ = sole(points)
    *upper, (piece, stations, mats) = shape
    shape = upper + [(piece, stations + [((3, 0.0, reach), *PAW)], mats)]
    bones = []
    for piece, verts, faces, mats in leg_pieces(points, shape, True):
        bones.append(f'mount_{kind}_{piece}_{side}')
        with bone(bones[-1]):
            part(f'{name}-{piece}', verts, faces, [M['fur'], M['dark_fur']], mats)
    for where, point in zip(('top', 'knee', 'fetlock', 'toe'), (points[0], points[1], points[2], points[-1])):
        joint(f'mount_{leg}_{where}', point)
    return tuple(bones)


def paw_claws(name, points):
    across, depth, ahead, _ = PAW
    _, centre = sole(points)
    spikes = []
    for u in PAW_CLAWS:
        forward = ahead + depth * (1 - 0.577 * abs(u)) - 0.012
        root = centre + V(u * across * 0.8, -forward, CLAW_RISE)
        way = V(u * 0.3, -1, -0.55).normalized()
        spikes.append(([root + V(0.01, 0.006, 0.006), root - V(0.01, -0.006, -0.006), root + V(0, 0.012, -0.012)],
                       root + CLAW_LENGTH * way))
    tufts(name, spikes, M['claws'])


def warg_legs():
    chains = {}
    for name, joints, x, ahead in LEGS:
        s = 1 if x > 0 else -1
        leg = f'{name.split("-")[0]}_{"l" if s > 0 else "r"}'
        points = [V(x + s * j.x, j.y + ahead, j.z) for j in joints]
        upper, lower, foot = chains[leg] = warg_leg(f'warg-{name}', leg, points,
                                                    HIND_SHAPE if name.startswith('hind') else FORE_SHAPE)
        spikes = []
        if name.startswith('hind'):
            hip, stifle = points[0], points[1]
            for f, length in ((0.35, 0.13), (0.7, 0.11)):
                c = hip.lerp(stifle, f) + V(s * 0.04, 0.08, 0)
                spikes.append(spike(c, V(0, 0.4, -1).normalized(), V(s, 0.3, 0).normalized(), 0.04, length))
            fur = upper
        else:
            for f, length in ((0.05, 0.11), (0.45, 0.08)):
                c = points[1].lerp(points[2], f) + V(s * 0.012, 0.045, 0.02)
                spikes.append(spike(c, V(0, 0.5, -1).normalized(), V(s, 0.4, 0).normalized(), 0.032, length))
            fur = lower
        with bone(fur):
            tufts(f'warg-feathering-{name}', spikes, M['fur'])
        with bone(foot):
            paw_claws(f'warg-claws-{name}', points)
    return chains


TAIL = [V(0, 0.42, 0.53), V(0, 0.54, 0.57), V(0.015, 0.645, 0.53), V(0.03, 0.725, 0.45)]
TAIL_TIP = V(0.04, 0.775, 0.34)
TAIL_LINE = [TAIL[0], V(0, 0.49, 0.565), TAIL[1], V(0.008, 0.6, 0.56), TAIL[2], TAIL[3]]
TAIL_LINE_RADII = [(0.05, 0.05), (0.07, 0.068), (0.09, 0.085), (0.1, 0.094), (0.1, 0.09), (0.08, 0.072)]
TAIL_ROUGH = 0.16
TAIL_LOCKS = [(2, 1, 0.12), (3, -1, 0.14), (4, 1, 0.11), (5, -1, 0.1)]


def warg_tail():
    rings = path_rings(TAIL_LINE, TAIL_LINE_RADII, 6, 0.0, SIDE)
    for r, ring in enumerate(rings):
        for i, p in enumerate(ring):
            ring[i] = TAIL_LINE[r] + (p - TAIL_LINE[r]) * (1 + TAIL_ROUGH * (1 if (i + r) % 2 else -1))
    verts, faces, bands = loft(rings)
    face_mats = [1 if b >= len(rings) - 3 else 0 for b in bands]
    faces = wind(verts, faces, inside=nearest_on_polyline(TAIL_LINE))
    first = (len(rings) - 1) * 6
    verts.append(TAIL_TIP)
    faces += wind(verts, [(first + i, first + (i + 1) % 6, len(verts) - 1) for i in range(6)],
                  inside=TAIL_LINE[-1] - 0.01 * (TAIL_LINE[-1] - TAIL_LINE[-2]).normalized())
    face_mats += [1] * 6
    part('warg-tail', verts, faces, [M['fur'], M['dark_fur']], face_mats)
    spikes = []
    for k, s, length in TAIL_LOCKS:
        c = TAIL_LINE[k] + V(s * 0.07, 0.0, -0.02)
        spikes.append(spike(c, V(s * 0.2, 0.3, -1).normalized(), V(s, 0, 0), 0.03, length))
    tufts('warg-tail-locks', spikes, M['fur'])


def belly_fringe():
    spikes, mats = [], []
    for y, drop, back in ((-0.42, 0.11, 0.05), (-0.28, 0.12, 0.07), (-0.12, 0.1, 0.07), (0.04, 0.08, 0.06)):
        ring = barrel(*body_row(y))
        for i in (N_BARREL // 2 - 1, N_BARREL // 2):
            a, b = ring[i], ring[(i + 1) % N_BARREL]
            mid = (a + b) / 2
            base = [a + V(0, -0.03, 0), b + V(0, -0.03, 0), mid + V(0, 0.04, 0.01)]
            out = V(mid.x, 0, 0) * 0.6
            spikes.append((base, mid + out + V(0, back, -drop)))
            mats.append(1 if y < -0.25 else 0)
    tufts('warg-fringe', spikes, [M['fur'], M['pale_fur']], mats)


CLOTH_GAP = 0.016
CLOTH_ROWS = [(-0.34, 0.1, 0.0), (-0.2, 0.11, 0.006), (-0.04, 0.1, 0.0), (0.12, 0.11, 0.008), (0.26, 0.08, 0.0)]
CLOTH_OVER = (3, 2, 1, 0, N_BARREL - 1, N_BARREL - 2, N_BARREL - 3)
CLOTH_DAGS = [0.08, 0.05, 0.09, 0.06]
CLOTH_TAIL = [0.07, 0.035, 0.06, 0.04, 0.065, 0.03]


def saddle_cloth():
    rows = []
    for y, drop, fold in CLOTH_ROWS:
        ring = barrel(*body_row(y), grow=CLOTH_GAP + fold)
        across = [ring[i] for i in CLOTH_OVER]
        left, right = across[0], across[-1]
        rows.append([left - V(-0.01, 0, drop)] + across + [right - V(0.01, 0, drop)])
    verts, faces, _ = loft(rows, closed=False)
    width = len(rows[0])
    for r in range(len(rows) - 2):
        for i, k in ((0, r), (width - 1, len(CLOTH_DAGS) - 1 - r)):
            a, b = r * width + i, (r + 1) * width + i
            verts.append((verts[a] + verts[b]) / 2 + V(math.copysign(0.006, verts[a].x), 0, -CLOTH_DAGS[k]))
            faces.append((a, b, len(verts) - 1))
    last = (len(rows) - 1) * width
    for i in range(width - 1):
        a, b = last + i, last + i + 1
        verts.append((verts[a] + verts[b]) / 2 + V(0, CLOTH_TAIL[i % len(CLOTH_TAIL)], -0.025))
        faces.append((a, b, len(verts) - 1))
    part('saddle-cloth', verts, faces, M['team'], inside=lambda c: V(0, c.y, 0.48))


GIRTH = -0.2
GIRTH_HALF = 0.026


def girth():
    rows = []
    for dy in (-GIRTH_HALF, GIRTH_HALF):
        ring = barrel(*body_row(GIRTH + dy), grow=0.008)
        rows.append([ring[i] for i in (3, 4, 5, 6, 7)])
    verts, faces, _ = loft(rows, closed=False)
    part('girth', verts, faces, M['strap'], inside=lambda c: V(0, c.y, 0.45))


@dataclass
class Warg:
    seat: Vector
    knot: Vector
    turn: float
    rig: object


WARG_BONES = {
    'mount_body': ('root', 'mount_middle', 'mount_breast'),
    'mount_neck': ('mount_body', 'mount_neck_root', 'mount_poll'),
    'mount_head': ('mount_neck', 'mount_poll', 'mount_nose'),
    'mount_jaw': ('mount_head', 'mount_hinge', 'mount_chin'),
    'mount_tail': ('mount_body', 'mount_dock', 'mount_tail_end'),
}
WARG_BENDS = {'fore_l': V(0, 1, 0), 'fore_r': V(0, 1, 0), 'hind_l': V(0, -1, 0), 'hind_r': V(0, -1, 0)}


def warg(harness=None):
    start = set(bpy.context.scene.objects)
    with bone('mount_body'):
        warg_body()
    before = set(bpy.context.scene.objects)
    with bone('mount_neck'):
        warg_neck()
    with bone('mount_head'):
        warg_head()
    with bone('mount_neck'):
        hackles()
        ruff()
        knot = collar()
    joint('mount_neck_root', V(0, -0.34, 0.5))
    joint('mount_poll', SKULL_BACK)
    joint('mount_nose', NOSE)
    for obj in new_objects(before):
        for v in obj.data.vertices:
            v.co = turned(v.co)
    chains = warg_legs()
    with bone('mount_body'):
        belly_fringe()
        girth()
    with bone('mount_tail'):
        warg_tail()
    with bone('mount_body'):
        saddle_cloth()
    joint('mount_middle', V(0, 0.0, 0.48))
    joint('mount_breast', BREAST)
    joint('mount_dock', TAIL[0])
    joint('mount_tail_end', TAIL_TIP)
    if harness is not None:
        harness()
    for obj in new_objects(start):
        for v in obj.data.vertices:
            v.co = big(v.co)
    top = ring8(*body_row(SEAT_Y), grow=CLOTH_GAP)
    return Warg(seat=big((top[1] + top[2]) / 2), knot=big(turned(knot)), turn=TURN,
                rig=mount_rig(chains, bones=WARG_BONES, bends=WARG_BENDS))


RIDE = 0.072

SEAT_Y = 0.03
PIVOT = V(0, 0.05, 0.68)
LEAN = 26
MID = V(0, 0.06, 0.84)
CURL = 20
CURL_SPAN = 0.2
ROLL = -12


def hunched(p):
    p = Vector(p)
    t = min(max((p.z - MID.z) / CURL_SPAN, 0.0), 1.0)
    if t > 0:
        p = MID + Matrix.Rotation(math.radians(CURL * t), 3, 'X') @ (p - MID)
    p = PIVOT + Matrix.Rotation(math.radians(LEAN), 3, 'X') @ (p - PIVOT)
    return PIVOT + Matrix.Rotation(math.radians(ROLL), 3, 'Y') @ (p - PIVOT)


def hunch(objects):
    for obj in objects:
        for v in obj.data.vertices:
            v.co = hunched(v.co)


N_BODY, BODY_PHASE = 10, 18
TORSO = [
    (0.63, 0.14, 0.115, 0.05),
    (0.71, 0.15, 0.12, 0.05),
    (0.77, 0.155, 0.125, 0.05),
]
BELT = [(0.742, 0.164, 0.134, 0.05), (0.792, 0.166, 0.136, 0.05)]
CHEST = [
    (0.735, 0.14, 0.11, 0.05),
    (0.88, 0.196, 0.142, 0.05),
    (1.02, 0.212, 0.142, 0.07),
    (1.10, 0.11, 0.10, 0.04),
]
TORSO_BANDS = [0, 0]
PELVIS_Y = 0.05


def body_ring(z, rx, ry, cy):
    return ellipse(0, cy, z, rx, ry, N_BODY, BODY_PHASE)


def torso_inside(c):
    return V(0, 0.05, min(max(c.z, 0.66), 1.06))


def torso():
    mats = [M['cloth'], M['boots'], M['leather'], M['skin']]
    rings = [body_ring(*level) for level in TORSO]
    verts, faces, bands = loft(rings)
    with bone('hips'):
        part('breeches', verts, wind(verts, faces, inside=torso_inside), mats, [TORSO_BANDS[b] for b in bands])
        verts, faces, _ = loft([body_ring(*level) for level in BELT])
        part('belt', verts, faces, M['strap'], inside=torso_inside)
    rings = [body_ring(*level) for level in CHEST]
    verts, faces, bands = loft(rings)
    faces = wind(verts, faces, inside=torso_inside)
    top = tuple(range(len(verts) - N_BODY, len(verts)))
    faces += wind(verts, [top], outward=V(0, 0, 1))
    with bone('spine'):
        jerkin = part('jerkin', verts, faces, mats, [2] * len(bands) + [3])
        straps(jerkin)
    joint('pelvis', PIVOT)
    joint('waist', V(0, PELVIS_Y, 0.76))
    joint('neck', V(0, 0.04, 1.08))


BALDRIC = [(-0.17, 1.02), (-0.1, 0.95), (-0.02, 0.88), (0.06, 0.82), (0.12, 0.78)]
BALDRIC_WIDTH = 0.022
STUDS = [(-0.13, 0.985), (-0.06, 0.915), (0.02, 0.85)]


def straps(jerkin):
    tris = triangles([jerkin])
    points = [on_front(tris, x, z, 0.005) for x, z in BALDRIC]
    strip('baldric', points, [BALDRIC_WIDTH] * len(points), V(0, -1, 0), M['strap'])
    for k, (x, z) in enumerate(STUDS):
        at = on_front(tris, x, z, 0.01)
        cone(f'stud-{k}', at + V(0, 0.006, 0), at - V(0, 0.012, 0), 0.012, M['trim'], n=4, phase=45, back=None)


def cloak():
    with bone('spine'):
        rags()
        mantle()


N_CAPE = 14
CAPE_FOLD = (0.0, 0.004, 0.01, 0.018)
TONGUES = [0.1, 0.16, 0.09, 0.15, 0.17, 0.12, 0.2, 0.14, 0.18, 0.11, 0.15, 0.08, 0.14, 0.1]


def cape_angles():
    return [math.tau * (i + 0.5) / N_CAPE for i in range(N_CAPE)]


def cape_ring(rx, ry, cy, z_of, fold):
    ring = []
    for i, a in enumerate(cape_angles()):
        k = 1 + (fold / ry if i % 2 else -0.3 * fold / ry)
        ring.append(V(k * rx * math.cos(a), cy + k * ry * math.sin(a), z_of(a)))
    return ring


def rags():
    def collar_z(a):
        return 1.115 + 0.035 * math.sin(a) + 0.03 * max(0.0, math.sin(a)) ** 2

    def shoulder_z(a):
        return 1.0 + 0.012 * math.cos(2 * a) - 0.01 * math.sin(a)

    def hem_z(a):
        return shoulder_z(a) - 0.06 - 0.03 * max(0.0, math.sin(a)) - 0.01 * math.cos(2 * a)

    collar = cape_ring(0.135, 0.125, 0.04, collar_z, CAPE_FOLD[0])
    dome = cape_ring(0.222, 0.172, 0.06, lambda a: collar_z(a) - 0.065, CAPE_FOLD[1])
    shoulder = cape_ring(0.252, 0.192, 0.07, shoulder_z, CAPE_FOLD[2])
    hem = cape_ring(0.254, 0.204, 0.074, hem_z, CAPE_FOLD[3])
    verts, faces, _ = loft([hem, shoulder, dome, collar])
    for i, drop in enumerate(TONGUES):
        a, b = hem[i], hem[(i + 1) % N_CAPE]
        mid = a.lerp(b, 0.42 + 0.08 * (i % 3))
        out = V(mid.x, mid.y - 0.07, 0).normalized()
        verts.append(mid + 0.022 * out - V(0, 0, drop))
        faces.append((i, (i + 1) % N_CAPE, len(verts) - 1))
    part('cloak', verts, faces, M['team'], inside=lambda c: V(0, 0.06, min(c.z, 1.0) - 0.1))


FUR_ROWS = [(1.085, 0.2, 0.158, 12, 0.11, 0.0), (1.04, 0.238, 0.183, 9, 0.09, 0.5)]


def mantle():
    spikes = []
    for z, rx, ry, n, length, phase in FUR_ROWS:
        for k in range(n):
            a = math.tau * (k + phase) / n
            if z < 1.06 and math.sin(a) < -0.5:
                continue
            out = V(math.cos(a), math.sin(a), 0)
            c = V(0, 0.06, 0) + V(rx * math.cos(a), ry * math.sin(a), z + 0.02 * math.sin(a))
            along = out.cross(V(0, 0, 1))
            wide = 0.06 if z > 1.06 else 0.055
            base = [c + wide * along, c - wide * along, c - 0.04 * out + V(0, 0, 0.05)]
            reach = length * (0.85 + 0.3 * ((k * 5) % 3) / 2)
            back = max(0.0, math.sin(a))
            spikes.append((base, c + reach * (1 - 0.55 * back) * out - V(0, 0, reach * (0.7 + 0.6 * back))
                           + 0.02 * along))
    tufts('mantle', spikes, M['mantle'])


HEAD_SCALE = 1.1

SKULL_LEVELS = [
    (-0.012, [(0, -0.168), (0.05, -0.162), (0.094, -0.13), (0.114, -0.07), (0.108, -0.008), (0.078, 0.04),
              (0, 0.056)]),
    (0.03, [(0, -0.205), (0.062, -0.196), (0.112, -0.155), (0.138, -0.084), (0.14, -0.014), (0.1, 0.064),
            (0, 0.084)]),
    (0.085, [(0, -0.19), (0.062, -0.184), (0.114, -0.15), (0.148, -0.078), (0.15, 0.002), (0.112, 0.088),
             (0, 0.112)]),
    (0.13, [(0, -0.172), (0.06, -0.166), (0.122, -0.134), (0.154, -0.064), (0.152, 0.014), (0.12, 0.1),
            (0, 0.13)]),
    (0.172, [(0, -0.158), (0.054, -0.152), (0.114, -0.13), (0.148, -0.058), (0.148, 0.02), (0.118, 0.106),
             (0, 0.137)]),
    (0.215, [(0, -0.15), (0.056, -0.146), (0.106, -0.118), (0.138, -0.052), (0.142, 0.026), (0.114, 0.108),
             (0, 0.136)]),
    (0.262, [(0, -0.11), (0.05, -0.106), (0.092, -0.085), (0.122, -0.034), (0.126, 0.032), (0.1, 0.1),
             (0, 0.122)]),
    (0.302, [(0, -0.048), (0.04, -0.046), (0.07, -0.032), (0.088, 0.0), (0.09, 0.04), (0.07, 0.076), (0, 0.09)]),
]
SKULL_TOP = (0, 0.02, 0.33)
SKULL_BASE = (0, -0.05, -0.02)
SKULL_CENTRE = (0, -0.02, 0.14)
N_HEAD = 2 * len(SKULL_LEVELS[0][1]) - 2
HAIR_FACES = [set(), set(), set(), {5, 6}, {4, 5, 6, 7}, {3, 4, 5, 6, 7, 8}, {3, 4, 5, 6, 7, 8}]


def head_origin():
    return hunched(V(0, 0.0, 1.1)) + V(0, -0.07, -0.05)


def h(x, y, z):
    return head_origin() + HEAD_SCALE * V(x, y, z)


def head(helm=None):
    with bone('head'):
        face(helm)
    joint('crown', head_origin() + HEAD_SCALE * V(0, 0.03, 0.42))


def head_ring(z, half):
    left = [h(x, y, z) for x, y in half]
    return left + [h(-x, y, z) for x, y in reversed(half[1:-1])]


def skull():
    rings = [head_ring(z, half) for z, half in SKULL_LEVELS]
    verts, faces, bands = loft(rings)
    face_mats = [1 if f % N_HEAD in HAIR_FACES[b] else 0 for f, b in enumerate(bands)]
    top, last = len(verts), (len(rings) - 1) * N_HEAD
    verts += [h(*SKULL_TOP), h(*SKULL_BASE)]
    faces += [(last + i, last + (i + 1) % N_HEAD, top) for i in range(N_HEAD)]
    face_mats += [1 if 2 <= i <= 9 else 0 for i in range(N_HEAD)]
    faces += [((i + 1) % N_HEAD, i, top + 1) for i in range(N_HEAD)]
    face_mats += [0] * N_HEAD
    obj = part('skull', verts, faces, [M['skin'], M['hair']], face_mats, inside=h(*SKULL_CENTRE))
    return triangles([obj])


def on_face(tris, x, z, lift):
    p = h(x, 0, z)
    return on_front(tris, p.x, p.z, lift)


def on_head(tris, direction, lift=0.0):
    d = V(*direction).normalized()
    hit = cast(tris, h(*SKULL_CENTRE), d)
    if hit is None:
        raise ValueError(f'nothing of the head along {direction}')
    return hit + lift * d, d


BROW = [(0.142, 0.21, 0.19, 0.17, 0.012), (0.1, 0.226, 0.2, 0.166, 0.034), (0.052, 0.222, 0.194, 0.164, 0.04),
        (0.0, 0.21, 0.186, 0.165, 0.03)]


def brow(tris):
    sections = []
    for x, top, front, under, depth in BROW + [(-x, *rest) for x, *rest in reversed(BROW[:-1])]:
        sections.append([on_face(tris, x, top, -0.004), on_face(tris, x, front, depth),
                         on_face(tris, x, under, -0.004)])
    verts, faces, _ = loft(sections, closed=False)
    last = len(verts) - 3
    faces += [(0, 1, 2), (last, last + 1, last + 2)]
    part('brow-ridge', verts, faces, M['skin'], inside=h(0, -0.09, 0.18))
    return sections


def white_brows(sections):
    for s, k in ((1, 0), (-1, len(sections) - 1)):
        inner = sections[2 if s > 0 else len(sections) - 3][1]
        outer = sections[k][1]
        mid = sections[1 if s > 0 else len(sections) - 2][1]
        tip = outer + V(s * 0.03, 0.012, 0.028)
        verts = [inner + V(0, -0.006, 0.006), mid + V(0, -0.008, 0.012), tip, mid + V(0, -0.006, -0.004)]
        part(f'brow-{s}', verts, [(0, 1, 3), (1, 2, 3)], M['hair'], outward=V(0, -1, 0.4))


NOSE_LINE = [(0, -0.158, 0.17), (0, -0.19, 0.14), (0, -0.226, 0.104), (0, -0.21, 0.08), (0, -0.18, 0.074)]
NOSE_SIDE = [(0.022, -0.158, 0.158), (0.05, -0.164, 0.11), (0.04, -0.205, 0.092), (0.058, -0.182, 0.078)]
NOSE_FACES = [(0, 5, 1), (5, 6, 1), (1, 6, 7), (1, 7, 2), (6, 8, 7), (7, 8, 3), (7, 3, 2), (8, 4, 3), (6, 4, 8)]


def nose():
    middle = [h(*p) for p in NOSE_LINE]
    left = [h(*p) for p in NOSE_SIDE]
    right = [h(-x, y, z) for x, y, z in NOSE_SIDE]
    verts = middle + left + right

    def mirrored(face):
        return tuple(i if i < 5 else i + 4 for i in reversed(face))

    faces = NOSE_FACES + [mirrored(f) for f in NOSE_FACES]
    part('nose', verts, faces, M['skin'], inside=h(0, -0.15, 0.12))
    for s, side in ((1, left), (-1, right)):
        a, b, c = side[2], side[3], middle[3]
        centre = (a + b + c) / 3
        nostril = [centre.lerp(p, 0.6) - V(0, 0, 0.003) for p in (a, b, c)]
        part(f'nostril-{s}', nostril, [(0, 1, 2)], M['eyes'], outward=V(0, -0.4, -1))


EYE = [(0.032, 0.16), (0.068, 0.172), (0.104, 0.166), (0.07, 0.152)]


def eyes(tris):
    for s in (-1, 1):
        corners = [on_face(tris, s * x, z, 0.004) for x, z in EYE]
        part(f'eye-{s}', corners, [(0, 1, 2, 3)], M['eyes'], outward=V(0, -1, 0))


MOUTH = [(0.098, 0.05), (0.06, 0.068), (0.02, 0.064), (-0.02, 0.07), (-0.06, 0.066), (-0.098, 0.046),
         (-0.05, 0.034), (0.0, 0.03), (0.05, 0.034)]
MOUTH_CENTRE = (0.0, 0.05)
LIP = 6
LOWER_TEETH = [(-0.058, 0.026), (0.03, 0.02)]
UPPER_TEETH = [(-0.024, 0.02), (0.052, 0.016)]
TOOTH = 0.009


def edge_z(edge, x):
    points = sorted(edge)
    for (x0, z0), (x1, z1) in pairwise(points):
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


TUSKS = [(1, [((0.086, -0.17, 0.022), 0.02), ((0.094, -0.2, 0.1), 0.014)], (0.112, -0.19, 0.17)),
         (-1, [((0.084, -0.17, 0.022), 0.018), ((0.088, -0.19, 0.062), 0.012)], (0.1, -0.188, 0.092))]


def tusks():
    for s, line, tip in TUSKS:
        points = [h(s * x, y, z) for (x, y, z), _ in line]
        radii = [r * HEAD_SCALE for _, r in line]
        bent_tube(f'tusk-{s}', points, radii, M['bone'], n=3, phase=90, end=h(s * tip[0], tip[1], tip[2]))


EARS = {
    1: ((0.13, 0.015, 0.15), (0.64, 0.62, 0.43), (0.55, -0.75, 0.25), 0.3,
        [(0.0, 0.05, -0.046), (0.06, 0.054, -0.05), (0.12, 0.044, -0.036), (0.18, 0.03, -0.026),
         (0.24, 0.016, -0.012)]),
    -1: ((-0.13, 0.025, 0.152), (-0.34, 0.88, 0.26), (-0.65, -0.65, 0.25), 0.24,
         [(0.0, 0.05, -0.036), (0.06, 0.054, -0.036), (0.1, 0.026, -0.026), (0.15, 0.036, -0.016),
          (0.22, 0.016, -0.008)]),
}
EAR_CUP = 0.014


def ears():
    for s, (root, along, facing, length, rows) in EARS.items():
        u = V(*along).normalized()
        n = V(*facing)
        n = (n - n.dot(u) * u).normalized()
        v = n.cross(u)
        if v.z < 0:
            v = -v
        origin = h(*root)
        scale = HEAD_SCALE * length / 0.3
        verts = []
        for k, (t, up, low) in enumerate(rows):
            cup = EAR_CUP if 0 < k < len(rows) - 1 else 0.0
            for w, sink in ((up, 0.0), ((up + low) / 2, cup), (low, 0.0)):
                verts.append(origin + scale * (t * u + w * v - sink * n))
        verts.append(origin + HEAD_SCALE * length * u)
        tip = len(verts) - 1
        faces = []
        for k in range(len(rows) - 1):
            a, b = 3 * k, 3 * (k + 1)
            faces += [(a, b, b + 1, a + 1), (a + 1, b + 1, b + 2, a + 2)]
        last = 3 * (len(rows) - 1)
        faces += [(last, tip, last + 1), (last + 1, tip, last + 2)]
        part(f'ear-{s}', verts, faces, M['skin'], outward=n)


CREASES = {
    'crease-brow-low': ([(-0.075, 0.24), (-0.028, 0.234), (0.024, 0.242), (0.072, 0.235)], 0.006),
    'crease-brow-high': ([(-0.056, 0.262), (0.0, 0.257), (0.054, 0.263)], 0.005),
}
FACE_CREASES = {
    'crease-cheek-1': ([(0.05, 0.12), (0.08, 0.085), (0.1, 0.048)], 0.008),
    'crease-cheek--1': ([(-0.05, 0.12), (-0.08, 0.085), (-0.1, 0.048)], 0.008),
    'crease-eye-1': ([(0.04, 0.142), (0.072, 0.136), (0.104, 0.146)], 0.006),
    'crease-eye--1': ([(-0.04, 0.142), (-0.072, 0.136), (-0.104, 0.146)], 0.006),
    'crease-crow-1': ([(0.118, 0.178), (0.135, 0.164)], 0.005),
    'crease-crow--1': ([(-0.118, 0.178), (-0.135, 0.164)], 0.005),
}


def creases(tris, helmed):
    lines = dict(FACE_CREASES)
    if not helmed:
        lines.update(CREASES)
    for name, (points, width) in lines.items():
        verts = []
        for x, z in points:
            p = on_face(tris, x, z, 0.003)
            verts += [p + V(0, 0, width / 2), p - V(0, 0, width / 2)]
        faces = [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(len(points) - 1)]
        part(name, verts, faces, M['crease'], outward=V(0, -1, 0))


LOCKS = [
    ((1.0, -0.2, 0.3), 0.46, 0.04, -0.03, 35, 0.5),
    ((1.0, 0.15, 0.4), 0.52, 0.07, 0.02, 55, 0.45),
    ((0.8, 0.55, 0.4), 0.5, 0.06, 0.08, 30, 0.25),
    ((0.4, 0.9, 0.4), 0.48, 0.04, 0.12, 10, 0.08),
    ((-0.05, 1.0, 0.4), 0.5, 0.03, 0.14, 0, 0.2),
    ((-0.5, 0.85, 0.4), 0.46, 0.05, 0.1, -20, 0.1),
    ((-0.85, 0.45, 0.4), 0.52, 0.07, 0.05, -45, 1.0),
    ((-1.0, 0.0, 0.35), 0.5, 0.06, 0.0, -55, 1.0),
    ((-0.95, -0.3, 0.3), 0.4, 0.04, -0.03, -35, 1.0),
    ((0.7, -0.4, 0.6), 0.36, 0.07, -0.05, 45, 0.88),
    ((0.35, 0.45, 0.85), 0.5, 0.02, 0.2, 15, 0.27),
    ((-0.3, 0.5, 0.85), 0.48, 0.02, 0.2, -15, 0.27),
]
LOCK_WIDTH = 0.05


def shortened(points, keep):
    lengths = [0.0]
    for a, b in pairwise(points):
        lengths.append(lengths[-1] + (b - a).length)
    out = []
    for at in lengths:
        at *= keep
        for (a, b), (la, lb) in zip(pairwise(points), pairwise(lengths)):
            if at <= lb or b is points[-1]:
                out.append(a.lerp(b, (at - la) / (lb - la)))
                break
    return out


def hair(tris):
    verts, faces = [], []
    for direction, drop, out, back, facing, keep in LOCKS:
        root, d = on_head(tris, direction, -0.008)
        radial = V(d.x, d.y, 0).normalized()
        across = radial.cross(V(0, 0, 1))
        a = math.radians(facing)
        across = math.cos(a) * across + math.sin(a) * radial
        hanging = [root, root + V(0, 0, -0.3 * drop) + out * radial + V(0, 0.35 * back, 0),
                   root + V(0, 0, -0.65 * drop) + 1.3 * out * radial + V(0, 0.75 * back, 0),
                   root + V(0, 0, -drop) + 1.2 * out * radial + V(0, back, 0)]
        *spine, tip = shortened(hanging, keep)
        first = len(verts)
        (a, b, c) = spine
        for p, w, ridge in ((a, 0.5, 0.012), (b, 0.4, 0.008)):
            verts += [p + w * LOCK_WIDTH * across, p + ridge * radial, p - w * LOCK_WIDTH * across]
        verts += [c + 0.27 * LOCK_WIDTH * across, c - 0.27 * LOCK_WIDTH * across, tip]
        faces += [(first, first + 1, first + 4, first + 3), (first + 1, first + 2, first + 5, first + 4),
                  (first + 3, first + 4, first + 6), (first + 4, first + 5, first + 7, first + 6),
                  (first + 6, first + 7, first + 8)]
    part('locks', verts, faces, M['hair'])


def face(helm=None):
    tris = skull()
    sections = brow(tris)
    tris += triangles([bpy.data.objects['brow-ridge']])
    white_brows(sections)
    nose()
    tris += triangles([bpy.data.objects['nose']])
    eyes(tris)
    mouth(tris)
    tusks()
    ears()
    creases(tris, helm is not None)
    hair(triangles([bpy.data.objects['skull']]))
    if helm is not None:
        helm()


UPPER_ARM, FOREARM = 0.27, 0.28
UPPER = [(-0.1, 0.07), (0.35, 0.074), (1.08, 0.058)]
LOWER = [(-0.12, 0.056), (0.42, 0.062)]
BRACER = [(0.36, 0.068), (0.7, 0.074), (1.02, 0.064)]
FIST = [(-0.046, -0.05), (0.03, -0.054), (0.052, -0.02), (0.05, 0.044), (0.016, 0.054), (-0.046, 0.05)]
FIST_HALF = 0.05
CLAW_ROWS = (-0.034, -0.011, 0.012, 0.035)
CLAW = 0.03


def arm(side, shoulder, fist, pole, fist_up, size=1.0):
    s = side[0]
    reach = (fist - shoulder).normalized()
    elbow = bend(shoulder, fist - 0.05 * reach, UPPER_ARM, FOREARM, pole)
    wrist = fist - 0.05 * (fist - elbow).normalized()
    with bone(f'upper_arm_{s}'):
        tube(f'upper-arm-{side}', shoulder, elbow, UPPER, M['skin'])
    with bone(f'forearm_{s}'):
        tube(f'forearm-{side}', elbow, wrist, LOWER, M['skin'])
        tube(f'bracer-{side}', elbow, wrist, BRACER, M['iron'], phase=30)
        tube(f'bracer-band-{side}', elbow, wrist, [(0.4, 0.076), (0.52, 0.077)], M['trim'], phase=30)
        tube(f'bracer-strap-{side}', elbow, wrist, [(0.8, 0.072), (0.9, 0.071)], M['strap'], phase=30)
    with bone(f'hand_{s}'):
        claw_fist(side, fist, fist_up, fist - elbow, size)
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', elbow)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', fist)


def claw_fist(side, fist, grip_way, forearm, size=1.0):
    along = Vector(grip_way).normalized()
    ahead = (forearm - forearm.dot(along) * along).normalized()
    palm = ahead.cross(along)
    if palm.x * fist.x > 0:
        palm = -palm
    along, ahead, palm = size * along, size * ahead, size * palm
    rings = [[fist + k * along + a * ahead + p * palm for a, p in FIST] for k in (-FIST_HALF, FIST_HALF)]
    verts, faces, _ = loft(rings)
    faces += [(0, 1, 2, 3, 4, 5), (6, 7, 8, 9, 10, 11)]
    part(f'fist-{side}', verts, faces, M['skin'], inside=fist)
    base = fist - 0.03 * ahead + 0.046 * palm + 0.032 * along
    end = fist + 0.034 * ahead + 0.056 * palm + 0.046 * along
    way = (end - base).normalized()
    box(f'thumb-{side}', base.lerp(end, 0.5), [way, along, palm], ((end - base).length / 2, 0.015 * size,
                                                                     0.014 * size), M['skin'], 0.75)
    hook = (0.5 * ahead + palm).normalized()
    spikes = []
    for k in CLAW_ROWS:
        root = fist + k * along + 0.036 * ahead + 0.044 * palm
        spikes.append(([root + 0.009 * along, root - 0.009 * along, root - 0.009 * ahead],
                       root + size * CLAW * hook - 0.008 * ahead))
    tufts(f'claws-{side}', spikes, M['claws'])


BLADE_FIST = V(-0.4, -0.2, 1.15)
BLADE_UP = V(-0.2, 0.05, 1.0).normalized()
BLADE_EDGE = V(-1.0, -0.3, 0.0)
BLADE = [(0.07, 0.0, 0.05, 0.012), (0.2, -0.012, 0.062, 0.011), (0.33, -0.035, 0.078, 0.01),
         (0.45, -0.07, 0.092, 0.008)]
NOTCHES = [(0.16, 0.014), (0.29, 0.018), (0.4, 0.012)]


def blade():
    with bone('hand_r'):
        point, edge = blade_parts()
    hold('r', BLADE_FIST, point, point + 0.1 * edge)


def blade_parts():
    along = BLADE_UP
    edge = (BLADE_EDGE - BLADE_EDGE.dot(along) * along).normalized()
    flat = along.cross(edge)
    rings = []
    for d, bow, width, thick in BLADE:
        c = BLADE_FIST + d * along + bow * edge
        rings.append([c + 0.5 * width * edge, c - 0.05 * width * edge + thick * flat,
                      c - 0.5 * width * edge + 0.6 * thick * flat, c - 0.5 * width * edge - 0.6 * thick * flat,
                      c - 0.05 * width * edge - thick * flat])
    verts, faces, bands = loft(rings)
    face_mats = [1 if f % 5 == 2 else 0 for f in range(len(faces))]
    point = BLADE_FIST + 0.57 * along - 0.13 * edge
    verts.append(point)
    last = (len(rings) - 1) * 5
    faces += [(last + i, last + (i + 1) % 5, len(verts) - 1) for i in range(5)]
    faces.append((0, 1, 2, 3, 4))
    face_mats += [0] * 5 + [0]
    axis = [BLADE_FIST + d * along + bow * edge for d, bow, _, _ in BLADE] + [point]
    part('blade', verts, faces, [M['steel'], M['iron']], face_mats, inside=nearest_on_polyline(axis))
    teeth = []
    for d, depth in NOTCHES:
        _, bow, width, _ = rows_at(BLADE, d)
        root = BLADE_FIST + d * along + (bow + 0.5 * width - 0.004) * edge
        teeth.append(([root + 0.02 * along, root - 0.016 * along + 0.003 * flat, root - 0.016 * along
                       - 0.003 * flat], root + depth * edge + 0.016 * along))
    tufts('blade-teeth', teeth, M['steel'])
    box('guard', BLADE_FIST + 0.06 * along, [along, edge, flat], (0.012, 0.058, 0.022), M['trim'])
    tube('grip', BLADE_FIST - 0.06 * along, BLADE_FIST + 0.05 * along, [(0, 0.017), (1, 0.016)], M['strap'], n=4,
         phase=45)
    cone('pommel', BLADE_FIST - 0.05 * along, BLADE_FIST - 0.1 * along, 0.03, M['trim'], n=4)
    return point, edge


REIN_FIST = V(0.1, -0.33, 0.76)
BLADE_HAND = 0.9


def arms():
    left, right = hunched(V(0.2, 0.07, 0.99)), hunched(V(-0.2, 0.07, 0.99))
    arm('right', right, BLADE_FIST, right + V(-0.3, 0.1, -0.15), BLADE_UP, BLADE_HAND)
    arm('left', left, REIN_FIST, left + V(0.3, 0.1, -0.2), V(0, -0.3, 1))


def rein(mount):
    width = V(0, 0, 0.013)
    fist = REIN_FIST + V(0, 0, RIDE)
    held = fist + V(0, -0.04, 0)
    path = [held, held.lerp(mount.knot, 0.35) + V(0, 0, -0.012), held.lerp(mount.knot, 0.7) + V(0, 0, 0.0),
            mount.knot]
    verts = [p + width for p in path] + [p - width for p in path]
    n = len(path)
    faces = [(k, k + 1, n + k + 1, n + k) for k in range(n - 1)]
    with bone('mount_neck', follows=lambda p: 'hand_l' if (p - held).length < 0.02 else None):
        part('rein', verts, faces, M['leather'], outward=V(1, 0, 0))
    rein_ring(mount.knot)


def rein_ring(knot):
    out = (knot - big(turned(neck_centre(1).lerp(neck_centre(2), 0.5)))).normalized()
    at = knot + 0.008 * out
    outer, inner = (segment(at - 0.01 * out, at + 0.01 * out, [(0.5, r)], 6, 30)[0] for r in (0.036, 0.021))
    faces = [(i, (i + 1) % 6, 6 + (i + 1) % 6, 6 + i) for i in range(6)]
    with bone('mount_neck'):
        part('rein-ring', outer + inner, faces, M['trim'], outward=out)


HIP, KNEE, ANKLE = V(0.1, 0.05, 0.68), V(0.285, -0.12, 0.52), V(0.26, 0.05, 0.36)
THIGH = [(-0.1, 0.08), (0.5, 0.078), (1.1, 0.064)]
SHIN = [(-0.1, 0.058), (0.4, 0.06), (1.15, 0.05)]
WRAPS = [(0.44, 0.062), (0.56, 0.062)]
BOOT = [(-0.1, 0.045, 0.026, 0.05), (0.03, 0.048, 0.03, 0.03), (0.09, 0.036, 0.02, 0.016)]
BOOT_CUFF = [(0.78, 0.062), (0.95, 0.064)]


def legs():
    for s in (-1, 1):
        flip = V(s, 1, 1)
        side = 'l' if s > 0 else 'r'
        hip, knee, ankle = (Vector(p * flip) for p in (HIP, KNEE, ANKLE))
        with bone(f'thigh_{side}'):
            tube(f'thigh-{s}', hip, knee, THIGH, M['cloth'], phase=30)
        with bone(f'shin_{side}'):
            tube(f'shin-{s}', knee, ankle, SHIN, M['skin'])
            tube(f'wrap-{s}', knee, ankle, WRAPS, M['strap'], phase=30)
            tube(f'boot-cuff-{s}', knee, ankle, BOOT_CUFF, M['boots'], phase=30)
            out = V(s * 0.6, -1, 0.1).normalized()
            base = segment(knee, knee + out, [(0, 0.064)], 4, 45)[0]
            rim = [p + 0.02 * out for p in segment(knee, knee + out, [(0, 0.048)], 4, 45)[0]]
            verts = base + rim + [knee + 0.09 * out]
            faces = [(i, (i + 1) % 4, 4 + (i + 1) % 4, 4 + i) for i in range(4)]
            faces += [(4 + i, 4 + (i + 1) % 4, 8) for i in range(4)]
            part(f'knee-{s}', verts, faces, M['iron'], inside=knee)
        axes = [V(s * 0.1, -1, -0.35), V(1, 0, 0), V(0, 0, 1)]
        heel = ankle + V(0, -0.05, -0.03)
        with bone(f'foot_{side}'):
            boot(s, heel, Vector(axes[0]).normalized())
        joint(f'hip_{side}', hip)
        joint(f'knee_{side}', knee)
        joint(f'ankle_{side}', ankle)
        joint(f'toe_{side}', heel + 0.085 * Vector(axes[0]).normalized())


def boot(s, heel, ahead):
    across = ahead.cross(V(0, 0, 1)).normalized()
    up = across.cross(ahead).normalized()
    rings = []
    for t, wide, low, high in BOOT:
        c = heel + t * ahead
        rings.append([c - low * up + wide * across, c + 0.4 * high * up + wide * across, c + high * up + 0.5 * wide
                      * across, c + high * up - 0.5 * wide * across, c + 0.4 * high * up - wide * across,
                      c - low * up - wide * across])
    verts, faces, _ = loft(rings)
    face_mats = [1 if k % 6 == 5 else 0 for k in range(len(faces))]
    faces += [(0, 1, 2, 3, 4, 5), (12, 13, 14, 15, 16, 17)]
    face_mats += [0, 0]
    faces = wind(verts, faces, inside=nearest_on_polyline([heel - 0.05 * ahead, heel + 0.06 * ahead]))
    part(f'foot-{s}', verts, faces, [M['boots'], M['strap']], face_mats)


CLIPS = tweened({
    'move': ('gallop', {'bound': 1.0, 'lean': 4.0, 'carry': 0.0, 'tail': -14.0}),
    'attack': ('cut', {'across': 40.0, 'early': 15.0}),
    'cast': ('bite', {}),
    'stun': ('reel', {}),
    'death': ('fall', {}),
})


def build(shield=None, helm=None, harness=None, standard=None):
    reset()
    make_materials()
    mount = warg(harness)
    before_rider = set(bpy.context.scene.objects)
    legs()
    before = set(bpy.context.scene.objects)
    torso()
    cloak()
    hunch(new_objects(before))
    head(helm)
    blade()
    arms()
    if shield is not None:
        shield()
    if standard is not None:
        standard()
    for obj in new_objects(before_rider):
        for v in obj.data.vertices:
            v.co.z += RIDE
    rein(mount)
    return Rig(kind='mounted', mount=mount.rig, clips=CLIPS)


def main():
    finish('sharku', budget=MOUNTED_BUDGET, rig=build())


if __name__ == '__main__':
    main()
