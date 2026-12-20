import importlib
import math
import os
import sys

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from clips import fit
from kit import (
    BOOTS,
    CLOTH,
    EYES,
    LEATHER,
    STEEL,
    V,
    bent_tube,
    bone,
    box,
    cone,
    finish,
    loft,
    material,
    nearest_on_polyline,
    part,
    path_rings,
    reset,
    segment,
    team_material,
    trim_material,
    tube,
    wind,
)
from rig import Rig, hold, joint

gorbag = importlib.import_module('gorbag')
triangles, cast, on_front, edge_z, outline = gorbag.triangles, gorbag.cast, gorbag.on_front, gorbag.edge_z, gorbag.outline

SKIN = 0xB0AC9C
IRON = 0x3A3A36
BONE = 0xC9BC94
STRAPS = 0x5A4630
SCAR = 0x7A6460
CLAWS = 0x2E2924

M = {}


def make_materials():
    M.update(
        team=team_material(),
        skin=material('skin', SKIN, roughness=0.85),
        straps=material('straps', STRAPS, roughness=0.85),
        scar=material('scar', SCAR, roughness=0.8),
        leather=material('leather', LEATHER, roughness=0.85),
        boots=material('boots', BOOTS, roughness=0.9),
        cloth=material('cloth', CLOTH, roughness=0.9),
        iron=material('iron', IRON, roughness=0.6, metallic=0.1),
        steel=material('steel', STEEL, roughness=0.5, metallic=0.1),
        trim=trim_material(),
        bone=material('bone', BONE, roughness=0.7),
        claws=material('claws', CLAWS, roughness=0.6),
        eyes=material('eyes', EYES, roughness=0.6),
    )


def new_objects(before):
    return [o for o in bpy.context.scene.objects if o not in before]


PIVOT = V(0, 0.03, 0.42)
LEAN = 17
MID = V(0, 0.04, 0.56)
CURL = 26
CURL_SPAN = 0.22
TWIST = 10
TWIST_FROM, TWIST_SPAN = 0.45, 0.3


def hunched(p):
    p = Vector(p)
    t = min(max((p.z - MID.z) / CURL_SPAN, 0.0), 1.0)
    twist = TWIST * min(max((p.z - TWIST_FROM) / TWIST_SPAN, 0.0), 1.0)
    if t > 0:
        p = MID + Matrix.Rotation(math.radians(CURL * t), 3, 'X') @ (p - MID)
    p = PIVOT + Matrix.Rotation(math.radians(LEAN), 3, 'X') @ (p - PIVOT)
    return PIVOT + Matrix.Rotation(math.radians(twist), 3, 'Z') @ (p - PIVOT)


def hunch(objects):
    for obj in objects:
        for v in obj.data.vertices:
            v.co = hunched(v.co)


LANKY_X, LANKY_Z, LANKY_FROM = 0.78, 1.25, 0.12


def lanky(p):
    p = Vector(p)
    return V(LANKY_X * p.x, p.y, p.z if p.z < LANKY_FROM else LANKY_FROM + LANKY_Z * (p.z - LANKY_FROM))


def stretch(objects):
    for obj in objects:
        for v in obj.data.vertices:
            v.co = lanky(v.co)


def jointed(name, points, radii, mats, band_mats, bones, at=1, overlap=0.025, grow=1.08, shrink=0.94):
    points = [Vector(p) for p in points]
    rings = path_rings(points, radii, 6)
    line = nearest_on_polyline(points)
    c = points[at]
    ahead, behind = (points[at + 1] - c).normalized(), (c - points[at - 1]).normalized()
    upper = rings[:at] + [[c + overlap * ahead + grow * (p - c) for p in rings[at]]]
    lower = [[c - overlap * behind + shrink * (p - c) for p in rings[at]]] + rings[at + 1:]
    for bone_name, piece, first in ((bones[0], upper, 0), (bones[1], lower, at)):
        verts, faces, bands = loft(piece)
        with bone(bone_name):
            part(f'{name}-{bone_name}', verts, wind(verts, faces, inside=line), mats,
                 [band_mats[first + b] for b in bands])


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


def surface(objects):
    verts, polys = [], []
    for obj in objects:
        base = len(verts)
        verts += [v.co.copy() for v in obj.data.vertices]
        polys += [[base + i for i in p.vertices] for p in obj.data.polygons]
    return BVHTree.FromPolygons(verts, polys)


def lay(tree, at, out):
    out = Vector(out).normalized()
    hit, normal, _, _ = tree.ray_cast(Vector(at) + 0.6 * out, -out, 1.2)
    if hit is None:
        raise ValueError(f'nothing to lay on at {tuple(at)}')
    return hit, (normal if normal.dot(out) > 0 else -normal)


def around(degrees):
    a = math.radians(degrees)
    return V(math.cos(a), math.sin(a), 0)


def on_body(tree, degrees, z, lift=0.0):
    hit, normal = lay(tree, V(0, 0.03, z), around(degrees))
    return hit + lift * normal, normal


