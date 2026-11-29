"""Éomer, design c of the film-look study (README.md): "On the Pelennor", a 3-star fit.

Built on design a (eomer-a.py): the plumed helm with its cheek guards and long white crest, the dark
scale, the dark-blond hair and stubble, the green cloak in the team colour. Added to it: a round
shield of Rohan on his left forearm, where his 2-star model carries one (../units/eomer-2.py), its
face of dark wood with a gilt sunburst of long and short rays round a boss of trim, inside a rim of
trim, and two carved gilt horse heads on the rim at its top, standing out past its edge; and his
horse's mane braided, a row of plaits from the poll to the withers hanging down its right side in
place of its loose crest. As a 3-star fit it takes the mounted book budget (1,500). The rig and clips
are his own, unchanged: the shield rides his left forearm, the plaits the horse's neck.

What follows is the 1-star script's own description.

Éomer, a Rider of Rohan on his horse: a mounted spearman (docs/viewer-spec.md section 4).

Built like Gimli (gimli.py), the reference: every form a low-segment shape or a hand-placed set of
vertices, shaded flat. The horse reads first, the shared one from ../mounts.py: a compact,
deep-chested dun with a long head, a crest of dark mane and a sweeping tail, one foreleg raised,
ready to charge, and nose to tail inside the hex. On it Éomer sits tall in a mail shirt with his
ash spear upright: a Man, his head about a quarter of his height, under a tall helm with a long
white horse-tail plume, his flaxen hair long. The team colour is his cloak and the horse's
saddle-cloth and breast strap, seen from the front, from behind and from above; everything else is
muted green, gold and earth.

He is the reference rider (../rig.py, ../clips.py): he and his horse are one model on one armature,
the horse rigged by horse() with bones of its own (mount_...) and his hips hanging from its body, so
he rides it. His feet keep to the stirrups and his hands to the spear and the reins, whose ends
follow the horse's head and his hand. His clips are the library's mounted ones: the horse stands
with a foreleg raised, gallops a stride a hex, tosses its head as he stabs down with the spear,
rises and slams down under a harder stab for his cast (Spear thrust), hangs its head when stunned,
goes down with him, and rears when they win. To bend, his legs are a thigh and a shin and his mail
a skirt on his hips and a chest on his spine, split at rings they already had, so they cost no
triangles; nor do the horse's jointed legs.

His fittings, the belt buckle, the helm's band, the spear's socket and the horse's browband, use
`trim`, which the client colours iron, silver or gold by star level (docs/viewer-spec.md section 4,
"Star levels"). His 2★ model is eomer-2.py, which imports this script and builds him with its
shield on his left arm (build()), and his 3★ model eomer-3.py.

    blender --background --factory-startup --python-exit-code 1 --python eomer.py [-- <out.glb>]

Coordinates are Blender's: z up, the model faces -Y, so his right hand is at -X.
"""

import math
import os
import sys
from itertools import pairwise

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from clips import tweened  # noqa: E402
from kit import (  # noqa: E402
    BOOTS,
    EYES,
    LEATHER,
    MOUNTED_BOOK_BUDGET,
    newell,
    STEEL,
    V,
    WOOD,
    bone,
    box,
    ellipse,
    finish,
    frame,
    loft,
    material,
    on_surface,
    part,
    reset,
    team_material,
    trim_material,
    tube,
    wind,
)
import mounts  # noqa: E402
from mounts import NECK as HORSE_NECK  # noqa: E402
from mounts import horse, turn_head  # noqa: E402
from rig import Rig, hold, joint  # noqa: E402

# Éomer's own colours (sRGB); the rest come from the kit.
COAT = 0xA8845A  # his horse, a dun
POINTS = 0x3B2F27  # the dun's dark mane, tail and lower legs
SKIN = 0xDDA684
HAIR = 0xB08A4A  # dark blond
STUBBLE = 0x8E6A4E  # the stubble on his jaw: his skin, darkened
SCALE = 0x4A4A44  # his dark scale armour
SHIELD_WOOD = 0x6B4A2E  # the dark wood of his shield's face
GILT = 0xC9A23A  # the gilt sunburst and horse heads painted and carved on it
PLUME = 0xE6E1D4  # the white horse-tail on his helm
BLAZE = 0xE6E1D4  # the white blaze down the horse's face, the same white
TUNIC = 0x5A6B44  # the green of Rohan, muted

M = {}  # materials by name, made once the scene is reset


