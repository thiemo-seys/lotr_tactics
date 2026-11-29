"""Film-look study, Aragorn c: Paths of the Dead (designs.json).

Design a, Strider (aragorn-a.py), copied and changed: the same long leather coat over the jerkin,
beard and high boots, now with leather bracers over his sleeves and the ranger's hood pulled up
over his head, its brim shading his brow, his dark hair showing under it; and in his left hand, beside
and behind him, the banner of the King unfurled: broad and black, with the White Tree, the seven stars
about it and the high crown above, as Arwen made it.

The cloak, hood and mantle stay in the team colour (the design isn't tagged `livery`), so they draw in
Aragorn's livery; the design's weathered grey-green would need the team colour moved to a smaller part.

The rig is Aragorn's: the same bones and clips. His left hand holds the standard's pole lower and
further back, beside his left foot, so the banner stands behind his shoulder.

    blender --background --factory-startup --python-exit-code 1 --python aragorn-c.py [-- <out.glb>]

Coordinates are Blender's: z up, the model faces -Y, so his right hand is at -X.
"""

import math
import os
import sys

from mathutils import Matrix, Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from kit import (  # noqa: E402
    BOOTS,
    CLOTH,
    EYES,
    STEEL,
    V,
    WOOD,
    bone,
    box,
    ellipse,
    finish,
    loft,
    material,
    on_surface,
    part,
    reset,
    segment,
    team_material,
    trim_material,
    tube,
)
from clips import fit  # noqa: E402
from rig import Rig, hold, joint  # noqa: E402

# Strider's colours (sRGB), from the design's palette; the rest come from the kit.
SKIN = 0xC48C6C  # weathered, outdoors
HAIR = 0x332D28  # dark, near black (the palette's 2b2a26, a shade lighter to read on the board)
COAT = 0x3A2E24  # the long leather coat
JERKIN = 0x5B5A40  # the jerkin under it, a dull olive
LEATHER = 0x6B4A2E  # belt, boot cuffs, bracers
SABLE = 0x1D1F24  # the black of the King's banner
MITHRIL = 0xE3E5E7  # the White Tree, the stars and the crown on it

M = {}  # materials by name, made once the scene is reset


def make_materials():
    M.update(
        team=team_material(),
        coat=material('coat', COAT, roughness=0.8),
        jerkin=material('jerkin', JERKIN, roughness=0.9),
        sable=material('sable', SABLE, roughness=0.9),
        mithril=material('mithril', MITHRIL, roughness=0.45, metallic=0.1),
        steel=material('steel', STEEL, roughness=0.5, metallic=0.1),
        skin=material('skin', SKIN, roughness=0.85),
        hair=material('hair', HAIR, roughness=0.9),
        leather=material('leather', LEATHER, roughness=0.85),
        boots=material('boots', BOOTS, roughness=0.9),
        cloth=material('cloth', CLOTH, roughness=0.9),
        wood=material('wood', WOOD, roughness=0.85),
        eyes=material('eyes', EYES, roughness=0.6),
        # Fittings: the renderer recolours this iron, silver or gold by star level.
        trim=trim_material(),
    )


def flat(name, points, faces, mat, normal, lift=0.0):
    """A flat detail laid on a surface, lifted off it by `lift` along `normal` and wound to face it."""
    normal = Vector(normal).normalized()
    verts = [Vector(p) + lift * normal for p in points]
    return part(name, verts, faces, mat, outward=normal)


# The White Tree as a flat emblem: (u, v) with u across, -0.5 to 0.5, and v up, 0 to 1. A trunk on
# spreading roots, under a broad crown of five round boughs fanned from its middle. The top of the
# trunk is part of the crown's outline, so nothing overlaps.
TREE_TRUNK = [(-0.2, 0.0), (0.2, 0.0), (0.05, 0.12), (0.045, 0.44), (-0.045, 0.44), (-0.05, 0.12)]
TREE_HUB = (0.0, 0.66)