def rivet(name, at, out, size=0.009, mat='trim'):
    out = Vector(out).normalized()
    cone(name, at - 0.004 * out, at + size * out, size, M[mat], n=3, phase=90, back=None)


R_HIP, R_KNEE, R_ANKLE, R_YAW = V(-0.11, 0.07, 0.42), V(-0.29, -0.03, 0.25), V(-0.25, 0.13, 0.1), -28
L_HIP, L_KNEE, L_ANKLE, L_YAW = V(0.11, 0.0, 0.42), V(0.29, -0.17, 0.26), V(0.24, -0.08, 0.1), 22

SOLE = [
    (0.0, ((0.097, -0.02), (0.082, 0.093), (0.064, -0.184))),
    (0.026, ((0.097, -0.018), (0.082, 0.091), (0.064, -0.18))),
]
BOOT_RINGS = [
    (0.022, ((0.09, -0.02), (0.075, 0.086), (0.058, -0.175))),
    (0.07, ((0.094, -0.01), (0.082, 0.084), (0.05, -0.128))),
    (0.16, ((0.08, 0.0), (0.072, 0.075), (0.06, -0.055))),
]
LEG_RADII = [0.1, 0.095, 0.074, 0.066, 0.048]
CUFF = (0.135, 0.2, 0.074, 0.067)
CUFF_NOTCH = 0.011


def boot(side, ankle, yaw):
    spin = Matrix.Rotation(math.radians(yaw), 3, 'Z')
    at = V(ankle.x, ankle.y, 0)

    def rings(levels):
        return [[at + spin @ V(x, y, z) for x, y in outline(*ring)] for z, ring in levels]

    verts, faces, _ = loft(rings(SOLE))
    faces.append(tuple(range(6, 12)))
    part(f'sole-{side}', verts, faces, M['straps'], inside=at + V(0, 0, 0.013))
    verts, faces, _ = loft(rings(BOOT_RINGS))
    part(f'boot-{side}', verts, faces, M['boots'], inside=at + V(0, 0, 0.07))


def cuff(side, knee, ankle):
    low, high, r_low, r_high = CUFF
    along = (knee - ankle).normalized()
    start, end = ankle + along * ((low - ankle.z) / along.z), ankle + along * ((high - ankle.z) / along.z)
    rings = segment(start, end, [(0, r_low), (1, r_high)], 6, 30)
    rings[1] = [p - (CUFF_NOTCH if i % 2 else 0.0) * along for i, p in enumerate(rings[1])]
    verts, faces, _ = loft(rings)
    part(f'cuff-{side}', verts, faces, M['leather'], inside=lambda c: ankle + along * (c - ankle).dot(along))


def knee_cop(side, hip, knee, ankle):
    forward = knee - (hip + ankle) / 2
    forward = V(forward.x, forward.y - 0.08, 0).normalized()
    rim, dome = segment(knee, knee + forward, [(0, 0.068), (0.045, 0.048)], 5, 90)
    tip = knee + 0.1 * forward + V(0, 0, 0.012)
    verts = rim + dome + [tip]
    faces = [(i, (i + 1) % 5, 5 + (i + 1) % 5, 5 + i) for i in range(5)]
    faces += [(5 + i, 5 + (i + 1) % 5, 10) for i in range(5)]
    part(f'knee-{side}', verts, faces, M['iron'], inside=knee)


def legs():
    for side, hip, knee, ankle, yaw in (('right', R_HIP, R_KNEE, R_ANKLE, R_YAW),
                                        ('left', L_HIP, L_KNEE, L_ANKLE, L_YAW)):
        s = side[0]
        top, bottom = hip + 0.1 * (hip - knee), ankle + 0.3 * (ankle - knee)
        points = [top, hip.lerp(knee, 0.5), knee, knee.lerp(ankle, 0.4), bottom]
        jointed(f'leg-{side}', points, LEG_RADII, [M['cloth'], M['skin']], [0, 0, 1, 1],
                (f'thigh_{s}', f'shin_{s}'), at=2)
        with bone(f'foot_{s}'):
            boot(side, ankle, yaw)
        with bone(f'shin_{s}'):
            knee_cop(side, hip, knee, ankle)
            cuff(side, knee, ankle)
        joint(f'hip_{s}', hip)
        joint(f'knee_{s}', knee)
        joint(f'ankle_{s}', ankle)
        joint(f'toe_{s}', V(ankle.x, ankle.y, 0) + Matrix.Rotation(math.radians(yaw), 3, 'Z') @ V(0, -0.15, 0.03))


