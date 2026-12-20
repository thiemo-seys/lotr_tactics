import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from clips import fit, hanging, resting, robed
from kit import (
    BOOTS,
    EYES,
    LEATHER,
    WOOD,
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
    mirror,
    nearest_on_polyline,
    part,
    reset,
    strand,
    team_material,
    trim_material,
    tube,
)
from rig import Rig, hold, joint

CLOAK = 0x6C6862
ROBE = 0x8E897F
HAIR = 0xDCD8CF
SKIN = 0xD8A88C
LIGHT = 0xEDEDE8
HATBAND = 0x3D3631
LINING = 0x46423D
SOLE = 0x261E19

M = {}


def make_materials(colours=None):
    colour = {'cloak': CLOAK, 'lining': LINING, 'robe': ROBE, 'hair': HAIR, 'wood': WOOD, **(colours or {})}
    M.update(
        team=team_material(),
        cloak=material('cloak', colour['cloak'], roughness=0.9),
        lining=material('lining', colour['lining'], roughness=0.95),
        robe=material('robe', colour['robe'], roughness=0.9),
        hair=material('hair', colour['hair'], roughness=0.9),
        skin=material('skin', SKIN, roughness=0.85),
        eyes=material('eyes', EYES, roughness=0.6),
        boots=material('boots', BOOTS, roughness=0.9),
        sole=material('sole', SOLE, roughness=0.95),
        leather=material('leather', LEATHER, roughness=0.85),
        hatband=material('hatband', HATBAND, roughness=0.9),
        wood=material('wood', colour['wood'], roughness=0.85),
        light=material('light', LIGHT, roughness=0.6, emission=LIGHT, emission_strength=1.0),
        trim=trim_material(),
    )


STOOP_FROM, STOOP_TO, STOOP = 0.62, 1.12, 0.07


def stoop_shift(z, amount=STOOP):
    t = min(max((z - STOOP_FROM) / (STOOP_TO - STOOP_FROM), 0.0), 1.0)
    return amount * t * t


def stoop(objects, amount=STOOP):
    for obj in objects:
        for v in obj.data.vertices:
            v.co.y -= stoop_shift(v.co.z, amount)


def carry(objects, offset):
    for obj in objects:
        obj.data.transform(Matrix.Translation(offset))


def made_since(built):
    return [o for o in bpy.context.scene.objects if o not in built]


def front_triangles(rings, closed=True):
    triangles = []
    for low, high in zip(rings, rings[1:]):
        n = len(low)
        for i in range(n if closed else n - 1):
            j = (i + 1) % n
            a, b, c, d = low[i], low[j], high[j], high[i]
            if a.y + b.y + c.y + d.y < 0:
                triangles += [(a, b, c), (a, c, d), (a, b, d), (b, c, d)]
    return triangles


def surface_y(triangles, x, z):
    best = None
    for a, b, c in triangles:
        det = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z)
        if abs(det) < 1e-12:
            continue
        u = ((x - a.x) * (c.z - a.z) - (c.x - a.x) * (z - a.z)) / det
        v = ((b.x - a.x) * (z - a.z) - (x - a.x) * (b.z - a.z)) / det
        if u >= -1e-9 and v >= -1e-9 and u + v <= 1 + 1e-9:
            y = a.y + u * (b.y - a.y) + v * (c.y - a.y)
            best = y if best is None else min(best, y)
    return best


def on_front(triangles, x, z, lift):
    y = surface_y(triangles, x, z)
    if y is None:
        raise ValueError(f'nothing in front at ({x}, {z})')
    return V(x, y - lift, z)


def back_triangles(rings, closed=True):
    return front_triangles([[V(p.x, -p.y, p.z) for p in ring] for ring in rings], closed)


HUNG_SAMPLES = 6


def backmost_y(surfaces, x, z):
    return -min(y for y in (surface_y(t, x, z) for t in surfaces) if y is not None)


def across_row(row):
    for (x0, z0), (x1, z1) in zip(row, row[1:]):
        for i in range(HUNG_SAMPLES + 1):
            t = i / HUNG_SAMPLES
            yield x0 + t * (x1 - x0), z0 + t * (z1 - z0)


def hung_behind(surfaces, rows, lift):
    hung = []
    for row in rows:
        y = lift + max(backmost_y(surfaces, x, z) for x, z in across_row(row))
        if hung:
            y = max(y, hung[-1][0].y)
        hung.append([V(x, y, z) for x, z in row])
    return hung


RIGHT_ANKLE, RIGHT_YAW = V(-0.10, -0.15, 0.10), -12
LEFT_ANKLE, LEFT_YAW = V(0.105, -0.135, 0.10), 10
BOOT_RINGS = [
    (0.0, [(0.074, -0.02), (0.064, 0.07), (0.058, -0.142)]),
    (0.024, [(0.075, -0.018), (0.065, 0.07), (0.059, -0.138)]),
    (0.064, [(0.074, -0.01), (0.064, 0.07), (0.054, -0.106)]),
    (0.14, [(0.068, 0.0), (0.06, 0.066), (0.054, -0.05)]),
]
SOLE_BAND = 0
HIP_X, HIP_Z, KNEE_AHEAD = 0.09, 0.64, 0.025


