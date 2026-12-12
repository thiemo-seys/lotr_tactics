"""Balin, film-look study, design c: Old warrior (designs.json).

Built on design a (balin-a.py, a copy of ../units/balin.py): the same bald head with its white
fringe and tufts, his long white beard, drooping brows and burgundy coat, but a heavier build, made
for fighting: his coat broader and deeper, his shoulders wider and his arms thicker. A ridged dwarf
helm of dark iron is pushed back on his head, its brim high on his bald forehead and its ridge
running back over his crown. A cloak in the team colour hangs from his shoulders to his calves,
lined with fur that shows along its edges and rolls round his shoulders as a thick collar. He holds a
great two-handed axe across his body as Dáin holds his mattock (../units/dain.py): his right fist
low at his right hip, his left further up the haft, its double head over his left shoulder, the
haft passing in front of his beard.

His banner, his Captain's prop, can't be in a hand that holds the axe: it is a small standard on a
short pole strapped to his back, rising over his helm, its flag in the team colour.

The rig is the 1★'s bones with the cloak's (`cape`, as Gimli's) and Dáin's two-handed clips: both
hands on the haft (clips.both_hands()), `smite` and `slam` kept before his beard (`beard`).

    blender --background --factory-startup --python-exit-code 1 --python balin-c.py [-- <out.glb>]

Coordinates are Blender's: z up, the model faces -Y, so his right hand is at -X.
"""

import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from clips import both_hands, fit, hanging
from kit import (
    BOOTS,
    CLOTH,
    EYES,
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
    lean,
    loft,
    lump,
    material,
    newell,
    on_surface,
    part,
    reset,
    team_material,
    trim_material,
    tube,
)
from rig import Rig, hold, joint

BEARD = 0xE8E4DA
SKIN = 0xD9A07E
COAT = 0x6E2430
IRON = 0x5A5F66
FUR = 0x8A6A4A
WOOL = 0x8C8F86
BELT = 0x5A4630
SILVER = 0xE4E3DC

M = {}


def make_materials():
    M.update(
        team=team_material(),
        beard=material('beard', BEARD, roughness=0.9),
        skin=material('skin', SKIN, roughness=0.85),
        coat=material('coat', COAT, roughness=0.9),
        wool=material('wool', WOOL, roughness=0.95),
        iron=material('iron', IRON, roughness=0.55, metallic=0.12),
        fur=material('fur', FUR, roughness=0.95),
        mail=material('mail', MAIL, roughness=0.8, metallic=0.05),
        leather=material('leather', BELT, roughness=0.85),
        boots=material('boots', BOOTS, roughness=0.9),
        cloth=material('cloth', CLOTH, roughness=0.9),
        trim=trim_material(),
        steel=material('steel', STEEL, roughness=0.5, metallic=0.1),
        wood=material('wood', WOOD, roughness=0.85),
        silver=material('silver', SILVER, roughness=0.6),
        eyes=material('eyes', EYES, roughness=0.6),
    )


LEAN = 5
PIVOT = V(0, 0, 0.33)


def leaned(p):
    """Where the lean carries a point of the upper body built upright."""
    tip = Matrix.Rotation(math.radians(LEAN), 3, 'X')
    return PIVOT + tip @ (Vector(p) - PIVOT)


RIGHT_ANKLE, RIGHT_YAW = V(-0.16, 0.055, 0.10), -15
LEFT_ANKLE, LEFT_YAW = V(0.16, -0.06, 0.10), 12

BOOT_RINGS = [
    (0.0, [(0.086, -0.02), (0.072, 0.08), (0.064, -0.138)]),
    (0.062, [(0.086, -0.01), (0.074, 0.08), (0.062, -0.104)]),
    (0.15, [(0.078, 0.0), (0.07, 0.074), (0.062, -0.05)]),
]