BODY_ANGLES = (270, 300, 330, 0, 45, 90, 135, 180, 210, 240)
BREECHES = [(0.34, 0.175, 0.14, 0.03), (0.42, 0.2, 0.155, 0.03), (0.5, 0.21, 0.16, 0.03)]
BELT = [(0.425, 0.207, 0.162, 0.03), (0.505, 0.217, 0.167, 0.03)]
INSIDE_BELT = (0.46, 0.188, 0.142, 0.03)
CHEST = [
    (INSIDE_BELT, (0, 0, 0, 0, 0, 0)),
    ((0.54, 0.204, 0.152, 0.03), (-0.004, 0.004, 0, 0, 0, 0)),
    ((0.6, 0.25, 0.176, 0.03), (-0.002, 0.004, 0.014, 0.01, 0, 0)),
    ((0.66, 0.288, 0.194, 0.03), (-0.004, 0.006, -0.002, 0.0, 0, 0)),
    ((0.72, 0.304, 0.2, 0.04), (-0.008, 0.02, 0.012, 0.004, 0, 0)),
    ((0.78, 0.3, 0.19, 0.05), (-0.006, 0.01, 0.004, 0, 0, 0)),
    ((0.83, 0.235, 0.165, 0.035), (0, 0, 0, 0, 0, 0)),
    ((0.87, 0.15, 0.13, 0.01), (0, 0, 0, 0, 0, 0)),
]


def body_ring(z, rx, ry, cy, bulge=(0, 0, 0, 0, 0, 0)):
    ring = []
    for i, degrees in enumerate(BODY_ANGLES):
        a = math.radians(degrees)
        push = bulge[min(i, len(BODY_ANGLES) - i)]
        ring.append(V((rx + push) * math.cos(a), cy + (ry + push) * math.sin(a), z))
    return ring


def torso():
    def inside(c):
        return V(0, 0.03, min(max(c.z, 0.4), 0.85))

    with bone('hips'):
        verts, faces, _ = loft([body_ring(*level) for level in BREECHES])
        part('breeches', verts, faces, M['cloth'], inside=inside)
        verts, faces, _ = loft([body_ring(*level) for level in BELT])
        part('belt', verts, faces, M['leather'], inside=inside)
    with bone('spine'):
        verts, faces, _ = loft([body_ring(*level, bulge) for level, bulge in CHEST])
        faces.append(tuple(range(len(verts) - len(BODY_ANGLES), len(verts))))
        part('chest', verts, faces, M['skin'], inside=inside)
    z, rx, ry, cy = INSIDE_BELT
    joint('pelvis', PIVOT)
    joint('waist', V(0, cy, z))


BUCKLE_Z = 0.465
BELT_STUDS = (45, 90, 135)
BELT_END = [(258, 0.47, 0.004), (252, 0.43, 0.008), (249, 0.385, 0.012)]
BELT_END_HALF = 0.016
POUCH = (28, 0.45, 0.032, (0.042, 0.022, 0.05))


def fittings():
    tree = surface([bpy.data.objects['belt']])
    hang = surface([bpy.data.objects['belt'], bpy.data.objects['breeches']])
    with bone('hips'):
        at, out = on_body(tree, 270, BUCKLE_Z)
        across, up = V(1, 0, 0), out.cross(V(1, 0, 0)).normalized()
        if up.z < 0:
            up = -up
        rows = []
        for degrees, z, lift in BELT_END:
            p, _ = on_body(hang, degrees, z, lift)
            a = math.radians(degrees)
            tangent = V(-math.sin(a), math.cos(a), 0)
            rows.append([p - BELT_END_HALF * tangent, p + BELT_END_HALF * tangent])
        verts, faces, _ = loft(rows, closed=False)
        part('belt-end', verts, faces, M['leather'], outward=out)
        box('buckle', at + 0.008 * out, [out, across, up], (0.008, 0.042, 0.036), M['trim'], 0.8)
        inset = [at + 0.017 * out + x * across + z * up for x, z in ((-0.022, -0.017), (0.022, -0.017),
                                                                     (0.022, 0.017), (-0.022, 0.017))]
        part('buckle-hole', inset, [(0, 1, 2, 3)], M['leather'], outward=out)
        for degrees in BELT_STUDS:
            at, out = on_body(tree, degrees, BUCKLE_Z)
            cone(f'belt-stud-{degrees}', at - 0.004 * out, at + 0.022 * out, 0.017, M['trim'], n=4, phase=45,
                 back=None)
        degrees, z, drop, (w, d, hh) = POUCH
        at, out = on_body(tree, degrees, z)
        side = V(0, 0, 1).cross(out).normalized()
        centre = at + (d + 0.004) * out - V(0, 0, drop)
        box('pouch', centre, [V(0, 0, 1), side, out], (hh, w, d), M['leather'], 0.85)
        flap = [centre + hh * V(0, 0, 1) + s * w * side + (d + 0.003) * out for s in (-1.05, 1.05)]
        flap += [flap[1] - 0.055 * V(0, 0, 1) + 0.006 * out, flap[0] - 0.055 * V(0, 0, 1) + 0.006 * out]
        part('pouch-flap', flap, [(0, 1, 2, 3)], M['straps'], outward=out)
        rivet('pouch-stud', (flap[2] + flap[3]) / 2 + 0.004 * out, out, 0.01)


