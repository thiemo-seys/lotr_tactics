import importlib
import math
import os
import sys

from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from clips import fit, hanging, robed
from kit import (
    BOOTS,
    EYES,
    LEATHER,
    V,
    bent_tube,
    bone,
    box,
    cone,
    ellipse,
    finish,
    loft,
    material,
    mirror,
    nearest_on_line,
    nearest_on_polyline,
    part,
    reset,
    segment,
    strand,
    team_material,
    trim_material,
    tube,
)
from rig import Rig, hold, joint

gandalf = importlib.import_module('gandalf')
front_triangles, on_front, head_ring = gandalf.front_triangles, gandalf.on_front, gandalf.head_ring
hair_ring, rod_rings, hand = gandalf.hair_ring, gandalf.rod_rings, gandalf.hand

SASH = 0xCDBE9A
HAIR = 0x3B322C
GREY = 0x9A938A
SKIN = 0xC08C6C
DRIFTWOOD = 0xA39684
LIGHT = 0xCFEFF4
LINING = 0x1F2433
SOLE = 0x261E19

M = gandalf.M


def make_materials():
    M.clear()
    M.update(
        team=team_material(),
        sash=material('sash', SASH, roughness=0.9),
        hair=material('hair', HAIR, roughness=0.9),
        grey=material('grey', GREY, roughness=0.9),
        skin=material('skin', SKIN, roughness=0.85),
        eyes=material('eyes', EYES, roughness=0.6),
        boots=material('boots', BOOTS, roughness=0.9),
        sole=material('sole', SOLE, roughness=0.95),
        lining=material('lining', LINING, roughness=0.95),
        leather=material('leather', LEATHER, roughness=0.85),
        wood=material('wood', DRIFTWOOD, roughness=0.85),
        light=material('light', LIGHT, roughness=0.4, emission=LIGHT, emission_strength=1.0),
        trim=trim_material(),
    )


HEM = [
    (0.40, 0.216, 0.192, 0.006, 0.018),
    (0.16, 0.244, 0.22, 0.01, 0.03),
    (0.05, 0.252, 0.229, 0.011, 0.036),
    (0.0, 0.266, 0.243, 0.012, 0.04),
]
HEM_SCALLOP = 0.016
BACK_FOLD = 0.6
SKIRT = [
    (0.31, 0.222, 0.198, 0.007, 0.021),
    HEM[0],
    (0.6, 0.192, 0.167, 0.004, 0.01),
    (0.80, 0.168, 0.142, 0.0, 0.0),
]
ROBE_TOP, ROBE_FOOT = V(0, 0.006, 0.40), V(0, 0.012, 0.0)

N_TORSO = 10
TORSO = [
    (0.79, 0.166, 0.14, 0.0),
    (0.87, 0.186, 0.154, 0.0),
    (0.98, 0.206, 0.157, 0.006),
    (1.07, 0.215, 0.15, 0.01),
    (1.13, 0.168, 0.126, 0.016),
    (1.185, 0.096, 0.09, 0.02),
]
PELVIS, WAIST = V(0, 0.0, 0.68), V(0, 0.09, 0.80)


def pleated(z, rx, ry, cy, pleat, scallop=0.0):
    ring = []
    for i in range(gandalf.N_ROBE):
        a = math.tau * i / gandalf.N_ROBE
        deep = pleat * (1 + BACK_FOLD * max(0.0, math.sin(a)))
        k = deep if i % 2 else -0.3 * deep
        lift = 0.0 if i % 2 else scallop
        ring.append(V((rx + k) * math.cos(a), cy + (ry + k) * math.sin(a), z + lift))
    return ring


def hem_rings():
    last = len(HEM) - 1
    return [pleated(*level, scallop=HEM_SCALLOP if k == last else 0.0) for k, level in enumerate(HEM)]


def skirt_rings():
    return [pleated(*level) for level in SKIRT]