def boot(s, ankle, yaw):
    turn = Matrix.Rotation(math.radians(yaw), 3, 'Z')
    joint(f'toe_{s}', V(ankle.x, ankle.y, 0) + turn @ V(0, -0.125, 0.025))
    at = V(ankle.x, ankle.y, 0)
    outlines = [(z, [side, heel, (-heel[0], heel[1]), (-side[0], side[1]), (-toe[0], toe[1]), toe])
                for z, (side, heel, toe) in BOOT_RINGS]
    rings = [[at + turn @ V(x, y, z) for x, y in ring] for z, ring in outlines]
    verts, faces, _ = loft(rings)
    part(f'boot-{s}', verts, faces, M['boots'], inside=at + V(0, 0, 0.07))
    top = outlines[-1][1]
    cuff = [[at + turn @ V(1.24 * x, 1.24 * y + 0.006, z) for x, y in top] for z in (0.105, 0.178)]
    verts, faces, _ = loft(cuff)
    part(f'boot-{s}-cuff', verts, faces, M['leather'], inside=at + V(0, 0, 0.14))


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


TORSO = [
    (0.235, 0.325, 0.282, 0.0),
    (0.37, 0.292, 0.246, 0.0),
    (0.43, 0.305, 0.264, -0.005),
    (0.505, 0.316, 0.27, -0.005),
]
CHEST = [
    (0.38, 0.268, 0.226, -0.005),
    (0.6, 0.35, 0.272, 0.0),
    (0.715, 0.325, 0.222, 0.01),
    (0.79, 0.16, 0.135, 0.02),
]
TORSO_BANDS = [0, 0, 1]
PELVIS, WAIST = V(0, 0, 0.33), V(0, -0.005, 0.47)
BELT = 2
STUDS = [225, 315]


def coat(belt=True):
    rings = [ellipse(0, cy, z, rx, ry, 8, 22.5) for z, rx, ry, cy in TORSO]
    verts, faces, bands = loft(rings)
    face_mats = [TORSO_BANDS[b] if belt else 0 for b in bands]
    with bone('hips'):
        part('skirt', verts, faces, [M['coat'], M['leather']], face_mats, inside=lambda c: V(0, 0, c.z))
        for a in STUDS if belt else ():
            k = a // 45 - 1
            j = (k + 1) % 8
            corners = [rings[BELT][k], rings[BELT][j], rings[BELT + 1][j], rings[BELT + 1][k]]
            at = sum(corners, Vector()) / 4
            out = newell(corners).normalized()
            if out.dot(V(at.x, at.y, 0)) < 0:
                out = -out
            cone(f'stud-{a}', at - 0.004 * out, at + 0.018 * out, 0.027, M['trim'], n=4, phase=45, back=None)
    rings = [ellipse(0, cy, z, rx, ry, 8, 22.5) for z, rx, ry, cy in CHEST]
    verts, faces, _ = loft(rings)
    with bone('spine'):
        part('chest', verts, faces, M['coat'], inside=lambda c: V(0, 0, c.z))
    joint('pelvis', PELVIS)
    joint('waist', WAIST)


NECK, CROWN = V(0, 0.02, 0.79), V(0, 0.03, 1.13)


def head():
    with bone('head'):
        features()
    joint('neck', NECK)
    joint('crown', CROWN)


def features():
    rim = [
        V(-0.112, -0.128, 0.945), V(0.112, -0.128, 0.945), V(0.138, -0.102, 0.884),
        V(0.076, -0.153, 0.849), V(0, -0.163, 0.843), V(-0.076, -0.153, 0.849),
        V(-0.138, -0.102, 0.884),
    ]
    root = V(0, -0.174, 0.904)
    plate = [(rim[i], rim[(i + 1) % 7], root) for i in range(7)]
    part('face', rim + [root], [(i, (i + 1) % 7, 7) for i in range(7)], M['skin'], outward=V(0, -1, 0))

    for s in (-1, 1):
        corners = [(s * 0.03, 0.909), (s * 0.092, 0.913), (s * 0.063, 0.892)]
        verts = [V(x, on_surface(plate, x, z) - 0.006, z) for x, z in corners]
        part(f'eye-{s}', verts, [(0, 1, 2)], M['eyes'], outward=V(0, -1, 0))

    top, hump, tip = V(0, -0.15, 0.938), V(0, -0.205, 0.912), V(0, -0.262, 0.87)
    left, right, under = V(-0.052, -0.155, 0.872), V(0.052, -0.155, 0.872), V(0, -0.17, 0.853)
    verts = [top, hump, tip, left, right, under]
    faces = [(0, 3, 1), (0, 1, 4), (1, 3, 2), (1, 2, 4), (3, 5, 2), (5, 4, 2)]
    part('nose', verts, faces, M['skin'], inside=V(0, -0.12, 0.89))

    half = [
        [(-0.15, -0.108, 0.952), (-0.152, -0.176, 0.926), (-0.148, -0.116, 0.902)],
        [(-0.075, -0.124, 0.978), (-0.078, -0.206, 0.954), (-0.075, -0.134, 0.921)],
        [(0.0, -0.142, 0.962), (0.0, -0.204, 0.94), (0.0, -0.152, 0.914)],
    ]
    sections = [[V(*p) for p in s] for s in half] + [[V(-x, y, z) for x, y, z in s] for s in reversed(half[:-1])]
    verts, faces, _ = loft(sections, closed=False)
    last = 3 * (len(sections) - 1)
    faces += [(0, 1, 2), (last, last + 1, last + 2)]
    part('brows', verts, faces, M['beard'], inside=V(0, -0.09, 0.94))


