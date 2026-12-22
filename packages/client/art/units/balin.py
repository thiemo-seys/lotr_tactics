import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from clips import fit, hanging
from kit import (
    BOOTS,
    CLOTH,
    EYES,
    STEEL,
    WOOD,
    V,
    bone,
    box,
    cone,
    ellipse,
    finish,
    flat,
    lean,
    loft,
    material,
    mirror,
    part,
    reset,
    segment,
    strand,
    team_material,
    trim_material,
    tube,
    wind,
)
from rig import Rig, hold, joint

BEARD = 0xE8E4DA
SKIN = 0xD9A07E
COAT = 0x6E2430
WOOL = 0x8C8F86
BELT = 0x5A4630
SILVER = 0xE4E3DC
STRAP = 0x3B2A1F
SOLE = 0x211915
LINING = 0x4A1A22

M = {}


def make_materials():
    M.update(
        team=team_material(),
        beard=material('beard', BEARD, roughness=0.9),
        skin=material('skin', SKIN, roughness=0.85),
        coat=material('coat', COAT, roughness=0.9),
        lining=material('lining', LINING, roughness=0.95),
        wool=material('wool', WOOL, roughness=0.95),
        leather=material('leather', BELT, roughness=0.85),
        strap=material('strap', STRAP, roughness=0.85),
        boots=material('boots', BOOTS, roughness=0.9),
        sole=material('sole', SOLE, roughness=0.9),
        cloth=material('cloth', CLOTH, roughness=0.9),
        trim=trim_material(),
        steel=material('steel', STEEL, roughness=0.5, metallic=0.1),
        wood=material('wood', WOOD, roughness=0.85),
        silver=material('silver', SILVER, roughness=0.6),
        eyes=material('eyes', EYES, roughness=0.6),
    )
    M.update(sleeve=M['coat'], cuff=M['wool'])


def rivet(name, at, out, size=0.012, height=0.01):
    out = Vector(out).normalized()
    at = Vector(at)
    cone(name, at - 0.004 * out, at + height * out, size, M['trim'], n=4, phase=45, back=None)


def ring_band(name, rings, mats, band_mats, inside):
    verts, faces, bands = loft(rings)
    part(name, verts, faces, mats, [band_mats[b] for b in bands], inside=inside)


def outline(half):
    return half + [(-x, y) for x, y in reversed(half[1:-1])]


LEAN = 5
PIVOT = V(0, 0, 0.33)


def leaned(p):
    tip = Matrix.Rotation(math.radians(LEAN), 3, 'X')
    return PIVOT + tip @ (Vector(p) - PIVOT)


RIGHT_ANKLE, RIGHT_YAW = V(-0.16, 0.055, 0.10), -15
LEFT_ANKLE, LEFT_YAW = V(0.16, -0.06, 0.10), 12

SOLE_OUTLINE = [(0.0, -0.142), (0.06, -0.124), (0.087, -0.02), (0.073, 0.07), (0.0, 0.085)]
BOOT_RINGS = [
    (0.0, SOLE_OUTLINE),
    (0.026, SOLE_OUTLINE),
    (0.072, [(0.0, -0.104), (0.058, -0.093), (0.083, -0.012), (0.07, 0.066), (0.0, 0.08)]),
    (0.15, [(0.0, -0.054), (0.058, -0.043), (0.077, 0.0), (0.066, 0.062), (0.0, 0.075)]),
]
BOOT_BANDS = [0, 1, 1]
CUFF = [(0.102, 1.3, 1.22, 0.008), (0.178, 1.2, 1.2, 0.0)]


def boot(s, ankle, yaw):
    turn = Matrix.Rotation(math.radians(yaw), 3, 'Z')
    at = V(ankle.x, ankle.y, 0)
    joint(f'toe_{s}', at + turn @ V(0, -0.125, 0.025))
    rings = [[at + turn @ V(x, y, z) for x, y in outline(half)] for z, half in BOOT_RINGS]
    ring_band(f'boot-{s}', rings, [M['sole'], M['boots']], BOOT_BANDS, at + V(0, 0, 0.07))
    top = outline(BOOT_RINGS[-1][1])
    cuff = []
    for z, fold, plain, ragged in CUFF:
        ring = []
        for i, (x, y) in enumerate(top):
            k = fold if i % 2 else plain
            ring.append(at + turn @ V(k * x, k * y + 0.006, z + (ragged if i % 2 == 0 else 0)))
        cuff.append(ring)
    verts, faces, _ = loft(cuff)
    part(f'cuff-{s}', verts, faces, M['leather'], inside=at + V(0, 0, 0.14))


LEGS = [('r', V(-0.11, 0.02, 0.36), RIGHT_ANKLE, RIGHT_YAW), ('l', V(0.11, 0.0, 0.36), LEFT_ANKLE, LEFT_YAW)]
KNEE_AHEAD = 0.014
OVERLAP = 0.035


