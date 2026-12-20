import math
import os
import sys

from mathutils import Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from clips import fit, robed
from kit import (
    BOOTS,
    V,
    bent_tube,
    bone,
    box,
    cone,
    finish,
    frame,
    loft,
    material,
    mirror,
    nearest_on_line,
    nearest_on_polyline,
    part,
    reset,
    team_material,
    trim_material,
)
from rig import Rig, hold, joint

CLOAK = 0x2C2A2B
ROBE = 0x56534E
VOID = 0x050505
SHADE = 0x141418
GLEAM = 0xDCDECF
GAUNTLET = 0x9A968A
BLADE = 0xC8CDC9

M = {}


def make_materials():
    M.update(
        team=team_material(),
        cloak=material('cloak', CLOAK, roughness=0.9),
        robe=material('robe', ROBE, roughness=0.9),
        void=material('void', VOID, roughness=1.0),
        shade=material('shade', SHADE, roughness=0.95),
        eyes=material('eyes', GLEAM, roughness=0.6, emission=GLEAM, emission_strength=1.0),
        gauntlet=material('gauntlet', GAUNTLET, roughness=0.6, metallic=0.1),
        blade=material('blade', BLADE, roughness=0.35, metallic=0.1, emission=BLADE, emission_strength=0.2),
        leather=material('leather', BOOTS, roughness=0.85),
        trim=trim_material(),
    )


def limb_rings(points, radii, n=6, phase=0.0, squash=1.0):
    points = [Vector(p) for p in points]
    dirs = [(b - a).normalized() for a, b in zip(points, points[1:])]
    axes = [dirs[0]] + [(a + b).normalized() for a, b in zip(dirs, dirs[1:])] + [dirs[-1]]
    u, _ = frame(axes[0])
    rings = []
    for p, r, a in zip(points, radii, axes):
        u = (u - u.dot(a) * a).normalized()
        v = a.cross(u)
        rings.append([p + r * math.cos(t) * u + r * squash * math.sin(t) * v
                      for t in (math.radians(phase) + math.tau * i / n for i in range(n))])
    return rings


def limb(name, points, radii, mats, band_mats=None, n=6, phase=0.0, squash=1.0):
    points = [Vector(p) for p in points]
    rings = limb_rings(points, radii, n, phase, squash)
    pointed = radii[-1] == 0
    verts, faces, bands = loft(rings[:-1] if pointed else rings)
    if pointed:
        tip, last = len(verts), (len(rings) - 2) * n
        verts.append(points[-1])
        faces += [(last + i, last + (i + 1) % n, tip) for i in range(n)]
        bands += [len(rings) - 2] * n
    face_mats = [band_mats[b] for b in bands] if band_mats else None
    return part(name, verts, faces, mats, face_mats, inside=nearest_on_polyline(points))


def around(centre):
    return lambda c: V(centre.x, centre.y, c.z)


DOWN = V(0, 0, -1)


def outward(p, inside, down=DOWN):
    out = p - inside(p)
    return (out - out.dot(down) * down).normalized()


RAG_KNEE = 0.48
RAG_WAIST = 0.16
RAG_CURL = 0.4


def rag_groups(count, span):
    widths = span if isinstance(span, (list, tuple)) else [span]
    groups, first = [], 0
    while first < count - 1:
        last = min(first + widths[len(groups) % len(widths)], count - 1)
        groups.append(list(range(first, last + 1)))
        first = last
    return groups


def tatters(name, edge, tips, mat, inside, span=1):
    verts, faces = list(edge), []
    for roots, tip in zip(rag_groups(len(edge), span), tips):
        middle = sum((edge[i] for i in roots), Vector()) / len(roots)
        out = outward(middle, inside)
        curl = RAG_CURL * (tip - middle).dot(out) * out
        first = len(verts)
        verts += [edge[i].lerp(tip, RAG_KNEE) - RAG_WAIST * (edge[i] - middle) - curl for i in roots] + [tip]
        knees = list(range(first, first + len(roots)))
        faces += [(i, j, kj, ki) for i, j, ki, kj in zip(roots, roots[1:], knees, knees[1:])]
        faces += [(ki, kj, first + len(roots)) for ki, kj in zip(knees, knees[1:])]
    return part(name, verts, faces, mat, inside=inside)


