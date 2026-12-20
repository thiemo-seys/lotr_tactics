import math
import os
import sys

from mathutils import Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from clips import EASES, HEX_SPACING, Keys, degrees_of, wave
from footwork import stride_length
from kit import (
    LARGE_BUDGET,
    V,
    bent_tube,
    bone,
    cone,
    finish,
    loft,
    material,
    nearest_on_polyline,
    part,
    reset,
    team_material,
    trim_material,
    wind,
)
from rig import FPS, Clip, Rig, aligning, joint, turn_of, two_bone

CHITIN = 0x1E1915
LEG = 0x2B231D
KNOB = 0x3C3128
HIDE = 0x151210
LIVID = 0x5C5849
FANG = 0x9E8F72
STING = 0x342920
EYE = 0xE2EBA8
EYE_GLOW = 0xB5C85A

M = {}


def make_materials():
    M.update(
        team=team_material(),
        chitin=material('chitin', CHITIN, roughness=0.45),
        leg=material('leg', LEG, roughness=0.5),
        knob=material('knob', KNOB, roughness=0.5),
        hide=material('hide', HIDE, roughness=0.35),
        livid=material('livid', LIVID, roughness=0.6),
        fang=material('fang', FANG, roughness=0.5),
        sting=material('sting', STING, roughness=0.4),
        eyes=material('shelob-eyes', EYE, roughness=0.3, emission=EYE_GLOW, emission_strength=1.1),
        trim=trim_material(),
    )


def ring(y, rx, rz, cz, n, phase=0.0):
    return [V(rx * math.cos(a), y, cz + rz * math.sin(a))
            for a in (math.radians(phase) + math.tau * i / n for i in range(n))]


def hull(name, rows, front, back, mats, paint=None, n=8, phase=0.0):
    rings = [ring(y, rx, rz, cz, n, phase) for y, rx, rz, cz in rows]
    verts, faces, bands = loft(rings)
    face_mats = [paint(b, k % n) if paint else 0 for k, b in enumerate(bands)]
    first, last = len(verts), len(verts) + 1
    verts += [Vector(front), Vector(back)]
    end = (len(rows) - 1) * n
    for i in range(n):
        faces.append((i, (i + 1) % n, first))
        face_mats.append(paint(-1, i) if paint else 0)
        faces.append((end + i, end + (i + 1) % n, last))
        face_mats.append(paint(len(rows) - 1, i) if paint else 0)
    axis = nearest_on_polyline([Vector(front)] + [V(0, y, cz) for y, _, _, cz in rows] + [Vector(back)])
    faces = wind(verts, faces, inside=axis)
    return part(name, verts, faces, mats, face_mats)


BODY = [
    (-0.53, 0.07, 0.06, 0.58),
    (-0.46, 0.15, 0.12, 0.58),
    (-0.34, 0.21, 0.15, 0.55),
    (-0.18, 0.22, 0.14, 0.52),
    (-0.05, 0.16, 0.11, 0.52),
    (0.04, 0.07, 0.06, 0.54),
]
BODY_FRONT, BODY_BACK = V(0, -0.555, 0.585), V(0, 0.065, 0.54)
THORAX = V(0, 0.0, 0.55)
BROW = V(0, -0.5, 0.63)

EYES = [
    (V(0.048, -0.538, 0.612), V(0.35, -1, 0.35), 0.03, 4),
    (V(0.105, -0.49, 0.648), V(0.9, -0.8, 0.5), 0.018, 3),
    (V(0.038, -0.505, 0.672), V(0.15, -0.7, 0.9), 0.019, 3),
    (V(0.098, -0.43, 0.69), V(0.5, -0.4, 1), 0.016, 3),
]


def fore_body():
    hull('fore-body', BODY, BODY_FRONT, BODY_BACK, [M['chitin']])
    for i, (c, look, r, k) in enumerate(EYES):
        for s in (1, -1):
            centre = V(s * c.x, c.y, c.z)
            nrm = V(s * look.x, look.y, look.z).normalized()
            u = nrm.orthogonal().normalized()
            w = nrm.cross(u)
            base = [centre - 0.004 * nrm + r * (math.cos(a) * u + math.sin(a) * w)
                    for a in (math.tau * j / k for j in range(k))]
            apex = centre + 0.55 * r * nrm
            part(f'eye-{i}-{s}', base + [apex], [(j, (j + 1) % k, k) for j in range(k)], M['eyes'],
                 inside=centre - 0.05 * nrm)
    joint('thorax', THORAX)
    joint('brow', BROW)


