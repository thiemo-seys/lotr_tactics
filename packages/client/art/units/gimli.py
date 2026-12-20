import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from clips import tweened
from kit import (
    BOOTS,
    CLOTH,
    EYES,
    LEATHER,
    MAIL,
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
    newell,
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

BEARD = 0x7E4527
SKIN = 0xD9A07E
TUNIC = 0x5E6A48
STRAP = 0x3B2A1F
SOLE = 0x211915
LINING = 0x33281F

M = {}


def make_materials():
    M.update(
        team=team_material(),
        lining=material('lining', LINING, roughness=0.95),
        steel=material('steel', STEEL, roughness=0.5, metallic=0.1),
        mail=material('mail', MAIL, roughness=0.8, metallic=0.05),
        beard=material('beard', BEARD, roughness=0.9),
        skin=material('skin', SKIN, roughness=0.85),
        leather=material('leather', LEATHER, roughness=0.85),
        strap=material('strap', STRAP, roughness=0.85),
        boots=material('boots', BOOTS, roughness=0.9),
        sole=material('sole', SOLE, roughness=0.9),
        cloth=material('cloth', CLOTH, roughness=0.9),
        tunic=material('tunic', TUNIC, roughness=0.9),
        trim=trim_material(),
        wood=material('wood', WOOD, roughness=0.85),
        eyes=material('eyes', EYES, roughness=0.6),
    )


def rivet(name, at, out, size=0.012, height=0.01):
    out = Vector(out).normalized()
    at = Vector(at)
    cone(name, at - 0.004 * out, at + height * out, size, M['trim'], n=4, phase=45, back=None)


def ring_band(name, rings, mats, band_mats, inside):
    verts, faces, bands = loft(rings)
    part(name, verts, faces, mats, [band_mats[b] for b in bands], inside=inside)


LEAN = 5

RIGHT_ANKLE, RIGHT_YAW = V(-0.165, 0.065, 0.10), -16
LEFT_ANKLE, LEFT_YAW = V(0.17, -0.07, 0.10), 14

SOLE_OUTLINE = [(0.0, -0.152), (0.062, -0.13), (0.091, -0.022), (0.075, 0.074), (0.0, 0.092)]
BOOT_RINGS = [
    (0.0, SOLE_OUTLINE),
    (0.028, SOLE_OUTLINE),
    (0.075, [(0.0, -0.112), (0.06, -0.1), (0.087, -0.014), (0.072, 0.07), (0.0, 0.086)]),
    (0.15, [(0.0, -0.058), (0.06, -0.046), (0.08, 0.0), (0.068, 0.066), (0.0, 0.08)]),
]
BOOT_BANDS = [0, 1, 1]
CUFF = [(0.102, 1.3, 1.22, 0.008), (0.18, 1.2, 1.2, 0.0)]


def outline(half):
    return half + [(-x, y) for x, y in reversed(half[1:-1])]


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


N_MAIL = 12
MAIL_PHASE = 15
SKIRT = [
    (0.265, 0.274, 0.234, 0.0),
    (0.36, 0.256, 0.216, 0.0),
    (0.43, 0.274, 0.24, -0.005),
    (0.505, 0.284, 0.246, -0.005),
]
SKIRT_BANDS = [0, 0, 1]
HEM_DAG = 0.014
CHEST = [
    (0.45, 0.254, 0.219, -0.005),
    (0.615, 0.305, 0.235, 0.0),
    (0.715, 0.291, 0.196, 0.01),
]
PELVIS, WAIST = V(0, 0, 0.33), V(0, -0.005, 0.47)
STUDS = [40, 75, 140, 105]
BUCKLE_AT = V(0, -0.24, 0.467)


def mail_ring(z, rx, ry, cy, dag=0.0):
    zs = [z - (dag if i % 2 else 0.0) for i in range(N_MAIL)]
    return ellipse(0, cy, z, rx, ry, N_MAIL, MAIL_PHASE, zs)


def torso():
    rings = [mail_ring(*level, dag=HEM_DAG if k == 0 else 0.0) for k, level in enumerate(SKIRT)]
    verts, faces, bands = loft(rings)
    face_mats = [SKIRT_BANDS[b] for b in bands]
    hem = rings[0]
    for i in range(N_MAIL):
        a, b = hem[i], hem[(i + 1) % N_MAIL]
        mid = (a + b) / 2
        out = V(mid.x, mid.y, 0).normalized()
        verts.append(V(mid.x, mid.y, 0.205) + 0.028 * out)
        faces.append((i, (i + 1) % N_MAIL, len(verts) - 1))
        face_mats.append(2)
    with bone('hips'):
        part('skirt', verts, faces, [M['mail'], M['leather'], M['tunic']], face_mats, inside=lambda c: V(0, 0, c.z))
        belt_fittings()
    rings = [mail_ring(*level) for level in CHEST]
    verts, faces, _ = loft(rings)
    with bone('spine'):
        part('chest', verts, faces, M['mail'], inside=lambda c: V(0, 0, c.z))
    joint('pelvis', PELVIS)
    joint('waist', WAIST)


def belt_fittings():
    z0, rx0, ry0, cy0 = SKIRT[2]
    z1, rx1, ry1, cy1 = SKIRT[3]
    z, rx, ry, cy = (z0 + z1) / 2, (rx0 + rx1) / 2 + 0.004, (ry0 + ry1) / 2 + 0.004, (cy0 + cy1) / 2
    for a in STUDS:
        for s in (-1, 1):
            r = math.radians(270 + s * a)
            at = V(rx * math.cos(r), cy + ry * math.sin(r), z)
            rivet(f'stud-{s}-{a}', at, V(math.cos(r) / rx, math.sin(r) / ry, 0), 0.013, 0.01)
    buckle('buckle', BUCKLE_AT, (0.052, 0.044), (0.03, 0.022), 0.014)


def buckle(name, at, outer, inner, depth):
    ox, oz = outer
    ix, iz = inner
    front = [V(x, -depth, z) for x, z in ((-ox, -oz), (ox, -oz), (ox, oz), (-ox, oz))]
    back = [V(1.06 * p.x, 0.0, 1.06 * p.z) for p in front]
    hole = [V(x, -depth, z) for x, z in ((-ix, -iz), (ix, -iz), (ix, iz), (-ix, iz))]
    deep = [V(p.x, -0.002, p.z) for p in hole]
    verts = [at + p for p in front + back + hole + deep]
    faces, mats = [], []
    for i in range(4):
        j = (i + 1) % 4
        faces += [(i, j, 8 + j, 8 + i), (4 + i, 4 + j, j, i), (8 + i, 8 + j, 12 + j, 12 + i)]
        mats += [0, 0, 0]
    faces.append((12, 13, 14, 15))
    mats.append(1)
    faces = wind(verts, faces, inside=at + V(0, 0.03, 0))
    part(name, verts, faces, [M['trim'], M['strap']], mats)


R_SHOULDER, R_ELBOW = V(-0.30, 0.02, 0.64), V(-0.385, 0.0, 0.47)
R_WRIST, R_FIST = V(-0.392, -0.11, 0.497), V(-0.392, -0.162, 0.505)
L_SHOULDER, L_ELBOW = V(0.30, 0.02, 0.64), V(0.39, 0.0, 0.475)

SLEEVE = [(0, 0.104), (0.9, 0.088), (1.12, 0.093)]
FOREARM = [(-0.2, 0.072), (0.4, 0.08)]
BRACER = [(0.28, 0.095), (0.62, 0.093), (1.0, 0.085)]
BRACER_STRAP = [(0.44, 0.098), (0.54, 0.097)]
FIST = [(-0.055, 0.052), (0.018, 0.062), (0.06, 0.028), (0.058, -0.032), (0.018, -0.06), (-0.055, -0.054)]
FINGERS = [(-0.058, 1.0), (-0.019, 0.9), (0.019, 0.9), (0.058, 1.0)]
KNUCKLES = (1, 2, 3)


def arm(side, shoulder, elbow, wrist, fist, fist_up, detail=True):
    s = side[0]
    with bone(f'upper_arm_{s}'):
        tube(f'sleeve-{side}', shoulder, elbow, SLEEVE, [M['mail'], M['leather']], [0, 1], n=8, phase=22.5)
    with bone(f'forearm_{s}'):
        tube(f'forearm-{side}', elbow, wrist, FOREARM, M['tunic'])
        tube(f'bracer-{side}', elbow, wrist, BRACER, M['leather'], phase=30)
        if detail:
            tube(f'bracer-strap-{side}', elbow, wrist, BRACER_STRAP, M['strap'], phase=30)
            ahead = (wrist - elbow).normalized()
            out = V(1 if shoulder.x > 0 else -1, 0, 0)
            out = (out - out.dot(ahead) * ahead).normalized()
            for k, t in enumerate((0.76, 0.9)):
                rivet(f'bracer-stud-{side}-{k}', elbow.lerp(wrist, t) + 0.088 * out, out, 0.011, 0.009)
    with bone(f'hand_{s}'):
        hand(side, fist, fist_up, wrist - elbow, detail)
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', elbow)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', fist)