def torso_rings():
    return [ellipse(0, cy, z, rx, ry, N_TORSO, 0) for z, rx, ry, cy in TORSO]


def robe():
    with bone('robe'):
        verts, faces, _ = loft(hem_rings())
        part('robe-hem', verts, faces, M['team'], inside=lambda c: V(0, 0.01, c.z))
    with bone('hips'):
        verts, faces, _ = loft(skirt_rings())
        part('skirt', verts, faces, M['team'], inside=lambda c: V(0, 0.01, c.z))
    joint('robe_top', ROBE_TOP)
    joint('robe_foot', ROBE_FOOT)
    with bone('spine'):
        verts, faces, _ = loft(torso_rings())
        part('torso', verts, faces, M['team'], inside=lambda c: V(0, 0.01, c.z))
    joint('pelvis', PELVIS)
    joint('waist', WAIST)


N_SASH = 14
SASH_RINGS = [(0.762, 0.181, 0.155, 0.0), (0.806, 0.19, 0.164, 0.0), (0.85, 0.186, 0.16, 0.0)]
KNOT = 300
SASH_ENDS = [(-7, 0.47, 5.5), (8, 0.55, 5.0)]
SASH_FRINGE = 0.02
SASH_LIFT = 0.006
POUCH = 214


def on_sash(degrees, out=0.0):
    z0, rx, ry, _ = SASH_RINGS[1]
    a = math.radians(degrees)
    normal = V(math.cos(a) / rx, math.sin(a) / ry, 0).normalized()
    return V(rx * math.cos(a), ry * math.sin(a), z0) + out * normal, normal


def sash():
    rings = [ellipse(0, cy, z, rx, ry, N_SASH, 360 / N_SASH / 2) for z, rx, ry, cy in SASH_RINGS]
    verts, faces, _ = loft(rings)
    with bone('hips'):
        part('sash', verts, faces, M['sash'], inside=lambda c: V(0, 0.01, c.z))
        sash_knot()
        sash_ends()
        pouch()


def sash_knot():
    knot, out = on_sash(KNOT, 0.012)
    along = V(0, 0, 1).cross(out)
    box('sash-knot', knot, [out, along, V(0, 0, 1)], (0.024, 0.032, 0.034), M['sash'], 0.7)
    ring = knot + 0.04 * along + 0.002 * out
    tube('sash-ring', ring - 0.006 * out, ring + 0.006 * out, [(0, 0.022), (1, 0.022)], M['trim'], n=6, phase=30)


def sash_ends():
    lower = front_triangles(skirt_rings())
    z0, rx, ry, _ = SASH_RINGS[0]
    for k, (turn, end_z, half) in enumerate(SASH_ENDS):
        top = []
        for d in (-half * 0.8, 0, half * 0.8):
            b = math.radians(KNOT + turn + d)
            top.append(V(rx * math.cos(b), ry * math.sin(b) - SASH_LIFT, z0 + 0.01))
        rows = [top]
        for z, spread in (((z0 + end_z) / 2, half * 0.95), (end_z, half)):
            rows.append([on_front(lower, 0.2 * math.cos(math.radians(KNOT + turn + d)), z, SASH_LIFT)
                         for d in (-spread, 0, spread)])
        fringed(f'sash-end-{k}', rows, M['sash'], V(0, -1, 0))


def fringed(name, rows, mat, out):
    last = rows[-1]
    tips = [last[0] - V(0, 0, SASH_FRINGE), last[0].lerp(last[1], 0.5) - V(0, 0, 0.4 * SASH_FRINGE),
            last[1] - V(0, 0, SASH_FRINGE), last[1].lerp(last[2], 0.5) - V(0, 0, 0.4 * SASH_FRINGE),
            last[2] - V(0, 0, SASH_FRINGE)]
    verts, faces, _ = loft(rows, closed=False)
    n = len(verts)
    verts += tips
    base = n - 3
    faces += [(base, n, n + 1), (base, n + 1, base + 1), (base + 1, n + 1, n + 2), (base + 1, n + 2, n + 3),
              (base + 1, n + 3, base + 2), (base + 2, n + 3, n + 4)]
    part(name, verts, faces, mat, outward=out)