def boot(name, ankle, yaw):
    s = 'r' if ankle.x < 0 else 'l'
    turn = Matrix.Rotation(math.radians(yaw), 3, 'Z')
    at = V(ankle.x, ankle.y, 0)
    rings = []
    for z, (side, heel, toe) in BOOT_RINGS:
        outline = [side, heel, (-heel[0], heel[1]), (-side[0], side[1]), (-toe[0], toe[1]), toe]
        rings.append([at + turn @ V(x, y, z) for x, y in outline])
    verts, faces, bands = loft(rings)
    face_mats = [1 if b == SOLE_BAND else 0 for b in bands]
    with bone(f'foot_{s}'):
        part(name, verts, faces, [M['boots'], M['sole']], face_mats, inside=at + V(0, 0, 0.07))
    hip = V(math.copysign(HIP_X, ankle.x), 0.0, HIP_Z)
    joint(f'hip_{s}', hip)
    joint(f'knee_{s}', hip.lerp(ankle, 0.5) + KNEE_AHEAD * (turn @ V(0, -1, 0)))
    joint(f'ankle_{s}', ankle)
    joint(f'toe_{s}', at + turn @ V(0, -0.125, 0.025))


BELT = [(0.70, 0.188, 0.16, 0.0), (0.78, 0.198, 0.168, 0.0)]
N_BELT = 12
BUCKLE = 232
POUCH = 196
CHEST = [(0.712, 0.178, 0.15, 0.0), (0.88, 0.21, 0.162, 0.006), (1.03, 0.215, 0.152, 0.01)]
N_CHEST = 8
PELVIS, WAIST = V(0, 0.0, 0.64), V(0, 0.1, 0.75)

N_ROBE = 14
SKIRT = [
    (0.72, 0.17, 0.145, 0.0, 0.0),
    (0.5, 0.204, 0.177, 0.006, 0.009),
    (0.27, 0.226, 0.2, 0.012, 0.014),
]
HEM = [
    (0.36, 0.232, 0.205, 0.012, 0.014),
    (0.12, 0.258, 0.233, 0.017, 0.022),
    (0.0, 0.272, 0.248, 0.02, 0.026),
]
HEM_SCALLOP = 0.014
ROBE_TOP, ROBE_FOOT = V(0, 0.012, 0.36), V(0, 0.02, 0.0)


def pleated(z, rx, ry, cy, pleat, scallop=0.0):
    ring = []
    for i in range(N_ROBE):
        a = math.tau * i / N_ROBE
        k = pleat if i % 2 else -0.3 * pleat
        lift = 0.0 if i % 2 else scallop
        ring.append(V((rx + k) * math.cos(a), cy + (ry + k) * math.sin(a), z + lift))
    return ring


def on_belt(degrees, out=0.0):
    (z0, rx0, ry0, _), (z1, rx1, ry1, _) = BELT
    a = math.radians(degrees)
    rx, ry = (rx0 + rx1) / 2, (ry0 + ry1) / 2
    normal = V(math.cos(a) / rx, math.sin(a) / ry, 0).normalized()
    return V(rx * math.cos(a), ry * math.sin(a), (z0 + z1) / 2) + out * normal, normal


def robe():
    with bone('hips'):
        belt()
    rings = [ellipse(0, cy, z, rx, ry, N_CHEST, 22.5) for z, rx, ry, cy in CHEST]
    with bone('spine'):
        verts, faces, _ = loft(rings)
        part('robe', verts, faces, M['robe'], inside=lambda c: V(0, 0.01, c.z))
    joint('pelvis', PELVIS)
    joint('waist', WAIST)

    with bone('robe'):
        rings = [pleated(*level, scallop=HEM_SCALLOP if k == len(HEM) - 1 else 0.0) for k, level in enumerate(HEM)]
        verts, faces, _ = loft(rings)
        part('robe-hem', verts, faces, M['robe'], inside=lambda c: V(0, 0.01, c.z))
    with bone('hips'):
        verts, faces, _ = loft([pleated(*level) for level in SKIRT])
        part('skirt', verts, faces, M['robe'], inside=lambda c: V(0, 0.01, c.z))
    joint('robe_top', ROBE_TOP)
    joint('robe_foot', ROBE_FOOT)


def belt():
    rings = [ellipse(0, cy, z, rx, ry, N_BELT, 15) for z, rx, ry, cy in BELT]
    verts, faces, _ = loft(rings)
    part('belt', verts, faces, M['leather'], inside=lambda c: V(0, 0.01, c.z))
    centre, out = on_belt(BUCKLE, 0.008)
    along = V(0, 0, 1).cross(out)
    box('buckle', centre, [out, along, V(0, 0, 1)], (0.008, 0.026, 0.034), M['trim'], 0.7)
    top = centre + 0.006 * out + 0.014 * along - V(0, 0, 0.02)
    end = [top - 0.011 * along, top + 0.011 * along, top + 0.016 * along - V(0, 0, 0.1) + 0.006 * out,
           top - 0.006 * along - V(0, 0, 0.11) + 0.006 * out]
    part('belt-end', end, [(0, 1, 2, 3)], M['leather'], outward=out)
    at, out = on_belt(POUCH, 0.022)
    at = at - V(0, 0, 0.075)
    down, across = V(0, 0, -1), V(0, 0, 1).cross(out)
    box('pouch', at, [down, across, out], (0.045, 0.042, 0.022), M['leather'], 0.85)
    box('pouch-flap', at + V(0, 0, 0.03) + 0.012 * out, [down, across, out], (0.017, 0.045, 0.014), M['boots'],
        0.9)


N_MANTLE = 16
MANTLE = [
    ((1.13, 1.15, 1.175), 0.128, 0.118, 0.02, 0.0, 0.0),
    ((1.022, 1.035, 1.06), 0.28, 0.206, 0.02, 0.0, 0.0),
    ((0.915, 0.912, 0.91), 0.305, 0.232, 0.025, 0.022, 0.03),
]
FRONT_DIP = 0.2


