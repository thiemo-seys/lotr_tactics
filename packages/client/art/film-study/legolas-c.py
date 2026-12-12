"""Legolas, design c of the film-look study (README.md): "Prince of Mirkwood", a 3-star fit.

Built on design a (legolas-a.py), with the same platinum-blond hair, temple plaits and locks, and the
same twin white-handled knives beside the quiver. Changed from it: from the Hobbit films, a long coat
over a silver-grey scale tunic. The coat is the team colour, as the cloak it replaces is: it covers his
shoulders, back and sleeves, is open down the front over the scale, which shows in rows of scales on
his breast, and falls from under his belt to his knees, open at the front so his legs stride through.
His leggings are dark, his bracers and belt leather, and he draws a darker Mirkwood bow, of the
1-star bow's length, its tips curled. As a 3-star fit it takes the book budget (1,000). The rig and
clips are his own, unchanged; the coat's skirt rides his hips, as his tunic's does.

What follows is the 1-star script's own description.

Legolas, the Elf: an Archer of the Fellowship, in the Faceted style (docs/viewer-spec.md section 4).

Tall and slim beside the Dwarf: 1.48 to the crown, shoulders about 0.42 across, long legs and a narrow
waist, long straight dark hair and a smooth, beardless face with pointed ears. Clad in green and brown,
as the books have him, with his bow of Mirkwood held out in his left hand, an arrow nocked and half
drawn, and a quiver on his back. The team colour is his short Lórien cloak and the baldric across his
chest.

He is the Elves' reference rig (../rig.py), which Haldir, Elrond and Galadriel follow: every part is
bound to the bone it moves with, and his clips come from the library (../clips.py), fitted by fit()
to the bow he holds half drawn. The Elves' idle and run are his: a calm stance, breathing slowly, and
a light, upright run with long strides, unlike the Dwarves' heavy one. He is an archer at the draw
(../README.md): the middle of the string and the nocked arrow follow bones of their own, so the
string is kept in his fingers as he stands and runs. His shot draws him fully from the half draw he
stands at before the loose, puts the loosed arrow away in the quiver on his back (the viewer's arrow
flies in its place) and draws a fresh one over his shoulder. His cast (Flurry) is five arrows loosed
as fast as he can nock them. Stunned or winning, he lets the string down and keeps the arrow in his
fingers: dazed, his bow droops; as he wins, he holds it aloft. Falling, he sinks to his knees leaning on
his bow, the arrow on its string. His legs and arms bend at the knee and elbow where their tubes
already met, his tunic at the belt, and his long hair hangs from his head down his back, so the rig
costs no triangles.

His fittings, the leaf clasp at the throat of his cloak, the baldric's buckle, the bands round the
quiver and the collars either side of the bow's grip, use `trim`, which the client colours iron,
silver or gold by star level (docs/viewer-spec.md section 4, "Star levels"). His 2★ model is
legolas-2.py, which imports this script and builds him with the quiver of the Galadhrim in place of
his own (build()), and his 3★ model legolas-3.py.

    blender --background --factory-startup --python-exit-code 1 --python legolas.py [-- <out.glb>]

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
    STEEL,
    V,
    bent_tube,
    bone,
    box,
    cone,
    finish,
    frame,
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
from clips import fit
from rig import Rig, hold, joint

HAIR = 0xE6DCB4
BRAID = 0xB9A473
SKIN = 0xE4C1A2
SCALE = 0x9AA3A8
LEATHER_ = 0x5A4630
LEGGINGS = 0x2F3438
BOW = 0x4A3A2A
SHAFT = 0xB28C5C
FEATHER = 0xDCD6C8
IVORY = 0xD8D4C8

M = {}


def make_materials():
    M.update(
        team=team_material(),
        skin=material('skin', SKIN, roughness=0.85),
        hair=material('hair', HAIR, roughness=0.75),
        braid=material('braid', BRAID, roughness=0.75),
        coat=team_material(),
        scale=material('scale', SCALE, roughness=0.45, metallic=0.1),
        leggings=material('leggings', LEGGINGS, roughness=0.9),
        boots=material('boots', BOOTS, roughness=0.9),
        leather=material('leather', LEATHER_, roughness=0.85),
        wood=material('wood', BOW, roughness=0.7),
        shaft=material('shaft', SHAFT, roughness=0.7),
        feather=material('feather', FEATHER, roughness=0.9),
        ivory=material('ivory', IVORY, roughness=0.6),
        steel=material('steel', STEEL, roughness=0.5, metallic=0.1),
        eyes=material('eyes', EYES, roughness=0.6),
        trim=trim_material(),
    )


TORSO_YAW = -20
HIPS_YAW = -10
HEAD_YAW = 25
AIM_YAW = 50
CANT = 8


def yaw(degrees):
    return Matrix.Rotation(math.radians(degrees), 3, 'Z')


def turned(point, degrees):
    """A point turned about the vertical axis through the origin; positive turns it to his left."""
    return yaw(degrees) @ Vector(point)


def turn(objects, degrees):
    m = yaw(degrees).to_4x4()
    for obj in objects:
        obj.data.transform(m)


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
        s = side[0]
        hip = turned(hip, HIPS_YAW)
        ahead = turned(V(0, -1, 0), foot_yaw)
        knee = bend(hip, ankle, THIGH, SHIN, (hip + ankle) / 2 + 0.3 * ahead)
        with bone(f'thigh_{s}'):
            tube(f'thigh-{side}', hip + V(0, 0, 0.05), knee, [(0, 0.082), (1, 0.062)], M['leggings'])
        shin = [(-0.06, 0.062), (0.4, 0.055), (1.0, 0.046)]
        with bone(f'shin_{s}'):
            tube(f'shin-{side}', knee, ankle, shin, [M['leggings'], M['boots']], [0, 1])
        with bone(f'foot_{s}'):
            boot(f'boot-{side}', ankle, foot_yaw)
        joint(f'hip_{s}', hip)
        joint(f'knee_{s}', knee)
        joint(f'ankle_{s}', ankle)
        joint(f'toe_{s}', V(ankle.x, ankle.y, 0) + yaw(foot_yaw) @ V(0, -0.14, 0.03))


TORSO = [
    (0.555, 0.178, 0.135, 0.012),
    (0.72, 0.14, 0.1, 0.0),
    (0.785, 0.125, 0.09, 0.0),
    (0.835, 0.12, 0.087, 0.0),
    (0.975, 0.162, 0.108, -0.006),
    (1.07, 0.172, 0.097, 0.004),
    (1.135, 0.062, 0.056, 0.008),
]
TORSO_BANDS = [0, 0, 1, 0, 0, 0]
INSIDE_BELT = (0.81, 0.112, 0.08, 0.0)
PELVIS = V(0, 0, 0.71)


FRONT = 5

COAT_SPAN = 298.0, 602.0
COAT_SKIRT = [
    (0.8, 0.8, 0.118, 0.085, 0.0, 0.0),
    (0.7, 0.7, 0.168, 0.128, 0.005, 0.006),
    (0.4, 0.47, 0.24, 0.205, 0.02, 0.022),
]


def torso():
    rings = [[V(rx * math.cos(a), cy + ry * math.sin(a), z) for a in OCTAGON] for z, rx, ry, cy in TORSO]
    with bone('hips'):
        verts, faces, bands = loft(rings[:4])
        part('skirt', verts, faces, [M['scale'], M['leather']], [TORSO_BANDS[b] for b in bands],
             inside=lambda c: V(0, 0, c.z))
        coat_skirt()
    z, rx, ry, cy = INSIDE_BELT
    inside = [V(rx * math.cos(a), cy + ry * math.sin(a), z) for a in OCTAGON]
    with bone('spine'):
        verts, faces, _ = loft([inside] + rings[4:])
        part('chest', verts, faces, [M['coat'], M['scale']], [1 if i % 8 == FRONT else 0 for i in range(len(faces))],
             inside=lambda c: V(0, 0, c.z))
        scales()
    joint('pelvis', PELVIS)
    joint('waist', V(0, cy, z))


def coat_skirt():
    start, end = COAT_SPAN
    rings = []
    for back, front, rx, ry, cy, fold in COAT_SKIRT:
        ring = []
        for i in range(11):
            a = start + (end - start) * i / 10
            d = abs(a - 450.0) / (450.0 - start)
            f = 1 + (fold / ry if i % 2 else 0.0)
            r = math.radians(a)
            ring.append(V(f * rx * math.cos(r), cy + f * ry * math.sin(r), back + (front - back) * d * d))
        rings.append(ring)
    verts, faces, _ = loft(rings, closed=False)
    part('coat-skirt', verts, faces, M['coat'], inside=lambda c: V(0, 0.01, c.z))


def scales():
    for row, z in enumerate((1.04, 0.985, 0.93, 0.875)):
        left, right = torso_point(292.5, z, 0.002), torso_point(247.5, z, 0.002)
        for k in range(3):
            a, b = left.lerp(right, k / 3), left.lerp(right, (k + 1) / 3)
            tip = torso_point(292.5, z - 0.05, 0.012).lerp(torso_point(247.5, z - 0.05, 0.012), (k + 0.5) / 3)
            part(f'scale-{row}-{k}', [a, b, tip], [(0, 1, 2)], M['scale'], outward=V(0, -1, 0))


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
    with bone('spine'):
        part('baldric', verts, faces, M['team'], inside=lambda c: V(0, 0, c.z))

        low, high = (rows[0][1] + rows[0][2]) / 2, (rows[1][1] + rows[1][2]) / 2
        along = ((rows[0][2] + rows[1][2]) - (rows[0][1] + rows[1][1])).normalized()
        across = (high - low).normalized()
        out = along.cross(across).normalized()
        centre = (low + high) / 2
        if out.dot(V(centre.x, centre.y, 0)) < 0:
            out = -out
        box('buckle', centre + 0.006 * out, [out, along, across], (0.008, 0.026, 0.042), M['trim'], 0.75)


QUIVER_FOOT, QUIVER_TOP = V(0.075, 0.232, 0.79), V(-0.115, 0.2, 1.19)


def back_quiver(made=None):
    with bone('spine'):
        (made or arrows)()
        knives()
    joint('quiver_mouth', QUIVER_TOP)
    joint('quiver_foot', QUIVER_FOOT)


def arrows():
    foot, top = QUIVER_FOOT, QUIVER_TOP
    along = (top - foot).normalized()
    tube('quiver', foot, top, [(0, 0.048), (1, 0.06)], M['leather'], n=6)
    for k, t in enumerate((0.2, 0.7)):
        r = 0.048 + 0.012 * t + 0.006
        tube(f'quiver-band-{k}', foot.lerp(top, t - 0.04), foot.lerp(top, t + 0.04), [(0, r), (1, r)], M['trim'], n=6)
    ring = segment(foot, top, [(0, 0.048)], 6)[0]
    verts = ring + [foot - 0.035 * along]
    part('quiver-foot', verts, [(i, (i + 1) % 6, 6) for i in range(6)], M['leather'], inside=foot)
    rim = segment(top - 0.05 * along, top + 0.008 * along, [(0, 0.066), (1, 0.066)], 6)
    verts, faces, _ = loft(rim)
    faces.append(tuple(range(6, 12)))
    part('quiver-rim', verts, faces, M['boots'], inside=top - 0.02 * along)
    across, other = frame(along)
    for k, (du, dv, lean) in enumerate([(0.03, 0.0, 0.14), (-0.026, 0.02, -0.12), (-0.008, -0.032, -0.02),
                                        (0.012, 0.034, 0.06), (0.0, 0.0, 0.0)]):
        base = top + du * across + dv * other - 0.01 * along
        up = (along + lean * across + 0.5 * lean * other).normalized()
        fletching(f'fletching-{k}', base, up, 0.135, 0.024)


def knives():
    foot, top = QUIVER_FOOT, QUIVER_TOP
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


NECK = V(0, 0.008, 1.12)


def head():
    with bone('head'):
        features()
        temple_braids()
    joint('neck', NECK)
    joint('crown', CROWN)


def features():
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


def temple_braids():
    for s in (-1, 1):
        points = [V(s * 0.1, -0.07, 1.414), V(s * 0.128, -0.022, 1.405), V(s * 0.133, 0.035, 1.37),
                  V(s * 0.124, 0.075, 1.31), V(s * 0.108, 0.098, 1.25)]
        bent_tube(f'braid-{s}', points, [0.012, 0.019, 0.013, 0.019, 0.013], M['braid'], n=3, phase=90 * s,
                  end=V(s * 0.1, 0.104, 1.2))


def hair_tail():
    top = [turned(V(0.112 * math.cos(math.radians(a)), 0.006 + 0.116 * math.sin(math.radians(a)), 1.3), HEAD_YAW)
           for a in (10, 50, 90, 130, 170)]
    shoulders = [turned(V(x, y, 1.12), TORSO_YAW) for x, y in
                 [(0.112, 0.092), (0.06, 0.124), (0.0, 0.134), (-0.06, 0.124), (-0.112, 0.092)]]
    ends = [turned(V(x, y, 0.93), TORSO_YAW) for x, y in
            [(0.085, 0.12), (0.044, 0.134), (0.0, 0.14), (-0.044, 0.134), (-0.085, 0.12)]]
    verts, faces, _ = loft([top, shoulders, ends], closed=False)
    verts.append(turned(V(0, 0.145, 0.84), TORSO_YAW))
    faces += [(10 + i, 11 + i, 15) for i in range(4)]
    with bone('spine', follows=lambda p: 'head' if p.z > 1.2 else None):
        part('hair-tail', verts, faces, M['hair'], inside=lambda c: V(0, 0, c.z))

        for s in (-1, 1):
            points = [turned(V(s * 0.1, 0.012, 1.3), HEAD_YAW), turned(V(s * 0.128, -0.03, 1.1), TORSO_YAW),
                      turned(V(s * 0.12, -0.092, 0.97), TORSO_YAW)]
            bent_tube(f'lock-{s}', points, [(0.03, 0.012), (0.032, 0.012), (0.024, 0.01)], M['hair'], n=3,
                      end=turned(V(s * 0.115, -0.11, 0.91), TORSO_YAW))


SHOULDER = V(0.165, 0.0, 1.075)
UPPER_ARM, FOREARM = 0.265, 0.255
ANCHOR = V(0.04, -0.1, 1.1)
REACH = 0.6
DRAW = 0.38

AIM = V(math.sin(math.radians(AIM_YAW)), -math.cos(math.radians(AIM_YAW)), 0)
RIGHT_OF_AIM = V(AIM.y, -AIM.x, 0)
BOW_UP = math.cos(math.radians(CANT)) * V(0, 0, 1) + math.sin(math.radians(CANT)) * RIGHT_OF_AIM
GRIP = ANCHOR + REACH * AIM
REST = 0.04
NOCK = GRIP + REST * BOW_UP - DRAW * AIM

STAVE = [
    (-0.67, 0.19, 0.0),
    (-0.62, 0.24, 0.015),
    (-0.53, 0.205, 0.021),
    (-0.36, 0.11, 0.027),
    (-0.1, 0.012, 0.031),
    (0.1, 0.012, 0.031),
    (0.36, 0.11, 0.027),
    (0.53, 0.205, 0.021),
    (0.62, 0.24, 0.015),
    (0.67, 0.19, 0.0),
]
STAVE_BANDS = [0, 0, 0, 0, 1, 0, 0, 0, 0]
STRUNG = 1

LOOSE = NOCK + (DRAW - STAVE[-1 - STRUNG][1]) * AIM


def bow():
    with bone('hand_l', follows=lambda p: 'string' if (p - NOCK).length < 0.02 else None):
        top = stave()
    with bone('arrow'):
        tip = nocked()
    hold('l', GRIP, top, GRIP + AIM)
    joint('nock', NOCK)
    joint('loose', LOOSE)
    joint('arrow_point', tip)


def stave():
    """Builds the bow and its string, and returns the bow's upper end."""
    side = AIM.cross(BOW_UP).normalized()
    centres = [GRIP + u * BOW_UP - w * AIM for u, w, _ in STAVE]
    rings = []
    for k, (u, w, t) in enumerate(STAVE):
        if t == 0:
            continue
        ahead = (centres[k + 1] - centres[k - 1]).normalized()
        back = side.cross(ahead)
        c = centres[k]
        rings.append([c + t * back, c + 0.9 * t * side, c - t * back, c - 0.9 * t * side])
    verts, faces, bands = loft(rings)
    face_mats = [STAVE_BANDS[b + 1] for b in bands]
    for tip, ring_start in ((centres[0], 0), (centres[-1], 4 * (len(rings) - 1))):
        verts.append(tip)
        faces += [(ring_start + i, ring_start + (i + 1) % 4, len(verts) - 1) for i in range(4)]
        face_mats += [0] * 4
    part('bow', verts, faces, [M['wood'], M['leather']], face_mats, inside=nearest_on_path(centres))

    def stave_ring(u, grow):
        for (u0, w0, t0), (u1, w1, t1) in zip(STAVE, STAVE[1:]):
            if u0 <= u <= u1:
                k = (u - u0) / (u1 - u0)
                w, t = w0 + k * (w1 - w0), t0 + k * (t1 - t0)
                c = GRIP + u * BOW_UP - w * AIM
                w_ahead = w0 + (k + 0.01) * (w1 - w0)
                ahead = (GRIP + (u + 0.01 * (u1 - u0)) * BOW_UP - w_ahead * AIM - c).normalized()
                back = side.cross(ahead)
                t *= grow
                return [c + t * back, c + 0.9 * t * side, c - t * back, c - 0.9 * t * side]
        raise ValueError(f'no stave at {u}')

    for name, (u0, u1) in (('grip-collar-low', (-0.135, -0.1)), ('grip-collar-high', (0.1, 0.135))):
        verts, faces, _ = loft([stave_ring(u0, 1.3), stave_ring(u1, 1.3)])
        part(name, verts, faces, M['trim'], inside=nearest_on_path(centres))

    top, bottom = centres[-1 - STRUNG], centres[STRUNG]
    for name, a, b in (('string-top', NOCK, top), ('string-bottom', NOCK, bottom)):
        tube(name, a, b, [(0, 0.006), (1, 0.006)], M['feather'], n=3)
    return centres[-1]


