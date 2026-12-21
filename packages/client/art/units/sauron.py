import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from character.sauron import forward_strike
from clips import fit
from kit import (
    LARGE_BUDGET,
    V,
    bent_tube,
    bone,
    box,
    cone,
    ellipse,
    finish,
    lean,
    loft,
    material,
    nearest_on_line,
    newell,
    part,
    reset,
    segment,
    team_material,
    trim_material,
    tube,
    wind,
)
from rig import Rig, hold, joint

IRON = 0x34363C
BLACK = 0x1E1F23
GOLD = 0xC9A23A
SLIT = 0xD2581E

M = {}


def make_materials():
    M.update(
        team=team_material(),
        iron=material('iron', IRON, roughness=0.5, metallic=0.12),
        black=material('black', BLACK, roughness=0.55, metallic=0.12),
        gold=material('gold', GOLD, roughness=0.35, metallic=0.1, emission=GOLD, emission_strength=0.35),
        ember=material('ember', SLIT, roughness=0.6, emission=SLIT, emission_strength=1.2),
        trim=trim_material(),
    )


def rivet(name, at, out, size=0.011, mat='black'):
    out = Vector(out).normalized()
    cone(name, at - 0.004 * out, at + size * out, size, M[mat], n=3, phase=90, back=None)


def spike(name, foot, tip, width, mat, bend=(0, 0, 0), side=None, flat=0.6):
    foot, tip = Vector(foot), Vector(tip)
    mid = foot.lerp(tip, 0.5) + Vector(bend)
    radii = [(width, flat * width), (0.55 * width, 0.55 * flat * width)]
    return bent_tube(name, [foot, mid], radii, M[mat], n=4, side=side, end=tip)


def plate(name, outline, normal, thick, mat):
    n = Vector(normal).normalized()
    points = [Vector(p) for p in outline]
    halves = [0.5 * t for t in thick] if isinstance(thick, (list, tuple)) else [0.5 * thick] * len(points)
    if newell(points).dot(n) < 0:
        points, halves = points[::-1], halves[::-1]
    k = len(points)
    verts = [p + h * n for p, h in zip(points, halves)] + [p - h * n for p, h in zip(points, halves)]
    faces = [tuple(range(k)), tuple(range(2 * k - 1, k - 1, -1))]
    faces += [(i, k + i, k + (i + 1) % k, (i + 1) % k) for i in range(k)]
    return part(name, verts, faces, M[mat])


def capped(name, rings, mats, face_mats, axis_start, axis_end):
    verts, faces, _ = loft(rings)
    faces = wind(verts, faces, inside=nearest_on_line(axis_start, axis_end))
    n = len(rings[0])
    last = (len(rings) - 1) * n
    faces += wind(verts, [tuple(range(last, last + n))], outward=Vector(axis_end) - Vector(axis_start))
    return part(name, verts, faces, mats, face_mats + face_mats[-1:])


def slab(name, centre, axes, outline, depth, bevel, mat):
    a, b, n = axes
    levels = ((-depth, bevel), (0.0, 1.0), (depth, bevel))
    rings = [[centre + k * (x * a + y * b) + h * n for x, y in outline] for h, k in levels]
    verts, faces, _ = loft(rings)
    m = len(outline)
    faces += [tuple(range(m)), tuple(range(2 * m, 3 * m))]
    return part(name, verts, faces, M[mat], inside=centre)


def ember_ring(name, start, end, r, n=8):
    tube(name, start, end, [(0, r), (1, r)], M['team'], n=n, phase=360 / n / 2)


def cop(name, at, point, rim, length, mat, n=6):
    point = Vector(point).normalized()
    rings = segment(at, at + point, [(0.0, rim), (0.4 * length, 0.68 * rim)], n, 360 / n / 2)
    verts = rings[0] + rings[1] + [at + length * point]
    faces = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    faces += [(n + i, n + (i + 1) % n, 2 * n) for i in range(n)]
    return part(name, verts, faces, M[mat], inside=at)


R_FOOT, R_YAW = V(-0.17, -0.09, 0), -12
L_FOOT, L_YAW = V(0.17, -0.15, 0), 10
SABATON = [
    (0.0, 1.0, -0.3, -0.17, 0.0),
    (0.026, 1.0, -0.296, -0.168, 0.0),
    (0.07, 1.03, -0.235, -0.15, 0.0),
    (0.075, 0.99, -0.2, -0.125, 0.0),
    (0.12, 1.0, -0.135, -0.085, 0.006),
    (0.125, 0.96, -0.11, -0.065, 0.006),
    (0.165, 0.95, -0.065, -0.035, 0.008),
    (0.2, 0.88, -0.04, -0.02, 0.0),
]
SABATON_BANDS = [0, 1, 1, 1, 1, 1, 1]
SPUR = (V(0, 0.1, 0.07), V(0, 0.19, 0.055), 0.02)
GREAVE = [(0.0, 0.074), (0.1, 0.083), (0.45, 0.076), (0.85, 0.066), (1.0, 0.086)]
GREAVE_RIDGE = 0.02
CALF = (0.45, 0.014)
WING = [(0.05, 0.06), (0.05, -0.05), (0.12, -0.03), (0.11, 0.07)]
HIP_Z, KNEE_Z, ANKLE_Z = 1.0, 0.55, 0.1
LIFT = 0.1


