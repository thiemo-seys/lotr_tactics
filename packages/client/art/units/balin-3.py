"""Balin son of Fundin, Dwarf, Captain: Lord of Moria at his height, his 3★ model, the book moment
(docs/viewer-spec.md section 4, "Star levels"), in the Faceted style of Gimli, the reference model
(gimli.py).

The same old Dwarf as balin.py, after the films' costume, built the same way and in the same pose:
bald on top, with a fringe of white hair round the back of his head and big white tufts over his
ears, his long white beard in two forks, his bushy white brows drooping with age, the banner of
Durin's folk in his left hand and his walking axe planted by his right foot. Here he is lord of Moria
while his colony was strong, as the Book of Mazarbul tells it (The Fellowship of the Ring, "The Bridge
of Khazad-dûm"): "Balin is now lord of Moria", and then "we found truesilver".

- A long coat of mithril mail to his calves, in place of his padded coat: rows of light and darker
  rings, a muted light silver-grey with nothing blue in it, dagged at the hem, its sleeves mithril to
  the elbow. His burgundy coat is cut down to a short mantle over his shoulders, with its roll of
  grey wool round his neck, so he is still the Balin of the 1★ from in front and from behind.
- A crown of Durin's line on his bald head: a tall band of gold above his brow with seven points,
  each tipped with a white star-gem, for the crown with seven stars over Durin's emblem on the
  West-gate (The Fellowship of the Ring, "A Journey in the Dark").
- The jewelled belt of his 2★ model (balin-2.py), plates of `trim` set with white gems, worn on his
  hips and over his beard, whose forks hang below it, as long as at 2★.

The team colour is, as at 1★, the banner, and all of it. Fittings use `trim`: the belt's plates and
clasp, the point on the banner pole, and the walking axe's shoe, point and collar.

    blender --background --factory-startup --python-exit-code 1 --python balin-3.py [-- <out.glb>]

Coordinates are Blender's: z up, the model faces -Y, so his right hand is at -X.
"""

import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from kit import (
    BOOK_BUDGET,
    BOOTS,
    CLOTH,
    EYES,
    LEATHER,
    STEEL,
    WOOD,
    V,
    box,
    cone,
    ellipse,
    finish,
    lean,
    loft,
    lump,
    material,
    on_surface,
    part,
    reset,
    segment,
    team_material,
    trim_material,
    tube,
    wind,
)

BEARD = 0xE8E4DA
SKIN = 0xD9A07E
COAT = 0x6E2430
WOOL = 0x8C8F86
MITHRIL = 0xC9CBC8
MAIL = 0x7F827F
GOLD = 0xC4A04A
SILVER = 0xE4E3DC
GEM = 0xF4F2EC

M = {}


def make_materials():
    M.update(
        team=team_material(),
        beard=material('beard', BEARD, roughness=0.9),
        skin=material('skin', SKIN, roughness=0.85),
        coat=material('coat', COAT, roughness=0.9),
        wool=material('wool', WOOL, roughness=0.95),
        mithril=material('mithril', MITHRIL, roughness=0.3, metallic=0.15),
        mail=material('mail', MAIL, roughness=0.5, metallic=0.15),
        leather=material('leather', LEATHER, roughness=0.85),
        boots=material('boots', BOOTS, roughness=0.9),
        cloth=material('cloth', CLOTH, roughness=0.9),
        gold=material('gold', GOLD, roughness=0.45, metallic=0.15),
        trim=trim_material(),
        steel=material('steel', STEEL, roughness=0.5, metallic=0.1),
        wood=material('wood', WOOD, roughness=0.85),
        silver=material('silver', SILVER, roughness=0.6),
        eyes=material('eyes', EYES, roughness=0.6),
        gem=material('gem', GEM, roughness=0.15, emission=GEM, emission_strength=0.4),
    )


LEAN = 5
PIVOT = V(0, 0, 0.33)


def leaned(p):
    """Where the lean carries a point of the upper body built upright."""
    tip = Matrix.Rotation(math.radians(LEAN), 3, 'X')
    return PIVOT + tip @ (Vector(p) - PIVOT)


