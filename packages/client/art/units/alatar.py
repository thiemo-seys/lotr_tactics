"""Alatar the Blue, of the Istari: a Sorcerer, in the Faceted style (docs/viewer-spec.md section 4).

Drawn from the books: one of the two Blue Wizards, the Ithryn Luin, who came over the Sea with
Saruman, clad in sea-blue, and went into the East and did not come back (Unfinished Tales, IV 2,
"The Istari"). Neither book nor film gives his look beyond the blue, so the rest is this model's own:
Gandalf's people (gandalf.py), a Man's proportions in a robe to the ground, but younger and upright,
as Saruman stands (saruman.py), not bent as Gandalf is; a dark beard streaked with grey, forked at its
end; weathered skin, from the roads of the East; and in place of a hat a tall soft cap whose point
falls forward, as the eastern magi's do, so his outline is none of the other three wizards'.

A Sorcerer by his staff, held in his right hand and planted beside him: straight pale driftwood, from
the shores he came by, cleft at its head into two horns that hold a pale crystal of sea-light, the
blue fire he casts. His left hand is held open before him, palm up, at his hip: empty, ready for
the fire.

About 1.48 to the top of his head; the cap goes to 1.73 and the staff higher. The team colour is his
robe, from the neck to the ground, and its sleeves, and his cap: the sea-blue of the Blue Wizards
from every side and from above. A sash of pale sand round his middle, knotted at his left hip with
its ends hanging, and the band of his cap in the same pale sand keep it from reading as one blue
column, and his dark beard runs down the front of it. Everything else is sand, driftwood, earth and
skin.

He is rigged as Gandalf, the Istari's reference (gandalf.py, ../rig.py), with the Istari's run, his
staff planted beside him (fit(pole='r')). His robe to the ground is in three pieces, as Saruman's is:
the chest on the spine, from a ring inside the sash; the skirt and the sash on the hips, down inside
the robe below the knees; and the robe below the knees on a bone of its own, `robe`, which hangs plumb
under him (robed()). His legs are hidden but for the toes of his boots. His beard hangs from his chin
on a bone of its own, `beard` (hanging()), so he has the Istari's 18 bones.

He points his staff at the foe to shoot (point), as the others do. For his cast (Blue fire, a bolt
that bounces from foe to foe) he raises the staff high as he gazes into his open hand held up
before his face, kindling the fire, then sweeps the staff over and down at the foe, hurling it
(hurl). His idle and victory are his own (../character/alatar.py; ../README.md, Idle and victory).

His fittings, the ring his sash is drawn through at the knot, the clasp on his cap's band, and the
staff's ferrule and the band binding its cleft head, use `trim`, which the client colours iron,
silver or gold by star level (docs/viewer-spec.md section 4, "Star levels"). His 2★ model is
alatar-2.py, which imports this script and builds him with a case of eastern scrolls slung across
his back (build()), and his 3★ model alatar-3.py.

    blender --background --factory-startup --python-exit-code 1 --python alatar.py [-- <out.glb>]

Coordinates are Blender's: z up, the model faces -Y, so his right hand, on the staff, is at -X.
"""

import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from kit import (  # noqa: E402
    BOOTS,
    EYES,
    V,
    bent_tube,
    bone,
    box,
    cone,
    ellipse,
    finish,
    loft,
    material,
    nearest_on_line,
    nearest_on_polyline,
    on_surface,
    part,
    reset,
    segment,
    team_material,
    trim_material,
    tube,
)
from clips import fit, hanging, robed  # noqa: E402
from rig import Rig, hold, joint  # noqa: E402

# Alatar's own colours (sRGB). The sash is a pale sand, light against any sea-blue; the beard a warm
# near-black, lifted so its facets show, with grey in it.
SASH = 0xCDBE9A
HAIR = 0x3B322C
GREY = 0x9A938A
SKIN = 0xC08C6C  # weathered by the roads of the East
DRIFTWOOD = 0xA39684  # the staff: pale, sea-worn wood
LIGHT = 0xCFEFF4  # the crystal: a pale sea-light, kindled by the client's fire, not a team colour

