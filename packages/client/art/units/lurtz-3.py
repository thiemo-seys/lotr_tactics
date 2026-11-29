"""Lurtz, the Uruk-hai: an Archer of Isengard, in the Faceted style (docs/viewer-spec.md section 4).

One of the great Orcs that Saruman bred, as the films' costume and creature design have the Uruk-hai:
heavy and straight-legged, nearly as tall as a Man and upright where the Orcs of Mordor stoop, bald,
broad and heavy, with skin of a dark brown-black and pale yellow eyes that show in it, and the White
Hand of Saruman painted across his face in white. He draws a great bow hard to his jaw, a long arrow
on the string, and a quiver of them rides his back. The team colour is his short ragged cape, open at
the front, and the ragged flaps of his war-kilt before and behind; the White Hand is on the front
flap, small and pale, as Gorbag bears the Moon of Morgul on his, and again between his shoulder
blades.

His 3★ model, the book moment (docs/viewer-spec.md section 4, "Star levels"): Lurtz as captain of
the Uruk-hai archers at Parth Galen, whose arrows brought Boromir down: Aragorn found him "pierced
with many black-feathered arrows" (The Two Towers, III 1). The same Uruk as lurtz.py, his face painted
with the White Hand as at 1★, the palm over his nose and mouth and the fingers up over his eyes to
under the rim of his helm, with his small swept-back ears and no tusks, drawing the same way, armed
as their captain. He wears a hauberk of black mail, as the great Orcs do (the orc-chieftain in Moria
is "clad in black mail from head to foot", The Fellowship of the Ring, II 5): its sleeves over his
upper arms in rows of lighter and darker rings, and below his belt split over each thigh to the knee,
with the plate of dark iron he wears at 1★ over its chest. His helm is a great helm of iron over his
bald head, taller and peaked, tipped back so his eyes show under it, with cheek-plates, a guard over
his nape and the S-rune of white metal large on its brow. And he draws the great yew bow of the
Uruk-hai, "in length and shape like the bows of Men" (III 1), its tips capped, a black-feathered
arrow on the string and a full quiver of them on his back. He keeps the broad-bladed sword of his 2★
model (lurtz-2.py) at his hip. The team colour stays in his cape and the flaps of his war-kilt, with
the White Hand on them. Fittings use `trim`: the helm's brow band, the buckle, the quiver's bands,
the bracers' bands, the ferrules and capped tips of the bow and the sword's guard and pommel.

    blender --background --factory-startup --python-exit-code 1 --python lurtz-3.py [-- <out.glb>]

Coordinates are Blender's: z up, the model faces -Y, so his right hand is at -X.
"""

import math
import os
import sys
from itertools import pairwise

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from kit import (  # noqa: E402
    BOOK_BUDGET,
    BOOTS,
    LEATHER,
    STEEL,
    V,
    box,
    cone,
    ellipse,
    finish,
    frame,
    loft,
    material,
    nearest_on_line,
    nearest_on_polyline,
    on_surface,
    part,
    reset,
    segment,
    team_material,
    trim_material,
    tube,
)

# Lurtz's own colours (sRGB); the rest come from the kit.
SKIN = 0x30261F  # the films' Uruk-hai: a dark brown-black
JERKIN = 0x2B2522  # black leather, the field of Isengard
IRON = 0x7A7F86  # his helm and bracers
PLATE = 0x3A3A36  # the plate over his chest, as on his 1★ model
YEW = 0x93683F  # the heartwood on the belly of his bow, and the arrows' shafts
SAPWOOD = 0xD3BF95  # the pale sapwood on its back
FEATHER = 0xB3AC9E  # the bowstring
FLETCHING = 0x28231F  # black-feathered arrows
MAIL = 0x5B5F65  # black mail: the rows of rings that catch the light
MAIL_DARK = 0x3A3D42  # and the rows between, in shadow, so it reads as mail
WHITE = 0xE4E0D6  # the White Hand, painted on his face and on his cape and kilt, and the S-rune
GLARE = 0xC4A857  # pale yellow eyes, which show in his dark face

M = {}  # materials by name, made once the scene is reset


def make_materials():
    M.update(
        team=team_material(),
        skin=material('skin', SKIN, roughness=0.85),
        jerkin=material('jerkin', JERKIN, roughness=0.85),
        leather=material('leather', LEATHER, roughness=0.85),
        boots=material('boots', BOOTS, roughness=0.9),
        iron=material('iron', IRON, roughness=0.55, metallic=0.1),
        wood=material('wood', YEW, roughness=0.7),
        sapwood=material('sapwood', SAPWOOD, roughness=0.7),
        feather=material('feather', FEATHER, roughness=0.9),
        white=material('white', WHITE, roughness=0.5),
        eyes=material('eyes', GLARE, roughness=0.5),
        trim=trim_material(),  # fittings, recoloured by star
        steel=material('steel', STEEL, roughness=0.4, metallic=0.1),
        fletching=material('fletching', FLETCHING, roughness=0.95),
        mail=material('mail', MAIL, roughness=0.45, metallic=0.15),
        mail_dark=material('mail_dark', MAIL_DARK, roughness=0.5, metallic=0.15),
        plate=material('plate', PLATE, roughness=0.45, metallic=0.12),
    )


def new_objects(before):
    return [o for o in bpy.context.scene.objects if o not in before]


