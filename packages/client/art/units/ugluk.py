import importlib
import math
import os
import sys

import bpy
from mathutils import Matrix, Vector, geometry

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from clips import Body, Bow, Keys, fit, frames_for, timed
from kit import (
    BOOTS,
    CLOTH,
    EYES,
    LEATHER,
    MAIL,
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
    nearest_on_polyline,
    part,
    reset,
    segment,
    strand,
    team_material,
    trim_material,
    tube,
)
from rig import Clip, Rig, hold, joint

gorbag = importlib.import_module('gorbag')
triangles, cast, on_front, outline, edge_z = gorbag.triangles, gorbag.cast, gorbag.on_front, gorbag.outline, gorbag.edge_z

SKIN = 0x30261F
HAIR = 0x131211
STUDDED = 0x5A4630
IRON = 0x4C5056
BONE = 0xD5CAA8
PAINT = 0xE4E0D4
GLARE = 0xC4AA62
YEW = 0xA67844
YEW_BACK = 0x7C5530
SHAFT = 0x2A2622
FEATHER = 0xB3AC9E
STRAP = 0x33271E
NAILS = 0x6B5E48

M = {}


def make_materials():
    M.update(
        team=team_material(),
        trim=trim_material(),
        skin=material('skin', SKIN, roughness=0.85),
        hair=material('hair', HAIR, roughness=0.95),
        iron=material('iron', IRON, roughness=0.55, metallic=0.12),
        mail=material('mail', MAIL, roughness=0.8, metallic=0.05),
        steel=material('steel', STEEL, roughness=0.5, metallic=0.1),
        leather=material('leather', LEATHER, roughness=0.85),
        studded=material('studded-leather', STUDDED, roughness=0.8),
        strap=material('strap', STRAP, roughness=0.85),
        boots=material('boots', BOOTS, roughness=0.9),
        cloth=material('cloth', CLOTH, roughness=0.9),
        bone=material('bone', BONE, roughness=0.7),
        paint=material('paint', PAINT, roughness=0.8),
        eyes=material('eyes', GLARE, roughness=0.6),
        mouth=material('mouth', EYES, roughness=0.6),
        nails=material('nails', NAILS, roughness=0.6),
        yew=material('yew', YEW, roughness=0.6),
        yew_back=material('yew-back', YEW_BACK, roughness=0.6),
        shaft=material('shaft', SHAFT, roughness=0.6),
        feather=material('feather', FEATHER, roughness=0.9),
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


PIVOT = V(0, 0.03, 0.62)
LEAN = 6
HIPS_YAW = -10
TWIST = -20
TWIST_FROM, TWIST_SPAN = 0.62, 0.3
HEAD_YAW = 36


def smooth(t):
    t = min(max(t, 0.0), 1.0)
    return t * t * (3 - 2 * t)


def yaw(degrees):
    return Matrix.Rotation(math.radians(degrees), 3, 'Z')


def unleaned(p):
    return PIVOT + Matrix.Rotation(math.radians(-6), 3, 'X') @ (Vector(p) - PIVOT)


def posed(p):
    p = Vector(p)
    s = smooth((p.z - TWIST_FROM) / TWIST_SPAN)
    p = yaw(HIPS_YAW + TWIST * s) @ p
    return PIVOT + Matrix.Rotation(math.radians(LEAN * s), 3, 'X') @ (p - PIVOT)


def pose(objects):
    for obj in objects:
        for v in obj.data.vertices:
            v.co = posed(v.co)


def head_placed(p):
    base = posed(HEAD)
    return base + yaw(HEAD_YAW) @ (posed(p) - base)


def hit(tris, origin, way):
    best = None
    for a, b, c in tris:
        point = geometry.intersect_ray_tri(a, b, c, way, origin, True)
        if point is not None and (best is None or (point - origin).length < (best[0] - origin).length):
            normal = (b - a).cross(c - a).normalized()
            best = (point, normal if normal.dot(way) < 0 else -normal)
    if best is None:
        raise ValueError(f'nothing from {tuple(origin)} along {tuple(way)}')
    return best


def rivet(name, at, out, size=0.022, rise=0.018):
    out = Vector(out).normalized()
    cone(name, at - 0.004 * out, at + rise * out, size, M['trim'], n=4, phase=45, back=None)


R_HIP, R_KNEE, R_ANKLE, R_YAW = V(-0.125, 0.06, 0.62), V(-0.16, 0.05, 0.35), V(-0.18, 0.13, 0.1), -16
L_HIP, L_KNEE, L_ANKLE, L_YAW = V(0.125, 0.0, 0.62), V(0.165, -0.14, 0.36), V(0.18, -0.1, 0.1), 12

SOLE = [
    (0.0, [(0.1, -0.02), (0.086, 0.097), (0.066, -0.19)]),
    (0.03, [(0.1, -0.017), (0.086, 0.094), (0.066, -0.186)]),
]
BOOT_RINGS = [
    (0.026, [(0.093, -0.02), (0.079, 0.089), (0.06, -0.18)]),
    (0.075, [(0.096, -0.01), (0.083, 0.087), (0.055, -0.138)]),
    (0.17, [(0.084, 0.0), (0.076, 0.078), (0.064, -0.058)]),
]
THIGH = [(-0.1, 0.11), (1.1, 0.086)]
GREAVE = [(-0.1, 0.08), (0.32, 0.088), (1.25, 0.066)]
CUFF = (0.135, 0.215, 0.09, 0.083)
KNEE_COP = (0.078, 0.056, 0.05, 0.118)


def boot(side, ankle, yaw_degrees):
    spin = Matrix.Rotation(math.radians(yaw_degrees), 3, 'Z')
    at = V(ankle.x, ankle.y, 0)

    def rings(levels):
        return [[at + spin @ V(x, y, z) for x, y in outline(*ring)] for z, ring in levels]

    verts, faces, _ = loft(rings(SOLE))
    faces.append(tuple(range(6)))
    part(f'sole-{side}', verts, faces, M['strap'], inside=at + V(0, 0, 0.015))
    verts, faces, _ = loft(rings(BOOT_RINGS))
    part(f'boot-{side}', verts, faces, M['boots'], inside=at + V(0, 0, 0.07))


def cuff(side, knee, ankle):
    low, high, r_low, r_high = CUFF
    along = (knee - ankle).normalized()
    start = ankle + along * ((low - ankle.z) / along.z)
    end = ankle + along * ((high - ankle.z) / along.z)
    rings = segment(start, end, [(0, r_low), (1, r_high)], 6, 30)
    rings[1] = [p - (0.016 if i % 2 else 0.0) * along for i, p in enumerate(rings[1])]
    verts, faces, _ = loft(rings)
    part(f'cuff-{side}', verts, faces, M['leather'], inside=lambda c: ankle + along * (c - ankle).dot(along))


def knee_cop(side, hip, knee, ankle):
    rim_r, dome_r, dome_out, tip_out = KNEE_COP
    forward = knee - (hip + ankle) / 2
    forward = V(forward.x, forward.y - 0.08, 0).normalized()
    rim, dome = segment(knee, knee + forward, [(0, rim_r), (dome_out, dome_r)], 5, 90)
    tip = knee + tip_out * forward + V(0, 0, 0.014)
    verts = rim + dome + [tip]
    faces = [(i, (i + 1) % 5, 5 + (i + 1) % 5, 5 + i) for i in range(5)]
    faces += [(5 + i, 5 + (i + 1) % 5, 10) for i in range(5)]
    part(f'knee-{side}', verts, faces, M['iron'], inside=knee)


def legs():
    for side, hip, knee, ankle, yaw_degrees in (('right', R_HIP, R_KNEE, R_ANKLE, R_YAW),
                                                ('left', L_HIP, L_KNEE, L_ANKLE, L_YAW)):
        s = side[0]
        hip = posed(hip)
        with bone(f'thigh_{s}'):
            tube(f'thigh-{side}', hip, knee, THIGH, M['cloth'])
        with bone(f'shin_{s}'):
            tube(f'greave-{side}', knee, ankle, GREAVE, M['iron'], phase=30)
            knee_cop(side, hip, knee, ankle)
            cuff(side, knee, ankle)
        with bone(f'foot_{s}'):
            boot(side, ankle, yaw_degrees)
        joint(f'hip_{s}', hip)
        joint(f'knee_{s}', knee)
        joint(f'ankle_{s}', ankle)
        joint(f'toe_{s}', V(ankle.x, ankle.y, 0) + Matrix.Rotation(math.radians(yaw_degrees), 3, 'Z') @ V(0, -0.15, 0.03))


N_BODY, BODY_PHASE = 10, 18
FRONT, FRONT_SIDES = 7, (6, 8)
SKIRT = [(0.71, 0.226, 0.17, 0.02, 0.0), (0.615, 0.222, 0.168, 0.02, 0.0), (0.5, 0.252, 0.194, 0.02, 0.034)]
BELT = [(0.668, 0.25, 0.198, 0.02, 0.0), (0.752, 0.252, 0.2, 0.02, 0.0)]
INSIDE_BELT = (0.69, 0.214, 0.162, 0.02)
CUIRASS = [
    (0.78, 0.248, 0.18, 0.02, 0.0),
    (0.88, 0.292, 0.2, 0.02, 0.022),
    (0.97, 0.3, 0.196, 0.032, 0.014),
    (1.035, 0.255, 0.172, 0.04, 0.0),
    (1.095, 0.15, 0.13, 0.04, 0.0),
]
BUCKLE = (0.71, 0.05, 0.04, 0.014)
STUDS = [(-0.15, 0.8, -1), (-0.05, 0.79, -1), (0.05, 0.79, -1), (0.15, 0.8, -1), (-0.2, 0.92, -1), (-0.07, 0.905, -1),
         (0.07, 0.905, -1), (0.2, 0.92, -1), (-0.13, 0.83, 1), (0.13, 0.83, 1), (-0.19, 0.95, 1), (0.19, 0.95, 1)]


def body_ring(z, rx, ry, cy, chest):
    ring = ellipse(0, cy, z, rx, ry, N_BODY, BODY_PHASE)
    for k in FRONT_SIDES:
        ring[k].y -= chest
    ring[FRONT].y -= 0.45 * chest
    return ring


def hem_ring(z, rx, ry, cy, drop):
    ring = body_ring(z, rx, ry, cy, 0.0)
    for k, p in enumerate(ring):
        p.z -= drop if k % 2 else 0.0
    return ring


def torso():
    def inside(c):
        return V(0, 0.02, min(max(c.z, 0.5), 1.05))

    with bone('hips'):
        verts, faces, _ = loft([hem_ring(*level) for level in SKIRT])
        part('skirt', verts, faces, M['mail'], inside=inside)
        verts, faces, _ = loft([body_ring(*level) for level in BELT])
        part('belt', verts, faces, M['leather'], inside=inside)
        z, half_w, half_h, proud = BUCKLE
        front = body_ring(z, *BELT[0][1:])[FRONT].y - proud
        axes = [V(0, -1, 0), V(1, 0, 0), V(0, 0, 1)]
        box('buckle', V(0, front, z), axes, (proud, half_w, half_h), M['trim'], 0.7)
    z, rx, ry, cy = INSIDE_BELT
    with bone('spine'):
        rings = [body_ring(z, rx, ry, cy, 0.0)] + [body_ring(*level) for level in CUIRASS]
        verts, faces, _ = loft(rings)
        face_mats = [0] * len(faces)
        faces.append(tuple(range(len(verts) - N_BODY, len(verts))))
        face_mats.append(1)
        cuirass = part('cuirass', verts, faces, [M['studded'], M['skin']], face_mats, inside=inside)
        studs(triangles([cuirass]))
    joint('pelvis', PIVOT)
    joint('waist', V(0, cy, z))
    return cuirass


def studs(tris):
    for k, (x, z, side) in enumerate(STUDS):
        at, normal = hit(tris, V(x, side * 1.0, z), V(0, -side, 0))
        rivet(f'stud-{k}', at, normal, 0.02, 0.018)


TABARD_COLUMNS = (-0.19, -0.114, -0.038, 0.038, 0.114, 0.19)
TABARD_ROWS = ((0.716, 0.0, 0.0), (0.575, 0.024, 0.006), (0.44, 0.05, 0.018))
TABARD_HUG = (0.25, 0.196, 0.02)
TONGUES = {-1: (0.075, 0.1, 0.05, 0.095, 0.07), 1: (0.085, 0.06, 0.1, 0.065, 0.09)}


def tabard():
    rx, ry, cy = TABARD_HUG
    with bone('hips'):
        for side, name in ((-1, 'front'), (1, 'back')):
            rows = []
            for z, out, fold in TABARD_ROWS:
                row = []
                for k, x in enumerate(TABARD_COLUMNS):
                    depth = ry * math.sqrt(max(1 - (x / rx) ** 2, 0.0))
                    row.append(V(x, cy + side * (depth + out + (fold if k % 2 else 0.0)), z))
                rows.append(row)
            verts, faces, _ = loft(rows, closed=False)
            hem = len(verts) - len(TABARD_COLUMNS)
            for k, drop in enumerate(TONGUES[side]):
                a, b = verts[hem + k], verts[hem + k + 1]
                verts.append(a.lerp(b, 0.5) + V(0, side * 0.012, -drop))
                faces.append((hem + k, hem + k + 1, len(verts) - 1))
            part(f'tabard-{name}', verts, faces, M['team'], outward=V(0, side, 0))


PAULDRON = {s: V(s * 0.28, 0.04, 0.9) for s in (-1, 1)}
LAMES = [((3, 0.15), (34, 0.16)), ((28, 0.156), (58, 0.172)), ((52, 0.166), (80, 0.186))]
LAME_COLUMNS = (-72, -36, 0, 36, 72)
LAME_LIP = 0.014
PAULDRON_RIVETS = [(0, 20, 0), (1, 44, -36), (1, 44, 36)]


def shell_point(s, alpha, beta, radius):
    out, up, fore = V(s, 0, 0), V(0, 0, 1), V(0, -1, 0)
    a, b = math.radians(alpha), math.radians(beta)
    return PAULDRON[s] + radius * (math.sin(a) * out + math.cos(a) * (math.cos(b) * up + math.sin(b) * fore))


def pauldron(s):
    centre = PAULDRON[s]
    with bone('spine'):
        for k, ((a0, r0), (a1, r1)) in enumerate(LAMES):
            upper = [shell_point(s, a0, b, r0) for b in LAME_COLUMNS]
            lower = [shell_point(s, a1, b, r1) for b in LAME_COLUMNS]
            lip = [p + LAME_LIP * (centre - p).normalized() + V(0, 0, 0.008) for p in lower]
            verts, faces, bands = loft([upper, lower, lip], closed=False)
            part(f'pauldron-{s}-{k}', verts, faces, [M['studded'], M['strap']], bands, inside=centre)
        for k, (lame, alpha, beta) in enumerate(PAULDRON_RIVETS):
            (_, r0), (_, r1) = LAMES[lame]
            at = shell_point(s, alpha, beta, (r0 + r1) / 2)
            rivet(f'pauldron-rivet-{s}-{k}', at, at - centre, 0.02, 0.016)


HEAD = unleaned(V(0, -0.085, 0.982))
HEAD_SCALE = 1.15
TOP = (0, 0.03, 0.385)
SKULL_CENTRE = (0, -0.01, 0.17)

SKULL = [
    (0.0, [(0, -0.178, 0.04), (0.05, -0.17, 0.036), (0.095, -0.138, 0.028), (0.125, -0.078, 0.018), (0.13, -0.01, 0.0),
           (0.09, 0.04, -0.03), (0, 0.05, -0.042)]),
    (0.07, [(0, -0.205), (0.06, -0.196), (0.112, -0.158), (0.145, -0.085), (0.15, 0.0), (0.104, 0.075), (0, 0.09)]),
    (0.11, [(0, -0.204), (0.064, -0.195), (0.118, -0.162), (0.158, -0.055), (0.162, 0.025), (0.116, 0.105),
            (0, 0.125)]),
    (0.15, [(0, -0.19), (0.058, -0.182), (0.11, -0.162), (0.155, -0.03), (0.16, 0.035), (0.12, 0.118), (0, 0.136)]),
    (0.19, [(0, -0.168), (0.06, -0.16), (0.1, -0.148), (0.15, -0.035), (0.156, 0.04), (0.12, 0.124), (0, 0.142)]),
    (0.24, [(0, -0.15), (0.055, -0.146), (0.106, -0.12), (0.142, -0.045), (0.148, 0.045), (0.114, 0.126),
            (0, 0.142)]),
    (0.295, [(0, -0.1), (0.05, -0.096), (0.096, -0.076), (0.126, -0.026), (0.128, 0.05), (0.1, 0.118),
             (0, 0.135)]),
]
SKULL_TOP = (0, 0.03, 0.375)
SKULL_BASE = (0, -0.01, -0.055)


def h(x, y, z):
    return HEAD + HEAD_SCALE * V(x, y, z)


def local(p):
    return (Vector(p) - HEAD) / HEAD_SCALE


def head(helm=None):
    before = set(bpy.context.scene.objects)
    with bone('head'):
        features(helm)
    joint('neck', h(0, 0.05, 0.05))
    joint('crown', h(*TOP))
    for obj in new_objects(before):
        for v in obj.data.vertices:
            v.co = head_placed(v.co)
    before = set(bpy.context.scene.objects)
    mane(MANE_HEAD if helm is None else MANE_UNDER_HELM)
    for obj in new_objects(before):
        for v in obj.data.vertices:
            v.co = head_placed(v.co) if v.co.z > MANE_SPLIT else posed(v.co)


def head_ring(z, half):
    half = [(x, y, z + (rest[0] if rest else 0.0)) for x, y, *rest in half]
    left = [h(x, y, z_) for x, y, z_ in half]
    right = [h(-x, y, z_) for x, y, z_ in reversed(half[1:-1])]
    return left + right


def under_hair(c):
    d = local(c) - V(*SKULL_CENTRE)
    around = abs(math.degrees(math.atan2(d.x, -d.y)))
    up = math.degrees(math.atan2(d.z, math.hypot(d.x, d.y)))
    return up > 52 or (around > 62 and up > 14) or (around > 100 and up > -18)


def skull():
    rings = [head_ring(z, half) for z, half in SKULL]
    n = len(rings[0])
    verts, faces, _ = loft(rings)
    top, last = len(verts), (len(rings) - 1) * n
    verts += [h(*SKULL_TOP), h(*SKULL_BASE)]
    faces += [(last + i, last + (i + 1) % n, top) for i in range(n)]
    faces += [((i + 1) % n, i, top + 1) for i in range(n)]
    face_mats = [1 if under_hair(sum((verts[i] for i in f), Vector()) / len(f)) else 0 for f in faces]
    obj = part('skull', verts, faces, [M['skin'], M['hair']], face_mats, inside=h(*SKULL_CENTRE))
    return triangles([obj])


def on_face(tris, x, z, lift):
    p = h(x, 0, z)
    return on_front(tris, p.x, p.z, lift)


BROW = [(0.13, 0.25, 0.232, 0.212, 0.006), (0.1, 0.266, 0.236, 0.206, 0.014),
        (0.06, 0.27, 0.232, 0.2, 0.05), (0.024, 0.262, 0.224, 0.198, 0.054), (0.0, 0.256, 0.218, 0.198, 0.046)]


def brow(tris):
    sections = []
    for x, top, front, under, depth in BROW + [(-x, *rest) for x, *rest in reversed(BROW[:-1])]:
        sections.append([on_face(tris, x, top, -0.004), on_face(tris, x, front, depth),
                         on_face(tris, x, under, -0.004)])
    verts, faces, _ = loft(sections, closed=False)
    last = len(verts) - 3
    faces += [(0, 1, 2), (last, last + 1, last + 2)]
    return part('brow', verts, faces, M['skin'], inside=h(0, -0.09, 0.19))


NOSE = [(0.0, 0.196, -0.003), (0.0, 0.162, 0.02), (0.0, 0.13, 0.03), (0.0, 0.112, 0.006), (0.048, 0.12, 0.002),
        (0.032, 0.158, -0.002), (0.017, 0.192, -0.003)]
NOSE_FACES = [(0, 1, 5, 6), (1, 2, 4, 5), (2, 3, 4)]


def nose(tris):
    left = [on_face(tris, x, z, out) for x, z, out in NOSE]
    right = [on_face(tris, -x, z, out) for x, z, out in NOSE[4:]]
    verts = left + right

    def mirrored(face):
        return tuple(i if i < 4 else i + 3 for i in reversed(face))

    faces = NOSE_FACES + [mirrored(f) for f in NOSE_FACES]
    part('nose', verts, faces, M['paint'], inside=on_face(tris, 0, 0.145, -0.03))
    for s, wing in ((1, verts[4]), (-1, verts[7])):
        centre = (verts[2] + verts[3] + wing) / 3
        nostril = [centre.lerp(p, 0.55) - V(0, 0, 0.003) for p in (verts[2], verts[3], wing)]
        part(f'nostril-{s}', nostril, [(0, 1, 2)], M['mouth'], outward=V(0, -0.3, -1))


EYE = [(0.03, 0.184), (0.066, 0.197), (0.1, 0.192), (0.064, 0.178)]
SOCKET = [(0.022, 0.183), (0.066, 0.203), (0.11, 0.196), (0.066, 0.171)]
PUPIL = [(0.055, 0.184), (0.072, 0.192), (0.075, 0.182)]
EYE_LIFT = (0.003, 0.006, 0.009)


def eyes(tris):
    for s in (-1, 1):
        for name, outline_, lift, mat in (('socket', SOCKET, EYE_LIFT[0], 'mouth'), ('eye', EYE, EYE_LIFT[1], 'eyes'),
                                          ('pupil', PUPIL, EYE_LIFT[2], 'mouth')):
            corners = [on_face(tris, s * x, z, lift) for x, z in outline_]
            faces = [tuple(range(len(corners)))]
            part(f'{name}-{s}', corners, faces, M[mat], outward=V(0, -1, 0))


MOUTH = [(0.094, 0.09), (0.056, 0.104), (0.02, 0.1), (-0.02, 0.103), (-0.056, 0.102), (-0.094, 0.088),
         (-0.052, 0.074), (0.0, 0.07), (0.052, 0.074)]
MOUTH_CENTRE = (0.0, 0.088)
LIP = 6
LOWER_TEETH = [(-0.052, 0.024), (-0.017, 0.013), (0.017, 0.014), (0.052, 0.026)]
UPPER_TEETH = [(-0.034, 0.012), (0.034, 0.013)]
TOOTH = 0.009
MOUTH_LIFT = (0.004, 0.007)


def mouth(tris):
    verts = [on_face(tris, x, z, MOUTH_LIFT[0]) for x, z in [MOUTH_CENTRE] + MOUTH]
    n = len(MOUTH)
    part('mouth', verts, [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)], M['mouth'], outward=V(0, -1, 0))
    upper, lower = MOUTH[:LIP], MOUTH[LIP - 1:] + MOUTH[:1]
    teeth = []
    for row, sign, edge in ((LOWER_TEETH, 1, lower), (UPPER_TEETH, -1, upper)):
        for x, size in row:
            base = edge_z(edge, x)
            teeth += [(x - TOOTH, base - sign * 0.004), (x + TOOTH, base - sign * 0.004), (x, base + sign * size)]
    verts = [on_face(tris, x, z, MOUTH_LIFT[1]) for x, z in teeth]
    part('teeth', verts, [(3 * k, 3 * k + 1, 3 * k + 2) for k in range(len(teeth) // 3)], M['bone'],
         outward=V(0, -1, 0))


TUSK = (0.098, 0.064)
TUSK_LINE = [((0.0, 0.0, 0.0), 0.021), ((0.022, -0.035, 0.07), 0.016), ((0.042, -0.058, 0.13), 0.011)]
TUSK_TIP = (0.052, -0.066, 0.165)


def tusks(tris):
    x, z = TUSK
    for s in (-1, 1):
        base = on_face(tris, s * x, z, 0.0)
        points = [base + HEAD_SCALE * V(s * dx, dy, dz) for (dx, dy, dz), _ in TUSK_LINE]
        radii = [r * HEAD_SCALE for _, r in TUSK_LINE]
        dx, dy, dz = TUSK_TIP
        bent_tube(f'tusk-{s}', points, radii, M['bone'], n=3, phase=90, end=base + HEAD_SCALE * V(s * dx, dy, dz))


EARS = {
    1: ((0.155, 0.02, 0.15), (0.72, 0.6, 0.3), (0.6, -0.78, 0.2)),
    -1: ((-0.155, 0.02, 0.152), (-0.74, 0.58, 0.32), (-0.6, -0.78, 0.2)),
}
EAR_ROWS = [(0.0, 0.044, -0.04), (0.06, 0.05, -0.04), (0.115, 0.03, -0.02)]
EAR_LENGTH = 0.15
EAR_CUP = 0.012


def ears():
    for s, (root, along, facing) in EARS.items():
        u = V(*along).normalized()
        n = V(*facing)
        n = (n - n.dot(u) * u).normalized()
        v = n.cross(u)
        if v.z < 0:
            v = -v
        origin = h(*root)
        verts = []
        for k, (t, up, low) in enumerate(EAR_ROWS):
            cup = EAR_CUP if k == 1 else 0.0
            for w, sink in ((up, 0.0), ((up + low) / 2, cup), (low, 0.0)):
                verts.append(origin + HEAD_SCALE * (t * u + w * v - sink * n))
        verts.append(origin + HEAD_SCALE * EAR_LENGTH * u)
        tip = len(verts) - 1
        faces = []
        for k in range(len(EAR_ROWS) - 1):
            a, b = 3 * k, 3 * (k + 1)
            faces += [(a, b, b + 1, a + 1), (a + 1, b + 1, b + 2, a + 2)]
        last = 3 * (len(EAR_ROWS) - 1)
        faces += [(last, tip, last + 1), (last + 1, tip, last + 2)]
        part(f'ear-{s}', verts, faces, M['skin'], outward=n)


PAINT_PALM = [(0.05, 0.064), (0.082, 0.09), (0.115, 0.098), (0.14, 0.1), (0.168, 0.092)]
PAINT_COLUMNS = (-1, -0.5, 0, 0.5, 1)
PAINT_FINGERS = [
    ((-0.068, 0.168), (-0.094, 0.29), 0.02, 0.015),
    ((-0.024, 0.168), (-0.034, 0.322), 0.019, 0.015),
    ((0.024, 0.168), (0.03, 0.326), 0.019, 0.015),
    ((0.07, 0.168), (0.1, 0.3), 0.02, 0.015),
]
FINGER_STATIONS = (0.186, 0.203, 0.222, 0.245, 0.272)
PAINT_THUMB = ((-0.088, 0.08), (-0.14, 0.145), 0.022, 0.015)
PAINT_LIFT = 0.005
PAINT_CLEAR = (0.25, 0.5, 0.75)


def paint(tris):
    def at(x, z):
        return on_face(tris, x, z, PAINT_LIFT)

    verts, faces = [], []
    rows = []
    for z, half in PAINT_PALM:
        rows.append([len(verts) + k for k in range(len(PAINT_COLUMNS))])
        verts += [at(f * half, z) for f in PAINT_COLUMNS]
    for upper, lower in zip(rows, rows[1:]):
        faces += [(upper[k], upper[k + 1], lower[k + 1], lower[k]) for k in range(len(PAINT_COLUMNS) - 1)]
    thumb_steps = [i / 2 for i in range(3)]
    for k, ((bx, bz), (tx, tz), bw, tw) in enumerate(PAINT_FINGERS + [PAINT_THUMB]):
        along = Vector((tx - bx, tz - bz))
        across = Vector((-along.y, along.x)).normalized()
        ahead = along.normalized()
        stations = thumb_steps if k == len(PAINT_FINGERS) else [0.0] + [(z - bz) / (tz - bz) for z in FINGER_STATIONS
                                                                        if bz < z < tz - 0.02] + [1.0]
        previous = None
        for i, t in enumerate(stations):
            cx, cz = bx + t * along.x, bz + t * along.y
            w = bw + t * (tw - bw)
            if i == len(stations) - 1:
                verts.append(at(cx + 0.4 * w * ahead.x, cz + 0.4 * w * ahead.y))
                faces.append((previous[0], previous[1], len(verts) - 1))
                break
            pair = [len(verts), len(verts) + 1]
            verts += [at(cx - w * across.x, cz - w * across.y), at(cx + w * across.x, cz + w * across.y)]
            if previous:
                faces.append((previous[0], previous[1], pair[1], pair[0]))
            previous = pair
    clear(tris, verts, faces)
    return part('white-hand-face', verts, faces, M['paint'], outward=V(0, -1, 0))


def clear(tris, verts, faces):
    for _ in range(2):
        for f in faces:
            corners = [verts[i] for i in f]
            centre = sum(corners, Vector()) / len(corners)
            push = 0.0
            for a in corners:
                for t in PAINT_CLEAR:
                    p = a.lerp(centre, t)
                    surface = on_front(tris, p.x, p.z, PAINT_LIFT)
                    push = max(push, p.y - surface.y)
            for i in f:
                verts[i] = verts[i] - V(0, push, 0)


CAP_ROWS = [(62, 9, 0.026), (36, 50, 0.024), (12, 94, 0.02), (-16, 114, 0.018)]
CAP_N = 11
SEAM = 0.0005
CAP_APEX_LIFT = 0.03
CAP_RAGGED = (0.035, 0.012)


def cap_way(around, up):
    a, e = math.radians(around), math.radians(up)
    return V(math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))


def on_skull(tris, way, lift):
    origin = h(*SKULL_CENTRE) + V(SEAM, 0, 0)
    point = cast(tris, origin, way)
    if point is None:
        raise ValueError(f'nothing of the skull along {tuple(way)}')
    return point + lift * way


def hair_cap(tris):
    verts = [on_skull(tris, V(0, 0, 1), CAP_APEX_LIFT)]
    last = len(CAP_ROWS) - 1
    for r, (up, opening, lift) in enumerate(CAP_ROWS):
        for i in range(CAP_N):
            around = opening + (360 - 2 * opening) * i / (CAP_N - 1)
            p = on_skull(tris, cap_way(around, up), lift + (0.008 if i % 2 else 0.0))
            if r == last:
                p -= V(0, 0, CAP_RAGGED[0] if i % 2 else -CAP_RAGGED[1])
            verts.append(p)
    faces = [(0, 1 + i, 2 + i) for i in range(CAP_N - 1)]
    for r in range(last):
        a, b = 1 + r * CAP_N, 1 + (r + 1) * CAP_N
        faces += [(a + i, a + i + 1, b + i + 1, b + i) for i in range(CAP_N - 1)]
    part('hair-cap', verts, faces, M['hair'], inside=h(*SKULL_CENTRE))


def features(helm=None):
    tris = skull()
    face = tris + triangles([brow(tris)])
    nose(face)
    painted = face + triangles([paint(tris)])
    eyes(painted)
    mouth(painted)
    tusks(face)
    ears()
    if helm is None:
        hair_cap(face)
    else:
        helm()


MANE_SPLIT = 1.17
MANE_N = 9
MANE_HEAD = [(0.25, 0.12, 0.08, 0.07), (0.17, 0.165, 0.12, 0.085)]
MANE_UNDER_HELM = [(0.25, 0.11, 0.06, 0.06), (0.162, 0.15, 0.09, 0.055)]
MANE_BACK = [(1.06, 0.2, 0.12, 0.13), (0.9, 0.215, 0.19, 0.075), (0.75, 0.175, 0.18, 0.075)]
MANE_RIDGE = 0.014
MANE_LAYER = ((0.21, 0.15, 0.1, 0.07), (0.95, 0.19, 0.022), (0.02, 0.07, 0.035, 0.085, 0.04, 0.065, 0.02))
LAYER_N = 7
MANE_TIPS = (0.03, 0.08, 0.04, 0.09, 0.05, 0.085, 0.035, 0.07, 0.03)
MANE_STRANDS = [((-0.1, 1.08), (-0.12, 0.66), 0.032), ((0.02, 1.1), (0.03, 0.64), 0.036),
                ((0.12, 1.07), (0.14, 0.68), 0.03)]
MANE_LOCK = ([unleaned(V(0.15, -0.075, 1.22)), unleaned(V(0.195, -0.135, 1.05)), unleaned(V(0.19, -0.23, 0.9))],
             [(0.042, 0.03), (0.046, 0.026), (0.038, 0.02)], unleaned(V(0.18, -0.25, 0.78)))


def mane_ring(width, y, depth, z, to_world, ridge=True):
    ring = []
    for i in range(MANE_N):
        u = -1 + 2 * i / (MANE_N - 1)
        out = MANE_RIDGE if ridge and i % 2 else 0.0
        ring.append(to_world(V(u * width, y + depth * (1 - u * u) + out, z)))
    return ring


def mane(top):
    with bone('spine', follows=lambda p: 'head' if p.z > MANE_SPLIT else None):
        rings = [mane_ring(w, y, d, z, lambda p: h(*p)) for z, w, y, d in top]
        rings += [mane_ring(w, y, d, z, Vector) for z, w, y, d in MANE_BACK]
        for i, drop in enumerate(MANE_TIPS):
            rings[-1][i].z -= drop
        verts, faces, _ = loft(rings, closed=False)
        part('mane', verts, faces, M['hair'], inside=lambda c: V(0, -0.05, c.z))
        layer()
        for k, ((x0, z0), (x1, z1), width) in enumerate(MANE_STRANDS):
            root = V(x0, back_of_mane(x0, z0) + 0.006, z0)
            tip = V(x1, back_of_mane(x1, z1) + 0.03, z1)
            strand(f'mane-lock-{k}', root, tip, width, V(0, 1, 0), M['hair'], bulge=0.02)
        for s in (-1, 1):
            points, radii, end = MANE_LOCK
            flip = V(s, 1, 1)
            bent_tube(f'lock-{s}', [p * flip for p in points], radii, M['hair'], n=4, side=V(1, 0, 0),
                      end=end * flip)


def layer():
    (z0, w0, y0, d0), (z1, w1, out), tips = MANE_LAYER
    top, bottom = [], []
    for i in range(LAYER_N):
        u = -1 + 2 * i / (LAYER_N - 1)
        top.append(h(u * w0, y0 + d0 * (1 - u * u), z0))
        x = u * w1
        bottom.append(V(x, back_of_mane(x, z1) + out + (MANE_RIDGE if i % 2 else 0.0), z1 - tips[i]))
    verts, faces, _ = loft([top, bottom], closed=False)
    part('mane-layer', verts, faces, M['hair'], inside=lambda c: V(0, -0.05, c.z))


def back_of_mane(x, z):
    levels = sorted(MANE_BACK)
    for (z0, w0, y0, d0), (z1, w1, y1, d1) in zip(levels, levels[1:]):
        if z0 <= z <= z1:
            t = (z - z0) / (z1 - z0)
            w, y, d = w0 + t * (w1 - w0), y0 + t * (y1 - y0), d0 + t * (d1 - d0)
            return y + d * (1 - min((x / w) ** 2, 1.0))
    z0, w0, y0, d0 = levels[0] if z < levels[0][0] else levels[-1]
    return y0 + d0 * (1 - min((x / w0) ** 2, 1.0))


AIM_YAW = 60
ELEVATION = 3
CANT = 8
NOCK_AT = (-0.2, -0.05, -0.01)
DRAW = 0.66
REST = 0.035
BOW_RADIUS = 0.84

STAVE = [(-46.5, 0, 0), (-42, 0.016, 0.014), (-30, 0.023, 0.021), (-18, 0.03, 0.026), (-7.5, 0.037, 0.031),
         (-4.5, 0.041, 0.034), (4.5, 0.041, 0.034), (7.5, 0.037, 0.031), (18, 0.03, 0.026), (30, 0.023, 0.021),
         (42, 0.016, 0.014), (46.5, 0, 0)]
STAVE_BANDS = ['yew', 'yew', 'yew', 'trim', 'leather', 'trim', 'yew', 'yew', 'yew']
STRING_END = 44


def nock():
    return head_placed(HEAD + HEAD_SCALE * V(*NOCK_AT))


def bow_axes():
    y, e, c = (math.radians(a) for a in (AIM_YAW, ELEVATION, CANT))
    aim = V(math.sin(y) * math.cos(e), -math.cos(y) * math.cos(e), math.sin(e))
    right = aim.cross(V(0, 0, 1)).normalized()
    upright = right.cross(aim)
    up = math.cos(c) * upright + math.sin(c) * right
    return aim, up, aim.cross(up)


def grip():
    aim, up, _ = bow_axes()
    return nock() + DRAW * aim - REST * up


def on_stave(degrees):
    aim, up, _ = bow_axes()
    a = math.radians(degrees)
    out = math.sin(a) * up + math.cos(a) * aim
    return grip() - BOW_RADIUS * aim + BOW_RADIUS * out, out


def bow():
    aim, up, _ = bow_axes()
    at = nock()
    with bone('hand_l', follows=lambda p: 'string' if (p - at).length < 0.02 else None):
        stave(at)
    with bone('arrow'):
        point = nocked(at)
    a = math.radians(STRING_END)
    back = (BOW_RADIUS - 0.012) * math.cos(a) - BOW_RADIUS
    top = grip() + (BOW_RADIUS - 0.012) * math.sin(a) * up + back * aim
    hold('l', grip(), top, grip() + aim)
    joint('nock', at)
    joint('loose', grip() + REST * up + back * aim)
    joint('arrow_point', point)


def stave(at):
    aim, up, side = bow_axes()
    rings = []
    for degrees, t, w in STAVE[1:-1]:
        p, out = on_stave(degrees)
        rings.append([p + 0.7 * t * out, p + w * side, p - t * out, p - w * side])
    verts, faces, bands = loft(rings)
    names = ['yew', 'yew_back', 'leather', 'trim', 'bone']
    face_mats = []
    for k, b in enumerate(bands):
        band = STAVE_BANDS[b]
        face_mats.append(names.index('yew_back') if band == 'yew' and k % 4 in (0, 3) else names.index(band))
    for (degrees, _, _), first in ((STAVE[0], 0), (STAVE[-1], 4 * (len(rings) - 1))):
        verts.append(on_stave(degrees)[0])
        faces += [(first + i, first + (i + 1) % 4, len(verts) - 1) for i in range(4)]
        face_mats += [names.index('bone')] * 4
    path = [on_stave(d)[0] for d, _, _ in STAVE]
    part('bow', verts, faces, [M[n] for n in names], face_mats, inside=nearest_on_polyline(path))
    for name, degrees in (('upper', STRING_END), ('lower', -STRING_END)):
        p, out = on_stave(degrees)
        tube(f'string-{name}', p - 0.012 * out, at, [(0, 0.006), (1, 0.006)], M['feather'], n=3)


VANES = (0, 120, 240)


def nocked(at):
    aim, up, side = bow_axes()
    head = at + (DRAW + 0.035) * aim
    tube('arrow', at - 0.015 * aim, head, [(0, 0.01), (1, 0.01)], M['shaft'], n=3)
    ring = [head + 0.03 * side - 0.012 * aim, head + 0.01 * up, head - 0.03 * side - 0.012 * aim, head - 0.01 * up]
    verts = ring + [head + 0.09 * aim, head - 0.015 * aim]
    faces = [(i, (i + 1) % 4, 4) for i in range(4)] + [(i, (i + 1) % 4, 5) for i in range(4)]
    part('arrowhead', verts, faces, M['iron'], inside=head + 0.02 * aim)
    for k, degrees in enumerate(VANES):
        a = math.radians(degrees)
        across = math.cos(a) * up + math.sin(a) * side
        verts = [at + 0.02 * aim, at + 0.13 * aim, at + 0.11 * aim + 0.03 * across, at + 0.035 * aim + 0.034 * across]
        part(f'vane-{k}', verts, [(0, 1, 2, 3)], M['feather'])
    return head + 0.09 * aim


QUIVER_TOP, QUIVER_FOOT = V(-0.3, -0.03, 0.86), V(-0.31, 0.08, 0.46)
QUIVER = [(0, 0.044), (0.84, 0.051), (0.88, 0.057), (1, 0.057)]
QUIVER_ARROWS = [(-0.022, -0.01, 0.12), (0.024, -0.004, 0.15), (0.002, 0.022, 0.1)]
QUIVER_HANGER = (0.62, 0.7, 0.02)


def quiver():
    with bone('hips'):
        arrows()
    joint('quiver_mouth', posed(QUIVER_TOP))
    joint('quiver_foot', posed(QUIVER_FOOT))


def arrows():
    top, foot = posed(QUIVER_TOP), posed(QUIVER_FOOT)
    along = (top - foot).normalized()
    tube('quiver', foot, top, QUIVER, [M['leather'], M['strap'], M['trim']], [0, 1, 2], n=6)
    ring = segment(foot, top, [(0, 0.044)], 6)[0]
    part('quiver-foot', ring + [foot - 0.03 * along], [(i, (i + 1) % 6, 6) for i in range(6)], M['strap'],
         inside=foot)
    across = along.cross(V(0, 0, 1)).normalized()
    out = across.cross(along)
    for k, (a, b, length) in enumerate(QUIVER_ARROWS):
        base = top + a * across + b * out
        end = base + length * along + 1.2 * (a * across + b * out)
        tube(f'quiver-shaft-{k}', base - 0.02 * along, end, [(0, 0.008), (1, 0.008)], M['shaft'], n=3)
        way = (end - base).normalized()
        flat = (across if k % 2 else out) - 0.3 * (out if k % 2 else across)
        flat = (flat - flat.dot(way) * way).normalized()
        verts = [end + 0.01 * way, end - 0.06 * way + 0.028 * flat, end - 0.1 * way, end - 0.06 * way - 0.028 * flat]
        part(f'fletching-{k}', verts, [(0, 1, 2, 3)], M['feather'])
    low, high, half = QUIVER_HANGER
    belt_at = posed(V(-0.24, 0.02, 0.7))
    a, b = foot.lerp(top, low), foot.lerp(top, high)
    verts = [belt_at - half * along, belt_at + half * along, b, a]
    part('quiver-hanger', verts, [(0, 1, 2, 3)], M['strap'])


UPPER_ARM, FOREARM = 0.3, 0.29
SHOULDER = V(0.3, 0.04, 0.94)
UPPER = [(-0.1, 0.09), (0.45, 0.1), (1.08, 0.074)]
FOREARM_SKIN = [(-0.12, 0.072), (0.4, 0.078)]
VAMBRACE = [(0.3, 0.086), (0.82, 0.076), (1.0, 0.072)]
FIST = [(-0.046, -0.05), (0.03, -0.054), (0.052, -0.02), (0.05, 0.044), (0.016, 0.054), (-0.046, 0.05)]
FIST_HALF = 0.05
FIST_SCALE = 1.12
CLAW_ROWS = (-0.034, -0.011, 0.012, 0.035)
CLAW = 0.026


def claw_fist(side, fist, grip_way, forearm):
    along = Vector(grip_way).normalized()
    ahead = (forearm - forearm.dot(along) * along).normalized()
    palm = ahead.cross(along)
    if palm.x * fist.x > 0:
        palm = -palm
    k = FIST_SCALE
    rings = [[fist + k * (h_ * along + a * ahead + p * palm) for a, p in FIST] for h_ in (-FIST_HALF, FIST_HALF)]
    verts, faces, _ = loft(rings)
    faces += [(0, 1, 2, 3, 4, 5), (6, 7, 8, 9, 10, 11)]
    part(f'fist-{side}', verts, faces, M['skin'], inside=fist)
    base = fist + k * (-0.03 * ahead + 0.046 * palm + 0.032 * along)
    end = fist + k * (0.034 * ahead + 0.056 * palm + 0.046 * along)
    way = (end - base).normalized()
    box(f'thumb-{side}', base.lerp(end, 0.5), [way, along, palm], ((end - base).length / 2, 0.017, 0.016),
        M['skin'], 0.75)
    hook = (0.5 * ahead + palm).normalized()
    for r, h_ in enumerate(CLAW_ROWS):
        root = fist + k * (h_ * along + 0.036 * ahead + 0.044 * palm)
        cone(f'claw-{side}-{r}', root, root + CLAW * hook - 0.008 * ahead, 0.01, M['nails'], n=3, phase=90,
             back=None)


def arm(side, shoulder, fist, pole, fist_up):
    s = side[0]
    reach = (fist - shoulder).normalized()
    elbow = bend(shoulder, fist - 0.06 * reach, UPPER_ARM, FOREARM, pole)
    wrist = fist - 0.04 * (fist - elbow).normalized()
    with bone(f'upper_arm_{s}'):
        tube(f'upper-arm-{side}', shoulder, elbow, UPPER, M['skin'])
    with bone(f'forearm_{s}'):
        tube(f'forearm-{side}', elbow, wrist, FOREARM_SKIN, M['skin'])
        tube(f'vambrace-{side}', elbow, wrist, VAMBRACE, [M['iron'], M['trim']], [0, 1], phase=30)
    with bone(f'hand_{s}'):
        claw_fist(side, fist, fist_up, fist - elbow)
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', elbow)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', fist)


