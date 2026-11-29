"""Aragorn, Gondor, Captain: Strider, the Ranger of the North, with his sword raised and the standard of the White Tree.

Built in the Faceted style of the reference, Gimli (gimli.py, docs/viewer-spec.md section 4): every
form is a low-segment shape or a hand-placed set of vertices, shaded flat. A Man of heroic
proportions, 1.42 to the top of his head, dressed as the films' costume design has the Ranger:
shaggy dark hair to his shoulders and a short dark beard and moustache; a long coat of dark leather,
belted, open down the front over an olive jerkin; and high boots with turned-down cuffs. His
ranger's cloak is the team colour: over his shoulders, its hood down on his back, and down his back
to his calves.

His 3★ model, the book moment (docs/viewer-spec.md section 4, "Star levels"): King Elessar, the
same Aragorn as aragorn.py, the Ranger crowned. The crown of Gondor sits on his hair as the books
tell it, a tall white helm with wings of pearl and silver like a sea-bird's, a circlet with seven
gems, the Elendilmir, a white star, on his brow, and a jewel at its peak; his hair falls from under
its circlet. Andúril is raised in his right hand, and Arwen's standard replaces the plain one: on
black, the White Tree with seven stars about it and a high crown above, on both faces, flying out
from the pole. The gems are off-white, never blue. Fittings use `trim`: the belt buckle, Andúril's
cross-guard and the standard's spear-point.

    blender --background --factory-startup --python-exit-code 1 --python aragorn-3.py [-- <out.glb>]

Coordinates are Blender's: z up, the model faces -Y, so his right hand is at -X.
"""

import math
import os
import sys

