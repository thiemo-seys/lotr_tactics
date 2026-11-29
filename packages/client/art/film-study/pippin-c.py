"""Pippin, film-look study, design c: Guard of the Citadel (designs.json), a 3★ fit.

A copy of the 1★ Pippin (../units/pippin.py), in the same thrower's wind-up with a stone cocked by his
head and the pouch of more at his hip, rigged the same, in the black and silver of the Guard of the
Citadel as the films show him: a black surcoat to mid-thigh with the White Tree in silver on the
breast, over mail that shows on his arms, at his neck and below the surcoat's hem, and a small round
silver helm with the white wings of sea-birds swept up and back from its sides. Light-brown curls
show under it. No cloak, so his left arm is out, hanging at his side.

The team colour is his belt, a broad sash round his waist, which shows on the black from every side.

    blender --background --factory-startup --python-exit-code 1 --python pippin-c.py [-- <out.glb>]

Coordinates are Blender's: z up, the model faces -Y, so his right hand is at -X.
"""

import math
import os
import sys
from itertools import pairwise

import bpy
from mathutils import Matrix

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from kit import (  # noqa: E402
    BOOK_BUDGET,
    EYES,
    V,
    bent_tube,
    bone,
    box,
    ellipse,
    finish,
    lean,
    loft,
    lump,
    material,
    nearest_on_polyline,
    on_surface,
    part,
    reset,
    team_material,
    trim_material,
    tube,
)
from rig import Rig, joint  # noqa: E402

# Pippin's own colours (sRGB); the rest come from the kit.
SKIN = 0xE6B48F  # fair and young
HAIR = 0x8A6A44  # light brown, as in the films, on his head and the tops of his feet
SURCOAT = 0x1D1F24  # the black of the Guard
MAIL = 0x6F757C  # his mail, dark grey, lighter than the surcoat so it reads
BREECHES = 0x3A3732  # dark, under the livery
STONE = 0x9C978C  # warm grey river stones
LEATHER = 0x8E6B48  # tan: the pouch
SILVER = 0xC9CCD2  # the helm
TREE = 0xE8E8E4  # the Tree on his breast, brighter than the helm
FEATHER = 0xE8E4DA  # the white wings of sea-birds on the helm
MOUTH = 0x6A4434  # a dark line, not red
BROWS = 0x5E4630  # darker than his curls, so they show on his fair face

M = {}  # materials by name, made once the scene is reset


def make_materials():
    M.update(
        team=team_material(),
        skin=material('skin', SKIN, roughness=0.85),
        hair=material('hair', HAIR, roughness=0.9),
        surcoat=material('surcoat', SURCOAT, roughness=0.9),
        mail=material('mail', MAIL, roughness=0.5, metallic=0.12),
        breeches=material('breeches', BREECHES, roughness=0.9),
        leather=material('leather', LEATHER, roughness=0.85),
        stone=material('stone', STONE, roughness=0.8),
        silver=material('silver', SILVER, roughness=0.35, metallic=0.12),
        tree=material('tree', TREE, roughness=0.4, metallic=0.05),
        feathers=material('feathers', FEATHER, roughness=0.7),
        trim=trim_material(),  # fittings, recoloured by star
        eyes=material('eyes', EYES, roughness=0.6),
        mouth=material('mouth', MOUTH, roughness=0.8),
        brows=material('brows', BROWS, roughness=0.9),
    )


LEAN = 3  # degrees the body above the hips leans forward
HIPS = V(0, 0, 0.28)  # the pivot of the lean
TWIST = -16  # degrees the shoulders turn to his right, the throwing shoulder back
TWIST_LOW, TWIST_HIGH = 0.3, 0.52  # the twist grows from the hips to the shoulders


def lerp(a, b, t):
    return a + (b - a) * t


