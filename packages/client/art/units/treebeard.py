import math
import os
import random
import sys
from itertools import pairwise

import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from clips import fit, swaying
from kit import (
    LARGE_BUDGET,
    V,
    bone,
    finish,
    frame,
    lean,
    loft,
    material,
    newell,
    part,
    reset,
    strand,
    team_material,
    trim_material,
)
from rig import Rig, hold, joint

BARK = 0x5A4632
FURROW = 0x3E3226
FACE = 0x75603F
ROOT = 0x4A3A2A
BEARD = 0x8A8A6A
MOSS = 0x6B7A44
STONE = 0x8A857C
EYE = 0x5A4A18
GLINT = 0x6E6A2A

M = {}

SCALE = 0.92
LEAN = 7
HIPS = V(0, 0, 0.9)


def make_materials():
    M.update(
        team=team_material(),
        bark=material('bark', BARK, roughness=0.95),
        furrows=material('furrows', FURROW, roughness=0.95),
        face=material('face', FACE, roughness=0.85),
        root=material('root', ROOT, roughness=0.95),
        beard=material('beard', BEARD, roughness=0.95),
        moss=material('moss', MOSS, roughness=0.95),
        stone=material('stone', STONE, roughness=0.9),
        eyes=material('eyes', EYE, roughness=0.5, emission=GLINT, emission_strength=1.2),
        trim=trim_material(),
    )


def barked():
    return [M['bark'], M['furrows'], M['root']]


def bark(ridges, groove, seed):
    jitter = random.Random(seed)
    pattern = []
    for r in range(ridges):
        width = jitter.uniform(0.38, 0.6)
        deep = groove * jitter.uniform(0.7, 1.3)
        pattern += [(r / ridges, 1.0), ((r + width) / ridges, 1.0), ((r + (1 + width) / 2) / ridges, 1 - deep)]
    return pattern


