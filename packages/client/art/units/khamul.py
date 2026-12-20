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
    nearest_on_line,
    nearest_on_polyline,
    part,
    path_rings,
    reset,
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
ROBE = 0x56534E
VOID = 0x050505
SHADE = 0x141418
GLEAM = 0xDCDECF
GAUNTLET = 0x9A968A
BLADE = 0xC8CDC9
FULLER = 0x80878B
SOLE = 0x241C17
COAT = 0x454346
POINTS = 0x2A282A


def make_materials():
    M.clear()
    M.update(
        team=team_material(),
        cloak=material('cloak', CLOAK, roughness=0.9),
        robe=material('robe', ROBE, roughness=0.9),
        void=material('void', VOID, roughness=1.0),
        shade=material('shade', SHADE, roughness=0.95),
        gleam=material('gleam', GLEAM, roughness=0.6, emission=GLEAM, emission_strength=1.0),
        gauntlet=material('gauntlet', GAUNTLET, roughness=0.6, metallic=0.1),
        blade=material('blade', BLADE, roughness=0.35, metallic=0.1, emission=BLADE, emission_strength=0.2),
        fuller=material('fuller', FULLER, roughness=0.45, metallic=0.1),
        leather=material('leather', LEATHER, roughness=0.85),
        boots=material('boots', BOOTS, roughness=0.9),
        sole=material('sole', SOLE, roughness=0.9),
        trim=trim_material(),
    )


LEAN = 8
PIVOT = V(0, 0.06, 0.80)
LEANING = Matrix.Translation(PIVOT) @ Matrix.Rotation(math.radians(LEAN), 4, 'X') @ Matrix.Translation(-PIVOT)


def leaned(p):
    return LEANING @ Vector(p)


CROUP_FROM = 0.1
CLOTH_CLEAR = 0.014


def clear_cloth(cloth, body):
    surface = Surface(body)
    for v in cloth.data.vertices:
        p = v.co.copy()
        if p.y < CROUP_FROM or p.z < 0.45:
            continue
        out = V(p.x, 0, p.z - 0.58)
        reach = 0.0
        for dy in (-0.08, -0.04, 0.0, 0.04, 0.08):
            centre = V(0, p.y + dy, 0.58)
            try:
                reach = max(reach, (surface.onto(centre, out) - centre).length)
            except ValueError:
                continue
        if out.length < reach + CLOTH_CLEAR:
            v.co = V(0, p.y, 0.58) + (reach + CLOTH_CLEAR) * out.normalized()


BOSS_RADIUS, BOSS_HEIGHT = 0.04, 0.013
CROUP_BOSSES = [V(s * 0.55, 0.12, 0.8) for s in (-1, 1)]


def boss(name, at, out):
    out = out.normalized()
    cone(name, at - 0.004 * out, at + BOSS_HEIGHT * out, BOSS_RADIUS, M['trim'], n=6, phase=30, back=None)


def fittings(caparison):
    with bone('mount_body'):
        strap = bpy.data.objects['horse-strap'].data.vertices
        for s, (low, high) in ((1, (0, 13)), (-1, (12, 25))):
            end = (strap[low].co + strap[high].co) / 2
            boss(f'boss-breast-{s}', end + V(s * 0.004, 0.006, 0), V(s * 0.8, -0.6, 0))
        surface = Surface(caparison)
        for k, out in enumerate(CROUP_BOSSES):
            boss(f'boss-croup-{k}', surface.onto(V(0, 0.34, 0.6), out), out)


HIP, KNEE, ANKLE = V(0.115, 0.04, 0.83), V(0.30, -0.15, 0.70), V(0.31, -0.10, 0.46)
KNEE_OVERLAP = 0.03
THIGH = [0.075, 0.062, 0.05]
BOOT = [(0.0, 0.062), (1.0, 0.05)]
FOOT_WAY = V(0.25, -1, -0.1)
HEEL_DROP = V(0, -0.05, -0.03)
FOOT_HALF = 0.08
FOOT = [
    (-0.09, 0.04, 0.026, 0.05),
    (0.03, 0.044, 0.03, 0.03),
    (0.09, 0.032, 0.018, 0.016),
]


def mirrored(p, s):
    return V(s * p.x, p.y, p.z)