FANGS = [V(0.055, -0.50, 0.50), V(0.066, -0.585, 0.42), V(0.042, -0.595, 0.31)]
FANG_TIP = V(0.022, -0.565, 0.235)


def fangs():
    for s, side in ((1, 'l'), (-1, 'r')):
        points = [V(s * p.x, p.y, p.z) for p in FANGS]
        tip = V(s * FANG_TIP.x, FANG_TIP.y, FANG_TIP.z)
        with bone(f'fang_{side}'):
            bent_tube(f'fang-{side}', points, [0.05, 0.036, 0.022], [M['chitin'], M['fang']], band_mats=[0, 1],
                      n=5, end=tip)
        joint(f'fang_base_{side}', points[0])
        joint(f'fang_tip_{side}', tip)


ABDOMEN = [
    (0.02, 0.10, 0.08, 0.57),
    (0.10, 0.29, 0.24, 0.63),
    (0.23, 0.41, 0.34, 0.67),
    (0.38, 0.44, 0.36, 0.67),
    (0.52, 0.40, 0.32, 0.64),
    (0.62, 0.29, 0.23, 0.59),
    (0.69, 0.15, 0.12, 0.55),
]
ABDOMEN_FRONT, ABDOMEN_TIP = V(0, -0.02, 0.57), V(0, 0.73, 0.53)
ABDOMEN_SIDES = 10
ABDOMEN_PHASE = 72
PEDICEL = V(0, 0.03, 0.6)
MARKS = {
    'team': {(1, 9), (1, 1), (2, 0), (3, 9), (3, 0), (3, 1), (4, 0)},
    'livid': {(1, 0), (2, 2), (2, 8), (3, 3), (3, 7), (4, 2), (4, 8), (5, 0), (2, 4), (4, 6)},
}
STING_LINE = [V(0, 0.62, 0.56), V(0, 0.72, 0.51), V(0, 0.775, 0.43)]
STING_POINT = V(0, 0.775, 0.34)


def abdomen():
    def paint(band, face):
        for k, name in enumerate(('team', 'livid'), 1):
            if (band, face) in MARKS[name]:
                return k
        return 0

    hull('abdomen', ABDOMEN, ABDOMEN_FRONT, ABDOMEN_TIP, [M['hide'], M['team'], M['livid']], paint,
         n=ABDOMEN_SIDES, phase=ABDOMEN_PHASE)
    joint('pedicel', PEDICEL)
    joint('sting_base', STING_LINE[0])


def sting():
    bent_tube('sting', STING_LINE, [0.06, 0.045, 0.03], [M['sting'], M['fang']], band_mats=[0, 1], n=5,
              end=STING_POINT)
    joint('sting_tip', STING_POINT)


LEGS = {
    1: (32, V(0.11, -0.40, 0.54), 1.30, 0.84, 0.3),
    2: (68, V(0.16, -0.31, 0.54), 1.40, 0.86, 0.32),
    3: (108, V(0.17, -0.20, 0.54), 1.33, 0.86, 0.32),
    4: (134, V(0.13, -0.10, 0.54), 1.20, 0.82, 0.3),
}
KNEE, ANKLE = 0.56, 0.9
SIDES = (('l', 1), ('r', -1))
LEG_SIDES = 5


def leg_joints(n, s):
    angle, hip, knee_z, reach, ankle_z = LEGS[n]
    a = math.radians(angle)
    hip = V(s * hip.x, hip.y, hip.z)
    claw = V(s * reach * math.sin(a), -reach * math.cos(a), 0)
    out = V(claw.x - hip.x, claw.y - hip.y, 0)
    knee = V(hip.x + KNEE * out.x, hip.y + KNEE * out.y, knee_z)
    ankle = V(hip.x + ANKLE * out.x, hip.y + ANKLE * out.y, ankle_z)
    return hip, knee, ankle, claw