RIGHT_ANKLE, RIGHT_YAW = V(-0.16, 0.055, 0.10), -15
LEFT_ANKLE, LEFT_YAW = V(0.16, -0.06, 0.10), 12

BOOT_RINGS = [
    (0.0, [(0.086, -0.02), (0.072, 0.08), (0.064, -0.138)]),
    (0.062, [(0.086, -0.01), (0.074, 0.08), (0.062, -0.104)]),
    (0.15, [(0.078, 0.0), (0.07, 0.074), (0.062, -0.05)]),
]


def boot(name, ankle, yaw):
    turn = Matrix.Rotation(math.radians(yaw), 3, 'Z')
    at = V(ankle.x, ankle.y, 0)
    outlines = [(z, [side, heel, (-heel[0], heel[1]), (-side[0], side[1]), (-toe[0], toe[1]), toe])
                for z, (side, heel, toe) in BOOT_RINGS]
    rings = [[at + turn @ V(x, y, z) for x, y in ring] for z, ring in outlines]
    verts, faces, _ = loft(rings)
    part(name, verts, faces, M['boots'], inside=at + V(0, 0, 0.07))
    top = outlines[-1][1]
    cuff = [[at + turn @ V(1.24 * x, 1.24 * y + 0.006, z) for x, y in top] for z in (0.105, 0.178)]
    verts, faces, _ = loft(cuff)
    part(name + '-cuff', verts, faces, M['leather'], inside=at + V(0, 0, 0.14))


def legs():
    tube('leg-right', V(-0.11, 0.02, 0.36), RIGHT_ANKLE, [(0, 0.09), (1, 0.066)], M['cloth'])
    tube('leg-left', V(0.11, 0.0, 0.36), LEFT_ANKLE, [(0, 0.09), (1, 0.066)], M['cloth'])
    boot('boot-right', RIGHT_ANKLE, RIGHT_YAW)
    boot('boot-left', LEFT_ANKLE, LEFT_YAW)


TORSO = [
    (0.17, 0.322, 0.282, 0.01),
    (0.25, 0.298, 0.262, 0.004),
    (0.31, 0.276, 0.238, 0.0),
    (0.37, 0.258, 0.218, 0.0),
    (0.43, 0.272, 0.238, -0.005),
    (0.505, 0.282, 0.244, -0.005),
    (0.615, 0.312, 0.242, 0.0),
    (0.715, 0.298, 0.202, 0.01),
    (0.79, 0.145, 0.125, 0.02),
]
HEM_JAG = 0.032


def coat():
    rings = [ellipse(0, cy, z, rx, ry, 8, 22.5) for z, rx, ry, cy in TORSO]
    for i, p in enumerate(rings[0]):
        p.z -= HEM_JAG * (i % 2)
    verts, faces, bands = loft(rings)
    face_mats = [b % 2 for b in bands]
    part('coat', verts, faces, [M['mithril'], M['mail']], face_mats, inside=lambda c: V(0, 0, c.z))


GIRDLE = [
    (0.325, 1.05, [(-0.19, -0.175), (-0.1, -0.3), (-0.048, -0.31), (0.0, -0.322)]),
    (0.4, 1.1, [(-0.21, -0.195), (-0.135, -0.335), (-0.066, -0.35), (0.0, -0.366)]),
    (0.475, 1.05, [(-0.205, -0.19), (-0.15, -0.33), (-0.076, -0.356), (0.0, -0.372)]),
]
GIRDLE_BACK = [337.5, 22.5, 67.5, 112.5, 157.5, 202.5]
GEM_FACES = [0, 1, 2, 3, 4, 5, 7, 10, 12]
CLASP = 0.4


def coat_at(z):
    """The coat's octagon at height z, as (half-width, half-depth, centre y), from TORSO."""
    for (z0, rx0, ry0, cy0), (z1, rx1, ry1, cy1) in zip(TORSO, TORSO[1:]):
        if z0 <= z <= z1:
            t = (z - z0) / (z1 - z0)
            return rx0 + t * (rx1 - rx0), ry0 + t * (ry1 - ry0), cy0 + t * (cy1 - cy0)
    raise ValueError(z)