# The pose ----------------------------------------------------------------------------------------
#
# The body above the hips is built upright and square, then turned into the draw by posed(): his
# hips turn a little to his right and his chest further, bringing the bow shoulder forward, and he
# leans a little into the shot. The arrow points AIM_YAW degrees to his left, as Legolas's and
# Gorbag's do: a bow drawn straight ahead is edge-on to the game's camera and reads as a stick.

HIPS_YAW = -10  # degrees his hips turn to his right
TWIST = -22  # further degrees his chest turns to his right above them
TWIST_FROM, TWIST_SPAN = 0.62, 0.3  # the height the twist starts at and the height it comes in over
LEAN = 5  # degrees he leans forward into the shot, coming in with the twist
PIVOT = V(0, 0, 0.62)  # the hips


def smooth(t):
    t = min(max(t, 0.0), 1.0)
    return t * t * (3 - 2 * t)


def yaw(degrees):
    return Matrix.Rotation(math.radians(degrees), 3, 'Z')


def posed(p):
    """Where a point of the body, built upright and square, is once he turns into the draw."""
    p = Vector(p)
    s = smooth((p.z - TWIST_FROM) / TWIST_SPAN)
    p = yaw(HIPS_YAW + TWIST * s) @ p
    return PIVOT + Matrix.Rotation(math.radians(LEAN * s), 3, 'X') @ (p - PIVOT)


def pose(objects):
    for obj in objects:
        for v in obj.data.vertices:
            v.co = posed(v.co)


def bend(root, end, upper, lower, pole):
    """The middle joint of a limb from root to end, its bones upper and lower long, bent towards pole."""
    root, end, pole = Vector(root), Vector(end), Vector(pole)
    axis = end - root
    reach = min(axis.length, upper + lower - 1e-3)
    axis.normalize()
    along = (upper * upper - lower * lower + reach * reach) / (2 * reach)
    out = math.sqrt(max(upper * upper - along * along, 0.0))
    side = pole - root
    side = (side - side.dot(axis) * axis).normalized()
    return root + along * axis + out * side


# Legs: thick and straight, planted wide, the left foot towards the shot ---------------------------

HIP_Z = 0.62
THIGH, SHIN = 0.28, 0.27
LEGS = {  # the hip joint (in the hips' frame), the ankle and the foot's yaw
    'right': (V(-0.1, 0.01, HIP_Z), V(-0.18, 0.13, 0.1), -34),
    'left': (V(0.1, -0.01, HIP_Z), V(0.18, -0.1, 0.1), 22),
}

# Heavy boots from the sole up, in the foot's own frame (toes towards -y): the height of each ring and
# the right half of it, side, heel and toe, mirrored by boot().
BOOT_RINGS = [
    (0.0, [(0.092, -0.02), (0.08, 0.088), (0.062, -0.18)]),  # the sole
    (0.065, [(0.092, -0.01), (0.082, 0.084), (0.056, -0.138)]),  # the toe rises to a blunt point
    (0.16, [(0.08, 0.0), (0.072, 0.072), (0.064, -0.05)]),  # round the ankle
]


def boot(name, ankle, foot_yaw):
    turn = yaw(foot_yaw)
    at = V(ankle.x, ankle.y, 0)
    outlines = [(z, [side, heel, (-heel[0], heel[1]), (-side[0], side[1]), (-toe[0], toe[1]), toe])
                for z, (side, heel, toe) in BOOT_RINGS]
    rings = [[at + turn @ V(x, y, z) for x, y in ring] for z, ring in outlines]
    verts, faces, _ = loft(rings)
    part(name, verts, faces, M['boots'], inside=at + V(0, 0, 0.07))


def legs():
    for side, (hip, ankle, foot_yaw) in LEGS.items():
        hip = posed(hip)
        ahead = yaw(foot_yaw) @ V(0, -1, 0)
        knee = bend(hip, ankle, THIGH, SHIN, (hip + ankle) / 2 + 0.3 * ahead)
        # The hauberk is split below the belt for striding, its mail over each thigh to the knee.
        tube(f'thigh-{side}', hip + V(0, 0, 0.05), knee, [(0, 0.104), (0.5, 0.097), (1.05, 0.086)],
             [M['mail_dark'], M['mail']], [0, 1])
        tube(f'shin-{side}', knee, ankle, [(0, 0.08), (1.0, 0.07)], M['boots'])
        boot(f'boot-{side}', ankle, foot_yaw)


# Body, built upright and square, then posed -------------------------------------------------------

# A barrel of octagons: z, half-width, half-depth and centre y. The hauberk of black mail hangs below
# the belt over his thighs, flared at the sides but not before and behind, where the flaps of his
# war-kilt hang over it; above the belt the plate of dark iron he wears at 1★ covers it, so its mail
# shows in rows of lighter and darker rings on his upper arms and below the belt.
TORSO = [
    (0.42, 0.228, 0.166, 0.012),  # the hem of the mail (jagged below)
    (0.51, 0.216, 0.164, 0.01),
    (0.6, 0.194, 0.15, 0.008),  # the belt, lower edge
    (0.68, 0.2, 0.154, 0.0),  # the belt, upper edge
    (0.77, 0.24, 0.171, -0.003),
    (0.86, 0.268, 0.18, -0.005),  # a barrel chest
    (0.96, 0.258, 0.162, 0.01),  # shoulders
]
TORSO_BANDS = [0, 1, 2, 3, 3, 3]  # rows of mail, the belt, and the plate over his chest
HEM_JAG = 0.03  # every other point of the hem hangs this much lower


