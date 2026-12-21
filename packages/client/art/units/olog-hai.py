import importlib
import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from clips import BLOW, Body, Keys, arc, fit, frames_for, timed
from kit import (
    EYES,
    LARGE_BUDGET,
    V,
    bent_tube,
    bone,
    box,
    cone,
    ellipse,
    finish,
    loft,
    material,
    nearest_on_line,
    nearest_on_polyline,
    part,
    reset,
    segment,
    team_material,
    trim_material,
    tube,
)
from rig import Clip, Rig, hold, joint

gorbag = importlib.import_module('gorbag')
cast, triangles = gorbag.cast, gorbag.triangles

HIDE = 0x5C5850
SCALES = 0x47443F
BELLY = 0x736D63
NAILS = 0x2A2724
BONE = 0xC9BC94
GLOW = 0xD0612C
IRON = 0x26282C
WOOD = 0x4A3826
LEATHER_BELT = 0x3E3024
SCAR = 0x7A5C52

M = {}

SCALE = 1.04


def make_materials():
    M.update(
        team=team_material(),
        hide=material('hide', HIDE, roughness=0.9),
        scales=material('scales', SCALES, roughness=0.85),
        belly=material('belly', BELLY, roughness=0.9),
        nails=material('nails', NAILS, roughness=0.8),
        bone=material('bone', BONE, roughness=0.7),
        eyes=material('eyes', GLOW, roughness=0.5),
        mouth=material('mouth', EYES, roughness=0.6),
        scar=material('scar', SCAR, roughness=0.85),
        iron=material('iron', IRON, roughness=0.55, metallic=0.15),
        wood=material('wood', WOOD, roughness=0.9),
        leather=material('leather', LEATHER_BELT, roughness=0.85),
        trim=trim_material(),
    )


def new_objects(before):
    return [o for o in bpy.context.scene.objects if o not in before]


def rivet(name, at, out, size=0.018):
    out = Vector(out).normalized()
    cone(name, at - 0.006 * out, at + size * out, size, M['trim'], n=3, phase=90, back=None)


PIVOT = V(0, 0.02, 0.95)
LEAN = 10
MID = V(0, 0.03, 1.38)
CURL = 14
CURL_SPAN = 0.3


def hunched(p):
    p = Vector(p)
    t = min(max((p.z - MID.z) / CURL_SPAN, 0.0), 1.0)
    if t > 0:
        p = MID + Matrix.Rotation(math.radians(CURL * t), 3, 'X') @ (p - MID)
    return PIVOT + Matrix.Rotation(math.radians(LEAN), 3, 'X') @ (p - PIVOT)


def hunch(objects):
    for obj in objects:
        for v in obj.data.vertices:
            v.co = hunched(v.co)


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


