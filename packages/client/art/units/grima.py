"""Gríma Wormtongue, counsellor of Théoden and the creature of Saruman: a Sorcerer and Sage of Isengard,
in the Faceted style (docs/viewer-spec.md section 4).

After the books, where he sits at the feet of Théoden's chair: "a wizened figure of a man, with a
pale wise face and heavy-lidded eyes" (The Two Towers, III 6), and after the films' costume design,
pale and thin, lank black hair to his shoulders, robed in black with a heavy collar of fur. A Man,
but bent and shrunken, his head thrust forward and down on his neck, about 1.36 to the top of his
head as he stoops, where a Man stands 1.42. He has no beard and no weapon in sight but a thin knife,
held low in his right hand, its point up along his wrist, with its black sheath at his right hip
under the fur. His left hand is held up before his chest, its fingers curled, as if to wring it with
the other.

His livery, Isengard's (packages/client/src/livery.json): the heavy collar of fur over his shoulders,
open at the front, seen from every side and from above, and the long ends of a stole hanging from
under it down the front of his robe, so his black robe frames the livery from in front and behind.
Everything else is black, pale skin and the steel of his knife.

He is rigged as the Istari are (gandalf.py, saruman.py), his robe to the ground in three pieces: the
chest on the spine, the skirt and the girdle on the hips, and the robe below the knees on a bone of
its own, `robe`, which hangs plumb under him (robed()). His knife is on a bone of its own, `knife`,
from his right hand, so it can be thrown and another drawn from the sheath at his hip, as Pippin's
stones are (pippin.py, ../clips.py, Stone). His attack is the knife flicked overhand at the foe
(pelt), and another drawn; his cast (Wormtongue, whispering to the enemy with the most mana) is a
lean in to whisper, his left hand cupped by his mouth and his head craned forward, the poison let
out at its height (whisper()). His idle and victory are his own (../character/grima.py; ../README.md,
Idle and victory).

His fittings, the clasps on the collar's front edges, the knife's guard and the sheath's chape, use
`trim`, which the client colours iron, silver or gold by star level (docs/viewer-spec.md section 4,
"Star levels"). His 2★ model is grima-2.py, which builds him with a chain of office over his collar
(build()), and his 3★ model grima-3.py.

    blender --background --factory-startup --python-exit-code 1 --python grima.py [-- <out.glb>]

Coordinates are Blender's: z up, the model faces -Y, so his right hand, with the knife, is at -X.
"""

import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from kit import (  # noqa: E402
    EYES,
    STEEL,
    V,
    bone,
    box,
    cone,
    ellipse,
    finish,
    loft,
    material,
    nearest_on_line,
    on_surface,
    part,
    reset,
    segment,
    stoop,
    team_material,
    trim_material,
    tube,
)
from clips import Body, Keys, fit, frames_for, robed, timed  # noqa: E402
from rig import Clip, Rig, joint  # noqa: E402

# Gríma's own colours (sRGB). His robe is black, lifted so its facets show; his skin a sickly pale.
ROBE = 0x2C2A29
HAIR = 0x161514  # lank black hair
STREAK = 0x161514  # his brows
SKIN = 0xD9C6B4
LEATHER = 0x231F1C  # his girdle, shoes and sheath, black leather

M = {}  # materials by name, made once the scene is reset

SCALE = 0.95  # he is built on Saruman's measure (saruman.py) and shrunk to a smaller man's at the end


def make_materials():
    M.update(
        team=team_material(),
        robe=material('robe', ROBE, roughness=0.9),
        hair=material('hair', HAIR, roughness=0.9),
        streak=material('streak', STREAK, roughness=0.9),
        skin=material('skin', SKIN, roughness=0.85),
        eyes=material('eyes', EYES, roughness=0.6),
        leather=material('leather', LEATHER, roughness=0.8),
        steel=material('steel', STEEL, roughness=0.45, metallic=0.1),
        trim=trim_material(),  # fittings, recoloured by star
    )


