"""The Mouth of Sauron, Lieutenant of the Tower of Barad-dûr: a Sorcerer and Sage of Mordor, in the
Faceted style (docs/viewer-spec.md section 4).

After the books, where he rides out of the Black Gate to parley: "a tall and evil shape", "robed all
in black", wearing a helm "tall and black", whose face was "rather a fearful mask, more like a skull
than a living head" (The Return of the King, V 10); and after the films' costume design, where the
helm hides all but his huge mouth. He is on foot here (docs/roster-plan.md, Open question 11). A Man,
tall, about 1.66 to the peak of his helm, robed to the ground in black over black armour, the plates
of which show down the front of his robe, with an iron belt and wide black sleeves. His helm is tall
and narrow, of black iron, closed over his eyes and nose and coming down to a point between them, a
band of `trim` round its brow; under it only his jaw shows, grey as a corpse's, and a huge mouth,
wide and dark, rimmed with long teeth. His right hand is raised and open, as he points his scorn; in
his left he holds up his tokens, the mithril coat of Frodo folded over his fist.

His livery, Mordor's (packages/client/src/livery.json): his long mantle, over his shoulders, open at
the front and down to his knees, lowest at the back, as Elrond's (elrond.py), so it shows from the
front, from behind and from above, framed by the black of his robe and helm.

He is rigged as the robed Elves are (elrond.py, ../rig.py), his robe to the ground in three pieces:
the chest on the spine, from a ring inside the belt; the skirt on the hips; and the robe below the
knees on a bone of its own, `robe`, which hangs plumb under him (robed()). He looses his bolts from
his open hand, thrust out at the foe (bolt); for his cast (The Herald's tokens) he holds the mithril
coat up high overhead for the foes to see, his other hand spread low (beacon). His idle and victory
are his own (../character/mouth_of_sauron.py; ../README.md, Idle and victory).

His fittings, the mantle's clasp, the belt's buckle and the band round his helm, use `trim`, which
the client colours iron, silver or gold by star level (docs/viewer-spec.md section 4, "Star levels").
The mithril stays white: it is a token, not a fitting. His 2★ model is mouth-of-sauron-2.py, which
builds him with the Eye on his helm (build()), and his 3★ model mouth-of-sauron-3.py.

    blender --background --factory-startup --python-exit-code 1 --python mouth-of-sauron.py [-- <out.glb>]

Coordinates are Blender's: z up, the model faces -Y, so his right hand is at -X.
"""

import math
import os
import sys
from itertools import pairwise

from mathutils import Matrix, Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from kit import (  # noqa: E402
    EYES,
    V,
    bone,
    box,
    ellipse,
    finish,
    loft,
    material,
    nearest_on_polyline,
    part,
    path_rings,
    reset,
    team_material,
    trim_material,
    tube,
)
from clips import fit, robed  # noqa: E402
from rig import Rig, hold, joint  # noqa: E402

# The Mouth's own colours (sRGB); the rest come from the kit.
ROBE = 0x2A2827  # black, lifted so its facets show
ARMOUR = 0x45474B  # the black armour under it, a little lighter and colder
IRON = 0x34363A  # his helm and belt, black iron
SKIN = 0x9C958C  # his jaw, grey as a corpse's
TEETH = 0xD2C8AC  # long yellowed teeth
MITHRIL = 0xE3E8EE  # Frodo's mithril coat, bright silver-white
SHOES = 0x262423

M = {}  # materials by name, made once the scene is reset


def make_materials():
    M.update(
        team=team_material(),
        robe=material('robe', ROBE, roughness=0.9),
        armour=material('armour', ARMOUR, roughness=0.5, metallic=0.12),
        iron=material('iron', IRON, roughness=0.5, metallic=0.12),
        skin=material('skin', SKIN, roughness=0.85),
        mouth=material('mouth', EYES, roughness=0.6),
        teeth=material('teeth', TEETH, roughness=0.6),
        mithril=material('mithril', MITHRIL, roughness=0.35, metallic=0.12),
        shoes=material('shoes', SHOES, roughness=0.9),
        # Fittings: the renderer recolours this iron, silver or gold by star level.
        trim=trim_material(),
    )


def interpolate(table, x):
    """The value at x in a table of (x, value) pairs, straight between them."""
    for (x0, y0), (x1, y1) in pairwise(table):
        if x0 <= x <= x1:
            return y0 + (y1 - y0) * (x - x0) / (x1 - x0)
    raise ValueError(f'{x} is outside the table')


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