def leg(n, side, s):
    hip, knee, ankle, claw = leg_joints(n, s)
    out = V(claw.x - hip.x, claw.y - hip.y, 0).normalized()
    with bone(f'leg_{n}_1_{side}'):
        points = [hip, hip.lerp(knee, 0.5) - 0.03 * out + V(0, 0, 0.03), hip.lerp(knee, 0.86), knee]
        peak = knee + 0.07 * (knee - points[2]).normalized() + V(0, 0, 0.03)
        bent_tube(f'femur-{n}-{side}', points, [0.05, 0.046, 0.064, 0.078], [M['leg'], M['team']],
                  band_mats=[0, 0, 1], n=LEG_SIDES, phase=18 * s, end=peak)
    with bone(f'leg_{n}_2_{side}'):
        points = [knee, knee.lerp(ankle, 0.1), knee.lerp(ankle, 0.5) + 0.06 * out, knee.lerp(ankle, 0.92), ankle]
        bent_tube(f'tibia-{n}-{side}', points, [0.06, 0.054, 0.04, 0.048, 0.05],
                  [M['knob'], M['leg']], band_mats=[0, 1, 1, 0], n=LEG_SIDES, phase=18 * s,
                  start=knee + 0.015 * (knee - points[1]).normalized())
        way = (ankle - knee).normalized()
        across = way.cross(V(0, 0, 1)).normalized() * s
        if across.dot(out) < 0:
            across = -across
        for k, t in enumerate((0.3, 0.62)):
            base = knee.lerp(ankle, t) + 0.06 * out * (1 - abs(t - 0.5) / 0.5)
            tip = base + 0.075 * (0.8 * across + 0.2 * way + V(0, 0, 0.25)).normalized()
            cone(f'spine-{n}-{side}-{k}', base - 0.012 * across, tip, 0.016, M['leg'], n=3, back=None)
    with bone(f'leg_{n}_3_{side}'):
        points = [ankle, ankle.lerp(claw, 0.55), ankle.lerp(claw, 0.84)]
        bent_tube(f'foot-{n}-{side}', points, [0.048, 0.034, 0.026], M['leg'], n=LEG_SIDES, phase=18 * s)
        bend = 0.03 * out
        cone(f'claw-{n}-{side}', points[-1], claw + bend * 0.3, 0.027, M['trim'], n=LEG_SIDES, phase=18 * s,
             back=None)
    for k, at in enumerate((hip, knee, ankle, claw)):
        joint(f'leg_{n}_{side}_{k}', at)


def legs():
    for n in LEGS:
        for side, s in SIDES:
            leg(n, side, s)


def bones():
    out = {
        'body': ('root', 'thorax', 'brow'),
        'fang_l': ('body', 'fang_base_l', 'fang_tip_l'),
        'fang_r': ('body', 'fang_base_r', 'fang_tip_r'),
        'abdomen': ('body', 'pedicel', 'sting_base'),
        'sting': ('abdomen', 'sting_base', 'sting_tip'),
    }
    for n in LEGS:
        for side, _ in SIDES:
            for k in (1, 2, 3):
                parent = 'body' if k == 1 else f'leg_{n}_{k - 1}_{side}'
                out[f'leg_{n}_{k}_{side}'] = (parent, f'leg_{n}_{side}_{k - 1}', f'leg_{n}_{side}_{k}')
    return out


LEG_IDS = [(n, side) for n in LEGS for side, _ in SIDES]
TURNS = ('body', 'abdomen', 'sting', 'fang_l', 'fang_r')
MOVES = ('body_at', 'abdomen_at')


class Legs:
    def __init__(self, rig):
        self.rest = {}
        for n, side in LEG_IDS:
            hip, knee, ankle, claw = (rig.joint(f'leg_{n}_{side}_{k}') for k in range(4))
            hinge = (knee - hip).cross(ankle - knee).normalized()
            line = (ankle - hip).normalized()
            pole = (knee - hip) - (knee - hip).dot(line) * line
            self.rest[(n, side)] = (hip, knee, ankle, claw, hinge, pole.normalized())


_LEGS = {}


def measured(rig):
    if id(rig) not in _LEGS:
        _LEGS[id(rig)] = Legs(rig)
    return _LEGS[id(rig)]


def resolved(rig, pose):
    out = {name: tuple(pose.get(name, (0, 0, 0))) for name in TURNS + MOVES}
    for n, side in LEG_IDS:
        _, _, ankle0, claw0, _, pole = measured(rig).rest[(n, side)]
        claw = pose.get(('claw_at', n, side))
        if claw is None:
            claw = claw0 + V(*pose.get(('claw', n, side), (0, 0, 0)))
        sole = pose.get(('sole', n, side))
        if sole is None:
            sole = turn_of(pose.get(('foot', n, side), (0, 0, 0))) @ (claw0 - ankle0).normalized()
        out[('claw_at', n, side)] = tuple(claw)
        out[('sole', n, side)] = tuple(Vector(sole).normalized())
        out[('knee', n, side)] = tuple(pose.get(('knee', n, side), pole))
    return out


