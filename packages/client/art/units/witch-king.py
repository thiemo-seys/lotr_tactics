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
    MOUNTED_BUDGET,
    V,
    bent_tube,
    bone,
    box,
    cone,
    finish,
    flat,
    loft,
    material,
    mirror,
    nearest_on_line,
    nearest_on_polyline,
    part,
    reset,
    segment,
    team_material,
    trim_material,
    tube,
    wind,
)
from mounts import Surface, horse
from rig import Rig, hold, joint

ringwraith = importlib.import_module('ringwraith')
M = ringwraith.M

CLOAK = 0x2C2A2B
VOID = 0x050505
SHADE = 0x141418
GLEAM = 0xDCDECF
GAUNTLET = 0x9A968A
HAUBERK = 0x5E6063
STEEL = 0xADB2B3
IRON = 0x575557
SOLE = 0x1E1814
COAT = 0x423F41
POINTS = 0x262426


def make_materials():
    M.update(
        team=team_material(),
        cloak=material('cloak', CLOAK, roughness=0.9),
        mail=material('mail', HAUBERK, roughness=0.6, metallic=0.1),
        void=material('void', VOID, roughness=1.0),
        shade=material('shade', SHADE, roughness=0.95),
        gleam=material('gleam', GLEAM, roughness=0.6, emission=GLEAM, emission_strength=1.0),
        gauntlet=material('gauntlet', GAUNTLET, roughness=0.6, metallic=0.1),
        steel=material('steel', STEEL, roughness=0.45, metallic=0.12),
        iron=material('iron', IRON, roughness=0.5, metallic=0.1),
        leather=material('leather', BOOTS, roughness=0.85),
        sole=material('sole', SOLE, roughness=0.9),
        trim=trim_material(),
    )


LEAN = 3
PIVOT = V(0, 0.06, 0.80)
LEANING = Matrix.Translation(PIVOT) @ Matrix.Rotation(math.radians(LEAN), 4, 'X') @ Matrix.Translation(-PIVOT)


def leaned(p):
    return LEANING @ Vector(p)


N_CLOAK = 13
FOLD_VALLEY = ringwraith.FOLD_VALLEY


def around(rx, ry, cy, opening, z, fold=0.0, n=N_CLOAK):
    ring = []
    for i in range(n):
        a = math.radians(-90 + opening + (360 - 2 * opening) * i / (n - 1))
        k = 1 + (fold / ry if i % 2 else -FOLD_VALLEY * fold / ry)
        ring.append(V(k * rx * math.cos(a), cy + k * ry * math.sin(a), z(math.sin(a)) if callable(z) else z))
    return ring


def rag_tips(edge, rags, inside, spans, drop):
    tips = []
    for k, roots in enumerate(ringwraith.rag_groups(len(edge), spans)):
        along, length, flare = rags[k % len(rags)]
        root = edge[roots[0]].lerp(edge[roots[-1]], along)
        tips.append(root - V(0, 0, length * drop(root)) + flare * ringwraith.outward(root, inside))
    return tips


CROUP_FROM = 0.1
CLOTH_CLEAR = 0.014


def clear_caparison(cloth, body):
    surface = Surface(body)
    for v in cloth.data.vertices:
        p = v.co.copy()
        if p.y < CROUP_FROM or p.z < 0.45:
            continue
        out = V(p.x, 0, p.z - 0.58)
        reach = 0.0
        for dy in (-0.1, -0.05, 0.0, 0.05, 0.1):
            centre = V(0, p.y + dy, 0.58)
            try:
                reach = max(reach, (surface.onto(centre, out) - centre).length)
            except ValueError:
                continue
        if out.length < reach + CLOTH_CLEAR:
            v.co = V(0, p.y, 0.58) + (reach + CLOTH_CLEAR) * out.normalized()


HIP, KNEE = V(0.115, 0.0, 0.06), V(0.30, -0.17, -0.08)
HEEL_DROP = V(0, -0.05, -0.03)
FOOT_HALF = 0.085
BOOT = [(0.0, 0.062), (1.0, 0.05)]
FOOT = [
    (-0.09, 0.042, 0.03, 0.05),
    (0.03, 0.045, 0.032, 0.032),
    (0.095, 0.033, 0.02, 0.016),
]


def legs(mount):
    thighs = []
    for s, ankle in zip((-1, 1), mount.stirrups):
        flip = V(s, 1, 1)
        side = 'l' if s > 0 else 'r'
        hip, knee = (mount.seat + p * flip for p in (HIP, KNEE))
        thighs.append(bent_tube(f'thigh-{s}', [hip, knee, ankle], [0.078, 0.064, 0.052], M['cloak'],
                                side=V(0, 1, 0)))
        ahead = V(s * 0.25, -1, -0.1).normalized()
        heel = ankle + HEEL_DROP
        with bone(f'shin_{side}'):
            tube(f'boot-{s}', knee, ankle, BOOT, M['leather'], n=8, phase=22.5)
        with bone(f'foot_{side}'):
            foot(s, heel, ahead)
            stirrup(s, heel, ahead)
        joint(f'hip_{side}', hip)
        joint(f'knee_{side}', knee)
        joint(f'ankle_{side}', ankle)
        joint(f'toe_{side}', heel + FOOT_HALF * ahead)
    return thighs


