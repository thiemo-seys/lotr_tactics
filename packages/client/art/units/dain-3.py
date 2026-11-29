"""Dáin Ironfoot, King under the Mountain: his 3★ model, the book moment (docs/viewer-spec.md
section 4, "Star levels").

The same old Dwarf as dain.py, after the films' costume: bareheaded, his head shaved at the sides
under a crest of red hair swept back to his nape, his red beard forked into two clasped locks and his
moustache braided into two tusks curling up past his cheeks, in heavy plate rimmed with gold over a
skirt of dark mail. Here he is at his height and his end: King under the Mountain, old, venerable and
rich by Glóin's news at Rivendell (The Fellowship of the Ring, II 1), at the Gate of Erebor in the War
of the Ring, where he stood over the body of King Brand of Dale until he fell (The Return of the King,
Appendix A). He fights as the Dwarves of the Iron Hills do, with his weapon in both hands and his
round shield slung at his back ("In battle they wielded heavy two-handed mattocks", The Hobbit, "The
Clouds Burst"), not with his shield on his arm and his weapon raised in one hand, as Gimli's 3★
fights at Helm's Deep:

- His war hammer raised over his left shoulder to strike, higher and steeper than the 1★ holds it,
  its head above his crest.
- The crown of Erebor on his bare head: a deep gold band round it above his brows, with eight broad
  peaks touching like a range of mountains, the one over his brow the tallest, as the Lonely Mountain
  stands alone, and his red crest rising through it.
- A long king's cloak in the team colour, falling from his shoulders behind his pauldrons to his
  heels, under the slung shield.
- A raven of Erebor perched on his right pauldron, for the ravens that were the messengers of the
  Kings under the Mountain (The Hobbit, "Not at Home").

The team colour is the cloak, seen from behind and from the sides, the shield's face over it, and the
tabard that hangs from his belt over the front of his mail, seen from the front. Fittings use `trim`:
the clasps on his beard's locks, the belt buckle, the shield's rim and boss and the hammer's socket
and butt cap. The crown and the rims of his pauldrons are gold, not trim.

    blender --background --factory-startup --python-exit-code 1 --python dain-3.py [-- <out.glb>]

Coordinates are Blender's: z up, the model faces -Y, so his right hand is at -X.
"""