def channels(rig, pose):
    pose = resolved(rig, pose) if ('claw_at', 1, 'l') not in pose else pose
    ch = {name: V(*pose[name]) for name in TURNS + MOVES}
    body = rig.solve({'body': ch['body'], 'body_at': ch['body_at']})['body']
    rest = measured(rig).rest
    for n, side in LEG_IDS:
        hip0, knee0, ankle0, claw0, hinge, _ = rest[(n, side)]
        claw = V(*pose[('claw_at', n, side)])
        ankle = claw - (claw0 - ankle0).length * V(*pose[('sole', n, side)]).normalized()
        hip = body(hip0)
        knee, end = two_bone(hip, ankle, (knee0 - hip0).length, (ankle0 - knee0).length,
                             V(*pose[('knee', n, side)]))
        bent = (knee - hip).cross(end - knee)
        bent = bent.normalized() if bent.length > 1e-9 else body.turn @ hinge
        femur = aligning(knee0 - hip0, hinge, knee - hip, bent)
        tibia = aligning(ankle0 - knee0, hinge, end - knee, bent)
        sole = aligning(claw0 - ankle0, hinge, claw - end, bent)
        ch[f'leg_{n}_1_{side}'] = degrees_of(body.turn.inverted() @ femur)
        ch[f'leg_{n}_2_{side}'] = degrees_of(femur.inverted() @ tibia)
        ch[f'leg_{n}_3_{side}'] = degrees_of(tibia.inverted() @ sole)
    return ch


def mixed(a, b, u):
    return {key: tuple(x + (y - x) * u for x, y in zip(a[key], b[key])) for key in a}


def keyed(rig, keys, adjust=None):
    keys = [(f, ease, resolved(rig, pose)) for f, ease, pose in keys]

    def at(f):
        pose = dict(keys[0][2] if f <= keys[0][0] else keys[-1][2])
        for (f0, _, p0), (f1, ease, p1) in zip(keys, keys[1:]):
            if f0 <= f <= f1:
                pose = mixed(p0, p1, EASES[ease]((f - f0) / (f1 - f0)))
                break
        if adjust:
            adjust(f, pose)
        return channels(rig, pose)

    return at


def legs_set(pose, legs, claw=None, foot=None):
    out = dict(pose)
    for n, side in legs:
        s = 1 if side == 'l' else -1
        if claw is not None:
            out[('claw', n, side)] = (s * claw[0], claw[1], claw[2])
        if foot is not None:
            out[('foot', n, side)] = (foot[0], s * foot[1], s * foot[2])
    return out


def fangs_open(pose, yaw, pitch=0.0):
    return {**pose, 'fang_l': (pitch, 0, yaw), 'fang_r': (pitch, 0, -yaw)}


def both(n):
    return [(n, 'l'), (n, 'r')]


FORE = both(1)


def out_of(n, side, r):
    a = math.radians(LEGS[n][0])
    s = 1 if side == 'l' else -1
    way = V(s * math.sin(a), -math.cos(a), 0)
    return r * way, way


def idle(rig):
    n = round(2.4 * FPS)
    order = [(1, 'l'), (3, 'r'), (2, 'l'), (4, 'r'), (1, 'r'), (3, 'l'), (2, 'r'), (4, 'l')]
    span = n // len(order)

    def pose(f):
        p = {
            'body': (1.5 * wave(f, n, 2, 0.1), 1.2 * wave(f, n, 1, 0.3), 5 * wave(f, n, 1)),
            'body_at': (0, 0, -0.04 + 0.008 * wave(f, n, 2)),
            'abdomen': (-2 + 2.5 * wave(f, n, 3), 0, -3 * wave(f, n, 1, 0.15)),
            'abdomen_at': (0, 0, 0.01 * wave(f, n, 3, 0.25)),
            'sting': (3 * wave(f, n, 3, 0.4), 0, 0),
        }
        p = fangs_open(p, 4 + 5 * wave(f, n, 4), 3 * wave(f, n, 4, 0.25))
        for i, (leg_n, side) in enumerate(order):
            u = ((f - i * span) % n) / span
            lift = math.sin(math.pi * u) if u < 1 else 0.0
            s = 1 if side == 'l' else -1
            if leg_n == 1:
                p[('claw', leg_n, side)] = (s * -0.03 * lift, -0.04 * lift, 0.11 * lift)
                p[('foot', leg_n, side)] = (-25 * lift, 0, 0)
            else:
                p[('claw', leg_n, side)] = (0, 0, 0.05 * lift)
        return channels(rig, p)

    return Clip(n, pose, loop=True)


