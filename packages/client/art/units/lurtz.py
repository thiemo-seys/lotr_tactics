import importlib
import math
import os
import sys
from itertools import pairwise

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from clips import fit
from kit import (
    BOOTS,
    LEATHER,
    V,
    bone,
    box,
    cone,
    ellipse,
    finish,
    frame,
    loft,
    material,
    nearest_on_polyline,
    part,
    reset,
    segment,
    team_material,
    trim_material,
    tube,
)
from rig import Rig, hold, joint

gorbag = importlib.import_module('gorbag')
on_front, edge_z, outline = gorbag.on_front, gorbag.edge_z, gorbag.outline

SKIN = 0x30261F
JERKIN = 0x2B2522
IRON = 0x7A7F86
YEW = 0x93683F
BOW = 0x1A1A1A
BOW_BACK = 0x2C2B2A
PLATE = 0x3A3A36
FEATHER = 0xB3AC9E
WHITE = 0xE4E0D6
GLARE = 0xC4A857
TEETH = 0xB8AA86
STRAP = 0x3B2C22

M = {}


def make_materials():
    M.update(
        team=team_material(),
        skin=material('skin', SKIN, roughness=0.85),
        jerkin=material('jerkin', JERKIN, roughness=0.85),
        leather=material('leather', LEATHER, roughness=0.85),
        strap=material('strap', STRAP, roughness=0.85),
        boots=material('boots', BOOTS, roughness=0.9),
        iron=material('iron', IRON, roughness=0.55, metallic=0.1),
        wood=material('wood', YEW, roughness=0.7),
        bow=material('bow', BOW, roughness=0.45),
        bow_back=material('bow-back', BOW_BACK, roughness=0.45),
        plate=material('plate', PLATE, roughness=0.45, metallic=0.12),
        feather=material('feather', FEATHER, roughness=0.9),
        white=material('white', WHITE, roughness=0.5),
        eyes=material('eyes', GLARE, roughness=0.5),
        teeth=material('teeth', TEETH, roughness=0.6),
        trim=trim_material(),
    )


def new_objects(before):
    return [o for o in bpy.context.scene.objects if o not in before]


def surface(objects):
    verts, polys = [], []
    for obj in objects:
        base = len(verts)
        verts += [v.co.copy() for v in obj.data.vertices]
        polys += [[base + i for i in p.vertices] for p in obj.data.polygons]
    return BVHTree.FromPolygons(verts, polys)


def landed(tree, start, way, lift):
    way = Vector(way).normalized()
    at, normal, _, _ = tree.ray_cast(Vector(start), way)
    if at is None:
        raise ValueError(f'nothing along {tuple(way)} from {tuple(start)}')
    if normal.dot(way) > 0:
        normal = -normal
    return at + lift * normal


HIPS_YAW = -10
TWIST = -22
TWIST_FROM, TWIST_SPAN = 0.62, 0.3
LEAN = 5
PIVOT = V(0, 0, 0.62)


def smooth(t):
    t = min(max(t, 0.0), 1.0)
    return t * t * (3 - 2 * t)


def yaw(degrees):
    return Matrix.Rotation(math.radians(degrees), 3, 'Z')


def posed(p):
    p = Vector(p)
    s = smooth((p.z - TWIST_FROM) / TWIST_SPAN)
    p = yaw(HIPS_YAW + TWIST * s) @ p
    return PIVOT + Matrix.Rotation(math.radians(LEAN * s), 3, 'X') @ (p - PIVOT)


def pose(objects):
    for obj in objects:
        for v in obj.data.vertices:
            v.co = posed(v.co)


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


HIP_Z = 0.62
THIGH, SHIN = 0.28, 0.27
LEGS = {
    'right': (V(-0.1, 0.01, HIP_Z), V(-0.18, 0.13, 0.1), -34),
    'left': (V(0.1, -0.01, HIP_Z), V(0.18, -0.1, 0.1), 22),
}

SOLE = [
    (0.0, [(0.094, -0.022), (0.082, 0.09), (0.064, -0.184)]),
    (0.026, [(0.095, -0.02), (0.083, 0.089), (0.065, -0.182)]),
]
BOOT_RINGS = [
    (0.022, [(0.088, -0.02), (0.075, 0.083), (0.058, -0.174)]),
    (0.075, [(0.09, -0.008), (0.078, 0.08), (0.054, -0.13)]),
    (0.165, [(0.078, 0.0), (0.07, 0.07), (0.062, -0.05)]),
]
THIGH_TUBE = [(-0.02, 0.102), (1.06, 0.08)]
SHIN_TUBE = [(-0.04, 0.084), (1.02, 0.068)]
BOOT_CUFF = [(-0.05, 0.092), (0.12, 0.097)]
WRAPS = [(0.5, 0.6)]


def boot(name, ankle, foot_yaw):
    turn = yaw(foot_yaw)
    at = V(ankle.x, ankle.y, 0)

    def rings(levels):
        return [[at + turn @ V(x, y, z) for x, y in outline(*ring)] for z, ring in levels]

    verts, faces, _ = loft(rings(SOLE))
    faces.append(tuple(range(6)))
    part(f'sole-{name}', verts, faces, M['strap'], inside=at + V(0, 0, 0.013))
    verts, faces, _ = loft(rings(BOOT_RINGS))
    part(f'boot-{name}', verts, faces, M['boots'], inside=at + V(0, 0, 0.08))


