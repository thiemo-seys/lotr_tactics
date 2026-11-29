"""Dáin, film-look study, design b: In his battle helm (designs.json).

Built on design a (dain-a.py, a copy of ../units/dain.py): the same red beard with its forked locks
and its moustache braided into upturned tusks, the same heavy plate. Over his head, in place of his
bare crest, a squat battle helm of dark iron: a low dome on a band of trim, two short horns curving
out and up from its sides, and a plate hanging from its brim over each cheek. A big round shield is
on his left arm, held before him as Gimli holds his (../units/gimli.py), and his war hammer, shorter
in the haft now, is in his right fist, upright and leaning forward.

The team colour is the shield's face, seen from the front, and the tabard hanging from his belt, before
and behind him: with his shield on his arm, its back is what shows past his left side from behind, so
the tabard's back panel, under the slung shield at 1★, carries the team colour there.

The rig is the 1★'s bones with Gimli's clips, for a weapon in one hand and a shield on the other arm:
a chop of the hammer, and for his cast the shield driven forward (`bash`).

    blender --background --factory-startup --python-exit-code 1 --python dain-b.py [-- <out.glb>]

Coordinates are Blender's: z up, the model faces -Y, so his right hand is at -X.
"""

import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from clips import fit, hanging  # noqa: E402
from kit import (  # noqa: E402
    CLOTH,
    EYES,
    LEATHER,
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
    material,
    newell,
    on_surface,
    part,
    reset,
    team_material,
    trim_material,
    tube,
)
from rig import Rig, hold, joint  # noqa: E402

# Dáin's own colours (sRGB); the rest come from the kit.
BEARD = 0xA8442A  # red: his crest, his beard and his braids
SKIN = 0xCF9878  # weathered
IRON = 0x2E3236  # his helm and his iron-shod boots, dark
PLATE = 0x777D86  # his plate, a little lighter than the livery's grey so the tabard reads against it
DARK = 0x3A3A36  # the mail under his plate
GOLD = 0xC9A23A  # the rims of his pauldrons
HORN_COLOUR = 0xCDBF9C  # the horns on his helm

M = {}  # materials by name, made once the scene is reset


def make_materials():
    M.update(
        team=team_material(),
        mail=material('mail', DARK, roughness=0.8, metallic=0.05),
        iron=material('iron', IRON, roughness=0.55, metallic=0.12),
        plate=material('plate', PLATE, roughness=0.45, metallic=0.12),
        steel=material('steel', STEEL, roughness=0.5, metallic=0.1),
        gold=material('gold', GOLD, roughness=0.5, metallic=0.1),
        horn=material('horn', HORN_COLOUR, roughness=0.6),
        trim=trim_material(),
        beard=material('beard', BEARD, roughness=0.9),
        skin=material('skin', SKIN, roughness=0.85),
        leather=material('leather', LEATHER, roughness=0.85),
        cloth=material('cloth', CLOTH, roughness=0.9),
        wood=material('wood', WOOD, roughness=0.85),
        eyes=material('eyes', EYES, roughness=0.6),
    )


