"""Balin, film-look study, design b: Lord of Moria (designs.json), a 3★ fit.

Built on design a (balin-a.py, a copy of ../units/balin.py): the same bald head with its white
fringe and tufts, his long white beard and drooping brows. As lord of Moria he wears a coat of mail
to his knees, mail sleeves and leather bracers, and over it the burgundy coat of design a worn as a
mantle: across his shoulders, with its grey wool collar, and down his back to his calves as a cloak.
A slim crown of gold sits round his bald head above his brows, with seven small points for the seven
stars of Durin. In his right hand his bearded axe, as at 1★; in his left the standard of Durin,
bigger than the 1★'s banner and in the team colour: the anvil and hammer under a crown and seven
stars, as on the West-gate, flying out to his left over a swallowtail of three tails.

Tagged `livery` and `star`: the team colour is the standard alone, and the extra detail (the cloak,
the crown, the bigger standard) is what a 3★ look might add, built to the 3★ budget.

The rig is the 1★'s, with one more bone: the cloak hangs from his upper back on `cape`, as Gimli's.

    blender --background --factory-startup --python-exit-code 1 --python balin-b.py [-- <out.glb>]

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
    BOOK_BUDGET,
    BOOTS,
    CLOTH,
    EYES,
    MAIL,
    STEEL,
    WOOD,
    V,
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
    segment,
    team_material,
    trim_material,
    tube,
    wind,
)
from rig import Rig, hold, joint  # noqa: E402

# Balin's own colours (sRGB); the rest come from the kit.
BEARD = 0xE8E4DA  # white with age: his beard, brows, tufts and the fringe round his head
SKIN = 0xD9A07E
COAT = 0x6E2430  # his burgundy coat, worn as a mantle and cloak
GOLD = 0xC9A23A  # his crown
WOOL = 0x8C8F86  # the grey wool of his collar and cuffs
BELT = 0x5A4630  # brown leather
SILVER = 0xE4E3DC  # Durin's anvil and crown on the banner

M = {}  # materials by name, made once the scene is reset


def make_materials():
    M.update(
        team=team_material(),
        beard=material('beard', BEARD, roughness=0.9),
        skin=material('skin', SKIN, roughness=0.85),
        coat=material('coat', COAT, roughness=0.9),
        gold=material('gold', GOLD, roughness=0.5, metallic=0.1),
        wool=material('wool', WOOL, roughness=0.95),
        mail=material('mail', MAIL, roughness=0.8, metallic=0.05),
        leather=material('leather', BELT, roughness=0.85),
        boots=material('boots', BOOTS, roughness=0.9),
        cloth=material('cloth', CLOTH, roughness=0.9),
        trim=trim_material(),  # fittings, recoloured by star
        steel=material('steel', STEEL, roughness=0.5, metallic=0.1),
        wood=material('wood', WOOD, roughness=0.85),
        silver=material('silver', SILVER, roughness=0.6),
        eyes=material('eyes', EYES, roughness=0.6),
    )


# Pose --------------------------------------------------------------------------------------------

LEAN = 5  # degrees the body above the hips leans forward, into the fight
PIVOT = V(0, 0, 0.33)


def leaned(p):
    """Where the lean carries a point of the upper body built upright."""
    tip = Matrix.Rotation(math.radians(LEAN), 3, 'X')
    return PIVOT + tip @ (Vector(p) - PIVOT)


# Legs --------------------------------------------------------------------------------------------

# Feet apart, the banner-side (left) foot forward, toes turned out a little.
RIGHT_ANKLE, RIGHT_YAW = V(-0.16, 0.055, 0.10), -15
LEFT_ANKLE, LEFT_YAW = V(0.16, -0.06, 0.10), 12

# The boot from the sole up, in the foot's own frame (toes towards -y): the height of each ring and
# the right half of it, side, heel and toe, mirrored counter-clockwise by boot(). Gimli's.
BOOT_RINGS = [
    (0.0, [(0.086, -0.02), (0.072, 0.08), (0.064, -0.138)]),  # the sole
    (0.062, [(0.086, -0.01), (0.074, 0.08), (0.062, -0.104)]),  # the instep slopes back from the toe
    (0.15, [(0.078, 0.0), (0.07, 0.074), (0.062, -0.05)]),  # round the ankle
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
    # A turned-down cuff, which makes the boot read as heavy.
    top = outlines[-1][1]
    cuff = [[at + turn @ V(1.24 * x, 1.24 * y + 0.006, z) for x, y in top] for z in (0.105, 0.178)]
    verts, faces, _ = loft(cuff)
    part(f'boot-{s}-cuff', verts, faces, M['leather'], inside=at + V(0, 0, 0.14))


# Each leg as it was built, one tube from the hip to the ankle, but in two at a knee halfway down and
# a little forward, as Gimli's: the thigh's end overlapping the shin's top so the knee can bend.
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


# Coat --------------------------------------------------------------------------------------------

# The coat of mail as a barrel of octagons, from the hem up: z, half-width, half-depth and centre y.
# The belt is the band between the third and fourth rings. It is in two pieces, which bend at the
# belt, as Gimli's mail is: the skirt and the belt on his hips, and the chest on his spine, from inside
# the belt (WAIST) up over his shoulders to his neck, under the collar.
TORSO = [
    (0.235, 0.29, 0.252, 0.0),  # the hem, flared over the knees
    (0.37, 0.258, 0.218, 0.0),  # hips
    (0.43, 0.272, 0.238, -0.005),  # belt, lower edge
    (0.505, 0.282, 0.244, -0.005),  # belt, upper edge
]
CHEST = [
    (0.38, 0.244, 0.208, -0.005),  # inside the belt, deep enough to stay in it as he bends
    (0.615, 0.312, 0.242, 0.0),  # barrel chest
    (0.715, 0.298, 0.202, 0.01),  # shoulders, under the mantle
    (0.79, 0.15, 0.125, 0.02),  # neck, under the collar
]
TORSO_BANDS = [0, 0, 1]  # mail, except the belt
PELVIS, WAIST = V(0, 0, 0.33), V(0, -0.005, 0.47)
BELT = 2  # the ring at the belt's lower edge
# Square studs on the belt, on the faces of the coat's octagon at these angles (degrees from +X,
# his left): three on the back, and one either side of his beard in front.
STUDS = [45, 90, 135, 225, 315]


def coat(belt=True):
    # Without the plain `belt`, as his 2★ model has it, the belt's band is coat and has no studs.
    rings = [ellipse(0, cy, z, rx, ry, 8, 22.5) for z, rx, ry, cy in TORSO]
    verts, faces, bands = loft(rings)
    face_mats = [TORSO_BANDS[b] if belt else 0 for b in bands]
    with bone('hips'):
        part('skirt', verts, faces, [M['mail'], M['leather']], face_mats, inside=lambda c: V(0, 0, c.z))
        # The studs, on the belt with the skirt.
        for a in STUDS if belt else ():
            k = a // 45 - 1  # the face at angle a runs from vertex k to k + 1 of each ring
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
        part('chest', verts, faces, M['mail'], inside=lambda c: V(0, 0, c.z))
    joint('pelvis', PELVIS)
    joint('waist', WAIST)


# Head --------------------------------------------------------------------------------------------

NECK, CROWN = V(0, 0.02, 0.79), V(0, 0.03, 1.13)


def head():
    with bone('head'):
        features()
    joint('neck', NECK)
    joint('crown', CROWN)


def features():
    # The face: a shallow pyramid of planes round the root of the nose, from under the brow round
    # the cheekbones to behind the moustache. Gimli's.
    rim = [
        V(-0.112, -0.128, 0.945), V(0.112, -0.128, 0.945), V(0.138, -0.102, 0.884),
        V(0.076, -0.153, 0.849), V(0, -0.163, 0.843), V(-0.076, -0.153, 0.849),
        V(-0.138, -0.102, 0.884),
    ]
    root = V(0, -0.174, 0.904)
    plate = [(rim[i], rim[(i + 1) % 7], root) for i in range(7)]
    part('face', rim + [root], [(i, (i + 1) % 7, 7) for i in range(7)], M['skin'], outward=V(0, -1, 0))

    # Deep-set eyes in the shade of the brows, laid just proud of the plate.
    for s in (-1, 1):
        corners = [(s * 0.03, 0.909), (s * 0.092, 0.913), (s * 0.063, 0.892)]
        verts = [V(x, on_surface(plate, x, z) - 0.006, z) for x, z in corners]
        part(f'eye-{s}', verts, [(0, 1, 2)], M['eyes'], outward=V(0, -1, 0))

    # A big nose: a humped bridge from under the brow to a heavy, low tip.
    top, hump, tip = V(0, -0.15, 0.938), V(0, -0.205, 0.912), V(0, -0.262, 0.87)
    left, right, under = V(-0.052, -0.155, 0.872), V(0.052, -0.155, 0.872), V(0, -0.17, 0.853)
    verts = [top, hump, tip, left, right, under]
    faces = [(0, 3, 1), (0, 1, 4), (1, 3, 2), (1, 2, 4), (3, 5, 2), (5, 4, 2)]
    part('nose', verts, faces, M['skin'], inside=V(0, -0.12, 0.89))

    # Bushy white brows jutting over the eyes: an arch over each, dipping where they meet over the
    # nose and drooping at the ends with age, kindlier than Gimli's frown. Each section is the top,
    # the jutting front and the underside, from his right to his left. Their backs lie on his brow
    # under the hood, so they are left open.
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


# His bald head, the fringe and the tufts over his ears, and his collar --------------------------------

# The skull as rings of eight from the neck to the dome, each given by its left half, mirrored to the
# right, as head_ring() takes it: the side, the back corner, the back (y, z), the front corner and the
# front (y, z). Round the face its front is drawn back behind the plate of the face; above the brows
# it is his forehead, on which the backs of his brows lie.
SKULL = [
    ((0.12, 0.03, 0.80), (0.09, 0.12, 0.80), (0.15, 0.80), (0.10, -0.05, 0.80), (-0.07, 0.80)),  # in the collar
    ((0.158, 0.02, 0.89), (0.125, 0.14, 0.895), (0.18, 0.90), (0.14, -0.09, 0.885), (-0.12, 0.88)),  # ears
    ((0.16, 0.02, 0.975), (0.128, 0.145, 0.985), (0.185, 0.99), (0.122, -0.118, 0.966), (-0.14, 0.962)),
    ((0.142, 0.025, 1.05), (0.11, 0.13, 1.058), (0.16, 1.06), (0.108, -0.105, 1.04), (-0.126, 1.036)),
    ((0.098, 0.025, 1.098), (0.074, 0.1, 1.104), (0.112, 1.106), (0.072, -0.07, 1.092), (-0.088, 1.09)),
]
SKULL_TOP = V(0, 0.02, 1.124)
# The white fringe round the back of his head: the faces of the bands from the neck to above his ears
# that look out to his sides and back (the first four of each band, from his left round the back).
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


# The tufts over his ears: white puffs standing out from the sides of his head and swept back a
# little, the first thing that tells his bald crown from a hood.
TUFTS = [((0.198, 0.055, 0.935), (0.075, 0.1, 0.085), 11), ((-0.198, 0.055, 0.935), (0.075, 0.1, 0.085), 12)]


def tufts():
    for k, (centre, radii, seed) in enumerate(TUFTS):
        lump(f'tuft-{k}', V(*centre), radii, M['beard'], seed, rough=0.22, angles=(0, 0, 0))


# His collar: a thick roll of grey wool round his neck, on the coat, under the top of his beard.
COLLAR = [(0.735, 0.205, 0.175, 0.02), (0.775, 0.228, 0.196, 0.025), (0.835, 0.16, 0.14, 0.03)]


def collar():
    rings = [ellipse(0, cy, z, rx, ry, 8, 22.5) for z, rx, ry, cy in COLLAR]
    verts, faces, _ = loft(rings)
    with bone('spine'):
        part('collar', verts, faces, M['wool'], inside=lambda c: V(0, 0.02, c.z))


# The burgundy coat, worn as a mantle: across his shoulders, under the collar, and down his back as a
# cloak on a bone of its own, as Gimli's cape -----------------------------------------------------------


def mantle():
    # Eight points round the neck and the shoulders, starting at his left shoulder (+X): the neck under
    # the collar, the slope of the shoulders, their edge over the tops of his sleeves and the hem.
    neck = ellipse(0, 0.025, 0.775, 0.17, 0.15, 8, 0)
    dome = ellipse(0, 0.025, 0.745, 0.30, 0.225, 8, 0)
    shoulder = ellipse(0, 0.025, 0.69, 0.405, 0.285, 8, 0)
    hem = ellipse(0, 0.025, 0.635, 0.39, 0.272, 8, 0)
    verts, faces, _ = loft([hem, shoulder, dome, neck])
    with bone('spine'):
        part('mantle', verts, faces, M['coat'], inside=V(0, 0.025, 0.6))


def cape():
    with bone('cape'):
        folds()
    # The cloak hangs from his upper back, so it can swing behind him.
    joint('cape_top', V(0, 0.2, 0.70))
    joint('cape_hem', V(0, 0.4, 0.17))


def folds():
    # Down his back to his calves, in four folds, the hem hanging lowest in the middle. Each level:
    # z at the middle and at the edges, half-width, half-depth, centre y, how far short of the sides
    # it stops (degrees) and how deep the folds are. Gimli's, a little longer.
    levels = [
        (0.69, 0.69, 0.36, 0.245, 0.03, 28, 0.0),
        (0.43, 0.45, 0.36, 0.31, 0.02, 18, 0.035),
        (0.13, 0.2, 0.395, 0.35, 0.03, 10, 0.06),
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
    part('cloak', verts, faces, M['coat'], inside=lambda c: V(0, 0, c.z))


# A slim crown of gold round his bald head above the brows, its seven small points for the seven stars
# of Durin: one at each corner of the skull's rings but the back.
CROWN_ROWS = [(0.06, 0.008), (0.3, 0.015), (0.52, 0.008)]  # how far up from the brow ring and how proud
CROWN_POINTS = [0, 1, 3, 4, 5, 6, 7]
CROWN_TINE = 0.055


def crown():
    rings = [head_ring(*r) for r in SKULL]
    lo, hi = rings[2], rings[3]
    band = []
    for t, proud in CROWN_ROWS:
        ring = []
        for a, b in zip(lo, hi):
            p = a.lerp(b, t)
            ring.append(p + proud * V(p.x, p.y - 0.02, 0).normalized())
        band.append(ring)
    verts, faces, _ = loft(band)
    with bone('head'):
        part('crown', verts, faces, M['gold'], inside=lambda c: V(0, 0.02, c.z))
        top = band[-1]
        for i in CROWN_POINTS:
            p, before, after = top[i], top[(i - 1) % 8], top[(i + 1) % 8]
            out = V(p.x, p.y - 0.02, 0).normalized()
            base = [p.lerp(before, 0.22), p + 0.008 * out, p.lerp(after, 0.22)]
            tip = p + V(0, 0, CROWN_TINE + (0.02 if i == 6 else 0.0)) + 0.004 * out
            part(f'crown-point-{i}', base + [tip], [(0, 1, 3), (1, 2, 3), (2, 0, 3)], M['gold'], inside=p - 0.02 * out)


# Beard ---------------------------------------------------------------------------------------------


# Long and white, from the cheeks over the belt to his knees, in three locks (a W in section) that part
# into two forks at the end. Each level runs from his right side across the front to his left: the
# side, tucked into the hood or the coat, the lock's ridge, the valley and the middle.
BEARD_LEVELS = [
    [(-0.146, -0.072, 0.935), (-0.142, -0.118, 0.882), (-0.076, -0.158, 0.853), (0.0, -0.172, 0.845)],
    [(-0.182, -0.085, 0.80), (-0.174, -0.218, 0.772), (-0.082, -0.248, 0.766), (0.0, -0.278, 0.760)],
    [(-0.168, -0.175, 0.655), (-0.162, -0.298, 0.645), (-0.076, -0.316, 0.64), (0.0, -0.342, 0.635)],
    [(-0.138, -0.205, 0.52), (-0.132, -0.312, 0.51), (-0.064, -0.326, 0.505), (0.0, -0.35, 0.50)],
    [(-0.108, -0.19, 0.40), (-0.104, -0.296, 0.39), (-0.05, -0.30, 0.385), (0.0, -0.318, 0.38)],
    [(-0.072, -0.205, 0.30), (-0.066, -0.27, 0.238), (-0.034, -0.274, 0.272), (0.0, -0.284, 0.342)],
]
# It is in two: the top, from the cheeks to his chest, on his head, and the rest on a bone of its own
# that hangs from his chin (beard_root, in the middle of the level it parts at), its top a little up
# inside the top's last band so they overlap as it swings.
BEARD_PARTS = 2  # the level the two pieces part at
BEARD_OVERLAP = 0.3  # how far up the band above it the lower piece starts, a share of it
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

    # A long moustache in two sweeps from under the nose, out and down over the beard.
    for s in (-1, 1):
        root = [V(s * 0.01, -0.178, 0.878), V(s * 0.01, -0.212, 0.86), V(s * 0.01, -0.176, 0.846)]
        mid = [V(s * 0.07, -0.2, 0.856), V(s * 0.07, -0.242, 0.834), V(s * 0.07, -0.2, 0.818)]
        tip = V(s * 0.125, -0.282, 0.71)
        verts, faces, _ = loft([root, mid])
        verts.append(tip)
        faces += [(3, 4, 6), (4, 5, 6), (5, 3, 6)]
        with bone('head'):
            part(f'moustache-{s}', verts, faces, M['beard'], inside=V(s * 0.06, -0.17, 0.84))


# Arms ----------------------------------------------------------------------------------------------


def arm(side, shoulder, elbow, wrist, fist, fist_up, thumb=False):
    """A mail sleeve, the coat's cuff at the elbow, a leather bracer and a big fist closed round a
    grip running along `fist_up`; the sleeve overlaps the cuff, so it bends at the elbow, as Gimli's."""
    s = side[0]
    with bone(f'upper_arm_{s}'):
        tube(f'sleeve-{side}', shoulder, elbow, [(0, 0.104), (1.12, 0.084)], M['mail'])
    with bone(f'forearm_{s}'):
        forearm = [(-0.2, 0.074), (0.3, 0.09), (1.0, 0.082)]
        tube(f'forearm-{side}', elbow, wrist, forearm, [M['mail'], M['leather']], [0, 1])
    ahead = (wrist - elbow).normalized()
    up = (Vector(fist_up) - Vector(fist_up).dot(ahead) * ahead).normalized()
    across = ahead.cross(up)  # away from the body for the right hand
    with bone(f'hand_{s}'):
        box(f'fist-{side}', fist, [ahead, up, across], (0.056, 0.06, 0.062), M['skin'], 0.88)
        if thumb:
            # Pressed along the inside of the fist and over the haft, so it reads as a grip.
            centre = fist + 0.012 * ahead + 0.03 * up - 0.06 * across
            box(f'thumb-{side}', centre, [ahead, up, across], (0.047, 0.024, 0.02), M['skin'], 0.7)
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', elbow)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', fist)