def hanging(edge, rags, inside, span=1):
    tips = []
    for k, roots in enumerate(rag_groups(len(edge), span)):
        along, flare, z = rags[k % len(rags)]
        root = edge[roots[0]].lerp(edge[roots[-1]], along)
        tips.append(V(root.x, root.y, z) + flare * outward(root, inside))
    return tips


N_CLOAK = 17
N_CHEST = 13
HEM = (0.13, 0.35, 0.318, 0.045, 0.068, 24)
SHIN = (0.27, 0.308, 0.28, 0.037, 0.05, 19)
KNEES = (0.42, 0.272, 0.246, 0.03, 0.036, 14)
THIGHS = (0.58, 0.226, 0.2, 0.017, 0.024, 9)
HIPS = (0.74, 0.182, 0.158, 0.005, 0.012, 5)
WAIST = (0.88, 0.165, 0.142, -0.012, 0.0, 0.0)
CHEST = (1.03, 0.188, 0.145, -0.04, 0.0, 0.0)
SHOULDERS = (1.15, 0.175, 0.12, -0.065, 0.0, 0.0)
CLOAK_RINGS = [HEM, SHIN, KNEES, THIGHS, HIPS, WAIST, CHEST, SHOULDERS]
KNEES_INSIDE = (0.32, 0.26, 0.234, 0.03, 0.02, 14)
WAIST_INSIDE = (0.8, 0.155, 0.133, -0.008, 0.0, 0.0)
FOLD_VALLEY = 0.35
HEM_SPANS = [1, 2, 1, 1, 2, 1, 2, 1, 1, 2, 1, 1]
HEM_RISE = [0.0, 0.06, 0.008, 0.075, 0.03, 0.07, 0.0, 0.085, 0.04, 0.005, 0.08, 0.035, 0.065, 0.0, 0.08, 0.04, 0.0]
CLOAK_RAGS = [
    (0.5, 0.02, 0.06), (0.45, 0.04, 0.0), (0.5, 0.02, 0.1), (0.55, 0.03, 0.045), (0.5, 0.05, 0.0),
    (0.45, 0.02, 0.09), (0.55, 0.05, 0.0), (0.5, 0.03, 0.05), (0.4, 0.02, 0.1), (0.5, 0.05, 0.005),
    (0.55, 0.03, 0.05), (0.5, 0.02, 0.08),
]
ROBE_HEM = 0.1
ROBE_SPREAD = 6
ROBE_PLEATS = [0.93, 0.95, 0.928, 0.952, 0.928, 0.95, 0.93]
ROBE_RAGS = [(0.5, 0.012, 0.06), (0.4, 0.016, 0.075), (0.6, 0.016, 0.068), (0.5, 0.012, 0.078), (0.45, 0.014, 0.064),
             (0.55, 0.012, 0.074)]
ROBE_TOP, ROBE_FOOT = V(0, 0.03, 0.42), V(0, 0.045, 0.06)


def cloak_ring(z, rx, ry, cy, fold, opening, n=N_CLOAK, rises=None):
    ring = []
    for i in range(n):
        a = math.radians(-90 + opening + (360 - 2 * opening) * i / (n - 1))
        k = 1 + (fold / ry if i % 2 else -FOLD_VALLEY * fold / ry)
        ring.append(V(k * rx * math.cos(a), cy + k * ry * math.sin(a), z + (rises[i] if rises else 0.0)))
    return ring


def robe_ring(z, rx, ry, cy, _fold, opening, spread=ROBE_SPREAD):
    n = len(ROBE_PLEATS)
    angles = [math.radians(-90 + (opening + spread) * (2 * i / (n - 1) - 1)) for i in range(n)]
    return [V(k * rx * math.cos(a), cy + k * ry * math.sin(a), z) for a, k in zip(angles, ROBE_PLEATS)]