def hand(side, fist, grip, forearm, fingers):
    ahead = forearm.normalized()
    along = Vector(grip) - Vector(grip).dot(ahead) * ahead
    along = along.normalized()
    across = ahead.cross(along)
    if across.x * fist.x < 0:
        across = -across
    stations = FINGERS if fingers else [FINGERS[0], FINGERS[-1]]
    rings = []
    for h, k in stations:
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
    if fingers:
        base = fist - 0.028 * ahead - 0.062 * across + 0.026 * along
        end = fist + 0.04 * ahead - 0.07 * across + 0.04 * along
        half = ((end - base).length / 2 + 0.008, 0.02, 0.017)
        box(f'thumb-{side}', base.lerp(end, 0.5), [(end - base).normalized(), along, across], half, M['skin'], 0.75)


NECK = V(0, 0.02, 0.79)
HEAD = [
    (0.78, [(0.0, -0.13), (0.055, -0.125), (0.105, -0.09), (0.132, -0.02), (0.13, 0.065), (0.092, 0.13),
            (0.0, 0.15)]),
    (0.848, [(0.0, -0.172), (0.055, -0.165), (0.11, -0.118), (0.142, -0.03), (0.14, 0.072), (0.1, 0.14),
             (0.0, 0.16)]),
    (0.878, [(0.0, -0.176), (0.062, -0.174), (0.122, -0.142), (0.149, -0.035), (0.144, 0.075), (0.103, 0.143),
             (0.0, 0.163)]),
    (0.905, [(0.0, -0.18), (0.055, -0.152), (0.115, -0.136), (0.148, -0.035), (0.145, 0.077), (0.104, 0.144),
             (0.0, 0.164)]),
    (0.93, [(0.0, -0.182), (0.06, -0.176), (0.118, -0.142), (0.15, -0.035), (0.146, 0.078), (0.105, 0.145),
            (0.0, 0.165)]),
]
SKIN_COLUMNS = [set(), {0, 1, 10, 11}, {0, 1, 2, 9, 10, 11}, {0, 1, 2, 9, 10, 11}]