def _boughs(centres=(-4, 45, 90, 135, 184), half=10, notch=0.78):
    points = []
    for k, c in enumerate(centres):
        points += [(c - half, 1.0), (c + half, 1.0)]
        if k < len(centres) - 1:
            points.append(((c + centres[k + 1]) / 2, notch))
    return [(0.5 * r * math.cos(math.radians(a)), 0.66 + 0.34 * r * math.sin(math.radians(a))) for a, r in points]


TREE_CROWN = _boughs()
TREE_POINTS = TREE_TRUNK + [TREE_HUB] + TREE_CROWN
_OUTLINE = list(range(7, 7 + len(TREE_CROWN))) + [4, 3]  # over the top, then under it to the trunk
TREE_FACES = [(0, 1, 2, 5), (5, 2, 3, 4)] + [(6, a, b) for a, b in zip(_OUTLINE, _OUTLINE[1:] + _OUTLINE[:1])]


def tree_points(place):
    """The tree's points, each (u, v) placed in the model by `place`."""
    return [place(u, v) for u, v in TREE_POINTS]


# Legs --------------------------------------------------------------------------------------------

# Feet apart, the left foot forward beside the standard, toes turned out a little.
R_HIP, R_ANKLE, R_YAW = V(-0.092, 0.02, 0.66), V(-0.155, 0.075, 0.11), -12
L_HIP, L_ANKLE, L_YAW = V(0.092, -0.005, 0.66), V(0.15, -0.08, 0.11), 10

# A ranger's high boot. The foot from the sole up, in its own frame (toes towards -y): the height of
# each ring and the right half of it, side, heel and toe, mirrored counter-clockwise by leg().
FOOT = [
    (0.0, [(0.074, -0.016), (0.062, 0.082), (0.056, -0.172)]),  # the sole
    (0.07, [(0.074, -0.008), (0.064, 0.084), (0.056, -0.132)]),  # the instep slopes back from the toe
    (0.17, [(0.068, 0.004), (0.06, 0.068), (0.054, -0.054)]),  # round the ankle
]
# Then up the shin to the knee, round the leg: the height and the radius of each ring.
SHAFT = [(0.27, 0.07), (0.39, 0.078)]
CUFF = (0.352, 0.422, 1.22)  # the turned-down cuff: from and to (z), and how much wider than the boot
# The knee, under the cuff, a little forward of the line from the hip to the ankle so the leg bends
# forward; the boot bends at the ring round the ankle.
KNEE_Z, KNEE_AHEAD = 0.385, 0.012


def leg(side, hip, ankle, yaw):
    s = side[0]
    turn = Matrix.Rotation(math.radians(yaw), 3, 'Z')
    at = V(ankle.x, ankle.y, 0)
    up = hip - ankle

    def axis(z):
        return ankle + up * ((z - ankle.z) / up.z) if z > ankle.z else V(at.x, at.y, z)

    rings = []
    for z, (side_, heel, toe) in FOOT:
        outline = [side_, heel, (-heel[0], heel[1]), (-side_[0], side_[1]), (-toe[0], toe[1]), toe]
        rings.append([at + turn @ V(x, y, z) for x, y in outline])
    for z, r in SHAFT:
        c = axis(z)
        rings.append([c + turn @ V(r * math.cos(a), r * math.sin(a), 0)
                      for a in (math.radians(60 * i) for i in range(6))])
    with bone(f'foot_{s}'):
        verts, faces, _ = loft(rings[:3])
        part(f'boot-{side}', verts, faces, M['boots'], inside=lambda c: axis(c.z))
    with bone(f'shin_{s}'):
        verts, faces, _ = loft(rings[2:])
        part(f'shaft-{side}', verts, faces, M['boots'], inside=lambda c: axis(c.z))
        # A turned-down cuff of paler leather, which makes it read as a high boot.
        low, high, k = CUFF
        r = SHAFT[-1][1] * k
        cuff = [[axis(z) + turn @ V(r * math.cos(a), r * math.sin(a), 0)
                 for a in (math.radians(60 * i) for i in range(6))] for z in (low, high)]
        verts, faces, _ = loft(cuff)
        part(f'cuff-{side}', verts, faces, M['leather'], inside=lambda c: axis(c.z))
    # The thigh, in dark breeches, from the hip into the boot.
    with bone(f'thigh_{s}'):
        tube(f'thigh-{side}', hip, axis(0.37), [(0, 0.094), (1, 0.072)], M['cloth'])
    joint(f'hip_{s}', hip)
    joint(f'knee_{s}', axis(KNEE_Z) + KNEE_AHEAD * (turn @ V(0, -1, 0)))
    joint(f'ankle_{s}', ankle)
    joint(f'toe_{s}', at + turn @ V(0, -0.15, 0.03))