def girdle():
    rings = []
    for z, grow, front in GIRDLE:
        rx, ry, cy = coat_at(z)
        ring = [V(grow * rx * math.cos(math.radians(a)), cy + grow * ry * math.sin(math.radians(a)), z)
                for a in GIRDLE_BACK]
        ring += [V(x, y, z) for x, y in front] + [V(-x, y, z) for x, y in reversed(front[:-1])]
        rings.append(ring)
    verts, faces, _ = loft(rings)
    part('girdle', verts, faces, M['trim'], inside=lambda c: V(0, -0.05 if c.y < -0.2 else 0.0, c.z))

    middle, n = rings[1], len(rings[1])
    for k in GEM_FACES:
        a, b = middle[k], middle[(k + 1) % n]
        at = (a + b) / 2
        out = V(b.y - a.y, a.x - b.x, 0).normalized()
        if out.dot(V(at.x, at.y, 0)) < 0:
            out = -out
        cone(f'gem-{k}', at - 0.004 * out, at + 0.03 * out, 0.028, M['gem'], n=4, back=None)

    at = V(0, -0.374, CLASP)
    out = V(0, -1, 0)
    cone('clasp', at, at + 0.022 * out, 0.066, M['trim'], n=4, squash=0.9, back=at - 0.008 * out)
    cone('clasp-gem', at + 0.012 * out, at + 0.05 * out, 0.03, M['gem'], n=4, back=None)


def head():
    rim = [
        V(-0.112, -0.128, 0.945), V(0.112, -0.128, 0.945), V(0.138, -0.102, 0.884),
        V(0.076, -0.153, 0.849), V(0, -0.163, 0.843), V(-0.076, -0.153, 0.849),
        V(-0.138, -0.102, 0.884),
    ]
    root = V(0, -0.174, 0.904)
    plate = [(rim[i], rim[(i + 1) % 7], root) for i in range(7)]
    part('face', rim + [root], [(i, (i + 1) % 7, 7) for i in range(7)], M['skin'], outward=V(0, -1, 0))

    for s in (-1, 1):
        corners = [(s * 0.03, 0.909), (s * 0.092, 0.913), (s * 0.063, 0.892)]
        verts = [V(x, on_surface(plate, x, z) - 0.006, z) for x, z in corners]
        part(f'eye-{s}', verts, [(0, 1, 2)], M['eyes'], outward=V(0, -1, 0))

    top, hump, tip = V(0, -0.15, 0.938), V(0, -0.205, 0.912), V(0, -0.262, 0.87)
    left, right, under = V(-0.052, -0.155, 0.872), V(0.052, -0.155, 0.872), V(0, -0.17, 0.853)
    verts = [top, hump, tip, left, right, under]
    faces = [(0, 3, 1), (0, 1, 4), (1, 3, 2), (1, 2, 4), (3, 5, 2), (5, 4, 2)]
    part('nose', verts, faces, M['skin'], inside=V(0, -0.12, 0.89))

    half = [
        [(-0.15, -0.108, 0.952), (-0.152, -0.176, 0.926), (-0.148, -0.116, 0.902)],
        [(-0.075, -0.124, 0.978), (-0.078, -0.206, 0.954), (-0.075, -0.134, 0.921)],
        [(0.0, -0.142, 0.962), (0.0, -0.204, 0.94), (0.0, -0.152, 0.914)],
    ]
    sections = [[V(*p) for p in s] for s in half] + [[V(-x, y, z) for x, y, z in s] for s in reversed(half[:-1])]
    verts, faces, _ = loft(sections, closed=False)
    last = 3 * (len(sections) - 1)
    faces += [(0, 1, 2), (last, last + 1, last + 2)]
    part('brows', verts, faces, M['beard'], inside=V(0, -0.09, 0.94))


