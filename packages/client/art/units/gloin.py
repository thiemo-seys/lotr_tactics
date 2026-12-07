"""Glóin son of Gróin, the Dwarf: Gimli's father, of Thorin's company (docs/viewer-spec.md section 4).

Built on Gimli's pattern (gimli.py), the Dwarves' reference: the same height, about 1.15 to the peak of
his hood, the same heavy boots, the legs a thigh and a shin and the body two pieces that bend at the
belt. But he is older and stouter than his son, so he reads apart from him at a glance: his travelling
hood is drawn up over his head, pointed and falling back, where Gimli wears a steel cap; his beard is
long and forked, grey through its red, each fork bound with a clasp; his belly is round under a long
coat of brown leather; and he carries no shield but a broad axe, a bearded blade a third wider than his
son's on a longer haft, his left fist set on his hip. The team colour is his travelling cloak: the hood,
the mantle it falls to and the long cape down his back, which shows his Captaincy, seen from the front,
from behind and from above.

He is rigged as Gimli is (../rig.py): every part bound to the bone it moves with, his joints marked as
the parts round them are built, 17 bones (the 16 and his cape). His clips come from the library
(../clips.py): the Dwarves' heavy run, an overhand chop of the axe onto the foe ahead, as his son's, and
for his cast, Cleaving blow, a Captain's great overhand blow and the axe thrust up after it (`rally`);
his left fist stays on his hip as he stands, runs and strikes (`resting()`). His idle and victory are
his own (../character/gloin.py).

His fittings, the buckle, the clasp of his cloak, the clasps of his beard and the axe's socket, finial
and pommel, use `trim`, which the client colours iron, silver or gold by star level (docs/viewer-spec.md
section 4, "Star levels"). His 2★ model is gloin-2.py, which builds him with pauldrons of Erebor on his
shoulders (build()), and his 3★ model gloin-3.py, at the Council of Elrond.

    blender --background --factory-startup --python-exit-code 1 --python gloin.py [-- <out.glb>]

Coordinates are Blender's: z up, the model faces -Y, so his right hand is at -X.
"""

import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from clips import fit, resting  # noqa: E402
from kit import (  # noqa: E402
    BOOTS,
    EYES,
    LEATHER,
    STEEL,
    WOOD,
    V,
    bent_tube,
    bone,
    box,
    ellipse,
    finish,
    lean,
    loft,
    material,
    on_surface,
    part,
    reset,
    segment,
    team_material,
    trim_material,
    tube,
    wind,
)
from rig import Rig, hold, joint  # noqa: E402

# Glóin's own colours (sRGB); the rest come from the kit.
BEARD = 0xA25A3A  # red going grey: a faded rust
GREY = 0xB4ACA2  # the grey at the ends of his forks, his brows and moustache
SKIN = 0xD49C7E  # ruddy
COAT = 0x4F3E31  # his long coat of dark brown leather
BREECHES = 0x4E4339

M = {}  # materials by name, made once the scene is reset


def make_materials():
    M.update(
        team=team_material(),
        steel=material('steel', STEEL, roughness=0.5, metallic=0.1),
        beard=material('beard', BEARD, roughness=0.9),
        grey=material('grey', GREY, roughness=0.9),
        skin=material('skin', SKIN, roughness=0.85),
        coat=material('coat', COAT, roughness=0.8),
        leather=material('leather', LEATHER, roughness=0.85),
        boots=material('boots', BOOTS, roughness=0.9),
        cloth=material('cloth', BREECHES, roughness=0.9),
        trim=trim_material(),
        wood=material('wood', WOOD, roughness=0.85),
        eyes=material('eyes', EYES, roughness=0.6),
    )


# Body --------------------------------------------------------------------------------------------

LEAN = 4  # degrees the body above the hips leans forward; less than his son, he carries his belly

# Feet planted wide, the left a little forward, toes turned out.
RIGHT_ANKLE, RIGHT_YAW = V(-0.17, 0.05, 0.10), -18
LEFT_ANKLE, LEFT_YAW = V(0.175, -0.045, 0.10), 16