# Robe ----------------------------------------------------------------------------------------------

# The robe from the belt up, in octagons: z, half-width, half-depth and centre y. The belt is the
# first band, and the plates of his armour show down the front of his chest (ARMOURED).
TORSO = [
    (0.80, 0.143, 0.107, 0.0),  # the belt, lower edge
    (0.856, 0.137, 0.101, 0.0),  # the belt, upper edge: the waist
    (0.995, 0.172, 0.114, -0.006),  # chest
    (1.09, 0.182, 0.100, 0.004),  # shoulders
    (1.16, 0.066, 0.060, 0.008),  # neck
]
ARMOURED = (5,)  # the facet down the front of each band of his chest, where his robe parts
# It bends at the belt: the belt on his hips, and the chest on his spine from a ring inside the
# belt (the waist) up, in as many bands as it had.
INSIDE_GIRDLE = (0.83, 0.128, 0.093, 0.0)
PELVIS = V(0, 0.0, 0.72)
GIRDLE_CLASP = V(0, -0.106, 0.829)


def torso():
    rings = [ellipse(0, cy, z, rx, ry, 8, 22.5) for z, rx, ry, cy in TORSO]
    with bone('hips'):
        verts, faces, _ = loft(rings[:2])
        part('belt', verts, faces, M['iron'], inside=lambda c: V(0, 0, c.z))
        # The belt's buckle, on its front, its face smaller than its back so the edges read as a
        # bevel.
        box('buckle', GIRDLE_CLASP, [V(0, -1, 0), V(1, 0, 0), V(0, 0, 1)], (0.01, 0.03, 0.025), M['trim'],
            0.72)
    z, rx, ry, cy = INSIDE_GIRDLE
    with bone('spine'):
        verts, faces, _ = loft([ellipse(0, cy, z, rx, ry, 8, 22.5)] + rings[2:])
        face_mats = [1 if f % 8 in ARMOURED else 0 for f in range(len(faces))]
        part('chest', verts, faces, [M['robe'], M['armour']], face_mats, inside=lambda c: V(0, 0, c.z))
    joint('pelvis', PELVIS)
    joint('waist', V(0, cy, z))


# The skirt below the belt, in twelve pleats that are deepest at the hem and gone at the waist,
# where the belt hides its top: z, half-width, half-depth, centre y and the depth of the pleats.
SKIRT = [
    (0.0, 0.265, 0.232, 0.024, 0.024),  # the hem, on the ground, trailing a little behind
    (0.42, 0.2, 0.166, 0.01, 0.012),
    (0.83, 0.132, 0.096, 0.0, 0.0),
]
UNDER = (8, 9)  # the two facets either side of the ridge down the front: his armour
# It is in two pieces: the robe below the knees on a bone of its own, which hangs plumb under him
# (../clips.py, robed()), from the middle of the knees' ring to the middle of the hem; and the skirt
# above on his hips, reaching down inside it to a ring a little inside the robe (KNEES_INSIDE), so no
# gap opens as he sinks into it.
KNEES_INSIDE = (0.33, 0.198, 0.164, 0.012, 0.012)
ROBE_TOP, ROBE_FOOT = V(0, 0.01, 0.42), V(0, 0.024, 0.0)


def skirt_ring(z, rx, ry, cy, pleat):
    ring = []
    for i in range(12):
        a = math.tau * i / 12
        k = pleat if i % 2 else 0.0
        ring.append(V((rx + k) * math.cos(a), cy + (ry + k) * math.sin(a), z))
    return ring


def skirt():
    rings = [skirt_ring(*level) for level in SKIRT]
    for name, bone_name, pieces in (('robe', 'robe', rings[:2]),
                                     ('skirt', 'hips', [skirt_ring(*KNEES_INSIDE)] + rings[1:])):
        verts, faces, _ = loft(pieces)
        face_mats = [1 if f % 12 in UNDER else 0 for f in range(len(faces))]
        with bone(bone_name):
            part(name, verts, faces, [M['robe'], M['armour']], face_mats, inside=lambda c: V(0, 0.01, c.z))
    joint('robe_top', ROBE_TOP)
    joint('robe_foot', ROBE_FOOT)