def head():
    with bone('head'):
        skull()
        face()
        hair()
    joint('neck', NECK)


def head_ring(z, half):
    left = [V(x, y, z) for x, y in half]
    return left + [mirror(p) for p in reversed(left[1:-1])]


def skull():
    rings = [head_ring(z, half) for z, half in HEAD]
    n = len(rings[0])
    verts, faces, bands = loft(rings)
    face_mats = [0 if k % n in SKIN_COLUMNS[b] else 1 for k, b in enumerate(bands)]
    part('head', verts, faces, [M['skin'], M['beard']], face_mats, inside=V(0, 0.0, 0.86))


NOSE = {
    'root': V(0, -0.186, 0.922),
    'bridge': V(0, -0.21, 0.897),
    'top': V(0, -0.242, 0.871),
    'tip': V(0, -0.254, 0.852),
    'under': V(0, -0.234, 0.837),
    'base': V(0, -0.198, 0.838),
}
NOSE_SIDE = {
    'cheek': V(0.03, -0.174, 0.912),
    'side': V(0.023, -0.2, 0.9),
    'ball': V(0.041, -0.231, 0.857),
    'wing': V(0.052, -0.207, 0.846),
    'alar': V(0.052, -0.174, 0.861),
}
NOSE_FACES = [
    ('root', 'side', 'bridge'), ('root', 'cheek', 'side'), ('bridge', 'side', 'ball'), ('bridge', 'ball', 'top'),
    ('top', 'ball', 'tip'), ('tip', 'ball', 'under'), ('ball', 'wing', 'under'), ('under', 'wing', 'base'),
    ('side', 'cheek', 'alar'), ('side', 'alar', 'ball'), ('ball', 'alar', 'wing'),
]