def bark_mats(count, n, worn=3):
    mats = []
    for k in range(count):
        i = k % n
        if i % 3:
            mats.append(1)
        else:
            mats.append(2 if (i // 3 * 5 + k // n * 3 + worn) % 7 == 0 else 0)
    return mats


def gnarled(amount, seed, rings=None):
    return lambda j, i: 1 + (amount if i != rings else 0.0) * math.sin(seed + 2.3 * (j // 3) + 1.9 * i)


def round_ring(n):
    return [(k / n, 1.0) for k in range(n)]


def path_rings(points, radii, pattern, phase=0.0, squash=1.0, swell=None):
    pts = [Vector(p) for p in points]
    dirs = []
    for i in range(len(pts)):
        d = Vector((0.0, 0.0, 0.0))
        if i > 0:
            d += (pts[i] - pts[i - 1]).normalized()
        if i + 1 < len(pts):
            d += (pts[i + 1] - pts[i]).normalized()
        dirs.append(d.normalized())
    u, _ = frame(dirs[0])
    rings = []
    for i, r in enumerate(radii):
        if i > 0:
            u = dirs[i - 1].rotation_difference(dirs[i]) @ u
            u = (u - u.dot(dirs[i]) * dirs[i]).normalized()
        v = dirs[i].cross(u)
        ring = []
        for j, (f, k) in enumerate(pattern):
            a = math.radians(phase) + math.tau * f
            g = k * r * (swell(j, i) if swell else 1.0)
            ring.append(pts[i] + g * math.cos(a) * u + g * squash * math.sin(a) * v)
        rings.append(ring)
    return rings


def nearest_on_path(points):
    pts = [Vector(p) for p in points]

    def nearest(p):
        best, dist = pts[0], math.inf
        for a, b in pairwise(pts):
            ab = b - a
            t = max(0.0, min(1.0, (p - a).dot(ab) / ab.length_squared))
            q = a + t * ab
            if (p - q).length < dist:
                best, dist = q, (p - q).length
        return best

    return nearest


def limb(name, points, radii, mats, n=6, phase=0.0, squash=1.0, stripes=False, ridged=None, swell=None):
    pattern = bark(*ridged) if ridged else round_ring(n)
    n = len(pattern)
    rings = path_rings(points, radii, pattern, phase, squash, swell)
    verts, faces, _ = loft(rings)
    if ridged:
        face_mats = bark_mats(len(faces), n)
    elif stripes:
        face_mats = [k % 2 for k in range(len(faces))]
    else:
        face_mats = None
    axis = nearest_on_path(points)
    if len(points) > len(radii):
        tip, last = len(verts), (len(rings) - 1) * n
        verts.append(Vector(points[-1]))
        point = []
        for i in range(0, n - 1, 2):
            a, b, c = last + i, last + i + 1, last + (i + 2) % n
            corners = [verts[k] for k in (tip, a, b, c)]
            middle = sum(corners, Vector()) / 4
            point.append((tip, a, b, c) if newell(corners).dot(middle - axis(middle)) >= 0 else (tip, c, b, a))
        if n % 2:
            point.append((last + n - 1, last, tip))
        faces += point
        if face_mats is not None:
            face_mats += [face_mats[-1]] * len(point)
    return part(name, verts, faces, mats, face_mats, inside=axis)


GOLDEN = (1 + 5**0.5) / 2
ICO_VERTS = [
    (-1, GOLDEN, 0), (1, GOLDEN, 0), (-1, -GOLDEN, 0), (1, -GOLDEN, 0),
    (0, -1, GOLDEN), (0, 1, GOLDEN), (0, -1, -GOLDEN), (0, 1, -GOLDEN),
    (GOLDEN, 0, -1), (GOLDEN, 0, 1), (-GOLDEN, 0, -1), (-GOLDEN, 0, 1),
]
ICO_FACES = [
    (0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2),
    (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5),
    (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1),
]


def sphere(subdivisions):
    verts = [Vector(p).normalized() for p in ICO_VERTS]
    faces = list(ICO_FACES)
    for _ in range(subdivisions):
        middle = {}
        split = []
        for a, b, c in faces:
            ab, bc, ca = (midpoint(verts, middle, p, q) for p, q in ((a, b), (b, c), (c, a)))
            split += [(a, ab, ca), (b, bc, ab), (c, ca, bc), (ab, bc, ca)]
        faces = split
    return verts, faces


def midpoint(verts, middle, a, b):
    key = (min(a, b), max(a, b))
    if key not in middle:
        middle[key] = len(verts)
        verts.append(((verts[a] + verts[b]) / 2).normalized())
    return middle[key]


def paired(faces):
    edges = {}
    for i, f in enumerate(faces):
        for k in range(3):
            edges.setdefault(frozenset((f[k], f[(k + 1) % 3])), []).append(i)
    neighbours = [[j for k in range(3) for j in edges[frozenset((f[k], f[(k + 1) % 3]))] if j != i]
                  for i, f in enumerate(faces)]
    match = {}

    def solve():
        free = next((i for i in range(len(faces)) if i not in match), None)
        if free is None:
            return True
        for j in neighbours[free]:
            if j not in match:
                match[free], match[j] = j, free
                if solve():
                    return True
                del match[free], match[j]
        return False

    if not solve():
        raise RuntimeError('no way to pair these triangles')
    quads = []
    for i, f in enumerate(faces):
        j = match[i]
        if j < i:
            continue
        k = next(k for k in range(3) if {f[k], f[(k + 1) % 3]} <= set(faces[j]))
        x, y, own = f[k], f[(k + 1) % 3], f[(k + 2) % 3]
        quads.append((x, next(v for v in faces[j] if v not in (x, y)), y, own))
    return quads


def lump(name, centre, radii, mat, seed, rough=0.1, subdivisions=0, turn=(0, 0, 0), quads=True):
    rotation = (
        Matrix.Rotation(math.radians(turn[2]), 3, 'Z')
        @ Matrix.Rotation(math.radians(turn[1]), 3, 'Y')
        @ Matrix.Rotation(math.radians(turn[0]), 3, 'X')
    )
    centre = Vector(centre)
    unit, faces = sphere(subdivisions)
    jitter = random.Random(seed)
    verts = []
    for p in unit:
        k = 1 + jitter.uniform(-rough, rough)
        verts.append(centre + rotation @ V(k * p.x * radii[0], k * p.y * radii[1], k * p.z * radii[2]))
    if quads:
        return part(name, verts, paired(faces), mat)
    return part(name, verts, faces, mat, inside=centre)


BLADES, BLADES_PER, BLADE_LENGTH, BLADE_WIDTH, BLADE_FOLD = 4, 12, 0.75, 0.6, 0.3
BLADE_BASE, BLADE_DROOP, BLADE_REACH = 0.8, math.radians(50), 1.12
CLUMP_CORE = 0.9


def leaf_clump(name, centre, size, seed, turn=0):
    core = [CLUMP_CORE * r for r in size]
    made = lump(name, centre, core, M['team'], seed, rough=0.16, turn=(0, 0, turn))
    blades(f'blades-{name}', Vector(centre), core, seed)
    return made


def spread(centre, size, p):
    d = p - centre
    return V(d.x / size[0], d.y / size[1], d.z / size[2]).length


def blades(name, centre, size, seed):
    jitter = random.Random(seed + 500)
    count = BLADES + round(BLADES_PER * (size[0] + size[1]))
    verts, faces = [], []
    for k in range(count):
        a = math.tau * (k + jitter.uniform(-0.3, 0.3)) / count
        rise = math.radians(jitter.uniform(-25, 50))
        out = V(math.cos(a) * math.cos(rise), math.sin(a) * math.cos(rise), math.sin(rise))
        base = centre + BLADE_BASE * V(out.x * size[0], out.y * size[1], out.z * size[2])
        side = out.cross(V(0, 0, 1)).normalized()
        up = side.cross(out)
        way = (math.cos(BLADE_DROOP) * out - math.sin(BLADE_DROOP) * up).normalized()
        length = BLADE_LENGTH * sum(size) / 3 * jitter.uniform(0.8, 1.1)
        far = spread(centre, size, base + length * way)
        if far > BLADE_REACH:
            near = spread(centre, size, base)
            length *= (BLADE_REACH - near) / (far - near)
        normal = side.cross(way)
        middle = base + 0.45 * length * way
        width = BLADE_WIDTH * length
        first = len(verts)
        verts += [base, middle + width * side - BLADE_FOLD * width * normal, base + length * way,
                  middle - width * side - BLADE_FOLD * width * normal]
        faces += [(first, first + 1, first + 2), (first, first + 2, first + 3)]
    part(name, verts, faces, M['team'], inside=centre)


def surface(*names):
    verts, polys = [], []
    for name in names:
        data = bpy.data.objects[name].data
        polys += [tuple(len(verts) + i for i in p.vertices) for p in data.polygons]
        verts += [v.co.copy() for v in data.vertices]
    return BVHTree.FromPolygons(verts, polys)


def cast(tree, origin, direction):
    hit, normal, _, _ = tree.ray_cast(origin, direction)
    if hit is None:
        raise RuntimeError(f'nothing under {tuple(round(c, 3) for c in origin)}')
    return hit, (normal if normal.dot(direction) < 0 else -normal).normalized()


def facing(degrees):
    a = math.radians(degrees)
    return V(math.sin(a), -math.cos(a), 0)


def around(tree, cy, z, degrees, lift=0.0):
    out = facing(degrees)
    hit, normal = cast(tree, V(0, cy, z) + out, -out)
    return hit + lift * normal


LEGS = [
    ('right', V(-0.19, 0.04, 0.98), V(-0.28, 0.01, 0.56), V(-0.33, 0.11, 0.07), -16),
    ('left', V(0.19, -0.0, 0.98), V(0.29, -0.11, 0.56), V(0.33, -0.1, 0.07), 14),
]
LEG_RADII = [0.215, 0.2, 0.175, 0.178, 0.19, 0.2]
LEG_BARK = (6, 0.24, 41)
LEG_SWELL = 0.045
KNEE_OVERLAP, KNEE_INSIDE = 0.06, 0.88
FLARE = 0.16
KNEE_KNOT = (0.13, (0.07, 0.055, 0.075))
THIGH_KNOT = {'right': (0.45, -105, 0.06, 6)}
SHIN_BURL = {'left': (0.42, 100, 0.16, (0.06, 0.05, 0.08), 95)}

FOOT = [(0.0, -0.03, 0.26, 0.28), (0.07, -0.02, 0.235, 0.25), (0.15, -0.01, 0.19, 0.19), (0.24, 0.0, 0.12, 0.12)]
FOOT_LOBES = 0.09
TOES = [(-64, 0.17, 0.05, 1), (-30, 0.24, 0.06, -1), (0, 0.27, 0.065, 1), (30, 0.23, 0.06, -1), (64, 0.16, 0.05, 1)]
HEEL = (168, 0.15, 0.048)
TOE_BEND = 0.018


def leg_path(hip, knee, ankle):
    return [hip, hip.lerp(knee, 0.5), knee, knee.lerp(ankle, 0.3), knee.lerp(ankle, 0.62),
            V(ankle.x, ankle.y, FLARE)]


def leg_rings(side, hip, knee, ankle):
    path = leg_path(hip, knee, ankle)
    swell = gnarled(LEG_SWELL, 1.3 if side == 'right' else 2.1, len(path) - 1)
    return path, path_rings(path, LEG_RADII, bark(*LEG_BARK), phase=10, swell=swell)


def toe(name, at, out, reach, thick, bend):
    across = out.cross(V(0, 0, 1))
    root = at + 0.12 * out + V(0, 0, 0.09)
    points = [root, root + 0.38 * reach * out + V(0, 0, 0.022) + bend * TOE_BEND * across,
              root + 0.68 * reach * out - V(0, 0, 0.012) - bend * TOE_BEND * across,
              root + 0.88 * reach * out - V(0, 0, 0.05), root + reach * out - V(0, 0, 0.09)]
    limb(name, points, [thick, 0.98 * thick, 0.8 * thick, 0.56 * thick], M['root'], n=4, phase=45)


def foot(side, ankle, yaw):
    turn = Matrix.Rotation(math.radians(yaw), 3, 'Z')
    at = V(ankle.x, ankle.y, 0)
    joint(f'toe_{side[0]}', at + turn @ V(0, -0.3, 0.03))
    rings = []
    for z, cy, rx, ry in FOOT:
        lobe = FOOT_LOBES * (1 - z / FOOT[-1][0])
        ring = []
        for i in range(10):
            a = math.tau * i / 10
            k = 1 + lobe * math.cos(5 * a)
            ring.append(at + turn @ V(k * rx * math.cos(a), cy + k * ry * math.sin(a), z))
        rings.append(ring)
    verts, faces, _ = loft(rings)
    part(f'foot-{side}', verts, faces, M['root'], inside=at + V(0, 0, 0.1))
    for k, (angle, reach, thick, bend) in enumerate(TOES):
        a = math.radians(angle)
        toe(f'toe-{side}-{k}', at, turn @ V(math.sin(a), -math.cos(a), 0), reach, thick, bend)
    angle, reach, thick = HEEL
    a = math.radians(angle if side == 'left' else -angle)
    toe(f'heel-{side}', at, turn @ V(math.sin(a), -math.cos(a), 0), reach, thick, 1)


def leg_knot(side, hip, knee, ankle):
    s = side[0]
    if side in THIGH_KNOT:
        t, angle, radius, sides = THIGH_KNOT[side]
        with bone(f'thigh_{s}'):
            knot(f'knot-{side}', surface(f'thigh-{side}'), hip.lerp(knee, t), facing(angle), radius, sides)
    if side in SHIN_BURL:
        t, angle, reach, size, seed = SHIN_BURL[side]
        with bone(f'shin_{s}'):
            lump(f'burl-{side}', knee.lerp(ankle, t) + reach * facing(angle), size, M['bark'], seed, rough=0.2)


def legs():
    n = 3 * LEG_BARK[0]
    for side, hip, knee, ankle, yaw in LEGS:
        s = side[0]
        path, (top, mid, bend, upper, low, flare) = leg_rings(side, hip, knee, ankle)
        below, above_by = KNEE_OVERLAP / (path[3] - knee).length, KNEE_OVERLAP / (path[1] - knee).length
        past = [k.lerp(q, below) for k, q in zip(bend, upper)]
        above = knee.lerp(path[1], above_by)
        inside = [above + KNEE_INSIDE * (k.lerp(q, above_by) - above) for k, q in zip(bend, mid)]
        for name, bone_name, rings in ((f'thigh-{side}', f'thigh_{s}', [top, mid, past]),
                                       (f'shin-{side}', f'shin_{s}', [inside, upper, low, flare])):
            verts, faces, _ = loft(rings)
            with bone(bone_name):
                part(name, verts, faces, barked(), bark_mats(len(faces), n, 1 if s == 'r' else 4),
                     inside=nearest_on_path(path))
        ahead = (Matrix.Rotation(math.radians(yaw), 3, 'Z') @ V(0, -1, 0))
        reach, size = KNEE_KNOT
        with bone(f'shin_{s}'):
            lump(f'knee-{side}', knee + reach * ahead - V(0, 0, 0.05), size, M['bark'], 91 if s == 'r' else 92,
                 rough=0.2, turn=(0, 0, yaw))
        leg_knot(side, hip, knee, ankle)
        with bone(f'foot_{s}'):
            foot(side, ankle, yaw)
        joint(f'hip_{s}', hip)
        joint(f'knee_{s}', knee)
        joint(f'ankle_{s}', ankle)


TRUNK = [
    (0.80, 0.31, 0.25, 0.0),
    (0.92, 0.405, 0.32, 0.0),
    (1.04, 0.455, 0.355, 0.0),
    (1.16, 0.472, 0.368, 0.0),
    (1.32, 0.478, 0.37, 0.003),
    (1.40, 0.48, 0.37, 0.005),
    (1.47, 0.477, 0.357, 0.01),
    (1.53, 0.47, 0.34, 0.015),
    (1.63, 0.38, 0.28, 0.02),
    (1.70, 0.24, 0.21, 0.02),
]
RIDGES, GROOVE, TRUNK_SEED = 8, 0.22, 7
GNARL = 0.035
TWIST = 55
WAIST_TOP = 1.26
WAIST_INSIDE = (1.12, 0.42, 0.325, 0.0)
PELVIS, WAIST = V(0, 0.0, 0.95), V(0, 0.13, 1.19)
BOULDER_INSIDE = V(0, 0.03, 1.36)

KNOTS = [(162, 1.36, 0.1, 7), (-65, 1.43, 0.07, 6)]
KNOT_RINGS = [(1.0, -0.03), (0.82, 0.03), (0.5, 0.034), (0.34, -0.012)]
BURLS = [
    (V(0.33, -0.27, 1.08), (0.12, 0.08, 0.13), 81),
    (V(-0.26, 0.29, 1.07), (0.11, 0.08, 0.1), 84),
]


def level_at(z):
    for (z0, *low), (z1, *high) in pairwise(TRUNK):
        if z0 <= z <= z1:
            t = (z - z0) / (z1 - z0)
            return (z, *(a + (b - a) * t for a, b in zip(low, high)))
    raise ValueError(z)


def trunk_ring(z, rx, ry, cy, pattern=None):
    turn = math.radians(TWIST * (z - TRUNK[0][0]))
    ring = []
    for j, (f, k) in enumerate(pattern or bark(RIDGES, GROOVE, TRUNK_SEED)):
        ridge = j // 3
        g = k * (1 + GNARL * math.sin(1.7 * ridge + 9.0 * z) * math.cos(2.9 * ridge - 4.0 * z))
        a = turn + math.tau * f
        ring.append(V(g * rx * math.cos(a), cy + g * ry * math.sin(a), z))
    return ring


def trunk_axis(c):
    return V(0, 0, min(max(c.z, 0.9), 1.6))


def trunk():
    n = 3 * RIDGES
    rings = [trunk_ring(*level) for level in TRUNK if level[0] < WAIST_TOP] + [trunk_ring(*level_at(WAIST_TOP))]
    verts, faces, _ = loft(rings)
    face_mats = bark_mats(len(faces), n) + [1]
    faces.append(tuple(reversed(range(n))))
    with bone('hips'):
        part('trunk-lower', verts, faces, barked(), face_mats, inside=trunk_axis)
    rings = [trunk_ring(*WAIST_INSIDE)] + [trunk_ring(*level) for level in TRUNK if level[0] > WAIST_TOP]
    verts, faces, _ = loft(rings)
    with bone('spine'):
        part('trunk-upper', verts, faces, barked(), bark_mats(len(faces), n, 5), inside=trunk_axis)
    tree = surface('trunk-lower', 'trunk-upper')
    for k, (angle, z, radius, sides) in enumerate(KNOTS):
        with bone('hips' if z < WAIST_TOP else 'spine'):
            knot(f'knot-{k}', tree, V(0, 0, z), facing(angle), radius, sides)
    for k, (centre, size, seed) in enumerate(BURLS):
        with bone('hips' if centre.z < WAIST_TOP else 'spine'):
            lump(f'burl-{k}', centre, size, M['bark'], seed, rough=0.18, turn=(0, 0, 40 * k))
    joint('pelvis', PELVIS)
    joint('waist', WAIST)
    joint('boulder_inside', BOULDER_INSIDE)


def knot(name, tree, axis, out, radius, sides):
    hit, normal = cast(tree, axis + out, -out)
    normal = (normal + out).normalized()
    u, v = frame(normal)
    rings = []
    for k, lift in KNOT_RINGS:
        rings.append([hit + lift * normal + k * radius * (math.cos(a) * u + math.sin(a) * v)
                      for a in (math.tau * (i + 0.5) / sides for i in range(sides))])
    verts, faces, bands = loft(rings)
    face_mats = [0 if b < 2 else 1 for b in bands] + [1]
    faces.append(tuple(range(len(verts) - sides, len(verts))))
    part(name, verts, faces, [M['bark'], M['furrows']], face_mats, inside=hit - 0.2 * normal)


MOSS_CLUMPS = [
    (V(0.36, 0.06, 1.63), (0.2, 0.2, 0.09), 11),
    (V(0.52, 0.06, 1.52), (0.09, 0.13, 0.11), 12),
    (V(-0.35, 0.04, 1.62), (0.19, 0.2, 0.09), 21),
    (V(-0.5, 0.05, 1.53), (0.08, 0.12, 0.1), 22),
]
SHOULDER_TWIGS = [
    ([V(0.3, 0.18, 1.6), V(0.4, 0.26, 1.82), V(0.46, 0.3, 1.98)], [0.045, 0.03],
     (V(0.47, 0.3, 2.02), (0.13, 0.11, 0.1), 31)),
    ([V(-0.3, 0.17, 1.6), V(-0.38, 0.27, 1.78), V(-0.42, 0.32, 1.92)], [0.04, 0.028],
     (V(-0.43, 0.32, 1.95), (0.11, 0.1, 0.09), 32)),
]
DRAPE_TOP, DRAPE_MIDDLE = 1.64, 1.53
DRAPE = [(-62, 1.47), (-48, 1.4), (-34, 1.44), (-20, 1.37), (-7, 1.43), (7, 1.36), (20, 1.42), (34, 1.38),
         (48, 1.45), (62, 1.41)]
DRAPE_LIFT = (0.008, 0.016, 0.022)
DRAPE_STREAK = 3


def moss():
    with bone('spine'):
        for k, (centre, size, seed) in enumerate(MOSS_CLUMPS):
            lump(f'moss-{k}', centre, size, M['moss'], seed, rough=0.18, turn=(0, 0, 25 if centre.x > 0 else -25))
        for k, (points, radii, (centre, size, seed)) in enumerate(SHOULDER_TWIGS):
            limb(f'shoulder-twig-{k}', points, radii, [M['bark'], M['furrows']], n=5, stripes=True)
            leaf_clump(f'shoulder-leaves-{k}', centre, size, seed, 35 * k)
        drape()


def drape():
    tree = surface('trunk-upper')
    heights = [[DRAPE_TOP] * len(DRAPE), [DRAPE_MIDDLE] * len(DRAPE), [hem for _, hem in DRAPE]]
    rows = [[around(tree, 0.0, z, 180 + a, lift) for (a, _), z in zip(DRAPE, zs)]
            for zs, lift in zip(heights, DRAPE_LIFT)]
    verts, faces, bands = loft(rows, closed=False)
    strands = [band * (i % (len(DRAPE) - 1) % DRAPE_STREAK == 1) for i, band in enumerate(bands)]
    part('drape', verts, faces, [M['moss'], M['beard']], strands, inside=lambda c: V(0, 0, c.z))


HEAD = [
    (1.54, 0.26, 0.23, 0.01, (0.0, 0.0, 0.0, 0.0, 0.0)),
    (1.64, 0.255, 0.22, 0.0, (0.03, 0.025, 0.01, 0.0, 0.0)),
    (1.73, 0.25, 0.21, 0.0, (0.05, 0.04, 0.02, 0.0, 0.0)),
    (1.81, 0.245, 0.2, 0.0, (0.045, 0.035, 0.045, 0.015, 0.0)),
    (1.87, 0.24, 0.195, 0.003, (0.03, 0.005, 0.05, 0.02, 0.0)),
    (1.925, 0.235, 0.19, 0.005, (0.005, -0.02, 0.015, 0.005, 0.0)),
    (1.975, 0.24, 0.2, 0.01, (0.05, 0.07, 0.06, 0.03, 0.0)),
    (2.02, 0.23, 0.195, 0.012, (0.03, 0.045, 0.035, 0.012, 0.0)),
    (2.09, 0.21, 0.185, 0.015, (0.012, 0.018, 0.012, 0.0, 0.0)),
    (2.15, 0.175, 0.165, 0.02, (0.0, 0.0, 0.0, 0.0, 0.0)),
]
COLUMNS = 16
BACK_FURROWS = {5, 7, 9, 11}
FURROW_DEPTH = 0.026
HEAD_MATS = ['0000', '1100', '1110', '1111', '1210', '1220', '1110']
FOREHEAD = 7
EYE_AT = (0.092, 1.928)
EYE_RIM = [(-0.046, 0.0), (-0.022, 0.016), (0.02, 0.019), (0.05, 0.004), (0.024, -0.013), (-0.02, -0.014)]
PUPIL = [(-0.009, 0.004), (0.0, 0.014), (0.009, 0.004), (0.0, -0.008)]
EYE_LIFT, PUPIL_LIFT = 0.004, 0.006
LID = (0.016, 0.007)
NECK, CROWN_TOP = V(0, 0.01, 1.66), V(0, 0.02, 2.17)


def head_point(level, i):
    z, rx, ry, cy, front = HEAD[level]
    a = math.radians(-90 + 360 * i / COLUMNS)
    d = min(i, COLUMNS - i)
    out = front[d] if d < len(front) else 0.0
    if i in BACK_FURROWS or (level >= FOREHEAD and i % 2):
        out -= FURROW_DEPTH
    return V((rx + out) * math.cos(a), cy + (ry + out) * math.sin(a), z)


def head_mat(band, i):
    d = min(i, COLUMNS - 1 - i)
    if band >= FOREHEAD:
        return 2 if i % 2 else 0
    if d < 4:
        return int(HEAD_MATS[band][d])
    return 2 if i in BACK_FURROWS else 0


def head():
    with bone('head'):
        skull()
        tree = surface('head')
        eyes(tree)
        nose()
        brows(tree)
    joint('neck', NECK)
    joint('crown', CROWN_TOP)


def skull():
    rings = [[head_point(level, i) for i in range(COLUMNS)] for level in range(len(HEAD))]
    verts, faces, bands = loft(rings)
    face_mats = [[0, 1, 2][head_mat(b, k % COLUMNS)] for k, b in enumerate(bands)]
    last = (len(HEAD) - 1) * COLUMNS
    faces.append(tuple(range(last, last + COLUMNS)))
    face_mats.append(2)
    part('head', verts, faces, [M['bark'], M['face'], M['furrows']], face_mats,
         inside=lambda c: V(0, 0.01, min(max(c.z, 1.6), 2.09)))


def front_of(tree, x, z, lift):
    hit, normal = cast(tree, V(x, -1, z), V(0, 1, 0))
    return hit + lift * normal


def eyes(tree):
    cx, cz = EYE_AT
    for s in (-1, 1):
        rim = [front_of(tree, s * (cx + dx), cz + dz, EYE_LIFT) for dx, dz in EYE_RIM]
        part(f'eye-{s}', rim, [tuple(range(len(rim)))], M['eyes'], outward=V(0, -1, 0))
        pupil = [front_of(tree, s * (cx + dx), cz + dz, PUPIL_LIFT) for dx, dz in PUPIL]
        part(f'pupil-{s}', pupil, [(0, 1, 2, 3)], M['furrows'], outward=V(0, -1, 0))
        reach, drop = LID
        upper = [rim[0], rim[1], rim[2], rim[3]]
        over = [p + V(0, -reach, drop) for p in upper]
        verts, faces, _ = loft([upper, over], closed=False)
        part(f'lid-{s}', verts, faces, M['face'], outward=V(0, -1, 0.4))


NOSE = [
    (V(0, -0.14, 1.965), (0.045, 0.04)),
    (V(0, -0.215, 1.915), (0.048, 0.042)),
    (V(0, -0.27, 1.855), (0.055, 0.048)),
    (V(0, -0.318, 1.795), (0.082, 0.064)),
    (V(0, -0.338, 1.748), (0.078, 0.054)),
]
NOSE_TIP = V(0, -0.322, 1.712)
NOSE_SIDES = 8


def nose():
    points = [p for p, _ in NOSE]
    rings = []
    for k, (p, (rx, rd)) in enumerate(NOSE):
        ahead = (points[min(k + 1, len(points) - 1)] - points[max(k - 1, 0)]).normalized()
        across = V(1, 0, 0)
        deep = ahead.cross(across)
        rings.append([p + rx * math.cos(a) * across + rd * math.sin(a) * deep
                      for a in (math.tau * (i + 0.5) / NOSE_SIDES for i in range(NOSE_SIDES))])
    verts, faces, _ = loft(rings)
    tip = len(verts)
    verts.append(NOSE_TIP)
    last = (len(rings) - 1) * NOSE_SIDES
    faces += [(last + i, last + (i + 1) % NOSE_SIDES, tip) for i in range(NOSE_SIDES)]
    part('nose', verts, faces, M['face'], inside=nearest_on_path(points + [NOSE_TIP]))
    for s in (-1, 1):
        at = V(s * 0.03, -0.318, 1.728)
        hole = [at + V(s * dx, dy, 0) for dx, dy in ((-0.014, -0.01), (0.012, -0.012), (0.014, 0.008), (-0.01, 0.01))]
        part(f'nostril-{s}', hole, [(0, 1, 2, 3)], M['furrows'], outward=V(0, -0.3, -1))


BROW = [(9, 1.976, 0.0), (19, 1.99, 0.014), (30, 1.997, 0.004), (41, 1.993, 0.018), (52, 1.983, 0.006),
        (62, 1.966, 0.016), (72, 1.946, 0.006)]
BROW_ROWS = [(-0.006, 0.0), (0.03, 0.022), (0.056, -0.002), (0.052, -0.042)]
BROW_FLICKS = [(70, 1.95, 0.034, 0.075, V(0.7, -0.1, 0.6)), (60, 1.968, 0.03, 0.065, V(0.5, -0.15, 0.85)),
               (46, 1.985, 0.026, 0.05, V(0.25, -0.2, 1.0))]


def brows(tree):
    for s in (-1, 1):
        rows = [[] for _ in BROW_ROWS]
        for angle, z, ragged in BROW:
            hit, normal = cast(tree, V(0, 0.01, z) + facing(s * angle), -facing(s * angle))
            for row, (out, rise) in zip(rows, BROW_ROWS):
                row.append(hit + out * normal + V(0, 0, rise - (ragged if row is rows[-1] else 0.0)))
        verts, faces, _ = loft(rows, closed=False)
        part(f'brow-{s}', verts, faces, M['beard'], inside=V(0, 0.01, 1.96))
        for k, (angle, z, width, length, way) in enumerate(BROW_FLICKS):
            hit, normal = cast(tree, V(0, 0.01, z) + facing(s * angle), -facing(s * angle))
            root = hit + 0.03 * normal
            tip = root + length * V(s * way.x, way.y, way.z).normalized()
            strand(f'brow-flick-{s}-{k}', root, tip, width, normal, M['beard'], bulge=0.012)


BEARD_ROOT, BEARD_TIP = V(0, -0.22, 1.72), V(0, -0.45, 0.82)
BEARD_TOP = [(84, 1.875), (70, 1.83), (56, 1.795), (42, 1.765), (28, 1.745), (14, 1.735), (0, 1.73)]
BEARD_ROWS = [
    (1.6, 0.275, -0.375, -0.16, 0.012),
    (1.46, 0.27, -0.43, -0.24, 0.018),
    (1.32, 0.255, -0.462, -0.3, 0.024),
    (1.18, 0.225, -0.478, -0.34, 0.028),
    (1.04, 0.19, -0.482, -0.37, 0.032),
]
BEARD_HEM = (0.15, -0.47, -0.39, 0.03, [0.98, 0.9, 0.94, 0.83, 0.89, 0.79, 0.76])
BEARD_MOSS = [7, 7, 7, 4, 3, 0]
BEARD_LOCKS = [
    (0.04, 1.6, 0.06, 1.18, 0.034, 0),
    (0.13, 1.56, 0.16, 1.22, 0.036, 0),
    (0.21, 1.5, 0.19, 1.2, 0.03, 0),
    (0.09, 1.3, 0.08, 0.98, 0.032, 1),
    (0.16, 1.24, 0.13, 1.05, 0.028, 1),
]
LOCK_LIFT = 0.012
BEARD_TWIGS = [
    (-0.16, 1.25, [V(-0.11, -0.05, -0.07), V(-0.17, -0.06, -0.15)], [0.022, 0.015]),
    (0.13, 1.05, [V(0.09, -0.04, -0.1), V(0.13, -0.04, -0.17)], [0.02, 0.014]),
    (0.06, 1.42, [V(0.1, -0.06, -0.04)], [0.018]),
    (-0.08, 0.98, [V(-0.06, -0.05, -0.08), V(-0.09, -0.05, -0.14)], [0.018, 0.012]),
]
MOUSTACHE = [(0.012, 1.728, 0.03), (0.07, 1.708, 0.036), (0.125, 1.66, 0.032), (0.158, 1.595, 0.025),
             (0.172, 1.52, 0.0)]
MOUSTACHE_LIFT = 0.024
WHISKERS = [(80, 1.9, V(0.25, -0.12, 1.6), 0.045), (66, 1.86, V(0.21, -0.27, 1.55), 0.04)]


def beard():
    with bone('beard', follows=lambda p: 'head' if p.z > 1.7 else None):
        beard_locks()
    joint('beard_root', BEARD_ROOT)
    joint('beard_tip', BEARD_TIP)
    with bone('head'):
        moustache()


def beard_row(z, w, yc, ye, fold, hem=None):
    row = []
    for j in range(7):
        u = (6 - j) / 6
        y = yc + (ye - yc) * u * u - (fold if j % 2 else 0.0)
        row.append(V(-w * u, y, hem[j] if hem else z))
    return row


def beard_locks():
    tree = surface('head')
    top = [around(tree, 0.01, z, -angle, -0.01) for angle, z in BEARD_TOP]
    w, yc, ye, fold, hem = BEARD_HEM
    rows = [top] + [beard_row(*row) for row in BEARD_ROWS] + [beard_row(0.0, w, yc, ye, fold, hem)]
    rings = [row + [V(-p.x, p.y, p.z) for p in reversed(row[:-1])] for row in rows]
    verts, faces, bands = loft(rings, closed=False)
    width = len(rings[0]) - 1
    face_mats = []
    for k, b in enumerate(bands):
        d = min(k % width, width - 1 - k % width)
        face_mats.append(1 if d >= BEARD_MOSS[b] else 0)
    part('beard', verts, faces, [M['beard'], M['moss']], face_mats, inside=lambda c: V(0, -0.1, c.z))
    tree = surface('beard')
    for k, (x0, z0, x1, z1, width, mat) in enumerate(BEARD_LOCKS):
        for s in (-1, 1):
            root = front_of(tree, s * x0, z0, LOCK_LIFT)
            tip = front_of(tree, s * x1, z1, LOCK_LIFT)
            strand(f'beard-lock-{s}-{k}', root, tip, width, V(0, -1, 0), [M['beard'], M['moss']][mat],
                   bulge=0.012)
    for k, (x, z, bends, radii) in enumerate(BEARD_TWIGS):
        root = front_of(tree, x, z, -0.01)
        limb(f'beard-twig-{k}', [root] + [root + b for b in bends], radii, M['furrows'], n=4)
    for k, (angle, z, tip, width) in enumerate(WHISKERS):
        for s in (-1, 1):
            root = around(surface('head'), 0.01, z, s * angle, -0.004)
            strand(f'whisker-{s}-{k}', root, V(s * tip.x, tip.y, tip.z), width, V(s, -0.6, 0), M['beard'],
                   bulge=0.015)


def moustache():
    tree = surface('beard')
    for s in (-1, 1):
        points = [front_of(tree, s * x, z, MOUSTACHE_LIFT) for x, z, _ in MOUSTACHE]
        radii = [r for _, _, r in MOUSTACHE[:-1]]
        limb(f'moustache-{s}', points, radii, M['beard'], n=4, phase=45, squash=0.7)


CROWN_BRANCHES = [
    ([V(0.0, 0.06, 2.1), V(0.0, 0.12, 2.3), V(-0.02, 0.2, 2.46), V(-0.03, 0.26, 2.56)], [0.075, 0.055, 0.035]),
    ([V(0.08, 0.03, 2.1), V(0.2, 0.07, 2.25), V(0.3, 0.13, 2.36), V(0.37, 0.18, 2.42)], [0.06, 0.042, 0.028]),
    ([V(-0.08, 0.04, 2.1), V(-0.2, 0.09, 2.24), V(-0.29, 0.16, 2.34), V(-0.35, 0.21, 2.39)], [0.06, 0.042, 0.028]),
    ([V(0.0, 0.12, 2.3), V(0.12, 0.12, 2.42), V(0.18, 0.12, 2.49)], [0.028, 0.018]),
    ([V(-0.2, 0.09, 2.24), V(-0.17, 0.07, 2.37), V(-0.16, 0.07, 2.46)], [0.025, 0.016]),
    ([V(0.06, 0.05, 2.14), V(0.11, 0.0, 2.25), V(0.13, -0.03, 2.31)], [0.022, 0.014]),
    ([V(-0.06, 0.06, 2.14), V(-0.1, 0.01, 2.24), V(-0.12, -0.02, 2.3)], [0.02, 0.013]),
    ([V(0.0, 0.12, 2.3), V(0.1, 0.2, 2.38), V(0.19, 0.29, 2.44)], [0.026, 0.017]),
    ([V(-0.01, 0.16, 2.38), V(-0.11, 0.25, 2.41), V(-0.19, 0.32, 2.42)], [0.024, 0.016]),
    ([V(0.0, 0.08, 2.18), V(0.03, 0.18, 2.29), V(0.05, 0.24, 2.35)], [0.026, 0.017]),
    ([V(0.14, 0.05, 2.18), V(0.23, 0.04, 2.25), V(0.27, 0.03, 2.28)], [0.02, 0.013]),
    ([V(-0.14, 0.06, 2.17), V(-0.23, 0.06, 2.24), V(-0.27, 0.05, 2.27)], [0.02, 0.013]),
]
CROWN_SIDES = [6, 5, 5, 4, 4, 4, 4, 4, 4, 4, 4, 4]
CROWN_LEAVES = [
    (V(-0.03, 0.26, 2.57), (0.23, 0.18, 0.14), 1),
    (V(0.37, 0.18, 2.42), (0.17, 0.15, 0.12), 2),
    (V(-0.35, 0.21, 2.39), (0.17, 0.15, 0.12), 3),
    (V(0.18, 0.12, 2.51), (0.14, 0.12, 0.1), 4),
    (V(-0.16, 0.07, 2.47), (0.12, 0.1, 0.09), 5),
    (V(0.2, 0.3, 2.45), (0.15, 0.13, 0.11), 6),
    (V(-0.2, 0.33, 2.42), (0.15, 0.13, 0.11), 7),
    (V(0.13, -0.03, 2.33), (0.09, 0.08, 0.07), 8),
    (V(-0.12, -0.02, 2.32), (0.085, 0.075, 0.065), 9),
    (V(0.05, 0.25, 2.36), (0.11, 0.1, 0.08), 10),
    (V(0.27, 0.03, 2.29), (0.08, 0.07, 0.06), 11),
    (V(-0.27, 0.05, 2.28), (0.08, 0.07, 0.06), 12),
]
CROWN_SWEEP, CROWN_PIVOT = 26, V(0, 0.05, 2.12)
LEAVES_ROOT, LEAVES_TIP = V(0, 0.03, 2.12), V(0, 0.12, 2.45)


def leaves(sweep=CROWN_SWEEP):
    made = set(bpy.context.scene.objects)
    with bone('leaves'):
        for k, (points, radii) in enumerate(CROWN_BRANCHES):
            limb(f'crown-branch-{k}', points, radii, [M['bark'], M['furrows']], n=CROWN_SIDES[k], stripes=True)
        for k, (centre, size, seed) in enumerate(CROWN_LEAVES):
            leaf_clump(f'crown-leaves-{k}', centre, size, seed, 30 * k)
    turn = (Matrix.Translation(CROWN_PIVOT) @ Matrix.Rotation(math.radians(-sweep), 4, 'X')
            @ Matrix.Translation(-CROWN_PIVOT))
    for o in bpy.context.scene.objects:
        if o not in made:
            o.data.transform(turn)
    joint('leaves_root', LEAVES_ROOT)
    joint('leaves_tip', LEAVES_TIP)


BOULDER, BOULDER_RADIUS = V(-0.62, -0.27, 1.2), 0.25
R_SHOULDER, R_ELBOW = V(-0.47, 0.03, 1.5), V(-0.63, 0.11, 1.1)
L_SHOULDER, L_ELBOW, L_WRIST = V(0.47, 0.03, 1.5), V(0.66, 0.1, 1.1), V(0.7, -0.14, 0.9)
ELBOW_OVERLAP = 0.04
ARM_RADII = (0.13, 0.115, 0.1, 0.092, 0.086, 0.08)
ARM_BARK = (5, 0.2)
ARM_TWIG = {'l': (V(0.4, 0.6, 0.8), 0.13), 'r': (V(-0.6, 0.6, 0.7), 0.15)}
ARM_LEAVES = (0.075, 0.07, 0.06)
ELBOW_KNOT = (0.055, (0.048, 0.042, 0.05))


def arm(side, shoulder, elbow, wrist, fist, twig=None):
    s = side[0]
    below = shoulder.lerp(elbow, 0.4)
    past = elbow + ELBOW_OVERLAP * (wrist - elbow).normalized()
    above = elbow + ELBOW_OVERLAP * (shoulder - elbow).normalized()
    swell = gnarled(0.04, 0.7 if s == 'r' else 1.9)
    with bone(f'upper_arm_{s}'):
        limb(f'upper-arm-{side}', [shoulder, below, past], ARM_RADII[:3], barked(), ridged=(*ARM_BARK, 51),
             swell=swell)
    with bone(f'forearm_{s}'):
        limb(f'forearm-{side}', [above, above.lerp(wrist, 0.5), wrist], ARM_RADII[3:], barked(),
             ridged=(*ARM_BARK, 52), phase=30, swell=swell)
        grows, length = twig or ARM_TWIG[s]
        root = elbow.lerp(wrist, 0.35)
        tip = root + length * grows.normalized()
        limb(f'arm-twig-{side}', [root, root.lerp(tip, 0.6), tip], [0.03, 0.02], M['furrows'], n=4)
        leaf_clump(f'arm-leaves-{side}', tip, ARM_LEAVES, 70 + len(side), 0)
        bend = ((shoulder - elbow).normalized() + (wrist - elbow).normalized())
        reach, size = ELBOW_KNOT
        lump(f'elbow-{side}', elbow - reach * bend.normalized(), size, M['bark'], 93 + len(side), rough=0.2)
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', elbow)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', fist)


KNUCKLES = {3: (1.0, 1.05, 0.72), 4: (1.0, 1.06, 0.9, 0.68)}
NAIL = 0.035


def finger(name, points, radius=0.036):
    points = [Vector(p) for p in points]
    end = points[-1] + NAIL * (points[-1] - points[-2]).normalized()
    limb(name, points + [end], [radius * k for k in KNUCKLES[len(points)]], M['face'], n=4, phase=45)


PALM = [(1.0, 0.3), (0.55, 1.0), (-0.55, 1.0), (-1.0, 0.3), (-0.75, -1.0), (0.75, -1.0)]


def palm(name, centre, ahead, down, across, half, taper):
    rings = []
    for t, k in ((-1.0, 1.0), (0.1, 1.0), (1.0, taper)):
        middle = centre + t * half[0] * ahead
        rings.append([middle + k * (x * half[2] * across + y * half[1] * down) for x, y in PALM])
    verts, faces, _ = loft(rings)
    faces += [tuple(range(6)), tuple(range(12, 18))]
    part(name, verts, faces, M['face'], inside=centre)


def boulder():
    with bone('boulder'):
        lump('boulder', BOULDER, (BOULDER_RADIUS, BOULDER_RADIUS * 0.95, BOULDER_RADIUS * 0.85), M['stone'],
             7, rough=0.08, subdivisions=1, turn=(20, 10, 35), quads=False)
    joint('boulder_middle', BOULDER)
    joint('boulder_top', BOULDER + V(0, 0, BOULDER_RADIUS))
    ahead = V(-0.05, -1, -0.08).normalized()
    middle = BOULDER - V(0, 0, BOULDER_RADIUS * 0.85 + 0.04)
    wrist = middle - 0.085 * ahead
    with bone('hand_r'):
        boulder_hand(middle, ahead)
    hold('r', middle, BOULDER, BOULDER + V(0, -0.1, 0))
    arm('right', R_SHOULDER, R_ELBOW, wrist, middle + 0.085 * ahead)


GRIP = [(-8, 0.036), (12, 0.038), (32, 0.035)]
GRIP_ANGLES = (32, 60, 86, 108)


def boulder_hand(middle, ahead):
    across = ahead.cross(V(0, 0, -1)).normalized()
    palm('palm-right', middle, ahead, V(0, 0, -1), across, (0.11, 0.05, 0.1), 0.85)
    deep, low = BOULDER_RADIUS * 0.95 + 0.012, BOULDER_RADIUS * 0.85 + 0.012
    for k, (spread, radius) in enumerate(GRIP):
        turn = Matrix.Rotation(math.radians(spread), 3, 'Z')
        path = [BOULDER + turn @ V(0, -deep * math.sin(math.radians(a)), -low * math.cos(math.radians(a)))
                for a in GRIP_ANGLES]
        finger(f'finger-right-{k}', path, radius)
    r = BOULDER_RADIUS + 0.02
    thumb = [BOULDER + V(r * math.sin(math.radians(a)), 0.03, -r * 0.88 * math.cos(math.radians(a))) for a in (45, 85)]
    finger('thumb-right', [middle + 0.05 * across + 0.02 * ahead] + thumb, 0.04)


OPEN = [(-0.068, 0.034), (0.0, 0.037), (0.066, 0.034)]


def open_hand():
    ahead = (L_WRIST - L_ELBOW).normalized()
    ahead = (ahead + V(0, -0.2, -0.5)).normalized()
    back = V(1, -0.3, 0.3)
    back = (back - back.dot(ahead) * ahead).normalized()
    across = ahead.cross(back)
    middle = L_WRIST + 0.085 * ahead
    with bone('hand_l'):
        palm('palm-left', middle, ahead, back, across, (0.1, 0.05, 0.095), 0.85)
        for k, (spread, radius) in enumerate(OPEN):
            base = middle + 0.08 * ahead + spread * across
            knuckle = base + 0.073 * ahead + 0.5 * spread * across + 0.004 * back
            bend = knuckle + 0.076 * ahead + 0.4 * spread * across - 0.034 * back
            tip = bend + 0.066 * ahead + 0.3 * spread * across - 0.06 * back
            finger(f'finger-left-{k}', [base, knuckle, bend, tip], radius)
        base = middle + 0.02 * ahead + 0.08 * across
        thumb = [base, base + 0.08 * ahead + 0.08 * across, base + 0.14 * ahead + 0.08 * across - 0.07 * back]
        finger('thumb-left', thumb, 0.04)
    arm('left', L_SHOULDER, L_ELBOW, L_WRIST, middle + 0.2 * ahead)


CLIPS = swaying(swaying(fit({
    'move': ('run', {'carry': 'brace', 'seconds': 0.6, 'heavy': 0.9, 'stride': 0.45, 'lift': 0.18, 'lean': 6.0}),
    'attack': ('swing', {'long_step': True, 'hand': 'l', 'ahead': 0.35}),
    'cast': ('heave', {'begin': 1.0}),
    'stun': ('dazed', {'seconds': 1.5, 'low': 0.5}),
    'death': ('knees', {'slump': 0.8, 'back': 0.15}),
}, between=True), 'beard', share=0.6, lag=2, drag=0.5), 'leaves', lag=2, drag=0.5)
RIG = Rig(kind='large', bones={
    'beard': ('head', 'beard_root', 'beard_tip'),
    'leaves': ('head', 'leaves_root', 'leaves_tip'),
    'boulder': ('hand_r', 'boulder_middle', 'boulder_top'),
}, clips=CLIPS)


LICHEN_LIFT, LICHEN_DOME = 0.006, 0.008
ROSETTES = [((0.0, 0.0), 1.0, 7, 0.0), ((0.8, 0.0), 0.6, 5, 0.002)]
DOMED = [((0.0, 0.0), 1.0, 9, 0.0), ((0.8, 0.0), 0.6, 6, 0.002)]
LOBES = (1.0, 0.86)


def lichen_patch(name, tree, target, axis, along, size, seed, domes=False):
    out = (target - axis).normalized()
    hit, normal, _, _ = tree.ray_cast(target + 0.3 * out, -out)
    if hit is None:
        raise RuntimeError(f'{name}: no bark under it')
    n = normal.normalized() if normal.dot(out) > 0 else -normal.normalized()
    u = (along - along.dot(n) * n).normalized()
    v = n.cross(u)
    jitter = random.Random(seed)
    spin = Matrix.Rotation(jitter.uniform(0, math.tau), 3, n)

    def on_bark(p, lift):
        under, _, _, _ = tree.ray_cast(p + 0.15 * n, -n, 0.3)
        rise = max(0.0, (under - p).dot(n)) if under is not None else 0.0
        return p + (rise + lift) * n

    verts, faces = [], []
    for (du, dv), k, points, sink in DOMED if domes else ROSETTES:
        centre = hit + spin @ (du * size[0] * u + dv * size[1] * v)
        first = len(verts)
        if domes:
            verts.append(on_bark(centre, LICHEN_LIFT + LICHEN_DOME - sink))
        rim = len(verts)
        for i in range(points):
            a = math.tau * (i + jitter.uniform(-0.2, 0.2)) / points
            reach = k * LOBES[i % 2] * jitter.uniform(0.8, 1.06)
            verts.append(on_bark(centre + reach * (size[0] * math.cos(a) * u + size[1] * math.sin(a) * v),
                                 LICHEN_LIFT - sink))
        if domes:
            faces += [(first, rim + i, rim + (i + 1) % points) for i in range(points)]
        else:
            faces.append(tuple(range(rim, rim + points)))
    part(name, verts, faces, M['trim'], outward=n)


def plate_on(ring, middle, near):
    plates = [(ring[3 * r] + ring[3 * r + 1]) / 2 for r in range(len(ring) // 3)]
    out = V(math.cos(math.radians(near)), math.sin(math.radians(near)), 0)
    return max(range(len(plates)), key=lambda r: (plates[r] - middle).normalized().dot(out)), plates


def trunk_plate(z, near):
    level = level_at(z)
    r, plates = plate_on(trunk_ring(*level), V(0, level[3], z), near)
    along = plate_on(trunk_ring(*level_at(z + 0.02)), V(0, level[3], z), near)[1][r] - \
        plate_on(trunk_ring(*level_at(z - 0.02)), V(0, level[3], z), near)[1][r]
    return plates[r], V(0, level[3], z), along


def leg_plate(side, t, near):
    _, hip, knee, ankle, _ = next(leg for leg in LEGS if leg[0] == side)
    path, rings = leg_rings(side, hip, knee, ankle)
    k = min(int(t * (len(path) - 1)), len(path) - 2)
    s = t * (len(path) - 1) - k
    ring = [p.lerp(q, s) for p, q in zip(rings[k], rings[k + 1])]
    axis = path[k].lerp(path[k + 1], s)
    r, plates = plate_on(ring, axis, near)
    below = plate_on(rings[k + 1], path[k + 1], near)[1][r] - plate_on(rings[k], path[k], near)[1][r]
    return plates[r], axis, below


LEG_LICHEN = [
    ('leg-right', 0.8, 255, (0.07, 0.05), 32),
    ('leg-right', 0.16, 110, (0.08, 0.055), 33),
]
TRUNK_LICHEN = [
    (1.05, 60, (0.11, 0.075), 43),
    (1.45, 138, (0.1, 0.07), 44),
]
HEAD_LICHEN = [(V(-0.04, 0.0, 1.87), 100, (0.08, 0.065), 51)]


def leg_lichen(domes=False):
    for k, (name, t, near, size, seed) in enumerate(LEG_LICHEN):
        side = name.split('-')[1]
        point, axis, along = leg_plate(side, t, near)
        with bone(f'thigh_{side[0]}' if t < 0.4 else f'shin_{side[0]}'):
            lichen_patch(f'lichen-leg-{k}', surface(f'thigh-{side}', f'shin-{side}'), point, axis, along, size, seed,
                         domes)


def body_lichen(domes=False):
    trunk_surface = surface('trunk-lower', 'trunk-upper')
    for k, (z, near, size, seed) in enumerate(TRUNK_LICHEN):
        point, axis, along = trunk_plate(z, near)
        with bone('hips' if z < WAIST_TOP else 'spine'):
            lichen_patch(f'lichen-trunk-{k}', trunk_surface, point, axis, along, size, seed, domes)
    head_surface = surface('head')
    for k, (axis, near, size, seed) in enumerate(HEAD_LICHEN):
        out = V(math.cos(math.radians(near)), math.sin(math.radians(near)), 0)
        with bone('head'):
            lichen_patch(f'lichen-head-{k}', head_surface, axis + 0.2 * out, axis, V(0, 0, 1), size, seed, domes)


SOLIDS = ('trunk-lower', 'trunk-upper', 'head', 'foot-', 'burl-', 'moss-', 'crown-leaves-', 'shoulder-leaves-',
          'arm-leaves-', 'young-leaves-', 'palm-', 'nose', 'knee-', 'elbow-')
UNSEEN_DEPTH = 0.004
PROBES = [V(math.cos(math.tau * k / 8), math.sin(math.tau * k / 8), 0) for k in range(8)]


def bone_of(obj):
    groups = {g.group for v in obj.data.vertices for g in v.groups}
    return obj.vertex_groups[groups.pop()].name if len(groups) == 1 else None


def inside(tree, p):
    for d in PROBES:
        hit, normal, _, _ = tree.ray_cast(p, d)
        if hit is None or normal.dot(d) <= 0:
            return False
    nearest = tree.find_nearest(p)
    return nearest[0] is not None and nearest[3] >= UNSEEN_DEPTH


def leave_out_unseen():
    meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH' and o.data.polygons]
    solids = []
    for o in meshes:
        if o.name.startswith(SOLIDS):
            polys = [tuple(p.vertices) for p in o.data.polygons]
            solids.append((o, bone_of(o), BVHTree.FromPolygons([v.co.copy() for v in o.data.vertices], polys)))
    for o in meshes:
        on = bone_of(o)
        if on is None or o.name.startswith('lichen'):
            continue
        trees = [tree for s, b, tree in solids if b == on and s is not o]
        if not trees:
            continue
        mesh = bmesh.new()
        mesh.from_mesh(o.data)
        unseen = []
        for f in mesh.faces:
            corners = [v.co.copy() for v in f.verts]
            points = corners + [(a + b) / 2 for a, b in zip(corners, corners[1:] + corners[:1])]
            points.append(sum(corners, Vector()) / len(corners))
            if all(any(inside(tree, p) for tree in trees) for p in points):
                unseen.append(f)
        if unseen:
            bmesh.ops.delete(mesh, geom=unseen, context='FACES')
            mesh.to_mesh(o.data)
        mesh.free()


def build(branches=None, arms=None, tilt=LEAN, sweep=CROWN_SWEEP, domes=False):
    reset()
    make_materials()
    legs()
    leg_lichen(domes)
    lower = set(bpy.context.scene.objects)
    trunk()
    moss()
    head()
    beard()
    leaves(sweep)
    if arms is None:
        boulder()
        open_hand()
    else:
        arms()
    body_lichen(domes)
    if branches is not None:
        branches()
    leave_out_unseen()
    lean([o for o in bpy.context.scene.objects if o not in lower], HIPS, tilt)
    for o in bpy.context.scene.objects:
        o.data.transform(Matrix.Scale(SCALE, 4))
    return RIG


def main():
    finish('treebeard', budget=LARGE_BUDGET, rig=build())


if __name__ == '__main__':
    main()