SKULL = [
    ((0.12, 0.03, 0.80), (0.09, 0.12, 0.80), (0.15, 0.80), (0.10, -0.05, 0.80), (-0.07, 0.80)),
    ((0.158, 0.02, 0.89), (0.125, 0.14, 0.895), (0.18, 0.90), (0.14, -0.09, 0.885), (-0.12, 0.88)),
    ((0.16, 0.02, 0.975), (0.128, 0.145, 0.985), (0.185, 0.99), (0.122, -0.118, 0.966), (-0.14, 0.962)),
    ((0.142, 0.025, 1.05), (0.11, 0.13, 1.058), (0.16, 1.06), (0.108, -0.105, 1.04), (-0.126, 1.036)),
]
SKULL_TOP = V(0, 0.02, 1.11)
FRINGE_BANDS = {0, 1}
FRINGE_FACES = {0, 1, 2, 3}


def head_ring(side, back_corner, back, front_corner, front):
    (sx, sy, sz), (bx, by, bz), (fx, fy, fz) = side, back_corner, front_corner
    return [V(sx, sy, sz), V(bx, by, bz), V(0, back[0], back[1]), V(-bx, by, bz), V(-sx, sy, sz),
            V(-fx, fy, fz), V(0, front[0], front[1]), V(fx, fy, fz)]


def skull():
    rings = [head_ring(*r) for r in SKULL]
    verts, faces, bands = loft(rings)
    face_mats = [1 if b in FRINGE_BANDS and k % 8 in FRINGE_FACES else 0 for k, b in enumerate(bands)]
    apex, last = len(verts), (len(rings) - 1) * 8
    verts.append(SKULL_TOP)
    faces += [(last + i, last + (i + 1) % 8, apex) for i in range(8)]
    face_mats += [0] * 8
    with bone('head'):
        part('skull', verts, faces, [M['skin'], M['beard']], face_mats, inside=V(0, 0.02, 0.93))
        tufts()


TUFTS = [((0.198, 0.055, 0.935), (0.075, 0.1, 0.085), 11), ((-0.198, 0.055, 0.935), (0.075, 0.1, 0.085), 12)]


def tufts():
    for k, (centre, radii, seed) in enumerate(TUFTS):
        lump(f'tuft-{k}', V(*centre), radii, M['beard'], seed, rough=0.22, angles=(0, 0, 0))


FUR_COLLAR = [
    (0.69, 0.31, 0.225, 0.02, 0.0),
    (0.76, 0.36, 0.275, 0.03, 0.04),
    (0.855, 0.175, 0.155, 0.04, 0.0),
]


def fur_collar():
    rings = []
    for z, rx, ry, cy, shag in FUR_COLLAR:
        ring = ellipse(0, cy, z, rx, ry, 12, 0)
        rings.append([p + (shag if i % 2 else 0) * V(p.x, p.y - cy, 0).normalized() for i, p in enumerate(ring)])
    verts, faces, _ = loft(rings)
    with bone('spine'):
        part('fur-collar', verts, faces, M['fur'], inside=lambda c: V(0, 0.03, c.z - 0.05))


