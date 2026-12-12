"""Uglúk, design a of the film-look study: Leader of the hunt (README.md, designs.json).

His 1★ model (../units/ugluk.py), changed to the films' Uruk-hai: bare-headed, with skin of a dark
brown-black, a long black mane falling down his back and in locks over his shoulders, and the White
Hand of Saruman painted across his face, as on Lurtz's (lurtz-a.py); armoured in studded leather, a
brown cuirass and pauldrons set with studs, over the skirt of mail; and a heavy cleaver in place of
the short sword. He keeps his tall shield with the White Hand. The team colour is the shield's face
and the panels of his tabard below the belt: the yoke and the panels over his chest are left off, so
the studded leather shows. His rig and clips are the 1★ model's.

    blender --background --factory-startup --python-exit-code 1 --python ugluk-a.py -- <out.glb>
"""

import math
import os
import sys
from itertools import pairwise

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from kit import (
    BOOTS,
    bent_tube,
    CLOTH,
    EYES,
    LEATHER,
    MAIL,
    STEEL,
    WOOD,
    V,
    bone,
    box,
    cone,
    ellipse,
    finish,
    lean,
    loft,
    material,
    nearest_on_line,
    part,
    reset,
    segment,
    team_material,
    trim_material,
    tube,
    wind,
)
from clips import fit
from rig import Rig, hold, joint

SKIN = 0x30261F
HAIR = 0x131211
STUDDED = 0x5A4630
IRON = 0x4C5056
BONE = 0xD5CAA8
PAINT = 0xE4E0D4
GLARE = 0xC4AA62

M = {}


def make_materials():
    M.update(
        team=team_material(),
        trim=trim_material(),
        skin=material('skin', SKIN, roughness=0.85),
        hair=material('hair', HAIR, roughness=0.95),
        iron=material('iron', IRON, roughness=0.55, metallic=0.12),
        mail=material('mail', MAIL, roughness=0.8, metallic=0.05),
        steel=material('steel', STEEL, roughness=0.5, metallic=0.1),
        leather=material('leather', LEATHER, roughness=0.85),
        studded=material('studded-leather', STUDDED, roughness=0.8),
        white=material('white', PAINT, roughness=0.5),
        boots=material('boots', BOOTS, roughness=0.9),
        cloth=material('cloth', CLOTH, roughness=0.9),
        bone=material('bone', BONE, roughness=0.7),
        paint=material('paint', PAINT, roughness=0.8),
        wood=material('wood', WOOD, roughness=0.85),
        eyes=material('eyes', GLARE, roughness=0.6),
        mouth=material('mouth', EYES, roughness=0.6),
    )


def new_objects(before):
    return [o for o in bpy.context.scene.objects if o not in before]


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


PIVOT = V(0, 0.03, 0.62)
LEAN = 6


def leaned(p):
    """Where a point of the upright body is once he leans."""
    return PIVOT + Matrix.Rotation(math.radians(LEAN), 3, 'X') @ (Vector(p) - PIVOT)


R_HIP, R_KNEE, R_ANKLE, R_YAW = V(-0.125, 0.06, 0.62), V(-0.16, 0.05, 0.35), V(-0.18, 0.13, 0.1), -16
L_HIP, L_KNEE, L_ANKLE, L_YAW = V(0.125, 0.0, 0.62), V(0.165, -0.14, 0.36), V(0.18, -0.1, 0.1), 12