EYE = [(0.024, -0.172, 0.902), (0.057, -0.161, 0.915), (0.099, -0.147, 0.906), (0.06, -0.163, 0.892)]
BROW = [
    [(0.016, -0.19, 0.937), (0.018, -0.203, 0.925), (0.02, -0.19, 0.913)],
    [(0.07, -0.183, 0.952), (0.068, -0.197, 0.936), (0.066, -0.178, 0.923)],
    [(0.128, -0.152, 0.963), (0.13, -0.165, 0.948), (0.126, -0.15, 0.932)],
]
BROW_TUFT = (0.156, -0.138, 0.97)


def nose():
    verts = list(NOSE.values())
    index = {(name, 0): i for i, name in enumerate(NOSE)}
    for s in (1, -1):
        for name, p in NOSE_SIDE.items():
            index[(name, s)] = len(verts)
            verts.append(V(s * p.x, p.y, p.z))
    faces = [tuple(index[(k, 0 if k in NOSE else s)] for k in corners) for s in (1, -1) for corners in NOSE_FACES]
    part('nose', verts, faces, M['skin'], inside=V(0, -0.16, 0.88))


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


HAIR_FALL = (72, 11, [
    (0.958, 0.152, 0.15, 0.02, 0.0, 0.0),
    (0.905, 0.168, 0.168, 0.028, 0.012, 0.0),
    (0.865, 0.175, 0.19, 0.045, 0.016, 0.026),
])


def hair_ring(z, rx, ry, cy, ridge, ragged, start, n, last):
    ring = []
    for i in range(n):
        phi = math.radians(start + (360 - 2 * start) * i / (n - 1))
        out = 1 + (ridge / rx if i % 2 else -0.3 * ridge / rx)
        tip = (ragged * (0.6 + 0.4 * ((i * 7) % 5) / 4) if i % 2 else -0.25 * ragged) if last else 0.0
        ring.append(V(out * rx * math.sin(phi), cy - out * ry * math.cos(phi), z - tip))
    return ring


BACK_LOCKS = [
    (V(0.05, 0.17, 0.925), V(0.07, 0.246, 0.846), 0.03),
    (V(-0.07, 0.165, 0.925), V(-0.104, 0.232, 0.844), 0.028),
]


def hair():
    start, n, levels = HAIR_FALL
    rings = [hair_ring(*level, start, n, k == len(levels) - 1) for k, level in enumerate(levels)]
    verts, faces, _ = loft(rings, closed=False)
    part('hair', verts, faces, M['beard'], inside=lambda c: V(0, 0.02, min(c.z, 0.9)))
    for k, (root, tip, width) in enumerate(BACK_LOCKS):
        strand(f'back-lock-{k}', root, tip, width, V(root.x, 1, 0.5), M['beard'], bulge=0.012, ridge=0.01)


def helmet(made=None):
    with bone('head'):
        (made or cap)()
    joint('crown', V(0, 0.015, 1.152))


N_CAP = 12
CAP = [
    (0.93, 0.19),
    (0.996, 0.193),
    (1.002, 0.173),
    (1.072, 0.158),
    (1.124, 0.1),
]
CAP_TOP = V(0, 0.015, 1.152)
CAP_RIVETS = [235, 305, 160, 20]


def cap():
    rings = [ellipse(0, 0.015, z, r, r * 0.97, N_CAP, 0) for z, r in CAP]
    verts, faces, bands = loft(rings)
    face_mats = [0 if b < 2 else 1 for b in bands]
    apex, last = len(verts), (len(CAP) - 1) * N_CAP
    verts.append(CAP_TOP)
    faces += [(last + i, last + (i + 1) % N_CAP, apex) for i in range(N_CAP)]
    face_mats += [1] * N_CAP
    part('cap', verts, faces, [M['trim'], M['steel']], face_mats, inside=V(0, 0.015, 0.95))
    for a in CAP_RIVETS:
        r = math.radians(a)
        out = V(math.cos(r), math.sin(r), 0)
        at = V(0.193 * math.cos(r), 0.015 + 0.193 * 0.97 * math.sin(r), 0.963)
        rivet(f'cap-rivet-{a}', at, out, 0.014, 0.01)


