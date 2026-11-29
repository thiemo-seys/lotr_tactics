"""Film-look study: Treebeard, design a, "Oak-like" (designs.json, README.md).

A copy of his 1★ script (../units/treebeard.py), reshaped from a slim, man-shaped figure under a cap
of leaves into a huge, gnarled tree: a thick trunk body of knotted bark with no waist to speak of,
legs like the trunks of oaks splaying into roots, long branch arms of bark ending in twig fingers, a
long beard of moss and twigs, a broad slow face under heavy brows with a great knot of a nose, and
leafy branches growing up out of his crown and his shoulders. He keeps his boulder (Boulder, his
ability) and his 1★ rig: the same 19 bones (beard, leaves, boulder) and the same clips.

Team colour is on his leaves: the crown of branches and the leafy twigs on his shoulders and arms.
The moss on his shoulders and the ends of his beard are a mossy green of their own.

treebeard-b.py (rowan-like) and treebeard-c.py (marching to Isengard) import this script and change
its numbers, so most of what follows is read through module-level names they can override.

    film-study/make.sh treebeard-a

Coordinates are Blender's: z up, the model faces -Y, so his right hand is at -X.
"""

import math
import os
import random
import sys
from itertools import pairwise

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from clips import fit, swaying  # noqa: E402
from kit import (  # noqa: E402
    LARGE_BUDGET,
    V,
    bone,
    box,
    ellipse,
    finish,
    frame,
    lean,
    loft,
    material,
    on_surface,
    part,
    reset,
    team_material,
    trim_material,
)
from rig import Rig, hold, joint  # noqa: E402

# Colours (sRGB), from the design's palette: oak bark, dark furrows, moss and a grey-green beard.
BARK = 0x5A4632
FURROW = 0x3E3226
FACE = 0x75603F  # the smoother, paler bark of his face and fingers
ROOT = 0x4A3A2A
BEARD = 0x8A8A6A
MOSS = 0x6B7A44
STONE = 0x8A857C
EYE = 0x5A4A18  # deep amber...
GLINT = 0x6E6A2A  # ...with a faint green-gold light
BERRY = None  # treebeard-b.py gives his leaves berries
FACE_WIDTH = 1.0  # how wide his eyes, brows and moustache sit, for a narrower face (treebeard-b.py)
NOSE_RADII = (0.055, 0.06, 0.07)  # the nose at the bridge, the middle and the bulb
LIFT = 0.0  # how far the body above the legs is raised, for longer legs (treebeard-b.py)

M = {}  # materials by name, made once the scene is reset

SCALE = 0.92  # built a little big and scaled down at the end
LEAN = 7  # degrees the body above the hips stoops forward
HIPS = V(0, 0, 0.9)  # the pivot of the lean


def make_materials():
    M.update(
        team=team_material(),
        bark=material('bark', BARK, roughness=0.95),
        furrows=material('furrows', FURROW, roughness=0.95),
        face=material('face', FACE, roughness=0.85),
        root=material('root', ROOT, roughness=0.95),
        beard=material('beard', BEARD, roughness=0.95),
        moss=material('moss', MOSS, roughness=0.95),
        stone=material('stone', STONE, roughness=0.9),
        eyes=material('eyes', EYE, roughness=0.5, emission=GLINT, emission_strength=1.2),
        trim=trim_material(),  # lichen, coloured by star level in the game
    )
    if BERRY is not None:
        M['berries'] = material('berries', BERRY, roughness=0.6)


# Geometry ----------------------------------------------------------------------------------------


def bark(ridges, groove):
    """Where the points of a ring of bark go: for each ridge, the two edges of a flat plate and the
    bottom of the groove after it, pulled in by `groove`. Pairs of (fraction of a turn, radius)."""
    return [((r + f) / ridges, k) for r in range(ridges) for f, k in ((0, 1), (0.5, 1), (0.75, 1 - groove))]


def furrow_mats(faces, n):
    """For a loft of bark() rings of n points: 0 for the faces of the plates, 1 for the furrows."""
    return [0 if f[0] % n % 3 == 0 else 1 for f in faces]


def round_ring(n):
    return [(k / n, 1.0) for k in range(n)]


def path_rings(points, radii, pattern, phase=0.0, squash=1.0):
    """Rings round a bent path, one for each radius, carried along the path without twisting; each
    ring's points are placed by `pattern` (from bark() or round_ring())."""
    pts = [Vector(p) for p in points]
    dirs = []
    for i in range(len(pts)):
        d = Vector((0.0, 0.0, 0.0))
        if i > 0:
            d += (pts[i] - pts[i - 1]).normalized()
        if i + 1 < len(pts):
            d += (pts[i + 1] - pts[i]).normalized()
        dirs.append(d.normalized())
    u, _ = frame(dirs[0])
    rings = []
    for i, r in enumerate(radii):
        if i > 0:
            u = dirs[i - 1].rotation_difference(dirs[i]) @ u
            u = (u - u.dot(dirs[i]) * dirs[i]).normalized()
        v = dirs[i].cross(u)
        ring = []
        for f, k in pattern:
            a = math.radians(phase) + math.tau * f
            ring.append(pts[i] + k * r * math.cos(a) * u + k * r * squash * math.sin(a) * v)
        rings.append(ring)
    return rings


def nearest_on_path(points):
    pts = [Vector(p) for p in points]

    def nearest(p):
        best, dist = pts[0], math.inf
        for a, b in pairwise(pts):
            ab = b - a
            t = max(0.0, min(1.0, (p - a).dot(ab) / ab.length_squared))
            q = a + t * ab
            if (p - q).length < dist:
                best, dist = q, (p - q).length
        return best

    return nearest


