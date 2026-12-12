"""Film-look study, Boromir c: Last stand at Amon Hen (designs.json), a 3★ look.

Design a, With the Fellowship (boromir-a.py), copied and changed: the same man and outfit, torn, the
hems of his tunic and cloak ragged, with three black-fletched Uruk arrows in his chest, his sword
planted point-down in the ground beside him with his right hand on its hilt, the Horn of Gondor let
down in his left hand, and the round shield on his back dented at the rim, with a fourth arrow in it.

A 3★ look, so it is built to the book budget (kit.BOOK_BUDGET). The rig is Boromir's: the same bones
and clips. His pose as built is changed (the sword point-down at his right foot, the horn hanging by
his left hip, and above his belt he is bowed forward by his wounds, as kit.stoop() bends a figure), so
the clips start from it; the arrows ride his spine, and the one in the shield with it.

    blender --background --factory-startup --python-exit-code 1 --python boromir-c.py [-- <out.glb>]

Coordinates are Blender's: z up, the model faces -Y, so his right hand is at -X.
"""

import math
import os
import sys

import bpy

from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from kit import (
    BOOK_BUDGET,
    BOOTS,
    CLOTH,
    EYES,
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
    newell,
    on_surface,
    part,
    path_rings,
    reset,
    stoop,
    team_material,
    trim_material,
    tube,
    wind,
)
from clips import fit
from rig import Rig, hold, joint

SKIN = 0xD9A280
HAIR = 0x8A6A4A
BEARD = 0x7E5232
BURGUNDY = 0x6E2430
JERKIN = 0x3A2A20
FUR = 0x6F5A47
IVORY = 0xD8C9A3
HOLLOW = 0x3B2E24
BUFF = 0xA5793F
FLETCH = 0x1A1A1A
ARROW_SHAFT = 0x7A6450

M = {}


def make_materials():
    M.update(
        team=team_material(),
        burgundy=material('burgundy', BURGUNDY, roughness=0.9),
        jerkin=material('jerkin', JERKIN, roughness=0.8),
        fur=material('fur', FUR, roughness=1.0),
        steel=material('steel', STEEL, roughness=0.5, metallic=0.1),
        skin=material('skin', SKIN, roughness=0.85),
        hair=material('hair', HAIR, roughness=0.9),
        beard=material('beard', BEARD, roughness=0.9),
        fletching=material('fletching', FLETCH, roughness=0.8),
        shaft=material('shaft', ARROW_SHAFT, roughness=0.8),
        baldric=material('baldric', BUFF, roughness=0.8),
        boots=material('boots', BOOTS, roughness=0.9),
        cloth=material('cloth', CLOTH, roughness=0.9),
        horn=material('horn', IVORY, roughness=0.6),
        hollow=material('hollow', HOLLOW, roughness=0.9),
        eyes=material('eyes', EYES, roughness=0.6),
        trim=trim_material(),
    )


R_HIP, R_ANKLE, R_YAW = V(-0.095, -0.01, 0.66), V(-0.165, -0.1, 0.11), -10
L_HIP, L_ANKLE, L_YAW = V(0.095, 0.02, 0.66), V(0.165, 0.095, 0.11), 16

FOOT = [
    (0.0, [(0.074, -0.016), (0.062, 0.082), (0.056, -0.172)]),
    (0.07, [(0.074, -0.008), (0.064, 0.084), (0.056, -0.132)]),
    (0.17, [(0.068, 0.004), (0.06, 0.068), (0.054, -0.054)]),
]
SHAFT = [(0.40, 0.08)]
KNEE_Z, KNEE_AHEAD = 0.39, 0.012