# The boot from the sole up, in the foot's own frame (toes towards -y), as Gimli's (gimli.py).
BOOT_RINGS = [
    (0.0, [(0.088, -0.02), (0.074, 0.08), (0.066, -0.14)]),
    (0.062, [(0.088, -0.01), (0.076, 0.08), (0.064, -0.106)]),
    (0.15, [(0.08, 0.0), (0.072, 0.075), (0.064, -0.05)]),
]


def boot(name, ankle, yaw):
    turn = Matrix.Rotation(math.radians(yaw), 3, 'Z')
    joint(f'toe_{name[-1]}', V(ankle.x, ankle.y, 0) + turn @ V(0, -0.127, 0.025))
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
            tube(f'thigh-{s}', hip, knee, [(0, 0.092), (1 + OVERLAP / thigh, 0.08)], M['cloth'])
        with bone(f'shin_{s}'):
            tube(f'shin-{s}', knee, ankle, [(-OVERLAP / shin, 0.076), (1, 0.068)], M['cloth'])
        with bone(f'foot_{s}'):
            boot(f'boot-{s}', ankle, yaw)
        joint(f'hip_{s}', hip)
        joint(f'knee_{s}', knee)
        joint(f'ankle_{s}', ankle)


# His long coat as a barrel of octagons: z, half-width, half-depth and centre y. Its skirt reaches his
# knees, open at the front over his breeches (the front facet left out), and his belly swells over the
# belt. It is in two pieces, which bend at the belt: the skirt and the belt on his hips, and the chest on
# his spine, from a ring inside the belt (WAIST) up to his shoulders, under the mantle.
TORSO = [
    (0.24, 0.29, 0.25, 0.0),  # hem, flared over the knees
    (0.36, 0.27, 0.235, -0.005),  # hips
    (0.425, 0.296, 0.262, -0.02),  # belt, lower edge, under the belly
    (0.495, 0.305, 0.27, -0.022),  # belt, upper edge
]
CHEST = [
    (0.44, 0.285, 0.25, -0.02),  # inside the belt
    (0.585, 0.33, 0.29, -0.03),  # the round belly and chest
    (0.715, 0.30, 0.205, 0.005),  # shoulders
]
TORSO_BANDS = [0, 0, 1]  # the coat, then the belt
PELVIS, WAIST = V(0, 0, 0.33), V(0, 0.02, 0.46)
FRONT = (2,)  # the skirt's facets left open at the front, between its two front panels


def torso():
    rings = [ellipse(0, cy, z, rx, ry, 8, 22.5) for z, rx, ry, cy in TORSO]
    verts, faces, bands = loft(rings)
    face_mats = [TORSO_BANDS[b] for b in bands]
    # The breeches show in the slit at the front of the skirt: a panel set back behind it.
    keep = [i for i, (f, b) in enumerate(zip(faces, bands)) if not (b == 0 and f[0] % 8 == 5)]
    faces = [faces[i] for i in keep]
    face_mats = [face_mats[i] for i in keep]
    mats = [M['coat'], M['leather'], M['cloth']]
    slit = [V(-0.1, -0.19, 0.25), V(0.1, -0.19, 0.25), V(0.1, -0.215, 0.37), V(-0.1, -0.215, 0.37)]
    verts += slit
    faces.append(tuple(range(len(verts) - 4, len(verts))))
    face_mats.append(2)
    with bone('hips'):
        part('skirt', verts, faces, mats, face_mats, inside=lambda c: V(0, 0, max(c.z, 0.3)))
        axes = [V(0, -1, 0), V(1, 0, 0), V(0, 0, 1)]
        box('buckle', V(0, -0.287, 0.46), axes, (0.022, 0.058, 0.046), M['trim'], 0.8)
    rings = [ellipse(0, cy, z, rx, ry, 8, 22.5) for z, rx, ry, cy in CHEST]
    verts, faces, _ = loft(rings)
    with bone('spine'):
        part('chest', verts, faces, M['coat'], inside=lambda c: V(0, -0.02, c.z))
    joint('pelvis', PELVIS)
    joint('waist', WAIST)