def torso():
    rings = [ellipse(0, cy, z, rx, ry, 8, 22.5) for z, rx, ry, cy in TORSO]
    for i, p in enumerate(rings[0]):
        p.z -= HEM_JAG * (i % 2)
    verts, faces, bands = loft(rings)
    part('torso', verts, faces, [M['mail'], M['mail_dark'], M['leather'], M['plate']],
         [TORSO_BANDS[b] for b in bands],
         inside=lambda c: V(0, 0.005, c.z))
    axes = [V(0, -1, 0), V(1, 0, 0), V(0, 0, 1)]
    box('buckle', V(0, -0.148, 0.64), axes, (0.014, 0.034, 0.034), M['trim'], 0.75)


# The White Hand of Saruman, in (u, v) with u across and v up, about a unit tall: an open right hand,
# fingers up, palm out and the thumb to the left as it is seen.
HAND_PALM = [(-0.17, -0.5), (0.17, -0.5), (0.25, -0.1), (0.24, 0.08), (-0.24, 0.1), (-0.26, -0.12)]
HAND_FINGERS = [  # the middle of each finger's base, its half-width, length and splay in degrees
    (-0.18, 0.052, 0.34, 10), (-0.06, 0.054, 0.42, 3), (0.06, 0.054, 0.4, -3), (0.18, 0.05, 0.3, -11),
]
HAND_THUMB = [(-0.25, -0.18), (-0.24, 0.02), (-0.4, 0.2), (-0.46, 0.1)]


def white_hand(name, plate, centre, size, facing):
    """The White Hand laid flat on the triangles `plate`, which face along y (`facing` is -1 for a
    face to the front and 1 for one to the back), its middle at `centre` (x, z)."""

    def at(u, v):
        x, z = centre[0] - facing * size * u, centre[1] + size * v
        return V(x, on_surface(plate, x, z) + facing * 0.005, z)

    verts = [at(u, v) for u, v in HAND_PALM]
    faces = [(0, 1, 2, 5), (5, 2, 3, 4)]
    for u, w, length, splay in HAND_FINGERS:
        a = math.radians(splay)
        along = (-math.sin(a), math.cos(a))
        base = len(verts)
        root = (u, 0.08)
        tip = (u + length * along[0], 0.08 + length * along[1])
        verts += [at(root[0] - w, root[1]), at(root[0] + w, root[1]),
                  at(tip[0] + 0.8 * w, tip[1]), at(tip[0] - 0.8 * w, tip[1])]
        faces.append((base, base + 1, base + 2, base + 3))
    base = len(verts)
    verts += [at(u, v) for u, v in HAND_THUMB]
    faces.append((base, base + 1, base + 2, base + 3))
    part(name, verts, faces, M['white'], outward=V(0, facing, 0))


# Team colour: a short ragged cape, open at the front, and the flaps of a war-kilt -----------------

CAPE_SPAN = 290.0, 610.0  # degrees from +X: from the front of his left shoulder round his back to his right


def arc(rx, ry, cy, heights, fold=0.0, n=9):
    """n points round the cape across CAPE_SPAN, at heights interpolated from (degrees from the
    middle of his back, z); every other one pushed out by `fold`, for the folds."""
    start, end = CAPE_SPAN
    points = []
    for i in range(n):
        a = start + (end - start) * i / (n - 1)
        d = abs(a - 450.0)
        z = heights[-1][1]
        for (d0, z0), (d1, z1) in pairwise(heights):
            if d0 <= d <= d1:
                z = z0 + (z1 - z0) * (d - d0) / (d1 - d0)
        f = 1 + (fold / ry if i % 2 else 0.0)
        r = math.radians(a)
        points.append(V(f * rx * math.cos(r), cy + f * ry * math.sin(r), z))
    return points


CAPE_RAGS = [0.07, 0.1, 0.12, 0.09, 0.13, 0.1, 0.11, 0.07]  # how far each rag hangs below the hem


def cape():
    rings = [
        arc(0.118, 0.108, 0.012, [(0, 1.035), (160, 0.995)]),  # the collar
        arc(0.282, 0.198, 0.008, [(0, 0.975), (90, 0.955), (160, 0.945)]),  # over the shoulders
        arc(0.3, 0.2, 0.012, [(0, 0.85), (90, 0.865), (160, 0.83)], fold=0.012),
        arc(0.302, 0.215, 0.022, [(0, 0.67), (55, 0.7), (95, 0.78), (160, 0.72)], fold=0.025),  # the hem
    ]
    verts, faces, _ = loft(rings, closed=False)
    hem = len(verts) - len(rings[-1])
    for i, drop in enumerate(CAPE_RAGS):
        mid = (verts[hem + i] + verts[hem + i + 1]) / 2
        out = V(mid.x, mid.y, 0).normalized()
        verts.append(mid + 0.012 * out - V(0, 0, drop))
        faces.append((hem + i, hem + i + 1, len(verts) - 1))
    part('cape', verts, faces, M['team'], inside=lambda c: V(0, 0.01, min(c.z, 0.95) - 0.1))

    # The White Hand between his shoulder blades, left of the quiver, for those who see his back.
    lo, hi = rings[2], rings[1]
    plate = [(lo[3], lo[4], hi[4]), (lo[3], hi[4], hi[3])]
    white_hand('white-hand-back', plate, (0.045, 0.915), 0.1, 1)