M = {}  # materials by name, made once the scene is reset


def make_materials():
    M.update(
        team=team_material(),
        sash=material('sash', SASH, roughness=0.9),
        hair=material('hair', HAIR, roughness=0.9),
        grey=material('grey', GREY, roughness=0.9),
        skin=material('skin', SKIN, roughness=0.85),
        eyes=material('eyes', EYES, roughness=0.6),
        boots=material('boots', BOOTS, roughness=0.9),
        wood=material('wood', DRIFTWOOD, roughness=0.85),
        light=material('light', LIGHT, roughness=0.4, emission=LIGHT, emission_strength=1.0),
        trim=trim_material(),  # fittings, recoloured by star
    )


# Robe: sea-blue to the ground, a sash of pale sand --------------------------------------------------

# The skirt below the sash, in twelve pleats that are deepest at the hem: z, half-width, half-depth,
# centre y and the depth of the pleats. It is in two pieces, as Saruman's is: the robe below the knees
# on its own bone, which hangs plumb under him (../clips.py, robed()); and the skirt above on his
# hips, reaching down inside it to a ring a little inside the robe (KNEES_INSIDE).
SKIRT = [
    (0.0, 0.262, 0.24, 0.012, 0.03),  # the hem, on the ground
    (0.40, 0.214, 0.19, 0.006, 0.018),
    (0.80, 0.168, 0.142, 0.0, 0.0),  # under the sash
]
KNEES_INSIDE = (0.31, 0.216, 0.192, 0.007, 0.018)
ROBE_TOP, ROBE_FOOT = V(0, 0.006, 0.40), V(0, 0.012, 0.0)

# The robe from the sash up, in octagons: z, half-width, half-depth and centre y. The sash is the
# first band, on his hips; the chest is on his spine from a ring inside the sash (INSIDE_SASH) up.
TORSO = [
    (0.77, 0.176, 0.15, 0.0),  # sash, lower edge
    (0.85, 0.184, 0.156, 0.0),  # sash, upper edge
    (1.075, 0.212, 0.148, 0.01),  # shoulders
    (1.18, 0.094, 0.09, 0.02),  # neck
]
INSIDE_SASH = (0.79, 0.166, 0.14, 0.0)
PELVIS, WAIST = V(0, 0.0, 0.68), V(0, 0.09, 0.80)


def pleated(z, rx, ry, cy, pleat):
    ring = []
    for i in range(12):
        a = math.tau * i / 12
        k = pleat if i % 2 else 0.0
        ring.append(V((rx + k) * math.cos(a), cy + (ry + k) * math.sin(a), z))
    return ring


def skirt_rings():
    return [pleated(*level) for level in SKIRT]


def torso_rings():
    return [ellipse(0, cy, z, rx, ry, 8, 22.5) for z, rx, ry, cy in TORSO]


def front_triangles(rings, closed=True):
    """The forward-facing triangles of a lofted surface, to place things on its front with
    on_surface()."""
    verts, faces, _ = loft(rings, closed)
    triangles = []
    for a, b, c, d in faces:
        for t in ((verts[a], verts[b], verts[c]), (verts[a], verts[c], verts[d])):
            facing = (t[1] - t[0]).cross(t[2] - t[0])
            if (t[0] + t[1] + t[2]).y < 0 and abs(facing.y) > 0.2 * facing.length:
                triangles.append(t)
    return triangles