def pouch():
    at, out = on_sash(POUCH, 0.024)
    at = at - V(0, 0, 0.07)
    down, across = V(0, 0, -1), V(0, 0, 1).cross(out)
    box('pouch', at, [down, across, out], (0.042, 0.036, 0.02), M['leather'], 0.85)
    box('pouch-flap', at + V(0, 0, 0.028) + 0.012 * out, [down, across, out], (0.016, 0.039, 0.013), M['boots'], 0.9)


BOOT_AT = [(V(-0.088, -0.13, 0), -10), (V(0.092, -0.12, 0), 12)]
BOOT_RINGS = [
    (0.0, [(0.056, -0.034), (0.046, 0.034), (0.04, -0.152)]),
    (0.022, [(0.057, -0.032), (0.047, 0.035), (0.041, -0.148)]),
    (0.058, [(0.055, -0.026), (0.046, 0.034), (0.036, -0.114)]),
    (0.13, [(0.05, -0.02), (0.042, 0.03), (0.034, -0.062)]),
]
SOLE_BAND = 0
HIP_X, HIP_Z, KNEE_AHEAD = 0.09, 0.68, 0.025


def boots():
    for k, (at, yaw) in enumerate(BOOT_AT):
        s = 'r' if at.x < 0 else 'l'
        turn = Matrix.Rotation(math.radians(yaw), 3, 'Z')
        rings = []
        for z, (side, heel, toe) in BOOT_RINGS:
            outline = [side, heel, (-heel[0], heel[1]), (-side[0], side[1]), (-toe[0], toe[1]), toe]
            rings.append([at + turn @ V(x, y, z) for x, y in outline])
        verts, faces, bands = loft(rings)
        face_mats = [1 if b == SOLE_BAND else 0 for b in bands]
        with bone(f'foot_{s}'):
            part(f'boot-{k}', verts, faces, [M['boots'], M['sole']], face_mats, inside=at + V(0, -0.05, 0.06))
        ankle = at + turn @ V(0, -0.02, 0.06)
        hip = V(math.copysign(HIP_X, at.x), 0.0, HIP_Z)
        joint(f'hip_{s}', hip)
        joint(f'knee_{s}', hip.lerp(ankle, 0.5) + KNEE_AHEAD * (turn @ V(0, -1, 0)))
        joint(f'ankle_{s}', ankle)
        joint(f'toe_{s}', at + turn @ V(0, -0.13, 0.015))


NECK, CROWN_TOP = V(0, 0.02, 1.17), V(0, 0.0, 1.47)
SKULL = [
    (1.226, [(0, -0.13), (0.04, -0.122), (0.078, -0.094), (0.104, -0.035), (0.104, 0.06), (0, 0.116)]),
    (1.286, [(0, -0.142), (0.046, -0.133), (0.094, -0.112), (0.124, -0.032), (0.124, 0.07), (0, 0.138)]),
    (1.336, [(0, -0.154), (0.042, -0.122), (0.09, -0.118), (0.13, -0.03), (0.13, 0.075), (0, 0.148)]),
    (1.384, [(0, -0.153), (0.048, -0.149), (0.097, -0.129), (0.132, -0.03), (0.13, 0.077), (0, 0.15)]),
    (1.428, [(0, -0.132), (0.05, -0.128), (0.095, -0.108), (0.126, -0.02), (0.124, 0.075), (0, 0.142)]),
    (1.472, [(0, -0.088), (0.045, -0.084), (0.08, -0.066), (0.1, -0.01), (0.098, 0.06), (0, 0.108)]),
]
SKULL_TOP = V(0, 0.01, 1.494)
FACE_QUADS = {0, 1, 2, 7, 8, 9}
SKIN_QUADS = [FACE_QUADS, FACE_QUADS, FACE_QUADS, FACE_QUADS, set()]