def front_triangles(rings, closed=True):
    """The forward-facing triangles of a lofted surface, to place things on its front with
    on_surface()."""
    verts, faces, _ = loft(rings, closed)
    triangles = []
    for a, b, c, d in faces:
        for t in ((verts[a], verts[b], verts[c]), (verts[a], verts[c], verts[d])):
            facing = (t[1] - t[0]).cross(t[2] - t[0])
            if (t[0] + t[1] + t[2]).y < 0 and abs(facing.y) > 0.2 * facing.length:
                triangles.append(t)
    return triangles


# Robe: black to the ground, a black girdle ------------------------------------------------------

# The skirt below the girdle, in twelve pleats that are deepest at the hem: z, half-width,
# half-depth, centre y and the depth of the pleats. It is in two pieces: the robe below the knees on
# its own bone, which hangs plumb under him (../clips.py, robed()), from the middle of the knees' ring
# to the middle of the hem; and the skirt above on his hips, reaching down inside it to a ring a little
# inside the robe (KNEES_INSIDE), so no gap opens as he sinks into it.
SKIRT = [
    (0.0, 0.258, 0.236, 0.012, 0.032),  # the hem, on the ground
    (0.40, 0.212, 0.188, 0.006, 0.018),
    (0.80, 0.166, 0.14, 0.0, 0.0),  # under the girdle
]
KNEES_INSIDE = (0.31, 0.214, 0.19, 0.007, 0.018)
ROBE_TOP, ROBE_FOOT = V(0, 0.006, 0.40), V(0, 0.012, 0.0)

# The robe from the girdle up, in octagons: z, half-width, half-depth and centre y. It bends at the
# girdle: the girdle on his hips, and the chest on his spine from a ring inside the girdle
# (INSIDE_GIRDLE) up, in as many bands as it had.
TORSO = [
    (0.775, 0.172, 0.146, 0.0),  # girdle, lower edge
    (0.83, 0.178, 0.15, 0.0),  # girdle, upper edge
    (1.075, 0.212, 0.148, 0.01),  # shoulders
    (1.19, 0.092, 0.088, 0.02),  # neck
]
INSIDE_GIRDLE = (0.79, 0.164, 0.138, 0.0)
# His spine bends about the back of his waist, as Gandalf's does, so his chest stays down inside the
# girdle as he bends.
PELVIS, WAIST = V(0, 0.0, 0.68), V(0, 0.09, 0.80)


def pleated(z, rx, ry, cy, pleat):
    ring = []
    for i in range(12):
        a = math.tau * i / 12
        k = pleat if i % 2 else 0.0
        ring.append(V((rx + k) * math.cos(a), cy + (ry + k) * math.sin(a), z))
    return ring


def skirt_rings():
    return [pleated(*level) for level in SKIRT]


def torso_rings():
    return [ellipse(0, cy, z, rx, ry, 8, 22.5) for z, rx, ry, cy in TORSO]


def robe():
    rings = skirt_rings()
    with bone('robe'):
        verts, faces, _ = loft(rings[:2])
        part('robe-hem', verts, faces, M['robe'], inside=lambda c: V(0, 0.01, c.z))
    with bone('hips'):
        verts, faces, _ = loft([pleated(*KNEES_INSIDE)] + rings[1:])
        part('skirt', verts, faces, M['robe'], inside=lambda c: V(0, 0.01, c.z))
    joint('robe_top', ROBE_TOP)
    joint('robe_foot', ROBE_FOOT)

    rings = torso_rings()
    with bone('hips'):
        verts, faces, _ = loft(rings[:2])
        part('girdle', verts, faces, M['leather'], inside=lambda c: V(0, 0.01, c.z))
    z, rx, ry, cy = INSIDE_GIRDLE
    with bone('spine'):
        verts, faces, _ = loft([ellipse(0, cy, z, rx, ry, 8, 22.5)] + rings[2:])
        part('torso', verts, faces, M['robe'], inside=lambda c: V(0, 0.01, c.z))
    joint('pelvis', PELVIS)
    joint('waist', WAIST)