import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from kit import (  # noqa: E402
    BOOK_BUDGET,
    CLOTH,
    EYES,
    LEATHER,
    STEEL,
    WOOD,
    V,
    bent_tube,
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

# Dáin's own colours (sRGB); the rest come from the kit.
BEARD = 0xA8442A  # red: his crest, his beard and his braids
SKIN = 0xCF9878  # weathered
IRON = 0x62666C  # his iron-shod boots
PLATE = 0x777D86  # his plate, a little lighter than the livery's grey so the tabard reads against it
DARK = 0x3A3A36  # the mail under his plate
GOLD = 0xC9A23A  # the crown of Erebor and the rims of his pauldrons
RAVEN = 0x232326  # the raven's black, a little lifted so it reads against the board
BEAK = 0x4A4744

M = {}  # materials by name, made once the scene is reset


def make_materials():
    M.update(
        team=team_material(),
        mail=material('mail', DARK, roughness=0.8, metallic=0.05),
        iron=material('iron', IRON, roughness=0.55, metallic=0.12),
        plate=material('plate', PLATE, roughness=0.45, metallic=0.12),
        steel=material('steel', STEEL, roughness=0.5, metallic=0.1),
        gold=material('gold', GOLD, roughness=0.5, metallic=0.1),
        trim=trim_material(),
        beard=material('beard', BEARD, roughness=0.9),
        skin=material('skin', SKIN, roughness=0.85),
        leather=material('leather', LEATHER, roughness=0.85),
        cloth=material('cloth', CLOTH, roughness=0.9),
        wood=material('wood', WOOD, roughness=0.85),
        eyes=material('eyes', EYES, roughness=0.6),
        raven=material('raven', RAVEN, roughness=0.6),
        beak=material('beak', BEAK, roughness=0.7),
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


def legs():
    # Breeches to the knee, and plate from there down to the boot, as at 1★.
    for name, hip, ankle in (('leg-right', V(-0.115, 0.02, 0.34), RIGHT_ANKLE),
                             ('leg-left', V(0.115, 0.0, 0.34), LEFT_ANKLE)):
        tube(name, hip, ankle, [(0, 0.09), (0.5, 0.08), (1, 0.072)], [M['cloth'], M['plate']], [0, 1])
    boot('boot-right', RIGHT_ANKLE, RIGHT_YAW)
    boot('boot-left', LEFT_ANKLE, LEFT_YAW)


# Body --------------------------------------------------------------------------------------------

# His armour as a barrel of octagons: z, half-width, half-depth and centre y. The skirt of mail reaches
# his knees, flared like a bell, the belt is the band between the third and fourth rings, and above it
# his breastplate rises to the gorget round his neck.
TORSO = [
    (0.19, 0.308, 0.262, 0.0),  # hem, at the knee
    (0.36, 0.27, 0.228, 0.0),  # hips
    (0.43, 0.282, 0.24, -0.005),  # belt, lower edge
    (0.50, 0.29, 0.248, -0.005),  # belt, upper edge
    (0.61, 0.318, 0.244, 0.0),  # barrel chest
    (0.71, 0.30, 0.205, 0.01),  # shoulders
    (0.865, 0.15, 0.135, 0.02),  # a gorget round his neck
]
BACK = 1.15  # how much deeper the barrel is behind than in front: a broad back under the shield
BELT_BAND = 2
PLATE_BANDS = {3, 4, 5}  # the breastplate, above the belt
TABARD = {4, 5, 6}  # the faces of each band that look forward, where the tabard is: front and corners
TABARD_BANDS = {0, 1}  # from the hem to the belt, on the skirt; his chest is plate
# How far the tabard hangs below the mail under each of its corners, from his right to his left.
TABARD_HEM = [0.04, 0.085, 0.085, 0.04]


def torso():
    rings = [ellipse(0, cy, z, rx, ry, 8, 22.5) for z, rx, ry, cy in TORSO]
    for ring, (_, _, _, cy) in zip(rings, TORSO):
        for p in ring:
            p.y = cy + (p.y - cy) * (BACK if p.y > cy else 1.0)
    verts, faces, bands = loft(rings)
    face_mats = []
    for i, b in enumerate(bands):
        if b == BELT_BAND:
            face_mats.append(1)
        elif b in PLATE_BANDS:
            face_mats.append(3)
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
    part('torso', verts, faces, [M['mail'], M['leather'], M['team'], M['plate']], face_mats,
         inside=lambda c: V(0, 0, max(c.z, 0.2)))
    axes = [V(0, -1, 0), V(1, 0, 0), V(0, 0, 1)]
    box('buckle', V(0, -0.248, 0.465), axes, (0.02, 0.05, 0.042), M['trim'], 0.8)


# Head --------------------------------------------------------------------------------------------


def head():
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


# His head, shaved at the sides, and the crest of red hair, as at 1★ ---------------------------------

# The skull as rings of eight from the neck to the dome, each given by its left half, mirrored to the
# right: the side, the back corner, the back (y, z), the front corner and the front (y, z). Round the
# face its front is drawn back behind the plate of the face; above the brows it is his forehead. Its
# foot is inside the gorget at the top of his breastplate.
SKULL = [
    ((0.14, 0.02, 0.845), (0.105, 0.12, 0.845), (0.15, 0.845), (0.12, -0.08, 0.845), (-0.1, 0.845)),
    ((0.16, 0.02, 0.975), (0.128, 0.145, 0.985), (0.185, 0.99), (0.122, -0.118, 0.966), (-0.14, 0.962)),
    ((0.142, 0.025, 1.05), (0.11, 0.13, 1.058), (0.16, 1.06), (0.108, -0.105, 1.04), (-0.126, 1.036)),
]
SKULL_TOP = V(0, 0.02, 1.1)


def head_ring(side, back_corner, back, front_corner, front):
    (sx, sy, sz), (bx, by, bz), (fx, fy, fz) = side, back_corner, front_corner
    return [V(sx, sy, sz), V(bx, by, bz), V(0, back[0], back[1]), V(-bx, by, bz), V(-sx, sy, sz),
            V(-fx, fy, fz), V(0, front[0], front[1]), V(fx, fy, fz)]


def skull():
    rings = [head_ring(*r) for r in SKULL]
    verts, faces, _ = loft(rings)
    apex, last = len(verts), (len(rings) - 1) * 8
    verts.append(SKULL_TOP)
    faces += [(last + i, last + (i + 1) % 8, apex) for i in range(8)]
    part('skull', verts, faces, M['skin'], inside=V(0, 0.02, 0.93))
    crest()


# The crest: a ridge of red hair along the middle of his head from his brow to his nape, standing up
# and swept back to a tail behind his head. Each section: y and z of its foot on the skull, its
# half-width there, and how high its edge stands and how far back it is swept.
CREST = [
    (-0.12, 1.035, 0.035, 0.03, 0.0),
    (-0.085, 1.075, 0.05, 0.09, 0.03),
    (-0.03, 1.1, 0.058, 0.135, 0.05),
    (0.03, 1.105, 0.06, 0.155, 0.07),
    (0.09, 1.085, 0.058, 0.145, 0.09),
    (0.145, 1.04, 0.052, 0.115, 0.1),
    (0.18, 0.98, 0.045, 0.075, 0.1),
]
CREST_END = V(0, 0.37, 0.99)  # its swept-back tail, behind his nape


def crest():
    sections = []
    for y, z, w, h, back in CREST:
        out = V(0, y - 0.02, z - 0.93).normalized()  # out from the middle of his head
        foot = V(0, y, z) - 0.015 * out
        sections.append([foot + V(-w, 0, -0.02), foot + h * out + V(0, back, 0), foot + V(w, 0, -0.02)])
    verts, faces, _ = loft(sections, closed=False)
    # Closed at the brow, and drawn to its tail behind.
    faces.append((0, 1, 2))
    last = 3 * (len(sections) - 1)
    verts.append(CREST_END)
    faces += [(last + i, last + i + 1, len(verts) - 1) for i in range(2)]
    part('crest', verts, faces, M['beard'], inside=lambda c: V(0, 0.02, 0.98))


# The crown of Erebor round his bare head, above his brows and below the top of his crest: a deep
# band of gold, flared a little, as rings round the middle of his head: z and radius.
CROWN = [(0.985, 0.176), (1.055, 0.19)]
CROWN_Y = 0.02
# The height of each peak above the crown's edge, round from his left (+X) past his back to his
# right and his front: broad peaks that touch, the one over his brow the tallest.
PEAKS = {0: 0.11, 45: 0.08, 90: 0.1, 135: 0.08, 180: 0.11, 225: 0.095, 270: 0.15, 315: 0.095}


def crown():
    rings = [ellipse(0, CROWN_Y, z, r, r * 0.97, 8, 22.5) for z, r in CROWN]
    verts, faces, _ = loft(rings)
    part('crown', verts, faces, M['gold'], inside=lambda c: V(0, CROWN_Y, c.z))

    # The peaks, one on each face of the band, as broad as the face, rising from its upper edge and
    # leaning out with it: a ridged point, closed behind.
    z0, r0 = CROWN[-1]
    apothem = r0 * math.cos(math.radians(22.5))
    half = r0 * math.sin(math.radians(22.5))
    for degrees, rise in PEAKS.items():
        a = math.radians(degrees)
        out = V(math.cos(a), 0.97 * math.sin(a), 0).normalized()
        side = V(-math.sin(a), math.cos(a), 0)
        foot = V(0, CROWN_Y, z0 - 0.02) + apothem * out
        corners = [foot - 0.97 * half * side, foot + 0.012 * out, foot + 0.97 * half * side]
        tip = foot + 0.018 * out + V(0, 0, rise + 0.02)
        part(f'peak-{degrees}', corners + [tip], [(0, 1, 3), (1, 2, 3), (2, 0, 3)], M['gold'],
             inside=foot - 0.02 * out)


def beard():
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

    # The two locks, splayed a little, ending in points below their clasps.
    for s in (-1, 1):
        points = [V(s * 0.072, -0.262, 0.73), V(s * 0.088, -0.29, 0.6), V(s * 0.1, -0.29, 0.47)]
        bent_tube(f'fork-{s}', points, [(0.068, 0.042), (0.058, 0.038), (0.042, 0.03)], M['beard'], n=5,
                  phase=90, end=V(s * 0.108, -0.278, 0.37))
        clasp = [V(s * 0.097, -0.29, 0.5), V(s * 0.1, -0.29, 0.455)]
        bent_tube(f'clasp-{s}', clasp, [(0.05, 0.036), (0.048, 0.034)], M['trim'], n=5, phase=90)

    # His moustache, braided into two thick braids that sweep out from under his nose and curl up past
    # his cheeks like a boar's tusks.
    for s in (-1, 1):
        points = [V(s * 0.025, -0.205, 0.858), V(s * 0.1, -0.245, 0.828), V(s * 0.175, -0.24, 0.86),
                  V(s * 0.215, -0.205, 0.94)]
        radii = [0.032, 0.034, 0.03, 0.024]
        bent_tube(f'tusk-{s}', points, radii, M['beard'], n=4, phase=45, end=V(s * 0.205, -0.17, 1.02))


# Shield, slung on his back -------------------------------------------------------------------------

SHIELD_CENTRE = V(0.0, 0.335, 0.665)
# Built facing -Y, turned to face back, upright against the cloak on his back.
SHIELD_TURN = Matrix.Rotation(math.radians(180), 3, 'Z')


def shield():
    # As Gimli's, a profile turned round the axis from the rim to the boss, but without the back of
    # the rim, which faces his back.
    n = 10
    profile = [  # radius, y
        (0.29, 0.0),  # outer edge
        (0.282, -0.036),  # crest of the rim
        (0.254, -0.024),  # inner edge of the rim, where the face starts
        (0.09, -0.046),  # foot of the boss
        (0.066, -0.094),  # shoulder of the boss
    ]
    band_mats = [1, 1, 0, 1]  # team, trim

    def ring(r, y):
        angles = (math.tau * (i + 0.5) / n for i in range(n))
        return [V(r * math.cos(a), y, r * math.sin(a)) for a in angles]

    verts, faces, bands = loft([ring(r, y) for r, y in profile])
    face_mats = [band_mats[b] for b in bands]
    apex, last = len(verts), (len(profile) - 1) * n
    verts.append(V(0, -0.11, 0))
    faces += [(last + i, last + (i + 1) % n, apex) for i in range(n)]
    face_mats += [1] * n
    faces.append(tuple(reversed(range(n))))  # the boards, wound to match the rim
    face_mats.append(2)
    if newell([verts[i] for i in faces[-2]]).y > 0:  # the boss's tip must face outwards
        faces = [tuple(reversed(f)) for f in faces]
    verts = [SHIELD_CENTRE + SHIELD_TURN @ v for v in verts]
    part('shield', verts, faces, [M['team'], M['trim'], M['wood']], face_mats)


# War hammer, raised over his left shoulder in both hands to strike ---------------------------------

# His right fist low on the haft before his chest, his left high beside his crown, so the haft runs
# up past his face, not across it, steeper than at 1★, with its head above his crest.
R_SHOULDER, R_ELBOW = V(-0.30, 0.02, 0.64), V(-0.385, -0.12, 0.47)
L_SHOULDER, L_ELBOW = V(0.30, 0.02, 0.64), V(0.49, -0.02, 0.76)
R_FIST = V(-0.10, -0.32, 0.50)
L_FIST = V(0.31, -0.10, 1.0)
HAFT = (L_FIST - R_FIST).normalized()  # up to his left and back
L_GRIP = (L_FIST - R_FIST).length  # how far up the haft from his right fist his left fist is
HEAD_AT = 1.0  # and the head: the same hammer as at 1★, gripped nearer the butt
BUTT_AT = -0.1
HEAD_TURN = -5  # degrees the head is turned about the haft from square across his front


def arm(side, shoulder, elbow, fist, grip):
    tube(f'sleeve-{side}', shoulder, elbow, [(0, 0.104), (1.12, 0.084)], M['mail'])
    ahead = fist - elbow
    along = Vector(grip).normalized()
    ahead_flat = (ahead - ahead.dot(along) * along).normalized()
    wrist = fist - 0.05 * ahead.normalized()
    forearm = [(-0.2, 0.072), (0.3, 0.09), (1.0, 0.08)]
    tube(f'forearm-{side}', elbow, wrist, forearm, [M['mail'], M['plate']], [0, 1])
    box(f'fist-{side}', fist, [ahead_flat, along, ahead_flat.cross(along)], (0.056, 0.06, 0.062), M['skin'],
        0.88)
    pauldron(side, shoulder)


# A broad pauldron over each shoulder, as at 1★: a low dome of plate, open underneath, out over the top
# of the arm and down over the shoulder, with a rim of gold. Rings of five: z above the shoulder joint,
# how far out from it, and its radius.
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


def hammer():
    along = HAFT
    butt, top = R_FIST + BUTT_AT * along, R_FIST + (HEAD_AT + 0.08) * along
    tube('haft', butt, top, [(0, 0.032), (1, 0.029)], M['wood'])
    tube('butt', butt - 0.035 * along, butt + 0.05 * along, [(0, 0.042), (1, 0.038)], M['trim'], n=6)

    # The head, square across the haft in the plane of his front, turned a little forward (HEAD_TURN):
    # its broad face out and down to his left and a smaller one up towards his head, as at 1★.
    centre = R_FIST + HEAD_AT * along
    out = V(0, 1, 0).cross(along).normalized()
    out = (Matrix.Rotation(math.radians(HEAD_TURN), 3, along) @ out).normalized()
    depth = along.cross(out)
    block('socket', centre - 0.085 * along, centre + 0.085 * along, out, depth,
          (0.055, 0.052), (0.055, 0.052), M['trim'])
    block('hammer', centre + 0.045 * out, centre + 0.21 * out, along, depth,
          (0.075, 0.07), (0.088, 0.082), M['steel'])
    block('back-hammer', centre - 0.045 * out, centre - 0.16 * out, along, depth,
          (0.068, 0.064), (0.078, 0.072), M['steel'])

    arm('right', R_SHOULDER, R_ELBOW, R_FIST, along)
    arm('left', L_SHOULDER, L_ELBOW, R_FIST + L_GRIP * along, along)



# The king's cloak -----------------------------------------------------------------------------------

# Rings of the cloak from his shoulders, behind the gorget and under his pauldrons, to his heels, each
# round his back from his left side to his right: z, half-width, half-depth, centre y, how far round
# past his sides it reaches (degrees) and how deep its folds are.
CLOAK = [
    (0.76, 0.24, 0.22, 0.03, -12, 0.0),  # on his shoulders, behind the gorget
    (0.58, 0.335, 0.27, 0.035, -18, 0.0),  # out from under its hem, behind his arms
    (0.40, 0.355, 0.285, 0.035, -4, 0.012),  # behind the shield
    (0.055, 0.4, 0.38, 0.035, 10, 0.03),  # at his heels, flared over the hem of his mail
]
CLOAK_POINTS = 9


def cloak():
    rings = []
    for z, rx, ry, cy, past, fold in CLOAK:
        ring = []
        for k in range(CLOAK_POINTS):
            a = math.radians(-past + (180 + 2 * past) * k / (CLOAK_POINTS - 1))
            push = fold if k % 2 else -fold  # folds, out and in in turn
            ring.append(V((rx + push) * math.cos(a), cy + (ry + push) * math.sin(a), z))
        rings.append(ring)
    verts, faces, _ = loft(rings, closed=False)
    part('cloak', verts, faces, M['team'], inside=lambda c: V(0, 0.03, c.z))


# A raven of Erebor on his right pauldron ------------------------------------------------------------

RAVEN_AT = V(-0.34, 0.05, 0.735)  # where it sits, on the crown of his right pauldron
RAVEN_TURN = -80  # degrees it is turned from looking ahead: out to his right, so it shows side-on


def raven():
    turning = Matrix.Rotation(math.radians(RAVEN_TURN), 3, 'Z')

    def at(x, y, z):
        return RAVEN_AT + turning @ V(x, y, z)

    # Its body from the tail's tip to the nape, built looking ahead (-y) and turned: deep at the
    # breast, its wings folded along it.
    body = [at(0, 0.16, 0.035), at(0, 0.09, 0.06), at(0, 0.02, 0.075), at(0, -0.04, 0.1), at(0, -0.055, 0.145)]
    radii = [(0.032, 0.008), (0.045, 0.03), (0.058, 0.052), (0.05, 0.048), (0.036, 0.034)]
    bent_tube('raven', body, radii, M['raven'], n=5, phase=90, start='cap')
    # The head, and the great beak.
    head = [at(0, -0.04, 0.172), at(0, -0.08, 0.175), at(0.032, -0.058, 0.152), at(-0.032, -0.058, 0.152),
            at(0, -0.062, 0.128), at(0, -0.095, 0.152)]
    faces = [(0, 2, 1), (0, 1, 3), (0, 4, 2), (0, 3, 4), (1, 2, 5), (3, 1, 5), (2, 4, 5), (4, 3, 5)]
    part('raven-head', head, faces, M['raven'], inside=at(0, -0.062, 0.152))
    cone('beak', at(0, -0.085, 0.152), at(0, -0.16, 0.135), 0.019, M['beak'], n=4, phase=45, back=None)


def main():
    reset()
    make_materials()
    legs()
    lower = set(bpy.context.scene.objects)
    torso()
    head()
    skull()
    crown()
    beard()
    cloak()
    shield()
    hammer()
    raven()
    lean([o for o in bpy.context.scene.objects if o not in lower], V(0, 0, 0.33), LEAN)
    finish('dain-3', budget=BOOK_BUDGET)


main()