def robe():
    rings = skirt_rings()
    with bone('robe'):
        verts, faces, _ = loft(rings[:2])
        part('robe-hem', verts, faces, M['team'], inside=lambda c: V(0, 0.01, c.z))
    with bone('hips'):
        verts, faces, _ = loft([pleated(*KNEES_INSIDE)] + rings[1:])
        part('skirt', verts, faces, M['team'], inside=lambda c: V(0, 0.01, c.z))
    joint('robe_top', ROBE_TOP)
    joint('robe_foot', ROBE_FOOT)

    rings = torso_rings()
    with bone('hips'):
        verts, faces, _ = loft(rings[:2])
        part('sash', verts, faces, M['sash'], inside=lambda c: V(0, 0.01, c.z))
    z, rx, ry, cy = INSIDE_SASH
    with bone('spine'):
        verts, faces, _ = loft([ellipse(0, cy, z, rx, ry, 8, 22.5)] + rings[2:])
        part('torso', verts, faces, M['team'], inside=lambda c: V(0, 0.01, c.z))
    joint('pelvis', PELVIS)
    joint('waist', WAIST)


# The sash is knotted at his left hip, in front of the hand held open there, its two ends hanging
# down the robe, one longer than the other, and drawn through a ring of trim beside the knot.
KNOT = 300  # degrees round from +X: front left
SASH_ENDS = [(-6, 0.48, 5.0), (8, 0.56, 4.5)]  # degrees round from the knot, the end's height, half-width


def sash_ends():
    z = (TORSO[0][0] + TORSO[1][0]) / 2
    rx, ry = TORSO[1][1] + 0.012, TORSO[1][2] + 0.012
    a = math.radians(KNOT)
    knot = V(rx * math.cos(a), ry * math.sin(a), z)
    out = V(math.cos(a) / rx, math.sin(a) / ry, 0).normalized()
    along = V(0, 0, 1).cross(out)
    lower = front_triangles(skirt_rings())
    with bone('hips'):
        box('sash-knot', knot, [out, along, V(0, 0, 1)], (0.022, 0.034, 0.036), M['sash'], 0.75)
        ring = knot + 0.042 * along + 0.004 * out
        box('sash-ring', ring, [out, along, V(0, 0, 1)], (0.012, 0.012, 0.03), M['trim'], 0.7)
        for k, (turn, end_z, half) in enumerate(SASH_ENDS):
            levels = []
            for zz, spread in ((z - 0.02, half * 0.8), (end_z, half)):
                ring_ = []
                for d in (-spread, 0, spread):
                    b = math.radians(KNOT + turn + d)
                    x = 0.2 * math.cos(b)
                    y = on_surface(lower, x, zz) if zz < 0.79 else ry * math.sin(b)
                    ring_.append(V(x, y - 0.014, zz))
                levels.append(ring_)
            verts, faces, _ = loft(levels, closed=False)
            part(f'sash-end-{k}', verts, faces, M['sash'], outward=out)


# Boots: only their toes show under the hem. His legs are hidden under the robe: only their joints
# are marked, the hip, the knee a little forward of the line from it to the ankle, so it bends
# forward, the ankle over the boot and the toe it rolls over.
BOOT_AT = [(V(-0.088, -0.13, 0), -10), (V(0.092, -0.12, 0), 12)]  # heel and yaw
HIP_X, HIP_Z, KNEE_AHEAD = 0.09, 0.68, 0.025


def boots():
    for k, (at, yaw) in enumerate(BOOT_AT):
        s = 'r' if at.x < 0 else 'l'
        turn = Matrix.Rotation(math.radians(yaw), 3, 'Z')
        toe = [V(0.024, -0.14, 0.016), V(-0.024, -0.14, 0.016)]  # a long toe, a little pointed
        sides = [V(0.054, -0.06, 0), V(-0.054, -0.06, 0)]
        instep, back = V(0, -0.07, 0.066), V(0, 0.03, 0.04)
        verts = [at + turn @ p for p in toe + sides + [instep, back]]
        faces = [(0, 1, 4), (0, 4, 2), (1, 3, 4), (2, 4, 5), (4, 3, 5), (0, 2, 3, 1)]
        with bone(f'foot_{s}'):
            part(f'boot-{k}', verts, faces, M['boots'], inside=at + V(0, -0.04, 0.02))
        ankle = at + turn @ V(0, -0.02, 0.06)
        hip = V(math.copysign(HIP_X, at.x), 0.0, HIP_Z)
        joint(f'hip_{s}', hip)
        joint(f'knee_{s}', hip.lerp(ankle, 0.5) + KNEE_AHEAD * (turn @ V(0, -1, 0)))
        joint(f'ankle_{s}', ankle)
        joint(f'toe_{s}', at + turn @ V(0, -0.13, 0.015))