SKULL = [
    ((0.12, 0.03, 0.80), (0.09, 0.12, 0.80), (0.15, 0.80), (0.10, -0.05, 0.80), (-0.07, 0.80)),
    ((0.158, 0.02, 0.89), (0.125, 0.14, 0.895), (0.18, 0.90), (0.14, -0.09, 0.885), (-0.12, 0.88)),
    ((0.16, 0.02, 0.975), (0.128, 0.145, 0.985), (0.185, 0.99), (0.122, -0.118, 0.966), (-0.14, 0.962)),
    ((0.142, 0.025, 1.05), (0.11, 0.13, 1.058), (0.16, 1.06), (0.108, -0.105, 1.04), (-0.126, 1.036)),
    ((0.098, 0.025, 1.098), (0.074, 0.1, 1.104), (0.112, 1.106), (0.072, -0.07, 1.092), (-0.088, 1.09)),
]
SKULL_TOP = V(0, 0.02, 1.124)
FRINGE_BANDS = {0, 1}
FRINGE_FACES = {0, 1, 2, 3}
TUFTS = [((0.198, 0.055, 0.935), (0.075, 0.1, 0.085), 11), ((-0.198, 0.055, 0.935), (0.075, 0.1, 0.085), 12)]


def head_ring(side, back_corner, back, front_corner, front):
    (sx, sy, sz), (bx, by, bz), (fx, fy, fz) = side, back_corner, front_corner
    return [V(sx, sy, sz), V(bx, by, bz), V(0, back[0], back[1]), V(-bx, by, bz), V(-sx, sy, sz),
            V(-fx, fy, fz), V(0, front[0], front[1]), V(fx, fy, fz)]


def skull():
    rings = [head_ring(*r) for r in SKULL]
    verts, faces, bands = loft(rings)
    face_mats = [1 if b in FRINGE_BANDS and k % 8 in FRINGE_FACES else 0 for k, b in enumerate(bands)]
    last = (len(rings) - 1) * 8
    verts.append(SKULL_TOP)
    faces += [(last + i, last + (i + 1) % 8, len(verts) - 1) for i in range(8)]
    face_mats += [0] * 8
    part('skull', verts, faces, [M['skin'], M['beard']], face_mats, inside=V(0, 0.02, 0.93))
    for k, (centre, radii, seed) in enumerate(TUFTS):
        lump(f'tuft-{k}', V(*centre), radii, M['beard'], seed, rough=0.22, angles=(0, 0, 0))
    return rings


COLLAR = [(0.735, 0.205, 0.175, 0.02), (0.775, 0.228, 0.196, 0.025), (0.835, 0.16, 0.14, 0.03)]
MANTLE = [(0.6, 0.41, 0.285), (0.69, 0.405, 0.285), (0.745, 0.30, 0.225), (0.775, 0.17, 0.15)]
MANTLE_Y = 0.025
MANTLE_FOLD = 0.025


def mantle():
    rings = [ellipse(0, MANTLE_Y, z, rx, ry, 8, 0) for z, rx, ry in MANTLE]
    for i, p in enumerate(rings[0]):
        p.z -= MANTLE_FOLD * (i % 2)
    verts, faces, _ = loft(rings)
    part('mantle', verts, faces, M['coat'], inside=V(0, MANTLE_Y, 0.6))
    rings = [ellipse(0, cy, z, rx, ry, 8, 22.5) for z, rx, ry, cy in COLLAR]
    verts, faces, _ = loft(rings)
    part('collar', verts, faces, M['wool'], inside=lambda c: V(0, 0.02, c.z))


CROWN_BAND = [(0.05, 0.01), (0.4, 0.024), (0.75, 0.012)]
POINTS = 7
POINT_RISE = 0.08
POINT_FLARE = 0.014
POINT_WIDTH = 0.03
STAR_GEM = 0.016
CROWN_Y = 0.02


def at_angle(ring, centre, degrees):
    """The point of a ring of eight round `centre` in the direction `degrees` from +X."""
    d = V(math.cos(math.radians(degrees)), math.sin(math.radians(degrees)), 0)
    for a, b in zip(ring, ring[1:] + ring[:1]):
        e, w = b - a, a - centre
        det = d.x * -e.y - d.y * -e.x
        if abs(det) < 1e-9:
            continue
        t = (w.x * -e.y - w.y * -e.x) / det
        u = (d.x * w.y - d.y * w.x) / det
        if t > 0 and 0 <= u <= 1:
            return a.lerp(b, u)
    raise ValueError(degrees)


