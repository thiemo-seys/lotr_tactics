import math
import os
import sys
from itertools import pairwise

from mathutils import Matrix, Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from clips import fit, robed
from kit import (
    EYES,
    V,
    bone,
    box,
    cone,
    finish,
    loft,
    material,
    mirror,
    nearest_on_polyline,
    part,
    path_rings,
    reset,
    team_material,
    trim_material,
    tube,
)
from rig import Rig, hold, joint

ROBE = 0x2A2827
LINING = 0x1A1817
ARMOUR = 0x45474B
IRON = 0x34363A
SKIN = 0x9C958C
LIPS = 0x7B6E6A
TEETH = 0xD2C8AC
MITHRIL = 0xE3E8EE
SHOES = 0x262423
SOLE = 0x3B332D

M = {}


def make_materials():
    M.update(
        team=team_material(),
        robe=material('robe', ROBE, roughness=0.9),
        lining=material('lining', LINING, roughness=0.95),
        armour=material('armour', ARMOUR, roughness=0.5, metallic=0.12),
        iron=material('iron', IRON, roughness=0.5, metallic=0.12),
        skin=material('skin', SKIN, roughness=0.85),
        lips=material('lips', LIPS, roughness=0.75),
        mouth=material('mouth', EYES, roughness=0.6),
        teeth=material('teeth', TEETH, roughness=0.6),
        mithril=material('mithril', MITHRIL, roughness=0.35, metallic=0.12),
        shoes=material('shoes', SHOES, roughness=0.9),
        sole=material('sole', SOLE, roughness=0.95),
        trim=trim_material(),
    )


def interpolate(table, x):
    for (x0, y0), (x1, y1) in pairwise(table):
        if x0 <= x <= x1:
            return y0 + (y1 - y0) * (x - x0) / (x1 - x0)
    raise ValueError(f'{x} is outside the table')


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


def toward_axis(line):
    return lambda c: 2 * c - line(c)


SHOE = [
    (0.0, [(0.045, -0.012), (0.037, 0.057), (0.011, -0.152)]),
    (0.016, [(0.05, -0.012), (0.042, 0.062), (0.013, -0.158)]),
    (0.068, [(0.042, 0.0), (0.036, 0.052), (0.012, -0.088)]),
]
FEET = [(V(-0.085, -0.115, 0), -8), (V(0.09, -0.13, 0), 10)]
HIP_Z, KNEE_Z, ANKLE_Z = 0.72, 0.4, 0.07


def outline(side, heel, toe):
    return [side, heel, (-heel[0], heel[1]), (-side[0], side[1]), (-toe[0], toe[1]), toe]


def shoes():
    for k, (at, yaw) in enumerate(FEET):
        s = 'r' if at.x < 0 else 'l'
        turn = Matrix.Rotation(math.radians(yaw), 3, 'Z')
        rings = [[at + turn @ V(x, y, z) for x, y in outline(*ring)] for z, ring in SHOE]
        verts, faces, bands = loft(rings)
        faces.append(tuple(range(12, 18)))
        face_mats = [1 if b == 0 else 0 for b in bands] + [0]
        with bone(f'foot_{s}'):
            part(f'shoe-{k}', verts, faces, [M['shoes'], M['sole']], face_mats, inside=at + V(0, 0, 0.03))
        ankle = at + turn @ V(0, 0.01, ANKLE_Z)
        hip = V(at.x, 0.0, HIP_Z)
        joint(f'hip_{s}', hip)
        joint(f'knee_{s}', hip.lerp(ankle, (HIP_Z - KNEE_Z) / (HIP_Z - ANKLE_Z)) + V(0, -0.03, 0))
        joint(f'ankle_{s}', ankle)
        joint(f'toe_{s}', at + turn @ V(0, -0.15, 0.02))