def cape():
    with bone('cape'):
        folds()
    joint('cape_top', V(0, 0.22, 0.70))
    joint('cape_hem', V(0, 0.42, 0.17))


def folds():
    levels = [
        (0.72, 0.72, 0.37, 0.27, 0.03, 26, 0.0),
        (0.44, 0.46, 0.385, 0.33, 0.02, 16, 0.035),
        (0.14, 0.21, 0.42, 0.37, 0.03, 8, 0.06),
    ]
    rings = []
    for middle, edge, rx, ry, cy, spread, fold in levels:
        ring = []
        for i in range(9):
            a = math.radians(spread + (180 - 2 * spread) * i / 8)
            k = 1 + (fold / ry if i % 2 else 0)
            z = edge + (middle - edge) * math.sin(a) ** 2
            ring.append(V(k * rx * math.cos(a), cy + k * ry * math.sin(a), z))
        rings.append(ring)
    verts, faces, _ = loft(rings, closed=False)
    face_mats = [1 if k % 8 in (0, 7) else 0 for k in range(len(faces))]
    part('cloak', verts, faces, [M['team'], M['fur']], face_mats, inside=lambda c: V(0, 0, c.z))


HELM = [
    (0.0, 0.198, 1),
    (0.05, 0.205, 0),
    (0.13, 0.162, 0),
    (0.188, 0.088, 0),
]
HELM_TOP = 0.215
HELM_AT = V(0, 0.025, 0.955)
HELM_TIP = -33
HELM_PIVOT = V(0, 0.17, 0.93)
RIDGE = [(-0.215, 0.03), (-0.145, 0.165), (0.0, 0.235), (0.145, 0.165), (0.215, 0.03)]


def helm():
    rings = [ellipse(0, 0, z, r, r * 0.97, 8, 22.5) for z, r, _ in HELM]
    verts, faces, bands = loft(rings)
    face_mats = [HELM[b][2] for b in bands]
    apex, last = len(verts), (len(HELM) - 1) * 8
    verts.append(V(0, 0, HELM_TOP))
    faces += [(last + i, last + (i + 1) % 8, apex) for i in range(8)]
    face_mats += [0] * 8
    tip = Matrix.Rotation(math.radians(HELM_TIP), 4, 'X')
    tip = Matrix.Translation(HELM_PIVOT) @ tip @ Matrix.Translation(-HELM_PIVOT)
    place = tip @ Matrix.Translation(HELM_AT)
    with bone('head'):
        dome = part('helm', verts, faces, [M['iron'], M['trim']], face_mats, inside=lambda c: V(0, 0, c.z))
        dome.data.transform(place)
        ridge = bent_tube('ridge', [V(0, y, z) for y, z in RIDGE], [(0.02, 0.034)] * len(RIDGE), M['iron'], n=3,
                          phase=90, side=V(1, 0, 0))
        ridge.data.transform(place)


BEARD_LEVELS = [
    [(-0.146, -0.072, 0.935), (-0.142, -0.118, 0.882), (-0.076, -0.158, 0.853), (0.0, -0.172, 0.845)],
    [(-0.182, -0.085, 0.80), (-0.174, -0.218, 0.772), (-0.082, -0.248, 0.766), (0.0, -0.278, 0.760)],
    [(-0.168, -0.175, 0.655), (-0.162, -0.298, 0.645), (-0.076, -0.316, 0.64), (0.0, -0.342, 0.635)],
    [(-0.138, -0.205, 0.52), (-0.132, -0.312, 0.51), (-0.064, -0.326, 0.505), (0.0, -0.35, 0.50)],
    [(-0.108, -0.19, 0.40), (-0.104, -0.296, 0.39), (-0.05, -0.30, 0.385), (0.0, -0.318, 0.38)],
    [(-0.072, -0.205, 0.30), (-0.066, -0.27, 0.238), (-0.034, -0.274, 0.272), (0.0, -0.284, 0.342)],
]
BEARD_PARTS = 2
BEARD_OVERLAP = 0.3
BEARD_ROOT, BEARD_TIP = V(0, -0.29, 0.645), V(0, -0.29, 0.3)