BEARD_ROWS = [
    [(0.152, -0.035, 0.955), (0.148, -0.085, 0.915), (0.136, -0.125, 0.88), (0.1, -0.155, 0.856),
     (0.05, -0.172, 0.846), (0.0, -0.19, 0.835)],
    [(0.172, -0.06, 0.81), (0.168, -0.15, 0.785), (0.14, -0.2, 0.775), (0.1, -0.232, 0.768),
     (0.05, -0.24, 0.766), (0.0, -0.265, 0.762)],
    [(0.14, -0.165, 0.675), (0.135, -0.255, 0.664), (0.11, -0.272, 0.66), (0.075, -0.29, 0.657),
     (0.035, -0.288, 0.655), (0.0, -0.314, 0.652)],
    [(0.088, -0.2, 0.575), (0.086, -0.27, 0.568), (0.066, -0.282, 0.565), (0.046, -0.296, 0.562),
     (0.022, -0.29, 0.56), (0.0, -0.305, 0.556)],
    [(0.05, -0.19, 0.49), (0.05, -0.214, 0.482), (0.038, -0.214, 0.486), (0.026, -0.222, 0.478),
     (0.013, -0.218, 0.482), (0.0, -0.225, 0.474)],
]
MOUSTACHE = [
    [(0.008, -0.2, 0.842), (0.008, -0.234, 0.826), (0.008, -0.206, 0.812)],
    [(0.068, -0.212, 0.84), (0.068, -0.248, 0.818), (0.068, -0.218, 0.8)],
    [(0.115, -0.232, 0.792), (0.118, -0.262, 0.776), (0.114, -0.24, 0.76)],
]
MOUSTACHE_TIP = (0.134, -0.262, 0.738)
BRAID_TOP, BRAID_END = V(0.13, -0.258, 0.745), V(0.094, -0.292, 0.605)
BRAID_LINKS = 4
BRAID_WIDTH = 0.024


def beard():
    with bone('head'):
        locks()
        moustache()
        for s in (-1, 1):
            braid(f'braid-{s}', V(s * BRAID_TOP.x, BRAID_TOP.y, BRAID_TOP.z),
                  V(s * BRAID_END.x, BRAID_END.y, BRAID_END.z), BRAID_WIDTH, V(s * 0.3, -1, 0))


def locks():
    rings = []
    for row in BEARD_ROWS:
        right = [V(-x, y, z) for x, y, z in row]
        left = [mirror(p) for p in reversed(right[:-1])]
        rings.append(right + left)
    verts, faces, _ = loft(rings, closed=False)
    part('beard', verts, faces, M['beard'], inside=lambda c: V(0, -0.05, c.z))


def moustache():
    for s in (-1, 1):
        sections = [[V(s * x, y, z) for x, y, z in section] for section in MOUSTACHE]
        verts, faces, _ = loft(sections)
        tip = len(verts)
        verts.append(V(s * MOUSTACHE_TIP[0], MOUSTACHE_TIP[1], MOUSTACHE_TIP[2]))
        faces += [(6, 7, tip), (7, 8, tip), (8, 6, tip)]
        part(f'moustache-{s}', verts, faces, M['beard'], inside=V(s * 0.07, -0.2, 0.81))


def braid(name, top, end, width, out, links=BRAID_LINKS):
    along = end - top
    out = Vector(out).normalized()
    side = out.cross(along).normalized()
    for k in range(links):
        a = top.lerp(end, max(0.0, (k - 0.15) / links))
        b = top.lerp(end, (k + 1) / links)
        shift = (1 if k % 2 else -1) * 0.25 * width * side
        strand(f'{name}-{k}', a + shift, b - shift, width, out, M['beard'], bulge=0.004, ridge=0.009)
    way = along.normalized()
    clasp = top.lerp(end, 0.86)
    tube(f'{name}-clasp', clasp - 0.022 * way, clasp + 0.022 * way, [(0, 0.015), (1, 0.015)], M['trim'], n=4, phase=45)
    strand(f'{name}-tuft', end - 0.01 * way, end + 0.04 * way, 0.02, out, M['beard'], bulge=0.002, ridge=0.005)


def mantle():
    with bone('spine'):
        shoulders()
        hood()


