"""Bandobras "Bullroarer" Took on his horse: Hobbit, Rider, Captain-in-the-saddle (docs/viewer-spec.md
section 4).

From the books: the Old Took's great-grand-uncle, "so huge (for a hobbit) that he could ride a horse",
four foot five, who charged the goblins of Mount Gram in the Battle of the Green Fields and knocked their
king Golfimbul's head clean off with a wooden club, so that it sailed a hundred yards and went down a
rabbit-hole; and so the game of golf was invented (The Hobbit, I; The Fellowship of the Ring, Prologue).
Neither book nor film gives more of his look, so the rest is this model's own, as a Hobbit after Frodo,
the Hobbits' reference (frodo.py): a round face and belly, brown curls, no beard, a white shirt, a
waistcoat and breeches, and big bare feet thatched with curling hair, hanging well above where a Man's
stirrups would be. He is a big hobbit, his head and body Frodo's at 1.1 times the size, and sits a
smaller horse than the Men's, the shared one in ../mounts.py at 0.82 (horse(scale=...)), a palomino with
a pale mane and tail and a white blaze. His club, in his right fist, is a long knobbly cudgel of dark
wood, held up beside him; his left hand holds the reins.

About 1.33 to the top of his curls in the saddle, his horse's ears at 1.03. The team colour is his
waistcoat, from the front; a short cape over his shoulders down his back, from behind and from above;
and the horse's saddle-cloth and breast strap. Everything else is linen, earth, gold and dark wood.

He is rigged as Éomer is (eomer.py, the reference rider): he and his horse are one model on one
armature, the horse rigged by horse() with bones of its own (mount_...) and his hips hanging from its
body. To bend, his body is Frodo's, the breeches on his hips and the waistcoat on his spine from inside
the belt, his legs a thigh and a shin, his sleeves two at the elbow; his cape has its own bone. His
attack is the library's mounted `cut`, the club brought down beside the horse's shoulder; his cast,
Bullroarer, is his own (bullroarer(), below): the club drawn back high behind his head, then swung
down and through low beside the horse's shoulder and on up before him in a golfer's full swing, his
eyes following the blow out across the field. His idle and victory are his own
(../character/bandobras.py; ../README.md, Idle and victory).

His fittings, the belt buckle, the waistcoat's buttons, the iron ring binding his club's head and the
horse's browband, use `trim`, which the client colours iron, silver or gold by star level
(docs/viewer-spec.md section 4, "Star levels"). His 2★ model is bandobras-2.py, which imports this
script and builds him with his gear (build()), and his 3★ model bandobras-3.py.

    blender --background --factory-startup --python-exit-code 1 --python bandobras.py [-- <out.glb>]

Coordinates are Blender's: z up, the model faces -Y, so his right hand, with the club, is at -X.
"""

import math
import os
import sys
from itertools import pairwise

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from clips import Body, Keys, Steed, arc, fit, frames_for, seated, timed  # noqa: E402
from kit import (  # noqa: E402
    EYES,
    LEATHER,
    MOUNTED_BUDGET,
    V,
    bone,
    box,
    cone,
    ellipse,
    finish,
    loft,
    material,
    nearest_on_polyline,
    on_surface,
    part,
    path_rings,
    reset,
    team_material,
    trim_material,
    tube,
    wind,
)
from mounts import horse  # noqa: E402
from rig import Clip, Rig, hold, joint  # noqa: E402

# Bandobras's own colours (sRGB); the rest come from the kit.
COAT = 0xC9A566  # his horse, a palomino
POINTS = 0xE9E0C8  # its pale mane and tail, and its lower legs
BLAZE = 0xF0ECE2
SKIN = 0xE0AA86
HAIR = 0x6A4128  # warm brown curls
SHIRT = 0xE8E2D2  # white linen
BREECHES = 0x5E5242  # brown wool
CUDGEL = 0x5A4130  # the club: dark, knotted wood
MOUTH = 0x6A4434

M = {}  # materials by name, made once the scene is reset


def make_materials():
    M.update(
        team=team_material(),
        skin=material('skin', SKIN, roughness=0.85),
        hair=material('hair', HAIR, roughness=0.9),
        shirt=material('shirt', SHIRT, roughness=0.9),
        breeches=material('breeches', BREECHES, roughness=0.9),
        leather=material('leather', LEATHER, roughness=0.85),
        club=material('club', CUDGEL, roughness=0.9),
        trim=trim_material(),  # fittings, recoloured by star
        eyes=material('eyes', EYES, roughness=0.6),
        mouth=material('mouth', MOUTH, roughness=0.8),
    )