def cloak():
    hem = cloak_ring(*HEM, rises=HEM_RISE)
    shin, knees = cloak_ring(*SHIN), cloak_ring(*KNEES)
    centred = around(V(0, 0, 0))
    behind = around(V(0, 0.1, 0))

    with bone('robe'):
        verts, faces, _ = loft([hem, shin, knees], closed=False)
        part('cloak-hem', verts, faces, M['cloak'], inside=centred)
        tatters('cloak-rags', hem, hanging(hem, CLOAK_RAGS, centred, HEM_SPANS), M['cloak'], centred, HEM_SPANS)
        robe = [robe_ring(ROBE_HEM, *HEM[1:]), robe_ring(*SHIN), robe_ring(*KNEES)]
        verts, faces, _ = loft(robe, closed=False)
        part('robe-hem', verts, faces, M['robe'], inside=behind)
        tatters('robe-rags', robe[0], hanging(robe[0], ROBE_RAGS, behind), M['robe'], behind)
    joint('robe_top', ROBE_TOP)
    joint('robe_foot', ROBE_FOOT)

    with bone('hips'):
        rings = [cloak_ring(*KNEES_INSIDE), knees] + [cloak_ring(*level) for level in (THIGHS, HIPS, WAIST)]
        verts, faces, _ = loft(rings, closed=False)
        part('cloak-skirt', verts, faces, M['cloak'], inside=centred)
        robe = [robe_ring(*level) for level in (KNEES_INSIDE, KNEES, THIGHS, HIPS, WAIST)]
        verts, faces, _ = loft(robe, closed=False)
        part('robe', verts, faces, M['robe'], inside=behind)
    joint('pelvis', V(0, 0.005, 0.74))
    joint('waist', V(0, 0.0, 0.85))


def cloak_chest():
    rings = [cloak_ring(*level, n=N_CHEST) for level in (WAIST_INSIDE, WAIST, CHEST, SHOULDERS)]
    verts, faces, _ = loft(rings, closed=False)
    part('cloak-chest', verts, faces, M['cloak'], inside=around(V(0, 0, 0)))


HIP, KNEE, ANKLE, TOE = V(0.09, 0.0, 0.72), V(0.1, -0.04, 0.4), V(0.11, -0.02, 0.075), V(0.115, -0.16, 0.02)
BOOT = [
    (0.0, [(0.0, -0.162), (0.036, -0.08), (0.034, 0.012), (0.0, 0.034)]),
    (0.035, [(0.0, -0.142), (0.038, -0.074), (0.036, 0.014), (0.0, 0.038)]),
    (0.085, [(0.0, -0.042), (0.034, -0.022), (0.032, 0.022), (0.0, 0.036)]),
]
SHIN_LENGTH = 0.75


def boot_ring(at, z, half):
    left = [at + V(x, y, z) for x, y in half]
    right = [at + V(-x, y, z) for x, y in reversed(half[1:-1])]
    return left + right


def legs():
    for s in (-1, 1):
        side = 'l' if s > 0 else 'r'
        hip, knee, ankle, toe = (V(s * p.x, p.y, p.z) for p in (HIP, KNEE, ANKLE, TOE))
        at = V(ankle.x, ankle.y, 0)
        with bone(f'foot_{side}'):
            rings = [boot_ring(at, z, half) for z, half in BOOT]
            verts, faces, _ = loft(rings)
            faces.append(tuple(range(len(rings[0]))))
            part(f'boot-{side}', verts, faces, M['leather'], inside=at + V(0, -0.04, 0.04))
        with bone(f'shin_{side}'):
            limb(f'shin-{side}', [ankle + V(0, 0, -0.01), ankle.lerp(knee, SHIN_LENGTH)], [0.034, 0.032], M['leather'],
                 n=4, phase=45)
        joint(f'hip_{side}', hip)
        joint(f'knee_{side}', knee)
        joint(f'ankle_{side}', ankle)
        joint(f'toe_{side}', toe)


FACE = V(0, -0.215, 1.235)
HOOD_TIP = math.radians(6)
BACK = V(0, math.cos(HOOD_TIP), math.sin(HOOD_TIP))
UP = V(0, -math.sin(HOOD_TIP), math.cos(HOOD_TIP))
NECK = V(0, -0.04, 1.1)
PEAK = (0.3, 0.16)