def sabaton_ring(at, turn, z, scale, tip, toe, ridge):
    side, heel_w, heel = 0.09 * scale, 0.068 * scale, 0.1 * scale
    outline = [(0, tip), (0.05 * scale, toe), (side, -0.02), (heel_w, heel), (0, heel + 0.016),
               (-heel_w, heel), (-side, -0.02), (-0.05 * scale, toe)]
    ring = [at + turn @ V(x, y, z) for x, y in outline]
    ring[0].z += ridge
    return ring


def sabaton(side, at, yaw):
    turn = Matrix.Rotation(math.radians(yaw), 3, 'Z')
    rings = [sabaton_ring(at, turn, *level) for level in SABATON]
    verts, faces, bands = loft(rings)
    part(f'sabaton-{side}', verts, faces, [M['black'], M['iron']], [SABATON_BANDS[b] for b in bands],
         inside=lambda c: at + V(0, 0, max(c.z, 0.05)))
    heel, back, r = SPUR
    cone(f'spur-{side}', at + turn @ heel, at + turn @ back, r, M['black'], n=4, phase=45, back=None)


def greave(side, knee, ankle, hip):
    start = knee + 0.04 * (hip - knee).normalized()
    end = ankle + V(0, 0, 0.02)
    front = knee - (hip + ankle) / 2
    front = V(front.x, front.y - 0.1, 0).normalized()
    rings = segment(start, end, GREAVE, 8, 0)
    for t, ring in zip((t for t, _ in GREAVE), rings):
        k = max(range(8), key=lambda i: (ring[i] - knee).dot(front))
        ring[k] = ring[k] + GREAVE_RIDGE * front
        if abs(t - CALF[0]) < 1e-6:
            b = min(range(8), key=lambda i: (ring[i] - knee).dot(front))
            ring[b] = ring[b] - CALF[1] * front
    verts, faces, _ = loft(rings)
    part(f'greave-{side}', verts, faces, M['iron'], inside=nearest_on_line(start, end))
    return front


def leg(side, at, yaw):
    s = side[0]
    turn = Matrix.Rotation(math.radians(yaw), 3, 'Z')
    with bone(f'foot_{s}'):
        sabaton(side, at, yaw)
    ankle = at + turn @ V(0, 0.03, ANKLE_Z)
    hip = V(0.12 if s == 'l' else -0.12, 0.0, HIP_Z)
    knee = hip.lerp(ankle, (HIP_Z - KNEE_Z) / (HIP_Z - ANKLE_Z)) + V(0, -0.04, 0)
    up = (hip - knee).normalized()
    with bone(f'shin_{s}'):
        front = greave(side, knee, ankle, hip)
        ember_ring(f'knee-ember-{side}', knee + 0.035 * up, knee - 0.035 * up, 0.082)
        cop(f'poleyn-{side}', knee + V(0, -0.025, 0.0), front + V(0, 0, 0.2), 0.072, 0.15, 'black')
        out = V(1 if s == 'l' else -1, 0, 0)
        wing = [knee + o * out + u * up - 0.02 * front for o, u in WING]
        plate(f'poleyn-wing-{side}', wing, out.cross(up), [0.014, 0.014, 0.006, 0.008], 'black')
    with bone(f'thigh_{s}'):
        down = (ankle - knee).normalized()
        tube(f'cuisse-{side}', hip + V(0, 0, 0.06), knee + 0.03 * down, [(0, 0.105), (0.7, 0.09)], M['black'], n=6)
        tube(f'cuisse-lame-{side}', hip + V(0, 0, 0.06), knee + 0.03 * down, [(0.66, 0.1), (1.0, 0.088)], M['iron'],
             n=6, phase=30)
    joint(f'hip_{s}', hip)
    joint(f'knee_{s}', knee)
    joint(f'ankle_{s}', ankle)
    joint(f'toe_{s}', at + turn @ V(0, -0.2, 0.02))


SKIRT = [(1.09, 0.262, 0.215, 0.0), (0.88, 0.285, 0.24, 0.025), (0.895, 0.27, 0.225, 0.025),
         (0.7, 0.3, 0.255, 0.03), (0.715, 0.285, 0.24, 0.03), (0.5, 0.315, 0.27, 0.07)]
SKIRT_BANDS = [0, 1, 0, 1, 0]
FLUTE = 0.014
GROOVE = 0.006
SKIRT_PANELS = [('right', -152, -96, 'thigh_r', 2), ('left', -84, -28, 'thigh_l', 2),
                ('back', -22, 206, 'hips', 8)]
SKIRT_RIVET = 1.04


def skirt_point(a, z, rx, ry, push):
    return V((rx + push) * math.cos(a), (ry + push) * math.sin(a), z)


