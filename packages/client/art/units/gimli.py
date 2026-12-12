"""Gimli, the Dwarf: the reference model for the Faceted style (docs/viewer-spec.md section 4).

Built in the art style study (../style-study/faceted.py) and kept as it was chosen there. Every form
is a low-segment shape or a hand-placed set of vertices, shaded flat, so the facets catch the light
like chiselled stone. Heroic proportions: about 1.15 tall, the head a third of that, and shoulders
nearly as wide as he is tall. A muted, earthy palette in which only the team colour is saturated:
his hood, cape and shield face.

He is the reference rig too (../rig.py): every part is bound to the bone it moves with, his joints
are marked as the parts round them are built, and his clips come from the library (../clips.py), his
cast from a sweep of his axe with his shield brought up after it ("And my axe!"). His idle and
victory are his own (../character/gimli.py; ../README.md, Idle and victory). To bend at the knee and
the belt, his legs are a thigh and a shin and his mail is two pieces, paid for by dropping the band
of mail hidden under his mantle and the caps of the axe's socket.

His fittings, the helmet's band, the belt buckle, the shield's rim and boss, and the axe's finial,
socket and pommel, use `trim`, which the client colours iron, silver or gold by star level
(docs/viewer-spec.md section 4, "Star levels"). His 2★ model is gimli-2.py, which imports this
script and builds him with its war-cap in place of the round cap (build()), and his 3★ model
gimli-3.py.

    blender --background --factory-startup --python-exit-code 1 --python gimli.py [-- <out.glb>]

Coordinates are Blender's: z up, the model faces -Y, so his right hand is at -X.
"""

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
    ellipse,
    finish,
    lean,
    loft,
    material,
    newell,
    on_surface,
    part,
    reset,
    segment,
    team_material,
    trim_material,
    tube,
    wind,
)
from rig import Rig, hold, joint

BEARD = 0x7E4527
SKIN = 0xD9A07E
TUNIC = 0x5E6A48

M = {}


def make_materials():
    M.update(
        team=team_material(),
        steel=material('steel', STEEL, roughness=0.5, metallic=0.1),
        mail=material('mail', MAIL, roughness=0.8, metallic=0.05),
        beard=material('beard', BEARD, roughness=0.9),
        skin=material('skin', SKIN, roughness=0.85),
        leather=material('leather', LEATHER, roughness=0.85),
        boots=material('boots', BOOTS, roughness=0.9),
        cloth=material('cloth', CLOTH, roughness=0.9),
        tunic=material('tunic', TUNIC, roughness=0.9),
        trim=trim_material(),
        wood=material('wood', WOOD, roughness=0.85),
        eyes=material('eyes', EYES, roughness=0.6),
    )


LEAN = 5

RIGHT_ANKLE, RIGHT_YAW = V(-0.165, 0.065, 0.10), -16
LEFT_ANKLE, LEFT_YAW = V(0.17, -0.07, 0.10), 14

BOOT_RINGS = [
    (0.0, [(0.086, -0.02), (0.072, 0.08), (0.064, -0.138)]),
    (0.062, [(0.086, -0.01), (0.074, 0.08), (0.062, -0.104)]),
    (0.15, [(0.078, 0.0), (0.07, 0.074), (0.062, -0.05)]),
]


def boot(name, ankle, yaw):
    turn = Matrix.Rotation(math.radians(yaw), 3, 'Z')
    joint(f'toe_{name[-1]}', V(ankle.x, ankle.y, 0) + turn @ V(0, -0.125, 0.025))
    at = V(ankle.x, ankle.y, 0)
    outlines = [(z, [side, heel, (-heel[0], heel[1]), (-side[0], side[1]), (-toe[0], toe[1]), toe])
                for z, (side, heel, toe) in BOOT_RINGS]
    rings = [[at + turn @ V(x, y, z) for x, y in ring] for z, ring in outlines]
    verts, faces, _ = loft(rings)
    part(name, verts, faces, M['boots'], inside=at + V(0, 0, 0.07))
    top = outlines[-1][1]
    cuff = [[at + turn @ V(1.24 * x, 1.24 * y + 0.006, z) for x, y in top] for z in (0.105, 0.178)]
    verts, faces, _ = loft(cuff)
    part(name + '-cuff', verts, faces, M['leather'], inside=at + V(0, 0, 0.14))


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
            boot(f'boot-{s}', ankle, yaw)
        joint(f'hip_{s}', hip)
        joint(f'knee_{s}', knee)
        joint(f'ankle_{s}', ankle)


