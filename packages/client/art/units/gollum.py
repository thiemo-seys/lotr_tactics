import importlib
import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import (
    EYES,
    V,
    bent_tube,
    bone,
    cone,
    ellipse,
    finish,
    loft,
    material,
    nearest_on_polyline,
    part,
    path_rings,
    reset,
    team_material,
    trim_material,
)
from rig import Rig, joint

frodo = importlib.import_module('frodo')
gorbag = importlib.import_module('gorbag')
mirrored, split, surface, onto = frodo.mirrored, frodo.triangles, frodo.surface, frodo.onto
triangles, cast, on_front = gorbag.triangles, gorbag.cast, gorbag.on_front

SKIN = 0xB8B4A4
RIBS = 0x8E8A7A
LIPS = 0xA0908A
HAIR = 0x4A3E30
WHITE = 0xD2D8D6
IRIS = 0x8DAFCB
GLOW = 0x6A8AA8
TEETH = 0xD8D0AE
MOUTH = 0x2A1E1A
CORD = 0x4B3E31

M = {}


def make_materials():
    M.update(
        team=team_material(),
        skin=material('skin', SKIN, roughness=0.5),
        ribs=material('ribs', RIBS, roughness=0.6),
        lips=material('lips', LIPS, roughness=0.6),
        hair=material('hair', HAIR, roughness=0.5),
        white=material('white', WHITE, roughness=0.4),
        eyes=material('eyes', IRIS, roughness=0.4, emission=GLOW, emission_strength=0.6),
        pupils=material('pupils', EYES, roughness=0.5),
        mouth=material('mouth', MOUTH, roughness=0.8),
        teeth=material('teeth', TEETH, roughness=0.6),
        cord=material('cord', CORD, roughness=0.9),
        trim=trim_material(),
    )


def new_objects(before):
    return [o for o in bpy.context.scene.objects if o not in before]


def clamp01(t):
    return min(max(t, 0.0), 1.0)


PIVOT = V(0, 0.12, 0.2)
LEAN = 32
MID = V(0, 0.12, 0.3)
CURL = 32
CURL_SPAN = 0.16


def hunched(p):
    p = Vector(p)
    t = clamp01((p.z - MID.z) / CURL_SPAN)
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


BODY = (-90, -58, -25, 10, 50, 90)
FLAT_RING = (0, 0, 0, 0, 0, 0)


def body_ring(z, rx, ry, cy, push=FLAT_RING):
    half = []
    for degrees, k in zip(BODY, push):
        a = math.radians(degrees)
        x = 0.0 if abs(degrees) == 90 else (rx + k) * math.cos(a)
        half.append((x, cy + (ry + k) * math.sin(a)))
    return mirrored(z, half)


PELVIS_RINGS = [
    (0.13, 0.05, 0.046, 0.128),
    (0.172, 0.093, 0.079, 0.126),
    (0.205, 0.094, 0.08, 0.124),
    (0.228, 0.086, 0.07, 0.122, (0, 0, 0.012, 0.01, 0, 0)),
    (0.255, 0.066, 0.054, 0.12, (-0.01, -0.004, 0, 0, 0, 0)),
]
CHEST_RINGS = [
    (0.23, 0.062, 0.052, 0.122),
    (0.266, 0.072, 0.058, 0.12, (-0.012, -0.006, 0, 0, 0, 0)),
    (0.29, 0.086, 0.068, 0.118, (-0.014, 0.004, 0.002, 0, 0, 0)),
    (0.31, 0.1, 0.075, 0.117, (0, 0.004, 0.004, 0.004, 0.004, 0)),
    (0.326, 0.094, 0.07, 0.117, (0, 0, -0.003, -0.003, -0.003, 0)),
    (0.348, 0.108, 0.08, 0.116, (0, 0.004, 0.004, 0.004, 0.004, 0)),
    (0.364, 0.104, 0.076, 0.116, (0, 0, -0.003, -0.003, -0.003, 0)),
    (0.388, 0.117, 0.084, 0.117, (0, 0.004, 0.004, 0.002, 0.006, 0)),
    (0.414, 0.112, 0.078, 0.119, (0, 0.002, 0, 0, 0.01, 0)),
    (0.44, 0.078, 0.06, 0.122, (0, 0.008, 0, 0, 0.002, 0)),
    (0.458, 0.048, 0.044, 0.125),
]
SHADOWS = (2, 4, 6)
STERNUM = (0, 9)
SPINE_STRIP = (4, 5)
SPINE = [(0.272, 0.013), (0.302, 0.014), (0.332, 0.015), (0.362, 0.016), (0.392, 0.017), (0.42, 0.017),
         (0.446, 0.015)]