def shin_radius(t):
    (t0, r0), (t1, r1) = SHIN_TUBE
    return r0 + (r1 - r0) * (t - t0) / (t1 - t0)


def legs():
    for side, (hip, ankle, foot_yaw) in LEGS.items():
        s = side[0]
        hip = posed(hip)
        ahead = yaw(foot_yaw) @ V(0, -1, 0)
        knee = bend(hip, ankle, THIGH, SHIN, (hip + ankle) / 2 + 0.3 * ahead)
        with bone(f'thigh_{s}'):
            tube(f'thigh-{side}', hip + V(0, 0, 0.05), knee, THIGH_TUBE, M['leather'], n=8, phase=22.5)
        with bone(f'shin_{s}'):
            tube(f'shin-{side}', knee, ankle, SHIN_TUBE, M['boots'], n=8)
            tube(f'cuff-{side}', knee, ankle, BOOT_CUFF, M['boots'], n=8, phase=22.5)
            for k, (a, b) in enumerate(WRAPS):
                tube(f'wrap-{side}-{k}', knee, ankle, [(t, shin_radius(t) + 0.006) for t in (a, b)], M['strap'],
                     n=8)
        with bone(f'foot_{s}'):
            boot(side, ankle, foot_yaw)
        joint(f'hip_{s}', hip)
        joint(f'knee_{s}', knee)
        joint(f'ankle_{s}', ankle)
        joint(f'toe_{s}', V(ankle.x, ankle.y, 0) + yaw(foot_yaw) @ V(0, -0.15, 0.03))


INSIDE_BELT = (0.64, 0.184, 0.14, 0.004)
N_BODY = 12
BREECHES = [(0.45, 0.206, 0.166, 0.012), (0.61, 0.194, 0.15, 0.008)]
BELT = [(0.592, 0.204, 0.158, 0.006), (0.676, 0.202, 0.156, 0.004)]
CHEST = [
    INSIDE_BELT + (0.0,),
    (0.7, 0.198, 0.15, 0.0, 0.008),
    (0.78, 0.24, 0.17, -0.004, 0.014),
    (0.86, 0.268, 0.18, -0.005, 0.016),
    (0.93, 0.264, 0.168, 0.004, 0.01),
    (0.975, 0.2, 0.138, 0.01, 0.0),
    (1.0, 0.112, 0.096, 0.014, 0.0),
]
UNDER_CAPE = {2: {4, 5, 6, 7}, 3: {4, 5, 6, 7}, 4: {4, 5, 6, 7}, 5: set(range(N_BODY))}


def body_ring(z, rx, ry, cy, keel=0.0):
    ring = ellipse(0, cy, z, rx, ry, N_BODY, -90)
    ring[0].y -= keel
    for i in (1, N_BODY - 1):
        ring[i].y -= 0.45 * keel
    return ring


POUCH = V(-0.192, -0.06, 0.585)
POUCH_OUT = V(-0.82, -0.57, 0.0)


def pouch():
    out = POUCH_OUT.normalized()
    across = V(0, 0, 1).cross(out).normalized()
    box('pouch', POUCH, [V(0, 0, -1), across, out], (0.048, 0.042, 0.024), M['leather'], 0.82)
    box('pouch-flap', POUCH + V(0, 0, 0.03) + 0.014 * out, [V(0, 0, -1), across, out], (0.02, 0.045, 0.014),
        M['strap'], 0.9)


def torso(hauberk=None):
    def inside(c):
        return V(0, 0.005, min(max(c.z, 0.47), 0.95))

    with bone('hips'):
        if hauberk is None:
            verts, faces, _ = loft([body_ring(*level) for level in BREECHES])
            part('breeches', verts, faces, M['jerkin'], inside=inside)
        else:
            hauberk()
        verts, faces, _ = loft([body_ring(*level) for level in BELT])
        part('belt', verts, faces, M['leather'], inside=inside)
        axes = [V(0, -1, 0), V(1, 0, 0), V(0, 0, 1)]
        box('buckle', V(0, -0.158, 0.634), axes, (0.012, 0.034, 0.036), M['trim'], 0.75)
        belt_end = [V(0.04, -0.163, 0.646), V(0.068, -0.162, 0.646), V(0.064, -0.164, 0.588), V(0.044, -0.165, 0.582)]
        part('belt-end', belt_end, [(0, 1, 2, 3)], M['strap'], outward=V(0, -1, 0))
        pouch()
    with bone('spine'):
        verts, faces, bands = loft([body_ring(*level) for level in CHEST])
        kept = [f for f, b in zip(faces, bands) if (f[0] % N_BODY) not in UNDER_CAPE.get(b, ())]
        chest = part('chest-plate', verts, kept, M['plate'], inside=inside)
        strap(chest)
    z, rx, ry, cy = INSIDE_BELT
    joint('pelvis', PIVOT)
    joint('waist', V(0, cy, z))