BOOT_RINGS = [
    (0.0, [(0.1, -0.02), (0.085, 0.095), (0.066, -0.185)]),
    (0.07, [(0.1, -0.01), (0.087, 0.09), (0.058, -0.142)]),
    (0.17, [(0.084, 0.0), (0.076, 0.078), (0.064, -0.058)]),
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
        s = side[0]
        with bone(f'thigh_{s}'):
            tube(f'thigh-{side}', hip, knee, [(-0.1, 0.11), (1.1, 0.086)], M['cloth'])
        with bone(f'shin_{s}'):
            tube(f'greave-{side}', knee, ankle, [(-0.1, 0.08), (1.25, 0.068)], M['iron'])
            forward = V(0, -1, 0)
            base = segment(knee, knee + forward, [(0, 0.075)], 4, 45)[0]
            verts = base + [knee + 0.125 * forward + V(0, 0, 0.015)]
            part(f'knee-{side}', verts, [(i, (i + 1) % 4, 4) for i in range(4)], M['iron'], inside=knee)
        with bone(f'foot_{s}'):
            boot(f'boot-{side}', ankle, yaw)
        joint(f'hip_{s}', hip)
        joint(f'knee_{s}', knee)
        joint(f'ankle_{s}', ankle)
        joint(f'toe_{s}', V(ankle.x, ankle.y, 0) + Matrix.Rotation(math.radians(yaw), 3, 'Z') @ V(0, -0.15, 0.03))


TORSO = [
    (0.5, 0.245, 0.19, 0.02),
    (0.62, 0.215, 0.165, 0.02),
    (0.71, 0.225, 0.17, 0.02),
    (0.87, 0.29, 0.2, 0.02),
    (1.0, 0.285, 0.18, 0.04),
    (1.1, 0.135, 0.125, 0.03),
]
TORSO_BANDS = [0, 0, 1, 1, 1]
INSIDE_BELT = (0.69, 0.214, 0.162, 0.02)
STUDS = [(-0.12, 0.8), (0.12, 0.8), (-0.19, 0.9), (0.0, 0.92), (0.19, 0.9)]


def torso():
    rings = [ellipse(0, cy, z, rx, ry, 8, 22.5) for z, rx, ry, cy in TORSO]
    mats = [M['mail'], M['studded'], M['skin']]

    def inside(c):
        return V(0, 0.02, min(max(c.z, 0.5), 1.0))

    with bone('hips'):
        verts, faces, bands = loft(rings[:3])
        part('skirt', verts, faces, mats, [TORSO_BANDS[b] for b in bands], inside=inside)
    z, rx, ry, cy = INSIDE_BELT
    with bone('spine'):
        verts, faces, _ = loft([ellipse(0, cy, z, rx, ry, 8, 22.5)] + rings[3:])
        face_mats = [1] * len(faces)
        faces.append(tuple(range(len(verts) - 8, len(verts))))
        face_mats.append(2)
        part('cuirass', verts, faces, mats, face_mats, inside=inside)
        for x, z in STUDS:
            rivet(f'stud-chest-{x}-{z}', V(x, surface(x, z, -1), z), V(x, -1, 0), 0.024, 0.02)
    joint('pelvis', PIVOT)
    joint('waist', V(0, cy, z))


def split(name, verts, faces, mat, bone_of):
    """One sheet's faces, already wound, made into a part on each bone `bone_of(centre)` gives a face,
    so a sheet that hangs over a bend can bend with it."""
    groups = {}
    for f in faces:
        centre = sum((Vector(verts[i]) for i in f), Vector()) / len(f)
        groups.setdefault(bone_of(centre), []).append(f)
    for bone_name, group in groups.items():
        used = sorted({i for f in group for i in f})
        index = {i: k for k, i in enumerate(used)}
        with bone(bone_name):
            part(f'{name}-{bone_name}', [verts[i] for i in used], [tuple(index[i] for i in f) for f in group], mat)


def surface_ring(z):
    """The upright torso's half-width, half-depth and centre y at height z."""
    for (z0, *a), (z1, *b) in pairwise(TORSO):
        if z0 <= z <= z1:
            t = (z - z0) / (z1 - z0)
            return [p + t * (q - p) for p, q in zip(a, b)]
    raise ValueError(z)


def surface(x, z, side):
    """The y of the upright torso's front (side -1) or back (side 1) at x and height z."""
    rx, ry, cy = surface_ring(z)
    angles = (math.radians(a) for a in (202.5, 247.5, 292.5, 337.5))
    corners = [(rx * math.cos(a), ry * math.sin(a)) for a in angles]
    x = min(max(x, corners[0][0]), corners[-1][0])
    for (x0, y0), (x1, y1) in pairwise(corners):
        if x0 <= x <= x1:
            depth = y0 + (x - x0) / (x1 - x0) * (y1 - y0)
            return cy + depth if side < 0 else cy - depth
    raise ValueError(x)


def tabard():
    collar = ellipse(0, 0.03, 1.1, 0.155, 0.145, 8, 22.5)
    yoke_z = [0.985, 0.995, 0.995, 0.985, 0.975, 0.99, 0.99, 0.975]
    yoke = ellipse(0, 0.035, 0, 0.32, 0.215, 8, 22.5, yoke_z)
    verts = collar + yoke
    faces = [(i, (i + 1) % 8, 8 + (i + 1) % 8, 8 + i) for i in range(8)]
    faces = wind(verts, faces, inside=lambda c: V(0, 0.03, c.z - 0.12))
    for side, top in ((-1, (4, 5, 6, 7)), (1, (3, 2, 1, 0))):
        rows = [[8 + i for i in top]]
        for z, half, out in ((0.86, 0.22, 0.016), (0.71, 0.17, 0.012)):
            corner = 0.383 * surface_ring(z)[0]
            row = []
            for x in (-half, -corner, corner, half):
                verts.append(V(x, surface(x, z, side) + side * out, z))
                row.append(len(verts) - 1)
            rows.append(row)
        hem = []
        for k, (x, z, out) in enumerate(((-0.19, 0.48, 0.055), (-0.1, 0.45, 0.042), (0.1, 0.46, 0.042),
                                         (0.19, 0.47, 0.055))):
            above = verts[rows[-1][k]]
            verts.append(V(x, above.y + side * out, z))
            hem.append(len(verts) - 1)
        rows.append(hem)
        panel = []
        for upper, lower in pairwise(rows):
            panel += [(upper[k], upper[k + 1], lower[k + 1], lower[k]) for k in range(3)]
        for (a, b), drop in zip(pairwise(hem), (0.08, 0.1, 0.06) if side < 0 else (0.07, 0.1, 0.08)):
            mid = (verts[a] + verts[b]) / 2
            verts.append(mid + V(0, side * 0.01, -drop))
            panel.append((a, b, len(verts) - 1))
        faces += wind(verts, panel, outward=V(0, side, 0))
    def centre(f):
        return sum((Vector(verts[i]) for i in f), Vector()) / len(f)

    faces = [f for f in faces if centre(f).z < 0.71]
    split('tabard', verts, faces, M['team'], lambda c: 'hips')


def rivet(name, at, out, size=0.022, rise=0.018):
    """A rivet's head: a low four-sided point standing `rise` proud of the surface at `at`, along
    `out`, its foot just under the surface."""
    out = Vector(out).normalized()
    cone(name, at - 0.004 * out, at + rise * out, size, M['trim'], n=4, phase=45, back=None)


def belt():
    rings = [ellipse(0, 0.02, z, 0.25, 0.2, 8, 22.5) for z in (0.675, 0.745)]
    verts, faces, _ = loft(rings)
    with bone('hips'):
        part('belt', verts, faces, M['leather'], inside=V(0, 0.02, 0.71))
        axes = [V(0, -1, 0), V(1, 0, 0), V(0, 0, 1)]
        box('buckle', V(0, -0.188, 0.71), axes, (0.018, 0.045, 0.042), M['trim'], 0.75)


SHOULDERS = {s: V(s * 0.29, 0.04, 0.975) for s in (-1, 1)}


def pauldron(s):
    with bone('spine'):
        shell(s)


def shell(s):
    tip = Matrix.Rotation(math.radians(s * 22), 3, 'Y')
    c = SHOULDERS[s]

    def ring(rx, ry, z):
        angles = (math.tau * (i + 0.5) / 6 for i in range(6))
        return [c + tip @ V(rx * math.cos(a), ry * math.sin(a), z) for a in angles]

    lower, upper = ring(0.182, 0.175, -0.07), ring(0.152, 0.148, 0.03)
    verts, faces, _ = loft([lower, upper])
    verts.append(c + tip @ V(0, 0, 0.078))
    faces += [(6 + i, 6 + (i + 1) % 6, 12) for i in range(6)]
    part(f'pauldron-{s}', verts, faces, M['studded'], inside=c + tip @ V(0, 0, -0.08))
    for k in ((4, 5, 0) if s > 0 else (3, 2, 1)):
        a, b = lower[k], lower[(k + 1) % 6]
        p, q = upper[k], upper[(k + 1) % 6]
        at = (a + b) * 0.32 + (p + q) * 0.18
        out = (b - a).cross(p - a)
        if out.dot(at - (c + tip @ V(0, 0, -0.08))) < 0:
            out = -out
        rivet(f'rivet-{s}-{k}', at, out, 0.027, 0.02)
    verts, faces, _ = loft([ring(0.195, 0.182, -0.145), ring(0.155, 0.15, -0.055)])
    part(f'lame-{s}', verts, faces, M['studded'], inside=c + tip @ V(0, 0, -0.1))


HEAD = V(0, -0.085, 0.982)
HEAD_SCALE = 1.15

SKULL = [
    (0.0, (0.148, -0.03), (0.092, 0.055), 0.07, (0.13, -0.16), -0.205),
    (0.075, (0.16, -0.005), (0.112, 0.09), 0.115, (0.136, -0.15), -0.186),
    (0.165, (0.146, 0.005), (0.112, 0.105), 0.135, (0.12, -0.115), -0.152),
    (0.245, (0.13, 0.015), (0.1, 0.11), 0.138, (0.09, -0.08), -0.1),
    (0.315, (0.12, 0.025), (0.094, 0.108), 0.13, (0.07, -0.056), -0.076),
]
TOP = (0, 0.03, 0.385)


def hair_face(band, i):
    """Whether face i of a band of the skull is his hair: round the back from the mouth up, at his
    temples above the brow, and all over the crown, leaving his forehead bare for the White Hand."""
    return (band >= 1 and i < 4) or (band == 3 and i in (4, 7))


def h(x, y, z):
    """A point of the head, from HEAD in the head's own (unscaled) measure."""
    return HEAD + HEAD_SCALE * V(x, y, z)


def head():
    with bone('head'):
        features()
    mane()
    joint('neck', h(0, 0.05, 0.05))
    joint('crown', h(*TOP))


def triangles(verts, faces):
    """The faces as triangles of points, fanned from each face's first point."""
    return [(Vector(verts[f[0]]), Vector(verts[f[i]]), Vector(verts[f[i + 1]]))
            for f in faces for i in range(1, len(f) - 1)]


def frontmost(tris, x, z):
    """The least y of the triangles under (x, z), seen along y: the front of the head there."""
    best = None
    for a, b, c in tris:
        det = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z)
        if abs(det) < 1e-12:
            continue
        u = ((x - a.x) * (c.z - a.z) - (c.x - a.x) * (z - a.z)) / det
        v = ((b.x - a.x) * (z - a.z) - (x - a.x) * (b.z - a.z)) / det
        if u >= -1e-6 and v >= -1e-6 and u + v <= 1 + 1e-6:
            y = a.y + u * (b.y - a.y) + v * (c.y - a.y)
            best = y if best is None else min(best, y)
    if best is None:
        raise ValueError(f'nothing under ({x}, {z})')
    return best


