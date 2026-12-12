"""Peregrin Took, Pippin: Hobbit, Archer, a 1-cost unit (docs/design.md section 5), in the Faceted
style of Gimli, the reference model (gimli.py, docs/viewer-spec.md section 4), and of Frodo's family
(frodo.py): the same build, round face, curls and big bare feet.

His 3★ model, the book moment (docs/viewer-spec.md section 4, "Star levels"): Pippin as a Guard of
the Citadel of Minas Tirith, Ernil i Pheriannath, the same hobbit as pippin.py, after the films'
costume design, with his light-brown curls, a little taller from the Ent-draughts of Fangorn: his
body is longer, so he stands about 5% taller, with his head and feet as they were. He wears the black
and silver of the Guard (The Return of the King, V 4): a small hauberk whose rings are "black as
jet", showing below the surcoat and on his upper arms, with the cream shirt of his 1★ model at his
forearms; a short black surcoat with the token of the Tree in silver on the breast; and a
high-crowned helm "set with a silver star in the centre of the circlet". The helm is silver, as the
Guards' helms are "wrought of mithril" (V 1). The book gives Pippin's own helm small raven-wings, but
black wings vanish against the board at game size, so it has the small white wings of sea-birds that
the Guards wear (V 1). His curls show under it at the sides and the back. He keeps his cloak of
Lórien, clasped with the green leaf and opened a little at the front to show the Tree; the
barrow-blade of his 2★ model (pippin-2.py), "the written blade of Westernesse" he fights with before
the Black Gate (V 10); and the stone cocked to throw. The silver is a light, neutral grey, never blue.

The team colour is the cloak. At 1★ it is his waistcoat, which the Guard's black covers here, so the
cloak, flung back off his throwing shoulder and wrapped round his left side, carries it: seen from the
front as its collar and the panel across his chest, and from behind across his back to his seat. His
fittings, the leaf's setting, the belt buckle, the pouch's ring and the blade's cross-guard and
pommel, use `trim`.

    blender --background --factory-startup --python-exit-code 1 --python pippin-3.py [-- <out.glb>]

Coordinates are Blender's: z up, the model faces -Y, so his right hand is at -X.
"""

import math
import os
import sys
from itertools import pairwise

import bpy
from mathutils import Matrix

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from kit import (
    BOOK_BUDGET,
    EYES,
    V,
    bent_tube,
    box,
    cone,
    ellipse,
    finish,
    lean,
    loft,
    lump,
    material,
    nearest_on_line,
    nearest_on_polyline,
    on_surface,
    part,
    reset,
    team_material,
    trim_material,
    tube,
)

SKIN = 0xE6B48F
HAIR = 0x8A6A44
SHIRT = 0xE8E2D2
SURCOAT = 0x29282A
HAUBERK = 0x4B4C4E
BREECHES = 0x4A443D
STONE = 0x9C978C
LEATHER = 0x8E6B48
LEAF = 0x6D8A4F
MOUTH = 0x6A4434
BROWS = 0x5E4630
BLADE = 0xCED3D6
MITHRIL = 0xC5C7C6
SILVER = 0xE4E4E0
FEATHER = 0xF0EEE6

M = {}


def make_materials():
    M.update(
        team=team_material(),
        skin=material('skin', SKIN, roughness=0.85),
        hair=material('hair', HAIR, roughness=0.9),
        shirt=material('shirt', SHIRT, roughness=0.9),
        surcoat=material('surcoat', SURCOAT, roughness=0.9),
        hauberk=material('hauberk', HAUBERK, roughness=0.45, metallic=0.15),
        breeches=material('breeches', BREECHES, roughness=0.9),
        leather=material('leather', LEATHER, roughness=0.85),
        stone=material('stone', STONE, roughness=0.8),
        steel=material('steel', BLADE, roughness=0.4, metallic=0.1),
        mithril=material('mithril', MITHRIL, roughness=0.35, metallic=0.12),
        silver=material('silver', SILVER, roughness=0.3, metallic=0.1),
        feathers=material('feathers', FEATHER, roughness=0.7),
        leaf=material('leaf', LEAF, roughness=0.6),
        trim=trim_material(),
        eyes=material('eyes', EYES, roughness=0.6),
        mouth=material('mouth', MOUTH, roughness=0.8),
        brows=material('brows', BROWS, roughness=0.9),
    )