# Head ----------------------------------------------------------------------------------------------

NECK, CROWN_TOP = V(0, 0.02, 1.17), V(0, 0.0, 1.47)  # where the head turns, and the top of it under the cap

# The face: a shallow pyramid of planes round the root of the nose, from under the cap's band round
# the cheekbones to behind the moustache.
FACE_RIM = [
    V(-0.08, -0.1, 1.45), V(0.08, -0.1, 1.45), V(0.12, -0.082, 1.31),
    V(0.068, -0.126, 1.235), V(0, -0.138, 1.225), V(-0.068, -0.126, 1.235), V(-0.12, -0.082, 1.31),
]
FACE_ROOT = V(0, -0.156, 1.36)


def features():
    rim, root = FACE_RIM, FACE_ROOT
    plate = [(rim[i], rim[(i + 1) % 7], root) for i in range(7)]
    part('face', rim + [root], [(i, (i + 1) % 7, 7) for i in range(7)], M['skin'], outward=V(0, -1, 0))

    # Dark eyes under the brows, laid just proud of the plate.
    for s in (-1, 1):
        corners = [(s * 0.026, 1.352), (s * 0.088, 1.358), (s * 0.06, 1.333)]
        verts = [V(x, on_surface(plate, x, z) - 0.006, z) for x, z in corners]
        part(f'eye-{s}', verts, [(0, 1, 2)], M['eyes'], outward=V(0, -1, 0))

    # A strong, hooked nose.
    top, bridge, tip = V(0, -0.154, 1.38), V(0, -0.198, 1.33), V(0, -0.226, 1.27)
    left, right, under = V(-0.042, -0.152, 1.272), V(0.042, -0.152, 1.272), V(0, -0.17, 1.256)
    verts = [top, bridge, tip, left, right, under]
    faces = [(0, 3, 1), (0, 1, 4), (1, 3, 2), (1, 2, 4), (3, 5, 2), (5, 4, 2)]
    part('nose', verts, faces, M['skin'], inside=V(0, -0.12, 1.3))

    # Dark brows, each a wedge from the root of the nose out and up to the temple.
    for s in (-1, 1):
        inner = [V(s * 0.012, -0.15, 1.386), V(s * 0.012, -0.18, 1.374), V(s * 0.012, -0.153, 1.362)]
        mid = [V(s * 0.072, -0.12, 1.398), V(s * 0.074, -0.152, 1.39), V(s * 0.072, -0.126, 1.377)]
        tip = V(s * 0.11, -0.1, 1.404)
        verts = inner + mid + [tip]
        faces = [(0, 1, 4, 3), (1, 2, 5, 4), (2, 0, 3, 5), (3, 4, 6), (4, 5, 6), (5, 3, 6)]
        part(f'brow-{s}', verts, faces, M['hair'], inside=sum(verts, Vector()) / len(verts))


def hair():
    # Dark hair at the sides and back, from under the cap to his collar: a C open at the face, from his
    # left temple round the back to his right, its ends in locks.
    angles = [-38, 5, 48, 90, 132, 175, 218]
    levels = [(1.42, 0.128, 0.13, 0.012), (1.30, 0.15, 0.152, 0.012), (1.17, 0.152, 0.146, 0.03)]
    locks = [0.0, -0.03, 0.0, -0.04, 0.0, -0.03, 0.0]  # how far each point of the ends hangs lower
    rings = []
    for k, (z, rx, ry, cy) in enumerate(levels):
        drop = locks if k == len(levels) - 1 else [0.0] * len(angles)
        rings.append([V(rx * math.cos(math.radians(a)), cy + ry * math.sin(math.radians(a)), z + d)
                      for a, d in zip(angles, drop)])
    verts, faces, _ = loft(rings, closed=False)
    part('hair', verts, faces, M['hair'], inside=lambda c: V(0, 0.01, c.z))