def twisted(point, low=TWIST_LOW, high=TWIST_HIGH, degrees=TWIST):
    """Where twist() carries a point: turned about the upright axis, by nothing below `low`, by the
    whole of `degrees` above `high` and smoothly more in between; to his left (+X) for positive."""
    t = min(max((point.z - low) / (high - low), 0.0), 1.0)
    a = math.radians(degrees) * t * t * (3 - 2 * t)
    c, s = math.cos(a), math.sin(a)
    return V(point.x * c - point.y * s, point.x * s + point.y * c, point.z)


def twist(objects, low=TWIST_LOW, high=TWIST_HIGH, degrees=TWIST):
    """Twists objects built square about the upright axis through the origin, more the higher they
    are, as a thrower winds up: unlike turn() it bends, so parts that meet still meet."""
    for obj in objects:
        for v in obj.data.vertices:
            v.co = twisted(v.co, low, high, degrees)


# Feet and legs -----------------------------------------------------------------------------------

# A thrower's stance: the left foot forward, the right foot back and turned out, the knees bent.
R_ANKLE, R_YAW = V(-0.125, 0.085, 0.0), -28
L_ANKLE, L_YAW = V(0.105, -0.095, 0.0), 12

# The right foot from the sole up, in its own frame, as Frodo's: toes towards -y, the big toe's side
# (+x) inwards. Each ring runs round from the heel; the last is round the ankle.
FOOT = [
    [(0.0, 0.075, 0.0), (0.042, 0.05, 0.0), (0.052, -0.04, 0.0), (0.062, -0.12, 0.0), (0.046, -0.2, 0.0),
     (0.02, -0.182, 0.0), (-0.006, -0.192, 0.0), (-0.04, -0.172, 0.0), (-0.064, -0.11, 0.0),
     (-0.046, 0.045, 0.0)],  # the sole
    [(0.0, 0.07, 0.045), (0.04, 0.046, 0.045), (0.05, -0.04, 0.04), (0.058, -0.116, 0.036),
     (0.042, -0.19, 0.036), (0.02, -0.168, 0.026), (-0.006, -0.18, 0.03), (-0.036, -0.16, 0.026),
     (-0.058, -0.106, 0.034), (-0.044, 0.042, 0.042)],  # over the toes, the big toe the highest
    [(0.0, 0.034, 0.1), (0.028, 0.024, 0.1), (0.035, -0.008, 0.094), (0.03, -0.042, 0.084),
     (0.018, -0.062, 0.078), (0.005, -0.066, 0.076), (-0.008, -0.065, 0.076), (-0.02, -0.057, 0.078),
     (-0.031, -0.04, 0.084), (-0.031, 0.02, 0.098)],  # round the ankle, low over the instep
]
FOOT_SCALE = 1.08  # the footprint, bigger than life
# The thatch of hair over the instep: (index round the rings, fraction from the second ring to the
# third) of each point round its edge, jagged, and its middle, raised.
THATCH = [(4.0, 0.42), (4.8, 0.3), (5.5, 0.36), (6.2, 0.28), (7.0, 0.42), (6.8, 0.7), (7.1, 0.95),
          (5.5, 0.85), (3.9, 0.95), (4.2, 0.7)]
THATCH_MIDDLE = (5.5, 0.62)


def foot(name, ankle, yaw, inner):
    """A big bare foot, its big toe towards `inner` (+1 for the right foot, -1 for the left)."""
    turn = Matrix.Rotation(math.radians(yaw), 3, 'Z')
    at = V(ankle.x, ankle.y, 0)

    def place(p):
        return at + turn @ V(FOOT_SCALE * inner * p[0], FOOT_SCALE * p[1], p[2])

    rings = [[place(p) for p in ring] for ring in FOOT]
    verts, faces, _ = loft(rings)
    axis = [place((0, 0.03, 0.04)), place((0, -0.14, 0.018))]
    part(name, verts, faces, M['skin'], inside=nearest_on_polyline(axis))

    def on_top(u, v, lift):
        i = int(u)
        f = u - i
        low = rings[1][i].lerp(rings[1][i + 1], f)
        high = rings[2][i].lerp(rings[2][i + 1], f)
        return low.lerp(high, v) + V(0, 0, lift)

    edge = [on_top(u, v, 0.004) for u, v in THATCH]
    middle = on_top(*THATCH_MIDDLE, 0.026)
    faces = [(i, (i + 1) % len(edge), len(edge)) for i in range(len(edge))]
    part(name + '-hair', edge + [middle], faces, M['hair'], inside=middle - V(0, 0, 0.05))
    joint(f'toe_{"r" if inner > 0 else "l"}', place((0, -0.19, 0.02)))  # the big toe's root