def legs():
    leg('right', R_HIP, R_ANKLE, R_YAW)
    leg('left', L_HIP, L_ANKLE, L_YAW)


# Body --------------------------------------------------------------------------------------------

# The long coat as a barrel of octagons: z, half-width, half-depth and centre y. It falls past his
# knees, flaring, and is open down the front below the belt (the front face of the two lowest bands
# is left out), so his breeches and boots show between its skirts. The belt is the band between the
# fourth and fifth rings. As in the 1★ model it is in two pieces, which bend at the belt.
TORSO = [
    (0.34, 0.262, 0.226, 0.016),  # the coat's hem, below the knee
    (0.53, 0.236, 0.196, 0.004),  # over the thighs
    (0.645, 0.192, 0.148, 0.0),  # hips
    (0.70, 0.178, 0.133, -0.004),  # belt, lower edge
    (0.76, 0.182, 0.135, -0.004),  # belt, upper edge
]
TORSO_BANDS = [0, 0, 0, 1]  # the coat, then the belt
FRONT = 5  # the face of each octagon that faces straight ahead
CHEST = [
    (0.73, 0.17, 0.125, -0.004),  # inside the belt
    (0.89, 0.228, 0.158, -0.01),  # chest
    (0.985, 0.222, 0.138, 0.0),  # shoulders
    (1.0, 0.07, 0.066, 0.01),  # neck, under the collar
]
PELVIS, WAIST = V(0, 0.0, 0.64), V(0, -0.004, 0.73)


def torso():
    rings = [ellipse(0, cy, z, rx, ry, 8, 22.5) for z, rx, ry, cy in TORSO]
    verts, faces, bands = loft(rings)
    # The coat's skirts part at the front below the hips; the jerkin shows between them above.
    kept = [(f, b, k % 8) for k, (f, b) in enumerate(zip(faces, bands)) if not (b < 2 and k % 8 == FRONT)]
    faces = [f for f, _, _ in kept]
    face_mats = [2 if (b == 2 and i == FRONT) else TORSO_BANDS[b] for _, b, i in kept]
    with bone('hips'):
        part('skirt', verts, faces, [M['coat'], M['leather'], M['jerkin']], face_mats, inside=lambda c: V(0, 0, c.z))
        # The belt buckle, its face smaller than its back so the edges read as a bevel.
        axes = [V(0, -1, 0), V(1, 0, 0), V(0, 0, 1)]
        box('buckle', V(0, -0.138, 0.73), axes, (0.014, 0.032, 0.03), M['trim'], 0.75)

    rings = [ellipse(0, cy, z, rx, ry, 8, 22.5) for z, rx, ry, cy in CHEST]
    verts, faces, bands = loft(rings)
    # The coat hangs open over the jerkin: the jerkin shows down the front of his chest.
    face_mats = [1 if (k % 8 == FRONT and b < 2) else 0 for k, b in enumerate(bands)]
    with bone('spine'):
        part('chest', verts, faces, [M['coat'], M['jerkin']], face_mats, inside=lambda c: V(0, 0, c.z))
    joint('pelvis', PELVIS)
    joint('waist', WAIST)