def legs():
    for s, hip, ankle, yaw in LEGS:
        ahead = Matrix.Rotation(math.radians(yaw), 3, 'Z') @ V(0, -1, 0)
        knee = hip.lerp(ankle, 0.5) + KNEE_AHEAD * ahead
        thigh, shin = (knee - hip).length, (ankle - knee).length
        with bone(f'thigh_{s}'):
            tube(f'thigh-{s}', hip, knee, [(0, 0.09), (1 + OVERLAP / thigh, 0.077)], M['cloth'])
        with bone(f'shin_{s}'):
            tube(f'shin-{s}', knee, ankle, [(-OVERLAP / shin, 0.074), (1, 0.066)], M['cloth'])
        with bone(f'foot_{s}'):
            boot(s, ankle, yaw)
        joint(f'hip_{s}', hip)
        joint(f'knee_{s}', knee)
        joint(f'ankle_{s}', ankle)


N_COAT = 12
COAT_PHASE = 15
SKIRT = [
    (0.315, 0.282, 0.244, 0.0, 0.014),
    (0.37, 0.266, 0.226, 0.0, 0.0),
    (0.43, 0.279, 0.243, -0.005, 0.0),
    (0.505, 0.289, 0.249, -0.005, 0.0),
]
SKIRT_BANDS = [0, 0, 1]
HEM = [(0.235, 0.302, 0.266, 0.0, 0.0, 3.5), (0.262, 0.298, 0.262, 0.0, 0.0, 2.8)]
HEM_BANDS = [1, 0]
CHEST = [
    (0.38, 0.236, 0.2, -0.005, 0.0),
    (0.52, 0.3, 0.236, 0.0, 0.014),
    (0.62, 0.31, 0.24, 0.0, 0.0),
    (0.715, 0.288, 0.198, 0.01, 0.012),
    (0.79, 0.144, 0.12, 0.02, 0.0),
]
PELVIS, WAIST = V(0, 0, 0.33), V(0, -0.005, 0.47)
STUDS = [55, 85, 115, 145, 180]


def coat_ring(z, rx, ry, cy, quilt):
    ring = ellipse(0, cy, z, rx, ry, N_COAT, COAT_PHASE)
    for i, p in enumerate(ring):
        if i % 2:
            out = V(p.x, p.y - cy, 0).normalized()
            p += quilt * out
    return ring


def vent_ring(z, rx, ry, cy, quilt, gap):
    ring = coat_ring(z, rx, ry, cy, quilt)
    middle = ring[2].lerp(ring[3], 0.5)
    t = gap / (180 / N_COAT)
    return [middle.lerp(ring[3], t)] + ring[3:] + ring[:3] + [middle.lerp(ring[2], t)]


def skirt_at(z):
    rings = [coat_ring(*level) for level in SKIRT]
    for k, (low, high) in enumerate(zip(SKIRT, SKIRT[1:])):
        if low[0] <= z <= high[0]:
            t = (z - low[0]) / (high[0] - low[0])
            return [p.lerp(q, t) for p, q in zip(rings[k], rings[k + 1])]
    raise ValueError(z)


def padded_coat(belt=True):
    rings = [vent_ring(*level) for level in HEM] + [vent_ring(*SKIRT[0], 0.0)]
    verts, faces, bands = loft(rings, closed=False)
    with bone('hips'):
        part('hem', verts, faces, [M['coat'], M['lining']], [HEM_BANDS[b] for b in bands],
             inside=lambda c: V(0, 0, c.z))
    rings = [coat_ring(*level) for level in SKIRT]
    verts, faces, bands = loft(rings)
    face_mats = [SKIRT_BANDS[b] if belt else 0 for b in bands]
    with bone('hips'):
        part('skirt', verts, faces, [M['coat'], M['leather']], face_mats, inside=lambda c: V(0, 0, c.z))
        if belt:
            belt_fittings()
            pouch()
    rings = [coat_ring(*level) for level in CHEST]
    verts, faces, _ = loft(rings)
    with bone('spine'):
        part('chest', verts, faces, M['coat'], inside=lambda c: V(0, 0, c.z))
    joint('pelvis', PELVIS)
    joint('waist', WAIST)


def belt_fittings():
    z0, rx0, ry0, cy0, _ = SKIRT[-2]
    z1, rx1, ry1, cy1, _ = SKIRT[-1]
    z, rx, ry, cy = (z0 + z1) / 2, (rx0 + rx1) / 2 + 0.002, (ry0 + ry1) / 2 + 0.002, (cy0 + cy1) / 2
    for a in STUDS:
        for s in (-1, 1) if a < 180 else (1,):
            r = math.radians(270 + s * a)
            at = V(rx * math.cos(r), cy + ry * math.sin(r), z)
            rivet(f'stud-{s}-{a}', at, V(math.cos(r) / rx, math.sin(r) / ry, 0), 0.014, 0.011)


POUCH_AT, POUCH_OUT = V(-0.218, 0.17, 0.4), V(-0.62, 0.78, 0)