def mantle_rings():
    rings = []
    for (front, side, back), rx, ry, cy, fold, dip in MANTLE:
        ring = []
        for i in range(N_MANTLE):
            a = math.tau * i / N_MANTLE
            s = math.sin(a)
            z = side + (back - side) * s if s > 0 else side + (front - side) * -s
            ridge = i % 2
            k = 1 + (fold / ry if ridge else -0.3 * fold / ry)
            dip_here = dip * (FRONT_DIP + (1 - FRONT_DIP) * max(0.0, s)) if ridge else 0.0
            ring.append(V(k * rx * math.cos(a), cy + k * ry * s, z - dip_here))
        rings.append(ring)
    return rings


def mantle(mat=None):
    rings = mantle_rings()
    verts, faces, _ = loft(rings)
    with bone('spine'):
        part('mantle', verts, faces, mat or M['cloak'], inside=V(0, 0.02, 0.9))


N_SCARF = 10
SCARF = [
    (1.07, 0.172, 0.16, 0.02),
    (1.106, 0.2, 0.188, 0.02),
    (1.145, 0.174, 0.162, 0.02),
    (1.18, 0.124, 0.116, 0.02),
]
SCARF_TWIST = 12
SCARF_LIFT = 0.008
SCARF_FRONT = [
    [(0.106, 1.09), (0.154, 1.086), (0.2, 1.074)],
    [(0.114, 0.99), (0.162, 0.986), (0.208, 0.978)],
    [(0.12, 0.93), (0.168, 0.926), (0.212, 0.922)],
]
SCARF_BACK = [
    [(-0.07, 1.12), (-0.122, 1.108), (-0.17, 1.09)],
    [(-0.1, 0.99), (-0.155, 0.982), (-0.208, 0.97)],
    [(-0.118, 0.87), (-0.174, 0.862), (-0.228, 0.852)],
    [(-0.128, 0.77), (-0.184, 0.762), (-0.238, 0.752)],
]
FRINGE = 0.022


def scarf():
    rings = [ellipse(0, cy, z, rx, ry, N_SCARF, 18 + k * SCARF_TWIST) for k, (z, rx, ry, cy) in enumerate(SCARF)]
    verts, faces, _ = loft(rings)
    with bone('spine'):
        part('scarf', verts, faces, M['team'], inside=lambda c: V(0, 0.02, c.z))
        front = front_triangles(mantle_rings())
        rows = [[on_front(front, x, z, SCARF_LIFT) for x, z in row] for row in SCARF_FRONT]
        scarf_end('scarf-front', rows, V(0, -1, 0))
        under = [back_triangles(mantle_rings()), back_triangles(cloak_rings('spine'), closed=False)]
        scarf_end('scarf-back', hung_behind(under, SCARF_BACK, SCARF_LIFT), V(0, 1, 0.2))


def scarf_end(name, rows, out):
    last = rows[-1]
    tips = [last[0] - V(0, 0, FRINGE), last[0].lerp(last[1], 0.5) - V(0, 0, 0.4 * FRINGE),
            last[1] - V(0, 0, FRINGE), last[1].lerp(last[2], 0.5) - V(0, 0, 0.4 * FRINGE), last[2] - V(0, 0, FRINGE)]
    verts, faces, _ = loft(rows, closed=False)
    n = len(verts)
    verts += tips
    base = n - 3
    faces += [(base, n, n + 1), (base, n + 1, base + 1), (base + 1, n + 1, n + 2), (base + 1, n + 2, n + 3),
              (base + 1, n + 3, base + 2), (base + 2, n + 3, n + 4)]
    part(name, verts, faces, M['team'], outward=out)


N_CLOAK = 13
CLOAK_PIECES = [
    ('spine', [(1.01, 0.97, 0.262, 0.19, 0.03, 24, 0.0), (0.85, 0.83, 0.277, 0.214, 0.031, 20, 0.012),
               (0.70, 0.70, 0.291, 0.238, 0.033, 17, 0.02)]),
    ('hips', [(0.80, 0.79, 0.272, 0.214, 0.032, 19, 0.013), (0.40, 0.425, 0.315, 0.272, 0.038, 12, 0.035)]),
    ('robe', [(0.48, 0.50, 0.322, 0.277, 0.036, 13, 0.033), (0.22, 0.25, 0.332, 0.29, 0.04, 9, 0.042),
              (0.0, 0.04, 0.34, 0.30, 0.045, 6, 0.05)]),
]
CLOAK_HEM = 0.016
LINING_IN = 0.007


def cloak_ring(middle, edge, rx, ry, cy, spread, fold, hem=False, inset=0.0):
    ring = []
    for i in range(N_CLOAK):
        a = math.radians(spread + (180 - 2 * spread) * i / (N_CLOAK - 1))
        ridge = i % 2
        k = 1 + (fold / ry if ridge else -0.35 * fold / ry)
        z = edge + (middle - edge) * math.sin(a) ** 2
        if hem and not ridge:
            z += CLOAK_HEM
        ring.append(V((k * rx - inset) * math.cos(a), cy + (k * ry - inset) * math.sin(a), z))
    return ring


def cloak_rings(bone_name, inset=0.0):
    levels = dict(CLOAK_PIECES)[bone_name]
    hem = bone_name == CLOAK_PIECES[-1][0]
    return [cloak_ring(*level, hem=hem and k == len(levels) - 1, inset=inset) for k, level in enumerate(levels)]