def moustache():
    # Two sweeps from under the nose down into the beard, grey.
    for s in (-1, 1):
        root = [V(s * 0.01, -0.166, 1.252), V(s * 0.01, -0.194, 1.238), V(s * 0.01, -0.163, 1.228)]
        mid = [V(s * 0.058, -0.172, 1.234), V(s * 0.058, -0.204, 1.216), V(s * 0.058, -0.17, 1.204)]
        tip = V(s * 0.09, -0.196, 1.16)
        verts = root + mid + [tip]
        faces = [(0, 1, 4, 3), (1, 2, 5, 4), (2, 0, 3, 5), (3, 4, 6), (4, 5, 6), (5, 3, 6)]
        part(f'moustache-{s}', verts, faces, M['grey'], inside=sum(verts, Vector()) / len(verts))


# The beard: dark, from the cheeks to two points over his sash, a W in section, as the other wizards'.
# Each level runs from his right side across the front to his left: the right-side back, the lock's
# ridge, the valley, then the centre ridge. Its last level is drawn up at the middle, so it ends in two
# points. The head carries it down to its second level (BEARD_SPLIT); the rest is on `beard`, which
# hangs from his chin (../clips.py, hanging()), from a band tucked under the top.
BEARD = [
    [(-0.122, -0.07, 1.31), (-0.116, -0.105, 1.262), (-0.066, -0.138, 1.232), (0.0, -0.146, 1.222)],
    [(-0.132, -0.08, 1.20), (-0.126, -0.144, 1.17), (-0.066, -0.172, 1.16), (0.0, -0.182, 1.154)],
    [(-0.13, -0.1, 1.08), (-0.124, -0.176, 1.06), (-0.062, -0.2, 1.05), (0.0, -0.21, 1.046)],
    [(-0.094, -0.13, 0.94), (-0.088, -0.196, 0.93), (-0.044, -0.208, 0.925), (0.0, -0.216, 0.93)],
    [(-0.05, -0.15, 0.82), (-0.06, -0.19, 0.80), (-0.03, -0.196, 0.83), (0.0, -0.2, 0.87)],
]
BEARD_SPLIT, TUCK, TUCK_BACK = 1, 0.4, 0.01
BEARD_ROOT, BEARD_TIP = V(0, -0.1, 1.2), V(0, -0.19, 0.81)  # the chin it hangs from, and its end
# Grey streaks run down it from the corners of his mouth: x and z of the middle of each one's top, its
# width there, and x and z of its point.
STREAKS = [((-0.07, 1.18), 0.034, (-0.06, 0.96)), ((0.07, 1.18), 0.034, (0.06, 0.96))]
STREAK_ROWS = 3


def beard():
    rings = []
    for level in BEARD:
        right = [V(*p) for p in level]
        left = [V(-p.x, p.y, p.z) for p in reversed(right[:-1])]
        rings.append(right + left)
    top, lower = rings[:BEARD_SPLIT + 1], rings[BEARD_SPLIT:]
    tuck = [a.lerp(b, TUCK) + V(0, TUCK_BACK, 0) for a, b in zip(rings[BEARD_SPLIT], rings[BEARD_SPLIT - 1])]
    with bone('head'):
        verts, faces, _ = loft(top, closed=False)
        part('beard', verts, faces, M['hair'], inside=lambda c: V(0, -0.05, c.z))
    with bone('beard'):
        verts, faces, _ = loft([tuck] + lower, closed=False)
        part('beard-lower', verts, faces, M['hair'], inside=lambda c: V(0, -0.05, c.z))
        surface = front_triangles(rings, closed=False)
        for k, ((x, z), width, (px, pz)) in enumerate(STREAKS):
            verts, faces = [], []
            for r in range(STREAK_ROWS):
                t = r / STREAK_ROWS
                cx, cz, w = x + (px - x) * t, z + (pz - z) * t, width * (1 - t) / 2
                verts += [V(cx + dx, on_surface(surface, cx + dx, cz) - 0.006, cz) for dx in (-w, w)]
                if r:
                    faces.append((2 * r - 2, 2 * r - 1, 2 * r + 1, 2 * r))
            verts.append(V(px, on_surface(surface, px, pz) - 0.006, pz))
            faces.append((len(verts) - 3, len(verts) - 2, len(verts) - 1))
            part(f'streak-{k}', verts, faces, M['grey'], outward=V(0, -1, 0))
    joint('beard_root', BEARD_ROOT)
    joint('beard_tip', BEARD_TIP)