STRAP_LINE = [(-0.13, 0.94), (-0.085, 0.89), (-0.02, 0.82), (0.05, 0.745), (0.12, 0.67)]
STRAP_WIDTH = 0.024
CHEST_RIVETS = [(-0.05, 0.88), (0.05, 0.9), (0.0, 0.73)]


def strap(chest):
    tree = surface([chest])
    rows = []
    for k, (x, z) in enumerate(STRAP_LINE):
        a, b = STRAP_LINE[max(k - 1, 0)], STRAP_LINE[min(k + 1, len(STRAP_LINE) - 1)]
        across = V(b[1] - a[1], 0, a[0] - b[0]).normalized() * STRAP_WIDTH
        rows.append([landed(tree, V(x + s * across.x, -1, z + s * across.z), V(0, 1, 0), 0.005) for s in (-1, 1)])
    verts, faces, _ = loft(rows, closed=False)
    part('strap', verts, faces, M['leather'], outward=V(0, -1, 0))
    for k, (x, z) in enumerate(CHEST_RIVETS):
        at = landed(tree, V(x, -1, z), V(0, 1, 0), 0.0)
        cone(f'chest-rivet-{k}', at + V(0, 0.004, 0), at - V(0, 0.01, 0), 0.01, M['trim'], n=3, phase=90, back=None)


HAND_PALM = [(-0.17, -0.5), (0.17, -0.5), (0.25, -0.1), (0.24, 0.08), (-0.24, 0.1), (-0.26, -0.12)]
HAND_FINGERS = [
    (-0.18, 0.052, 0.34, 10), (-0.06, 0.054, 0.42, 3), (0.06, 0.054, 0.4, -3), (0.18, 0.05, 0.3, -11),
]
HAND_THUMB = [(-0.25, -0.18), (-0.24, 0.02), (-0.4, 0.2), (-0.46, 0.1)]


def white_hand(name, tree, centre, size, facing):
    def at(u, v):
        x, z = centre[0] - facing * size * u, centre[1] + size * v
        return landed(tree, V(x, facing, z), V(0, -facing, 0), 0.005)

    verts = [at(u, v) for u, v in HAND_PALM]
    faces = [(0, 1, 2, 5), (5, 2, 3, 4)]
    for u, w, length, splay in HAND_FINGERS:
        a = math.radians(splay)
        along = (-math.sin(a), math.cos(a))
        base = len(verts)
        tip = (u + length * along[0], 0.08 + length * along[1])
        middle = (u + 0.55 * length * along[0], 0.08 + 0.55 * length * along[1])
        verts += [at(u - w, 0.08), at(u + w, 0.08), at(middle[0] + 0.9 * w, middle[1]),
                  at(middle[0] - 0.9 * w, middle[1]), at(*tip)]
        faces += [(base, base + 1, base + 2, base + 3), (base + 3, base + 2, base + 4)]
    base = len(verts)
    verts += [at(u, v) for u, v in HAND_THUMB]
    faces.append((base, base + 1, base + 2, base + 3))
    part(name, verts, faces, M['white'], outward=V(0, facing, 0))


CAPE_SPAN = 290.0, 610.0
N_CAPE = 13


def arc(rx, ry, cy, heights, fold=0.0, n=N_CAPE):
    start, end = CAPE_SPAN
    points = []
    for i in range(n):
        a = start + (end - start) * i / (n - 1)
        d = abs(a - 450.0)
        z = heights[-1][1]
        for (d0, z0), (d1, z1) in pairwise(heights):
            if d0 <= d <= d1:
                z = z0 + (z1 - z0) * (d - d0) / (d1 - d0)
        f = 1 + (fold / ry if i % 2 else -0.3 * fold / ry)
        r = math.radians(a)
        points.append(V(f * rx * math.cos(r), cy + f * ry * math.sin(r), z))
    return points


CAPE_RAGS = [0.06, 0.1, 0.075, 0.125, 0.085, 0.11, 0.13, 0.09, 0.12, 0.08, 0.1, 0.065]


def cape():
    with bone('spine'):
        rags()


def rags():
    rings = [
        arc(0.118, 0.108, 0.012, [(0, 1.035), (160, 0.995)]),
        arc(0.282, 0.198, 0.008, [(0, 0.975), (90, 0.955), (160, 0.945)], fold=0.004),
        arc(0.296, 0.2, 0.01, [(0, 0.9), (90, 0.905), (160, 0.885)], fold=0.009),
        arc(0.3, 0.205, 0.014, [(0, 0.8), (55, 0.81), (95, 0.85), (160, 0.79)], fold=0.016),
        arc(0.302, 0.215, 0.022, [(0, 0.67), (55, 0.7), (95, 0.78), (160, 0.72)], fold=0.028),
    ]
    verts, faces, _ = loft(rings, closed=False)
    hem = len(verts) - N_CAPE
    for i, drop in enumerate(CAPE_RAGS):
        mid = verts[hem + i].lerp(verts[hem + i + 1], 0.4 + 0.2 * (i % 2))
        out = V(mid.x, mid.y, 0).normalized()
        verts.append(mid + 0.014 * out - V(0, 0, drop))
        faces.append((hem + i, hem + i + 1, len(verts) - 1))
    cloth = part('cape', verts, faces, M['team'], inside=lambda c: V(0, 0.01, min(c.z, 0.95) - 0.1))
    white_hand('white-hand-back', surface([cloth]), (0.045, 0.915), 0.1, 1)