# Each flap: the y of the middle of its top, which way is out, the height of its hem under each of
# FLAP_COLUMNS, and how far the rag under each column hangs below the hem.
FLAP_COLUMNS = (-0.15, -0.06, 0.06, 0.15)
FLAPS = {
    'front': (-0.125, -1, (0.39, 0.36, 0.38, 0.35), (0.07, 0.1, 0.06)),
    'back': (0.13, 1, (0.36, 0.39, 0.35, 0.38), (0.08, 0.06, 0.09)),
}


def kilt():
    # Front and back flaps tucked under the belt, each a sheet of three columns, wrapping round his
    # hips at the top and hanging free below, with a ragged hem.
    for name, (top_y, sign, hems, rags) in FLAPS.items():
        top = [V(x, top_y - sign * 0.035 * (abs(x) > 0.1), 0.64) for x in FLAP_COLUMNS]
        mid = [V(0.98 * x, top_y + sign * 0.055, 0.48) for x in FLAP_COLUMNS]
        bottom = [V(0.92 * x, top_y + sign * 0.068, z) for x, z in zip(FLAP_COLUMNS, hems)]
        verts, faces, _ = loft([top, mid, bottom], closed=False)
        for k, drop in enumerate(rags):
            a, b = verts[8 + k], verts[9 + k]
            verts.append((a + b) / 2 + V(0, sign * 0.006, -drop))
            faces.append((8 + k, 9 + k, len(verts) - 1))
        part(f'kilt-{name}', verts, faces, M['team'], outward=V(0, sign, 0))
        if name == 'front':
            # The White Hand on it, as Gorbag bears the Moon of Morgul on his.
            plate = [(top[1], top[2], mid[2]), (top[1], mid[2], mid[1])]
            white_hand('white-hand', plate, (0.0, 0.54), 0.11, -1)


# The quiver rides his back, placed once he has turned: from the hem of his cape, left of his spine,
# to behind his right shoulder, resting on the cape where it rounds over his shoulder blades.
QUIVER_FOOT, QUIVER_TOP = V(-0.002, 0.313, 0.62), V(-0.152, 0.263, 1.08)


def quiver():
    foot, top = QUIVER_FOOT, QUIVER_TOP
    along = (top - foot).normalized()
    tube('quiver', foot, top, [(0, 0.048), (1, 0.06)], M['leather'], n=6)
    # Two bands round it, above the foot and below the mouth.
    for name, (a, b) in (('quiver-band-foot', (0.08, 0.17)), ('quiver-band-mouth', (0.8, 0.89))):
        tube(name, foot, top, [(t, 0.055 + 0.012 * t) for t in (a, b)], M['trim'], n=6)
    ring = segment(foot, top, [(0, 0.048)], 6)[0]
    part('quiver-foot', ring + [foot - 0.03 * along], [(i, (i + 1) % 6, 6) for i in range(6)], M['leather'],
         inside=foot)
    # The black fletching bunched in the mouth, and six arrows standing out of it: a full quiver.
    ring = segment(foot, top, [(1, 0.06)], 6)[0]
    part('quiver-mouth', ring + [top + 0.035 * along], [(i, (i + 1) % 6, 6) for i in range(6)], M['fletching'],
         inside=top)
    across, other = frame(along)
    for k, (du, dv, tilt) in enumerate([(0.032, 0.0, 0.17), (-0.028, 0.02, -0.14), (-0.006, -0.034, -0.04),
                                        (0.012, 0.034, 0.08), (0.028, -0.026, 0.12), (-0.03, -0.012, -0.1)]):
        base = top + du * across + dv * other
        up = (along + tilt * across + 0.5 * tilt * other).normalized()
        fletching(f'fletching-{k}', base, up, 0.14, 0.026)


def fletching(name, base, up, length, width):
    """Two crossed vanes of feather from `base` along `up`."""
    a, b = frame(up)
    verts, faces = [], []
    for w in (a, b):
        n = len(verts)
        middle = base + 0.35 * length * up
        verts += [base, middle + width * w, base + length * up, middle - width * w]
        faces.append((n, n + 1, n + 2, n + 3))
    part(name, verts, faces, M['fletching'])


# Head, in its own frame: facing -Y, then turned by HEAD_YAW ----------------------------------------

HEAD = V(0.0, -0.06, 1.015)  # the middle of the underside of his jaw
HEAD_SCALE = 1.1  # the head is drawn big, as Gimli's is, so it reads at game size
HEAD_YAW = 52  # degrees his head turns to his left, to look down the arrow

# The skull in rings from under the jaw to the temples: the height of each above HEAD, then the left
# half of it as (x, y): the side, the back corner, the back, the front corner and the front.
SKULL = [
    (0.0, (0.135, -0.035), (0.085, 0.05), 0.065, (0.12, -0.165), -0.2),  # under the jaw: broad and jutting
    (0.08, (0.152, -0.01), (0.108, 0.085), 0.11, (0.13, -0.16), -0.19),  # the mouth
    (0.165, (0.145, 0.0), (0.11, 0.1), 0.13, (0.118, -0.12), -0.155),  # cheekbones and eyes
    (0.24, (0.128, 0.012), (0.095, 0.1), 0.128, (0.09, -0.085), -0.105),  # the temples, under the helm
]