def arms():
    aim, up, _ = bow_axes()
    right_of_aim = aim.cross(V(0, 0, 1)).normalized()
    left, right = posed(SHOULDER), posed(V(-SHOULDER.x, SHOULDER.y, SHOULDER.z))
    arm('left', left, grip(), (left + grip()) / 2 + V(0.12, 0.08, -0.3), up)
    fist = nock() - 0.03 * aim + 0.03 * right_of_aim - 0.01 * up
    arm('right', right, fist, nock() - 0.4 * aim + V(0, 0, 0.15), up)


SHOUT = 4


def shout(rig, seconds=0.8):
    b = Body(rig, 'l')
    w = Bow(rig, 'l')
    n = frames_for(seconds)
    leg = b.leg
    k = Keys(lag={'head': 1})
    k.key(0, **b.still())
    k.key(0, **w.swung(-25, 0.0, 0.04), **b.arm('r', b.wrist('r', 0.05, 0.12, -0.18)), spine=V(8, 0, b.yaw(-4)),
          head=V(8, 0, 0), hips_at=V(0, 0, -0.06 * leg))
    k.key(2, 'smooth', **w.swung(10, 0.0, 0.0), spine=V(0, 0, 0), head=V(0, 0, 0))
    k.key(SHOUT, 'out', **w.swung(62, 0.04, 0.0), **b.arm('r', b.near(0.3, -0.25, 0.85, 'r'), None, (0.9, 0.2, -0.3)),
          spine=V(-14, 0, b.yaw(6)), head=V(-30, 0, 0), hips_at=V(0, 0.01 * leg, 0.01 * leg))
    k.key(SHOUT + 8, 'smooth', **w.swung(58, 0.03, 0.0), **b.arm('r', b.near(0.28, -0.22, 0.8, 'r')),
          spine=V(-12, 0, b.yaw(5)), head=V(-26, 0, 0))
    k.key(n - 6, 'smooth', **w.swung(20, 0.0, 0.0), **b.arm('r', b.wrist('r', 0.05, 0.1, 0.1)), spine=V(-3, 0, 0),
          head=V(-6, 0, 0), hips_at=V(0, 0, -0.02 * leg))
    k.key(n, **b.still())
    slack = Keys().key(0, s=0.0).key(2, 'out', s=1.0).key(n - 5, s=1.0).key(n, 'in', s=0.0)

    def posed_shout(f):
        ch = k(f)
        w.strung(ch, slack.value('s', f))
        w.in_hand(ch)
        return ch

    return timed(rig, 'cast', Clip(n, posed_shout, marks={'height': SHOUT}))


CLIPS = fit({
    'move': ('run', {'hand': 'l', 'seconds': 0.43, 'heavy': 0.7, 'stride': 0.3, 'lift': 0.25, 'lean': 6.0,
                     'carry': 'steady'}),
    'attack': ('shot', {'drawn': True, 'quiver': 'hip', 'wide': 0.3}),
    'cast': shout,
    'stun': ('dazed', {'hand': 'l', 'low': 0.8, 'droop': 0.5, 'off_back': 0.0}),
    'death': ('knees', {'hand': 'l', 'dropped': True}),
}, bow='l')
BONES = {'string': ('hand_l', 'nock', 'loose'), 'arrow': ('hand_l', 'nock', 'arrow_point')}


def build(horn=None, helm=None):
    reset()
    make_materials()
    legs()
    before = set(bpy.context.scene.objects)
    torso()
    tabard()
    for s in (-1, 1):
        pauldron(s)
    if horn is not None:
        horn()
    pose(new_objects(before))
    head(helm)
    quiver()
    bow()
    arms()
    return Rig(bones=BONES, clips=CLIPS)


def main():
    finish('ugluk', rig=build())


if __name__ == '__main__':
    main()
