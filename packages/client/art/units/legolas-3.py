"""Legolas, the Elf: an Archer of the Fellowship, in the Faceted style (docs/viewer-spec.md section 4).

Tall and slim beside the Dwarf: 1.48 to the crown, shoulders about 0.42 across, long legs and a narrow
waist, and a smooth, beardless face with pointed ears. Dressed as the films' costume design has him
with the Fellowship: long platinum-blond hair, with a thin plait from each temple back over the ear and
a lock falling in front of each shoulder; a green tunic under a leather jerkin, with leather bracers
on both forearms; and twin long knives with white handles sheathed on his back either side of the
quiver. The team colour is his tunic, its sleeves and its skirt below the jerkin, and the baldric
across his chest.

His 3★ model, the book moment (docs/viewer-spec.md section 4, "Star levels"): the same Elf as
legolas.py, with the bow Galadriel gave him, "a bow such as the Galadhrim used, longer and stouter
than the bows of Mirkwood, and strung with a string of elf-hair" (The Fellowship of the Ring, II 8),
at its greatest moment. On the Anduin by night, with Orcs shooting from the eastern shore, he sprang
ashore, strung it and stood peering back over the River, his head dark against the stars; when a
great winged shape came out of the blackness in the South, "the great bow of Lórien sang", and the
shape fell out of the air (II 9). Here he draws it full, to his jaw, aimed up into the sky to his
left, his head tipped back to follow the arrow.

The bow is the read: taller than he is, stouter than his own bow and bent further, in pale wood,
white touched with gold, its grip wrapped in leather between collars of `trim` and its tips capped
with `trim`, and its string of elf-hair nearly white. On his back is the quiver of the Galadhrim that
came with the bow, between his knives, as on his 2★ model (legolas-2.py). His other fittings, the
baldric's buckle, the guards of his knives and the quiver's bands and rim, use `trim`.

    blender --background --factory-startup --python-exit-code 1 --python legolas-3.py [-- <out.glb>]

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
    EYES,
    LEATHER,
    STEEL,
    V,
    bent_tube,
    box,
    cone,
    finish,
    frame,
    lean,
    loft,
    material,
    on_surface,
    part,
    reset,
    segment,
    team_material,
    trim_material,
    tube,
)

HAIR = 0xE6DCB4
BRAID = 0xB9A473
SKIN = 0xE4C1A2
JERKIN = 0x5A4630
LEGGINGS = 0x4E4434
ARROW = 0xB28C5C
FEATHER = 0xDCD6C8
IVORY = 0xD8D4C8
QUIVER = 0x7D8070
GALADHRIM_BOW = 0xE6D7B2
ELF_HAIR = 0xF3F1EB

M = {}


def make_materials():
    M.update(
        team=team_material(),
        skin=material('skin', SKIN, roughness=0.85),
        hair=material('hair', HAIR, roughness=0.75),
        braid=material('braid', BRAID, roughness=0.75),
        tunic=team_material(),
        jerkin=material('jerkin', JERKIN, roughness=0.8),
        leggings=material('leggings', LEGGINGS, roughness=0.9),
        boots=material('boots', BOOTS, roughness=0.9),
        leather=material('leather', LEATHER, roughness=0.85),
        shaft=material('shaft', ARROW, roughness=0.7),
        feather=material('feather', FEATHER, roughness=0.9),
        ivory=material('ivory', IVORY, roughness=0.6),
        quiver=material('quiver', QUIVER, roughness=0.85),
        bow=material('pale-wood', GALADHRIM_BOW, roughness=0.6),
        string=material('elf-hair', ELF_HAIR, roughness=0.5),
        steel=material('steel', STEEL, roughness=0.5, metallic=0.1),
        eyes=material('eyes', EYES, roughness=0.6),
        trim=trim_material(),
    )


TORSO_YAW = -26
HIPS_YAW = -12
HEAD_YAW = 38
AIM_YAW = 56
AIM_UP = 16
HEAD_PITCH = 11
CANT = 6
NECK = V(0, 0.01, 1.15)


def yaw(degrees):
    return Matrix.Rotation(math.radians(degrees), 3, 'Z')


def turned(point, degrees):
    """A point turned about the vertical axis through the origin; positive turns it to his left."""
    return yaw(degrees) @ Vector(point)


def turn(objects, degrees):
    m = yaw(degrees).to_4x4()
    for obj in objects:
        obj.data.transform(m)


def head_point(p):
    """A point of his head, built facing ahead, as it is in the pose: tipped back to look up, then
    turned along the arrow."""
    tip = Matrix.Rotation(math.radians(-HEAD_PITCH), 3, 'X')
    return yaw(HEAD_YAW) @ (NECK + tip @ (Vector(p) - NECK))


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


def nearest_on_path(points):
    """A function giving the point on the polyline through `points` nearest to a point: the inside of
    a bent form such as a bow's stave, to wind its faces."""
    points = [Vector(p) for p in points]

    def nearest(c):
        best = None
        for a, b in zip(points, points[1:]):
            t = max(0.0, min(1.0, (c - a).dot(b - a) / (b - a).length_squared))
            p = a + t * (b - a)
            if best is None or (c - p).length < (c - best).length:
                best = p
        return best

    return nearest