def beard():
    rings = []
    for level in BEARD_LEVELS:
        right = [V(*p) for p in level]
        left = [V(-p.x, p.y, p.z) for p in reversed(right[:-1])]
        rings.append(right + left)
    top = rings[:BEARD_PARTS + 1]
    tucked = [a.lerp(b, BEARD_OVERLAP) + V(0, 0.006, 0) for a, b in zip(rings[BEARD_PARTS], rings[BEARD_PARTS - 1])]
    hanging = [tucked] + rings[BEARD_PARTS:]
    for name, bone_name, levels in (('beard', 'head', top), ('beard-hanging', 'beard', hanging)):
        verts, faces, _ = loft(levels, closed=False)
        with bone(bone_name):
            part(name, verts, faces, M['beard'], inside=lambda c: V(0, -0.05, c.z))
    joint('beard_root', BEARD_ROOT)
    joint('beard_tip', BEARD_TIP)

    for s in (-1, 1):
        root = [V(s * 0.01, -0.178, 0.878), V(s * 0.01, -0.212, 0.86), V(s * 0.01, -0.176, 0.846)]
        mid = [V(s * 0.07, -0.2, 0.856), V(s * 0.07, -0.242, 0.834), V(s * 0.07, -0.2, 0.818)]
        tip = V(s * 0.125, -0.282, 0.71)
        verts, faces, _ = loft([root, mid])
        verts.append(tip)
        faces += [(3, 4, 6), (4, 5, 6), (5, 3, 6)]
        with bone('head'):
            part(f'moustache-{s}', verts, faces, M['beard'], inside=V(s * 0.06, -0.17, 0.84))


R_SHOULDER, R_ELBOW = V(-0.32, 0.02, 0.64), V(-0.39, -0.08, 0.45)
L_SHOULDER, L_ELBOW = V(0.32, 0.02, 0.64), V(0.42, -0.14, 0.56)
R_FIST = V(-0.17, -0.40, 0.40)
HAFT = V(math.cos(math.radians(33)), -0.03, math.sin(math.radians(33))).normalized()
L_GRIP = 0.48
HEAD_AT = 0.8
BUTT_AT = -0.18
HEAD_TURN = -10


def arm(side, shoulder, elbow, fist, grip):
    """A padded sleeve, closed past the elbow so its hollow doesn't show as the elbow folds to the haft,
    a forearm with a wool cuff and a big fist closed round the haft, as Dain's."""
    s = side[0]
    with bone(f'upper_arm_{s}'):
        bent_tube(f'sleeve-{side}', [shoulder, shoulder.lerp(elbow, 1.12)], [0.118, 0.096], M['coat'], end='cap')
    ahead = fist - elbow
    along = Vector(grip).normalized()
    ahead_flat = (ahead - ahead.dot(along) * along).normalized()
    wrist = fist - 0.05 * ahead.normalized()
    forearm = [(-0.2, 0.08), (0.3, 0.098), (1.0, 0.088)]
    with bone(f'forearm_{s}'):
        tube(f'forearm-{side}', elbow, wrist, forearm, [M['coat'], M['wool']], [0, 1])
    with bone(f'hand_{s}'):
        box(f'fist-{side}', fist, [ahead_flat, along, ahead_flat.cross(along)], (0.06, 0.064, 0.066), M['skin'], 0.88)
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', elbow)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', fist)