N_ROBE = 17
ROBE_RINGS = [
    (0.83, 0.13, 0.095, 0.0, 10, 0.0),
    (0.74, 0.156, 0.118, 0.004, 12, 0.005),
    (0.6, 0.18, 0.143, 0.008, 14, 0.011),
    (0.42, 0.205, 0.17, 0.012, 17, 0.019),
    (0.28, 0.226, 0.192, 0.016, 19, 0.027),
    (0.14, 0.247, 0.214, 0.02, 21, 0.035),
    (0.0, 0.266, 0.234, 0.024, 23, 0.043),
]
SEAM = 3
KNEES_INSIDE = (0.33, 0.194, 0.16, 0.012, 17, 0.012)
HEM_RISE, HEM_RAG = 0.05, 0.014
N_PANEL = 5
PANEL_UNDER = 6
HIPS_PANEL = [(0.83, 0.03), (0.63, 0.01), (0.624, 0.03), (0.42, 0.01), (0.33, 0.045)]
ROBE_PANEL = [(0.42, 0.03), (0.215, 0.012), (0.209, 0.034), (0.03, 0.014)]
ROBE_TOP, ROBE_FOOT = V(0, 0.01, 0.42), V(0, 0.024, 0.0)


def robe_ring(z, rx, ry, cy, gap, fold, hem=False):
    ring = []
    for i in range(N_ROBE):
        a = math.radians(-90 + gap + (360 - 2 * gap) * i / (N_ROBE - 1))
        ridge = i % 2
        k = 1 + (fold / ry if ridge else -0.25 * fold / ry)
        lift = HEM_RISE * max(0.0, -math.sin(a)) ** 4 + (0.0 if ridge else HEM_RAG) if hem else 0.0
        ring.append(V(k * rx * math.cos(a), cy + k * ry * math.sin(a), z + lift))
    return ring


def robe_at(z):
    levels = sorted(ROBE_RINGS)
    return [interpolate([(lv[0], lv[j]) for lv in levels], z) for j in range(1, 6)]


def robe_axis(c):
    return V(0, 0.01, c.z)


def panel_ring(z, inset):
    rx, ry, cy, gap, fold = robe_at(z)
    wide = gap + PANEL_UNDER
    valley = 1 - 0.25 * fold / ry
    ring = []
    for i in range(N_PANEL):
        a = math.radians(-90 - wide + 2 * wide * i / (N_PANEL - 1))
        k = valley - inset * (1.0 if i in (0, N_PANEL - 1) else 0.8)
        ring.append(V(k * rx * math.cos(a), cy + k * ry * math.sin(a), z))
    return ring


def panel(name, rows):
    verts, faces, _ = loft([panel_ring(z, inset) for z, inset in rows], closed=False)
    part(name, verts, faces, M['armour'], outward=V(0, -1, 0))


def skirt():
    rings = [robe_ring(*level, hem=k == len(ROBE_RINGS) - 1) for k, level in enumerate(ROBE_RINGS)]
    with bone('hips'):
        verts, faces, _ = loft(rings[:SEAM + 1] + [robe_ring(*KNEES_INSIDE)], closed=False)
        part('skirt', verts, faces, M['robe'], inside=robe_axis)
        panel('skirt-panel', HIPS_PANEL)
    with bone('robe'):
        verts, faces, _ = loft(rings[SEAM:], closed=False)
        part('robe', verts, faces, M['robe'], inside=robe_axis)
        panel('robe-panel', ROBE_PANEL)
    joint('robe_top', ROBE_TOP)
    joint('robe_foot', ROBE_FOOT)