def new_objects(before):
    return [o for o in bpy.context.scene.objects if o not in before]


HIP_Z = 0.73
THIGH, SHIN = 0.335, 0.33
LEGS = {
    'right': (V(-0.075, 0.0, HIP_Z), V(-0.125, 0.11, 0.085), -30),
    'left': (V(0.075, 0.0, HIP_Z), V(0.13, -0.09, 0.085), 12),
}

BOOT_RINGS = [
    (0.0, [(0.056, -0.01), (0.046, 0.072), (0.022, -0.162)]),
    (0.055, [(0.056, 0.0), (0.048, 0.072), (0.02, -0.114)]),
    (0.13, [(0.049, 0.006), (0.044, 0.056), (0.035, -0.038)]),
]


def boot(name, ankle, foot_yaw):
    facing = yaw(foot_yaw)
    at = V(ankle.x, ankle.y, 0)
    outlines = [(z, [side, heel, (-heel[0], heel[1]), (-side[0], side[1]), (-toe[0], toe[1]), toe])
                for z, (side, heel, toe) in BOOT_RINGS]
    rings = [[at + facing @ V(x, y, z) for x, y in ring] for z, ring in outlines]
    verts, faces, _ = loft(rings)
    part(name, verts, faces, M['boots'], inside=at + V(0, 0, 0.07))


def legs():
    for side, (hip, ankle, foot_yaw) in LEGS.items():
        hip = turned(hip, HIPS_YAW)
        ahead = turned(V(0, -1, 0), foot_yaw)
        knee = bend(hip, ankle, THIGH, SHIN, (hip + ankle) / 2 + 0.3 * ahead)
        tube(f'thigh-{side}', hip + V(0, 0, 0.05), knee, [(0, 0.082), (1, 0.062)], M['leggings'])
        shin = [(-0.06, 0.062), (0.4, 0.055), (1.0, 0.046)]
        tube(f'shin-{side}', knee, ankle, shin, [M['leggings'], M['boots']], [0, 1])
        boot(f'boot-{side}', ankle, foot_yaw)


TORSO = [
    (0.555, 0.178, 0.135, 0.012),
    (0.72, 0.14, 0.1, 0.0),
    (0.785, 0.125, 0.09, 0.0),
    (0.835, 0.12, 0.087, 0.0),
    (0.975, 0.162, 0.108, -0.006),
    (1.07, 0.172, 0.097, 0.004),
    (1.135, 0.062, 0.056, 0.008),
]
TORSO_BANDS = [0, 0, 1, 2, 2, 2]