def foot(s, heel, ahead):
    across = ahead.cross(V(0, 0, 1)).normalized()
    up = across.cross(ahead).normalized()
    rings = []
    for t, wide, low, high in FOOT:
        c = heel + t * ahead
        rings.append([c - low * up + wide * across, c + 0.4 * high * up + wide * across,
                      c + high * up + 0.5 * wide * across, c + high * up - 0.5 * wide * across,
                      c + 0.4 * high * up - wide * across, c - low * up - wide * across])
    verts, faces, _ = loft(rings)
    face_mats = [1 if k % 6 == 5 else 0 for k in range(len(faces))]
    faces += [(0, 1, 2, 3, 4, 5), (12, 13, 14, 15, 16, 17)]
    face_mats += [0, 0]
    faces = wind(verts, faces, inside=nearest_on_polyline([heel - 0.05 * ahead, heel + 0.06 * ahead]))
    part(f'foot-{s}', verts, faces, [M['leather'], M['sole']], face_mats)


STIRRUP_TREAD, STIRRUP_EYE = 0.342, 0.505
STIRRUP_HALF = 0.066
STIRRUP_BAR = 0.017
STIRRUP_BALL = 0.02


def stirrup(s, heel, ahead):
    across = V(1, s * 0.25, 0).normalized()
    ball = heel + STIRRUP_BALL * ahead
    centre = V(ball.x, ball.y, 0)
    outer = [centre + V(0, 0, STIRRUP_EYE)] + [centre + k * STIRRUP_HALF * across + V(0, 0, STIRRUP_TREAD)
                                              for k in (-1, 1)]
    outer.insert(2, centre + V(0, 0, STIRRUP_TREAD - 0.005))
    inner = [centre + V(0, 0, STIRRUP_EYE - 1.7 * STIRRUP_BAR)]
    inner += [centre + k * (STIRRUP_HALF - STIRRUP_BAR) * across + V(0, 0, STIRRUP_TREAD + STIRRUP_BAR)
              for k in (-1, 1)]
    inner.insert(2, centre + V(0, 0, STIRRUP_TREAD + STIRRUP_BAR - 0.005))
    faces = [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    part(f'stirrup-{s}', outer + inner, faces, M['trim'], outward=ahead)


CLOAK_RINGS = [
    (0.80, 0.215, 0.18, 0.07, 30),
    (0.97, 0.175, 0.145, 0.06, 16),
    (1.13, 0.215, 0.155, 0.045, 10),
]
SHOULDER_Z, SHOULDER_Y = 1.27, 0.035
WAIST_INSIDE = (0.935, 0.165, 0.138, 0.062, 18)
PELVIS, WAIST = PIVOT, V(0, 0.06, 0.955)
UNDER_MANTLE = range(1, N_CLOAK - 2)
BELT = (0.928, 0.97)
MAIL_COLUMNS = (-1.0, -0.5, 0.0, 0.5, 1.0)
MAIL_SPREAD = 8
MAIL_SET = 0.94
MAIL_COURSE = 0.025
MAIL_HIPS = [0.775, 0.80, 0.865, BELT[0]]
MAIL_CHEST = [0.935, 1.0, 1.065, 1.13]
BELT_PROUD = 1.035
BUCKLE = (0.012, 0.03, 0.026)
BELT_TAIL = (V(0.022, 0, -0.004), V(0.03, 0, -0.085), 0.012)


def level_at(levels, z):
    for low, high in zip(levels, levels[1:]):
        if low[0] <= z <= high[0]:
            t = (z - low[0]) / (high[0] - low[0])
            return tuple(a + (b - a) * t for a, b in zip(low, high))
    raise ValueError(z)


def mail_row(level, z, grow):
    _, rx, ry, cy, opening = level
    spread = math.radians(opening + MAIL_SPREAD)
    k = MAIL_SET * grow
    return [V(k * rx * math.cos(a), cy + k * ry * math.sin(a), z) for a in (-math.pi / 2 + c * spread
                                                                          for c in MAIL_COLUMNS)]


def mail(name, levels, heights):
    rows = []
    for k, z in enumerate(heights):
        level = levels[0] if z < levels[0][0] else level_at(levels, z)
        rows.append(mail_row(level, z, 1 + MAIL_COURSE * (k % 2)))
    verts, faces, _ = loft(rows, closed=False)
    part(name, verts, faces, M['mail'], inside=lambda c: V(0, 0.1, c.z))


def cloak():
    def cloth(name, levels, hidden=()):
        rings = [around(rx, ry, cy, opening, z) for z, rx, ry, cy, opening in levels]
        verts, faces, _ = loft(rings, closed=False)
        faces = [f for k, f in enumerate(faces) if k % (N_CLOAK - 1) not in hidden]
        axis = [V(0, cy, z) for z, _, _, cy, _ in levels]
        part(name, verts, faces, M['cloak'], inside=nearest_on_polyline(axis))

    hips, waist, chest = CLOAK_RINGS
    with bone('hips'):
        cloth('cloak', [hips, waist])
        mail('hauberk-hips', [hips, waist], MAIL_HIPS)
        belt()
    with bone('spine'):
        cloth('cloak-chest', [WAIST_INSIDE, chest], UNDER_MANTLE)
        mail('hauberk-spine', [WAIST_INSIDE, chest], MAIL_CHEST)
    joint('pelvis', PELVIS)
    joint('waist', WAIST)


def belt():
    rows = [mail_row(level_at(CLOAK_RINGS, z), z, BELT_PROUD) for z in BELT]
    verts, faces, _ = loft(rows, closed=False)
    part('belt', verts, faces, M['leather'], inside=lambda c: V(0, 0.1, c.z))
    front = rows[0][2].lerp(rows[1][2], 0.5)
    w, h, d = BUCKLE
    box('buckle', front + V(0, -w, 0), [V(0, -1, 0), V(1, 0, 0), V(0, 0, 1)], (w, h, d), M['trim'], 0.7)
    top, end, half = BELT_TAIL
    a, b = front + top + V(0, -2 * w - 0.002, 0), front + end + V(0, -2 * w - 0.004, 0)
    flat('belt-tail', [a - V(half, 0, 0), a + V(half, 0, 0), b + V(half, 0, 0), b - V(half, 0, 0)],
         [(0, 1, 2, 3)], M['leather'], V(0, -1, 0))


N_SKIRT = 17
SKIRT_OPENING = 50
SKIRT = [
    (0.42, 0.35, 0.25, 0.07, 0.55, 0.77, 0.6, 0.12),
    (0.40, 0.36, 0.21, 0.06, 0.70, 0.80, 0.73, 0.05),
]
SKIRT_SPANS = [1, 2, 1, 1, 2, 1, 2, 1, 1, 2, 1, 1]
SKIRT_RAGS = [(0.5, 0.07, 0.02), (0.45, 0.1, 0.03), (0.55, 0.05, 0.02), (0.5, 0.11, 0.03), (0.4, 0.06, 0.02),
              (0.55, 0.12, 0.03), (0.5, 0.06, 0.02), (0.45, 0.1, 0.03), (0.55, 0.07, 0.02), (0.5, 0.11, 0.03),
              (0.45, 0.06, 0.02), (0.5, 0.09, 0.03)]
SKIRT_MARGIN = 0.03


def skirts(surface):
    def clear(p):
        inside = V(0, p.y, 0.56)
        try:
            hit = surface.onto(inside, p - inside, SKIRT_MARGIN)
        except ValueError:
            return p
        return hit if (hit - inside).length > (p - inside).length else p

    def level(rx, front_ry, back_ry, cy, side, back, front, fold):
        edge = math.cos(math.radians(SKIRT_OPENING))

        def z(s):
            return side + (back - side) * s * s if s > 0 else side + (front - side) * (-s / edge) ** 2

        ring = around(rx, 1.0, cy, SKIRT_OPENING, z, fold, N_SKIRT)
        return [V(p.x, cy + (back_ry if p.y > cy else front_ry) * (p.y - cy), p.z) for p in ring]

    hips = [leaned(p) for p in around(*CLOAK_RINGS[0][1:], CLOAK_RINGS[0][0], n=N_SKIRT)]
    rings = [[clear(p) for p in level(*row)] for row in SKIRT] + [hips]
    verts, faces, _ = loft(rings, closed=False)

    def inside(c):
        return V(0, 0.06, c.z - 0.3)

    with bone('hips'):
        part('skirts', verts, faces, M['cloak'], inside=inside)
        tips = rag_tips(rings[0], SKIRT_RAGS, inside, SKIRT_SPANS, lambda p: 1.0)
        rags = ringwraith.tatters('skirt-rags', rings[0], tips, M['cloak'], inside, SKIRT_SPANS)
    for v in rags.data.vertices[N_SKIRT:]:
        v.co = clear(v.co)


HOOD_SCALE = 1.1
FACE = V(0, SHOULDER_Y - 0.15 * HOOD_SCALE, SHOULDER_Z + 0.085 * HOOD_SCALE)
HOOD_TIP = math.radians(4)
BACK = V(0, math.cos(HOOD_TIP), math.sin(HOOD_TIP))
UP = V(0, -math.sin(HOOD_TIP), math.cos(HOOD_TIP))
NECK = V(0, SHOULDER_Y + 0.025, SHOULDER_Z - 0.05)
PEAK = (0.285, 0.16)

HOOD = [
    ([(0, 0.13), (0.038, 0.106), (0.07, 0.07), (0.09, 0.022), (0.094, -0.032), (0.08, -0.078), (0.046, -0.106),
      (0, -0.114)], 0.012),
    ([(0, 0.165), (0.05, 0.134), (0.092, 0.09), (0.116, 0.026), (0.12, -0.04), (0.102, -0.098), (0.058, -0.134),
      (0, -0.144)], -0.004),
    ([(0, 0.225), (0.07, 0.19), (0.118, 0.128), (0.152, 0.034), (0.158, -0.05), (0.138, -0.124), (0.085, -0.17),
      (0, -0.18)], 0.04),
    ([(0, 0.27), (0.084, 0.232), (0.126, 0.162), (0.176, 0.04), (0.182, -0.07), (0.16, -0.156), (0.1, -0.205),
      (0, -0.216)], 0.1),
    ([(0, PEAK[0]), (0.088, 0.248), (0.136, 0.166), (0.186, 0.03), (0.19, -0.09), (0.165, -0.176), (0.104, -0.218),
      (0, -0.228)], PEAK[1]),
    ([(0, 0.262), (0.08, 0.226), (0.128, 0.154), (0.172, 0.01), (0.174, -0.105), (0.15, -0.18), (0.094, -0.215),
      (0, -0.224)], 0.235),
    ([(0, 0.19), (0.06, 0.165), (0.108, 0.098), (0.138, -0.02), (0.136, -0.12), (0.112, -0.172), (0.068, -0.2),
      (0, -0.208)], 0.3),
]
HOOD_RIM = 2
HOOD_FOLDS = [0.0, 0.0, 0.03, 0.06, 0.07, 0.08, 0.08]
HOOD_VALLEY = 0.8
HOOD_END = (-0.05, 0.345)
VOID_DEPTH = 0.085
VOID_SIZE = (0.094, 0.12)
EYES = [(0.014, 0.022, 0.03), (0.04, 0.036, 0.014), (0.066, 0.042, 0.008), (0.044, 0.004, 0.024)]


def hood_point(x, u, b):
    return FACE + HOOD_SCALE * (x * V(1, 0, 0) + u * UP + b * BACK)


def hood_ring(half, b, fold=0.0):
    last = len(half) - 1
    left = [(x * (1 + (-HOOD_VALLEY * fold if j % 2 else fold) * (0 < j < last)), u) for j, (x, u) in enumerate(half)]
    right = [(-x, u) for x, u in reversed(half[1:-1])]
    return [hood_point(x, u, b) for x, u in left + right]


def void_depth(x, u):
    w, h = VOID_SIZE
    edge = min(1.0, math.hypot(x / w, u / h))
    return VOID_DEPTH - (VOID_DEPTH - HOOD[0][1]) * edge


def in_void(x, u, lift):
    return hood_point(x, u, void_depth(x, u) - lift)


def hood(head=None):
    with bone('head'):
        (head or hood_parts)()
    joint('neck', NECK)
    joint('crown', hood_point(0, *PEAK))


def hood_parts():
    rings = [hood_ring(half, b, fold) for (half, b), fold in zip(HOOD, HOOD_FOLDS)]
    n = len(rings[0])
    verts, faces, bands = loft(rings)
    face_mats = [0 if b < HOOD_RIM else 1 for b in bands]
    end, last = len(verts), (len(rings) - 1) * n
    verts.append(hood_point(0, *HOOD_END))
    faces += [(last + i, last + (i + 1) % n, end) for i in range(n)]
    face_mats += [1] * n
    part('hood', verts, faces, [M['team'], M['cloak']], face_mats, inside=hood_point(0, 0.0, 0.15))
    void_face(rings[0])
    crown()


def void_face(lip):
    n = len(lip)
    verts = lip + [hood_point(0, 0.0, VOID_DEPTH)]
    part('void', verts, [(i, (i + 1) % n, n) for i in range(n)], M['void'], outward=-BACK)

    rows = []
    for row in ringwraith.BROW:
        left = [in_void(x, u, lift) for x, u, lift in row]
        rows.append([mirror(p) for p in reversed(left[1:])] + left)
    verts, faces, _ = loft(rows, closed=False)
    part('brow', verts, faces, M['shade'], outward=-BACK + 0.5 * UP)
    for s in (-1, 1):
        cheek = [in_void(s * x, u, lift) for x, u, lift in ringwraith.CHEEK]
        part(f'cheek-{s}', cheek, [(0, 1, 2)], M['shade'], outward=-BACK + 0.4 * UP)
        jaw = [in_void(s * x, u, lift) for x, u, lift in ringwraith.JAW]
        part(f'jaw-{s}', jaw, [(0, 1, 2)], M['shade'], outward=-BACK)
        eye = [in_void(s * x, u, lift) for x, u, lift in EYES]
        part(f'eye-{s}', eye, [(0, 1, 2, 3)], M['gleam'], outward=-BACK)


N_CROWN = 10
CROWN_BAND = (0.17, 0.215)
CROWN_RIM = (0.158, 1.04)
CROWN_CENTRE = 0.158
CROWN_RADII = (0.142, 0.14)
CROWN_FLARE = 1.05
TINES = (0.36, 0.29)
TINE_WIDTH = 0.64
TINE_LEAN = 0.12
TINE_DEPTH = 0.022
TINE_RIDGE = 0.012


def crown_axis():
    return nearest_on_line(hood_point(0, 0, CROWN_CENTRE), hood_point(0, 1, CROWN_CENTRE))


def crown_ring(u, k):
    points = []
    for i in range(N_CROWN):
        a = math.radians(-72 + 360 * i / N_CROWN)
        points.append(hood_point(k * CROWN_RADII[0] * math.cos(a), u, CROWN_CENTRE + k * CROWN_RADII[1] * math.sin(a)))
    return points


def crown():
    rim, lower, upper = crown_ring(*CROWN_RIM), crown_ring(CROWN_BAND[0], 1.0), crown_ring(CROWN_BAND[1], CROWN_FLARE)
    verts, faces, _ = loft([rim, lower, upper])
    axis = crown_axis()
    part('crown', verts, faces, M['steel'], inside=axis)

    for k in range(N_CROWN):
        a = upper[k].lerp(upper[(k + 1) % N_CROWN], (1 - TINE_WIDTH) / 2)
        b = upper[k].lerp(upper[(k + 1) % N_CROWN], (1 + TINE_WIDTH) / 2)
        foot = (a + b) / 2
        out = (foot - axis(foot)).normalized()
        rise = (TINES[0] if k % 2 else TINES[1]) - CROWN_BAND[1]
        point = foot + HOOD_SCALE * rise * UP + TINE_LEAN * (foot - axis(foot))
        ridge = foot + TINE_RIDGE * out + 0.3 * (point - foot)
        inner = foot - TINE_DEPTH * out
        verts = [a, ridge, b, inner, point]
        faces = [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)]
        part(f'tine-{k}', verts, faces, M['steel'], inside=sum(verts, Vector()) / len(verts))