# The cap: tall and soft, of the robe's sea-blue, on a band of pale sand; it rises from his brow,
# narrowing, and its point falls forward over his brow, so it reads from the game's cameras above and
# behind as well as from the front. Each level: z at the front and at the back, half-width,
# half-depth, centre y. The first band is the band.
CAP = [
    (1.425, 1.37, 0.146, 0.152, 0.012),
    (1.465, 1.415, 0.15, 0.156, 0.012),  # the band's top
    (1.575, 1.545, 0.124, 0.128, 0.0),
    (1.67, 1.66, 0.082, 0.084, -0.04),
    (1.72, 1.725, 0.05, 0.05, -0.105),
]
CAP_TIP = V(0, -0.215, 1.665)  # the point, fallen forward
CLASP_AT = V(0, -0.165, 1.445)  # the clasp on the band, over his brow


def cap():
    rings = []
    for front, back, rx, ry, cy in CAP:
        zs = [front + (back - front) * (1 + math.sin(a)) / 2
              for a in (math.radians(22.5 + 45 * i) for i in range(8))]
        rings.append(ellipse(0, cy, 0, rx, ry, 8, 22.5, zs))
    verts, faces, bands = loft(rings)
    face_mats = [1 if b == 0 else 0 for b in bands]
    apex = len(verts)
    verts.append(CAP_TIP)
    last = (len(CAP) - 1) * 8
    faces += [(last + i, last + (i + 1) % 8, apex) for i in range(8)]
    face_mats += [0] * 8
    axis = [V(0, cy, (front + back) / 2) for front, back, _, _, cy in CAP] + [CAP_TIP + V(0, 0.02, 0.0)]
    part('cap', verts, faces, [M['team'], M['sash']], face_mats, inside=nearest_on_polyline(axis))
    # A clasp of trim on the band over his brow, a low lozenge facing out.
    out = V(0, -1, 0.15).normalized()
    cone('cap-clasp', CLASP_AT - 0.004 * out, CLASP_AT + 0.014 * out, 0.024, M['trim'], n=4, back=None)


def head():
    with bone('head'):
        features()
        hair()
        moustache()
        cap()
    joint('neck', NECK)
    joint('crown', CROWN_TOP)


# Arms: wide sea-blue sleeves to a bell at the wrist -------------------------------------------------

R_SHOULDER, R_ELBOW, R_WRIST = V(-0.205, 0.005, 1.065), V(-0.325, 0.04, 0.885), V(-0.385, -0.085, 0.985)
L_SHOULDER, L_ELBOW, L_WRIST = V(0.205, 0.005, 1.065), V(0.32, 0.05, 0.875), V(0.27, -0.13, 0.84)
SLEEVE_DROOP = 0.07  # how far the bell of the sleeve hangs below the wrist