LEAN = 3
HIPS = V(0, 0, 0.28)
TWIST = -16
TWIST_LOW, TWIST_HIGH = 0.3, 0.52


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


R_ANKLE, R_YAW = V(-0.125, 0.085, 0.0), -28
L_ANKLE, L_YAW = V(0.105, -0.095, 0.0), 12

FOOT = [
    [(0.0, 0.075, 0.0), (0.042, 0.05, 0.0), (0.052, -0.04, 0.0), (0.062, -0.12, 0.0), (0.046, -0.2, 0.0),
     (0.02, -0.182, 0.0), (-0.006, -0.192, 0.0), (-0.04, -0.172, 0.0), (-0.064, -0.11, 0.0),
     (-0.046, 0.045, 0.0)],
    [(0.0, 0.07, 0.045), (0.04, 0.046, 0.045), (0.05, -0.04, 0.04), (0.058, -0.116, 0.036),
     (0.042, -0.19, 0.036), (0.02, -0.168, 0.026), (-0.006, -0.18, 0.03), (-0.036, -0.16, 0.026),
     (-0.058, -0.106, 0.034), (-0.044, 0.042, 0.042)],
    [(0.0, 0.034, 0.1), (0.028, 0.024, 0.1), (0.035, -0.008, 0.094), (0.03, -0.042, 0.084),
     (0.018, -0.062, 0.078), (0.005, -0.066, 0.076), (-0.008, -0.065, 0.076), (-0.02, -0.057, 0.078),
     (-0.031, -0.04, 0.084), (-0.031, 0.02, 0.098)],
]
FOOT_SCALE = 1.08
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


R_HIP, L_HIP = V(-0.072, 0.01, 0.28), V(0.072, 0.0, 0.28)
R_KNEE, L_KNEE = V(-0.108, 0.058, 0.185), V(0.1, -0.085, 0.19)
ANKLE_Z = 0.06


def leg(side, hip, knee, ankle):
    ankle = V(ankle.x, ankle.y, ANKLE_Z)
    shin = (ankle - knee).normalized()
    bent_tube(f'thigh-{side}', [hip, knee, knee + 0.015 * shin], [0.068, 0.058, 0.056], M['breeches'])
    tube(f'shin-{side}', knee, ankle, [(0, 0.041), (1, 0.032)], M['skin'])


def legs():
    leg('right', R_HIP, R_KNEE, R_ANKLE)
    leg('left', L_HIP, L_KNEE, L_ANKLE)
    foot('foot-right', R_ANKLE, R_YAW, 1)
    foot('foot-left', L_ANKLE, L_YAW, -1)


TORSO = [
    (0.215, 0.13, 0.11, 0.012),
    (0.29, 0.136, 0.116, 0.004),
    (0.33, 0.143, 0.126, -0.006),
    (0.41, 0.15, 0.131, 0.0),
    (0.49, 0.14, 0.118, -0.012),
    (0.53, 0.118, 0.09, 0.0),
]
TORSO_BANDS = [0, 1, 2, 2, 2]
HEM_JAG = 0.02