CHEST = [
    (0.83, 0.128, 0.093, 0.093, 0.0, 0.0),
    (0.905, 0.148, 0.114, 0.1, 0.0, 0.007),
    (0.995, 0.172, 0.124, 0.112, -0.006, 0.013),
    (1.06, 0.18, 0.114, 0.104, 0.0, 0.011),
    (1.11, 0.165, 0.094, 0.092, 0.004, 0.004),
    (1.16, 0.066, 0.062, 0.058, 0.008, 0.0),
]
CHEST_ANGLES = [0, 24, 50, 90, 130, 156, 180]
BREASTPLATE = {0, 1, 10, 11}
UNDER_MANTLE = {4, 5, 6, 7}
INSIDE_GIRDLE = (0.83, 0.128, 0.093, 0.0)
PELVIS = V(0, 0.0, 0.72)
BELT = [(0.8, 0.143, 0.107), (0.828, 0.15, 0.114), (0.856, 0.137, 0.101)]
GIRDLE_CLASP = V(0, -0.118, 0.828)


def chest_ring(z, rx, ryf, ryb, cy, keel):
    half = []
    for t in CHEST_ANGLES:
        a = math.radians(t)
        ry = ryf if math.cos(a) >= 0 else ryb
        push = keel if t == 0 else 0.35 * keel if t == CHEST_ANGLES[1] else 0.0
        half.append(V(rx * math.sin(a), cy - ry * math.cos(a) - push * math.cos(a), z))
    return half + [mirror(p) for p in reversed(half[1:-1])]


def torso():
    with bone('hips'):
        rings = [[V(rx * math.cos(a), ry * math.sin(a), z) for a in (math.radians(15 + 30 * i) for i in range(12))]
                 for z, rx, ry in BELT]
        verts, faces, _ = loft(rings)
        part('belt', verts, faces, M['iron'], inside=lambda c: V(0, 0, c.z))
        axes = [V(0, -1, 0), V(1, 0, 0), V(0, 0, 1)]
        box('buckle', GIRDLE_CLASP, axes, (0.008, 0.034, 0.028), M['trim'], 0.72)
        box('belt-end', GIRDLE_CLASP + V(0.012, -0.004, -0.062), [V(0, -1, 0), V(0.12, 0, 1), V(1, 0, -0.12)],
            (0.004, 0.05, 0.014), M['iron'], 0.85)
    rings = [chest_ring(*level) for level in CHEST]
    verts, faces, _ = loft(rings)
    faces = [f for k, f in enumerate(faces) if k % 12 not in UNDER_MANTLE]
    columns = [k % 12 for k in range(len(rings[0]) * (len(rings) - 1)) if k % 12 not in UNDER_MANTLE]
    face_mats = [1 if c in BREASTPLATE else 0 for c in columns]
    with bone('spine'):
        part('chest', verts, faces, [M['robe'], M['armour']], face_mats, inside=lambda c: V(0, 0, c.z))
    z, rx, ry, cy = INSIDE_GIRDLE
    joint('pelvis', PELVIS)
    joint('waist', V(0, cy, z))


MANTLE = [
    (0.09, 0.084, 0.012, 14, [(0, 1.215), (90, 1.18), (180, 1.15)], 0.0),
    (0.236, 0.146, 0.008, 22, [(0, 1.118), (90, 1.098), (180, 1.09)], 0.0),
    (0.256, 0.166, 0.014, 26, [(0, 1.035), (90, 1.03), (180, 1.035)], 0.005),
    (0.264, 0.178, 0.02, 28, [(0, 0.93), (90, 0.935), (180, 0.95)], 0.013),
    (0.27, 0.198, 0.027, 31, [(0, 0.78), (90, 0.79), (180, 0.815)], 0.024),
    (0.278, 0.214, 0.034, 33, [(0, 0.62), (90, 0.635), (180, 0.67)], 0.035),
    (0.29, 0.236, 0.044, 36, [(0, 0.39), (60, 0.42), (120, 0.48), (180, 0.52)], 0.05),
]
N_MANTLE = 17
MANTLE_RAG = 0.022


