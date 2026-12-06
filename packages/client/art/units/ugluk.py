"""Uglúk, captain of the Uruk-hai of Isengard: an Orc Archer and Captain, in the Faceted style
(docs/viewer-spec.md section 4).

Of Gorbag's family (gorbag.py), which sets the Orcs' look: the heavy, jutting jaw with tusks, the
flat nose and slanted eyes under a shelf of brow. But an Uruk of Isengard, as the films' costume and
creature design have the Uruk-hai, and Uglúk as the leader of their hunt: a great Orc, heavy and
straight-legged, nearly as tall as a Man and upright where the Orcs of Mordor stoop, about 1.42 to the
top of his head; the broadest of the Orcs, with thick legs and large hands, and skin of a dark
brown-black. He is bare-headed, a long black mane falling from his crown down his back to below his
shoulder blades and a lock from each temple over the front of his shoulders, and the White Hand of
Saruman is painted across his face in white, as on Lurtz's (lurtz.py): the palm over his nose and
mouth, the fingers spread up over his eyes and brow to his hairline. He is armoured in studded
leather, a brown cuirass set with studs across his chest and broad pauldrons of two lames, over a
skirt of mail, with iron bracers, greaves and knee-cops. He is an Archer and a Captain: he draws the
yew bow of the Uruk-hai, "the great bows of yew" the Orcs of Isengard bore (The Two Towers, III 3),
shorter and lighter than Lurtz's black war-bow and pale where it is black, to his jaw, a black arrow
on the string, and a quiver of them hangs at his right hip.

The team colour is his tabard, the livery of Isengard: a ragged panel hanging from his belt before
him and one behind, nearly to the knees. From behind, his mane, his pointed ears, the studded
pauldrons and the bow show round and above it.

He is rigged as Gorbag, the Orcs' reference (gorbag.py, ../rig.py), with the Orcs' run, but an
Uruk's: upright where they stoop, so the same stride carries him taller. He is an archer at the
draw (../README.md, An archer at the draw), as Lurtz is: his body turns into the draw (posed()), his
head turns on his neck to look down the arrow, and the middle of the string and the nocked arrow
follow bones of their own, so he stands and runs with the bow drawn. His shot snaps the string
straight, flies his hand back past his ear and fetches a fresh arrow from the quiver at his hip
(quiver 'hip', as Haldir's), the loosed one put away in it. His cast (Bred for war) is a rallying
shout: he lets the string down, flings the bow up high and his fist after it, his head thrown back
as he bellows to his Uruks, and draws again. Stunned, he lets the string down and keeps the arrow in
his fingers, his bow hanging by his hip; falling, he drops bow and arrow together. His idle and
victory are his own (../character/ugluk.py; ../README.md, Idle and victory). His mane rides his head
above his nape and his spine below it, so it falls from his head onto his back as he turns. His legs
bend at the knee, where the thigh and the greave already overlap; his body at the belt, where his
cuirass starts inside it; and the tabard hangs from the belt on his hips; so the rig costs no
triangles.

His fittings use `trim`, which the client colours iron, silver or gold by star level
(docs/viewer-spec.md section 4, "Star levels"): the ferrules either side of the bow's grip, the
quiver's mouth, the belt buckle, the rivets on his pauldrons, three on each, and the five studs
across his chest. The White Hand stays white, on his face: it is a device, not a fitting. His 2★
model is ugluk-2.py, which imports this script and builds him with its war-horn hung at his left hip
from a baldric (build()), and his 3★ model ugluk-3.py, which builds him in his captain's helm.

    blender --background --factory-startup --python-exit-code 1 --python ugluk.py [-- <out.glb>]

Coordinates are Blender's: z up, the model faces -Y, so his right hand, at the string, is at -X.
"""

import math
import os
import sys
from itertools import pairwise

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from kit import (  # noqa: E402
    BOOTS,
    CLOTH,
    EYES,
    LEATHER,
    MAIL,
    STEEL,
    V,
    bent_tube,
    bone,
    box,
    cone,
    ellipse,
    finish,
    frame,
    loft,
    material,
    nearest_on_polyline,
    part,
    reset,
    segment,
    team_material,
    trim_material,
    tube,
    wind,
)
from clips import Body, Bow, Keys, fit, frames_for, timed  # noqa: E402
from rig import Clip, Rig, hold, joint  # noqa: E402

# Ugluk's own colours (sRGB); the rest come from the kit.
SKIN = 0x30261F  # the films' Uruk-hai: a dark brown-black
HAIR = 0x131211  # his long black mane
STUDDED = 0x5A4630  # the studded leather of his cuirass and pauldrons
IRON = 0x4C5056  # black iron, a dark grey so its facets still show
BONE = 0xD5CAA8  # his tusks
PAINT = 0xE4E0D4  # the White Hand, on his face
GLARE = 0xC4AA62  # pale yellow eyes, which show on his dark face
YEW = 0xA67844  # the bow's belly, pale yew
YEW_BACK = 0x7C5530  # its back, the darker sapwood's side, so its facets show
SHAFT = 0x2A2622  # black arrows
FEATHER = 0xB3AC9E  # grey fletching, and the bowstring

M = {}  # materials by name, made once the scene is reset