# Arms: sleeves of the coat, leather cuffs, big fists. The right forearm points forward with the axe
# upright in the fist; the left is set akimbo, its fist on his hip by the belt.
R_SHOULDER, R_ELBOW = V(-0.30, 0.02, 0.64), V(-0.39, 0.0, 0.47)
R_WRIST, R_FIST = V(-0.397, -0.11, 0.497), V(-0.397, -0.162, 0.505)
L_SHOULDER, L_ELBOW = V(0.30, 0.02, 0.64), V(0.45, 0.05, 0.52)
L_WRIST, L_FIST = V(0.35, -0.04, 0.45), V(0.31, -0.07, 0.44)


def arm(side, shoulder, elbow, wrist, fist, fist_up, thumb=False):
    s = side[0]
    with bone(f'upper_arm_{s}'):
        tube(f'sleeve-{side}', shoulder, elbow, [(0, 0.104), (1.12, 0.086)], M['coat'])
    with bone(f'forearm_{s}'):
        forearm = [(-0.2, 0.074), (0.45, 0.086), (1.0, 0.08)]
        tube(f'forearm-{side}', elbow, wrist, forearm, [M['coat'], M['leather']], [0, 1])
    ahead = (wrist - elbow).normalized()
    up = (Vector(fist_up) - Vector(fist_up).dot(ahead) * ahead).normalized()
    across = ahead.cross(up)
    with bone(f'hand_{s}'):
        box(f'fist-{side}', fist, [ahead, up, across], (0.056, 0.062, 0.064), M['skin'], 0.88)
        if thumb:
            centre = fist + 0.012 * ahead + 0.03 * up - 0.06 * across
            box(f'thumb-{side}', centre, [ahead, up, across], (0.047, 0.024, 0.02), M['skin'], 0.7)
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', elbow)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', fist)


def left_arm():
    # Akimbo: the elbow out, the fist set on his hip with its knuckles down.
    arm('left', L_SHOULDER, L_ELBOW, L_WRIST, L_FIST, V(0.3, 0.2, -1.0))


# Head --------------------------------------------------------------------------------------------

NECK = V(0, 0.02, 0.79)


def head(hood_made=None):
    with bone('head'):
        features()
        (hood_made or hood)()
        beard()
    joint('neck', NECK)
    joint('crown', V(0, 0.1, 1.16))


def features():
    # The face: a shallow pyramid of planes round the root of the nose, as Gimli's, a little broader.
    rim = [
        V(-0.115, -0.128, 0.948), V(0.115, -0.128, 0.948), V(0.142, -0.1, 0.884),
        V(0.078, -0.153, 0.846), V(0, -0.163, 0.84), V(-0.078, -0.153, 0.846),
        V(-0.142, -0.1, 0.884),
    ]
    root = V(0, -0.175, 0.904)
    plate = [(rim[i], rim[(i + 1) % 7], root) for i in range(7)]
    part('face', rim + [root], [(i, (i + 1) % 7, 7) for i in range(7)], M['skin'], outward=V(0, -1, 0))
    # The back of his head, inside the hood, closed so nothing shows through its opening.
    rings = [ellipse(0, 0.03, z, 0.14, 0.135, 6, 0) for z in (0.8, 0.96)]
    verts, faces, _ = loft(rings)
    part('scalp', verts, faces, M['grey'], inside=lambda c: V(0, 0.03, c.z))

    for s in (-1, 1):
        corners = [(s * 0.03, 0.909), (s * 0.094, 0.914), (s * 0.064, 0.892)]
        verts = [V(x, on_surface(plate, x, z) - 0.006, z) for x, z in corners]
        part(f'eye-{s}', verts, [(0, 1, 2)], M['eyes'], outward=V(0, -1, 0))

    # A broad, bulbous nose, redder than his cheeks.
    top, hump, tip = V(0, -0.15, 0.935), V(0, -0.2, 0.905), V(0, -0.258, 0.862)
    left, right, under = V(-0.062, -0.158, 0.866), V(0.062, -0.158, 0.866), V(0, -0.18, 0.845)
    verts = [top, hump, tip, left, right, under]
    faces = [(0, 3, 1), (0, 1, 4), (1, 3, 2), (1, 2, 4), (3, 5, 2), (5, 4, 2)]
    part('nose', verts, faces, M['skin'], inside=V(0, -0.12, 0.89))

    # Bushy grey brows, jutting and drooping at their outer ends.
    sections = [
        [V(-0.14, -0.1, 0.958), V(-0.15, -0.165, 0.935), V(-0.138, -0.108, 0.912)],
        [V(0, -0.14, 0.958), V(0, -0.212, 0.934), V(0, -0.15, 0.904)],
        [V(0.14, -0.1, 0.958), V(0.15, -0.165, 0.935), V(0.138, -0.108, 0.912)],
    ]
    verts, faces, _ = loft(sections)
    faces += [(0, 1, 2), (6, 7, 8)]
    part('brows', verts, faces, M['grey'], inside=V(0, -0.09, 0.94))