from mathutils import Matrix, Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from kit import (  # noqa: E402
    BOOK_BUDGET,
    BOOTS,
    CLOTH,
    EYES,
    STEEL,
    V,
    WOOD,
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

# Aragorn's own colours (sRGB), as aragorn.py's; the rest come from the kit.
SKIN = 0xC48C6C  # weathered, outdoors
HAIR = 0x332D28  # dark, near black, a shade short of it to read on the board
COAT = 0x3A2E24  # the long leather coat
JERKIN = 0x5B5A40  # the jerkin under it, a dull olive
LEATHER = 0x6B4A2E  # belt, boot cuffs
SABLE = 0x2B2B30  # the black of his standard
MITHRIL = 0xE3E5E7  # the crown's circlet, and the White Tree
PEARL = 0xEFEBE1  # the white helm of the crown, and its wings
SILVER = 0xC4C6C8  # the wings' primaries
GEM = 0xF6F4EE  # the Elendilmir, and the crown's gems: white, adamant

M = {}  # materials by name, made once the scene is reset


def make_materials():
    M.update(
        team=team_material(),
        coat=material('coat', COAT, roughness=0.8),
        jerkin=material('jerkin', JERKIN, roughness=0.9),
        sable=material('sable', SABLE, roughness=0.9),
        mithril=material('mithril', MITHRIL, roughness=0.45, metallic=0.1),
        pearl=material('pearl', PEARL, roughness=0.35, metallic=0.05),
        silver=material('silver', SILVER, roughness=0.4, metallic=0.15),
        gem=material('gem', GEM, roughness=0.15, emission=GEM, emission_strength=0.6),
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


def leg(side, hip, ankle, yaw):
    turn = Matrix.Rotation(math.radians(yaw), 3, 'Z')
    at = V(ankle.x, ankle.y, 0)
    up = hip - ankle

    def axis(z):
        return ankle + up * ((z - ankle.z) / up.z) if z > ankle.z else V(at.x, at.y, z)

    rings = []
    for z, (s, heel, toe) in FOOT:
        outline = [s, heel, (-heel[0], heel[1]), (-s[0], s[1]), (-toe[0], toe[1]), toe]
        rings.append([at + turn @ V(x, y, z) for x, y in outline])
    for z, r in SHAFT:
        c = axis(z)
        rings.append([c + turn @ V(r * math.cos(a), r * math.sin(a), 0)
                      for a in (math.radians(60 * i) for i in range(6))])
    verts, faces, _ = loft(rings)
    part(f'boot-{side}', verts, faces, M['boots'], inside=lambda c: axis(c.z))
    # A turned-down cuff of paler leather, which makes it read as a high boot.
    low, high, k = CUFF
    r = SHAFT[-1][1] * k
    cuff = [[axis(z) + turn @ V(r * math.cos(a), r * math.sin(a), 0) for a in (math.radians(60 * i) for i in range(6))]
            for z in (low, high)]
    verts, faces, _ = loft(cuff)
    part(f'cuff-{side}', verts, faces, M['leather'], inside=lambda c: axis(c.z))
    # The thigh, in dark breeches, from the hip into the boot.
    tube(f'thigh-{side}', hip, axis(0.37), [(0, 0.094), (1, 0.072)], M['cloth'])


def legs():
    leg('right', R_HIP, R_ANKLE, R_YAW)
    leg('left', L_HIP, L_ANKLE, L_YAW)


# Body --------------------------------------------------------------------------------------------

# The long coat as a barrel of octagons: z, half-width, half-depth and centre y. It falls past his
# knees, flaring, and is open down the front below the belt (the front face of the two lowest bands
# is left out), so his breeches and boots show between its skirts. The belt is the band between the
# fourth and fifth rings. As on the 1★, the skirt and the chest are two pieces, the chest starting
# inside the belt.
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


def torso():
    rings = [ellipse(0, cy, z, rx, ry, 8, 22.5) for z, rx, ry, cy in TORSO]
    verts, faces, bands = loft(rings)
    # The coat's skirts part at the front below the hips; the jerkin shows between them above.
    kept = [(f, b, k % 8) for k, (f, b) in enumerate(zip(faces, bands)) if not (b < 2 and k % 8 == FRONT)]
    faces = [f for f, _, _ in kept]
    face_mats = [2 if (b == 2 and i == FRONT) else TORSO_BANDS[b] for _, b, i in kept]
    part('skirt', verts, faces, [M['coat'], M['leather'], M['jerkin']], face_mats, inside=lambda c: V(0, 0, c.z))
    # The belt buckle, its face smaller than its back so the edges read as a bevel.
    axes = [V(0, -1, 0), V(1, 0, 0), V(0, 0, 1)]
    box('buckle', V(0, -0.138, 0.73), axes, (0.014, 0.032, 0.03), M['trim'], 0.75)

    rings = [ellipse(0, cy, z, rx, ry, 8, 22.5) for z, rx, ry, cy in CHEST]
    verts, faces, bands = loft(rings)
    # The coat hangs open over the jerkin: the jerkin shows down the front of his chest.
    face_mats = [1 if (k % 8 == FRONT and b < 2) else 0 for k, b in enumerate(bands)]
    part('chest', verts, faces, [M['coat'], M['jerkin']], face_mats, inside=lambda c: V(0, 0, c.z))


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
SKIN_FACES = [set(), set(), {5, 6}, {5, 6}, {5, 6}, {5, 6}]


def head_ring(z, side, back_corner, back_y, front_corner, front_y):
    (sx, sy), (bx, by), (fx, fy) = side, back_corner, front_corner
    return [V(sx, sy, z), V(bx, by, z), V(0, back_y, z), V(-bx, by, z), V(-sx, sy, z), V(-fx, fy, z),
            V(0, front_y, z), V(fx, fy, z)]


def head():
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

    crown()


# His hair's top ring is drawn in to this far from the middle of his head, under the crown's circlet,
# so the hair falls from under it rather than through it.
UNDER_CROWN = 0.138


def hair():
    # Shaggy shoulder-length hair, parted in the middle: it falls from under the crown over his
    # temples, past his ears and down to his shoulders in uneven locks, framing his face. Each level
    # runs round him from beside his left cheek, past the back, to beside his right cheek; the last
    # level is its ragged ends, every other point a lock hanging lower and further out.
    angles = [math.radians(a) for a in (-44, -22, 0, 24, 48, 70, 90, 110, 132, 156, 180, 202, 224)]
    top = [(0.118, -0.09, 1.33), (0.146, -0.05, 1.35), (0.152, -0.008, 1.356), (0.15, 0.04, 1.364),
           (0.13, 0.086, 1.372), (0.08, 0.124, 1.382), (0, 0.14, 1.39)]
    top = [(x * k, y * k, z) for x, y, z in top for k in [min(1.0, UNDER_CROWN / math.hypot(x, y))]]
    middle = (0.176, 0.162, 0.006, 1.17)  # half-width, half-depth, centre y and height
    ends = [  # each lock's reach out from the middle of his head, and its height
        (0.2, 1.06), (0.235, 0.985), (0.21, 1.05), (0.25, 0.975), (0.215, 1.04), (0.235, 0.995), (0.21, 1.035),
        (0.235, 0.995), (0.215, 1.04), (0.25, 0.975), (0.21, 1.05), (0.235, 0.985), (0.2, 1.06),
    ]
    rx, ry, cy, z = middle
    rings = [[V(*p) for p in top] + [V(-x, y, zz) for x, y, zz in reversed(top[:-1])]]
    rings.append([V(rx * math.cos(a), cy + ry * math.sin(a), z + (0.02 if abs(math.cos(a)) > 0.7 else 0))
                  for a in angles])
    rings.append([V(r * math.cos(a), 0.03 + 0.92 * r * math.sin(a), zz) for a, (r, zz) in zip(angles, ends)])
    verts, faces, _ = loft(rings, closed=False)
    part('hair', verts, faces, M['hair'], inside=lambda c: V(0, 0.0, c.z))

    # Locks falling from under the circlet over each side of his forehead to his temples, leaving a
    # little of his brow bare between them.
    for s in (-1, 1):
        verts = [V(s * 0.006, -0.094, 1.402), V(s * 0.112, -0.1, 1.352), V(s * 0.126, -0.082, 1.3),
                 V(s * 0.042, -0.128, 1.352)]
        part(f'lock-{s}', verts, [(0, 3, 1), (3, 2, 1)], M['hair'], outward=V(0, -1, 0.4))


# The crown of Gondor ------------------------------------------------------------------------------

# "Tall, like the helms of the Guards of the Citadel, save that it was loftier, and it was all white,
# and the wings at either side were wrought of pearl and silver in the likeness of the wings of a
# sea-bird": a high white helm on a silver circlet with seven gems, the Elendilmir at its front and
# a single jewel on its summit. Each ring of the helm: z, half-width, half-depth and centre y.
HELM = [
    (1.318, 0.154, 0.158, 0.0),  # the circlet's lower edge, over his brow
    (1.378, 0.156, 0.16, 0.0),  # its upper edge
    (1.388, 0.146, 0.15, 0.002),  # the helm steps in above it
    (1.5, 0.142, 0.146, 0.008),  # and rises nearly straight, tall
    (1.6, 0.118, 0.124, 0.014),
    (1.675, 0.068, 0.076, 0.02),
]
HELM_TOP = V(0, 0.022, 1.715)
HELM_BANDS = [0, 1, 1, 1, 1]  # the circlet silver, the helm white


def gem(name, centre, out, size, mat):
    """A cut gem set in a surface: a four-sided point standing `size` proud of it along `out`."""
    out = Vector(out).normalized()
    a = out.cross(V(0, 0, 1)).normalized()
    b = out.cross(a).normalized()
    verts = [centre + size * a, centre + size * b, centre - size * a, centre - size * b, centre + size * out]
    part(name, verts, [(i, (i + 1) % 4, 4) for i in range(4)], mat, inside=centre - 0.02 * out)


def crown():
    rings = [ellipse(0, cy, z, rx, ry, 8, 0) for z, rx, ry, cy in HELM]
    verts, faces, bands = loft(rings)
    face_mats = [HELM_BANDS[b] for b in bands]
    apex, last = len(verts), (len(rings) - 1) * 8
    verts.append(HELM_TOP)
    faces += [(last + i, last + (i + 1) % 8, apex) for i in range(8)]
    face_mats += [1] * 8
    part('helm', verts, faces, [M['mithril'], M['pearl']], face_mats, inside=lambda c: V(0, 0.01, c.z))

    # Seven gems round the circlet, every eighth of the way round but the front, where the
    # Elendilmir is.
    z = 1.348
    for k in range(7):
        a = math.radians(270 + 45 * (k + 1))
        n = V(math.cos(a) / 0.155, math.sin(a) / 0.159, 0).normalized()
        gem(f'gem-{k}', V(0.155 * math.cos(a), 0.159 * math.sin(a), z), n, 0.013, M['gem'])

    # The Elendilmir, the white star of Elendil, on his brow at the circlet's front.
    centre = V(0, -0.162, 1.345)
    up, across, out = V(0, 0, 1), V(1, 0, 0), V(0, -1, 0)
    tips = [centre + 0.042 * up, centre - 0.034 * across, centre - 0.034 * up, centre + 0.034 * across]
    inner = [centre + 0.01 * (up + across), centre + 0.01 * (up - across),
             centre - 0.01 * (up + across), centre - 0.01 * (up - across)]
    verts = [centre + 0.012 * out] + tips + inner
    faces = []
    for t, c, n in [(1, 6, 2), (2, 7, 3), (3, 8, 4), (4, 5, 1)]:
        faces += [(0, t, c), (0, c, n)]
    part('elendilmir', verts, faces, M['gem'], outward=out)

    # The single jewel on the summit, "the light of which went up like a flame": a tall point.
    base = HELM_TOP - V(0, 0, 0.012)
    ring = [base + V(0.018 * math.cos(math.radians(a)), 0.018 * math.sin(math.radians(a)), 0) for a in (45, 135, 225, 315)]
    verts = ring + [base + V(0, 0, 0.075), base - V(0, 0, 0.01)]
    faces = [(i, (i + 1) % 4, 4) for i in range(4)] + [((i + 1) % 4, i, 5) for i in range(4)]
    part('summit', verts, faces, M['gem'], inside=base + V(0, 0, 0.01))

    for side in (-1, 1):
        wing(side)


# A sea-bird's wing, as (out, up) from its root on the helm: a pearl body fanned from the root, and
# three silver primaries along its trailing edge, swept up and back.
WING = [(0, 0), (0, 0.1), (0.09, 0.2), (0.25, 0.28), (0.17, 0.19), (0.25, 0.15), (0.14, 0.11),
        (0.2, 0.06), (0.08, 0.035)]
WING_BODY = [(0, 8, 6), (0, 6, 4), (0, 4, 2), (0, 2, 1)]
WING_FEATHERS = [(2, 4, 3), (4, 6, 5), (6, 8, 7)]
WING_ROOT = V(0.14, 0.035, 1.41)
WING_SWEEP = 34  # degrees back from straight out to the side
WING_LIFT = 0.25  # how far the wing leans out as it rises


def wing(side):
    sweep = math.radians(WING_SWEEP)
    out = V(side * math.cos(sweep), math.sin(sweep), 0)
    root = V(side * WING_ROOT.x, WING_ROOT.y, WING_ROOT.z)
    rise = V(side * WING_LIFT, 0, 1)
    verts = [root + 1.15 * (s * out + t * rise) for s, t in WING]
    normal = out.cross(rise) * side  # facing forward and down
    faces = WING_BODY + WING_FEATHERS
    mats = [0] * len(WING_BODY) + [1] * len(WING_FEATHERS)
    part(f'wing-{side}', verts, faces, [M['pearl'], M['silver']], mats, outward=normal)


# Team colour: the ranger's cloak, its hood down ----------------------------------------------------


def mantle():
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

    # The hood, down, hanging on his upper back below his hair to a point between his shoulders.
    a, g, b = V(-0.15, 0.13, 1.04), V(0, 0.18, 1.045), V(0.15, 0.13, 1.04)
    c, e, d = V(-0.2, 0.24, 0.92), V(0, 0.285, 0.95), V(0.2, 0.24, 0.92)
    f = V(0, 0.27, 0.7)
    verts = [a, g, b, c, e, d, f]
    faces = [(0, 1, 4, 3), (1, 2, 5, 4), (3, 4, 6), (4, 5, 6)]
    part('hood', verts, faces, M['team'], inside=V(0, 0.12, 0.92))


def cloak():
    # A ranger's long cloak, down his back to his calves, in four folds, the hem lowest in the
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
            ring.append(V(k * rx * math.cos(a), cy + k * ry * math.sin(a), z))
        rings.append(ring)
    verts, faces, _ = loft(rings, closed=False)
    part('cloak', verts, faces, M['team'], inside=lambda c: V(0, 0, c.z))


# Arms --------------------------------------------------------------------------------------------

# The right arm raised out to the side, the fist above his shoulder with Andúril held high; the left
# forearm forward to the standard's pole.
R_SHOULDER, R_ELBOW = V(-0.215, 0.015, 0.955), V(-0.38, 0.0, 1.1)
R_WRIST, R_FIST = V(-0.485, -0.04, 1.26), V(-0.503, -0.046, 1.3)
L_SHOULDER, L_ELBOW = V(0.215, 0.015, 0.955), V(0.325, 0.04, 0.76)
POLE = V(0.375, -0.12, 0.0)
L_FIST = V(POLE.x, POLE.y, 0.87)
L_WRIST = L_FIST + (L_ELBOW - L_FIST).normalized() * 0.045


def arm(side, shoulder, elbow, wrist, fist, grip):
    """The coat's sleeve, to the wrist, and a fist closed round a grip running along `grip`."""
    tube(f'sleeve-{side}', shoulder, elbow, [(0, 0.078), (1.1, 0.065)], M['coat'])
    forearm = [(-0.15, 0.06), (0.35, 0.066), (1.0, 0.06)]
    tube(f'forearm-{side}', elbow, wrist, forearm, M['coat'])
    along = Vector(grip).normalized()
    ahead = wrist - elbow
    ahead = (ahead - ahead.dot(along) * along).normalized()
    box(f'fist-{side}', fist, [ahead, along, ahead.cross(along)], (0.05, 0.057, 0.055), M['skin'], 0.88)


# Andúril, raised in his right hand -----------------------------------------------------------------

SWORD = V(-0.05, -0.08, 1.0).normalized()  # upright, a little forward and out


def anduril():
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

    # The cross-guard on top of his fist. The grip and pommel would be hidden in his fist and wrist,
    # since he holds the sword up along his forearm, so they are left out.
    box('guard', guard, [along, across, thick], (0.017, 0.112, 0.022), M['trim'], 0.8)

    arm('right', R_SHOULDER, R_ELBOW, R_WRIST, R_FIST, along)


# Arwen's standard, in his left hand ----------------------------------------------------------------

# The royal standard Arwen made for him, unfurled from the pole: on black, the White Tree in blossom,
# seven stars about it and a high crown above. It flies out from the pole, away from him, so the
# crown's left wing shows beside it. Each column of the banner, out from the pole: u, its lift
# (towards his back, so it ripples) and the heights of its top, middle and foot; the fly is
# swallow-tailed.
POLE_TOP = 2.0
FLAG = [
    (0.02, 0.0, (1.97, 1.72, 1.47)),
    (0.16, 0.026, (1.97, 1.72, 1.47)),
    (0.31, -0.006, (1.965, 1.72, 1.475)),
    (0.46, 0.022, (1.96, 1.72, 1.48)),
]
FLAG_NOTCH = 0.39  # how far out the swallow-tail's notch reaches
FLAG_Y = POLE.y + 0.004
EMBLEM_U = 0.215  # the middle of the device, out from the pole


def flag_y(u):
    """The banner's y at `u` out from the pole, along its ripples."""
    for (u0, y0, _), (u1, y1, _) in zip(FLAG, FLAG[1:]):
        if u <= u1:
            return FLAG_Y + y0 + (y1 - y0) * (u - u0) / (u1 - u0)
    return FLAG_Y + FLAG[-1][1]


def device(name, points, faces, lift, normal):
    """A flat device on the banner: (u, z) points, laid on its ripples and lifted off its face."""
    verts = [V(POLE.x + u, flag_y(u) + lift, z) for u, z in points]
    part(name, verts, faces, M['mithril'], outward=normal)


def star_points(u, z, r):
    return ([(u, z + 1.15 * r), (u - r, z), (u, z - r), (u + r, z)]
            + [(u + k * 0.3 * r, z + j * 0.3 * r) for k, j in ((1, 1), (-1, 1), (-1, -1), (1, -1))])


STAR_FACES = [(4, 5, 6), (4, 6, 7), (0, 5, 4), (1, 6, 5), (2, 7, 6), (3, 4, 7)]
# The high crown: a band and three tall points, the middle one highest, (u, z) about its foot.
CROWN_POINTS = [(-0.055, 0.0), (0.055, 0.0), (0.055, 0.035), (0.065, 0.1), (0.028, 0.05), (0.0, 0.11),
                (-0.028, 0.05), (-0.065, 0.1), (-0.055, 0.035)]
CROWN_FACES = [(0, 1, 2), (0, 2, 8), (8, 2, 4), (8, 4, 6), (2, 3, 4), (4, 5, 6), (6, 7, 8)]


def standard():
    tube('pole', POLE, POLE + V(0, 0, POLE_TOP), [(0, 0.021), (1, 0.018)], M['wood'])
    # A spear-point on the top.
    top = POLE + V(0, 0, POLE_TOP)
    ring = segment(top, top + V(0, 0, 1), [(0, 0.032)], 4, 0)[0]
    verts = ring + [top + V(0, 0, 0.1), top - V(0, 0, 0.03)]
    faces = [(i, (i + 1) % 4, 4) for i in range(4)] + [(i, (i + 1) % 4, 5) for i in range(4)]
    part('finial', verts, faces, M['trim'], inside=top + V(0, 0, 0.02))

    # The banner, from the pole out to its swallow-tailed fly.
    columns = []
    for k, (u, lift, zs) in enumerate(FLAG):
        us = [u, FLAG_NOTCH if k == len(FLAG) - 1 else u, u]
        columns.append([V(POLE.x + c, FLAG_Y + lift, z) for c, z in zip(us, zs)])
    verts, faces, _ = loft(columns, closed=False)
    part('banner', verts, faces, M['sable'], outward=V(0, -1, 0))

    # The device on both faces: the tree, the seven stars in an arc over it and the crown above.
    tree = [(EMBLEM_U + 0.19 * u, 1.5 + 0.22 * v) for u, v in TREE_POINTS]
    stars = [(EMBLEM_U + 0.145 * math.cos(math.radians(a)), 1.625 + 0.135 * math.sin(math.radians(a)))
             for a in (0, 30, 60, 90, 120, 150, 180)]
    crown = [(EMBLEM_U + u, 1.805 + z) for u, z in CROWN_POINTS]
    for side, lift, normal in (('front', -0.004, V(0, -1, 0)), ('back', 0.004, V(0, 1, 0))):
        device(f'tree-{side}', tree, TREE_FACES, lift, normal)
        for k, (u, z) in enumerate(stars):
            device(f'star-{side}-{k}', star_points(u, z, 0.021), STAR_FACES, lift, normal)
        device(f'crown-{side}', crown, CROWN_FACES, lift, normal)

    arm('left', L_SHOULDER, L_ELBOW, L_WRIST, L_FIST, V(0, 0, 1))


def main():
    reset()
    make_materials()
    legs()
    torso()
    head()
    hair()
    mantle()
    cloak()
    anduril()
    standard()
    finish('aragorn-3', budget=BOOK_BUDGET)


main()
