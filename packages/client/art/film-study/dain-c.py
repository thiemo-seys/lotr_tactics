"""Dáin, film-look study, design c: On his war boar (designs.json), a 3★ fit.

Design a's Dáin (dain-a.py: his red crest, his red beard with its braided, upturned tusks, his heavy
plate and his war hammer) riding an armoured war boar into battle. The boar is built here, by boar(),
as its own mount, the way ../units/sharku.py builds its warg: big, deep-chested and short-legged,
higher at the shoulders than at the rump, in a dark brown hide with a crest of black bristles down
its neck and back; a heavy wedge of a head carried low, its flat snout thrust forward and two pale
tusks curving up out of its jaw; small ears laid back. Its armour: an iron plate over its brow and
down its snout with a spike on the brow, and an iron peytral across its breast with a gold rim. Over
its back, under the saddle, a cloth in the team colour hangs down both flanks. Dáin sits upright on
it, his hammer raised in his right fist, a rein in his left, the tabard of his hauberk hanging over
the boar's withers in front of him.

This makes him look like a Rider (designs.json, `clash`): a class change or a 3★ look. Tagged
`star`, so it is built to the mounted 3★ budget.

He and the boar are rigged as one, as Sharku and his warg are: the boar has bones of its own
(mount_..., its legs each three parts that overlap where they bend, by ../mounts.py's jointed_leg())
and his hips hang from its body. His head, beard and braids are design a's, built where he stands
and lifted into the saddle. His clips are the library's mounted ones: the boar breathing, galloping,
tossing its head as he cuts down with the hammer, and for his cast a leap that comes down in a slam.

    blender --background --factory-startup --python-exit-code 1 --python dain-c.py [-- <out.glb>]

Coordinates are Blender's: z up, the model faces -Y, so his right hand is at -X.
"""

import importlib.util
import math
import os
import sys
from itertools import pairwise

import bpy
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..'))
from clips import hanging, tweened  # noqa: E402
from kit import (  # noqa: E402
    MOUNTED_BOOK_BUDGET,
    V,
    bent_tube,
    bone,
    box,
    cone,
    finish,
    loft,
    material,
    nearest_on_polyline,
    part,
    path_rings,
    reset,
    tube,
    wind,
)
from mounts import jointed_leg, mount_rig  # noqa: E402
from rig import Rig, hold, joint  # noqa: E402

# Design a, for his head, beard, braids, plate and materials.
_spec = importlib.util.spec_from_file_location('dain_a', os.path.join(HERE, 'dain-a.py'))
A = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(A)
M = A.M

# The boar's colours (sRGB).
HIDE = 0x4A3A2E  # dark brown
BRISTLE = 0x221C18  # its crest of bristles, near black
SNOUT = 0x6A4A42  # the flat of its snout
TUSK = 0xDCD2B8  # ivory
IRON = 0x5A5F66  # its armour


def make_materials():
    A.make_materials()
    M.update(
        hide=material('hide', HIDE, roughness=0.95),
        bristle=material('bristle', BRISTLE, roughness=0.95),
        snout=material('snout', SNOUT, roughness=0.8),
        tusk=material('tusk', TUSK, roughness=0.6),
        barding=material('barding', IRON, roughness=0.5, metallic=0.12),
    )


def new_objects(before):
    return [o for o in bpy.context.scene.objects if o not in before]


def tufts(name, spikes, mats, tuft_mats=None):
    """Tufts of bristle or spikes, as Sharku's: each a three-sided point from a triangle of three
    points on a surface, which it hides, out to a tip. `spikes` are (base, tip)."""
    verts, faces, face_mats = [], [], []
    for k, (base, tip) in enumerate(spikes):
        first = len(verts)
        base = [Vector(p) for p in base]
        verts += base + [Vector(tip)]
        inside = (sum(base, Vector()) / 3).lerp(Vector(tip), 0.02)
        sides = [(first + i, first + (i + 1) % 3, first + 3) for i in range(3)]
        faces += wind(verts, sides, inside=inside)
        face_mats += [tuft_mats[k] if tuft_mats else 0] * 3
    return part(name, verts, faces, mats, face_mats)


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