def make_materials():
    M.update(
        team=team_material(),
        trim=trim_material(),
        skin=material('skin', SKIN, roughness=0.85),
        hair=material('hair', HAIR, roughness=0.95),
        iron=material('iron', IRON, roughness=0.55, metallic=0.12),
        mail=material('mail', MAIL, roughness=0.8, metallic=0.05),
        steel=material('steel', STEEL, roughness=0.5, metallic=0.1),
        leather=material('leather', LEATHER, roughness=0.85),
        studded=material('studded-leather', STUDDED, roughness=0.8),
        boots=material('boots', BOOTS, roughness=0.9),
        cloth=material('cloth', CLOTH, roughness=0.9),
        bone=material('bone', BONE, roughness=0.7),
        paint=material('paint', PAINT, roughness=0.8),
        eyes=material('eyes', GLARE, roughness=0.6),
        mouth=material('mouth', EYES, roughness=0.6),
        yew=material('yew', YEW, roughness=0.6),
        yew_back=material('yew-back', YEW_BACK, roughness=0.6),
        shaft=material('shaft', SHAFT, roughness=0.6),
        feather=material('feather', FEATHER, roughness=0.9),
    )


def new_objects(before):
    return [o for o in bpy.context.scene.objects if o not in before]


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


# The pose ----------------------------------------------------------------------------------------
#
# The body above the hips is built upright and square, then turned into the draw by posed(), as Lurtz's
# is: his hips turn a little to his right and his chest further, bringing the bow shoulder forward, and
# he leans a little into the shot. The arrow points AIM_YAW degrees to his left, as the other archers'
# do: a bow drawn straight ahead is edge-on to the game's camera and reads as a stick. His head turns
# HEAD_YAW on his neck to look down the arrow.

PIVOT = V(0, 0.03, 0.62)  # the hips
LEAN = 6  # degrees he leans forward into the shot, coming in with the twist
HIPS_YAW = -10  # degrees his hips turn to his right
TWIST = -20  # further degrees his chest turns to his right above them
TWIST_FROM, TWIST_SPAN = 0.62, 0.3  # the height the twist starts at and the height it comes in over
HEAD_YAW = 36  # degrees his head turns to his left on his neck, to look down the arrow


def smooth(t):
    t = min(max(t, 0.0), 1.0)
    return t * t * (3 - 2 * t)


def yaw(degrees):
    return Matrix.Rotation(math.radians(degrees), 3, 'Z')


def unleaned(p):
    """A point as his Guardian model placed it, leaned 6 degrees forward, back where it is built upright."""
    return PIVOT + Matrix.Rotation(math.radians(-6), 3, 'X') @ (Vector(p) - PIVOT)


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


def head_placed(p):
    """Where a point of the head, built square and upright, is once posed with his chest and turned on
    his neck by HEAD_YAW."""
    base = posed(HEAD)
    return base + yaw(HEAD_YAW) @ (posed(p) - base)


# Legs: thick and straight, set wide, the shield-side (left) foot forward -----------------------------

R_HIP, R_KNEE, R_ANKLE, R_YAW = V(-0.125, 0.06, 0.62), V(-0.16, 0.05, 0.35), V(-0.18, 0.13, 0.1), -16
L_HIP, L_KNEE, L_ANKLE, L_YAW = V(0.125, 0.0, 0.62), V(0.165, -0.14, 0.36), V(0.18, -0.1, 0.1), 12

# Heavy boots from the sole up, in the foot's own frame (toes towards -y): the height of each ring and
# the right half of it, side, heel and toe, mirrored by boot().
BOOT_RINGS = [
    (0.0, [(0.1, -0.02), (0.085, 0.095), (0.066, -0.185)]),  # the sole
    (0.07, [(0.1, -0.01), (0.087, 0.09), (0.058, -0.142)]),  # the toe rises to a blunt point
    (0.17, [(0.084, 0.0), (0.076, 0.078), (0.064, -0.058)]),  # round the ankle
]


def boot(name, ankle, yaw):
    spin = Matrix.Rotation(math.radians(yaw), 3, 'Z')
    at = V(ankle.x, ankle.y, 0)
    outlines = [(z, [side, heel, (-heel[0], heel[1]), (-side[0], side[1]), (-toe[0], toe[1]), toe])
                for z, (side, heel, toe) in BOOT_RINGS]
    rings = [[at + spin @ V(x, y, z) for x, y in ring] for z, ring in outlines]
    verts, faces, _ = loft(rings)
    part(name, verts, faces, M['boots'], inside=at + V(0, 0, 0.07))


def legs():
    for side, hip, knee, ankle, yaw in (('right', R_HIP, R_KNEE, R_ANKLE, R_YAW),
                                        ('left', L_HIP, L_KNEE, L_ANKLE, L_YAW)):
        s = side[0]
        hip = posed(hip)
        # The thigh and the greave already overlap at the knee, so the knee bends without a gap.
        with bone(f'thigh_{s}'):
            tube(f'thigh-{side}', hip, knee, [(-0.1, 0.11), (1.1, 0.086)], M['cloth'])
        with bone(f'shin_{s}'):
            tube(f'greave-{side}', knee, ankle, [(-0.1, 0.08), (1.25, 0.068)], M['iron'])
            # A plain iron cop over the knee, pointing forward, on the greave.
            forward = V(0, -1, 0)
            base = segment(knee, knee + forward, [(0, 0.075)], 4, 45)[0]
            verts = base + [knee + 0.125 * forward + V(0, 0, 0.015)]
            part(f'knee-{side}', verts, [(i, (i + 1) % 4, 4) for i in range(4)], M['iron'], inside=knee)
        with bone(f'foot_{s}'):
            boot(f'boot-{side}', ankle, yaw)
        joint(f'hip_{s}', hip)
        joint(f'knee_{s}', knee)
        joint(f'ankle_{s}', ankle)
        joint(f'toe_{s}', V(ankle.x, ankle.y, 0) + Matrix.Rotation(math.radians(yaw), 3, 'Z') @ V(0, -0.15, 0.03))


# Body --------------------------------------------------------------------------------------------