# Soft pointed shoes, of which only the toes show under the hem: the height of each ring and the right
# half of its outline, side, heel and toe, in the foot's own frame (toes towards -y).
SHOE_RINGS = [
    (0.0, [(0.048, -0.01), (0.04, 0.06), (0.016, -0.15)]),
    (0.065, [(0.044, 0.0), (0.038, 0.055), (0.016, -0.09)]),
]
FEET = [(V(-0.085, -0.115, 0), -8), (V(0.09, -0.13, 0), 10)]  # where each stands, and its yaw
# His legs are hidden under the robe: only their joints are marked, the hip, the knee a little forward
# of the line from it to the ankle, so it bends forward, and the ankle over the shoe.
HIP_Z, KNEE_Z, ANKLE_Z = 0.72, 0.4, 0.07


def shoes():
    for k, (at, yaw) in enumerate(FEET):
        s = 'r' if at.x < 0 else 'l'
        turn = Matrix.Rotation(math.radians(yaw), 3, 'Z')
        outlines = [(z, [side, heel, (-heel[0], heel[1]), (-side[0], side[1]), (-toe[0], toe[1]), toe])
                    for z, (side, heel, toe) in SHOE_RINGS]
        rings = [[at + turn @ V(x, y, z) for x, y in ring] for z, ring in outlines]
        verts, faces, _ = loft(rings)
        faces.append(tuple(range(6, 12)))
        with bone(f'foot_{s}'):
            part(f'shoe-{k}', verts, faces, M['shoes'], inside=at + V(0, 0, 0.03))
        ankle = at + turn @ V(0, 0.01, ANKLE_Z)
        hip = V(at.x, 0.0, HIP_Z)
        joint(f'hip_{s}', hip)
        joint(f'knee_{s}', hip.lerp(ankle, (HIP_Z - KNEE_Z) / (HIP_Z - ANKLE_Z)) + V(0, -0.03, 0))
        joint(f'ankle_{s}', ankle)
        joint(f'toe_{s}', at + turn @ V(0, -0.15, 0.02))


# Mantle: the team colour, as Elrond's (elrond.py) ------------------------------------------------------------

# Each ring runs from the front edge at his left, round his back, to the front edge at his right:
# half-width, half-depth, centre y, how far either side of straight ahead the edges stop (degrees),
# heights by degrees from the middle of his back, and the depth of the folds. The edges part lower
# down, so it opens in a V over his chest.
MANTLE = [
    (0.09, 0.084, 0.012, 14, [(0, 1.215), (90, 1.18), (180, 1.15)], 0.0),  # the collar, standing at the back
    (0.236, 0.146, 0.008, 22, [(0, 1.118), (90, 1.098), (180, 1.09)], 0.0),  # over the shoulders
    (0.262, 0.174, 0.018, 28, [(0, 0.95), (90, 0.955), (180, 0.97)], 0.012),
    (0.272, 0.205, 0.03, 32, [(0, 0.70), (90, 0.715), (180, 0.735)], 0.03),
    (0.29, 0.236, 0.044, 36, [(0, 0.39), (60, 0.42), (120, 0.48), (180, 0.52)], 0.046),  # the hem, at his knees
]
N_MANTLE = 13


def mantle_ring(rx, ry, cy, gap, heights, fold):
    points = []
    start, end = 270 + gap, 630 - gap
    for i in range(N_MANTLE):
        a = start + (end - start) * i / (N_MANTLE - 1)
        z = interpolate(heights, abs(a - 450))
        k = 1 + (fold / ry if i % 2 else 0.0)
        r = math.radians(a)
        points.append(V(k * rx * math.cos(r), cy + k * ry * math.sin(r), z))
    return points


def mantle():
    with bone('spine'):
        mantle_and_clasp()


def mantle_and_clasp():
    rings = [mantle_ring(*level) for level in MANTLE]
    verts, faces, _ = loft(rings, closed=False)
    part('mantle', verts, faces, M['team'], inside=lambda c: V(0, 0.01, c.z))
    # A clasp at his throat, where the collar's edges meet.
    c = V(0, -0.08, 1.142)
    verts = [c + V(-0.036, 0, 0), c + V(0, -0.017, 0.0), c + V(0.036, 0, 0), c + V(0, 0, 0.034),
             c + V(0, 0, -0.034)]
    faces = [(0, 1, 3), (1, 2, 3), (0, 4, 1), (1, 4, 2)]
    part('clasp', verts, faces, M['trim'], outward=V(0, -1, 0))


# Head: a tall helm, and under it the jaw and the mouth ------------------------------------------------