# The boar -----------------------------------------------------------------------------------------
#
# Big, deep and short-legged, higher at the shoulders than at the rump, nose to tail inside the hex.
# It faces -Y, so its left is +X.

C8 = math.cos(math.pi / 8)


def ring8(y, top, bottom, half, k_top=1.0, k_bottom=1.0, grow=0.0):
    """Eight points round the body at y, flat on top and underneath, the first on its left (+X) side
    just above the middle; `grow` moves them all out, for cloth laid on it. Sharku's warg's."""
    cz = (top + bottom) / 2
    rz = (top - bottom) / 2 / C8 + grow
    rx = half / C8 + grow
    ring = []
    for i in range(8):
        a = math.radians(22.5 + 45 * i)
        s = math.sin(a)
        k = k_top if s > 0.7 else k_bottom if s < -0.7 else 1.0
        ring.append(V(k * rx * math.cos(a), y, cz + rz * s))
    return ring


# The body in rings across it, from the breast to the rump: y, the top (the line of the back), the
# bottom (the chest and belly), the half-width, and how wide the top and bottom facets are.
BODY = [
    (-0.44, 0.6, 0.29, 0.18, 0.7, 0.6),  # the breast
    (-0.31, 0.75, 0.23, 0.27, 0.6, 0.6),  # the shoulders, a hump, the chest deep
    (-0.08, 0.72, 0.23, 0.295, 0.85, 0.75),  # the ribs, a barrel
    (0.14, 0.67, 0.25, 0.285, 0.9, 0.75),  # the belly
    (0.32, 0.63, 0.29, 0.25, 0.85, 0.7),  # the haunches
    (0.45, 0.57, 0.33, 0.165, 0.7, 0.6),  # the rump
]
BREAST, RUMP = V(0, -0.49, 0.45), V(0, 0.5, 0.45)


def body_row(y):
    for a, b in pairwise(BODY):
        if a[0] <= y <= b[0]:
            t = (y - a[0]) / (b[0] - a[0])
            return tuple(p + t * (q - p) for p, q in zip(a, b))
    raise ValueError(f'no body at y = {y}')


def boar_body():
    rings = [ring8(*row) for row in BODY]
    verts, faces, _ = loft(rings)

    def inside(c):
        y = min(max(c.y, BODY[0][0]), BODY[-1][0])
        row = body_row(y)
        return V(0, y, (row[1] + row[2]) / 2)

    faces = wind(verts, faces, inside=inside)
    front, back, last = len(verts), len(verts) + 1, (len(rings) - 1) * 8
    verts += [BREAST, RUMP]
    faces += wind(verts, [(i, (i + 1) % 8, front) for i in range(8)], inside=V(0, BODY[0][0] + 0.02, 0.41))
    faces += wind(verts, [(last + i, last + (i + 1) % 8, back) for i in range(8)],
                  inside=V(0, BODY[-1][0] - 0.02, 0.41))
    part('boar-body', verts, faces, M['hide'])


# The neck: the crest (y, z), the throat (y, z) and the half-width, from inside the body to the back
# of the skull: short and thick, carrying the head low.
NECK = [
    ((-0.31, 0.74), (-0.42, 0.3), 0.22),
    ((-0.47, 0.69), (-0.55, 0.31), 0.2),
    ((-0.58, 0.63), (-0.63, 0.33), 0.17),
]


def neck_ring(crest, throat, half):
    c, t = V(0, *crest), V(0, *throat)
    upper, lower = c.lerp(t, 0.3), c.lerp(t, 0.72)
    side = V(1, 0, 0)
    return [c, upper + 0.9 * half * side, lower + 0.8 * half * side, t, lower - 0.8 * half * side,
            upper - 0.9 * half * side]


def neck_centre(k):
    crest, throat, _ = NECK[k]
    return (V(0, *crest) + V(0, *throat)) / 2


def boar_neck():
    verts, faces, _ = loft([neck_ring(*row) for row in NECK])
    inside = nearest_on_polyline([neck_centre(k) for k in range(len(NECK))])
    part('boar-neck', verts, faces, M['hide'], inside=inside)