def sleeve(side, shoulder, elbow, wrist, hand):
    """The sleeve to the elbow, and the bell sleeve and the bare wrist on the forearm, each on its bone,
    with the joints of the arm; `hand` is the middle of the hand, where the wrist runs to."""
    s = side[0]
    with bone(f'upper_arm_{s}'):
        tube(f'sleeve-{side}', shoulder, elbow, [(0, 0.078), (1.1, 0.07)], M['team'])
    with bone(f'forearm_{s}'):
        stations = [(0, 0.032), (1, 0.03)]
        tube(f'wrist-{side}', elbow.lerp(wrist, 0.55), hand, stations, M['skin'], n=4, phase=45)
        cuff = elbow.lerp(wrist, 0.92)
        rings = segment(elbow, cuff, [(-0.12, 0.066), (0.5, 0.082), (1.0, 0.118)], 6, 30)
        for p in rings[-1]:
            drop = cuff.z - p.z
            if drop > 0:
                p.z -= SLEEVE_DROOP * drop / 0.118
        verts, faces, _ = loft(rings)
        part(f'bell-{side}', verts, faces, M['team'], inside=nearest_on_line(elbow, cuff))
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', elbow)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', hand)


def open_hand():
    """His left hand held out open before his hip, palm up: a palm, the fingers flat ahead of it and
    a little spread, and the thumb out to the side."""
    ahead = L_WRIST - L_ELBOW
    ahead = V(ahead.x, ahead.y, 0).normalized()
    up = V(0, 0, 1)
    across = ahead.cross(up)
    palm = L_WRIST + 0.045 * ahead
    sleeve('left', L_SHOULDER, L_ELBOW, L_WRIST, palm)
    with bone('hand_l'):
        box('palm', palm, [ahead, up, across], (0.05, 0.02, 0.048), M['skin'], 0.9)
        fingers = palm + 0.064 * ahead + 0.008 * up
        box('fingers', fingers, [(ahead + 0.25 * up).normalized(), up, across], (0.03, 0.015, 0.046), M['skin'], 0.85)
        thumb = palm + 0.012 * ahead + 0.012 * up - 0.054 * across
        box('thumb-left', thumb, [(ahead - 0.6 * across).normalized(), up, across], (0.028, 0.014, 0.015),
            M['skin'], 0.8)


def fist(side, at, ahead, grip, thumb=False):
    up = (Vector(grip) - Vector(grip).dot(ahead) * ahead).normalized()
    across = ahead.cross(up)
    box(f'fist-{side}', at, [ahead, up, across], (0.052, 0.056, 0.056), M['skin'], 0.88)
    if thumb:
        centre = at + 0.012 * ahead + 0.03 * up - 0.058 * across
        box(f'thumb-{side}', centre, [ahead, up, across], (0.044, 0.022, 0.019), M['skin'], 0.7)


# Staff, in his right hand: straight pale driftwood, cleft at its head into two horns holding a crystal

STAFF_GRIP = V(-0.40, -0.125, 1.005)  # in his fist
STAFF_UP = V(-0.035, -0.012, 1.0).normalized()  # upright, leaning out from him a little
FERRULE = 0.075  # how far the shod foot runs up the staff
STAFF = [  # distance along the staff from his fist (None for the foot, on the ground, and 'ferrule'
    # for the top of the ferrule above it) and radius
    (None, 0.024),
    ('ferrule', 0.025),
    (0.0, 0.026),
    (0.56, 0.028),
    (0.6, 0.036),  # the band binding the cleft
    (0.64, 0.036),
    (0.68, 0.04),  # where it parts into the horns
]
STAFF_BANDS = [1, 0, 0, 0, 1, 0]  # the ferrule, the wood, the band, the wood of the head
HORNS = [  # each horn, from the cleft: offsets out (across the front, from his body) and up the staff
    [(0.0, 0.0), (0.05, 0.06), (0.058, 0.14), (0.03, 0.2)],
    [(0.0, 0.0), (-0.05, 0.06), (-0.058, 0.14), (-0.03, 0.2)],
]
CRYSTAL_AT, CRYSTAL_R, CRYSTAL_H = 0.81, 0.038, 0.07  # its middle along the staff from the fist, radius, half-height