def skirt():
    for name, start, end, bone_name, strips in SKIRT_PANELS:
        n = 2 * strips + 1
        angles = [math.radians(start + (end - start) * k / (n - 1)) for k in range(n)]
        rings = []
        for z, rx, ry, dag in SKIRT:
            ring = []
            for k, a in enumerate(angles):
                ridge = k % 2 == 1
                push = FLUTE if ridge else -GROOVE
                ring.append(skirt_point(a, z - (dag if ridge else 0.0), rx, ry, push))
            rings.append(ring)
        verts, faces, bands = loft(rings, closed=False)
        with bone(bone_name):
            part(f'skirt-{name}', verts, faces, [M['iron'], M['team']], [SKIRT_BANDS[b] for b in bands],
                 inside=lambda c: V(0, 0, c.z))
            z0, rx0, ry0, _ = SKIRT[0]
            z1, rx1, ry1, _ = SKIRT[1]
            t = (z0 - SKIRT_RIVET) / (z0 - z1)
            for k in range(1, n, 2):
                a = angles[k]
                at = skirt_point(a, SKIRT_RIVET, rx0 + t * (rx1 - rx0), ry0 + t * (ry1 - ry0), FLUTE + 0.001)
                rivet(f'skirt-rivet-{name}-{k}', at, V(math.cos(a), math.sin(a), 0), 0.012, 'black')


N_BODY = 16
TORSO = [
    (0.98, 0.225, 0.18, 0.0, 0.0, 0.0, 0.0),
    (1.06, 0.24, 0.19, 0.0, 0.004, 0.0, 0.0),
    (1.065, 0.262, 0.207, 0.0, 0.012, 0.0, 0.0),
    (1.115, 0.257, 0.201, 0.0, 0.012, 0.0, 0.0),
    (1.12, 0.277, 0.214, 0.0, 0.018, 0.0, 0.0),
    (1.165, 0.272, 0.208, 0.0, 0.018, 0.0, 0.0),
    (1.17, 0.293, 0.222, -0.003, 0.026, 0.0, 0.0),
    (1.24, 0.31, 0.225, -0.005, 0.035, 0.006, 0.004),
    (1.40, 0.355, 0.245, 0.0, 0.05, 0.022, 0.016),
    (1.52, 0.335, 0.215, 0.015, 0.03, 0.012, 0.012),
    (1.575, 0.22, 0.168, 0.02, 0.01, 0.0, 0.0),
    (1.60, 0.15, 0.135, 0.02, 0.0, 0.0, 0.0),
]
SPINE_RIDGE = 1.3
BACK_RIVETS = (1.196, 0.008, (140, 163, 197, 220))
PLACKART = (1.22, 0.085, 0.014)
GORGET = (1.536, 0.012)
FAULDS = [(1.09, (-62, -34, 34, 62)), (1.143, (-60, -30, 30, 60))]
BELT = [(0.93, 0.252, 0.2), (1.0, 0.256, 0.204), (1.06, 0.248, 0.196)]
BELT_STUDS = (40, 80, 120, 160, 200, 240, 280, 320)
PLAQUE = [(-0.052, 1.045), (0.052, 1.045), (0.064, 0.975), (0.0, 0.9), (-0.064, 0.975)]
PELVIS, WAIST = V(0, 0.0, 0.92), V(0, 0.04, 1.03)


def chest_push(i, pec):
    a = math.radians(22.5 * min(i, N_BODY - i))
    return pec * max(math.cos(a), 0.0) ** 1.5


def torso_ring(z, rx, ry, cy, keel, pec, blades):
    ring = ellipse(0, cy, z, rx, ry, N_BODY, -90)
    for i, p in enumerate(ring):
        p.y -= chest_push(i, pec)
    ring[0].y -= keel
    for i in (6, 10):
        ring[i].y += blades
    ring[8].y += SPINE_RIDGE * blades
    return ring


def torso_point(i, z, lift=0.0):
    for low, high in zip(TORSO, TORSO[1:]):
        if low[0] <= z <= high[0]:
            t = (z - low[0]) / (high[0] - low[0])
            level = [p + (q - p) * t for p, q in zip(low, high)]
            p = torso_ring(*level)[i]
            return p + lift * V(p.x, p.y - level[3], 0).normalized()
    raise ValueError(z)


def plackart_z(i):
    a = math.radians(22.5 * min(i, N_BODY - i))
    return PLACKART[0] + PLACKART[1] * max(math.cos(a), 0.0) ** 2


def breastplate_rings():
    z, lift = GORGET
    plackart = [[torso_point(i, plackart_z(i) + rise, lift) for i in range(N_BODY)] for rise, lift in
                ((0.0, PLACKART[2]), (0.006, 0.0))]
    gorget = [[torso_point(i, z + rise, lift) for i in range(N_BODY)] for rise, lift in ((0.0, lift), (0.005, 0.0))]
    rings = [torso_ring(*level) for level in TORSO[:7]] + plackart
    rings += [torso_ring(*level) for level in TORSO[8:10]] + gorget
    return rings + [torso_ring(*level) for level in TORSO[10:]]


def body_point(z, a, lift=0.0):
    for low, high in zip(TORSO, TORSO[1:]):
        if low[0] <= z <= high[0]:
            t = (z - low[0]) / (high[0] - low[0])
            _, rx, ry, cy, *_ = [p + (q - p) * t for p, q in zip(low, high)]
            a = math.radians(a)
            out = V(math.cos(a), math.sin(a), 0)
            return V((rx + lift) * math.cos(a), cy + (ry + lift) * math.sin(a), z), out
    raise ValueError(z)