TORSO = [
    (0.265, 0.274, 0.234, 0.0),
    (0.360, 0.256, 0.216, 0.0),
    (0.430, 0.274, 0.240, -0.005),
    (0.505, 0.284, 0.246, -0.005),
]
CHEST = [
    (0.450, 0.262, 0.226, -0.005),
    (0.615, 0.314, 0.242, 0.0),
    (0.715, 0.300, 0.202, 0.01),
]
TORSO_BANDS = [0, 0, 1]
PELVIS, WAIST = V(0, 0, 0.33), V(0, -0.005, 0.47)


def torso():
    rings = [ellipse(0, cy, z, rx, ry, 8, 22.5) for z, rx, ry, cy in TORSO]
    verts, faces, bands = loft(rings)
    face_mats = [TORSO_BANDS[b] for b in bands]
    hem = rings[0]
    for i in range(8):
        a, b = hem[i], hem[(i + 1) % 8]
        mid = (a + b) / 2
        out = V(mid.x, mid.y, 0).normalized()
        verts.append(V(mid.x, mid.y, 0) + 0.025 * out + V(0, 0, 0.215))
        faces.append((i, (i + 1) % 8, len(verts) - 1))
        face_mats.append(2)
    mats = [M['mail'], M['leather'], M['tunic']]
    with bone('hips'):
        part('skirt', verts, faces, mats, face_mats, inside=lambda c: V(0, 0, c.z))
        axes = [V(0, -1, 0), V(1, 0, 0), V(0, 0, 1)]
        box('buckle', V(0, -0.236, 0.467), axes, (0.02, 0.05, 0.042), M['trim'], 0.8)
    rings = [ellipse(0, cy, z, rx, ry, 8, 22.5) for z, rx, ry, cy in CHEST]
    verts, faces, _ = loft(rings)
    with bone('spine'):
        part('chest', verts, faces, M['mail'], inside=lambda c: V(0, 0, c.z))
    joint('pelvis', PELVIS)
    joint('waist', WAIST)


R_SHOULDER, R_ELBOW = V(-0.30, 0.02, 0.64), V(-0.385, 0.0, 0.47)
R_WRIST, R_FIST = V(-0.392, -0.11, 0.497), V(-0.392, -0.162, 0.505)
L_SHOULDER, L_ELBOW = V(0.30, 0.02, 0.64), V(0.39, 0.0, 0.475)


def arm(side, shoulder, elbow, wrist, fist, fist_up, thumb=False):
    s = side[0]
    with bone(f'upper_arm_{s}'):
        tube(f'sleeve-{side}', shoulder, elbow, [(0, 0.104), (1.12, 0.084)], M['mail'])
    with bone(f'forearm_{s}'):
        forearm = [(-0.2, 0.072), (0.3, 0.09), (1.0, 0.082)]
        tube(f'forearm-{side}', elbow, wrist, forearm, [M['tunic'], M['leather']], [0, 1])
    ahead = (wrist - elbow).normalized()
    up = (Vector(fist_up) - Vector(fist_up).dot(ahead) * ahead).normalized()
    across = ahead.cross(up)
    with bone(f'hand_{s}'):
        box(f'fist-{side}', fist, [ahead, up, across], (0.056, 0.06, 0.062), M['skin'], 0.88)
        if thumb:
            centre = fist + 0.012 * ahead + 0.03 * up - 0.06 * across
            box(f'thumb-{side}', centre, [ahead, up, across], (0.047, 0.024, 0.02), M['skin'], 0.7)
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', elbow)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', fist)