# Head --------------------------------------------------------------------------------------------

# The head as rings of eight from the neck up. Each ring is z, then the left half, mirrored to the
# right: the side, the back corner, the back's y, the front corner and the front's y. The jaw is
# fuller and the chin juts a little: his short beard.
HEAD = [
    (1.03, (0.078, 0.012), (0.056, 0.064), 0.078, (0.058, -0.056), -0.07),  # the neck, in the collar
    (1.085, (0.104, 0.004), (0.072, 0.076), 0.092, (0.08, -0.1), -0.134),  # under the jaw; the beard
    (1.16, (0.122, -0.002), (0.092, 0.088), 0.106, (0.09, -0.106), -0.136),  # the mouth
    (1.245, (0.128, 0.002), (0.102, 0.096), 0.118, (0.096, -0.104), -0.126),  # cheekbones and eyes
    (1.315, (0.13, 0.008), (0.104, 0.102), 0.124, (0.094, -0.108), -0.127),  # the brow
    (1.35, (0.128, 0.011), (0.102, 0.102), 0.124, (0.088, -0.102), -0.118),  # the hairline
    (1.395, (0.102, 0.016), (0.082, 0.088), 0.106, (0.07, -0.08), -0.09),  # the top of the head
]
CROWN = V(0, 0.016, 1.425)
# Which faces of each band are skin, by their place round the ring: 4 to 7 are his right side, the
# right and left of his face and his left side; the rest are hair. His beard covers his jaw and chin
# and runs up his cheeks to the sideburns.
SKIN_FACES = [set(), set(), {5, 6}, {5, 6}, {5, 6}, set()]


def head_ring(z, side, back_corner, back_y, front_corner, front_y):
    (sx, sy), (bx, by), (fx, fy) = side, back_corner, front_corner
    return [V(sx, sy, z), V(bx, by, z), V(0, back_y, z), V(-bx, by, z), V(-sx, sy, z), V(-fx, fy, z),
            V(0, front_y, z), V(fx, fy, z)]


NECK = V(0, 0.01, 1.04)  # where the head turns on the neck, inside the collar


def head():
    with bone('head'):
        features()
        hood()
    joint('neck', NECK)
    joint('crown', CROWN)


def features():
    rings = [head_ring(*r) for r in HEAD]
    verts, faces, bands = loft(rings)
    face_mats = [0 if i % 8 in SKIN_FACES[b] else 1 for i, b in zip(range(len(faces)), bands)]
    apex, last = len(verts), (len(rings) - 1) * 8
    verts.append(CROWN)
    faces += [(last + i, last + (i + 1) % 8, apex) for i in range(8)]
    face_mats += [1] * 8
    part('head', verts, faces, [M['skin'], M['hair']], face_mats, inside=V(0, 0.0, 1.22))

    # The planes of his face, the two either side of the middle, for laying details on.
    face = []
    for r in range(1, 4):
        lo, hi = rings[r], rings[r + 1]
        for a, b in ((5, 6), (6, 7)):
            face += [(lo[a], lo[b], hi[b]), (lo[a], hi[b], hi[a])]

    # Deep-set eyes in the shade of the brows, laid just proud of the face.
    for s in (-1, 1):
        corners = [(s * 0.024, 1.27), (s * 0.08, 1.274), (s * 0.052, 1.252)]
        verts = [V(x, on_surface(face, x, z) - 0.004, z) for x, z in corners]
        part(f'eye-{s}', verts, [(0, 1, 2)], M['eyes'], outward=V(0, -1, 0))

    # A moustache over his upper lip, its ends drooping into the beard.
    corners = [(-0.06, 1.135), (-0.028, 1.176), (0, 1.17), (0.028, 1.176), (0.06, 1.135), (0, 1.152)]
    verts = [V(x, on_surface(face, x, z) - 0.006, z) for x, z in corners]
    part('moustache', verts, [(0, 1, 2, 5), (5, 2, 3, 4)], M['hair'], outward=V(0, -1, 0))

    # A straight nose from under the brow to its tip.
    top, tip = V(0, -0.12, 1.292), V(0, -0.162, 1.2)
    left, right, under = V(-0.027, -0.114, 1.198), V(0.027, -0.114, 1.198), V(0, -0.124, 1.186)
    verts = [top, tip, left, right, under]
    part('nose', verts, [(0, 2, 1), (0, 1, 3), (2, 4, 1), (4, 3, 1)], M['skin'], inside=V(0, -0.08, 1.24))

    # Heavy brows: a bar jutting over the eyes, lower in the middle for a frown.
    sections = [
        [V(x, y, 1.322 + dz), V(x, y - 0.024, 1.305 + dz), V(x, y + 0.004, 1.288 + dz)]
        for x, y, dz in ((-0.096, -0.09, 0.006), (0, -0.122, -0.008), (0.096, -0.09, 0.006))
    ]
    verts, faces, _ = loft(sections)
    faces += [(0, 1, 2), (6, 7, 8)]
    part('brows', verts, faces, M['hair'], inside=V(0, -0.07, 1.3))


