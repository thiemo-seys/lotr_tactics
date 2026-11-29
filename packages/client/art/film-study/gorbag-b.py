"""Gorbag, design b of the film-look study (README.md): "Hunched".

Design a (gorbag-a.py), the pale, scarred Morgul orc in scrap armour, changed: a ragged hood of dark
sacking pulled over his head, his ears out through it; his lips drawn back from a mouthful of
jagged, bared teeth; and a crooked back, curled further over, with a hump that swells up under his
cowl on his right and his right shoulder hitched up higher than his left. The bow, the rig and the
clips are his own, unchanged; the head and the draw under his chin go down and forward with the
stoop.

What follows is the 1-star script's own description.

Gorbag, the Orc: an Archer of Minas Morgul, in the Faceted style (docs/viewer-spec.md section 4).

Squat, broad and stooped, as the books have orcs: about 1.2 to the top of his head as he stands and
1.35 upright, with long arms, bowed legs and his head thrust forward on a bull neck. A heavy, jutting
jaw with tusks, a wide mouth, a flat nose, slanted eyes under a shelf of brow, big pointed ears, a
bald olive pate with a black mane and scalp-lock. Sallow, olive-grey skin, crude iron and leather. He
draws a short, sharply recurved bow of pale horn, a black-feathered arrow on the string, and a quiver
of them rides his back. The team colour is his ragged cowl, which hangs in rags over his hump and his
chest, and his loincloth, whose front flap bears the sign of Minas Morgul: a pale moon with a death's
face.

He is the Orcs' reference rig (../rig.py), which Grishnakh, Ugluk, Lurtz and Gothmog follow: every
part is bound to the bone it moves with, the stoop is in the rest pose, and his clips come from the
library (../clips.py), fitted by fit() to the bow he stands drawn with. The Orcs' idle and run are
his: a restless, low crouch, breathing quick, and a low, scuttling run, the knees well bent and the
body thrust forward over them. He is an archer at the draw (../README.md): the middle of the string
and the nocked arrow follow bones of their own, so the string stays in his fingers as he stands and
runs. He draws to under his chin, so his shot flies his hand out past his shoulder and fetches the
next arrow over it from the quiver on his back (anchor 'chin'); his cast (Volley) is three arrows
loosed as fast as he can nock them. Stunned or winning, he lets the string down and keeps the arrow
in his fingers: dazed, his bow droops; as he wins, he holds it aloft. Falling, he goes down on his
knees over his bow, held upright in his left hand, and reaches to the ground with his right, as
Legolas does. His legs bend at the knee where the thigh and shin already met, his arms at the elbow, and
his body at the belt, where the jerkin now starts inside it, so the rig costs no triangles.

His fittings, the binding of the quiver's mouth and the band round its foot, the belt buckle, the
bands at the top of his vambraces, the ferrules either side of the bow's grip and the ring that binds
his scalp-lock, use `trim`, which the client colours iron, silver or gold by star level
(docs/viewer-spec.md section 4, "Star levels"). His 2★ model is gorbag-2.py, which imports this
script and builds him with its orc-helm on his head in place of the scalp-lock (build()), and his 3★
model gorbag-3.py.

    blender --background --factory-startup --python-exit-code 1 --python gorbag.py [-- <out.glb>]

Coordinates are Blender's: z up, the model faces -Y, so his right hand is at -X.
"""

import math
import os
import sys