def crown(rings):
    lo, hi = rings[2], rings[3]
    band = []
    for t, proud in CROWN_BAND:
        ring = []
        for a, b in zip(lo, hi):
            p = a.lerp(b, t)
            ring.append(p + proud * V(p.x, p.y - CROWN_Y, 0).normalized())
        band.append(ring)
    verts, faces, _ = loft(band)
    part('crown', verts, faces, M['gold'], inside=lambda c: V(0, CROWN_Y, c.z))

    top, centre = band[-1], V(0, CROWN_Y, 0)
    for k in range(POINTS):
        degrees = -90 + 360 * k / POINTS
        foot = at_angle(top, centre, degrees)
        out = V(foot.x - centre.x, foot.y - centre.y, 0).normalized()
        along = V(-out.y, out.x, 0)
        tip = foot + V(0, 0, POINT_RISE) + POINT_FLARE * out
        verts = [foot - POINT_WIDTH * along - 0.004 * out, foot + POINT_WIDTH * along - 0.004 * out,
                 foot - 0.026 * out, tip]
        faces = [(0, 1, 3), (1, 2, 3), (2, 0, 3)]
        part(f'point-{k}', verts, faces, M['gold'], inside=foot - 0.012 * out + V(0, 0, 0.02))
        cone(f'star-{k}', tip - V(0, 0, 0.006), tip + V(0, 0, 0.032), STAR_GEM, M['gem'], n=4,
             phase=45 + degrees, back=tip - V(0, 0, 0.024))


def beard():
    half = [
        [(-0.146, -0.072, 0.935), (-0.142, -0.118, 0.882), (-0.076, -0.158, 0.853), (0.0, -0.172, 0.845)],
        [(-0.182, -0.085, 0.80), (-0.174, -0.218, 0.772), (-0.082, -0.248, 0.766), (0.0, -0.278, 0.760)],
        [(-0.168, -0.175, 0.655), (-0.162, -0.298, 0.645), (-0.076, -0.316, 0.64), (0.0, -0.342, 0.635)],
        [(-0.138, -0.205, 0.52), (-0.132, -0.312, 0.51), (-0.064, -0.326, 0.505), (0.0, -0.35, 0.50)],
        [(-0.108, -0.19, 0.40), (-0.104, -0.296, 0.39), (-0.05, -0.30, 0.385), (0.0, -0.318, 0.38)],
        [(-0.07, -0.212, 0.27), (-0.066, -0.288, 0.168), (-0.032, -0.292, 0.205), (0.0, -0.3, 0.29)],
    ]
    rings = []
    for level in half:
        right = [V(*p) for p in level]
        left = [V(-p.x, p.y, p.z) for p in reversed(right[:-1])]
        rings.append(right + left)
    verts, faces, _ = loft(rings, closed=False)
    part('beard', verts, faces, M['beard'], inside=lambda c: V(0, -0.05, c.z))

    for s in (-1, 1):
        root = [V(s * 0.01, -0.178, 0.878), V(s * 0.01, -0.212, 0.86), V(s * 0.01, -0.176, 0.846)]
        mid = [V(s * 0.07, -0.2, 0.856), V(s * 0.07, -0.242, 0.834), V(s * 0.07, -0.2, 0.818)]
        tip = V(s * 0.125, -0.282, 0.71)
        verts, faces, _ = loft([root, mid])
        verts.append(tip)
        faces += [(3, 4, 6), (4, 5, 6), (5, 3, 6)]
        part(f'moustache-{s}', verts, faces, M['beard'], inside=V(s * 0.06, -0.17, 0.84))