PAINT_PALM = [(0.012, 0.078), (0.05, 0.094), (0.1, 0.1), (0.142, 0.094)]
PAINT_FINGERS = [
    ((-0.066, 0.142), (-0.1, 0.27), 0.024, 0.017),
    ((-0.023, 0.142), (-0.036, 0.305), 0.023, 0.018),
    ((0.023, 0.142), (0.031, 0.31), 0.023, 0.018),
    ((0.066, 0.142), (0.096, 0.28), 0.024, 0.017),
]
PAINT_THUMB = ((-0.08, 0.06), (-0.135, 0.125), 0.026, 0.018)
PAINT_LIFT = 0.006


def paint(tris):
    """The White Hand laid on the front of the head (the triangles `tris`)."""

    def at(x, z, lift=PAINT_LIFT):
        p = h(x, 0, z)
        return V(p.x, frontmost(tris, p.x, p.z) - lift, p.z)

    verts, faces = [], []
    rows = []
    for z, half in PAINT_PALM:
        rows.append([len(verts) + k for k in range(4)])
        verts += [at(f * half, z) for f in (-1, -1 / 3, 1 / 3, 1)]
    for upper, lower in pairwise(rows):
        faces += [(lower[k], lower[k + 1], upper[k + 1], upper[k]) for k in range(3)]
    for (bx, bz), (tx, tz), bw, tw in PAINT_FINGERS + [PAINT_THUMB]:
        along = Vector((tx - bx, tz - bz))
        steps = max(2, round(along.length / 0.06))
        across = Vector((-along.y, along.x)).normalized()
        ahead = along.normalized()
        previous = None
        for i in range(steps + 1):
            t = i / steps
            cx, cz = bx + t * along.x, bz + t * along.y
            w = bw + t * (tw - bw)
            if i == steps:
                verts.append(at(cx + 0.4 * w * ahead.x, cz + 0.4 * w * ahead.y))
                faces.append((previous[0], previous[1], len(verts) - 1))
                break
            pair = [len(verts), len(verts) + 1]
            verts += [at(cx - w * across.x, cz - w * across.y), at(cx + w * across.x, cz + w * across.y)]
            if previous:
                faces.append((previous[0], previous[1], pair[1], pair[0]))
            previous = pair
    part('white-hand-face', verts, faces, M['white'], outward=V(0, -1, 0))