def limb(name, points, radii, mats, band_mats=None, n=6, phase=0.0, squash=1.0, stripes=False):
    """A faceted tube along a bent path, open at its first ring. With one more point than radii it
    closes in a point at the last one, as a finger, root or twig does. `stripes` gives every other
    face the second material, for bark grooved along its length."""
    rings = path_rings(points, radii, round_ring(n), phase, squash)
    verts, faces, bands = loft(rings)
    if stripes:
        face_mats = [k % 2 for k in range(len(faces))]
    else:
        face_mats = [band_mats[b] for b in bands] if band_mats else None
    if len(points) > len(radii):
        tip, last = len(verts), (len(rings) - 1) * n
        verts.append(Vector(points[-1]))
        faces += [(last + i, last + (i + 1) % n, tip) for i in range(n)]
        if face_mats is not None:
            face_mats += [face_mats[-1]] * n
    return part(name, verts, faces, mats, face_mats, inside=nearest_on_path(points))


GOLDEN = (1 + 5**0.5) / 2
ICO_VERTS = [
    (-1, GOLDEN, 0), (1, GOLDEN, 0), (-1, -GOLDEN, 0), (1, -GOLDEN, 0),
    (0, -1, GOLDEN), (0, 1, GOLDEN), (0, -1, -GOLDEN), (0, 1, -GOLDEN),
    (GOLDEN, 0, -1), (GOLDEN, 0, 1), (-GOLDEN, 0, -1), (-GOLDEN, 0, 1),
]
ICO_FACES = [
    (0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2),
    (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5),
    (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1),
]


def sphere(subdivisions):
    verts = [Vector(p).normalized() for p in ICO_VERTS]
    faces = list(ICO_FACES)
    for _ in range(subdivisions):
        middle = {}
        split = []
        for a, b, c in faces:
            ab, bc, ca = (midpoint(verts, middle, p, q) for p, q in ((a, b), (b, c), (c, a)))
            split += [(a, ab, ca), (b, bc, ab), (c, ca, bc), (ab, bc, ca)]
        faces = split
    return verts, faces


def midpoint(verts, middle, a, b):
    key = (min(a, b), max(a, b))
    if key not in middle:
        middle[key] = len(verts)
        verts.append(((verts[a] + verts[b]) / 2).normalized())
    return middle[key]


def lump(name, centre, radii, mat, seed, rough=0.1, subdivisions=0, turn=(0, 0, 0)):
    """A rough ball: rocks, burls and clumps of leaves or moss."""
    rotation = (
        Matrix.Rotation(math.radians(turn[2]), 3, 'Z')
        @ Matrix.Rotation(math.radians(turn[1]), 3, 'Y')
        @ Matrix.Rotation(math.radians(turn[0]), 3, 'X')
    )
    centre = Vector(centre)
    unit, faces = sphere(subdivisions)
    jitter = random.Random(seed)
    verts = []
    for p in unit:
        k = 1 + jitter.uniform(-rough, rough)
        verts.append(centre + rotation @ V(k * p.x * radii[0], k * p.y * radii[1], k * p.z * radii[2]))
    return part(name, verts, faces, mat, inside=centre)


def leaf_clump(name, centre, size, seed, turn=0):
    """A clump of leaves in the team colour, with a cluster of berries in it when the design has
    them (treebeard-b.py)."""
    lump(name, centre, size, M['team'], seed, rough=0.16, turn=(0, 0, turn))
    if BERRY is not None and seed % 2 == 0:
        jitter = random.Random(seed + 100)
        out = V(jitter.uniform(-0.7, 0.7), -1.0, jitter.uniform(-0.5, 0.1)).normalized()
        at = Vector(centre) + V(out.x * size[0], out.y * size[1], out.z * size[2]) * 0.95
        berries(f'{name}-berries', at, seed)


# A cluster of berries: small octahedra hanging together, offsets from the cluster's middle.
BERRY_RADIUS = 0.034
BERRY_CLUSTER = [V(0.0, 0.0, 0.0), V(0.05, -0.01, -0.03), V(-0.045, -0.005, -0.035), V(0.005, -0.015, -0.07)]


def berries(name, at, seed):
    jitter = random.Random(seed)
    r = BERRY_RADIUS
    corners = [V(r, 0, 0), V(-r, 0, 0), V(0, r, 0), V(0, -r, 0), V(0, 0, r), V(0, 0, -r)]
    faces = [(0, 2, 4), (2, 1, 4), (1, 3, 4), (3, 0, 4), (2, 0, 5), (1, 2, 5), (3, 1, 5), (0, 3, 5)]
    verts, tris = [], []
    for k, offset in enumerate(BERRY_CLUSTER):
        spin = Matrix.Rotation(jitter.uniform(0, math.pi), 3, 'Z')
        centre = Vector(at) + offset
        tris += [tuple(len(verts) + i for i in f) for f in faces]
        verts += [centre + spin @ c * jitter.uniform(0.85, 1.1) for c in corners]
    part(name, verts, tris, M['berries'], inside=lambda c: Vector(at) + BERRY_CLUSTER[min(
        range(len(BERRY_CLUSTER)), key=lambda k: (c - Vector(at) - BERRY_CLUSTER[k]).length)])


# Feet and legs -----------------------------------------------------------------------------------

# Planted wide, the left foot forward and the right back, each leg a short trunk from the hip through
# the knee, flaring at the foot like the foot of an oak.
LEGS = [  # side, hip, knee, ankle, the foot's yaw (degrees, toes turned out)
    ('right', V(-0.19, 0.04, 0.98), V(-0.28, 0.01, 0.56), V(-0.33, 0.11, 0.07), -16),
    ('left', V(0.19, -0.0, 0.98), V(0.29, -0.11, 0.56), V(0.33, -0.1, 0.07), 14),
]
LEG_RADII = [0.215, 0.175, 0.19, 0.2]  # hip, knee, low on the shin, ankle
LEG_RIDGES, LEG_GROOVE = 5, 0.26
KNEE_OVERLAP, KNEE_INSIDE = 0.06, 0.88
FLARE = 0.13