R_HIP, L_HIP = V(-0.072, 0.01, 0.28), V(0.072, 0.0, 0.28)
# The knees bent forward over the feet, the back one too, so they bend that way as he runs.
R_KNEE, L_KNEE = V(-0.108, 0.03, 0.185), V(0.1, -0.085, 0.19)
ANKLE_Z = 0.06  # where the shin ends, inside the foot, and the ankle the foot turns about
SHIN_TOP = 0.02  # how far above the knee the bare shin starts, inside the cuff, so the knee can bend


def leg(side, hip, knee, ankle):
    s = side[0]
    ankle = V(ankle.x, ankle.y, ANKLE_Z)
    shin = (ankle - knee).normalized()
    # Breeches to below the knee, ending in a cuff wider than the bare shin.
    with bone(f'thigh_{s}'):
        bent_tube(f'thigh-{side}', [hip, knee, knee + 0.015 * shin], [0.068, 0.058, 0.056], M['breeches'])
    with bone(f'shin_{s}'):
        top = -SHIN_TOP / (ankle - knee).length
        tube(f'shin-{side}', knee, ankle, [(top, 0.043), (1, 0.032)], M['skin'])
    joint(f'hip_{s}', hip)
    joint(f'knee_{s}', knee)
    joint(f'ankle_{s}', ankle)


def legs():
    leg('right', R_HIP, R_KNEE, R_ANKLE)
    leg('left', L_HIP, L_KNEE, L_ANKLE)
    with bone('foot_r'):
        foot('foot-right', R_ANKLE, R_YAW, 1)
    with bone('foot_l'):
        foot('foot-left', L_ANKLE, L_YAW, -1)


# Body --------------------------------------------------------------------------------------------

# Octagons from the hem of his mail to the shoulders: z, half-width, half-depth and centre y. In two
# pieces, which bend at the belt, as Frodo's: on his hips, the mail's hem below the surcoat's, the
# surcoat's skirt and the sash; on his spine, the surcoat from a ring inside the sash up.
TORSO = [
    (0.185, 0.14, 0.12, 0.012),  # the mail's hem, flared over his breeches (jagged below)
    (0.225, 0.146, 0.126, 0.01),  # the surcoat's hem
    (0.28, 0.138, 0.118, 0.004),  # the sash's lower edge
    (0.34, 0.146, 0.128, -0.006),  # the sash's upper edge
]
TORSO_BANDS = [0, 1, 2]  # mail, surcoat, sash
HEM_JAG = 0.018  # every other point of the mail's hem hangs this much lower
CHEST = [
    (0.31, 0.128, 0.108, 0.0),  # inside the sash
    (0.4, 0.15, 0.134, -0.014),  # the belly, a little round
    (0.47, 0.144, 0.12, -0.01),  # chest
    (0.525, 0.118, 0.09, 0.0),  # shoulders, open above under the collar
]
PELVIS, WAIST = V(0, 0.008, 0.27), V(0, -0.002, 0.31)
# The mail's collar, round his neck above the surcoat.
COLLAR = [(0.515, 0.12, 0.092, 0.0), (0.575, 0.064, 0.058, -0.008)]