def arm(side, shoulder, elbow, wrist, fist, fist_up, thumb=False):
    """A sleeve of the mithril coat, its darker cuff at the elbow, a leather bracer and a big fist
    closed round a grip running along `fist_up`."""
    tube(f'sleeve-{side}', shoulder, elbow, [(0, 0.104), (1.12, 0.084)], M['mithril'])
    forearm = [(-0.2, 0.074), (0.3, 0.09), (1.0, 0.082)]
    tube(f'forearm-{side}', elbow, wrist, forearm, [M['mail'], M['leather']], [0, 1])
    ahead = (wrist - elbow).normalized()
    up = (Vector(fist_up) - Vector(fist_up).dot(ahead) * ahead).normalized()
    across = ahead.cross(up)
    box(f'fist-{side}', fist, [ahead, up, across], (0.056, 0.06, 0.062), M['skin'], 0.88)
    if thumb:
        centre = fist + 0.012 * ahead + 0.03 * up - 0.06 * across
        box(f'thumb-{side}', centre, [ahead, up, across], (0.047, 0.024, 0.02), M['skin'], 0.7)


R_SHOULDER, R_ELBOW = V(-0.30, 0.02, 0.64), V(-0.385, 0.0, 0.47)
R_WRIST, R_FIST = V(-0.392, -0.11, 0.497), V(-0.392, -0.162, 0.505)
HAFT = V(-0.05, -0.1, 1.0).normalized()
BLADE_OUT = V(-math.cos(math.radians(15)), -math.sin(math.radians(15)), 0)
BUTT_AT, EYE_AT, TOP_AT = -0.488, 0.56, 0.66
BLADE_SCALE = 0.72

AXE_BLADE = [
    ((0.035, 0.05), 0.02),
    ((0.14, 0.06), 0.013),
    ((0.235, 0.085), 0.0),
    ((0.255, -0.02), 0.0),
    ((0.225, -0.175), 0.0),
    ((0.14, -0.085), 0.013),
    ((0.035, -0.05), 0.02),
]


def axe():
    grip, along = R_FIST, HAFT
    out = (BLADE_OUT - BLADE_OUT.dot(along) * along).normalized()
    across = out.cross(along)

    tube('haft', grip + BUTT_AT * along, grip + TOP_AT * along, [(0, 0.024), (1, 0.022)], M['wood'])
    end = grip + BUTT_AT * along
    tube('shoe', end - 0.005 * along, end + 0.06 * along, [(0, 0.028), (1, 0.03)], M['trim'], n=4, phase=45)
    top = grip + TOP_AT * along
    cone('spike', top - 0.01 * along, top + 0.07 * along, 0.03, M['trim'], n=4, phase=45)

    eye = grip + EYE_AT * along
    collar = [(0, 0.026), (0.5, 0.036), (1, 0.026)]
    tube('collar', eye - 0.11 * along, eye - 0.06 * along, collar, M['trim'])
    rings = segment(eye - 0.06 * along, eye + 0.07 * along, [(0, 0.036), (1, 0.033)], 6, 30)
    verts, faces, _ = loft(rings)
    part('socket', verts, faces, M['steel'], inside=eye)

    def at(u, v, w):
        return eye + BLADE_SCALE * (u * out + v * along) + w * across

    verts, index = [], []
    for (u, v), t in AXE_BLADE:
        if t == 0:
            index.append((len(verts), len(verts)))
            verts.append(at(u, v, 0))
        else:
            index.append((len(verts), len(verts) + 1))
            verts += [at(u, v, t), at(u, v, -t)]
    sides = []
    for side in (0, 1):
        p = [i[side] for i in index]
        sides.append([(p[0], p[1], p[5], p[6]), (p[1], p[2], p[3]), (p[1], p[3], p[5]), (p[5], p[3], p[4])])
    walls = [(index[0][0], index[1][0], index[1][1], index[0][1]), (index[1][0], index[2][0], index[1][1]),
             (index[5][0], index[6][0], index[6][1], index[5][1]), (index[4][0], index[5][0], index[5][1])]
    faces = wind(verts, sides[0], outward=across) + wind(verts, sides[1], outward=-across)
    faces += wind(verts, walls, inside=eye + 0.09 * out)
    part('blade', verts, faces, M['steel'])

    arm('right', R_SHOULDER, R_ELBOW, R_WRIST, R_FIST, along, thumb=True)