def lerp(a, b, t):
    return a + (b - a) * t


# His body and head are Frodo's (frodo.py), built where Frodo's are, standing, and carried up onto the
# saddle at GROW times the size: Frodo's hips (HIPS) go to the middle of his seat (SEAT). Above the
# saddle he leans a little forward, LEAN degrees about it.
HIPS, SEAT, GROW = V(0, 0, 0.27), V(0, 0.033, 0.66), 1.1
CARRY = Matrix.Translation(SEAT) @ Matrix.Scale(GROW, 4) @ Matrix.Translation(-HIPS)
LEAN = 4
LEANING = Matrix.Translation(SEAT) @ Matrix.Rotation(math.radians(LEAN), 4, 'X') @ Matrix.Translation(-SEAT)


def carried(p):
    """Where a point of Frodo's build goes on him."""
    return CARRY @ Vector(p)


# Body: Frodo's, the breeches and the belt on his hips and the waistcoat (the team) on his spine ------

TORSO = [
    (0.215, 0.128, 0.105, 0.015),  # the seat of his breeches, in the saddle
    (0.285, 0.152, 0.128, 0.004),  # the belt's lower edge
    (0.325, 0.163, 0.143, -0.01),  # the belt's upper edge, under the belly
]
TORSO_BANDS = [0, 1]  # breeches, belt
CHEST = [
    (0.295, 0.148, 0.124, 0.0),  # inside the belt
    (0.405, 0.18, 0.168, -0.036),  # the round belly
    (0.475, 0.158, 0.132, -0.014),  # chest
    (0.53, 0.128, 0.098, 0.0),  # shoulders
    (0.575, 0.062, 0.058, -0.006),  # the shirt's collar, round his neck
]
CHEST_BANDS = [0, 0, 1, 1]  # the waistcoat to his chest, then the white shirt
PELVIS, WAIST = V(0, 0.005, 0.26), V(0, -0.003, 0.305)


def torso():
    rings = [ellipse(0, cy, z, rx, ry, 8, 22.5) for z, rx, ry, cy in TORSO]
    verts, faces, bands = loft(rings)
    face_mats = [TORSO_BANDS[b] for b in bands]
    with bone('hips'):
        part('torso', verts, faces, [M['breeches'], M['leather']], face_mats, inside=lambda c: V(0, -0.01, c.z))
        box('buckle', V(0, -0.132, 0.305), [V(1, 0, 0), V(0, 0, 1), V(0, 1, 0)], (0.026, 0.024, 0.008), M['trim'], 0.85)
    rings = [ellipse(0, cy, z, rx, ry, 8, 22.5) for z, rx, ry, cy in CHEST]
    verts, faces, bands = loft(rings)
    face_mats = [CHEST_BANDS[b] for b in bands]
    with bone('spine'):
        part('chest', verts, faces, [M['team'], M['shirt']], face_mats, inside=lambda c: V(0, -0.01, min(c.z, 0.55)))
        for y, z in ((-0.17, 0.37), (-0.188, 0.41), (-0.165, 0.445)):
            at = V(0, y, z)
            cone(f'button-{z}', at, at + V(0, -0.016, 0), 0.013, M['trim'], n=4, phase=45, back=at + V(0, 0.01, 0))
    with bone('head'):
        tube('neck', V(0, 0.005, 0.55), V(0, -0.015, 0.64), [(0, 0.048), (1, 0.046)], M['skin'])
    joint('pelvis', PELVIS)
    joint('waist', WAIST)


# Head: Frodo's, a round face with full cheeks under a mop of curls ------------------------------------

HEAD = [
    (0.6, 0.05, 0.045, -0.052),  # under the chin
    (0.632, 0.098, 0.092, -0.03),  # the jaw and the mouth
    (0.69, 0.127, 0.113, -0.018),  # round cheeks, the widest
    (0.752, 0.124, 0.112, -0.012),  # the eyes and the temples
    (0.81, 0.108, 0.1, -0.008),  # the forehead, under the curls, open above
]