NECK = V(0, 0.02, 0.79)


def head():
    with bone('head'):
        features()
    joint('neck', NECK)


def features():
    rings = [ellipse(0, 0.02, z, 0.142, 0.14, 8, 22.5) for z in (0.76, 0.955)]
    verts, faces, _ = loft(rings)
    part('hair', verts, faces, M['beard'], inside=lambda c: V(0, 0.02, c.z))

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

    sections = [
        [V(-0.132, -0.112, 0.97), V(-0.132, -0.172, 0.95), V(-0.132, -0.118, 0.924)],
        [V(0, -0.14, 0.955), V(0, -0.21, 0.93), V(0, -0.15, 0.902)],
        [V(0.132, -0.112, 0.97), V(0.132, -0.172, 0.95), V(0.132, -0.118, 0.924)],
    ]
    verts, faces, _ = loft(sections)
    faces += [(0, 1, 2), (6, 7, 8)]
    part('brows', verts, faces, M['beard'], inside=V(0, -0.09, 0.94))


def helmet(made=None):
    with bone('head'):
        (made or cap)()
    joint('crown', V(0, 0.015, 1.152))


def cap():
    profile = [
        (0.936, 0.19),
        (0.996, 0.19),
        (1.001, 0.172),
        (1.082, 0.157),
        (1.13, 0.094),
    ]
    rings = [ellipse(0, 0.015, z, r, r * 0.97, 8, 0) for z, r in profile]
    verts, faces, bands = loft(rings)
    face_mats = [0 if b < 2 else 1 for b in bands]
    apex = len(verts)
    verts.append(V(0, 0.015, 1.152))
    last = 4 * 8
    for i in range(8):
        faces.append((last + i, last + (i + 1) % 8, apex))
        face_mats.append(1)
    part('helmet', verts, faces, [M['trim'], M['steel']], face_mats, inside=V(0, 0.015, 0.95))


def beard():
    with bone('head'):
        locks()


def locks():
    half = [
        [(-0.152, -0.04, 0.955), (-0.142, -0.114, 0.886), (-0.076, -0.157, 0.853), (0.0, -0.17, 0.845)],
        [(-0.172, -0.07, 0.800), (-0.164, -0.212, 0.770), (-0.078, -0.236, 0.765), (0.0, -0.268, 0.760)],
        [(-0.140, -0.17, 0.670), (-0.130, -0.272, 0.660), (-0.062, -0.286, 0.655), (0.0, -0.314, 0.650)],
        [(-0.088, -0.20, 0.570), (-0.082, -0.282, 0.565), (-0.040, -0.288, 0.560), (0.0, -0.304, 0.555)],
        [(-0.050, -0.19, 0.480), (-0.046, -0.212, 0.478), (-0.024, -0.21, 0.476), (0.0, -0.218, 0.475)],
    ]
    rings = []
    for level in half:
        right = [V(*p) for p in level]
        left = [V(-p.x, p.y, p.z) for p in reversed(right[:-1])]
        rings.append(right + left)
    verts, faces, _ = loft(rings, closed=False)
    part('beard', verts, faces, M['beard'], inside=lambda c: V(0, -0.05, c.z))

    for s in (-1, 1):
        root = [V(s * 0.01, -0.178, 0.878), V(s * 0.01, -0.21, 0.86), V(s * 0.01, -0.175, 0.846)]
        mid = [V(s * 0.068, -0.195, 0.858), V(s * 0.068, -0.235, 0.838), V(s * 0.068, -0.195, 0.822)]
        tip = V(s * 0.13, -0.225, 0.775)
        verts, faces, _ = loft([root, mid])
        verts.append(tip)
        faces += [(3, 4, 6), (4, 5, 6), (5, 3, 6)]
        part(f'moustache-{s}', verts, faces, M['beard'], inside=V(s * 0.06, -0.17, 0.84))