def features():
    rings = []
    for z, side, corner, back, front_corner, front in SKULL:
        ring = [side, corner, (0, back), (-corner[0], corner[1]), (-side[0], side[1]),
                (-front_corner[0], front_corner[1]), (0, front), front_corner]
        rings.append([h(x, y, z) for x, y in ring])
    verts, faces, bands = loft(rings)
    face_mats = [1 if hair_face(b, i % 8) else 0 for i, b in enumerate(bands)]
    faces.append(tuple(range(8)))
    face_mats.append(0)
    verts.append(h(*TOP))
    last = len(verts) - 9
    faces += [(last + i, last + (i + 1) % 8, len(verts) - 1) for i in range(8)]
    face_mats += [1] * 8
    part('skull', verts, faces, [M['skin'], M['hair']], face_mats, inside=h(0, -0.01, 0.18))
    surface = triangles(verts, faces)

    sections = [
        [h(-0.124, -0.05, 0.2), h(-0.124, -0.13, 0.182), h(-0.124, -0.07, 0.156)],
        [h(0, -0.13, 0.196), h(0, -0.205, 0.163), h(0, -0.155, 0.136)],
        [h(0.124, -0.05, 0.2), h(0.124, -0.13, 0.182), h(0.124, -0.07, 0.156)],
    ]
    verts, faces, _ = loft(sections)
    faces += [(0, 1, 2), (6, 7, 8)]
    part('brow', verts, faces, M['skin'], inside=h(0, -0.09, 0.17))
    surface += triangles(verts, faces)

    verts = [h(0, -0.156, 0.136), h(0, -0.222, 0.092), h(0.05, -0.166, 0.084), h(-0.05, -0.166, 0.084),
             h(0, -0.18, 0.074)]
    faces = [(0, 2, 1), (0, 1, 3), (2, 4, 1), (4, 3, 1)]
    part('nose', verts, faces, M['white'], inside=h(0, -0.14, 0.1))

    paint(surface)

    def on(x, z, lift):
        """A point of the head at (x, z) laid `lift` proud of its front, over the paint."""
        p = h(x, 0, z)
        return V(p.x, frontmost(surface, p.x, p.z) - lift, p.z)

    for s in (-1, 1):
        outline = ((s * 0.03, 0.125), (s * 0.1, 0.15), (s * 0.07, 0.112))
        part(f'eye-{s}', [on(x, z, 0.012) for x, z in outline], [(0, 1, 2)], M['eyes'], outward=V(0, -1, 0))

    outline = [(0.1, 0.036), (0.042, 0.058), (-0.042, 0.058), (-0.1, 0.036), (-0.042, 0.044),
               (0.042, 0.044)]
    verts = [on(x, z, 0.012) for x, z in outline]
    part('mouth', verts, [(0, 1, 5), (1, 2, 4, 5), (2, 3, 4)], M['mouth'], outward=V(0, -1, 0))
    tusks(on)

    for s in (-1, 1):
        verts = [h(s * 0.15, -0.02, 0.08), h(s * 0.14, 0.08, 0.1), h(s * 0.14, 0.03, 0.17),
                 h(s * 0.23, 0.12, 0.2)]
        middle = sum(verts, Vector()) / 4
        part(f'ear-{s}', verts, [(0, 2, 3), (2, 1, 3), (1, 0, 3)], M['skin'], inside=middle)