N_MANTLE = ringwraith.N_MANTLE
MANTLE = [
    (SHOULDER_Z - 0.08, SHOULDER_Z - 0.02, 0.178, 0.17, SHOULDER_Y + 0.005, 0.0, 22),
    (SHOULDER_Z - 0.13, SHOULDER_Z - 0.105, 0.275, 0.215, SHOULDER_Y + 0.015, 0.008, 30),
    (SHOULDER_Z - 0.2, SHOULDER_Z - 0.2, 0.285, 0.226, SHOULDER_Y + 0.02, 0.02, 33),
    (SHOULDER_Z - 0.27, SHOULDER_Z - 0.3, 0.29, 0.232, SHOULDER_Y + 0.025, 0.034, 36),
]
MANTLE_SPANS = ringwraith.MANTLE_SPANS
MANTLE_RAGS = [(along, length, 0.035 * length) for along, length in ringwraith.MANTLE_RAGS]
MANTLE_DROP = (0.06, 0.15)
CLASP = V(0, SHOULDER_Y - 0.163, SHOULDER_Z - 0.075)
CLASP_SIZE = (0.036, 0.044, 0.02)
CLASP_OUT = V(0, -1, 0.4).normalized()


def mantle(vast=1.0):
    with bone('spine'):
        mantle_parts(vast)