def head():
    rings = [ellipse(0, cy, z, rx, ry, 8, 0) for z, rx, ry, cy in HEAD]
    verts, faces, _ = loft(rings)
    faces.append(tuple(range(8)))  # under the chin
    part('head', verts, faces, M['skin'], inside=lambda c: V(0, -0.02, min(max(c.z, 0.65), 0.8)))

    def plane(a, b, low, high):
        p, q, r, s = rings[low][a], rings[low][b], rings[high][b], rings[high][a]
        return [(p, q, r), (p, r, s)]

    cheeks = plane(5, 6, 2, 3) + plane(6, 7, 2, 3)
    jaw = plane(5, 6, 1, 2) + plane(6, 7, 1, 2)

    # Eyes a little smaller than Frodo's, under heavier brows: an older, bolder hobbit.
    for s in (-1, 1):
        x, z = s * 0.045, 0.727
        corners = [(x - 0.016, z), (x - 0.008, z + 0.012), (x + 0.008, z + 0.012), (x + 0.016, z),
                   (x + 0.008, z - 0.012), (x - 0.008, z - 0.012)]
        verts = [V(u, on_surface(cheeks, u, w) - 0.005, w) for u, w in corners]
        part(f'eye-{s}', verts, [(0, 1, 2, 3, 4, 5)], M['eyes'], outward=V(0, -1, 0))

    # A broad grin.
    corners = [(-0.044, 0.672), (0, 0.656), (0.044, 0.672), (0, 0.644)]
    verts = [V(x, on_surface(jaw, x, z) - 0.004, z) for x, z in corners]
    part('mouth', verts, [(0, 3, 1), (1, 3, 2)], M['mouth'], outward=V(0, -1, 0))

    # A short, round nose, a little bigger than Frodo's.
    top, tip, under = V(0, -0.127, 0.726), V(0, -0.156, 0.698), V(0, -0.135, 0.68)
    left, right = V(0.03, -0.121, 0.695), V(-0.03, -0.121, 0.695)
    verts = [top, left, under, right, tip]
    faces = [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)]
    part('nose', verts, faces, M['skin'], inside=V(0, -0.1, 0.7))

    # Heavy brows, the hair's colour, under the fringe.
    for s in (-1, 1):
        verts = [V(s * 0.02, 0, 0.77), V(s * 0.074, 0, 0.775), V(s * 0.072, 0, 0.76), V(s * 0.022, 0, 0.756)]
        verts = [V(p.x, on_surface(cheeks + plane(5, 6, 3, 4) + plane(6, 7, 3, 4), p.x, p.z) - 0.007, p.z)
                 for p in verts]
        part(f'brow-{s}', verts, [(0, 1, 2, 3)], M['hair'], outward=V(0, -1, 0.2))

    # Ears a little pointed, through the curls at the sides.
    for s in (-1, 1):
        base = [V(s * 0.118, -0.018, 0.686), V(s * 0.12, 0.028, 0.698), V(s * 0.115, 0.014, 0.75),
                V(s * 0.118, -0.022, 0.735)]
        tip = V(s * 0.158, 0.026, 0.762)
        part(f'ear-{s}', base + [tip], [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], M['skin'],
             inside=V(s * 0.09, 0.0, 0.72))


def head_ring(z):
    for (z0, *low), (z1, *high) in pairwise(HEAD):
        if z0 <= z <= z1:
            t = (z - z0) / (z1 - z0)
            return [lerp(a, b, t) for a, b in zip(low, high)]
    raise ValueError(z)


HAIRLINE = [(0, 0.765), (45, 0.67), (90, 0.628), (135, 0.67), (180, 0.765), (225, 0.775), (270, 0.79),
            (315, 0.775), (360, 0.765)]
HAIR_POINTS = 12  # fewer, bigger curls than Frodo's
CURL = 0.02
MOP = V(0, -0.006, 0.728), (0.152, 0.146, 0.15)
BUMP = 0.22


def hairline(degrees):
    for (a0, z0), (a1, z1) in pairwise(HAIRLINE):
        if a0 <= degrees <= a1:
            return lerp(z0, z1, (degrees - a0) / (a1 - a0))
    raise ValueError(degrees)


def hair():
    """Frodo's mop of curls (frodo.py), in fewer, bigger curls."""
    centre, (rx, ry, rz) = MOP
    n = HAIR_POINTS
    rings = [[], [], [], []]
    high = set()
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