def torso():
    rings = [ellipse(0, cy, z, rx, ry, 8, 22.5) for z, rx, ry, cy in TORSO]
    for i, p in enumerate(rings[0]):
        p.z -= HEM_JAG * (i % 2)
    verts, faces, bands = loft(rings)
    face_mats = [TORSO_BANDS[b] for b in bands]
    mats = [M['hauberk'], M['leather'], M['surcoat']]
    part('torso', verts, faces, mats, face_mats, inside=lambda c: V(0, -0.01, c.z))
    tube('neck', V(0, 0.005, 0.54), V(0, -0.012, 0.625), [(0, 0.044), (1, 0.043)], M['skin'])
    tree(rings)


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
_OUTLINE = list(range(7, 7 + len(TREE_CROWN))) + [4, 3]
TREE_FACES = [(0, 1, 2, 5), (5, 2, 3, 4)] + [(6, a, b) for a, b in zip(_OUTLINE, _OUTLINE[1:] + _OUTLINE[:1])]
TREE_SIZE = 0.104, 0.122
TREE_FOOT = 0.36


def tree(rings):
    """The Tree broidered in silver on the breast of the surcoat, laid on its flat front between the
    belt and the chest."""
    front = []
    for low, high in ((2, 3), (3, 4)):
        p, q, r, s = rings[low][5], rings[low][6], rings[high][6], rings[high][5]
        front += [(p, q, r), (p, r, s)]
    w, h = TREE_SIZE
    verts = []
    for u, v in TREE_POINTS:
        x, z = w * u, TREE_FOOT + h * v
        verts.append(V(x, on_surface(front, x, z) - 0.004, z))
    part('tree', verts, TREE_FACES, M['silver'], outward=V(0, -1, 0))


def fittings():
    """The belt buckle, on the front of the torso below the surcoat's Tree."""
    box('buckle', V(0, -0.117, 0.31), [V(1, 0, 0), V(0, 0, 1), V(0, 1, 0)], (0.025, 0.022, 0.008), M['trim'], 0.85)


HEAD = [
    (0.585, 0.047, 0.043, -0.05),
    (0.617, 0.095, 0.089, -0.03),
    (0.675, 0.124, 0.11, -0.018),
    (0.737, 0.121, 0.109, -0.012),
    (0.795, 0.105, 0.097, -0.008),
]
EYE_Z = 0.713


def head():
    rings = [ellipse(0, cy, z, rx, ry, 8, 0) for z, rx, ry, cy in HEAD]
    verts, faces, _ = loft(rings)
    faces.append(tuple(range(8)))
    part('head', verts, faces, M['skin'], inside=lambda c: V(0, -0.02, min(max(c.z, 0.635), 0.785)))

    def plane(a, b, low, high):
        p, q, r, s = rings[low][a], rings[low][b], rings[high][b], rings[high][a]
        return [(p, q, r), (p, r, s)]

    cheeks = plane(5, 6, 2, 3) + plane(6, 7, 2, 3)
    jaw = plane(5, 6, 1, 2) + plane(6, 7, 1, 2)
    brow = cheeks + plane(5, 6, 3, 4) + plane(6, 7, 3, 4)

    for s in (-1, 1):
        x, z = s * 0.045, EYE_Z
        corners = [(x - 0.017, z), (x - 0.009, z + 0.015), (x + 0.009, z + 0.015), (x + 0.017, z),
                   (x + 0.009, z - 0.014), (x - 0.009, z - 0.014)]
        verts = [V(u, on_surface(cheeks, u, w) - 0.005, w) for u, w in corners]
        part(f'eye-{s}', verts, [(0, 1, 2, 3, 4, 5)], M['eyes'], outward=V(0, -1, 0))

    corners = [(-0.042, 0.656), (0, 0.638), (0.042, 0.656), (0, 0.627)]
    verts = [V(x, on_surface(jaw, x, z) - 0.004, z) for x, z in corners]
    part('mouth', verts, [(0, 3, 1), (1, 3, 2)], M['mouth'], outward=V(0, -1, 0))

    top, tip, under = V(0, -0.127, 0.709), V(0, -0.15, 0.684), V(0, -0.133, 0.668)
    left, right = V(0.026, -0.121, 0.682), V(-0.026, -0.121, 0.682)
    verts = [top, left, under, right, tip]
    faces = [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)]
    part('nose', verts, faces, M['skin'], inside=V(0, -0.1, 0.685))

    for s in (-1, 1):
        verts = [V(s * 0.02, 0, 0.761), V(s * 0.07, 0, 0.754), V(s * 0.069, 0, 0.745), V(s * 0.022, 0, 0.752)]
        verts = [V(p.x, on_surface(brow, p.x, p.z) - 0.006, p.z) for p in verts]
        part(f'brow-{s}', verts, [(0, 1, 2, 3)], M['brows'], outward=V(0, -1, 0.2))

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