# The head, a heavy wedge carried low, from the back of the skull to the flat of the snout. Each
# section: t along it, how high the ridge stands above the line and how far below it the jaw-line is,
# and the half-width at the brow and at the jaw-line.
SKULL_BACK, SNOUT_END = V(0, -0.57, 0.51), V(0, -0.85, 0.29)
ALONG = SNOUT_END - SKULL_BACK
FORE = ALONG.normalized()
SIDE = V(1, 0, 0)
UP = FORE.cross(SIDE)
HEAD = [
    (0.0, 0.14, 0.15, 0.15, 0.17),
    (0.35, 0.105, 0.115, 0.13, 0.14),  # the eyes
    (0.7, 0.072, 0.08, 0.088, 0.1),
    (1.0, 0.07, 0.064, 0.082, 0.082),  # the snout's flat end
]


def hp(t, up, side):
    return SKULL_BACK + t * ALONG + up * UP + side * SIDE


def head_ring(t, above, below, brow, cheek):
    return [hp(t, above, 0), hp(t, 0.5 * above, brow), hp(t, -0.45 * below, cheek), hp(t, -below, 0),
            hp(t, -0.45 * below, -cheek), hp(t, 0.5 * above, -brow)]


def boar_head():
    rings = [head_ring(*row) for row in HEAD]
    verts, faces, _ = loft(rings)
    faces = wind(verts, faces, inside=nearest_on_polyline([SKULL_BACK, SNOUT_END]))
    face_mats = [0] * len(faces)
    last = (len(rings) - 1) * 6
    faces += wind(verts, [tuple(range(last, last + 6))], outward=FORE)  # the flat of the snout
    face_mats.append(1)
    part('boar-head', verts, faces, [M['hide'], M['snout']], face_mats)

    # Tusks, curving up and back out of the jaw either side of the snout.
    for s in (-1, 1):
        root = hp(0.76, -0.045, s * 0.085)
        points = [root, root + 0.045 * FORE + s * 0.045 * SIDE + 0.035 * UP,
                  root + 0.035 * FORE + s * 0.08 * SIDE + 0.13 * UP]
        bent_tube(f'tusk-{s}', points, [0.03, 0.025, 0.017], M['tusk'], n=3, phase=90,
                  end=root - 0.025 * FORE + s * 0.085 * SIDE + 0.22 * UP)

    # Small ears, laid back.
    spikes = []
    for s in (-1, 1):
        root = hp(0.08, 0.115, s * 0.1)
        base = [root + 0.04 * FORE, root - 0.03 * FORE + s * 0.04 * SIDE, root - 0.03 * FORE - s * 0.03 * SIDE]
        spikes.append((base, root - 0.11 * FORE + 0.06 * UP + s * 0.08 * SIDE))
    tufts('boar-ears', spikes, M['hide'])

    # Small dark eyes under the brow plate.
    for s in (-1, 1):
        c = hp(0.36, 0.04, s * 0.132)
        verts = [c + 0.02 * FORE, c - 0.02 * FORE + 0.012 * UP, c - 0.02 * FORE - 0.012 * UP]
        part(f'boar-eye-{s}', verts, [(0, 1, 2)], M['eyes'], outward=SIDE * s)


def chanfron():
    """An iron plate over the boar's brow and down its snout, standing off the hide, with a spike on
    the brow."""
    rows = []
    for t, lift in ((0.05, 0.02), (0.4, 0.02), (0.82, 0.015)):
        _, above, _, brow, _ = head_row(t)
        rows.append([hp(t, 0.5 * above + lift, 1.06 * brow), hp(t, above + lift, 0),
                     hp(t, 0.5 * above + lift, -1.06 * brow)])
    verts, faces, _ = loft(rows, closed=False)
    part('chanfron', verts, faces, M['barding'], inside=lambda c: SKULL_BACK + (c - SKULL_BACK).dot(FORE) * FORE)
    brow = hp(0.25, HEAD[1][1] + 0.03, 0)
    cone('chanfron-spike', brow - 0.01 * UP, brow + 0.11 * UP - 0.05 * FORE, 0.03, M['trim'], n=4, phase=45, back=None)