# A barrel of octagons, built upright: z, half-width, half-depth and centre y. A skirt of mail over
# the hips, then the iron cuirass over a broad chest, and a bull neck.
TORSO = [
    (0.5, 0.245, 0.19, 0.02),  # the mail skirt's hem, flared over the thighs
    (0.62, 0.215, 0.165, 0.02),  # hips
    (0.71, 0.225, 0.17, 0.02),  # waist
    (0.87, 0.29, 0.2, 0.02),  # chest, the broadest of the Orcs
    (1.0, 0.285, 0.18, 0.04),  # shoulders
    (1.1, 0.135, 0.125, 0.03),  # neck
]
TORSO_BANDS = [0, 0, 1, 1, 1]  # mail, then iron
# It is in two pieces, which bend at the belt: the mail skirt on his hips, up to his waist inside the
# belt, and the cuirass on his spine from a ring inside the belt up, in as many bands as it had.
INSIDE_BELT = (0.69, 0.214, 0.162, 0.02)
STUDS = [(-0.12, 0.8), (0.12, 0.8), (-0.19, 0.9), (0.0, 0.92), (0.19, 0.9)]


def torso():
    rings = [ellipse(0, cy, z, rx, ry, 8, 22.5) for z, rx, ry, cy in TORSO]
    mats = [M['mail'], M['studded'], M['skin']]

    def inside(c):
        return V(0, 0.02, min(max(c.z, 0.5), 1.0))

    with bone('hips'):
        verts, faces, bands = loft(rings[:3])
        part('skirt', verts, faces, mats, [TORSO_BANDS[b] for b in bands], inside=inside)
    z, rx, ry, cy = INSIDE_BELT
    with bone('spine'):
        verts, faces, _ = loft([ellipse(0, cy, z, rx, ry, 8, 22.5)] + rings[3:])
        face_mats = [1] * len(faces)
        faces.append(tuple(range(len(verts) - 8, len(verts))))  # the top of the neck
        face_mats.append(2)
        part('cuirass', verts, faces, mats, face_mats, inside=inside)
        # Studs on its front, in two rows across his chest.
        for x, z in STUDS:
            rivet(f'stud-chest-{x}-{z}', V(x, surface(x, z, -1), z), V(x, -1, 0), 0.024, 0.02)
    joint('pelvis', PIVOT)
    joint('waist', V(0, cy, z))


def split(name, verts, faces, mat, bone_of):
    """One sheet's faces, already wound, made into a part on each bone `bone_of(centre)` gives a face,
    so a sheet that hangs over a bend can bend with it."""
    groups = {}
    for f in faces:
        centre = sum((Vector(verts[i]) for i in f), Vector()) / len(f)
        groups.setdefault(bone_of(centre), []).append(f)
    for bone_name, group in groups.items():
        used = sorted({i for f in group for i in f})
        index = {i: k for k, i in enumerate(used)}
        with bone(bone_name):
            part(f'{name}-{bone_name}', [verts[i] for i in used], [tuple(index[i] for i in f) for f in group], mat)


def surface_ring(z):
    """The upright torso's half-width, half-depth and centre y at height z."""
    for (z0, *a), (z1, *b) in pairwise(TORSO):
        if z0 <= z <= z1:
            t = (z - z0) / (z1 - z0)
            return [p + t * (q - p) for p, q in zip(a, b)]
    raise ValueError(z)


def surface(x, z, side):
    """The y of the upright torso's front (side -1) or back (side 1) at x and height z."""
    rx, ry, cy = surface_ring(z)
    # The front half of the octagon from his right to his left; the back mirrors it.
    angles = (math.radians(a) for a in (202.5, 247.5, 292.5, 337.5))
    corners = [(rx * math.cos(a), ry * math.sin(a)) for a in angles]
    x = min(max(x, corners[0][0]), corners[-1][0])
    for (x0, y0), (x1, y1) in pairwise(corners):
        if x0 <= x <= x1:
            depth = y0 + (x - x0) / (x1 - x0) * (y1 - y0)
            return cy + depth if side < 0 else cy - depth
    raise ValueError(x)


def tabard():
    # The livery of Isengard, laid out as a whole tabard: a yoke round his neck and over his shoulders,
    # in rings of eight from his left (+X), set like the torso's so the front is points 4 to 7 and the
    # back 3 to 0; and from it a panel down his chest and one down his back nearly to the knees, each in
    # three facets that follow the torso's, with a ragged hem. He wears only its panels below the belt.
    collar = ellipse(0, 0.03, 1.1, 0.155, 0.145, 8, 22.5)
    yoke_z = [0.985, 0.995, 0.995, 0.985, 0.975, 0.99, 0.99, 0.975]
    yoke = ellipse(0, 0.035, 0, 0.32, 0.215, 8, 22.5, yoke_z)
    verts = collar + yoke
    faces = [(i, (i + 1) % 8, 8 + (i + 1) % 8, 8 + i) for i in range(8)]
    faces = wind(verts, faces, inside=lambda c: V(0, 0.03, c.z - 0.12))
    for side, top in ((-1, (4, 5, 6, 7)), (1, (3, 2, 1, 0))):
        rows = [[8 + i for i in top]]
        for z, half, out in ((0.86, 0.22, 0.016), (0.71, 0.17, 0.012)):
            corner = 0.383 * surface_ring(z)[0]
            row = []
            for x in (-half, -corner, corner, half):
                verts.append(V(x, surface(x, z, side) + side * out, z))
                row.append(len(verts) - 1)
            rows.append(row)
        # Hanging free from the belt over the mail, out from it and flatter, in a ragged hem.
        hem = []
        for k, (x, z, out) in enumerate(((-0.19, 0.48, 0.055), (-0.1, 0.45, 0.042), (0.1, 0.46, 0.042),
                                         (0.19, 0.47, 0.055))):
            above = verts[rows[-1][k]]
            verts.append(V(x, above.y + side * out, z))
            hem.append(len(verts) - 1)
        rows.append(hem)
        panel = []
        for upper, lower in pairwise(rows):
            panel += [(upper[k], upper[k + 1], lower[k + 1], lower[k]) for k in range(3)]
        # Rags hang from the hem in points of uneven length.
        for (a, b), drop in zip(pairwise(hem), (0.08, 0.1, 0.06) if side < 0 else (0.07, 0.1, 0.08)):
            mid = (verts[a] + verts[b]) / 2
            verts.append(mid + V(0, side * 0.01, -drop))
            panel.append((a, b, len(verts) - 1))
        faces += wind(verts, panel, outward=V(0, side, 0))
    # Only the panels below the belt are kept, hanging from his hips, so the studded leather shows above.

    def centre(f):
        return sum((Vector(verts[i]) for i in f), Vector()) / len(f)

    faces = [f for f in faces if centre(f).z < 0.71]
    split('tabard', verts, faces, M['team'], lambda c: 'hips')