HAIRLINE = [(0, 0.75), (45, 0.655), (90, 0.613), (135, 0.655), (180, 0.75), (225, 0.76), (270, 0.772),
            (315, 0.76), (360, 0.75)]
HAIR_POINTS = 16
CURL = 0.018
MOP = V(0, -0.006, 0.713), (0.148, 0.142, 0.147)
BUMP = 0.2


def hairline(degrees):
    for (a0, z0), (a1, z1) in pairwise(HAIRLINE):
        if a0 <= degrees <= a1:
            return lerp(z0, z1, (degrees - a0) / (a1 - a0))
    raise ValueError(degrees)


def hair():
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


CLOAK = [
    ((0.625, 0.605, 0.585), 0.086, 0.08, 0.004, -84, 262, 0.0),
    ((0.55, 0.535, 0.53), 0.196, 0.152, 0.004, -68, 205, 0.0),
    ((0.43, 0.44, 0.43), 0.215, 0.182, -0.012, -56, 165, 0.02),
    ((0.31, 0.335, 0.34), 0.226, 0.186, -0.008, -50, 128, 0.036),
]
CLOAK_POINTS = 13


def cloak():
    rings = []
    for (back, side, front), rx, ry, cy, start, end, fold in CLOAK:
        ring = []
        for i in range(CLOAK_POINTS):
            a = math.radians(lerp(start, end, i / (CLOAK_POINTS - 1)))
            k = 1 + (fold / ry if i % 2 else 0)
            s = math.sin(a)
            z = side + (back - side) * max(s, 0) + (front - side) * max(-s, 0)
            ring.append(V(k * rx * math.cos(a), cy + k * ry * s, z))
        rings.append(ring)
    verts, faces, _ = loft(rings, closed=False)
    part('cloak', verts, faces, M['team'], inside=lambda c: V(0, 0.0, c.z))

    y = -0.088
    verts = [V(0, y, 0.6), V(0.022, y, 0.577), V(0, y, 0.553), V(-0.022, y, 0.577), V(0, y - 0.008, 0.577)]
    part('clasp', verts, [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], M['leaf'], inside=V(0, 0, 0.575))
    y += 0.004
    verts = [V(0, y, 0.61), V(0.031, y, 0.577), V(0, y, 0.543), V(-0.031, y, 0.577)]
    part('clasp-setting', verts, [(0, 1, 2, 3)], M['trim'], outward=V(0, -1, 0))


R_SHOULDER, R_ELBOW, R_WRIST = twisted(V(-0.125, 0.005, 0.5)), V(-0.245, 0.045, 0.6), V(-0.27, 0.05, 0.745)


def throwing_arm():
    bent_tube('sleeve-right', [R_SHOULDER, R_ELBOW, R_WRIST], [0.054, 0.05, 0.04], [M['hauberk'], M['shirt']],
              [0, 1])
    ahead = (R_WRIST - R_ELBOW).normalized()
    back = V(0, 1, 0)
    up = (back - back.dot(ahead) * ahead).normalized()
    across = ahead.cross(up)
    fist = R_WRIST + 0.03 * ahead
    box('fist-right', fist, [ahead, up, across], (0.038, 0.04, 0.042), M['skin'], 0.86)
    lump('stone', fist + 0.06 * ahead + 0.016 * up, (0.062, 0.058, 0.054), M['stone'], seed=3, rough=0.12)


POUCH = V(-0.165, -0.05, 0.31)
POUCH_RING = [(-0.004, 0.05), (-0.028, 0.053)]