HOOD = [
    ([(0, 0.13), (0.034, 0.102), (0.066, 0.068), (0.086, 0.024), (0.088, -0.028), (0.074, -0.072), (0.042, -0.1),
      (0, -0.108)], 0.012),
    ([(0, 0.158), (0.045, 0.126), (0.083, 0.086), (0.106, 0.028), (0.108, -0.034), (0.092, -0.088), (0.053, -0.12),
      (0, -0.13)], -0.004),
    ([(0, 0.19), (0.066, 0.168), (0.118, 0.112), (0.146, 0.03), (0.15, -0.05), (0.132, -0.118), (0.082, -0.158),
      (0, -0.168)], 0.036),
    ([(0, 0.238), (0.082, 0.2), (0.148, 0.13), (0.176, 0.03), (0.178, -0.07), (0.156, -0.148), (0.098, -0.196),
      (0, -0.208)], 0.09),
    ([(0, PEAK[0]), (0.07, 0.206), (0.154, 0.12), (0.186, 0.0), (0.184, -0.1), (0.158, -0.178), (0.098, -0.218),
      (0, -0.226)], PEAK[1]),
    ([(0, 0.218), (0.07, 0.184), (0.138, 0.102), (0.168, -0.01), (0.166, -0.11), (0.14, -0.178), (0.088, -0.212),
      (0, -0.22)], 0.235),
    ([(0, 0.13), (0.058, 0.104), (0.108, 0.044), (0.13, -0.038), (0.126, -0.118), (0.102, -0.168), (0.062, -0.194),
      (0, -0.2)], 0.3),
]
HOOD_RIM = 2
HOOD_FOLDS = [0.0, 0.0, 0.03, 0.06, 0.08, 0.09, 0.09]
HOOD_VALLEY = 0.8
HOOD_END = (-0.05, 0.345)
VOID_DEPTH = 0.085
VOID_SIZE = (0.088, 0.112)

BROW = [[(0.0, 0.06, 0.012), (0.034, 0.064, 0.005), (0.07, 0.052, 0.003)],
        [(0.0, 0.046, 0.029), (0.032, 0.05, 0.019), (0.066, 0.042, 0.008)]]
CHEEK = [(0.03, 0.0, 0.028), (0.072, 0.012, 0.022), (0.05, -0.04, 0.016)]
JAW = [(0.0, -0.064, 0.012), (0.04, -0.05, 0.008), (0.0, -0.088, 0.006)]
EYE = [(0.012, 0.022, 0.034), (0.034, 0.033, 0.014), (0.06, 0.037, 0.009), (0.038, 0.015, 0.026)]


def hood_point(x, u, b):
    return FACE + x * V(1, 0, 0) + u * UP + b * BACK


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


def void_face(lip):
    n = len(lip)
    verts = lip + [hood_point(0, 0.0, VOID_DEPTH)]
    part('void', verts, [(i, (i + 1) % n, n) for i in range(n)], M['void'], outward=-BACK)

    rows = []
    for row in BROW:
        left = [in_void(x, u, lift) for x, u, lift in row]
        rows.append([mirror(p) for p in reversed(left[1:])] + left)
    verts, faces, _ = loft(rows, closed=False)
    part('brow', verts, faces, M['shade'], outward=-BACK + 0.5 * UP)
    for s in (-1, 1):
        cheek = [in_void(s * x, u, lift) for x, u, lift in CHEEK]
        part(f'cheek-{s}', cheek, [(0, 1, 2)], M['shade'], outward=-BACK + 0.4 * UP)
        jaw = [in_void(s * x, u, lift) for x, u, lift in JAW]
        part(f'jaw-{s}', jaw, [(0, 1, 2)], M['shade'], outward=-BACK)
        eye = [in_void(s * x, u, lift) for x, u, lift in EYE]
        part(f'eye-{s}', eye, [(0, 1, 2, 3)], M['eyes'], outward=-BACK)