def block(name, a, b, u, v, half_a, half_b, mat):
    """A block from the rectangle round `a` to the one round `b`, each with half-sizes along the unit
    vectors u and v: a tapered bar, a blade or a hammer's poll."""
    verts = []
    for c, (hu, hv) in ((a, half_a), (b, half_b)):
        verts += [c + su * hu * u + sv * hv * v for su, sv in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    faces = [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    return part(name, verts, faces, mat, inside=(a + b) / 2)


# Legs --------------------------------------------------------------------------------------------

LEAN = 3  # degrees the body above the hips leans forward

# Feet planted wide, the left a little forward, toes turned out.
RIGHT_ANKLE, RIGHT_YAW = V(-0.175, 0.05, 0.10), -14
LEFT_ANKLE, LEFT_YAW = V(0.175, -0.055, 0.10), 12

# The iron-shod boot from the sole up, in the foot's own frame (toes towards -y): the height of each
# ring and the right half of it, side, heel and toe, mirrored counter-clockwise by boot().
BOOT_RINGS = [
    (0.0, [(0.09, -0.02), (0.075, 0.08), (0.068, -0.145)]),  # the sole
    (0.065, [(0.09, -0.01), (0.077, 0.08), (0.066, -0.108)]),  # the instep slopes back from the toe
    (0.15, [(0.08, 0.0), (0.072, 0.074), (0.064, -0.05)]),  # round the ankle
]


def boot(name, ankle, yaw):
    turn = Matrix.Rotation(math.radians(yaw), 3, 'Z')
    joint(f'toe_{name[-1]}', V(ankle.x, ankle.y, 0) + turn @ V(0, -0.13, 0.025))
    at = V(ankle.x, ankle.y, 0)
    outlines = [(z, [side, heel, (-heel[0], heel[1]), (-side[0], side[1]), (-toe[0], toe[1]), toe])
                for z, (side, heel, toe) in BOOT_RINGS]
    rings = [[at + turn @ V(x, y, z) for x, y in ring] for z, ring in outlines]
    verts, faces, _ = loft(rings)
    part(name, verts, faces, M['iron'], inside=at + V(0, 0, 0.07))
    # A turned-down leather cuff.
    top = outlines[-1][1]
    cuff = [[at + turn @ V(1.22 * x, 1.22 * y + 0.006, z) for x, y in top] for z in (0.11, 0.18)]
    verts, faces, _ = loft(cuff)
    part(name + '-cuff', verts, faces, M['leather'], inside=at + V(0, 0, 0.14))


# Each leg as it was built, one tube from the hip to the ankle, but in two at a knee halfway down and
# a little forward, as Gimli's: the thigh's end overlapping the shin's top so the knee can bend.
LEGS = [('r', V(-0.115, 0.02, 0.34), RIGHT_ANKLE, RIGHT_YAW), ('l', V(0.115, 0.0, 0.34), LEFT_ANKLE, LEFT_YAW)]
KNEE_AHEAD = 0.014
OVERLAP = 0.035


def legs():
    for s, hip, ankle, yaw in LEGS:
        ahead = Matrix.Rotation(math.radians(yaw), 3, 'Z') @ V(0, -1, 0)
        knee = hip.lerp(ankle, 0.5) + KNEE_AHEAD * ahead
        thigh, shin = (knee - hip).length, (ankle - knee).length
        with bone(f'thigh_{s}'):
            tube(f'thigh-{s}', hip, knee, [(0, 0.09), (1 + OVERLAP / thigh, 0.079)], M['cloth'])
        with bone(f'shin_{s}'):
            tube(f'shin-{s}', knee, ankle, [(-OVERLAP / shin, 0.08), (1, 0.072)], M['plate'])
        with bone(f'foot_{s}'):
            boot(f'boot-{s}', ankle, yaw)
        joint(f'hip_{s}', hip)
        joint(f'knee_{s}', knee)
        joint(f'ankle_{s}', ankle)


# Body --------------------------------------------------------------------------------------------

# The hauberk as a barrel of octagons: z, half-width, half-depth and centre y. It reaches his knees,
# flared like a bell. The belt is the band between the third and fourth rings. It is in two pieces,
# which bend at the belt, as Gimli's mail is: the skirt and the belt on his hips, and the chest on his
# spine, from inside the belt (WAIST) up to his neck, under the coif.
TORSO = [
    (0.19, 0.308, 0.262, 0.0),  # hem, at the knee
    (0.36, 0.27, 0.228, 0.0),  # hips
    (0.43, 0.282, 0.24, -0.005),  # belt, lower edge
    (0.50, 0.29, 0.248, -0.005),  # belt, upper edge
]
CHEST = [
    (0.38, 0.252, 0.212, -0.005),  # inside the belt, deep enough to stay in it as he bends
    (0.61, 0.318, 0.244, 0.0),  # barrel chest
    (0.71, 0.30, 0.205, 0.01),  # shoulders
    (0.865, 0.15, 0.135, 0.02),  # a gorget round his neck
]
BACK = 1.15  # how much deeper the barrel is behind than in front: a broad back under the shield
BELT_BAND = 2
TABARD = {4, 5, 6, 0, 1, 2}  # the faces of each band where the tabard is: front and back, and their corners
TABARD_BANDS = {0, 1}  # from the hem to the belt, on the skirt; his chest is plate
# How far the tabard hangs below the mail under each of its corners, from his right to his left.
TABARD_HEM = [0.04, 0.085, 0.085, 0.04]
# His spine bends about the back of his waist rather than its middle, so the back of his hauberk
# stays closed under the shield as he slumps forward, and its front sinks into the belt instead.
PELVIS, WAIST = V(0, 0, 0.33), V(0, 0.15, 0.465)


def barrel(levels):
    rings = [ellipse(0, cy, z, rx, ry, 8, 22.5) for z, rx, ry, cy in levels]
    for ring, (_, _, _, cy) in zip(rings, levels):
        for p in ring:
            p.y = cy + (p.y - cy) * (BACK if p.y > cy else 1.0)
    return rings


def torso():
    rings = barrel(TORSO)
    verts, faces, bands = loft(rings)
    face_mats = []
    for i, b in enumerate(bands):
        if b == BELT_BAND:
            face_mats.append(1)
        elif b in TABARD_BANDS and i % 8 in TABARD:
            face_mats.append(2)
        else:
            face_mats.append(0)
    # The tabard hangs below the hem of the mail, longest in the middle.
    first = len(verts)
    for k, drop in enumerate(TABARD_HEM):
        p = rings[0][4 + k]
        verts.append(V(1.03 * p.x, 1.03 * p.y, p.z - drop))
    for k in range(3):
        faces.append((4 + k, 5 + k, first + k + 1, first + k))
        face_mats.append(2)
    with bone('hips'):
        part('skirt', verts, faces, [M['mail'], M['leather'], M['team']], face_mats,
             inside=lambda c: V(0, 0, max(c.z, 0.2)))
    verts, faces, _ = loft(barrel(CHEST))
    with bone('spine'):
        part('breastplate', verts, faces, M['plate'], inside=lambda c: V(0, 0, c.z))
    joint('pelvis', PELVIS)
    joint('waist', WAIST)


# Head --------------------------------------------------------------------------------------------


NECK, CROWN = V(0, 0.02, 0.79), V(0, 0.015, 1.152)


def head():
    with bone('head'):
        features()
    joint('neck', NECK)
    joint('crown', CROWN)


def features():
    # The face: a shallow pyramid of planes round the root of the nose, from under the brow round
    # the cheekbones to behind the moustache.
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


# His head, shaved at the sides, and the crest of red hair -------------------------------------------

# The skull as rings of eight from the neck to the dome, each given by its left half, mirrored to the
# right: the side, the back corner, the back (y, z), the front corner and the front (y, z). Round the
# face its front is drawn back behind the plate of the face; above the brows it is his forehead. Its
# foot is inside the gorget at the top of his breastplate.
SKULL = [
    ((0.14, 0.02, 0.845), (0.105, 0.12, 0.845), (0.15, 0.845), (0.12, -0.08, 0.845), (-0.1, 0.845)),
    ((0.16, 0.02, 0.975), (0.128, 0.145, 0.985), (0.185, 0.99), (0.122, -0.118, 0.966), (-0.14, 0.962)),
    ((0.142, 0.025, 1.05), (0.11, 0.13, 1.058), (0.16, 1.06), (0.108, -0.105, 1.04), (-0.126, 1.036)),
]


def head_ring(side, back_corner, back, front_corner, front):
    (sx, sy, sz), (bx, by, bz), (fx, fy, fz) = side, back_corner, front_corner
    return [V(sx, sy, sz), V(bx, by, bz), V(0, back[0], back[1]), V(-bx, by, bz), V(-sx, sy, sz),
            V(-fx, fy, fz), V(0, front[0], front[1]), V(fx, fy, fz)]


def skull():
    # Open at the top, inside the helm.
    rings = [head_ring(*r) for r in SKULL]
    verts, faces, _ = loft(rings)
    with bone('head'):
        part('skull', verts, faces, M['skin'], inside=V(0, 0.02, 0.93))
        helm()


# The battle helm: a squat dome of dark iron on a band of trim round his brow, as rings of eight (z and
# radius, and the material of the band above: 0 iron, 1 trim), two short horns curving out and up
# from its sides, and a cheek plate hanging from its brim either side of his face.
HELM = [
    (0.925, 0.2, 1),
    (0.985, 0.208, 0),
    (1.075, 0.172, 0),
    (1.128, 0.095, 0),
]
HELM_TOP = 1.15
HELM_Y = 0.015
HORN = [(0.18, 0.02, 1.03), (0.255, -0.015, 1.065), (0.295, -0.065, 1.12)]  # its root, its bend, along its curve
HORN_TIP = (0.285, -0.125, 1.18)
HORN_RADII = [0.048, 0.038, 0.026]
# Each cheek plate, his left one: its top edge under the brim, from the front corner back, and its
# bottom edge by his jaw.
CHEEK = [(0.165, -0.11, 0.935), (0.2, 0.0, 0.935), (0.17, -0.13, 0.84), (0.19, -0.02, 0.82)]


def helm():
    rings = [ellipse(0, HELM_Y, z, r, r * 0.97, 8, 22.5) for z, r, _ in HELM]
    verts, faces, bands = loft(rings)
    face_mats = [HELM[b][2] for b in bands]
    apex, last = len(verts), (len(HELM) - 1) * 8
    verts.append(V(0, HELM_Y, HELM_TOP))
    faces += [(last + i, last + (i + 1) % 8, apex) for i in range(8)]
    face_mats += [0] * 8
    part('helm', verts, faces, [M['iron'], M['trim']], face_mats, inside=lambda c: V(0, HELM_Y, c.z))
    for s in (-1, 1):
        points = [V(s * x, y, z) for x, y, z in HORN]
        x, y, z = HORN_TIP
        bent_tube(f'horn-{s}', points, HORN_RADII, M['horn'], n=3, phase=90, end=V(s * x, y, z))
        (fx, fy, fz), (bx, by, bz), (lx, ly, lz), (mx, my, mz) = CHEEK
        verts = [V(s * fx, fy, fz), V(s * bx, by, bz), V(s * mx, my, mz), V(s * lx, ly, lz)]
        mid = (verts[0] + verts[1] + verts[2] + verts[3]) / 4 + V(s * 0.012, -0.005, 0)
        verts.append(mid)
        faces = [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)]
        part(f'cheek-{s}', verts, faces, M['plate'], outward=V(s, -0.3, 0))


# The two locks hang from his chin on a bone of their own (beard_root, where they part).
BEARD_ROOT, BEARD_TIP = V(0, -0.27, 0.72), V(0, -0.28, 0.37)


def beard():
    with bone('head'):
        chin()
    with bone('beard'):
        forks()
    with bone('head'):
        moustache()
    joint('beard_root', BEARD_ROOT)
    joint('beard_tip', BEARD_TIP)


def chin():
    # The beard from the cheeks down over the chin, then forked into two locks.
    half = [  # (x, y, z) of the right-side back, the lock's ridge, the valley; then the centre
        [(-0.158, -0.035, 0.94), (-0.146, -0.112, 0.882), (-0.078, -0.157, 0.851), (0.0, -0.17, 0.845)],
        [(-0.178, -0.07, 0.80), (-0.166, -0.212, 0.772), (-0.08, -0.238, 0.765), (0.0, -0.262, 0.762)],
        [(-0.142, -0.17, 0.675), (-0.126, -0.262, 0.668), (-0.066, -0.292, 0.662), (0.0, -0.262, 0.69)],
    ]
    rings = []
    for level in half:
        right = [V(*p) for p in level]
        left = [V(-p.x, p.y, p.z) for p in reversed(right[:-1])]
        rings.append(right + left)
    verts, faces, _ = loft(rings, closed=False)
    part('beard', verts, faces, M['beard'], inside=lambda c: V(0, -0.05, c.z))


def forks():
    # The two locks, splayed a little, ending in points below their clasps.
    for s in (-1, 1):
        points = [V(s * 0.072, -0.262, 0.73), V(s * 0.088, -0.29, 0.6), V(s * 0.1, -0.29, 0.47)]
        bent_tube(f'fork-{s}', points, [(0.068, 0.042), (0.058, 0.038), (0.042, 0.03)], M['beard'], n=5,
                  phase=90, end=V(s * 0.108, -0.278, 0.37))
        clasp = [V(s * 0.097, -0.29, 0.5), V(s * 0.1, -0.29, 0.455)]
        bent_tube(f'clasp-{s}', clasp, [(0.05, 0.036), (0.048, 0.034)], M['trim'], n=5, phase=90)


def moustache():
    # His moustache, braided into two thick braids that sweep out from under his nose and curl up past
    # his cheeks like a boar's tusks.
    for s in (-1, 1):
        points = [V(s * 0.025, -0.205, 0.858), V(s * 0.1, -0.245, 0.828), V(s * 0.175, -0.24, 0.86),
                  V(s * 0.215, -0.205, 0.94)]
        radii = [0.032, 0.034, 0.03, 0.024]
        bent_tube(f'tusk-{s}', points, radii, M['beard'], n=4, phase=45, end=V(s * 0.205, -0.17, 1.02))


# Shield, big and round, on his left arm ------------------------------------------------------------

SHIELD_CENTRE = V(0.44, -0.25, 0.52)
SHIELD_TURN = Matrix.Rotation(math.radians(25), 3, 'Z') @ Matrix.Rotation(math.radians(-8), 3, 'X')
SHIELD_SIDES = 8


def shield():
    # As Gimli's, built facing -Y round the origin, as one profile turned round the axis: from its
    # outer edge over the raised rim, down the team-coloured face to the boss, the rim and boss in
    # trim and the boards behind in wood; bigger than his, a Guardian's.
    n = SHIELD_SIDES
    profile = [  # radius, y
        (0.322, 0.0),  # outer edge, round the wooden boards
        (0.312, -0.04),  # crest of the rim
        (0.282, -0.026),  # inner edge of the rim, where the face starts
        (0.095, -0.05),  # foot of the boss
        (0.07, -0.1),  # shoulder of the boss
    ]
    band_mats = [1, 1, 0, 1]  # team, trim

    def ring(r, y):
        angles = (math.tau * (i + 0.5) / n for i in range(n))
        return [V(r * math.cos(a), y, r * math.sin(a)) for a in angles]

    verts, faces, bands = loft([ring(r, y) for r, y in profile])
    face_mats = [band_mats[b] for b in bands]
    apex, last = len(verts), (len(profile) - 1) * n
    verts.append(V(0, -0.12, 0))
    faces += [(last + i, last + (i + 1) % n, apex) for i in range(n)]
    face_mats += [1] * n
    faces.append(tuple(reversed(range(n))))  # the boards, wound to match the rim
    face_mats.append(2)
    if newell([verts[i] for i in faces[-2]]).y > 0:  # the boss's tip must face forward
        faces = [tuple(reversed(f)) for f in faces]
    verts = [SHIELD_CENTRE + SHIELD_TURN @ v for v in verts]
    with bone('hand_l'):
        part('shield', verts, faces, [M['team'], M['trim'], M['wood']], face_mats)

    # The left arm comes from behind to the grip behind the boss.
    fist = SHIELD_CENTRE + SHIELD_TURN @ V(0, 0.052, 0)
    wrist = fist + (L_ELBOW - fist).normalized() * 0.045
    arm('left', L_SHOULDER, L_ELBOW, wrist, fist, V(0, 0, 1))
    # Held by the grip, its rim's top up and its face to the front.
    top = SHIELD_CENTRE + SHIELD_TURN @ V(0, 0, 0.3)
    hold('l', fist, top, top + SHIELD_TURN @ V(0, -0.1, 0))


# War hammer, in his right hand, upright and leaning forward ------------------------------------------

R_SHOULDER, R_ELBOW = V(-0.30, 0.02, 0.64), V(-0.385, 0.0, 0.47)
R_WRIST, R_FIST = V(-0.392, -0.11, 0.497), V(-0.392, -0.162, 0.505)
L_SHOULDER, L_ELBOW = V(0.30, 0.02, 0.64), V(0.39, 0.0, 0.475)
HAFT = V(-0.04, -0.22, 1.0).normalized()  # upright, leaning forward a little
FACE_OUT = V(-math.cos(math.radians(12)), -math.sin(math.radians(12)), 0)  # its face, outwards
HEAD_AT = 0.47  # how far up the haft from his fist the head is
BUTT_AT = -0.17


def arm(side, shoulder, elbow, wrist, fist, fist_up):
    """A sleeve of dark mail, a plate vambrace and a big fist closed round a grip running along
    `fist_up`; the sleeve overlaps the forearm, so it bends at the elbow, as Gimli's; and his pauldron."""
    s = side[0]
    with bone(f'upper_arm_{s}'):
        tube(f'sleeve-{side}', shoulder, elbow, [(0, 0.104), (1.12, 0.084)], M['mail'])
        pauldron(side, shoulder)
    with bone(f'forearm_{s}'):
        forearm = [(-0.2, 0.072), (0.3, 0.09), (1.0, 0.082)]
        tube(f'forearm-{side}', elbow, wrist, forearm, [M['mail'], M['plate']], [0, 1])
    ahead = (wrist - elbow).normalized()
    up = (Vector(fist_up) - Vector(fist_up).dot(ahead) * ahead).normalized()
    with bone(f'hand_{s}'):
        box(f'fist-{side}', fist, [ahead, up, ahead.cross(up)], (0.056, 0.06, 0.062), M['skin'], 0.88)
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', elbow)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', fist)