def leg(side, hip, ankle, yaw):
    s = side[0]
    turn = Matrix.Rotation(math.radians(yaw), 3, 'Z')
    at = V(ankle.x, ankle.y, 0)
    up = hip - ankle

    def axis(z):
        return ankle + up * ((z - ankle.z) / up.z) if z > ankle.z else V(at.x, at.y, z)

    rings = []
    for z, (side_, heel, toe) in FOOT:
        outline = [side_, heel, (-heel[0], heel[1]), (-side_[0], side_[1]), (-toe[0], toe[1]), toe]
        rings.append([at + turn @ V(x, y, z) for x, y in outline])
    for z, r in SHAFT:
        c = axis(z)
        rings.append([c + turn @ V(r * math.cos(a), r * math.sin(a), 0)
                      for a in (math.radians(60 * i) for i in range(6))])
    with bone(f'foot_{s}'):
        verts, faces, _ = loft(rings[:3])
        part(f'boot-{side}', verts, faces, M['boots'], inside=lambda c: axis(c.z))
    with bone(f'shin_{s}'):
        verts, faces, _ = loft(rings[2:])
        part(f'shaft-{side}', verts, faces, M['boots'], inside=lambda c: axis(c.z))
    with bone(f'thigh_{s}'):
        tube(f'thigh-{side}', hip, axis(0.38), [(0, 0.095), (1, 0.074)], M['cloth'])
    joint(f'hip_{s}', hip)
    joint(f'knee_{s}', axis(KNEE_Z) + KNEE_AHEAD * (turn @ V(0, -1, 0)))
    joint(f'ankle_{s}', ankle)
    joint(f'toe_{s}', at + turn @ V(0, -0.15, 0.03))


def legs():
    leg('right', R_HIP, R_ANKLE, R_YAW)
    leg('left', L_HIP, L_ANKLE, L_YAW)


TORSO = [
    (0.44, 0.236, 0.2, 0.0),
    (0.575, 0.226, 0.186, 0.0),
    (0.645, 0.198, 0.152, 0.0),
    (0.70, 0.186, 0.14, -0.004),
    (0.76, 0.19, 0.142, -0.004),
]
TORSO_BANDS = [0, 1, 1, 2]
CHEST = [
    (0.73, 0.178, 0.13, -0.004),
    (0.89, 0.24, 0.165, -0.01),
    (0.985, 0.232, 0.142, 0.0),
    (1.0, 0.07, 0.066, 0.01),
]
PELVIS, WAIST = V(0, 0.0, 0.64), V(0, -0.004, 0.73)


def torso():
    """Builds the body and returns its two pieces, to lay the baldric on."""
    rings = [ellipse(0, cy, z, rx, ry, 8, 22.5) for z, rx, ry, cy in TORSO]
    rings[0] = [p + V(0, 0, 0.05 if i % 2 else 0.0) for i, p in enumerate(rings[0])]
    verts, faces, bands = loft(rings)
    face_mats = [TORSO_BANDS[b] for b in bands]
    with bone('hips'):
        skirt = part('skirt', verts, faces, [M['burgundy'], M['jerkin'], M['baldric']], face_mats,
                     inside=lambda c: V(0, 0, c.z))
        axes = [V(0, -1, 0), V(1, 0, 0), V(0, 0, 1)]
        box('buckle', V(0, -0.144, 0.73), axes, (0.014, 0.032, 0.03), M['trim'], 0.75)
    rings = [ellipse(0, cy, z, rx, ry, 8, 22.5) for z, rx, ry, cy in CHEST]
    verts, faces, bands = loft(rings)
    face_mats = [1 if (i % 8 == 5 and b == 1) else 0 for i, b in enumerate(bands)]
    with bone('spine'):
        chest = part('chest', verts, faces, [M['jerkin'], M['burgundy']], face_mats, inside=lambda c: V(0, 0, c.z))
    joint('pelvis', PELVIS)
    joint('waist', WAIST)
    return [skirt, chest]