def mantle_ring(rx, ry, cy, gap, heights, fold, hem=False):
    points = []
    start, end = 270 + gap, 630 - gap
    for i in range(N_MANTLE):
        a = start + (end - start) * i / (N_MANTLE - 1)
        ridge = i % 2
        z = interpolate(heights, abs(a - 450))
        if hem:
            z -= MANTLE_RAG if ridge else 0.0
        k = 1 + (fold / ry if ridge else -0.2 * fold / ry)
        r = math.radians(a)
        points.append(V(k * rx * math.cos(r), cy + k * ry * math.sin(r), z))
    return points


def mantle():
    with bone('spine'):
        mantle_and_clasp()


def mantle_and_clasp():
    rings = [mantle_ring(*level, hem=k == len(MANTLE) - 1) for k, level in enumerate(MANTLE)]
    verts, faces, _ = loft(rings, closed=False)
    part('mantle', verts, faces, M['team'], inside=lambda c: V(0, 0.01, c.z))
    at = V(0, -0.082, 1.14)
    cone('clasp', at, at + V(0, -0.02, 0), 0.026, M['trim'], n=4, phase=0, back=at + V(0, 0.01, 0))


N_HELM = 16
CROWN = [
    (1.4, 0.14, 0.152, 0.136, 0.0),
    (1.47, 0.13, 0.138, 0.128, 0.004),
    (1.535, 0.104, 0.107, 0.108, 0.01),
    (1.59, 0.072, 0.069, 0.082, 0.017),
    (1.63, 0.04, 0.035, 0.052, 0.023),
]
PEAK = V(0, 0.03, 1.66)
PLATE = 0.007
VISOR_TOP = 1.356
VISOR_BROW = (0.5, 0.02)
RIM = [(1.246, 0.02), (1.276, 0.002), (1.262, 0.006), (1.215, 0.006), (1.204, 0.009), (1.21, 0.009), (1.188, 0.012),
       (1.172, 0.016), (1.165, 0.018)]
BAND = [(1.357, 0.006), (1.378, 0.011), (1.399, 0.006)]
NECK = V(0, 0.008, 1.15)


def helm_point(i, z, rx, ryf, ryb, cy, out=0.0):
    a = math.tau * i / N_HELM
    ry = ryf if math.cos(a) >= 0 else ryb
    return V((rx + out) * math.sin(a), cy - (ry + out) * math.cos(a), z)


def plate(i, rx):
    return PLATE * rx / CROWN[0][1] if i % 2 == 0 else 0.0


def crown_ring(z, rx, ryf, ryb, cy):
    return [helm_point(i, z, rx, ryf, ryb, cy, plate(i, rx)) for i in range(N_HELM)]


def rim_ring(share=1.0, bulge=0.0):
    _, rx, ryf, ryb, cy = CROWN[0]
    ring = []
    for i in range(N_HELM):
        z, out = RIM[min(i, N_HELM - i)]
        z = VISOR_TOP + share * (z - VISOR_TOP)
        ring.append(helm_point(i, z, rx, ryf, ryb, cy, share * out + bulge + plate(i, rx)))
    return ring


def helm_front(x, z):
    lower, upper = next((a, b) for a, b in pairwise(CROWN) if a[0] <= z <= b[0])
    ys = []
    for level in (lower, upper):
        ring = crown_ring(*level)
        line = [ring[i] for i in (N_HELM - 2, N_HELM - 1, 0, 1, 2)]
        ys.append((level[0], interpolate([(p.x, p.y) for p in line], x)))
    return interpolate(ys, z)


def head(eye=None):
    with bone('head'):
        helm()
        face()
        if eye is not None:
            eye()
    joint('neck', NECK)
    joint('crown', PEAK)