def make_materials():
    M.update(
        team=team_material(),
        steel=material('steel', STEEL, roughness=0.5, metallic=0.1),
        mail=material('scale', SCALE, roughness=0.6, metallic=0.1),
        stubble=material('stubble', STUBBLE, roughness=0.9),
        skin=material('skin', SKIN, roughness=0.85),
        hair=material('hair', HAIR, roughness=0.9),
        plume=material('plume', PLUME, roughness=0.9),
        tunic=material('tunic', TUNIC, roughness=0.9),
        leather=material('leather', LEATHER, roughness=0.85),
        boots=material('boots', BOOTS, roughness=0.9),
        wood=material('wood', WOOD, roughness=0.85),
        eyes=material('eyes', EYES, roughness=0.6),
        # Fittings: the renderer recolours this iron, silver or gold by star level.
        trim=trim_material(),
    )


# Helpers -----------------------------------------------------------------------------------------


def nearest_on_polyline(points):
    """A function giving the point on the polyline through `points` nearest to a point."""
    points = [Vector(p) for p in points]

    def nearest(c):
        best = None
        for a, b in pairwise(points):
            ab = b - a
            t = max(0.0, min(1.0, (c - a).dot(ab) / ab.length_squared))
            q = a + t * ab
            if best is None or (c - q).length < (c - best).length:
                best = q
        return best

    return nearest


def bend(joints, radii, n=6, phase=0.0, side=None, flat_end=False):
    """Rings of n points round a bent line through `joints`, each square to the line there (to the
    bisector at a bend). A radius is a number, or (across, deep) for a flattened ring. `side` is the
    direction `across` points, kept square to the line; without it the first ring's is carried down
    the line without twisting. `flat_end` lays the last ring level, for a hoof on the ground."""
    joints = [Vector(j) for j in joints]
    rings, across = [], None
    for k, p in enumerate(joints):
        dirs = []
        if k > 0:
            dirs.append((p - joints[k - 1]).normalized())
        if k < len(joints) - 1:
            dirs.append((joints[k + 1] - p).normalized())
        axis = sum(dirs, Vector()).normalized()
        if flat_end and k == len(joints) - 1:
            axis = V(0, 0, math.copysign(1.0, axis.z))
        guide = Vector(side) if side is not None else across
        if guide is None:
            across, _ = frame(axis)
        else:
            across = (guide - guide.dot(axis) * axis).normalized()
        deep = axis.cross(across)
        r = radii[k]
        ra, rd = (r, r) if isinstance(r, (int, float)) else r
        ring = []
        for i in range(n):
            a = math.radians(phase) + math.tau * i / n
            ring.append(p + ra * math.cos(a) * across + rd * math.sin(a) * deep)
        rings.append(ring)
    return rings


def limb(name, joints, radii, mats, band_mats=None, n=6, phase=0.0, side=None, flat_end=False, cap=False,
         tip=None):
    """A faceted tube through `joints` (see bend()), open at the start, and at the end closed by a
    flat cap, drawn to a point at `tip`, or left open."""
    joints = [Vector(j) for j in joints]
    rings = bend(joints, radii, n, phase, side, flat_end)
    verts, faces, bands = loft(rings)
    face_mats = [band_mats[b] for b in bands] if band_mats else [0] * len(faces)
    faces = wind(verts, faces, inside=nearest_on_polyline(joints))
    last = (len(rings) - 1) * n
    ahead = joints[-1] - joints[-2]
    if cap:
        faces += wind(verts, [tuple(range(last, last + n))], outward=ahead)
        face_mats.append(face_mats[-1])
    if tip is not None:
        verts.append(Vector(tip))
        fan = [(last + i, last + (i + 1) % n, len(verts) - 1) for i in range(n)]
        faces += wind(verts, fan, inside=joints[-1] - 0.01 * ahead.normalized())
        face_mats += [face_mats[-1]] * n
    return part(name, verts, faces, mats, face_mats)


# Rider -------------------------------------------------------------------------------------------

LEAN = 6  # degrees his body above the saddle leans forward, into the charge
PIVOT = V(0, 0.05, 0.80)
LEANING = Matrix.Translation(PIVOT) @ Matrix.Rotation(math.radians(LEAN), 4, 'X') @ Matrix.Translation(-PIVOT)

# The mail shirt as a barrel of octagons: z, half-width, half-depth and centre y. It is in two
# pieces, which bend at the belt: the skirt and the belt on his hips, and the chest on his spine,
# from a ring inside the belt (WAIST) up to his neck.
TORSO = [
    (0.75, 0.165, 0.125, 0.06),  # in the saddle, round the hips
    (0.915, 0.17, 0.118, 0.05),  # belt, lower edge
    (0.965, 0.178, 0.122, 0.05),  # belt, upper edge
]
CHEST = [
    (0.925, 0.162, 0.11, 0.05),  # inside the belt
    (1.08, 0.205, 0.132, 0.04),  # chest
    (1.175, 0.20, 0.118, 0.05),  # shoulders
    (1.245, 0.072, 0.068, 0.06),  # neck
]
TORSO_BANDS = [0, 1]  # mail, then the belt
PELVIS, WAIST = V(0, 0.05, 0.80), V(0, 0.05, 0.94)