HARNESS_Z, HARNESS_TILT, HARNESS_WIDTH = 0.67, 0.155, 0.055
HARNESS_LIFT = 0.008
HARNESS_STATIONS = (0, 25, 50, 75, 100, 125, 150, 180, 205, 225, 245, 262, 278, 295, 315, 335)
HARNESS_RIVETS = (238, 302)
CROSS = (0.031, 0.018, 0.013, 0.02)


def harness_z(sign, degrees):
    return HARNESS_Z + sign * HARNESS_TILT * math.cos(math.radians(degrees))


def harness():
    tree = surface([bpy.data.objects['chest'], bpy.data.objects['belt']])
    with bone('spine'):
        for name, sign in (('left', 1), ('right', -1)):
            verts = []
            for degrees in HARNESS_STATIONS:
                z = harness_z(sign, degrees)
                verts += [on_body(tree, degrees, z + HARNESS_WIDTH / 2, HARNESS_LIFT)[0],
                          on_body(tree, degrees, z - HARNESS_WIDTH / 2, HARNESS_LIFT)[0]]
            n = len(HARNESS_STATIONS)
            faces = [(2 * k, 2 * k + 1, 2 * ((k + 1) % n) + 1, 2 * ((k + 1) % n)) for k in range(n)]
            part(f'strap-{name}', verts, faces, M['straps'], inside=lambda c: V(0, 0.03, c.z))
            for degrees in HARNESS_RIVETS:
                at, out = on_body(tree, degrees, harness_z(sign, degrees), HARNESS_LIFT + 0.002)
                rivet(f'strap-{name}-rivet-{degrees}', at, out, 0.011)
        crossing(tree)


def crossing(tree):
    outer, inner, rise, lift = CROSS
    at, out = on_body(tree, 270, HARNESS_Z, HARNESS_LIFT)
    across = V(1, 0, 0)
    up = out.cross(across).normalized()
    if up.z < 0:
        up = -up
    rim = [at + outer * (math.cos(a) * across + math.sin(a) * up) for a in (math.tau * k / 8 for k in range(8))]
    top = [at + lift * out + (outer - 0.004) * (math.cos(a) * across + math.sin(a) * up)
           for a in (math.tau * k / 8 for k in range(8))]
    hole = [at + (lift - 0.004) * out + inner * (math.cos(a) * across + math.sin(a) * up)
            for a in (math.tau * k / 8 for k in range(8))]
    verts, faces, _ = loft([rim, top, hole])
    part('harness-ring', verts, faces, M['trim'], inside=at - 0.02 * out)


CAPE = [
    (0.36, 0.265, -78, 258, 0.72, 0.66, 0.028),
    (0.35, 0.255, -70, 250, 0.785, 0.76, 0.02),
    (0.3, 0.225, -60, 240, 0.835, 0.885, 0.01),
    (0.235, 0.19, -52, 232, 0.862, 0.925, 0.004),
    (0.17, 0.16, -45, 225, 0.88, 0.95, 0.0),
]
CAPE_POINTS = 15
CAPE_HEM = 0.014
TONGUES = [0.05, 0.085, 0.06, 0.11, 0.075, 0.13, 0.1, 0.16, 0.11, 0.14, 0.085, 0.11, 0.06, 0.08]


def cape_ring(rx, ry, first, last, front_z, back_z, fold, hem=False):
    ring = []
    for k in range(CAPE_POINTS):
        a = math.radians(first + (last - first) * k / (CAPE_POINTS - 1))
        ridge = k % 2 and 0 < k < CAPE_POINTS - 1
        r = 1 + (fold / ry if ridge else -0.3 * fold / ry)
        behind = (1 + math.sin(a)) / 2
        z = front_z + behind * (back_z - front_z) - (CAPE_HEM if hem and ridge else 0.0)
        ring.append(V(r * rx * math.cos(a), 0.035 + r * ry * math.sin(a), z))
    return ring


def cape():
    rings = [cape_ring(*level, hem=k == 0) for k, level in enumerate(CAPE)]
    verts, faces, _ = loft(rings, closed=False)
    for i, drop in enumerate(TONGUES):
        mid = verts[i].lerp(verts[i + 1], 0.4 + 0.1 * (i % 3))
        out = V(mid.x, mid.y - 0.035, 0).normalized()
        verts.append(mid + 0.014 * out - V(0, 0, drop))
        faces.append((i, i + 1, len(verts) - 1))
    with bone('spine'):
        part('cape', verts, faces, M['team'], inside=lambda c: V(0, 0.035, min(c.z, 0.8) - 0.12))


HEAD_SCALE = 1.1
HEAD_LONG = (0.86, 1.12)
HEAD_TILT = 5
NECK = V(0, 0.01, 0.87)
HEAD = lanky(hunched(NECK)) + V(0, -0.12, -0.03)
CROWN = (0, 0.03, 0.3)
SKULL_CENTRE = (0, -0.02, 0.14)