# The foot round its own centre under the ankle (toes towards -y): z, centre y, half-width and
# half-length, flaring like the foot of a trunk.
FOOT = [(0.0, -0.03, 0.25, 0.27), (0.1, -0.01, 0.21, 0.22), (0.22, 0.0, 0.13, 0.13)]
# Roots for toes: the angle from straight ahead (degrees), how far each reaches, and how thick.
TOES = [(-64, 0.17, 0.05), (-30, 0.24, 0.06), (0, 0.27, 0.065), (30, 0.23, 0.06), (64, 0.16, 0.05)]


def foot(side, ankle, yaw):
    turn = Matrix.Rotation(math.radians(yaw), 3, 'Z')
    at = V(ankle.x, ankle.y, 0)
    joint(f'toe_{side[0]}', at + turn @ V(0, -0.3, 0.03))
    rings = [[at + turn @ p for p in ellipse(0, cy, z, rx, ry, 8, 22.5)] for z, cy, rx, ry in FOOT]
    verts, faces, _ = loft(rings)
    part(f'foot-{side}', verts, faces, M['root'], inside=at + V(0, 0, 0.1))
    for k, (angle, reach, thick) in enumerate(TOES):
        a = math.radians(angle)
        out = turn @ V(math.sin(a), -math.cos(a), 0)
        # Roots arching out of the foot over the ground and down into it.
        root = at + 0.12 * out + V(0, 0, 0.09)
        knuckle = root + 0.45 * reach * out + V(0, 0, 0.01)
        end = root + 0.85 * reach * out - V(0, 0, 0.05)
        tip = root + reach * out - V(0, 0, 0.09)
        limb(f'toe-{side}-{k}', [root, knuckle, end, tip], [thick, 0.8 * thick, 0.55 * thick], M['root'], n=4,
             phase=45)


def legs():
    for side, hip, knee, ankle, yaw in LEGS:
        s = side[0]
        low = knee.lerp(ankle, 0.55)
        path = [hip, knee, low, V(ankle.x, ankle.y, FLARE)]
        top, bend, shin, foot_ring = path_rings(path, LEG_RADII, bark(LEG_RIDGES, LEG_GROOVE), phase=10)
        past = [k.lerp(q, KNEE_OVERLAP / (low - knee).length) for k, q in zip(bend, shin)]
        above = knee.lerp(hip, KNEE_OVERLAP / (hip - knee).length)
        inside = [above + KNEE_INSIDE * (k.lerp(q, KNEE_OVERLAP / (hip - knee).length) - above)
                  for k, q in zip(bend, top)]
        for name, bone_name, rings in ((f'thigh-{side}', f'thigh_{s}', [top, past]),
                                       (f'shin-{side}', f'shin_{s}', [inside, shin, foot_ring])):
            verts, faces, _ = loft(rings)
            with bone(bone_name):
                part(name, verts, faces, [M['bark'], M['furrows']], furrow_mats(faces, len(rings[0])),
                     inside=nearest_on_path(path))
        with bone(f'foot_{s}'):
            foot(side, ankle, yaw)
        joint(f'hip_{s}', hip)
        joint(f'knee_{s}', knee)
        joint(f'ankle_{s}', ankle)


# Trunk -------------------------------------------------------------------------------------------

# The body as a thick trunk of bark, barrel-shaped, with hardly a waist: z, half-width, half-depth
# and centre y of each ring. The ridges wind round as they rise, like the grain of an old oak.
TRUNK = [
    (0.80, 0.31, 0.25, 0.0),  # the fork of the legs
    (1.00, 0.45, 0.35, 0.0),  # hips
    (1.20, 0.475, 0.37, 0.0),  # belly
    (1.40, 0.48, 0.37, 0.005),  # chest
    (1.53, 0.47, 0.34, 0.015),  # shoulders
    (1.63, 0.38, 0.28, 0.02),  # the top of the shoulders
    (1.70, 0.24, 0.21, 0.02),  # where the head sits, with hardly any neck
]
RIDGES, GROOVE = 7, 0.24
TWIST = 55  # degrees the ridges wind round for each unit they rise
WAIST_TOP = 1.26
WAIST_INSIDE = (1.12, 0.42, 0.325, 0.0)
PELVIS, WAIST = V(0, 0.0, 0.95), V(0, 0.13, 1.19)
BOULDER_INSIDE = V(0, 0.03, 1.36)

# Burls: knots swelling out of the bark, on the trunk and the legs: centre, half-sizes, seed.
BURLS = [
    (V(0.33, -0.27, 1.08), (0.12, 0.08, 0.13), 81),  # his left belly, beside the beard
    (V(-0.4, -0.19, 1.43), (0.1, 0.08, 0.11), 82),  # his right chest
    (V(0.12, 0.36, 1.38), (0.13, 0.09, 0.12), 83),  # his back
    (V(-0.26, 0.29, 1.07), (0.11, 0.08, 0.1), 84),  # the small of his back
]


def trunk_ring(z, rx, ry, cy):
    turn = math.radians(TWIST * (z - TRUNK[0][0]))
    return [V(k * rx * math.cos(turn + math.tau * f), cy + k * ry * math.sin(turn + math.tau * f), z)
            for f, k in bark(RIDGES, GROOVE)]