# His travelling hood, drawn up: rings round his head from the mantle up, open at the face, to a point
# falling back. Each ring: z, half-width, half-depth, centre y; the hood stands off his head and is open
# over his face (HOOD_OPEN degrees either side of straight ahead) up to the ring above his brows.
HOOD = [
    (0.80, 0.205, 0.2, 0.025),
    (0.93, 0.2, 0.19, 0.01),
    (1.03, 0.175, 0.17, 0.015),
]
HOOD_TOP = [(1.095, 0.12, 0.125, 0.04)]
HOOD_PEAK = V(0, 0.16, 1.16)
HOOD_OPEN = 52
HOOD_POINTS = 8


def hood():
    open_rings = []
    for z, rx, ry, cy in HOOD:
        ring = []
        for i in range(HOOD_POINTS):
            a = math.radians(-90 + HOOD_OPEN + (360 - 2 * HOOD_OPEN) * i / (HOOD_POINTS - 1))
            ring.append(V(rx * math.cos(a), cy + ry * math.sin(a), z))
        open_rings.append(ring)
    verts, faces, _ = loft(open_rings, closed=False)
    # Above his brows it closes: the top ring, all round, and the point falling back.
    top = len(verts)
    z, rx, ry, cy = HOOD_TOP[0]
    for i in range(HOOD_POINTS):
        a = math.radians(-90 + HOOD_OPEN + (360 - 2 * HOOD_OPEN) * i / (HOOD_POINTS - 1))
        verts.append(V(rx * math.cos(a), cy + ry * math.sin(a), z))
    last = (len(HOOD) - 1) * HOOD_POINTS
    for i in range(HOOD_POINTS - 1):
        faces.append((last + i, last + i + 1, top + i + 1, top + i))
    faces.append((last + HOOD_POINTS - 1, last, top, top + HOOD_POINTS - 1))  # over the brow
    verts.append(HOOD_PEAK)
    peak = len(verts) - 1
    faces += [(top + i, top + (i + 1) % HOOD_POINTS, peak) for i in range(HOOD_POINTS)]
    part('hood', verts, faces, M['team'], inside=lambda c: V(0, 0.03, min(c.z, 1.0)))