def pouch():
    profile = [(0.0, 0.05), (-0.016, 0.034), (-0.042, 0.064), (-0.078, 0.07), (-0.108, 0.04)]
    rings = [ellipse(POUCH.x, POUCH.y, POUCH.z + dz, r, r * 0.85, 6, 0) for dz, r in profile]
    verts, faces, _ = loft(rings)
    faces.append(tuple(range(24, 30)))
    part('pouch', verts, faces, M['leather'], inside=lambda c: V(POUCH.x, POUCH.y, max(c.z, POUCH.z - 0.1)))
    rings = [ellipse(POUCH.x, POUCH.y, POUCH.z + dz, r, r * 0.85, 6, 0) for dz, r in POUCH_RING]
    verts, faces, _ = loft(rings)
    part('pouch-ring', verts, faces, M['trim'], inside=lambda c: V(POUCH.x, POUCH.y, c.z))
    lump('pebble-1', POUCH + V(-0.014, -0.008, 0.014), 0.035, M['stone'], seed=7, rough=0.15)
    lump('pebble-2', POUCH + V(0.026, 0.012, 0.008), 0.03, M['stone'], seed=11, rough=0.15)


L_SHOULDER, L_ELBOW, L_WRIST = twisted(V(0.125, 0.005, 0.5)), V(0.185, -0.06, 0.345), V(0.205, -0.185, 0.36)
BLADE_ALONG = V(0.6, -0.15, 0.78).normalized()
BLADE_LENGTH = 0.34
BLADE_STATIONS = [(0.0, 0.022, 0.008), (0.55, 0.03, 0.008), (0.84, 0.02, 0.006)]


def barrow_blade():
    bent_tube('sleeve-left', [L_SHOULDER, L_ELBOW, L_WRIST], [0.054, 0.05, 0.04], [M['hauberk'], M['shirt']],
              [0, 1])
    ahead = (L_WRIST - L_ELBOW).normalized()
    up = (BLADE_ALONG - BLADE_ALONG.dot(ahead) * ahead).normalized()
    across = ahead.cross(up)
    fist = L_WRIST + 0.03 * ahead
    box('fist-left', fist, [ahead, up, across], (0.038, 0.04, 0.042), M['skin'], 0.86)

    along = BLADE_ALONG
    forward = V(0, -1, 0)
    flat = (forward - forward.dot(along) * along).normalized()
    width = flat.cross(along)

    guard = fist + 0.055 * along
    rings = []
    for t, w, th in BLADE_STATIONS:
        c = guard + t * BLADE_LENGTH * along
        rings.append([c + w * width, c + th * flat, c - w * width, c - th * flat])
    verts, faces, _ = loft(rings)
    tip, last = len(verts), (len(rings) - 1) * 4
    verts.append(guard + BLADE_LENGTH * along)
    faces += [(last + i, last + (i + 1) % 4, tip) for i in range(4)]
    part('blade', verts, faces, M['steel'], inside=nearest_on_line(guard, guard + along))

    box('guard', guard, [along, width, flat], (0.011, 0.056, 0.016), M['trim'], 0.8)
    end = fist - 0.058 * along
    tube('grip', end, guard, [(0, 0.015), (1, 0.015)], M['leather'], n=4, phase=45)
    cone('pommel', end, end - 0.03 * along, 0.023, M['trim'], n=4, phase=45, back=end + 0.012 * along)


HELM = [
    (0.798, 0.153, 0.149, -0.008),
    (0.83, 0.155, 0.151, -0.008),
    (0.837, 0.143, 0.139, -0.006),
    (0.93, 0.13, 0.126, -0.002),
    (1.0, 0.092, 0.089, 0.002),
    (1.045, 0.048, 0.047, 0.004),
]
HELM_TOP = V(0, 0.006, 1.085)
STAR = 0.03, 0.024, 0.008, 0.012