N_MANTLE = 16
MANTLE = [
    (0.39, 0.275, 0.03, 0.02, 0.012),
    (0.405, 0.288, 0.03, 0.014, 0.0),
    (0.315, 0.238, 0.032, 0.0, 0.0),
    (0.16, 0.155, 0.035, 0.0, 0.0),
]


def mantle_z(k, a):
    back, front = max(0.0, math.sin(a)), max(0.0, -math.sin(a))
    shoulder = 0.69 + 0.03 * back + 0.005 * front
    neck = 0.8225 + 0.0275 * math.sin(a)
    return [shoulder - 0.045, shoulder, neck - 0.042, neck][k]


def shoulders():
    rings = []
    for k, (rx, ry, cy, fold, drop) in enumerate(MANTLE):
        ring = []
        for i in range(N_MANTLE):
            a = math.tau * i / N_MANTLE
            r = 1 + (fold / ry if i % 2 else 0.0)
            ring.append(V(r * rx * math.cos(a), cy + r * ry * math.sin(a), mantle_z(k, a) - (drop if i % 2 else 0.0)))
        rings.append(ring)
    verts, faces, _ = loft(rings)
    part('mantle', verts, faces, M['team'], inside=V(0, 0.03, 0.6))


HOOD = [
    (V(0, 0.19, 0.85), V(0.125, 0.1, 0.83), 2.0),
    (V(0, 0.232, 0.826), V(0.145, 0.115, 0.818), 2.0),
    (V(0, 0.285, 0.846), V(0.17, 0.138, 0.832), 2.0),
    (V(0, 0.328, 0.774), V(0.21, 0.19, 0.77), 1.7),
    (V(0, 0.345, 0.672), V(0.188, 0.28, 0.682), 1.6),
]
HOOD_PEAK = V(0, 0.335, 0.53)
HOOD_LINED = 2


def hood():
    rings = []
    for centre, end, q in HOOD:
        ring = []
        for i in range(7):
            u = (i - 3) / 3
            w = 1 - abs(u) ** q
            ring.append(V(u * end.x, end.y + (centre.y - end.y) * w, end.z + (centre.z - end.z) * w))
        rings.append(ring)
    verts, faces, bands = loft(rings, closed=False)
    face_mats = [1 if b < HOOD_LINED else 0 for b in bands]
    last = (len(rings) - 1) * 7
    verts.append(HOOD_PEAK)
    faces += [(last + i, last + i + 1, len(verts) - 1) for i in range(6)]
    face_mats += [0] * 6
    part('hood', verts, faces, [M['team'], M['lining']], face_mats, inside=V(0, 0.2, 0.75))


def cape():
    with bone('cape'):
        folds()
    joint('cape_top', V(0, 0.2, 0.70))
    joint('cape_hem', V(0, 0.39, 0.2))


CAPE = [
    (0.70, 0.70, 0.34, 0.24, 0.03, 30, 0.0),
    (0.52, 0.535, 0.342, 0.282, 0.022, 23, 0.024),
    (0.34, 0.37, 0.362, 0.318, 0.025, 16, 0.042),
    (0.175, 0.235, 0.385, 0.345, 0.03, 12, 0.058),
]
N_CAPE = 13


def folds():
    rings = []
    for k, (middle, edge, rx, ry, cy, spread, fold) in enumerate(CAPE):
        ring = []
        for i in range(N_CAPE):
            a = math.radians(spread + (180 - 2 * spread) * i / (N_CAPE - 1))
            ridge = i % 2
            r = 1 + (fold / ry if ridge else -0.35 * fold / ry)
            z = edge + (middle - edge) * math.sin(a) ** 2
            if k == len(CAPE) - 1:
                z -= 0.01 if ridge else -0.004
            ring.append(V(r * rx * math.cos(a), cy + r * ry * math.sin(a), z))
        rings.append(ring)
    verts, faces, _ = loft(rings, closed=False)
    part('cape', verts, faces, M['team'], inside=lambda c: V(0, 0, c.z))


SHIELD_CENTRE = V(0.43, -0.235, 0.50)
SHIELD_TURN = Matrix.Rotation(math.radians(25), 3, 'Z') @ Matrix.Rotation(math.radians(-8), 3, 'X')
N_SHIELD = 12
SHIELD = [
    (0.262, 0.0),
    (0.257, -0.034),
    (0.228, -0.026),
    (0.165, -0.04),
    (0.1, -0.048),
    (0.07, -0.092),
]
SHIELD_BANDS = [1, 1, 0, 0, 1]
SHIELD_BOSS = -0.11
SHIELD_RIVETS = 8


