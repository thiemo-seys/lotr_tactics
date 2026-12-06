"""The Olog-hai: a troll of Mordor, a Large Guardian, in the Faceted style (docs/viewer-spec.md section 4).

After the books, where Sauron bred them in the south of Mirkwood and the borders of Mordor: trolls
"of greater size and power", as strong and cunning as they were fierce, who did not fade in the Sun,
and who came to the Black Gate "clad in mail" with "round shields, huge and black" (The Return of the
King, V 10). A hulking biped about 2.3 tall, on the Cave Troll's pattern (cave-troll.py) and built at
full size as Treebeard is (treebeard.py, the Large pattern): short, thick legs on great flat feet, a
massive chest and a hump of shoulder over a head thrust out low, but straighter-backed than the cave
troll, a soldier of the Dark Tower. Its hide is a dark stony grey, faceted in darker scales, as if
"made of stone". It is armoured: a breastplate of black iron over its chest, a riveted gorget round its
neck, iron pauldrons over its shoulders and an iron cap with a nose-guard on its skull. In its right
hand it holds a war-hammer of black iron upright, and on its left forearm is strapped a great round
shield, which leaves that hand free to seize.

Its livery, Mordor's (packages/client/src/livery.json): the face of its round shield, seen from in
front and from either side, a loincloth hanging before and behind from its belt, and a ragged cloth
over its hump and down its back, seen from above and behind. Its fittings, the gorget's rivets, the
shield's boss and the hammer's bands, use `trim`, which the client colours iron, silver or gold by
star level (docs/viewer-spec.md section 4, "Star levels").

It is rigged as a Large figure (../rig.py, Rig(kind='large')) with the 16 bones, as the Cave Troll is:
its legs bend at the knee where the thigh runs on inside the shin, its body at the waist where the
upper body runs on inside the lower, and its arms at the elbow. The shield is bound to its left
forearm, and bound to the hand, so fit() keeps it in the hex with the hand. Its attack is an overhand
blow of the hammer brought down onto the foe ahead (hammer_blow()), as Sauron's mace is (smash with
`onto`), but kept closer in, as a troll's broad shoulders and long arms need. Its cast, Troll's grip (seize the farthest enemy
within 3 hexes and drag it next to it, then smash it), is its own (grip()): the free left hand thrust
far out ahead to seize, clutching at the release, hauled back to its chest, and the hammer brought
down on what it has dragged in. Its idle and victory are its own (../character/olog_hai.py; ../README.md,
Idle and victory). Its 2★ model is olog-hai-2.py, and its 3★ model olog-hai-3.py.

    blender --background --factory-startup --python-exit-code 1 --python olog-hai.py [-- <out.glb>]

Coordinates are Blender's: z up, the model faces -Y, so its right hand is at -X.
"""

import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from clips import BLOW, Body, Keys, arc, fit, frames_for, timed  # noqa: E402
from kit import (  # noqa: E402
    EYES,
    LARGE_BUDGET,
    V,
    bone,
    box,
    cone,
    ellipse,
    finish,
    loft,
    material,
    nearest_on_line,
    nearest_on_polyline,
    part,
    reset,
    segment,
    team_material,
    trim_material,
    tube,
)
from rig import Clip, Rig, hold, joint  # noqa: E402

# The troll's own colours (sRGB); the rest come from the kit.
HIDE = 0x5C5850  # a dark stony grey hide...
SCALES = 0x47443F  # ...in darker scales
BELLY = 0x736D63  # its belly, a paler stone
NAILS = 0x2A2724  # its feet's soles and its nails, horn-dark
BONE = 0xC9BC94  # its tusks
GLOW = 0xD0612C  # small eyes of a dull red fire
IRON = 0x26282C  # its armour, black iron, a dark grey so its facets still show
WOOD = 0x4A3826  # its hammer's haft, dark wood
LEATHER_BELT = 0x3E3024  # its belt

M = {}  # materials by name, made once the scene is reset

SCALE = 1.04  # its size, from the measure in which it is built


def make_materials():
    M.update(
        team=team_material(),
        hide=material('hide', HIDE, roughness=0.9),
        scales=material('scales', SCALES, roughness=0.85),
        belly=material('belly', BELLY, roughness=0.9),
        nails=material('nails', NAILS, roughness=0.8),
        bone=material('bone', BONE, roughness=0.7),
        eyes=material('eyes', GLOW, roughness=0.5),
        mouth=material('mouth', EYES, roughness=0.6),
        iron=material('iron', IRON, roughness=0.55, metallic=0.15),
        wood=material('wood', WOOD, roughness=0.9),
        leather=material('leather', LEATHER_BELT, roughness=0.85),
        trim=trim_material(),  # the gorget's rivets, the shield's boss and the hammer's bands
    )


def new_objects(before):
    return [o for o in bpy.context.scene.objects if o not in before]


def scaly(faces, n, belly=None):
    """Material indexes for the faces of a lofted tube of n sides: hide and scales in a checker, so the
    facets read as scales, and the faces `belly` picks (by face index in its band and band) pale."""
    out = []
    for f in range(len(faces)):
        i, band = f % n, f // n
        out.append(2 if belly and belly(i, band) else (i + band) % 2)
    return out