def strap(name, centres, half, mat, bodies, lift=0.008):
    """A flat strap along the line through `centres`, laid on the surfaces of `bodies`: each point is
    moved to `lift` off the nearest surface, with the strap's width square to the line and to the
    surface there, and then each quad is pulled out wherever it would sink into a ridge between its
    corners. Returns the strap's vertices, two to a point, the first of each on the same side."""
    points, polygons = [], []
    for body in bodies:
        base = len(points)
        points += [v.co.copy() for v in body.data.vertices]
        polygons += [[base + i for i in p.vertices] for p in body.data.polygons]
    tree = BVHTree.FromPolygons(points, polygons)

    def off(p):
        """How far p is in front of the nearest surface, and that surface's normal."""
        near, normal, _, _ = tree.find_nearest(p)
        return (p - near).dot(normal), normal

    centres = [Vector(c) for c in centres]
    verts = []
    for k, c in enumerate(centres):
        near, normal, _, _ = tree.find_nearest(c)
        ahead = (centres[min(k + 1, len(centres) - 1)] - centres[max(k - 1, 0)]).normalized()
        across = ahead.cross(normal).normalized()
        middle = near + lift * normal
        verts += [middle + half * across, middle - half * across]
    faces = [(2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2) for k in range(len(centres) - 1)]
    for _ in range(4):
        for face in faces:
            corners = [verts[i] for i in face]
            samples = corners + [(corners[i] + corners[(i + 1) % 4]) / 2 for i in range(4)]
            samples.append(sum(corners, Vector()) / 4)
            for p in samples:
                gap, normal = off(p)
                if gap < lift * 0.75:
                    for i in face:
                        verts[i] += (lift - gap) * normal
                    break
    outward = [off(sum((verts[i] for i in f), Vector()) / 4)[1] for f in faces]
    wound = [f if newell([verts[i] for i in f]).dot(n) > 0 else tuple(reversed(f)) for f, n in zip(faces, outward)]
    part(name, verts, wound, mat)
    return verts


BALDRIC = [
    V(0.215, 0.05, 0.625),
    V(0.2, -0.06, 0.64),
    V(0.15, -0.13, 0.665),
    V(0.085, -0.15, 0.735),
    V(0.02, -0.155, 0.81),
    V(-0.03, -0.2, 0.866),
    V(-0.09, -0.17, 0.93),
    V(-0.14, -0.1, 0.99),
    V(-0.165, 0.0, 1.04),
    V(-0.16, 0.1, 1.02),
    V(-0.15, 0.17, 0.96),
]


def baldric(bodies):
    with bone('spine', follows=lambda p: 'hips' if p.z < WAIST.z else None):
        verts = strap('baldric', BALDRIC, 0.028, M['baldric'], bodies)
    a, b, c, d = verts[12:16]
    centre = (a + b + c + d) / 4
    along = ((c + d) - (a + b)).normalized()
    side = (a - b).normalized()
    out = along.cross(side)
    if out.y > 0:
        out = -out
    centre += 0.004 * out
    verts = [centre + 0.04 * along, centre + 0.033 * side, centre - 0.04 * along, centre - 0.033 * side,
             centre + 0.008 * out]
    with bone('spine'):
        part('mount', verts, [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], M['trim'], outward=out)


HEAD = [
    (1.03, (0.08, 0.012), (0.058, 0.064), 0.078, (0.06, -0.056), -0.07),
    (1.085, (0.106, 0.004), (0.074, 0.076), 0.092, (0.084, -0.098), -0.13),
    (1.16, (0.124, -0.002), (0.093, 0.088), 0.106, (0.092, -0.106), -0.136),
    (1.245, (0.128, 0.002), (0.102, 0.096), 0.118, (0.096, -0.104), -0.126),
    (1.315, (0.13, 0.008), (0.104, 0.102), 0.124, (0.094, -0.108), -0.127),
    (1.35, (0.128, 0.011), (0.102, 0.102), 0.124, (0.088, -0.102), -0.118),
    (1.39, (0.104, 0.016), (0.084, 0.09), 0.108, (0.072, -0.082), -0.092),
]
CROWN = V(0, 0.018, 1.428)
SKIN_FACES = [set(), set(), {5, 6}, {5, 6}, {5, 6}, {5, 6}]
BEARD_FACES = [{4, 5, 6, 7}, {4, 5, 6, 7}, {4, 7}, set(), set(), set()]


def head_ring(z, side, back_corner, back_y, front_corner, front_y):
    (sx, sy), (bx, by), (fx, fy) = side, back_corner, front_corner
    return [V(sx, sy, z), V(bx, by, z), V(0, back_y, z), V(-bx, by, z), V(-sx, sy, z), V(-fx, fy, z),
            V(0, front_y, z), V(fx, fy, z)]


NECK = V(0, 0.01, 1.04)


def head(helm=None):
    with bone('head'):
        features()
        hair()
        if helm is not None:
            helm()
    joint('neck', NECK)
    joint('crown', CROWN)
    joint('mouth', V(0, -0.15, 1.15))