# Axe, in his right hand, at the ready ---------------------------------------------------------------

R_SHOULDER, R_ELBOW = V(-0.30, 0.02, 0.64), V(-0.385, 0.0, 0.47)
R_WRIST, R_FIST = V(-0.392, -0.11, 0.497), V(-0.392, -0.162, 0.505)
HAFT = V(-0.1, -0.2, 1.0).normalized()  # upright, leaning forward and out a little
BLADE_OUT = V(-math.cos(math.radians(15)), -math.sin(math.radians(15)), 0)

# A bearded axe: the blade's outline from the top of the eye out along its straight top edge, down the
# cutting edge to the hooked beard and back to the eye: (u, v) with u outwards from the haft and v
# along it, and its half-thickness (0 on the cutting edge).
AXE_BLADE = [
    ((0.035, 0.05), 0.02),
    ((0.14, 0.06), 0.013),
    ((0.235, 0.085), 0.0),
    ((0.255, -0.02), 0.0),
    ((0.225, -0.175), 0.0),
    ((0.14, -0.085), 0.013),
    ((0.035, -0.05), 0.02),
]


def axe():
    with bone('hand_r'):
        axe_parts()
    arm('right', R_SHOULDER, R_ELBOW, R_WRIST, R_FIST, HAFT, thumb=True)
    # Held by the grip, its head up the haft and its edge outwards.
    eye = R_FIST + 0.47 * HAFT
    hold('r', R_FIST, eye, eye + 0.2 * (BLADE_OUT - BLADE_OUT.dot(HAFT) * HAFT).normalized())