def beard():
    # From the cheeks down over his chest: the upper beard as a sheet in a W, as Gimli's, to the
    # middle of his chest, then two forks, each bound with a clasp, to their grey tips at his belt.
    half = [
        [(-0.155, -0.04, 0.955), (-0.145, -0.114, 0.886), (-0.078, -0.157, 0.85), (0.0, -0.17, 0.842)],
        [(-0.176, -0.07, 0.8), (-0.168, -0.215, 0.768), (-0.08, -0.24, 0.763), (0.0, -0.27, 0.758)],
        [(-0.15, -0.19, 0.67), (-0.14, -0.29, 0.66), (-0.07, -0.305, 0.655), (0.0, -0.318, 0.65)],
    ]
    rings = []
    for level in half:
        right = [V(*p) for p in level]
        left = [V(-p.x, p.y, p.z) for p in reversed(right[:-1])]
        rings.append(right + left)
    verts, faces, _ = loft(rings, closed=False)
    part('beard', verts, faces, M['beard'], inside=lambda c: V(0, -0.05, c.z))
    for s in (-1, 1):
        points = [V(s * 0.07, -0.29, 0.7), V(s * 0.09, -0.335, 0.6), V(s * 0.092, -0.345, 0.5),
                  V(s * 0.084, -0.338, 0.41)]
        bent_tube(f'fork-{s}', points, [(0.07, 0.046), (0.064, 0.042), (0.052, 0.036), (0.04, 0.03)],
                  [M['beard'], M['grey']], [0, 0, 1], n=5, phase=90, end=V(s * 0.078, -0.33, 0.33))
        clasp = V(s * 0.09, -0.336, 0.585)
        box(f'beard-clasp-{s}', clasp, [V(0, 0, 1), V(0, -1, 0), V(1, 0, 0)], (0.024, 0.05, 0.062), M['trim'], 0.85)

    # A moustache in two grey sweeps from under the nose out over the beard.
    for s in (-1, 1):
        root = [V(s * 0.01, -0.18, 0.874), V(s * 0.01, -0.214, 0.856), V(s * 0.01, -0.178, 0.842)]
        mid = [V(s * 0.07, -0.198, 0.854), V(s * 0.07, -0.24, 0.834), V(s * 0.07, -0.198, 0.818)]
        tip = V(s * 0.14, -0.23, 0.765)
        verts, faces, _ = loft([root, mid])
        verts.append(tip)
        faces += [(3, 4, 6), (4, 5, 6), (5, 3, 6)]
        part(f'moustache-{s}', verts, faces, M['grey'], inside=V(s * 0.06, -0.17, 0.84))


# Team colour: the mantle the hood falls to, its clasp, and the long cape -------------------------


def mantle(pauldrons=None):
    with bone('spine'):
        shoulders()
    if pauldrons is not None:
        pauldrons()


def shoulders():
    neck_z = [0.82, 0.835, 0.85, 0.835, 0.82, 0.805, 0.795, 0.805]
    neck = ellipse(0, 0.035, 0, 0.17, 0.165, 8, 0, neck_z)
    dome = ellipse(0, 0.03, 0, 0.32, 0.24, 8, 0, [z - 0.042 for z in neck_z])
    shoulder_z = [0.69, 0.705, 0.72, 0.705, 0.69, 0.695, 0.695, 0.695]
    shoulder = ellipse(0, 0.025, 0, 0.41, 0.295, 8, 0, shoulder_z)
    hem = ellipse(0, 0.025, 0, 0.395, 0.282, 8, 0, [z - 0.05 for z in shoulder_z])
    verts, faces, _ = loft([hem, shoulder, dome, neck])
    part('mantle', verts, faces, M['team'], inside=V(0, 0.03, 0.6))
    # The clasp at his throat, half hidden by his beard, on his left.
    box('cloak-clasp', V(0.13, -0.21, 0.79), [V(0, -1, 0.3), V(1, 0, 0), V(0, 0, 1)], (0.02, 0.038, 0.038),
        M['trim'], 0.7)


def cape():
    with bone('cape'):
        folds()
    joint('cape_top', V(0, 0.2, 0.70))
    joint('cape_hem', V(0, 0.4, 0.16))