# The great helm as octagons with a flat face to the front: z, half-width, half-depth and centre y.
# Broad, over his bald head, and tall, rising to a blunt peak.
HELM = [
    (0.16, 0.18, 0.177, -0.008),  # the rim, over the brow
    (0.222, 0.182, 0.179, -0.005),  # the top of the brow band
    (0.318, 0.155, 0.152, 0.004),  # the dome
    (0.39, 0.095, 0.095, 0.01),
]
HELM_TOP = (0, 0.016, 0.448)
HELM_TILT = 0.012  # the rim and the band rise this much at the front, clear of his eyes, and drop at the back

# The S-rune of Isengard, three strokes down the front of the helm: (x, z) in the head's measure;
# large on its brow.
RUNE = [(0.028, 0.306), (-0.022, 0.285), (0.022, 0.267), (-0.028, 0.251)]
RUNE_WIDTH = 0.009  # half the width of a stroke

# A cheek-plate hangs from the rim down each side of his face, in front of his ear: its corners
# (x on his left side, y, z), mirrored for his right.
CHEEK = [(0.172, -0.045, 0.168), (0.13, -0.138, 0.168), (0.148, -0.152, 0.045), (0.178, -0.06, 0.03)]
NAPE = 1.24, 0.085  # the guard over his nape flares out from the rim this much and hangs this far


def h(x, y, z):
    """A point of the head, from HEAD in the head's own (unscaled) measure."""
    return HEAD + HEAD_SCALE * V(x, y, z)


def head_point(x, y, z):
    """Where a point of the head, in its own measure, is once the head turns."""
    return HEAD + yaw(HEAD_YAW) @ (HEAD_SCALE * V(x, y, z))


def head():
    before = set(bpy.context.scene.objects)
    rings = []
    for z, side, corner, back, front_corner, front in SKULL:
        ring = [side, corner, (0, back), (-corner[0], corner[1]), (-side[0], side[1]),
                (-front_corner[0], front_corner[1]), (0, front), front_corner]
        rings.append([h(x, y, z) for x, y in ring])
    verts, faces, _ = loft(rings)
    faces.append(tuple(range(8)))  # under the jaw
    part('skull', verts, faces, M['skin'], inside=h(0, -0.03, 0.12))
    surface = triangles(verts, faces)

    # A heavy shelf of brow, dipping in the middle in a scowl.
    sections = [
        [h(-0.122, -0.06, 0.2), h(-0.122, -0.132, 0.18), h(-0.122, -0.08, 0.155)],
        [h(0, -0.135, 0.19), h(0, -0.207, 0.16), h(0, -0.16, 0.138)],
        [h(0.122, -0.06, 0.2), h(0.122, -0.132, 0.18), h(0.122, -0.08, 0.155)],
    ]
    verts, faces, _ = loft(sections)
    faces += [(0, 1, 2), (6, 7, 8)]
    part('brow', verts, faces, M['skin'], inside=h(0, -0.09, 0.17))
    surface += triangles(verts, faces)

    # A flat, broad nose, painted white with the palm.
    verts = [h(0, -0.158, 0.135), h(0, -0.222, 0.092), h(0.048, -0.17, 0.084), h(-0.048, -0.17, 0.084),
             h(0, -0.182, 0.074)]
    faces = [(0, 2, 1), (0, 1, 3), (2, 4, 1), (4, 3, 1)]
    part('nose', verts, faces, M['white'], inside=h(0, -0.14, 0.1))

    paint(surface)

    def on(x, z, lift):
        """A point of the head at (x, z) laid `lift` proud of its front, over the paint."""
        p = h(x, 0, z)
        return V(p.x, frontmost(surface, p.x, p.z) - lift, p.z)

    # Slanted eyes under the brow, pale so they show in his dark face, over the paint.
    for s in (-1, 1):
        corners = [on(x, z, 0.012) for x, z in ((s * 0.03, 0.125), (s * 0.1, 0.152), (s * 0.07, 0.112))]
        part(f'eye-{s}', corners, [(0, 1, 2)], M['eyes'], outward=V(0, -1, 0))

    # A wide mouth, turned down at the corners, over the palm.
    outline = [(0.1, 0.04), (0.04, 0.064), (-0.04, 0.064), (-0.1, 0.04), (-0.04, 0.048), (0.04, 0.048)]
    verts = [on(x, z, 0.012) for x, z in outline]
    part('mouth', verts, [(0, 1, 5), (1, 2, 4, 5), (2, 3, 4)], M['jerkin'], outward=V(0, -1, 0))

    # Small pointed ears, close to his bald head and swept back, their tips out from under the helm.
    for s in (-1, 1):
        verts = [h(s * 0.142, -0.035, 0.1), h(s * 0.138, 0.06, 0.12), h(s * 0.132, 0.01, 0.175),
                 h(s * 0.205, 0.1, 0.205)]
        part(f'ear-{s}', verts, [(0, 2, 3), (2, 1, 3), (1, 0, 3)], M['skin'], inside=h(s * 0.1, 0.02, 0.13))

    helm()

    # Built square to his body, then turned on his neck to look down the arrow.
    turn = Matrix.Translation(HEAD) @ yaw(HEAD_YAW).to_4x4() @ Matrix.Translation(-HEAD)
    for obj in new_objects(before):
        obj.data.transform(turn)


def triangles(verts, faces):
    """The faces as triangles of points, fanned from each face's first point."""
    return [(Vector(verts[f[0]]), Vector(verts[f[i]]), Vector(verts[f[i + 1]]))
            for f in faces for i in range(1, len(f) - 1)]