def torso():
    rings = [ellipse(0, cy, z, rx, ry, 8, 22.5) for z, rx, ry, cy in TORSO]
    for i, p in enumerate(rings[0]):
        p.z -= HEM_JAG * (i % 2)
    verts, faces, bands = loft(rings)
    face_mats = [TORSO_BANDS[b] for b in bands]
    with bone('hips'):
        part('torso', verts, faces, [M['mail'], M['surcoat'], M['team']], face_mats,
             inside=lambda c: V(0, -0.01, c.z))
    rings = [ellipse(0, cy, z, rx, ry, 8, 22.5) for z, rx, ry, cy in CHEST]
    verts, faces, _ = loft(rings)
    with bone('spine'):
        part('chest', verts, faces, M['surcoat'], inside=lambda c: V(0, -0.01, c.z))
        tree(rings)
        collar = [ellipse(0, cy, z, rx, ry, 8, 22.5) for z, rx, ry, cy in COLLAR]
        verts, faces, _ = loft(collar)
        part('collar', verts, faces, M['mail'], inside=lambda c: V(0, -0.004, c.z))
    with bone('head'):
        tube('neck', V(0, 0.005, 0.54), V(0, -0.012, 0.625), [(0, 0.044), (1, 0.043)], M['skin'])
    joint('pelvis', PELVIS)
    joint('waist', WAIST)


# The White Tree, as a flat emblem: (u, v) with u across, -0.5 to 0.5, and v up, 0 to 1. A trunk on
# spreading roots, under a broad crown of five round boughs fanned from its middle, as on the 3★
# Pippin's surcoat (pippin-3.py). The top of the trunk is part of the crown's outline.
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
TREE_SIZE = 0.116, 0.13  # its width and height on his breast
TREE_FOOT = 0.345  # the height of its roots, above the sash


def tree(rings):
    """The Tree in silver on the breast of the surcoat, laid on its front."""
    front = []
    for low, high in ((0, 1), (1, 2), (2, 3)):
        for a, b in ((4, 5), (5, 6), (6, 7)):
            p, q, r, t = rings[low][a], rings[low][b], rings[high][b], rings[high][a]
            front += [(p, q, r), (p, r, t)]
    w, h = TREE_SIZE
    verts = []
    for u, v in TREE_POINTS:
        x, z = w * u, TREE_FOOT + h * v
        verts.append(V(x, on_surface(front, x, z) - 0.005, z))
    part('tree', verts, TREE_FACES, M['tree'], outward=V(0, -1, 0))


def fittings():
    """The sash's buckle, on his hips."""
    with bone('hips'):
        box('buckle', V(0, -0.122, 0.31), [V(1, 0, 0), V(0, 0, 1), V(0, 1, 0)], (0.025, 0.022, 0.008), M['trim'],
            0.85)


# Head --------------------------------------------------------------------------------------------

# Octagons with a corner at the front, from under the chin to the crown: z, half-width, half-depth
# and centre y. A round young face with full cheeks, widest below the eyes.
HEAD = [
    (0.585, 0.047, 0.043, -0.05),  # under the chin
    (0.617, 0.095, 0.089, -0.03),  # the jaw and the mouth
    (0.675, 0.124, 0.11, -0.018),  # round cheeks, the widest
    (0.737, 0.121, 0.109, -0.012),  # the eyes and the temples
    (0.795, 0.105, 0.097, -0.008),  # the forehead, under the curls, open above
]
EYE_Z = 0.713