# The stoop ----------------------------------------------------------------------------------------
#
# The body is built upright and bent by hunched(): it leans forward about its hips, and above the
# middle of its back its shoulders curl further, so its hump rises over a head thrust out low.

PIVOT = V(0, 0.02, 0.95)  # the hips
LEAN = 10  # degrees the body above the hips leans forward
MID = V(0, 0.03, 1.38)  # the middle of its back
CURL = 14  # further degrees its shoulders curl forward over it
CURL_SPAN = 0.3  # the height over which the curl comes in


def hunched(p):
    """Where a point of the upright body is once it stoops."""
    p = Vector(p)
    t = min(max((p.z - MID.z) / CURL_SPAN, 0.0), 1.0)
    if t > 0:
        p = MID + Matrix.Rotation(math.radians(CURL * t), 3, 'X') @ (p - MID)
    return PIVOT + Matrix.Rotation(math.radians(LEAN), 3, 'X') @ (p - PIVOT)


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


# Feet and legs ------------------------------------------------------------------------------------

# Short, thick legs planted wide, the left foot a little forward; the knees a little forward of the
# line from hip to ankle, so they bend forward.
LEGS = [  # side, hip, knee, ankle, the foot's yaw (degrees, turned out)
    ('right', V(-0.21, 0.04, 0.9), V(-0.29, -0.06, 0.5), V(-0.31, 0.06, 0.15), -10),
    ('left', V(0.21, 0.0, 0.9), V(0.29, -0.12, 0.5), V(0.31, -0.02, 0.15), 10),
]
KNEE_OVERLAP = 0.07  # how far the thigh runs on past the knee, and the shin starts above it

# A great flat foot without toes, round its own centre under the ankle: z, centre y, half-width and
# half-length of each ring, blunt and rounded at the front.
FOOT = [(0.0, -0.07, 0.15, 0.25), (0.08, -0.06, 0.15, 0.24), (0.19, 0.0, 0.11, 0.13)]


def foot(side, ankle, yaw):
    turn = Matrix.Rotation(math.radians(yaw), 3, 'Z')
    at = V(ankle.x, ankle.y, 0)
    rings = [[at + turn @ p for p in ellipse(0, cy, z, rx, ry, 8, 22.5)] for z, cy, rx, ry in FOOT]
    verts, faces, bands = loft(rings)
    face_mats = [0 if b == 0 else 1 + (f % 2) for f, b in enumerate(bands)]  # the sole's rim horn-dark
    verts.append(at + V(0, 0, 0.0) + turn @ V(0, -0.07, 0))
    faces += [(i, (i + 1) % 8, len(verts) - 1) for i in range(8)]  # the sole
    face_mats += [0] * 8
    part(f'foot-{side}', verts, faces, [M['nails'], M['hide'], M['scales']], face_mats,
         inside=at + V(0, -0.04, 0.08))
    joint(f'toe_{side[0]}', at + turn @ V(0, -0.3, 0.04))


def legs():
    for side, hip, knee, ankle, yaw in LEGS:
        s = side[0]
        past = knee + KNEE_OVERLAP * (ankle - knee).normalized()
        above = knee + KNEE_OVERLAP * (hip - knee).normalized()
        calf = knee.lerp(ankle, 0.35) + V(0, 0.03, 0)
        with bone(f'thigh_{s}'):
            stations = segment(hip, past, [(0, 0.19), (0.55, 0.175), (1, 0.15)], 6, 30)
            verts, faces, _ = loft(stations)
            part(f'thigh-{side}', verts, faces, [M['hide'], M['scales']], scaly(faces, 6),
                 inside=nearest_on_line(hip, past))
        with bone(f'shin_{s}'):
            rings = [segment(above, calf, [(0, 0.135)], 6, 30)[0], segment(above, calf, [(1, 0.15)], 6, 30)[0],
                     segment(calf, ankle, [(1, 0.12)], 6, 30)[0]]
            verts, faces, _ = loft(rings)
            part(f'shin-{side}', verts, faces, [M['hide'], M['scales']], scaly(faces, 6, lambda i, b: False),
                 inside=nearest_on_polyline([above, calf, ankle]))
        with bone(f'foot_{s}'):
            foot(side, ankle, yaw)
        joint(f'hip_{s}', hip)
        joint(f'knee_{s}', knee)
        joint(f'ankle_{s}', ankle)


# The body ------------------------------------------------------------------------------------------