KNOB_RISE = 0.011
BLADES = [(0.028, 0.418), (0.08, 0.416), (0.096, 0.39), (0.076, 0.356), (0.034, 0.372)]
BLADE_RISE = 0.01
NECK = V(0, 0.125, 0.45)
PELVIS, WAIST = V(0, 0.125, 0.2), V(0, 0.12, 0.27)


def rings_of(levels):
    return [body_ring(*level) for level in levels]


def body_inside(c):
    return V(0, 0.12, min(max(c.z, 0.16), 0.44))


def torso():
    rings = rings_of(PELVIS_RINGS)
    verts, faces, _ = loft(rings)
    faces = split(verts, faces, body_inside) + [tuple(range(len(rings[0])))]
    with bone('hips'):
        part('torso', verts, faces, M['skin'], inside=body_inside)
    rings = rings_of(CHEST_RINGS)
    n = len(rings[0])
    verts, faces, bands = loft(rings)
    mats = [1 if b in SHADOWS and k % n not in STERNUM + SPINE_STRIP else 0 for k, b in enumerate(bands)]
    last = (len(rings) - 1) * n
    faces.append(tuple(range(last, last + n)))
    mats.append(0)
    pieces, piece_mats = [], []
    for face, mat in zip(faces, mats):
        cut = split(verts, [face], body_inside) if len(face) == 4 else [face]
        pieces += cut
        piece_mats += [mat] * len(cut)
    with bone('spine'):
        part('chest', verts, pieces, [M['skin'], M['ribs']], piece_mats, inside=body_inside)
        tree = surface(verts, pieces)
        spine(tree)
        blades(tree)


def spine(tree):
    for k, (z, r) in enumerate(SPINE):
        at, out = onto(tree, V(0, 0.6, z), V(0, -1, 0))
        cone(f'knob-{k}', at - 0.006 * out, at + KNOB_RISE * out, r, M['skin'], n=3, phase=90, back=None)


def blades(tree):
    for s in (-1, 1):
        rim = [onto(tree, V(s * x, 0.6, z), V(0, -1, 0), 0.003)[0] for x, z in BLADES]
        middle = sum(rim, Vector()) / len(rim)
        top = onto(tree, V(middle.x, 0.6, middle.z), V(0, -1, 0), BLADE_RISE)[0]
        n = len(rim)
        part(f'blade-{s}', rim + [top], [(i, (i + 1) % n, n) for i in range(n)], M['skin'],
             inside=middle - V(0, 0.02, 0))


LOIN_LOW = (0.145, 0.11, 0.098)
LOIN_HIGH = (0.218, 0.106, 0.094)
LOIN_N = 12
LOIN_PHASE = 15
LOIN_FOLDS = 0.006
CORD_Z = (0.184, 0.207)
CORD_OUT = 0.008
KNOT = (0.012, 0.014)
TAIL = [V(0.006, -0.01, -0.03), V(0.012, -0.016, -0.068)]
FRONT_FLAP = (7, 8, 9, 10)
BACK_FLAP = (1, 2, 3, 4)
FRONT_DROP = 0.05
BACK_DROPS = (0.058, 0.07, 0.076, 0.062)
RAGS = ((0.03, 0.022, 0.028), (0.026, 0.034, 0.02))
FOLDS = (0.012, -0.006, 0.01, -0.008)


def band_at(z):
    (z0, rx0, ry0), (z1, rx1, ry1) = LOIN_LOW, LOIN_HIGH
    t = (z - z0) / (z1 - z0)
    return rx0 + (rx1 - rx0) * t, ry0 + (ry1 - ry0) * t


def loin_ring(z, rx, ry, folds):
    ring = ellipse(0, 0.125, z, rx, ry, LOIN_N, LOIN_PHASE)
    return [p + (folds if k % 2 else 0.0) * V(p.x, p.y - 0.125, 0).normalized() for k, p in enumerate(ring)]


def flap(name, top, drops, rags, out):
    n = len(top)
    bottom = [p + out - V(0, 0, d) for p, d in zip(top, drops)]
    middle = []
    for k, (a, b) in enumerate(zip(top, bottom)):
        fold = FOLDS[k % len(FOLDS)]
        middle.append(a.lerp(b, 0.5) + fold * out.normalized())
    verts = list(top) + middle + bottom
    faces = [(r * n + i, r * n + i + 1, (r + 1) * n + i + 1, (r + 1) * n + i) for r in range(2) for i in range(n - 1)]
    for i, rag in enumerate(rags):
        verts.append(bottom[i].lerp(bottom[i + 1], 0.5) - V(0, 0, rag))
        faces.append((2 * n + i, 2 * n + i + 1, len(verts) - 1))
    part(name, verts, faces, M['team'], outward=out)