def torso():
    rings = [ellipse(0, cy, z, rx, ry, 8, 22.5) for z, rx, ry, cy in TORSO]
    verts, faces, bands = loft(rings)
    face_mats = [TORSO_BANDS[b] for b in bands]
    with bone('hips'):
        part('skirt', verts, faces, [M['mail'], M['leather']], face_mats, inside=lambda c: V(0, 0.05, c.z))
        axes = [V(0, -1, 0), V(1, 0, 0), V(0, 0, 1)]
        box('buckle', V(0, -0.072, 0.94), axes, (0.016, 0.04, 0.034), M['trim'], 0.8)
    rings = [ellipse(0, cy, z, rx, ry, 8, 22.5) for z, rx, ry, cy in CHEST]
    verts, faces, _ = loft(rings)
    with bone('spine'):
        part('chest', verts, faces, M['mail'], inside=lambda c: V(0, 0.05, c.z))
        # Rows of scales down his breast between the edges of his cloak, each lying proud of the
        # chest at its point, so the rows catch the light.
        for row, z in enumerate((1.07, 1.03, 0.99)):
            for k in range(4):
                x0, x1 = -0.1 + 0.05 * k, -0.05 + 0.05 * k
                a, b = V(x0, chest_front(x0, z) - 0.002, z), V(x1, chest_front(x1, z) - 0.002, z)
                xm = (x0 + x1) / 2
                tip = V(xm, chest_front(xm, z - 0.045) - 0.01, z - 0.045)
                part(f'scale-{row}-{k}', [a, b, tip], [(0, 1, 2)], M['mail'], outward=V(0, -1, 0))
    joint('pelvis', PELVIS)
    joint('waist', WAIST)


def chest_front(x, z):
    """The y of the front of his chest (CHEST, octagons with corners at 22.5 + 45k degrees) at x and
    z: its flat front face, or the face beside it."""
    for (z0, rx0, ry0, cy0), (z1, rx1, ry1, cy1) in zip(CHEST, CHEST[1:]):
        if z0 <= z <= z1:
            t = (z - z0) / (z1 - z0)
            rx, ry, cy = rx0 + t * (rx1 - rx0), ry0 + t * (ry1 - ry0), cy0 + t * (cy1 - cy0)
            c, s = math.cos(math.radians(67.5)), math.sin(math.radians(67.5))
            edge = c * rx  # the front face's half-width; beyond it, the face to 22.5 degrees from the side
            if abs(x) <= edge:
                return cy - s * ry
            f = (abs(x) - edge) / (s * rx - edge)
            return cy - (s + f * (c - s)) * ry
    raise ValueError(f'no chest at {z}')


# His legs astride the horse: thighs forward and down along the saddle, boots hanging straight.
HIP, KNEE, ANKLE = V(0.115, 0.03, 0.83), V(0.305, -0.11, 0.665), V(0.31, -0.025, 0.43)


KNEE_OVERLAP = 0.03  # how far the thigh runs on past the knee, and the shin starts above it


def rider_legs():
    # Each leg as it was built, through the hip, knee and ankle, but in two at the knee: the thigh
    # carried on past it along its band, the shin from above it, so the knee can bend.
    for s in (-1, 1):
        flip = V(s, 1, 1)
        side = 'l' if s > 0 else 'r'
        hip, knee, ankle = (Vector(p * flip) for p in (HIP, KNEE, ANKLE))
        rings = bend([hip, knee, ankle], [0.078, 0.062, 0.05], side=V(0, 1, 0))
        thigh = [rings[0], [p + KNEE_OVERLAP / (knee - hip).length * (p - q) for p, q in zip(rings[1], rings[0])]]
        shin = [[p + KNEE_OVERLAP / (knee - ankle).length * (p - q) for p, q in zip(rings[1], rings[2])], rings[2]]
        for name, rings_, line, mat in (('thigh', thigh, [hip, knee], 'tunic'), ('shin', shin, [knee, ankle], 'boots')):
            verts, faces, _ = loft(rings_)
            with bone(f'{name}_{side}'):
                part(f'{name}-{s}', verts, wind(verts, faces, inside=nearest_on_polyline(line)), M[mat])
        axes = [V(s * 0.25, -1, -0.1), V(1, 0, 0), V(0, 0, 1)]
        heel = ankle + V(0, -0.05, -0.03)
        with bone(f'foot_{side}'):
            box(f'foot-{s}', heel, axes, (0.08, 0.042, 0.04), M['boots'], 0.75)
        joint(f'hip_{side}', hip)
        joint(f'knee_{side}', knee)
        joint(f'ankle_{side}', ankle)
        joint(f'toe_{side}', heel + 0.08 * Vector(axes[0]).normalized())