def frontmost(tris, x, z):
    """The least y of the triangles under (x, z), seen along y: the front of the head there."""
    best = None
    for a, b, c in tris:
        det = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z)
        if abs(det) < 1e-12:
            continue
        u = ((x - a.x) * (c.z - a.z) - (c.x - a.x) * (z - a.z)) / det
        v = ((b.x - a.x) * (z - a.z) - (x - a.x) * (b.z - a.z)) / det
        if u >= -1e-6 and v >= -1e-6 and u + v <= 1 + 1e-6:
            y = a.y + u * (b.y - a.y) + v * (c.y - a.y)
            best = y if best is None else min(best, y)
    if best is None:
        raise ValueError(f'nothing under ({x}, {z})')
    return best


# The White Hand painted across his face, as on his 1★ model, in the head's measure (x across, z up from
# under the jaw): the palm over his mouth and chin in rows of (z, half-width), the fingers spread up
# over his eyes and brow to under the rim of the helm, each from its base to its tip with its
# half-width there, and the thumb out along his right cheek.
PAINT_PALM = [(0.012, 0.074), (0.05, 0.092), (0.095, 0.098), (0.142, 0.092)]
PAINT_FINGERS = [
    ((-0.064, 0.142), (-0.082, 0.215), 0.024, 0.021),
    ((-0.022, 0.142), (-0.027, 0.215), 0.023, 0.021),
    ((0.022, 0.142), (0.025, 0.215), 0.023, 0.021),
    ((0.064, 0.142), (0.078, 0.215), 0.024, 0.021),
]
PAINT_THUMB = ((-0.078, 0.06), (-0.142, 0.135), 0.026, 0.018)
PAINT_LIFT = 0.006  # how far the paint stands proud of his skin


def paint(tris):
    """The White Hand laid on the front of the head (the triangles `tris`)."""

    def at(x, z, lift=PAINT_LIFT):
        p = h(x, 0, z)
        return V(p.x, frontmost(tris, p.x, p.z) - lift, p.z)

    verts, faces = [], []
    # The palm, a grid of three columns.
    rows = []
    for z, half in PAINT_PALM:
        rows.append([len(verts) + k for k in range(4)])
        verts += [at(f * half, z) for f in (-1, -1 / 3, 1 / 3, 1)]
    for upper, lower in pairwise(rows):
        faces += [(lower[k], lower[k + 1], upper[k + 1], upper[k]) for k in range(3)]
    # Each digit a strip up its length in short steps, so it follows the brow, to a point.
    for (bx, bz), (tx, tz), bw, tw in PAINT_FINGERS + [PAINT_THUMB]:
        along = Vector((tx - bx, tz - bz))
        steps = max(2, round(along.length / 0.035))
        across = Vector((-along.y, along.x)).normalized()
        previous = None
        for i in range(steps + 1):
            t = i / steps
            cx, cz = bx + t * along.x, bz + t * along.y
            w = bw + t * (tw - bw)
            if i == steps:
                verts.append(at(cx + 0.4 * w * along.normalized().x, cz + 0.4 * w * along.normalized().y))
                faces.append((previous[0], previous[1], len(verts) - 1))
                break
            pair = [len(verts), len(verts) + 1]
            verts += [at(cx - w * across.x, cz - w * across.y), at(cx + w * across.x, cz + w * across.y)]
            if previous:
                faces.append((previous[0], previous[1], pair[1], pair[0]))
            previous = pair
    part('white-hand-face', verts, faces, M['white'], outward=V(0, -1, 0))


def helm():
    rings = [[h(p.x, p.y, p.z) for p in ellipse(0, cy, z, rx, ry, 8, 22.5)] for z, rx, ry, cy in HELM]
    for ring in rings[:2]:  # tipped back: higher over his brow, lower over his nape
        for p in ring:
            p.z -= HELM_TILT * (p.y - HEAD.y) / 0.17
    verts, faces, bands = loft(rings)
    last = len(verts) - 8
    verts.append(h(*HELM_TOP))
    faces += [(last + i, last + (i + 1) % 8, len(verts) - 1) for i in range(8)]
    face_mats = [1 if b == 0 else 0 for b in bands] + [0] * 8  # the brow band, from the rim up, is trim
    part('helm', verts, faces, [M['iron'], M['trim']], face_mats, inside=h(0, 0, 0.2))

    # The cheek-plates, and the guard over his nape: the back half of the rim, flared out and down.
    for s in (-1, 1):
        verts = [h(s * x, y, z) for x, y, z in CHEEK]
        part(f'cheek-{s}', verts, [(0, 1, 2, 3)], M['iron'], inside=h(0, -0.06, 0.1))
    flare, drop = NAPE
    rim = rings[0][:4]  # from his left round the back to his right
    low = [V(HEAD.x + flare * (p.x - HEAD.x), HEAD.y + flare * (p.y - HEAD.y), p.z - HEAD_SCALE * drop)
           for p in rim]
    verts = rim + low
    faces = [(i, i + 1, 5 + i, 4 + i) for i in range(3)]
    part('nape-guard', verts, faces, M['iron'], inside=h(0, 0.0, 0.2))

    # The S-rune in white metal on the flat front of the dome, three strokes laid just proud of it.
    lo, hi = rings[1], rings[2]
    plate = [(lo[5], lo[6], hi[6]), (lo[5], hi[6], hi[5])]

    def at(x, z):
        p = h(x, 0, z)
        return V(p.x, on_surface(plate, p.x, p.z) - 0.003, p.z)

    verts, faces = [], []
    for (x0, z0), (x1, z1) in pairwise(RUNE):
        dx, dz = x1 - x0, z1 - z0
        k = RUNE_WIDTH / math.hypot(dx, dz)
        nx, nz = -dz * k, dx * k  # half the stroke's width, square to it
        n = len(verts)
        verts += [at(x0 + nx, z0 + nz), at(x1 + nx, z1 + nz), at(x1 - nx, z1 - nz), at(x0 - nx, z0 - nz)]
        faces.append((n, n + 1, n + 2, n + 3))
    part('rune', verts, faces, M['white'], outward=V(0, -1, 0))