def loincloth():
    z0, rx0, ry0 = LOIN_LOW
    z1, rx1, ry1 = LOIN_HIGH
    low = loin_ring(z0, rx0, ry0, LOIN_FOLDS)
    high = loin_ring(z1, rx1, ry1, 0.0)
    verts, faces, _ = loft([low, high])
    belt = part('loincloth', verts, faces, M['team'], inside=lambda c: V(0, 0.125, c.z))
    rings = [ellipse(0, 0.125, z, band_at(z)[0] + CORD_OUT, band_at(z)[1] + CORD_OUT, 8, 22.5) for z in CORD_Z]
    verts, faces, _ = loft(rings)
    cord = part('cord', verts, faces, M['cord'], inside=lambda c: V(0, 0.125, c.z))
    z = sum(CORD_Z) / 2
    at = V(0.02, 0.125 - band_at(z)[1] - CORD_OUT - 0.004, z)
    radius, half = KNOT
    knot = cone('knot', at, at + V(0, 0, half), radius, M['trim'], n=4, phase=45, back=at - V(0, 0, half))
    hunch([belt, cord, knot])
    at = hunched(at)
    ends = [at] + [at + p for p in TAIL]
    bent_tube('cord-tail', ends, [0.007, 0.006, 0.005], M['cord'], n=3, end=ends[-1] + V(0.002, -0.002, -0.014))
    low = [hunched(p) for p in low]
    front = [low[k] for k in FRONT_FLAP]
    flap('loincloth-front', front, [p.z - FRONT_DROP for p in front], RAGS[0], V(0, -0.02, 0))
    back = [low[k] for k in reversed(BACK_FLAP)]
    flap('loincloth-back', back, BACK_DROPS, RAGS[1], V(0, 0.025, 0))


HEAD_SCALE = 1.08
HEAD_SOCKET = V(0, 0.05, 0.07)
HEAD_TILT = -15
NECK_LENGTH = 0.085

SKULL = [
    (0.0, [(0, -0.07), (0.02, -0.068), (0.034, -0.052), (0.04, -0.024), (0.036, 0.008), (0.022, 0.024),
           (0, 0.028)]),
    (0.035, [(0, -0.097), (0.026, -0.095), (0.048, -0.08), (0.06, -0.044), (0.062, 0.002), (0.046, 0.04),
             (0, 0.05)]),
    (0.07, [(0, -0.104), (0.034, -0.1), (0.064, -0.078), (0.08, -0.034), (0.084, 0.022), (0.064, 0.07),
            (0, 0.084)]),
    (0.105, [(0, -0.104), (0.036, -0.099), (0.068, -0.075), (0.09, -0.03), (0.098, 0.032), (0.078, 0.088),
             (0, 0.104)]),
    (0.135, [(0, -0.099), (0.04, -0.097), (0.09, -0.073), (0.11, -0.024), (0.114, 0.042), (0.09, 0.1),
             (0, 0.118)]),
    (0.17, [(0, -0.096), (0.045, -0.093), (0.095, -0.07), (0.118, -0.018), (0.122, 0.046), (0.097, 0.108),
            (0, 0.126)]),
    (0.205, [(0, -0.1), (0.05, -0.1), (0.098, -0.068), (0.122, -0.012), (0.124, 0.052), (0.098, 0.108),
             (0, 0.128)]),
    (0.24, [(0, -0.076), (0.048, -0.072), (0.09, -0.047), (0.111, 0.0), (0.113, 0.052), (0.089, 0.1),
            (0, 0.118)]),
    (0.268, [(0, -0.034), (0.036, -0.03), (0.064, -0.012), (0.077, 0.02), (0.078, 0.056), (0.06, 0.086),
             (0, 0.094)]),
]
SKULL_TOP = V(0, 0.03, 0.288)
SKULL_BOTTOM = V(0, -0.024, -0.008)
SKULL_CENTRE = V(0, 0.01, 0.14)
APEX = V(0, 0.04, 0.282)


def skull_inside(c):
    return V(0, 0.01, min(max(c.z, 0.06), 0.22))


def skull():
    rings = [mirrored(z, half) for z, half in SKULL]
    n = len(rings[0])
    verts, faces, _ = loft(rings)
    top, last = len(verts), (len(rings) - 1) * n
    verts += [SKULL_TOP, SKULL_BOTTOM]
    faces += [(last + i, last + (i + 1) % n, top) for i in range(n)]
    faces += [((i + 1) % n, i, top + 1) for i in range(n)]
    faces = split(verts, faces, skull_inside)
    obj = part('skull', verts, faces, M['skin'], inside=skull_inside)
    return triangles([obj])