import bpy
from mathutils import Matrix, Vector, geometry

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from kit import (  # noqa: E402
    BOOTS,
    CLOTH,
    EYES,
    WOOD,
    V,
    bone,
    box,
    cone,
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

# Gorbag's own colours (sRGB); the rest come from the kit.
SKIN = 0x9A9A8E  # pale, dead grey, as the films' Morgul orcs
HAIR = 0x2A2724  # a few coarse black wisps
IRON = 0x3A3A36  # scrap iron, blackened and mismatched
HORN = 0xC4B48A  # the pale horn of his bow, and its string
LEATHER = 0x5A4630  # grimy straps and jerkin
SCAR = 0x6B4E48  # raw, puckered scars
RUST = 0x7D5238  # a lame of rusted scrap, mismatched with the rest
SACKING = 0x4A4A40  # his ragged hood
TEETH = 0xC9BC94  # yellowed, jagged teeth
BONE = 0xD5CAA8  # his tusks, and the moon on his badge
FEATHERS = 0x2B2623  # black-feathered arrows

M = {}  # materials by name, made once the scene is reset


def make_materials():
    M.update(
        team=team_material(),
        skin=material('skin', SKIN, roughness=0.85),
        hair=material('hair', HAIR, roughness=0.95),
        leather=material('leather', LEATHER, roughness=0.85),
        boots=material('boots', BOOTS, roughness=0.9),
        cloth=material('cloth', CLOTH, roughness=0.9),
        iron=material('iron', IRON, roughness=0.6, metallic=0.1),
        horn=material('horn', HORN, roughness=0.6),
        bone=material('bone', BONE, roughness=0.7),
        wood=material('wood', WOOD, roughness=0.85),
        feathers=material('feathers', FEATHERS, roughness=0.95),
        eyes=material('eyes', EYES, roughness=0.6),
        scar=material('scar', SCAR, roughness=0.8),
        rust=material('rust', RUST, roughness=0.8),
        sacking=material('sacking', SACKING, roughness=0.95),
        teeth=material('teeth', TEETH, roughness=0.7),
        trim=trim_material(),  # fittings, recoloured by star
    )


def new_objects(before):
    return [o for o in bpy.context.scene.objects if o not in before]


# The stoop ---------------------------------------------------------------------------------------
#
# The body above the hips is built upright and then bent by hunched(): it leans forward about the
# hips, and above the small of the back the spine curls further, so the shoulders round into a hump
# and the neck comes out of the front of them.

PIVOT = V(0, 0.03, 0.46)  # the hips
LEAN = 14  # degrees the body above the hips leans forward
MID = V(0, 0.04, 0.6)  # the small of the back
CURL = 28  # further degrees the shoulders curl forward over it (Gorbag's own: 24)
CURL_SPAN = 0.22  # the height over which the curl comes in
ROLL = 8  # degrees his crooked spine bends to his left above the small of his back, hitching his right shoulder up
HUMP = 0.11  # how far the hump swells out of his upper back, more on his right
TWIST = -25  # degrees his chest turns to his right above square hips, the bow shoulder forward
TWIST_FROM, TWIST_SPAN = 0.5, 0.3  # the height the twist starts at and the height it comes in over


def hunched(p, lean=LEAN, curl=CURL, roll=ROLL, hump=HUMP):
    """Where a point of the upright body is once he stoops, crooks and turns."""
    p = Vector(p)
    # The hump: the upper back swells out behind, most on his right, before he curls over it.
    bell = max(0.0, 1 - ((p.z - 0.8) / 0.17) ** 2)
    behind = min(max(p.y / 0.2, 0.0), 1.0)
    side = 1 + 0.6 * min(max(-p.x / 0.25, -1.0), 1.0)
    p = p + hump * bell * behind * side * V(0, 1, 0.35)
    t = min(max((p.z - MID.z) / CURL_SPAN, 0.0), 1.0)
    twist = TWIST * min(max((p.z - TWIST_FROM) / TWIST_SPAN, 0.0), 1.0)
    if t > 0:
        p = MID + Matrix.Rotation(math.radians(roll * t), 3, 'Y') @ (p - MID)
        p = MID + Matrix.Rotation(math.radians(curl * t), 3, 'X') @ (p - MID)
    p = PIVOT + Matrix.Rotation(math.radians(lean), 3, 'X') @ (p - PIVOT)
    return PIVOT + Matrix.Rotation(math.radians(twist), 3, 'Z') @ (p - PIVOT)


# How far the top of his neck goes with the crooked stoop from where it is in Gorbag's own: his head
# and the draw under his chin go with it.
NECK_TOP = V(0, 0.01, 0.94)
STOOPED = hunched(NECK_TOP) - hunched(NECK_TOP, 14, 24, 0, 0)


def hunch(objects):
    for obj in objects:
        for v in obj.data.vertices:
            v.co = hunched(v.co)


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


def nearest_on_path(points):
    """A function giving the point on the polyline through `points` nearest to a point."""
    points = [Vector(p) for p in points]

    def nearest(c):
        best = None
        for a, b in zip(points, points[1:]):
            t = max(0.0, min(1.0, (c - a).dot(b - a) / (b - a).length_squared))
            p = a + t * (b - a)
            if best is None or (c - p).length < (c - best).length:
                best = p
        return best

    return nearest


# Legs: bowed, the knees out and bent, the left foot forward and the right braced behind -----------

R_HIP, R_KNEE, R_ANKLE, R_YAW = V(-0.1, 0.06, 0.47), V(-0.235, 0.0, 0.27), V(-0.2, 0.1, 0.1), -26
L_HIP, L_KNEE, L_ANKLE, L_YAW = V(0.1, 0.0, 0.47), V(0.235, -0.12, 0.28), V(0.19, -0.08, 0.1), 18

# Crude boots from the sole up, in the foot's own frame (toes towards -y): the height of each ring and
# the right half of it, side, heel and toe, mirrored by boot().
BOOT_RINGS = [
    (0.0, [(0.088, -0.02), (0.074, 0.085), (0.058, -0.165)]),  # the sole
    (0.06, [(0.088, -0.01), (0.076, 0.08), (0.05, -0.125)]),  # the toe rises to a blunt point
    (0.15, [(0.074, 0.0), (0.066, 0.07), (0.056, -0.05)]),  # round the ankle
]


def boot(name, ankle, yaw):
    turn = Matrix.Rotation(math.radians(yaw), 3, 'Z')
    at = V(ankle.x, ankle.y, 0)
    outlines = [(z, [side, heel, (-heel[0], heel[1]), (-side[0], side[1]), (-toe[0], toe[1]), toe])
                for z, (side, heel, toe) in BOOT_RINGS]
    rings = [[at + turn @ V(x, y, z) for x, y in ring] for z, ring in outlines]
    verts, faces, _ = loft(rings)
    part(name, verts, faces, M['boots'], inside=at + V(0, 0, 0.07))


def legs():
    for side, hip, knee, ankle, yaw in (('right', R_HIP, R_KNEE, R_ANKLE, R_YAW),
                                        ('left', L_HIP, L_KNEE, L_ANKLE, L_YAW)):
        s = side[0]
        # The thigh and the shin already overlap at the knee, so the knee bends without a gap.
        with bone(f'thigh_{s}'):
            tube(f'thigh-{side}', hip, knee, [(-0.1, 0.09), (1.1, 0.072)], M['cloth'])
        with bone(f'shin_{s}'):
            tube(f'shin-{side}', knee, ankle, [(-0.1, 0.064), (1.3, 0.056)], M['skin'])
            # A crude iron cop over the knee, which hides the joint: it points out of the bend, and
            # forward, and goes with the shin as a knee-cap does.
            forward = knee - (hip + ankle) / 2
            forward = V(forward.x, forward.y - 0.08, 0).normalized()
            base = segment(knee, knee + forward, [(0, 0.062)], 4, 45)[0]
            verts = base + [knee + 0.09 * forward + V(0, 0, 0.01)]
            part(f'knee-{side}', verts, [(i, (i + 1) % 4, 4) for i in range(4)], M['iron'], inside=knee)
        with bone(f'foot_{s}'):
            boot(f'boot-{side}', ankle, yaw)
        joint(f'hip_{s}', hip)
        joint(f'knee_{s}', knee)
        joint(f'ankle_{s}', ankle)
        joint(f'toe_{s}', V(ankle.x, ankle.y, 0) + Matrix.Rotation(math.radians(yaw), 3, 'Z') @ V(0, -0.14, 0.03))


# Body --------------------------------------------------------------------------------------------

# A barrel of octagons, built upright and then hunched: z, half-width, half-depth and centre y.
TORSO = [
    (0.36, 0.165, 0.13, 0.03),  # hips
    (0.45, 0.185, 0.145, 0.03),  # belt, lower edge
    (0.53, 0.19, 0.15, 0.03),  # belt, upper edge
    (0.68, 0.25, 0.18, 0.03),  # chest
    (0.84, 0.258, 0.175, 0.05),  # shoulders
    (0.94, 0.14, 0.125, 0.01),  # neck
]
TORSO_BANDS = [0, 1, 2, 2, 2]  # breeches, belt, leather jerkin
# It is in two pieces, which bend at the belt: the breeches and the belt on his hips, and the jerkin on
# his spine from a ring inside the belt (the waist) up, in as many bands as it had.
INSIDE_BELT = (0.49, 0.172, 0.134, 0.03)


def torso():
    rings = [ellipse(0, cy, z, rx, ry, 8, 22.5) for z, rx, ry, cy in TORSO]
    mats = [M['cloth'], M['boots'], M['leather'], M['skin']]

    def inside(c):
        return V(0, 0.03, min(max(c.z, 0.4), 0.9))

    with bone('hips'):
        verts, faces, bands = loft(rings[:3])
        part('breeches', verts, faces, mats, [TORSO_BANDS[b] for b in bands], inside=inside)
    z, rx, ry, cy = INSIDE_BELT
    with bone('spine'):
        verts, faces, bands = loft([ellipse(0, cy, z, rx, ry, 8, 22.5)] + rings[3:])
        face_mats = [2] * len(faces)
        faces.append(tuple(range(len(verts) - 8, len(verts))))  # the top of the neck
        face_mats.append(3)
        part('jerkin', verts, faces, mats, face_mats, inside=inside)
    joint('pelvis', PIVOT)
    joint('waist', V(0, cy, z))


def cowl():
    # A ragged cowl round his neck and over his shoulders: eight points from his left (+X), the collar
    # rising behind his neck and dipping in front.
    collar_z = [0.95, 0.99, 1.01, 0.99, 0.95, 0.9, 0.88, 0.9]
    collar = ellipse(0, 0.0, 0, 0.16, 0.15, 8, 0, collar_z)
    dome = ellipse(0, 0.02, 0, 0.275, 0.21, 8, 0, [z - 0.06 for z in collar_z])
    shoulder_z = [0.84, 0.82, 0.8, 0.82, 0.84, 0.83, 0.82, 0.83]
    shoulder = ellipse(0, 0.03, 0, 0.31, 0.228, 8, 0, shoulder_z)
    hem_drop = [0.05, 0.1, 0.12, 0.1, 0.05, 0.07, 0.09, 0.07]
    hem = ellipse(0, 0.03, 0, 0.305, 0.232, 8, 0, [z - d for z, d in zip(shoulder_z, hem_drop)])
    verts, faces, _ = loft([hem, shoulder, dome, collar])
    # Rags hang from the hem in points of uneven length, down his back and over his chest.
    drops = [0.1, 0.14, 0.1, 0.15, 0.1, 0.07, 0.08, 0.06]  # short in front, over his scrap plates
    for i in range(8):
        a, b = hem[i], hem[(i + 1) % 8]
        mid = (a + b) / 2
        out = V(mid.x, mid.y - 0.03, 0).normalized()
        verts.append(mid + 0.012 * out - V(0, 0, drops[i]))
        faces.append((i, (i + 1) % 8, len(verts) - 1))
    part('cowl', verts, faces, M['team'], inside=lambda c: V(0, 0.03, min(c.z, 0.82) - 0.1))


def torso_surface(x, z, side=-1):
    """The point of the upright torso's front (side -1) or back (side 1) at x and height z, on its
    octagons: flat across the middle face, sloping back round the faces beside it."""
    for (z0, rx0, ry0, cy0), (z1, rx1, ry1, cy1) in zip(TORSO, TORSO[1:]):
        if z0 <= z <= z1:
            break
    t = (z - z0) / (z1 - z0)
    rx, ry, cy = rx0 + t * (rx1 - rx0), ry0 + t * (ry1 - ry0), cy0 + t * (cy1 - cy0)
    flat = 0.383 * rx  # half the middle face
    y = ry * 0.924 + (-max(abs(x) - flat, 0.0) * ry / rx)
    return V(x, cy + side * y, z)


# Scrap plates lashed over the jerkin: the corners of each (x, z) on the front of his upright body,
# and how far proud of it.
PLATES = [
    ([(-0.075, 0.545), (0.085, 0.56), (0.095, 0.665), (-0.07, 0.655)], 0.012),
    ([(-0.165, 0.6), (-0.04, 0.585), (-0.03, 0.7), (-0.16, 0.715)], 0.02),
    ([(0.06, 0.62), (0.185, 0.64), (0.175, 0.75), (0.055, 0.735)], 0.018),
]


def scrap():
    """Scrap armour: mismatched plates of blackened iron on his chest and belly, and a crude
    pauldron of two lames over his bow shoulder, on the cowl, with a spike."""
    for k, (corners, proud) in enumerate(PLATES):
        verts = [torso_surface(x, z) - V(0, proud, 0) for x, z in corners]
        part(f'plate-{k}', verts, [(0, 1, 2, 3)], M['iron'], outward=V(0, -1, 0))
    # The pauldron: a shell round the shoulder, rows from the top down its outer side, columns from
    # front to back, the lower lame flaring out from under the upper.
    centre, out, up, fore = V(0.2, 0.03, 0.805), V(1, 0, 0), V(0, 0, 1), V(0, -1, 0)

    def shell(alpha, beta, radius):
        a, b = math.radians(alpha), math.radians(beta)
        d = math.sin(a) * out + math.cos(a) * (math.cos(b) * up + math.sin(b) * fore)
        return centre + radius * d

    columns = (-62, -30, 0, 30, 62)
    for name, rows, mat in (('upper', ((5, 0.17), (48, 0.18)), 'rust'), ('lower', ((44, 0.17), (90, 0.195)), 'iron')):
        rings = [[shell(alpha, beta, r) for beta in columns] for alpha, r in rows]
        verts, faces, _ = loft(rings, closed=False)
        part(f'pauldron-{name}', verts, faces, M[mat], inside=centre)
    for k, (alpha, beta) in enumerate(((28, -25), (28, 25))):
        top = shell(alpha, beta, 0.175)
        out_of = (top - centre).normalized()
        cone(f'pauldron-spike-{k}', top - 0.01 * out_of, top + 0.1 * out_of + V(0.0, 0.03, 0.02), 0.024,
             M['iron'], n=3, back=None)


def tassets():
    """A scrap plate hanging from the belt over the front of each thigh, on his hips."""
    for s, hip, knee in ((1, L_HIP, L_KNEE), (-1, R_HIP, R_KNEE)):
        down = (knee - hip).normalized()
        top = [V(s * 0.085, hip.y - 0.17, 0.46), V(s * 0.2, hip.y - 0.1, 0.455)]
        bottom = [p + 0.17 * down + V(0, -0.035, 0) for p in top]
        verts = top + [bottom[1], bottom[0]]
        part(f'tasset-{s}', verts, [(0, 1, 2, 3)], M['iron'], outward=V(0, -1, 0.3))


QUIVER_BOTTOM, QUIVER_TOP = V(0.1, 0.29, 0.6), V(-0.1, 0.3, 0.94)
# The ends of the arrows in it, fanned out of its mouth: (across his back, away from it) where each
# leaves the mouth, and how far it stands out.
ARROWS = [(-0.024, -0.008, 0.15), (0.024, -0.004, 0.13), (0.0, 0.018, 0.17), (0.004, -0.024, 0.12)]


def quiver():
    # Slung across his back, its mouth over his right shoulder, so he can draw from it: leather, bound
    # in metal at the mouth and round the foot.
    axis = (QUIVER_TOP - QUIVER_BOTTOM).normalized()
    stations = [(0, 0.04), (0.84, 0.048), (0.87, 0.056), (1, 0.056)]
    tube('quiver', QUIVER_BOTTOM, QUIVER_TOP, stations, [M['leather'], M['trim']], [0, 0, 1], n=6)
    tube('quiver-band', QUIVER_BOTTOM, QUIVER_TOP, [(0.1, 0.048), (0.19, 0.049)], M['trim'], n=6)
    ring = segment(QUIVER_BOTTOM, QUIVER_TOP, [(0, 0.04)], 6)[0]
    verts = ring + [QUIVER_BOTTOM - 0.03 * axis]
    part('quiver-end', verts, [(i, (i + 1) % 6, 6) for i in range(6)], M['leather'], inside=QUIVER_BOTTOM)
    # The fletching of the arrows bunched in the mouth, and a few drawn up out of it.
    ring = segment(QUIVER_BOTTOM, QUIVER_TOP, [(1, 0.056)], 6)[0]
    verts = ring + [QUIVER_TOP + 0.035 * axis]
    part('quiver-mouth', verts, [(i, (i + 1) % 6, 6) for i in range(6)], M['feathers'], inside=QUIVER_TOP)
    across = axis.cross(V(0, 1, 0)).normalized()
    out = across.cross(axis)
    for k, (a, b, length) in enumerate(ARROWS):
        base = QUIVER_TOP + a * across + b * out
        end = base + length * axis + 1.5 * (a * across + b * out)
        tube(f'shaft-{k}', base - 0.02 * axis, end, [(0, 0.008), (1, 0.008)], M['wood'], n=3)
        along = (end - base).normalized()
        flat = (across if k % 2 else out) - 0.3 * (out if k % 2 else across)
        flat = (flat - flat.dot(along) * along).normalized()
        verts = [end + 0.01 * along, end - 0.06 * along + 0.03 * flat, end - 0.1 * along,
                 end - 0.06 * along - 0.03 * flat]
        part(f'vane-{k}', verts, [(0, 1, 2, 3)], M['feathers'])


# Head ----------------------------------------------------------------------------------------------

HEAD = V(0, -0.33, 0.875) + STOOPED  # the middle of the underside of his jaw, placed after the stoop
HEAD_SCALE = 1.12  # the head is drawn big, as Gimli's is, so it reads at game size
HEAD_YAW = 35  # degrees his head turns to his left, along the arrow

# The skull in rings from under the jaw to the temples: the height of each above HEAD, then the left
# half of it from HEAD as (x, y): the side, the back corner, the back, the front corner and the front.
SKULL = [
    (0.0, (0.132, -0.03), (0.08, 0.055), 0.07, (0.116, -0.158), -0.2),  # under the jaw, jutting
    (0.075, (0.15, -0.005), (0.105, 0.09), 0.115, (0.128, -0.15), -0.182),  # the mouth
    (0.165, (0.142, 0.005), (0.11, 0.105), 0.135, (0.118, -0.115), -0.152),  # cheekbones and eyes
    (0.245, (0.118, 0.015), (0.092, 0.105), 0.13, (0.088, -0.08), -0.1),  # brow and temples
]
CROWN = (0, 0.03, 0.3)


def h(x, y, z):
    """A point of the head, from HEAD in the head's own (unscaled) measure."""
    return HEAD + HEAD_SCALE * V(x, y, z)


NECK = V(0, 0.065, 0.01)  # where his head turns on his bull neck, from HEAD: at the back of the jaw


def head(helm=None):
    before = set(bpy.context.scene.objects)
    with bone('head'):
        features(helm)
    joint('neck', HEAD + NECK)
    joint('crown', h(*CROWN))
    # Built square to his body, then turned on his neck to look along the arrow.
    turn = Matrix.Rotation(math.radians(HEAD_YAW), 4, 'Z')
    turn = Matrix.Translation(HEAD) @ turn @ Matrix.Translation(-HEAD)
    for obj in new_objects(before):
        obj.data.transform(turn)


SKULL_CENTRE = (0, -0.01, 0.15)  # inside the skull, where scars and wisps are found from


def on_skull(tris, direction, lift=0.0):
    """The point of the skull seen from inside it along `direction` (in the head's own frame), and
    the way out there, laid `lift` proud of it."""
    origin = h(*SKULL_CENTRE)
    d = V(*direction).normalized()
    best = None
    for a, b, c in tris:
        hit = geometry.intersect_ray_tri(a, b, c, d, origin, True)
        if hit is not None and (best is None or (hit - origin).length < (best - origin).length):
            best = hit
    if best is None:
        raise ValueError(f'nothing of the skull along {direction}')
    return best + lift * d, d


# Scars, as strips of raw, puckered skin laid on the skull: each a line of directions from inside it.
SCARS = [
    [(-0.55, -1.0, 0.45), (-0.45, -1.0, 0.05), (-0.5, -1.0, -0.35)],  # down through the right eye
]
SCAR_WIDTH = 0.012


def scars(tris):
    for k, line in enumerate(SCARS):
        points = [on_skull(tris, d, 0.005) for d in line]
        verts = []
        for i, (p, out) in enumerate(points):
            ahead = points[min(i + 1, len(points) - 1)][0] - points[max(i - 1, 0)][0]
            across = ahead.cross(out).normalized()
            w = SCAR_WIDTH * (0.45 if i in (0, len(points) - 1) else 1.0)
            verts += [p + w * across, p - w * across]
        faces = [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(len(points) - 1)]
        part(f'scar-{k}', verts, faces, M['scar'], inside=h(*SKULL_CENTRE))


# The hood: arches over his head from front to back, each from his left jaw over the top to his right,
# drawn back to a point that flops behind his head; its front edge ragged. As Grishnakh's
# (units/grishnakh.py), in dark sacking rather than the team colour, which stays on his cowl.
HOOD = [  # y, half-width, centre height and half-height of each arch, front to back
    (-0.05, 0.178, 0.11, 0.225),
    (0.045, 0.195, 0.1, 0.255),
    (0.135, 0.182, 0.08, 0.248),
    (0.215, 0.138, 0.06, 0.2),
]
HOOD_RAKE = 0.05  # how much further forward each arch's top is than its middle, so it overhangs the brow
HOOD_ARC = (-58, 238)  # degrees round each arch from the +X axis, from its left end to its right
HOOD_POINTS = 7
HOOD_RAGS = [0.0, 0.03, -0.012, 0.025, -0.012, 0.03, 0.0]  # how far each point of the front edge hangs forward
HOOD_TAIL = (-0.05, 0.37, 0.25)  # the point, flopped down behind his head and a little to his right


def hood():
    first, last = HOOD_ARC
    angles = [math.radians(first + (last - first) * i / (HOOD_POINTS - 1)) for i in range(HOOD_POINTS)]
    arches = [[h(rx * math.cos(a), y - HOOD_RAKE * math.sin(a), zc + rz * math.sin(a)) for a in angles]
              for y, rx, zc, rz in HOOD]
    arches[0] = [p + V(0, -rag, -0.4 * abs(rag)) for p, rag in zip(arches[0], HOOD_RAGS)]
    verts, faces, _ = loft(arches, closed=False)
    tail = len(verts)
    verts.append(h(*HOOD_TAIL))
    base = (len(HOOD) - 1) * HOOD_POINTS
    faces += [(base + i, base + i + 1, tail) for i in range(HOOD_POINTS - 1)]
    part('hood', verts, faces, M['sacking'], inside=h(0, 0.04, 0.1))


def features(helm=None):
    rings = []
    for z, side, corner, back, front_corner, front in SKULL:
        ring = [side, corner, (0, back), (-corner[0], corner[1]), (-side[0], side[1]),
                (-front_corner[0], front_corner[1]), (0, front), front_corner]
        rings.append([h(x, y, z) for x, y in ring])
    verts, faces, bands = loft(rings)
    # A bald, pale skull: the hair only in a few patchy wisps (wisps()).
    face_mats = [0] * len(faces)
    # The hood hides the top of the skull and the back of it above the ears, so those faces are left
    # out: the back of the cheekbones' band and of the temples' band, and the crown.
    hidden = {k for k, b in enumerate(bands) if (b == 2 and k % 8 < 4) or (b == 1 and k % 8 in (1, 2))}
    faces = [f for k, f in enumerate(faces) if k not in hidden]
    face_mats = [m for k, m in enumerate(face_mats) if k not in hidden]
    faces.append(tuple(range(8)))  # under the jaw
    face_mats.append(0)
    part('skull', verts, faces, [M['skin'], M['hair']], face_mats, inside=h(0, -0.03, 0.14))
    skull_tris = [(verts[f[0]], verts[f[k]], verts[f[k + 1]]) for f in faces for k in range(1, len(f) - 1)]
    scars(skull_tris)
    hood()

    def front(band):
        tris = []
        for i in (4, 5, 6, 7):
            a, b = rings[band][i], rings[band][(i + 1) % 8]
            c, d = rings[band + 1][(i + 1) % 8], rings[band + 1][i]
            tris += [(a, b, c), (a, c, d)]
        return tris

    face, jaw = front(1), front(0)

    def on(tris, x, z, lift):
        """A point of the head at (x, z) laid `lift` proud of the surface `tris`."""
        p = h(x, 0, z)
        return V(p.x, on_surface(tris, p.x, p.z) - lift, p.z)

    # Slanted eyes under the brow.
    for s in (-1, 1):
        corners = [on(face, x, z, 0.006) for x, z in ((s * 0.03, 0.127), (s * 0.1, 0.152), (s * 0.07, 0.116))]
        part(f'eye-{s}', corners, [(0, 1, 2)], M['eyes'], outward=V(0, -1, 0))

    # A heavy shelf of brow, dipping in the middle in a scowl.
    sections = [
        [h(-0.118, -0.05, 0.2), h(-0.118, -0.125, 0.183), h(-0.118, -0.07, 0.158)],
        [h(0, -0.13, 0.195), h(0, -0.2, 0.165), h(0, -0.155, 0.14)],
        [h(0.118, -0.05, 0.2), h(0.118, -0.125, 0.183), h(0.118, -0.07, 0.158)],
    ]
    verts, faces, _ = loft(sections)
    faces += [(0, 1, 2), (6, 7, 8)]
    part('brow', verts, faces, M['skin'], inside=h(0, -0.09, 0.17))

    # A flat, broad nose.
    verts = [h(0, -0.156, 0.138), h(0, -0.218, 0.095), h(0.046, -0.165, 0.086), h(-0.046, -0.165, 0.086),
             h(0, -0.178, 0.076)]
    faces = [(0, 2, 1), (0, 1, 3), (2, 4, 1), (4, 3, 1)]
    part('nose', verts, faces, M['skin'], inside=h(0, -0.14, 0.1))

    # A wide mouth, the lips drawn back in a snarl from jagged, bared teeth.
    outline = [(0.108, 0.05), (0.045, 0.073), (-0.045, 0.073), (-0.108, 0.05), (-0.05, 0.018), (0.05, 0.018)]
    verts = [on(jaw, x, z, 0.005) for x, z in outline]
    part('mouth', verts, [(0, 1, 5), (1, 2, 4, 5), (2, 3, 4)], M['eyes'], outward=V(0, -1, 0))
    # Uneven teeth down from the upper lip and up from the lower: (x, half-width, how long), each a
    # point laid just proud of the open mouth.
    teeth = []
    # (x, half-width, how long and how far the point leans aside): crooked, gapped and of every length.
    for x, w, length, lean in ((-0.082, 0.014, 0.036, 0.008), (-0.047, 0.01, 0.016, -0.004),
                               (-0.012, 0.017, 0.034, 0.006), (0.042, 0.012, 0.024, -0.008),
                               (0.076, 0.015, 0.038, -0.006)):
        teeth.append([(x - w, 0.072), (x + w, 0.072), (x + lean, 0.072 - length)])
    for x, w, length, lean in ((-0.066, 0.013, 0.034, 0.008), (-0.03, 0.01, 0.018, 0.0), (0.012, 0.012, 0.022, -0.005),
                               (0.064, 0.014, 0.036, -0.01)):
        teeth.append([(x - w, 0.02), (x + w, 0.02), (x + lean, 0.02 + length)])
    verts = [on(jaw, x, z, 0.009) for tooth in teeth for x, z in tooth]
    part('teeth', verts, [(3 * k, 3 * k + 1, 3 * k + 2) for k in range(len(teeth))], M['teeth'],
         outward=V(0, -1, 0))

    # Smaller pointed ears than a goblin's, swept back; the left one torn short.
    for s in (-1, 1):
        tip = (s * 0.27, 0.13, 0.2) if s > 0 else (s * 0.3, 0.11, 0.26)
        verts = [h(s * 0.128, -0.035, 0.11), h(s * 0.122, 0.07, 0.13), h(s * 0.115, 0.02, 0.215), h(*tip)]
        part(f'ear-{s}', verts, [(0, 2, 3), (2, 1, 3), (1, 0, 3)], M['skin'], inside=h(s * 0.1, 0.02, 0.15))


# Loincloth, hanging from the belt -------------------------------------------------------------------


FLAP_TOP = V(0, -0.142, 0.47)  # the middle of the top of the front flap, tucked under the belt
FLAP_KNEE, FLAP_OUT = 0.34, 0.03  # the height where the flaps fall straight, and how far out they are there


def loincloth():
    with bone('hips'):
        flaps()


def flaps():
    # Front and back flaps, each a sheet of three columns with a ragged hem.
    columns = (-0.125, -0.042, 0.042, 0.125)
    hems = {'front': (0.17, 0.225, 0.16, 0.215), 'back': (0.24, 0.2, 0.25, 0.21)}
    for name, sign, top_y, top_z in (('front', -1, FLAP_TOP.y, FLAP_TOP.z), ('back', 1, 0.19, 0.52)):
        top = [V(x, top_y, top_z) for x in columns]
        mid = [V(0.95 * x, top_y + sign * FLAP_OUT, FLAP_KNEE) for x in columns]
        bottom = [V(0.86 * x, top_y + sign * FLAP_OUT, z) for x, z in zip(columns, hems[name])]
        verts, faces, _ = loft([top, mid, bottom], closed=False)
        part(f'loincloth-{name}', verts, faces, M['team'], outward=V(0, sign, 0))
    # The badge of Minas Morgul on the front flap, laid on its slope: a pale moon with a death's face.
    def on_flap(x, z, lift):
        return V(x, FLAP_TOP.y - FLAP_OUT * (FLAP_TOP.z - z) / (FLAP_TOP.z - FLAP_KNEE) - lift, z)

    # A shallow cone, `radius` across and `rise` proud of the flap at its middle.
    centre, radius, rise = V(0, 0, 0.39), 0.05, 0.01

    def on_badge(x, z, lift):
        return on_flap(x, centre.z + z, 0.003 + rise * (1 - math.hypot(x, z) / radius) + lift)

    ring = ellipse(0, 0, 0, radius, radius, 8, 22.5)
    verts = [on_badge(p.x, p.y, 0) for p in ring] + [on_badge(0, 0, 0)]
    part('badge', verts, [(i, (i + 1) % 8, 8) for i in range(8)], M['bone'], outward=V(0, -1, 0))
    for s in (-1, 1):
        corners = ((s * 0.008, 0.012), (s * 0.032, 0.014), (s * 0.02, -0.006))
        verts = [on_badge(x, z, 0.003) for x, z in corners]
        part(f'badge-eye-{s}', verts, [(0, 1, 2)], M['eyes'], outward=V(0, -1, 0))


def belt_buckle():
    # A crude square buckle on the front of the belt, over the top of the front flap, on his hips with
    # the belt. The belt leans forward with his body, so the buckle faces a little down.
    out = V(0, -1, -0.17).normalized()
    up = V(0, -0.17, 1).normalized()
    with bone('hips'):
        box('buckle', BUCKLE, [out, V(1, 0, 0), up], (0.014, 0.034, 0.028), M['trim'], 0.75)


BUCKLE = V(0, -0.15, 0.478)  # the middle of the buckle


# Bow, arrow and arms ---------------------------------------------------------------------------------

# He draws to under his chin in an archer's open stance, his chest turned to his right and the arrow
# aimed well to his left of where his feet point, as Legolas's is. A bow aimed straight ahead shows the
# camera in front or behind only its edge, and from behind it hides behind his head and ears; turned
# like this it stands clear beside his head and shows its curve to both.
# Where the string is drawn to, under his chin: only lower with the stoop, so the arrow keeps to the hex.
NOCK = V(0.07, -0.41, 0.8) + V(0, 0, STOOPED.z)
AIM_YAW = 60  # degrees to his left of straight ahead that the arrow points
ELEVATION = 8  # degrees the arrow points up
CANT = 10  # degrees the top of the bow tips to his right from square to the arrow
DRAW = 0.38  # from the nock forward to where the arrow crosses the bow
REST = 0.058  # from the middle of the grip up the bow to where the arrow crosses it
BOW_SCALE = 1.2  # the bow is drawn in the measure of STAVE, then scaled

# The upper limb of the bow from the end of the grip, in the bow's plane: (u, w, t, h), with u up the
# bow, w forward along the arrow, t the half-thickness in the bow's plane and h across it. The lower
# limb mirrors it. TIP is (u, w) of the point of each ear.
STAVE = [
    (0.05, 0.008, 0.033, 0.024),  # the end of the grip
    (0.15, 0.04, 0.03, 0.023),  # the limb swells forward
    (0.24, 0.012, 0.026, 0.02),  # and runs back
    (0.305, -0.04, 0.022, 0.018),  # to where the string leaves it
    (0.33, 0.02, 0.017, 0.014),  # and curls forward in a horn ear
]
TIP = (0.34, 0.085)
FERRULE = (0.05, 0.085)  # where the ferrules start and end, up the limb from the middle of the grip


def bow_axes():
    """The arrow's direction, the way up the bow and the direction across the bow's plane."""
    y, e, c = (math.radians(a) for a in (AIM_YAW, ELEVATION, CANT))
    aim = V(math.sin(y) * math.cos(e), -math.cos(y) * math.cos(e), math.sin(e))
    right = aim.cross(V(0, 0, 1)).normalized()  # to his right of the arrow
    upright = right.cross(aim)  # square to the arrow, in its vertical plane
    up = math.cos(c) * upright + math.sin(c) * right
    return aim, up, aim.cross(up)


def grip():
    aim, up, _ = bow_axes()
    return NOCK + DRAW * aim - REST * up


# The string's middle, at the nock, follows a bone of its own (`string`), from the nock at full draw to
# where it rests let down (LOOSE), on the straight line between where the string leaves the limbs; the
# nocked arrow follows another (`arrow`) on it. The bow's clips (../clips.py, Bow) let the string down,
# put a loosed arrow away in the quiver and draw a fresh one from it.
STRING_END = STAVE[3][1] - STAVE[3][2]  # how far back along the arrow the string leaves each limb


def bow():
    aim, up, _ = bow_axes()
    with bone('hand_l', follows=lambda p: 'string' if (p - NOCK).length < 0.02 else None):
        stave()
    with bone('arrow'):
        point = nocked()
    top = grip() + BOW_SCALE * (STAVE[3][0] * up + STRING_END * aim)  # where the string leaves the upper limb
    hold('l', grip(), top, grip() + aim)
    joint('nock', NOCK)
    joint('loose', grip() + REST * up + BOW_SCALE * STRING_END * aim)
    joint('arrow_point', point)


def stave():
    """Builds the bow and its string."""
    aim, up, side = bow_axes()
    middle = grip()

    def at(u, w):
        return middle + BOW_SCALE * (u * up + w * aim)

    stations = [(-u, w, t, hh) for u, w, t, hh in reversed(STAVE)] + list(STAVE)
    centres = [at(u, w) for u, w, _, _ in stations]
    rings = []
    for k, (u, w, t, hh) in enumerate(stations):
        before, after = centres[max(k - 1, 0)], centres[min(k + 1, len(centres) - 1)]
        along = (after - before).normalized()
        normal = side.cross(along).normalized()  # in the bow's plane, across the stave
        c = centres[k]
        rings.append([c + t * normal, c + hh * side, c - t * normal, c - hh * side])
    verts, faces, bands = loft(rings)
    face_mats = [1 if b == len(STAVE) - 1 else 0 for b in bands]  # leather round the grip
    for end, (u, w) in ((0, (-TIP[0], TIP[1])), (len(rings) - 1, TIP)):
        verts.append(at(u, w))
        faces += [(end * 4 + i, end * 4 + (i + 1) % 4, len(verts) - 1) for i in range(4)]
        face_mats += [0] * 4
    path = [at(-TIP[0], TIP[1])] + centres + [at(*TIP)]
    part('bow', verts, faces, [M['horn'], M['leather']], face_mats, inside=nearest_on_path(path))

    # Metal ferrules either side of the grip, just clear of his fist.
    (u0, w0, t0, h0), (u1, w1, t1, h1) = STAVE[0], STAVE[1]
    for s in (-1, 1):
        along = (at(s * u1, w1) - at(s * u0, w0)).normalized()
        normal = side.cross(along).normalized()
        rings = []
        for u in FERRULE:
            k = (u - u0) / (u1 - u0)
            c = at(s * u, w0 + k * (w1 - w0))
            t, hh = t0 + k * (t1 - t0) + 0.006, h0 + k * (h1 - h0) + 0.006
            rings.append([c + t * normal, c + hh * side, c - t * normal, c - hh * side])
        verts, faces, _ = loft(rings)
        ends = [at(s * u, w0) for u in FERRULE]
        part(f'ferrule-{s}', verts, faces, M['trim'], inside=nearest_on_path(ends))

    # The string, from where it leaves each limb back to the nock.
    u, w, t, _ = STAVE[3]
    for name, end in (('upper', at(u, w - t)), ('lower', at(-u, w - t))):
        tube(f'string-{name}', end, NOCK, [(0, 0.006), (1, 0.006)], M['horn'], n=3)


def nocked():
    """The arrow: a shaft, a black-feathered end and a crude iron head. Returns its point."""
    aim, up, side = bow_axes()
    head = NOCK + (DRAW + 0.12) * aim
    tube('arrow', NOCK - 0.01 * aim, head, [(0, 0.009), (1, 0.009)], M['wood'], n=3)
    ring = [head + 0.026 * side, head + 0.012 * up, head - 0.026 * side, head - 0.012 * up]
    verts = ring + [head + 0.075 * aim, head - 0.02 * aim]
    faces = [(i, (i + 1) % 4, 4) for i in range(4)] + [(i, (i + 1) % 4, 5) for i in range(4)]
    part('arrowhead', verts, faces, M['iron'], inside=head + 0.02 * aim)
    for k, across in enumerate((up, side)):
        a, b = NOCK + 0.02 * aim, NOCK + 0.1 * aim
        verts = [a, b, b + 0.03 * across - 0.01 * aim, a + 0.032 * across, b - 0.03 * across - 0.01 * aim,
                 a - 0.032 * across]
        part(f'feather-{k}', verts, [(0, 1, 2, 3), (0, 5, 4, 1)], M['feathers'])
    return head + 0.075 * aim


UPPER_ARM, FOREARM = 0.27, 0.28  # long arms, as orcs have


def arm(side, shoulder, fist, pole, fist_up):
    """An arm from the shoulder to a fist at `fist`, its elbow bent towards `pole`."""
    reach = (fist - shoulder).normalized()
    wrist_at = fist - 0.05 * reach
    elbow = bend(shoulder, wrist_at, UPPER_ARM, FOREARM, pole)
    wrist = fist - 0.05 * (fist - elbow).normalized()
    s = side[0]
    # The upper arm and the forearm already overlap at the elbow, so it bends without a gap.
    with bone(f'upper_arm_{s}'):
        tube(f'upper-arm-{side}', shoulder, elbow, [(-0.1, 0.072), (1.08, 0.06)], M['skin'])
    with bone(f'forearm_{s}'):
        tube(f'forearm-{side}', elbow, wrist, [(-0.12, 0.058), (0.4, 0.066), (1.0, 0.06)],
             [M['skin'], M['iron']], [0, 1])
        tube(f'vambrace-band-{side}', elbow, wrist, [(0.4, 0.073), (0.52, 0.072)], M['trim'])
    ahead = (fist - elbow).normalized()
    up = (Vector(fist_up) - Vector(fist_up).dot(ahead) * ahead).normalized()
    with bone(f'hand_{s}'):
        box(f'fist-{side}', fist, [ahead, up, ahead.cross(up)], (0.046, 0.05, 0.05), M['skin'], 0.85)
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', elbow)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', fist)