def features():
    rings = [head_ring(*r) for r in HEAD]
    verts, faces, bands = loft(rings)
    face_mats = [0 if i % 8 in SKIN_FACES[b] else 2 if i % 8 in BEARD_FACES[b] else 1
                 for i, b in zip(range(len(faces)), bands)]
    apex, last = len(verts), (len(rings) - 1) * 8
    verts.append(CROWN)
    faces += [(last + i, last + (i + 1) % 8, apex) for i in range(8)]
    face_mats += [1] * 8
    part('head', verts, faces, [M['skin'], M['hair'], M['beard']], face_mats, inside=V(0, 0.0, 1.22))

    face = []
    for r in range(1, 4):
        lo, hi = rings[r], rings[r + 1]
        for a, b in ((5, 6), (6, 7)):
            face += [(lo[a], lo[b], hi[b]), (lo[a], hi[b], hi[a])]

    for s in (-1, 1):
        corners = [(s * 0.024, 1.27), (s * 0.08, 1.274), (s * 0.052, 1.252)]
        verts = [V(x, on_surface(face, x, z) - 0.004, z) for x, z in corners]
        part(f'eye-{s}', verts, [(0, 1, 2)], M['eyes'], outward=V(0, -1, 0))

    corners = [(-0.062, 1.13), (-0.028, 1.176), (0, 1.17), (0.028, 1.176), (0.062, 1.13), (0, 1.152)]
    verts = [V(x, on_surface(face, x, z) - 0.006, z) for x, z in corners]
    part('moustache', verts, [(0, 1, 2, 5), (5, 2, 3, 4)], M['beard'], outward=V(0, -1, 0))

    top, tip = V(0, -0.12, 1.292), V(0, -0.164, 1.198)
    left, right, under = V(-0.028, -0.114, 1.196), V(0.028, -0.114, 1.196), V(0, -0.124, 1.184)
    verts = [top, tip, left, right, under]
    part('nose', verts, [(0, 2, 1), (0, 1, 3), (2, 4, 1), (4, 3, 1)], M['skin'], inside=V(0, -0.08, 1.24))

    sections = [
        [V(x, y, 1.32 + dz), V(x, y - 0.024, 1.303 + dz), V(x, y + 0.004, 1.288 + dz)]
        for x, y, dz in ((-0.096, -0.09, 0.004), (0, -0.122, -0.004), (0.096, -0.09, 0.004))
    ]
    verts, faces, _ = loft(sections)
    faces += [(0, 1, 2), (6, 7, 8)]
    part('brows', verts, faces, M['hair'], inside=V(0, -0.07, 1.3))


def hair():
    angles = [math.radians(a) for a in (-24, 2, 28, 52, 72, 90, 108, 128, 152, 178, 204)]
    top = [(0.128, -0.072, 1.358), (0.146, -0.03, 1.37), (0.15, 0.02, 1.376), (0.134, 0.07, 1.384),
           (0.1, 0.108, 1.39), (0, 0.136, 1.4)]
    middle = (0.176, 0.17, 0.012, 1.17)
    ends = [
        (0.178, 1.1), (0.214, 1.03), (0.21, 1.06), (0.228, 1.0), (0.214, 1.04), (0.232, 0.99), (0.214, 1.04),
        (0.228, 1.0), (0.21, 1.06), (0.214, 1.03), (0.178, 1.1),
    ]
    rx, ry, cy, z = middle
    rings = [[V(*p) for p in top] + [V(-x, y, zz) for x, y, zz in reversed(top[:-1])]]
    rings.append([V(rx * math.cos(a), cy + ry * math.sin(a), z + (0.04 if math.sin(a) < 0.2 else 0))
                  for a in angles])
    rings.append([V(r * math.cos(a), 0.03 + 0.95 * r * math.sin(a), zz) for a, (r, zz) in zip(angles, ends)])
    verts, faces, _ = loft(rings, closed=False)
    part('hair', verts, faces, M['hair'], inside=lambda c: V(0, 0.0, c.z))

    for s in (-1, 1):
        verts = [V(0, -0.1, 1.398), V(s * 0.092, -0.1, 1.37), V(s * 0.142, -0.02, 1.38),
                 V(s * 0.03, 0.07, 1.428)]
        part(f'lock-{s}', verts, [(0, 1, 2, 3)], M['hair'], outward=V(0, -0.5, 1))