def torso():
    rings = [[V(rx * math.cos(a), cy + ry * math.sin(a), z) for a in OCTAGON] for z, rx, ry, cy in TORSO]
    verts, faces, bands = loft(rings)
    part('torso', verts, faces, [M['tunic'], M['boots'], M['jerkin']], [TORSO_BANDS[b] for b in bands],
         inside=lambda c: V(0, 0, c.z))


OCTAGON = [math.radians(22.5 + 45 * i) for i in range(8)]


def torso_point(degrees, z, out=0.0):
    """The point on the torso's surface at a corner of its octagons (22.5 + 45k degrees from +X) and
    height z, pushed out by `out`."""
    for (z0, rx0, ry0, cy0), (z1, rx1, ry1, cy1) in zip(TORSO, TORSO[1:]):
        if z0 <= z <= z1:
            t = (z - z0) / (z1 - z0)
            rx, ry, cy = rx0 + t * (rx1 - rx0), ry0 + t * (ry1 - ry0), cy0 + t * (cy1 - cy0)
            a = math.radians(degrees)
            normal = V(math.cos(a) / rx, math.sin(a) / ry, 0).normalized()
            return V(rx * math.cos(a), cy + ry * math.sin(a), z) + out * normal
    raise ValueError(f'no torso at {z}')


def baldric():
    path = [(202.5, 1.03), (247.5, 0.985), (292.5, 0.905), (337.5, 0.835), (22.5, 0.79), (67.5, 0.765)]
    rows = [[torso_point(a, z + dz, 0.008) for a, z in path] for dz in (-0.034, 0.034)]
    verts, faces, _ = loft(rows, closed=False)
    part('baldric', verts, faces, M['team'], inside=lambda c: V(0, 0, c.z))

    low, high = (rows[0][1] + rows[0][2]) / 2, (rows[1][1] + rows[1][2]) / 2
    along = ((rows[0][2] + rows[1][2]) - (rows[0][1] + rows[1][1])).normalized()
    across = (high - low).normalized()
    out = along.cross(across).normalized()
    centre = (low + high) / 2
    if out.dot(V(centre.x, centre.y, 0)) < 0:
        out = -out
    box('buckle', centre + 0.006 * out, [out, along, across], (0.008, 0.026, 0.042), M['trim'], 0.75)


OWN_FOOT, OWN_TOP = V(0.075, 0.232, 0.79), V(-0.115, 0.2, 1.19)
ALONG = (OWN_TOP - OWN_FOOT).normalized()
QUIVER_FOOT, QUIVER_TOP = OWN_FOOT - 0.08 * ALONG, OWN_TOP + 0.1 * ALONG
QUIVER_RADII = 0.056, 0.072
QUIVER_BANDS = 0.12, 0.5, 0.86
SHEAF = [(0.04, 0.0, 0.3), (-0.038, 0.02, -0.28), (-0.012, -0.044, -0.06), (0.016, 0.046, 0.1), (0.0, 0.0, 0.0),
         (0.03, -0.03, 0.2), (-0.03, -0.02, -0.18), (-0.02, 0.04, -0.1), (0.028, 0.03, 0.16)]


def quiver():
    foot, top = QUIVER_FOOT, QUIVER_TOP
    low, high = QUIVER_RADII
    along = (top - foot).normalized()
    tube('quiver', foot, top, [(0, low), (1, high)], M['quiver'], n=6)
    for k, t in enumerate(QUIVER_BANDS):
        r = low + (high - low) * t + 0.007
        tube(f'quiver-band-{k}', foot.lerp(top, t - 0.035), foot.lerp(top, t + 0.035), [(0, r), (1, r)], M['trim'], n=6)
    ring = segment(foot, top, [(0, low)], 6)[0]
    verts = ring + [foot - 0.04 * along]
    part('quiver-foot', verts, [(i, (i + 1) % 6, 6) for i in range(6)], M['quiver'], inside=foot)
    rim = segment(top - 0.04 * along, top + 0.01 * along, [(0, high + 0.008), (1, high + 0.008)], 6)
    verts, faces, _ = loft(rim)
    faces.append(tuple(range(6, 12)))
    part('quiver-rim', verts, faces, M['trim'], inside=top - 0.02 * along)
    across, other = frame(along)
    for k, (du, dv, tilt) in enumerate(SHEAF):
        base = top + du * across + dv * other - 0.01 * along
        up = (along + tilt * across + 0.5 * tilt * other).normalized()
        fletching(f'fletching-{k}', base, up, 0.22, 0.03)