def trunk():
    n = 3 * RIDGES
    (z0, *below), (z1, *above) = TRUNK[2], TRUNK[3]
    u = (WAIST_TOP - z0) / (z1 - z0)
    top = trunk_ring(WAIST_TOP, *(p + (q - p) * u for p, q in zip(below, above)))
    verts, faces, _ = loft([trunk_ring(*TRUNK[0]), trunk_ring(*TRUNK[1]), top])
    face_mats = furrow_mats(faces, n) + [0] * n
    verts.append(V(0, 0, 0.84))
    faces += [(i, (i + 1) % n, len(verts) - 1) for i in range(n)]
    with bone('hips'):
        part('trunk-lower', verts, faces, [M['bark'], M['furrows']], face_mats,
             inside=lambda c: V(0, 0, min(max(c.z, 0.9), 1.6)))
    verts, faces, _ = loft([trunk_ring(*WAIST_INSIDE)] + [trunk_ring(*level) for level in TRUNK[3:]])
    with bone('spine'):
        part('trunk-upper', verts, faces, [M['bark'], M['furrows']], furrow_mats(faces, n),
             inside=lambda c: V(0, 0, min(max(c.z, 0.9), 1.6)))
    for k, (centre, size, seed) in enumerate(BURLS):
        with bone('hips' if centre.z < WAIST_TOP else 'spine'):
            lump(f'burl-{k}', centre, size, M['bark'], seed, rough=0.18, turn=(0, 0, 40 * k))
    joint('pelvis', PELVIS)
    joint('waist', WAIST)
    joint('boulder_inside', BOULDER_INSIDE)


# Moss and leafy twigs over the shoulders ---------------------------------------------------------

MOSS_CLUMPS = [  # centre, half-sizes, seed: moss over the tops of his shoulders
    (V(0.36, 0.06, 1.63), (0.2, 0.2, 0.09), 11),
    (V(0.52, 0.06, 1.52), (0.09, 0.13, 0.11), 12),
    (V(-0.35, 0.04, 1.62), (0.19, 0.2, 0.09), 21),
    (V(-0.5, 0.05, 1.53), (0.08, 0.12, 0.1), 22),
]
# Leafy twigs growing up out of the back of his shoulders, like the branches of an oak: points
# from the root, radii, and the clump of leaves at the end.
SHOULDER_TWIGS = [
    ([V(0.3, 0.18, 1.6), V(0.4, 0.26, 1.82), V(0.46, 0.3, 1.98)], [0.045, 0.03],
     (V(0.47, 0.3, 2.02), (0.13, 0.11, 0.1), 31)),
    ([V(-0.3, 0.17, 1.6), V(-0.38, 0.27, 1.78), V(-0.42, 0.32, 1.92)], [0.04, 0.028],
     (V(-0.43, 0.32, 1.95), (0.11, 0.1, 0.09), 32)),
]


def moss():
    with bone('spine'):
        for k, (centre, size, seed) in enumerate(MOSS_CLUMPS):
            lump(f'moss-{k}', centre, size, M['moss'], seed, rough=0.18, turn=(0, 0, 25 if centre.x > 0 else -25))
        for k, (points, radii, (centre, size, seed)) in enumerate(SHOULDER_TWIGS):
            limb(f'shoulder-twig-{k}', points, radii, [M['bark'], M['furrows']], n=4, stripes=True)
            leaf_clump(f'shoulder-leaves-{k}', centre, size, seed, 35 * k)


# Head --------------------------------------------------------------------------------------------

# A tall, broad head on hardly any neck, twelve-point rings from the jaw to the crown, the first point
# at the middle of the face: z, half-width, half-depth, centre y, and how far points stand out (+) or
# sink in (-). A heavy shelf of a brow juts over eyes sunk deep under it.
HEAD = [
    (1.54, 0.26, 0.23, 0.01, {}),  # the jaw, broad, low between the shoulders
    (1.70, 0.25, 0.215, 0.0, {0: 0.03}),  # the mouth
    (1.82, 0.24, 0.2, 0.0, {0: 0.04, 1: 0.025, 11: 0.025}),  # broad cheekbones
    (1.92, 0.23, 0.19, 0.005, {0: 0.0, 1: -0.045, 11: -0.045, 2: -0.012, 10: -0.012}),  # the eyes, deep
    (1.99, 0.24, 0.2, 0.01, {0: 0.06, 1: 0.08, 11: 0.08, 2: 0.06, 10: 0.06}),  # the heavy brow
    (2.07, 0.215, 0.19, 0.015, {0: 0.02, 1: 0.02, 11: 0.02}),  # forehead
    (2.15, 0.175, 0.165, 0.02, {}),  # the crown, broken off like the top of a trunk
]
HEAD_TOP = V(0, 0.02, 2.17)
FACE_POINTS = {10, 11, 0, 1}
BACK_FURROWS = {3, 5, 7, 9}
FURROW_DEPTH = 0.026
EYE_Z = 1.925  # the eyes' middle, under the brow
NECK, CROWN_TOP = V(0, 0.01, 1.66), V(0, 0.02, 2.17)


def head_point(level, i):
    z, rx, ry, cy, push = HEAD[level]
    a = math.radians(-90 + 30 * i)
    out = push.get(i, -FURROW_DEPTH if i in BACK_FURROWS else 0.0)
    return V((rx + out) * math.cos(a), cy + (ry + out) * math.sin(a), z)


def head():
    with bone('head'):
        face()
    joint('neck', NECK)
    joint('crown', CROWN_TOP)