EYE = (0.054, 0.153, 0.047, 0.05)
EYE_POINTS = 8
EYE_BULGE = 0.012
IRIS_SIZE = 0.8
PUPIL_SIZE = 0.2
LID = (0.9, 1.12, 0.0035, 0.003, (8, 50, 90, 130, 172), 'skin')
BAG = (0.98, 1.16, 0.004, 0.002, (205, 240, 270, 300, 335), 'lips')


def eye_at(tris, s, f, angle, lift):
    cx, cz, rx, rz = EYE
    a = math.radians(angle)
    return on_front(tris, s * (cx + f * rx * math.cos(a)), cz + f * rz * math.sin(a), lift)


def white_lift(f):
    return 0.003 + EYE_BULGE * (1 - f)


def eyes(tris):
    for s in (-1, 1):
        angles = [360 * i / EYE_POINTS for i in range(EYE_POINTS)]
        rim = [eye_at(tris, s, 1.0, a, 0.003) for a in angles]
        middle = eye_at(tris, s, 0.0, 0, white_lift(0.0))
        n = len(rim)
        fan = [(i, (i + 1) % n, n) for i in range(n)]
        part(f'eye-white-{s}', rim + [middle], fan, M['white'], outward=V(0, -1, 0))
        ring = [eye_at(tris, s, IRIS_SIZE, a + 22.5, white_lift(IRIS_SIZE) + 0.0025) for a in angles]
        centre = eye_at(tris, s, 0.0, 0, white_lift(0.0) + 0.004)
        part(f'iris-{s}', ring + [centre], fan, M['eyes'], outward=V(0, -1, 0))
        pupil = [eye_at(tris, s, PUPIL_SIZE, 60 * i, white_lift(0.0) + 0.0045) for i in range(6)]
        part(f'pupil-{s}', pupil, [(0, 1, 2), (0, 2, 3), (0, 3, 4), (0, 4, 5)], M['pupils'], outward=V(0, -1, 0))
        lid(tris, s, 'lid', LID)
        lid(tris, s, 'bag', BAG)


def lid(tris, s, name, spec):
    inner, outer, lift_in, lift_out, angles, mat = spec
    rows = [[eye_at(tris, s, inner, a, white_lift(inner) + lift_in) for a in angles],
            [eye_at(tris, s, outer, a, lift_out) for a in angles]]
    verts, faces, _ = loft(rows, closed=False)
    part(f'{name}-{s}', verts, faces, M[mat], outward=V(0, -1, 0))


NOSE = [V(0, -0.1, 0.13), V(0, -0.11, 0.116), V(0, -0.123, 0.101), V(0, -0.108, 0.091)]
NOSE_WING, NOSE_CHEEK = V(0.019, -0.101, 0.094), V(0.012, -0.1, 0.116)
NOSE_FACES = [(0, 5, 1), (5, 4, 1), (1, 4, 2), (4, 3, 2), (0, 1, 7), (7, 1, 6), (1, 2, 6), (6, 2, 3)]


def nose():
    def flip(p):
        return V(-p.x, p.y, p.z)

    verts = NOSE + [NOSE_WING, NOSE_CHEEK, flip(NOSE_WING), flip(NOSE_CHEEK)]
    part('nose', verts, NOSE_FACES, M['skin'], inside=V(0, -0.085, 0.108))
    for s in (-1, 1):
        a, b, c = verts[3], verts[4 if s > 0 else 6], verts[2]
        hole = [a.lerp(b, 0.55) + V(0, 0, -0.0015), c.lerp(b, 0.45) + V(0, 0, -0.0015), a.lerp(c, 0.4)]
        part(f'nostril-{s}', hole, [(0, 1, 2)], M['mouth'], outward=V(0, -0.3, -1))


MOUTH_LINE = [(0.062, 0.071), (0.032, 0.08), (0.0, 0.077), (-0.032, 0.08), (-0.062, 0.071)]
MOUTH_LOW = [(0.032, 0.055), (0.0, 0.052), (-0.032, 0.055)]
MOUTH_CENTRE = (0.0, 0.066)
UPPER_LIP = 0.006
LOWER_LIP = 0.006
TEETH_AT = [(0.024, 0.079, -0.02, 0.008), (-0.016, 0.08, -0.016, 0.007), (0.006, 0.053, 0.014, 0.007),
            (-0.034, 0.056, 0.011, 0.006)]
BITE = V(0, -0.098, 0.068)