def knives():
    foot, top = OWN_FOOT, OWN_TOP
    along = (top - foot).normalized()
    across = along.cross(V(0, 1, 0)).normalized()
    out = across.cross(along).normalized()
    if out.y < 0:
        out = -out
    for k, s in enumerate((-1, 1)):
        splay = (along + s * 0.2 * across).normalized()
        side = s * 0.09 * across + 0.012 * out
        mouth = top + side - 0.06 * along
        tip = mouth - 0.36 * splay
        box(f'sheath-{k}', (mouth + tip) / 2, [-splay, across, out], (0.18, 0.024, 0.013), M['boots'], 0.45)
        cone(f'guard-{k}', mouth + 0.014 * splay, mouth - 0.03 * splay, 0.038, M['trim'], n=4, phase=45,
             squash=0.45)
        box(f'handle-{k}', mouth + 0.09 * splay, [splay, across, out], (0.076, 0.017, 0.014), M['ivory'], 0.75)


def fletching(name, base, up, length, width):
    """Two crossed vanes of feather from `base` along `up`."""
    a, b = frame(up)
    verts, faces = [], []
    for w in (a, b):
        n = len(verts)
        middle = base + 0.35 * length * up
        verts += [base, middle + width * w, base + length * up, middle - width * w]
        faces.append((n, n + 1, n + 2, n + 3))
    part(name, verts, faces, M['feather'])


HAIR_RINGS = [
    [(0.084, 0.022, 1.14), (0.07, 0.084, 1.14), (0.0, 0.108, 1.14), (-0.07, 0.084, 1.14),
     (-0.084, 0.022, 1.14), (-0.062, -0.035, 1.19), (0.0, -0.03, 1.19), (0.062, -0.035, 1.19)],
    [(0.118, 0.0, 1.34), (0.094, 0.09, 1.34), (0.0, 0.124, 1.34), (-0.094, 0.09, 1.34),
     (-0.118, 0.0, 1.34), (-0.096, -0.078, 1.34), (0.0, -0.074, 1.34), (0.096, -0.078, 1.34)],
    [(0.1, 0.006, 1.425), (0.078, 0.078, 1.425), (0.0, 0.104, 1.425), (-0.078, 0.078, 1.425),
     (-0.1, 0.006, 1.425), (-0.08, -0.086, 1.43), (0.0, -0.116, 1.438), (0.08, -0.086, 1.43)],
    [(0.062, 0.008, 1.468), (0.046, 0.05, 1.468), (0.0, 0.066, 1.468), (-0.046, 0.05, 1.468),
     (-0.062, 0.008, 1.468), (-0.046, -0.05, 1.47), (0.0, -0.066, 1.472), (0.046, -0.05, 1.47)],
]
CROWN = V(0, 0.004, 1.482)

BROW, CHEEKBONE = V(-0.09, -0.1, 1.376), V(-0.097, -0.085, 1.285)
JAW, CHEEK = V(-0.074, -0.034, 1.2), V(-0.042, -0.108, 1.222)
FOREHEAD, NOSE_ROOT, MOUTH, CHIN, UNDER_CHIN = (
    V(0, -0.113, 1.432), V(0, -0.132, 1.35), V(0, -0.128, 1.222), V(0, -0.118, 1.168), V(0, -0.055, 1.15))


def mirror(p):
    return V(-p.x, p.y, p.z)