def staff_parts():
    across = V(1, 0, 0)
    points, radii = [], []
    foot = -STAFF_GRIP.z / STAFF_UP.z
    for t, r in STAFF:
        if t is None:
            t = foot
        elif t == 'ferrule':
            t = foot + FERRULE
        points.append(STAFF_GRIP + t * STAFF_UP)
        radii.append(r)
    rings = [segment(p, p + STAFF_UP, [(0, r)], 5, 0)[0] for p, r in zip(points, radii)]
    rings[0] = [V(p.x, p.y, 0.0) for p in rings[0]]  # the foot flat on the ground
    verts, faces, bands = loft(rings)
    face_mats = [STAFF_BANDS[b] for b in bands]
    part('staff', verts, faces, [M['wood'], M['trim']], face_mats, inside=nearest_on_polyline(points))
    part('staff-top', rings[-1], [tuple(range(5))], M['wood'], outward=STAFF_UP)

    # The horns, rising either side of the crystal and curling in over it, across the front.
    cleft = points[-1]
    for k, horn in enumerate(HORNS):
        path = [cleft + x * across + h * STAFF_UP for x, h in horn]
        radii = [0.026, 0.022, 0.016, 0.008]
        bent_tube(f'horn-{k}', path, radii, M['wood'], n=4, end=path[-1] + 0.02 * (path[-1] - path[-2]).normalized())

    # The crystal: a long, pale octahedron of sea-light between the horns.
    c, r, h = STAFF_GRIP + CRYSTAL_AT * STAFF_UP, CRYSTAL_R, CRYSTAL_H
    verts = [c + V(r * math.cos(a), r * math.sin(a), 0) for a in (0.4 + k * math.pi / 2 for k in range(4))]
    verts += [c + h * STAFF_UP, c - 0.8 * h * STAFF_UP]
    faces = [(i, (i + 1) % 4, 4) for i in range(4)] + [(i, (i + 1) % 4, 5) for i in range(4)]
    part('crystal', verts, faces, M['light'], inside=c)
    return c + h * STAFF_UP


def staff():
    with bone('hand_r'):
        top = staff_parts()
        fist('right', STAFF_GRIP, (STAFF_GRIP - R_ELBOW).normalized(), STAFF_UP, thumb=True)
    sleeve('right', R_SHOULDER, R_ELBOW, R_WRIST, STAFF_GRIP)
    # Held by the grip, up the staff to the top of its crystal, facing the front.
    hold('r', STAFF_GRIP, top, top + V(0, -0.1, 0))


# His clips (../clips.py): the Istari's run, as Gandalf's (gandalf.py), his staff planted beside him
# (fit(pole='r')) and carried upright as he runs, his left hand held open before him; the staff
# pointed at the foe for each shot; for his cast (Blue fire) the staff raised high as he gazes into
# his open hand held up before his face, kindling the fire, then swept over and down at the foe;
# dazed, he leans on it; falling, he sinks to his knees into his robe as it falls ahead of him. His
# beard hangs from his chin (hanging()) and the robe below his knees hangs plumb under him (robed()).
CLIPS = robed(hanging(fit({
    'move': ('run', {'heavy': 0.2, 'stride': 0.4, 'lift': 0.2, 'lean': 8.0, 'off': 'steady'}),
    'attack': ('point', {}),
    'cast': ('hurl', {}),
    'stun': ('dazed', {}),
    'death': ('knees', {'slump': 0.8, 'dropped': True, 'behind': -0.06}),
}, pole='r', free=('attack', 'cast'), ahead=1.0, between=True)))
RIG = Rig(bones={'robe': ('root', 'robe_top', 'robe_foot'), 'beard': ('head', 'beard_root', 'beard_tip')}, clips=CLIPS)


def build(gear=None):
    """Makes him in a fresh scene, every part bound to its bone and his joints marked, and returns
    the rig to finish() him with. His 2★ model (alatar-2.py) passes its scroll case as `gear`, a
    function that makes it on his back."""
    reset()
    make_materials()
    boots()
    robe()
    sash_ends()
    head()
    beard()
    staff()
    open_hand()
    if gear is not None:
        gear()
    return RIG


def main():
    finish('alatar', rig=build())


if __name__ == '__main__':
    main()