def rivet(name, at, out, size=0.022, rise=0.018):
    """A rivet's head: a low four-sided point standing `rise` proud of the surface at `at`, along
    `out`, its foot just under the surface."""
    out = Vector(out).normalized()
    cone(name, at - 0.004 * out, at + rise * out, size, M['trim'], n=4, phase=45, back=None)


def belt():
    rings = [ellipse(0, 0.02, z, 0.25, 0.2, 8, 22.5) for z in (0.675, 0.745)]
    verts, faces, _ = loft(rings)
    with bone('hips'):
        part('belt', verts, faces, M['leather'], inside=V(0, 0.02, 0.71))
        axes = [V(0, -1, 0), V(1, 0, 0), V(0, 0, 1)]
        box('buckle', V(0, -0.188, 0.71), axes, (0.018, 0.045, 0.042), M['trim'], 0.75)


SHOULDERS = {s: V(s * 0.29, 0.04, 0.975) for s in (-1, 1)}  # the middle of each pauldron, upright


def pauldron(s):
    with bone('spine'):
        shell(s)


def shell(s):
    # A broad shell of plain iron over the shoulder, tipped out, and a second lame flaring from under it.
    tip = Matrix.Rotation(math.radians(s * 22), 3, 'Y')
    c = SHOULDERS[s]

    def ring(rx, ry, z):
        angles = (math.tau * (i + 0.5) / 6 for i in range(6))
        return [c + tip @ V(rx * math.cos(a), ry * math.sin(a), z) for a in angles]

    lower, upper = ring(0.182, 0.175, -0.07), ring(0.152, 0.148, 0.03)
    verts, faces, _ = loft([lower, upper])
    verts.append(c + tip @ V(0, 0, 0.078))
    faces += [(6 + i, 6 + (i + 1) % 6, 12) for i in range(6)]
    part(f'pauldron-{s}', verts, faces, M['studded'], inside=c + tip @ V(0, 0, -0.08))
    # Rivets on the shell, low on three of its faces: in front, outside and behind. Face k spans
    # points k and k + 1, from 30 + 60k to 90 + 60k degrees round from +X.
    for k in ((4, 5, 0) if s > 0 else (3, 2, 1)):
        a, b = lower[k], lower[(k + 1) % 6]
        p, q = upper[k], upper[(k + 1) % 6]
        at = (a + b) * 0.32 + (p + q) * 0.18
        out = (b - a).cross(p - a)
        if out.dot(at - (c + tip @ V(0, 0, -0.08))) < 0:
            out = -out
        rivet(f'rivet-{s}-{k}', at, out, 0.027, 0.02)
    verts, faces, _ = loft([ring(0.195, 0.182, -0.145), ring(0.155, 0.15, -0.055)])
    part(f'lame-{s}', verts, faces, M['studded'], inside=c + tip @ V(0, 0, -0.1))


# Head ----------------------------------------------------------------------------------------------

HEAD = unleaned(V(0, -0.085, 0.982))  # the middle of the underside of his jaw, built square and upright
HEAD_SCALE = 1.15  # the head is drawn big, as Gimli's is, so it reads at game size

# The skull in rings from under the jaw to the crown, as Gorbag's but broader in the jaw: the height of
# each above HEAD, then the left half of it from HEAD as (x, y): the side, the back corner, the back,
# the front corner and the front. Bare-headed, closed at TOP, under his mane.
SKULL = [
    (0.0, (0.148, -0.03), (0.092, 0.055), 0.07, (0.13, -0.16), -0.205),  # under the jaw, jutting
    (0.075, (0.16, -0.005), (0.112, 0.09), 0.115, (0.136, -0.15), -0.186),  # the mouth
    (0.165, (0.146, 0.005), (0.112, 0.105), 0.135, (0.12, -0.115), -0.152),  # cheekbones and eyes
    (0.245, (0.13, 0.015), (0.1, 0.11), 0.138, (0.09, -0.08), -0.1),  # brow and temples
    (0.315, (0.12, 0.025), (0.094, 0.108), 0.13, (0.07, -0.056), -0.076),  # the crown
]
TOP = (0, 0.03, 0.385)


def hair_face(band, i):
    """Whether face i of a band of the skull is his hair: round the back from the mouth up, at his
    temples above the brow, and all over the crown, leaving his forehead bare for the White Hand."""
    return (band >= 1 and i < 4) or (band == 3 and i in (4, 7))


def h(x, y, z):
    """A point of the head, from HEAD in the head's own (unscaled) measure."""
    return HEAD + HEAD_SCALE * V(x, y, z)