# Built upright, rings of ten round it: z, half-width, half-depth and centre y. It bends at the waist
# in two pieces: the lower body on the hips, from the fork of the legs past the belt to WAIST_TOP, and
# the upper body on the spine, from a ring inside it (WAIST_INSIDE) up to its neck.
BODY = [
    (0.8, 0.26, 0.2, 0.02),  # the fork of the legs
    (0.97, 0.4, 0.3, 0.01),  # hips
    (1.12, 0.45, 0.37, -0.04),  # the belly, round, over the belt
    (1.38, 0.44, 0.35, -0.02),  # the chest
    (1.58, 0.42, 0.31, 0.03),  # the shoulders
    (1.73, 0.34, 0.27, 0.06),  # the hump
    (1.84, 0.2, 0.18, 0.02),  # the neck
]
WAIST_TOP = 1.26
WAIST_INSIDE = (1.08, 0.41, 0.33, -0.03)
SIDES = 10
PELVIS, WAIST, NECK = V(0, 0.02, 0.95), V(0, 0.1, 1.2), V(0, 0.03, 1.82)


def ring(z, rx, ry, cy):
    return ellipse(0, cy, z, rx, ry, SIDES, 18)


def at_height(z):
    """The BODY row at height z, between the rows either side."""
    for a, b in zip(BODY, BODY[1:]):
        if a[0] <= z <= b[0]:
            t = (z - a[0]) / (b[0] - a[0])
            return tuple(p + t * (q - p) for p, q in zip(a, b))
    raise ValueError(f'no body at z = {z}')


def front(i):
    """Whether face i of a ring of SIDES faces the front, from 18 degrees round from its left."""
    a = 18 + 36 * (i + 0.5)
    return 220 < a < 320


def breast(i):
    """Whether face i of a ring of SIDES is under the breastplate, which comes round to its sides."""
    a = 18 + 36 * (i + 0.5)
    return 190 < a < 350