def mouth(tris):
    outline = MOUTH_LINE + MOUTH_LOW
    verts = [on_front(tris, x, z, 0.003) for x, z in [MOUTH_CENTRE] + outline]
    n = len(outline)
    part('mouth', verts, [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)], M['mouth'], outward=V(0, -1, 0))
    rows = [[on_front(tris, x, z, 0.004) for x, z in MOUTH_LINE],
            [on_front(tris, x * 1.04, z + UPPER_LIP, 0.006) for x, z in MOUTH_LINE]]
    verts, faces, _ = loft(rows, closed=False)
    part('upper-lip', verts, faces, M['lips'], outward=V(0, -1, 0.2))
    lower = [MOUTH_LINE[0]] + MOUTH_LOW + [MOUTH_LINE[-1]]
    rows = [[on_front(tris, x, z, 0.004) for x, z in lower],
            [on_front(tris, x * 0.9, z - LOWER_LIP, 0.006) for x, z in lower]]
    verts, faces, _ = loft(rows, closed=False)
    part('lower-lip', verts, faces, M['lips'], outward=V(0, -1, -0.2))
    verts = []
    for x, z, length, half in TEETH_AT:
        verts += [on_front(tris, x - half, z, 0.0065), on_front(tris, x + half, z, 0.0065),
                  on_front(tris, x + 0.2 * half, z + length, 0.0065)]
    part('teeth', verts, [(3 * k, 3 * k + 1, 3 * k + 2) for k in range(len(TEETH_AT))], M['teeth'],
         outward=V(0, -1, 0))


EAR_ROOT = V(0.108, 0.03, 0.152)
EAR_ALONG = V(0.78, 0.5, 0.36)
EAR_FACING = V(0.3, -0.85, 0.2)
EAR_ROWS = [(0.0, 0.03, -0.032), (0.03, 0.04, -0.034), (0.058, 0.032, -0.02), (0.08, 0.016, -0.006)]
EAR_TIP = 0.098
EAR_CUP = 0.012


def ears():
    for s in (-1, 1):
        u = V(s * EAR_ALONG.x, EAR_ALONG.y, EAR_ALONG.z).normalized()
        n = V(s * EAR_FACING.x, EAR_FACING.y, EAR_FACING.z)
        n = (n - n.dot(u) * u).normalized()
        v = n.cross(u)
        if v.z < 0:
            v = -v
        origin = V(s * EAR_ROOT.x, EAR_ROOT.y, EAR_ROOT.z)
        verts = []
        for k, (t, up, low) in enumerate(EAR_ROWS):
            cup = EAR_CUP if 0 < k < len(EAR_ROWS) - 1 else 0.0
            for w, sink in ((up, 0.0), ((up + low) / 2, cup), (low, 0.0)):
                verts.append(origin + t * u + w * v - sink * n)
        verts.append(origin + EAR_TIP * u + 0.006 * v)
        tip = len(verts) - 1
        faces = []
        for k in range(len(EAR_ROWS) - 1):
            a, b = 3 * k, 3 * (k + 1)
            faces += [(a, b, b + 1, a + 1), (a + 1, b + 1, b + 2, a + 2)]
        last = 3 * (len(EAR_ROWS) - 1)
        faces += [(last, tip, last + 1), (last + 1, tip, last + 2)]
        part(f'ear-{s}', verts, faces, M['skin'], outward=n)


STRANDS = [
    ([(25, 0.272), (34, 0.25), (42, 0.222), (48, 0.188)], V(0.014, 0.03, -0.08), 0.012),
    ([(-25, 0.272), (-35, 0.25), (-44, 0.224), (-52, 0.19)], V(-0.016, 0.03, -0.075), 0.012),
    ([(80, 0.268), (92, 0.248), (102, 0.214), (108, 0.172)], V(0.012, 0.02, -0.075), 0.013),
    ([(-78, 0.266), (-90, 0.246), (-100, 0.212), (-106, 0.17)], V(-0.012, 0.022, -0.07), 0.012),
    ([(2, 0.266), (3, 0.244), (4, 0.208), (5, 0.16)], V(0.004, 0.03, -0.07), 0.011),
    ([(140, 0.276), (124, 0.27), (106, 0.258), (92, 0.24)], V(0.02, 0.03, -0.06), 0.01),
]
STRAND_LIFT = 0.006
CLIP = 2, 0.55, 0.02, 0.014


def heading(degrees):
    a = math.radians(degrees)
    return V(math.sin(a), math.cos(a), 0)


def on_skull(tris, degrees, z, lift):
    way = heading(degrees)
    origin = V(0, SKULL_CENTRE.y, z)
    hit = cast(tris, origin, way)
    if hit is None:
        raise ValueError(f'nothing of the skull at {degrees} degrees, {z}')
    return hit + lift * way, way