def compact(verts, faces):
    """Drops the vertices no face uses."""
    used = sorted({i for f in faces for i in f})
    index = {old: new for new, old in enumerate(used)}
    return [verts[i] for i in used], [tuple(index[i] for i in f) for f in faces]


# The hood, pulled up over his head: rings of eight round it from where it falls on the mantle to the
# brim over his brow, as the head's rings are (z of each point, mirrored), and a point at the back of
# the crown. It is open in front below the brim, where his face looks out.
HOOD = [  # z at the side, the back and the front; half-width at the side; the back corner; the back's
    # y; the front corner
    ((1.04, 1.06, 1.0), (0.172, 0.0), (0.136, 0.13), 0.172, (0.128, -0.1), -0.12),
    ((1.2, 1.2, 1.2), (0.178, 0.005), (0.14, 0.14), 0.18, (0.13, -0.122), -0.15),
    ((1.37, 1.37, 1.37), (0.166, 0.012), (0.132, 0.14), 0.178, (0.118, -0.146), -0.166),
    ((1.445, 1.45, 1.44), (0.118, 0.03), (0.098, 0.13), 0.162, (0.08, -0.108), -0.122),
]
HOOD_TIP = V(0, 0.1, 1.5)
OPEN = {5, 6}  # the faces left out below the brim: his face


def hood():
    rings = []
    for (zs, zb, zf), (sx, sy), (bx, by), back, (fx, fy), front in HOOD:
        mid = (zs + zf) / 2
        rings.append([V(sx, sy, zs), V(bx, by, (zs + zb) / 2), V(0, back, zb), V(-bx, by, (zs + zb) / 2),
                      V(-sx, sy, zs), V(-fx, fy, mid), V(0, front, zf), V(fx, fy, mid)])
    verts, faces, bands = loft(rings)
    faces = [f for k, (f, b) in enumerate(zip(faces, bands)) if not (b < len(HOOD) - 2 and k % 8 in OPEN)]
    apex, last = len(verts), (len(rings) - 1) * 8
    verts.append(HOOD_TIP)
    faces += [(last + i, last + (i + 1) % 8, apex) for i in range(8)]
    verts, faces = compact(verts, faces)
    part('hood-up', verts, faces, M['team'], inside=lambda c: V(0, 0.02, min(c.z, 1.3)))


# Team colour: the ranger's cloak, its hood down ----------------------------------------------------


def mantle():
    with bone('spine'):
        shoulders()