N_MANTLE = 19
MANTLE = [
    (1.07, 1.13, 0.165, 0.158, -0.06, 0.0, 22),
    (1.02, 1.045, 0.245, 0.2, -0.05, 0.008, 30),
    (0.955, 0.93, 0.258, 0.21, -0.045, 0.02, 33),
    (0.885, 0.805, 0.264, 0.216, -0.04, 0.034, 36),
]
MANTLE_SPANS = [2, 1, 2, 2, 1, 2, 2, 1, 2, 2, 1]
MANTLE_RAGS = [(0.5, 0.7), (0.5, 1.0), (0.45, 0.6), (0.55, 1.15), (0.5, 0.65), (0.5, 1.2), (0.45, 0.7),
               (0.5, 1.1), (0.55, 0.6), (0.5, 1.0), (0.5, 0.75)]
MANTLE_DROP = (0.07, 0.19)
MANTLE_FLARE = 0.035


def mantle_ring(front, back, rx, ry, cy, fold, opening):
    ring = []
    for i in range(N_MANTLE):
        a = math.radians(-90 + opening + (360 - 2 * opening) * i / (N_MANTLE - 1))
        z = front + (back - front) * (1 + math.sin(a)) / 2
        k = 1 + (fold / ry if i % 2 else -FOLD_VALLEY * fold / ry)
        ring.append(V(k * rx * math.cos(a), cy + k * ry * math.sin(a), z))
    return ring


def mantle():
    with bone('spine'):
        rings = [mantle_ring(*level) for level in MANTLE]
        verts, faces, _ = loft(rings, closed=False)
        inside = around(V(0, MANTLE[-1][4], 0))
        part('mantle', verts, faces, M['team'], inside=inside)
        hem = rings[-1]
        front, back = MANTLE_DROP
        tips = []
        for k, roots in enumerate(rag_groups(len(hem), MANTLE_SPANS)):
            along, length = MANTLE_RAGS[k % len(MANTLE_RAGS)]
            root = hem[roots[0]].lerp(hem[roots[-1]], along)
            behind = max(0.0, (root.y - MANTLE[-1][4]) / MANTLE[-1][3])
            drop = length * (front + (back - front) * behind)
            tips.append(root - V(0, 0, drop) + MANTLE_FLARE * length * outward(root, inside))
        tatters('mantle-rags', hem, tips, M['team'], inside, MANTLE_SPANS)


R_SHOULDER, R_ELBOW, R_WRIST = V(-0.17, -0.055, 0.99), V(-0.29, -0.05, 0.85), V(-0.325, -0.29, 0.71)
L_SHOULDER, L_ELBOW, L_WRIST = V(0.17, -0.055, 0.99), V(0.3, -0.1, 0.88), V(0.27, -0.37, 0.91)
SLEEVE = [0.06, 0.068, 0.09, 0.118]
SLEEVE_FOLD = 0.1
N_SLEEVE = 8
CUFF = 0.88
ELBOW_OVERLAP = 0.03
FIST = 0.09
CUFF_RAGS = [(0.5, 0.045), (0.4, 0.07), (0.6, 0.05), (0.45, 0.085)]
CUFF_AHEAD = 0.035
CUFF_FLARE = 0.02
VAMBRACE = (0.55, 0.03, 0.034)


def sleeve(side, shoulder, elbow, wrist):
    s = side[0]
    cuff = elbow.lerp(wrist, CUFF)
    middle = elbow.lerp(wrist, 0.45)
    points = [shoulder, elbow, middle, cuff]
    rings = limb_rings(points, SLEEVE, n=N_SLEEVE, phase=22.5)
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
        tatters(f'cuff-rags-{side}', edge, tips, M['cloak'], axis)
        start, r0, r1 = VAMBRACE
        limb(f'vambrace-{side}', [elbow.lerp(wrist, start), wrist], [r0, r1], M['gauntlet'], n=6)
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', elbow)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', wrist + FIST * along)


GAUNTLET_CUFF = [(-0.04, 0.05), (0.012, 0.037)]


def gauntlet_cuff(side, wrist, ahead):
    (back, r_back), (front, r_front) = GAUNTLET_CUFF
    limb(f'gauntlet-cuff-{side}', [wrist + back * ahead, wrist + front * ahead], [r_back, r_front], M['gauntlet'],
         n=8, phase=22.5)


GRIP = 0.05
FIST_CORE = [(-0.048, -0.044), (-0.024, -0.056), (-0.018, -0.049), (0.008, -0.06), (0.014, -0.052),
             (0.042, -0.036), (0.032, 0.03), (-0.024, 0.048), (-0.05, 0.014)]