def pouch():
    out = POUCH_OUT.normalized()
    along = out.cross(V(0, 0, 1))
    axes = [V(0, 0, -1), along, out]
    box('pouch', POUCH_AT, axes, (0.05, 0.045, 0.025), M['leather'], 0.82)
    box('pouch-flap', POUCH_AT + V(0, 0, 0.03) + 0.014 * out, axes, (0.022, 0.048, 0.014), M['strap'], 0.9)
    rivet('pouch-stud', POUCH_AT + V(0, 0, 0.012) + 0.03 * out, out, 0.009, 0.007)


COLLAR = [(0.705, 0.252, 0.196, 0.012, 0.0, 0.03), (0.77, 0.244, 0.214, 0.024, 0.012, 0.0),
          (0.84, 0.162, 0.142, 0.03, 0.0, 0.0)]


def collar():
    rings = []
    for z, rx, ry, cy, ridge, ragged in COLLAR:
        ring = ellipse(0, cy, z, rx, ry, N_COAT, COAT_PHASE)
        for i, p in enumerate(ring):
            out = V(p.x, p.y - cy, 0).normalized()
            p += (ridge if i % 2 else -0.3 * ridge) * out
            p.z -= ragged * (0.5 + 0.5 * ((i * 5) % 3) / 2) if i % 2 else 0.0
        rings.append(ring)
    verts, faces, _ = loft(rings)
    with bone('spine'):
        part('collar', verts, faces, M['wool'], inside=lambda c: V(0, 0.02, c.z))


NECK, CROWN = V(0, 0.02, 0.79), V(0, 0.03, 1.13)
HEAD = [
    (0.79, [(0.0, -0.13), (0.055, -0.125), (0.105, -0.095), (0.135, -0.02), (0.132, 0.07), (0.095, 0.135),
            (0.0, 0.155)]),
    (0.878, [(0.0, -0.172), (0.06, -0.174), (0.124, -0.144), (0.157, -0.035), (0.155, 0.078), (0.115, 0.155),
             (0.0, 0.178)]),
    (0.905, [(0.0, -0.176), (0.055, -0.151), (0.113, -0.137), (0.159, -0.038), (0.158, 0.08), (0.118, 0.158),
             (0.0, 0.182)]),
    (0.935, [(0.0, -0.178), (0.062, -0.173), (0.122, -0.143), (0.161, -0.035), (0.16, 0.082), (0.12, 0.16),
             (0.0, 0.184)]),
    (0.985, [(0.0, -0.15), (0.066, -0.145), (0.126, -0.117), (0.163, -0.028), (0.162, 0.086), (0.122, 0.158),
             (0.0, 0.182)]),
    (1.045, [(0.0, -0.122), (0.06, -0.118), (0.11, -0.096), (0.142, -0.018), (0.142, 0.08), (0.105, 0.134),
             (0.0, 0.158)]),
    (1.095, [(0.0, -0.078), (0.04, -0.075), (0.072, -0.06), (0.094, -0.008), (0.094, 0.06), (0.068, 0.096),
             (0.0, 0.11)]),
]
SKULL_TOP = V(0, 0.02, 1.124)
FACE_COLUMNS = {0, 1, 2, 9, 10, 11}
BALD_FROM = 4


def head(crown=None):
    with bone('head'):
        skull()
        face()
        hair()
        if crown is not None:
            crown()
    joint('neck', NECK)
    joint('crown', CROWN)


def head_ring(z, half):
    left = [V(x, y, z) for x, y in half]
    return left + [mirror(p) for p in reversed(left[1:-1])]


def skull():
    rings = [head_ring(z, half) for z, half in HEAD]
    n = len(rings[0])
    verts, faces, bands = loft(rings)
    face_mats = [0 if b >= BALD_FROM or k % n in FACE_COLUMNS else 1 for k, b in enumerate(bands)]
    apex, last = len(verts), (len(rings) - 1) * n
    verts.append(SKULL_TOP)
    faces += [(last + i, last + (i + 1) % n, apex) for i in range(n)]
    face_mats += [0] * n
    part('skull', verts, faces, [M['skin'], M['beard']], face_mats, inside=V(0, 0.02, 0.93))