def head_row(t):
    for a, b in pairwise(HEAD):
        if a[0] <= t <= b[0]:
            f = (t - a[0]) / (b[0] - a[0])
            return tuple(p + f * (q - p) for p, q in zip(a, b))
    raise ValueError(f'no head at t = {t}')


def bristles():
    """A crest of black bristles down the top of its neck and along its back to the saddle."""
    crest = [hp(0.06, 0.14, 0), V(0, *NECK[2][0]), V(0, *NECK[1][0]), V(0, -0.33, 0.75)]
    spikes = []
    for f, h in ((0.3, 0.07), (1.0, 0.1), (1.7, 0.12), (2.5, 0.1)):
        i = min(int(f), len(crest) - 2)
        c = crest[i].lerp(crest[i + 1], f - i)
        back = (crest[i + 1] - crest[i]).normalized()
        up = SIDE.cross(back)
        if up.z < 0:
            up = -up
        base = [c + 0.05 * SIDE + 0.03 * back, c - 0.05 * SIDE + 0.03 * back, c - 0.07 * back]
        spikes.append((base, c + h * up + 0.06 * back))
    tufts('boar-bristles', spikes, M['bristle'])


def peytral():
    """An iron plate across the boar's breast, below its neck, rimmed in gold: a band round the front
    of the body and the neck's root."""
    rows = []
    for y, grow in ((-0.43, 0.02), (-0.33, 0.02)):
        ring = ring8(*body_row(y), grow=grow)
        rows.append([ring[i] for i in (3, 4, 5, 6, 7, 0)])  # round its sides and under its breast
    verts, faces, _ = loft(rows, closed=False)
    face_mats = [0] * len(faces)
    part('peytral', verts, faces, [M['barding']], face_mats, inside=lambda c: V(0, c.y, 0.42))


TAIL = [V(0, 0.49, 0.52), V(0, 0.57, 0.48), V(0.01, 0.61, 0.39)]
TAIL_END = V(0.015, 0.63, 0.31)


def boar_tail():
    bent_tube('boar-tail', TAIL, [0.032, 0.024, 0.017], M['bristle'], n=3, phase=90, end=TAIL_END)


# Legs, from inside the body to the hoof: the shoulder or hip, the elbow or stifle, the wrist or hock
# and the pastern; short and stout.
FORELEG = [V(0, -0.3, 0.44), V(0.01, -0.26, 0.25), V(0.01, -0.3, 0.1), V(0.015, -0.32, 0.035)]
HINDLEG = [V(0, 0.31, 0.46), V(0.02, 0.21, 0.28), V(0.015, 0.37, 0.12), V(0.015, 0.35, 0.035)]
FORE_RADII = [(0.1, 0.118), (0.07, 0.078), (0.05, 0.056), (0.05, 0.054)]
HIND_RADII = [(0.112, 0.134), (0.078, 0.09), (0.052, 0.058), (0.05, 0.054)]
LEGS = [
    ('fore-right', FORELEG, FORE_RADII, -0.17, 0.0),
    ('fore-left', FORELEG, FORE_RADII, 0.17, -0.05),
    ('hind-right', HINDLEG, HIND_RADII, -0.16, 0.02),
    ('hind-left', HINDLEG, HIND_RADII, 0.16, -0.02),
]


def boar_legs():
    chains = {}
    for name, joints, radii, x, ahead in LEGS:
        s = 1 if x > 0 else -1
        leg = f'{name.split("-")[0]}_{"l" if s > 0 else "r"}'
        points = [V(x + s * j.x, j.y + ahead, j.z) for j in joints]
        rings = path_rings(points, radii, 5, 90, SIDE)
        upper, lower, foot = chains[leg] = jointed_leg(f'boar-{name}', leg, points, rings, [M['hide']], [0, 0, 0])
        hoof = points[-1]
        axes = [V(0, -1, 0), V(1, 0, 0), V(0, 0, 1)]
        with bone(foot):
            box(f'boar-hoof-{name}', V(hoof.x, hoof.y - 0.02, 0.03), axes, (0.072, 0.056, 0.03), M['bristle'], 0.7)
    return chains