def skull_rings():
    return [head_ring(z, half) for z, half in SKULL]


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


EYE = [(0.028, 1.341), (0.058, 1.353), (0.088, 1.345), (0.06, 1.327)]
LID = [(0.03, 1.332, 0.002), (0.086, 1.335, 0.002), (0.058, 1.315, 0.006)]
NOSE = dict(top=V(0, -0.154, 1.386), bridge=V(0, -0.18, 1.354), hump=V(0, -0.204, 1.316),
            tip=V(0, -0.232, 1.268), under=V(0, -0.186, 1.248), wing=V(0.032, -0.168, 1.258),
            cheek=V(0.022, -0.15, 1.332))
BROW = [
    [(0.008, -0.16, 1.386), (0.008, -0.186, 1.37), (0.008, -0.16, 1.354)],
    [(0.072, -0.144, 1.402), (0.076, -0.175, 1.388), (0.074, -0.14, 1.37)],
]
BROW_TIP = (0.13, -0.126, 1.404)
BROW_TUFTS = [((0.03, -0.186, 1.376), (0.11, -0.158, 1.398), 0.016)]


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
               V(s * 0.2, -1, 0.6), M['hair'], bulge=0.005, ridge=0.006)


TACHE = [
    [(0.008, -0.198, 1.254), (0.008, -0.214, 1.238), (0.008, -0.188, 1.228)],
    [(0.056, -0.192, 1.236), (0.06, -0.216, 1.212), (0.056, -0.186, 1.2)],
]
TACHE_TIP = (0.094, -0.204, 1.13)
TACHE_LOCK = ((0.026, -0.222, 1.232), (0.08, -0.218, 1.15), 0.016)


def moustache():
    for s in (-1, 1):
        root = [V(s * x, y, z) for x, y, z in TACHE[0]]
        middle = [V(s * x, y, z) for x, y, z in TACHE[1]]
        verts = root + middle + [V(s * TACHE_TIP[0], TACHE_TIP[1], TACHE_TIP[2])]
        faces = [(0, 1, 4, 3), (1, 2, 5, 4), (2, 0, 3, 5), (3, 4, 6), (4, 5, 6), (5, 3, 6)]
        part(f'moustache-{s}', verts, faces, M['grey'], inside=sum(verts, Vector()) / len(verts))
        root, end, width = TACHE_LOCK
        strand(f'moustache-lock-{s}', V(s * root[0], root[1], root[2]), V(s * end[0], end[1], end[2]), width,
               V(s * 0.4, -1, 0.1), M['grey'], bulge=0.007, ridge=0.006)


HAIR_FALL = (52, 13, [
    (1.41, 0.13, 0.136, 0.012, 0.0, 0.0),
    (1.3, 0.155, 0.16, 0.014, 0.012, 0.0),
    (1.18, 0.158, 0.158, 0.036, 0.014, 0.036),
])
HAIR_OVER = (66, 11, [
    (1.4, 0.128, 0.134, 0.014, 0.0, 0.0),
    (1.31, 0.164, 0.17, 0.016, 0.012, 0.0),
    (1.25, 0.17, 0.172, 0.026, 0.014, 0.034),
])
SIDE_LOCKS = [
    (V(0.13, -0.074, 1.36), V(0.164, -0.064, 1.15), 0.026, 0.024),
    (V(0.146, -0.03, 1.37), V(0.18, -0.014, 1.14), 0.03, 0.024),
    (V(0.15, 0.03, 1.37), V(0.176, 0.06, 1.16), 0.03, 0.02),
]
BACK_LOCKS = [
    (V(0.0, 0.168, 1.38), V(0.0, 0.214, 1.12), 0.036, 0.016),
    (V(0.086, 0.15, 1.38), V(0.112, 0.196, 1.13), 0.032, 0.016),
]