def head():
    verts, faces, _ = loft([[V(*p) for p in ring] for ring in HAIR_RINGS])
    last = len(verts) - 8
    verts.append(CROWN)
    faces += [(last + i, last + (i + 1) % 8, len(verts) - 1) for i in range(8)]
    part('hair', verts, faces, M['hair'], inside=V(0, 0.0, 1.3))

    verts = [FOREHEAD, NOSE_ROOT, MOUTH, CHIN, UNDER_CHIN]
    faces = []
    for s in (BROW, CHEEKBONE, JAW, CHEEK), tuple(mirror(p) for p in (BROW, CHEEKBONE, JAW, CHEEK)):
        b, c, j, k = range(len(verts), len(verts) + 4)
        verts += list(s)
        faces += [(0, b, 1), (1, b, c), (1, c, k), (1, k, 2), (c, j, k), (k, j, 3), (k, 3, 2), (j, 4, 3)]
    part('face', verts, faces, M['skin'], inside=V(0, 0.0, 1.3))
    sockets = {s: [(NOSE_ROOT, p(BROW), p(CHEEKBONE))] for s, p in ((-1, lambda q: q), (1, mirror))}

    for s in (-1, 1):
        corners = [(s * 0.022, 1.337), (s * 0.078, 1.35), (s * 0.05, 1.322)]
        verts = [V(x, on_surface(sockets[s], x, z) - 0.006, z) for x, z in corners]
        part(f'eye-{s}', verts, [(0, 1, 2)], M['eyes'], outward=V(0, -1, 0))

    top, tip, under = V(0, -0.135, 1.345), V(0, -0.162, 1.272), V(0, -0.13, 1.262)
    left, right = V(0.022, -0.126, 1.274), V(-0.022, -0.126, 1.274)
    verts = [top, tip, under, left, right]
    faces = [(0, 3, 1), (0, 1, 4), (3, 2, 1), (1, 2, 4)]
    part('nose', verts, faces, M['skin'], inside=V(0, -0.1, 1.3))

    for s in (-1, 1):
        verts = [V(s * 0.018, -0.139, 1.364), V(s * 0.088, -0.112, 1.392), V(s * 0.085, -0.104, 1.38),
                 V(s * 0.02, -0.132, 1.353)]
        part(f'brow-{s}', verts, [(0, 1, 2, 3)], M['braid'], outward=V(0, -1, 0.3))

    for s in (-1, 1):
        base = [V(s * 0.118, -0.03, 1.275), V(s * 0.12, 0.035, 1.3), V(s * 0.12, -0.012, 1.355)]
        tip = V(s * 0.17, 0.056, 1.43)
        verts = base + [tip]
        part(f'ear-{s}', verts, [(0, 1, 3), (1, 2, 3), (2, 0, 3)], M['skin'], inside=V(0, 0.01, 1.32))

    tube('neck', V(0, 0.01, 1.08), V(0, -0.004, 1.24), [(0, 0.05), (1, 0.046)], M['skin'])

    temple_braids()


def temple_braids():
    for s in (-1, 1):
        points = [V(s * 0.1, -0.07, 1.414), V(s * 0.128, -0.022, 1.405), V(s * 0.133, 0.035, 1.37),
                  V(s * 0.124, 0.075, 1.31), V(s * 0.108, 0.098, 1.25)]
        bent_tube(f'braid-{s}', points, [0.012, 0.019, 0.013, 0.019, 0.013], M['braid'], n=3, phase=90 * s,
                  end=V(s * 0.1, 0.104, 1.2))