def shield():
    def ring(r, y):
        angles = (math.tau * (i + 0.5) / N_SHIELD for i in range(N_SHIELD))
        return [V(r * math.cos(a), y, r * math.sin(a)) for a in angles]

    verts, faces, bands = loft([ring(r, y) for r, y in SHIELD])
    face_mats = [SHIELD_BANDS[b] for b in bands]
    apex, last = len(verts), (len(SHIELD) - 1) * N_SHIELD
    verts.append(V(0, SHIELD_BOSS, 0))
    faces += [(last + i, last + (i + 1) % N_SHIELD, apex) for i in range(N_SHIELD)]
    face_mats += [1] * N_SHIELD
    faces.append(tuple(reversed(range(N_SHIELD))))
    face_mats.append(2)
    if newell([verts[i] for i in faces[-2]]).y > 0:
        faces = [tuple(reversed(f)) for f in faces]
    verts = [SHIELD_CENTRE + SHIELD_TURN @ v for v in verts]
    with bone('hand_l'):
        part('shield', verts, faces, [M['team'], M['trim'], M['wood']], face_mats)
        for k in range(SHIELD_RIVETS):
            a = math.tau * k / SHIELD_RIVETS
            at = SHIELD_CENTRE + SHIELD_TURN @ V(0.205 * math.cos(a), -0.031, 0.205 * math.sin(a))
            rivet(f'shield-rivet-{k}', at, SHIELD_TURN @ V(0, -1, 0), 0.012, 0.01)
        grip = SHIELD_CENTRE + SHIELD_TURN @ V(0, 0.02, 0)
        tube('shield-grip', grip - SHIELD_TURN @ V(0.15, 0, 0), grip + SHIELD_TURN @ V(0.15, 0, 0),
             [(0, 0.016), (1, 0.016)], M['strap'], n=4, phase=45)

    fist = SHIELD_CENTRE + SHIELD_TURN @ V(0, 0.052, 0)
    wrist = fist + (L_ELBOW - fist).normalized() * 0.045
    arm('left', L_SHOULDER, L_ELBOW, wrist, fist, V(0, 0, 1), detail=False)
    top = SHIELD_CENTRE + SHIELD_TURN @ V(0, 0, 0.26)
    hold('l', fist, top, top + SHIELD_TURN @ V(0, -0.1, 0))


HAFT = V(-0.02, -0.22, 1.0).normalized()
BLADE_OUT = V(-math.cos(math.radians(12)), -math.sin(math.radians(12)), 0)
HAFT_BELOW, HAFT_ABOVE = 0.19, 0.58
EYE_AT = 0.465

BLADE = [
    ((0.032, 0.058), 0.020),
    ((0.115, 0.075), 0.016),
    ((0.215, 0.165), 0.0),
    ((0.252, 0.088), 0.0),
    ((0.266, 0.0), 0.0),
    ((0.252, -0.092), 0.0),
    ((0.205, -0.188), 0.0),
    ((0.110, -0.088), 0.016),
    ((0.032, -0.058), 0.020),
]
BLADE_SCALE = 1.1
BEVEL = [(0.175, 0.125), (0.205, 0.07), (0.215, 0.0), (0.205, -0.072), (0.168, -0.14)]
INLAY = [(0.07, 0.0), (0.12, 0.03), (0.15, 0.0), (0.12, -0.03)]
AXE_HAND = (R_ELBOW, R_WRIST, R_FIST, HAFT, HAFT_BELOW)


def axe(hand=AXE_HAND, notch=None):
    elbow, wrist, fist, along, below = hand
    grip = fist + (HAFT_BELOW - below) * along
    with bone('hand_r'):
        axe_parts(grip, along, notch)
    arm('right', R_SHOULDER, elbow, wrist, fist, along)
    eye = grip + EYE_AT * along
    hold('r', fist, eye, eye + 0.2 * (BLADE_OUT - BLADE_OUT.dot(along) * along).normalized())