FLAP_COLUMNS = (-0.155, -0.105, -0.052, 0.0, 0.052, 0.105, 0.155)
FLAP_FOLD = 0.008
FLAPS = {
    'front': (-0.125, -1, (0.39, 0.355, 0.375, 0.345, 0.38, 0.35, 0.385), (0.07, 0.11, 0.06, 0.1, 0.075, 0.09)),
    'back': (0.13, 1, (0.36, 0.39, 0.35, 0.385, 0.355, 0.38, 0.37), (0.08, 0.06, 0.1, 0.07, 0.11, 0.06)),
}


def kilt():
    with bone('hips'):
        flaps()


def flaps():
    for name, (top_y, sign, hems, tongues) in FLAPS.items():
        def fold(k):
            return sign * (FLAP_FOLD if k % 2 else 0.0)

        top = [V(x, top_y - sign * 0.04 * smooth((abs(x) - 0.07) / 0.09), 0.64) for x in FLAP_COLUMNS]
        mid = [V(0.98 * x, top_y + sign * 0.05 + fold(k), 0.5) for k, x in enumerate(FLAP_COLUMNS)]
        bottom = [V(0.93 * x, top_y + sign * 0.068 + 1.4 * fold(k), z)
                  for k, (x, z) in enumerate(zip(FLAP_COLUMNS, hems))]
        verts, faces, _ = loft([top, mid, bottom], closed=False)
        n = len(FLAP_COLUMNS)
        for k, drop in enumerate(tongues):
            a, b = verts[2 * n + k], verts[2 * n + k + 1]
            verts.append(a.lerp(b, 0.5) + V(0, sign * 0.006, -drop))
            faces.append((2 * n + k, 2 * n + k + 1, len(verts) - 1))
        cloth = part(f'kilt-{name}', verts, faces, M['team'], outward=V(0, sign, 0))
        if name == 'front':
            white_hand('white-hand', surface([cloth]), (0.0, 0.535), 0.11, -1)


QUIVER_FOOT, QUIVER_TOP = V(-0.002, 0.313, 0.62), V(-0.152, 0.263, 1.08)
ARROWS = [(0.03, 0.0, 0.15, 0.16), (-0.026, 0.02, -0.12, 0.14), (-0.006, -0.032, -0.03, 0.17),
          (0.012, 0.032, 0.07, 0.13), (0.026, -0.024, 0.11, 0.15)]


def quiver():
    with bone('spine'):
        arrows()
    joint('quiver_mouth', QUIVER_TOP)
    joint('quiver_foot', QUIVER_FOOT)


def arrows():
    foot, top = QUIVER_FOOT, QUIVER_TOP
    along = (top - foot).normalized()
    tube('quiver', foot, top, [(0, 0.046), (0.5, 0.054), (1, 0.06)], M['leather'], n=6)
    for name, (a, b) in (('quiver-band-foot', (0.08, 0.16)), ('quiver-band-mouth', (0.84, 0.92))):
        tube(name, foot, top, [(t, 0.053 + 0.014 * t) for t in (a, b)], M['trim'], n=6)
    ring = segment(foot, top, [(0, 0.046)], 6)[0]
    part('quiver-foot', ring + [foot - 0.03 * along], [(i, (i + 1) % 6, 6) for i in range(6)], M['strap'],
         inside=foot)
    ring = segment(foot, top, [(1, 0.06)], 6)[0]
    part('quiver-mouth', ring + [top + 0.02 * along], [(i, (i + 1) % 6, 6) for i in range(6)], M['jerkin'],
         inside=top)
    across, other = frame(along)
    for k, (du, dv, tilt, length) in enumerate(ARROWS):
        base = top + du * across + dv * other
        up = (along + tilt * across + 0.5 * tilt * other).normalized()
        fletching(f'fletching-{k}', base, up, length, 0.024)


def fletching(name, base, up, length, width):
    a, b = frame(up)
    verts, faces = [], []
    for w in (a, b):
        n = len(verts)
        middle = base + 0.4 * length * up
        verts += [base + 0.15 * length * up, middle + width * w, base + length * up, middle - width * w]
        faces.append((n, n + 1, n + 2, n + 3))
    part(name, verts, faces, M['feather'])


HEAD = V(0.0, -0.06, 1.015)
HEAD_SCALE = 1.1
HEAD_YAW = 52
TOP = (0, 0.025, 0.388)
SKULL_CENTRE = (0, -0.01, 0.17)
SKULL_BASE = (0, -0.05, -0.012)