# Only the toes of his shoes show under the hem. His legs are hidden under the robe: only their joints
# are marked, the hip, the knee a little forward of the line from it to the ankle, so it bends
# forward, the ankle over the shoe and the toe it rolls over.
SHOES = [(V(-0.085, -0.13, 0), -10), (V(0.09, -0.12, 0), 12)]  # heel and yaw
HIP_X, HIP_Z, KNEE_AHEAD = 0.09, 0.68, 0.025


def shoes():
    for k, (at, yaw) in enumerate(SHOES):
        s = 'r' if at.x < 0 else 'l'
        turn = Matrix.Rotation(math.radians(yaw), 3, 'Z')
        toe = [V(0.026, -0.13, 0.014), V(-0.026, -0.13, 0.014)]  # a broad, blunt toe
        sides = [V(0.052, -0.06, 0), V(-0.052, -0.06, 0)]
        instep, back = V(0, -0.07, 0.064), V(0, 0.03, 0.04)
        verts = [at + turn @ p for p in toe + sides + [instep, back]]
        faces = [(0, 1, 4), (0, 4, 2), (1, 3, 4), (2, 4, 5), (4, 3, 5), (0, 2, 3, 1)]
        with bone(f'foot_{s}'):
            part(f'shoe-{k}', verts, faces, M['leather'], inside=at + V(0, -0.04, 0.02))
        ankle = at + turn @ V(0, -0.02, 0.06)
        hip = V(math.copysign(HIP_X, at.x), 0.0, HIP_Z)
        joint(f'hip_{s}', hip)
        joint(f'knee_{s}', hip.lerp(ankle, 0.5) + KNEE_AHEAD * (turn @ V(0, -1, 0)))
        joint(f'ankle_{s}', ankle)
        joint(f'toe_{s}', at + turn @ V(0, -0.12, 0.015))


# Team colour: a heavy collar of fur over his shoulders, and a stole down the front ---------------------------------------------

# The collar from the neckline down, open at the front, as Saruman's cape (saruman.py): z at the front and at the back, half-width,
# half-depth, centre y, how deep its folds stand out, and half the opening (degrees).
CAPE = [
    (1.15, 1.17, 0.135, 0.125, 0.015, 0.0, 34),  # the neckline
    (1.07, 1.095, 0.258, 0.19, 0.012, 0.0, 40),  # over the shoulders
    (0.92, 0.83, 0.288, 0.218, 0.02, 0.018, 44),  # the hem, lowest down his back
]
N_CAPE = 13  # points round, from the left edge of the opening round the back to the right


def cape_ring(front, back, rx, ry, cy, fold, opening):
    ring = []
    for i in range(N_CAPE):
        a = math.radians(-90 + opening + (360 - 2 * opening) * i / (N_CAPE - 1))
        z = front + (back - front) * (1 + math.sin(a)) / 2
        k = 1 + (fold / ry if i % 2 else 0)
        ring.append(V(k * rx * math.cos(a), cy + k * ry * math.sin(a), z))
    return ring


CLASP = (0.026, 0.034, 0.012)  # the clasps on the cape's front edges: half-width, half-height, depth


def cape():
    rings = [cape_ring(*level) for level in CAPE]
    verts, faces, _ = loft(rings, closed=False)
    with bone('spine'):
        part('cape', verts, faces, M['team'], inside=lambda c: V(0, 0.01, c.z))

    # A clasp on each front edge of the collar over his chest, where it lies over the stole: a low
    # lozenge on its face, square to it.
    _, _, rx, ry, cy, _, _ = CAPE[1]
    w, h, d = CLASP
    for k, edge in enumerate((rings[1][0], rings[1][-1])):
        out = V(edge.x / rx**2, (edge.y - cy) / ry**2, 0).normalized()
        across = V(0, 0, 1).cross(out)
        centre = edge + V(0, 0, -0.03) + 0.004 * out
        verts = [centre + w * across, centre + h * V(0, 0, 1), centre - w * across, centre - h * V(0, 0, 1),
                 centre + d * out, centre - 0.006 * out]
        faces = [(i, (i + 1) % 4, 4) for i in range(4)] + [(i, (i + 1) % 4, 5) for i in range(4)]
        with bone('spine'):  # with the cape
            part(f'clasp-{k}', verts, faces, M['trim'], inside=centre)