def outer_scales(verts, faces, axis_of, out, n):
    mats = []
    for f, face in enumerate(faces):
        centre = sum((verts[i] for i in face), Vector()) / len(face)
        way = (centre - axis_of(centre)).normalized()
        mats.append(1 if way.dot(out) > 0.2 and (f % n + f // n) % 2 else 0)
    return mats


N_LIMB = 8
LEGS = [
    ('right', V(-0.21, 0.04, 0.9), V(-0.29, -0.06, 0.5), V(-0.31, 0.06, 0.15), -10),
    ('left', V(0.21, 0.0, 0.9), V(0.29, -0.12, 0.5), V(0.31, -0.02, 0.15), 10),
]
KNEE_OVERLAP = 0.07
THIGH = [(0, 0.19), (0.3, 0.2), (0.68, 0.178), (1, 0.15)]
SHIN = [(0, 0.135), (0.32, 0.152), (0.7, 0.13), (1, 0.118)]

FOOT = [
    (0.0, [(0.0, 0.17), (0.11, 0.13), (0.15, 0.02), (0.15, -0.12), (0.1, -0.19), (0.0, -0.205)]),
    (0.07, [(0.0, 0.165), (0.11, 0.125), (0.148, 0.02), (0.148, -0.11), (0.1, -0.18), (0.0, -0.195)]),
    (0.19, [(0.0, 0.1), (0.08, 0.075), (0.11, 0.0), (0.11, -0.06), (0.07, -0.1), (0.0, -0.11)]),
]
TOES = [(-0.095, -0.15, 0.04, 0.034), (0.0, -0.17, 0.05, 0.04), (0.095, -0.15, 0.04, 0.034)]
TOE_LENGTH = (0.12, 0.14, 0.12)
NAIL = 0.05


def foot_outline(half):
    return half + [(-x, y) for x, y in reversed(half[1:-1])]


def foot(side, ankle, yaw):
    turn = Matrix.Rotation(math.radians(yaw), 3, 'Z')
    at = V(ankle.x, ankle.y, 0)
    rings = [[at + turn @ V(x, y, z) for x, y in foot_outline(half)] for z, half in FOOT]
    n = len(rings[0])
    verts, faces, bands = loft(rings)
    face_mats = [0 if b == 0 else (2 if (f % n + b) % 3 == 0 else 1) for f, b in enumerate(bands)]
    verts.append(at + V(0, 0, 0.0) + turn @ V(0, -0.01, 0))
    faces += [(i, (i + 1) % n, len(verts) - 1) for i in range(n)]
    face_mats += [0] * n
    part(f'foot-{side}', verts, faces, [M['nails'], M['hide'], M['scales']], face_mats,
         inside=at + V(0, -0.01, 0.08))
    for k, ((x, y, z, r), length) in enumerate(zip(TOES, TOE_LENGTH)):
        root = at + turn @ V(x, y + 0.05, z + 0.01)
        tip = at + turn @ V(1.15 * x, y - length, z)
        tube(f'toe-{side}-{k}', root, tip, [(0, r), (0.6, r * 1.05), (1, r * 0.8)], M['hide'], n=5, phase=90)
        ahead = (tip - root).normalized()
        cone(f'toe-nail-{side}-{k}', tip - 0.012 * ahead + V(0, 0, 0.004), tip + NAIL * ahead - V(0, 0, 0.02),
             r * 0.85, M['nails'], n=4, phase=45, back=None)
    joint(f'toe_{side[0]}', at + turn @ V(0, -0.3, 0.04))


def knee_scute(side, hip, knee, ankle):
    forward = knee - (hip + ankle) / 2
    forward = V(forward.x, forward.y - 0.12, 0).normalized()
    base = knee + 0.12 * forward + V(0, 0, 0.01)
    cone(f'knee-scute-{side}', base - 0.02 * forward, base + 0.07 * forward + V(0, 0, 0.03), 0.07, M['scales'],
         n=4, phase=45, back=None)


def legs():
    for side, hip, knee, ankle, yaw in LEGS:
        s = side[0]
        out = V(1 if hip.x > 0 else -1, 0.25, 0)
        past = knee + KNEE_OVERLAP * (ankle - knee).normalized()
        above = knee + KNEE_OVERLAP * (hip - knee).normalized()
        with bone(f'thigh_{s}'):
            verts, faces, _ = loft(segment(hip, past, THIGH, N_LIMB, 22.5))
            axis_of = nearest_on_line(hip, past)
            part(f'thigh-{side}', verts, faces, [M['hide'], M['scales']],
                 outer_scales(verts, faces, axis_of, out, N_LIMB), inside=axis_of)
        with bone(f'shin_{s}'):
            calf = knee.lerp(ankle, 0.35) + V(0, 0.03, 0)
            rings = [segment(above, calf, [(0, SHIN[0][1])], N_LIMB, 22.5)[0],
                     segment(above, calf, [(1, SHIN[1][1])], N_LIMB, 22.5)[0],
                     segment(calf, ankle, [(0.6, SHIN[2][1])], N_LIMB, 22.5)[0],
                     segment(calf, ankle, [(1, SHIN[3][1])], N_LIMB, 22.5)[0]]
            verts, faces, _ = loft(rings)
            axis_of = nearest_on_polyline([above, calf, ankle])
            part(f'shin-{side}', verts, faces, [M['hide'], M['scales']],
                 outer_scales(verts, faces, axis_of, out, N_LIMB), inside=axis_of)
            knee_scute(side, hip, knee, ankle)
        with bone(f'foot_{s}'):
            foot(side, ankle, yaw)
        joint(f'hip_{s}', hip)
        joint(f'knee_{s}', knee)
        joint(f'ankle_{s}', ankle)


BODY = [
    (0.8, 0.26, 0.2, 0.02),
    (0.97, 0.4, 0.3, 0.01),
    (1.12, 0.45, 0.37, -0.04),
    (1.38, 0.44, 0.35, -0.02),
    (1.58, 0.42, 0.31, 0.03),
    (1.73, 0.34, 0.27, 0.06),
    (1.84, 0.2, 0.18, 0.02),
]
WAIST_TOP = 1.26
WAIST_INSIDE = (1.08, 0.41, 0.33, -0.03)
LOWER_ROWS = (0.8, 0.885, 0.97, 1.045, 1.12, WAIST_TOP)
UPPER_ROWS = (1.2, 1.3, 1.38, 1.48, 1.58, 1.66, 1.73, 1.79, 1.84)
N_BODY = 16
BACK, FRONT = 4, 12
BELLY_SWELL = 0.07
HUMP = 0.06
FURROW = 0.035
NARROW = 0.955
PLATE_SINK = 0.035
PELVIS, WAIST, NECK = V(0, 0.02, 0.95), V(0, 0.1, 1.2), V(0, 0.03, 1.82)


def at_height(z):
    for a, b in zip(BODY, BODY[1:]):
        if a[0] <= z <= b[0]:
            t = (z - a[0]) / (b[0] - a[0])
            return tuple(p + t * (q - p) for p, q in zip(a, b))
    raise ValueError(f'no body at z = {z}')


def bump(z, low, peak, high):
    if z <= low or z >= high:
        return 0.0
    t = (z - low) / (peak - low) if z < peak else (high - z) / (high - peak)
    return t * t * (3 - 2 * t)


def ramp(t):
    t = min(max(t, 0.0), 1.0)
    return t * t * (3 - 2 * t)


def swell(a, z, belly):
    front, back = max(0.0, -math.sin(a)), max(0.0, math.sin(a))
    paunch = BELLY_SWELL * front ** 2 * bump(z, 0.92, 1.14, 1.3) if belly else 0.0
    return paunch + HUMP * back ** 2 * bump(z, 1.42, 1.68, 1.9)


def under_plate(a, z):
    return PLATE_SINK * ramp((-math.sin(a) - 0.3) / 0.4) * ramp((z - 1.22) / 0.1) * ramp((1.82 - z) / 0.08)


def body_point(degrees, z, grow=0.0, row=None, belly=True):
    a = math.radians(degrees)
    _, rx, ry, cy = row or at_height(z)
    k = 1 + swell(a, z, belly)
    r = grow - under_plate(a, z)
    return V((k * rx + r) * NARROW * math.cos(a), cy + (k * ry + r) * math.sin(a), z)


def body_ring(z, grow=0.0, row=None, belly=True):
    ring = [body_point(360 * i / N_BODY, z, grow, row, belly) for i in range(N_BODY)]
    ring[BACK] -= V(0, FURROW * bump(z, 1.0, 1.3, 1.6), 0)
    ring[FRONT] += V(0, 0.012 * bump(z, 1.0, 1.25, 1.45), 0)
    return ring


def body_mats(rings, faces, bands):
    mats = []
    for f, b in enumerate(bands):
        i = f % N_BODY
        z = (rings[b][0].z + rings[b + 1][0].z) / 2
        if 10 <= i <= 13 and z < 1.36:
            mats.append(2)
        elif 1 <= i <= 6:
            mats.append(1 if (i + b) % 2 else 0)
        else:
            mats.append(0)
    return mats


def body():
    def inside(c):
        return V(0, 0.0, min(max(c.z, 0.9), 1.75))

    rings = [body_ring(z) for z in LOWER_ROWS]
    verts, faces, bands = loft(rings)
    face_mats = body_mats(rings, faces, bands)
    verts.append(V(0, 0.02, 0.84))
    faces += [(i, (i + 1) % N_BODY, len(verts) - 1) for i in range(N_BODY)]
    face_mats += [0] * N_BODY
    with bone('hips'):
        part('body-lower', verts, faces, [M['hide'], M['scales'], M['belly']], face_mats, inside=inside)
        belt()
    rings = [body_ring(WAIST_INSIDE[0], row=WAIST_INSIDE)] + [body_ring(z, belly=False) for z in UPPER_ROWS]
    verts, faces, bands = loft(rings)
    with bone('spine'):
        part('body-upper', verts, faces, [M['hide'], M['scales'], M['belly']], body_mats(rings, faces, bands),
             inside=inside)
        breastplate()
        harness()
    joint('pelvis', PELVIS)
    joint('waist', WAIST)
    joint('neck', NECK)


BELT = [(1.0, 0.024), (1.04, 0.032), (1.095, 0.024)]
BUCKLE_Z = 1.045
STUDS = (200, 235, 305, 340, 20, 160)


def belt():
    rings = [body_ring(z, grow) for z, grow in BELT]
    verts, faces, _ = loft(rings)
    part('belt', verts, faces, M['leather'], inside=lambda c: V(0, 0, c.z))
    front = body_point(270, BUCKLE_Z, 0.045)
    box('buckle', front, [V(0, -1, 0), V(1, 0, 0), V(0, 0, 1)], (0.016, 0.06, 0.05), M['trim'], 0.7)
    box('buckle-tongue', front + V(0, -0.016, 0), [V(0, -1, 0), V(1, 0, 0), V(0, 0, 1)], (0.008, 0.012, 0.044),
        M['leather'])
    for k, a in enumerate(STUDS):
        at = body_point(a, BUCKLE_Z, 0.034)
        rivet(f'belt-stud-{k}', at, V(math.cos(math.radians(a)), math.sin(math.radians(a)), 0), 0.02)


PLATE_ARC = (204, 336)
PLATE_COLUMNS = 9
PLATE_ROWS = (0.0, 0.3, 0.62, 1.0)
PLATE_GROW = 0.03
PLATE_RIDGE = 0.014
PLATE_LIP = 0.012
PLATE_RIVETS = (0, 2, 4, 6, 8)


def plate_span(a):
    side = abs(math.cos(math.radians(a)))
    return 1.3 + 0.05 * side, 1.73 - 0.13 * side ** 1.5


def plate_point(a, t, grow):
    low, high = plate_span(a)
    return body_point(a, low + t * (high - low), grow, belly=False)


def breastplate():
    arc_ = [PLATE_ARC[0] + (PLATE_ARC[1] - PLATE_ARC[0]) * k / (PLATE_COLUMNS - 1) for k in range(PLATE_COLUMNS)]
    middle = PLATE_COLUMNS // 2

    def row(t, grow, rise=0.0):
        points = []
        for k, a in enumerate(arc_):
            ridge = PLATE_RIDGE * max(0.0, 1 - abs(k - middle) / 1.5)
            points.append(plate_point(a, t, grow + ridge) + V(0, 0, rise))
        return points

    rings = [row(0.0, PLATE_GROW - 0.012, 0.004), row(0.0, PLATE_GROW + PLATE_LIP, -0.012)]
    rings += [row(t, PLATE_GROW) for t in PLATE_ROWS]
    rings += [row(1.0, PLATE_GROW + PLATE_LIP, 0.012), row(1.0, PLATE_GROW - 0.012, -0.004)]
    verts, faces, _ = loft(rings, closed=False)
    part('breastplate', verts, faces, M['iron'], inside=lambda c: V(0, 0.05, c.z))
    for t, columns in ((0.1, PLATE_RIVETS), (0.92, PLATE_RIVETS[1:-1])):
        for k in columns:
            a = arc_[k]
            ridge = PLATE_RIDGE * max(0.0, 1 - abs(k - middle) / 1.5)
            at = plate_point(a, t, PLATE_GROW + ridge)
            rivet(f'plate-rivet-{t}-{k}', at, at - V(0, 0.05, at.z))


HARNESS_Z = (1.4, 1.47)
HARNESS_ARC = (330, 570)


def harness():
    steps = 12
    angles = [HARNESS_ARC[0] + (HARNESS_ARC[1] - HARNESS_ARC[0]) * k / steps for k in range(steps + 1)]
    rings = [[body_point(a % 360, z, 0.012, belly=False) for a in angles] for z in HARNESS_Z]
    verts, faces, _ = loft(rings, closed=False)
    part('harness', verts, faces, M['leather'], inside=lambda c: V(0, 0.0, c.z))


GORGET = [
    (1.74, 0.28, 0.26, 0.03), (1.795, 0.27, 0.25, 0.03), (1.8, 0.256, 0.238, 0.03),
    (1.85, 0.24, 0.224, 0.03), (1.88, 0.222, 0.206, 0.03),
]
GORGET_RIVETS = (235, 270, 305, 200, 340)


def collar():
    rings = [ellipse(0, cy, z, rx, ry, N_BODY, 0) for z, rx, ry, cy in GORGET]
    rings[1] = [p + 0.01 * V(p.x, p.y - 0.03, 0).normalized() - V(0, 0, 0.006) for p in rings[1]]
    verts, faces, _ = loft(rings)
    with bone('spine'):
        part('gorget', verts, faces, M['iron'], inside=lambda c: V(0, 0.03, c.z))
        for k, a in enumerate(GORGET_RIVETS):
            r = math.radians(a)
            out = V(math.cos(r), math.sin(r), 0)
            p = V(0.278 * math.cos(r), 0.03 + 0.258 * math.sin(r), 1.766)
            rivet(f'gorget-rivet-{k}', p, out, 0.02)
            q = V(0.234 * math.cos(r), 0.03 + 0.218 * math.sin(r), 1.86)
            if k < 3:
                rivet(f'gorget-rivet-top-{k}', q, out + V(0, 0, 0.4), 0.017)


LOIN = (-0.21, -0.13, -0.045, 0.045, 0.13, 0.21)
LOIN_FOLD = 0.016
LOIN_TOP = 1.06
LOIN_ROWS = {'front': (0.82, 0.07), 'back': (0.84, 0.06)}
LOIN_HEM = {'front': (0.6, 0.54, 0.6, 0.52, 0.59, 0.55), 'back': (0.66, 0.61, 0.67, 0.6, 0.66, 0.63)}
LOIN_TONGUES = {'front': (0.47, 0.5, 0.45, 0.49, 0.48), 'back': (0.55, 0.57, 0.54, 0.58, 0.56)}


def surface_y(x, z, sign, grow):
    _, rx, ry, cy = at_height(z)
    a = math.degrees(math.acos(max(-0.99, min(0.99, x / rx))))
    return body_point(a if sign > 0 else 360 - a, z, grow).y


def loincloth():
    for name, sign in (('front', -1), ('back', 1)):
        knee_z, out = LOIN_ROWS[name]
        top = [V(x, surface_y(x, LOIN_TOP, sign, 0.006), LOIN_TOP) for x in LOIN]
        knee = [V(0.95 * x, p.y + sign * (out + (LOIN_FOLD if k % 2 else 0.0)), knee_z)
                for k, (x, p) in enumerate(zip(LOIN, top))]
        hem = [V(0.9 * x, p.y + sign * (0.02 + (LOIN_FOLD if k % 2 else -0.004)), z)
               for k, (x, p, z) in enumerate(zip(LOIN, knee, LOIN_HEM[name]))]
        verts, faces, _ = loft([top, knee, hem], closed=False)
        base = len(verts) - len(LOIN)
        for k, z in enumerate(LOIN_TONGUES[name]):
            a, b = verts[base + k], verts[base + k + 1]
            mid = a.lerp(b, 0.5)
            verts.append(V(mid.x + 0.01 * (k % 2 - 0.5), mid.y + sign * 0.006, z))
            faces.append((base + k, base + k + 1, len(verts) - 1))
        with bone('hips'):
            part(f'loincloth-{name}', verts, faces, M['team'], outward=V(0, sign, 0))


RAG_ROWS = [(1.8, 0.045), (1.69, 0.048), (1.56, 0.05), (1.44, 0.054)]
RAG_ARC = (8, 172)
RAG_COLUMNS = 11
RAG_FOLD = 0.02
RAG_TONGUES = (0.11, 0.2, 0.13, 0.24, 0.15, 0.22, 0.12, 0.25, 0.14, 0.19)


def back_rag():
    angles = [RAG_ARC[0] + (RAG_ARC[1] - RAG_ARC[0]) * k / (RAG_COLUMNS - 1) for k in range(RAG_COLUMNS)]
    rows = []
    for r, (z, grow) in enumerate(RAG_ROWS):
        fold = RAG_FOLD * r / (len(RAG_ROWS) - 1)
        rows.append([body_point(a, z, grow + (fold if k % 2 else -0.3 * fold)) for k, a in enumerate(angles)])
    verts, faces, _ = loft(rows, closed=False)
    last = (len(rows) - 1) * RAG_COLUMNS
    for i, drop in enumerate(RAG_TONGUES):
        a, b = verts[last + i], verts[last + i + 1]
        mid = a.lerp(b, 0.4 + 0.2 * (i % 2))
        out = V(mid.x, mid.y, 0).normalized()
        verts.append(mid + 0.012 * out - V(0, 0, drop))
        faces.append((last + i, last + i + 1, len(verts) - 1))
    with bone('spine'):
        part('back-rag', verts, faces, M['team'], inside=lambda c: V(0, 0.0, min(c.z, 1.75) - 0.1))


HEAD_SCALE = 1.15
CROWN = (0, 0.05, 0.39)
SKULL_CENTRE = (0, -0.01, 0.17)

SKULL = [
    (-0.03, [(0, -0.15), (0.07, -0.145), (0.12, -0.115), (0.148, -0.06), (0.148, 0.0), (0.11, 0.05), (0, 0.07)]),
    (0.04, [(0, -0.212), (0.08, -0.206), (0.146, -0.166), (0.176, -0.086), (0.172, 0.0), (0.125, 0.076),
            (0, 0.096)]),
    (0.1, [(0, -0.218), (0.082, -0.21), (0.15, -0.166), (0.18, -0.08), (0.174, 0.01), (0.13, 0.09), (0, 0.112)]),
    (0.15, [(0, -0.188), (0.074, -0.186), (0.14, -0.154), (0.172, -0.074), (0.168, 0.016), (0.128, 0.1),
            (0, 0.124)]),
    (0.205, [(0, -0.176), (0.07, -0.172), (0.136, -0.146), (0.168, -0.064), (0.162, 0.022), (0.125, 0.106),
             (0, 0.13)]),
    (0.26, [(0, -0.17), (0.064, -0.166), (0.12, -0.14), (0.152, -0.055), (0.15, 0.03), (0.115, 0.11),
            (0, 0.132)]),
    (0.33, [(0, -0.12), (0.055, -0.115), (0.1, -0.095), (0.13, -0.035), (0.13, 0.04), (0.1, 0.1), (0, 0.12)]),
]
SKULL_TOP = (0, 0.01, 0.385)
SKULL_BASE = (0, -0.03, -0.045)
LUMPS = [(2, 2, (0.01, -0.006, 0.0)), (3, 3, (0.008, 0.0, 0.0)), (4, 2, (0.006, -0.008, 0.004)),
         (2, 10, (-0.01, -0.006, 0.0)), (3, 9, (-0.008, 0.0, 0.0)), (4, 10, (-0.006, -0.008, 0.004))]
SCALY = {4: {4, 5, 6, 7}, 5: {3, 5, 6, 8}}


def head_origin():
    return hunched(NECK) + V(0, -0.13, -0.1)


def h(x, y, z):
    return head_origin() + HEAD_SCALE * V(x, y, z)


def head_ring(z, half):
    left = [h(x, y, z) for x, y in half]
    right = [h(-x, y, z) for x, y in reversed(half[1:-1])]
    return left + right


def head():
    with bone('head'):
        features()
        helm()
    joint('crown', h(*CROWN))


def skull():
    rings = [head_ring(z, half) for z, half in SKULL]
    for ring, point, offset in LUMPS:
        rings[ring][point] += HEAD_SCALE * V(*offset)
    n = len(rings[0])
    verts, faces, bands = loft(rings)
    face_mats = [1 if f % n in SCALY.get(b, ()) else 0 for f, b in enumerate(bands)]
    top, last = len(verts), (len(rings) - 1) * n
    verts += [h(*SKULL_TOP), h(*SKULL_BASE)]
    faces += [(last + i, last + (i + 1) % n, top) for i in range(n)]
    faces += [((i + 1) % n, i, top + 1) for i in range(n)]
    face_mats += [0] * (2 * n)
    obj = part('skull', verts, faces, [M['hide'], M['scales']], face_mats, inside=h(*SKULL_CENTRE))
    return triangles([obj])


def on_face(tris, x, z, lift):
    p = h(x, 0, z)
    hit = cast(tris, V(p.x, p.y - 1.0, p.z), V(0, 1, 0))
    if hit is None:
        raise ValueError(f'nothing of the face at ({x}, {z})')
    return hit - V(0, lift, 0)


def on_skull(tris, direction, lift=0.0):
    d = V(*direction).normalized()
    hit = cast(tris, h(*SKULL_CENTRE), d)
    if hit is None:
        raise ValueError(f'nothing of the skull along {direction}')
    return hit + lift * d, d


BROW = [
    (0.15, 0.262, 0.236, 0.214, 0.012),
    (0.118, 0.272, 0.244, 0.212, 0.036),
    (0.078, 0.272, 0.244, 0.208, 0.046),
    (0.034, 0.262, 0.236, 0.206, 0.038),
    (0.0, 0.254, 0.232, 0.212, 0.026),
]


def brow(tris):
    sections = []
    for x, top, front, under, depth in BROW + [(-x, *rest) for x, *rest in reversed(BROW[:-1])]:
        sections.append([on_face(tris, x, top, -0.006), on_face(tris, x, front, depth),
                         on_face(tris, x, under, -0.006)])
    verts, faces, _ = loft(sections, closed=False)
    last = len(verts) - 3
    faces += [(0, 1, 2), (last, last + 1, last + 2)]
    part('brow', verts, faces, M['hide'], inside=h(0, -0.1, 0.22))


NOSE = [(0, -0.2, 0.222), (0, -0.226, 0.17), (0, -0.248, 0.132), (0, -0.222, 0.112), (0, -0.196, 0.11)]
NOSE_SIDE = [(0.03, -0.192, 0.196), (0.066, -0.196, 0.134), (0.044, -0.232, 0.126), (0.06, -0.21, 0.112)]
NOSE_FACES = [(0, 5, 1), (5, 6, 1), (1, 6, 7), (1, 7, 2), (6, 8, 7), (7, 8, 3), (7, 3, 2), (8, 4, 3), (6, 4, 8)]


def nose():
    middle = [h(*p) for p in NOSE]
    left = [h(*p) for p in NOSE_SIDE]
    right = [h(-x, y, z) for x, y, z in NOSE_SIDE]
    verts = middle + left + right

    def mirrored(face):
        return tuple(i if i < 5 else i + 4 for i in reversed(face))

    faces = NOSE_FACES + [mirrored(f) for f in NOSE_FACES]
    part('nose', verts, faces, M['hide'], inside=h(0, -0.16, 0.15))
    for s, side in ((1, left), (-1, right)):
        a, b, c = side[2], side[3], middle[3]
        centre = (a + b + c) / 3
        nostril = [centre.lerp(p, 0.6) - V(0, 0, 0.003) for p in (a, b, c)]
        part(f'nostril-{s}', nostril, [(0, 1, 2)], M['mouth'], outward=V(0, -0.4, -1))


EYE = [(0.036, 0.198), (0.07, 0.212), (0.112, 0.204), (0.08, 0.186)]
EYE_SOCKET = [(0.024, 0.206), (0.07, 0.222), (0.126, 0.21), (0.118, 0.18), (0.074, 0.172), (0.03, 0.184)]


def fan(name, rim, rise, mat):
    centre = sum(rim, Vector()) / len(rim) - V(0, rise, 0)
    faces = [(i, (i + 1) % len(rim), len(rim)) for i in range(len(rim))]
    part(name, rim + [centre], faces, mat, outward=V(0, -1, 0))


def eyes(tris):
    for s in (-1, 1):
        socket = [on_face(tris, s * x, z, 0.004) for x, z in EYE_SOCKET]
        fan(f'eye-socket-{s}', socket, 0.004, M['scales'])
        sunk = triangles([bpy.data.objects[f'eye-socket-{s}']])
        corners = [on_face(sunk, s * x, z, 0.003) for x, z in EYE]
        part(f'eye-{s}', corners, [(0, 1, 2, 3)], M['eyes'], outward=V(0, -1, 0))


MOUTH = [(0.13, 0.098), (0.08, 0.118), (0.03, 0.112), (-0.02, 0.118), (-0.075, 0.114), (-0.13, 0.094),
         (-0.07, 0.078), (0.0, 0.074), (0.07, 0.08)]
MOUTH_CENTRE = (0.0, 0.096)
LIP = 6
LOWER_TEETH = [(-0.085, 0.036), (-0.035, 0.026), (0.02, 0.032), (0.07, 0.028)]
UPPER_TEETH = [(-0.055, 0.022), (0.045, 0.024)]
TOOTH = 0.015


def edge_z(edge, x):
    points = sorted(edge)
    for (x0, z0), (x1, z1) in zip(points, points[1:]):
        if x0 <= x <= x1:
            return z0 + (z1 - z0) * (x - x0) / (x1 - x0)
    return points[0][1] if x < points[0][0] else points[-1][1]


def mouth(tris):
    verts = [on_face(tris, x, z, 0.004) for x, z in [MOUTH_CENTRE] + MOUTH]
    n = len(MOUTH)
    part('mouth', verts, [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)], M['mouth'], outward=V(0, -1, 0))
    upper, lower = MOUTH[:LIP], MOUTH[LIP - 1:] + MOUTH[:1]
    teeth = []
    for row, sign, edge in ((LOWER_TEETH, 1, lower), (UPPER_TEETH, -1, upper)):
        for x, size in row:
            base = edge_z(edge, x)
            teeth += [(x - TOOTH, base - sign * 0.006), (x + TOOTH, base - sign * 0.006), (x, base + sign * size)]
    verts = [on_face(tris, x, z, 0.009) for x, z in teeth]
    part('teeth', verts, [(3 * k, 3 * k + 1, 3 * k + 2) for k in range(len(teeth) // 3)], M['bone'],
         outward=V(0, -1, 0))


TUSK = [((0.1, -0.19, 0.045), 0.03), ((0.115, -0.218, 0.12), 0.022)]
TUSK_TIP = (0.142, -0.21, 0.212)


def tusks():
    for s in (-1, 1):
        points = [h(s * x, y, z) for (x, y, z), _ in TUSK]
        radii = [r * HEAD_SCALE for _, r in TUSK]
        tip = h(s * TUSK_TIP[0], TUSK_TIP[1], TUSK_TIP[2])
        bent_tube(f'tusk-{s}', points, radii, M['bone'], n=4, phase=45, end=tip)


EAR = ((0.15, 0.01, 0.2), (0.85, 0.42, 0.3), (0.5, -0.7, 0.15), 0.15,
       [(0.0, 0.05, -0.05), (0.04, 0.054, -0.044), (0.08, 0.04, -0.026), (0.115, 0.026, -0.018)])
EAR_CUP = 0.016
EAR_NICK = 2


def ears():
    root, along, facing, length, rows = EAR
    for s in (-1, 1):
        u = V(s * along[0], along[1], along[2]).normalized()
        n = V(s * facing[0], facing[1], facing[2])
        n = (n - n.dot(u) * u).normalized()
        v = n.cross(u)
        if v.z < 0:
            v = -v
        origin = h(s * root[0], root[1], root[2])
        verts = []
        for k, (t, up, low) in enumerate(rows):
            cup = EAR_CUP if 0 < k < len(rows) - 1 else 0.0
            nick = 0.4 if k == EAR_NICK else 1.0
            for w, sink in ((up * nick, 0.0), ((up + low) / 2, cup), (low, 0.0)):
                verts.append(origin + HEAD_SCALE * (t * u + w * v - sink * n))
        verts.append(origin + HEAD_SCALE * length * u)
        tip = len(verts) - 1
        faces = []
        for k in range(len(rows) - 1):
            a, b = 3 * k, 3 * (k + 1)
            faces += [(a, b, b + 1, a + 1), (a + 1, b + 1, b + 2, a + 2)]
        last = 3 * (len(rows) - 1)
        faces += [(last, tip, last + 1), (last + 1, tip, last + 2)]
        part(f'ear-{s}', verts, faces, M['hide'], outward=n)


SCARS = [
    [(-0.35, -1.0, 0.42), (-0.5, -0.9, 0.12), (-0.62, -0.78, -0.2)],
    [(0.62, -0.75, 0.12), (0.82, -0.45, 0.05), (0.95, -0.1, 0.1)],
]
SCAR_WIDTH = 0.014


def scars(tris):
    for k, line in enumerate(SCARS):
        points = [on_skull(tris, d, 0.005) for d in line]
        verts = []
        for i, (p, out) in enumerate(points):
            ahead = points[min(i + 1, len(points) - 1)][0] - points[max(i - 1, 0)][0]
            across = ahead.cross(out).normalized()
            w = SCAR_WIDTH * (0.45 if i in (0, len(points) - 1) else 1.0)
            verts += [p + w * across, p - w * across]
        faces = [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(len(points) - 1)]
        part(f'scar-{k}', verts, faces, M['scar'], inside=h(*SKULL_CENTRE))


def features():
    tris = skull()
    brow(tris)
    nose()
    eyes(tris)
    mouth(tris)
    tusks()
    ears()
    scars(tris)


N_HELM = 12
HELM_PHASE = -90
HELM_RIM = (0.262, 0.03, 0.012)
HELM_BAND = 0.05
HELM_LIFT = 0.014
HELM_LIP = 0.012
HELM_TOP = (0, 0.04, 0.45)
HELM_INSIDE = (0, 0.01, 0.25)
HELM_DOME = [(0.35, 0.84, 0.008), (0.68, 0.48, 0.01)]
HELM_RIBS = (0, 3, 6, 9)
HELM_RIVETS = (1, 2, 4, 5, 7, 8, 10, 11)
NASAL = [(0.27, 0.03), (0.225, 0.028), (0.19, 0.022)]
NASAL_TIP = 0.165


def helm_angles():
    return [math.radians(HELM_PHASE + 360 * k / N_HELM) for k in range(N_HELM)]


def rim_z(a):
    front, back, wave = HELM_RIM
    return front - back * (1 + math.sin(a)) / 2 + wave * math.cos(2 * a)


def helm_surface(tris, a, z, lift):
    way = V(math.cos(a), math.sin(a), 0)
    centre = h(0, 0.0, 0)
    hit = cast(tris, V(centre.x, centre.y, z), way)
    if hit is None:
        raise ValueError(f'nothing of the skull at {math.degrees(a):.0f} degrees, z {z:.3f}')
    return hit + lift * way


def helm():
    tris = triangles([bpy.data.objects[name] for name in ('skull', 'brow')])
    angles = helm_angles()

    def band(rise, lift):
        return [helm_surface(tris, a, h(0, 0, rim_z(a) + rise).z, lift) for a in angles]

    rim = band(-0.004, HELM_LIFT + HELM_LIP)
    upper = band(HELM_BAND, HELM_LIFT + HELM_LIP)
    inner = band(HELM_BAND + 0.002, HELM_LIFT)
    top = h(*HELM_TOP)
    domes = []
    for t, spread, rise in HELM_DOME:
        ring = []
        for p in inner:
            base = V(top.x, top.y, p.z)
            z = p.z + (top.z - p.z) * t
            ring.append(V(base.x + spread * (p.x - base.x), base.y + spread * (p.y - base.y), z + rise))
        domes.append(ring)
    under = [p - 0.02 * V(p.x - top.x, p.y - top.y, 0).normalized() for p in rim]
    rings = [under, rim, upper, inner] + domes
    verts, faces, _ = loft(rings)
    apex, last = len(verts), (len(rings) - 1) * N_HELM
    verts.append(top)
    faces += [(last + i, last + (i + 1) % N_HELM, apex) for i in range(N_HELM)]
    inside = h(*HELM_INSIDE)
    part('helm', verts, faces, M['iron'], inside=inside)
    stations = [inner] + domes
    for k in HELM_RIBS:
        rows = []
        for ring in stations:
            middle = ring[k]
            out = (middle - inside).normalized()
            rows.append([middle.lerp(ring[(k - 1) % N_HELM], 0.18) + 0.003 * out, middle + 0.016 * out,
                         middle.lerp(ring[(k + 1) % N_HELM], 0.18) + 0.003 * out])
        rib_verts, rib_faces, _ = loft(rows, closed=False)
        tip = len(rib_verts)
        rib_verts.append(top + 0.008 * V(0, 0, 1))
        end = 3 * (len(rows) - 1)
        rib_faces += [(end, end + 1, tip), (end + 1, end + 2, tip)]
        part(f'helm-rib-{k}', rib_verts, rib_faces, M['iron'], inside=inside)
    for k in HELM_RIVETS:
        at = rim[k].lerp(upper[k], 0.5)
        rivet(f'helm-rivet-{k}', at, at - V(inside.x, inside.y, at.z), 0.016)
    nasal(triangles([bpy.data.objects[name] for name in ('skull', 'brow', 'nose')]))


def nasal(tris):
    rows = []
    for z, half in NASAL:
        row = [on_face(tris, x, z, 0.012) for x in (-half, 0.0, half)]
        if rows:
            row = [V(p.x, min(p.y, above.y), p.z) for p, above in zip(row, rows[-1])]
        rows.append(row)
    for row in rows:
        row[1] -= V(0, 0.008, 0)
    verts, faces, _ = loft(rows, closed=False)
    tip = h(0, 0, NASAL_TIP)
    verts.append(V(0, rows[-1][1].y + 0.004, tip.z))
    last = 3 * (len(rows) - 1)
    faces += [(last, last + 1, len(verts) - 1), (last + 1, last + 2, len(verts) - 1)]
    part('nose-guard', verts, faces, M['iron'], outward=V(0, -1, 0))


SHOULDERS = {s: hunched(V(s * 0.41, 0.05, 1.64)) for s in (-1, 1)}
UPPER_ARM, FOREARM = 0.44, 0.42
UPPER = [(-0.1, 0.15), (0.32, 0.168), (0.68, 0.146), (1, 0.112)]
LOWER_ARM = [(0, 0.1), (0.38, 0.142), (0.72, 0.125), (1, 0.11)]
WRAP = [(0.8, 0.128), (0.95, 0.119)]

R_FIST = V(-0.44, -0.34, 1.0)
HAFT = V(-0.04, -0.1, 1).normalized()
BUTT_AT, HEAD_AT, END_AT = -0.13, 0.62, 0.72
HEAD_FACE = V(0, -1, 0)

L_FIST = V(0.02, -0.56, 1.1)
L_ELBOW_POLE = V(0.9, -0.3, 1.1)
SHIELD_RADIUS = 0.28
SHIELD_OUT = 0.11
SHIELD_SIDES = 16
SHIELD_RIVETS = 8

FIST = [(-0.092, -0.1), (0.06, -0.108), (0.104, -0.04), (0.1, 0.088), (0.032, 0.108), (-0.092, 0.1)]
FIST_HALF = 0.1
CLAW_ROWS = (-0.07, -0.024, 0.024, 0.07)
CLAW = 0.06
SCUTES = (0.25, 0.48, 0.7)


def arm(side, fist, pole, across, scutes=True):
    s = 'l' if side == 'left' else 'r'
    shoulder = SHOULDERS[1 if s == 'l' else -1]
    reach = (fist - shoulder).normalized()
    elbow = bend(shoulder, fist - 0.08 * reach, UPPER_ARM, FOREARM, pole)
    wrist = fist - 0.08 * (fist - elbow).normalized()
    past = elbow + 0.06 * (wrist - elbow).normalized()
    above = elbow + 0.06 * (shoulder - elbow).normalized()
    out = V(1 if s == 'l' else -1, 0.3, 0.4)
    with bone(f'upper_arm_{s}'):
        verts, faces, _ = loft(segment(shoulder, past, UPPER, N_LIMB, 22.5))
        axis_of = nearest_on_line(shoulder, past)
        part(f'upper-arm-{side}', verts, faces, [M['hide'], M['scales']],
             outer_scales(verts, faces, axis_of, out, N_LIMB), inside=axis_of)
        pauldron(side, shoulder)
    with bone(f'forearm_{s}'):
        verts, faces, _ = loft(segment(above, wrist, LOWER_ARM, N_LIMB, 22.5))
        axis_of = nearest_on_line(above, wrist)
        part(f'forearm-{side}', verts, faces, [M['hide'], M['scales']],
             outer_scales(verts, faces, axis_of, out, N_LIMB), inside=axis_of)
        tube(f'wrap-{side}', above, wrist, WRAP, M['leather'], n=N_LIMB, phase=22.5)
        if scutes:
            along = (wrist - above).normalized()
            way = (out - out.dot(along) * along).normalized()
            for k, t in enumerate(SCUTES):
                base = above.lerp(wrist, t) + (0.12 + 0.025 * math.sin(math.pi * t)) * way
                cone(f'forearm-scute-{side}-{k}', base - 0.02 * way, base + 0.06 * way - 0.03 * along, 0.035,
                     M['scales'], n=4, phase=45, back=None)
    with bone(f'hand_{s}'):
        if s == 'r':
            grip_fist(side, fist, across, fist - elbow)
        else:
            claw_fist(side, fist, across, fist - elbow)
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', elbow)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', fist + 0.04 * (fist - elbow).normalized())
    return elbow, wrist


GRIP_FIST = (0.1, 0.1, 0.095)
GRIP_TAPER = 0.85


def grip_fist(side, fist, across, forearm):
    ahead = forearm.normalized()
    flat = (across - across.dot(ahead) * ahead).normalized()
    box(f'fist-{side}', fist, [ahead, flat, ahead.cross(flat)], GRIP_FIST, M['hide'], GRIP_TAPER)


def claw_fist(side, fist, grip_way, forearm):
    along = Vector(grip_way).normalized()
    ahead = (forearm - forearm.dot(along) * along).normalized()
    palm = ahead.cross(along)
    if palm.x * fist.x > 0:
        palm = -palm
    rings = [[fist + hh * along + k * (a * ahead + p * palm) for a, p in FIST]
             for hh, k in ((-FIST_HALF, 0.9), (-0.3 * FIST_HALF, 1.0), (0.3 * FIST_HALF, 1.0), (FIST_HALF, 0.9))]
    verts, faces, _ = loft(rings)
    faces += [tuple(range(6)), tuple(range(18, 24))]
    part(f'fist-{side}', verts, faces, M['hide'], inside=fist)
    base = fist - 0.06 * ahead + 0.092 * palm + 0.064 * along
    end = fist + 0.068 * ahead + 0.112 * palm + 0.092 * along
    way = (end - base).normalized()
    box(f'thumb-{side}', base.lerp(end, 0.5), [way, along, palm], ((end - base).length / 2, 0.03, 0.028),
        M['hide'], 0.75)
    hook = (0.5 * ahead + palm).normalized()
    for k, hh in enumerate(CLAW_ROWS):
        root = fist + hh * along + 0.072 * ahead + 0.088 * palm
        cone(f'claw-{side}-{k}', root, root + CLAW * hook - 0.016 * ahead, 0.017, M['nails'], n=3, phase=90,
             back=None)


LAMES = [((0, 0.176), (36, 0.186)), ((30, 0.188), (62, 0.2)), ((56, 0.2), (86, 0.21))]
LAME_COLUMNS = (-72, -36, 0, 36, 72)
LAME_LIP = 0.016
PAULDRON_RIVETS = [(0, 12, -36), (0, 12, 36), (1, 46, 0), (2, 72, -36), (2, 72, 36)]


def pauldron(side, shoulder):
    s = 1 if side == 'left' else -1

    def shell(down, sweep, r):
        d, w = math.radians(down), math.radians(sweep)
        p = Matrix.Rotation(w, 3, 'X') @ V(s * math.sin(d), 0, math.cos(d))
        return shoulder + V(0, 0, 0.03) + r * p

    centre = shoulder + V(0, 0, 0.03)
    for k, ((a0, r0), (a1, r1)) in enumerate(LAMES):
        upper = [shell(a0, w, r0) for w in LAME_COLUMNS]
        lower = [shell(a1, w, r1) for w in LAME_COLUMNS]
        lip = [p + LAME_LIP * (centre - p).normalized() + V(0, 0, 0.008) for p in lower]
        verts, faces, _ = loft([upper, lower, lip], closed=False)
        part(f'pauldron-{side}-{k}', verts, faces, M['iron'], inside=centre)
    for k, (lame, down, sweep) in enumerate(PAULDRON_RIVETS):
        (a0, r0), (a1, r1) = LAMES[lame]
        at = shell(down, sweep, (r0 + r1) / 2 + 0.004)
        rivet(f'pauldron-rivet-{side}-{k}', at, at - centre, 0.018)


def shield(elbow, wrist):
    along = (wrist - elbow).normalized()
    face = V(0.15, -1, 0.05)
    face = (face - face.dot(along) * along).normalized()
    up = face.cross(along).normalized()
    if up.z < 0:
        up = -up
    centre = elbow.lerp(wrist, 0.5) + SHIELD_OUT * face
    n = SHIELD_SIDES

    def disc(r, ahead, sides=n, phase=0.5):
        return [centre + ahead * face + r * (math.cos(a) * along + math.sin(a) * up)
                for a in (math.tau * (i + phase) / sides for i in range(sides))]

    rings = [disc(SHIELD_RADIUS - 0.045, 0.03), disc(0.6 * SHIELD_RADIUS, 0.045)]
    verts, faces, _ = loft(rings)
    verts.append(centre + 0.05 * face)
    faces += [(n + i, n + (i + 1) % n, len(verts) - 1) for i in range(n)]
    part('shield-face', verts, faces, M['team'], inside=centre - 0.2 * face)
    rim = [disc(SHIELD_RADIUS - 0.05, 0.028), disc(SHIELD_RADIUS - 0.03, 0.05), disc(SHIELD_RADIUS, 0.03),
           disc(SHIELD_RADIUS - 0.01, -0.03), disc(SHIELD_RADIUS - 0.04, -0.05)]
    verts, faces, _ = loft(rim)
    verts.append(centre - 0.06 * face)
    last = 4 * n
    faces += [(last + i, last + (i + 1) % n, len(verts) - 1) for i in range(n)]
    part('shield-rim', verts, faces, M['iron'], inside=centre)
    for k, p in enumerate(disc(SHIELD_RADIUS - 0.03, 0.05, SHIELD_RIVETS, 0.0)):
        rivet(f'shield-rivet-{k}', p, face, 0.018)
    flange = disc(0.1, 0.05, 8, 0.0)
    verts = flange + disc(0.085, 0.065, 8, 0.0)
    loft_faces = [(i, (i + 1) % 8, 8 + (i + 1) % 8, 8 + i) for i in range(8)]
    part('shield-flange', verts, loft_faces, M['iron'], inside=centre)
    boss = centre + 0.06 * face
    cone('shield-boss', boss, boss + 0.085 * face, 0.085, M['trim'], n=8, back=None)
    return centre, face, up


def hammer():
    butt, top = R_FIST + BUTT_AT * HAFT, R_FIST + END_AT * HAFT
    tube('haft', butt, top, [(0, 0.04), (0.5, 0.045), (1, 0.045)], M['wood'], n=6)
    tube('grip-wrap', R_FIST - 0.09 * HAFT, R_FIST + 0.12 * HAFT, [(0, 0.05), (0.5, 0.053), (1, 0.05)],
         M['leather'], n=6, phase=30)
    tube('butt-cap', butt, butt + 0.06 * HAFT, [(0, 0.044), (0.5, 0.052), (1, 0.047)], M['trim'], n=6, phase=30)
    face = (HEAD_FACE - HEAD_FACE.dot(HAFT) * HAFT).normalized()
    side = HAFT.cross(face)
    centre = R_FIST + HEAD_AT * HAFT
    head_block(centre, face, side)
    cone('hammer-spike', centre - 0.1 * face, centre - 0.28 * face, 0.07, M['iron'], n=4, back=None)
    for k, t in enumerate((0.45, 0.5)):
        c = R_FIST + t * HAFT
        tube(f'hammer-band-{k}', c - 0.02 * HAFT, c + 0.02 * HAFT, [(0, 0.055), (1, 0.055)], M['trim'], n=6)
    for s in (-1, 1):
        start = centre - 0.12 * HAFT + s * 0.047 * side
        box(f'langet-{s}', start - 0.08 * HAFT, [HAFT, side, face], (0.08, 0.006, 0.022), M['iron'])
        rivet(f'langet-rivet-{s}', start - 0.1 * HAFT + s * 0.006 * side, s * side, 0.014)
    return centre, face


HEAD_HALF = (0.16, 0.11, 0.12)
HEAD_TAPER = 0.9
HEAD_RINGS = [(-1.0, 1.0, 0), (-0.7, 0.86, 0), (-0.3, 0.86, 0), (-0.25, 0.9, 1), (0.25, 0.9, 0), (0.3, 0.86, 0),
              (0.7, 0.86, 0), (1.0, 1.0, 0)]


def head_block(centre, face, side):
    middle = centre + 0.04 * face
    rings, mats = [], []
    for t, k, band in HEAD_RINGS:
        grow = k * (1 + (HEAD_TAPER - 1) * (t + 1) / 2)
        at = middle + t * HEAD_HALF[0] * face
        rings.append([at + grow * (a * HEAD_HALF[1] * side + b * HEAD_HALF[2] * HAFT)
                      for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
        mats.append(band)
    verts, faces, bands = loft(rings)
    face_mats = [mats[b] for b in bands]
    last = len(verts) - 4
    faces += [(3, 2, 1, 0), (last, last + 1, last + 2, last + 3)]
    face_mats += [0, 0]
    part('hammer-head', verts, faces, [M['iron'], M['trim']], face_mats,
         inside=lambda c: middle + (c - middle).dot(face) * face)


def arms():
    with bone('hand_r'):
        centre, face = hammer()
    arm('right', R_FIST, SHOULDERS[-1] + V(-0.25, 0.3, -0.25), HAFT)
    elbow, wrist = arm('left', L_FIST, L_ELBOW_POLE, V(0, 0, 1), scutes=False)
    with bone('hand_l'):
        middle, out, up = shield(elbow, wrist)
    hold('r', R_FIST, centre, centre + 0.1 * face)
    top = middle + SHIELD_RADIUS * up
    hold('l', L_FIST, top, top + 0.1 * out)


GRAB = 4
BLOW_AT = GRAB + 8


def grip(rig, seconds=0.9):
    b = Body(rig, 'r')
    n = frames_for(seconds)
    leg = b.leg
    off = 'l'
    k = Keys(lag={'head': 1})
    k.key(0, **b.still())
    resting = b.rig.aim('r', *arc(5))
    cocked = b.rig.aim('r', *arc(-40))
    down, face = arc(120, b.yaw(-4))
    struck = b.rig.aim('r', down, face)
    k.key(1, **b.arm(off, b.wrist(off, 0.1, 0.0, 0.1), b.tip(-20), (0.3, 0.6, -0.6)),
          **b.arm('r', b.wrist('r', 0.0, 0.05, 0.0), resting),
          hips_at=V(0, 0.03 * leg, 0.0), hips=V(-2, 0, b.yaw(-6)), spine=V(-8, 0, b.yaw(-10)), head=V(-4, 0, b.yaw(6)))
    k.key(GRAB, 'in', **b.arm(off, b.near(-0.45, -1.0, 0.2, off), b.tip(-6), (0.1, 0.2, -1.0)),
          hips_at=V(0, -0.12 * leg, -0.06 * leg), hips=V(4, 0, b.yaw(5)), spine=V(14, 0, b.yaw(10)), head=V(-14, 0, b.yaw(-6)))
    k.key(GRAB + 2, 'out', **b.arm(off, b.near(-0.43, -0.96, 0.17, off), b.tip(10), (0.1, 0.2, -1.0)),
          hips_at=V(0, -0.11 * leg, -0.07 * leg), spine=V(15, 0, b.yaw(14)), head=V(-12, 0, b.yaw(-6)),
          **b.arm('r', b.near(0.0, -0.05, 0.66), cocked, ELBOW))
    k.key(GRAB + 5, 'smooth', **b.arm(off, b.near(-0.1, -0.85, -0.25, off), b.tip(20), (0.6, 0.2, -0.7)),
          hips_at=V(0, 0.03 * leg, -0.03 * leg), hips=V(-3, 0, b.yaw(-4)), spine=V(-8, 0, b.yaw(-10)), head=V(-8, 0, b.yaw(4)),
          **b.arm('r', b.near(0.03, -0.1, 0.75), cocked, ELBOW))
    k.key(BLOW_AT - 1, 'in', **b.arm('r', b.near(-0.12, -0.04, 0.84), b.rig.aim('r', *arc(25, b.yaw(-4))), ELBOW,
                                     world=1.0))
    k.key(BLOW_AT, 'in', **b.arm('r', b.near(-0.35, -0.8, 0.38), struck, ELBOW, world=1.0),
          **b.arm(off, b.near(-0.05, -0.5, -0.3, off), b.tip(10), (0.4, 0.2, -0.8)),
          hips_at=V(0, -0.05 * leg, -0.1 * leg), hips=V(5, 0, b.yaw(-9)), spine=V(14, 0, b.yaw(-20)), head=V(-9, 0, b.yaw(6)))
    k.key(BLOW_AT + 3, 'out', **b.arm('r', b.near(-0.35, -0.77, 0.42), struck, ELBOW, world=1.0),
          hips_at=V(0, -0.045 * leg, -0.095 * leg), spine=V(13, 0, b.yaw(-19)))
    k.key(BLOW_AT + 6, 'smooth', **b.arm('r', b.near(0.3, -0.7, -0.35), b.rig.aim('r', *arc(20)), ELBOW, world=1.0))
    k.key(n, **b.still())
    k.key(n, hand_r_world=1.0)
    return timed(rig, 'cast', Clip(n, k, marks={'height': GRAB}))


ELBOW = (0.3, 0.4, -0.7)
BLOW_PATH = [
    (0, 'smooth', -30, (0.05, 0.2, 0.62), -4),
    (1, 'in', -15, (0.0, 0.12, 0.74), -2),
    (2, 'in', 25, (-0.12, -0.04, 0.84), -4),
    (BLOW, 'in', 140, (-0.38, -0.8, 0.38), -5),
    (BLOW + 2, 'out', 132, (-0.22, -0.76, 0.34), 3),
    (BLOW + 4, 'smooth', 128, (0.08, -0.7, 0.08), -19),
    (BLOW + 7, 'smooth', 103, (0.19, -0.53, -0.28), -23),
    (BLOW + 11, 'smooth', 38, (0.24, -0.43, -0.45), -19),
]
BLOW_BODY = [
    (0, 'smooth', (-8, 10), (-2, 4), (-0.02, 0.03)),
    (1, 'in', (-10, 8), (-3, 4), (-0.02, 0.03)),
    (2, 'in', (-2, 3), (0, 1), (0.0, 0.05)),
    (BLOW, 'in', (14, -16), (5, -7), (0.05, 0.1)),
    (BLOW + 2, 'out', (13, -15), (5, -7), (0.04, 0.095)),
    (BLOW + 5, 'smooth', (10, -14), (4, -6), (0.0, 0.09)),
    (BLOW + 11, 'smooth', (2, -2), (0, -1), (0.01, 0.03)),
]


def hammer_blow(rig, seconds=0.6):
    b = Body(rig, 'r')
    n = frames_for(seconds)
    leg = b.leg
    k = Keys(lag={'head': 1})
    k.key(0, **b.still())
    for f, ease, theta, at, turn in BLOW_PATH:
        aim, face = arc(theta, b.yaw(turn))
        k.key(f, ease, **b.arm('r', b.near(*at), b.rig.aim('r', aim, face), ELBOW, world=1.0))
    for f, ease, spine, hips, (ahead, low) in BLOW_BODY:
        k.key(f, ease, spine=V(spine[0], 0, b.yaw(spine[1])), hips=V(hips[0], 0, b.yaw(hips[1])),
              hips_at=V(0, -ahead * leg, -low * leg))
    k.key(0, head=V(5, 0, b.yaw(-8)), **b.arm('l', b.wrist('l', 0.0, 0.0, 0.02)))
    k.key(BLOW, 'in', head=V(-9, 0, b.yaw(6)), **b.arm('l', b.wrist('l', 0.04, 0.06, -0.02)))
    k.key(n, **b.still())
    k.key(n, hand_r_world=1.0)
    return timed(rig, 'attack', Clip(n, k, marks={'strike': BLOW}))


CLIPS = fit({
    'move': ('run', {'seconds': 0.6, 'heavy': 1.0, 'stride': 0.42, 'lift': 0.16, 'lean': 6.0, 'off': 'brace'}),
    'attack': hammer_blow,
    'cast': grip,
    'stun': ('dazed', {'seconds': 1.5, 'low': 1.0}),
    'death': ('knees', {'slump': 0.8, 'back': 0.25, 'dropped': True}),
}, between=True)


def build(gear=None, book=None):
    reset()
    make_materials()
    legs()
    before = set(bpy.context.scene.objects)
    body()
    loincloth()
    back_rag()
    collar()
    hunch(new_objects(before))
    head()
    arms()
    for extra in (gear, book):
        if extra is not None:
            extra()
    for o in bpy.context.scene.objects:
        o.data.transform(Matrix.Scale(SCALE, 4))
    return Rig(kind='large', clips=CLIPS)


def main():
    finish('olog-hai', budget=LARGE_BUDGET, rig=build())


if __name__ == '__main__':
    main()