def axe_parts():
    grip, along = R_FIST, HAFT
    out = (BLADE_OUT - BLADE_OUT.dot(along) * along).normalized()
    across = out.cross(along)

    tube('haft', grip - 0.17 * along, grip + 0.56 * along, [(0, 0.028), (1, 0.025)], M['wood'])
    # A pommel below.
    end = grip - 0.17 * along
    ring = segment(end, end + along, [(0, 0.036)], 4, 45)[0]
    verts = ring + [end - 0.04 * along, end + 0.03 * along]
    faces = [(i, (i + 1) % 4, 4) for i in range(4)] + [(i, (i + 1) % 4, 5) for i in range(4)]
    part('pommel', verts, faces, M['trim'], inside=end)

    # The socket the head is forged round, closed over the top of the haft, and a collar under it.
    eye = grip + 0.47 * along
    collar = [(0, 0.029), (0.5, 0.041), (1, 0.029)]
    tube('collar', eye - 0.135 * along, eye - 0.075 * along, collar, M['trim'])
    rings = segment(eye - 0.075 * along, eye + 0.09 * along, [(0, 0.045), (1, 0.04)], 6, 30)
    verts, faces, _ = loft(rings)
    faces += [tuple(range(6)), tuple(range(6, 12))]
    part('socket', verts, faces, M['steel'], inside=eye)

    # The blade: the flat by the eye on each side, bevelled to the edge.
    def at(u, v, w):
        return eye + u * out + v * along + w * across

    verts, index = [], []
    for (u, v), t in AXE_BLADE:
        if t == 0:
            index.append((len(verts), len(verts)))
            verts.append(at(u, v, 0))
        else:
            index.append((len(verts), len(verts) + 1))
            verts += [at(u, v, t), at(u, v, -t)]
    sides = []
    for side in (0, 1):
        p = [i[side] for i in index]
        sides.append([(p[0], p[1], p[5], p[6]), (p[1], p[2], p[3]), (p[1], p[3], p[5]), (p[5], p[3], p[4])])
    walls = [(index[0][0], index[1][0], index[1][1], index[0][1]), (index[1][0], index[2][0], index[1][1]),
             (index[5][0], index[6][0], index[6][1], index[5][1]), (index[4][0], index[5][0], index[5][1])]
    faces = wind(verts, sides[0], outward=across) + wind(verts, sides[1], outward=-across)
    faces += wind(verts, walls, inside=eye + 0.12 * out)
    part('blade', verts, faces, M['steel'])