def face():
    rings = [[head_point(level, i) for i in range(12)] for level in range(len(HEAD))]
    verts, faces, bands = loft(rings)
    face_mats = [1 if 1 <= b <= 4 and f[0] % 12 in FACE_POINTS else 0 for f, b in zip(faces, bands)]
    verts.append(HEAD_TOP)
    last = (len(HEAD) - 1) * 12
    faces += [(last + i, last + (i + 1) % 12, len(verts) - 1) for i in range(12)]
    face_mats += [2] * 12  # the broken top of the trunk, dark in its cracks
    part('head', verts, faces, [M['bark'], M['face'], M['furrows']], face_mats,
         inside=lambda c: V(0, 0.01, min(max(c.z, 1.6), 2.09)))
    plate = []
    for f, b in zip(faces, bands):
        if 2 <= b <= 3 and f[0] % 12 in FACE_POINTS:
            a, b_, c, d = (verts[i] for i in f)
            plate += [(a, b_, c), (a, c, d)]

    # Deep-set eyes, a little lower at the outer corners: patient rather than fierce.
    for s in (-1, 1):
        w = s * FACE_WIDTH
        corners = [(w * 0.045, EYE_Z), (w * 0.09, EYE_Z + 0.016), (w * 0.135, EYE_Z - 0.004),
                   (w * 0.092, EYE_Z - 0.02)]
        verts = [V(x, on_surface(plate, x, z) - 0.008, z) for x, z in corners]
        part(f'eye-{s}', verts, [(0, 1, 2, 3)], M['eyes'], outward=V(0, -1, 0))

    # Heavy brows of grey twigs and moss, jutting out over the eyes and drooping at the ends.
    for s in (-1, 1):
        y = head_point(4, 0).y
        w = s * FACE_WIDTH
        points = [V(w * 0.015, y + 0.0, 1.99), V(w * 0.13, y + 0.01, 2.005), V(w * 0.25, y + 0.06, 1.99),
                  V(w * 0.32, y + 0.11, 1.93)]
        limb(f'brow-{s}', points, [0.045, 0.045, 0.032], M['beard'], n=4, phase=45, squash=0.75)

    # A great knot of a nose: broad at the bridge, long, ending in a blunt bulb.
    bridge = head_point(3, 0)
    nose = [bridge + V(0, 0.03, 0.02), bridge + V(0, -0.06, -0.06), V(0, -0.35, 1.78), V(0, -0.34, 1.71)]
    limb('nose', nose, list(NOSE_RADII), M['face'], n=6, phase=30)


BEARD_ROOT, BEARD_TIP = V(0, -0.22, 1.72), V(0, -0.45, 0.82)
# A long beard of moss and twigs in three locks (a W in section), from the cheeks to below his belly:
# each level runs from his right side across the front to the middle; the left is its mirror. The
# bottom level is dagged, the locks hanging lower than the valleys between them.
BEARD_LEVELS = [
    [(-0.2, -0.09, 1.84), (-0.2, -0.18, 1.78), (-0.1, -0.245, 1.745), (0.0, -0.27, 1.73)],
    [(-0.26, -0.15, 1.6), (-0.24, -0.31, 1.57), (-0.12, -0.29, 1.56), (0.0, -0.36, 1.55)],
    [(-0.25, -0.29, 1.36), (-0.22, -0.43, 1.33), (-0.11, -0.39, 1.35), (0.0, -0.45, 1.31)],
    [(-0.21, -0.35, 1.12), (-0.19, -0.46, 1.07), (-0.1, -0.42, 1.12), (0.0, -0.48, 1.04)],
    [(-0.16, -0.37, 0.95), (-0.16, -0.45, 0.8), (-0.08, -0.43, 0.97), (0.0, -0.47, 0.76)],
]
BEARD_MOSS_FROM = 3  # bands from here down are moss
# Twigs caught in the beard: points and radii, on the beard's bone.
BEARD_TWIGS = [
    ([V(-0.16, -0.42, 1.25), V(-0.27, -0.47, 1.18), V(-0.33, -0.48, 1.1)], [0.022, 0.015]),
    ([V(0.13, -0.44, 1.05), V(0.22, -0.48, 0.95), V(0.26, -0.48, 0.88)], [0.02, 0.014]),
    ([V(0.06, -0.42, 1.42), V(0.16, -0.48, 1.38)], [0.018]),
]


def beard():
    with bone('beard', follows=lambda p: 'head' if p.z > 1.7 else None):
        beard_locks()
    joint('beard_root', BEARD_ROOT)
    joint('beard_tip', BEARD_TIP)
    with bone('head'):
        moustache()


def beard_locks():
    rings = []
    for level in BEARD_LEVELS:
        right = [V(*p) for p in level]
        left = [V(-p.x, p.y, p.z) for p in reversed(right[:-1])]
        rings.append(right + left)
    verts, faces, bands = loft(rings, closed=False)
    face_mats = [1 if b >= BEARD_MOSS_FROM else 0 for b in bands]
    part('beard', verts, faces, [M['beard'], M['moss']], face_mats, inside=lambda c: V(0, -0.1, c.z))
    for k, (points, radii) in enumerate(BEARD_TWIGS):
        limb(f'beard-twig-{k}', points, radii, M['furrows'], n=4)


def moustache():
    for side in (-1, 1):
        s = side * FACE_WIDTH
        root = [V(s * 0.01, -0.3, 1.74), V(s * 0.01, -0.33, 1.715), V(s * 0.01, -0.3, 1.7)]
        mid = [V(s * 0.09, -0.29, 1.72), V(s * 0.09, -0.33, 1.69), V(s * 0.09, -0.29, 1.67)]
        tip = V(s * 0.17, -0.33, 1.56)
        verts, faces, _ = loft([root, mid])
        verts.append(tip)
        faces += [(3, 4, 6), (4, 5, 6), (5, 3, 6)]
        part(f'moustache-{side}', verts, faces, M['beard'], inside=V(s * 0.07, -0.24, 1.70))