def cloak():
    for bone_name, _ in CLOAK_PIECES:
        verts, faces, _ = loft(cloak_rings(bone_name), closed=False)
        with bone(bone_name):
            part(f'cloak-{bone_name}', verts, faces, M['cloak'], inside=lambda c: V(0, 0, c.z))
            inner = cloak_rings(bone_name, LINING_IN)
            for side, columns in (('left', slice(0, 2)), ('right', slice(N_CLOAK - 2, N_CLOAK))):
                verts, faces, _ = loft([ring[columns] for ring in inner], closed=False)
                part(f'lining-{bone_name}-{side}', verts, faces, M['lining'], inside=lambda c: V(0, 0, c.z))


CLASP = ((-0.198, 0.962), V(-0.62, -0.74, 0.25))


def fittings():
    (x, z), out = CLASP
    centre = on_front(front_triangles(mantle_rings()), x, z, 0.0)
    out = out.normalized()
    with bone('spine'):
        cone('clasp', centre - 0.004 * out, centre + 0.016 * out, 0.03, M['trim'], n=6, back=None)


HEAD = V(0, 0, 1.33)
NECK, CROWN_TOP = V(0, 0.02, 1.16), V(0, 0.0, 1.47)
SKULL = [
    (1.232, [(0, -0.132), (0.042, -0.124), (0.082, -0.097), (0.108, -0.035), (0.106, 0.06), (0, 0.118)]),
    (1.29, [(0, -0.143), (0.046, -0.134), (0.096, -0.114), (0.126, -0.032), (0.126, 0.07), (0, 0.14)]),
    (1.338, [(0, -0.155), (0.042, -0.122), (0.092, -0.118), (0.132, -0.03), (0.132, 0.075), (0, 0.15)]),
    (1.384, [(0, -0.153), (0.048, -0.15), (0.099, -0.13), (0.134, -0.03), (0.132, 0.077), (0, 0.152)]),
    (1.428, [(0, -0.131), (0.05, -0.127), (0.096, -0.108), (0.128, -0.02), (0.126, 0.075), (0, 0.144)]),
    (1.472, [(0, -0.088), (0.045, -0.084), (0.08, -0.066), (0.1, -0.01), (0.098, 0.06), (0, 0.108)]),
]
SKULL_TOP = V(0, 0.01, 1.494)
FACE_QUADS = {0, 1, 2, 7, 8, 9}
SKIN_QUADS = [FACE_QUADS, FACE_QUADS, FACE_QUADS, FACE_QUADS, {0, 1, 8, 9}]


def head_ring(z, half):
    left = [V(x, y, z) for x, y in half]
    return left + [mirror(p) for p in reversed(left[1:-1])]


def skull_rings():
    return [head_ring(z, half) for z, half in SKULL]


def head(hat=None):
    with bone('head'):
        skull()
        face()
        moustache()
        hair()
        (hat or felt_hat)()
    joint('neck', NECK)
    joint('crown', CROWN_TOP)


def skull():
    rings = skull_rings()
    n = len(rings[0])
    verts, faces, bands = loft(rings)
    face_mats = [0 if k % n in SKIN_QUADS[b] else 1 for k, b in enumerate(bands)]
    apex, last = len(verts), (len(rings) - 1) * n
    verts.append(SKULL_TOP)
    faces += [(last + i, last + (i + 1) % n, apex) for i in range(n)]
    face_mats += [1] * n
    part('head', verts, faces, [M['skin'], M['hair']], face_mats, inside=V(0, 0.0, 1.32))


EYE = [(0.034, 1.337), (0.058, 1.346), (0.084, 1.336), (0.058, 1.331)]
NOSE = dict(top=V(0, -0.152, 1.388), bridge=V(0, -0.178, 1.358), hump=V(0, -0.21, 1.324),
            tip=V(0, -0.24, 1.27), under=V(0, -0.19, 1.25), wing=V(0.03, -0.172, 1.256),
            cheek=V(0.02, -0.152, 1.334))
BROW = [
    [(0.008, -0.166, 1.4), (0.008, -0.222, 1.372), (0.008, -0.17, 1.35)],
    [(0.086, -0.152, 1.412), (0.09, -0.212, 1.386), (0.087, -0.146, 1.354)],
]
BROW_TIP = (0.162, -0.178, 1.37)
BROW_TUFTS = [((0.04, -0.218, 1.386), (0.14, -0.214, 1.366), 0.024), ((0.1, -0.19, 1.39), (0.172, -0.168, 1.358), 0.02)]
LID = [(0.03, 1.333, 0.002), (0.086, 1.333, 0.002), (0.06, 1.318, 0.006)]


def face():
    front = front_triangles(skull_rings())
    for s in (-1, 1):
        corners = [on_front(front, s * x, z, 0.004) for x, z in EYE]
        part(f'eye-{s}', corners, [(0, 1, 2, 3)], M['eyes'], outward=V(0, -1, 0))
        lid = [on_front(front, s * x, z, lift) for x, z, lift in LID]
        part(f'lid-{s}', lid, [(0, 1, 2)], M['skin'], outward=V(0, -1, 0.4))
        brow(s)
    nose()


def nose():
    n = NOSE
    left = [n['top'], n['bridge'], n['hump'], n['tip'], n['under'], n['wing'], n['cheek']]
    verts = left + [mirror(n['wing']), mirror(n['cheek'])]
    top, bridge, hump, tip, under, wing, cheek, wing_r, cheek_r = range(9)
    faces = []
    for w, c in ((wing, cheek), (wing_r, cheek_r)):
        faces += [(top, c, bridge), (bridge, c, hump), (c, w, hump), (hump, w, tip), (tip, w, under)]
    part('nose', verts, faces, M['skin'], inside=V(0, -0.14, 1.3))