# The standard of Durin's folk, in his left hand ------------------------------------------------------

L_SHOULDER = V(0.30, 0.02, 0.64)  # before the lean
POLE = V(0.41, -0.115, 0.0)
L_ELBOW, L_FIST = V(0.405, 0.035, 0.49), V(POLE.x, POLE.y, 0.645)
POLE_TOP = 1.64
BAR = 1.54  # the bar the banner hangs from, out from the pole to his left
# The banner flies out from the pole, sewn to it along its edge: its columns out from the pole (u),
# its top, middle and bottom rows (z), and the swallowtail's two tails and the notch between them.
FLAG_U = [0.012, 0.115, 0.22, 0.32]
FLAG_ROWS = [BAR, 1.28, 1.0]
FLAG_TAIL = 0.43  # how far out the tails reach
FLAG_CURL = 0.04  # how far back the tails curl
DEVICE_AT = (0.165, 1.265)  # the device's centre (u, z), on the flat of the banner
DEVICE_SIZE = (0.27, 0.42)  # its width and height

# The device of Durin, as on the West-gate: an anvil, a hammer above it, a crown and an arc of seven
# stars over the crown, as flat shapes in (u, v), u across from -0.5 to 0.5 and v up from 0 to 1. The
# anvil's horn is at -u; standard() turns it to point out to the fly.
DEVICE = [
    # the anvil: foot, waist, and its face with the horn
    (-0.3, 0.0), (0.3, 0.0), (0.12, 0.12), (-0.12, 0.12), (0.15, 0.27), (-0.15, 0.27),
    (0.34, 0.31), (0.34, 0.42), (-0.3, 0.42), (-0.52, 0.39),
    # the hammer, lying over it: its handle and its head
    (-0.36, 0.48), (0.12, 0.48), (0.12, 0.515), (-0.36, 0.515),
    (0.12, 0.445), (0.27, 0.445), (0.27, 0.55), (0.12, 0.55),
    # the crown: its band and three points
    (-0.25, 0.6), (0.25, 0.6), (0.25, 0.68), (0.1, 0.696), (-0.1, 0.696), (-0.25, 0.68),
    (0.28, 0.82), (0.0, 0.82), (-0.28, 0.82),
]
DEVICE_FACES = [
    (0, 1, 2, 3), (3, 2, 4, 5), (5, 4, 6, 7, 8, 9),
    (10, 11, 12, 13), (14, 15, 16, 17),
    (18, 19, 20, 21, 22, 23), (20, 24, 21), (21, 25, 22), (22, 26, 23),
]
# The seven stars, small diamonds in an arc over the crown.
STARS = [(0.47 * math.cos(math.radians(a)), 0.6 + 0.37 * math.sin(math.radians(a)))
         for a in (90, 112, 134, 156, 68, 46, 24)]