def belt():
    rings = [ellipse(0, 0, z, rx, ry, N_BODY, -90) for z, rx, ry in BELT]
    verts, faces, bands = loft(rings)
    part('belt', verts, faces, [M['black'], M['team']], list(bands), inside=lambda c: V(0, 0, c.z))
    front = -BELT[0][2] - 0.018
    plaque = [V(x, front, z) for x, z in PLAQUE]
    plate('belt-plaque', plaque, V(0, -1, 0), [0.016, 0.016, 0.014, 0.008, 0.014], 'iron')
    rivet('plaque-rivet', V(0, front - 0.009, 1.005), V(0, -1, 0), 0.014, 'black')
    for k, a in enumerate(BELT_STUDS):
        a = math.radians(a)
        at = V(0.254 * math.sin(a), -0.202 * math.cos(a), 0.965)
        rivet(f'belt-stud-{k}', at, V(at.x, at.y, 0), 0.012, 'iron')


def torso():
    with bone('hips'):
        belt()
    verts, faces, _ = loft(breastplate_rings())
    with bone('spine'):
        part('breastplate', verts, faces, M['iron'], inside=lambda c: V(0, 0, c.z))
        ember_ring('neck-ember', V(0, 0.02, 1.57), V(0, 0.02, 1.64), 0.135, n=10)
        z, lift, angles = BACK_RIVETS
        for k, a in enumerate(angles):
            at, out = body_point(z, a - 90, lift)
            rivet(f'back-rivet-{k}', at, out, 0.011)
        for k, (z, angles) in enumerate(FAULDS):
            for j, a in enumerate(angles):
                at, out = body_point(z, a - 90, 0.002)
                rivet(f'fauld-rivet-{k}-{j}', at, out, 0.011)
    joint('pelvis', PELVIS)
    joint('waist', WAIST)


R_SHOULDER, R_ELBOW = V(-0.39, 0.03, 1.45), V(-0.5, 0.06, 1.17)
R_WRIST, R_FIST = V(-0.52, -0.2, 1.1), V(-0.525, -0.275, 1.11)
L_SHOULDER, L_ELBOW = V(0.39, 0.03, 1.45), V(0.6, 0.0, 1.17)
L_WRIST = V(0.7, -0.27, 1.38)
REREBRACE = [(0.0, 0.1), (0.5, 0.096), (0.51, 0.09), (1.05, 0.086)]
VAMBRACE = [(0.05, 0.08), (0.2, 0.089), (0.215, 0.082), (0.42, 0.088), (0.7, 0.09), (0.72, 0.097), (0.76, 0.126),
            (1.0, 0.108)]
VAMBRACE_BANDS = [0, 0, 0, 0, 1, 1, 1]
CUFF = 6
VAMBRACE_RIVETS = (0.13, (2, 6))
VAMBRACE_RIDGE = 0.014
CUFF_POINTS = 0.88
FIN = [(-0.07, 0.07), (0.07, 0.07), (0.1, 0.2), (0.03, 0.14), (-0.01, 0.17)]
FIN_THICK = [0.016, 0.016, 0.006, 0.01, 0.006]


def vambrace(side, elbow, wrist, side_out):
    rings = segment(elbow, wrist, VAMBRACE, 8, 22.5)
    for (t, _), ring in zip(VAMBRACE, rings):
        if t <= 0.7:
            k = max(range(8), key=lambda i: (ring[i] - elbow).dot(side_out))
            ring[k] = ring[k] + VAMBRACE_RIDGE * side_out
    centre = elbow.lerp(wrist, VAMBRACE[CUFF][0])
    for i in range(1, 8, 2):
        p = rings[CUFF][i]
        rings[CUFF][i] = centre + CUFF_POINTS * (p - centre)
    face_mats = [VAMBRACE_BANDS[b] for b in range(len(VAMBRACE) - 1) for _ in range(8)]
    capped(f'vambrace-{side}', rings, [M['iron'], M['black']], face_mats, elbow, wrist)
    t, columns = VAMBRACE_RIVETS
    for i in columns:
        at = rings[0][i].lerp(rings[1][i], t / VAMBRACE[1][0])
        axis = elbow.lerp(wrist, t)
        rivet(f'vambrace-rivet-{side}-{i}', at, at - axis, 0.011)


def arm(side, shoulder, elbow, wrist, fist):
    s = side[0]
    with bone(f'upper_arm_{s}'):
        tube(f'rerebrace-{side}', shoulder, elbow, REREBRACE, M['black'], n=6)
    with bone(f'forearm_{s}'):
        ember_ring(f'elbow-ember-{side}', elbow + 0.05 * (shoulder - elbow).normalized(),
                   elbow + 0.04 * (wrist - elbow).normalized(), 0.08)
        out = (elbow - shoulder).normalized().cross(wrist - elbow).normalized()
        back = (elbow - wrist).normalized()
        side_out = V(1 if s == 'l' else -1, 0, 0)
        side_out = (side_out - side_out.dot(back) * back).normalized()
        vambrace(side, elbow, wrist, side_out)
        cop(f'couter-{side}', elbow, back + 0.3 * out, 0.078, 0.17, 'black')
        mid = elbow.lerp(wrist, 0.45)
        fin = [mid - a * back + o * side_out for a, o in FIN]
        plate(f'vambrace-fin-{side}', fin, back.cross(side_out), FIN_THICK, 'iron')
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', elbow)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', fist)


PALM = [(-0.075, 0.07), (-0.075, -0.07), (0.035, -0.088), (0.082, -0.06), (0.086, 0.05), (0.045, 0.088)]
FINGERS = [(-14, 0.062, 0.12), (-2, 0.021, 0.135), (10, -0.02, 0.125), (22, -0.061, 0.1)]
RING_FINGER = 1


