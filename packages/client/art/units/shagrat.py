import importlib
import math
import os
import sys
from itertools import pairwise

import bpy
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from clips import Body, Keys, fit, frames_for, sweep_dir, timed
from kit import (
    BOOTS,
    EYES,
    LEATHER,
    MAIL,
    STEEL,
    WOOD,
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
    part,
    reset,
    segment,
    team_material,
    trim_material,
    tube,
    wind,
)
from rig import Clip, Rig, hold, joint

gorbag = importlib.import_module('gorbag')
triangles, cast, edge_z, outline = gorbag.triangles, gorbag.cast, gorbag.edge_z, gorbag.outline

SKIN = 0x4A433C
HAIR = 0x141311
PLATE = 0x35332F
RUST = 0x5E4632
IRON = 0x4C5056
BONE = 0xD5CAA8
GLARE = 0xC9532B
EYE_RED = 0xB3261B
CLOTH = 0x3E3A33
STRAP = 0x2B211A
CLAWS = 0x8A7A5C
LIP = 0x3A2F2A
SCAR = 0x7A5A50

M = {}


def make_materials():
    M.update(
        team=team_material(),
        trim=trim_material(),
        skin=material('skin', SKIN, roughness=0.85),
        lip=material('lip', LIP, roughness=0.85),
        scar=material('scar', SCAR, roughness=0.8),
        hair=material('hair', HAIR, roughness=0.95),
        iron=material('iron', IRON, roughness=0.55, metallic=0.12),
        mail=material('mail', MAIL, roughness=0.8, metallic=0.05),
        steel=material('steel', STEEL, roughness=0.5, metallic=0.1),
        leather=material('leather', LEATHER, roughness=0.85),
        strap=material('strap', STRAP, roughness=0.85),
        plate=material('plate', PLATE, roughness=0.5, metallic=0.1),
        rust=material('rust', RUST, roughness=0.8),
        boots=material('boots', BOOTS, roughness=0.9),
        cloth=material('cloth', CLOTH, roughness=0.9),
        bone=material('bone', BONE, roughness=0.7),
        claws=material('claws', CLAWS, roughness=0.6),
        device=material('red-eye', EYE_RED, roughness=0.6, emission=EYE_RED, emission_strength=0.6),
        pupil=material('pupil', EYES, roughness=0.6),
        wood=material('wood', WOOD, roughness=0.85),
        eyes=material('eyes', GLARE, roughness=0.6),
        mouth=material('mouth', EYES, roughness=0.6),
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


PIVOT = V(0, 0.03, 0.6)
LEAN = 10
MID = V(0, 0.04, 0.8)
CURL = 20
CURL_SPAN = 0.22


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


def on_side(tris, x, z, side, lift=0.0):
    hit = cast(tris, V(x, side * 1.0, z), V(0, -side, 0))
    if hit is None:
        raise ValueError(f'nothing at ({x}, {z}) on side {side}')
    return hit + V(0, side * lift, 0)


def rivet(name, at, out, size=0.022, rise=0.018):
    out = Vector(out).normalized()
    cone(name, at - 0.004 * out, at + rise * out, size, M['trim'], n=4, phase=45, back=None)


R_HIP, R_KNEE, R_ANKLE, R_YAW = V(-0.125, 0.06, 0.6), V(-0.175, 0.03, 0.34), V(-0.19, 0.13, 0.1), -18
L_HIP, L_KNEE, L_ANKLE, L_YAW = V(0.125, 0.0, 0.6), V(0.18, -0.15, 0.35), V(0.19, -0.1, 0.1), 14

SOLE = [
    (0.0, [(0.104, -0.022), (0.088, 0.1), (0.07, -0.19)]),
    (0.03, [(0.104, -0.02), (0.088, 0.098), (0.07, -0.188)]),
]
BOOT_RINGS = [
    (0.026, [(0.097, -0.02), (0.082, 0.092), (0.064, -0.18)]),
    (0.08, [(0.098, -0.01), (0.085, 0.088), (0.056, -0.135)]),
    (0.17, [(0.084, 0.0), (0.076, 0.078), (0.064, -0.058)]),
]
THIGH = [(-0.1, 0.112), (1.1, 0.088)]
GREAVE = [(-0.1, 0.08), (0.3, 0.086), (1.12, 0.07)]
GREAVE_STRAP = [(0.6, 0.08), (0.7, 0.081)]
CUFF = (0.16, 0.235, 0.082, 0.094)


def boot(side, ankle, yaw):
    turn = Matrix.Rotation(math.radians(yaw), 3, 'Z')
    at = V(ankle.x, ankle.y, 0)

    def rings(levels):
        return [[at + turn @ V(x, y, z) for x, y in outline(*ring)] for z, ring in levels]

    verts, faces, _ = loft(rings(SOLE))
    faces.append(tuple(range(6, 12)))
    part(f'sole-{side}', verts, faces, M['strap'], inside=at + V(0, 0, 0.015))
    verts, faces, _ = loft(rings(BOOT_RINGS))
    part(f'boot-{side}', verts, faces, M['boots'], inside=at + V(0, 0, 0.07))


def cuff(side, knee, ankle):
    low, high, r_low, r_high = CUFF
    along = (knee - ankle).normalized()
    start, end = ankle + along * ((low - ankle.z) / along.z), ankle + along * ((high - ankle.z) / along.z)
    rings = segment(start, end, [(0, r_low), (1, r_high)], 6, 30)
    rings[1] = [p - (0.02 if i % 2 else 0.0) * along for i, p in enumerate(rings[1])]
    verts, faces, _ = loft(rings)
    part(f'cuff-{side}', verts, faces, M['boots'], inside=lambda c: ankle + along * (c - ankle).dot(along))


def knee_cop(side, hip, knee, ankle):
    forward = knee - (hip + ankle) / 2
    forward = V(forward.x, forward.y - 0.08, 0).normalized()
    rim, dome = segment(knee, knee + forward, [(0, 0.08), (0.05, 0.056)], 5, 90)
    tip = knee + 0.13 * forward + V(0, 0, 0.016)
    verts = rim + dome + [tip]
    faces = [(i, (i + 1) % 5, 5 + (i + 1) % 5, 5 + i) for i in range(5)]
    faces += [(5 + i, 5 + (i + 1) % 5, 10) for i in range(5)]
    part(f'knee-{side}', verts, faces, M['iron'], inside=knee)


def legs():
    for side, hip, knee, ankle, yaw in (('right', R_HIP, R_KNEE, R_ANKLE, R_YAW),
                                        ('left', L_HIP, L_KNEE, L_ANKLE, L_YAW)):
        s = side[0]
        with bone(f'thigh_{s}'):
            tube(f'thigh-{side}', hip, knee, THIGH, M['cloth'])
        with bone(f'shin_{s}'):
            tube(f'greave-{side}', knee, ankle, GREAVE, M['iron'], phase=30)
            tube(f'greave-strap-{side}', knee, ankle, GREAVE_STRAP, M['strap'], phase=30)
            knee_cop(side, hip, knee, ankle)
            cuff(side, knee, ankle)
        with bone(f'foot_{s}'):
            boot(side, ankle, yaw)
        joint(f'hip_{s}', hip)
        joint(f'knee_{s}', knee)
        joint(f'ankle_{s}', ankle)
        joint(f'toe_{s}', V(ankle.x, ankle.y, 0) + Matrix.Rotation(math.radians(yaw), 3, 'Z') @ V(0, -0.15, 0.03))


N_BODY, BODY_PHASE = 12, 15
SKIRT = [(0.69, 0.226, 0.171, 0.02), (0.6, 0.22, 0.168, 0.02), (0.48, 0.252, 0.196, 0.02)]
SKIRT_DAGS = 0.035
CUIRASS = [(0.86, 0.292, 0.196, 0.02), (1.0, 0.29, 0.18, 0.04), (1.1, 0.135, 0.125, 0.03)]
INSIDE_BELT = (0.67, 0.214, 0.162, 0.02)
WAIST = V(0, 0.02, 0.9)
BELT = [(0.655, 0.25, 0.2, 0.02), (0.725, 0.25, 0.2, 0.02)]


def body_ring(z, rx, ry, cy):
    return ellipse(0, cy, z, rx, ry, N_BODY, BODY_PHASE)


def inside_body(c):
    return V(0, 0.02, min(max(c.z, 0.5), 1.0))


def torso():
    with bone('hips'):
        rings = [body_ring(*level) for level in SKIRT]
        rings[-1] = [p - V(0, 0, SKIRT_DAGS if i % 2 else 0.0) for i, p in enumerate(rings[-1])]
        verts, faces, _ = loft(rings)
        skirt = part('skirt', verts, faces, M['mail'], inside=inside_body)
    with bone('spine'):
        rings = [body_ring(*level) for level in [INSIDE_BELT] + CUIRASS]
        verts, faces, _ = loft(rings)
        face_mats = [0] * len(faces)
        faces.append(tuple(range(len(verts) - N_BODY, len(verts))))
        face_mats.append(1)
        cuirass = part('cuirass', verts, faces, [M['plate'], M['skin']], face_mats, inside=inside_body)
    joint('pelvis', PIVOT)
    joint('waist', WAIST)
    return skirt, cuirass


STUDS = [(-0.13, 0.9), (0.13, 0.9), (-0.215, 0.96), (0.0, 0.965), (0.215, 0.96)]


def studs(cuirass):
    tris = triangles([cuirass])
    for x, z in STUDS:
        rivet(f'stud-{x}-{z}', on_side(tris, x, z, -1), V(x, -1, 0), 0.022, 0.02)


def belt():
    with bone('hips'):
        verts, faces, _ = loft([body_ring(*level) for level in BELT])
        part('belt', verts, faces, M['leather'], inside=V(0, 0.02, 0.69))
        axes = [V(0, -1, 0), V(1, 0, 0), V(0, 0, 1)]
        box('buckle', V(0, -0.186, 0.69), axes, (0.014, 0.05, 0.044), M['trim'], 0.7)


TABARD_X = (-0.2, -0.1, 0.0, 0.1, 0.2)
TABARD_ROWS = [(0.69, 0.012, 0.0), (0.58, 0.032, 0.01), (0.5, 0.05, 0.018)]
TABARD_HEMS = {-1: (0.43, 0.405, 0.42, 0.4, 0.435), 1: (0.44, 0.415, 0.43, 0.41, 0.445)}
TABARD_OUT = 0.064
TABARD_FOLD = 0.026
TONGUES = {-1: (0.07, 0.1, 0.09, 0.065), 1: (0.065, 0.095, 0.1, 0.07)}


def tabard(skirt):
    tris = triangles([skirt])
    for side in (-1, 1):
        rows = []
        for z, out, fold in TABARD_ROWS:
            rows.append([on_side(tris, x, z, side, out + (fold if k % 2 else 0.0)) for k, x in enumerate(TABARD_X)])
        rows.append([V(x, rows[-1][k].y + side * (TABARD_OUT - TABARD_ROWS[-1][1]
                                               + (TABARD_FOLD - TABARD_ROWS[-1][2] if k % 2 else 0.0)), z)
                     for k, (x, z) in enumerate(zip(TABARD_X, TABARD_HEMS[side]))])
        verts, faces, _ = loft(rows, closed=False)
        hem = len(verts) - len(TABARD_X)
        for i, drop in enumerate(TONGUES[side]):
            mid = verts[hem + i].lerp(verts[hem + i + 1], 0.4 + 0.2 * (i % 2))
            verts.append(mid + V(0, side * 0.008, -drop))
            faces.append((hem + i, hem + i + 1, len(verts) - 1))
        with bone('hips'):
            part(f'tabard-{side}', verts, faces, M['team'], outward=V(0, side, 0))


CAPE_SPAN = 300.0, 600.0
N_CAPE = 13
CAPE = [
    (0.15, 0.14, 0.04, [(0, 1.105), (150, 1.06)], 0.0),
    (0.31, 0.205, 0.03, [(0, 1.02), (90, 1.0), (150, 0.99)], 0.0),
    (0.324, 0.232, 0.034, [(0, 0.905), (90, 0.915), (150, 0.89)], 0.01),
    (0.33, 0.246, 0.038, [(0, 0.79), (70, 0.81), (110, 0.84), (150, 0.82)], 0.02),
    (0.336, 0.258, 0.04, [(0, 0.665), (60, 0.7), (100, 0.77), (150, 0.745)], 0.034),
]
CAPE_RAGS = [0.045, 0.1, 0.12, 0.08, 0.13, 0.09, 0.11, 0.14, 0.08, 0.12, 0.09, 0.045]


def cape_ring(rx, ry, cy, heights, fold):
    start, end = CAPE_SPAN
    points = []
    for i in range(N_CAPE):
        a = start + (end - start) * i / (N_CAPE - 1)
        d = abs(a - 450.0)
        z = heights[-1][1]
        for (d0, z0), (d1, z1) in pairwise(heights):
            if d0 <= d <= d1:
                z = z0 + (z1 - z0) * (d - d0) / (d1 - d0)
        f = 1 + ((fold if i % 2 else -0.3 * fold) / ry if 0 < i < N_CAPE - 1 else 0.0)
        r = math.radians(a)
        points.append(V(f * rx * math.cos(r), cy + f * ry * math.sin(r), z))
    return points


def cape():
    rings = [cape_ring(*level) for level in CAPE]
    verts, faces, _ = loft(rings, closed=False)
    hem = len(verts) - N_CAPE
    for i, drop in enumerate(CAPE_RAGS):
        mid = verts[hem + i].lerp(verts[hem + i + 1], 0.35 + 0.3 * (i % 2))
        out = V(mid.x, mid.y, 0).normalized()
        verts.append(mid + 0.012 * out - V(0, 0, drop))
        faces.append((hem + i, hem + i + 1, len(verts) - 1))
    with bone('spine'):
        part('cape', verts, faces, M['team'], inside=lambda c: V(0, 0.03, min(c.z, 1.0) - 0.1))


SHOULDERS = {s: V(s * 0.3, 0.04, 0.975) for s in (-1, 1)}
N_PAULDRON = 8
PAULDRON_CAP = (0.158, 0.152, 0.03)
PAULDRON_PEAK = 0.09
PAULDRON_LAMES = [
    ((0.17, 0.162, 0.025), (0.196, 0.186, -0.07)),
    ((0.176, 0.168, -0.05), (0.206, 0.194, -0.14), (0.194, 0.183, -0.13)),
]
PAULDRON_RIVETS = [(0, 6, 0.5), (0, 7, 0.5), (1, 7, 0.55)]


def pauldron(s):
    tip = Matrix.Rotation(math.radians(s * 22), 3, 'Y')
    c = SHOULDERS[s]
    inside = c + tip @ V(0, 0, -0.08)

    def ring(rx, ry, z):
        angles = (math.tau * (i + 0.5) / N_PAULDRON for i in range(N_PAULDRON))
        return [c + tip @ V(rx * math.cos(a), ry * math.sin(a), z) for a in angles]

    with bone('spine'):
        cap = ring(*PAULDRON_CAP)
        verts = cap + [c + tip @ V(0, 0, PAULDRON_PEAK)]
        part(f'pauldron-cap-{s}', verts, [(i, (i + 1) % N_PAULDRON, N_PAULDRON) for i in range(N_PAULDRON)],
             M['rust'], inside=inside)
        lames = []
        for k, rows in enumerate(PAULDRON_LAMES):
            rings = [ring(*row) for row in rows]
            verts, faces, _ = loft(rings)
            part(f'pauldron-{k}-{s}', verts, faces, M['rust'], inside=inside)
            lames.append(rings)
        for k, around, share in PAULDRON_RIVETS:
            i = around if s > 0 else (2 - around) % N_PAULDRON
            top, bottom = lames[k][0], lames[k][1]
            j = (i + 1) % N_PAULDRON
            at = top[i].lerp(top[j], 0.5).lerp(bottom[i].lerp(bottom[j], 0.5), share)
            out = (bottom[j] - bottom[i]).cross(top[i] - bottom[i])
            if out.dot(at - inside) < 0:
                out = -out
            rivet(f'pauldron-rivet-{s}-{k}-{i}', at, out, 0.02, 0.016)


HEAD = hunched(V(0, -0.035, 0.99)) + V(0, -0.035, -0.005)
HEAD_SCALE = 1.15
TOP = (0, 0.03, 0.375)
SKULL_CENTRE = (0, -0.02, 0.15)

SKULL = [
    (0.0, [(0, -0.2), (0.06, -0.196), (0.11, -0.163), (0.136, -0.1), (0.136, -0.02), (0.094, 0.045), (0, 0.062)]),
    (0.045, [(0, -0.224), (0.072, -0.216), (0.132, -0.175), (0.16, -0.098), (0.158, -0.01), (0.11, 0.08),
             (0, 0.1)]),
    (0.095, [(0, -0.212), (0.07, -0.204), (0.134, -0.162), (0.162, -0.085), (0.158, 0.0), (0.116, 0.096),
             (0, 0.122)]),
    (0.14, [(0, -0.198), (0.064, -0.19), (0.13, -0.148), (0.158, -0.07), (0.152, 0.012), (0.118, 0.108),
            (0, 0.134)]),
    (0.185, [(0, -0.172), (0.06, -0.168), (0.12, -0.14), (0.148, -0.062), (0.145, 0.018), (0.116, 0.112),
             (0, 0.14)]),
    (0.23, [(0, -0.15), (0.058, -0.146), (0.11, -0.122), (0.136, -0.056), (0.136, 0.024), (0.11, 0.114),
            (0, 0.14)]),
    (0.28, [(0, -0.098), (0.05, -0.095), (0.092, -0.076), (0.118, -0.03), (0.122, 0.03), (0.096, 0.104),
            (0, 0.128)]),
    (0.322, [(0, -0.042), (0.04, -0.04), (0.07, -0.026), (0.09, 0.002), (0.092, 0.04), (0.072, 0.088),
             (0, 0.104)]),
]
SKULL_TOP = (0, 0.03, 0.352)
SKULL_BASE = (0, -0.03, -0.012)
LUMPS = [(6, 0, (0, 0, 0.01)), (7, 1, (0, 0, 0.012)), (7, 11, (0, 0, 0.012)), (5, 3, (0.008, 0.0, 0.006)),
         (6, 9, (-0.008, 0.006, 0.0)), (4, 4, (0.006, 0.0, -0.004)), (3, 2, (0.004, -0.012, 0.0)),
         (3, 10, (-0.004, -0.012, 0.0)), (6, 5, (0.004, 0.008, 0.008))]


def h(x, y, z):
    return HEAD + HEAD_SCALE * V(x, y, z)


def head(helm=None):
    with bone('head'):
        features(helm)
    joint('neck', h(0, 0.05, 0.05))
    joint('crown', h(*TOP))


def head_ring(z, half):
    left = [h(x, y, z) for x, y in half]
    right = [h(-x, y, z) for x, y in reversed(half[1:-1])]
    return left + right


def skull():
    rings = [head_ring(z, half) for z, half in SKULL]
    for ring, point, offset in LUMPS:
        rings[ring][point] += HEAD_SCALE * V(*offset)
    n = len(rings[0])
    verts, faces, _ = loft(rings)
    top, last = len(verts), (len(rings) - 1) * n
    verts += [h(*SKULL_TOP), h(*SKULL_BASE)]
    faces += [(last + i, last + (i + 1) % n, top) for i in range(n)]
    faces += [((i + 1) % n, i, top + 1) for i in range(n)]
    obj = part('skull', verts, faces, M['skin'], inside=h(*SKULL_CENTRE))
    return triangles([obj])


def on_skull(tris, direction, lift=0.0):
    d = V(*direction).normalized()
    hit = cast(tris, h(*SKULL_CENTRE), d)
    if hit is None:
        raise ValueError(f'nothing of the skull along {direction}')
    return hit + lift * d, d


def on_face(tris, x, z, lift):
    p = h(x, 0, z)
    return on_side(tris, p.x, p.z, -1, lift)


BROW = [(0.13, 0.226, 0.206, 0.182, 0.02), (0.108, 0.252, 0.222, 0.176, 0.054),
        (0.054, 0.248, 0.212, 0.172, 0.062), (0.0, 0.232, 0.198, 0.17, 0.044)]


def brow(tris):
    sections = []
    for x, top, front, under, depth in BROW + [(-x, *rest) for x, *rest in reversed(BROW[:-1])]:
        sections.append([on_face(tris, x, top, -0.004), on_face(tris, x, front, depth),
                         on_face(tris, x, under, -0.004)])
    verts, faces, _ = loft(sections, closed=False)
    last = len(verts) - 3
    faces += [(0, 1, 2), (last, last + 1, last + 2)]
    part('brow', verts, faces, M['skin'], inside=h(0, -0.1, 0.19))


SNOUT = [(0, -0.162, 0.192), (0, -0.226, 0.164), (0, -0.27, 0.13), (0, -0.25, 0.1), (0, -0.208, 0.094)]
SNOUT_SIDE = [(0.03, -0.164, 0.178), (0.066, -0.18, 0.13), (0.05, -0.256, 0.122), (0.076, -0.204, 0.098)]
SNOUT_FACES = [(0, 5, 1), (5, 6, 1), (1, 6, 7), (1, 7, 2), (6, 8, 7), (7, 8, 3), (7, 3, 2), (8, 4, 3), (6, 4, 8)]


def snout():
    middle = [h(*p) for p in SNOUT]
    left = [h(*p) for p in SNOUT_SIDE]
    right = [h(-x, y, z) for x, y, z in SNOUT_SIDE]
    verts = middle + left + right

    def mirrored(face):
        return tuple(i if i < 5 else i + 4 for i in reversed(face))

    faces = SNOUT_FACES + [mirrored(f) for f in SNOUT_FACES]
    part('snout', verts, faces, M['skin'], inside=h(0, -0.16, 0.13))
    for s, side in ((1, left), (-1, right)):
        a, b, c = side[2], side[3], middle[3]
        centre = (a + b + c) / 3
        nostril = [centre.lerp(p, 0.6) - V(0, 0, 0.003) for p in (a, b, c)]
        part(f'nostril-{s}', nostril, [(0, 1, 2)], M['mouth'], outward=V(0, -0.4, -1))


EYE = [(0.032, 0.165), (0.07, 0.182), (0.114, 0.176), (0.074, 0.158)]
PUPIL = [(0.064, 0.176), (0.074, 0.172), (0.07, 0.162)]


def eyes(tris):
    for s in (-1, 1):
        corners = [on_face(tris, s * x, z, 0.004) for x, z in EYE]
        part(f'eye-{s}', corners, [(0, 1, 2, 3)], M['eyes'], outward=V(0, -1, 0))
        dots = [on_face(tris, s * x, z, 0.007) for x, z in PUPIL]
        part(f'pupil-{s}', dots, [(0, 1, 2)], M['mouth'], outward=V(0, -1, 0))


MOUTH = [(0.106, 0.062), (0.06, 0.086), (0.02, 0.078), (-0.02, 0.088), (-0.062, 0.08), (-0.106, 0.064),
         (-0.058, 0.046), (0.0, 0.04), (0.058, 0.046)]
MOUTH_CENTRE = (0.0, 0.064)
LIP_SPLIT = 6
LOWER_TEETH = [(-0.05, 0.024), (-0.012, 0.016), (0.032, 0.026)]
UPPER_TEETH = [(-0.03, 0.016), (0.014, 0.012), (0.054, 0.018)]
TOOTH = 0.0095
LOWER_LIP = [(0.11, 0.062), (0.058, 0.044), (0.0, 0.038), (-0.058, 0.044), (-0.11, 0.064)]


def mouth(tris):
    verts = [on_face(tris, x, z, 0.004) for x, z in [MOUTH_CENTRE] + MOUTH]
    n = len(MOUTH)
    part('mouth', verts, [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)], M['mouth'], outward=V(0, -1, 0))
    upper, lower = MOUTH[:LIP_SPLIT], MOUTH[LIP_SPLIT - 1:] + MOUTH[:1]
    teeth = []
    for row, sign, edge in ((LOWER_TEETH, 1, lower), (UPPER_TEETH, -1, upper)):
        for x, size in row:
            base = edge_z(edge, x)
            teeth += [(x - TOOTH, base - sign * 0.004), (x + TOOTH, base - sign * 0.004), (x, base + sign * size)]
    verts = [on_face(tris, x, z, 0.007) for x, z in teeth]
    part('teeth', verts, [(3 * k, 3 * k + 1, 3 * k + 2) for k in range(len(teeth) // 3)], M['bone'],
         outward=V(0, -1, 0))
    rows = [[on_face(tris, x, z - 0.016, 0.003) for x, z in LOWER_LIP],
            [on_face(tris, x, z - 0.002, 0.012) for x, z in LOWER_LIP]]
    verts, faces, _ = loft(rows, closed=False)
    part('lower-lip', verts, faces, M['lip'], outward=V(0, -1, -0.5))


TUSK = [((0.088, -0.186, 0.022), 0.026), ((0.104, -0.226, 0.09), 0.017)]
TUSK_TIP = (0.13, -0.232, 0.17)


def tusks():
    for s in (-1, 1):
        points = [h(s * x, y, z) for (x, y, z), _ in TUSK]
        radii = [r * HEAD_SCALE for _, r in TUSK]
        tip = h(s * TUSK_TIP[0], TUSK_TIP[1], TUSK_TIP[2])
        bent_tube(f'tusk-{s}', points, radii, M['bone'], n=3, phase=90, end=tip)


EARS = {
    -1: ((-0.15, 0.0, 0.13), (-0.62, 0.6, 0.5), (-0.7, -0.5, 0.3), 0.215,
         [(0.0, 0.048, -0.044), (0.05, 0.054, -0.048), (0.1, 0.042, -0.032), (0.14, 0.02, -0.022),
          (0.175, 0.022, -0.01)]),
    1: ((0.15, 0.0, 0.13), (0.64, 0.58, 0.46), (0.7, -0.5, 0.3), 0.128,
        [(0.0, 0.048, -0.044), (0.045, 0.052, -0.046), (0.075, 0.022, -0.038), (0.095, 0.04, -0.012),
         (0.112, 0.012, -0.024)]),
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
        verts = []
        for k, (t, up, low) in enumerate(rows):
            cup = EAR_CUP if 0 < k < len(rows) - 1 else 0.0
            for w, sink in ((up, 0.0), ((up + low) / 2, cup), (low, 0.0)):
                verts.append(origin + HEAD_SCALE * (t * u + w * v - sink * n))
        verts.append(origin + HEAD_SCALE * length * u)
        tip = len(verts) - 1
        faces = []
        for k in range(len(rows) - 1):
            a, b = 3 * k, 3 * (k + 1)
            faces += [(a, b, b + 1, a + 1), (a + 1, b + 1, b + 2, a + 2)]
        last = 3 * (len(rows) - 1)
        faces += [(last, tip, last + 1), (last + 1, tip, last + 2)]
        part(f'ear-{s}', verts, faces, M['skin'], outward=n)


CREST = [((0, -0.55, 0.83), 0.006, (0.016, 0.016)), ((0, -0.05, 1.0), 0.008, (0.028, 0.044)),
         ((0, 0.62, 0.78), 0.012, (0.034, 0.05)), ((0, 0.98, 0.2), 0.004, (0.02, 0.022))]
TUFTS = [
    ((0.0, -0.45, 0.9), (0.03, 0.09, 0.0), 0.034),
    ((0.0, 0.05, 1.0), (-0.03, 0.1, -0.02), 0.04),
    ((0.0, 0.5, 0.87), (0.035, 0.08, -0.06), 0.04),
    ((0.0, 0.85, 0.5), (-0.025, 0.04, -0.1), 0.036),
]
NAPE_LOCKS = [
    ((0.34, 0.94, 0.0), (0.02, 0.03, -0.15), 0.036),
    ((-0.04, 1.0, -0.04), (0.0, 0.035, -0.17), 0.042),
    ((-0.4, 0.92, 0.0), (-0.02, 0.03, -0.14), 0.034),
]
LOCK_PEEL = (0.018, 0.045)


def lock(name, root, out, hang, width):
    hang = HEAD_SCALE * Vector(hang)
    across = out.cross(hang).normalized()
    middle = root + 0.5 * hang + LOCK_PEEL[0] * out
    tip = root + hang + LOCK_PEEL[1] * out
    verts = [root - 0.5 * width * across - 0.004 * out, root + 0.004 * out, root + 0.5 * width * across - 0.004 * out,
             middle - 0.35 * width * across, middle + 0.006 * out, middle + 0.35 * width * across, tip]
    faces = [(0, 3, 4, 1), (1, 4, 5, 2), (3, 6, 4), (4, 6, 5)]
    part(name, verts, faces, M['hair'], outward=out)


def crest(tris):
    points, radii = [], []
    for way, lift, r in CREST:
        p, d = on_skull(tris, way, lift)
        points.append(p)
        radii.append(tuple(HEAD_SCALE * x for x in r))
    bent_tube('crest', points, radii, M['hair'], n=4, phase=45, side=V(1, 0, 0), start=points[0] - V(0, 0.02, 0.0),
              end=points[-1] + V(0, 0.01, -0.03))
    for k, (way, hang, width) in enumerate(TUFTS):
        root, out = on_skull(tris, way, 0.016)
        lock(f'tuft-{k}', root, out, hang, width * HEAD_SCALE)


SCARS = [
    [(0.55, -0.55, 0.62), (0.4, -0.1, 0.92), (0.2, 0.4, 0.9)],
    [(-0.62, 0.2, 0.75), (-0.35, 0.62, 0.7), (-0.05, 0.9, 0.42)],
]
SCAR_WIDTH = 0.012


def scars(tris):
    for k, line in enumerate(SCARS):
        points = [on_skull(tris, d, 0.004) for d in line]
        verts = []
        for i, (p, out) in enumerate(points):
            ahead = points[min(i + 1, len(points) - 1)][0] - points[max(i - 1, 0)][0]
            across = ahead.cross(out).normalized()
            w = SCAR_WIDTH * (0.45 if i in (0, len(points) - 1) else 1.0)
            verts += [p + w * across, p - w * across]
        faces = [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(len(points) - 1)]
        part(f'scar-{k}', verts, faces, M['scar'], inside=h(*SKULL_CENTRE))


def hair(tris):
    for k, (way, hang, width) in enumerate(NAPE_LOCKS):
        root, out = on_skull(tris, way, 0.0)
        lock(f'lock-{k}', root, out, hang, width * HEAD_SCALE)


def features(helm=None):
    tris = skull()
    brow(tris)
    snout()
    eyes(tris)
    mouth(tris)
    tusks()
    ears()
    hair(tris)
    if helm is None:
        crest(tris)
        scars(tris)
    else:
        helm()


SHIELD_CENTRE = V(0.37, -0.36, 0.64)
SHIELD_TURN = Matrix.Rotation(math.radians(34), 3, 'Z') @ Matrix.Rotation(math.radians(-8), 3, 'X')
SHIELD_W = 0.2
BULGE = 0.05
OUTLINE = [
    (0.2, -0.24), (0.2, 0.24), (0.14, 0.31), (0.05, 0.325), (-0.05, 0.325), (-0.14, 0.31),
    (-0.2, 0.24), (-0.2, -0.24), (-0.14, -0.31), (-0.05, -0.32), (0.05, -0.32), (0.14, -0.31),
]
STRIPS = [(7, 6, 5, 8), (8, 5, 4, 9), (9, 4, 3, 10), (10, 3, 2, 11), (11, 2, 1, 0)]
EYE_DEVICE = [(-0.16, 0.06), (-0.1, 0.112), (-0.035, 0.14), (0.035, 0.14), (0.1, 0.112), (0.16, 0.06),
              (0.1, 0.01), (0.035, -0.014), (-0.035, -0.014), (-0.1, 0.01)]
EYE_FACES = [(0, 1, 9), (1, 2, 8, 9), (2, 3, 7, 8), (3, 4, 6, 7), (4, 5, 6)]
EYE_RIM = 1.16
SLIT = [(0.0, 0.13), (0.02, 0.075), (0.012, 0.03), (0.0, -0.004), (-0.012, 0.03), (-0.02, 0.075)]
BANDS = [(-0.205, -0.17), (0.17, 0.205)]
BAND_U = (-0.2, -0.1, 0.0, 0.1, 0.2)
BAND_RIVETS = (-0.15, 0.0, 0.15)
HANDLE = (0.12, 0.014, 0.035)


def on_shield(u, v, w):
    bulge = BULGE * (1 - min((u / SHIELD_W) ** 2, 1.0))
    return SHIELD_CENTRE + SHIELD_TURN @ V(u, -(bulge + w), v)


def shield():
    with bone('hand_l'):
        boards()
        device()
        bands()
        handle()
    top = on_shield(0, 0.325, 0)
    hold('l', on_shield(0, 0, -0.072), top, top + SHIELD_TURN @ V(0, -0.1, 0))


def boards():
    forward = SHIELD_TURN @ V(0, -1, 0)
    profile = [(1.0, -0.005), (0.985, 0.022), (0.9, 0.005)]
    rings = [[on_shield(k * u, k * v, w) for u, v in OUTLINE] for k, w in profile]
    verts, faces, _ = loft(rings)
    axis = nearest_on_line(SHIELD_CENTRE, SHIELD_CENTRE + forward)
    n = len(OUTLINE)
    faces = wind(verts, faces[:n], inside=axis) + wind(verts, faces[n:], outward=forward)
    face_mats = [1] * (2 * n)
    faces += wind(verts, [tuple(2 * n + i for i in s) for s in STRIPS], outward=forward)
    face_mats += [0] * len(STRIPS)
    faces += wind(verts, STRIPS, outward=-forward)
    face_mats += [2] * len(STRIPS)
    part('shield', verts, faces, [M['team'], M['trim'], M['wood']], face_mats)


def device():
    forward = SHIELD_TURN @ V(0, -1, 0)
    verts = [on_shield(EYE_RIM * u, 0.063 + EYE_RIM * (v - 0.063), 0.008) for u, v in EYE_DEVICE]
    part('eye-rim', verts, wind(verts, EYE_FACES, outward=forward), M['pupil'])
    verts = [on_shield(u, v, 0.011) for u, v in EYE_DEVICE]
    part('red-eye', verts, wind(verts, EYE_FACES, outward=forward), M['device'])
    verts = [on_shield(u, v, 0.014) for u, v in SLIT]
    part('slit', verts, wind(verts, [(0, 1, 2, 3), (3, 4, 5, 0)], outward=forward), M['pupil'])


def bands():
    forward = SHIELD_TURN @ V(0, -1, 0)
    for k, (low, high) in enumerate(BANDS):
        rows = [[on_shield(u, v, 0.007) for u in BAND_U] for v in (low, high)]
        verts, faces, _ = loft(rows, closed=False)
        part(f'shield-band-{k}', verts, faces, M['iron'], outward=forward)
        for u in BAND_RIVETS:
            rivet(f'shield-rivet-{k}-{u}', on_shield(u, (low + high) / 2, 0.009), forward, 0.012, 0.01)


def handle():
    up = SHIELD_TURN @ V(0, 0, 1)
    across = SHIELD_TURN @ V(1, 0, 0)
    length, half_w, half_d = HANDLE
    box('shield-handle', on_shield(0, 0, -0.04), [up, across, up.cross(across)], (length, half_w, half_d),
        M['strap'])


R_FIST = V(-0.46, -0.2, 0.74)
BLADE = V(-0.05, -0.12, 1.0).normalized()

BLADE_STATIONS = [
    (0.075, -0.05, 0.07),
    (0.27, -0.047, 0.091),
    (0.3, -0.047, 0.078),
    (0.33, -0.046, 0.098),
    (0.5, -0.043, 0.104),
    (0.53, -0.043, 0.12),
    (0.575, -0.04, 0.123),
]
BLADE_POINT = (0.135, 0.66)
BLADE_TIP = (0.13, 0.646)
SPINE_T, BEVEL_T, BEVEL = 0.02, 0.012, 0.035
FULLER = [(-0.026, 0.12), (-0.012, 0.12), (-0.006, 0.52), (-0.022, 0.54)]


def blade_axes():
    d = BLADE
    across = d.cross(V(0, 1, 0)).normalized()
    return d, across, across.cross(d).normalized()


def blade():
    with bone('hand_r'):
        steel()
        hilt()
    d, across, _ = blade_axes()
    point = R_FIST + BLADE_POINT[0] * across + BLADE_POINT[1] * d
    hold('r', R_FIST, point, point + 0.1 * across)


def steel():
    d, across, flat = blade_axes()
    g = R_FIST

    def at(u, v, w=0.0):
        return g + u * across + v * d + w * flat

    rings = []
    for v, spine, edge in BLADE_STATIONS:
        bevel = edge - BEVEL
        rings.append([at(spine, v, SPINE_T), at(bevel, v, BEVEL_T), at(edge, v), at(bevel, v, -BEVEL_T),
                      at(spine, v, -SPINE_T)])
    verts, faces, _ = loft(rings)
    face_mats = [[0, 1, 1, 0, 0][k % 5] for k in range(len(faces))]
    verts.append(at(*BLADE_TIP))
    last = len(verts) - 6
    faces += [(last + i, last + (i + 1) % 5, len(verts) - 1) for i in range(5)]
    face_mats += [0, 1, 1, 0, 0]
    faces.append(tuple(range(5)))
    face_mats.append(0)
    part('blade', verts, faces, [M['iron'], M['steel']], face_mats,
         inside=lambda c: g + (c - g).dot(d) * d + 0.03 * across)
    for side in (-1, 1):
        verts = [at(u, v, side * (SPINE_T - 0.002 + 0.003)) for u, v in FULLER]
        part(f'fuller-{side}', verts, [(0, 1, 2, 3)], M['plate'], outward=side * flat)


def hilt():
    d, across, flat = blade_axes()
    g = R_FIST
    tube('grip', g - 0.085 * d, g + 0.07 * d, [(0, 0.025), (1, 0.025)], M['strap'], n=4, phase=45)
    knob = g - 0.085 * d
    cone('pommel', knob, knob - 0.045 * d, 0.034, M['trim'], n=4, phase=45, back=knob + 0.02 * d)
    guard = g + 0.075 * d + 0.012 * across
    ends = [guard + s * 0.07 * across - 0.02 * d for s in (-1, 1)]
    points = [ends[0], guard, ends[1]]
    radii = [(0.012, 0.011), (0.021, 0.02), (0.012, 0.011)]
    tips = [end - 0.03 * d + s * 0.014 * across for end, s in zip(ends, (-1, 1))]
    bent_tube('guard', points, radii, M['trim'], n=4, phase=45, side=flat, start=tips[0], end=tips[1])


UPPER_ARM, FOREARM = 0.34, 0.33
UPPER = [(-0.1, 0.094), (0.42, 0.102), (1.08, 0.078)]
VAMBRACE = [(0.3, 0.082), (0.62, 0.09), (1.0, 0.072)]
FIST = [(-0.058, -0.06), (0.036, -0.066), (0.064, -0.026), (0.062, 0.054), (0.02, 0.066), (-0.058, 0.06)]
FIST_HALF = 0.062
THUMB = ((-0.036, 0.056, 0.04), (0.04, 0.068, 0.056), (0.018, 0.017))
CLAW_ROWS = (-0.042, -0.014, 0.014, 0.042)
CLAW_ROOT = (0.044, 0.054)
CLAW = 0.03


def arm(side, shoulder, fist, pole, fist_up, ahead=None):
    s = side[0]
    reach = (fist - shoulder).normalized()
    elbow = bend(shoulder, fist - 0.06 * reach, UPPER_ARM, FOREARM, pole)
    wrist = fist - 0.03 * (fist - elbow).normalized()
    with bone(f'upper_arm_{s}'):
        tube(f'upper-arm-{side}', shoulder, elbow, UPPER, M['skin'])
    with bone(f'forearm_{s}'):
        tube(f'forearm-{side}', elbow, wrist, [(-0.12, 0.074), (0.4, 0.08)], M['skin'])
        tube(f'vambrace-{side}', elbow, wrist, VAMBRACE, M['iron'], phase=30)
    with bone(f'hand_{s}'):
        claw_fist(side, fist, fist_up, fist - elbow, ahead)
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', elbow)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', fist)


def claw_fist(side, fist, grip_way, forearm, ahead=None):
    along = Vector(grip_way).normalized()
    forearm = Vector(ahead) if ahead is not None else forearm
    ahead = (forearm - forearm.dot(along) * along).normalized()
    palm = ahead.cross(along)
    if palm.x * fist.x > 0:
        palm = -palm
    rings = [[fist + k * along + a * ahead + p * palm for a, p in FIST] for k in (-FIST_HALF, FIST_HALF)]
    verts, faces, _ = loft(rings)
    faces += [(0, 1, 2, 3, 4, 5), (6, 7, 8, 9, 10, 11)]
    part(f'fist-{side}', verts, faces, M['skin'], inside=fist)
    (a0, p0, k0), (a1, p1, k1), (wide, deep) = THUMB
    base = fist + a0 * ahead + p0 * palm + k0 * along
    end = fist + a1 * ahead + p1 * palm + k1 * along
    way = (end - base).normalized()
    box(f'thumb-{side}', base.lerp(end, 0.5), [way, along, palm], ((end - base).length / 2, wide, deep),
        M['skin'], 0.75)
    hook = (0.5 * ahead + palm).normalized()
    for k, row in enumerate(CLAW_ROWS):
        root = fist + row * along + CLAW_ROOT[0] * ahead + CLAW_ROOT[1] * palm
        cone(f'claw-{side}-{k}', root, root + CLAW * hook - 0.01 * ahead, 0.011, M['claws'], n=3, phase=90,
             back=None)


def arms():
    left, right = hunched(V(0.3, 0.04, 0.94)), hunched(V(-0.3, 0.04, 0.94))
    grip = on_shield(0, 0, -0.072)
    arm('left', left, grip, left + V(0.12, 0.12, -0.35), SHIELD_TURN @ V(0, 0, 1), SHIELD_TURN @ V(0, -1, 0))
    arm('right', right, R_FIST, right + V(-0.15, 0.25, -0.3), BLADE)


WIDE = 0.45
DROP = 0.45
TIGHTEN = 6


def captain(rig, seconds=0.8, height=4):
    b = Body(rig, 'r')
    n = frames_for(seconds)
    leg = b.leg
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    ring = rig.joint('shoulder_r').z - DROP * rig.reach('arm_r')

    def level(phi, round_at, elbow, rise=0.0, wide=WIDE):
        aim, face = sweep_dir(270 + phi, rise)
        p = math.radians(270 + round_at)
        at = V(wide * math.cos(p), wide * math.sin(p), ring)
        return b.arm('r', at, rig.aim('r', aim, face), elbow, world=1.0)

    k.key(0, **level(-105, -88, (0.2, 0.6, -0.8), 40, 0.38), hips_at=V(0, 0, -0.06 * leg), hips=V(0, 0, b.yaw(18)),
          spine=V(4, 0, b.yaw(30)), head=V(4, 0, b.yaw(-20)), cape=V(4, 0, b.yaw(-6)))
    k.key(height - 2, 'in', **level(-55, -50, (0.4, 0.5, -0.7), 32, 0.42), spine=V(6, 0, b.yaw(14)), hips=V(0, 0, b.yaw(8)))
    k.key(height, 'linear', **level(0, -12, (0.6, 0.4, -0.6), 6), spine=V(8, 0, b.yaw(-10)), hips=V(0, 0, b.yaw(-6)),
          hips_at=V(0, -0.01, -0.08 * leg), head=V(-4, 0, 0), cape=V(6, 0, b.yaw(6)))
    k.key(height + 2, 'out', **level(50, 30, (0.7, 0.2, -0.5), 12), spine=V(8, 0, b.yaw(-28)), hips=V(0, 0, b.yaw(-15)))
    k.key(height + 4, 'out', **level(70, 45, (0.7, 0.2, -0.4), 22), spine=V(6, 0, b.yaw(-30)), hips=V(0, 0, b.yaw(-15)))
    k.key(height + 8, 'smooth', **level(-10, -20, (0.6, 0.4, -0.6), 10), spine=V(6, 0, b.yaw(-4)), hips=V(0, 0, b.yaw(-2)))
    k.key(height + 11, 'smooth', **level(-80, -75, (0.3, 0.5, -0.8), 25), spine=V(4, 0, b.yaw(10)), hips=V(0, 0, b.yaw(5)))
    shield = b.aim((0.15, 0.05, 1), (-0.3, -1, 0.1), 'l')
    k.key(height + 11 + TIGHTEN, **b.arm('l', b.near(-0.2, -0.8, -0.05, 'l'), shield, (0.8, 0.1, -0.6)),
          **b.held('r'), spine=V(8, 0, b.yaw(-4)), hips=V(0, 0, 0), hips_at=V(0, 0, -0.1 * leg), head=V(-6, 0, 0),
          cape=V(2, 0, 0))
    k.key(n - 4, **{'hand_l_at': b.near(-0.2, -0.78, -0.08, 'l')}, spine=V(7, 0, b.yaw(-3)), hips_at=V(0, 0, -0.095 * leg))
    k.key(n, **b.still())
    return timed(rig, 'cast', Clip(n, k, marks={'height': height}))


CLIPS = fit({
    'move': ('run', {'seconds': 0.43, 'heavy': 0.7, 'stride': 0.3, 'lift': 0.25, 'lean': 6.0, 'off': 'high'}),
    'attack': ('overhand', {'wide': 0.41, 'reach': 0.94, 'slant': 19, 'drop': 22}),
    'cast': captain,
    'stun': ('dazed', {}),
    'death': ('knees', {'slump': 0.7, 'dropped': True}),
}, between=True)


def build(helm=None, bundle=None):
    reset()
    make_materials()
    legs()
    before = set(bpy.context.scene.objects)
    skirt, cuirass = torso()
    with bone('spine'):
        studs(cuirass)
    tabard(skirt)
    belt()
    cape()
    for s in (-1, 1):
        pauldron(s)
    hunch(new_objects(before))
    head(helm)
    shield()
    blade()
    arms()
    if bundle is not None:
        bundle()
    return Rig(clips=CLIPS)


def main():
    finish('shagrat', rig=build())


if __name__ == '__main__':
    main()