STAR = (0.04, 0.05)  # half-width and half-height
for u, v in STARS:
    k = len(DEVICE)
    DEVICE += [(u - STAR[0], v), (u, v - STAR[1]), (u + STAR[0], v), (u, v + STAR[1])]
    DEVICE_FACES.append((k, k + 1, k + 2, k + 3))


def standard():
    with bone('hand_l'):
        banner()
    shoulder = leaned(L_SHOULDER)
    wrist = L_FIST + (L_ELBOW - L_FIST).normalized() * 0.045
    arm('left', shoulder, L_ELBOW, wrist, L_FIST, V(0, 0, 1))
    # Held by the grip in his fist, up the pole to its top, the banner's face to the front.
    top = POLE + V(0, 0, POLE_TOP)
    hold('l', L_FIST, top, top + V(0, -0.1, 0))


def banner():
    tube('pole', POLE, POLE + V(0, 0, POLE_TOP), [(0, 0.021), (1, 0.018)], M['wood'])
    # A point on the top.
    top = POLE + V(0, 0, POLE_TOP)
    ring = segment(top, top + V(0, 0, 1), [(0, 0.034)], 4, 0)[0]
    verts = ring + [top + V(0, 0, 0.11), top - V(0, 0, 0.03)]
    faces = [(i, (i + 1) % 4, 4) for i in range(4)] + [(i, (i + 1) % 4, 5) for i in range(4)]
    part('finial', verts, faces, M['trim'], inside=top + V(0, 0, 0.02))
    bar_end = POLE + V(FLAG_TAIL + 0.012, 0.0, BAR + 0.012)
    tube('bar', POLE + V(0, 0, BAR + 0.012), bar_end, [(0, 0.015), (1, 0.013)], M['wood'], n=4, phase=45)

    # The banner, flat from the pole to the swallowtail, whose two tails curl back a little.
    def at(u, z, curl=0.0):
        return V(POLE.x + u, POLE.y + curl, z)

    grid = [[at(u, z) for u in FLAG_U] for z in FLAG_ROWS]
    verts, faces, _ = loft(grid, closed=False)
    top_tail, low_tail = len(verts), len(verts) + 1
    verts += [at(FLAG_TAIL, FLAG_ROWS[0], FLAG_CURL), at(FLAG_TAIL, FLAG_ROWS[2], FLAG_CURL)]
    n = len(FLAG_U)
    faces += [(n - 1, top_tail, 2 * n - 1), (2 * n - 1, low_tail, 3 * n - 1)]
    part('banner', verts, faces, M['team'], outward=V(0, -1, 0))

    # The device on both faces of it.
    cu, cz = DEVICE_AT
    for name, lift, normal in (('device-front', -0.004, V(0, -1, 0)), ('device-back', 0.004, V(0, 1, 0))):
        w, h = DEVICE_SIZE
        verts = [at(cu - w * u, cz - h / 2 + h * v, lift) for u, v in DEVICE]
        part(name, verts, DEVICE_FACES, M['silver'], outward=normal)