FIST_HEIGHT = 0.05
FINGERS = [-0.036, -0.012, 0.012, 0.036]
FINGER_PATH = [(0.034, -0.036), (0.056, 0.002), (0.03, 0.044)]
FINGER_RADII = [0.0135, 0.013, 0.011]
THUMB = [(-0.03, 0.05, 0.03), (0.012, 0.06, 0.044), (0.04, 0.058, 0.05)]


def gauntlet_fist(side, fist, grip, forearm):
    along = Vector(grip).normalized()
    ahead = (forearm - forearm.dot(along) * along).normalized()
    palm = ahead.cross(along)
    if palm.x * fist.x > 0:
        palm = -palm

    def at(a, p, h=0.0):
        return fist + h * along + a * ahead + p * palm

    rings = [[at(a, p, h) for a, p in FIST_CORE] for h in (-FIST_HEIGHT, FIST_HEIGHT)]
    n = len(FIST_CORE)
    verts, faces, _ = loft(rings)
    faces += [tuple(range(n)), tuple(range(n, 2 * n))]
    part(f'fist-{side}', verts, faces, M['gauntlet'], inside=fist)
    for k, h in enumerate(FINGERS):
        limb(f'finger-{side}-{k}', [at(a, p, h) for a, p in FINGER_PATH], FINGER_RADII, M['gauntlet'], n=3,
             phase=90)
    points = [at(a, p, h) for a, p, h in THUMB]
    tip = points[-1] + 0.02 * (points[-1] - points[-2]).normalized()
    limb(f'thumb-{side}', points[:-1] + [tip], [0.016, 0.014, 0.0], M['gauntlet'], n=4, phase=45)
    wrist = Vector(forearm).normalized()
    gauntlet_cuff(side, fist - GRIP * wrist, wrist)


CLAW_HAND = [(0.0, 0.046, 0.016), (0.05, 0.05, 0.018), (0.088, 0.044, 0.014)]
CLAW_RIDGE = 0.012
CLAWS = [(-0.034, 0.92, -0.18), (-0.011, 1.0, -0.06), (0.012, 1.0, 0.06), (0.033, 0.86, 0.18)]
CLAW_JOINTS = [(0.04, 0.004), (0.034, 0.022), (0.024, 0.04)]
CLAW_RADII = [0.0125, 0.011, 0.009, 0.0]


def claw():
    ahead = (L_WRIST - L_ELBOW).normalized()
    down = (V(0, 0, -1) - V(0, 0, -1).dot(ahead) * ahead).normalized()
    across = ahead.cross(down)
    gauntlet_cuff('left', L_WRIST, ahead)
    rings = []
    for t, w, h in CLAW_HAND:
        c = L_WRIST + t * ahead
        rings.append([c + w * across, c - h * down + 0.55 * w * across, c - (h + CLAW_RIDGE) * down,
                      c - h * down - 0.55 * w * across, c - w * across, c + 0.7 * h * down])
    verts, faces, _ = loft(rings)
    last = (len(rings) - 1) * 6
    faces.append(tuple(range(last, last + 6)))
    part('claw-hand', verts, faces, M['gauntlet'], inside=lambda c: L_WRIST + (c - L_WRIST).dot(ahead) * ahead)
    knuckles = L_WRIST + CLAW_HAND[-1][0] * ahead
    for k, (spread, length, splay) in enumerate(CLAWS):
        point = knuckles + spread * across
        points = [point]
        way = (ahead + splay * across).normalized()
        for forward, drop in CLAW_JOINTS:
            point = point + length * (forward * way + drop * down)
            points.append(point)
        limb(f'claw-{k}', points, CLAW_RADII, M['gauntlet'], n=4, phase=45)
    base = L_WRIST + 0.03 * ahead - 0.044 * across + 0.006 * down
    bend = base + 0.044 * ahead - 0.032 * across + 0.016 * down
    tip = bend + 0.026 * ahead + 0.036 * down + 0.01 * across
    limb('claw-thumb', [base, bend, tip], [0.0135, 0.011, 0.0], M['gauntlet'], n=4, phase=45)