def head():
    rings = [ellipse(0, cy, z, rx, ry, 8, 0) for z, rx, ry, cy in HEAD]
    verts, faces, _ = loft(rings)
    faces.append(tuple(range(8)))  # under the chin
    part('head', verts, faces, M['skin'], inside=lambda c: V(0, -0.02, min(max(c.z, 0.635), 0.785)))

    def plane(a, b, low, high):
        p, q, r, s = rings[low][a], rings[low][b], rings[high][b], rings[high][a]
        return [(p, q, r), (p, r, s)]

    cheeks = plane(5, 6, 2, 3) + plane(6, 7, 2, 3)
    jaw = plane(5, 6, 1, 2) + plane(6, 7, 1, 2)
    brow = cheeks + plane(5, 6, 3, 4) + plane(6, 7, 3, 4)

    # Big round eyes, a little wide apart, just proud of the face.
    for s in (-1, 1):
        x, z = s * 0.045, EYE_Z
        corners = [(x - 0.017, z), (x - 0.009, z + 0.015), (x + 0.009, z + 0.015), (x + 0.017, z),
                   (x + 0.009, z - 0.014), (x - 0.009, z - 0.014)]
        verts = [V(u, on_surface(cheeks, u, w) - 0.005, w) for u, w in corners]
        part(f'eye-{s}', verts, [(0, 1, 2, 3, 4, 5)], M['eyes'], outward=V(0, -1, 0))

    # A wide, cheeky grin.
    corners = [(-0.042, 0.656), (0, 0.638), (0.042, 0.656), (0, 0.627)]
    verts = [V(x, on_surface(jaw, x, z) - 0.004, z) for x, z in corners]
    part('mouth', verts, [(0, 3, 1), (1, 3, 2)], M['mouth'], outward=V(0, -1, 0))

    # A short, round nose.
    top, tip, under = V(0, -0.127, 0.709), V(0, -0.15, 0.684), V(0, -0.133, 0.668)
    left, right = V(0.026, -0.121, 0.682), V(-0.026, -0.121, 0.682)
    verts = [top, left, under, right, tip]
    faces = [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)]
    part('nose', verts, faces, M['skin'], inside=V(0, -0.1, 0.685))

    # Brows raised high at the inner ends, curious.
    for s in (-1, 1):
        verts = [V(s * 0.02, 0, 0.761), V(s * 0.07, 0, 0.754), V(s * 0.069, 0, 0.745), V(s * 0.022, 0, 0.752)]
        verts = [V(p.x, on_surface(brow, p.x, p.z) - 0.006, p.z) for p in verts]
        part(f'brow-{s}', verts, [(0, 1, 2, 3)], M['brows'], outward=V(0, -1, 0.2))

    # Ears a little pointed, through the curls at the sides.
    for s in (-1, 1):
        base = [V(s * 0.118, -0.018, 0.671), V(s * 0.12, 0.028, 0.683), V(s * 0.115, 0.014, 0.735),
                V(s * 0.118, -0.022, 0.72)]
        tip = V(s * 0.16, 0.028, 0.75)
        faces = [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)]
        part(f'ear-{s}', base + [tip], faces, M['skin'], inside=V(s * 0.09, 0.0, 0.705))


def head_ring(z):
    """The head's half-width, half-depth and centre y at height z."""
    for (z0, *low), (z1, *high) in pairwise(HEAD):
        if z0 <= z <= z1:
            t = (z - z0) / (z1 - z0)
            return [lerp(a, b, t) for a, b in zip(low, high)]
    raise ValueError(z)


# The curls, as Frodo's: a mop round the head from a hairline low at the nape, lifted over the ears,
# and down in a fringe over the forehead: its height at angles from his left (+X) round the back.
HAIRLINE = [(0, 0.75), (45, 0.655), (90, 0.613), (135, 0.655), (180, 0.75), (225, 0.76), (270, 0.772),
            (315, 0.76), (360, 0.75)]
HAIR_POINTS = 16
CURL = 0.018  # how far each curl hangs below the hairline between them
MOP = V(0, -0.006, 0.713), (0.148, 0.142, 0.147)  # the ellipsoid the curls fill: centre and radii
BUMP = 0.2  # how far each other point of the mop stands out, staggered ring to ring, each a curl


def hairline(degrees):
    for (a0, z0), (a1, z1) in pairwise(HAIRLINE):
        if a0 <= degrees <= a1:
            return lerp(z0, z1, (degrees - a0) / (a1 - a0))
    raise ValueError(degrees)