def shoulders():
    # Eight points round the neck and the shoulders, starting at his left shoulder (+X); the front
    # dips to the clasp at his throat and the back rises where the hood gathers.
    neck_z = [1.065, 1.08, 1.095, 1.08, 1.065, 1.045, 1.03, 1.045]
    neck = ellipse(0, 0.012, 0, 0.098, 0.092, 8, 0, neck_z)
    dome = ellipse(0, 0.01, 0, 0.23, 0.17, 8, 0, [z - 0.045 for z in neck_z])
    shoulder_z = [0.955, 0.965, 0.975, 0.965, 0.955, 0.95, 0.945, 0.95]
    shoulder = ellipse(0, 0.008, 0, 0.302, 0.206, 8, 0, shoulder_z)
    hem = ellipse(0, 0.008, 0, 0.294, 0.2, 8, 0, [z - 0.075 for z in shoulder_z])
    verts, faces, _ = loft([hem, shoulder, dome, neck])
    part('mantle', verts, faces, M['team'], inside=V(0, 0.01, 0.9))


def cloak():
    with bone('cape'):
        folds()
    # The cloak hangs from his upper back, so it can swing behind him.
    joint('cape_top', V(0, 0.19, 0.94))
    joint('cape_hem', V(0, 0.32, 0.3))


def folds():
    # A ranger's long cloak, weathered, its hem worn ragged, down his back to his calves, in four folds, the hem lowest in the
    # middle. Each level: z at the middle and at the edges, half-width, half-depth, centre y, how far
    # short of the sides it stops (degrees) and how deep the folds are.
    levels = [
        (0.94, 0.94, 0.27, 0.178, 0.02, 24, 0.0),
        (0.64, 0.66, 0.3, 0.236, 0.015, 14, 0.03),
        (0.28, 0.33, 0.34, 0.29, 0.025, 6, 0.05),
    ]
    rings = []
    for middle, edge, rx, ry, cy, spread, fold in levels:
        ring = []
        for i in range(9):
            a = math.radians(spread + (180 - 2 * spread) * i / 8)
            k = 1 + (fold / ry if i % 2 else 0)
            z = edge + (middle - edge) * math.sin(a) ** 2
            if middle < 0.5 and i % 2:  # the hem worn ragged
                z += 0.04
            ring.append(V(k * rx * math.cos(a), cy + k * ry * math.sin(a), z))
        rings.append(ring)
    verts, faces, _ = loft(rings, closed=False)
    part('cloak', verts, faces, M['team'], inside=lambda c: V(0, 0, c.z))


# Arms --------------------------------------------------------------------------------------------

# The right arm raised out to the side, the fist above his shoulder with the sword held high; the left
# forearm forward to the standard's pole.
R_SHOULDER, R_ELBOW = V(-0.215, 0.015, 0.955), V(-0.38, 0.0, 1.1)
R_WRIST, R_FIST = V(-0.485, -0.04, 1.26), V(-0.503, -0.046, 1.3)
L_SHOULDER = V(0.215, 0.015, 0.955)
POLE = V(0.42, 0.1, 0.0)  # beside and behind his left foot, so the banner stands behind his shoulder
L_FIST = V(POLE.x, POLE.y, 0.82)


def elbow(shoulder, fist, pole, upper=0.21, fore=0.23):
    """Where the elbow goes for an arm from `shoulder` to `fist`, bent towards `pole`."""
    d = fist - shoulder
    reach = min(d.length, upper + fore - 1e-3)
    along = (upper**2 - fore**2 + reach**2) / (2 * reach)
    out = math.sqrt(max(upper**2 - along**2, 0.0))
    d.normalize()
    bend = (pole - pole.dot(d) * d).normalized()
    return shoulder + along * d + out * bend


L_ELBOW = elbow(L_SHOULDER, L_FIST, V(0.5, 1, -0.3))  # the elbow back and out
L_WRIST = L_FIST + (L_ELBOW - L_FIST).normalized() * 0.045