NOSE = {
    'root': V(0, -0.182, 0.924),
    'bridge': V(0, -0.208, 0.898),
    'top': V(0, -0.242, 0.87),
    'tip': V(0, -0.256, 0.848),
    'under': V(0, -0.234, 0.832),
    'base': V(0, -0.196, 0.834),
}
NOSE_SIDE = {
    'cheek': V(0.03, -0.17, 0.914),
    'side': V(0.024, -0.198, 0.9),
    'ball': V(0.043, -0.232, 0.853),
    'wing': V(0.054, -0.206, 0.842),
    'alar': V(0.054, -0.172, 0.858),
}
NOSE_FACES = [
    ('root', 'side', 'bridge'), ('root', 'cheek', 'side'), ('bridge', 'side', 'ball'), ('bridge', 'ball', 'top'),
    ('top', 'ball', 'tip'), ('tip', 'ball', 'under'), ('ball', 'wing', 'under'), ('under', 'wing', 'base'),
    ('side', 'cheek', 'alar'), ('side', 'alar', 'ball'), ('ball', 'alar', 'wing'),
]
EYE = [(0.026, -0.171, 0.903), (0.058, -0.162, 0.914), (0.098, -0.148, 0.905), (0.06, -0.163, 0.894)]
BROW = [
    [(0.016, -0.19, 0.95), (0.018, -0.206, 0.936), (0.02, -0.188, 0.92)],
    [(0.07, -0.186, 0.962), (0.068, -0.204, 0.942), (0.066, -0.182, 0.924)],
    [(0.13, -0.155, 0.962), (0.134, -0.172, 0.942), (0.13, -0.154, 0.922)],
]
BROW_TUFT = (0.182, -0.128, 0.958)


def face():
    nose()
    for s in (-1, 1):
        part(f'eye-{s}', [V(s * x, y, z) for x, y, z in EYE], [(0, 1, 2, 3)], M['eyes'], outward=V(0, -1, 0))
        sections = [[V(s * x, y, z) for x, y, z in section] for section in BROW]
        verts, faces, _ = loft(sections, closed=False)
        tuft = len(verts)
        verts.append(V(s * BROW_TUFT[0], BROW_TUFT[1], BROW_TUFT[2]))
        faces += [(0, 1, 2), (6, 7, tuft), (7, 8, tuft)]
        part(f'brow-{s}', verts, faces, M['beard'], inside=V(s * 0.07, -0.15, 0.93))


def nose():
    verts = list(NOSE.values())
    index = {(name, 0): i for i, name in enumerate(NOSE)}
    for s in (1, -1):
        for name, p in NOSE_SIDE.items():
            index[(name, s)] = len(verts)
            verts.append(V(s * p.x, p.y, p.z))
    faces = [tuple(index[(k, 0 if k in NOSE else s)] for k in corners) for s in (1, -1) for corners in NOSE_FACES]
    part('nose', verts, faces, M['skin'], inside=V(0, -0.16, 0.88))


HAIR_FALL = (74, 284, 11, [
    (1.0, 0.166, 0.152, 0.028, 0.0, 0.0),
    (0.93, 0.212, 0.2, 0.035, 0.016, 0.0),
    (0.845, 0.198, 0.182, 0.045, 0.012, 0.034),
])
HAIR_PUFF = (48, 136, 7, [
    (1.022, 0.156, 0.15, 0.03, 0.0, 0.0),
    (0.955, 0.236, 0.206, 0.035, 0.02, 0.0),
    (0.872, 0.214, 0.19, 0.04, 0.014, 0.03),
])
HAIR_BACK_RISE = 0.03
SIDE_LOCKS = [
    (V(0.214, -0.05, 0.985), V(0.27, -0.01, 0.875), 0.034),
    (V(0.226, 0.06, 0.985), V(0.262, 0.11, 0.85), 0.032),
]
BACK_LOCKS = [
    (V(0.06, 0.215, 0.94), V(0.08, 0.24, 0.82), 0.034),
    (V(-0.075, 0.21, 0.94), V(-0.104, 0.232, 0.825), 0.032),
]


def hair_ring(z, rx, ry, cy, ridge, ragged, start, end, n, last, first):
    ring = []
    for i in range(n):
        phi = math.radians(start + (end - start) * i / (n - 1))
        out = 1 + (ridge / rx if i % 2 else -0.3 * ridge / rx)
        tip = (ragged * (0.6 + 0.4 * ((i * 7) % 5) / 4) if i % 2 else -0.25 * ragged) if last else 0.0
        rise = HAIR_BACK_RISE * max(0.0, -math.cos(phi)) if first else 0.0
        ring.append(V(out * rx * math.sin(phi), cy - out * ry * math.cos(phi), z - tip + rise))
    return ring


def hair_layer(name, spec, side=1):
    start, end, n, levels = spec
    rings = [hair_ring(*level, start, end, n, k == len(levels) - 1, k == 0) for k, level in enumerate(levels)]
    rings = [[V(side * p.x, p.y, p.z) for p in ring] for ring in rings]
    verts, faces, _ = loft(rings, closed=False)
    part(name, verts, faces, M['beard'], inside=lambda c: V(0, 0.03, min(c.z, 0.96)))


def hair():
    hair_layer('hair-fall', HAIR_FALL)
    for s in (-1, 1):
        hair_layer(f'hair-puff-{s}', HAIR_PUFF, s)
        for k, (root, tip, width) in enumerate(SIDE_LOCKS):
            root, tip = V(s * root.x, root.y, root.z), V(s * tip.x, tip.y, tip.z)
            strand(f'side-lock-{s}-{k}', root, tip, width, V(s, 0.2, 0.1), M['beard'], bulge=0.014, ridge=0.012)
    for k, (root, tip, width) in enumerate(BACK_LOCKS):
        strand(f'back-lock-{k}', root, tip, width, V(root.x, 1, 0.3), M['beard'], bulge=0.012, ridge=0.01)