def nocked():
    """The arrow: a shaft from the nock past the grip and a leaf-shaped steel head. Returns its point."""
    side = AIM.cross(BOW_UP).normalized()
    point = GRIP + REST * BOW_UP + 0.125 * AIM
    tube('arrow', NOCK - 0.015 * AIM, point, [(0, 0.009), (1, 0.009)], M['shaft'], n=3)
    ring = [point + 0.024 * side, point + 0.009 * BOW_UP, point - 0.024 * side, point - 0.009 * BOW_UP]
    tip = point + 0.075 * AIM
    verts = ring + [tip]
    faces = [(i, (i + 1) % 4, 4) for i in range(4)] + [(3, 2, 1, 0)]
    part('arrowhead', verts, faces, M['steel'], inside=point + 0.02 * AIM)
    return tip


def arms():
    left_shoulder = turned(SHOULDER, TORSO_YAW)
    right_shoulder = turned(V(-SHOULDER.x, SHOULDER.y, SHOULDER.z), TORSO_YAW)

    fist = GRIP
    reach = (fist - left_shoulder).normalized()
    wrist = fist - 0.05 * reach
    elbow = bend(left_shoulder, wrist, UPPER_ARM, FOREARM, (left_shoulder + wrist) / 2 + V(0.1, 0.05, -0.3))
    limb('left', left_shoulder, elbow, wrist, fist, bracer=True)
    up = (BOW_UP - BOW_UP.dot(reach) * reach).normalized()
    with bone('hand_l'):
        box('fist-left', fist, [reach, up, reach.cross(up)], (0.045, 0.05, 0.04), M['skin'], 0.85)

    fist = NOCK - 0.012 * AIM - 0.012 * BOW_UP
    wrist = fist - 0.055 * AIM + V(-0.02, 0.02, -0.01)
    pole = right_shoulder + V(-0.35, -0.05, 0.12)
    elbow = bend(right_shoulder, wrist, UPPER_ARM, FOREARM, pole)
    limb('right', right_shoulder, elbow, wrist, fist, bracer=True)
    ahead = (fist - wrist).normalized()
    up = (V(0, 0, 1) - ahead.z * ahead).normalized()
    with bone('hand_r'):
        box('fist-right', fist, [ahead, up, ahead.cross(up)], (0.042, 0.045, 0.04), M['skin'], 0.85)