def helm():
    base = CROWN[0]
    rings = [rim_ring(), rim_ring(*VISOR_BROW), crown_ring(VISOR_TOP, *base[1:])] + [crown_ring(*level) for level in CROWN]
    verts, faces, _ = loft(rings)
    last = len(verts) - N_HELM
    verts.append(PEAK)
    faces += [(last + i, last + (i + 1) % N_HELM, len(verts) - 1) for i in range(N_HELM)]
    part('helm', verts, faces, M['iron'], inside=lambda c: V(0, 0.01, min(max(c.z, 1.3), 1.55)))
    _, rx, ryf, ryb, cy = base
    band = [[helm_point(i, z, rx, ryf, ryb, cy, PLATE + out) for i in range(N_HELM)] for z, out in BAND]
    verts, faces, _ = loft(band)
    part('helm-band', verts, faces, M['trim'], inside=lambda c: V(0, 0.0, c.z))


JAW = [
    (1.268, [(0.0, -0.136), (0.04, -0.131), (0.076, -0.114), (0.103, -0.08), (0.116, -0.032)]),
    (1.226, [(0.0, -0.142), (0.038, -0.136), (0.068, -0.116), (0.088, -0.082), (0.098, -0.036)]),
    (1.19, [(0.0, -0.139), (0.034, -0.133), (0.06, -0.113), (0.08, -0.079), (0.092, -0.034)]),
    (1.162, [(0.0, -0.133), (0.022, -0.125), (0.042, -0.104), (0.066, -0.07), (0.08, -0.03)]),
    (1.14, [(0.0, -0.092), (0.02, -0.088), (0.038, -0.072), (0.056, -0.048), (0.066, -0.018)]),
]
MOUTH_TOP = [(-0.066, 1.215), (-0.042, 1.229), (0.0, 1.234), (0.042, 1.229), (0.066, 1.215)]
MOUTH_LOW = [(-0.066, 1.215), (-0.042, 1.2), (0.0, 1.195), (0.042, 1.2), (0.066, 1.215)]
UPPER_TEETH = [0.018, 0.021, 0.016, 0.022, 0.019, 0.015]
LOWER_TEETH = [0.013, 0.017, 0.014, 0.012, 0.018, 0.012]
TOOTH = (0.0135, 0.009)
LIP = 0.011


def jaw_ring(z, half):
    left = [V(x, y, z) for x, y in half]
    return [mirror(p) for p in reversed(left[1:])] + left


def face_y(x, z):
    levels = sorted(JAW)
    ys = [(level_z, interpolate(half, min(abs(x), half[-1][0]))) for level_z, half in levels]
    return interpolate(ys, z)


def on_face(x, z, lift):
    return V(x, face_y(x, z) - lift, z)


def face():
    rings = [jaw_ring(z, half) for z, half in JAW]
    verts, faces, _ = loft(rings, closed=False)
    part('jaw', verts, faces, M['skin'], inside=V(0, -0.02, 1.2))
    upper = [on_face(x, z, 0.0015) for x, z in MOUTH_TOP]
    lower = [on_face(x, z, 0.0015) for x, z in MOUTH_LOW[1:-1]]
    verts = upper + lower[::-1]
    part('mouth', verts, [(0, 1, 7), (1, 2, 6, 7), (2, 3, 5, 6), (3, 4, 5)], M['mouth'], outward=V(0, -1, 0))
    teeth()
    lips()
    tube('neck', V(0, 0.012, 1.1), V(0, -0.004, 1.2), [(0, 0.058), (1, 0.05)], M['armour'], n=8, phase=22.5)


def teeth():
    verts, faces = [], []
    wide, narrow = TOOTH
    for row, lengths, edge, way in ((0, UPPER_TEETH, 1.231, -1), (1, LOWER_TEETH, 1.199, 1)):
        for k, length in enumerate(lengths):
            x = -0.04 + 0.016 * k
            tip = edge + way * length
            n = len(verts)
            verts += [on_face(x - wide / 2, edge, 0.003), on_face(x + wide / 2, edge, 0.003),
                      on_face(x + narrow / 2, tip, 0.0035), on_face(x - narrow / 2, tip, 0.0035)]
            faces.append((n, n + 1, n + 2, n + 3))
    part('teeth', verts, faces, M['teeth'], outward=V(0, -1, 0))