def hair_layer(name, spec):
    start, n, levels = spec
    rings = [hair_ring(*level, start, n, k == len(levels) - 1) for k, level in enumerate(levels)]
    verts, faces, _ = loft(rings, closed=False)
    part(name, verts, faces, M['hair'], inside=lambda c: V(0, 0.01, min(c.z, 1.32)))


def hair():
    hair_layer('hair-fall', HAIR_FALL)
    hair_layer('hair-over', HAIR_OVER)
    for s in (-1, 1):
        for k, (root, tip, width, bulge) in enumerate(SIDE_LOCKS):
            strand(f'lock-{s}-{k}', V(s * root.x, root.y, root.z), V(s * tip.x, tip.y, tip.z), width,
                   V(s * 0.9, -0.4, 0.1), M['hair'], bulge=bulge)
    for k, (root, tip, width, bulge) in enumerate(BACK_LOCKS):
        for s in ((1,) if root.x == 0 else (-1, 1)):
            strand(f'back-lock-{k}-{s}', V(s * root.x, root.y, root.z), V(s * tip.x, tip.y, tip.z), width,
                   V(s * 0.3, 1, 0), M['hair'], bulge=bulge)


BEARD = [
    [(0.124, -0.07, 1.31), (0.12, -0.098, 1.272), (0.104, -0.122, 1.244), (0.072, -0.14, 1.228),
     (0.036, -0.148, 1.22), (0.0, -0.15, 1.217)],
    [(0.136, -0.08, 1.19), (0.134, -0.13, 1.17), (0.118, -0.166, 1.158), (0.084, -0.186, 1.15),
     (0.042, -0.196, 1.146), (0.0, -0.198, 1.144)],
    [(0.13, -0.1, 1.07), (0.128, -0.16, 1.06), (0.11, -0.196, 1.052), (0.076, -0.214, 1.046),
     (0.038, -0.222, 1.042), (0.0, -0.224, 1.04)],
    [(0.096, -0.13, 0.94), (0.094, -0.18, 0.932), (0.08, -0.205, 0.926), (0.056, -0.218, 0.922),
     (0.028, -0.222, 0.926), (0.0, -0.222, 0.932)],
    [(0.05, -0.15, 0.83), (0.058, -0.178, 0.81), (0.058, -0.196, 0.8), (0.04, -0.204, 0.816),
     (0.016, -0.206, 0.85), (0.0, -0.205, 0.872)],
]
BEARD_RIDGE = 0.008
BEARD_SPLIT, TUCK, TUCK_BACK = 1, 0.35, 0.012
BEARD_ROOT, BEARD_TIP = V(0, -0.1, 1.2), V(0, -0.19, 0.81)
BEARD_LOCKS = [
    (V(0.05, -0.226, 1.02), V(0.052, -0.214, 0.83), 0.024, 0.01),
    (V(0.1, -0.2, 1.04), V(0.076, -0.204, 0.9), 0.022, 0.01),
    (V(0.02, -0.234, 0.99), V(0.016, -0.214, 0.87), 0.02, 0.008),
]
STREAKS = [((0.072, 1.14), (0.064, 0.95), 0.018), ((0.098, 1.1), (0.084, 0.97), 0.012)]
STREAK_LIFT = 0.006


def beard_ring(level, k):
    half = [V(*p) for p in level]
    ring = []
    for i, p in enumerate(half):
        ridge = (len(half) - 1 - i) % 2 == 0
        if k > 0 and ridge:
            p = p + V(0, -BEARD_RIDGE, 0)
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
        surface = front_triangles(lower, closed=False)
        for k, ((x, z), (px, pz), width) in enumerate(STREAKS):
            for s in (-1, 1):
                root = on_front(surface, s * x, z, STREAK_LIFT)
                tip = on_front(surface, s * px, pz, STREAK_LIFT)
                strand(f'streak-{k}-{s}', root, tip, width, V(s * 0.25, -1, 0), M['grey'], bulge=0.004, ridge=0.004)
    joint('beard_root', BEARD_ROOT)
    joint('beard_tip', BEARD_TIP)