def tusks(on, broken=()):
    """Tusks from the lower jaw, up past the lip; a side in `broken` (-1 his right, 1 his left) snapped
    off short."""
    for s in (-1, 1):
        x = s * 0.09
        base = on(x, 0.03, 0.0)
        y = (base.y - HEAD.y) / HEAD_SCALE
        rise, out = (0.1, 0.015) if s in broken else (0.19, 0.04)
        verts = [h(x - 0.034, y + 0.01, 0.012), h(x + 0.034, y + 0.01, 0.012), h(x, y + 0.05, 0.008),
                 h(x + s * out, y - 0.065 * rise / 0.19, rise)]
        middle = sum(verts, Vector()) / 4
        part(f'tusk-{s}', verts, [(0, 1, 3), (1, 2, 3), (2, 0, 3)], M['bone'], inside=middle)


MANE_FALL = ([V(0, 0.007, 1.33), V(0, 0.115, 1.215), V(0, 0.225, 1.03), V(0, 0.25, 0.86)],
             [(0.1, 0.06), (0.135, 0.065), (0.165, 0.05), (0.15, 0.04)], V(0, 0.235, 0.7))
MANE_LOCK = ([V(0.15, -0.075, 1.22), V(0.195, -0.135, 1.05), V(0.19, -0.23, 0.9)],
             [(0.04, 0.04), (0.042, 0.032), (0.036, 0.026)], V(0.18, -0.245, 0.79))