def arm(side, shoulder, elbow, wrist, fist, grip):
    """The coat's sleeve, a leather bracer over it and a fist closed round a grip running along
    `grip`."""
    s = side[0]
    with bone(f'upper_arm_{s}'):
        tube(f'sleeve-{side}', shoulder, elbow, [(0, 0.078), (1.1, 0.065)], M['coat'])
    with bone(f'forearm_{s}'):
        forearm = [(-0.15, 0.06), (0.3, 0.066), (0.32, 0.074), (1.02, 0.068)]
        tube(f'forearm-{side}', elbow, wrist, forearm, [M['coat'], M['leather']], [0, 0, 1])
    along = Vector(grip).normalized()
    ahead = wrist - elbow
    ahead = (ahead - ahead.dot(along) * along).normalized()
    with bone(f'hand_{s}'):
        box(f'fist-{side}', fist, [ahead, along, ahead.cross(along)], (0.05, 0.057, 0.055), M['skin'], 0.88)
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', elbow)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', fist)


# His sword, raised in his right hand ---------------------------------------------------------------

SWORD = V(-0.05, -0.08, 1.0).normalized()  # upright, a little forward and out


def anduril():
    with bone('hand_r'):
        point, edge = blade()
    arm('right', R_SHOULDER, R_ELBOW, R_WRIST, R_FIST, SWORD)
    # Held by the grip in his fist, its point up the blade and an edge out to his right.
    hold('r', R_FIST, point, point + 0.1 * edge)


def blade():
    """Builds the sword and returns its point and the way one edge faces."""
    along = SWORD
    across = along.cross(V(0, 1, 0)).normalized()  # the edges, out to the sides
    thick = across.cross(along)  # the flats face forward and back
    guard = R_FIST + 0.075 * along

    # The blade: a flattened diamond in section, narrowing a little to a long point.
    def section(c, w, t):
        return [c + w * across, c + t * thick, c - w * across, c - t * thick]

    rings = [section(guard, 0.043, 0.013), section(guard + 0.52 * along, 0.036, 0.011)]
    verts, faces, _ = loft(rings)
    verts.append(guard + 0.64 * along)
    faces += [(4 + i, 4 + (i + 1) % 4, 8) for i in range(4)]
    part('blade', verts, faces, M['steel'], inside=guard + 0.3 * along)

    # The cross-guard on top of his fist.
    box('guard', guard, [along, across, thick], (0.017, 0.112, 0.022), M['trim'], 0.8)
    return guard + 0.64 * along, across


# The standard of the White Tree, in his left hand --------------------------------------------------

POLE_TOP = 2.1
BAR = 2.02  # the cross-bar the banner hangs from
FLAG = [-0.26, -0.13, 0.0, 0.13, 0.26]  # the banner's columns, across from the pole
FLAG_ROWS = [2.02, 1.66]  # and its rows, down from the bar
FLAG_HEM = [1.27, 1.3, 1.3, 1.3, 1.27]  # unfurled to its full length
FLAG_FOLD = [0.03, 0.0, 0.0, 0.0, 0.03]  # its sides curl back a little
FLAG_Y = POLE.y - 0.03  # in front of the pole


# The seven stars, about the top of the Tree, and the high crown above them: (u, v) on the banner as
# the Tree's, u across from its middle and v up from the Tree's foot, in the Tree's height.
STARS = [(-0.62, 0.72), (-0.56, 1.0), (-0.34, 1.2), (0.0, 1.28), (0.34, 1.2), (0.56, 1.0), (0.62, 0.72)]
STAR = 0.085  # a star's half-height, in the Tree's height
CROWN_POINTS = [(-0.2, 0.0), (0.2, 0.0), (0.24, 0.24), (0.1, 0.12), (0.0, 0.3), (-0.1, 0.12), (-0.24, 0.24)]
CROWN_FACES = [(0, 1, 3, 5), (1, 2, 3), (5, 3, 4), (0, 5, 6)]
CROWN_AT = 1.42  # where the crown's foot is, in the Tree's height