KNIFE = V(-0.12, -1, 0.36).normalized()
BLADE_LENGTH = 0.42
BLADE_STATIONS = [(0.0, 0.024, 0.009, 0.008), (0.3, 0.035, 0.012, 0.009), (0.62, 0.026, 0.009, 0.007),
                  (0.8, 0.014, 0.006, 0.005)]
BLADE_ROLL = 40
GUARD = 0.07
QUILLON = (0.07, 0.034, 0.013)
HILT = 0.075
POMMEL = (0.044, 0.026)


def blade_frame(direction, roll):
    level = V(direction.y, -direction.x, 0).normalized()
    upright = level.cross(direction).normalized()
    if upright.z < 0:
        upright = -upright
    width = math.cos(math.radians(roll)) * upright + math.sin(math.radians(roll)) * level
    return width, direction.cross(width).normalized()


def blade(name, guard, direction, width, side, length, stations, mats):
    def section(t, w, f, d):
        c = guard + t * length * direction
        return [c + w * width, c + f * width + d * side, c - f * width + d * side, c - w * width,
                c - f * width - d * side, c + f * width - d * side]

    rings = [section(*s) for s in stations]
    verts, faces, _ = loft(rings)
    face_mats = [1 if k % 6 in (1, 4) else 0 for k in range(len(faces))] if isinstance(mats, list) else None
    point = guard + length * direction
    verts.append(point)
    last = (len(rings) - 1) * 6
    faces += [(last + i, last + (i + 1) % 6, len(verts) - 1) for i in range(6)]
    if face_mats is not None:
        face_mats += [0] * 6
    part(name, verts, faces, mats, face_mats, inside=lambda c: guard + (c - guard).dot(direction) * direction)
    return point


def hilt(name, grip, guard, direction, width, side, mat, quillon=QUILLON, length=HILT, pommel=POMMEL):
    reach, sweep, r = quillon
    for s in (-1, 1):
        base = guard - 0.004 * direction
        cone(f'{name}-quillon-{s}', base, base + s * reach * width + sweep * direction, r, M['trim'], n=4, phase=45,
             back=base - 0.01 * direction)
    box(f'{name}-guard', guard - 0.006 * direction, [direction, width, side], (0.008, 0.018, 0.016), M['trim'])
    end = grip - length * direction
    limb(f'{name}-grip', [end, guard - 0.012 * direction], [0.016, 0.018], mat, n=4, phase=45)
    long, radius = pommel
    cone(f'{name}-pommel', end + 0.008 * direction, end - long * direction, radius, M['trim'], n=4, phase=45,
         back=end + 0.02 * direction)


def knife(direction=KNIFE, length=BLADE_LENGTH, stations=BLADE_STATIONS, mat=None, roll=BLADE_ROLL):
    ahead = (R_WRIST - R_ELBOW).normalized()
    grip = R_WRIST + GRIP * ahead
    gauntlet_fist('right', grip, direction, R_WRIST - R_ELBOW)
    width, side = blade_frame(direction, roll)
    guard = grip + GUARD * direction
    point = blade('blade', guard, direction, width, side, length, stations, mat or M['blade'])
    hilt('knife', grip, guard, direction, width, side, M['leather'])
    return grip, point, width


def hands(made=None, blade_maker=None):
    with bone('hand_l'):
        (made or claw)()
    with bone('hand_r'):
        grip, point, edge = (blade_maker or knife)()
    hold('r', grip, point, point + 0.1 * edge)


CLASP = V(0, -0.214, 1.056)
CLASP_SIZE = (0.044, 0.05, 0.022)
BELT = [(0.858, 1.05), (0.904, 1.05)]
N_BELT = 16
BUCKLE = V(0, -0.16, 0.881)
TAIL = [(0.03, 0.86), (0.036, 0.77)]
BOSS = 0.58
SHEATH = [V(0.1, -0.15, 0.89), V(0.106, -0.159, 0.846), V(0.134, -0.198, 0.628), V(0.14, -0.206, 0.592)]
SHEATH_TIP = V(0.145, -0.212, 0.556)
SHEATH_WIDTH = [(0.028, 0.012), (0.027, 0.012), (0.019, 0.009), (0.015, 0.008)]
SHEATH_SIDE = V(0.82, 0.57, 0)