# Arms: short sleeves of mail, the tunic at the elbow, leather bracers, big fists. The right hand
# holds the spear upright beside him; the left holds the reins over the withers.
R_SHOULDER, R_ELBOW = V(-0.225, 0.05, 1.15), V(-0.30, 0.06, 0.975)
R_WRIST, R_FIST = V(-0.305, -0.075, 0.99), V(-0.305, -0.128, 0.995)
L_SHOULDER, L_ELBOW = V(0.225, 0.05, 1.15), V(0.29, 0.03, 0.965)
L_WRIST, L_FIST = V(0.19, -0.085, 0.93), V(0.15, -0.13, 0.925)
SPEAR = V(-0.04, -0.3, 0.95).normalized()  # upright, leaning forward a little


def arm(side, shoulder, elbow, wrist, fist, fist_up):
    s = side[0]
    with bone(f'upper_arm_{s}'):
        tube(f'sleeve-{side}', shoulder, elbow, [(0, 0.078), (1.12, 0.064)], M['mail'])
    with bone(f'forearm_{s}'):
        forearm = [(-0.2, 0.058), (0.3, 0.068), (1.0, 0.06)]
        tube(f'forearm-{side}', elbow, wrist, forearm, [M['tunic'], M['leather']], [0, 1])
    ahead = (wrist - elbow).normalized()
    up = (Vector(fist_up) - Vector(fist_up).dot(ahead) * ahead).normalized()
    across = ahead.cross(up)
    with bone(f'hand_{s}'):
        box(f'fist-{side}', fist, [ahead, up, across], (0.046, 0.05, 0.05), M['skin'], 0.88)
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', elbow)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', fist)


def arms():
    arm('right', R_SHOULDER, R_ELBOW, R_WRIST, R_FIST, SPEAR)
    arm('left', L_SHOULDER, L_ELBOW, L_WRIST, L_FIST, V(0.3, -0.5, 0.8))


# Head --------------------------------------------------------------------------------------------

HEAD_Y = 0.03  # the centre of his head, front to back
NECK = V(0, 0.05, 1.25)


def head():
    with bone('head'):
        features()
        helm()
        plume()
        hair()
    joint('neck', NECK)
    joint('crown', HELM_TOP)


def features():
    # The back and sides of his head, under the helm; the face is a plate in front of it.
    rings = [ellipse(0, HEAD_Y + 0.005, z, 0.098, 0.1, 8, 22.5) for z in (1.24, 1.41)]
    verts, faces, _ = loft(rings)
    part('skull', verts, faces, M['hair'], inside=lambda c: V(0, HEAD_Y, c.z))

    # The face: a shallow pyramid of planes round the root of the nose, from under the helm's brim
    # round the cheekbones to the chin.
    rim = [
        V(-0.08, -0.074, 1.405), V(0.08, -0.074, 1.405), V(0.098, -0.042, 1.34), V(0.062, -0.077, 1.278),
        V(0, -0.096, 1.252), V(-0.062, -0.077, 1.278), V(-0.098, -0.042, 1.34),
    ]
    root = V(0, -0.113, 1.362)
    plate = [(rim[i], rim[(i + 1) % 7], root) for i in range(7)]
    part('face', rim + [root], [(i, (i + 1) % 7, 7) for i in range(7)], M['skin'], outward=V(0, -1, 0))

    # Eyes in the shade of the brim, laid just proud of the plate.
    for s in (-1, 1):
        corners = [(s * 0.02, 1.375), (s * 0.066, 1.38), (s * 0.045, 1.36)]
        verts = [V(x, on_surface(plate, x, z) - 0.005, z) for x, z in corners]
        part(f'eye-{s}', verts, [(0, 1, 2)], M['eyes'], outward=V(0, -1, 0))

    # A straight nose from under the brow to its tip.
    top, tip = V(0, -0.104, 1.398), V(0, -0.142, 1.33)
    left, right, under = V(-0.026, -0.108, 1.334), V(0.026, -0.108, 1.334), V(0, -0.116, 1.322)
    verts = [top, tip, left, right, under]
    part('nose', verts, [(0, 2, 1), (0, 1, 3), (2, 4, 1), (4, 3, 1)], M['skin'], inside=V(0, -0.08, 1.36))

    # Stern brows: a bar under the brim, lower in the middle.
    sections = [
        [V(x, -0.072, 1.414 + dz), V(x, -0.11, 1.398 + dz), V(x, -0.078, 1.384 + dz)]
        for x, dz in ((-0.088, 0.0), (0, -0.008), (0.088, 0.0))
    ]
    verts, faces, _ = loft(sections)
    faces += [(0, 1, 2), (6, 7, 8)]
    part('brows', verts, faces, M['hair'], inside=V(0, -0.06, 1.39))

    # Stubble along the jaw, just proud of it.
    upper = [V(-0.1, -0.036, 1.335), V(-0.066, -0.08, 1.285), V(0, -0.1, 1.262), V(0.066, -0.08, 1.285),
             V(0.1, -0.036, 1.335)]
    lower = [V(-0.09, -0.026, 1.28), V(-0.054, -0.07, 1.236), V(0, -0.09, 1.214), V(0.054, -0.07, 1.236),
             V(0.09, -0.026, 1.28)]
    verts, faces, _ = loft([upper, lower], closed=False)
    part('stubble', verts, faces, M['stubble'], inside=lambda c: V(0, 0.0, c.z + 0.02))