# His clips (../clips.py): Gimli's stance and heavy run, a chop of the axe, and for his cast a rally to
# the standard, fitted to the standard he holds; his beard hanging from his chin through them all.
CLIPS = hanging(fit({
    'idle': ('ready', {}),
    'move': ('run', {'heavy': 1.0}),
    'attack': ('chop', {}),
    'cast': ('plant', {'rise': 0.26}),
    'stun': ('dazed', {}),
    'death': ('knees', {}),
    'victory': ('raise', {}),
}, pole='l', free=('cast',)))


def build(girdle=None):
    """Makes him in a fresh scene, every part bound to its bone and his joints marked, and returns
    the rig to finish() him with. His 2★ model (balin-2.py) passes its jewelled belt as `girdle`, a
    function that makes it on his hips before he leans, which takes the place of the plain belt and
    its studs."""
    reset()
    make_materials()
    legs()
    lower = set(bpy.context.scene.objects)
    coat(belt=girdle is None)
    if girdle is not None:
        girdle()
    head()
    skull()
    crown()
    mantle()
    collar()
    cape()
    beard()
    axe()
    lean([o for o in bpy.context.scene.objects if o not in lower], PIVOT, LEAN)
    standard()
    return Rig(bones={'beard': ('head', 'beard_root', 'beard_tip'), 'cape': ('spine', 'cape_top', 'cape_hem')},
               clips=CLIPS)


def main():
    # A 3★ look with the 3★ triangle budget; its cloak's bone and the bigger standard take the .glb a
    # little over a 1★ model's 200 KB, so it is held to a gear model's limit (rig.Rig.geared()).
    finish('balin', budget=BOOK_BUDGET, rig=build().geared())


if __name__ == '__main__':
    main()