def body():
    def inside(c):
        return V(0, 0.0, min(max(c.z, 0.9), 1.75))

    lower = [ring(*BODY[0]), ring(*BODY[1]), ring(*BODY[2]), ring(*at_height(WAIST_TOP))]
    verts, faces, _ = loft(lower)
    face_mats = scaly(faces, SIDES, lambda i, b: b >= 1 and front(i))
    verts.append(V(0, 0.02, 0.84))
    faces += [(i, (i + 1) % SIDES, len(verts) - 1) for i in range(SIDES)]  # closed between the legs
    face_mats += [0] * SIDES
    with bone('hips'):
        part('body-lower', verts, faces, [M['hide'], M['scales'], M['belly']], face_mats, inside=inside)
        # A broad leather belt round under the belly.
        belt = [ring(z, rx * k, ry * k, cy) for z, rx, ry, cy, k in
                ((1.02, *at_height(1.02)[1:], 1.04), (1.08, *at_height(1.08)[1:], 1.04))]
        verts, faces, _ = loft(belt)
        part('belt', verts, faces, M['leather'], inside=inside)
    upper = [ring(*WAIST_INSIDE)] + [ring(*row) for row in BODY[3:]]
    verts, faces, _ = loft(upper)
    # A breastplate of black iron over the front of its chest, up to its shoulders.
    face_mats = [3 if b < 2 and breast(f % SIDES) else m
                 for f, (b, m) in enumerate(zip((f // SIDES for f in range(len(faces))), scaly(faces, SIDES)))]
    with bone('spine'):
        part('body-upper', verts, faces, [M['hide'], M['scales'], M['belly'], M['iron']], face_mats, inside=inside)
    joint('pelvis', PELVIS)
    joint('waist', WAIST)
    joint('neck', NECK)


def loincloth():
    """A ragged loincloth of the team colour, hanging from its belt before and behind, on the
    hips."""
    for name, y, sign, drop in (('loincloth-front', -0.35, -1, 0.48), ('loincloth-back', 0.33, 1, 0.42)):
        top = 1.05
        width = 0.2
        verts = [V(-width, y, top), V(width, y, top),
                 V(-0.9 * width, y + sign * 0.06, top - 0.5 * drop), V(0.9 * width, y + sign * 0.06, top - 0.5 * drop),
                 V(-0.8 * width, y + sign * 0.08, top - drop), V(0.0, y + sign * 0.09, top - drop - 0.06),
                 V(0.8 * width, y + sign * 0.08, top - drop), V(-0.35 * width, y + sign * 0.085, top - drop + 0.06),
                 V(0.4 * width, y + sign * 0.085, top - drop + 0.04)]
        faces = [(0, 1, 3, 2), (2, 7, 4), (2, 3, 8, 7), (7, 8, 5), (3, 6, 8)]
        with bone('hips'):
            part(name, verts, faces, M['team'], outward=V(0, sign, 0))


def back_rag():
    """A ragged cloth of the team colour tied at the collar and hanging over the hump and down the back,
    in points, on the spine."""
    rows = []
    for z, grow in ((1.8, 0.06), (1.68, 0.05), (1.52, 0.05), (1.38, 0.05)):
        _, rx, ry, cy = at_height(z)
        rows.append([V((rx + grow) * math.cos(math.radians(a)), cy + (ry + grow) * math.sin(math.radians(a)), z)
                     for a in (5, 40, 75, 105, 140, 175)])
    verts, faces, _ = loft(rows, closed=False)
    width = len(rows[0])
    last = (len(rows) - 1) * width
    for i, drop in zip(range(width - 1), (0.12, 0.2, 0.15, 0.22, 0.13)):  # dags from the hem
        a, b = last + i, last + i + 1
        verts.append((verts[a] + verts[b]) / 2 + V(0, 0.03, -drop))
        faces.append((a, b, len(verts) - 1))
    with bone('spine'):
        part('back-rag', verts, faces, M['team'], inside=lambda c: V(0, 0.0, min(c.z, 1.75) - 0.1))


def collar():
    """A gorget of black iron riveted round its neck, over the top of its breastplate."""
    rings = [ring(z, 0.28, 0.26, 0.03) for z in (1.75, 1.87)]
    verts, faces, _ = loft(rings)
    with bone('spine'):
        part('gorget', verts, faces, M['iron'], inside=lambda c: V(0, 0.03, c.z))
        for k, a in enumerate((215, 270, 325)):  # rivets
            p = V(0.285 * math.cos(math.radians(a)), 0.03 + 0.265 * math.sin(math.radians(a)), 1.81)
            out = V(math.cos(math.radians(a)), math.sin(math.radians(a)), 0)
            cone(f'rivet-{k}', p, p + 0.03 * out, 0.025, M['trim'], n=4, back=None)


# The head ------------------------------------------------------------------------------------------

HEAD_SCALE = 1.15  # drawn a little big, as every head is, so it reads at game size

# The skull in rings from under the jaw up: the height above the head's origin, then the left half as
# (x, y): the side, the back corner, the back, the front corner and the front. The jaw is broad and
# jutting, the brow a heavy shelf, the crown low and sloping back.
SKULL = [
    (0.0, (0.15, 0.0), (0.1, 0.09), 0.1, (0.14, -0.16), -0.2),  # under the jaw
    (0.1, (0.17, 0.02), (0.13, 0.12), 0.15, (0.15, -0.15), -0.2),  # the mouth
    (0.2, (0.16, 0.03), (0.12, 0.14), 0.17, (0.12, -0.11), -0.15),  # the cheeks, under the eyes
    (0.27, (0.14, 0.04), (0.11, 0.14), 0.16, (0.12, -0.12), -0.16),  # the brow, a shelf
    (0.35, (0.1, 0.05), (0.08, 0.12), 0.13, (0.07, -0.04), -0.05),  # the crown, low
]
CROWN = (0, 0.05, 0.39)


def head_origin():
    """The middle of the underside of its jaw, thrust out low before its hump."""
    return hunched(NECK) + V(0, -0.13, -0.1)


def h(x, y, z):
    return head_origin() + HEAD_SCALE * V(x, y, z)


def head():
    with bone('head'):
        skull()
        features()
        helm()
    joint('crown', h(*CROWN))


def skull():
    rings = []
    for z, side, corner, back, front_corner, front_y in SKULL:
        points = [side, corner, (0, back), (-corner[0], corner[1]), (-side[0], side[1]),
                  (-front_corner[0], front_corner[1]), (0, front_y), front_corner]
        rings.append([h(x, y, z) for x, y in points])
    verts, faces, bands = loft(rings)
    face_mats = [1 if (f % 8 + b) % 2 else 0 for f, b in enumerate(bands)]
    faces.append(tuple(range(8)))
    face_mats.append(0)
    verts.append(h(*CROWN))
    last = (len(rings) - 1) * 8
    faces += [(last + i, last + (i + 1) % 8, len(verts) - 1) for i in range(8)]
    face_mats += [1 if i % 2 else 0 for i in range(8)]
    part('skull', verts, faces, [M['hide'], M['scales']], face_mats, inside=h(0, 0.0, 0.18))


# Its iron cap, over the brow and crown of its skull, with a nose-guard down before its nose: its rim
# and its crown as rings of the skull's (SKULL), each grown by a share outwards from the skull's middle.
HELM = [(3, 0.255, 1.12), (4, 0.36, 1.2)]  # a SKULL row, the height it stands at, and how much it grows
HELM_TOP = (0, 0.04, 0.45)


def helm():
    rings = []
    for row, z, grow in HELM:
        _, side, corner, back, front_corner, front_y = SKULL[row]
        points = [side, corner, (0, back), (-corner[0], corner[1]), (-side[0], side[1]),
                  (-front_corner[0], front_corner[1]), (0, front_y), front_corner]
        rings.append([h(grow * x, 0.02 + grow * (y - 0.02), z) for x, y in points])
    verts, faces, _ = loft(rings)
    verts.append(h(*HELM_TOP))
    faces += [(8 + i, 8 + (i + 1) % 8, len(verts) - 1) for i in range(8)]
    part('helm', verts, faces, M['iron'], inside=h(0, 0.0, 0.25))
    # The nose-guard, a bar of iron down from the brow before the nose.
    verts = [h(-0.025, -0.2, 0.27), h(0.025, -0.2, 0.27), h(0.02, -0.215, 0.16), h(-0.02, -0.215, 0.16)]
    part('nose-guard', verts, [(0, 1, 2, 3)], M['iron'], outward=V(0, -1, 0))


def features():
    # Small dull eyes deep under the brow.
    for s in (-1, 1):
        verts = [h(s * 0.035, -0.135, 0.235), h(s * 0.1, -0.12, 0.25), h(s * 0.085, -0.123, 0.215)]
        part(f'eye-{s}', verts, [(0, 1, 2)], M['eyes'], outward=V(0, -1, 0))
    # A broad flat nose.
    verts = [h(0, -0.15, 0.24), h(0, -0.2, 0.17), h(0.055, -0.155, 0.15), h(-0.055, -0.155, 0.15),
             h(0, -0.165, 0.135)]
    part('nose', verts, [(0, 2, 1), (0, 1, 3), (2, 4, 1), (4, 3, 1)], M['hide'], inside=h(0, -0.13, 0.17))
    # A wide mouth, a dark slit across the jutting jaw.
    verts = [h(0.12, -0.172, 0.08), h(0.04, -0.205, 0.095), h(-0.04, -0.205, 0.095), h(-0.12, -0.172, 0.08),
             h(-0.04, -0.205, 0.07), h(0.04, -0.205, 0.07)]
    part('mouth', verts, [(0, 1, 5), (1, 2, 4, 5), (2, 3, 4)], M['mouth'], outward=V(0, -1, 0))
    # Tusks from the underbite, up past the lip.
    for s in (-1, 1):
        x = s * 0.09
        verts = [h(x - 0.025, -0.19, 0.04), h(x + 0.025, -0.19, 0.04), h(x, -0.16, 0.04),
                 h(x + s * 0.02, -0.215, 0.15)]
        part(f'tusk-{s}', verts, [(0, 1, 3), (1, 2, 3), (2, 0, 3)], M['bone'], inside=h(x, -0.18, 0.06))
    # Small pointed ears, swept back.
    for s in (-1, 1):
        verts = [h(s * 0.15, -0.02, 0.18), h(s * 0.15, 0.06, 0.2), h(s * 0.14, 0.02, 0.27),
                 h(s * 0.24, 0.12, 0.27)]
        part(f'ear-{s}', verts, [(0, 2, 3), (2, 1, 3), (1, 0, 3)], M['hide'], inside=h(s * 0.12, 0.02, 0.21))


# Arms, shield and hammer ---------------------------------------------------------------------------

SHOULDERS = {s: hunched(V(s * 0.41, 0.05, 1.64)) for s in (-1, 1)}  # its left (+X) and right
UPPER_ARM, FOREARM = 0.44, 0.42  # long arms, as trolls have

# The hammer, held upright in the right fist low by its right hip, its head over its shoulder.
R_FIST = V(-0.44, -0.34, 1.0)
HAFT = V(-0.04, -0.1, 1).normalized()
BUTT_AT, HEAD_AT, END_AT = -0.13, 0.62, 0.72  # the butt, the middle of the head, and the haft's top
HEAD_FACE = V(0, -1, 0)  # the way its striking face points, as it rests

# The shield, strapped on the left forearm, held across before its belly: the fist before its middle,
# the elbow out to its left and forward.
L_FIST = V(0.02, -0.56, 1.1)
L_ELBOW_POLE = V(0.9, -0.3, 1.1)
SHIELD_RADIUS = 0.28
SHIELD_OUT = 0.11  # how far before the forearm the shield's face stands
SHIELD_SIDES = 10


def arm(side, fist, pole, across, scutes=True):
    """An arm from its shoulder to a fist at `fist`, the elbow bent towards `pole`, the fist's flat
    turned towards `across`; returns its elbow and wrist."""
    s = 'l' if side == 'left' else 'r'
    shoulder = SHOULDERS[1 if s == 'l' else -1]
    reach = (fist - shoulder).normalized()
    elbow = bend(shoulder, fist - 0.08 * reach, UPPER_ARM, FOREARM, pole)
    wrist = fist - 0.08 * (fist - elbow).normalized()
    past = elbow + 0.06 * (wrist - elbow).normalized()
    above = elbow + 0.06 * (shoulder - elbow).normalized()
    with bone(f'upper_arm_{s}'):
        verts, faces, _ = loft(segment(shoulder, past, [(-0.1, 0.15), (0.5, 0.14), (1, 0.12)], 6, 30))
        part(f'upper-arm-{side}', verts, faces, [M['hide'], M['scales']], scaly(faces, 6),
             inside=nearest_on_line(shoulder, past))
        pauldron(side, shoulder)
    with bone(f'forearm_{s}'):
        verts, faces, _ = loft(segment(above, wrist, [(0, 0.11), (0.45, 0.145), (1, 0.115)], 6, 30))
        part(f'forearm-{side}', verts, faces, [M['hide'], M['scales']], scaly(faces, 6),
             inside=nearest_on_line(above, wrist))
        if scutes:  # bony scales raised along the outside of the forearm
            along = (wrist - above).normalized()
            out = V(1 if s == 'l' else -1, 0.3, 0.4)
            out = (out - out.dot(along) * along).normalized()
            for k, t in enumerate((0.3, 0.7)):
                base = above.lerp(wrist, t) + (0.12 + 0.025 * math.sin(math.pi * t)) * out
                cone(f'forearm-scute-{side}-{k}', base - 0.02 * out, base + 0.06 * out - 0.03 * along, 0.035,
                     M['scales'], n=4, back=None)
    ahead = (fist - elbow).normalized()
    flat = (across - across.dot(ahead) * ahead).normalized()
    with bone(f'hand_{s}'):
        box(f'fist-{side}', fist, [ahead, flat, ahead.cross(flat)], (0.1, 0.1, 0.095), M['hide'], 0.85)
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', elbow)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', fist + 0.04 * ahead)
    return elbow, wrist


def pauldron(side, shoulder):
    """A curved plate of black iron over the shoulder, from before it round to behind, on the upper
    arm, with a rivet of trim at its crown."""
    s = 1 if side == 'left' else -1
    rows = []
    for down, r in ((0, 0.17), (40, 0.18), (75, 0.185)):  # from its crown out and down the outside
        d = math.radians(down)
        row = []
        for sweep in (-60, -20, 20, 60):  # from in front of the shoulder round to behind it
            w = math.radians(sweep)
            p = V(s * math.sin(d), 0, math.cos(d))
            p = Matrix.Rotation(w, 3, 'X') @ p
            row.append(shoulder + V(0, 0, 0.03) + r * p)
        rows.append(row)
    verts, faces, _ = loft(rows, closed=False)
    part(f'pauldron-{side}', verts, faces, M['iron'], inside=shoulder)
    top = shoulder + V(s * 0.05, 0, 0.2)
    cone(f'pauldron-rivet-{side}', top, top + V(s * 0.02, 0, 0.035), 0.028, M['trim'], n=4, back=None)


def shield(elbow, wrist):
    """A great round shield of black iron, its face of the team colour with an iron rim and a boss of
    trim, strapped on the left forearm, facing out before it; returns its centre, the way it faces and
    its up."""
    along = (wrist - elbow).normalized()
    face = V(0.15, -1, 0.05)
    face = (face - face.dot(along) * along).normalized()
    up = face.cross(along).normalized()
    if up.z < 0:
        up = -up
    centre = elbow.lerp(wrist, 0.5) + SHIELD_OUT * face

    def disc(r, ahead):
        return [centre + ahead * face + r * (math.cos(a) * along + math.sin(a) * up)
                for a in (math.tau * (i + 0.5) / SHIELD_SIDES for i in range(SHIELD_SIDES))]

    n = SHIELD_SIDES
    # Its face, a shallow cone of the team colour, inside an iron rim turned back to the forearm.
    face_ring = disc(SHIELD_RADIUS - 0.04, 0.03)
    verts = face_ring + [centre + 0.05 * face]
    part('shield-face', verts, [(i, (i + 1) % n, n) for i in range(n)], M['team'], outward=face)
    rim = [disc(SHIELD_RADIUS - 0.04, 0.03), disc(SHIELD_RADIUS, 0.0), disc(SHIELD_RADIUS - 0.02, -0.05)]
    verts, faces, _ = loft(rim)
    verts.append(centre - 0.03 * face)
    last = 2 * n
    faces += [(last + i, last + (i + 1) % n, len(verts) - 1) for i in range(n)]  # its back
    part('shield-rim', verts, faces, M['iron'], inside=centre)
    boss = centre + 0.05 * face
    cone('shield-boss', boss - 0.01 * face, boss + 0.08 * face, 0.08, M['trim'], n=6, back=None)
    return centre, face, up


def hammer():
    """A war-hammer of black iron on a haft of dark wood, banded below its head and with a spike behind
    it; on the right hand, which holds it low on the haft."""
    butt, top = R_FIST + BUTT_AT * HAFT, R_FIST + END_AT * HAFT
    tube('haft', butt, top, [(0, 0.04), (0.5, 0.045), (1, 0.045)], M['wood'], n=6)
    face = (HEAD_FACE - HEAD_FACE.dot(HAFT) * HAFT).normalized()
    side = HAFT.cross(face)
    centre = R_FIST + HEAD_AT * HAFT
    # Its head: a block across the haft, striking face forward, and a spike out behind it.
    box('hammer-head', centre + 0.04 * face, [face, side, HAFT], (0.16, 0.11, 0.12), M['iron'], 0.9)
    cone('hammer-spike', centre - 0.1 * face, centre - 0.28 * face, 0.07, M['iron'], n=4, back=None)
    for k, t in enumerate((0.45, 0.5)):  # bands of trim below the head
        c = R_FIST + t * HAFT
        tube(f'hammer-band-{k}', c - 0.02 * HAFT, c + 0.02 * HAFT, [(0, 0.055), (1, 0.055)], M['trim'], n=6)
    return centre, face


def arms():
    with bone('hand_r'):
        centre, face = hammer()
    # The hammer arm hangs at its side, the elbow out and back; the shield arm is held across before it.
    arm('right', R_FIST, SHOULDERS[-1] + V(-0.25, 0.3, -0.25), HAFT)
    elbow, wrist = arm('left', L_FIST, L_ELBOW_POLE, V(0, 0, 1), scutes=False)
    with bone('hand_l'):  # on the hand, so fit() keeps it in the hex with the hand
        middle, out, up = shield(elbow, wrist)
    hold('r', R_FIST, centre, centre + 0.1 * face)
    top = middle + SHIELD_RADIUS * up
    hold('l', L_FIST, top, top + 0.1 * out)


# Its cast, Troll's grip: the free left hand thrust far out ahead at the enemy it seizes, the shield
# swung out with the forearm, the body lunging after it, furthest and clutching on frame GRAB, the
# release (timed()); then hauled back in to its chest, the body rearing as it drags, and the hammer, cocked
# up over its shoulder as it hauls, brought down onto what it has dragged in before it on frame BLOW_AT.
GRAB = 4
BLOW_AT = GRAB + 8


def grip(rig, seconds=0.9):
    """Its cast, Troll's grip, timed to the sim (timed()): seize, drag, smash."""
    b = Body(rig, 'r')
    n = frames_for(seconds)
    leg = b.leg
    off = 'l'
    k = Keys(lag={'head': 1})
    k.key(0, **b.still())
    resting = b.rig.aim('r', *arc(5))
    cocked = b.rig.aim('r', *arc(-40))
    down, face = arc(120, b.yaw(-4))
    struck = b.rig.aim('r', down, face)
    # Reared back to reach, the hand drawn back by its shoulder.
    k.key(1, **b.arm(off, b.wrist(off, 0.1, 0.0, 0.1), b.tip(-20), (0.3, 0.6, -0.6)),
          **b.arm('r', b.wrist('r', 0.0, 0.05, 0.0), resting),
          hips_at=V(0, 0.03 * leg, 0.0), hips=V(-2, 0, b.yaw(-6)), spine=V(-8, 0, b.yaw(-10)), head=V(-4, 0, b.yaw(6)))
    # Thrust out far ahead and seized, the body lunging after it, its left shoulder driven forward.
    k.key(GRAB, 'in', **b.arm(off, b.near(-0.45, -1.0, 0.2, off), b.tip(-6), (0.1, 0.2, -1.0)),
          hips_at=V(0, -0.12 * leg, -0.06 * leg), hips=V(4, 0, b.yaw(5)), spine=V(14, 0, b.yaw(10)), head=V(-14, 0, b.yaw(-6)))
    k.key(GRAB + 2, 'out', **b.arm(off, b.near(-0.43, -0.96, 0.17, off), b.tip(10), (0.1, 0.2, -1.0)),
          hips_at=V(0, -0.11 * leg, -0.07 * leg), spine=V(15, 0, b.yaw(14)), head=V(-12, 0, b.yaw(-6)),
          **b.arm('r', b.near(0.0, -0.05, 0.66), cocked, ELBOW))
    # Hauled back in to its chest, rearing as it drags, the hammer cocked high.
    k.key(GRAB + 5, 'smooth', **b.arm(off, b.near(-0.1, -0.85, -0.25, off), b.tip(20), (0.6, 0.2, -0.7)),
          hips_at=V(0, 0.03 * leg, -0.03 * leg), hips=V(-3, 0, b.yaw(-4)), spine=V(-8, 0, b.yaw(-10)), head=V(-8, 0, b.yaw(4)),
          **b.arm('r', b.near(0.03, -0.1, 0.75), cocked, ELBOW))
    # The hammer brought over its head and down onto it before it.
    k.key(BLOW_AT - 1, 'in', **b.arm('r', b.near(-0.12, -0.04, 0.84), b.rig.aim('r', *arc(25, b.yaw(-4))), ELBOW,
                                     world=1.0))
    k.key(BLOW_AT, 'in', **b.arm('r', b.near(-0.35, -0.8, 0.38), struck, ELBOW, world=1.0),
          **b.arm(off, b.near(-0.05, -0.5, -0.3, off), b.tip(10), (0.4, 0.2, -0.8)),
          hips_at=V(0, -0.05 * leg, -0.1 * leg), hips=V(5, 0, b.yaw(-9)), spine=V(14, 0, b.yaw(-20)), head=V(-9, 0, b.yaw(6)))
    k.key(BLOW_AT + 3, 'out', **b.arm('r', b.near(-0.35, -0.77, 0.42), struck, ELBOW, world=1.0),
          hips_at=V(0, -0.045 * leg, -0.095 * leg), spine=V(13, 0, b.yaw(-19)))
    k.key(BLOW_AT + 6, 'smooth', **b.arm('r', b.near(0.1, -0.5, -0.4), b.rig.aim('r', *arc(20)), ELBOW, world=1.0))
    k.key(n, **b.still())
    k.key(n, hand_r_world=1.0)
    return timed(rig, 'cast', Clip(n, k, marks={'height': GRAB}))


# Its attack: the hammer raised up and back over its shoulder, high over its head, and brought down
# before it onto the foe ahead on frame BLOW, as clips.smash() with `onto` brings Sauron's mace down,
# but kept closer in, its elbow down and back, for a troll's shoulders are broad and its arms long and
# would swing out of its hex where a Man's stay in. Then lifted back up before it to rest. Each key:
# frame, ease, the hammer's degrees from upright towards the front, the wrist by the shoulder (in arm's
# reach, x outwards) and the blow's yaw to its side.
ELBOW = (0.3, 0.4, -0.7)
BLOW_PATH = [
    (0, 'smooth', -30, (0.05, 0.2, 0.62), -4),  # raised up and back over the shoulder
    (1, 'in', -15, (0.0, 0.12, 0.74), -2),  # higher, the body rearing
    (2, 'in', 25, (-0.12, -0.04, 0.84), -4),  # the fist high over the head, the head coming over
    (BLOW, 'in', 140, (-0.38, -0.8, 0.38), -5),  # down before it onto the foe
    (BLOW + 2, 'out', 132, (-0.38, -0.74, 0.43), -5),  # the rebound
    (BLOW + 5, 'smooth', 135, (-0.36, -0.72, 0.36), -5),
    (BLOW + 8, 'smooth', 35, (0.0, -0.65, -0.15), -4),  # lifted back up before it, nearly upright
    (BLOW + 11, 'smooth', 15, (0.1, -0.4, -0.5), 0),
]
BLOW_BODY = [  # frame, ease, spine and hips as pitch and yaw to the hammer's side, hips ahead and down
    (0, 'smooth', (-8, 10), (-2, 4), (-0.02, 0.03)),
    (1, 'in', (-10, 8), (-3, 4), (-0.02, 0.03)),
    (2, 'in', (-2, 3), (0, 1), (0.0, 0.05)),
    (BLOW, 'in', (14, -16), (5, -7), (0.05, 0.1)),
    (BLOW + 2, 'out', (13, -15), (5, -7), (0.04, 0.095)),
    (BLOW + 5, 'smooth', (12, -14), (4, -6), (0.04, 0.09)),
    (BLOW + 11, 'smooth', (2, -2), (0, -1), (0.01, 0.03)),
]


def hammer_blow(rig, seconds=0.6):
    """Its attack, timed to the sim (timed())."""
    b = Body(rig, 'r')
    n = frames_for(seconds)
    leg = b.leg
    k = Keys(lag={'head': 1})
    k.key(0, **b.still())
    for f, ease, theta, at, turn in BLOW_PATH:
        aim, face = arc(theta, b.yaw(turn))
        k.key(f, ease, **b.arm('r', b.near(*at), b.rig.aim('r', aim, face), ELBOW, world=1.0))
    for f, ease, spine, hips, (ahead, low) in BLOW_BODY:
        k.key(f, ease, spine=V(spine[0], 0, b.yaw(spine[1])), hips=V(hips[0], 0, b.yaw(hips[1])),
              hips_at=V(0, -ahead * leg, -low * leg))
    k.key(0, head=V(5, 0, b.yaw(-8)), **b.arm('l', b.wrist('l', 0.0, 0.0, 0.02)))
    k.key(BLOW, 'in', head=V(-9, 0, b.yaw(6)), **b.arm('l', b.wrist('l', 0.04, 0.06, -0.02)))
    k.key(n, **b.still())
    k.key(n, hand_r_world=1.0)
    return timed(rig, 'attack', Clip(n, k, marks={'strike': BLOW}))


# Its clips (../clips.py): slow and heavy, as the Cave Troll's. It strides long and low, the shield
# held before it; brings the hammer down overhand onto the foe ahead (hammer_blow(), above); seizes,
# drags and smashes for its cast (grip(), above); sways, dazed, the hammer let down; and sinks to its
# knees as it falls, the hammer dropped. Kept in its hex by fit(), between frames too.
CLIPS = fit({
    'move': ('run', {'seconds': 0.6, 'heavy': 1.0, 'stride': 0.42, 'lift': 0.16, 'lean': 6.0, 'off': 'high'}),
    'attack': hammer_blow,
    'cast': grip,
    'stun': ('dazed', {'seconds': 1.5, 'low': 1.0}),
    'death': ('knees', {'slump': 0.8, 'back': 0.25, 'dropped': True}),
}, between=True)

def build(gear=None, book=None):
    """Makes it in a fresh scene, every part bound to its bone and its joints marked, and returns the
    rig to finish() it with. Its 2★ model (olog-hai-2.py) passes its spikes as `gear`, and its 3★ model
    (olog-hai-3.py) its mail as `book`: each a function that makes them once its arms are on, at the
    measure it is built in, before it is grown to its size."""
    reset()
    make_materials()
    legs()
    before = set(bpy.context.scene.objects)
    body()
    loincloth()
    back_rag()
    collar()
    hunch(new_objects(before))
    head()
    arms()
    for extra in (gear, book):
        if extra is not None:
            extra()
    for o in bpy.context.scene.objects:  # grown to its size, joints and all
        o.data.transform(Matrix.Scale(SCALE, 4))
    return Rig(kind='large', clips=CLIPS)


def main():
    finish('olog-hai', budget=LARGE_BUDGET, rig=build())


if __name__ == '__main__':
    main()