def finger(name, base, fan, palm_out, inward, length):
    knuckle = base + 0.55 * length * (fan + 0.05 * palm_out).normalized()
    mid = base + length * (fan + 0.12 * palm_out).normalized()
    curl = (fan + 0.7 * palm_out).normalized()
    joint_ = mid + 0.045 * curl
    tip = joint_ + 0.06 * (fan + 1.6 * palm_out).normalized()
    bent_tube(name, [base, knuckle, mid, joint_], [0.025, 0.026, 0.023, 0.02], [M['black'], M['iron']],
              [0, 0, 1], n=4, phase=45, side=inward, end=tip)
    return knuckle, mid


def ring_hand(shoulder=None, wrist=None):
    shoulder = L_SHOULDER if shoulder is None else shoulder
    wrist = L_WRIST if wrist is None else wrist
    ahead = (wrist - L_ELBOW).normalized()
    up = (V(0, 0, 1) - V(0, 0, 1).dot(ahead) * ahead).normalized()
    fingers = (ahead + 1.6 * up).normalized()
    palm_out = V(0, -1, 0)
    palm_out = (palm_out - palm_out.dot(fingers) * fingers).normalized()
    inward = palm_out.cross(fingers)
    palm = wrist + 0.075 * fingers
    arm('left', shoulder, L_ELBOW, wrist, palm + 0.08 * fingers)
    with bone('hand_l'):
        slab('palm', palm, (fingers, inward, palm_out), PALM, 0.036, 0.86, 'black')
        back = [palm + 0.82 * (f * fingers + i * inward) - 0.036 * palm_out for f, i in PALM]
        plate('gauntlet-plate', back, palm_out, 0.012, 'iron')
        for k, (spread, across, length) in enumerate(FINGERS):
            a = math.radians(spread)
            fan = math.cos(a) * fingers - math.sin(a) * inward
            base = palm + 0.06 * fingers + across * inward
            knuckle, mid = finger(f'finger-{k}', base, fan, palm_out, inward, length)
            rivet(f'knuckle-{k}', base - 0.022 * palm_out, -palm_out, 0.012, 'iron')
            if k == RING_FINGER:
                d = (knuckle - base).normalized()
                tube('the-ring', base + 0.03 * d, base + 0.058 * d, [(0, 0.037), (0.5, 0.041), (1, 0.037)], M['gold'],
                     n=8, phase=22.5)
        base = palm - 0.03 * fingers + 0.075 * inward
        mid = base + 0.1 * (inward + 0.8 * fingers).normalized()
        tip = mid + 0.09 * (fingers + 0.3 * inward + 1.0 * palm_out).normalized()
        joint_ = mid.lerp(tip, 0.4)
        bent_tube('thumb', [base, mid, joint_], [0.029, 0.026, 0.022], [M['black'], M['iron']], [0, 1], n=4,
                  phase=45, side=palm_out, end=tip)


SLIT_DIP = {0: 1.0, 1: 0.6, 2: 0.3, 3: 0.1}
SLIT_IN = {0: 1.0, 1: 1.0, 2: 1.0, 3: 1.0}
PROW = {0: 1.0, 1: 0.45, 2: 0.12}
CHEEK = {3: 0.6, 4: 1.0, 5: 0.5}
NAPE = {6: 0.0, 7: 1.0, 8: 1.0}
N_HELM = 16
HELM = [
    (1.565, 0.135, 0.135, 0.02, 0.0, 0.0, 0.0, 0.0, 0.0),
    (1.585, 0.146, 0.168, 0.005, 0.12, 0.0, 0.0, 0.0, 0.0),
    (1.6, 0.152, 0.174, 0.005, 0.135, 0.0, 0.0, 0.006, 0.0),
    (1.635, 0.159, 0.179, 0.003, 0.124, 0.0, 0.0, 0.01, 0.012),
    (1.641, 0.16, 0.18, 0.002, 0.122, 0.0, 0.0, 0.011, 0.0),
    (1.68, 0.168, 0.186, 0.0, 0.11, 0.0, 0.0, 0.016, 0.0),
    (1.745, 0.172, 0.19, 0.0, 0.09, 0.0, 0.03, 0.0, 0.0),
    (1.765, 0.168, 0.186, 0.0, 0.088, 0.032, 0.03, 0.0, 0.0),
    (1.792, 0.168, 0.186, 0.0, 0.094, 0.01, 0.03, 0.0, 0.0),
    (1.8, 0.176, 0.19, 0.0, 0.1, 0.0, 0.03, 0.0, 0.0),
    (1.822, 0.18, 0.198, 0.0, 0.118, 0.0, 0.022, 0.0, 0.0),
    (1.86, 0.186, 0.196, 0.0, 0.06, 0.0, 0.0, 0.0, 0.0),
    (1.9, 0.188, 0.188, 0.005, 0.03, 0.0, 0.0, 0.0, 0.0),
    (1.95, 0.16, 0.16, 0.01, 0.0, 0.0, 0.0, 0.0, 0.0),
    (1.985, 0.095, 0.095, 0.01, 0.0, 0.0, 0.0, 0.0, 0.0),
]
HELM_TOP = 2.0
BROW = 1.8
LIT_BAND = 7
CROWN_RIM = [(1.866, 0.0), (1.878, 0.012), (1.892, 0.0)]
CROWN_FOOT = 1.872
CROWN_TIPS = 1.89
AXIS = V(0, 0.01, 0)
SPIKE_REACH = 0.205
CROWN_SPIKES = [(0, 0.27), (24, 0.25), (-24, 0.25), (50, 0.23), (-50, 0.23), (78, 0.2), (-78, 0.2),
                (108, 0.15), (-108, 0.15)]