N_CAP = 10
CAP = [
    (1.425, 1.372, 0.152, 0.16, 0.012, 0.0),
    (1.468, 1.416, 0.156, 0.164, 0.012, 0.0),
    (1.474, 1.422, 0.138, 0.144, 0.01, 0.0),
    (1.56, 1.53, 0.122, 0.126, 0.0, 0.008),
    (1.64, 1.625, 0.094, 0.096, -0.026, 0.012),
    (1.7, 1.696, 0.064, 0.064, -0.066, 0.008),
    (1.726, 1.732, 0.04, 0.04, -0.112, 0.0),
    (1.712, 1.718, 0.024, 0.024, -0.158, 0.0),
]
CAP_TIP = V(0, -0.212, 1.664)
CAP_BAND = 0
CAP_DENT = 3
CLASP_AT = (0.0, 1.446)


def cap_rings():
    rings = []
    for front, back, rx, ry, cy, dent in CAP:
        zs = [front + (back - front) * (1 + math.sin(math.tau * i / N_CAP)) / 2 for i in range(N_CAP)]
        ring = ellipse(0, cy, 0, rx, ry, N_CAP, 0, zs)
        ring[CAP_DENT] = ring[CAP_DENT] - dent * V(math.cos(math.tau * CAP_DENT / N_CAP),
                                                    math.sin(math.tau * CAP_DENT / N_CAP), 0)
        rings.append(ring)
    return rings


def cap():
    rings = cap_rings()
    verts, faces, bands = loft(rings)
    face_mats = [1 if b == CAP_BAND else 0 for b in bands]
    apex = len(verts)
    verts.append(CAP_TIP)
    last = (len(CAP) - 1) * N_CAP
    faces += [(last + i, last + (i + 1) % N_CAP, apex) for i in range(N_CAP)]
    face_mats += [0] * N_CAP
    axis = [V(0, cy, (front + back) / 2) for front, back, _, _, cy, _ in CAP] + [CAP_TIP + V(0, 0.02, 0.0)]
    part('cap', verts, faces, [M['team'], M['sash']], face_mats, inside=nearest_on_polyline(axis))
    x, z = CLASP_AT
    centre = on_front(front_triangles(rings[:2]), x, z, 0.0)
    out = V(0, -1, 0.1).normalized()
    cone('cap-clasp', centre - 0.004 * out, centre + 0.012 * out, 0.02, M['trim'], n=4, back=None)


def head():
    with bone('head'):
        skull()
        face()
        moustache()
        hair()
        cap()
    joint('neck', NECK)
    joint('crown', CROWN_TOP)


R_SHOULDER, R_ELBOW, R_WRIST = V(-0.205, 0.005, 1.065), V(-0.325, 0.04, 0.885), V(-0.385, -0.085, 0.985)
L_SHOULDER, L_ELBOW, L_WRIST = V(0.205, 0.005, 1.065), V(0.32, 0.05, 0.875), V(0.27, -0.13, 0.84)
SLEEVE = [(0, 0.08), (1.1, 0.071)]
CUFF = [(-0.12, 0.066), (0.5, 0.082), (1.0, 0.118)]
CUFF_LINING = [(0.74, 0.088), (1.0, 0.11)]
CUFF_AT = 0.92
SLEEVE_DROOP = 0.07
N_CUFF = 6


def drooped(rings, cuff, flare):
    for p in rings[-1]:
        drop = cuff.z - p.z
        if drop > 0:
            p.z -= SLEEVE_DROOP * drop / flare
    return rings