NECK, CROWN = V(0, 0.0, 0.58), V(0, -0.006, 0.878)


# The cape: short, from his shoulders down his back to the saddle, as Frodo-sized parts carried up -----

def cape():
    levels = [  # z at the middle and at the edges, half-width, half-depth, centre y, spread (degrees), fold
        (0.565, 0.56, 0.148, 0.118, 0.0, 24, 0.0),
        (0.45, 0.47, 0.19, 0.17, 0.0, 16, 0.012),
        (0.3, 0.33, 0.2, 0.19, 0.012, 12, 0.02),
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
    with bone('cape'):
        part('cape', verts, faces, M['team'], inside=lambda c: V(0, 0.0, c.z))
    joint('cape_top', V(0, 0.1, 0.55))
    joint('cape_hem', V(0, 0.2, 0.3))


# Legs astride the horse, built where he sits: short and sturdy, the knees out over its flanks and the
# big bare feet hanging, their tops thatched with curls --------------------------------------------

KNEE, ANKLE = V(0.27, -0.09, 0.54), V(0.29, -0.04, 0.405)
KNEE_OVERLAP = 0.025


def legs():
    for s in (-1, 1):
        flip = V(s, 1, 1)
        side = 'l' if s > 0 else 'r'
        hip = carried(V(s * 0.078, 0.005, 0.27))
        knee, ankle = (Vector(p * flip) for p in (KNEE, ANKLE))
        rings = path_rings([hip, knee, ankle], [0.068, 0.052, 0.036], side=V(0, 1, 0))
        thigh = [rings[0], [p + KNEE_OVERLAP / (knee - hip).length * (p - q) for p, q in zip(rings[1], rings[0])]]
        shin = [[p + KNEE_OVERLAP / (knee - ankle).length * (p - q) for p, q in zip(rings[1], rings[2])], rings[2]]
        for name, rings_, line, mat in (('thigh', thigh, [hip, knee], 'breeches'), ('shin', shin, [knee, ankle], 'skin')):
            verts, faces, _ = loft(rings_)
            with bone(f'{name}_{side}'):
                part(f'{name}-{s}', verts, wind(verts, faces, inside=nearest_on_polyline(line)), M[mat])
        # The big foot: broad and long, its top thatched.
        ahead = V(s * 0.2, -1, -0.25).normalized()
        heel = ankle + V(0, 0.01, -0.03)
        toe = heel + 0.1 * ahead
        axes = [ahead, V(1, 0, 0), ahead.cross(V(1, 0, 0)) * -1]
        with bone(f'foot_{side}'):
            box(f'foot-{s}', heel + 0.045 * ahead, axes, (0.085, 0.048, 0.03), M['skin'], 0.85)
            box(f'thatch-{s}', heel + 0.04 * ahead + 0.026 * Vector(axes[2]), axes, (0.06, 0.04, 0.012), M['hair'], 0.7)
        joint(f'hip_{side}', hip)
        joint(f'knee_{side}', knee)
        joint(f'ankle_{side}', ankle)
        joint(f'toe_{side}', toe)


# Arms, built where he sits, before he leans: linen sleeves in two at the elbow and big fists. The right
# holds the club up beside him; the left holds the reins over the withers.
SHOULDER_R, SHOULDER_L = carried(V(-0.138, 0.0, 0.495)), carried(V(0.138, 0.0, 0.495))
R_ELBOW, R_WRIST = V(-0.24, 0.06, 0.78), V(-0.25, -0.07, 0.77)
L_ELBOW, L_WRIST = V(0.24, -0.02, 0.8), V(0.15, -0.17, 0.79)
ELBOW = 0.02
CLUB_UP = V(-0.12, -0.32, 0.94).normalized()  # upright, leaning forward and out a little


def arm(side, shoulder, elbow, wrist, up):
    """A full linen sleeve gathered at the wrist, in two that overlap at the elbow, and a big fist;
    `up` is where its thumb points. Returns the middle of the fist."""
    s = side[0]
    with bone(f'upper_arm_{s}'):
        past = 1 + ELBOW / (elbow - shoulder).length
        tube(f'sleeve-{side}', shoulder, elbow, [(0, 0.058), (past, 0.054)], M['shirt'])
    with bone(f'forearm_{s}'):
        tube(f'cuff-{side}', elbow, wrist, [(-ELBOW / (wrist - elbow).length, 0.056), (1, 0.044)], M['shirt'])
    ahead = (wrist - elbow).normalized()
    up = (up - up.dot(ahead) * ahead).normalized()
    across = ahead.cross(up)
    fist = wrist + 0.032 * ahead
    with bone(f'hand_{s}'):
        box(f'fist-{side}', fist, [ahead, up, across], (0.04, 0.043, 0.045), M['skin'], 0.86)
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', elbow)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', fist + 0.04 * ahead)
    return fist