def mantle_parts(vast=1.0):
    levels = [level if k == 0 else level[:2] + (vast * level[2], vast * level[3]) + level[4:]
              for k, level in enumerate(MANTLE)]
    rings = [ringwraith.mantle_ring(*level) for level in levels]
    verts, faces, _ = loft(rings, closed=False)
    cy, ry = levels[-1][4], levels[-1][3]
    inside = ringwraith.around(V(0, cy, 0))
    part('mantle', verts, faces, M['team'], inside=inside)
    front, back = MANTLE_DROP

    def drop(root):
        return front + (back - front) * max(0.0, (root.y - cy) / ry)

    hem = rings[-1]
    tips = rag_tips(hem, MANTLE_RAGS, inside, MANTLE_SPANS, drop)
    ringwraith.tatters('mantle-rags', hem, tips, M['team'], inside, MANTLE_SPANS)
    brooch()


def brooch():
    w, h, rise = CLASP_SIZE
    out = CLASP_OUT
    across = V(1, 0, 0)
    up = out.cross(across).normalized()
    if up.z < 0:
        up = -up
    outer = [CLASP + h * up, CLASP + w * across, CLASP - h * up, CLASP - w * across]
    inner = [CLASP.lerp(p, 0.5) + 0.6 * rise * out for p in outer]
    verts = outer + inner + [CLASP + rise * out]
    faces = [(i, (i + 1) % 4, 4 + (i + 1) % 4, 4 + i) for i in range(4)] + [(4 + i, 4 + (i + 1) % 4, 8) for i in range(4)]
    part('clasp', verts, faces, M['trim'], inside=CLASP - 0.01 * out)