def sleeve(side, shoulder, elbow, wrist, fist):
    s = side[0]
    with bone(f'upper_arm_{s}'):
        tube(f'sleeve-{side}', shoulder, elbow, SLEEVE, M['team'])
    with bone(f'forearm_{s}'):
        tube(f'wrist-{side}', elbow.lerp(wrist, 0.55), fist, [(0, 0.032), (1, 0.03)], M['skin'], n=4, phase=45)
        cuff = elbow.lerp(wrist, CUFF_AT)
        rings = drooped(segment(elbow, cuff, CUFF, N_CUFF, 30), cuff, CUFF[-1][1])
        verts, faces, _ = loft(rings)
        part(f'bell-{side}', verts, faces, M['team'], inside=nearest_on_line(elbow, cuff))
        rings = drooped(segment(elbow, cuff, CUFF_LINING, N_CUFF, 30), cuff, CUFF[-1][1])
        verts, faces, _ = loft(rings)
        part(f'bell-lining-{side}', verts, faces, M['lining'], inside=nearest_on_line(elbow, cuff))
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', elbow)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', fist)


PALM = (0.04, 0.016, 0.042)
FINGERS = [(-0.03, 0.044, 0.0095), (-0.01, 0.05, 0.01), (0.01, 0.048, 0.0095), (0.029, 0.038, 0.0085)]
FINGER_CURL = 0.3
THUMB = (0.012, 0.054)


def palm_frame(elbow, wrist):
    ahead = wrist - elbow
    ahead = V(ahead.x, ahead.y, 0).normalized()
    up = V(0, 0, 1)
    return ahead, up, ahead.cross(up)


def palm_at(elbow, wrist):
    ahead, _, _ = palm_frame(elbow, wrist)
    return wrist + 0.045 * ahead


def open_hand(elbow=L_ELBOW, wrist=L_WRIST):
    ahead, up, across = palm_frame(elbow, wrist)
    palm = palm_at(elbow, wrist)
    sleeve('left', L_SHOULDER, elbow, wrist, palm)
    with bone('hand_l'):
        box('palm', palm, [ahead, up, across], PALM, M['skin'], 0.88)
        knuckles = palm + PALM[0] * ahead + 0.004 * up
        for k, (x, length, width) in enumerate(FINGERS):
            way = (ahead + FINGER_CURL * up + 0.15 * x / 0.03 * across).normalized()
            centre = knuckles + x * across + 0.5 * length * way
            side = way.cross(up).normalized()
            box(f'finger-{k}', centre, [way, way.cross(side), side], (0.5 * length, 0.0085, width), M['skin'], 0.8)
        back, out = THUMB
        root = palm - back * ahead - PALM[2] * across
        way = (ahead - 0.8 * across + 0.3 * up).normalized()
        box('thumb-left', root + 0.5 * out * way, [way, up, way.cross(up)], (0.5 * out, 0.012, 0.014),
            M['skin'], 0.75)


STAFF_GRIP = V(-0.40, -0.125, 1.005)
STAFF_UP = V(-0.035, -0.012, 1.0).normalized()
FERRULE = 0.075
STAFF = [
    (None, 0.024, V(0, 0, 0)),
    ('ferrule', 0.025, V(0, 0, 0)),
    (-0.6, 0.031, V(0.006, -0.004, 0)),
    (-0.5, 0.026, V(0, 0, 0)),
    (0.0, 0.026, V(0, 0, 0)),
    (0.3, 0.03, V(-0.006, 0.004, 0)),
    (0.56, 0.028, V(0, 0, 0)),
    (0.6, 0.036, V(0, 0, 0)),
    (0.64, 0.036, V(0, 0, 0)),
    (0.68, 0.04, V(0, 0, 0)),
]
STAFF_BANDS = [1, 0, 0, 0, 0, 0, 0, 1, 0]
STAFF_TWIST = 20
HORNS = [
    [(0.0, 0.0, 0.0), (0.03, 0.03, 0.006), (0.058, 0.085, -0.004), (0.058, 0.148, 0.006), (0.03, 0.2, 0.0)],
    [(0.0, 0.0, 0.0), (-0.03, 0.03, -0.006), (-0.058, 0.085, 0.004), (-0.058, 0.148, -0.006), (-0.03, 0.2, 0.0)],
]
HORN_RADII = [0.026, 0.023, 0.018, 0.013, 0.008]
CRYSTAL_AT, CRYSTAL_R, CRYSTAL_H = 0.81, 0.038, 0.07
CRYSTAL = [(-0.056, 0.0), (-0.022, 1.0), (0.026, 0.92), (CRYSTAL_H, 0.0)]
N_CRYSTAL = 6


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