def move(rig):
    n = round(0.8 * FPS)
    first = {(1, 'l'), (3, 'l'), (2, 'r'), (4, 'r')}
    duty = 1 / 3
    reach = HEX_SPACING * duty / 4
    rest = measured(rig).rest

    def pose(f):
        p = {
            'body': (0, 2.5 * wave(f, n, 2, 0.1), 2 * wave(f, n, 2)),
            'body_at': (0, 0, -0.05 - 0.018 * wave(f, n, 4, -0.05)),
            'abdomen': (-2 + 3 * wave(f, n, 4, -0.2), 0, -4 * wave(f, n, 2, -0.1)),
            'sting': (3 * wave(f, n, 4, -0.35), 0, 0),
        }
        p = fangs_open(p, 3, 0)
        for leg_n, side in LEG_IDS:
            claw = rest[(leg_n, side)][3]
            v = (2 * f / n + (0 if (leg_n, side) in first else 0.5) - (leg_n - 1) / 12) % 1
            if v < duty:
                dy = -reach + HEX_SPACING * v / 2
                dz = 0.0
            else:
                k = (v - duty) / (1 - duty)
                dy = reach * (1 - 2 * EASES['smooth'](k))
                dz = (0.1 if leg_n in (1, 4) else 0.08) * math.sin(math.pi * k)
            dx = (0.055 if leg_n == 4 else -0.09) * claw.x
            p[('claw', leg_n, side)] = (dx, dy - 0.16 * claw.y, dz + 0.001)
            p[('foot', leg_n, side)] = (-130 * dz, 0, 0)
        return channels(rig, p)

    return Clip(n, pose, loop=True)


def attack(rig):
    t = rig.timing.strike
    n = round(0.67 * FPS)
    reared = fangs_open({'body': (-12, 0, 0), 'body_at': (0, 0, 0.1), 'abdomen': (6, 0, 0)}, 22, -15)
    reared = legs_set(reared, FORE, claw=(-0.14, -0.02, 0.42), foot=(-70, 0, 0))
    reared = legs_set(reared, both(2), claw=(-0.03, -0.02, 0.1), foot=(-20, 0, 0))
    high = fangs_open({'body': (-17, 0, 0), 'body_at': (0, 0, 0.14), 'abdomen': (8, 0, 0)}, 30, -22)
    high = legs_set(high, FORE, claw=(-0.15, -0.0, 0.55), foot=(-90, 0, 0))
    high = legs_set(high, both(2), claw=(-0.03, -0.02, 0.12), foot=(-22, 0, 0))
    strike = fangs_open({'body': (15, 0, 0), 'body_at': (0, -0.24, -0.04), 'abdomen': (-6, 0, 0)}, -8, -12)
    strike = legs_set(strike, FORE, claw=(-0.06, -0.2, 0.004), foot=(10, 0, 0))
    strike = legs_set(strike, both(2), claw=(0, -0.1, 0))
    follow = fangs_open({'body': (11, 0, 0), 'body_at': (0, -0.2, -0.05), 'abdomen': (-4, 0, 0)}, -6, -6)
    follow = legs_set(follow, FORE, claw=(-0.06, -0.19, 0))
    follow = legs_set(follow, both(2), claw=(0, -0.08, 0))
    keys = [(0, 'smooth', {}), (t - 4, 'smooth', reared), (t - 3, 'out', high),
            (t, 'in', strike), (t + 4, 'out', follow),
            (n, 'smooth', {})]
    stride = stride_length(rig)
    retreat = [stride * EASES['smooth'](i / 7) for i in range(4)]
    still = V(0, 0, 0)
    k = Keys()
    k.key(-4, rear=still, brace=still)
    k.key(-3, brace=V(-0.02, 0.03, 0.075))
    k.key(-2, brace=V(-0.04, -0.07, 0.002))
    k.key(-1, brace=V(-0.04, stride / 2 - stride * EASES['smooth'](1 / 4) - 0.07, 0.002))
    k.key(0, brace=V(-0.02, 0.07, 0.085))
    k.key(1, brace=still)
    k.key(5, brace=still)
    k.key(6, brace=V(-0.02, 0.03, 0.06))
    k.key(7, brace=V(-0.04, 0.1, 0.002))
    k.key(8, brace=V(-0.04, 0.1 + retreat[1] - retreat[2], 0.002))
    k.key(10, brace=V(-0.05, 0.08, 0.1))
    k.key(12, brace=V(0, retreat[1], 0))
    k.key(13, brace=still)
    k.key(-3, rear=V(0, stride * EASES['smooth'](1 / 4), 0))
    k.key(-2, rear=V(0, 0.08, 0.09))
    k.key(-1, rear=V(0, 0.03, 0.065))
    k.key(0, rear=still, fore=V(-0.06, -0.2, 0.004), middle=V(0, -0.1, 0))
    k.key(5, rear=still, middle=V(0, -0.1, 0))
    k.key(6, fore=V(-0.06, -0.2, 0.004))
    k.key(7, fore=V(-0.06, -0.2 - retreat[1], 0.004), middle=V(-0.02, 0, 0.1))
    k.key(8, fore=V(-0.06, -0.22, 0.1), rear=V(-0.04, 0.09, 0.11))
    k.key(9, middle=V(-0.04, stride / 2 - retreat[3], 0.002))
    k.key(10, fore=V(-0.03, -0.07, 0.13), middle=V(-0.04, retreat[3] - stride / 2, 0.002))
    k.key(11, rear=V(0, retreat[2], 0))
    k.key(12, middle=V(-0.03, 0, 0.08), rear=V(0, retreat[1], 0))
    k.key(13, fore=still, middle=still, rear=still)

    def transfer(f, pose):
        offset = k(f - t)
        for leg, side in LEG_IDS:
            group = ('fore', 'middle', 'brace', 'rear')[leg - 1]
            if leg < 3 and f < t:
                continue
            x, y, z = offset[group]
            claw = measured(rig).rest[(leg, side)][3]
            pose[('claw_at', leg, side)] = claw + V(x if side == 'l' else -x, y, z)

    return Clip(n, keyed(rig, keys, transfer), marks={'strike': t})