def hair_tail():
    top = [head_point(V(0.112 * math.cos(math.radians(a)), 0.006 + 0.116 * math.sin(math.radians(a)), 1.3))
           for a in (10, 50, 90, 130, 170)]
    shoulders = [turned(V(x, y, 1.12), TORSO_YAW) for x, y in
                 [(0.112, 0.092), (0.06, 0.124), (0.0, 0.134), (-0.06, 0.124), (-0.112, 0.092)]]
    ends = [turned(V(x, y, 0.93), TORSO_YAW) for x, y in
            [(0.085, 0.12), (0.044, 0.134), (0.0, 0.14), (-0.044, 0.134), (-0.085, 0.12)]]
    verts, faces, _ = loft([top, shoulders, ends], closed=False)
    verts.append(turned(V(0, 0.145, 0.84), TORSO_YAW))
    faces += [(10 + i, 11 + i, 15) for i in range(4)]
    part('hair-tail', verts, faces, M['hair'], inside=lambda c: V(0, 0, c.z))

    for s in (-1, 1):
        points = [head_point(V(s * 0.1, 0.012, 1.3)), turned(V(s * 0.128, -0.03, 1.1), TORSO_YAW),
                  turned(V(s * 0.12, -0.092, 0.97), TORSO_YAW)]
        bent_tube(f'lock-{s}', points, [(0.03, 0.012), (0.032, 0.012), (0.024, 0.01)], M['hair'], n=3,
                  end=turned(V(s * 0.115, -0.11, 0.91), TORSO_YAW))


SHOULDER = V(0.165, 0.0, 1.075)
UPPER_ARM, FOREARM = 0.265, 0.255
ANCHOR = V(-0.02, -0.105, 1.16)
REACH = 0.6

AIM = V(
    math.sin(math.radians(AIM_YAW)) * math.cos(math.radians(AIM_UP)),
    -math.cos(math.radians(AIM_YAW)) * math.cos(math.radians(AIM_UP)),
    math.sin(math.radians(AIM_UP)),
)
LEVEL_UP = (V(0, 0, 1) - AIM.z * AIM).normalized()
RIGHT_OF_AIM = AIM.cross(LEVEL_UP)
BOW_UP = math.cos(math.radians(CANT)) * LEVEL_UP + math.sin(math.radians(CANT)) * RIGHT_OF_AIM
GRIP = ANCHOR + REACH * AIM
REST = 0.045
NOCK = ANCHOR + REST * BOW_UP

STAVE = [
    (-0.78, 0.35, 0.0),
    (-0.7, 0.295, 0.025),
    (-0.55, 0.195, 0.033),
    (-0.36, 0.09, 0.038),
    (-0.12, 0.012, 0.042),
    (0.12, 0.012, 0.042),
    (0.36, 0.09, 0.038),
    (0.55, 0.195, 0.033),
    (0.7, 0.295, 0.025),
    (0.78, 0.35, 0.0),
]
STAVE_BANDS = [0, 0, 0, 0, 1, 0, 0, 0, 0]
GRIP_COLLARS = (-0.165, -0.12), (0.12, 0.165)
WIDTH = 1.1