CROWN_POINTS = [(12, 0.1), (-12, 0.1), (37, 0.095), (-37, 0.095), (64, 0.085), (-64, 0.085), (93, 0.07),
                (-93, 0.07)]
CROWN_RIVETS = (135, 157.5, 180, 202.5, 225)
CHEEK_PLATE = [(1.15, 1.738), (3.3, 1.738), (3.7, 1.665), (2.2, 1.598), (1.05, 1.64)]
CHEEK_LIFT = (0.009, -0.004)
NECK = V(0, 0.02, 1.59)


def head(stretch=0.0, spikes=None):
    with bone('head'):
        helm(stretch)
        crown_of_spikes(stretch, CROWN_SPIKES if spikes is None else spikes)
    joint('neck', NECK)
    joint('crown', V(0, 0.01, HELM_TOP))


def column(i):
    i = i % N_HELM
    return min(i, N_HELM - i)


def weight(table, c):
    low = math.floor(c)
    t = c - low
    return (1 - t) * table.get(low, 0.0) + t * table.get(low + 1, 0.0)


def helm_point(i, z, rx, ry, cy, prow, inset, dip, hollow, nape):
    a = math.radians(-90 + 360 * i / N_HELM)
    c = column(i)
    p = V(rx * math.cos(a), cy + ry * math.sin(a), z - dip * weight(SLIT_DIP, c))
    p.y -= prow * weight(PROW, c)
    flat = V(p.x, p.y - cy, 0).normalized()
    p -= (inset * weight(SLIT_IN, c) + hollow * weight(CHEEK, c) - nape * weight(NAPE, c)) * flat
    return p


def tall(z, stretch):
    return z if z <= BROW else BROW + (z - BROW) * (1 + stretch)


def helm_rows(stretch):
    return [(tall(z, stretch), *rest) for z, *rest in HELM]


def helm_at(rows, i, z, lift):
    for low, high in zip(rows, rows[1:]):
        if low[0] <= z <= high[0]:
            t = (z - low[0]) / (high[0] - low[0])
            level = [p + (q - p) * t for p, q in zip(low, high)]
            p = helm_point(i, *level)
            out = V(p.x, p.y - level[3], 0).normalized()
            return p + lift * out, out
    raise ValueError(z)


def at_angle(angle):
    return (angle / 360 * N_HELM) % N_HELM


def helm(stretch):
    rows = helm_rows(stretch)
    rings = [[helm_point(i, *row) for i in range(N_HELM)] for row in rows]
    verts, faces, bands = loft(rings)
    face_mats = []
    for f, b in zip(faces, bands):
        lit = b == LIT_BAND and column(f[0]) in SLIT_DIP and column(f[1]) in SLIT_DIP
        face_mats.append(1 if lit else 0)
    apex, last = len(verts), (len(rows) - 1) * N_HELM
    verts.append(V(0, 0.01, tall(HELM_TOP, stretch)))
    faces += [(last + i, last + (i + 1) % N_HELM, apex) for i in range(N_HELM)]
    face_mats += [0] * N_HELM
    part('helm', verts, faces, [M['iron'], M['ember']], face_mats, inside=lambda c: V(0, 0.01, c.z))
    rim = [[helm_at(rows, i, tall(z, stretch), lift)[0] for i in range(N_HELM)] for z, lift in CROWN_RIM]
    verts, faces, _ = loft(rim)
    part('crown-rim', verts, faces, M['iron'], inside=lambda c: V(0, 0.01, c.z))
    for k, a in enumerate(CROWN_RIVETS):
        at, out = helm_at(rows, at_angle(a), tall(1.84, stretch), 0.0)
        rivet(f'crown-rivet-{k}', at, out, 0.012, 'black')
    for side, s in (('right', -1), ('left', 1)):
        cheek_plate(f'cheek-plate-{side}', rows, [(u if s > 0 else N_HELM - u, z) for u, z in CHEEK_PLATE])


def cheek_plate(name, rows, outline):
    outer, inner = ([helm_at(rows, u, z, lift)[0] for u, z in outline] for lift in CHEEK_LIFT)
    out = sum(outer, Vector()) - sum(inner, Vector())
    if newell(outer).dot(out) < 0:
        outer, inner = outer[::-1], inner[::-1]
    k = len(outline)
    faces = [tuple(range(k)), tuple(range(2 * k - 1, k - 1, -1))]
    faces += [(i, k + i, k + (i + 1) % k, (i + 1) % k) for i in range(k)]
    part(name, outer + inner, faces, M['iron'])