# The stole's ends hang from under the collar down his front on either side of his chest, to above his
# knees, clear of the robe below them, which the body sinks into: z, then x of the inner edge, the
# middle and the outer edge on his left (mirrored on his right).
# It bends at the girdle: the spine carries it down over the girdle (STOLE_SPLIT); its ends are on the
# hips, from a level tucked under it above the girdle (STOLE_TUCK: its height and how far behind).
STOLE = [
    (1.15, 0.058, 0.08, 0.102),  # at the neck
    (1.03, 0.092, 0.128, 0.164),  # over the chest
    (0.81, 0.07, 0.105, 0.14),  # over the girdle
    (0.46, 0.068, 0.106, 0.144),  # the end, above the knee, clear of the robe below it
]
STOLE_OFF = 0.014  # how far it stands in front of the robe
STOLE_SPLIT, STOLE_TUCK = 2, (0.85, 0.004)


def stole():
    upper = front_triangles(torso_rings())
    lower = front_triangles(skirt_rings())
    (z1, *x1), (z2, *x2) = STOLE[STOLE_SPLIT - 1], STOLE[STOLE_SPLIT]
    tuck_z, tuck_back = STOLE_TUCK
    t = (tuck_z - z2) / (z1 - z2)
    tuck = (tuck_z, *[b + t * (a - b) for a, b in zip(x1, x2)])
    for s in (-1, 1):
        def ring(z, xs, off):
            surface = upper if z >= 0.8 else lower
            points = [V(s * x, on_surface(surface, s * x, z) - off, z) for x in xs]
            return points if s > 0 else list(reversed(points))

        rings = [ring(z, xs, STOLE_OFF) for z, *xs in STOLE]
        with bone('spine'):
            verts, faces, _ = loft(rings[:STOLE_SPLIT + 1], closed=False)
            part(f'stole-{s}', verts, faces, M['team'], outward=V(0, -1, 0))
        with bone('hips'):
            first = ring(tuck[0], tuck[1:], STOLE_OFF - tuck_back)
            verts, faces, _ = loft([first] + rings[STOLE_SPLIT + 1:], closed=False)
            part(f'stole-end-{s}', verts, faces, M['team'], outward=V(0, -1, 0))


# Head ----------------------------------------------------------------------------------------------

HEAD_STOOP = (1.1, 1.49, 0.075, 0.035)  # stoop() from and to these heights, by this much forward and down
NECK = V(0, 0.01, 1.19)  # where the head turns, inside the collar

# The face: a shallow pyramid of planes round the root of the nose, long, from the high hairline
# round the cheekbones to the chin.
FACE_RIM = [
    V(-0.084, -0.1, 1.44), V(0.084, -0.1, 1.44), V(0.122, -0.08, 1.31),
    V(0.068, -0.124, 1.218), V(0, -0.136, 1.205), V(-0.068, -0.124, 1.218), V(-0.122, -0.08, 1.31),
]
FACE_ROOT = V(0, -0.154, 1.36)


def face():
    with bone('head'):
        features()