def neck():
    tube('neck', posed(V(0, 0.0, 0.88)), HEAD + V(0, 0.03, 0.1), [(0, 0.09), (1, 0.085)], M['skin'])


# The bow, the arrow and the arms -------------------------------------------------------------------

AIM_YAW = 66  # degrees to his left of straight ahead that the arrow points
ELEVATION = 3  # degrees the arrow points up
CANT = 14  # degrees the top of the bow tips to his right
NOCK = head_point(-0.19, -0.03, -0.01)  # drawn to under the corner of his jaw, below his right ear
DRAW = 0.7  # from the nock forward to the bow
REST = 0.035  # from the middle of the grip up the bow to where the arrow crosses it
BOW_RADIUS = 0.92  # drawn, the stave bends round an arc of this radius: a great bow, as long as his 1★'s

# The stave from the lower tip to the upper: (degrees round the arc from the grip, half-thickness,
# half-width). The tips are points, capped; the band between the middle two rings is the leather
# grip, and the bands either side of it, just clear of his fist, are its ferrules.
STAVE = [(-46, 0, 0), (-40.5, 0.018, 0.016), (-35, 0.022, 0.019), (-23, 0.029, 0.024), (-10, 0.038, 0.031),
         (-6, 0.038, 0.031), (6, 0.038, 0.031), (10, 0.038, 0.031), (23, 0.029, 0.024), (35, 0.022, 0.019),
         (40.5, 0.018, 0.016), (46, 0, 0)]


def bow_axes():
    """The arrow's direction, the way up the bow and the direction across the bow's plane."""
    y, e, c = (math.radians(a) for a in (AIM_YAW, ELEVATION, CANT))
    aim = V(math.sin(y) * math.cos(e), -math.cos(y) * math.cos(e), math.sin(e))
    right = aim.cross(V(0, 0, 1)).normalized()  # to his right of the arrow
    upright = right.cross(aim)
    up = math.cos(c) * upright + math.sin(c) * right
    return aim, up, aim.cross(up)


def grip():
    aim, up, _ = bow_axes()
    return NOCK + DRAW * aim - REST * up


def on_stave(degrees):
    """The point of the stave's middle line that many degrees round the arc from the grip, and the
    direction out of the arc there (the bow's back)."""
    aim, up, _ = bow_axes()
    a = math.radians(degrees)
    out = math.sin(a) * up + math.cos(a) * aim
    return grip() - BOW_RADIUS * aim + BOW_RADIUS * out, out


def bow():
    aim, up, side = bow_axes()
    rings = []
    for degrees, t, w in STAVE[1:-1]:
        p, out = on_stave(degrees)
        rings.append([p + 0.7 * t * out, p + w * side, p - t * out, p - w * side])
    verts, faces, bands = loft(rings)
    grip_band = len(rings) // 2 - 1
    # Pale sapwood on the back, the faces either side of the first point of each ring; the darker
    # heartwood on the belly; leather round the grip, and its ferrules.
    face_mats = [2 if b == grip_band else 3 if abs(b - grip_band) == 1 else (1 if k % 4 in (0, 3) else 0)
                 for k, b in enumerate(bands)]
    for (degrees, _, _), first in ((STAVE[0], 0), (STAVE[-1], 4 * (len(rings) - 1))):
        verts.append(on_stave(degrees)[0])
        faces += [(first + i, first + (i + 1) % 4, len(verts) - 1) for i in range(4)]
        face_mats += [3, 3, 3, 3]  # the caps
    path = [on_stave(d)[0] for d, _, _ in STAVE]
    part('bow', verts, faces, [M['wood'], M['sapwood'], M['leather'], M['trim']], face_mats,
         inside=nearest_on_polyline(path))

    # The string, from near each tip back to the nock.
    for name, degrees in (('upper', 44), ('lower', -44)):
        p, out = on_stave(degrees)
        tube(f'string-{name}', p - 0.012 * out, NOCK, [(0, 0.006), (1, 0.006)], M['feather'], n=3)

    # The arrow, drawn to the head: a long shaft, a broad iron head past the bow, black fletching.
    head = NOCK + (DRAW + 0.035) * aim
    tube('arrow', NOCK - 0.015 * aim, head, [(0, 0.01), (1, 0.01)], M['wood'], n=3)
    ring = [head + 0.03 * side, head + 0.011 * up, head - 0.03 * side, head - 0.011 * up]
    # Its point is a little shorter than on the 1★ model, so he reaches 0.85 from his centre and the
    # client grows him the whole 10% for his stars (docs/viewer-spec.md section 4, "Size").
    verts = ring + [head + 0.07 * aim, head - 0.02 * aim]
    faces = [(i, (i + 1) % 4, 4) for i in range(4)] + [(i, (i + 1) % 4, 5) for i in range(4)]
    part('arrowhead', verts, faces, M['iron'], inside=head + 0.02 * aim)
    for k, across in enumerate((up, side)):
        a, b = NOCK + 0.02 * aim, NOCK + 0.13 * aim
        verts = [a, b, b + 0.03 * across - 0.012 * aim, a + 0.034 * across, b - 0.03 * across - 0.012 * aim,
                 a - 0.034 * across]
        part(f'vane-{k}', verts, [(0, 1, 2, 3), (0, 5, 4, 1)], M['fletching'])