def brow(s):
    inner = [V(s * x, y, z) for x, y, z in BROW[0]]
    middle = [V(s * x, y, z) for x, y, z in BROW[1]]
    tip = V(s * BROW_TIP[0], BROW_TIP[1], BROW_TIP[2])
    verts = inner + middle + [tip]
    faces = [(0, 1, 4, 3), (1, 2, 5, 4), (2, 0, 3, 5), (3, 4, 6), (4, 5, 6), (5, 3, 6), (0, 2, 1)]
    part(f'brow-{s}', verts, faces, M['hair'], inside=sum(verts, Vector()) / len(verts))
    for k, (root, end, width) in enumerate(BROW_TUFTS):
        strand(f'brow-tuft-{s}-{k}', V(s * root[0], root[1], root[2]), V(s * end[0], end[1], end[2]), width,
               V(s * 0.3, -1, 0.5), M['hair'], bulge=0.006, ridge=0.008)


TACHE = [
    [(0.008, -0.2, 1.258), (0.008, -0.214, 1.242), (0.008, -0.186, 1.232)],
    [(0.062, -0.194, 1.24), (0.066, -0.218, 1.216), (0.062, -0.184, 1.2)],
]
TACHE_TIP = (0.11, -0.196, 1.12)
TACHE_LOCK = ((0.03, -0.222, 1.236), (0.088, -0.216, 1.15), 0.018)


def moustache():
    for s in (-1, 1):
        root = [V(s * x, y, z) for x, y, z in TACHE[0]]
        middle = [V(s * x, y, z) for x, y, z in TACHE[1]]
        verts = root + middle + [V(s * TACHE_TIP[0], TACHE_TIP[1], TACHE_TIP[2])]
        faces = [(0, 1, 4, 3), (1, 2, 5, 4), (2, 0, 3, 5), (3, 4, 6), (4, 5, 6), (5, 3, 6)]
        part(f'moustache-{s}', verts, faces, M['hair'], inside=sum(verts, Vector()) / len(verts))
        root, end, width = TACHE_LOCK
        strand(f'moustache-lock-{s}', V(s * root[0], root[1], root[2]), V(s * end[0], end[1], end[2]), width,
               V(s * 0.4, -1, 0.1), M['hair'], bulge=0.008, ridge=0.006)


HAIR_FALL = (52, 13, [
    (1.445, 0.128, 0.134, 0.012, 0.0, 0.0),
    (1.3, 0.156, 0.162, 0.014, 0.012, 0.0),
    (1.11, 0.168, 0.172, 0.046, 0.016, 0.05),
])
FRONT_RISE = 0.08
SIDE_LOCKS = [
    (V(0.122, -0.088, 1.38), V(0.168, -0.07, 1.12), 0.032, 0.03),
    (V(0.14, -0.04, 1.4), V(0.184, -0.01, 1.1), 0.034, 0.03),
]
BACK_LOCKS = [
    (V(0.0, 0.164, 1.4), V(0.0, 0.236, 1.04), 0.04, 0.02),
    (V(0.08, 0.146, 1.4), V(0.112, 0.214, 1.06), 0.036, 0.02),
]


def hair_ring(z, rx, ry, cy, ridge, ragged, start, n, last):
    ring = []
    for i in range(n):
        phi = math.radians(start + (360 - 2 * start) * i / (n - 1))
        out = 1 + (ridge / rx if i % 2 else -0.3 * ridge / rx)
        tip = (ragged * (0.6 + 0.4 * ((i * 7) % 5) / 4) if i % 2 else -0.25 * ragged) if last else 0.0
        rise = FRONT_RISE * max(0.0, math.cos(phi)) ** 2 if last else 0.0
        ring.append(V(out * rx * math.sin(phi), cy - out * ry * math.cos(phi), z - tip + rise))
    return ring


def hair_layer(name, spec):
    start, n, levels = spec
    rings = [hair_ring(*level, start, n, k == len(levels) - 1) for k, level in enumerate(levels)]
    verts, faces, _ = loft(rings, closed=False)
    part(name, verts, faces, M['hair'], inside=lambda c: V(0, 0.01, min(c.z, 1.32)))


def hair():
    hair_layer('hair-fall', HAIR_FALL)
    for s in (-1, 1):
        for k, (root, tip, width, bulge) in enumerate(SIDE_LOCKS):
            strand(f'lock-{s}-{k}', V(s * root.x, root.y, root.z), V(s * tip.x, tip.y, tip.z), width,
                   V(s * 0.9, -0.4, 0.1), M['hair'], bulge=bulge)
    for k, (root, tip, width, bulge) in enumerate(BACK_LOCKS):
        for s in ((1,) if root.x == 0 else (-1, 1)):
            strand(f'back-lock-{k}-{s}', V(s * root.x, root.y, root.z), V(s * tip.x, tip.y, tip.z), width,
                   V(s * 0.3, 1, 0), M['hair'], bulge=bulge)