# Leafy branches growing up out of his crown, the top of his head like the top of a broken trunk.
# Each: its points from its root, hidden in the head, and its radius at each but the tip.
CROWN_BRANCHES = [
    ([V(0.0, 0.06, 2.1), V(0.0, 0.12, 2.3), V(-0.02, 0.2, 2.46), V(-0.03, 0.26, 2.56)], [0.075, 0.055, 0.035]),
    ([V(0.08, 0.03, 2.1), V(0.2, 0.07, 2.25), V(0.3, 0.13, 2.36), V(0.37, 0.18, 2.42)], [0.06, 0.042, 0.028]),
    ([V(-0.08, 0.04, 2.1), V(-0.2, 0.09, 2.24), V(-0.29, 0.16, 2.34), V(-0.35, 0.21, 2.39)], [0.06, 0.042, 0.028]),
    ([V(0.0, 0.12, 2.3), V(0.13, 0.1, 2.42), V(0.2, 0.08, 2.48)], [0.028, 0.018]),
    ([V(-0.2, 0.09, 2.24), V(-0.16, 0.0, 2.36), V(-0.14, -0.02, 2.42)], [0.025, 0.016]),
]
CROWN_SIDES = [5, 5, 5, 4, 4]
CROWN_LEAVES = [  # centre, half-sizes, seed: overlapping, a canopy over and behind his head
    (V(-0.03, 0.26, 2.57), (0.23, 0.18, 0.14), 1),
    (V(0.37, 0.18, 2.42), (0.17, 0.15, 0.12), 2),
    (V(-0.35, 0.21, 2.39), (0.17, 0.15, 0.12), 3),
    (V(0.2, 0.08, 2.5), (0.14, 0.12, 0.1), 4),
    (V(-0.14, -0.02, 2.43), (0.12, 0.1, 0.09), 5),
    (V(0.2, 0.3, 2.45), (0.15, 0.13, 0.11), 6),
    (V(-0.2, 0.33, 2.42), (0.15, 0.13, 0.11), 7),
]
# The whole crown is swept back about its root (degrees), so it grows up and back from his head and
# stays over him as he bows.
CROWN_SWEEP, CROWN_PIVOT = 22, V(0, 0.05, 2.12)
LEAVES_ROOT, LEAVES_TIP = V(0, 0.03, 2.12), V(0, 0.12, 2.45)


def leaves():
    made = set(bpy.context.scene.objects)
    with bone('leaves'):
        for k, (points, radii) in enumerate(CROWN_BRANCHES):
            limb(f'crown-branch-{k}', points, radii, [M['bark'], M['furrows']], n=CROWN_SIDES[k],
                 stripes=CROWN_SIDES[k] % 2 == 0)
        for k, (centre, size, seed) in enumerate(CROWN_LEAVES):
            leaf_clump(f'crown-leaves-{k}', centre, size, seed, 30 * k)
    sweep = (Matrix.Translation(CROWN_PIVOT) @ Matrix.Rotation(math.radians(-CROWN_SWEEP), 4, 'X')
             @ Matrix.Translation(-CROWN_PIVOT))
    for o in bpy.context.scene.objects:
        if o not in made:
            o.data.transform(sweep)
    joint('leaves_root', LEAVES_ROOT)
    joint('leaves_tip', LEAVES_TIP)


# Arms and hands ----------------------------------------------------------------------------------

BOULDER, BOULDER_RADIUS = V(-0.62, -0.27, 1.2), 0.25
R_SHOULDER, R_ELBOW = V(-0.47, 0.03, 1.5), V(-0.63, 0.11, 1.1)
L_SHOULDER, L_ELBOW, L_WRIST = V(0.47, 0.03, 1.5), V(0.66, 0.1, 1.1), V(0.7, -0.14, 0.9)
ELBOW_OVERLAP = 0.04
ARM_RADII = (0.13, 0.115, 0.1, 0.092, 0.08)  # shoulder, upper arm, elbow; forearm at the elbow, wrist
# A twig with a tuft of leaves out of each forearm, a third of the way down: which way it grows
# from the arm (out and up), how long it is, and its leaves.
ARM_TWIG = {'l': (V(0.8, 0.3, 0.7), 0.17), 'r': (V(-0.6, 0.6, 0.7), 0.15)}


def arm(side, shoulder, elbow, wrist, fist):
    # Branch arms: grooved bark from shoulder to wrist, the upper arm running on
    # past the elbow and the forearm starting a little above it, so it bends without a gap.
    s = side[0]
    below = shoulder.lerp(elbow, 0.4)
    past = elbow + ELBOW_OVERLAP * (wrist - elbow).normalized()
    above = elbow + ELBOW_OVERLAP * (shoulder - elbow).normalized()
    with bone(f'upper_arm_{s}'):
        limb(f'upper-arm-{side}', [shoulder, below, past], ARM_RADII[:3], [M['bark'], M['furrows']], stripes=True)
    with bone(f'forearm_{s}'):
        limb(f'forearm-{side}', [above, wrist], ARM_RADII[3:], [M['bark'], M['furrows']], stripes=True,
             phase=30)
        if s in ARM_TWIG:
            grows, length = ARM_TWIG[s]
            root = elbow.lerp(wrist, 0.35)
            tip = root + length * grows.normalized()
            limb(f'arm-twig-{side}', [root, root.lerp(tip, 0.6), tip], [0.03, 0.02], M['furrows'], n=4)
            leaf_clump(f'arm-leaves-{side}', tip, (0.075, 0.07, 0.06), 70 + len(side), 0)
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', elbow)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', fist)