BEARD_ROWS = [
    [(0.166, -0.03, 0.955), (0.162, -0.09, 0.9), (0.15, -0.13, 0.872), (0.108, -0.162, 0.855),
     (0.055, -0.176, 0.846), (0.0, -0.186, 0.838)],
    [(0.188, -0.06, 0.81), (0.186, -0.14, 0.79), (0.17, -0.21, 0.775), (0.125, -0.245, 0.768),
     (0.062, -0.262, 0.764), (0.0, -0.28, 0.76)],
    [(0.182, -0.12, 0.725), (0.178, -0.2, 0.712), (0.162, -0.262, 0.704), (0.118, -0.29, 0.7),
     (0.058, -0.302, 0.697), (0.0, -0.318, 0.694)],
    [(0.17, -0.17, 0.655), (0.165, -0.24, 0.648), (0.15, -0.3, 0.643), (0.108, -0.322, 0.64),
     (0.054, -0.33, 0.637), (0.0, -0.344, 0.635)],
    [(0.155, -0.19, 0.585), (0.15, -0.262, 0.578), (0.136, -0.312, 0.573), (0.098, -0.333, 0.57),
     (0.049, -0.34, 0.567), (0.0, -0.352, 0.565)],
    [(0.138, -0.2, 0.5), (0.133, -0.27, 0.495), (0.12, -0.314, 0.49), (0.086, -0.332, 0.487),
     (0.043, -0.338, 0.484), (0.0, -0.35, 0.482)],
    [(0.112, -0.194, 0.41), (0.108, -0.254, 0.403), (0.097, -0.296, 0.398), (0.07, -0.31, 0.395),
     (0.035, -0.315, 0.392), (0.0, -0.322, 0.39)],
    [(0.074, -0.205, 0.3), (0.072, -0.24, 0.262), (0.066, -0.27, 0.238), (0.045, -0.276, 0.258),
     (0.022, -0.28, 0.3), (0.0, -0.284, 0.336)],
]
BEARD_PARTS = 3
BEARD_OVERLAP = 0.3
BEARD_RIDGE = 0.011
BEARD_ROOT, BEARD_TIP = V(0, -0.29, 0.645), V(0, -0.29, 0.3)
MOUSTACHE = [
    [(0.008, -0.204, 0.838), (0.008, -0.242, 0.822), (0.008, -0.208, 0.802)],
    [(0.072, -0.216, 0.836), (0.076, -0.262, 0.81), (0.072, -0.228, 0.786)],
    [(0.13, -0.252, 0.784), (0.138, -0.29, 0.762), (0.126, -0.266, 0.738)],
]
MOUSTACHE_TIP = (0.168, -0.31, 0.665)
BEARD_LOCK = (V(0.18, -0.15, 0.79), V(0.17, -0.236, 0.668), 0.03)
HANGING_LOCK = (V(0.112, -0.336, 0.61), V(0.088, -0.326, 0.43), 0.026)


def beard_rings(rows):
    rings = []
    for row in rows:
        right = [V(-x, y, z) for x, y, z in row]
        ring = right + [mirror(p) for p in reversed(right[:-1])]
        for i, p in enumerate(ring):
            if i % 2:
                p += BEARD_RIDGE * V(p.x, p.y + 0.05, 0).normalized()
        rings.append(ring)
    return rings


def beard(rows=BEARD_ROWS):
    rings = beard_rings(rows)
    top = rings[:BEARD_PARTS + 1]
    tucked = [a.lerp(b, BEARD_OVERLAP) + V(0, 0.006, 0) for a, b in zip(rings[BEARD_PARTS], rings[BEARD_PARTS - 1])]
    hanging_rows = [tucked] + rings[BEARD_PARTS:]
    for name, bone_name, levels in (('beard', 'head', top), ('beard-hanging', 'beard', hanging_rows)):
        verts, faces, _ = loft(levels, closed=False)
        with bone(bone_name):
            part(name, verts, faces, M['beard'], inside=lambda c: V(0, -0.05, c.z))
    with bone('head'):
        moustache()
        locks('beard-lock', BEARD_LOCK, V(1, -0.6, 0))
    with bone('beard'):
        locks('hanging-lock', HANGING_LOCK, V(0.25, -1, 0))
    joint('beard_root', BEARD_ROOT)
    joint('beard_tip', BEARD_TIP)


def moustache():
    for s in (-1, 1):
        sections = [[V(s * x, y, z) for x, y, z in section] for section in MOUSTACHE]
        verts, faces, _ = loft(sections)
        tip = len(verts)
        verts.append(V(s * MOUSTACHE_TIP[0], MOUSTACHE_TIP[1], MOUSTACHE_TIP[2]))
        faces += [(6, 7, tip), (7, 8, tip), (8, 6, tip)]
        part(f'moustache-{s}', verts, faces, M['beard'], inside=V(s * 0.07, -0.2, 0.81))