SKULL = [
    (0.0, [(0, -0.168), (0.05, -0.163), (0.092, -0.135), (0.118, -0.075), (0.118, -0.01), (0.084, 0.04),
           (0, 0.055)]),
    (0.035, [(0, -0.202), (0.06, -0.196), (0.116, -0.16), (0.143, -0.085), (0.142, 0.0), (0.1, 0.07),
             (0, 0.088)]),
    (0.08, [(0, -0.209), (0.062, -0.201), (0.122, -0.163), (0.152, -0.08), (0.152, 0.012), (0.112, 0.095),
            (0, 0.115)]),
    (0.125, [(0, -0.203), (0.06, -0.197), (0.132, -0.16), (0.158, -0.075), (0.156, 0.02), (0.118, 0.106),
             (0, 0.13)]),
    (0.165, [(0, -0.186), (0.055, -0.178), (0.12, -0.152), (0.151, -0.07), (0.153, 0.026), (0.12, 0.112),
             (0, 0.138)]),
    (0.215, [(0, -0.15), (0.055, -0.147), (0.108, -0.125), (0.141, -0.058), (0.146, 0.032), (0.116, 0.113),
             (0, 0.14)]),
    (0.27, [(0, -0.11), (0.052, -0.106), (0.1, -0.089), (0.133, -0.04), (0.136, 0.038), (0.108, 0.106),
            (0, 0.132)]),
    (0.325, [(0, -0.064), (0.044, -0.061), (0.085, -0.048), (0.11, -0.01), (0.112, 0.044), (0.09, 0.092),
             (0, 0.11)]),
    (0.366, [(0, -0.022), (0.03, -0.02), (0.055, -0.01), (0.07, 0.012), (0.07, 0.044), (0.056, 0.07),
             (0, 0.08)]),
]


def h(x, y, z):
    return HEAD + HEAD_SCALE * V(x, y, z)


def head_point(x, y, z):
    return HEAD + yaw(HEAD_YAW) @ (HEAD_SCALE * V(x, y, z))


def head(helm=None):
    before = set(bpy.context.scene.objects)
    with bone('head'):
        features(helm)
    joint('neck', HEAD + V(0, 0.03, 0.08))
    joint('crown', h(*TOP))
    turn = Matrix.Translation(HEAD) @ yaw(HEAD_YAW).to_4x4() @ Matrix.Translation(-HEAD)
    for obj in new_objects(before):
        obj.data.transform(turn)


def head_ring(z, half):
    left = [h(x, y, z) for x, y in half]
    right = [h(-x, y, z) for x, y in reversed(half[1:-1])]
    return left + right


def skull():
    rings = [head_ring(z, half) for z, half in SKULL]
    n = len(rings[0])
    verts, faces, _ = loft(rings)
    top, last = len(verts), (len(rings) - 1) * n
    verts += [h(*TOP), h(*SKULL_BASE)]
    faces += [(last + i, last + (i + 1) % n, top) for i in range(n)]
    faces += [((i + 1) % n, i, top + 1) for i in range(n)]
    return part('skull', verts, faces, M['skin'], inside=h(*SKULL_CENTRE))


def on_face(tris, x, z, lift):
    p = h(x, 0, z)
    return on_front(tris, p.x, p.z, lift)


BROW = [(0.138, 0.208, 0.19, 0.162, 0.012), (0.108, 0.224, 0.196, 0.16, 0.036),
        (0.056, 0.22, 0.19, 0.158, 0.042), (0.0, 0.206, 0.178, 0.162, 0.026)]


def brow(tris):
    sections = []
    for x, top, front, under, depth in BROW + [(-x, *rest) for x, *rest in reversed(BROW[:-1])]:
        sections.append([on_face(tris, x, top, -0.004), on_face(tris, x, front, depth),
                         on_face(tris, x, under, -0.004)])
    verts, faces, _ = loft(sections, closed=False)
    last = len(verts) - 3
    faces += [(0, 1, 2), (last, last + 1, last + 2)]
    return part('brow', verts, faces, M['skin'], inside=h(0, -0.1, 0.18))


NOSE = [(0.0, 0.165, 0.006), (0.0, 0.13, 0.02), (0.0, 0.1, 0.036), (0.0, 0.083, 0.024), (0.0, 0.072, 0.002),
        (0.022, 0.15, 0.002), (0.046, 0.108, 0.008), (0.052, 0.087, 0.018), (0.03, 0.078, 0.008)]
NOSE_FACES = [(0, 5, 1), (5, 6, 1), (1, 6, 2), (6, 7, 2), (2, 7, 3), (7, 8, 3), (3, 8, 4)]
NOSTRILS = {5}


def nose(tris):
    points = [on_face(tris, x, z, lift) for x, z, lift in NOSE]
    points += [on_face(tris, -x, z, lift) for x, z, lift in NOSE[5:]]

    def mirrored(face):
        return tuple(i if i < 5 else i + 4 for i in reversed(face))

    faces = NOSE_FACES + [mirrored(f) for f in NOSE_FACES]
    face_mats = [1 if k % len(NOSE_FACES) in NOSTRILS else 0 for k in range(len(faces))]
    part('nose', points, faces, [M['white'], M['jerkin']], face_mats, inside=h(0, -0.12, 0.11))


EYE = [(0.026, 0.141), (0.06, 0.156), (0.1, 0.153), (0.064, 0.135)]


def eyes(tris):
    for s in (-1, 1):
        corners = [on_face(tris, s * x, z, 0.016) for x, z in EYE]
        part(f'eye-{s}', corners, [(0, 1, 2, 3)], M['eyes'], outward=V(0, -1, 0))


MOUTH = [(0.086, 0.05), (0.05, 0.065), (0.016, 0.06), (-0.016, 0.066), (-0.052, 0.063), (-0.086, 0.052),
         (-0.05, 0.036), (0.0, 0.029), (0.05, 0.035)]