def mantle():
    with bone('spine'):
        shoulders()


def shoulders():
    neck_z = [0.82, 0.835, 0.85, 0.835, 0.82, 0.805, 0.795, 0.805]
    neck = ellipse(0, 0.035, 0, 0.16, 0.155, 8, 0, neck_z)
    dome = ellipse(0, 0.032, 0, 0.315, 0.238, 8, 0, [z - 0.042 for z in neck_z])
    shoulder_z = [0.69, 0.705, 0.72, 0.705, 0.69, 0.695, 0.695, 0.695]
    shoulder = ellipse(0, 0.03, 0, 0.405, 0.288, 8, 0, shoulder_z)
    hem = ellipse(0, 0.03, 0, 0.39, 0.275, 8, 0, [z - 0.045 for z in shoulder_z])
    verts, faces, _ = loft([hem, shoulder, dome, neck])
    part('mantle', verts, faces, M['team'], inside=V(0, 0.03, 0.6))

    a, g, b = V(-0.165, 0.15, 0.845), V(0, 0.205, 0.88), V(0.165, 0.15, 0.845)
    c, e, d = V(-0.22, 0.30, 0.70), V(0, 0.36, 0.745), V(0.22, 0.30, 0.70)
    f = V(0, 0.34, 0.52)
    verts = [a, g, b, c, e, d, f]
    faces = [(0, 1, 4, 3), (1, 2, 5, 4), (3, 4, 6), (4, 5, 6)]
    part('hood', verts, faces, M['team'], inside=V(0, 0.15, 0.7))


def cape():
    with bone('cape'):
        folds()
    joint('cape_top', V(0, 0.2, 0.70))
    joint('cape_hem', V(0, 0.39, 0.2))