def head(helm=None):
    """His head and mane, built square and upright, then posed with his chest and turned on his neck to
    look down the arrow (head_placed()); with `helm` (his 3★ model's), a helm made on his head."""
    before = set(bpy.context.scene.objects)
    with bone('head'):
        features()
        if helm is not None:
            helm()
    joint('neck', h(0, 0.05, 0.05))  # at the back of his skull, on his bull neck
    joint('crown', h(*TOP))
    for obj in new_objects(before):
        for v in obj.data.vertices:
            v.co = head_placed(v.co)
    before = set(bpy.context.scene.objects)
    mane()
    # The mane: above its split it turns with his head, below it lies on his back with his chest.
    for obj in new_objects(before):
        for v in obj.data.vertices:
            v.co = head_placed(v.co) if v.co.z > MANE_SPLIT else posed(v.co)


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


# The White Hand painted across his face, in the head's measure (x across, z up from under the jaw):
# the palm over his mouth and chin in rows of (z, half-width), the fingers spread up over his eyes and
# brow to his hairline, each from its base to its tip with its half-width there, and the thumb out
# along his right cheek.
PAINT_PALM = [(0.012, 0.078), (0.05, 0.094), (0.1, 0.1), (0.142, 0.094)]
PAINT_FINGERS = [
    ((-0.066, 0.142), (-0.1, 0.27), 0.024, 0.017),
    ((-0.023, 0.142), (-0.036, 0.305), 0.023, 0.018),
    ((0.023, 0.142), (0.031, 0.31), 0.023, 0.018),
    ((0.066, 0.142), (0.096, 0.28), 0.024, 0.017),
]
PAINT_THUMB = ((-0.08, 0.06), (-0.135, 0.125), 0.026, 0.018)
PAINT_LIFT = 0.006  # how far the paint stands proud of his skin


def paint(tris):
    """The White Hand laid on the front of the head (the triangles `tris`)."""

    def at(x, z, lift=PAINT_LIFT):
        p = h(x, 0, z)
        return V(p.x, frontmost(tris, p.x, p.z) - lift, p.z)

    verts, faces = [], []
    rows = []
    for z, half in PAINT_PALM:
        rows.append([len(verts) + k for k in range(4)])
        verts += [at(f * half, z) for f in (-1, -1 / 3, 1 / 3, 1)]
    for upper, lower in pairwise(rows):
        faces += [(lower[k], lower[k + 1], upper[k + 1], upper[k]) for k in range(3)]
    for (bx, bz), (tx, tz), bw, tw in PAINT_FINGERS + [PAINT_THUMB]:
        along = Vector((tx - bx, tz - bz))
        steps = max(2, round(along.length / 0.06))
        across = Vector((-along.y, along.x)).normalized()
        ahead = along.normalized()
        previous = None
        for i in range(steps + 1):
            t = i / steps
            cx, cz = bx + t * along.x, bz + t * along.y
            w = bw + t * (tw - bw)
            if i == steps:
                verts.append(at(cx + 0.4 * w * ahead.x, cz + 0.4 * w * ahead.y))
                faces.append((previous[0], previous[1], len(verts) - 1))
                break
            pair = [len(verts), len(verts) + 1]
            verts += [at(cx - w * across.x, cz - w * across.y), at(cx + w * across.x, cz + w * across.y)]
            if previous:
                faces.append((previous[0], previous[1], pair[1], pair[0]))
            previous = pair
    part('white-hand-face', verts, faces, M['paint'], outward=V(0, -1, 0))


def features():
    rings = []
    for z, side, corner, back, front_corner, front in SKULL:
        ring = [side, corner, (0, back), (-corner[0], corner[1]), (-side[0], side[1]),
                (-front_corner[0], front_corner[1]), (0, front), front_corner]
        rings.append([h(x, y, z) for x, y in ring])
    verts, faces, bands = loft(rings)
    face_mats = [1 if hair_face(b, i % 8) else 0 for i, b in enumerate(bands)]
    faces.append(tuple(range(8)))  # under the jaw
    face_mats.append(0)
    verts.append(h(*TOP))
    last = len(verts) - 9
    faces += [(last + i, last + (i + 1) % 8, len(verts) - 1) for i in range(8)]  # the crown
    face_mats += [1] * 8
    part('skull', verts, faces, [M['skin'], M['hair']], face_mats, inside=h(0, -0.01, 0.18))
    surface = triangles(verts, faces)

    # A heavy shelf of brow, dipping in the middle in a scowl.
    sections = [
        [h(-0.124, -0.05, 0.2), h(-0.124, -0.13, 0.182), h(-0.124, -0.07, 0.156)],
        [h(0, -0.13, 0.196), h(0, -0.205, 0.163), h(0, -0.155, 0.136)],
        [h(0.124, -0.05, 0.2), h(0.124, -0.13, 0.182), h(0.124, -0.07, 0.156)],
    ]
    verts, faces, _ = loft(sections)
    faces += [(0, 1, 2), (6, 7, 8)]
    part('brow', verts, faces, M['skin'], inside=h(0, -0.09, 0.17))
    surface += triangles(verts, faces)

    # A flat, broad nose, painted white with the palm.
    verts = [h(0, -0.156, 0.136), h(0, -0.222, 0.092), h(0.05, -0.166, 0.084), h(-0.05, -0.166, 0.084),
             h(0, -0.18, 0.074)]
    faces = [(0, 2, 1), (0, 1, 3), (2, 4, 1), (4, 3, 1)]
    part('nose', verts, faces, M['paint'], inside=h(0, -0.14, 0.1))

    paint(surface)

    def on(x, z, lift):
        """A point of the head at (x, z) laid `lift` proud of its front, over the paint."""
        p = h(x, 0, z)
        return V(p.x, frontmost(surface, p.x, p.z) - lift, p.z)

    # Slanted eyes under the brow, pale so they show on his dark face.
    for s in (-1, 1):
        outline = ((s * 0.03, 0.125), (s * 0.1, 0.15), (s * 0.07, 0.112))
        part(f'eye-{s}', [on(x, z, 0.012) for x, z in outline], [(0, 1, 2)], M['eyes'], outward=V(0, -1, 0))

    # A wide, grim mouth, turned down at the corners.
    outline = [(0.1, 0.036), (0.042, 0.058), (-0.042, 0.058), (-0.1, 0.036), (-0.042, 0.044),
               (0.042, 0.044)]
    verts = [on(x, z, 0.012) for x, z in outline]
    part('mouth', verts, [(0, 1, 5), (1, 2, 4, 5), (2, 3, 4)], M['mouth'], outward=V(0, -1, 0))
    tusks(on)

    # Small pointed ears, through his mane.
    for s in (-1, 1):
        verts = [h(s * 0.15, -0.02, 0.08), h(s * 0.14, 0.08, 0.1), h(s * 0.14, 0.03, 0.17),
                 h(s * 0.23, 0.12, 0.2)]
        middle = sum(verts, Vector()) / 4
        part(f'ear-{s}', verts, [(0, 2, 3), (2, 1, 3), (1, 0, 3)], M['skin'], inside=middle)