def hair():
    centre, (rx, ry, rz) = MOP
    n = HAIR_POINTS
    rings = [[], [], [], []]
    high = set()  # the points that stand out
    for i in range(n):
        a = math.tau * i / n
        cos, sin = math.cos(a), math.sin(a)
        z = hairline(360 * i / n)
        curl = i % 2 == 1
        z0 = z - CURL if curl else z + 0.006
        hx, hy, hc = head_ring(z0)
        rings[0].append(V(0.94 * hx * cos, hc + 0.94 * hy * sin, z0))
        low = math.asin((z + 0.028 - centre.z) / rz)
        for k, t in enumerate((0.0, 0.4, 0.75)):
            up = low + (math.pi / 2 - low) * t
            out = (i + k) % 2 == 1
            if out:
                high.add((k + 1) * n + i)
            r = math.cos(up) * (1 + BUMP * out)
            z = rz * math.sin(up) * (1 + 0.5 * BUMP * out) - (0.022 if out and k == 0 else 0.0)
            rings[k + 1].append(centre + V(rx * r * cos, ry * r * sin, z))
    verts, quads, _ = loft(rings)
    faces = []
    for a, b, c, d in quads:
        if a in high or c in high:
            faces += [(a, b, d), (b, c, d)]
        else:
            faces += [(a, b, c), (a, c, d)]
    crown = len(verts)
    verts.append(centre + V(0, 0, rz))
    last = 3 * n
    faces += [(last + i, last + (i + 1) % n, crown) for i in range(n)]
    part('hair', verts, faces, M['hair'], inside=centre)


# The helm of the Guard ------------------------------------------------------------------------------

# Small and round, set on his curls, so they show under it all round: a silver cap from a circlet
# over his brows to a low point. Each ring: z, half-width, half-depth and centre y.
HELM = [
    (0.798, 0.156, 0.152, -0.008),  # the circlet's lower edge, on his curls above his brows
    (0.824, 0.158, 0.154, -0.008),  # its upper edge
    (0.83, 0.147, 0.143, -0.006),  # the cap steps in above it
    (0.895, 0.136, 0.132, -0.004),
    (0.955, 0.1, 0.097, 0.0),
]
HELM_TOP = V(0, 0.002, 1.0)  # to a low point


def helm():
    rings = [ellipse(0, cy, z, rx, ry, 8, 0) for z, rx, ry, cy in HELM]
    verts, faces, _ = loft(rings)
    apex, last = len(verts), (len(rings) - 1) * 8
    verts.append(HELM_TOP)
    faces += [(last + i, last + (i + 1) % 8, apex) for i in range(8)]
    part('helm', verts, faces, M['silver'], inside=lambda c: V(0, 0.0, min(c.z, 0.9)))
    for side in (-1, 1):
        wing(side)


# A wing of a sea-bird, as (out, up) from its root on the side of the helm: a body fanned from the root
# and three primaries along its trailing edge, swept up and back.
WING = [(0, 0), (0, 0.1), (0.09, 0.2), (0.25, 0.28), (0.17, 0.19), (0.25, 0.15), (0.14, 0.11),
        (0.2, 0.06), (0.08, 0.035)]
WING_FACES = [(0, 8, 6), (0, 6, 4), (0, 4, 2), (0, 2, 1), (2, 4, 3), (4, 6, 5), (6, 8, 7)]
WING_ROOT = V(0.142, 0.03, 0.822)
WING_OUT, WING_UP = 0.46, 0.62  # its size out from the helm and up it: taller than wide
WING_SWEEP = 38  # degrees back from straight out to the side
WING_LIFT = 0.1  # how far the wing leans out as it rises