def features():
    rim, root = FACE_RIM, FACE_ROOT
    plate = [(rim[i], rim[(i + 1) % 7], root) for i in range(7)]
    part('face', rim + [root], [(i, (i + 1) % 7, 7) for i in range(7)], M['skin'], outward=V(0, -1, 0))

    # His hair is set back from his face: the skin of the high forehead runs up and back from the
    # plate to the hairline, and round the temples and cheeks to the hair at his sides.
    ends = [level[-1] for level in HAIR_LEVELS]
    for s in (-1, 1):
        hairline = [V(s * p.x, p.y, p.z) for p in ends]
        i, j, k = (1, 2, 3) if s > 0 else (0, 6, 5)  # the rim's top, cheekbone and jaw on this side
        verts = [rim[i], hairline[0], hairline[1], rim[j], hairline[2], rim[k]]
        part(f'temple-{s}', verts, [(0, 1, 2, 3), (3, 2, 4, 5)], M['skin'], inside=V(0, 0.0, 1.33))
    top = [rim[0], rim[1], ends[0], V(-ends[0].x, ends[0].y, ends[0].z)]
    part('forehead', top, [(0, 1, 2, 3)], M['skin'], inside=V(0, 0.0, 1.33))

    # Heavy-lidded dark eyes under the brows, laid just proud of the plate.
    for s in (-1, 1):
        corners = [(s * 0.026, 1.352), (s * 0.088, 1.358), (s * 0.06, 1.333)]
        verts = [V(x, on_surface(plate, x, z) - 0.006, z) for x, z in corners]
        part(f'eye-{s}', verts, [(0, 1, 2)], M['eyes'], outward=V(0, -1, 0))

    # A long straight nose.
    top, bridge, tip = V(0, -0.154, 1.378), V(0, -0.192, 1.33), V(0, -0.222, 1.274)
    left, right, under = V(-0.04, -0.152, 1.272), V(0.04, -0.152, 1.272), V(0, -0.168, 1.257)
    verts = [top, bridge, tip, left, right, under]
    faces = [(0, 3, 1), (0, 1, 4), (1, 3, 2), (1, 2, 4), (3, 5, 2), (5, 4, 2)]
    part('nose', verts, faces, M['skin'], inside=V(0, -0.12, 1.3))

    # Black brows, each a wedge rising from the root of the nose to the temple.
    for s in (-1, 1):
        inner = [V(s * 0.012, -0.15, 1.382), V(s * 0.012, -0.174, 1.372), V(s * 0.012, -0.153, 1.362)]
        mid = [V(s * 0.07, -0.118, 1.394), V(s * 0.072, -0.146, 1.386), V(s * 0.07, -0.124, 1.375)]
        tip = V(s * 0.104, -0.096, 1.392)
        verts = inner + mid + [tip]
        faces = [(0, 1, 4, 3), (1, 2, 5, 4), (2, 0, 3, 5), (3, 4, 6), (4, 5, 6), (5, 3, 6), (0, 2, 1)]
        part(f'brow-{s}', verts, faces, M['streak'], inside=sum(verts, Vector()) / len(verts))


# The hair: a C open at the face, from his left temple round the back to his right, its ends set back
# from the face where the skin of his temples meets them, with locks standing out round it and ending
# in points at his jaw and nape; the crown closes it over the top.
HAIR_ANGLES = [-40, -5, 30, 60, 90, 120, 150, 185, 220]
HAIR_LOCKS = [0, 0, 1, 0, 1, 0, 1, 0, 0]  # the points that stand out as the ridge of a lock
HAIR_LEVELS = [  # z at the sides and at the back, half-width, half-depth, centre y and how far the
    # locks stand out; then where its ends are on his left
    (1.44, 1.415, 0.128, 0.134, 0.0, 0.006, V(0.1, -0.082, 1.47)),  # the hairline, set back
    (1.33, 1.33, 0.141, 0.158, 0.008, 0.012, V(0.14, -0.042, 1.33)),  # over the ears; the skull
    (1.21, 1.21, 0.13, 0.13, 0.02, 0.014, V(0.118, -0.04, 1.215)),  # the jaw; the nape
]
HAIR_TIPS = [0, -0.015, -0.03, 0.0, -0.03, 0.0, -0.03, -0.015, 0]  # how far each lock hangs lower
CROWN = (1.478, 0.085, 0.09, 0.012)  # z, half-width, half-depth and centre y of the ring under the top
CROWN_TOP = V(0, 0.012, 1.488)