def strand(name, points, outs, width):
    rows = []
    for k, (p, out) in enumerate(zip(points, outs)):
        ahead = points[min(k + 1, len(points) - 1)] - points[max(k - 1, 0)]
        across = ahead.cross(out).normalized()
        w = width * (1.0 - 0.3 * k / (len(points) - 1))
        rows.append([p - w * across, p + w * across])
    verts, faces, _ = loft(rows, closed=False)
    tip = points[-1] + 0.6 * (points[-1] - points[-2])
    verts.append(tip)
    last = 2 * (len(rows) - 1)
    faces.append((last, last + 1, len(verts) - 1))
    part(name, verts, faces, M['hair'], outward=outs[1])


def hair(tris):
    for k, (path, hang, width) in enumerate(STRANDS):
        placed = [on_skull(tris, degrees, z, STRAND_LIFT) for degrees, z in path]
        points = [p for p, _ in placed] + [placed[-1][0] + hang]
        outs = [out for _, out in placed] + [placed[-1][1]]
        strand(f'strand-{k}', points, outs, width)
        if k == CLIP[0]:
            _, at, half, radius = CLIP
            middle = points[-2].lerp(points[-1], at) + 0.004 * outs[-1]
            along = (points[-1] - points[-2]).normalized()
            cone('clip', middle, middle + half * along, radius, M['trim'], n=4, phase=45, back=middle - half * along)


def head():
    tris = skull()
    eyes(tris)
    nose()
    mouth(tris)
    ears()
    hair(tris)


def head_frame(at):
    return (Matrix.Translation(at) @ Matrix.Rotation(math.radians(HEAD_TILT), 4, 'X')
            @ Matrix.Scale(HEAD_SCALE, 4) @ Matrix.Translation(-HEAD_SOCKET))


NECK_RADII = [0.044, 0.04, 0.033, 0.036]
NECK_CORDS = 0.006
NECK_APPLE = 0.008


def neck(root, socket):
    way = (socket - root).normalized()
    points = [root - 0.03 * way, root + 0.01 * way, root.lerp(socket, 0.55), socket + 0.03 * way]
    rings = path_rings(points, NECK_RADII, 6, 30, side=V(1, 0, 0))
    centre = points[2]
    for i in (3, 5):
        rings[2][i] += NECK_CORDS * (rings[2][i] - centre).normalized()
    rings[2][4] += NECK_APPLE * (rings[2][4] - centre).normalized()
    verts, faces, _ = loft(rings)
    part('neck', verts, faces, M['skin'], inside=nearest_on_polyline(points))


UPPER_ARM, FOREARM = 0.22, 0.23
THIGH, SHIN = 0.24, 0.25

PALM = [(0.0, 0.02, 0.012), (0.045, 0.034, 0.015), (0.084, 0.032, 0.01)]
THUMB = ((0.02, 0.028, 0.0), (0.05, 0.052, 0.006), (0.075, 0.064, -0.004), (0.094, 0.07, -0.016), 0.012)

FLAT = [
    ((0.078, 0.022, 0.0), (0.118, 0.034, 0.012), (0.15, 0.042, 0.002), (0.174, 0.048, -0.011), 0.012),
    ((0.084, 0.0, 0.0), (0.128, 0.0, 0.014), (0.162, -0.002, 0.002), (0.188, -0.004, -0.011), 0.012),
    ((0.078, -0.022, 0.0), (0.118, -0.036, 0.012), (0.148, -0.048, 0.0), (0.168, -0.057, -0.011), 0.011),
]
CLAW = [
    ((0.078, 0.022, 0.0), (0.118, 0.032, 0.008), (0.14, 0.038, -0.02), (0.146, 0.04, -0.052), 0.012),
    ((0.084, 0.0, 0.0), (0.126, 0.0, 0.008), (0.15, -0.002, -0.022), (0.156, -0.004, -0.055), 0.012),
    ((0.078, -0.022, 0.0), (0.116, -0.034, 0.006), (0.136, -0.042, -0.02), (0.14, -0.048, -0.05), 0.011),
]
CLAW_THUMB = ((0.02, 0.028, 0.0), (0.05, 0.052, 0.004), (0.07, 0.06, -0.02), (0.074, 0.062, -0.048), 0.012)

L_WRIST, L_AHEAD = V(0.2, -0.235, 0.05), V(-0.1, -1, -0.2)
R_WRIST, R_AHEAD = V(-0.2, -0.3, 0.142), V(0.1, -1, -0.45)