def wing(side):
    sweep = math.radians(WING_SWEEP)
    out = V(side * math.cos(sweep), math.sin(sweep), 0)
    root = V(side * WING_ROOT.x, WING_ROOT.y, WING_ROOT.z)
    rise = V(side * WING_LIFT, 0, 1)
    verts = [root + WING_OUT * s * out + WING_UP * t * rise for s, t in WING]
    part(f'wing-{side}', verts, WING_FACES, M['feathers'], outward=out.cross(rise) * side)


# Arms --------------------------------------------------------------------------------------------

# The right arm, built where it ends up after the twist: cocked back beside his head with the stone,
# the elbow high and out. The left hangs at his side, built square and twisted with his body.
R_SHOULDER, R_ELBOW, R_WRIST = twisted(V(-0.125, 0.005, 0.5)), V(-0.245, 0.045, 0.6), V(-0.27, 0.05, 0.745)
L_SHOULDER, L_ELBOW = V(0.125, 0.005, 0.5), V(0.17, 0.0, 0.39)
L_WRIST, L_FIST = V(0.15, -0.09, 0.33), V(0.135, -0.13, 0.32)
ELBOW = 0.02  # how far each half of a sleeve reaches past the elbow, inside the other, so it can bend


def left_arm():
    """His left arm, hanging at his side: a sleeve of mail in two that overlap at the elbow, and a
    fist. Built square, and twisted with his body."""
    with bone('upper_arm_l'):
        past = 1 + ELBOW / (L_ELBOW - L_SHOULDER).length
        tube('sleeve-left', L_SHOULDER, L_ELBOW, [(0, 0.05), (past, 0.047)], M['mail'])
    with bone('forearm_l'):
        tube('cuff-left', L_ELBOW, L_WRIST, [(-ELBOW / (L_WRIST - L_ELBOW).length, 0.048), (1, 0.04)], M['mail'])
    ahead = (L_FIST - L_WRIST).normalized()
    side = V(1, 0, 0)
    up = (side - side.dot(ahead) * ahead).normalized()
    with bone('hand_l'):
        box('fist-left', L_WRIST + 0.03 * ahead, [ahead, up, ahead.cross(up)], (0.038, 0.04, 0.042), M['skin'], 0.86)
    for name, point in (('shoulder', L_SHOULDER), ('elbow', L_ELBOW), ('wrist', L_WRIST),
                        ('fist', L_WRIST + 0.068 * ahead)):
        joint(f'{name}_l', point)


def throwing_arm():
    with bone('upper_arm_r'):
        past = 1 + ELBOW / (R_ELBOW - R_SHOULDER).length
        tube('sleeve-right', R_SHOULDER, R_ELBOW, [(0, 0.05), (past, 0.047)], M['mail'])
    with bone('forearm_r'):
        tube('cuff-right', R_ELBOW, R_WRIST, [(-ELBOW / (R_WRIST - R_ELBOW).length, 0.048), (1, 0.04)], M['mail'])
    ahead = (R_WRIST - R_ELBOW).normalized()
    back = V(0, 1, 0)
    up = (back - back.dot(ahead) * ahead).normalized()  # the palm faces back, away from the target
    across = ahead.cross(up)
    fist = R_WRIST + 0.03 * ahead
    with bone('hand_r'):
        box('fist-right', fist, [ahead, up, across], (0.038, 0.04, 0.042), M['skin'], 0.86)
    # The stone, bigger than life so it reads, held in his fingers on top of the fist, on a bone of its
    # own, so it can be thrown and another taken from the pouch (../clips.py, Stone).
    stone = fist + 0.06 * ahead + 0.016 * up
    with bone('stone'):
        lump('stone', stone, (0.062, 0.058, 0.054), M['stone'], seed=3, rough=0.12)
    joint('shoulder_r', R_SHOULDER)
    joint('elbow_r', R_ELBOW)
    joint('wrist_r', R_WRIST)
    joint('fist_r', fist + 0.038 * ahead)  # the end of the hand
    joint('stone_mid', stone)
    joint('stone_top', stone + 0.05 * ahead)