# The helm in rings of eight points from his left (+X) round the back to his right and the front: its
# rim comes down low behind, to the nape, and to a point before his nose between his cheeks; then the
# brow, the bowl narrowing upwards, and the top, under its peak.
HELM = [
    [(0.13, 0.02, 1.24), (0.1, 0.1, 1.2), (0.0, 0.135, 1.17), (-0.1, 0.1, 1.2), (-0.13, 0.02, 1.24),
     (-0.098, -0.112, 1.268), (0.0, -0.152, 1.248), (0.098, -0.112, 1.268)],  # the rim
    [(0.136, 0.0, 1.4), (0.104, 0.1, 1.4), (0.0, 0.136, 1.4), (-0.104, 0.1, 1.4), (-0.136, 0.0, 1.4),
     (-0.104, -0.112, 1.4), (0.0, -0.152, 1.4), (0.104, -0.112, 1.4)],  # the brow
    [(0.1, 0.01, 1.52), (0.076, 0.082, 1.52), (0.0, 0.106, 1.52), (-0.076, 0.082, 1.52), (-0.1, 0.01, 1.52),
     (-0.076, -0.07, 1.52), (0.0, -0.1, 1.52), (0.076, -0.07, 1.52)],
    [(0.05, 0.02, 1.6), (0.038, 0.055, 1.6), (0.0, 0.068, 1.6), (-0.038, 0.055, 1.6), (-0.05, 0.02, 1.6),
     (-0.038, -0.022, 1.6), (0.0, -0.04, 1.6), (0.038, -0.022, 1.6)],
]
PEAK = V(0, 0.03, 1.66)
BAND = (1.36, 1.4, 1.045)  # the band of trim round its brow: from and to these heights, and how far out

# His jaw, under the helm: the corners on his right (mirrored on his left), the chin and under it.
JAW_TOP, JAW_FRONT, JAW_BACK = V(-0.112, -0.082, 1.255), V(-0.092, -0.118, 1.258), V(-0.09, -0.03, 1.19)
CHIN, UNDER_CHIN = V(0, -0.138, 1.165), V(0, -0.06, 1.15)
# The mouth: wide and dark across the front of the jaw, as (x, z), laid on it; and the teeth along its
# upper and lower edges.
MOUTH = [(-0.074, 1.218), (-0.04, 1.236), (0.04, 1.236), (0.074, 1.218), (0.04, 1.196), (-0.04, 1.196)]
TEETH = 5  # along each edge

NECK = V(0, 0.008, 1.15)  # where the head turns, inside the mantle's collar


def mirror(p):
    return V(-p.x, p.y, p.z)


def jaw_y(z):
    """How far forward the front of his jaw is at height z, from the front of its top to the chin."""
    t = (z - CHIN.z) / (JAW_FRONT.z - CHIN.z)
    return CHIN.y + t * (JAW_FRONT.y - CHIN.y)


def head(eye=None):
    """His head on `head`: the helm, the jaw and the mouth; and with `eye` (his 2★ model's), the Eye
    made on the helm's brow."""
    with bone('head'):
        helm()
        jaw()
        if eye is not None:
            eye()
    joint('neck', NECK)
    joint('crown', PEAK)


def helm():
    rings = [[V(*p) for p in ring] for ring in HELM]
    verts, faces, _ = loft(rings)
    last = len(verts) - 8
    verts.append(PEAK)
    faces += [(last + i, last + (i + 1) % 8, len(verts) - 1) for i in range(8)]
    part('helm', verts, faces, M['iron'], inside=V(0, 0.0, 1.35))
    low, high, out = BAND
    band = []
    for z in (low, high):
        t = (z - HELM[0][0][2]) / (HELM[1][0][2] - HELM[0][0][2])
        band.append([V(out * (a[0] + t * (b[0] - a[0])), out * (a[1] + t * (b[1] - a[1])) + 0.002, z)
                     for a, b in zip(HELM[0], HELM[1])])
    verts, faces, _ = loft(band)
    part('helm-band', verts, faces, M['trim'], inside=V(0, 0.0, 1.38))