def reared_legs(p, lift=1.0):
    p.update(legs_set({}, FORE, claw=(-0.12, 0.02, 0.62 * lift), foot=(-105 * lift, 0, 0)))
    p.update(legs_set({}, both(2), claw=(-0.16, -0.06, 0.48 * lift), foot=(-75 * lift, 0, 0)))
    for side, s in SIDES:
        p[('knee', 1, side)] = (-s * 0.12, 0.35, 1)
        p[('knee', 2, side)] = (-s * 0.3, 0, 1)
    return p


def cast(rig):
    h = rig.timing.release
    n = 28
    gather = reared_legs(fangs_open({'body': (-8, 0, 0), 'body_at': (0, 0.02, 0.06), 'abdomen': (8, 0, 0)}, 8), 0.3)
    rear = fangs_open({'body': (-40, 0, 0), 'body_at': (0, 0.02, 0.2), 'abdomen': (24, 0, 0),
                       'sting': (-20, 0, 0)}, 26, -10)
    curl = fangs_open({'body': (-44, 0, 0), 'body_at': (0, -0.02, 0.22), 'abdomen': (-52, 0, 0),
                       'sting': (-60, 0, 0)}, 30, -14)
    thrust = fangs_open({'body': (-34, 0, 0), 'body_at': (0, -0.24, 0.18), 'abdomen': (-122, 0, 0),
                         'sting': (-45, 0, 0)}, 24, -10)
    back = fangs_open({'body': (-30, 0, 0), 'body_at': (0, -0.08, 0.2), 'abdomen': (20, 0, 0),
                       'sting': (-10, 0, 0)}, 14, -4)
    for p, lift in ((rear, 1.0), (curl, 1.05), (thrust, 0.95), (back, 0.7)):
        reared_legs(p, lift)
    thrust.update(legs_set({}, FORE, claw=(0.08, -0.02, 0.6), foot=(-100, 0, 0)))
    keys = [(0, 'smooth', gather), (h - 7, 'smooth', rear), (h - 2, 'smooth', curl), (h, 'in', thrust),
            (h + 4, 'out', thrust), (h + 9, 'smooth', back), (n, 'smooth', {})]
    return Clip(n, keyed(rig, keys), marks={'height': h})