R_SHOULDER, R_ELBOW, R_WRIST = V(-0.17, 0.045, 1.13), V(-0.36, 0.06, 1.12), V(-0.40, -0.15, 1.30)
L_SHOULDER, L_ELBOW, L_WRIST = V(0.17, 0.045, 1.13), V(0.31, -0.02, 0.98), V(0.27, -0.27, 1.02)
SLEEVE = [0.062, 0.07, 0.088, 0.115]
SLEEVE_FOLD = 0.1
N_SLEEVE = 8
ELBOW_OVERLAP = 0.03
CUFFS = {'right': 0.55, 'left': 0.88}
CUFF_RAGS = [(0.5, 0.045), (0.4, 0.07), (0.6, 0.05), (0.45, 0.085)]
CUFF_AHEAD = 0.035
CUFF_FLARE = 0.02
VAMBRACES = {'right': (0.3, 0.03, 0.034)}


def sleeve(side, shoulder, elbow, wrist):
    s = side[0]
    cuff_at = CUFFS[side]
    cuff = elbow.lerp(wrist, cuff_at)
    middle = elbow.lerp(wrist, cuff_at / 2)
    points = [shoulder, elbow, middle, cuff]
    rings = ringwraith.limb_rings(points, SLEEVE, n=N_SLEEVE, phase=22.5)
    rings = [[c + (1 + SLEEVE_FOLD * (i % 2)) * (p - c) for i, p in enumerate(ring)] for ring, c in zip(rings, points)]
    upper = [rings[0], [p + ELBOW_OVERLAP / (elbow - shoulder).length * (p - q) for p, q in zip(rings[1], rings[0])]]
    lower = [[p + ELBOW_OVERLAP / (middle - elbow).length * (p - q) for p, q in zip(rings[1], rings[2])]] + rings[2:]
    with bone(f'upper_arm_{s}'):
        verts, faces, _ = loft(upper)
        part(f'sleeve-{side}', verts, faces, M['cloak'], inside=nearest_on_polyline([shoulder, elbow]))
    along = (wrist - elbow).normalized()
    axis = nearest_on_line(elbow, wrist)
    with bone(f'forearm_{s}'):
        verts, faces, _ = loft(lower)
        part(f'cuff-sleeve-{side}', verts, faces, M['cloak'], inside=nearest_on_polyline([elbow, middle, cuff]))
        edge = rings[-1] + rings[-1][:1]
        tips = []
        for k, (a, b) in enumerate(zip(edge, edge[1:])):
            along_edge, drop = CUFF_RAGS[k % len(CUFF_RAGS)]
            root = a.lerp(b, along_edge)
            low = max(0.0, (cuff.z - root.z) / SLEEVE[-1])
            tips.append(root + CUFF_AHEAD * along - V(0, 0, drop * (0.4 + 0.6 * low))
                        + CUFF_FLARE * (root - axis(root)).normalized())
        ringwraith.tatters(f'cuff-rags-{side}', edge, tips, M['cloak'], axis)
        if side in VAMBRACES:
            start, r0, r1 = VAMBRACES[side]
            ringwraith.limb(f'vambrace-{side}', [elbow.lerp(wrist, start), wrist], [r0, r1], M['gauntlet'], n=6)
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', elbow)
    joint(f'wrist_{s}', wrist)