def finger(name, points, radius=0.036):
    """A long twig of a finger along `points`, tapering to a point."""
    points = [Vector(p) for p in points]
    end = points[-1] + 0.04 * (points[-1] - points[-2]).normalized()
    radii = [radius * (1 - 0.35 * i / (len(points) - 1)) for i in range(len(points))]
    limb(name, points + [end], radii, M['face'], n=4, phase=45)


def boulder():
    with bone('boulder'):
        lump('boulder', BOULDER, (BOULDER_RADIUS, BOULDER_RADIUS * 0.95, BOULDER_RADIUS * 0.85), M['stone'],
             7, rough=0.08, subdivisions=1, turn=(20, 10, 35))
    joint('boulder_middle', BOULDER)
    joint('boulder_top', BOULDER + V(0, 0, BOULDER_RADIUS))
    ahead = V(-0.05, -1, -0.08).normalized()
    palm = BOULDER - V(0, 0, BOULDER_RADIUS * 0.85 + 0.04)
    wrist = palm - 0.085 * ahead
    with bone('hand_r'):
        boulder_hand(palm, ahead)
    hold('r', palm, BOULDER, BOULDER + V(0, -0.1, 0))
    arm('right', R_SHOULDER, R_ELBOW, wrist, palm + 0.085 * ahead)


def boulder_hand(palm, ahead):
    across = ahead.cross(V(0, 0, -1)).normalized()
    box('palm-right', palm, [ahead, V(0, 0, -1), across], (0.11, 0.05, 0.1), M['face'], 0.85)
    r = BOULDER_RADIUS + 0.02
    for k, spread in enumerate((-30, 0, 30)):
        turn = Matrix.Rotation(math.radians(spread), 3, 'Z')
        path = [BOULDER + turn @ V(0, -r * math.sin(math.radians(a)), -r * 0.88 * math.cos(math.radians(a)))
                for a in (35, 72, 108)]
        finger(f'finger-right-{k}', path)
    thumb = [BOULDER + V(r * math.sin(math.radians(a)), 0.03, -r * 0.88 * math.cos(math.radians(a))) for a in (45, 85)]
    finger('thumb-right', [palm + 0.05 * across + 0.02 * ahead] + thumb, 0.04)


def open_hand():
    # His left hand open, long twig fingers spread and curled, ready to sweep a foe away.
    ahead = (L_WRIST - L_ELBOW).normalized()
    ahead = (ahead + V(0, -0.2, -0.5)).normalized()
    back = V(1, -0.3, 0.3)
    back = (back - back.dot(ahead) * ahead).normalized()
    across = ahead.cross(back)
    palm = L_WRIST + 0.085 * ahead
    with bone('hand_l'):
        box('palm-left', palm, [ahead, back, across], (0.1, 0.05, 0.095), M['face'], 0.85)
        for k, spread in enumerate((-0.065, 0.0, 0.065)):
            base = palm + 0.08 * ahead + spread * across
            bend = base + 0.12 * ahead + 0.9 * spread * across - 0.03 * back
            tip = bend + 0.1 * ahead + 0.4 * spread * across - 0.08 * back
            finger(f'finger-left-{k}', [base, bend, tip])
        base = palm + 0.02 * ahead + 0.08 * across
        thumb = [base, base + 0.08 * ahead + 0.08 * across, base + 0.14 * ahead + 0.08 * across - 0.07 * back]
        finger('thumb-left', thumb, 0.04)
    arm('left', L_SHOULDER, L_ELBOW, L_WRIST, palm + 0.2 * ahead)


CLIPS = swaying(swaying(fit({
    'idle': ('ready', {'seconds': 2.6, 'breath': 0.7, 'sway': 0.6, 'crouch': 0.03}),
    'move': ('run', {'seconds': 0.6, 'heavy': 1.0, 'stride': 0.45, 'lift': 0.18, 'lean': 6.0}),
    'attack': ('swing', {'hand': 'l', 'ahead': 0.35}),
    'cast': ('heave', {'begin': 1.0}),
    'stun': ('dazed', {'seconds': 1.5, 'low': 0.5}),
    'death': ('knees', {'slump': 0.8, 'back': 0.15}),
    'victory': ('raise', {'out': 0.45}),
}, between=True), 'beard', share=0.6, lag=2, drag=0.5), 'leaves', lag=2, drag=0.5)


def rig():
    return Rig(kind='large', bones={
        'beard': ('head', 'beard_root', 'beard_tip'),
        'leaves': ('head', 'leaves_root', 'leaves_tip'),
        'boulder': ('hand_r', 'boulder_middle', 'boulder_top'),
    }, clips=CLIPS)


# Lichen: his trim ----------------------------------------------------------------------------------

LICHEN_LIFT = 0.006
ROSETTES = [((0.0, 0.0), 1.0, 7, 0.0), ((0.8, 0.0), 0.6, 5, 0.002)]
LOBES = (1.0, 0.86)


def surface(*names):
    verts, polys = [], []
    for name in names:
        data = bpy.data.objects[name].data
        polys += [tuple(len(verts) + i for i in p.vertices) for p in data.polygons]
        verts += [v.co.copy() for v in data.vertices]
    return BVHTree.FromPolygons(verts, polys)