def mantle():
    with bone('spine'):
        return shoulders()


def shoulders():
    neck_z = [1.075, 1.09, 1.105, 1.09, 1.075, 1.045, 1.02, 1.045]
    neck = ellipse(0, 0.014, 0, 0.112, 0.106, 8, 0, neck_z)
    ruff = ellipse(0, 0.01, 0, 0.27, 0.208, 8, 0, [z - 0.03 for z in neck_z])
    shoulder_z = [0.925, 0.975, 0.945, 0.975, 0.925, 0.95, 0.895, 0.95]
    shoulder = ellipse(0, 0.008, 0, 0.322, 0.222, 8, 0, shoulder_z)
    hem = ellipse(0, 0.008, 0, 0.3, 0.206, 8, 0, [0.88, 0.9, 0.91, 0.9, 0.88, 0.875, 0.865, 0.875])
    verts, faces, bands = loft([hem, shoulder, ruff, neck])
    return part('mantle', verts, faces, [M['team'], M['fur']], [0 if b == 0 else 1 for b in bands],
                inside=V(0, 0.01, 0.9))


def cloak():
    with bone('cape'):
        folds()
    joint('cape_top', V(0, 0.2, 0.94))
    joint('cape_hem', V(0, 0.33, 0.29))


def folds():
    levels = [
        (0.94, 0.94, 0.275, 0.18, 0.02, 24, 0.0),
        (0.64, 0.66, 0.305, 0.232, 0.015, 14, 0.03),
        (0.29, 0.35, 0.345, 0.285, 0.025, 6, 0.05),
    ]
    rings = []
    for middle, edge, rx, ry, cy, spread, fold in levels:
        ring = []
        for i in range(9):
            a = math.radians(spread + (180 - 2 * spread) * i / 8)
            k = 1 + (fold / ry if i % 2 else 0)
            z = edge + (middle - edge) * math.sin(a) ** 2
            if middle < 0.5 and i % 2:
                z += 0.07
            ring.append(V(k * rx * math.cos(a), cy + k * ry * math.sin(a), z))
        rings.append(ring)
    verts, faces, _ = loft(rings, closed=False)
    part('cloak', verts, faces, M['team'], inside=lambda c: V(0, 0, c.z))


SHIELD_CENTRE = V(0.0, 0.262, 0.86)
DENTED = 1
DENT = [(0.07, 0.02), (0.075, 0.03), (0.055, 0.035), (0.0, 0.0), (0.0, 0.0)]
SHIELD_TILT = 8
SHIELD_TURN = Matrix.Rotation(math.radians(SHIELD_TILT), 3, 'X') @ Matrix.Rotation(math.radians(180), 3, 'Z')


def shield():
    n = 10
    profile = [
        (0.25, 0.0),
        (0.243, -0.032),
        (0.214, -0.022),
        (0.076, -0.04),
        (0.056, -0.086),
    ]
    band_mats = [1, 1, 0, 1]

    def ring(r, y, k):
        out = []
        for i in range(n):
            a = math.tau * (i + 0.5) / n
            dent = DENT[k] if i == DENTED else (0.0, 0.0)
            out.append(V((r - dent[0]) * math.cos(a), y + dent[1], (r - dent[0]) * math.sin(a)))
        return out

    verts, faces, bands = loft([ring(r, y, k) for k, (r, y) in enumerate(profile)])
    face_mats = [band_mats[b] for b in bands]
    apex, last = len(verts), (len(profile) - 1) * n
    verts.append(V(0, -0.102, 0))
    faces += [(last + i, last + (i + 1) % n, apex) for i in range(n)]
    face_mats += [1] * n
    faces.append(tuple(reversed(range(n))))
    face_mats.append(2)
    if newell([verts[i] for i in faces[-2]]).y > 0:
        faces = [tuple(reversed(f)) for f in faces]
    verts = [SHIELD_CENTRE + SHIELD_TURN @ v for v in verts]
    with bone('spine'):
        part('shield', verts, faces, [M['jerkin'], M['trim'], M['jerkin']], face_mats)
        at = SHIELD_CENTRE + SHIELD_TURN @ V(0.1, -0.03, -0.11)
        arrow('arrow-shield', at, SHIELD_TURN @ V(0.25, -1, -0.35))