GRIP = 0.05
MACE = V(-0.08, 0.15, 1.0).normalized()
BUTT, HEAD_FOOT, HEAD_TOP = 0.17, 0.35, 0.6
HAFT = [(0, 0.026), (1, 0.024)]
POMMEL = (0.055, 0.038, 0.025)
HAFT_BAND = (0.17, 0.205)
COLLAR = [(0.0, 0.034), (1.0, 0.044)]
COLLAR_SPAN = (-0.01, 0.035)
HEAD = [(0.035, 0.046), (0.13, 0.057), (0.25, 0.04)]
FLANGES = 6
FLANGE_FROM = 0.8
FLANGE_LENGTH = 0.11
FLANGE_THICK = 0.017
FLANGE_REACH = 0.155
FLANGE_TEETH = [(-0.045, 1.0), (0.0, 0.74), (0.05, 1.0)]
SPIKE = 0.09


def mace(wrist, elbow, weapon=None):
    with bone('hand_r'):
        grip, tip, face = (weapon or mace_parts)(leaned(wrist), leaned(elbow))
    joint('fist_r', grip)
    hold('r', grip, tip, face)


def mace_parts(wrist, elbow):
    ahead = (wrist - elbow).normalized()
    grip = wrist + GRIP * ahead
    ringwraith.gauntlet_fist('right', grip, MACE, wrist - elbow)
    butt, foot, top = grip - BUTT * MACE, grip + HEAD_FOOT * MACE, grip + HEAD_TOP * MACE
    tube('haft', butt, foot + COLLAR_SPAN[1] * MACE, HAFT, M['iron'], n=6)
    long, wide, back = POMMEL
    cone('pommel', butt, butt - long * MACE, wide, M['trim'], n=4, back=butt + back * MACE)
    low, high = (grip + t * MACE for t in HAFT_BAND)
    tube('haft-band', low, high, [(0, 0.033), (1, 0.033)], M['trim'], n=6)
    low, high = (foot + t * MACE for t in COLLAR_SPAN)
    tube('collar', low, high, COLLAR, M['trim'], n=6, phase=30)
    spike = mace_head(foot, top)
    away = V(0, -1, 0) - V(0, -1, 0).dot(MACE) * MACE
    return grip, spike, spike + 0.1 * away