SKULL = [
    (-0.012, [(0, -0.198), (0.045, -0.19), (0.08, -0.16), (0.096, -0.09), (0.09, -0.02), (0.058, 0.035),
              (0, 0.05)]),
    (0.03, [(0, -0.244), (0.055, -0.236), (0.1, -0.19), (0.122, -0.1), (0.12, -0.012), (0.082, 0.06), (0, 0.08)]),
    (0.075, [(0, -0.216), (0.06, -0.21), (0.104, -0.168), (0.134, -0.09), (0.146, 0.0), (0.105, 0.088), (0, 0.112)]),
    (0.12, [(0, -0.19), (0.056, -0.18), (0.134, -0.166), (0.158, -0.084), (0.157, 0.008), (0.115, 0.102),
            (0, 0.128)]),
    (0.162, [(0, -0.168), (0.05, -0.15), (0.114, -0.14), (0.156, -0.07), (0.157, 0.014), (0.118, 0.108),
             (0, 0.136)]),
    (0.205, [(0, -0.146), (0.055, -0.142), (0.108, -0.12), (0.146, -0.054), (0.15, 0.024), (0.118, 0.108),
             (0, 0.137)]),
    (0.245, [(0, -0.104), (0.05, -0.1), (0.096, -0.078), (0.126, -0.028), (0.13, 0.036), (0.1, 0.1), (0, 0.126)]),
    (0.28, [(0, -0.045), (0.04, -0.04), (0.072, -0.022), (0.092, 0.01), (0.094, 0.05), (0.07, 0.09), (0, 0.1)]),
]
SKULL_BASE = (0, -0.07, -0.022)
LUMPS = [(7, 2, (0.004, 0.0, 0.01)), (7, 9, (0.0, 0.0, 0.006)), (6, 4, (0.008, 0.0, 0.004)),
         (6, 6, (0.0, 0.01, 0.0)), (5, 8, (-0.008, 0.0, 0.0)), (6, 10, (-0.006, -0.004, 0.006))]


def h(x, y, z):
    return HEAD + HEAD_SCALE * V(HEAD_LONG[0] * x, y, HEAD_LONG[1] * z)


def head():
    before = set(bpy.context.scene.objects)
    with bone('head'):
        features()
    joint('neck', h(0, 0.065, 0.03))
    joint('crown', h(*CROWN))
    pivot = HEAD + V(0, 0.1, 0.05)
    tilt = Matrix.Translation(pivot) @ Matrix.Rotation(math.radians(-HEAD_TILT), 4, 'X') @ Matrix.Translation(-pivot)
    for obj in new_objects(before):
        obj.data.transform(tilt)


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
    verts += [h(*CROWN), h(*SKULL_BASE)]
    faces += [(last + i, last + (i + 1) % n, top) for i in range(n)]
    faces += [((i + 1) % n, i, top + 1) for i in range(n)]
    obj = part('skull', verts, faces, M['skin'], inside=h(*SKULL_CENTRE))
    return triangles([obj])


def on_face(tris, x, z, lift):
    p = h(x, 0, z)
    return on_front(tris, p.x, p.z, lift)


def on_skull(tris, direction, lift=0.0):
    d = V(*direction).normalized()
    hit = cast(tris, h(*SKULL_CENTRE), d)
    if hit is None:
        raise ValueError(f'nothing of the skull along {direction}')
    return hit + lift * d, d


BROW = [(0.13, 0.228, 0.206, 0.182, 0.016), (0.1, 0.224, 0.196, 0.162, 0.046),
        (0.055, 0.21, 0.18, 0.15, 0.05), (0.0, 0.192, 0.168, 0.148, 0.034)]


def brow(tris):
    sections = []
    for x, top, front, under, depth in BROW + [(-x, *rest) for x, *rest in reversed(BROW[:-1])]:
        sections.append([on_face(tris, x, top, -0.004), on_face(tris, x, front, depth),
                         on_face(tris, x, under, -0.004)])
    verts, faces, _ = loft(sections, closed=False)
    last = len(verts) - 3
    faces += [(0, 1, 2), (last, last + 1, last + 2)]
    part('brow', verts, faces, M['skin'], inside=h(0, -0.09, 0.18))


NOSE = [(0, -0.164, 0.168), (0, -0.228, 0.132), (0, -0.284, 0.082), (0, -0.254, 0.062), (0, -0.21, 0.068)]
NOSE_SIDE = [(0.024, -0.166, 0.154), (0.056, -0.176, 0.1), (0.036, -0.262, 0.088), (0.058, -0.224, 0.069)]
NOSE_FACES = [(0, 5, 1), (5, 6, 1), (1, 6, 7), (1, 7, 2), (6, 8, 7), (7, 8, 3), (7, 3, 2), (8, 4, 3), (6, 4, 8)]