# The club: a long cudgel, thin at the grip and swelling to a knobbly head bound with an iron ring.
CLUB = [  # distance along it from the fist, radius
    (-0.08, 0.02),
    (0.0, 0.024),
    (0.22, 0.03),
    (0.34, 0.045),
    (0.4, 0.05),  # the ring
    (0.43, 0.05),
    (0.5, 0.058),
    (0.56, 0.04),
]
CLUB_BANDS = [0, 0, 0, 0, 1, 0, 0]
KNOTS = [(0.48, 60, 0.03), (0.52, 200, 0.032), (0.29, 300, 0.022)]  # along, round (degrees), size


def club(fist):
    along = CLUB_UP
    u = along.cross(V(1, 0, 0)).normalized()
    w = along.cross(u)
    points = [fist + t * along for t, _ in CLUB]
    radii = [r for _, r in CLUB]
    rings = path_rings(points, radii, 6)
    verts, faces, bands = loft(rings)
    face_mats = [CLUB_BANDS[b] for b in bands]
    tip = fist + (CLUB[-1][0] + 0.03) * along
    verts.append(tip)
    last = (len(rings) - 1) * 6
    faces += [(last + i, last + (i + 1) % 6, len(verts) - 1) for i in range(6)]
    face_mats += [0] * 6
    with bone('hand_r'):
        part('club', verts, faces, [M['club'], M['trim']], face_mats, inside=nearest_on_polyline(points + [tip]))
        for k, (t, a, size) in enumerate(KNOTS):
            r = dict(CLUB).get(t, 0.05)
            out = math.cos(math.radians(a)) * u + math.sin(math.radians(a)) * w
            base = fist + t * along + 0.7 * r * out
            cone(f'knot-{k}', base, base + (size + 0.3 * r) * out, size, M['club'], n=4, back=None)
    return tip


# Reins, from the bits to his left fist by way of points beside the neck ---------------------------

def reins(mount, fist):
    hand = LEANING @ fist
    for s, bit in zip((-1, 1), mount.bits):
        mid = mount.turned(V(s * 0.125, -0.52, 0.92))
        held = hand + V(-s * 0.012, 0.0, -0.01)
        path = [bit, mid, held]
        width = V(0, 0, 0.01)
        verts = [p + width for p in path] + [p - width for p in path]
        faces = [(0, 1, 4, 3), (1, 2, 5, 4)]

        def end(p, bit=bit, held=held):
            return 'mount_head' if (p - bit).length < 0.02 else 'hand_l' if (p - held).length < 0.02 else None

        with bone('mount_neck', follows=end):
            part(f'rein-{s}', verts, faces, M['leather'], outward=V(s, 0, 0))


# His cast, Bullroarer: a golfer's full swing from the saddle --------------------------------------