def stun(rig):
    n = round(1.2 * FPS)

    def pose(f):
        p = {
            'body': (4 + 2 * wave(f, n, 1, 0.25), 6 * wave(f, n, 1), 4 * wave(f, n, 1, 0.1)),
            'body_at': (0.03 * wave(f, n, 1), 0, -0.13 + 0.012 * wave(f, n, 2)),
            'abdomen': (-10 + 2 * wave(f, n, 2), -4 * wave(f, n, 1, 0.2), 0),
            'sting': (-8, 0, 0),
        }
        return channels(rig, fangs_open(p, 12 + 2 * wave(f, n, 2), 8))

    return Clip(n, pose, loop=True)


def death(rig):
    n = round(0.5 * FPS)
    struck = fangs_open({'body': (-14, 0, 0), 'body_at': (0, 0, 0.1), 'abdomen': (8, 0, 0)}, 24)
    struck = legs_set(struck, FORE, claw=(-0.12, 0.0, 0.32), foot=(-60, 0, 0))
    curled = fangs_open({'body': (-4, 4, 0), 'body_at': (0, 0, -0.26), 'abdomen': (5, 3, 0),
                         'sting': (-12, 0, 0)}, -6, 30)
    for leg_n, side in LEG_IDS:
        hind = leg_n >= 3
        at, way = out_of(leg_n, side, 0.62 if hind else 0.5)
        curled[('claw_at', leg_n, side)] = tuple(at + V(0, 0, 0.05))
        curled[('sole', leg_n, side)] = tuple(-0.5 * way + V(0, 0, -0.85))
        knee = 0.5 * way + V(0, 0, 0.25) if hind else -0.6 * way + V(0, 0, 0.35)
        curled[('knee', leg_n, side)] = tuple(knee)
    keys = [(0, 'smooth', {}), (4, 'out', struck), (n, 'in', curled)]
    return Clip(n, keyed(rig, keys))


def victory(rig):
    n = round(1.8 * FPS)

    def reared(lift=1.0):
        p = fangs_open({'body': (-22 * lift, 0, 0), 'body_at': (0, 0, 0.22 * lift),
                        'abdomen': (10 * lift, 0, 0), 'sting': (8 * lift, 0, 0)}, 26 * lift, -12 * lift)
        p = legs_set(p, FORE, claw=(-0.08, 0.02, 0.72 * lift), foot=(-120 * lift, 0, 0))
        for side, s in SIDES:
            p[('knee', 1, side)] = (s * 0.1, 0.05, 1)
        return legs_set(p, both(2), claw=(-0.03, 0, 0.2 * lift), foot=(-30 * lift, 0, 0))

    def drum(down):
        p = fangs_open({'body': (2, 0, 0), 'body_at': (0, -0.03, 0.02), 'abdomen': (4, 0, 0)}, 14)
        for side in ('l', 'r'):
            s = 1 if side == 'l' else -1
            if side == down:
                p[('claw', 1, side)] = (-s * 0.08, -0.1, 0.003)
            else:
                p[('claw', 1, side)] = (-s * 0.06, -0.06, 0.34)
                p[('foot', 1, side)] = (-60, 0, 0)
            p[('knee', 1, side)] = (s * 0.1, 0.05, 1)
        return p

    keys = [(0, 'smooth', {}), (10, 'out', reared()), (16, 'smooth', reared(0.95)),
            (20, 'in', drum('l')), (24, 'out', drum('r')), (28, 'in', drum('l')), (32, 'out', drum('r')),
            (36, 'in', drum('l')), (46, 'out', reared()), (n, 'smooth', reared(0.97))]
    return Clip(n, keyed(rig, keys))


CLIPS = {'idle': idle, 'move': move, 'attack': attack, 'cast': cast, 'stun': stun, 'death': death,
         'victory': victory}


def build(gear=None, book=None):
    reset()
    make_materials()
    with bone('body'):
        fore_body()
    fangs()
    with bone('abdomen'):
        abdomen()
    with bone('sting'):
        sting()
    legs()
    for extra in (gear, book):
        if extra is not None:
            extra()
    return Rig(kind='large-creature', bones=bones(), clips=dict(CLIPS))


def main():
    finish('shelob', budget=LARGE_BUDGET, rig=build())


if __name__ == '__main__':
    main()