# A tall helm of eight facets, round-shouldered, on a brass band: z and radius from the brim up.
HELM = [(1.398, 0.124), (1.445, 0.124), (1.45, 0.113), (1.53, 0.105), (1.59, 0.066)]
HELM_TOP = V(0, HEAD_Y, 1.628)


def helm():
    rings = [ellipse(0, HEAD_Y, z, r, r, 8, 0) for z, r in HELM]
    verts, faces, bands = loft(rings)
    face_mats = [0 if b < 1 else 1 for b in bands]
    last = (len(HELM) - 1) * 8
    verts.append(HELM_TOP)
    faces += [(last + i, last + (i + 1) % 8, len(verts) - 1) for i in range(8)]
    face_mats += [1] * 8
    part('helm', verts, faces, [M['trim'], M['steel']], face_mats, inside=V(0, HEAD_Y, 1.42))

    # Broad cheek guards hanging from the brim down to his jaw, standing a little off his face.
    for s in (-1, 1):
        verts = [V(s * 0.126, -0.078, 1.402), V(s * 0.127, 0.062, 1.402), V(s * 0.124, 0.04, 1.29),
                 V(s * 0.114, -0.02, 1.25), V(s * 0.112, -0.074, 1.28)]
        part(f'cheek-guard-{s}', verts, [(0, 1, 2, 3, 4)], M['steel'], outward=V(s, 0, 0))

    # A neck guard flared out from the back of the brim.
    back = [math.radians(a) for a in (20, 55, 90, 125, 160)]
    brim = [V(0.124 * math.cos(a), HEAD_Y + 0.124 * math.sin(a), 1.402) for a in back]
    flare = [V(0.146 * math.cos(a), HEAD_Y + 0.156 * math.sin(a), 1.335) for a in back]
    verts, faces, _ = loft([brim, flare], closed=False)
    part('neck-guard', verts, faces, M['steel'], inside=V(0, HEAD_Y, 1.42))

    # The socket of trim the crest rises from, on the top of the helm.
    rings = [ellipse(0, HEAD_Y + 0.012, z, 0.024, 0.03, 4, 45) for z in (1.6, 1.64)]
    verts, faces, _ = loft(rings)
    faces.append((4, 5, 6, 7))
    part('crest-socket', verts, faces, M['trim'], inside=V(0, HEAD_Y + 0.012, 1.62))


def plume():
    # The long white horsehair crest springs up from its socket, arcs back over the top of the helm and
    # falls, broad and full, down his back to his shoulder blades, fraying into strands at its end.
    joints = [V(0, HEAD_Y + 0.012, 1.63), V(0, 0.095, 1.675), V(0, 0.175, 1.645), V(0.004, 0.235, 1.56),
              V(0.008, 0.265, 1.44), V(0.012, 0.28, 1.31), V(0.014, 0.28, 1.19)]
    radii = [(0.026, 0.024), (0.05, 0.045), (0.066, 0.058), (0.072, 0.062), (0.07, 0.058), (0.064, 0.05),
             (0.052, 0.04)]
    limb('plume', joints, radii, M['plume'], n=5, phase=90, side=V(1, 0, 0), tip=V(0.014, 0.27, 1.1))
    for k, x in enumerate((-0.048, 0.0, 0.048)):  # strands hanging from its frayed end
        top = V(0.014 + x, 0.3 - 0.012 * abs(x) / 0.048, 1.21)
        end = top + V(0.6 * x, -0.01, -0.13 - abs(x))
        part(f'plume-strand-{k}', [top + V(-0.018, 0, 0), top + V(0.018, 0, 0), end], [(0, 1, 2)], M['plume'],
             outward=V(0, 1, 0))