def mace_head(foot, top):
    rings = segment(foot, top, [(t / (HEAD_TOP - HEAD_FOOT), r) for t, r in HEAD], 6, 0)
    verts, faces, _ = loft(rings)
    spike = top + SPIKE * MACE
    first, last = 0, (len(rings) - 1) * 6
    verts += [foot + 0.01 * MACE, spike]
    faces += [(first + i, first + (i + 1) % 6, len(verts) - 2) for i in range(6)]
    faces += [(last + i, last + (i + 1) % 6, len(verts) - 1) for i in range(6)]
    face_mats = [0] * (len(faces) - 6) + [1] * 6
    part('mace-head', verts, faces, [M['steel'], M['trim']], face_mats, inside=nearest_on_line(foot, top))

    centre = foot.lerp(top, 0.5)
    ring = rings[1]
    for i in range(FLANGES):
        mid = (ring[i] + ring[(i + 1) % 6]) / 2
        out = (mid - nearest_on_line(foot, top)(mid)).normalized()
        across = MACE.cross(out)
        base = centre + FLANGE_FROM * HEAD[1][1] * out
        edge = [base - FLANGE_LENGTH * MACE]
        edge += [centre + reach * FLANGE_REACH * out + along * MACE for along, reach in FLANGE_TEETH]
        edge += [base + FLANGE_LENGTH * MACE]
        verts = edge + [base + FLANGE_THICK * across, base - FLANGE_THICK * across]
        faces = wind(verts, [(k, k + 1, 5) for k in range(4)], outward=across)
        faces += wind(verts, [(k, k + 1, 6) for k in range(4)], outward=-across)
        part(f'flange-{i}', verts, faces, M['steel'])
    return spike


PALM = [(0.0, 0.042, 0.016), (0.045, 0.05, 0.018), (0.085, 0.046, 0.014)]
PALM_RIDGE = 0.01
FINGERS = [(-0.032, 0.9, -0.16), (-0.011, 1.0, -0.05), (0.011, 1.0, 0.05), (0.032, 0.86, 0.16)]
FINGER_JOINTS = [(0.034, 0.012), (0.02, 0.034), (0.002, 0.036)]
FINGER_RADII = [0.012, 0.0105, 0.009, 0.0]
FIRE_BASE = (0.012, 0.01)
FIRE = [(0.06, 0.056, 0, 0.0), (0.13, 0.03, 36, -0.015)]
FIRE_TIP = (0.25, -0.045)
TONGUES = [(0, 0.07, 0.028, 0.1, 0.045), (90, 0.06, 0.03, 0.085, 0.04), (180, 0.07, 0.028, 0.1, 0.045),
           (270, 0.075, 0.03, 0.09, 0.04)]


def fire_hand(wrist, elbow, flame=None):
    with bone('hand_l'):
        palm = fire_parts(leaned(wrist), leaned(elbow), flame)
    joint('fist_l', palm)