def helm():
    rings = [ellipse(0, cy, z, rx, ry, 8, 0) for z, rx, ry, cy in HELM]
    verts, faces, _ = loft(rings)
    apex, last = len(verts), (len(rings) - 1) * 8
    verts.append(HELM_TOP)
    faces += [(last + i, last + (i + 1) % 8, apex) for i in range(8)]
    part('helm', verts, faces, M['mithril'], inside=lambda c: V(0, 0.0, min(c.z, 0.95)))

    z, ry, cy = (HELM[0][0] + HELM[1][0]) / 2, HELM[1][2], HELM[1][3]
    centre = V(0, cy - ry - 0.002, z)
    up, across, out = V(0, 0, 1), V(1, 0, 0), V(0, -1, 0)
    tips = [centre + STAR[0] * up, centre - STAR[1] * across, centre - STAR[0] * up, centre + STAR[1] * across]
    notches = [centre + STAR[2] * (up + across), centre + STAR[2] * (up - across),
               centre - STAR[2] * (up + across), centre - STAR[2] * (up - across)]
    verts = [centre + STAR[3] * out] + tips + notches
    faces = []
    for t, c, n in [(1, 6, 2), (2, 7, 3), (3, 8, 4), (4, 5, 1)]:
        faces += [(0, t, c), (0, c, n)]
    part('star', verts, faces, M['silver'], outward=out)

    for side in (-1, 1):
        wing(side)


WING = [(0, 0), (0, 0.1), (0.09, 0.2), (0.25, 0.28), (0.17, 0.19), (0.25, 0.15), (0.14, 0.11),
        (0.2, 0.06), (0.08, 0.035)]
WING_FACES = [(0, 8, 6), (0, 6, 4), (0, 4, 2), (0, 2, 1), (2, 4, 3), (4, 6, 5), (6, 8, 7)]
WING_ROOT = V(0.14, 0.012, 0.845)
WING_OUT, WING_UP = 0.42, 0.58
WING_SWEEP = 35
WING_LIFT = 0.12


def wing(side):
    sweep = math.radians(WING_SWEEP)
    out = V(side * math.cos(sweep), math.sin(sweep), 0)
    root = V(side * WING_ROOT.x, WING_ROOT.y, WING_ROOT.z)
    rise = V(side * WING_LIFT, 0, 1)
    verts = [root + WING_OUT * s * out + WING_UP * t * rise for s, t in WING]
    part(f'wing-{side}', verts, WING_FACES, M['feathers'], outward=out.cross(rise) * side)


GROW = 0.045
GROW_LOW, GROW_HIGH = 0.07, 0.56
RIGID = ('blade', 'guard', 'grip', 'pommel')


def grown(point):
    t = min(max((point.z - GROW_LOW) / (GROW_HIGH - GROW_LOW), 0.0), 1.0)
    return V(point.x, point.y, point.z + GROW * t)


def grow(objects):
    """Lengthens the body between the ankles and the neck and carries what is above it up, the
    barrow-blade with his fist."""
    rigid = [o for o in objects if o.name.split('.')[0] in RIGID]
    grip = next(o for o in rigid if o.name.startswith('grip'))
    anchor = sum((v.co for v in grip.data.vertices), V(0, 0, 0)) / len(grip.data.vertices)
    lift = grown(anchor) - anchor
    for obj in objects:
        for v in obj.data.vertices:
            v.co = v.co + lift if obj in rigid else grown(v.co)


def main():
    reset()
    make_materials()
    legs()
    lower = set(bpy.context.scene.objects)
    torso()
    fittings()
    cloak()
    twist([o for o in bpy.context.scene.objects if o not in lower])
    head()
    hair()
    helm()
    throwing_arm()
    pouch()
    barrow_blade()
    lean([o for o in bpy.context.scene.objects if o not in lower], HIPS, LEAN)
    grow(list(bpy.context.scene.objects))
    finish('pippin-3', budget=BOOK_BUDGET)


main()