def staff_parts():
    across = V(1, 0, 0)
    deep = STAFF_UP.cross(across).normalized()
    stations = staff_stations()
    rings = rod_rings(stations, 5, STAFF_TWIST)
    rings[0] = [V(p.x, p.y, 0.0) for p in rings[0]]
    verts, faces, bands = loft(rings)
    face_mats = [STAFF_BANDS[b] for b in bands]
    axis = [p for p, _ in stations]
    part('staff', verts, faces, [M['wood'], M['trim']], face_mats, inside=nearest_on_polyline(axis))
    part('staff-top', rings[-1], [tuple(range(5))], M['wood'], outward=STAFF_UP)

    cleft = stations[-1][0]
    for k, horn in enumerate(HORNS):
        path = [cleft + x * across + h * STAFF_UP + d * deep for x, h, d in horn]
        bent_tube(f'horn-{k}', path, HORN_RADII, M['wood'], n=4, end=path[-1] + 0.02 * (path[-1] - path[-2]).normalized())
    return crystal()


def crystal():
    c = STAFF_GRIP + CRYSTAL_AT * STAFF_UP
    u = V(1, 0, 0)
    w = STAFF_UP.cross(u).normalized()
    verts, faces = [], []
    rings = []
    for t, k in CRYSTAL:
        if k == 0.0:
            verts.append(c + t * STAFF_UP)
            rings.append(len(verts) - 1)
            continue
        first = len(verts)
        for i in range(N_CRYSTAL):
            a = math.tau * i / N_CRYSTAL + 0.3
            verts.append(c + t * STAFF_UP + k * CRYSTAL_R * (math.cos(a) * u + math.sin(a) * w))
        rings.append(first)
    bottom, low, high, top = rings
    for i in range(N_CRYSTAL):
        j = (i + 1) % N_CRYSTAL
        faces += [(bottom, low + j, low + i), (low + i, low + j, high + j, high + i), (high + i, high + j, top)]
    part('crystal', verts, faces, M['light'], inside=c)
    return c + CRYSTAL_H * STAFF_UP


def staff():
    with bone('hand_r'):
        top = staff_parts()
        hand('right', STAFF_GRIP, STAFF_UP, R_WRIST - R_ELBOW)
    sleeve('right', R_SHOULDER, R_ELBOW, R_WRIST, STAFF_GRIP)
    hold('r', STAFF_GRIP, top, top + V(0, -0.1, 0))


CLIPS = robed(hanging(fit({
    'move': ('run', {'heavy': 0.2, 'stride': 0.4, 'lift': 0.2, 'lean': 8.0, 'off': 'steady'}),
    'attack': ('point', {}),
    'cast': ('hurl', {}),
    'stun': ('dazed', {}),
    'death': ('knees', {'slump': 0.8, 'dropped': True, 'behind': -0.06}),
}, pole='r', free=('attack', 'cast'), ahead=1.0, between=True)))
RIG = Rig(bones={'robe': ('root', 'robe_top', 'robe_foot'), 'beard': ('head', 'beard_root', 'beard_tip')}, clips=CLIPS)


def build(gear=None, raised=None):
    reset()
    make_materials()
    boots()
    robe()
    sash()
    head()
    beard()
    staff()
    open_hand(*(raised or (L_ELBOW, L_WRIST)))
    if gear is not None:
        gear()
    return RIG


def main():
    finish('alatar', rig=build())


if __name__ == '__main__':
    main()