LIP_ROWS = [(0.0, 0.005), (0.5, 0.007), (1.0, 0.001)]


def lips():
    for name, edge, way in (('lip-upper', MOUTH_TOP, 1), ('lip-lower', MOUTH_LOW, -1)):
        rows = [[on_face(x, z + way * t * LIP, lift) for x, z in edge] for t, lift in LIP_ROWS]
        for row in rows:
            row[0] = on_face(edge[0][0] - 0.004, edge[0][1], 0.003)
            row[-1] = on_face(edge[-1][0] + 0.004, edge[-1][1], 0.003)
        verts, faces, _ = loft(rows, closed=False)
        part(name, verts, faces, M['lips'], outward=V(0, -1, 0))


UPPER_ARM, FOREARM = 0.27, 0.245
R_SHOULDER, L_SHOULDER = V(-0.17, 0.0, 1.075), V(0.17, 0.0, 1.075)
R_HAND, R_ALONG, R_PALM = V(-0.36, -0.12, 1.29), V(-0.1, 0.05, 1.0), V(0, -1, 0.1)
SLEEVE_RIGHT = [0.068, 0.074, 0.082, 0.118]
VAMBRACE = [(0.0, 0.051), (0.7, 0.045), (0.86, 0.052), (1.04, 0.05)]


def right_arm():
    along = R_ALONG.normalized()
    wrist = R_HAND - 0.065 * along
    elbow = bend(R_SHOULDER, wrist, UPPER_ARM, FOREARM, (R_SHOULDER + wrist) / 2 + V(-0.25, 0.1, -0.3))
    hang = elbow + V(0.01, 0.03, -0.2)
    with bone('upper_arm_r'):
        hanging_sleeve('sleeve-right', [R_SHOULDER, R_SHOULDER.lerp(elbow, 0.5) + V(0, 0, -0.01), elbow, hang])
    with bone('forearm_r'):
        tube('vambrace-right', elbow, wrist, VAMBRACE, M['armour'], n=6, phase=30)
    with bone('hand_r'):
        open_hand('hand-right', wrist, along, R_PALM)
    fingers = wrist + 0.155 * along
    joint('shoulder_r', R_SHOULDER)
    joint('elbow_r', elbow)
    joint('wrist_r', wrist)
    joint('fist_r', fingers)
    hold('r', wrist, fingers, fingers + R_PALM)


def hanging_sleeve(name, points):
    rings = path_rings(points, SLEEVE_RIGHT, n=8)
    mouth = points[-1]
    rings[-1] = [mouth + (p - mouth) * (1.14 if i % 2 else 0.92) for i, p in enumerate(rings[-1])]
    line = nearest_on_polyline(points)
    verts, faces, _ = loft(rings)
    part(name, verts, faces, M['robe'], inside=line)
    up = (points[-2] - mouth).normalized()
    inner = [mouth + (p - mouth) * 0.86 + 0.07 * up for p in rings[-1]]
    verts, faces, _ = loft([rings[-1], inner])
    part(name + '-lining', verts, faces, M['lining'], inside=toward_axis(line))


PALM = [(1.0, 0.0), (0.62, 1.0), (-0.62, 1.0), (-1.0, 0.0), (-0.62, -1.0), (0.62, -1.0)]
KNUCKLES = 0.085
FINGERS = [(0.03, 0.068, 0.12), (0.01, 0.074, 0.04), (-0.01, 0.071, -0.04), (-0.03, 0.058, -0.13)]