def nose():
    middle = [h(*p) for p in NOSE]
    left = [h(*p) for p in NOSE_SIDE]
    right = [h(-x, y, z) for x, y, z in NOSE_SIDE]

    def mirrored(face):
        return tuple(i if i < 5 else i + 4 for i in reversed(face))

    faces = NOSE_FACES + [mirrored(f) for f in NOSE_FACES]
    part('nose', middle + left + right, faces, M['skin'], inside=h(0, -0.15, 0.12))
    for s, side in ((1, left), (-1, right)):
        a, b, c = side[2], side[3], middle[3]
        centre = (a + b + c) / 3
        nostril = [centre.lerp(p, 0.6) - V(0, 0, 0.003) for p in (a, b, c)]
        part(f'nostril-{s}', nostril, [(0, 1, 2)], M['eyes'], outward=V(0, -0.4, -1))


EYE = [(0.026, 0.127), (0.058, 0.15), (0.108, 0.157), (0.072, 0.123)]


def eyes(tris):
    for s in (-1, 1):
        corners = [on_face(tris, s * x, z, 0.004) for x, z in EYE]
        part(f'eye-{s}', corners, [(0, 1, 2, 3)], M['eyes'], outward=V(0, -1, 0))


MOUTH = [(0.114, 0.066), (0.082, 0.076), (0.046, 0.07), (0.012, 0.061), (-0.026, 0.055), (-0.062, 0.048),
         (-0.1, 0.04), (-0.062, 0.031), (-0.014, 0.025), (0.036, 0.023), (0.082, 0.032)]
MOUTH_CENTRE = (0.01, 0.047)
LIP = 7
UPPER_TEETH = [(0.096, 0.028, 0.01), (0.062, 0.042, 0.013), (0.028, 0.022, 0.009), (-0.008, 0.016, 0.009)]
LOWER_TEETH = [(0.076, 0.03, 0.011), (0.04, 0.026, 0.01), (-0.012, 0.02, 0.009), (-0.058, 0.014, 0.008)]
LIP_RISE = [(0.0, 0.0), (0.012, 0.012), (0.012, 0.014), (0.01, 0.012), (0.008, 0.01), (0.006, 0.008), (0.0, 0.0)]