def crown_of_spikes(stretch, spikes):
    rows = helm_rows(stretch)
    for k, (angle, height) in enumerate(spikes):
        foot, out = helm_at(rows, at_angle(angle), tall(CROWN_FOOT, stretch), -0.004)
        across = V(0, 0, 1).cross(out)
        top = tall(CROWN_TIPS, stretch) + height
        reach = max(SPIKE_REACH + 0.08 * height, (foot - AXIS).xy.length - 0.02)
        tip = AXIS + V(0, 0, top) + reach * out
        spike(f'crown-spike-{k}', foot, tip, 0.04, 'iron', (0.008 + 0.02 * height) * out, across, 0.55)
    for k, (angle, height) in enumerate(CROWN_POINTS):
        foot, out = helm_at(rows, at_angle(angle), tall(1.884, stretch), -0.002)
        tip = foot + V(0, 0, height) + 0.025 * out
        cone(f'crown-point-{k}', foot, tip, 0.022, M['iron'], n=4, phase=45, back=None)


PAULDRON = [(-0.08, 0.243), (-0.06, 0.256), (0.012, 0.243), (0.028, 0.212), (0.034, 0.215), (0.085, 0.204),
            (0.1, 0.168), (0.105, 0.17), (0.15, 0.13)]
PAULDRON_BANDS = [0, 0, 1, 0, 0, 1, 0, 0]
PAULDRON_DAG = 0.03
PAULDRON_TOP = 0.19
PAULDRON_SPIKES = [(-60, 0.24), (-20, 0.33), (20, 0.33), (60, 0.24)]
PAULDRON_RIVETS = [(1, 2, (0, 2, 4)), (4, 5, (1, 3))]
N_PAULDRON = 12