def hair():
    # Long dark-blond hair from under the helm down over his cloak, in locks.
    def level(z, rx, ry, cy, angles, zs=None):
        return [V(rx * math.cos(math.radians(a)), cy + ry * math.sin(math.radians(a)), zs[i] if zs else z)
                for i, a in enumerate(angles)]

    angles = [0, 45, 90, 135, 180]
    rows = [
        level(1.405, 0.118, 0.118, HEAD_Y, angles),
        level(1.27, 0.14, 0.165, 0.05, angles),
        level(0, 0.165, 0.25, 0.05, [15, 52, 90, 128, 165], [1.19, 1.14, 1.12, 1.14, 1.19]),
    ]
    verts, faces, _ = loft(rows, closed=False)
    # A lock hanging from the ends between each pair of points.
    start = (len(rows) - 1) * len(angles)
    for i in range(len(angles) - 1):
        mid = (verts[start + i] + verts[start + i + 1]) / 2
        verts.append(mid + 0.02 * V(mid.x, mid.y - 0.05, 0).normalized() - V(0, 0, 0.07))
        faces.append((start + i, start + i + 1, len(verts) - 1))
    part('hair', verts, faces, M['hair'], inside=lambda c: V(0, 0.0, c.z))


# Team colour: his cloak, a mantle over the shoulders and a cape down his back ---------------------


def mantle():
    with bone('spine'):
        shoulders()


def shoulders():
    neck_z = [1.245, 1.255, 1.265, 1.255, 1.245, 1.225, 1.215, 1.225]
    neck = ellipse(0, 0.055, 0, 0.112, 0.11, 8, 0, neck_z)
    dome = ellipse(0, 0.05, 0, 0.235, 0.17, 8, 0, [z - 0.04 for z in neck_z])
    shoulder_z = [1.13, 1.14, 1.15, 1.14, 1.13, 1.13, 1.125, 1.13]
    shoulder = ellipse(0, 0.05, 0, 0.31, 0.205, 8, 0, shoulder_z)
    hem = ellipse(0, 0.05, 0, 0.30, 0.195, 8, 0, [z - 0.05 for z in shoulder_z])
    verts, faces, _ = loft([hem, shoulder, dome, neck])
    part('mantle', verts, faces, M['team'], inside=V(0, 0.05, 1.05))


def cape():
    with bone('cape'):
        folds()
    # It hangs from his upper back, so it can stream out behind him.
    joint('cape_top', V(0, 0.2, 1.13))
    joint('cape_hem', V(0, 0.27, 0.83))