def locks(name, lock, out):
    root, tip, width = lock
    for s in (-1, 1):
        strand(f'{name}-{s}', V(s * root.x, root.y, root.z), V(s * tip.x, tip.y, tip.z), width,
               V(s * out.x, out.y, out.z), M['beard'], bulge=0.01, ridge=0.01)


SLEEVE = [(0, 0.106), (0.45, 0.112), (1.12, 0.088)]
FOREARM = [(-0.2, 0.074), (0.32, 0.082)]
CUFF_ROLL = [(0.28, 0.094), (0.37, 0.104), (0.98, 0.087)]
FIST = [(-0.055, 0.052), (0.018, 0.062), (0.06, 0.028), (0.058, -0.032), (0.018, -0.06), (-0.055, -0.054)]
FINGERS = [(-0.058, 1.0), (-0.019, 0.9), (0.019, 0.9), (0.058, 1.0)]
KNUCKLES = (1, 2, 3)


def arm(side, shoulder, elbow, wrist, fist, fist_up):
    s = side[0]
    with bone(f'upper_arm_{s}'):
        tube(f'sleeve-{side}', shoulder, elbow, SLEEVE, M['sleeve'], n=8, phase=22.5)
    with bone(f'forearm_{s}'):
        tube(f'forearm-{side}', elbow, wrist, FOREARM, M['sleeve'])
        tube(f'cuff-{side}', elbow, wrist, CUFF_ROLL, M['cuff'], phase=30)
    with bone(f'hand_{s}'):
        hand(side, fist, fist_up, wrist - elbow)
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', elbow)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', fist)


def hand(side, fist, grip, forearm):
    ahead = forearm.normalized()
    along = Vector(grip) - Vector(grip).dot(ahead) * ahead
    along = along.normalized()
    across = ahead.cross(along)
    if across.x * fist.x < 0:
        across = -across
    rings = []
    for h, k in FINGERS:
        ring = []
        for i, (a, c) in enumerate(FIST):
            inset = k if i in KNUCKLES else 1.0
            ring.append(fist + h * along + (a * inset if a > 0 else a) * ahead + c * across)
        rings.append(ring)
    verts, faces, _ = loft(rings)
    n = len(FIST)
    last = (len(rings) - 1) * n
    faces += [tuple(range(n)), tuple(range(last, last + n))]
    part(f'fist-{side}', verts, faces, M['skin'], inside=fist)
    base = fist - 0.028 * ahead - 0.062 * across + 0.026 * along
    end = fist + 0.04 * ahead - 0.07 * across + 0.04 * along
    half = ((end - base).length / 2 + 0.008, 0.02, 0.017)
    box(f'thumb-{side}', base.lerp(end, 0.5), [(end - base).normalized(), along, across], half, M['skin'], 0.75)


R_SHOULDER, R_ELBOW = V(-0.30, 0.02, 0.64), V(-0.385, 0.0, 0.47)
R_WRIST, R_FIST = V(-0.392, -0.11, 0.497), V(-0.392, -0.162, 0.505)
HAFT = V(-0.05, -0.1, 1.0).normalized()
BLADE_OUT = V(-math.cos(math.radians(15)), -math.sin(math.radians(15)), 0)
BUTT_AT, EYE_AT, TOP_AT = -0.488, 0.56, 0.66
BLADE_SCALE = 0.72

AXE_BLADE = [
    ((0.035, 0.05), 0.02),
    ((0.14, 0.06), 0.013),
    ((0.235, 0.085), 0.0),
    ((0.255, -0.02), 0.0),
    ((0.225, -0.175), 0.0),
    ((0.14, -0.085), 0.013),
    ((0.035, -0.05), 0.02),
]
AXE_BEVEL = [(0.192, 0.064), (0.212, -0.018), (0.186, -0.122)]
AXE_INLAY = [(0.07, 0.0), (0.105, 0.026), (0.14, 0.0), (0.105, -0.026)]
BINDINGS = [(0.3, 0.38), (-0.2, -0.12)]


def axe():
    with bone('hand_r'):
        axe_parts()
    arm('right', R_SHOULDER, R_ELBOW, R_WRIST, R_FIST, HAFT)
    eye = R_FIST + EYE_AT * HAFT
    hold('r', R_FIST, eye, eye + 0.2 * (BLADE_OUT - BLADE_OUT.dot(HAFT) * HAFT).normalized())