def hammer():
    with bone('hand_r'):
        centre, out = hammer_parts()
    arm('right', R_SHOULDER, R_ELBOW, R_WRIST, R_FIST, HAFT)
    # Held by the grip, up the haft to the head, its broad face outwards.
    hold('r', R_FIST, centre, centre + 0.1 * out)


def hammer_parts():
    along = HAFT
    out = (FACE_OUT - FACE_OUT.dot(along) * along).normalized()
    depth = along.cross(out)
    butt, top = R_FIST + BUTT_AT * along, R_FIST + (HEAD_AT + 0.08) * along
    tube('haft', butt, top, [(0, 0.03), (1, 0.027)], M['wood'])
    tube('butt', butt - 0.035 * along, butt + 0.05 * along, [(0, 0.04), (1, 0.036)], M['trim'], n=4, phase=45)
    centre = R_FIST + HEAD_AT * along
    block('socket', centre - 0.08 * along, centre + 0.08 * along, out, depth, (0.05, 0.048), (0.05, 0.048), M['trim'])
    # A heavy square face outwards, and a spike behind.
    block('hammer', centre + 0.045 * out, centre + 0.2 * out, along, depth, (0.072, 0.068), (0.085, 0.08), M['steel'])
    cone('back-spike', centre - 0.04 * out, centre - 0.17 * out, 0.045, M['steel'], n=4, phase=45, back=None)
    return centre, out