# The rest of his lank hair falls from the back of his skull to his collar, narrower than his head, in
# three locks: z, then (x, y) of its edge on his left, the lock there, the parting and the middle lock.
# It lies on his back, on the spine, but its top, under the back of his skull, follows his head.
FALL = [
    (1.30, [(0.09, 0.1), (0.065, 0.145), (0.033, 0.15), (0.0, 0.158)]),  # under the back of the skull
    (1.19, [(0.1, 0.13), (0.072, 0.172), (0.036, 0.172), (0.0, 0.18)]),  # the nape
    (1.08, [(0.112, 0.208), (0.08, 0.245), (0.04, 0.243), (0.0, 0.255)]),  # the ends, on his collar
]
FALL_TIPS = [0.04, -0.03, 0.03, -0.04]  # how far the end at each of those hangs lower (-) or higher


def hair(fall=True):
    # His hair on his head, and its fall to his collar behind.
    rings = []
    last = len(HAIR_LEVELS) - 1
    for k, (side, back, rx, ry, cy, lock, end) in enumerate(HAIR_LEVELS):
        ring = []
        for i, a in enumerate(map(math.radians, HAIR_ANGLES)):
            out = lock * HAIR_LOCKS[i]
            z = side + (back - side) * max(0.0, math.sin(a)) ** 2 + (HAIR_TIPS[i] if k == last else 0.0)
            ring.append(V((rx + out) * math.cos(a), cy + (ry + out) * math.sin(a), z))
        ring[0], ring[-1] = end, V(-end.x, end.y, end.z)
        rings.append(ring)
    with bone('head'):
        verts, faces, _ = loft(rings, closed=False)
        part('hair', verts, faces, M['hair'], inside=lambda c: V(0, 0.02, c.z))

        # The crown: the hairline ring closed across his brow, a smaller ring and the top.
        z, rx, ry, cy = CROWN
        top = [V(rx * math.cos(a), cy + ry * math.sin(a), z) for a in map(math.radians, HAIR_ANGLES)]
        verts, faces, _ = loft([rings[0], top])
        apex = len(verts)
        verts.append(CROWN_TOP)
        m = len(top)
        faces += [(m + i, m + (i + 1) % m, apex) for i in range(m)]
        part('crown', verts, faces, M['hair'], inside=V(0, 0.0, 1.36))
    joint('neck', NECK)
    joint('crown', CROWN_TOP)
    if not fall:
        return

    rings = []
    for k, (z, half) in enumerate(FALL):
        tips = FALL_TIPS if k == len(FALL) - 1 else [0.0] * 4
        left = [V(x, y, z + dz) for (x, y), dz in zip(half, tips)]
        right = [V(-p.x, p.y, p.z) for p in reversed(left[:-1])]
        rings.append(right + left)
    verts, faces, _ = loft(rings, closed=False)
    with bone('spine', follows=lambda p: 'head' if p.z > 1.25 else None):
        part('fall', verts, faces, M['hair'], inside=lambda c: V(0, 0.0, c.z))


# Arms: black sleeves, the knife low in his right hand, his left held up before his chest -----------


def sleeve(side, shoulder, elbow, wrist, hand):
    """The sleeve to the elbow, and the bell sleeve and the bare wrist on the forearm, each on its bone,
    with the joints of the arm; `hand` is the end of the hand, where the wrist runs to."""
    s = side[0]
    with bone(f'upper_arm_{s}'):
        tube(f'sleeve-{side}', shoulder, elbow, [(0, 0.078), (1.1, 0.07)], M['robe'])
    with bone(f'forearm_{s}'):
        # The wrist runs from inside the sleeve to the middle of the hand, so the hand is held by it.
        stations = [(0, 0.032), (1, 0.03)]
        tube(f'wrist-{side}', elbow.lerp(wrist, 0.55), hand, stations, M['skin'], n=4, phase=45)
        cuff = elbow.lerp(wrist, 0.92)
        rings = segment(elbow, cuff, [(-0.12, 0.066), (0.5, 0.082), (1.0, 0.118)], 6, 30)
        for p in rings[-1]:
            drop = cuff.z - p.z
            if drop > 0:
                p.z -= SLEEVE_DROOP * drop / 0.118
        verts, faces, _ = loft(rings)
        part(f'bell-{side}', verts, faces, M['robe'], inside=nearest_on_line(elbow, cuff))
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', elbow)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', hand)