def folds():
    # Down his back to the saddle, narrow enough that the horse's quarters show round it from
    # behind. Each level: z at the middle and at the edges, half-width, half-depth, centre y, how
    # far short of the sides it stops (degrees) and how deep the folds are.
    levels = [
        (1.13, 1.13, 0.27, 0.20, 0.05, 30, 0.0),
        (0.97, 0.99, 0.23, 0.19, 0.06, 24, 0.02),
        (0.83, 0.86, 0.215, 0.20, 0.07, 20, 0.03),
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
    part('cape', verts, faces, M['team'], inside=lambda c: V(0, 0.05, c.z))


# A round shield of Rohan on his left arm, as his 2-star model's ----------------------------------

# Strapped on the outside of his left forearm, turned out to his left and tipped back by his lean,
# where the 2-star shield is (../units/eomer-2.py): built facing -y (forward) round the origin as one
# profile turned round its axis, from the back of the rim over its edge, then down the face to the
# boss: radius and y. The rim and boss are trim, the face dark wood, the back leather.
SHIELD_CENTRE = V(0.3075, -0.07, 0.975)
SHIELD_TURN = Matrix.Rotation(math.radians(45), 3, 'Z') @ Matrix.Rotation(math.radians(-LEAN), 3, 'X')
SHIELD_SIDES = 12
SHIELD_PROFILE = [
    (0.208, 0.016),  # the inner edge of the rim behind, round the leather back
    (0.24, 0.0),  # the outer edge
    (0.21, -0.02),  # the inner edge of the rim in front, where the face starts
    (0.056, -0.034),  # the foot of the boss
]
SHIELD_BANDS = [1, 1, 0]  # trim rim, behind and in front, and the face
BOSS = -0.09  # how far forward the boss's point stands
RAYS = 16  # the sunburst's rays, long and short by turns

# A horse's head in profile, facing +u with its ears up +v: the neck below, the throat, the chin, the
# long muzzle, the brow, an ear and the crest of the neck; and its triangles.
HORSE_HEAD = [(0.0, -0.035), (0.035, -0.012), (0.07, -0.02), (0.098, -0.016), (0.095, 0.0), (0.045, 0.028),
              (0.03, 0.032), (0.016, 0.052), (0.008, 0.03), (0.0, 0.02)]
HORSE_HEAD_FACES = [(0, 1, 9), (1, 8, 9), (1, 6, 8), (6, 7, 8), (1, 5, 6), (1, 2, 5), (2, 4, 5), (2, 3, 4)]


def face_y(r):
    """How far forward the shield's face is at radius r, between its rim and the foot of its boss."""
    (r0, y0), (r1, y1) = SHIELD_PROFILE[2], SHIELD_PROFILE[3]
    return y0 + (r - r0) * (y1 - y0) / (r1 - r0)


def shield():
    n = SHIELD_SIDES

    def ring(r, y):
        angles = (math.tau * (i + 0.5) / n for i in range(n))
        return [V(r * math.cos(a), y, r * math.sin(a)) for a in angles]

    M['shield'] = material('shield', SHIELD_WOOD, roughness=0.85)
    M['gilt'] = material('gilt', GILT, roughness=0.5, metallic=0.1)
    verts, faces, bands = loft([ring(r, y) for r, y in SHIELD_PROFILE])
    face_mats = [SHIELD_BANDS[b] for b in bands]
    apex, last = len(verts), (len(SHIELD_PROFILE) - 1) * n
    verts.append(V(0, BOSS, 0))
    faces += [(last + i, last + (i + 1) % n, apex) for i in range(n)]
    face_mats += [1] * n
    faces.append(tuple(reversed(range(n))))  # the leather back, wound to match the rim
    face_mats.append(2)
    if newell([verts[i] for i in faces[-2]]).y > 0:  # the boss's point must face forward
        faces = [tuple(reversed(f)) for f in faces]

    def placed(points):
        return [SHIELD_CENTRE + SHIELD_TURN @ v for v in points]

    outward = SHIELD_TURN @ V(0, -1, 0)
    with bone('forearm_l'):  # strapped on, it moves with the forearm
        part('shield', placed(verts), faces, [M['shield'], M['trim'], M['leather']], face_mats)
        # The gilt sunburst: rays from the foot of the boss towards the rim, long and short by turns,
        # laid just proud of the face.
        for k in range(RAYS):
            a = math.tau * k / RAYS + math.pi / 2
            half = math.pi / RAYS * 0.55
            reach = 0.2 if k % 2 == 0 else 0.15
            base = [V(0.06 * math.cos(a + d), face_y(0.06) - 0.003, 0.06 * math.sin(a + d)) for d in (-half, half)]
            tip = V(reach * math.cos(a), face_y(reach) - 0.003, reach * math.sin(a))
            part(f'shield-ray-{k}', placed(base + [tip]), [(0, 1, 2)], M['gilt'], outward=outward)
        # Two carved horse heads on the shoulders of the shield, either side of its top, facing out
        # from each other, their ears up and their muzzles out past the rim.
        for s in (-1, 1):
            a = math.radians(90 - s * 25)
            u, v = V(s, 0, 0), V(0, 0, 1)
            root = 0.2 * V(math.cos(a), 0, math.sin(a)) + V(0, -0.028, -0.02)
            head = [root + 1.3 * (p * u + q * v) for p, q in HORSE_HEAD]
            part(f'shield-horse-{s}', placed(head), HORSE_HEAD_FACES, M['gilt'], outward=outward)


# His horse's mane, braided ------------------------------------------------------------------------

PLAITS = 7  # along the crest of the neck, from behind the poll to the withers


def neck_at(t):
    """The crest and throat of the horse's neck (mounts.NECK, unturned) a share t of the way from the
    poll to the withers, and its half-width there."""
    rows = list(reversed(HORSE_NECK))
    f = t * (len(rows) - 1)
    i = min(int(f), len(rows) - 2)
    k = f - i
    (c0, t0, h0), (c1, t1, h1) = rows[i], rows[i + 1]
    crest = V(0, c0[0] + k * (c1[0] - c0[0]), c0[1] + k * (c1[1] - c0[1]))
    throat = V(0, t0[0] + k * (t1[0] - t0[0]), t0[1] + k * (t1[1] - t0[1]))
    return crest, throat, h0 + k * (h1 - h0)


def braided_mane(turn):
    # The loose crest of mane comes off, and a row of plaits takes its place, each standing up from
    # the crest and hanging down the right side of the neck, beaded where it is woven.
    bpy.data.objects.remove(bpy.data.objects['horse-mane'])
    before = set(bpy.context.scene.objects)
    with bone('mount_neck'):
        for k in range(PLAITS):
            crest, throat, half = neck_at(0.07 + 0.86 * k / (PLAITS - 1))

            def side(f, out=0.022):
                return crest.lerp(throat, f) - V(0.9 * half * min(f / 0.3, 1.0) + out, 0, 0)

            points = [crest + V(-0.012, 0, 0.026), side(0.12), side(0.26), side(0.38)]
            limb(f'plait-{k}', points, [0.014, 0.026, 0.013, 0.024], mounts.M['horsehair'], n=3, phase=90,
                 tip=side(0.5, 0.016))
    turn_head(set(bpy.context.scene.objects) - before, turn)


# Spear and reins, made after he leans ---------------------------------------------------------------


def spear():
    with bone('hand_r'):
        point, u = spear_parts()
    # Held by the grip, its point up the shaft and the flat of its head across.
    hold('r', LEANING @ R_FIST, point, point + 0.1 * u)


def spear_parts():
    grip = LEANING @ R_FIST
    along = SPEAR
    butt, top = grip - 0.46 * along, grip + 0.7 * along
    tube('shaft', butt, top, [(0, 0.019), (1, 0.017)], M['wood'])
    # A steel spike at the butt.
    ring = [butt + p for p in (0.02 * v for v in (V(1, 0, 0), V(0, 1, 0), V(-1, 0, 0), V(0, -1, 0)))]
    verts = ring + [butt - 0.06 * along]
    part('butt', verts, [(i, (i + 1) % 4, 4) for i in range(4)], M['steel'], inside=butt + 0.01 * along)
    # A long leaf-shaped head on a socket.
    u, v = frame(along)
    stations = [(0.0, 0.022, 0.022), (0.05, 0.02, 0.02), (0.1, 0.05, 0.022), (0.2, 0.034, 0.016)]
    rings = []
    for t, wide, thick in stations:
        c = top + t * along
        rings.append([c + wide * u, c + thick * v, c - wide * u, c - thick * v])
    verts, faces, bands = loft(rings)
    point, last = top + 0.3 * along, (len(rings) - 1) * 4
    verts.append(point)
    faces += [(last + i, last + (i + 1) % 4, len(verts) - 1) for i in range(4)]
    face_mats = [0 if b == 0 else 1 for b in bands] + [1] * 4
    part('spearhead', verts, faces, [M['trim'], M['steel']], face_mats, inside=nearest_on_polyline([top, point]))
    return point, u


def reins(mount):
    # From the bits to his hand, by way of points beside the neck: each end follows what it is
    # held by, the bit the horse's head and the other end his hand, and the middle the neck.
    hand = LEANING @ L_FIST
    for s, bit in zip((-1, 1), mount.bits):
        mid = mount.turned(V(s * 0.125, -0.52, 0.92))
        held = hand + V(-s * 0.012, 0.0, -0.01)
        path = [bit, mid, held]
        width = V(0, 0, 0.012)
        verts = [p + width for p in path] + [p - width for p in path]
        faces = [(0, 1, 4, 3), (1, 2, 5, 4)]

        def end(p, bit=bit, held=held):
            return 'mount_head' if (p - bit).length < 0.02 else 'hand_l' if (p - held).length < 0.02 else None

        with bone('mount_neck', follows=end):
            part(f'rein-{s}', verts, faces, M['leather'], outward=V(s, 0, 0))


# His clips (../clips.py), the library's mounted ones: the horse on its own bones and he riding it.
# The victory's rear takes 1.0 s rather than the style's 1.2, so the horse is down and standing by
# the time the fight's playback stops, 1 s after the end.
CLIPS = tweened({
    'idle': ('saddle', {}),
    'move': ('gallop', {}),
    'attack': ('spear', {}),
    'cast': ('spear', {}),
    'stun': ('reel', {}),
    'death': ('fall', {}),
    'victory': ('rear', {'seconds': 1.0}),
})


def build(shield=None):
    """Makes him and his horse in a fresh scene, every part bound to its bone and the joints marked,
    and returns the rig to finish() them with. His 2★ model (eomer-2.py) passes its shield as
    `shield`, a function that makes it on his left arm, before he leans."""
    reset()
    make_materials()
    mount = horse(COAT, POINTS, blaze=BLAZE, stripe=True, tack='saddle-cloth', raised='left', turn=20, rigged=True)
    braided_mane(mount.turn)
    rider_legs()
    fixed = set(bpy.context.scene.objects)
    torso()
    arms()
    if shield is not None:
        shield()
    head()
    mantle()
    cape()
    for obj in bpy.context.scene.objects:
        if obj not in fixed:
            obj.data.transform(LEANING)
    spear()
    reins(mount)
    return Rig(kind='mounted', mount=mount.rig, bones={'cape': ('spine', 'cape_top', 'cape_hem')}, clips=CLIPS)


def main():
    finish('eomer', budget=MOUNTED_BOOK_BUDGET, rig=build(shield=shield))


if __name__ == '__main__':
    main()