MANE_SPLIT = 1.17


def mane(tied=False):
    """The mane; `tied` leaves out the locks over his shoulders (design c ties it back)."""
    with bone('spine', follows=lambda p: 'head' if p.z > MANE_SPLIT else None):
        points, radii, end = MANE_FALL
        bent_tube('mane', points, radii, M['hair'], n=5, phase=90, side=V(1, 0, 0), end=end)
        for k, x in enumerate((-0.11, 0.0, 0.1)):
            base = [V(x - 0.05, 0.25, 0.83), V(x + 0.05, 0.25, 0.83), V(x, 0.28, 0.84)]
            tip = V(x * 1.2, 0.245, 0.66 + 0.04 * abs(k - 1))
            verts = base + [tip]
            part(f'mane-end-{k}', verts, [(0, 1, 3), (1, 2, 3), (2, 0, 3)], M['hair'],
                 inside=sum(base, Vector()) / 3 + V(0, 0, 0.01))
        if not tied:
            for s in (-1, 1):
                points, radii, end = MANE_LOCK
                flip = V(s, 1, 1)
                bent_tube(f'lock-{s}', [p * flip for p in points], radii, M['hair'], n=4, side=V(1, 0, 0),
                          end=end * flip)


SHIELD_CENTRE = V(0.37, -0.32, 0.68)
SHIELD_TURN = Matrix.Rotation(math.radians(34), 3, 'Z') @ Matrix.Rotation(math.radians(-8), 3, 'X')
SHIELD_W = 0.2
BULGE = 0.05
OUTLINE = [
    (0.2, -0.24), (0.2, 0.24), (0.14, 0.31), (0.05, 0.325), (-0.05, 0.325), (-0.14, 0.31),
    (-0.2, 0.24), (-0.2, -0.24), (-0.14, -0.31), (-0.05, -0.32), (0.05, -0.32), (0.14, -0.31),
]
STRIPS = [(7, 6, 5, 8), (8, 5, 4, 9), (9, 4, 3, 10), (10, 3, 2, 11), (11, 2, 1, 0)]