def axe_parts(grip, along, notch):
    out = (BLADE_OUT - BLADE_OUT.dot(along) * along).normalized()
    across = out.cross(along)

    end, top = grip - HAFT_BELOW * along, grip + HAFT_ABOVE * along
    wrap = 0.13 / (HAFT_BELOW + HAFT_ABOVE)
    tube('haft', end, top, [(0, 0.031), (wrap, 0.031), (1, 0.026)], [M['strap'], M['wood']], [0, 1])
    ring = segment(top, top + along, [(0, 0.026)], 6)[0]
    part('finial', ring + [top + 0.03 * along], [(i, (i + 1) % 6, 6) for i in range(6)], M['trim'], inside=top)
    ring = segment(end, end + along, [(0, 0.038)], 6, 30)[0]
    verts = ring + [end - 0.042 * along, end + 0.03 * along]
    faces = [(i, (i + 1) % 6, 6) for i in range(6)] + [(i, (i + 1) % 6, 7) for i in range(6)]
    part('pommel', verts, faces, M['trim'], inside=end)

    eye = grip + EYE_AT * along
    tube('socket', eye - 0.07 * along, eye + 0.07 * along, [(0, 0.045), (0.5, 0.05), (1, 0.045)], M['trim'],
         phase=30)

    def at(u, v, w):
        return eye + BLADE_SCALE * (u * out + v * along) + w * across

    verts, index, bevel = [], {}, {}
    for k, ((u, v), t) in enumerate(BLADE):
        if t == 0:
            index[k] = (len(verts), len(verts))
            verts.append(at(u, v, 0))
        else:
            index[k] = (len(verts), len(verts) + 1)
            verts += [at(u, v, t), at(u, v, -t)]
    for k, (u, v) in enumerate(BEVEL):
        bevel[k] = (len(verts), len(verts) + 1)
        verts += [at(u, v, 0.011), at(u, v, -0.011)]
    cut = list(range(len(verts), len(verts) + len(notch or [])))
    verts += [at(u, v, 0) for u, v in notch or []]
    sides = []
    for side in (0, 1):
        p = {k: index[k][side] for k in index}
        q = {k: bevel[k][side] for k in bevel}
        cheek = [(p[0], p[1], q[0], q[1], q[2], q[3], q[4], p[7], p[8])]
        sides.append(cheek + edge_faces(p, q, cut))
    f0, b0 = index[0]
    f1, b1 = index[1]
    f7, b7 = index[7]
    f8, b8 = index[8]
    walls = [(f0, f1, b1, b0), (f1, index[2][0], b1), (f7, f8, b8, b7), (index[6][0], f7, b7)]
    faces = wind(verts, sides[0], outward=across) + wind(verts, sides[1], outward=-across)
    faces += wind(verts, walls, inside=eye + 0.12 * out)
    part('blade', verts, faces, M['steel'])
    for s in (1, -1):
        points = [at(u, v, s * 0.0125) for u, v in INLAY]
        flat(f'inlay-{s}', points, [(0, 1, 2, 3)], M['trim'], s * across, lift=0.001)


def edge_faces(p, q, cut):
    faces = [(p[1], p[2], q[0]), (q[4], p[6], p[7])]
    faces += [(q[k], p[2 + k], p[3 + k], q[k + 1]) for k in range(4) if k != 1 or not cut]
    if cut:
        n1, n2, n3 = cut
        faces += [(q[1], p[3], n1), (q[1], n1, n2), (q[1], n2, q[2]), (q[2], n2, n3), (q[2], n3, p[4])]
    return faces


RIG = Rig(
    bones={'cape': ('spine', 'cape_top', 'cape_hem')},
    clips=tweened({
        'move': ('run', {'heavy': 1.0}),
        'attack': 'overhand',
        'cast': ('sweep', {'guard': True}),
        'stun': ('dazed', {}),
        'death': ('knees', {}),
    }),
)


def build(cap=None, axe_hand=AXE_HAND, notch=None):
    reset()
    make_materials()
    legs()
    lower = set(bpy.context.scene.objects)
    torso()
    head()
    helmet(cap)
    beard()
    mantle()
    cape()
    shield()
    axe(axe_hand, notch)
    lean([o for o in bpy.context.scene.objects if o not in lower], V(0, 0, 0.33), LEAN)
    return RIG


def main():
    finish('gimli', rig=build())


if __name__ == '__main__':
    main()