def tusks(on):
    """Tusks from the lower jaw, up past the lip."""
    for s in (-1, 1):
        x = s * 0.09
        base = on(x, 0.03, 0.0)
        y = (base.y - HEAD.y) / HEAD_SCALE
        verts = [h(x - 0.034, y + 0.01, 0.012), h(x + 0.034, y + 0.01, 0.012), h(x, y + 0.05, 0.008),
                 h(x + s * 0.04, y - 0.065, 0.19)]
        middle = sum(verts, Vector()) / 4
        part(f'tusk-{s}', verts, [(0, 1, 3), (1, 2, 3), (2, 0, 3)], M['bone'], inside=middle)


# His mane: a long black fall from the crown down his back to below his shoulder blades, and a lock
# either side from his temples down over the front of his shoulders, each from the head (its top,
# on `head`) down onto his back or chest (on `spine`). Each: its path, and its radii across and deep.
MANE_FALL = ([unleaned(V(0, 0.007, 1.33)), unleaned(V(0, 0.115, 1.215)), unleaned(V(0, 0.225, 1.03)),
              unleaned(V(0, 0.25, 0.86))],
             [(0.1, 0.06), (0.135, 0.065), (0.165, 0.05), (0.15, 0.04)], unleaned(V(0, 0.235, 0.7)))
MANE_LOCK = ([unleaned(V(0.15, -0.075, 1.22)), unleaned(V(0.195, -0.135, 1.05)), unleaned(V(0.19, -0.23, 0.9))],
             [(0.04, 0.04), (0.042, 0.032), (0.036, 0.026)], unleaned(V(0.18, -0.245, 0.79)))
MANE_SPLIT = 1.17  # above this height the mane follows his head


def mane():
    with bone('spine', follows=lambda p: 'head' if p.z > MANE_SPLIT else None):
        points, radii, end = MANE_FALL
        bent_tube('mane', points, radii, M['hair'], n=5, phase=90, side=V(1, 0, 0), end=end)
        # Ragged ends hanging below it.
        for k, x in enumerate((-0.11, 0.0, 0.1)):
            base = [V(x - 0.05, 0.25, 0.83), V(x + 0.05, 0.25, 0.83), V(x, 0.28, 0.84)]
            tip = V(x * 1.2, 0.245, 0.66 + 0.04 * abs(k - 1))
            verts = base + [tip]
            part(f'mane-end-{k}', verts, [(0, 1, 3), (1, 2, 3), (2, 0, 3)], M['hair'],
                 inside=sum(base, Vector()) / 3 + V(0, 0, 0.01))
        for s in (-1, 1):
            points, radii, end = MANE_LOCK
            flip = V(s, 1, 1)
            bent_tube(f'lock-{s}', [p * flip for p in points], radii, M['hair'], n=4, side=V(1, 0, 0),
                      end=end * flip)


# The bow, the arrow and the arms ------------------------------------------------------------------

AIM_YAW = 60  # degrees to his left of straight ahead that the arrow points
ELEVATION = 3  # degrees the arrow points up
CANT = 8  # degrees the top of the bow tips to his right, so the stave clears his face
NOCK_AT = (-0.2, -0.05, -0.01)  # drawn to under the corner of his jaw, below his right ear (head's measure)
DRAW = 0.66  # from the nock forward to the bow
REST = 0.035  # from the middle of the grip up the bow to where the arrow crosses it
BOW_RADIUS = 0.84  # drawn, the stave bends round an arc of this radius

# The stave from the lower tip to the upper: (degrees round the arc from the grip, half-thickness,
# half-width). The tips are points; the band between the middle two rings is the leather grip, and the
# bands either side of it, just clear of his fist, are its ferrules.
STAVE = [(-46, 0, 0), (-36, 0.022, 0.02), (-20, 0.03, 0.027), (-9, 0.038, 0.032), (-5, 0.038, 0.032),
         (5, 0.038, 0.032), (9, 0.038, 0.032), (20, 0.03, 0.027), (36, 0.022, 0.02), (46, 0, 0)]
STRING_END = 44  # degrees round the arc from the grip that the string leaves each limb


def nock():
    return head_placed(HEAD + HEAD_SCALE * V(*NOCK_AT))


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
    return nock() + DRAW * aim - REST * up