def block(name, a, b, u, v, half_a, half_b, mat):
    """A block from the rectangle round `a` to the one round `b`, each with half-sizes along the unit
    vectors u and v: a tapered bar or a blade. Dain's."""
    verts = []
    for c, (hu, hv) in ((a, half_a), (b, half_b)):
        verts += [c + su * hu * u + sv * hv * v for su, sv in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    faces = [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    return part(name, verts, faces, mat, inside=(a + b) / 2)


def great_axe():
    with bone('hand_r'):
        centre, out = great_axe_parts()
    arm('right', R_SHOULDER, R_ELBOW, R_FIST, HAFT)
    arm('left', L_SHOULDER, L_ELBOW, R_FIST + L_GRIP * HAFT, HAFT)
    hold('r', R_FIST, centre, centre + 0.1 * out)


def great_axe_parts():
    along = HAFT
    butt, top = R_FIST + BUTT_AT * along, R_FIST + (HEAD_AT + 0.1) * along
    tube('haft', butt, top, [(0, 0.03), (1, 0.027)], M['wood'])
    tube('butt', butt - 0.03 * along, butt + 0.05 * along, [(0, 0.04), (1, 0.036)], M['trim'], n=6)
    centre = R_FIST + HEAD_AT * along
    out = V(0, 1, 0).cross(along).normalized()
    out = (Matrix.Rotation(math.radians(HEAD_TURN), 3, along) @ out).normalized()
    depth = along.cross(out)
    block('socket', centre - 0.08 * along, centre + 0.08 * along, out, depth, (0.05, 0.045), (0.05, 0.045), M['trim'])
    block('blade', centre + 0.04 * out, centre + 0.24 * out, along, depth, (0.07, 0.035), (0.18, 0.008), M['steel'])
    block('back-blade', centre - 0.04 * out, centre - 0.15 * out, along, depth, (0.06, 0.03), (0.1, 0.008),
          M['steel'])
    top = centre + 0.1 * along
    cone('spike', top - 0.01 * along, top + 0.1 * along, 0.03, M['trim'], n=4, phase=45)
    return centre, out


POLE_FOOT, POLE_TOP = V(0.15, 0.25, 0.48), V(0.17, 0.27, 1.62)
FLAG_ROWS = [1.5, 1.39, 1.28]
FLAG_U = [0.012, 0.13, 0.2]


def back_standard():
    with bone('spine'):
        tube('pole', POLE_FOOT, POLE_TOP, [(0, 0.02), (1, 0.017)], M['wood'], n=4, phase=45)
        cone('finial', POLE_TOP - V(0, 0, 0.02), POLE_TOP + V(0, 0, 0.1), 0.032, M['trim'], n=4, phase=45, back=None)
        pole = POLE_FOOT.lerp(POLE_TOP, 0.9)
        x0, y0 = POLE_TOP.x, POLE_TOP.y

        def at(u, z):
            return V(x0 + u, y0, z)

        top, notch, bottom = FLAG_ROWS
        verts = [at(FLAG_U[0], top), at(FLAG_U[1], top), at(FLAG_U[2] + 0.06, top - 0.01),
                 at(FLAG_U[1] - 0.02, notch), at(FLAG_U[0], notch),
                 at(FLAG_U[0], bottom), at(FLAG_U[1], bottom), at(FLAG_U[2] + 0.06, bottom - 0.03)]
        faces = [(0, 1, 3, 4), (1, 2, 3), (4, 3, 6, 5), (3, 7, 6)]
        part('flag', verts, faces, M['team'], outward=V(0, -1, 0))
        tube('bar', at(0, top + 0.012), at(FLAG_U[2] + 0.07, top + 0.012), [(0, 0.012), (1, 0.011)], M['wood'], n=4,
             phase=45)
        del pole


CLIPS = hanging(both_hands(fit({
    'idle': ('ready', {}),
    'move': ('run', {'heavy': 1.0}),
    'attack': ('smite', {'beard': True}),
    'cast': ('slam', {'beard': True}),
    'stun': ('dazed', {'low': 1.0}),
    'death': ('knees', {'dropped': True}),
    'victory': ('raise', {'out': 0.45, 'lean': 20.0}),
}, between=True)))


def build():
    """Makes him in a fresh scene, every part bound to its bone and his joints marked, and returns
    the rig to finish() him with."""
    reset()
    make_materials()
    legs()
    lower = set(bpy.context.scene.objects)
    coat()
    head()
    skull()
    helm()
    fur_collar()
    cape()
    beard()
    great_axe()
    back_standard()
    lean([o for o in bpy.context.scene.objects if o not in lower], PIVOT, LEAN)
    return Rig(bones={'beard': ('head', 'beard_root', 'beard_tip'), 'cape': ('spine', 'cape_top', 'cape_hem')},
               clips=CLIPS)


def main():
    finish('balin', rig=build())


if __name__ == '__main__':
    main()