def cloak_at(z):
    for low, high in zip(CLOAK_RINGS, CLOAK_RINGS[1:]):
        if low[0] <= z <= high[0]:
            t = (z - low[0]) / (high[0] - low[0])
            return [a + (b - a) * t for a, b in zip(low, high)]
    raise ValueError(z)


def brooch():
    w, h, rise = CLASP_SIZE
    out = V(0, -1, 0.2).normalized()
    outer = [CLASP + V(0, 0, h), CLASP + V(w, 0, 0), CLASP - V(0, 0, h), CLASP - V(w, 0, 0)]
    inner = [CLASP.lerp(p, 0.5) + 0.6 * rise * out for p in outer]
    verts = outer + inner + [CLASP + rise * out]
    faces = [(i, (i + 1) % 4, 4 + (i + 1) % 4, 4 + i) for i in range(4)] + [(4 + i, 4 + (i + 1) % 4, 8) for i in range(4)]
    part('clasp', verts, faces, M['trim'], inside=CLASP - 0.01 * out)


def belt():
    rings = []
    for z, grow in BELT:
        _, rx, ry, cy, _, _ = cloak_at(z)
        rings.append([V(grow * rx * math.cos(a), cy + grow * ry * math.sin(a), z)
                      for a in (math.radians(-90 + 360 * i / N_BELT) for i in range(N_BELT))])
    verts, faces, _ = loft(rings)
    part('belt', verts, faces, M['leather'], inside=lambda c: V(0, -0.012, c.z))
    axes = [V(0, -1, 0), V(1, 0, 0), V(0, 0, 1)]
    box('buckle', BUCKLE, axes, (0.012, 0.034, 0.03), M['trim'], 0.7)
    (x0, z0), (x1, z1) = TAIL
    top, end = V(x0, BUCKLE.y + 0.004, z0), V(x1, BUCKLE.y - 0.004, z1)
    box('belt-tail', top.lerp(end, 0.5), [V(0, -1, 0), V(1, 0, 0), end - top], (0.005, 0.014, (end - top).length / 2),
        M['leather'])


def sheath():
    bent_tube('sheath', SHEATH, SHEATH_WIDTH, [M['leather'], M['trim']], band_mats=[1, 0, 1], side=SHEATH_SIDE,
              end=SHEATH_TIP)


def fittings():
    with bone('spine'):
        brooch()
    with bone('hips'):
        belt()
        sheath()
    collar, shoulder = MANTLE[0], MANTLE[1]
    for s in (-1, 1):
        a = 0 if s > 0 else math.pi
        inner = V(collar[2] * math.cos(a), collar[4], (collar[0] + collar[1]) / 2)
        outer = V(shoulder[2] * math.cos(a), shoulder[4], (shoulder[0] + shoulder[1]) / 2)
        at = inner.lerp(outer, BOSS)
        slope = outer - inner
        normal = V(-slope.z * math.cos(a), 0, abs(slope.x)).normalized()
        with bone('spine'):
            cone(f'boss-{s}', at - 0.004 * normal, at + 0.036 * normal, 0.04, M['trim'], n=6, back=None)


CLIPS = robed(fit({
    'move': ('run', {'heavy': 0.3, 'stride': 0.6, 'lift': 0.18, 'lean': 16.0, 'off': 'high'}),
    'attack': ('thrust', {'out': 20.0, 'wide': 0.3}),
    'cast': ('grasp', {}),
    'stun': ('dazed', {}),
    'death': ('knees', {'dropped': True}),
}))


def build(sword=None, blade=None, head=None, chest=None):
    reset()
    make_materials()
    legs()
    cloak()
    with bone('spine'):
        (chest or cloak_chest)()
    hood(head)
    mantle()
    sleeve('right', R_SHOULDER, R_ELBOW, R_WRIST)
    sleeve('left', L_SHOULDER, L_ELBOW, L_WRIST)
    hands(sword, blade)
    fittings()
    return Rig(bones={'robe': ('root', 'robe_top', 'robe_foot')}, clips=CLIPS)


def main():
    finish('ringwraith', rig=build())


if __name__ == '__main__':
    main()