def open_hand(name, wrist, along, palm):
    palm = (palm - palm.dot(along) * along).normalized()
    across = along.cross(palm)
    rings = []
    for t, w, d in ((0.0, 0.032, 0.015), (KNUCKLES, 0.045, 0.013)):
        c = wrist + t * along
        rings.append([c + u * w * across + v * d * palm for u, v in PALM])
    verts, faces, _ = loft(rings)
    faces += [tuple(range(6)), tuple(range(6, 12))]
    part(name, verts, faces, M['skin'], inside=nearest_on_polyline([wrist, wrist + KNUCKLES * along]))
    for k, (u, length, spread) in enumerate(FINGERS):
        base = wrist + (KNUCKLES - 0.008) * along + u * across
        way = (along + spread * across + 0.06 * palm).normalized()
        finger(f'{name}-finger-{k}', base, base + length * way, palm, 0.0095)
    root = wrist + 0.03 * along + 0.034 * across
    knuckle = root + 0.036 * (0.45 * along + 0.85 * across + 0.25 * palm).normalized()
    tip = knuckle + 0.032 * (0.85 * along + 0.35 * across + 0.3 * palm).normalized()
    thumb(f'{name}-thumb', [root, knuckle, tip], palm)


def finger(name, base, tip, palm, width):
    way = (tip - base).normalized()
    side = way.cross(palm).normalized()
    up = side.cross(way)
    rings = [[c + a * w * side + b * w * 0.85 * up for a, b in ((1, 1), (-1, 1), (-1, -1), (1, -1))]
             for c, w in ((base, width), (tip, width * 0.72))]
    verts, faces, _ = loft(rings)
    faces.append((4, 5, 6, 7))
    part(name, verts, faces, M['skin'], inside=lambda c: base + (c - base).dot(way) * way)


def thumb(name, points, palm):
    rings = path_rings(points, [0.012, 0.011, 0.008], n=4, phase=45, side=palm)
    verts, faces, _ = loft(rings)
    faces.append(tuple(range(8, 12)))
    part(name, verts, faces, M['skin'], inside=nearest_on_polyline(points))


TOKEN_GRIP = V(0.3, -0.2, 1.02)
SLEEVE_LEFT = [0.068, 0.074, 0.084, 0.12]
CUFF_DROP = 0.09
FIST = [(-0.046, -0.046), (0.026, -0.052), (0.05, -0.022), (0.046, 0.04), (0.016, 0.052), (-0.046, 0.046)]
GRIP = V(1, 0, 0)
FIST_TAPER = 0.8


def left_arm(tokens=None, grip=None):
    fist = TOKEN_GRIP
    elbow_guess = (L_SHOULDER + fist) / 2 + V(0.12, 0.2, -0.3)
    wrist = fist - 0.05 * (fist - elbow_guess).normalized()
    elbow = bend(L_SHOULDER, wrist, UPPER_ARM, FOREARM, elbow_guess)
    ahead = (wrist - elbow).normalized()
    cuff = wrist - 0.01 * ahead
    middle = elbow.lerp(cuff, 0.5)
    points = [L_SHOULDER, elbow, middle, cuff]
    rings = path_rings(points, SLEEVE_LEFT, n=8)
    rings[-1] = [p + V(0, 0, -CUFF_DROP * max(0.0, (cuff.z - p.z) / SLEEVE_LEFT[-1])) for p in rings[-1]]
    line = nearest_on_polyline(points)
    for bone_name, first, last in (('upper_arm_l', 0, 1), ('forearm_l', 1, 3)):
        verts, faces, _ = loft(rings[first:last + 1])
        with bone(bone_name):
            part(f'sleeve-left-{bone_name}', verts, faces, M['robe'], inside=line)
    with bone('forearm_l'):
        inner = [cuff + (p - cuff) * 0.84 - 0.06 * ahead for p in rings[-1]]
        verts, faces, _ = loft([rings[-1], inner])
        part('sleeve-left-lining', verts, faces, M['lining'], inside=toward_axis(line))
    with bone('hand_l'):
        gripping_fist('fist-left', fist, grip or GRIP, wrist - elbow)
        top = mithril_coat(fist)
        if tokens is not None:
            top = tokens(fist)
    joint('shoulder_l', L_SHOULDER)
    joint('elbow_l', elbow)
    joint('wrist_l', wrist)
    joint('fist_l', fist)
    hold('l', fist, top, top + V(0, -0.1, 0))