def pauldron(side, s, centre=None, axis=None, size=1.0, spikes=None):
    centre = V(s * 0.38, 0.02, 1.43) if centre is None else centre
    axis = V(s * 0.42, 0, 1).normalized() if axis is None else axis.normalized()
    stations = [(t * size, r * size) for t, r in PAULDRON]
    rings = segment(centre, centre + axis, stations, N_PAULDRON, 15, 0.88)
    for i in range(0 if s > 0 else 1, N_PAULDRON, 2):
        rings[0][i] = rings[0][i] - PAULDRON_DAG * size * axis
    verts, faces, bands = loft(rings)
    face_mats = [PAULDRON_BANDS[b] for b in bands]
    apex, last = len(verts), (len(stations) - 1) * N_PAULDRON
    verts.append(centre + PAULDRON_TOP * size * axis)
    faces += [(last + i, last + (i + 1) % N_PAULDRON, apex) for i in range(N_PAULDRON)]
    face_mats += [0] * N_PAULDRON
    with bone('spine'):
        part(f'pauldron-{side}', verts, faces, [M['iron'], M['team']], face_mats, inside=centre)
        for low, high, columns in PAULDRON_RIVETS:
            for c in columns:
                c = c if s > 0 else (N_PAULDRON // 2 - 1 - c) % N_PAULDRON
                at = rings[low][c].lerp(rings[high][c], 0.5)
                rivet(f'pauldron-rivet-{side}-{low}-{c}', at, at - (centre + (at - centre).dot(axis) * axis), 0.012)
        out = V(s, 0, 0)
        forward = V(0, -1, 0)
        top = centre + 0.13 * size * axis
        for k, (angle, length) in enumerate(PAULDRON_SPIKES if spikes is None else spikes):
            a = math.radians(angle)
            towards = math.cos(a) * out + math.sin(a) * forward
            foot = top + 0.1 * size * towards
            way = (V(0, 0, 1.0) + 0.7 * towards + 0.2 * V(0, 1, 0)).normalized()
            tip = foot + length * way
            spike(f'pauldron-spike-{side}-{k}', foot - 0.02 * way, tip, 0.05, 'black', 0.025 * length * towards,
                  towards.cross(V(0, 0, 1)), 0.5)


HAFT = V(-0.1, -0.1, 1.0).normalized()
HEAD = 0.62
CORE = [(-0.21, 0.05), (-0.14, 0.094), (-0.1, 0.102), (0.1, 0.102), (0.14, 0.094), (0.2, 0.058)]
FLANGE = [(-0.2, 0.045), (-0.13, 0.155), (-0.075, 0.148), (-0.005, 0.208), (0.062, 0.232), (0.12, 0.168), (0.2, 0.045)]
FLANGE_THICK = [0.026, 0.012, 0.016, 0.01, 0.006, 0.012, 0.026]
BANDS = [(0.17, 0.21), (0.47, 0.51)]


def mace(arm_points=None, haft=None):
    shoulder, elbow, wrist, fist = (R_SHOULDER, R_ELBOW, R_WRIST, R_FIST) if arm_points is None else arm_points
    d = HAFT if haft is None else haft.normalized()
    ahead = (wrist - elbow).normalized()
    arm('right', shoulder, elbow, wrist, fist + 0.07 * ahead)
    with bone('hand_r'):
        mace_parts(fist, d, ahead)
    tip = fist + 1.0 * d
    hold('r', fist, tip, tip + V(0, -0.1, 0))


def mace_parts(grip, d, ahead):
    tube('haft', grip - 0.17 * d, grip + HEAD * d, [(0, 0.036), (1, 0.034)], M['black'], n=8, phase=22.5)
    for k, (low, high) in enumerate(BANDS):
        tube(f'haft-band-{k}', grip + low * d, grip + high * d, [(0, 0.044), (1, 0.044)], M['iron'], n=8)
    tube('collar', grip + 0.33 * d, grip + 0.4 * d, [(0, 0.05), (0.5, 0.056), (1, 0.05)], M['trim'], n=8)
    tube('pommel', grip - 0.14 * d, grip - 0.22 * d, [(0, 0.04), (0.4, 0.058), (1, 0.046)], M['trim'], n=8)
    cone('pommel-spike', grip - 0.21 * d, grip - 0.31 * d, 0.04, M['iron'], n=4, back=None)

    head = grip + HEAD * d
    rings = segment(head, head + d, CORE, 8, 22.5)
    verts, faces, _ = loft(rings)
    bottom = len(verts)
    verts.append(head - 0.25 * d)
    faces += [(i, (i + 1) % 8, bottom) for i in range(8)]
    last = (len(CORE) - 1) * 8
    faces.append(tuple(range(last, last + 8)))
    part('mace-core', verts, faces, M['iron'], inside=head)
    spike('mace-spike', head + 0.17 * d, head + 0.42 * d, 0.05, 'iron', side=d.cross(V(0, 0, 1)), flat=1.0)

    u = d.cross(V(0, 0, 1)).normalized()
    v = d.cross(u)
    for k in range(6):
        a = math.radians(60 * k)
        out = math.cos(a) * u + math.sin(a) * v
        outline = [head + along * d + r * out for along, r in FLANGE]
        plate(f'flange-{k}', outline, d.cross(out), FLANGE_THICK, 'iron')
        between = math.cos(a + math.pi / 6) * u + math.sin(a + math.pi / 6) * v
        cone(f'mace-stud-{k}', head + 0.085 * between, head + 0.155 * between, 0.03, M['black'], n=4, back=None)

    fist(grip, d, ahead)


FIST = [(-0.072, -0.07), (0.04, -0.08), (0.076, -0.034), (0.072, 0.052), (0.026, 0.07), (-0.072, 0.064)]
FIST_HALF = 0.078
KNUCKLES = (-0.054, -0.018, 0.018, 0.054)
KNUCKLE = (0.012, 0.016, 0.034)
GAUNTLET = [(-0.075, -0.066), (0.035, -0.074), (0.07, -0.03), (0.066, 0.05), (0.03, 0.072), (-0.075, 0.066)]


def fist(grip, d, ahead):
    up = (d - d.dot(ahead) * ahead).normalized()
    across = ahead.cross(up)
    if across.x * grip.x > 0:
        across = -across
    rings = [[grip + h * up + a * ahead + p * across for a, p in FIST] for h in (-FIST_HALF, FIST_HALF)]
    verts, faces, _ = loft(rings)
    faces += [(0, 1, 2, 3, 4, 5), (6, 7, 8, 9, 10, 11)]
    part('fist', verts, faces, M['black'], inside=grip)
    for k, h in enumerate(KNUCKLES):
        at = grip + h * up + 0.082 * ahead - 0.03 * across
        box(f'knuckle-plate-{k}', at, [ahead, up, across], KNUCKLE, M['iron'], 0.7)
    outline = [grip + a * ahead + u * up - 0.082 * across for a, u in GAUNTLET]
    plate('gauntlet-back', outline, -across, 0.012, 'iron')
    base = grip - 0.035 * ahead + 0.058 * across + 0.05 * up
    end = grip + 0.05 * ahead + 0.068 * across + 0.068 * up
    tube('thumb-right', base, end, [(0, 0.024), (1, 0.019)], M['black'], n=4, phase=45)
    cone('thumb-claw', end - 0.005 * (end - base).normalized(), end + 0.03 * ahead + 0.012 * up, 0.019, M['iron'],
         n=4, phase=45, back=None)


CLIPS = fit({
    'move': ('run', {'heavy': 0.6, 'stride': 0.4, 'lift': 0.2, 'lean': 8.0, 'off': 'high'}),
    'attack': forward_strike,
    'cast': ('reap', {'turn': 55.0, 'begin': 1.0}),
    'stun': ('dazed', {'seconds': 1.4, 'low': 0.3, 'off_low': 0.7}),
    'death': ('knees', {'dropped': True, 'behind': 0.0, 'slump': 0.8, 'back': 0.15}),
}, between=True)


RIG = Rig(kind='large', clips=CLIPS)


def armour(ring_arm=None, crown=None, mantle=None):
    torso()
    ring_hand(*(ring_arm or ()))
    head(*(crown or ()))
    for side, s in (('right', -1), ('left', 1)):
        pauldron(side, s, **(mantle(s) if mantle is not None else {}))


def build(haute=None, raised=None, ring_arm=None, crown=None, mantle=None):
    reset()
    make_materials()
    leg('right', R_FOOT, R_YAW)
    leg('left', L_FOOT, L_YAW)
    skirt()
    lower = set(bpy.context.scene.objects)
    armour(ring_arm, crown, mantle)
    mace(*(raised or ()))
    if haute is not None:
        haute()
    upper = [o for o in bpy.context.scene.objects if o not in lower]
    for o in upper:
        o.data.transform(Matrix.Translation(V(0, 0, LIFT)))
    lean(upper, V(0, 0, 1.0 + LIFT), 3)
    return RIG


def main():
    finish('sauron', budget=LARGE_BUDGET, rig=build())


if __name__ == '__main__':
    main()