MOUTH_CENTRE = (0.0, 0.048)
LIP = 6
LOWER_TEETH = [(-0.058, 0.02), (-0.02, 0.013), (0.022, 0.017), (0.058, 0.022)]
UPPER_TEETH = [(-0.036, 0.015), (0.0, 0.011), (0.038, 0.015)]
TOOTH = 0.009


def mouth(tris):
    verts = [on_face(tris, x, z, 0.009) for x, z in [MOUTH_CENTRE] + MOUTH]
    n = len(MOUTH)
    part('mouth', verts, [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)], M['jerkin'], outward=V(0, -1, 0))
    upper, lower = MOUTH[:LIP], MOUTH[LIP - 1:] + MOUTH[:1]
    teeth = []
    for row, sign, edge in ((LOWER_TEETH, 1, lower), (UPPER_TEETH, -1, upper)):
        for x, size in row:
            base = edge_z(edge, x)
            teeth += [(x - TOOTH, base - sign * 0.004), (x + TOOTH, base - sign * 0.004), (x, base + sign * size)]
    verts = [on_face(tris, x, z, 0.012) for x, z in teeth]
    part('teeth', verts, [(3 * k, 3 * k + 1, 3 * k + 2) for k in range(len(teeth) // 3)], M['teeth'],
         outward=V(0, -1, 0))


EAR = ((0.146, -0.01, 0.15), (0.6, 0.72, 0.36), (0.8, -0.5, 0.2), 0.13,
       [(0.0, 0.04, -0.038), (0.04, 0.044, -0.036), (0.08, 0.032, -0.022), (0.11, 0.016, -0.01)])
EAR_CUP = 0.012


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


PAINT_PALM = [(0.014, 0.07), (0.035, 0.084), (0.08, 0.098), (0.125, 0.1), (0.145, 0.094)]
PAINT_COLUMNS = (-1, -0.5, 0.0, 0.5, 1)
PAINT_FINGERS = [
    ((-0.064, 0.145), (-0.1, 0.29), 0.024, 0.016),
    ((-0.022, 0.145), (-0.036, 0.345), 0.023, 0.017),
    ((0.022, 0.145), (0.031, 0.35), 0.023, 0.017),
    ((0.064, 0.145), (0.094, 0.3), 0.024, 0.016),
]
PAINT_THUMB = ((-0.078, 0.06), (-0.142, 0.135), 0.026, 0.017)
PAINT_LIFT = 0.007
PAINT_STEP = 0.032
HELMED_PAINT = 0.235


def brow_lines(x):
    rows = sorted(BROW)
    for (x0, *a), (x1, *b) in pairwise(rows):
        if x0 <= abs(x) <= x1:
            k = (abs(x) - x0) / (x1 - x0)
            return [p + (q - p) * k for p, q in zip(a[:3], b[:3])]
    return rows[-1][1:4]


def finger_stations(bx, bz, tx, tz):
    length = math.hypot(tx - bx, tz - bz)
    marks = sorted({0.0, 1.0} | {(z - bz) / (tz - bz) for z in brow_lines(bx) if bz < z < tz})
    stations = []
    for a, b in pairwise(marks):
        n = max(1, round((b - a) * length / PAINT_STEP))
        stations += [a + (b - a) * i / n for i in range(n)]
    return stations + [1.0]


def under_helm(finger, top):
    (bx, bz), (tx, tz), bw, tw = finger
    if top is None or tz <= top:
        return finger
    k = (top - bz) / (tz - bz)
    return (bx, bz), (bx + k * (tx - bx), top), bw, bw + k * (tw - bw)


def paint(tree, top=None):
    def at(x, z):
        p = h(x, 0, z)
        return landed(tree, V(p.x, -1.0, p.z), V(0, 1, 0), PAINT_LIFT)

    verts, faces = [], []
    rows = []
    for z, half in PAINT_PALM:
        rows.append([len(verts) + k for k in range(len(PAINT_COLUMNS))])
        verts += [at(f * half, z) for f in PAINT_COLUMNS]
    for upper, lower in pairwise(rows):
        faces += [(lower[k], lower[k + 1], upper[k + 1], upper[k]) for k in range(len(PAINT_COLUMNS) - 1)]
    for (bx, bz), (tx, tz), bw, tw in [under_helm(f, top) for f in PAINT_FINGERS] + [PAINT_THUMB]:
        along = Vector((tx - bx, tz - bz))
        across = Vector((-along.y, along.x)).normalized()
        ahead = along.normalized()
        previous = None
        stations = finger_stations(bx, bz, tx, tz)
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
    part('white-hand-face', verts, faces, M['white'], outward=V(0, -1, 0))


def features(helm=None):
    skin = skull()
    tris = gorbag.triangles([skin])
    ridge = brow(tris)
    face = gorbag.triangles([skin, ridge])
    nose(face)
    paint(surface([skin, ridge]), None if helm is None else HELMED_PAINT)
    eyes(face)
    mouth(face)
    ears()
    if helm is not None:
        helm()


NECK = [(0.0, 0.094), (1.0, 0.085)]


def neck():
    with bone('spine'):
        tube('neck', posed(V(0, 0.0, 0.88)), HEAD + V(0, 0.03, 0.1), NECK, M['skin'], n=8, phase=22.5)


AIM_YAW = 66
ELEVATION = 3
CANT = 6
NOCK = head_point(-0.19, -0.03, -0.01)
DRAW = 0.7
REST = 0.035
BOW_RADIUS = 0.92

STAVE = [(-48, 0, 0), (-45, 0.017, 0.015), (-40, 0.022, 0.02), (-32, 0.027, 0.025), (-24, 0.032, 0.029),
         (-16, 0.038, 0.033), (-10, 0.045, 0.037), (-6, 0.047, 0.038), (6, 0.047, 0.038), (10, 0.045, 0.037),
         (16, 0.038, 0.033), (24, 0.032, 0.029), (32, 0.027, 0.025), (40, 0.022, 0.02), (45, 0.017, 0.015),
         (48, 0, 0)]


def bow_axes():
    y, e, c = (math.radians(a) for a in (AIM_YAW, ELEVATION, CANT))
    aim = V(math.sin(y) * math.cos(e), -math.cos(y) * math.cos(e), math.sin(e))
    right = aim.cross(V(0, 0, 1)).normalized()
    upright = right.cross(aim)
    up = math.cos(c) * upright + math.sin(c) * right
    return aim, up, aim.cross(up)


def grip():
    aim, up, _ = bow_axes()
    return NOCK + DRAW * aim - REST * up


def on_stave(degrees):
    aim, up, _ = bow_axes()
    a = math.radians(degrees)
    out = math.sin(a) * up + math.cos(a) * aim
    return grip() - BOW_RADIUS * aim + BOW_RADIUS * out, out


STRING_END = 46
TIP_FLICK = 0.03


def bow():
    aim, up, _ = bow_axes()
    with bone('hand_l', follows=lambda p: 'string' if (p - NOCK).length < 0.02 else None):
        stave()
    with bone('arrow'):
        point = nocked()
    a = math.radians(STRING_END)
    back = (BOW_RADIUS - 0.012) * math.cos(a) - BOW_RADIUS
    top = grip() + (BOW_RADIUS - 0.012) * math.sin(a) * up + back * aim
    hold('l', grip(), top, grip() + aim)
    joint('nock', NOCK)
    joint('loose', grip() + REST * up + back * aim)
    joint('arrow_point', point)


def stave():
    aim, up, side = bow_axes()
    rings = []
    for degrees, t, w in STAVE[1:-1]:
        p, out = on_stave(degrees)
        rings.append([p + 0.7 * t * out, p + w * side, p - t * out, p - w * side])
    verts, faces, bands = loft(rings)
    grip_band = len(rings) // 2 - 1
    face_mats = [2 if b == grip_band else 3 if abs(b - grip_band) == 1 else (1 if k % 4 in (0, 3) else 0)
                 for k, b in enumerate(bands)]
    for (degrees, _, _), first in ((STAVE[0], 0), (STAVE[-1], 4 * (len(rings) - 1))):
        verts.append(on_stave(degrees)[0] + TIP_FLICK * aim)
        faces += [(first + i, first + (i + 1) % 4, len(verts) - 1) for i in range(4)]
        face_mats += [3, 3, 3, 3]
    path = [on_stave(d)[0] for d, _, _ in STAVE]
    part('bow', verts, faces, [M['bow'], M['bow_back'], M['leather'], M['trim']], face_mats,
         inside=nearest_on_polyline(path))

    for name, degrees in (('upper', STRING_END), ('lower', -STRING_END)):
        p, out = on_stave(degrees)
        tube(f'string-{name}', p - 0.012 * out, NOCK, [(0, 0.006), (1, 0.006)], M['feather'], n=3)


def nocked():
    aim, up, side = bow_axes()
    head = NOCK + (DRAW + 0.035) * aim
    tube('arrow', NOCK - 0.015 * aim, head + 0.01 * aim, [(0, 0.01), (1, 0.01)], M['wood'], n=3)
    ring = [head + 0.032 * side, head + 0.012 * up, head - 0.032 * side, head - 0.012 * up]
    barbs = [head + 0.042 * side - 0.03 * aim, head - 0.042 * side - 0.03 * aim]
    verts = ring + [head + 0.1 * aim, head + 0.012 * aim] + barbs
    faces = [(i, (i + 1) % 4, 4) for i in range(4)] + [(0, 1, 5), (1, 2, 5), (2, 3, 5), (3, 0, 5)]
    faces += [(0, 6, 1), (0, 3, 6), (2, 7, 1), (2, 3, 7)]
    part('arrowhead', verts, faces, M['iron'], inside=head + 0.03 * aim)
    for k, across in enumerate((up, side)):
        a, b = NOCK + 0.02 * aim, NOCK + 0.14 * aim
        verts = [a, b, b + 0.026 * across - 0.012 * aim, a + 0.036 * across, b - 0.026 * across - 0.012 * aim,
                 a - 0.036 * across]
        part(f'vane-{k}', verts, [(0, 1, 2, 3), (0, 5, 4, 1)], M['feather'])
    return head + 0.1 * aim


UPPER_ARM, FOREARM = 0.25, 0.245
SHOULDER = V(0.24, 0.0, 0.93)
UPPER = [(-0.12, 0.08), (0.25, 0.092), (0.62, 0.084), (1.08, 0.066)]
FOREARM_TUBE = [(-0.12, 0.066), (0.34, 0.076)]
BRACER = [(0.3, 0.081), (0.42, 0.085), (1.02, 0.071)]
BRACER_BANDS = [0, 1]
BRACER_STRAPS = [(0.74, 0.82)]
FIST = [(-0.05, -0.05), (0.028, -0.056), (0.054, -0.024), (0.05, 0.042), (0.018, 0.056), (-0.05, 0.05)]
FIST_HALF = 0.056
KNUCKLES = 0.008


def bracer_radius(t):
    (t0, r0), (t1, r1) = BRACER[-2:]
    return r0 + (r1 - r0) * (t - t0) / (t1 - t0)


def arm(side, shoulder, fist, pole, fist_up, bracer):
    s = side[0]
    reach = (fist - shoulder).normalized()
    elbow = bend(shoulder, fist - 0.055 * reach, UPPER_ARM, FOREARM, pole)
    wrist = fist - 0.055 * (fist - elbow).normalized()
    with bone(f'upper_arm_{s}'):
        tube(f'upper-arm-{side}', shoulder, elbow, UPPER, M['skin'], n=8)
    with bone(f'forearm_{s}'):
        tube(f'forearm-{side}', elbow, wrist, FOREARM_TUBE, M['skin'], n=8)
        tube(f'bracer-{side}', elbow, wrist, BRACER, [M['trim'], M[bracer]], BRACER_BANDS, n=8, phase=22.5)
        for k, (a, b) in enumerate(BRACER_STRAPS):
            tube(f'bracer-strap-{side}-{k}', elbow, wrist, [(t, bracer_radius(t) + 0.005) for t in (a, b)],
                 M['strap'], n=8, phase=22.5)
    ahead = (fist - elbow).normalized()
    up = (fist_up - fist_up.dot(ahead) * ahead).normalized()
    with bone(f'hand_{s}'):
        hand(side, fist, up, fist - elbow)
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', elbow)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', fist)


def hand(side, fist, grip_way, forearm):
    along = Vector(grip_way).normalized()
    ahead = (forearm - forearm.dot(along) * along).normalized()
    palm = ahead.cross(along)
    if palm.x * fist.x > 0:
        palm = -palm
    rings = [[fist + k * along + a * ahead + p * palm for a, p in FIST] for k in (-FIST_HALF, FIST_HALF)]
    verts, faces, _ = loft(rings)
    faces += [(0, 1, 2, 3, 4, 5), (6, 7, 8, 9, 10, 11)]
    part(f'fist-{side}', verts, faces, M['skin'], inside=fist)
    knuckles = fist + 0.05 * ahead + 0.012 * palm
    box(f'knuckles-{side}', knuckles, [ahead, along, palm], (KNUCKLES, 0.95 * FIST_HALF, 0.03), M['skin'], 0.7)
    base = fist - 0.032 * ahead + 0.048 * palm + 0.03 * along
    end = fist + 0.036 * ahead + 0.058 * palm + 0.044 * along
    way = (end - base).normalized()
    box(f'thumb-{side}', base.lerp(end, 0.5), [way, along, palm], ((end - base).length / 2, 0.016, 0.015),
        M['skin'], 0.75)


def arms():
    aim, up, _ = bow_axes()
    right_of_aim = aim.cross(V(0, 0, 1)).normalized()
    left, right = posed(SHOULDER), posed(V(-SHOULDER.x, SHOULDER.y, SHOULDER.z))
    arm('left', left, grip(), (left + grip()) / 2 + V(0.12, 0.08, -0.3), up, 'leather')
    fist = NOCK - 0.03 * aim + 0.03 * right_of_aim - 0.01 * up
    arm('right', right, fist, NOCK - 0.4 * aim + V(0, 0, 0.15), up, 'iron')


CLIPS = fit({
    'move': ('run', {'hand': 'l', 'seconds': 0.43, 'heavy': 0.7, 'stride': 0.3, 'lift': 0.25, 'lean': 6.0,
                     'carry': 'steady'}),
    'attack': ('shot', {'drawn': True, 'wide': 0.3}),
    'cast': ('shot', {'wide': 0.3}),
    'stun': ('dazed', {'hand': 'l', 'low': 0.8, 'droop': 0.5, 'off_back': 0.0}),
    'death': ('knees', {'hand': 'l', 'dropped': True}),
}, bow='l')
BONES = {'string': ('hand_l', 'nock', 'loose'), 'arrow': ('hand_l', 'nock', 'arrow_point')}


def build(sword=None, helm=None, hauberk=None):
    reset()
    make_materials()
    legs()
    before = set(bpy.context.scene.objects)
    torso(hauberk)
    cape()
    kilt()
    pose(new_objects(before))
    quiver()
    neck()
    head(helm)
    bow()
    arms()
    if sword is not None:
        sword()
    return Rig(bones=BONES, clips=CLIPS)


def main():
    finish('lurtz', rig=build())


if __name__ == '__main__':
    main()