def fire_parts(wrist, elbow, flame=None):
    ahead = (wrist - elbow).normalized()
    up = (V(0, 0, 1) - V(0, 0, 1).dot(ahead) * ahead).normalized()
    across = ahead.cross(up)
    palm = wrist + GRIP * ahead
    ringwraith.gauntlet_cuff('left', wrist, ahead)
    rings = []
    for t, w, h in PALM:
        c = wrist + t * ahead
        rings.append([c + w * across, c - h * up + 0.55 * w * across, c - (h + PALM_RIDGE) * up,
                      c - h * up - 0.55 * w * across, c - w * across, c + 0.7 * h * up])
    verts, faces, _ = loft(rings)
    last = (len(rings) - 1) * 6
    faces.append(tuple(range(last, last + 6)))
    part('palm', verts, faces, M['gauntlet'], inside=lambda c: wrist + (c - wrist).dot(ahead) * ahead)
    knuckles = wrist + PALM[-1][0] * ahead
    for k, (spread, length, splay) in enumerate(FINGERS):
        point = knuckles + spread * across + 0.004 * up
        points = [point]
        way = (ahead + splay * across).normalized()
        for forward, rise in FINGER_JOINTS:
            point = point + length * (forward * way + rise * up)
            points.append(point)
        ringwraith.limb(f'finger-{k}', points, FINGER_RADII, M['gauntlet'], n=3, phase=90)
    base = wrist + 0.03 * ahead - 0.046 * across + 0.004 * up
    bend = base + 0.03 * ahead - 0.03 * across + 0.016 * up
    tip = bend + 0.012 * ahead + 0.01 * across + 0.04 * up
    ringwraith.limb('thumb', [base, bend, tip], [0.013, 0.011, 0.0], M['gauntlet'], n=3, phase=90)
    (flame or fire)(palm, ahead, up, across)
    return palm


def fire(palm, ahead, up, across):
    rise, forward = FIRE_BASE
    low = palm + rise * up + forward * ahead

    def ring(height, radius, turn, shift):
        return [low + height * up + shift * ahead + radius * (math.cos(a) * ahead + math.sin(a) * across)
                for a in (math.radians(turn) + math.tau * i / 5 for i in range(5))]

    bulb, neck = (ring(*level) for level in FIRE)
    height, lean = FIRE_TIP
    tip = low + height * up + lean * ahead
    verts = bulb + neck + [low, tip]
    faces = [(i, (i + 1) % 5, 10) for i in range(5)] + [(5 + i, 5 + (i + 1) % 5, 11) for i in range(5)]
    faces += [(i, (i + 1) % 5, 5 + i) for i in range(5)] + [(5 + i, (i + 1) % 5, 5 + (i + 1) % 5) for i in range(5)]
    part('fire', verts, faces, M['gleam'], inside=nearest_on_polyline([low, low + 0.1 * up, tip]))
    for k, (turn, height, out, length, spread) in enumerate(TONGUES):
        way = math.cos(math.radians(turn)) * ahead + math.sin(math.radians(turn)) * across
        root = low + height * up + out * way
        cone(f'tongue-{k}', root, root + length * up + spread * way, 0.02, M['gleam'], n=3, phase=turn, back=None)


REIN_MID, REIN_KNOT = V(0.12, -0.5, 0.93), V(0.05, -0.21, 0.82)


def reins(mount):
    for s, bit in zip((-1, 1), mount.bits):
        mid = mount.turned(V(s * REIN_MID.x, REIN_MID.y, REIN_MID.z))
        knot = V(s * REIN_KNOT.x, REIN_KNOT.y, REIN_KNOT.z)
        path = [bit, mid, knot]
        width = V(0, 0, 0.012)
        verts = [p + width for p in path] + [p - width for p in path]

        def end(p, bit=bit, knot=knot):
            return 'mount_head' if (p - bit).length < 0.02 else 'mount_body' if (p - knot).length < 0.02 else None

        with bone('mount_neck', follows=end):
            part(f'rein-{s}', verts, [(0, 1, 4, 3), (1, 2, 5, 4)], M['leather'], outward=V(s, 0, 0))


CLIPS = fit({
    'move': ('gallop', {}),
    'attack': ('cut', {}),
    'cast': ('leap', {}),
    'stun': ('reel', {'low': 1.0}),
    'death': ('fall', {'roll': -1.0}),
}, between=True)


def build(pauldrons=None, head=None, cowl=None, weapon=None, raised=None, vast=1.0, rigged=True):
    reset()
    make_materials()
    mount = horse(COAT, POINTS, tack='caparison', raised='left', turn=-30, rigged=rigged)
    body, caparison = bpy.data.objects['horse-body'], bpy.data.objects['horse-caparison']
    clear_caparison(caparison, body)
    thighs = legs(mount)
    covered = [body, caparison] + thighs
    fixed = set(bpy.context.scene.objects)
    elbow, wrist = raised or (R_ELBOW, R_WRIST)
    cloak()
    hood(head)
    mantle(vast)
    if cowl is not None:
        cowl()
    sleeve('right', R_SHOULDER, elbow, wrist)
    sleeve('left', L_SHOULDER, L_ELBOW, L_WRIST)
    if pauldrons is not None:
        pauldrons()
    for obj in bpy.context.scene.objects:
        if obj not in fixed:
            obj.data.transform(LEANING)
    skirts(Surface(*covered))
    for thigh in thighs:
        bpy.data.objects.remove(thigh)
    mace(wrist, elbow, weapon)
    fire_hand(L_WRIST, L_ELBOW)
    reins(mount)
    return Rig(kind='mounted', mount=mount.rig, clips=CLIPS)


def main():
    finish('witch-king', budget=MOUNTED_BUDGET, rig=build())


if __name__ == '__main__':
    main()