def folds():
    levels = [
        (0.70, 0.70, 0.34, 0.24, 0.03, 30, 0.0),
        (0.44, 0.46, 0.345, 0.305, 0.02, 20, 0.035),
        (0.165, 0.235, 0.385, 0.345, 0.03, 12, 0.06),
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
    part('cape', verts, faces, M['team'], inside=lambda c: V(0, 0, c.z))


SHIELD_CENTRE = V(0.43, -0.235, 0.50)
SHIELD_TURN = Matrix.Rotation(math.radians(25), 3, 'Z') @ Matrix.Rotation(math.radians(-8), 3, 'X')


def shield():
    n = 10
    profile = [
        (0.232, 0.012),
        (0.262, 0.0),
        (0.254, -0.036),
        (0.226, -0.024),
        (0.088, -0.046),
        (0.064, -0.094),
    ]
    band_mats = [1, 1, 1, 0, 1]

    def ring(r, y):
        angles = (math.tau * (i + 0.5) / n for i in range(n))
        return [V(r * math.cos(a), y, r * math.sin(a)) for a in angles]

    verts, faces, bands = loft([ring(r, y) for r, y in profile])
    face_mats = [band_mats[b] for b in bands]
    apex, last = len(verts), (len(profile) - 1) * n
    verts.append(V(0, -0.11, 0))
    faces += [(last + i, last + (i + 1) % n, apex) for i in range(n)]
    face_mats += [1] * n
    faces.append(tuple(reversed(range(n))))
    face_mats.append(2)
    if newell([verts[i] for i in faces[-2]]).y > 0:
        faces = [tuple(reversed(f)) for f in faces]
    verts = [SHIELD_CENTRE + SHIELD_TURN @ v for v in verts]
    with bone('hand_l'):
        part('shield', verts, faces, [M['team'], M['trim'], M['wood']], face_mats)

    fist = SHIELD_CENTRE + SHIELD_TURN @ V(0, 0.052, 0)
    wrist = fist + (L_ELBOW - fist).normalized() * 0.045
    arm('left', L_SHOULDER, L_ELBOW, wrist, fist, V(0, 0, 1))
    top = SHIELD_CENTRE + SHIELD_TURN @ V(0, 0, 0.26)
    hold('l', fist, top, top + SHIELD_TURN @ V(0, -0.1, 0))


HAFT = V(-0.02, -0.22, 1.0).normalized()
BLADE_OUT = V(-math.cos(math.radians(12)), -math.sin(math.radians(12)), 0)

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


def axe():
    with bone('hand_r'):
        axe_parts()
    arm('right', R_SHOULDER, R_ELBOW, R_WRIST, R_FIST, HAFT, thumb=True)
    eye = R_FIST + 0.465 * HAFT
    hold('r', R_FIST, eye, eye + 0.2 * (BLADE_OUT - BLADE_OUT.dot(HAFT) * HAFT).normalized())


def axe_parts():
    grip = R_FIST
    along = HAFT
    out = (BLADE_OUT - BLADE_OUT.dot(along) * along).normalized()
    across = out.cross(along)

    tube('haft', grip - 0.19 * along, grip + 0.58 * along, [(0, 0.029), (1, 0.026)], M['wood'])
    top = grip + 0.58 * along
    ring = segment(top, top + along, [(0, 0.026)], 6)[0]
    verts = ring + [top + 0.03 * along]
    part('finial', verts, [(i, (i + 1) % 6, 6) for i in range(6)], M['trim'], inside=top)
    end = grip - 0.19 * along
    ring = segment(end, end + along, [(0, 0.036)], 4, 45)[0]
    verts = ring + [end - 0.04 * along, end + 0.03 * along]
    faces = [(i, (i + 1) % 4, 4) for i in range(4)] + [(i, (i + 1) % 4, 5) for i in range(4)]
    part('pommel', verts, faces, M['trim'], inside=end)

    eye = grip + 0.465 * along
    rings = segment(eye - 0.07 * along, eye + 0.07 * along, [(0, 0.045), (1, 0.045)], 6, 30)
    verts, faces, _ = loft(rings)
    part('socket', verts, faces, M['trim'], inside=eye)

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
    sides = []
    for side in (0, 1):
        p = {k: index[k][side] for k in index}
        q = {k: bevel[k][side] for k in bevel}
        cheek = [(p[0], p[1], q[0], q[1], q[2], q[3], q[4], p[7], p[8])]
        edge = [(p[1], p[2], q[0]), (q[4], p[6], p[7])]
        edge += [(q[k], p[2 + k], p[3 + k], q[k + 1]) for k in range(4)]
        sides.append(cheek + edge)
    f0, b0 = index[0]
    f1, b1 = index[1]
    f7, b7 = index[7]
    f8, b8 = index[8]
    walls = [(f0, f1, b1, b0), (f1, index[2][0], b1), (f7, f8, b8, b7), (index[6][0], f7, b7)]
    faces = wind(verts, sides[0], outward=across) + wind(verts, sides[1], outward=-across)
    faces += wind(verts, walls, inside=eye + 0.12 * out)
    part('blade', verts, faces, M['steel'])


RIG = Rig(
    bones={'cape': ('spine', 'cape_top', 'cape_hem')},
    clips=tweened({
        'move': ('run', {'heavy': 1.0}),
        'attack': ('chop', {}),
        'cast': ('sweep', {'guard': True}),
        'stun': ('dazed', {}),
        'death': ('knees', {}),
    }),
)


def build(cap=None):
    """Makes him in a fresh scene, every part bound to its bone and his joints marked, and returns
    the rig to finish() him with. His 2★ model (gimli-2.py) passes its war-cap as `cap`, a function
    that makes it, which he wears in place of the round cap, bound to his head as it is."""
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
    axe()
    lean([o for o in bpy.context.scene.objects if o not in lower], V(0, 0, 0.33), LEAN)
    return RIG


def main():
    finish('gimli', rig=build())


if __name__ == '__main__':
    main()
