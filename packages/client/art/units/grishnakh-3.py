"""Grishnákh, the Orc: a Burglar of Mordor, in the Faceted style (docs/viewer-spec.md section 4).

His 3★ model, the book moment (docs/viewer-spec.md section 4, "Star levels"): the same crouching orc
as grishnakh.py, lanky, pale and bald, on the night under the eaves of Fangorn when he steals Merry
and Pippin out of the Uruk-hai's camp, one under each long arm, hoping to find on them the Ring they
do not have (The Two Towers, III 3, "The Uruk-hai").

- He is as at 1★: drawn out narrow and tall, his grey-white skin bare to the waist under his harness
  of two crossed leather straps, his bald head long and narrow with the old scar across his scalp,
  his crooked snarl over yellowed teeth, his smaller pointed ears, his long thin arms in iron
  bracers, and the short ragged cape over his shoulders and hump, open in front.
- His blades are back in his belt to free his arms: the long knife and the curved dagger in dark
  sheaths crossed over his seat, their hilts up on either side of the small of his back.
- The captives, bound hand and foot in their grey-green cloaks of Lórien, are crushed to his sides
  face down, their heads behind him and their legs forward, where his hands clutch their bound
  ankles. So the camera behind him, as the near side is seen, finds their curls, Merry's chestnut
  and Pippin's straw, and the camera in front their big bare feet, with their heads beyond his
  sides. They are smaller than the hobbits' own models but keep a hobbit's big curly head and big
  feet, and nothing on them is the team colour.

The team colour is his cape, as at 1★. Fittings use `trim`: the guards and pommels of the blades in
his belt, the belt buckle, the studs on his belt, the rings where his straps cross, and two rivets on
each bracer, which show from in front.

    blender --background --factory-startup --python-exit-code 1 --python grishnakh-3.py [-- <out.glb>]

Coordinates are Blender's: z up, the model faces -Y, so his right hand is at -X.
"""

import math
import os
import sys

import bpy
from mathutils import Matrix, Vector, geometry

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from kit import (
    BOOK_BUDGET,
    BOOTS,
    CLOTH,
    EYES,
    LEATHER,
    V,
    bent_tube,
    box,
    cone,
    ellipse,
    finish,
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
)

SKIN = 0xB0AC9C
IRON = 0x3A3A36
BONE = 0xC9BC94
STRAPS = 0x5A4630
SCAR = 0x7A6460
CLOAK = 0x87927F
HOBBIT = 0xE2AF8A
CHESTNUT = 0x8A522E
STRAW = 0xD4B776
ROPE = 0xB3A685

M = {}


def make_materials():
    M.update(
        team=team_material(),
        skin=material('skin', SKIN, roughness=0.85),
        straps=material('straps', STRAPS, roughness=0.85),
        scar=material('scar', SCAR, roughness=0.8),
        leather=material('leather', LEATHER, roughness=0.85),
        boots=material('boots', BOOTS, roughness=0.9),
        cloth=material('cloth', CLOTH, roughness=0.9),
        iron=material('iron', IRON, roughness=0.6, metallic=0.1),
        trim=trim_material(),
        bone=material('bone', BONE, roughness=0.7),
        eyes=material('eyes', EYES, roughness=0.6),
        cloak=material('cloak', CLOAK, roughness=0.9),
        hobbit=material('hobbit', HOBBIT, roughness=0.85),
        chestnut=material('chestnut', CHESTNUT, roughness=0.9),
        straw=material('straw', STRAW, roughness=0.9),
        rope=material('rope', ROPE, roughness=0.95),
    )


def new_objects(before):
    return [o for o in bpy.context.scene.objects if o not in before]


PIVOT = V(0, 0.03, 0.42)
LEAN = 17
MID = V(0, 0.04, 0.56)
CURL = 26
CURL_SPAN = 0.22
TWIST = 10
TWIST_FROM, TWIST_SPAN = 0.45, 0.3


def hunched(p):
    """Where a point of the upright body is once he crouches and turns."""
    p = Vector(p)
    t = min(max((p.z - MID.z) / CURL_SPAN, 0.0), 1.0)
    twist = TWIST * min(max((p.z - TWIST_FROM) / TWIST_SPAN, 0.0), 1.0)
    if t > 0:
        p = MID + Matrix.Rotation(math.radians(CURL * t), 3, 'X') @ (p - MID)
    p = PIVOT + Matrix.Rotation(math.radians(LEAN), 3, 'X') @ (p - PIVOT)
    return PIVOT + Matrix.Rotation(math.radians(twist), 3, 'Z') @ (p - PIVOT)