def axe_parts():
    grip, along = R_FIST, HAFT
    out = (BLADE_OUT - BLADE_OUT.dot(along) * along).normalized()
    across = out.cross(along)

    end, top = grip + BUTT_AT * along, grip + TOP_AT * along
    tube('haft', end, top, [(0, 0.024), (1, 0.022)], M['wood'])
    for k, (a, b) in enumerate(BINDINGS):
        tube(f'binding-{k}', grip + a * along, grip + b * along, [(0, 0.028), (1, 0.028)], M['strap'], phase=30)
    ring = segment(end, end + along, [(0, 0.03)], 6, 30)[0]
    shoe = [p + 0.06 * along for p in ring]
    verts = ring + shoe + [end - 0.005 * along]
    faces = [(i, (i + 1) % 6, 6 + (i + 1) % 6, 6 + i) for i in range(6)] + [(i, (i + 1) % 6, 12) for i in range(6)]
    part('shoe', verts, faces, M['trim'], inside=end + 0.03 * along)
    tube('neck', top - 0.03 * along, top + 0.004 * along, [(0, 0.024), (1, 0.03)], M['trim'], phase=30)
    cone('spike', top, top + 0.07 * along, 0.03, M['trim'], n=4, phase=45)

    eye = grip + EYE_AT * along
    collar = [(0, 0.026), (0.5, 0.036), (1, 0.026)]
    tube('collar', eye - 0.11 * along, eye - 0.06 * along, collar, M['trim'])
    rings = segment(eye - 0.06 * along, eye + 0.07 * along, [(0, 0.036), (1, 0.033)], 6, 30)
    verts, faces, _ = loft(rings)
    part('socket', verts, faces, M['steel'], inside=eye)

    def at(u, v, w):
        return eye + BLADE_SCALE * (u * out + v * along) + w * across

    verts, index, bevel = [], [], []
    for (u, v), t in AXE_BLADE:
        if t == 0:
            index.append((len(verts), len(verts)))
            verts.append(at(u, v, 0))
        else:
            index.append((len(verts), len(verts) + 1))
            verts += [at(u, v, t), at(u, v, -t)]
    for u, v in AXE_BEVEL:
        bevel.append((len(verts), len(verts) + 1))
        verts += [at(u, v, 0.009), at(u, v, -0.009)]
    sides = []
    for side in (0, 1):
        p = [i[side] for i in index]
        q = [i[side] for i in bevel]
        sides.append([(p[0], p[1], p[5], p[6]), (p[1], q[0], q[1], q[2], p[5]), (p[1], p[2], q[0]),
                      (q[0], p[2], p[3], q[1]), (q[1], p[3], p[4], q[2]), (q[2], p[4], p[5])])
    walls = [(index[0][0], index[1][0], index[1][1], index[0][1]), (index[1][0], index[2][0], index[1][1]),
             (index[5][0], index[6][0], index[6][1], index[5][1]), (index[4][0], index[5][0], index[5][1])]
    faces = wind(verts, sides[0], outward=across) + wind(verts, sides[1], outward=-across)
    faces += wind(verts, walls, inside=eye + 0.09 * out)
    part('blade', verts, faces, M['steel'])
    (u0, _), t0 = AXE_BLADE[0]
    (u1, _), t1 = AXE_BLADE[1]
    for s in (1, -1):
        points = [at(u, v, s * (t0 + (t1 - t0) * (u - u0) / (u1 - u0))) for u, v in AXE_INLAY]
        flat(f'inlay-{s}', points, [(0, 1, 2, 3)], M['trim'], s * across, lift=0.0015)


L_SHOULDER = V(0.30, 0.02, 0.64)
POLE = V(0.41, -0.115, 0.0)
L_ELBOW, L_FIST = V(0.405, 0.035, 0.49), V(POLE.x, POLE.y, 0.645)
POLE_TOP = 1.56
BAR = 1.47
FLAG_U = [0.012, 0.045, 0.215, 0.27]
FLAG_FOLD = [0.014, 0.0, 0.0, 0.012]
FLAG_ROWS = [BAR, 1.25, 1.03]
FLAG_TAIL = 0.36
FLAG_CURL = 0.035
DEVICE_AT = (0.125, 1.235)
DEVICE_SIZE = (0.19, 0.28)

DEVICE = [
    (-0.3, 0.0), (0.3, 0.0), (0.12, 0.17), (-0.12, 0.17), (0.15, 0.38), (-0.15, 0.38),
    (0.34, 0.44), (0.34, 0.6), (-0.3, 0.6), (-0.52, 0.56),
    (-0.25, 0.68), (0.25, 0.68), (0.25, 0.78), (0.1, 0.8), (-0.1, 0.8), (-0.25, 0.78),
    (0.28, 0.98), (0.0, 0.98), (-0.28, 0.98),
]
DEVICE_FACES = [
    (0, 1, 2, 3), (3, 2, 4, 5), (5, 4, 6, 7, 8, 9),
    (10, 11, 12, 13, 14, 15), (12, 16, 13), (13, 17, 14), (14, 18, 15),
]
STAR = [(0.0, 1.0), (0.55, 0.0), (0.0, -1.0), (-0.55, 0.0)]
STARS_AT, STARS_RADIUS, STAR_SIZE = (0.0, 0.72), 0.5, 0.06