def legs():
    objects = []
    for s in (-1, 1):
        side = 'l' if s > 0 else 'r'
        hip, knee, ankle = (mirrored(p, s) for p in (HIP, KNEE, ANKLE))
        rings = path_rings([hip, knee, ankle], THIGH, side=V(0, 1, 0))
        thigh = [rings[0], [p + KNEE_OVERLAP / (knee - hip).length * (p - q) for p, q in zip(rings[1], rings[0])]]
        verts, faces, _ = loft(thigh)
        with bone(f'thigh_{side}'):
            objects.append(part(f'thigh-{s}', verts, wind(verts, faces, inside=nearest_on_polyline([hip, knee])),
                                M['robe']))
        down = (ankle - knee).normalized()
        with bone(f'shin_{side}'):
            objects.append(tube(f'boot-{s}', knee - KNEE_OVERLAP * down, ankle, BOOT, M['boots'], n=8, phase=22.5))
        ahead = mirrored(FOOT_WAY, s).normalized()
        heel = ankle + HEEL_DROP
        with bone(f'foot_{side}'):
            foot(s, heel, ahead)
            stirrup(s, heel, ahead)
        joint(f'hip_{side}', hip)
        joint(f'knee_{side}', knee)
        joint(f'ankle_{side}', ankle)
        joint(f'toe_{side}', heel + FOOT_HALF * ahead)
    return objects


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
    face_mats += [0, 1]
    faces = wind(verts, faces, inside=nearest_on_polyline([heel - 0.05 * ahead, heel + 0.06 * ahead]))
    part(f'foot-{s}', verts, faces, [M['boots'], M['sole']], face_mats)


STIRRUP_TREAD, STIRRUP_EYE = 0.375, 0.53
STIRRUP_HALF = 0.064
STIRRUP_BAR = 0.017