UPPER_ARM, FOREARM = 0.25, 0.245
SHOULDER = V(0.24, 0.0, 0.93)  # his left shoulder joint, upright and square; the right mirrors it


def arm(side, shoulder, fist, pole, fist_up, bracer):
    """A bare arm from the shoulder to a fist at `fist`, its elbow bent towards `pole`, with a bracer."""
    reach = (fist - shoulder).normalized()
    elbow = bend(shoulder, fist - 0.055 * reach, UPPER_ARM, FOREARM, pole)
    wrist = fist - 0.055 * (fist - elbow).normalized()
    # A sleeve of mail to the elbow, in two rows.
    tube(f'upper-arm-{side}', shoulder, elbow, [(-0.12, 0.094), (0.45, 0.09), (1.04, 0.08)],
         [M['mail'], M['mail_dark']], [0, 1])
    # The bracer from the middle of the forearm to the wrist, a band round its top.
    tube(f'forearm-{side}', elbow, wrist, [(-0.1, 0.064), (0.35, 0.077), (0.46, 0.076), (1.0, 0.067)],
         [M['skin'], M['trim'], M[bracer]], [0, 1, 2])
    ahead = (fist - elbow).normalized()
    up = (fist_up - fist_up.dot(ahead) * ahead).normalized()
    box(f'fist-{side}', fist, [ahead, up, ahead.cross(up)], (0.05, 0.058, 0.054), M['skin'], 0.85)


def arms():
    aim, up, _ = bow_axes()
    right_of_aim = aim.cross(V(0, 0, 1)).normalized()
    left, right = posed(SHOULDER), posed(V(-SHOULDER.x, SHOULDER.y, SHOULDER.z))
    # The bow arm held out nearly straight, the elbow turned down and out of the string's way.
    arm('left', left, grip(), (left + grip()) / 2 + V(0.12, 0.08, -0.3), up, 'leather')
    # The drawing hand hooked on the string at his jaw, the elbow drawn back high behind the arrow.
    fist = NOCK - 0.03 * aim + 0.03 * right_of_aim - 0.01 * up
    arm('right', right, fist, NOCK - 0.4 * aim + V(0, 0, 0.15), up, 'iron')


# The sword of the Uruk-hai, as on his 2★ model ------------------------------------------------------

# It hangs bare at his left hip through a ring on a strap from his belt, below the cape's rags, built
# square to his body and then turned with his hips: the middle of the cross-guard, the way the blade
# points from it and the way its flat faces, square to his back, so the cameras in front and behind
# both see it.
SWORD_GUARD = V(0.3, 0.0, 0.53)
SWORD_DOWN = V(0.12, 0.22, -1.0)  # down, back and a little out from his hip
SWORD_FACE = V(0.3, 1.0, 0.0)
BLADE_LENGTH = 0.4
# Stations along the blade: fraction of its length, half-width and half-thickness at the ridge.
# Straight and broad, a little broader towards the point.
BLADE = [(0.0, 0.046, 0.012), (0.7, 0.056, 0.011), (0.86, 0.047, 0.009)]
BELT_RING = V(0.22, -0.01, 0.6)  # where the ring hangs from the belt, over his hip


def sword():
    before = set(bpy.context.scene.objects)
    down = SWORD_DOWN.normalized()
    face = (SWORD_FACE - SWORD_FACE.dot(down) * down).normalized()
    width = down.cross(face).normalized()
    guard = SWORD_GUARD
    rings = []
    for t, w, th in BLADE:
        c = guard + t * BLADE_LENGTH * down
        rings.append([c + w * width, c + th * face, c - w * width, c - th * face])
    verts, faces, _ = loft(rings)
    tip, last = len(verts), (len(rings) - 1) * 4
    verts.append(guard + BLADE_LENGTH * down)
    faces += [(last + i, last + (i + 1) % 4, tip) for i in range(4)]
    part('blade', verts, faces, M['steel'], inside=nearest_on_line(guard, guard + down))

    # A heavy cross-guard, a short leather grip rising from it and a pommel.
    box('guard', guard, [down, width, face], (0.015, 0.078, 0.024), M['trim'], 0.85)
    end = guard - 0.1 * down
    tube('grip', end, guard, [(0, 0.017), (1, 0.017)], M['leather'], n=4, phase=45)
    cone('pommel', end, end - 0.034 * down, 0.03, M['trim'], n=4, phase=45, back=end + 0.012 * down)

    # The strap from the belt to the ring the blade is thrust through, under the guard.
    below = guard + 0.04 * down
    tube('frog', BELT_RING, below, [(0, 0.016), (1, 0.016)], M['leather'], n=4, phase=45)

    for obj in new_objects(before):
        obj.data.transform(yaw(HIPS_YAW).to_4x4())


def main():
    reset()
    make_materials()
    legs()
    before = set(bpy.context.scene.objects)
    torso()
    cape()
    kilt()
    pose(new_objects(before))
    quiver()
    neck()
    head()
    bow()
    arms()
    sword()
    finish('lurtz-3', budget=BOOK_BUDGET)


main()