def bullroarer(rig, seconds=0.8, height=4):
    """The club drawn back level behind his shoulder, his body wound round to it and his eye on the foe;
    swung down and through, low beside the horse's right shoulder, at its height on frame `height`,
    and on up before him, his body unwinding after it and his head up to watch the blow sail away;
    held, and back to the saddle. Timed to the sim (timed())."""
    b = Body(rig, 'r')
    m = Steed(rig)
    n = frames_for(seconds)
    k = Keys(lag={'head': 1, 'cape': 2, 'mount_head': 1, 'mount_tail': 2})
    k.key(0, **seated(b, m, legs=False))

    def swing(theta, at, elbow, yaw, tilt=0.0):
        # `tilt` leans the swing out to his side, so the club's head passes clear of the horse.
        aim, face = arc(theta, b.yaw(yaw), -b.yaw(tilt))
        return b.arm('r', b.near(*at), rig.aim('r', aim, face), elbow, world=1.0)

    rein = b.arm(b.off, b.wrist(b.off, 0.0, 0.04, 0.03))
    # Drawn back high behind his head, wound round to it.
    k.key(0, **swing(-75, (0.5, 0.25, 0.18), (0.8, 0.4, 0.2), -60), spine=V(-4, 0, b.yaw(30)), hips=V(-2, 0, b.yaw(10)),
          head=V(8, 0, b.yaw(-24)), cape=V(-4, 0, 0), mount_neck=V(-4, 0, 0), **rein)
    k.key(2, 'in', **swing(-135, (0.6, 0.1, -0.02), (0.8, 0.4, -0.1), -35, 20), spine=V(4, 0, b.yaw(16)),
          hips=V(0, 0, b.yaw(6)))
    # Through, low beside the horse's shoulder.
    k.key(height, 'in', **swing(-200, (0.62, -0.4, -0.12), (0.6, 0.4, -0.4), 18, 25), spine=V(14, 0, b.yaw(-2)),
          hips=V(3, 0, b.yaw(-2)), head=V(10, 0, b.yaw(6)), cape=V(10, 0, 0), mount_neck=V(-6, 0, 4),
          mount_head=V(-4, 0, 0), mount_tail=V(8, 0, 0))
    # And on up before him, unwinding, watching it go.
    k.key(height + 2, 'out', **swing(-250, (0.4, -0.5, 0.1), (0.7, 0.4, -0.3), 8, 10), spine=V(6, 0, b.yaw(-14)),
          hips=V(1, 0, b.yaw(-6)))
    k.key(height + 5, 'out', **swing(-295, (0.18, -0.36, 0.45), (0.8, 0.3, -0.2), 0), spine=V(-4, 0, b.yaw(-22)),
          hips=V(-1, 0, b.yaw(-8)), head=V(-14, 0, b.yaw(-8)), cape=V(4, 0, 0))
    k.key(height + 12, 'smooth', **swing(-305, (0.16, -0.32, 0.5), (0.8, 0.3, -0.2), 0), spine=V(-5, 0, b.yaw(-18)),
          head=V(-16, 0, b.yaw(-6)))
    k.key(n, **seated(b, m, legs=False))
    k.key(n, hand_r_world=1.0)
    return timed(rig, 'cast', Clip(n, k, marks={'height': height}))


# His clips (../clips.py): the library's mounted ones, the horse on its own bones and he riding it, the
# club brought down beside the horse's shoulder for his attack (cut) and his own full swing for his cast
# (bullroarer(), above). fit() keeps the club in the hex between frames as well.
CLIPS = fit({
    'move': ('gallop', {}),
    'attack': ('cut', {'out': 1.4}),
    'cast': bullroarer,
    'stun': ('reel', {}),
    'death': ('fall', {}),
}, between=True)


def build(gear=None, raised=None):
    """Makes him and his horse in a fresh scene, every part bound to its bone and the joints marked,
    and returns the rig to finish() them with. His 2★ model (bandobras-2.py) passes its gear as `gear`,
    a function that makes it on him before he leans; his 3★ model (bandobras-3.py) builds the horse
    unrigged with a foreleg `raised` (mounts.horse()), and gets no rig back."""
    reset()
    make_materials()
    mount = horse(COAT, POINTS, blaze=BLAZE, tack='saddle-cloth', raised=raised, turn=20, rigged=raised is None,
                  scale=0.82)
    legs()
    fixed = set(bpy.context.scene.objects)
    torso()
    with bone('head'):
        head()
        hair()
    joint('neck', NECK)
    joint('crown', CROWN)
    cape()
    for obj in set(bpy.context.scene.objects) - fixed:
        obj.data.transform(CARRY)
    left = arm('left', SHOULDER_L, L_ELBOW, L_WRIST, V(0.2, -0.6, 0.8))
    right = arm('right', SHOULDER_R, R_ELBOW, R_WRIST, CLUB_UP)
    top = club(right)
    hold('r', right, top, top + 0.1 * V(-1, 0, 0))
    if gear is not None:
        gear()
    for obj in set(bpy.context.scene.objects) - fixed:
        obj.data.transform(LEANING)
    reins(mount, left)
    if mount.rig is None:
        return None
    return Rig(kind='mounted', mount=mount.rig, bones={'cape': ('spine', 'cape_top', 'cape_hem')}, clips=CLIPS)


def main():
    finish('bandobras', budget=MOUNTED_BUDGET, rig=build())


if __name__ == '__main__':
    main()