L_SHOULDER = V(0.30, 0.02, 0.64)
POLE = V(0.41, -0.115, 0.0)
L_ELBOW, L_FIST = V(0.405, 0.035, 0.49), V(POLE.x, POLE.y, 0.645)
POLE_TOP = 1.56
BAR = 1.47
FLAG_U = [0.012, 0.1, 0.19, 0.27]
FLAG_ROWS = [BAR, 1.25, 1.03]
FLAG_TAIL = 0.36
FLAG_CURL = 0.035
DEVICE_AT = (0.125, 1.25)

DEVICE = [
    (-0.3, 0.0), (0.3, 0.0), (0.12, 0.17), (-0.12, 0.17), (0.15, 0.38), (-0.15, 0.38),
    (0.34, 0.44), (0.34, 0.6), (-0.3, 0.6), (-0.52, 0.56),
    (-0.25, 0.68), (0.25, 0.68), (0.25, 0.78), (0.1, 0.8), (-0.1, 0.8), (-0.25, 0.78),
    (0.28, 0.98), (0.0, 0.98), (-0.28, 0.98),
]
DEVICE_FACES = [
    (0, 1, 2, 3), (3, 2, 4, 5), (5, 4, 6, 7, 8, 9),
    (10, 11, 12, 13, 14, 15), (12, 16, 13), (13, 17, 14), (14, 18, 15),
]


def standard():
    tube('pole', POLE, POLE + V(0, 0, POLE_TOP), [(0, 0.021), (1, 0.018)], M['wood'])
    top = POLE + V(0, 0, POLE_TOP)
    ring = segment(top, top + V(0, 0, 1), [(0, 0.034)], 4, 0)[0]
    verts = ring + [top + V(0, 0, 0.11), top - V(0, 0, 0.03)]
    faces = [(i, (i + 1) % 4, 4) for i in range(4)] + [(i, (i + 1) % 4, 5) for i in range(4)]
    part('finial', verts, faces, M['trim'], inside=top + V(0, 0, 0.02))
    bar_end = POLE + V(FLAG_TAIL + 0.012, 0.0, BAR + 0.012)
    tube('bar', POLE + V(0, 0, BAR + 0.012), bar_end, [(0, 0.015), (1, 0.013)], M['wood'], n=4, phase=45)

    def at(u, z, curl=0.0):
        return V(POLE.x + u, POLE.y + curl, z)

    grid = [[at(u, z) for u in FLAG_U] for z in FLAG_ROWS]
    verts, faces, _ = loft(grid, closed=False)
    top_tail, low_tail = len(verts), len(verts) + 1
    verts += [at(FLAG_TAIL, FLAG_ROWS[0], FLAG_CURL), at(FLAG_TAIL, FLAG_ROWS[2], FLAG_CURL)]
    n = len(FLAG_U)
    faces += [(n - 1, top_tail, 2 * n - 1), (2 * n - 1, low_tail, 3 * n - 1)]
    part('banner', verts, faces, M['team'], outward=V(0, -1, 0))

    cu, cz = DEVICE_AT
    for name, lift, normal in (('device-front', -0.004, V(0, -1, 0)), ('device-back', 0.004, V(0, 1, 0))):
        verts = [at(cu - 0.2 * u, cz - 0.15 + 0.3 * v, lift) for u, v in DEVICE]
        part(name, verts, DEVICE_FACES, M['silver'], outward=normal)

    shoulder = leaned(L_SHOULDER)
    wrist = L_FIST + (L_ELBOW - L_FIST).normalized() * 0.045
    arm('left', shoulder, L_ELBOW, wrist, L_FIST, V(0, 0, 1))


def main():
    reset()
    make_materials()
    legs()
    lower = set(bpy.context.scene.objects)
    coat()
    girdle()
    head()
    rings = skull()
    mantle()
    crown(rings)
    beard()
    axe()
    lean([o for o in bpy.context.scene.objects if o not in lower], PIVOT, LEAN)
    standard()
    finish('balin-3', budget=BOOK_BUDGET)


main()