R_SHOULDER, R_ELBOW, R_WRIST = V(-0.205, 0.005, 1.065), V(-0.3, 0.06, 0.86), V(-0.25, -0.1, 0.8)
L_SHOULDER, L_ELBOW, L_WRIST = V(0.205, 0.005, 1.065), V(0.29, 0.02, 0.87), V(0.14, -0.15, 0.95)
SLEEVE_DROOP = 0.04  # how far the bell of the sleeve hangs below the wrist

# The knife, held in his right fist, its point up: from the fist, how far the guard is, the middle of
# the blade and its point, along the way the fist holds it.
KNIFE_UP = V(0.05, -0.25, 1.0).normalized()
GUARD_AT, KNIFE_MID, KNIFE_TIP = 0.05, 0.13, 0.22
# The sheath, hanging from his girdle at his right hip, before it: its mouth and its tip.
SHEATH_MOUTH, SHEATH_TIP = V(-0.16, -0.105, 0.79), V(-0.175, -0.13, 0.57)


def knife_hand():
    ahead = (R_WRIST - R_ELBOW).normalized()
    fist = R_WRIST + 0.045 * ahead
    sleeve('right', R_SHOULDER, R_ELBOW, R_WRIST, fist)
    with bone('hand_r'):
        box('fist-right', fist, [ahead, KNIFE_UP, ahead.cross(KNIFE_UP)], (0.046, 0.05, 0.05), M['skin'], 0.88)
    # The knife, on a bone of its own, so it can be thrown and another drawn (../clips.py, Stone): a
    # grip, a short guard of trim and a thin blade drawn to a point.
    base = fist + 0.03 * KNIFE_UP
    guard = fist + GUARD_AT * KNIFE_UP
    side = ahead.cross(KNIFE_UP).normalized()
    flat = KNIFE_UP.cross(side)
    with bone('knife'):
        tube('knife-grip', base - 0.07 * KNIFE_UP, guard, [(0, 0.014), (1, 0.014)], M['leather'], n=4, phase=45)
        box('knife-guard', guard, [KNIFE_UP, side, flat], (0.008, 0.035, 0.012), M['trim'])
        tip = fist + KNIFE_TIP * KNIFE_UP
        heel = guard + 0.008 * KNIFE_UP
        verts = [heel + 0.022 * side, heel - 0.022 * side, tip, heel + 0.006 * flat, heel - 0.006 * flat]
        faces = [(0, 3, 2), (3, 1, 2), (1, 4, 2), (4, 0, 2), (0, 1, 3), (0, 4, 1)]
        part('knife-blade', verts, faces, M['steel'], inside=heel.lerp(tip, 0.3))
    joint('knife_mid', fist + KNIFE_MID * KNIFE_UP)
    joint('knife_top', tip)


def sheath():
    """The knife's sheath at his right hip, black leather with a chape of trim; where another knife
    waits in it to be drawn is the joint `pouch` (../clips.py, Stone)."""
    with bone('hips'):
        tube('sheath', SHEATH_MOUTH, SHEATH_TIP, [(0, 0.026), (0.85, 0.02), (1, 0.008)], M['leather'], n=4, phase=45)
        tube('chape', SHEATH_MOUTH.lerp(SHEATH_TIP, 0.82), SHEATH_TIP, [(0, 0.023), (1, 0.01)], M['trim'], n=4,
             phase=45)
    joint('pouch', SHEATH_MOUTH + V(0, 0, -0.04))


def wringing_hand():
    """His left hand held up before his chest, its fingers curled, its knuckles forward."""
    ahead = (L_WRIST - L_ELBOW).normalized()
    fist = L_WRIST + 0.045 * ahead
    sleeve('left', L_SHOULDER, L_ELBOW, L_WRIST, fist)
    up = V(0, 0, 1)
    up = (up - up.dot(ahead) * ahead).normalized()
    with bone('hand_l'):
        box('fist-left', fist, [ahead, up, ahead.cross(up)], (0.046, 0.05, 0.05), M['skin'], 0.85)