BEARD = [
    [(0.13, -0.07, 1.315), (0.128, -0.1, 1.275), (0.112, -0.125, 1.245), (0.078, -0.142, 1.226),
     (0.038, -0.15, 1.218), (0.0, -0.153, 1.215)],
    [(0.165, -0.08, 1.125), (0.162, -0.14, 1.11), (0.14, -0.19, 1.1), (0.095, -0.218, 1.092),
     (0.045, -0.232, 1.088), (0.0, -0.236, 1.085)],
    [(0.138, -0.118, 0.935), (0.132, -0.175, 0.925), (0.115, -0.212, 0.92), (0.075, -0.232, 0.915),
     (0.035, -0.246, 0.912), (0.0, -0.25, 0.91)],
    [(0.09, -0.125, 0.765), (0.088, -0.165, 0.758), (0.075, -0.193, 0.754), (0.05, -0.208, 0.75),
     (0.024, -0.216, 0.748), (0.0, -0.219, 0.746)],
    [(0.034, -0.12, 0.64), (0.032, -0.138, 0.632), (0.026, -0.15, 0.625), (0.018, -0.156, 0.618),
     (0.009, -0.16, 0.613), (0.0, -0.162, 0.61)],
]
BEARD_RIDGE = 0.008
BEARD_RAGGED = 0.03
BEARD_SPLIT, TUCK, TUCK_BACK = 1, 0.35, 0.012
BEARD_ROOT, BEARD_TIP = V(0, -0.11, 1.2), V(0, -0.155, 0.61)
BEARD_LOCKS = [
    (V(0.06, -0.236, 1.05), V(0.05, -0.226, 0.78), 0.028, 0.012),
    (V(0.11, -0.2, 1.06), V(0.075, -0.2, 0.8), 0.026, 0.01),
    (V(0.02, -0.25, 0.94), V(0.012, -0.2, 0.66), 0.024, 0.01),
]


def beard_ring(level, k):
    half = [V(*p) for p in level]
    last = k == len(BEARD) - 1
    ring = []
    for i, p in enumerate(half):
        ridge = (len(half) - 1 - i) % 2 == 0
        if k > 0 and ridge:
            p = p + V(0, -BEARD_RIDGE, 0)
        if last and not ridge:
            p = p + V(0, 0, BEARD_RAGGED)
        ring.append(p)
    return [mirror(p) for p in ring] + ring[-2::-1]


def beard():
    rings = [beard_ring(level, k) for k, level in enumerate(BEARD)]
    top, lower = rings[:BEARD_SPLIT + 1], rings[BEARD_SPLIT:]
    tuck = [a.lerp(b, TUCK) + V(0, TUCK_BACK, 0) for a, b in zip(rings[BEARD_SPLIT], rings[BEARD_SPLIT - 1])]
    with bone('head'):
        verts, faces, _ = loft(top, closed=False)
        part('beard', verts, faces, M['hair'], inside=lambda c: V(0, -0.05, c.z))
    with bone('beard'):
        verts, faces, _ = loft([tuck] + lower, closed=False)
        part('beard-lower', verts, faces, M['hair'], inside=lambda c: V(0, -0.05, c.z))
        for k, (root, tip, width, bulge) in enumerate(BEARD_LOCKS):
            for s in (-1, 1):
                strand(f'beard-lock-{k}-{s}', V(s * root.x, root.y, root.z), V(s * tip.x, tip.y, tip.z), width,
                       V(s * 0.3, -1, 0), M['hair'], bulge=bulge)
    joint('beard_root', BEARD_ROOT)
    joint('beard_tip', BEARD_TIP)


BRIM_Z = 1.45
N_BRIM = 12
BRIM = [(0.142, 0.0, 0.0), (0.212, -0.022, 0.004), (0.272, -0.062, 0.012), (0.279, -0.077, 0.012)]
HAT_TILT = 5
N_CROWN = 10
CROWN = [
    (-0.015, 0.153, 0.0, 0.0, 0.0),
    (0.042, 0.151, 0.0, 0.0, 0.0),
    (0.1, 0.127, 0.004, 0.006, 0.006),
    (0.18, 0.097, 0.02, 0.016, 0.014),
    (0.255, 0.063, 0.048, 0.025, 0.008),
    (0.305, 0.037, 0.078, 0.03, 0.0),
]
CROWN_TIP = (0.342, 0.112, 0.034)
HATBAND_BAND = 0


def felt_hat():
    built = set(bpy.context.scene.objects)
    brim()
    crown()
    lean(made_since(built), HEAD, -HAT_TILT)


def brim():
    rings = []
    for r, dz, wave in BRIM:
        ring = []
        for i in range(N_BRIM):
            a = math.tau * (i + 0.5) / N_BRIM
            w = wave * (1.0 if i % 2 else -0.7)
            ring.append(V(r * math.cos(a), r * math.sin(a), BRIM_Z + dz + w))
        rings.append(ring)
    verts, faces, _ = loft(rings)
    part('brim', verts, faces, M['team'], inside=V(0, 0, BRIM_Z - 0.12))


def crown():
    rings = []
    for dz, r, cx, cy, dent in CROWN:
        ring = []
        for i in range(N_CROWN):
            a = math.radians(18) + math.tau * i / N_CROWN
            p = V(cx + r * math.cos(a), cy + r * math.sin(a), BRIM_Z + dz)
            if i == 7:
                p.y += dent
            ring.append(p)
        rings.append(ring)
    verts, faces, bands = loft(rings)
    face_mats = [1 if b == HATBAND_BAND else 0 for b in bands]
    apex = len(verts)
    verts.append(V(CROWN_TIP[1], CROWN_TIP[2], BRIM_Z + CROWN_TIP[0]))
    last = (len(CROWN) - 1) * N_CROWN
    faces += [(last + i, last + (i + 1) % N_CROWN, apex) for i in range(N_CROWN)]
    face_mats += [0] * N_CROWN
    axis = [V(cx, cy, BRIM_Z + dz) for dz, _, cx, cy, _ in CROWN] + [verts[apex]]
    part('crown', verts, faces, [M['team'], M['hatband']], face_mats, inside=nearest_on_polyline(axis))