def folds():
    # A travelling cloak down his back to his calves, in four folds, the hem lowest in the middle.
    levels = [
        (0.70, 0.70, 0.35, 0.245, 0.03, 30, 0.0),
        (0.44, 0.46, 0.355, 0.315, 0.02, 20, 0.035),
        (0.13, 0.20, 0.39, 0.35, 0.03, 12, 0.06),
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


# The broad axe, in his right hand ----------------------------------------------------------------

HAFT = V(-0.02, -0.22, 1.0).normalized()
BLADE_OUT = V(-math.cos(math.radians(12)), -math.sin(math.radians(12)), 0)

# The blade's outline from the top of the eye round the edge to its bottom, as Gimli's but bearded:
# its lower horn drawn down along the haft. (u, v): u outwards from the haft, v along it; and its
# half-thickness, 0 on the edge.
BLADE = [
    ((0.032, 0.06), 0.02),
    ((0.115, 0.08), 0.016),
    ((0.2, 0.16), 0.0),
    ((0.25, 0.08), 0.0),
    ((0.266, -0.02), 0.0),
    ((0.246, -0.14), 0.0),
    ((0.17, -0.27), 0.0),
    ((0.09, -0.12), 0.016),
    ((0.032, -0.06), 0.02),
]
BLADE_SCALE = 1.22
BEVEL = [(0.165, 0.125), (0.2, 0.07), (0.214, -0.02), (0.196, -0.12), (0.138, -0.19)]
EYE = 0.5  # where the head is forged round the haft, up from the fist


def axe():
    with bone('hand_r'):
        axe_parts()
    arm('right', R_SHOULDER, R_ELBOW, R_WRIST, R_FIST, HAFT, thumb=True)
    eye = R_FIST + EYE * HAFT
    hold('r', R_FIST, eye, eye + 0.2 * (BLADE_OUT - BLADE_OUT.dot(HAFT) * HAFT).normalized())


def axe_parts():
    grip = R_FIST
    along = HAFT
    out = (BLADE_OUT - BLADE_OUT.dot(along) * along).normalized()
    across = out.cross(along)

    tube('haft', grip - 0.2 * along, grip + 0.6 * along, [(0, 0.03), (1, 0.027)], M['wood'])
    top = grip + 0.6 * along
    ring = segment(top, top + along, [(0, 0.027)], 6)[0]
    part('finial', ring + [top + 0.035 * along], [(i, (i + 1) % 6, 6) for i in range(6)], M['trim'], inside=top)
    end = grip - 0.2 * along
    ring = segment(end, end + along, [(0, 0.037)], 4, 45)[0]
    verts = ring + [end - 0.04 * along, end + 0.03 * along]
    faces = [(i, (i + 1) % 4, 4) for i in range(4)] + [(i, (i + 1) % 4, 5) for i in range(4)]
    part('pommel', verts, faces, M['trim'], inside=end)

    eye = grip + EYE * along
    rings = segment(eye - 0.075 * along, eye + 0.075 * along, [(0, 0.047), (1, 0.047)], 6, 30)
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


# His clips (../clips.py): the Dwarves' heavy run; an overhand chop of the broad axe onto the foe ahead, as
# Gimli's (a forehand slash swung the broad blade out past the side of his hex); and for his cast, Cleaving blow, a Captain's great blow
# down in front and the axe thrust up after it (`rally`). His left fist stays on his hip as he stands,
# runs and strikes (resting()); all of it kept in his room between frames as well.
CLIPS = resting(fit({
    'move': ('run', {'heavy': 1.0}),
    'attack': ('chop', {}),
    'cast': ('rally', {}),
    'stun': ('dazed', {}),
    'death': ('knees', {'lay': 0.45}),
}, between=True))


def build(pauldrons=None, hood_made=None, attire=None):
    """Makes him in a fresh scene, every part bound to its bone and his joints marked, and returns the
    rig to finish() him with. His 2★ model (gloin-2.py) passes its pauldrons as `pauldrons`, made on his
    shoulders over the mantle; his 3★ model (gloin-3.py) passes `hood_made`, what he wears on his head
    in place of the hood, and `attire`, made once the rest of him is, before he leans."""
    reset()
    make_materials()
    legs()
    lower = set(bpy.context.scene.objects)
    torso()
    head(hood_made)
    mantle(pauldrons)
    cape()
    left_arm()
    axe()
    if attire is not None:
        attire()
    lean([o for o in bpy.context.scene.objects if o not in lower], V(0, 0, 0.33), LEAN)
    return Rig(bones={'cape': ('spine', 'cape_top', 'cape_hem')}, clips=CLIPS)


def main():
    finish('gloin', rig=build())


if __name__ == '__main__':
    main()