# His cast, Wormtongue: he glances aside, then leans in to whisper, craning his head forward and down
# as his left hand comes up cupped by his mouth, the body bowed after it and the knife kept low, at its
# nearest on frame `height`, when the poison is let out (timed()); held a moment, and drawn back.
def whisper(rig, seconds=0.9, height=4):
    """His cast, timed to the sim (timed())."""
    b = Body(rig, 'r')
    n = frames_for(seconds)
    leg = b.leg
    k = Keys(lag={'head': 1})
    k.key(0, **b.still())
    k.key(1, hips_at=V(0, 0.02 * leg, 0.0), spine=V(-4, 0, b.yaw(10)), head=V(2, 0, b.yaw(28)),
          **b.arm('l', b.wrist('l', 0.0, 0.05, 0.05)))
    cupped = b.arm('l', b.near(-0.45, -0.75, 0.42, 'l'), b.tip(-50), (0.6, 0.2, -0.8))
    k.key(height, 'in', **cupped, hips_at=V(0, -0.1 * leg, -0.06 * leg), hips=V(4, 0, b.yaw(4)),
          spine=V(16, 0, b.yaw(-8)), head=V(-12, 0, b.yaw(-14)),
          **b.arm('r', b.wrist('r', 0.0, -0.05, 0.02)))
    k.key(height + 5, 'out', **b.arm('l', b.near(-0.43, -0.72, 0.4, 'l'), b.tip(-50), (0.6, 0.2, -0.8)),
          hips_at=V(0, -0.09 * leg, -0.06 * leg), spine=V(15, 0, b.yaw(-8)), head=V(-10, 0, b.yaw(-12)))
    k.key(n, **b.still())
    return timed(rig, 'cast', Clip(n, k, marks={'height': height}))


# His clips (../clips.py): a stooped, shuffling run, his robe gathered in his left hand; the knife
# flicked overhand at the foe and another drawn from the sheath at his hip (pelt, Stone); his cast
# a lean in to whisper (whisper(), above); dazed, he cowers; falling, he sinks to his knees into his
# robe and lets the knife fall. The robe below his knees hangs plumb under him (robed()).
CLIPS = robed(fit({
    'move': ('run', {'heavy': 0.15, 'stride': 0.34, 'lift': 0.2, 'lean': 12.0, 'off': 'steady'}),
    'attack': ('pelt', {'stone': 'knife'}),
    'cast': whisper,
    'stun': ('dazed', {'low': 0.4}),
    'death': ('knees', {'slump': 0.8, 'dropped': True, 'behind': -0.06}),
}))
BONES = {'robe': ('root', 'robe_top', 'robe_foot'), 'knife': ('hand_r', 'knife_mid', 'knife_top')}


def build(chain=None, palantir=None):
    """Makes him in a fresh scene, every part bound to its bone and his joints marked, and returns
    the rig to finish() him with. His 2★ model (grima-2.py) passes its chain of office as `chain`, made
    on his collar; his 3★ model (grima-3.py) passes the palantír as `palantir`, made in place of his
    wringing left hand."""
    reset()
    make_materials()
    shoes()
    robe()
    cape()
    if chain is not None:
        chain()
    stole()
    built = set(bpy.context.scene.objects)
    face()
    hair()
    # His head is thrust forward and down on his neck, more the higher it is.
    stoop([o for o in bpy.context.scene.objects if o not in built], *HEAD_STOOP)
    knife_hand()
    sheath()
    if palantir is not None:
        palantir()
    else:
        wringing_hand()
    for o in bpy.context.scene.objects:  # shrunk to his size, joints and all
        o.data.transform(Matrix.Scale(SCALE, 4))
    return Rig(bones=BONES, clips=CLIPS)


def main():
    finish('grima', rig=build())


if __name__ == '__main__':
    main()