# A broad pauldron over each shoulder: a low dome of plate, open underneath, out over the top of the
# arm and down over the shoulder, with a rim of gold. Rings of five: z above the shoulder joint, how far
# out from it, and its radius.
PAULDRON = [(-0.09, 0.05, 0.165), (-0.06, 0.04, 0.175), (0.06, 0.01, 0.13)]
PAULDRON_TOP = (0.1, -0.02)  # the dome's top, above the joint and in towards the neck


def pauldron(side, shoulder):
    s = 1 if side == 'left' else -1
    rings = [[V(shoulder.x + s * out + r * math.cos(a), shoulder.y + 0.88 * r * math.sin(a), shoulder.z + z)
              for a in (math.radians(90 * s + 72 * i) for i in range(5))] for z, out, r in PAULDRON]
    verts, faces, bands = loft(rings)
    face_mats = [1 if b == 0 else 0 for b in bands]
    verts.append(V(shoulder.x + s * PAULDRON_TOP[1], shoulder.y, shoulder.z + PAULDRON_TOP[0]))
    faces += [(10 + i, 10 + (i + 1) % 5, 15) for i in range(5)]
    face_mats += [0] * 5
    part(f'pauldron-{side}', verts, faces, [M['plate'], M['gold']], face_mats,
         inside=V(shoulder.x, shoulder.y, shoulder.z - 0.05))


# His clips (../clips.py): Gimli's stance and heavy run, a chop of the hammer, and for his cast the
# shield driven forward; kept in his hex between frames, and his beard hanging from his chin.
CLIPS = hanging(fit({
    'idle': ('ready', {}),
    'move': ('run', {'heavy': 1.0}),
    'attack': ('chop', {}),
    'cast': ('bash', {}),
    'stun': ('dazed', {}),
    'death': ('knees', {}),
    'victory': ('raise', {}),
}, between=True))


def build():
    """Makes him in a fresh scene, every part bound to its bone and his joints marked, and returns
    the rig to finish() him with."""
    reset()
    make_materials()
    legs()
    lower = set(bpy.context.scene.objects)
    torso()
    head()
    skull()
    beard()
    shield()
    hammer()
    lean([o for o in bpy.context.scene.objects if o not in lower], V(0, 0, 0.33), LEAN)
    return Rig(bones={'beard': ('head', 'beard_root', 'beard_tip')}, clips=CLIPS)


def main():
    finish('dain', budget=800, rig=build())


if __name__ == '__main__':
    main()