def gripping_fist(name, fist, grip, forearm):
    along = Vector(grip).normalized()
    ahead = (forearm - forearm.dot(along) * along).normalized()
    palm = ahead.cross(along)
    if palm.x * fist.x > 0:
        palm = -palm
    thumb_side = math.copysign(1.0, along.x * fist.x)
    rings = [[fist + h * along + k * (a * ahead + p * palm) for a, p in FIST]
             for h, k in ((-0.046 * thumb_side, FIST_TAPER), (0.046 * thumb_side, 0.92))]
    verts, faces, _ = loft(rings)
    faces += [(0, 1, 2, 3, 4, 5), (6, 7, 8, 9, 10, 11)]
    part(name, verts, faces, M['skin'], inside=fist)
    base = fist + 0.044 * thumb_side * along + 0.004 * ahead + 0.042 * palm
    end = fist - 0.004 * thumb_side * along + 0.032 * ahead + 0.05 * palm
    way = (end - base).normalized()
    box(name + '-thumb', base.lerp(end, 0.5), [way, way.cross(palm), palm], ((end - base).length / 2, 0.015, 0.013),
        M['skin'], 0.75)


COAT = [
    (-0.012, 0.024, 0.012, 0.0),
    (-0.06, 0.08, 0.021, -0.05),
    (-0.09, 0.085, 0.024, -0.058),
    (-0.125, 0.081, 0.023, -0.06),
    (-0.16, 0.077, 0.022, -0.06),
    (-0.195, 0.077, 0.022, -0.06),
    (-0.23, 0.08, 0.023, -0.06),
    (-0.262, 0.085, 0.025, -0.06),
]
N_COAT = 8
COAT_SLEEVE = [(0.068, -0.066), (0.11, -0.15), (0.136, -0.225)]
COAT_CUFF = [(0.024, 0.017), (0.027, 0.018), (0.031, 0.02)]


def mail_ring(c, rx, ry, n, twist):
    return [c + V(rx * math.cos(a), ry * math.sin(a), 0)
            for a in (math.tau * (j + 0.5 * twist) / n for j in range(n))]


def mithril_coat(fist):
    rings, centres = [], []
    for k, (dz, rx, ry, dy) in enumerate(COAT):
        c = fist + V(0, dy, dz)
        centres.append(c)
        rings.append(mail_ring(c, rx, ry, N_COAT, k % 2 if k > 1 else 0))
    verts, faces, _ = loft(rings)
    part('mithril', verts, faces, M['mithril'], inside=nearest_on_polyline(centres))
    for s in (-1, 1):
        points = [fist + V(s * x, -0.058, z) for x, z in COAT_SLEEVE]
        rings = [path_rings(points, COAT_CUFF, n=6, phase=30 * k, side=V(0, 1, 0))[k] for k in range(3)]
        verts, faces, _ = loft(rings)
        part(f'mithril-sleeve-{s}', verts, faces, M['mithril'], inside=nearest_on_polyline(points))
    return fist + V(0, 0, 0.05)


CLIPS = robed(fit({
    'move': ('run', {'heavy': 0.15, 'stride': 0.42, 'lift': 0.3, 'lean': 6.0, 'off': 'steady'}),
    'attack': ('bolt', {}),
    'cast': ('beacon', {'hand': 'l'}),
    'stun': ('dazed', {'low': 0.5}),
    'death': ('knees', {'dropped': True}),
}))


def build(eye=None, tokens=None, grip=None):
    reset()
    make_materials()
    shoes()
    skirt()
    torso()
    mantle()
    head(eye)
    right_arm()
    left_arm(tokens, grip)
    return Rig(bones={'robe': ('root', 'robe_top', 'robe_foot')}, clips=CLIPS)


def main():
    finish('mouth-of-sauron', rig=build())


if __name__ == '__main__':
    main()