def standard():
    with bone('hand_l'):
        banner()
    arm('left', L_SHOULDER, L_ELBOW, L_WRIST, L_FIST, V(0, 0, 1))
    # Held by the grip in his fist, up the pole to its top, the banner's face to the front.
    top = POLE + V(0, 0, POLE_TOP)
    hold('l', L_FIST, top, top + V(0, -0.1, 0))


def banner():
    tube('pole', POLE, POLE + V(0, 0, POLE_TOP), [(0, 0.022), (1, 0.019)], M['wood'])
    # A silver spear-point on the top.
    top = POLE + V(0, 0, POLE_TOP)
    ring = segment(top, top + V(0, 0, 1), [(0, 0.032)], 4, 0)[0]
    verts = ring + [top + V(0, 0, 0.1), top - V(0, 0, 0.03)]
    faces = [(i, (i + 1) % 4, 4) for i in range(4)] + [(i, (i + 1) % 4, 5) for i in range(4)]
    part('finial', verts, faces, M['trim'], inside=top + V(0, 0, 0.02))
    tube('bar', POLE + V(-0.27, -0.012, BAR), POLE + V(0.27, -0.012, BAR), [(0, 0.014), (1, 0.014)],
         M['wood'], n=4, phase=45)

    # The banner, hanging from the bar in front of the pole.
    rows = [[V(POLE.x + u, FLAG_Y + f, z) for u, f in zip(FLAG, FLAG_FOLD)] for z in FLAG_ROWS]
    rows.append([V(POLE.x + u, FLAG_Y + f, z) for u, f, z in zip(FLAG, FLAG_FOLD, FLAG_HEM)])
    verts, faces, _ = loft(rows, closed=False)
    part('banner', verts, faces, M['sable'], outward=V(0, -1, 0))

    # The White Tree, the seven stars and the crown on both faces of it, on its flat middle.
    foot, tall, wide = 1.36, 0.3, 0.24
    for side, lift, normal in (('front', -0.004, V(0, -1, 0)), ('back', 0.004, V(0, 1, 0))):
        def place(u, v, y=FLAG_Y + lift):
            return V(POLE.x + wide * u, y, foot + tall * v)

        flat(f'tree-{side}', tree_points(place), TREE_FACES, M['mithril'], normal)
        verts, faces = [], []
        for u, v in STARS:
            k = len(verts)
            verts += [place(u, v + STAR), place(u + 0.75 * STAR * tall / wide, v), place(u, v - STAR),
                      place(u - 0.75 * STAR * tall / wide, v)]
            faces += [(k, k + 1, k + 2, k + 3)]
        flat(f'stars-{side}', verts, faces, M['mithril'], normal)
        crown = [place(u, CROWN_AT + v) for u, v in CROWN_POINTS]
        flat(f'crown-{side}', crown, CROWN_FACES, M['mithril'], normal)


# His clips, as Aragorn's 1★ model's (../units/aragorn.py).
CLIPS = fit({
    'idle': ('ready', {}),
    'move': ('run', {'heavy': 0.3, 'lean': 10.0}),
    'attack': ('chop', {'steep': 22.0, 'out': 40.0}),
    'cast': ('rally', {'steep': 22.0, 'out': 40.0}),
    'stun': ('dazed', {'low': 1.0}),
    'death': ('knees', {}),
    'victory': ('raise', {}),
}, pole='l', between=True)


def build():
    """Makes him in a fresh scene, every part bound to its bone and his joints marked, and returns
    the rig to finish() him with."""
    reset()
    make_materials()
    legs()
    torso()
    head()
    mantle()
    cloak()
    anduril()
    standard()
    return Rig(bones={'cape': ('spine', 'cape_top', 'cape_hem')}, clips=CLIPS)


def main():
    finish('aragorn', rig=build())


if __name__ == '__main__':
    main()