def hunch(objects):
    for obj in objects:
        for v in obj.data.vertices:
            v.co = hunched(v.co)


LANKY_X, LANKY_Z, LANKY_FROM = 0.78, 1.25, 0.12


def lanky(p):
    p = Vector(p)
    return V(LANKY_X * p.x, p.y, p.z if p.z < LANKY_FROM else LANKY_FROM + LANKY_Z * (p.z - LANKY_FROM))


def stretch(objects):
    for obj in objects:
        for v in obj.data.vertices:
            v.co = lanky(v.co)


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


R_HIP, R_KNEE, R_ANKLE, R_YAW = V(-0.11, 0.07, 0.42), V(-0.29, -0.03, 0.25), V(-0.25, 0.13, 0.1), -28
L_HIP, L_KNEE, L_ANKLE, L_YAW = V(0.11, 0.0, 0.42), V(0.29, -0.17, 0.26), V(0.24, -0.08, 0.1), 22

BOOT_RINGS = [
    (0.0, [(0.095, -0.02), (0.08, 0.09), (0.062, -0.18)]),
    (0.065, [(0.095, -0.01), (0.082, 0.085), (0.054, -0.135)]),
    (0.16, [(0.08, 0.0), (0.072, 0.075), (0.06, -0.055)]),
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
        top, bottom = hip + 0.1 * (hip - knee), ankle + 0.3 * (ankle - knee)
        bent_tube(f'leg-{side}', [top, knee, bottom], [0.1, 0.074, 0.056], [M['cloth'], M['skin']], [0, 1])
        boot(f'boot-{side}', ankle, yaw)
        forward = knee - (hip + ankle) / 2
        forward = V(forward.x, forward.y - 0.08, 0).normalized()
        base = segment(knee, knee + forward, [(0, 0.066)], 4, 45)[0]
        verts = base + [knee + 0.095 * forward + V(0, 0, 0.01)]
        part(f'knee-{side}', verts, [(i, (i + 1) % 4, 4) for i in range(4)], M['iron'], inside=knee)


TORSO = [
    (0.34, 0.175, 0.14, 0.03),
    (0.42, 0.2, 0.155, 0.03),
    (0.5, 0.21, 0.16, 0.03),
    (0.64, 0.3, 0.2, 0.03),
    (0.77, 0.3, 0.19, 0.05),
    (0.87, 0.15, 0.13, 0.01),
]
TORSO_BANDS = [0, 1, 2, 2, 2]
NECK = V(0, 0.01, 0.87)


def torso():
    rings = [ellipse(0, cy, z, rx, ry, 8, 22.5) for z, rx, ry, cy in TORSO]
    verts, faces, bands = loft(rings)
    face_mats = [TORSO_BANDS[b] for b in bands]
    faces.append(tuple(range(len(verts) - 8, len(verts))))
    face_mats.append(2)
    mats = [M['cloth'], M['leather'], M['skin']]
    part('torso', verts, faces, mats, face_mats, inside=lambda c: V(0, 0.03, min(max(c.z, 0.4), 0.85)))


def on_torso(degrees, z):
    """The point of the upright torso at `degrees` round from +X (90 is the middle of his back) and
    height z, on its octagons, and the way out of it there."""
    for (z0, rx0, ry0, cy0), (z1, rx1, ry1, cy1) in zip(TORSO, TORSO[1:]):
        if z0 <= z <= z1:
            break
    t = (z - z0) / (z1 - z0)
    k = math.floor((degrees - 22.5) / 45)
    s = (degrees - 22.5 - 45 * k) / 45
    corners = []
    for a in (math.radians(22.5 + 45 * k), math.radians(22.5 + 45 * (k + 1))):
        low = V(rx0 * math.cos(a), cy0 + ry0 * math.sin(a), z0)
        high = V(rx1 * math.cos(a), cy1 + ry1 * math.sin(a), z1)
        corners.append((low, high))
    (a_low, a_high), (b_low, b_high) = corners
    p = a_low.lerp(a_high, t).lerp(b_low.lerp(b_high, t), s)
    out = (b_low - a_low).cross(a_high - a_low).normalized()
    if out.dot(p - V(0, 0.03, z)) < 0:
        out = -out
    return p, out


def stud(name, degrees, z, size=0.017):
    """A stud of trim, a low four-sided point, on the upright torso."""
    at, out = on_torso(degrees, z)
    cone(name, at - 0.004 * out, at + 1.3 * size * out, size, M['trim'], n=4, phase=45, back=None)


def fittings():
    """The belt buckle in front, studs on the back of his belt, and the rings where his straps cross,
    in front and behind."""
    at, out = on_torso(270, 0.46)
    box('buckle', at + 0.006 * out, [out, V(1, 0, 0), V(0, 0, 1)], (0.01, 0.045, 0.036), M['trim'], 0.7)
    for degrees in (45, 90, 135):
        stud(f'belt-stud-{degrees}', degrees, 0.46)
    for degrees in (90, 270):
        at, out = on_torso(degrees, HARNESS_Z)
        box(f'harness-ring-{degrees}', at + 0.016 * out, [out, V(1, 0, 0), V(0, 0, 1)], (0.008, 0.03, 0.03),
            M['trim'], 0.7)


HARNESS_Z, HARNESS_TILT, HARNESS_WIDTH = 0.67, 0.155, 0.055


def harness():
    """Two leather straps crossed over his bare chest and back, each from one shoulder, under his
    cape, down to the other hip: tilted rings round his upright body."""
    for name, sign in (('left', 1), ('right', -1)):
        verts = []
        for k in range(8):
            degrees = 22.5 + 45 * k
            z = HARNESS_Z + sign * HARNESS_TILT * math.cos(math.radians(degrees))
            at, out = on_torso(degrees, z)
            at = at + 0.008 * V(out.x, out.y, 0).normalized()
            verts += [at + V(0, 0, HARNESS_WIDTH / 2), at - V(0, 0, HARNESS_WIDTH / 2)]
        faces = [(2 * k, 2 * k + 1, 2 * ((k + 1) % 8) + 1, 2 * ((k + 1) % 8)) for k in range(8)]
        part(f'strap-{name}', verts, faces, M['straps'], inside=lambda c: V(0, 0.03, c.z))


CAPE = [
    (0.36, 0.265, -78, 258, 0.72, 0.66),
    (0.35, 0.255, -70, 250, 0.785, 0.76),
    (0.3, 0.225, -60, 240, 0.835, 0.885),
    (0.17, 0.16, -45, 225, 0.88, 0.95),
]
CAPE_POINTS = 8
CAPE_RAGS = [0.06, 0.1, 0.13, 0.16, 0.13, 0.1, 0.06]


def cape():
    rings = []
    for rx, ry, first, last, front_z, back_z in CAPE:
        ring = []
        for k in range(CAPE_POINTS):
            a = math.radians(first + (last - first) * k / (CAPE_POINTS - 1))
            behind = (1 + math.sin(a)) / 2
            ring.append(V(rx * math.cos(a), 0.035 + ry * math.sin(a), front_z + behind * (back_z - front_z)))
        rings.append(ring)
    verts, faces, _ = loft(rings, closed=False)
    for i, drop in enumerate(CAPE_RAGS):
        mid = (verts[i] + verts[i + 1]) / 2
        out = V(mid.x, mid.y - 0.035, 0).normalized()
        verts.append(mid + 0.012 * out - V(0, 0, drop))
        faces.append((i, i + 1, len(verts) - 1))
    part('cape', verts, faces, M['team'], inside=lambda c: V(0, 0.035, min(c.z, 0.8) - 0.12))


HEAD_SCALE = 1.1
HEAD_LONG = (0.86, 1.12)
HEAD_TILT = 5
HEAD = lanky(hunched(NECK)) + V(0, -0.12, -0.03)

SKULL = [
    (0.0, (0.115, -0.04), (0.07, 0.05), 0.065, (0.092, -0.19), -0.235),
    (0.075, (0.15, -0.01), (0.105, 0.09), 0.115, (0.12, -0.165), -0.205),
    (0.165, (0.152, 0.005), (0.11, 0.105), 0.135, (0.124, -0.115), -0.15),
    (0.245, (0.12, 0.015), (0.092, 0.105), 0.13, (0.088, -0.08), -0.105),
]
CROWN = (0, 0.03, 0.3)


def h(x, y, z):
    """A point of the head, from HEAD in the head's own (unscaled) measure."""
    return HEAD + HEAD_SCALE * V(HEAD_LONG[0] * x, y, HEAD_LONG[1] * z)


def head():
    rings = []
    for z, side, corner, back, front_corner, front in SKULL:
        ring = [side, corner, (0, back), (-corner[0], corner[1]), (-side[0], side[1]),
                (-front_corner[0], front_corner[1]), (0, front), front_corner]
        rings.append([h(x, y, z) for x, y in ring])
    verts, faces, _ = loft(rings)
    apex = len(verts)
    verts.append(h(*CROWN))
    last = 3 * 8
    faces += [(last + i, last + (i + 1) % 8, apex) for i in range(8)]
    faces.append(tuple(range(8)))
    part('skull', verts, faces, M['skin'], inside=h(0, -0.03, 0.14))

    tris = [(verts[f[0]], verts[f[k]], verts[f[k + 1]]) for f in faces for k in range(1, len(f) - 1)]
    centre = h(0, -0.01, 0.15)
    points = []
    for d in ((0.3, -0.8, 0.75), (0.6, -0.4, 0.9), (0.95, 0.05, 0.75), (0.8, 0.55, 0.4)):
        d = V(*d).normalized()
        hits = [geometry.intersect_ray_tri(a, b, c, d, centre, True) for a, b, c in tris]
        hit = min((p for p in hits if p is not None), key=lambda p: (p - centre).length)
        points.append((hit + 0.005 * d, d))
    verts = []
    for i, (p, out) in enumerate(points):
        ahead = points[min(i + 1, len(points) - 1)][0] - points[max(i - 1, 0)][0]
        across = ahead.cross(out).normalized() * (0.007 if i in (0, len(points) - 1) else 0.016)
        verts += [p + across, p - across]
    part('scar', verts, [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(len(points) - 1)], M['scar'],
         inside=centre)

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

    for s in (-1, 1):
        corners = [on(face, x, z, 0.006) for x, z in ((s * 0.03, 0.127), (s * 0.1, 0.152), (s * 0.07, 0.116))]
        part(f'eye-{s}', corners, [(0, 1, 2)], M['eyes'], outward=V(0, -1, 0))

    sections = [
        [h(-0.12, -0.05, 0.205), h(-0.12, -0.125, 0.185), h(-0.12, -0.07, 0.16)],
        [h(0, -0.13, 0.2), h(0, -0.2, 0.168), h(0, -0.155, 0.142)],
        [h(0.12, -0.05, 0.205), h(0.12, -0.125, 0.185), h(0.12, -0.07, 0.16)],
    ]
    verts, faces, _ = loft(sections)
    faces += [(0, 1, 2), (6, 7, 8)]
    part('brow', verts, faces, M['skin'], inside=h(0, -0.09, 0.17))

    top, hump, tip = h(0, -0.15, 0.165), h(0, -0.22, 0.13), h(0, -0.25, 0.075)
    left, right, under = h(0.055, -0.165, 0.08), h(-0.055, -0.165, 0.08), h(0, -0.2, 0.055)
    verts = [top, hump, tip, left, right, under]
    faces = [(0, 3, 1), (0, 1, 4), (1, 3, 2), (1, 2, 4), (3, 5, 2), (5, 4, 2)]
    part('nose', verts, faces, M['skin'], inside=h(0, -0.14, 0.1))

    outline = [(0.11, 0.07), (0.045, 0.07), (-0.04, 0.056), (-0.105, 0.036), (-0.04, 0.03), (0.05, 0.022)]
    verts = [on(jaw, x, z, 0.005) for x, z in outline]
    part('mouth', verts, [(0, 1, 5), (1, 2, 4, 5), (2, 3, 4)], M['eyes'], outward=V(0, -1, 0))
    teeth = [
        [(0.09, 0.068), (0.068, 0.07), (0.082, 0.038)],
        [(0.06, 0.07), (0.034, 0.068), (0.05, 0.048)],
        [(0.026, 0.067), (-0.002, 0.064), (0.014, 0.036)],
        [(0.075, 0.026), (0.05, 0.024), (0.066, 0.05)],
        [(0.03, 0.026), (0.006, 0.028), (0.02, 0.046)],
    ]
    verts = [on(jaw, x, z, 0.009) for tooth in teeth for x, z in tooth]
    part('teeth', verts, [(3 * k, 3 * k + 1, 3 * k + 2) for k in range(len(teeth))], M['bone'],
         outward=V(0, -1, 0))

    for s in (-1, 1):
        verts = [h(s * 0.128, -0.035, 0.12), h(s * 0.122, 0.07, 0.14), h(s * 0.115, 0.02, 0.215),
                 h(s * 0.29, 0.13, 0.22)]
        part(f'ear-{s}', verts, [(0, 2, 3), (2, 1, 3), (1, 0, 3)], M['skin'], inside=h(s * 0.1, 0.02, 0.15))


BELT_KNIVES = [('knife', 118, V(-0.75, 0.0, 1.0), 0.3), ('dagger', 62, V(0.75, 0.0, 1.0), 0.22)]


def drawn_out(p):
    """Where a point of the upright body is once he is hunched and drawn out."""
    return lanky(hunched(p))


def belt_knives():
    for name, degrees, hilt, length in BELT_KNIVES:
        at, out = on_torso(degrees, 0.49)
        up = (hilt - hilt.dot(out) * out).normalized()
        mouth = at + 0.03 * out
        low = mouth - length * up + 0.03 * out
        side = (drawn_out(at + 0.1 * out) - drawn_out(at)).normalized()
        mouth, low = drawn_out(mouth), drawn_out(low)
        low = mouth + length * (low - mouth).normalized()
        sheathed(name, mouth, low, side)


def sheathed(name, mouth, low, out):
    """A blade in a dark sheath from its tip at `low` to its mouth, the hilt beyond, its flat towards
    `out`: a guard and pommel of trim and a leather grip, as on the drawn blades of the 1★."""
    along = (mouth - low).normalized()
    side = along.cross(out).normalized()
    bent_tube(f'{name}-sheath', [mouth, low], [(0.034, 0.015), (0.022, 0.011)], M['boots'], n=4, phase=45,
              side=side, start='cap', end=low - 0.04 * along)
    guard = mouth + 0.012 * along
    box(f'{name}-guard', guard, [along, side, out], (0.012, 0.05, 0.024), M['trim'])
    top = guard + 0.012 * along + 0.13 * along
    tube(f'{name}-grip', guard, top, [(0, 0.022), (1, 0.022)], M['leather'], n=5)
    cone(f'{name}-pommel', top - 0.01 * along, top + 0.04 * along, 0.03, M['trim'], n=5, back=top - 0.03 * along)


BUNDLE = [
    (-0.13, 0.072, 0.058, 0.0),
    (-0.05, 0.088, 0.071, 0.004),
    (0.06, 0.085, 0.069, 0.008),
    (0.17, 0.061, 0.05, 0.0),
    (0.26, 0.042, 0.036, -0.006),
]
HEAD_AT, HEAD_RADII = V(0, -0.232, 0.05), (0.104, 0.1, 0.098)
CURLS_AT, CURLS_RADII = V(0, -0.218, 0.088), (0.116, 0.102, 0.086)
HOOD_AT, HOOD_RADII = V(0, -0.15, 0.062), (0.09, 0.062, 0.05)
ROPES = [(-0.035, 0.012), (0.225, 0.008)]
FOOT_AT = V(0.036, 0.29, -0.05)
FOOT_HALF = (0.074, 0.034, 0.02)
CAPTIVE_SCALE = 1.2

CAPTIVES = [
    ('merry', 'chestnut', V(-0.31, 0.0, 0.5), 190, 18, -24),
    ('pippin', 'straw', V(0.33, 0.06, 0.5), 190, -18, -24),
]


def captive_frame(centre, yaw, roll, pitch):
    return (Matrix.Translation(centre) @ Matrix.Rotation(math.radians(yaw), 4, 'Z')
            @ Matrix.Rotation(math.radians(roll), 4, 'Y') @ Matrix.Rotation(math.radians(pitch), 4, 'X')
            @ Matrix.Scale(CAPTIVE_SCALE, 4))


def captive(name, hair, frame, seed):
    before = set(bpy.context.scene.objects)
    rings = [[V(a * math.cos(t), y, cz + b * math.sin(t)) for t in (math.tau * i / 6 for i in range(6))]
             for y, a, b, cz in BUNDLE]
    verts, faces, _ = loft(rings)
    faces += [tuple(range(6)), tuple(range(len(verts) - 6, len(verts)))]
    part(f'{name}-cloak', verts, faces, M['cloak'], inside=lambda c: V(0, min(max(c.y, -0.1), 0.23), 0))
    for k, (y, lift) in enumerate(ROPES):
        _, a, b, cz = min(BUNDLE, key=lambda r: abs(r[0] - y))
        a, b = a + lift, b + lift
        band = [[V(a * math.cos(t), y + dy, cz + b * math.sin(t)) for t in (math.tau * i / 6 for i in range(6))]
                for dy in (-0.012, 0.012)]
        verts, faces, _ = loft(band)
        part(f'{name}-rope-{k}', verts, faces, M['rope'], inside=lambda c, y=y: V(0, y, 0))
    lump(f'{name}-hood', HOOD_AT, HOOD_RADII, M['cloak'], seed + 2, rough=0.12)
    lump(f'{name}-head', HEAD_AT, HEAD_RADII, M['hobbit'], seed, rough=0.05)
    lump(f'{name}-curls', CURLS_AT, CURLS_RADII, M[hair], seed + 1, rough=0.22)
    for s in (-1, 1):
        at = V(s * FOOT_AT.x, FOOT_AT.y, FOOT_AT.z)
        box(f'{name}-foot-{s}', at, [V(0, 0.25, -1), V(1, 0, 0), V(0, 1, 0.25)], FOOT_HALF, M['hobbit'], 1.3)
    for obj in new_objects(before):
        obj.data.transform(frame)


UPPER_ARM, FOREARM = 0.35, 0.35

HAND_AT, HAND_HALF = V(0.0, 0.215, 0.02), (0.056, 0.045, 0.027)
POLE = V(0.15, 0.35, -0.1)


def arm(side, shoulder, hand, fingers, up, pole):
    """An arm from the shoulder to a hand at `hand`, its fingers along `fingers`, its back towards
    `up`, the elbow bent towards `pole`."""
    wrist = hand - HAND_HALF[0] * fingers
    elbow = bend(shoulder, wrist, UPPER_ARM, FOREARM, pole)
    ahead = (wrist - elbow).normalized()
    cuff = elbow.lerp(wrist, 0.45)
    points = [shoulder, elbow, cuff, cuff + 0.012 * ahead, wrist + 0.02 * fingers]
    bent_tube(f'arm-{side}', points, [0.064, 0.05, 0.046, 0.06, 0.05], [M['skin'], M['iron']], [0, 0, 1, 1])
    out = V(math.copysign(1, shoulder.x), 0, 0.5)
    out = (out - out.dot(ahead) * ahead).normalized()
    for k, t in enumerate((0.3, 0.75)):
        at = (cuff + 0.012 * ahead).lerp(wrist, t) + (0.058 - 0.008 * t) * out
        cone(f'rivet-{side}-{k}', at - 0.004 * out, at + 0.02 * out, 0.015, M['trim'], n=4, phase=45, back=None)
    up = (up - up.dot(fingers) * fingers).normalized()
    box(f'hand-{side}', hand, [fingers, up, fingers.cross(up)], HAND_HALF, M['skin'], 0.85)


def arms():
    for (name, hair, centre, yaw, roll, pitch), side, sign, seed in zip(CAPTIVES, ('right', 'left'), (-1, 1), (7, 11)):
        frame = captive_frame(centre, yaw, roll, pitch)
        captive(name, hair, frame, seed)
        hand = frame @ HAND_AT
        fingers = V(-sign, 0, 0)
        up = frame.to_3x3().normalized() @ V(0, 0, 1)
        shoulder = drawn_out(V(sign * 0.25, 0.04, 0.72))
        arm(side, shoulder, hand, fingers, up, shoulder + V(sign * POLE.x, POLE.y, POLE.z))


def main():
    reset()
    make_materials()
    legs()
    before = set(bpy.context.scene.objects)
    torso()
    fittings()
    harness()
    cape()
    hunch(new_objects(before))
    stretch(bpy.context.scene.objects)
    belt_knives()
    before = set(bpy.context.scene.objects)
    head()
    pivot = HEAD + V(0, 0.1, 0.05)
    tilt = Matrix.Translation(pivot) @ Matrix.Rotation(math.radians(-HEAD_TILT), 4, 'X') @ Matrix.Translation(-pivot)
    for obj in new_objects(before):
        obj.data.transform(tilt)
    arms()
    finish('grishnakh-3', budget=BOOK_BUDGET)


main()