CLOTH_GAP = 0.016


def saddle_cloth():
    """The cloth over the boar's back under the saddle, in the team colour, from its withers over its
    loins and its rump, hanging down its flanks to a straight hem: seen from the sides and, over the
    rump, from behind."""
    rows = []
    for y, drop in ((-0.26, 0.05), (-0.06, 0.08), (0.14, 0.09), (0.32, 0.08), (0.44, 0.04)):
        ring = ring8(*body_row(y), grow=CLOTH_GAP)
        across = [ring[i] for i in (7, 0, 1, 2, 3, 4)]
        left, right = across[0], across[-1]
        rows.append([left - V(0, 0, drop)] + across + [right - V(0, 0, drop)])
    verts, faces, _ = loft(rows, closed=False)
    part('saddle-cloth', verts, faces, M['team'], inside=lambda c: V(0, c.y, 0.42))


def saddle():
    """A deep leather saddle on the cloth: the seat, and a high cantle behind him."""
    top = ring8(*body_row(SEAT_Y), grow=CLOTH_GAP)
    seat = (top[1] + top[2]) / 2
    box('saddle', seat + V(0, 0.02, 0.012), [V(0, 0, 1), V(1, 0, 0), V(0, 1, 0)], (0.02, 0.17, 0.2), M['leather'])
    box('cantle', seat + V(0, 0.2, 0.08), [V(0, 1, 0), V(1, 0, 0), V(0, 0, 1)], (0.025, 0.15, 0.08), M['leather'], 0.8)
    return seat


BOAR_BONES = {
    'mount_body': ('root', 'mount_middle', 'mount_breast'),
    'mount_neck': ('mount_body', 'mount_neck_root', 'mount_poll'),
    'mount_head': ('mount_neck', 'mount_poll', 'mount_nose'),
    'mount_tail': ('mount_body', 'mount_dock', 'mount_tail_end'),
}
BOAR_BENDS = {'fore_l': V(0, 1, 0), 'fore_r': V(0, 1, 0), 'hind_l': V(0, -1, 0), 'hind_r': V(0, -1, 0)}
SEAT_Y = 0.02


def boar():
    """Builds the boar, armoured, with its cloth and saddle, its parts on its own bones; returns
    where its rider sits and its rig."""
    with bone('mount_body'):
        boar_body()
        peytral()
        saddle_cloth()
        seat = saddle()
    with bone('mount_neck'):
        boar_neck()
        bristles()
    with bone('mount_head'):
        boar_head()
        chanfron()
    joint('mount_neck_root', V(0, -0.35, 0.52))
    joint('mount_poll', SKULL_BACK)
    joint('mount_nose', SNOUT_END)
    chains = boar_legs()
    with bone('mount_tail'):
        boar_tail()
    joint('mount_middle', V(0, 0.0, 0.48))
    joint('mount_breast', BREAST)
    joint('mount_dock', TAIL[0])
    joint('mount_tail_end', TAIL_END)
    return seat, mount_rig(chains, bones=BOAR_BONES, bends=BOAR_BENDS)


# Dáin, in the saddle ------------------------------------------------------------------------------
#
# His upper body is design a's, built where it stands (its hips at STAND) and lifted into the saddle
# (seated()), leaning forward a little; his legs are built astride the boar.

STAND = 0.31  # the height of design a's body that sits on the saddle
LEAN = 6  # degrees he leans forward from his hips
RIDER = 0.8  # how big he is drawn on the boar, so the boar reads as big and he as its rider


def seated(seat):
    """The move from where design a's body stands to where it sits, at `seat` on the saddle."""
    pivot = V(0, 0, STAND)
    tip = Matrix.Rotation(math.radians(LEAN), 4, 'X')
    size = Matrix.Scale(RIDER, 4)
    return Matrix.Translation(seat + V(0, 0.01, 0.01)) @ size @ tip @ Matrix.Translation(-pivot)