PALM = [(-0.042, -0.135), (0.042, -0.135), (0.064, -0.04), (0.058, 0.01), (-0.058, 0.012),
        (-0.066, -0.05)]
DIGITS = [
    ((-0.055, -0.06), (-0.125, 0.0), 0.02, 0.016),
    ((-0.042, 0.0), (-0.068, 0.11), 0.016, 0.013),
    ((-0.013, 0.004), (-0.016, 0.13), 0.016, 0.013),
    ((0.016, 0.002), (0.035, 0.118), 0.015, 0.012),
    ((0.044, -0.008), (0.08, 0.085), 0.014, 0.011),
]


def on_shield(u, v, w):
    """A point of the shield: u across, v up, and w forward of the plane of its edge, on its curve."""
    bulge = BULGE * (1 - min((u / SHIELD_W) ** 2, 1.0))
    return SHIELD_CENTRE + SHIELD_TURN @ V(u, -(bulge + w), v)


def shield():
    with bone('hand_l'):
        boards()
    top = on_shield(0, 0.325, 0)
    hold('l', on_shield(0, 0, -0.072), top, top + SHIELD_TURN @ V(0, -0.1, 0))


def boards():
    forward = SHIELD_TURN @ V(0, -1, 0)
    profile = [(1.0, -0.005), (0.985, 0.022), (0.9, 0.005)]
    rings = [[on_shield(k * u, k * v, w) for u, v in OUTLINE] for k, w in profile]
    verts, faces, _ = loft(rings)
    axis = nearest_on_line(SHIELD_CENTRE, SHIELD_CENTRE + forward)
    n = len(OUTLINE)
    faces = wind(verts, faces[:n], inside=axis) + wind(verts, faces[n:], outward=forward)
    face_mats = [1] * (2 * n)
    faces += wind(verts, [tuple(2 * n + i for i in s) for s in STRIPS], outward=forward)
    face_mats += [0] * len(STRIPS)
    faces += wind(verts, STRIPS, outward=-forward)
    face_mats += [2] * len(STRIPS)
    part('shield', verts, faces, [M['team'], M['trim'], M['wood']], face_mats)


    lift = 0.009
    verts = [on_shield(u, v, lift) for u, v in PALM]
    faces = [(0, 1, 2, 5), (5, 2, 3, 4)]
    for (bu, bv), (tu, tv), bw, tw in DIGITS:
        along = Vector((tu - bu, tv - bv)).normalized()
        across = Vector((-along.y, along.x))
        first = len(verts)
        for (cu, cv), half in (((bu, bv), bw), ((tu, tv), tw)):
            verts += [on_shield(cu + half * across.x, cv + half * across.y, lift + 0.002),
                      on_shield(cu - half * across.x, cv - half * across.y, lift + 0.002)]
        faces.append((first, first + 1, first + 3, first + 2))
    part('white-hand', verts, wind(verts, faces, outward=forward), M['paint'])


R_FIST = V(-0.44, -0.18, 0.9)
BLADE = V(-0.07, 0.08, 1.0).normalized()

SPINE = [(-0.055, 0.08), (-0.06, 0.5)]
BEVEL = [(0.035, 0.08), (0.07, 0.54)]
EDGE = [(0.075, 0.06), (0.125, 0.59)]
SPINE_T, BEVEL_T = 0.02, 0.013


def cleaver_axes():
    d = BLADE
    across = d.cross(V(0, 1, 0)).normalized()
    return d, across, across.cross(d).normalized()


def sword():
    with bone('hand_r'):
        blade()
    d, across, _ = cleaver_axes()
    point = R_FIST + EDGE[1][0] * across + EDGE[1][1] * d
    hold('r', R_FIST, point, point + 0.1 * across)