def mouth(tris):
    verts = [on_face(tris, x, z, 0.004) for x, z in [MOUTH_CENTRE] + MOUTH]
    n = len(MOUTH)
    part('mouth', verts, [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)], M['eyes'], outward=V(0, -1, 0))
    upper, lower = MOUTH[:LIP], MOUTH[LIP - 1:] + MOUTH[:1]
    teeth = []
    for row, sign, edge in ((LOWER_TEETH, 1, lower), (UPPER_TEETH, -1, upper)):
        for x, size, half in row:
            base = edge_z(edge, x)
            teeth += [(x - half, base - sign * 0.004), (x + half, base - sign * 0.004), (x, base + sign * size)]
    verts = [on_face(tris, x, z, 0.007) for x, z in teeth]
    part('teeth', verts, [(3 * k, 3 * k + 1, 3 * k + 2) for k in range(len(teeth) // 3)], M['bone'],
         outward=V(0, -1, 0))
    rows = [[on_face(tris, x, z + 0.003, 0.002), on_face(tris, x, z + 0.004 + rise, 0.006 + lift)]
            for (x, z), (rise, lift) in zip(upper, LIP_RISE)]
    verts, faces, _ = loft(rows, closed=False)
    part('lip', verts, faces, M['skin'], outward=V(0, -1, 0.3))


EARS = {
    1: ((0.132, 0.02, 0.168), (0.74, 0.58, 0.16), (0.25, -0.9, 0.35), 0.245,
        [(0.0, 0.052, -0.05), (0.05, 0.058, -0.046), (0.1, 0.044, -0.032), (0.14, 0.03, -0.02),
         (0.18, 0.02, -0.008)]),
    -1: ((-0.132, 0.02, 0.168), (-0.74, 0.58, 0.16), (-0.25, -0.9, 0.35), 0.24,
         [(0.0, 0.052, -0.05), (0.05, 0.056, -0.046), (0.095, 0.042, -0.03), (0.12, 0.036, -0.012),
          (0.17, 0.02, -0.012)]),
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
        scale = HEAD_SCALE * length / 0.235
        verts = []
        for k, (t, up, low) in enumerate(rows):
            cup = EAR_CUP if 0 < k < len(rows) - 1 else 0.0
            for w, sink in ((up, 0.0), ((up + low) / 2, cup), (low, 0.0)):
                verts.append(origin + scale * (t * u + w * v - sink * n))
        verts.append(origin + HEAD_SCALE * length * u)
        tip = len(verts) - 1
        faces = []
        for k in range(len(rows) - 1):
            a, b = 3 * k, 3 * (k + 1)
            faces += [(a, b, b + 1, a + 1), (a + 1, b + 1, b + 2, a + 2)]
        last = 3 * (len(rows) - 1)
        faces += [(last, tip, last + 1), (last + 1, tip, last + 2)]
        part(f'ear-{s}', verts, faces, M['skin'], outward=n)


SCARS = [
    [(0.3, -0.8, 0.75), (0.6, -0.4, 0.9), (0.95, 0.05, 0.75), (0.8, 0.55, 0.4)],
    [(0.5, -1.0, -0.42), (0.62, -0.9, -0.12), (0.7, -0.75, 0.12)],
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


THROAT = [(0.0, 0.8, 0.06), (-0.075, 0.86, 0.048)]


def neck():
    top = h(0, 0.065, 0.03)
    points = [lanky(hunched(V(0, y, z))) for y, z, _ in THROAT] + [top, top + V(0, -0.02, 0.05)]
    radii = [r for _, _, r in THROAT] + [0.05, 0.046]
    with bone('spine'):
        bent_tube('neck', points, radii, M['skin'], n=6)


def features():
    tris = skull()
    brow(tris)
    nose()
    eyes(tris)
    mouth(tris)
    ears()
    scars(tris)


UPPER_ARM, FOREARM = 0.35, 0.35
ARM_RADII = [0.066, 0.058, 0.05, 0.05, 0.046]
BRACER = [(0.0, 0.056), (0.07, 0.063), (0.6, 0.064), (1.0, 0.057)]
BRACER_BANDS = [('trim', 0.1, 0.2, 0.068), ('straps', 0.68, 0.8, 0.068)]
FIST = [(-0.046, -0.05), (0.03, -0.054), (0.052, -0.02), (0.05, 0.044), (0.016, 0.054), (-0.046, 0.05)]
FIST_HALF = 0.05
CLAW_ROWS = (-0.034, -0.011, 0.012, 0.035)
CLAW = 0.03

R_FIST, R_BLADE, R_EDGE = V(-0.37, -0.3, 0.22), V(-0.45, -0.85, 0.3), V(0.5, 0, -1)
L_FIST, L_BLADE, L_EDGE = V(0.44, -0.12, 0.215), V(0.65, -0.72, 0.25), V(-0.5, 0, -1)


def arm(side, shoulder, fist, pole, fist_up):
    s = side[0]
    reach = (fist - shoulder).normalized()
    wrist_at = fist - 0.055 * reach
    elbow = bend(shoulder, wrist_at, UPPER_ARM, FOREARM, pole)
    ahead = (fist - elbow).normalized()
    wrist = fist - 0.05 * ahead
    cuff = elbow.lerp(wrist, 0.45)
    points = [shoulder, shoulder.lerp(elbow, 0.5), elbow, elbow.lerp(cuff, 0.55), cuff + 0.03 * ahead]
    jointed(f'arm-{side}', points, ARM_RADII, M['skin'], [0, 0, 0, 0], (f'upper_arm_{s}', f'forearm_{s}'), at=2)
    with bone(f'forearm_{s}'):
        tube(f'bracer-{side}', cuff, wrist, BRACER, M['iron'], phase=30)
        for k, (mat, a, b, r) in enumerate(BRACER_BANDS):
            tube(f'bracer-band-{side}-{k}', cuff, wrist, [(a, r), (b, r)], M[mat], phase=30)
        out = V(math.copysign(1, shoulder.x), 0, 0.6)
        out = (out - out.dot(ahead) * ahead).normalized()
        for k, t in enumerate((0.36, 0.52)):
            rivet(f'bracer-rivet-{side}-{k}', cuff.lerp(wrist, t) + 0.062 * out, out, 0.011)
    up = (Vector(fist_up) - Vector(fist_up).dot(ahead) * ahead).normalized()
    with bone(f'hand_{s}'):
        claw_fist(side, fist, up, fist - elbow)
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', elbow)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', fist)
    return up


def claw_fist(side, fist, grip_way, forearm):
    along = Vector(grip_way).normalized()
    ahead = (forearm - forearm.dot(along) * along).normalized()
    palm = ahead.cross(along)
    if palm.x * fist.x > 0:
        palm = -palm
    rings = [[fist + k * along + a * ahead + p * palm for a, p in FIST] for k in (-FIST_HALF, FIST_HALF)]
    verts, faces, _ = loft(rings)
    faces += [(0, 1, 2, 3, 4, 5), (6, 7, 8, 9, 10, 11)]
    part(f'fist-{side}', verts, faces, M['skin'], inside=fist)
    base = fist - 0.03 * ahead + 0.046 * palm + 0.032 * along
    end = fist + 0.034 * ahead + 0.056 * palm + 0.046 * along
    way = (end - base).normalized()
    box(f'thumb-{side}', base.lerp(end, 0.5), [way, along, palm], ((end - base).length / 2, 0.015, 0.014),
        M['skin'], 0.75)
    hook = (0.5 * ahead + palm).normalized()
    for k, c in enumerate(CLAW_ROWS):
        root = fist + c * along + 0.036 * ahead + 0.044 * palm
        cone(f'claw-{side}-{k}', root, root + CLAW * hook - 0.008 * ahead, 0.009, M['claws'], n=3, phase=90,
             back=None)


def blade(name, root, along, edge, stations, tip, curve=0.0):
    along = along.normalized()
    edge = (edge - edge.dot(along) * along).normalized()
    flat = along.cross(edge)

    def centre(s, off=0.0):
        return root + s * along - (curve * s * s + off) * edge

    rings, path = [], []
    for s, to_edge, to_spine, t in stations:
        c = centre(s)
        across = (edge + 2 * curve * s * along).normalized()
        rings.append([c - to_spine * across, c + t * flat, c + to_edge * across, c - t * flat])
        path.append(c)
    verts, faces, _ = loft(rings)
    face_mats = [0 if k % 4 in (1, 2) else 1 for k in range(len(faces))]
    point = len(verts)
    verts.append(centre(tip[0], tip[1]))
    k = (len(stations) - 1) * 4
    faces += [(k + i, k + (i + 1) % 4, point) for i in range(4)]
    face_mats += [0, 0, 0, 0]
    path.append(verts[point])
    faces = wind(verts, faces, inside=nearest_on_polyline(path))
    faces += wind(verts, [(0, 1, 2, 3)], outward=-along)
    face_mats.append(1)
    part(name, verts, faces, [M['steel'], M['iron']], face_mats)
    guard = root - 0.008 * along
    quillon = [guard + 0.05 * edge + 0.012 * along, guard, guard - 0.05 * edge + 0.012 * along]
    bent_tube(f'{name}-guard', quillon, [0.011, 0.016, 0.011], M['trim'], n=4, phase=45, side=flat,
              start='cap', end='cap')
    tube(f'{name}-grip', root - 0.15 * along, root - 0.02 * along, [(0, 0.021), (1, 0.021)], M['leather'], n=5)
    cone(f'{name}-pommel', root - 0.14 * along, root - 0.195 * along, 0.03, M['trim'], n=5,
         back=root - 0.12 * along)
    return centre(tip[0], tip[1]), edge


KNIFE = [(0.0, 0.034, 0.024, 0.011), (0.09, 0.038, 0.012, 0.011), (0.12, 0.039, 0.025, 0.011),
         (0.2, 0.041, 0.014, 0.011), (0.23, 0.04, 0.024, 0.011), (0.31, 0.036, 0.02, 0.01),
         (0.37, 0.026, 0.007, 0.008)]
KNIFE_TIP = (0.44, 0.014)
DAGGER = [(0.0, 0.028, 0.02, 0.01), (0.06, 0.031, 0.02, 0.01), (0.12, 0.03, 0.018, 0.009),
          (0.18, 0.024, 0.014, 0.007), (0.225, 0.016, 0.009, 0.006)]
DAGGER_TIP = (0.27, 0.0)
DAGGER_CURVE = 1.6


def shoulder_at(sign):
    return lanky(hunched(V(sign * 0.25, 0.04, 0.72)))


def arms():
    for side, sign, fist, aim, edge, stations, tip, curve in (
        ('right', -1, R_FIST, R_BLADE, R_EDGE, KNIFE, KNIFE_TIP, 0.0),
        ('left', 1, L_FIST, L_BLADE, L_EDGE, DAGGER, DAGGER_TIP, DAGGER_CURVE),
    ):
        shoulder = shoulder_at(sign)
        pole = shoulder + V(sign * 0.35, 0.15, -0.15)
        grip = arm(side, shoulder, fist, pole, aim.normalized())
        with bone(f'hand_{side[0]}'):
            point, toward = blade(f'blade-{side}', fist + 0.065 * grip, grip, edge, stations, tip, curve)
        hold(side[0], fist, point, point + 0.1 * toward)


CLIPS = fit({
    'move': ('run', {'seconds': 0.43, 'heavy': 0.7, 'stride': 0.3, 'lift': 0.25, 'lean': 6.0, 'carry': 'pump'}),
    'attack': ('thrust', {'out': 20.0, 'wide': 0.2}),
    'cast': ('lunge', {'reach': 1.0, 'rise': 10.0, 'wide': 0.4}),
    'stun': ('dazed', {'droop': 0.4}),
    'death': ('knees', {'lay': 0.12}),
}, between=True)


def build(bandolier=None, hands=None, belt=None):
    reset()
    make_materials()
    legs()
    before = set(bpy.context.scene.objects)
    torso()
    fittings()
    harness()
    cape()
    if bandolier is not None:
        bandolier()
    hunch(new_objects(before))
    stretch(bpy.context.scene.objects)
    if belt is not None:
        belt()
    neck()
    head()
    if hands is None:
        arms()
    else:
        hands()
    return Rig(clips=CLIPS)


def main():
    finish('grishnakh', rig=build())


if __name__ == '__main__':
    main()