def jaw():
    right = [JAW_TOP, JAW_FRONT, JAW_BACK]
    left = [mirror(p) for p in right]
    verts = right + left + [CHIN, UNDER_CHIN]
    rt, rf, rb, lt, lf, lb, c, u = range(8)
    faces = [(rf, lf, c), (rt, rf, c, rb), (lf, lt, lb, c), (rb, c, u), (c, lb, u), (rt, rb, u, lb, lt)]
    part('jaw', verts, faces, M['skin'], inside=V(0, -0.06, 1.22))
    # The mouth, laid just proud of the jaw's front.
    verts = [V(x, jaw_y(z) - 0.006, z) for x, z in MOUTH]
    part('mouth', verts, [(0, 1, 5), (1, 2, 4, 5), (2, 3, 4)], M['mouth'], outward=V(0, -1, 0))
    # Long teeth along its upper and lower edges, each a narrow triangle pointing in.
    verts, faces = [], []
    for z_edge, z_tip in ((1.234, 1.21), (1.198, 1.222)):
        for k in range(TEETH):
            x = -0.05 + 0.1 * k / (TEETH - 1)
            n = len(verts)
            verts += [V(x - 0.009, jaw_y(z_edge) - 0.009, z_edge), V(x + 0.009, jaw_y(z_edge) - 0.009, z_edge),
                      V(x, jaw_y(z_tip) - 0.009, z_tip)]
            faces.append((n, n + 1, n + 2))
    part('teeth', verts, faces, M['teeth'], outward=V(0, -1, 0))
    tube('neck', V(0, 0.01, 1.10), V(0, -0.004, 1.24), [(0, 0.05), (1, 0.046)], M['skin'])


# Arms ----------------------------------------------------------------------------------------------

UPPER_ARM, FOREARM = 0.27, 0.245
R_SHOULDER, L_SHOULDER = V(-0.17, 0.0, 1.075), V(0.17, 0.0, 1.075)


def right_arm():
    # Raised and open, the palm forward. The wide sleeve has fallen back to the elbow and hangs from it;
    # the forearm is in a vambrace of his black armour.
    hand = V(-0.36, -0.12, 1.29)
    along = V(-0.1, 0.05, 1.0).normalized()  # from the wrist to the fingertips
    wrist = hand - 0.065 * along
    elbow = bend(R_SHOULDER, wrist, UPPER_ARM, FOREARM, (R_SHOULDER + wrist) / 2 + V(-0.25, 0.1, -0.3))
    hang = elbow + V(0.01, 0.03, -0.2)
    rings = path_rings([R_SHOULDER, elbow, hang], [0.066, 0.074, 0.11], n=6)
    verts, faces, _ = loft(rings)
    with bone('upper_arm_r'):  # the wide sleeve, hanging from the elbow
        part('sleeve-right', verts, faces, M['robe'], inside=nearest_on_polyline([R_SHOULDER, elbow, hang]))
    with bone('forearm_r'):
        tube('forearm-right', elbow, wrist, [(0, 0.05), (1, 0.04)], M['armour'])
    palm = V(0, -1, 0.1)
    with bone('hand_r'):
        open_hand('hand-right', wrist, along, palm)
    fingers = wrist + 0.155 * along
    joint('shoulder_r', R_SHOULDER)
    joint('elbow_r', elbow)
    joint('wrist_r', wrist)
    joint('fist_r', fingers)
    # The open hand is what it holds: from the wrist to the fingertips, the palm to the front.
    hold('r', wrist, fingers, fingers + palm)


def open_hand(name, wrist, along, palm):
    """An open hand from the wrist along `along`, its palm facing `palm`, the thumb spread."""
    palm = (palm - palm.dot(along) * along).normalized()
    across = along.cross(palm)  # towards the thumb, for the right hand
    stations = [(0.0, 0.032, 0.017), (0.08, 0.047, 0.016), (0.155, 0.037, 0.01)]  # along, half-width, half-thickness
    rings = []
    for t, w, h in stations:
        c = wrist + t * along
        rings.append([c + w * across + h * palm, c - w * across + h * palm, c - w * across - h * palm,
                      c + w * across - h * palm])
    verts, faces, _ = loft(rings)
    faces.append((8, 9, 10, 11))
    part(name, verts, faces, M['skin'], inside=nearest_on_polyline([wrist, wrist + 0.155 * along]))
    # The thumb, spread out and up from the side of the palm.
    base = wrist + 0.03 * along + 0.04 * across
    tip = base + 0.05 * along + 0.05 * across
    tube(name + '-thumb', base, tip, [(0, 0.017), (1, 0.013)], M['skin'], n=4, phase=45)


TOKEN_GRIP = V(0.3, -0.2, 1.02)  # his left fist, held up before him with the tokens