def standard(cloth=None):
    with bone('hand_l'):
        banner_pole()
    with bone('hand_l', follows=cloth):
        banner()
    shoulder = leaned(L_SHOULDER)
    wrist = L_FIST + (L_ELBOW - L_FIST).normalized() * 0.045
    arm('left', shoulder, L_ELBOW, wrist, L_FIST, V(0, 0, 1))
    top = POLE + V(0, 0, POLE_TOP)
    hold('l', L_FIST, top, top + V(0, -0.1, 0))


def flag_y(u):
    for (u0, f0), (u1, f1) in zip(zip(FLAG_U, FLAG_FOLD), zip(FLAG_U[1:], FLAG_FOLD[1:])):
        if u <= u1:
            return f0 + (f1 - f0) * (u - u0) / (u1 - u0)
    return FLAG_FOLD[-1]


def banner_pole():
    tube('pole', POLE, POLE + V(0, 0, POLE_TOP), [(0, 0.021), (1, 0.018)], M['wood'])
    tube('ferrule', POLE, POLE + V(0, 0, 0.07), [(0, 0.025), (1, 0.024)], M['trim'], phase=30)
    top = POLE + V(0, 0, POLE_TOP)
    tube('socket', top - V(0, 0, 0.05), top, [(0, 0.022), (1, 0.027)], M['trim'], phase=30)
    ring = segment(top, top + V(0, 0, 1), [(0, 0.034)], 4, 0)[0]
    verts = ring + [top + V(0, 0, 0.11), top - V(0, 0, 0.03)]
    faces = [(i, (i + 1) % 4, 4) for i in range(4)] + [(i, (i + 1) % 4, 5) for i in range(4)]
    part('finial', verts, faces, M['trim'], inside=top + V(0, 0, 0.02))
    bar_end = POLE + V(FLAG_TAIL + 0.012, 0.0, BAR + 0.012)
    tube('bar', POLE + V(0, 0, BAR + 0.012), bar_end, [(0, 0.015), (1, 0.013)], M['wood'], n=4, phase=45)
    cone('bar-knob', bar_end - V(0.03, 0, 0), bar_end, 0.02, M['trim'], n=4, phase=45)


def banner():
    def at(u, z, lift=0.0):
        return V(POLE.x + u, POLE.y + flag_y(u) + lift, z)

    grid = [[at(u, z) for u in FLAG_U] for z in FLAG_ROWS]
    verts, faces, _ = loft(grid, closed=False)
    top_tail, low_tail = len(verts), len(verts) + 1
    verts += [V(POLE.x + FLAG_TAIL, POLE.y + FLAG_CURL, FLAG_ROWS[0]),
              V(POLE.x + FLAG_TAIL, POLE.y + FLAG_CURL, FLAG_ROWS[2])]
    n = len(FLAG_U)
    faces += [(n - 1, top_tail, 2 * n - 1), (2 * n - 1, low_tail, 3 * n - 1)]
    part('banner', verts, faces, M['team'], outward=V(0, -1, 0))

    cu, cz = DEVICE_AT
    du, dz = DEVICE_SIZE
    for name, lift, normal in (('front', -0.004, V(0, -1, 0)), ('back', 0.004, V(0, 1, 0))):
        points = [at(cu - du * u, cz - dz / 2 + dz * v, lift) for u, v in DEVICE]
        part(f'device-{name}', points, DEVICE_FACES, M['silver'], outward=normal)
        for k in range(7):
            a = math.radians(30 + 120 * k / 6)
            su, sv = STARS_AT[0] + STARS_RADIUS * math.cos(a), STARS_AT[1] + STARS_RADIUS * math.sin(a)
            points = [at(cu - du * (su + STAR_SIZE * x), cz - dz / 2 + dz * (sv + STAR_SIZE * y), lift)
                      for x, y in STAR]
            part(f'star-{name}-{k}', points, [(0, 1, 2, 3)], M['silver'], outward=normal)


OVERHAND = {'wide': 0.4, 'slant': 25}
CLIPS = hanging(fit({
    'move': ('run', {'heavy': 1.0}),
    'attack': ('overhand', OVERHAND),
    'cast': ('plant', {'rise': 0.26}),
    'stun': ('dazed', {}),
    'death': ('knees', {}),
}, pole='l', free=('cast',)))


def build(girdle=None, coat=None, dress=None, mantle=None, crown=None, beard_rows=None, cloth=None):
    reset()
    make_materials()
    if dress is not None:
        dress()
    legs()
    lower = set(bpy.context.scene.objects)
    (coat or padded_coat)(belt=girdle is None)
    if girdle is not None:
        girdle()
    head(crown)
    collar()
    if mantle is not None:
        mantle()
    beard(beard_rows or BEARD_ROWS)
    axe()
    lean([o for o in bpy.context.scene.objects if o not in lower], PIVOT, LEAN)
    standard(cloth)
    return Rig(bones={'beard': ('head', 'beard_root', 'beard_tip')}, clips=CLIPS)


def main():
    finish('balin', rig=build())


if __name__ == '__main__':
    main()