# The pouch of stones -----------------------------------------------------------------------------

POUCH = V(-0.165, -0.05, 0.31)  # the middle of its mouth, hung from his belt at his right hip
POUCH_RING = [(-0.004, 0.05), (-0.028, 0.053)]  # the ring round its neck: z below the mouth, radius


def pouch():
    # A bulging leather bag of hexagons, from its frilled mouth, gathered at the neck by its
    # drawstring, round to a blunt bottom.
    profile = [(0.0, 0.05), (-0.016, 0.034), (-0.042, 0.064), (-0.078, 0.07), (-0.108, 0.04)]  # z, radius
    rings = [ellipse(POUCH.x, POUCH.y, POUCH.z + dz, r, r * 0.85, 6, 0) for dz, r in profile]
    verts, faces, _ = loft(rings)
    faces.append(tuple(range(24, 30)))
    part('pouch', verts, faces, M['leather'], inside=lambda c: V(POUCH.x, POUCH.y, max(c.z, POUCH.z - 0.1)))
    # A metal ring round its neck, over the drawstring, where it hangs from his belt.
    rings = [ellipse(POUCH.x, POUCH.y, POUCH.z + dz, r, r * 0.85, 6, 0) for dz, r in POUCH_RING]
    verts, faces, _ = loft(rings)
    part('pouch-ring', verts, faces, M['trim'], inside=lambda c: V(POUCH.x, POUCH.y, c.z))
    # A stone in its mouth.
    lump('pebble-1', POUCH + V(-0.004, -0.002, 0.014), 0.038, M['stone'], seed=7, rough=0.15)
    joint('pouch', POUCH + V(0, 0, -0.06))  # where a stone waits inside it, to be taken out


# Where his head turns, inside the mail's collar, and the top of his helm.
NECK, CROWN = V(0, 0.0, 0.575), V(0, 0.002, 1.0)

# His clips (../clips.py), a Hobbit's, as Frodo's (frodo.py): his stance and his light, quick run on
# his big feet, the stone carried cocked by his head; a stone thrown overhand from it, and for his cast,
# Stone toss, a stone skimmed side-arm to skip from foe to foe, each then a fresh stone fetched from the
# pouch; and the stone raised wide of his curls.
RIG = Rig(
    bones={'stone': ('hand_r', 'stone_mid', 'stone_top')},
    clips={
        'idle': ('ready', {}),
        'move': ('run', {'heavy': 0.25, 'stride': 0.7, 'lift': 0.45, 'carry': 'steady'}),
        'attack': ('pelt', {}),
        'cast': ('skim', {}),
        'stun': ('dazed', {'low': 0.6}),
        'death': ('knees', {}),
        'victory': ('raise', {'out': 0.35}),
    },
)


def build(blade=None):
    """Makes him in a fresh scene, every part bound to its bone and his joints marked, and returns
    the rig to finish() him with. His 2★ model (pippin-2.py) passes its left arm and the barrow-blade
    in its hand as `blade`, a function that makes them on the left arm's joints, where the twist has
    carried them, before he leans."""
    reset()
    make_materials()
    legs()
    lower = set(bpy.context.scene.objects)
    torso()
    fittings()
    left_arm()
    twist([o for o in bpy.context.scene.objects if o not in lower])
    with bone('head'):
        head()
        hair()
        helm()
    joint('neck', NECK)
    joint('crown', CROWN)
    throwing_arm()
    with bone('hips'):
        pouch()
    if blade is not None:
        blade()
    lean([o for o in bpy.context.scene.objects if o not in lower], HIPS, LEAN)
    return RIG


def main():
    # A 3★ fit: the book model's triangle budget, and the gear model's size limit, since a rigged 3★
    # model has none of its own yet.
    finish('pippin', budget=BOOK_BUDGET, rig=build().geared())


if __name__ == '__main__':
    main()