# His hauberk in the saddle, in the frame he stands in: the ring round his hips on the saddle, the
# belt, and design a's breastplate above; the tabard hangs from the belt over the boar's withers.
TORSO = [
    (0.3, 0.265, 0.225, 0.0),  # round his hips, in the saddle
    (0.43, 0.282, 0.24, -0.005),  # belt, lower edge
    (0.5, 0.29, 0.248, -0.005),  # belt, upper edge
]
TABARD = (4, 5, 6)  # the faces round his front under the belt


def torso():
    rings = A.barrel(TORSO)
    verts, faces, bands = loft(rings)
    face_mats = [1 if b == 1 else 2 if i % 8 in TABARD else 0 for i, b in enumerate(bands)]
    # The tabard hangs below his hips over the boar's withers, longest in the middle.
    first = len(verts)
    for k, drop in enumerate((0.08, 0.16, 0.16, 0.08)):
        p = rings[0][4 + k]
        verts.append(V(1.05 * p.x, 1.1 * p.y - 0.02, p.z - drop))
    for k in range(3):
        faces.append((4 + k, 5 + k, first + k + 1, first + k))
        face_mats.append(2)
    with bone('hips'):
        part('skirt', verts, faces, [M['mail'], M['leather'], M['team']], face_mats,
             inside=lambda c: V(0, 0, max(c.z, 0.25)))
    verts, faces, _ = loft(A.barrel(A.CHEST))
    with bone('spine'):
        part('breastplate', verts, faces, M['plate'], inside=lambda c: V(0, 0, c.z))
    joint('pelvis', V(0, 0, 0.33))
    joint('waist', V(0, 0.15, 0.465))


# His arms, in the frame he stands in: the hammer raised in his right fist, a rein in his left.
UPPER_ARM, FOREARM = 0.22, 0.3
R_SHOULDER, L_SHOULDER = V(-0.30, 0.02, 0.64), V(0.30, 0.02, 0.64)
HAMMER_FIST = V(-0.42, -0.2, 0.78)
HAFT = V(-0.18, 0.06, 1.0).normalized()  # up from his fist, leaning out and back a little
FACE_OUT = V(-1.0, -0.25, 0.0)
HEAD_AT, BUTT_AT = 0.42, -0.16
REIN_FIST = V(0.16, -0.36, 0.42)


def arm(side, shoulder, fist, pole, grip):
    s = side[0]
    reach = (fist - shoulder).normalized()
    elbow = bend(shoulder, fist - 0.05 * reach, UPPER_ARM, FOREARM, pole)
    wrist = fist - 0.05 * (fist - elbow).normalized()
    with bone(f'upper_arm_{s}'):
        bent_tube(f'sleeve-{side}', [shoulder, shoulder.lerp(elbow, 1.12)], [0.104, 0.084], M['mail'], end='cap')
        A.pauldron(side, shoulder)
    with bone(f'forearm_{s}'):
        forearm = [(-0.2, 0.072), (0.3, 0.09), (1.0, 0.08)]
        tube(f'forearm-{side}', elbow, wrist, forearm, [M['mail'], M['plate']], [0, 1])
    ahead = (fist - elbow).normalized()
    along = Vector(grip).normalized()
    up = (along - along.dot(ahead) * ahead).normalized()
    with bone(f'hand_{s}'):
        box(f'fist-{side}', fist, [ahead, up, ahead.cross(up)], (0.056, 0.06, 0.062), M['skin'], 0.88)
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', elbow)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', fist)


def hammer():
    along = HAFT
    out = (FACE_OUT - FACE_OUT.dot(along) * along).normalized()
    depth = along.cross(out)
    fist = HAMMER_FIST
    with bone('hand_r'):
        butt, top = fist + BUTT_AT * along, fist + (HEAD_AT + 0.08) * along
        tube('haft', butt, top, [(0, 0.03), (1, 0.027)], M['wood'])
        tube('butt', butt - 0.035 * along, butt + 0.05 * along, [(0, 0.04), (1, 0.036)], M['trim'], n=4, phase=45)
        centre = fist + HEAD_AT * along
        A.block('socket', centre - 0.08 * along, centre + 0.08 * along, out, depth, (0.05, 0.048), (0.05, 0.048),
                M['trim'])
        A.block('hammer', centre + 0.045 * out, centre + 0.2 * out, along, depth, (0.075, 0.07), (0.088, 0.082),
                M['steel'])
        A.block('back-hammer', centre - 0.045 * out, centre - 0.15 * out, along, depth, (0.068, 0.064),
                (0.076, 0.07), M['steel'])
    arm('right', R_SHOULDER, fist, R_SHOULDER + V(-0.3, 0.1, -0.2), along)
    hold('r', fist, centre, centre + 0.1 * out)