R_SHOULDER, R_ELBOW, R_WRIST = V(-0.205, -0.02, 1.02), V(-0.33, 0.0, 0.85), V(-0.405, -0.105, 0.932)
L_SHOULDER, L_ELBOW = V(0.205, -0.02, 1.02), V(0.32, 0.045, 0.84)
SLEEVE = [(0, 0.08), (1.12, 0.072)]
CUFF = [(-0.15, 0.066), (0.5, 0.079), (1.0, 0.106)]
CUFF_LINING = [(0.78, 0.084), (1.0, 0.1)]
N_CUFF = 6
FIST = [(-0.05, -0.05), (0.028, -0.056), (0.054, -0.024), (0.05, 0.042), (0.018, 0.056), (-0.05, 0.05)]
KNUCKLES = 1.1
FIST_END = 0.9


def arm(side, shoulder, elbow, wrist, fist, grip, bare=0.0):
    s = side[0]
    with bone(f'upper_arm_{s}'):
        tube(f'sleeve-{side}', shoulder, elbow, SLEEVE, M['robe'])
    with bone(f'forearm_{s}'):
        end = elbow.lerp(wrist, 1 - bare)
        tube(f'cuff-{side}', elbow, end, CUFF, M['robe'], n=N_CUFF, phase=30)
        tube(f'cuff-lining-{side}', elbow, end, CUFF_LINING, M['lining'], n=N_CUFF, phase=30)
        if bare:
            tube(f'forearm-{side}', elbow.lerp(wrist, 0.3), fist, [(0, 0.036), (1, 0.032)], M['skin'], n=5)
    with bone(f'hand_{s}'):
        hand(side, fist, grip, wrist - elbow)
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', elbow)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', fist)


def hand(side, fist, grip, forearm):
    along = Vector(grip).normalized()
    ahead = (forearm - forearm.dot(along) * along).normalized()
    palm = ahead.cross(along)
    if palm.x * fist.x > 0:
        palm = -palm
    middle = [(a * KNUCKLES if a > 0.02 else a, p) for a, p in FIST]
    end = [(a * FIST_END, p * FIST_END) for a, p in FIST]
    rings = [[fist + h * along + a * ahead + p * palm for a, p in profile]
             for h, profile in ((-0.057, end), (0.0, middle), (0.057, end))]
    verts, faces, _ = loft(rings)
    n = len(FIST)
    faces += [tuple(range(n)), tuple(range(2 * n, 3 * n))]
    part(f'fist-{side}', verts, faces, M['skin'], inside=fist)
    base = fist - 0.032 * ahead + 0.048 * palm + 0.03 * along
    end = fist + 0.036 * ahead + 0.058 * palm + 0.044 * along
    way = (end - base).normalized()
    box(f'thumb-{side}', base.lerp(end, 0.5), [way, along, palm], ((end - base).length / 2, 0.015, 0.014), M['skin'],
        0.75)


STAFF_GRIP = V(-0.43, -0.148, 0.955)
STAFF_UP = V(-0.085, 0.03, 1.0).normalized()
STAFF = [
    (None, 0.025, V(0, 0, 0)),
    ('ferrule', 0.027, V(0, 0, 0)),
    (-0.485, 0.037, V(0.012, -0.008, 0)),
    (0.0, 0.028, V(0, 0, 0)),
    (0.447, 0.034, V(-0.01, 0.01, 0)),
    (0.56, 0.035, V(-0.004, 0.007, 0)),
    (0.62, 0.035, V(-0.002, 0.005, 0)),
    (0.71, 0.046, V(0.002, 0.003, 0)),
    (0.77, 0.03, V(0.004, 0.003, 0)),
]
STAFF_BANDS = [1, 0, 0, 0, 0, 1, 0, 0]
FERRULE = 0.08
STAFF_TWIST = 22
LIGHT_AT, LIGHT_KINK = 0.838, V(0.006, 0.004, 0)
LIGHT_R, LIGHT_H = 0.04, 0.062
TINES = 3
TINE = [(0.71, 0.03, 0.0, 0.017), (0.87, 0.07, 30.0, 0.013), (0.94, 0.036, 75.0, 0.009)]
TINE_END = (0.958, 0.014, 100.0)


def rod_rings(stations, n, twist=0.0):
    points = [p for p, _ in stations]
    rings = []
    for i, (p, r) in enumerate(stations):
        d = (points[min(i + 1, len(points) - 1)] - points[max(i - 1, 0)]).normalized()
        u = (V(1, 0, 0) - V(1, 0, 0).dot(d) * d).normalized()
        w = d.cross(u)
        ring = []
        for k in range(n):
            a = math.tau * k / n + math.radians(twist * i)
            ring.append(p + r * (math.cos(a) * u + math.sin(a) * w))
        rings.append(ring)
    return rings


def staff_stations():
    stations = []
    foot = -STAFF_GRIP.z / STAFF_UP.z
    for t, r, kink in STAFF:
        if t is None:
            t = foot
        elif t == 'ferrule':
            t = foot + FERRULE
        stations.append((STAFF_GRIP + t * STAFF_UP + kink, r))
    return stations


def staff_frame():
    u = (V(1, 0, 0) - V(1, 0, 0).dot(STAFF_UP) * STAFF_UP).normalized()
    return u, STAFF_UP.cross(u)


def staff():
    with bone('hand_r'):
        top = staff_parts()
    arm('right', R_SHOULDER, R_ELBOW, R_WRIST, STAFF_GRIP, STAFF_UP)
    hold('r', STAFF_GRIP, top, top + V(0, -0.1, 0))