def on_stave(degrees):
    """The point of the stave's middle line that many degrees round the arc from the grip, and the
    direction out of the arc there (the bow's back)."""
    aim, up, _ = bow_axes()
    a = math.radians(degrees)
    out = math.sin(a) * up + math.cos(a) * aim
    return grip() - BOW_RADIUS * aim + BOW_RADIUS * out, out


def bow():
    """The bow in his left fist, its string's middle on `string` and the nocked arrow on `arrow`, which
    the bow's clips (../clips.py, Bow) let down, put away and draw again."""
    aim, up, _ = bow_axes()
    at = nock()
    with bone('hand_l', follows=lambda p: 'string' if (p - at).length < 0.02 else None):
        stave(at)
    with bone('arrow'):
        point = nocked(at)
    a = math.radians(STRING_END)
    back = (BOW_RADIUS - 0.012) * math.cos(a) - BOW_RADIUS  # how far back along the arrow the string is
    top = grip() + (BOW_RADIUS - 0.012) * math.sin(a) * up + back * aim  # where it leaves the upper limb
    hold('l', grip(), top, grip() + aim)
    joint('nock', at)
    joint('loose', grip() + REST * up + back * aim)
    joint('arrow_point', point)


def stave(at):
    """Builds the bow and its string, drawn to `at`."""
    aim, up, side = bow_axes()
    rings = []
    for degrees, t, w in STAVE[1:-1]:
        p, out = on_stave(degrees)
        rings.append([p + 0.7 * t * out, p + w * side, p - t * out, p - w * side])
    verts, faces, bands = loft(rings)
    grip_band = len(rings) // 2 - 1
    # The darker back, the faces either side of the first point of each ring; the pale belly; leather
    # round the grip, and its ferrules.
    face_mats = [2 if b == grip_band else 3 if abs(b - grip_band) == 1 else (1 if k % 4 in (0, 3) else 0)
                 for k, b in enumerate(bands)]
    for (degrees, _, _), first in ((STAVE[0], 0), (STAVE[-1], 4 * (len(rings) - 1))):
        verts.append(on_stave(degrees)[0])
        faces += [(first + i, first + (i + 1) % 4, len(verts) - 1) for i in range(4)]
        face_mats += [1, 0, 0, 1]
    path = [on_stave(d)[0] for d, _, _ in STAVE]
    part('bow', verts, faces, [M['yew'], M['yew_back'], M['leather'], M['trim']], face_mats,
         inside=nearest_on_polyline(path))
    for name, degrees in (('upper', STRING_END), ('lower', -STRING_END)):
        p, out = on_stave(degrees)
        tube(f'string-{name}', p - 0.012 * out, at, [(0, 0.006), (1, 0.006)], M['feather'], n=3)


def nocked(at):
    """The black arrow, drawn to the head, an iron head past the bow and grey fletching. Returns its
    point."""
    aim, up, side = bow_axes()
    head = at + (DRAW + 0.035) * aim
    tube('arrow', at - 0.015 * aim, head, [(0, 0.01), (1, 0.01)], M['shaft'], n=3)
    ring = [head + 0.026 * side, head + 0.01 * up, head - 0.026 * side, head - 0.01 * up]
    verts = ring + [head + 0.09 * aim, head - 0.015 * aim]
    faces = [(i, (i + 1) % 4, 4) for i in range(4)] + [(i, (i + 1) % 4, 5) for i in range(4)]
    part('arrowhead', verts, faces, M['iron'], inside=head + 0.02 * aim)
    a, b = at + 0.02 * aim, at + 0.12 * aim
    verts = [a, b, b + 0.03 * up - 0.012 * aim, a + 0.034 * up, b - 0.03 * up - 0.012 * aim, a - 0.034 * up]
    part('vane', verts, [(0, 1, 2, 3), (0, 5, 4, 1)], M['feather'])
    return head + 0.09 * aim


# The quiver hangs at his right hip, outside the tabard, tipped back.
QUIVER_TOP, QUIVER_FOOT = V(-0.3, -0.03, 0.86), V(-0.31, 0.08, 0.46)


def quiver():
    with bone('hips'):
        arrows()
    # Where a fresh arrow is drawn from, and a loosed one put away (../clips.py, Bow).
    joint('quiver_mouth', posed(QUIVER_TOP))
    joint('quiver_foot', posed(QUIVER_FOOT))


def arrows():
    top, foot = posed(QUIVER_TOP), posed(QUIVER_FOOT)
    along = (top - foot).normalized()
    tube('quiver', foot, top, [(0, 0.045), (0.85, 0.052), (1, 0.054)], [M['leather'], M['trim']], [0, 1], n=6)
    ring = segment(foot, top, [(0, 0.045)], 6)[0]
    part('quiver-foot', ring + [foot - 0.03 * along], [(i, (i + 1) % 6, 6) for i in range(6)], M['leather'],
         inside=foot)
    # Grey fletching standing out of its mouth.
    across, other = frame(along)
    for k, (du, dv) in enumerate([(0.018, 0.008), (-0.016, -0.012)]):
        base = top + du * across + dv * other - 0.02 * along
        verts = [base, base + 0.05 * along + 0.022 * across, base + 0.13 * along, base + 0.05 * along - 0.022 * across]
        part(f'fletching-{k}', verts, [(0, 1, 2, 3)], M['feather'])


UPPER_ARM, FOREARM = 0.3, 0.29  # long arms, as orcs have
SHOULDER = V(0.3, 0.04, 0.94)  # his left shoulder joint, upright and square; the right mirrors it