def arrow(name, at, out, length=0.34):
    """An arrow stuck in at `at`, its shaft standing out along `out`, black-fletched at its end."""
    out = Vector(out).normalized()
    tube(f'{name}-shaft', at - 0.02 * out, at + length * out, [(0, 0.013), (1, 0.012)], M['shaft'], n=3)
    u = out.cross(V(0, 0, 1)).normalized()
    w = out.cross(u).normalized()
    tail = at + length * out
    verts, faces = [], []
    for side in (u, w):
        k = len(verts)
        verts += [tail - 0.13 * out + 0.006 * side, tail - 0.1 * out + 0.046 * side, tail + 0.01 * out + 0.04 * side,
                  tail + 0.01 * out - 0.04 * side, tail - 0.1 * out - 0.046 * side, tail - 0.13 * out - 0.006 * side]
        faces += [(k, k + 1, k + 2, k + 3), (k, k + 3, k + 4, k + 5)]
    part(f'{name}-fletching', verts, faces, M['fletching'])


WOUNDS = [
    ((-0.085, 0.86), V(-0.5, -1, 0.12)),
    ((0.08, 0.84), V(0.45, -1, 0.18)),
    ((-0.015, 0.77), V(-0.2, -1, -0.1)),
]


def arrows(chest):
    """The arrows in his chest, laid where each meets the front of it."""
    data = chest.data
    tree = BVHTree.FromPolygons([v.co.copy() for v in data.vertices], [list(p.vertices) for p in data.polygons])
    with bone('spine'):
        for k, ((x, z), out) in enumerate(WOUNDS):
            hit, _, _, _ = tree.ray_cast(V(x, -0.6, z), V(0, 1, 0))
            arrow(f'arrow-{k}', hit, out)


R_SHOULDER, L_SHOULDER = V(-0.225, 0.015, 0.955), V(0.225, 0.015, 0.96)
UPPER_ARM, FOREARM = 0.21, 0.23


def elbow(shoulder, fist, pole):
    """Where the elbow goes for an arm from `shoulder` to `fist`, bent towards `pole`."""
    d = fist - shoulder
    reach = min(d.length, UPPER_ARM + FOREARM - 1e-3)
    along = (UPPER_ARM**2 - FOREARM**2 + reach**2) / (2 * reach)
    out = math.sqrt(max(UPPER_ARM**2 - along**2, 0.0))
    d.normalize()
    bend = (pole - pole.dot(d) * d).normalized()
    return shoulder + along * d + out * bend


def arm(side, shoulder, fist, pole, grip):
    """A burgundy sleeve, a leather bracer and a fist closed round a grip running along `grip`."""
    s = side[0]
    bend = elbow(shoulder, fist, pole)
    wrist = fist + (bend - fist).normalized() * 0.045
    with bone(f'upper_arm_{s}'):
        tube(f'sleeve-{side}', shoulder, bend, [(0, 0.08), (1.1, 0.066)], M['burgundy'])
    with bone(f'forearm_{s}'):
        forearm = [(-0.15, 0.06), (0.4, 0.072), (1.0, 0.062)]
        tube(f'forearm-{side}', bend, wrist, forearm, [M['burgundy'], M['jerkin']], [0, 1])
    along = Vector(grip).normalized()
    ahead = wrist - bend
    ahead = (ahead - ahead.dot(along) * along).normalized()
    with bone(f'hand_{s}'):
        box(f'fist-{side}', fist, [ahead, along, ahead.cross(along)], (0.05, 0.057, 0.055), M['skin'], 0.88)
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', bend)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', fist)


R_FIST = V(-0.31, -0.2, 0.705)
R_POLE = V(-0.7, 1, 0.1)
SWORD = V(-0.05, -0.07, -1.0).normalized()


def sword():
    with bone('hand_r'):
        point, edge = blade()
    arm('right', R_SHOULDER, R_FIST, R_POLE, SWORD)
    hold('r', R_FIST, point, point + 0.1 * edge)