def staff_parts():
    stations = staff_stations()
    rings = rod_rings(stations, 5, STAFF_TWIST)
    rings[0] = [V(p.x, p.y, 0.0) for p in rings[0]]
    verts, faces, bands = loft(rings)
    face_mats = [STAFF_BANDS[b] for b in bands]
    last = (len(stations) - 1) * 5
    cap = len(verts)
    verts.append(stations[-1][0] + 0.012 * STAFF_UP)
    faces += [(last + i, last + (i + 1) % 5, cap) for i in range(5)]
    face_mats += [0] * 5
    axis = [p for p, _ in stations] + [verts[cap]]
    part('staff', verts, faces, [M['wood'], M['trim']], face_mats, inside=nearest_on_polyline(axis))

    u, w = staff_frame()
    for k in range(TINES):
        turn = 360 * k / TINES

        def at(t, r, degrees):
            a = math.radians(turn + degrees)
            return STAFF_GRIP + t * STAFF_UP + r * (math.cos(a) * u + math.sin(a) * w)

        points = [at(t, r, d) for t, r, d, _ in TINE]
        bent_tube(f'tine-{k}', points, [r for *_, r in TINE], M['wood'], n=4, end=at(*TINE_END))

    top = STAFF_GRIP + LIGHT_AT * STAFF_UP + LIGHT_KINK
    c, r, h = top + 0.06 * STAFF_UP, LIGHT_R, LIGHT_H
    verts = [c + V(r * math.cos(a), r * math.sin(a), 0) for a in (0.4 + k * math.pi / 2 for k in range(4))]
    verts += [c + h * STAFF_UP, c - 0.8 * h * STAFF_UP]
    faces = [(i, (i + 1) % 4, 4) for i in range(4)] + [(i, (i + 1) % 4, 5) for i in range(4)]
    part('light', verts, faces, M['light'], inside=c)
    return c + h * STAFF_UP


HILT = V(0.226, -0.105, 0.70)
HILT_DIR = V(-0.05, -0.7, 0.71).normalized()
SCABBARD = [(-0.014, (0.031, 0.017)), (-0.35, (0.027, 0.015)), (-0.4, (0.012, 0.01))]
SCABBARD_END = -0.415
GUARD_SPAN, GUARD_DROP = 0.082, 0.026
GRIP = 0.13
POMMEL = 0.15


def hilt_frame(axis=HILT_DIR):
    across = (V(1, 0, 0) - V(1, 0, 0).dot(axis) * axis).normalized()
    return across, axis.cross(across)


def glamdring(sword=None, grip=None, raised=None):
    with bone('hips'):
        sheathed(hilt=sword is None)
    elbow, fist = raised or (L_ELBOW, HILT + 0.075 * HILT_DIR)
    wrist = fist + (elbow - fist).normalized() * 0.05
    arm('left', L_SHOULDER, elbow, wrist, fist, grip or HILT_DIR, bare=0.55 if raised else 0.0)
    if sword is not None:
        with bone('hand_l'):
            sword(fist)


def sheathed(hilt=True):
    across, flat_way = hilt_frame()
    points = [HILT + t * HILT_DIR for t, _ in SCABBARD]
    bent_tube('scabbard', points, [r for _, r in SCABBARD], M['leather'], n=4, phase=45, side=across, start='cap',
              end=HILT + SCABBARD_END * HILT_DIR)
    for name, t, length, w in (('locket', -0.01, 0.05, 0.036), ('chape', -0.33, 0.06, 0.031)):
        start = HILT + t * HILT_DIR
        tube(name, start, start - length * HILT_DIR, [(0, w), (1, w * 0.86)], M['trim'], n=4, phase=45, squash=0.55)
    if hilt:
        guard(HILT, HILT_DIR, across, flat_way)
        tube('grip', HILT, HILT + GRIP * HILT_DIR, [(0, 0.017), (1, 0.015)], M['leather'], n=5)
        pommel(HILT + POMMEL * HILT_DIR, HILT_DIR)


def guard(at, axis, across, flat_way):
    tips = [at + s * GUARD_SPAN * across - GUARD_DROP * axis for s in (-1, 1)]
    points = [tips[0], at, tips[1]]
    radii = [(0.009, 0.008), (0.018, 0.014), (0.009, 0.008)]
    ends = [tip + 0.016 * (tip - at).normalized() for tip in tips]
    bent_tube('crossguard', points, radii, M['trim'], n=4, phase=45, side=flat_way, start=ends[0], end=ends[1])


def pommel(at, axis):
    cone('pommel', at - 0.012 * axis, at + 0.03 * axis, 0.026, M['trim'], n=6, back=at - 0.02 * axis)


CLIPS = robed(hanging(resting(fit({
    'move': ('run', {'heavy': 0.2, 'stride': 0.4, 'lift': 0.2, 'lean': 8.0, 'off': 'steady'}),
    'attack': ('point', {}),
    'cast': ('bar', {}),
    'stun': ('dazed', {}),
    'death': ('knees', {'slump': 0.8, 'dropped': True, 'behind': -0.06}),
}, pole='r', free=('attack', 'cast'), ahead=1.0))))
RIG = Rig(bones={'robe': ('root', 'robe_top', 'robe_foot'), 'beard': ('head', 'beard_root', 'beard_tip')}, clips=CLIPS)


def shoulders():
    mantle()
    scarf()


def build(sword=None, grip=None, raised=None, colours=None, hat=None, collar=None, bowed=STOOP):
    reset()
    make_materials(colours)
    boot('boot-right', RIGHT_ANKLE, RIGHT_YAW)
    boot('boot-left', LEFT_ANKLE, LEFT_YAW)

    built = set(bpy.context.scene.objects)
    robe()
    (collar or shoulders)()
    cloak()
    fittings()
    head(hat)
    stoop(made_since(built), bowed)

    built = set(bpy.context.scene.objects)
    beard()
    carry(made_since(built), V(0, -bowed, 0))

    staff()
    glamdring(sword, grip, raised)
    return RIG


def main():
    finish('gandalf', rig=build())


if __name__ == '__main__':
    main()