def bow():
    side = AIM.cross(BOW_UP).normalized()
    centres = [GRIP + u * BOW_UP - w * AIM for u, w, _ in STAVE]

    def ring(c, ahead, t):
        back = side.cross(ahead)
        return [c + t * back, c + WIDTH * t * side, c - t * back, c - WIDTH * t * side]

    rings = []
    for k, (u, w, t) in enumerate(STAVE):
        if t == 0:
            continue
        rings.append(ring(centres[k], (centres[k + 1] - centres[k - 1]).normalized(), t))
    verts, faces, bands = loft(rings)
    face_mats = [STAVE_BANDS[b + 1] for b in bands]
    for tip, ring_start in ((centres[0], 0), (centres[-1], 4 * (len(rings) - 1))):
        verts.append(tip)
        faces += [(ring_start + i, ring_start + (i + 1) % 4, len(verts) - 1) for i in range(4)]
        face_mats += [2] * 4
    part('bow', verts, faces, [M['bow'], M['leather'], M['trim']], face_mats, inside=nearest_on_path(centres))

    def stave_ring(u, grow):
        for (u0, w0, t0), (u1, w1, t1) in zip(STAVE, STAVE[1:]):
            if u0 <= u <= u1:
                k = (u - u0) / (u1 - u0)
                w, t = w0 + k * (w1 - w0), t0 + k * (t1 - t0)
                c = GRIP + u * BOW_UP - w * AIM
                ahead = (BOW_UP - (w1 - w0) / (u1 - u0) * AIM).normalized()
                return ring(c, ahead, grow * t)
        raise ValueError(f'no stave at {u}')

    for k, (u0, u1) in enumerate(GRIP_COLLARS):
        verts, faces, _ = loft([stave_ring(u0, 1.25), stave_ring(u1, 1.25)])
        part(f'grip-collar-{k}', verts, faces, M['trim'], inside=nearest_on_path(centres))

    top, bottom = centres[-1] - 0.03 * BOW_UP, centres[0] + 0.03 * BOW_UP
    for name, a, b in (('string-top', NOCK, top), ('string-bottom', NOCK, bottom)):
        tube(name, a, b, [(0, 0.0075), (1, 0.0075)], M['string'], n=3)

    point = GRIP + REST * BOW_UP + 0.07 * AIM
    tube('arrow', NOCK - 0.015 * AIM, point, [(0, 0.009), (1, 0.009)], M['shaft'], n=3)
    socket = [point + 0.026 * side, point + 0.01 * BOW_UP, point - 0.026 * side, point - 0.01 * BOW_UP]
    tip = point + 0.085 * AIM
    verts = socket + [tip]
    faces = [(i, (i + 1) % 4, 4) for i in range(4)] + [(3, 2, 1, 0)]
    part('arrowhead', verts, faces, M['steel'], inside=point + 0.02 * AIM)


def arms():
    left_shoulder = turned(SHOULDER, TORSO_YAW)
    right_shoulder = turned(V(-SHOULDER.x, SHOULDER.y, SHOULDER.z), TORSO_YAW)

    fist = GRIP
    reach = (fist - left_shoulder).normalized()
    wrist = fist - 0.05 * reach
    elbow = bend(left_shoulder, wrist, UPPER_ARM, FOREARM, (left_shoulder + wrist) / 2 + V(0.1, 0.05, -0.3))
    limb('left', left_shoulder, elbow, wrist, bracer=True)
    up = (BOW_UP - BOW_UP.dot(reach) * reach).normalized()
    box('fist-left', fist, [reach, up, reach.cross(up)], (0.045, 0.052, 0.042), M['skin'], 0.85)

    fist = NOCK - 0.012 * AIM - 0.014 * BOW_UP
    wrist = fist - 0.055 * AIM + V(-0.02, 0.02, -0.01)
    level = V(AIM.x, AIM.y, 0).normalized()
    pole = right_shoulder - 0.3 * level + V(-0.08, 0, 0.1)
    elbow = bend(right_shoulder, wrist, UPPER_ARM, FOREARM, pole)
    limb('right', right_shoulder, elbow, wrist, bracer=True)
    ahead = (fist - wrist).normalized()
    up = (V(0, 0, 1) - ahead.z * ahead).normalized()
    box('fist-right', fist, [ahead, up, ahead.cross(up)], (0.042, 0.045, 0.04), M['skin'], 0.85)


def limb(side, shoulder, elbow, wrist, bracer=False):
    tube(f'upper-arm-{side}', shoulder, elbow, [(-0.12, 0.064), (1.08, 0.052)], M['tunic'])
    stations = [(-0.08, 0.053), (0.38, 0.054), (1.0, 0.046)]
    tube(f'forearm-{side}', elbow, wrist, stations, [M['tunic'], M['leather']], [0, 1] if bracer else [0, 0])


def main():
    reset()
    make_materials()
    legs()
    before = set(bpy.context.scene.objects)
    torso()
    baldric()
    quiver()
    knives()
    turn(new_objects(before), TORSO_YAW)
    before = set(bpy.context.scene.objects)
    head()
    lean(new_objects(before), NECK, -HEAD_PITCH)
    turn(new_objects(before), HEAD_YAW)
    hair_tail()
    arms()
    bow()
    finish('legolas-3', budget=BOOK_BUDGET)


main()