def lichen_patch(name, tree, target, axis, along, size, seed):
    out = (target - axis).normalized()
    hit, normal, _, _ = tree.ray_cast(target + 0.3 * out, -out)
    if hit is None:
        raise RuntimeError(f'{name}: no bark under it')
    n = normal.normalized() if normal.dot(out) > 0 else -normal.normalized()
    u = (along - along.dot(n) * n).normalized()
    v = n.cross(u)
    jitter = random.Random(seed)
    spin = Matrix.Rotation(jitter.uniform(0, math.tau), 3, n)

    def on_bark(p, lift):
        under, _, _, _ = tree.ray_cast(p + 0.15 * n, -n, 0.3)
        rise = max(0.0, (under - p).dot(n)) if under is not None else 0.0
        return p + (rise + lift) * n

    verts, faces = [], []
    for (du, dv), k, points, sink in ROSETTES:
        centre = hit + spin @ (du * size[0] * u + dv * size[1] * v)
        first = len(verts)
        for i in range(points):
            a = math.tau * (i + jitter.uniform(-0.2, 0.2)) / points
            reach = k * LOBES[i % 2] * jitter.uniform(0.8, 1.06)
            verts.append(on_bark(centre + reach * (size[0] * math.cos(a) * u + size[1] * math.sin(a) * v),
                                 LICHEN_LIFT - sink))
        faces.append(tuple(range(first, first + points)))
    part(name, verts, faces, M['trim'], outward=n)


def trunk_plate(z, near):
    def plates(height):
        for (z0, *low), (z1, *high) in pairwise(TRUNK):
            if z0 <= height <= z1:
                rx, ry, cy = (a + (b - a) * (height - z0) / (z1 - z0) for a, b in zip(low, high))
                break
        turn = math.radians(TWIST * (height - TRUNK[0][0]))
        edges = [V(rx * math.cos(turn + math.tau * f), cy + ry * math.sin(turn + math.tau * f), height)
                 for r in range(RIDGES) for f in (r / RIDGES, (r + 0.5) / RIDGES)]
        return [(edges[2 * r] + edges[2 * r + 1]) / 2 for r in range(RIDGES)], V(0, cy, height)

    middles, axis = plates(z)
    facing = V(math.cos(math.radians(near)), math.sin(math.radians(near)), 0)
    r = max(range(RIDGES), key=lambda r: (middles[r] - axis).normalized().dot(facing))
    along = plates(z + 0.02)[0][r] - plates(z - 0.02)[0][r]
    return middles[r], axis, along


def leg_plate(side, t, near):
    _, hip, knee, ankle, _ = next(leg for leg in LEGS if leg[0] == side)
    path = [hip, knee, knee.lerp(ankle, 0.55), ankle]
    n = LEG_RIDGES
    edges = path_rings(path, LEG_RADII, [(f / n, 1.0) for r in range(n) for f in (r, r + 0.5)], phase=10)
    middles = [[(ring[2 * r] + ring[2 * r + 1]) / 2 for r in range(n)] for ring in edges]
    k = min(int(t * 3), 2)
    s = t * 3 - k
    axis = path[k].lerp(path[k + 1], s)
    facing = V(math.cos(math.radians(near)), math.sin(math.radians(near)), 0)
    points = [middles[k][r].lerp(middles[k + 1][r], s) for r in range(n)]
    r = max(range(n), key=lambda r: (points[r] - axis).normalized().dot(facing))
    return points[r], axis, middles[k + 1][r] - middles[k][r]


LEG_LICHEN = [
    ('leg-right', 0.74, 255, (0.07, 0.05), 32),
    ('leg-right', 0.27, 110, (0.08, 0.055), 33),
]
TRUNK_LICHEN = [
    (1.05, 60, (0.11, 0.075), 43),
    (1.45, 138, (0.1, 0.07), 44),
]
HEAD_LICHEN = [(V(-0.04, 0.0, 1.87), 100, (0.08, 0.065), 51)]


def leg_lichen():
    for k, (name, t, near, size, seed) in enumerate(LEG_LICHEN):
        side = name.split('-')[1]
        point, axis, along = leg_plate(side, t, near)
        with bone(f'thigh_{side[0]}' if t < 1 / 3 else f'shin_{side[0]}'):
            lichen_patch(f'lichen-leg-{k}', surface(f'thigh-{side}', f'shin-{side}'), point, axis, along, size, seed)


def body_lichen():
    trunk_surface = surface('trunk-lower', 'trunk-upper')
    for k, (z, near, size, seed) in enumerate(TRUNK_LICHEN):
        point, axis, along = trunk_plate(z, near)
        with bone('hips' if z < WAIST_TOP else 'spine'):
            lichen_patch(f'lichen-trunk-{k}', trunk_surface, point, axis, along, size, seed)
    head_surface = surface('head')
    for k, (axis, near, size, seed) in enumerate(HEAD_LICHEN):
        out = V(math.cos(math.radians(near)), math.sin(math.radians(near)), 0)
        with bone('head'):
            lichen_patch(f'lichen-head-{k}', head_surface, axis + 0.2 * out, axis, V(0, 0, 1), size, seed)


def build(extra=None, pose=None):
    """Makes him in a fresh scene and returns his rig. `extra` makes more parts before he stoops (a
    design's additions), and `pose` moves the parts once he is built, before he is scaled."""
    reset()
    make_materials()
    legs()
    leg_lichen()
    lower = set(bpy.context.scene.objects)
    trunk()
    moss()
    head()
    beard()
    leaves()
    boulder()
    open_hand()
    body_lichen()
    if extra is not None:
        extra()
    upper = [o for o in bpy.context.scene.objects if o not in lower]
    for o in upper:
        o.data.transform(Matrix.Translation(V(0, 0, LIFT)))
    lean(upper, HIPS + V(0, 0, LIFT), LEAN)
    if pose is not None:
        pose()
    for o in bpy.context.scene.objects:
        o.data.transform(Matrix.Scale(SCALE, 4))
    return rig()


def main():
    # Over the 300,000 bytes a Large 1★ model may have, so the study uses the next limit up, a Large
    # gear model's 337,500 (geared()), and says so.
    finish('treebeard', budget=LARGE_BUDGET, rig=build().geared())


if __name__ == '__main__':
    main()