def stirrup(s, heel, ahead):
    across = V(1, s * 0.25, 0).normalized()
    ball = heel + 0.025 * ahead
    centre = V(ball.x, ball.y, 0)
    outer = [centre + V(0, 0, STIRRUP_EYE)] + [centre + k * STIRRUP_HALF * across + V(0, 0, STIRRUP_TREAD)
                                              for k in (-1, 1)]
    outer.insert(2, centre + V(0, 0, STIRRUP_TREAD - 0.005))
    inner = [centre + V(0, 0, STIRRUP_EYE - 1.6 * STIRRUP_BAR)]
    inner += [centre + k * (STIRRUP_HALF - STIRRUP_BAR) * across + V(0, 0, STIRRUP_TREAD + STIRRUP_BAR)
              for k in (-1, 1)]
    inner.insert(2, centre + V(0, 0, STIRRUP_TREAD + STIRRUP_BAR - 0.005))
    faces = [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    part(f'stirrup-{s}', outer + inner, faces, M['trim'], outward=ahead)


N_CLOAK = 17
N_CHEST = 13
HIPS = (0.80, 0.21, 0.175, 0.07, 0.012, 30)
WAIST = (0.97, 0.168, 0.14, 0.06, 0.004, 18)
CHEST = (1.13, 0.195, 0.148, 0.045, 0.0, 12)
SHOULDERS = (1.265, 0.18, 0.122, 0.035, 0.0, 0)
WAIST_INSIDE = (0.935, 0.16, 0.133, 0.062, 0.0, 20)
LAP = (0.775,) + HIPS[1:]
SHOULDER_Z, SHOULDER_Y = SHOULDERS[0], SHOULDERS[3]
PELVIS, WAIST_JOINT = PIVOT, V(0, 0.06, 0.955)


def cloak():
    axis = around(V(0, 0.06, 0))
    with bone('hips'):
        rings = [ringwraith.cloak_ring(*level, n=N_CLOAK) for level in (HIPS, WAIST)]
        verts, faces, _ = loft(rings, closed=False)
        part('cloak', verts, faces, M['cloak'], inside=axis)
        robe = [ringwraith.robe_ring(*level) for level in (LAP, HIPS, WAIST)]
        verts, faces, _ = loft(robe, closed=False)
        part('robe-hips', verts, faces, M['robe'], inside=lambda c: V(0, 0.1, c.z))
        belt()
    with bone('spine'):
        rings = [ringwraith.cloak_ring(*level, n=N_CHEST) for level in (WAIST_INSIDE, CHEST, SHOULDERS)]
        verts, faces, _ = loft(rings, closed=False)
        part('cloak-chest', verts, faces, M['cloak'], inside=axis)
        robe = [ringwraith.robe_ring(*level) for level in (WAIST_INSIDE, CHEST)]
        verts, faces, _ = loft(robe, closed=False)
        part('robe-spine', verts, faces, M['robe'], inside=lambda c: V(0, 0.1, c.z))
    joint('pelvis', PELVIS)
    joint('waist', WAIST_JOINT)


def around(centre):
    return lambda c: V(centre.x, centre.y, c.z)


BELT = [(0.918, 1.075), (0.958, 1.075)]
N_BELT = 16
BUCKLE_Z = 0.938
TAIL = [(0.028, 0.92), (0.034, 0.84)]


def cloak_at(z):
    t = (z - HIPS[0]) / (WAIST[0] - HIPS[0])
    return [a + (b - a) * t for a, b in zip(HIPS, WAIST)]


def belt():
    rings = []
    for z, grow in BELT:
        _, rx, ry, cy, _, _ = cloak_at(z)
        rings.append([V(grow * rx * math.cos(a), cy + grow * ry * math.sin(a), z)
                      for a in (math.radians(-90 + 360 * i / N_BELT) for i in range(N_BELT))])
    verts, faces, _ = loft(rings)
    part('belt', verts, faces, M['leather'], inside=lambda c: V(0, 0.06, c.z))
    _, rx, ry, cy, _, _ = cloak_at(BUCKLE_Z)
    front = cy - BELT[0][1] * ry
    axes = [V(0, -1, 0), V(1, 0, 0), V(0, 0, 1)]
    box('buckle', V(0, front - 0.006, BUCKLE_Z), axes, (0.01, 0.03, 0.028), M['trim'], 0.7)
    (x0, z0), (x1, z1) = TAIL
    top, end = V(x0, front - 0.004, z0), V(x1, front - 0.012, z1)
    box('belt-tail', top.lerp(end, 0.5), [V(0, -1, 0), V(1, 0, 0), end - top], (0.005, 0.013, (end - top).length / 2),
        M['leather'])


SKIRT_OPENING = 50
SKIRT = [
    (0.32, 0.29, 0.2, 0.066, 0.016, 0.765, 0.805, 0.77),
    (0.40, 0.36, 0.21, 0.06, 0.026, 0.69, 0.80, 0.72),
    (0.425, 0.365, 0.25, 0.07, 0.04, 0.555, 0.78, 0.6),
]
SKIRT_SPANS = [1, 2, 1, 1, 2, 1, 2, 1, 1, 2, 1, 1]
SKIRT_RAGS = [
    (0.5, 0.02, 0.045), (0.45, 0.03, 0.1), (0.5, 0.02, 0.06), (0.55, 0.025, 0.035), (0.5, 0.03, 0.095),
    (0.45, 0.02, 0.05), (0.55, 0.03, 0.1), (0.5, 0.02, 0.04), (0.4, 0.025, 0.075), (0.5, 0.03, 0.09),
    (0.55, 0.02, 0.05), (0.5, 0.02, 0.07),
]
SKIRT_MARGIN = 0.03


def under_skirts(c):
    return V(0, 0.06, c.z - 0.3)


def skirt_ring(rx, front_ry, back_ry, cy, fold, side, back, front):
    edge = -math.sin(math.radians(-90 + SKIRT_OPENING))
    ring = []
    for i in range(N_CLOAK):
        a = math.radians(-90 + SKIRT_OPENING + (360 - 2 * SKIRT_OPENING) * i / (N_CLOAK - 1))
        s = math.sin(a)
        z = side + (back - side) * s * s if s > 0 else side + (front - side) * (-s / edge) ** 2
        ry = back_ry if s > 0 else front_ry
        k = 1 + (fold / ry if i % 2 else -ringwraith.FOLD_VALLEY * fold / ry) * (0 < i < N_CLOAK - 1)
        ring.append(V(k * rx * math.cos(a), cy + k * ry * s, z))
    return ring


def skirts(surface):
    def clear(p):
        inside = V(0, p.y, 0.56)
        try:
            hit = surface.onto(inside, p - inside, SKIRT_MARGIN)
        except ValueError:
            return p
        return hit if (hit - inside).length > (p - inside).length else p

    inside = under_skirts
    hips = [leaned(p) for p in ringwraith.cloak_ring(*HIPS, n=N_CLOAK)]
    rings = [[clear(p) for p in skirt_ring(*level)] for level in reversed(SKIRT)]
    rings.append(hips)
    with bone('hips'):
        verts, faces, _ = loft(rings, closed=False)
        part('skirts', verts, faces, M['cloak'], inside=inside)
        hem = rings[0]
        tips = []
        for k, roots in enumerate(ringwraith.rag_groups(len(hem), SKIRT_SPANS)):
            along, flare, drop = SKIRT_RAGS[k % len(SKIRT_RAGS)]
            root = hem[roots[0]].lerp(hem[roots[-1]], along)
            tips.append(clear(root - V(0, 0, drop) + flare * ringwraith.outward(root, inside)))
        rags = ringwraith.tatters('skirt-rags', hem, tips, M['cloak'], inside, SKIRT_SPANS)
    for v in rags.data.vertices:
        v.co = clear(v.co)


HOOD_SCALE = 1.1
HOOD_WIDTH = 0.9
FACE = V(0, SHOULDER_Y - 0.15 * HOOD_SCALE, SHOULDER_Z + 0.085 * HOOD_SCALE)
HOOD_TIP = math.radians(4)
BACK = V(0, math.cos(HOOD_TIP), math.sin(HOOD_TIP))
UP = V(0, -math.sin(HOOD_TIP), math.cos(HOOD_TIP))
NECK = V(0, SHOULDER_Y + 0.025, SHOULDER_Z - 0.05)
PEAK = (0.3, 0.16)


def hood_point(x, u, b):
    return FACE + HOOD_SCALE * (HOOD_WIDTH * x * V(1, 0, 0) + u * UP + b * BACK)


def hood_ring(half, b, fold=0.0):
    last = len(half) - 1
    left = [(x * (1 + (-ringwraith.HOOD_VALLEY * fold if j % 2 else fold) * (0 < j < last)), u)
            for j, (x, u) in enumerate(half)]
    right = [(-x, u) for x, u in reversed(half[1:-1])]
    return [hood_point(x, u, b) for x, u in left + right]


def hood(helm=None):
    with bone('head'):
        hood_parts()
        if helm is not None:
            helm()
    joint('neck', NECK)
    joint('crown', hood_point(0, *PEAK))


def hood_parts():
    rings = [hood_ring(half, b, fold) for (half, b), fold in zip(ringwraith.HOOD, ringwraith.HOOD_FOLDS)]
    n = len(rings[0])
    verts, faces, bands = loft(rings)
    face_mats = [0 if b < ringwraith.HOOD_RIM else 1 for b in bands]
    end, last = len(verts), (len(rings) - 1) * n
    verts.append(hood_point(0, *ringwraith.HOOD_END))
    faces += [(last + i, last + (i + 1) % n, end) for i in range(n)]
    face_mats += [1] * n
    part('hood', verts, faces, [M['team'], M['cloak']], face_mats, inside=hood_point(0, 0.0, 0.15))
    void_face(rings[0])


def in_void(x, u, lift):
    return hood_point(x, u, ringwraith.void_depth(x, u) - lift)


def void_face(lip):
    n = len(lip)
    verts = lip + [hood_point(0, 0.0, ringwraith.VOID_DEPTH)]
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
        eye = [in_void(s * x, u, lift) for x, u, lift in ringwraith.EYE]
        part(f'eye-{s}', eye, [(0, 1, 2, 3)], M['gleam'], outward=-BACK)


MANTLE = [
    (SHOULDER_Z - 0.08, SHOULDER_Z - 0.02, 0.172, 0.166, SHOULDER_Y + 0.005, 0.0, 22),
    (SHOULDER_Z - 0.13, SHOULDER_Z - 0.105, 0.256, 0.208, SHOULDER_Y + 0.012, 0.008, 30),
    (SHOULDER_Z - 0.195, SHOULDER_Z - 0.2, 0.268, 0.218, SHOULDER_Y + 0.018, 0.018, 33),
    (SHOULDER_Z - 0.262, SHOULDER_Z - 0.3, 0.277, 0.227, SHOULDER_Y + 0.025, 0.03, 36),
]
MANTLE_DROP = (0.075, 0.12)
MANTLE_FLARE = 0.03


def mantle():
    with bone('spine'):
        rings = [ringwraith.mantle_ring(*level) for level in MANTLE]
        verts, faces, _ = loft(rings, closed=False)
        inside = around(V(0, MANTLE[-1][4], 0))
        part('mantle', verts, faces, M['team'], inside=inside)
        hem = rings[-1]
        front, back = MANTLE_DROP
        tips = []
        for k, roots in enumerate(ringwraith.rag_groups(len(hem), ringwraith.MANTLE_SPANS)):
            along, length = ringwraith.MANTLE_RAGS[k % len(ringwraith.MANTLE_RAGS)]
            root = hem[roots[0]].lerp(hem[roots[-1]], along)
            behind = max(0.0, (root.y - MANTLE[-1][4]) / MANTLE[-1][3])
            drop = length * (front + (back - front) * behind)
            tips.append(root - V(0, 0, drop) + MANTLE_FLARE * length * ringwraith.outward(root, inside))
        ringwraith.tatters('mantle-rags', hem, tips, M['team'], inside, ringwraith.MANTLE_SPANS)
        brooch()


CLASP = V(0, SHOULDER_Y - 0.155, SHOULDER_Z - 0.085)
CLASP_SIZE = (0.042, 0.05, 0.022)


def brooch():
    w, h, rise = CLASP_SIZE
    out = V(0, -1, 0.3).normalized()
    outer = [CLASP + V(0, 0, h), CLASP + V(w, 0, 0), CLASP - V(0, 0, h), CLASP - V(w, 0, 0)]
    inner = [CLASP.lerp(p, 0.5) + 0.6 * rise * out for p in outer]
    verts = outer + inner + [CLASP + rise * out]
    faces = [(i, (i + 1) % 4, 4 + (i + 1) % 4, 4 + i) for i in range(4)] + [(4 + i, 4 + (i + 1) % 4, 8) for i in range(4)]
    part('clasp', verts, faces, M['trim'], inside=CLASP - 0.01 * out)


R_SHOULDER, R_ELBOW, R_WRIST = V(-0.17, 0.045, 1.115), V(-0.33, 0.03, 1.0), V(-0.37, -0.17, 1.09)
L_SHOULDER, L_ELBOW, L_WRIST = V(0.17, 0.045, 1.115), V(0.29, 0.0, 0.96), V(0.18, -0.18, 0.91)
SLEEVE = [0.06, 0.068, 0.088, 0.115]
SLEEVE_FOLD = 0.1
N_SLEEVE = 8
CUFF = 0.88
ELBOW_OVERLAP = 0.03
CUFF_AHEAD = 0.035
CUFF_FLARE = 0.02
VAMBRACE = (0.55, 0.03, 0.034)
GRIP = 0.05


def sleeve(side, shoulder, elbow, wrist):
    s = side[0]
    cuff = elbow.lerp(wrist, CUFF)
    middle = elbow.lerp(wrist, 0.45)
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
            along_edge, drop = ringwraith.CUFF_RAGS[k % len(ringwraith.CUFF_RAGS)]
            root = a.lerp(b, along_edge)
            low = max(0.0, (cuff.z - root.z) / SLEEVE[-1])
            tips.append(root + CUFF_AHEAD * along - V(0, 0, drop * (0.4 + 0.6 * low))
                        + CUFF_FLARE * (root - axis(root)).normalized())
        ringwraith.tatters(f'cuff-rags-{side}', edge, tips, M['cloak'], axis)
        start, r0, r1 = VAMBRACE
        ringwraith.limb(f'vambrace-{side}', [elbow.lerp(wrist, start), wrist], [r0, r1], M['gauntlet'], n=6)
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', elbow)
    joint(f'wrist_{s}', wrist)


REIN_GRIP = V(0, 0, 1)


def rein_fist():
    ahead = (L_WRIST - L_ELBOW).normalized()
    fist = L_WRIST + GRIP * ahead
    with bone('hand_l'):
        ringwraith.gauntlet_fist('left', fist, REIN_GRIP, L_WRIST - L_ELBOW)
    joint('fist_l', fist)


SWORD = V(-0.5, -0.15, 0.85).normalized()
BLADE_LENGTH = 0.66
GUARD = 0.075
BLADE_STATIONS = [(0.0, 0.034, 0.012, 0.011), (0.6, 0.03, 0.011, 0.01), (0.88, 0.021, 0.008, 0.008)]
QUILLON = (0.095, -0.03, 0.016)
HILT = 0.1
POMMEL = (0.045, 0.028)


def sword(made=None, arm=None):
    elbow, wrist, along = arm or (R_ELBOW, R_WRIST, SWORD)
    wrist, elbow = leaned(wrist), leaned(elbow)
    grip = wrist + GRIP * (wrist - elbow).normalized()
    with bone('hand_r'):
        ringwraith.gauntlet_fist('right', grip, along, wrist - elbow)
        point, edge = blade(grip, made)
    joint('fist_r', grip)
    hold('r', grip, point, point + 0.1 * edge)


def blade(grip, made=None):
    width = SWORD.cross(V(0, 1, 0)).normalized()
    if made is not None:
        made(grip)
        return grip + (GUARD + BLADE_LENGTH) * SWORD, width
    side = SWORD.cross(width).normalized()
    guard = grip + GUARD * SWORD
    point = ringwraith.blade('blade', guard, SWORD, width, side, BLADE_LENGTH, BLADE_STATIONS,
                             [M['blade'], M['fuller']])
    ringwraith.hilt('sword', grip, guard, SWORD, width, side, M['leather'], quillon=QUILLON, length=HILT,
                    pommel=POMMEL)
    return point, width


def reins(mount):
    hand = leaned(L_WRIST) + GRIP * (leaned(L_WRIST) - leaned(L_ELBOW)).normalized()
    for s, bit in zip((-1, 1), mount.bits):
        mid = mount.turned(V(s * 0.125, -0.52, 0.92))
        held = hand + V(-s * 0.012, 0.0, -0.01)
        path = [bit, mid, held]
        width = V(0, 0, 0.012)
        verts = [p + width for p in path] + [p - width for p in path]

        def end(p, bit=bit, held=held):
            return 'mount_head' if (p - bit).length < 0.02 else 'hand_l' if (p - held).length < 0.02 else None

        with bone('mount_neck', follows=end):
            part(f'rein-{s}', verts, [(0, 1, 4, 3), (1, 2, 5, 4)], M['leather'], outward=V(s, 0, 0))


CLIPS = fit({
    'move': ('gallop', {}),
    'attack': ('cut', {'out': 1.4}),
    'cast': ('charge', {'wide': 0.15}),
    'stun': ('reel', {'low': 1.0}),
    'death': ('fall', {}),
}, between=True)


def build(lance=None, helm=None, barding=None, arm=None, rigged=True):
    reset()
    make_materials()
    mount = horse(COAT, POINTS, tack='caparison', raised='right', turn=40, rigged=rigged)
    body, caparison = bpy.data.objects['horse-body'], bpy.data.objects['horse-caparison']
    clear_cloth(caparison, body)
    fittings(caparison)
    if barding is not None:
        barding(mount)
    covered = [body, caparison] + legs()
    fixed = set(bpy.context.scene.objects)
    cloak()
    hood(helm)
    mantle()
    elbow, wrist, _ = arm or (R_ELBOW, R_WRIST, SWORD)
    sleeve('right', R_SHOULDER, elbow, wrist)
    sleeve('left', L_SHOULDER, L_ELBOW, L_WRIST)
    rein_fist()
    for obj in bpy.context.scene.objects:
        if obj not in fixed:
            obj.data.transform(LEANING)
    skirts(Surface(*covered))
    sword(lance, arm)
    reins(mount)
    return Rig(kind='mounted', mount=mount.rig, clips=CLIPS)


def main():
    finish('khamul', budget=MOUNTED_BUDGET, rig=build())


if __name__ == '__main__':
    main()