def rein_arm():
    arm('left', L_SHOULDER, REIN_FIST, L_SHOULDER + V(0.3, 0.1, -0.2), V(0, -0.3, 1))


def rein(held, knot):
    """A leather rein from his fist down to a ring on the peytral at the boar's chest: the end in his
    fist follows it, the rest the boar's neck."""
    width = V(0, 0, 0.013)
    path = [held, (held + knot) / 2 + V(0, -0.02, 0.02), knot]
    verts = [p + width for p in path] + [p - width for p in path]
    with bone('mount_neck', follows=lambda p: 'hand_l' if (p - held).length < 0.02 else None):
        part('rein', verts, [(0, 1, 4, 3), (1, 2, 5, 4)], M['leather'], outward=V(1, 0, 0))


# His legs astride the boar: thighs forward and out over the cloth, knees gripping, feet tucked back,
# in the model's frame from the seat.
HIP, KNEE, ANKLE = V(0.1, 0.03, 0.035), V(0.33, -0.12, -0.1), V(0.36, 0.04, -0.27)


def legs(seat):
    for s in (-1, 1):
        flip = V(s, 1, 1)
        side = 'l' if s > 0 else 'r'
        hip, knee, ankle = (seat + Vector(p * flip) for p in (HIP, KNEE, ANKLE))
        with bone(f'thigh_{side}'):
            tube(f'thigh-{s}', hip, knee, [(-0.1, 0.078), (1.1, 0.065)], M['cloth'])
        with bone(f'shin_{side}'):
            tube(f'shin-{s}', knee, ankle, [(-0.1, 0.068), (1.1, 0.06)], M['plate'])
        axes = [V(s * 0.1, -1, -0.3), V(1, 0, 0), V(0, 0, 1)]
        heel = ankle + V(0, -0.05, -0.035)
        with bone(f'foot_{side}'):
            box(f'boot-{s}', heel, axes, (0.09, 0.052, 0.045), M['iron'], 0.75)
        joint(f'hip_{side}', hip)
        joint(f'knee_{side}', knee)
        joint(f'ankle_{side}', ankle)
        joint(f'toe_{side}', heel + 0.1 * Vector(axes[0]).normalized())


# His clips (../clips.py), the library's mounted ones: the boar breathing, galloping, tossing its head
# as he cuts down with the hammer on his right, and for his cast a leap that comes down in a slam; kept
# in the hex between frames, and his beard hanging from his chin.
CLIPS = hanging(tweened({
    'idle': ('saddle', {}),
    'move': ('gallop', {}),
    'attack': ('cut', {'across': 30.0, 'early': 10.0}),
    'cast': ('leap', {}),
    'stun': ('reel', {'low': 1.0}),
    'death': ('fall', {}),
    'victory': ('rear', {'rear': 0.7, 'out': 0.35, 'seconds': 1.0}),
}))


def build():
    reset()
    make_materials()
    seat, mount = boar()
    legs(seat)
    before = set(bpy.context.scene.objects)
    torso()
    A.head()
    A.skull()
    A.beard()
    hammer()
    rein_arm()
    for obj in new_objects(before):
        obj.data.transform(seated(seat))
    knot = ring8(*body_row(-0.4), grow=0.03)[0] + V(0, -0.02, 0.04)
    rein(seated(seat) @ (REIN_FIST + V(0, -0.04, 0)), knot)
    return Rig(kind='mounted', mount=mount, bones={'beard': ('head', 'beard_root', 'beard_tip')}, clips=CLIPS)


def main():
    finish('dain', budget=MOUNTED_BOOK_BUDGET, rig=build())


if __name__ == '__main__':
    main()