def left_arm(tokens=None):
    """Holding up the tokens before him at his side, the forearm forward and up; the wide sleeve hangs
    from it. With `tokens` (his 3★ model's), those made in his fist in place of the mithril coat alone."""
    fist = TOKEN_GRIP
    elbow_guess = (L_SHOULDER + fist) / 2 + V(0.12, 0.2, -0.3)
    wrist = fist - 0.05 * (fist - elbow_guess).normalized()
    elbow = bend(L_SHOULDER, wrist, UPPER_ARM, FOREARM, elbow_guess)
    ahead = (wrist - elbow).normalized()
    cuff = wrist - 0.01 * ahead
    middle = elbow.lerp(cuff, 0.5)
    points = [L_SHOULDER, elbow, middle, cuff]
    rings = path_rings(points, [0.066, 0.072, 0.08, 0.12], n=6)
    end = rings[-1]
    rings[-1] = [p + V(0, 0, -0.09 * max(0.0, (cuff.z - p.z) / 0.12)) for p in end]
    line = nearest_on_polyline(points)
    for bone_name, first, last in (('upper_arm_l', 0, 1), ('forearm_l', 1, 3)):
        verts, faces, _ = loft(rings[first:last + 1])
        with bone(bone_name):
            part(f'sleeve-left-{bone_name}', verts, faces, M['robe'], inside=line)
    up = V(0, 0, 1)
    up = (up - up.dot(ahead) * ahead).normalized()
    across = ahead.cross(up)
    with bone('hand_l'):
        box('fist-left', fist, [ahead, up, across], (0.045, 0.048, 0.045), M['skin'], 0.88)
        top = mithril_coat(fist)
        if tokens is not None:
            top = tokens(fist)
    joint('shoulder_l', L_SHOULDER)
    joint('elbow_l', elbow)
    joint('wrist_l', wrist)
    joint('fist_l', fist)
    # Held by the fist, up to the top of what it holds up, facing the front.
    hold('l', fist, top, top + V(0, -0.1, 0))


def mithril_coat(fist):
    """The mithril coat, held up by its collar in his fist and hanging below it before his forearm: a
    shirt of bright rings, its body and its short sleeves spread; returns the top of what he holds."""
    face = V(0, -1, 0)
    centre = fist + V(0.0, -0.06, -0.13)
    box('mithril', centre, [face, V(1, 0, 0), V(0, 0, 1)], (0.012, 0.085, 0.13), M['mithril'], 0.9)
    for s in (-1, 1):
        sleeve_at = centre + V(s * 0.1, 0, 0.08)
        box(f'mithril-sleeve-{s}', sleeve_at, [face, V(s, 0, -0.6), V(-0.6 * s, 0, -1)], (0.01, 0.045, 0.03),
            M['mithril'], 0.9)
    return fist + V(0, 0, 0.05)


# His clips (../clips.py): the Elves' run, as Elrond's (elrond.py), the tokens held up as he runs; his
# bolt thrust out from the open hand; for his cast (The Herald's tokens) the mithril coat held up high
# overhead for the foes to see, the other hand spread low (beacon); dazed, he sways; falling, he sinks
# to his knees into his robes and the tokens fall. The robe below his knees hangs plumb under him
# through all of them (robed()).
CLIPS = robed(fit({
    'move': ('run', {'heavy': 0.15, 'stride': 0.42, 'lift': 0.3, 'lean': 6.0, 'off': 'steady'}),
    'attack': ('bolt', {}),
    'cast': ('beacon', {'hand': 'l'}),
    'stun': ('dazed', {'low': 0.5}),
    'death': ('knees', {'dropped': True}),
}))


def build(eye=None, tokens=None):
    """Makes him in a fresh scene, every part bound to its bone and his joints marked, and returns
    the rig to finish() him with. His 2★ model (mouth-of-sauron-2.py) passes the Eye on his helm as
    `eye`, and his 3★ model (mouth-of-sauron-3.py) his tokens as `tokens`, made in his left fist."""
    reset()
    make_materials()
    shoes()
    skirt()
    torso()
    mantle()
    head(eye)
    right_arm()
    left_arm(tokens)
    return Rig(bones={'robe': ('root', 'robe_top', 'robe_foot')}, clips=CLIPS)


def main():
    finish('mouth-of-sauron', rig=build())


if __name__ == '__main__':
    main()