def blade():
    """Builds the sword and returns its point and the way one edge faces."""
    along = SWORD
    across = along.cross(V(0, 1, 0)).normalized()
    thick = across.cross(along)
    guard = R_FIST + 0.075 * along

    def section(c, w, t):
        return [c + w * across, c + t * thick, c - w * across, c - t * thick]

    rings = [section(guard, 0.041, 0.012), section(guard + 0.5 * along, 0.034, 0.01)]
    verts, faces, _ = loft(rings)
    verts.append(guard + 0.62 * along)
    faces += [(4 + i, 4 + (i + 1) % 4, 8) for i in range(4)]
    part('blade', verts, faces, M['steel'], inside=guard + 0.3 * along)

    box('guard', guard, [along, across, thick], (0.017, 0.1, 0.022), M['trim'], 0.8)
    cone('pommel', R_FIST - 0.085 * along, R_FIST - 0.125 * along, 0.03, M['trim'], n=4,
         back=R_FIST - 0.05 * along)
    return guard + 0.62 * along, across


HORN_CURVE = [V(0.29, -0.06, 0.86), V(0.33, -0.02, 0.72), V(0.39, 0.06, 0.62), V(0.37, 0.17, 0.5)]
HORN = [
    (0.0, 0.022, 'trim'),
    (0.08, 0.025, 'horn'),
    (0.3, 0.038, 'horn'),
    (0.55, 0.054, 'trim'),
    (0.62, 0.058, 'horn'),
    (0.86, 0.08, 'trim'),
    (1.0, 0.1, None),
]
HORN_GRIP = 0.16
L_POLE = V(0.8, 1, 0.1)


def horn_at(t):
    """The point of the horn's centre line at t, and the way it runs there."""
    a, b, c, d = HORN_CURVE
    p = (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t**3 * d
    ahead = 3 * (1 - t) ** 2 * (b - a) + 6 * (1 - t) * t * (c - b) + 3 * t * t * (d - c)
    return p, ahead.normalized()


def great_horn():
    with bone('hand_l'):
        horn()
    fist, along = horn_at(HORN_GRIP)
    arm('left', L_SHOULDER, fist, L_POLE, along)
    bell, ahead = horn_at(1.0)
    hold('l', fist, bell, bell + 0.1 * ahead)
    joint('mouthpiece', HORN_CURVE[0])


def horn():
    points = [horn_at(t)[0] for t, _, _ in HORN]
    radii = [r for _, r, _ in HORN]
    mats = ['trim', 'horn']
    band_mats = [mats.index(m) for _, _, m in HORN[:-1]]
    bent_tube('horn', points, radii, [M['trim'], M['horn']], band_mats, n=6, start='cap')

    bell, ahead = horn_at(1.0)
    verts = path_rings(points, radii, 6)[-1] + [bell - 0.08 * ahead]
    faces = wind(verts, [(i, (i + 1) % 6, 6) for i in range(6)], outward=ahead)
    part('horn-hollow', verts, faces, M['hollow'])


CLIPS = fit({
    'idle': ('ready', {}),
    'move': ('run', {'heavy': 0.3, 'lean': 10.0, 'off': 'high'}),
    'attack': ('swing', {'ahead': 0.25}),
    'cast': ('horn', {}),
    'stun': ('dazed', {'off_low': 1.0}),
    'death': ('knees', {'dropped': True}),
    'victory': ('raise', {}),
}, between=True)


def build(helm=None):
    """Makes him in a fresh scene, every part bound to its bone and his joints marked, and returns
    the rig to finish() him with. His 2★ model (boromir-2.py) passes its helm as `helm`, a function
    that makes it, which he wears over his hair, bound to his head."""
    reset()
    make_materials()
    legs()
    body = torso()
    head(helm)
    cape = mantle()
    baldric(body + [cape])
    arrows(body[1])
    cloak()
    shield()
    sword()
    great_horn()
    stoop([o for o in bpy.context.scene.objects], 0.74, 1.45, 0.07, 0.03)
    return Rig(bones={'cape': ('spine', 'cape_top', 'cape_hem')}, clips=CLIPS)


def main():
    finish('boromir', budget=BOOK_BUDGET, rig=build())


if __name__ == '__main__':
    main()