def arm(side, shoulder, fist, pole, fist_up):
    """An arm from the shoulder to a fist at `fist`, its elbow bent towards `pole`."""
    s = side[0]
    reach = (fist - shoulder).normalized()
    elbow = bend(shoulder, fist - 0.06 * reach, UPPER_ARM, FOREARM, pole)
    wrist = fist - 0.04 * (fist - elbow).normalized()  # inside the fist, which hides the bracer's end
    with bone(f'upper_arm_{s}'):
        tube(f'upper-arm-{side}', shoulder, elbow, [(-0.1, 0.09), (1.08, 0.074)], M['skin'])
    with bone(f'forearm_{s}'):
        tube(f'forearm-{side}', elbow, wrist, [(-0.12, 0.072), (0.35, 0.084), (1.0, 0.058)],
             [M['skin'], M['iron']], [0, 1])
    ahead = (fist - elbow).normalized()
    up = (Vector(fist_up) - Vector(fist_up).dot(ahead) * ahead).normalized()
    with bone(f'hand_{s}'):
        box(f'fist-{side}', fist, [ahead, up, ahead.cross(up)], (0.056, 0.062, 0.062), M['skin'], 0.85)
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', elbow)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', fist)


def arms():
    aim, up, _ = bow_axes()
    right_of_aim = aim.cross(V(0, 0, 1)).normalized()
    left, right = posed(SHOULDER), posed(V(-SHOULDER.x, SHOULDER.y, SHOULDER.z))
    # The bow arm held out nearly straight, the elbow turned down and out of the string's way.
    arm('left', left, grip(), (left + grip()) / 2 + V(0.12, 0.08, -0.3), up)
    # The drawing hand hooked on the string at his jaw, the elbow drawn back high behind the arrow.
    fist = nock() - 0.03 * aim + 0.03 * right_of_aim - 0.01 * up
    arm('right', right, fist, nock() - 0.4 * aim + V(0, 0, 0.15), up)


# His clips (../clips.py) --------------------------------------------------------------------------

SHOUT = 4  # the frame his rallying shout is at its height, as keyed


def shout(rig, seconds=0.8):
    """Bred for war, a rallying shout: the string let down and the bow swung low as he gathers himself,
    then flung up high in his bow hand, his drawing fist thrust up after it, his chest out and his head
    thrown back as he bellows, at its height on frame SHOUT; held as he roars, and brought down to the
    draw again, the arrow kept in his fingers throughout. Timed to his ability's wind-up as a style's
    cast is (timed())."""
    b = Body(rig, 'l')
    w = Bow(rig, 'l')
    n = frames_for(seconds)
    leg = b.leg
    k = Keys(lag={'head': 1})
    k.key(0, **b.still())
    k.key(0, **w.swung(-25, 0.0, 0.04), **b.arm('r', b.wrist('r', 0.05, 0.12, -0.18)), spine=V(8, 0, b.yaw(-4)),
          head=V(8, 0, 0), hips_at=V(0, 0, -0.06 * leg))
    k.key(2, 'smooth', **w.swung(10, 0.0, 0.0), spine=V(0, 0, 0), head=V(0, 0, 0))
    k.key(SHOUT, 'out', **w.swung(62, 0.04, 0.0), **b.arm('r', b.near(0.3, -0.25, 0.85, 'r'), None, (0.9, 0.2, -0.3)),
          spine=V(-14, 0, b.yaw(6)), head=V(-30, 0, 0), hips_at=V(0, 0.01 * leg, 0.01 * leg))
    k.key(SHOUT + 8, 'smooth', **w.swung(58, 0.03, 0.0), **b.arm('r', b.near(0.28, -0.22, 0.8, 'r')),
          spine=V(-12, 0, b.yaw(5)), head=V(-26, 0, 0))
    k.key(n - 6, 'smooth', **w.swung(20, 0.0, 0.0), **b.arm('r', b.wrist('r', 0.05, 0.1, 0.1)), spine=V(-3, 0, 0),
          head=V(-6, 0, 0), hips_at=V(0, 0, -0.02 * leg))
    k.key(n, **b.still())
    slack = Keys().key(0, s=0.0).key(2, 'out', s=1.0).key(n - 5, s=1.0).key(n, 'in', s=0.0)

    def posed_shout(f):
        ch = k(f)
        w.strung(ch, slack.value('s', f))
        w.in_hand(ch)
        return ch

    return timed(rig, 'cast', Clip(n, posed_shout, marks={'height': SHOUT}))


CLIPS = fit({
    'move': ('run', {'hand': 'l', 'seconds': 0.43, 'heavy': 0.7, 'stride': 0.3, 'lift': 0.25, 'lean': 6.0,
                     'carry': 'steady'}),
    'attack': ('shot', {'drawn': True, 'quiver': 'hip', 'wide': 0.3}),
    'cast': shout,
    'stun': ('dazed', {'hand': 'l', 'low': 0.8, 'droop': 0.5, 'off_back': 0.0}),
    'death': ('knees', {'hand': 'l', 'dropped': True}),
}, bow='l')
BONES = {'string': ('hand_l', 'nock', 'loose'), 'arrow': ('hand_l', 'nock', 'arrow_point')}


def build(horn=None, helm=None):
    """Makes him in a fresh scene, every part bound to its bone and his joints marked, and returns
    the rig to finish() him with. His 2★ model (ugluk-2.py) passes its war-horn as `horn`, a function
    that makes it and its baldric on his upright body, before he turns into the draw; his 3★ model
    (ugluk-3.py) passes his helm as `helm`, made on his head as it is built."""
    reset()
    make_materials()
    legs()
    before = set(bpy.context.scene.objects)
    torso()
    tabard()
    belt()
    for s in (-1, 1):
        pauldron(s)
    if horn is not None:
        horn()
    pose(new_objects(before))
    head(helm)
    quiver()
    bow()
    arms()
    return Rig(bones=BONES, clips=CLIPS)


def main():
    finish('ugluk', rig=build())


if __name__ == '__main__':
    main()