def hand(name, wrist, ahead, up, inner, fingers, thumb):
    ahead = Vector(ahead).normalized()
    up = Vector(up)
    up = (up - up.dot(ahead) * ahead).normalized()
    across = up.cross(ahead) * inner

    def at(a, s, u):
        return wrist + a * ahead + s * across + u * up

    rings = [[at(a, x * w, y * t) for x, y in ((1, 0), (0.55, 1), (-0.55, 1), (-1, 0), (-0.55, -1), (0.55, -1))]
             for a, w, t in PALM]
    verts, faces, _ = loft(rings)
    faces += [tuple(range(6)), tuple(range(12, 18))]
    part(f'{name}-palm', verts, faces, M['skin'], inside=at(0.04, 0, 0))
    for k, (*joints, r) in enumerate(fingers + [thumb]):
        points = [at(*p) for p in joints]
        bent_tube(f'{name}-finger-{k}', points[:-1], [1.0 * r, 0.9 * r, 0.7 * r], M['skin'], n=3, phase=90,
                  side=up.cross(ahead), end=points[-1])


KNOB = 0.024
SOCKET = 0.02
ARM = ([0.036, 0.028, 0.027], [(0.3, 0.029), (0.8, 0.021), (1.0, 0.019)])
LEG = ([0.05, 0.04, 0.033], [(0.28, 0.034), (0.8, 0.024), (1.08, 0.021)])


def limb(name, upper, lower, root, middle, end, radii):
    along = (middle - root).normalized()
    upper_radii, lower_stations = radii
    with bone(upper):
        bent_tube(f'{name}-upper', [root, root.lerp(middle, 0.5), middle], upper_radii, M['skin'], n=6,
                  end=middle + KNOB * along)
    down = end - middle
    points = [middle] + [middle + t * down for t, _ in lower_stations]
    with bone(lower):
        bent_tube(f'{name}-lower', points, [upper_radii[-1]] + [r for _, r in lower_stations], M['skin'], n=6,
                  start=middle - SOCKET * down.normalized())


ARMS = {
    'left': (L_WRIST, L_AHEAD, V(0, 0, 1), FLAT, THUMB, V(0.7, 0.3, 0.12)),
    'right': (R_WRIST, R_AHEAD, V(0, 0.5, 1), CLAW, CLAW_THUMB, V(-0.6, 0.35, 0.2)),
}


def arms(pose=None):
    for side, sign in (('left', 1), ('right', -1)):
        wrist, ahead, up, fingers, thumb, pole = (pose or {}).get(side, ARMS[side])
        s = side[0]
        shoulder = hunched(V(sign * 0.1, 0.12, 0.405))
        elbow = bend(shoulder, wrist, UPPER_ARM, FOREARM, shoulder + pole)
        ahead = ahead.normalized()
        limb(f'arm-{side}', f'upper_arm_{s}', f'forearm_{s}', shoulder, elbow, wrist + 0.02 * ahead, ARM)
        with bone(f'hand_{s}'):
            hand(f'hand-{side}', wrist, ahead, up, -sign, fingers, thumb)
        joint(f'shoulder_{s}', shoulder)
        joint(f'elbow_{s}', elbow)
        joint(f'wrist_{s}', wrist)
        joint(f'fist_{s}', wrist + 0.12 * ahead)


FOOT = [
    [(0.0, 0.104, 0.0), (0.03, 0.088, 0.0), (0.044, 0.04, 0.0), (0.05, -0.04, 0.0), (0.058, -0.11, 0.0),
     (0.048, -0.158, 0.0), (0.012, -0.172, 0.0), (-0.024, -0.166, 0.0), (-0.052, -0.146, 0.0),
     (-0.062, -0.08, 0.0), (-0.048, 0.0, 0.0), (-0.032, 0.084, 0.0)],
    [(0.0, 0.096, 0.036), (0.028, 0.08, 0.036), (0.038, 0.036, 0.044), (0.044, -0.04, 0.036), (0.052, -0.106, 0.026),
     (0.043, -0.15, 0.022), (0.012, -0.162, 0.022), (-0.022, -0.157, 0.022), (-0.047, -0.138, 0.022),
     (-0.055, -0.078, 0.026), (-0.042, 0.0, 0.038), (-0.028, 0.078, 0.036)],
    [(0.0, 0.052, 0.075), (0.009, 0.05, 0.075), (0.014, 0.042, 0.074), (0.015, 0.032, 0.073), (0.013, 0.022, 0.071),
     (0.006, 0.017, 0.07), (0.0, 0.016, 0.07), (-0.006, 0.017, 0.07), (-0.013, 0.022, 0.071),
     (-0.015, 0.032, 0.073), (-0.014, 0.042, 0.074), (-0.009, 0.05, 0.075)],
]
TOES = [
    ((0.038, -0.13, 0.016), (0.05, -0.19, 0.026), (0.058, -0.235, 0.013), (0.061, -0.253, 0.007), 0.017),
    ((0.012, -0.14, 0.015), (0.016, -0.2, 0.024), (0.018, -0.245, 0.012), (0.019, -0.262, 0.007), 0.014),
    ((-0.016, -0.135, 0.014), (-0.022, -0.19, 0.022), (-0.028, -0.232, 0.011), (-0.03, -0.248, 0.006), 0.013),
    ((-0.042, -0.122, 0.013), (-0.052, -0.168, 0.02), (-0.062, -0.204, 0.01), (-0.065, -0.219, 0.006), 0.012),
]
FOOT_SCALE = 1.15
ANKLE = (0.0, 0.035, 0.07)
ANKLE_KNOBS = ((0.02, 0.034, 0.066), (-0.021, 0.03, 0.07))