def limb(side, shoulder, elbow, wrist, fist, bracer=False):
    """A sleeve to just past the elbow and the forearm from inside it, so the elbow bends without a gap."""
    s = side[0]
    with bone(f'upper_arm_{s}'):
        tube(f'upper-arm-{side}', shoulder, elbow, [(-0.12, 0.064), (1.08, 0.052)], M['coat'])
    stations = [(-0.08, 0.053), (0.38, 0.054), (1.0, 0.046)]
    with bone(f'forearm_{s}'):
        tube(f'forearm-{side}', elbow, wrist, stations, [M['coat'], M['leather']], [0, 1] if bracer else [0, 0])
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', elbow)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', fist)


CLIPS = fit({
    'idle': ('ready', {'hand': 'l', 'breath': 0.8, 'sway': 0.7, 'crouch': 0.02}),
    'move': ('run', {'hand': 'l', 'heavy': 0.1, 'stride': 0.42, 'lift': 0.32, 'lean': 6.0, 'carry': 'steady'}),
    'attack': ('shot', {'drawn': True, 'deeper': 1.0, 'anchor': 'chin'}),
    'cast': ('flurry', {'snap': (0.14, -0.02, 0.02)}),
    'stun': ('dazed', {'hand': 'l', 'low': 0.6}),
    'death': ('knees', {'hand': 'r'}),
    'victory': ('aloft', {}),
}, bow='l')
BONES = {'string': ('hand_l', 'nock', 'loose'), 'arrow': ('hand_l', 'nock', 'arrow_point')}


def build(quiver=None):
    """Makes him in a fresh scene, every part bound to its bone and his joints marked, and returns
    the rig to finish() him with. His 2★ model (legolas-2.py) passes its quiver as `quiver`, a
    function that makes it, which he carries in place of his own, bound to his spine as it is, before
    his body turns."""
    reset()
    make_materials()
    legs()
    before = set(bpy.context.scene.objects)
    torso()
    baldric()
    back_quiver(quiver)
    turn(new_objects(before), TORSO_YAW)
    before = set(bpy.context.scene.objects)
    head()
    turn(new_objects(before), HEAD_YAW)
    hair_tail()
    arms()
    bow()
    return Rig(bones=BONES, clips=CLIPS)


def main():
    finish('legolas', budget=BOOK_BUDGET, rig=build())


if __name__ == '__main__':
    main()