def blade():
    d, across, flat = cleaver_axes()
    g = R_FIST

    def at(u, v, w=0.0):
        return g + u * across + v * d + w * flat

    tube('grip', g - 0.08 * d, g + 0.07 * d, [(0, 0.024), (1, 0.024)], M['leather'], n=4)
    cone('pommel', g - 0.085 * d, g - 0.13 * d, 0.036, M['trim'], n=4, back=g - 0.065 * d)
    box('guard', g + 0.075 * d + 0.01 * across, [d, across, flat], (0.016, 0.085, 0.03), M['trim'])
    verts = []
    for (su, sv), (bu, bv) in zip(SPINE, BEVEL):
        verts += [at(su, sv, SPINE_T), at(su, sv, -SPINE_T), at(bu, bv, BEVEL_T), at(bu, bv, -BEVEL_T)]
    verts += [at(*EDGE[0]), at(*EDGE[1])]
    cheeks = [(0, 2, 6, 4), (1, 3, 7, 5)]
    edges = [(2, 8, 9, 6), (3, 8, 9, 7)]
    walls = [(0, 4, 5, 1), (4, 6, 9, 7, 5), (0, 2, 8, 3, 1)]
    faces = wind(verts, cheeks + edges + walls, inside=at(0.02, 0.3))
    part('cleaver', verts, faces, [M['steel'], M['iron']], [1, 1, 0, 0, 1, 0, 1])


UPPER_ARM, FOREARM = 0.3, 0.29


def arm(side, shoulder, fist, pole, fist_up, ahead=None):
    """An arm from the shoulder to a fist at `fist`, its elbow bent towards `pole`; the fist points
    along the forearm, or along `ahead` when it grips something square to it."""
    s = side[0]
    reach = (fist - shoulder).normalized()
    elbow = bend(shoulder, fist - 0.06 * reach, UPPER_ARM, FOREARM, pole)
    wrist = fist - 0.03 * (fist - elbow).normalized()
    with bone(f'upper_arm_{s}'):
        tube(f'upper-arm-{side}', shoulder, elbow, [(-0.1, 0.09), (1.08, 0.074)], M['skin'])
    with bone(f'forearm_{s}'):
        tube(f'forearm-{side}', elbow, wrist, [(-0.12, 0.072), (0.35, 0.084), (1.0, 0.058)],
             [M['skin'], M['iron']], [0, 1])
    ahead = (fist - elbow).normalized() if ahead is None else Vector(ahead).normalized()
    up = (Vector(fist_up) - Vector(fist_up).dot(ahead) * ahead).normalized()
    with bone(f'hand_{s}'):
        box(f'fist-{side}', fist, [ahead, up, ahead.cross(up)], (0.058, 0.064, 0.066), M['skin'], 0.85)
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', elbow)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', fist)


def arms():
    left, right = leaned(V(0.3, 0.04, 0.94)), leaned(V(-0.3, 0.04, 0.94))
    grip = on_shield(0, 0, -0.072)
    arm('left', left, grip, left + V(0.1, 0.12, -0.35), SHIELD_TURN @ V(0, 0, 1),
        SHIELD_TURN @ V(0, -1, 0))
    arm('right', right, R_FIST, right + V(-0.12, 0.2, -0.3), BLADE)


CLIPS = fit({
    'idle': ('ready', {'seconds': 2.0, 'crouch': 0.06}),
    'move': ('run', {'seconds': 0.43, 'heavy': 0.7, 'stride': 0.3, 'lift': 0.25, 'lean': 6.0, 'off': 'high'}),
    'attack': ('swing', {}),
    'cast': ('brace', {}),
    'stun': ('dazed', {}),
    'death': ('knees', {'hand': 'l', 'slump': 0.6}),
    'victory': ('raise', {}),
}, between=True)


def build(horn=None):
    """Makes him in a fresh scene, every part bound to its bone and his joints marked, and returns
    the rig to finish() him with. His 2★ model (ugluk-2.py) passes its war-horn as `horn`, a function
    that makes it and its baldric on his upright body, before he leans."""
    reset()
    make_materials()
    legs()
    before = set(bpy.context.scene.objects)
    torso()
    tabard()
    belt()
    for s in (-1, 1):
        pauldron(s)
    if horn is not None:
        horn()
    lean(new_objects(before), PIVOT, LEAN)
    head()
    shield()
    sword()
    arms()
    return Rig(clips=CLIPS)


def main():
    finish('ugluk', rig=build())


if __name__ == '__main__':
    main()