R_FOOT, R_YAW = V(-0.2, 0.15, 0), -25
L_FOOT, L_YAW = V(0.2, 0.13, 0), 25


def foot(name, at, yaw, inner):
    spin = Matrix.Rotation(math.radians(yaw), 3, 'Z')

    def place(p):
        return at + spin @ (FOOT_SCALE * V(inner * p[0], p[1], p[2]))

    rings = [[place(p) for p in ring] for ring in FOOT]
    verts, faces, _ = loft(rings)
    axis = nearest_on_polyline([place((0, 0.05, 0.035)), place((0, -0.12, 0.014))])
    faces = split(verts, faces, axis) + [tuple(range(len(FOOT[0])))]
    part(name, verts, faces, M['skin'], inside=axis)
    across = spin @ V(1, 0, 0)
    for k, (*joints, r) in enumerate(TOES):
        points = [place(p) for p in joints]
        bent_tube(f'{name}-toe-{k}', points[:-1], [(FOOT_SCALE * r, 0.8 * FOOT_SCALE * r)] * 2 + [
            (0.75 * FOOT_SCALE * r, 0.6 * FOOT_SCALE * r)], M['skin'], n=3, phase=90, side=across, end=points[-1])
    for k, p in enumerate(ANKLE_KNOBS):
        out = spin @ V(inner * math.copysign(1, p[0]), 0, 0)
        knob = place(p)
        cone(f'{name}-ankle-{k}', knob - 0.006 * out, knob + 0.014 * out, 0.014, M['skin'], n=3, phase=90, back=None)
    joint(f'toe_{"r" if inner > 0 else "l"}', place((0.0, -0.15, 0.015)))
    return place(ANKLE)


FEET = ((R_FOOT, R_YAW), (L_FOOT, L_YAW))


def legs(leash=None, stance=None):
    for (side, sign), (at, yaw) in zip((('right', -1), ('left', 1)), stance or FEET):
        s = side[0]
        with bone(f'foot_{s}'):
            ankle = foot(f'foot-{side}', at, yaw, -sign)
        hip = hunched(V(sign * 0.065, 0.125, 0.2))
        pole = hip + V(sign * 0.5, -0.4, 0.4)
        knee = bend(hip, ankle, THIGH, SHIN, pole)
        limb(f'leg-{side}', f'thigh_{s}', f'shin_{s}', hip, knee, ankle, LEG)
        if side == 'left' and leash is not None:
            leash(knee, ankle)
        joint(f'hip_{s}', hip)
        joint(f'knee_{s}', knee)
        joint(f'ankle_{s}', ankle)


SHIFT = V(0, 0.07, 0)


RIG = Rig(
    clips={
        'move': ('scuttle', {}),
        'attack': ('rake', {}),
        'cast': ('bites', {}),
        'stun': ('cowed', {}),
        'death': ('sprawl', {}),
    },
)


def build(leash=None, stance=None, pose=None, mouthful=None):
    reset()
    make_materials()
    legs(leash, stance)
    before = set(bpy.context.scene.objects)
    torso()
    hunch(new_objects(before))
    with bone('hips'):
        loincloth()
    joint('pelvis', hunched(PELVIS))
    joint('waist', hunched(WAIST))
    root = hunched(NECK)
    along = (hunched(NECK + V(0, 0, 0.02)) - root).normalized()
    socket = root + NECK_LENGTH * (along + V(0, 0, 0.6)).normalized()
    before = set(bpy.context.scene.objects)
    with bone('head'):
        head()
    joint('crown', APEX)
    frame = head_frame(socket)
    for obj in new_objects(before):
        obj.data.transform(frame)
    with bone('head'):
        neck(root, socket)
        if mouthful is not None:
            mouthful(frame @ BITE)
    joint('neck', root)
    arms(pose)
    for obj in bpy.context.scene.objects:
        obj.data.transform(Matrix.Translation(SHIFT))
    return RIG


def main():
    finish('gollum', rig=build())


if __name__ == '__main__':
    main()