def arms():
    aim, up, _ = bow_axes()
    left, right = hunched(V(0.225, 0.04, 0.79)), hunched(V(-0.225, 0.04, 0.79))
    # The bow arm reaches forward and up, the elbow turned down and out.
    arm('left', left, grip(), (left + grip()) / 2 + V(0.25, 0.05, -0.2), up)
    # The drawing hand holds the string at the nock, the elbow out to his right and back.
    arm('right', right, NOCK - 0.02 * aim - 0.03 * up, right + V(-0.3, 0.12, 0.05), up)


# His clips (../clips.py), the Orcs' idle and run with the bow kept drawn: a restless low crouch,
# breathing quick, and a low, scuttling run. His shot looses from the draw under his chin, so his hand
# flies out past his shoulder and fetches the next arrow from his back well out from his head
# (anchor 'chin'); his cast is a volley of three arrows, the hand snapping out and down to his side
# from each, low enough that it comes back to the string under his jutting jaw rather than through it.
# Stunned, the bow droops halfway to his hip; as he wins, he holds it aloft.
CLIPS = fit({
    'idle': ('ready', {'hand': 'l', 'seconds': 2.0, 'crouch': 0.06}),
    'move': ('run', {'hand': 'l', 'seconds': 0.43, 'heavy': 0.7, 'stride': 0.3, 'lift': 0.25, 'lean': 6.0,
                     'carry': 'steady'}),
    'attack': ('shot', {'drawn': True, 'anchor': 'chin', 'snap': (0.16, -0.04, 0.0), 'point': 35.0, 'gather': 0.3}),
    'cast': ('flurry', {'seconds': 0.7, 'shots': 3, 'every': 3, 'deeper': 0.1, 'snap': (0.14, -0.02, -0.03),
                        'point': 35.0}),
    'stun': ('dazed', {'hand': 'l', 'low': 0.45, 'droop': 0.8}),
    'death': ('knees', {'hand': 'r', 'slump': 0.7}),
    'victory': ('aloft', {}),
}, bow='l', between=True)
BONES = {'string': ('hand_l', 'nock', 'loose'), 'arrow': ('hand_l', 'nock', 'arrow_point')}


def build(helm=None):
    """Makes him in a fresh scene, every part bound to its bone and his joints marked, and returns
    the rig to finish() him with. His 2★ model (gorbag-2.py) passes its orc-helm as `helm`, a function
    that makes it, which he wears on his head in place of the scalp-lock, bound to his head as the
    lock is, before the head turns on his neck."""
    reset()
    make_materials()
    legs()
    before = set(bpy.context.scene.objects)
    torso()
    with bone('spine'):
        cowl()
        scrap()
        quiver()
    # Where a fresh arrow is drawn from, and a loosed one put away (../clips.py, Bow).
    joint('quiver_mouth', QUIVER_TOP)
    joint('quiver_foot', QUIVER_BOTTOM)
    hunch(new_objects(before))
    head(helm)
    loincloth()
    with bone('hips'):
        tassets()
    belt_buckle()
    bow()
    arms()
    return Rig(bones=BONES, clips=CLIPS)


def main():
    finish('gorbag', rig=build())


if __name__ == '__main__':
    main()
