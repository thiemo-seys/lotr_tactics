"""Film-look study: Sauron, design a, "In the prologue" (designs.json, README.md).

A copy of his 1★ script (../units/sauron.py), reshaped from an iron-crowned lord in a red cape and a
robe into the towering figure of black spiked iron: no cape and no robe, but plate from head to foot,
his legs in cuisses and greaves under a skirt of long iron lames, a closed helm with its crown of
spikes built into it and a slit visor, pauldrons in stepped lames bristling with spikes, the great
mace in his right hand, and the One Ring, gold, on a finger of the open left hand he holds up. The
Eye is gone from his breastplate.

Team colour (tagged `livery` in designs.json): a dull ember glow at his joints, where his plates
part, at the neck, the waist, the elbows and the knees. The slit of his visor smoulders in an ember
of its own.

He keeps a rig of his own: the 16 bones of every model and none more, since the cape and the robe
are gone; his legs now show and bend at the knee, and the front lames of his skirt ride his thighs
as tassets do, the rest his hips. His clips are the 1★'s, without draped() and robed().

sauron-c.py (the Necromancer) imports this script for his armour.

    film-study/make.sh sauron-a

Coordinates are Blender's: z up, the model faces -Y, so his right hand is at -X.
"""

import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from clips import fit  # noqa: E402
from kit import (  # noqa: E402
    LARGE_BUDGET,
    V,
    bone,
    box,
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
from rig import Rig, hold, joint  # noqa: E402

# Colours (sRGB), from the design's palette: black iron, a darker black for the gauntlets and the
# under-plates, the Ring's gold and the ember of the visor. The iron is lifted a little off the
# palette's black so its facets still catch the light.
IRON = 0x34363C
BLACK = 0x1E1F23
GOLD = 0xC9A23A
EMBER = 0x7A2A16
SLIT = 0xD2581E  # the visor's glow, brighter than the ember at the joints

M = {}
RING = True  # the One Ring on his left hand; the Necromancer (sauron-c.py) hasn't it


def make_materials():
    M.update(
        team=team_material(),  # the ember at his joints, in his livery
        iron=material('iron', IRON, roughness=0.5, metallic=0.12),
        black=material('black', BLACK, roughness=0.55, metallic=0.12),
        gold=material('gold', GOLD, roughness=0.35, metallic=0.1, emission=GOLD, emission_strength=0.35),
        ember=material('ember', SLIT, roughness=0.6, emission=SLIT, emission_strength=1.2),
        trim=trim_material(),
    )


# Helpers -----------------------------------------------------------------------------------------


def capped_tube(name, start, end, stations, mats, band_mats=None, n=6, phase=0.0):
    rings = segment(start, end, stations, n, phase)
    verts, faces, bands = loft(rings)
    face_mats = [band_mats[b] for b in bands] if band_mats else [0] * len(faces)
    faces = wind(verts, faces, inside=nearest_on_line(start, end))
    last = (len(rings) - 1) * n
    faces += wind(verts, [tuple(range(last, last + n))], outward=Vector(end) - Vector(start))
    return part(name, verts, faces, mats, face_mats + face_mats[-1:])


def cone(name, base, apex, r, n, mats, phase=0.0, squash=1.0):
    """A point: a ring of n round `base` drawn to `apex`, open at the base, which hides inside
    another part."""
    ring = segment(base, apex, [(0, r)], n, phase, squash)[0]
    verts = ring + [Vector(apex)]
    return part(name, verts, [(i, (i + 1) % n, n) for i in range(n)], mats, inside=base)


def blade(name, foot, tip, width, thick, mat):
    """A flat spike: a diamond in section, wide across `width` (a vector) and thin, from its foot,
    hidden in a plate, to its point."""
    foot, tip = Vector(foot), Vector(tip)
    w = Vector(width)
    t = (tip - foot).normalized().cross(w).normalized() * thick
    verts = [foot + w, foot + t, foot - w, foot - t, tip]
    faces = [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)]
    return part(name, verts, faces, mat, inside=foot)


def ember_ring(name, start, end, r, n=8):
    """A glowing seam where two plates part: a short band in the team colour round the joint."""
    tube(name, start, end, [(0, r), (1, r)], M['team'], n=n, phase=360 / n / 2)


# Legs --------------------------------------------------------------------------------------------

R_FOOT, R_YAW = V(-0.17, -0.09, 0), -12
L_FOOT, L_YAW = V(0.17, -0.15, 0), 10
SABATON = [
    (0.0, [(0.09, -0.03), (0.07, 0.1), (0.034, -0.28)]),
    (0.085, [(0.092, -0.01), (0.076, 0.1), (0.038, -0.2)]),
    (0.18, [(0.084, 0.02), (0.07, 0.09), (0.052, -0.07)]),
]
HIP_Z, KNEE_Z, ANKLE_Z = 1.0, 0.55, 0.1  # long legs: the body above them is raised by LIFT
LIFT = 0.1


def leg(side, at, yaw):
    """A sabaton with a pointed toe, a greave flaring onto it, a knee with an ember seam and a
    spiked poleyn, and a cuisse up into the skirt."""
    s = side[0]
    turn = Matrix.Rotation(math.radians(yaw), 3, 'Z')
    outlines = [(z, [side_, heel, (-heel[0], heel[1]), (-side_[0], side_[1]), (-toe[0], toe[1]), toe])
                for z, (side_, heel, toe) in SABATON]
    rings = [[at + turn @ V(x, y, z) for x, y in ring] for z, ring in outlines]
    verts, faces, _ = loft(rings)
    with bone(f'foot_{s}'):
        part(f'sabaton-{side}', verts, faces, M['iron'], inside=at + V(0, 0, 0.06))
    ankle = at + turn @ V(0, 0.03, ANKLE_Z)
    hip = V(0.12 if s == 'l' else -0.12, 0.0, HIP_Z)
    knee = hip.lerp(ankle, (HIP_Z - KNEE_Z) / (HIP_Z - ANKLE_Z)) + V(0, -0.04, 0)
    with bone(f'shin_{s}'):
        # The greave, from inside the knee down onto the sabaton, a ridge down its front.
        tube(f'greave-{side}', knee + 0.04 * (hip - knee).normalized(), ankle + V(0, 0, 0.02),
             [(0, 0.078), (0.6, 0.07), (1.0, 0.082)], M['iron'], n=7, phase=-90 - 360 / 14)
        ember_ring(f'knee-ember-{side}', knee + 0.035 * (hip - knee).normalized(),
                   knee - 0.035 * (hip - knee).normalized(), 0.082)
        # A poleyn on the knee, its point thrust forward.
        cone(f'poleyn-{side}', knee + V(0, -0.03, 0.0), knee + V(0, -0.17, 0.03), 0.07, 5, M['black'], 90)
    with bone(f'thigh_{s}'):
        tube(f'cuisse-{side}', hip + V(0, 0, 0.06), knee + 0.03 * (ankle - knee).normalized(),
             [(0, 0.105), (1, 0.085)], M['black'], n=6)
    joint(f'hip_{s}', hip)
    joint(f'knee_{s}', knee)
    joint(f'ankle_{s}', ankle)
    joint(f'toe_{s}', at + turn @ V(0, -0.2, 0.02))


# The skirt: long lames of iron hanging from the belt to below the knee, stepped where each lame
# overlaps the next. Each ring: z, half-width, half-depth. Its two front panels are tassets, which ride
# the thighs; the rest rides the hips. The panels are sectors round him: from and to (degrees from
# his left, counter-clockwise from above; his front is -90), and the bone.
SKIRT = [(1.09, 0.262, 0.215), (0.88, 0.285, 0.24), (0.895, 0.27, 0.225), (0.7, 0.3, 0.255),
         (0.715, 0.285, 0.24), (0.5, 0.315, 0.27)]
DAG = 0.07  # every other point of the hem hangs this much lower, so the lames end in points
SKIRT_PANELS = [('right', -152, -96, 'thigh_r', 4), ('left', -84, -28, 'thigh_l', 4),
                ('back', -22, 206, 'hips', 11)]


def skirt():
    for name, start, end, bone_name, n in SKIRT_PANELS:
        angles = [math.radians(start + (end - start) * k / (n - 1)) for k in range(n)]
        rings = [[V(rx * math.cos(a), ry * math.sin(a), z) for a in angles] for z, rx, ry in SKIRT]
        for k, p in enumerate(rings[-1]):
            p.z -= DAG * (k % 2)
        verts, faces, bands = loft(rings, closed=False)
        mats = [1 if b % 2 else 0 for b in bands]  # the seams between the lames glow
        with bone(bone_name):
            part(f'skirt-{name}', verts, faces, [M['iron'], M['team']], mats, inside=lambda c: V(0, 0, c.z))


# Torso -------------------------------------------------------------------------------------------

# The breastplate as a barrel of ten facets with a keel down its front: z, half-width, half-depth,
# centre y and how far the keel juts.
TORSO = [
    (0.93, 0.252, 0.2, 0.0, 0.0),  # belt, lower edge
    (1.0, 0.256, 0.204, 0.0, 0.0),  # belt, upper edge, where the ember seam begins
    (1.06, 0.248, 0.196, 0.0, 0.0),  # the seam's upper edge, under the breastplate
    (0.98, 0.225, 0.18, 0.0, 0.0),  # the breastplate's lower edge, deep inside the belt
    (1.24, 0.31, 0.225, -0.005, 0.035),  # ribs
    (1.40, 0.355, 0.245, 0.0, 0.05),  # chest
    (1.52, 0.335, 0.215, 0.015, 0.03),  # shoulders
    (1.60, 0.15, 0.135, 0.02, 0.0),  # neck
]
PELVIS, WAIST = V(0, 0.0, 0.92), V(0, 0.04, 1.03)


def torso_ring(z, rx, ry, cy, keel):
    ring = ellipse(0, cy, z, rx, ry, 10, -90)
    ring[0].y -= keel
    return ring


def torso():
    rings = [torso_ring(*level) for level in TORSO]
    verts, faces, bands = loft(rings[:3])
    with bone('hips'):
        part('belt', verts, faces, [M['black'], M['team']], [b for b in bands], inside=lambda c: V(0, 0, c.z))
    verts, faces, _ = loft(rings[3:])
    with bone('spine'):
        part('breastplate', verts, faces, M['iron'], inside=lambda c: V(0, 0, c.z))
        # The ember at his neck, where the helm meets the breastplate.
        ember_ring('neck-ember', V(0, 0.02, 1.57), V(0, 0.02, 1.64), 0.135, n=10)
    joint('pelvis', PELVIS)
    joint('waist', WAIST)


# Arms --------------------------------------------------------------------------------------------

R_SHOULDER, R_ELBOW = V(-0.39, 0.03, 1.45), V(-0.5, 0.06, 1.17)
R_WRIST, R_FIST = V(-0.52, -0.2, 1.1), V(-0.525, -0.275, 1.11)
L_SHOULDER, L_ELBOW = V(0.39, 0.03, 1.45), V(0.6, 0.0, 1.17)
L_WRIST = V(0.7, -0.27, 1.38)


def arm(side, shoulder, elbow, wrist, fist):
    # A rerebrace of black plate, an ember seam at the elbow under a spiked couter, and a vambrace
    # flaring into the gauntlet's cuff, with a fin of a spike down its outside.
    s = side[0]
    with bone(f'upper_arm_{s}'):
        tube(f'rerebrace-{side}', shoulder, elbow, [(0, 0.1), (1.05, 0.085)], M['black'])
    with bone(f'forearm_{s}'):
        ember_ring(f'elbow-ember-{side}', elbow + 0.05 * (shoulder - elbow).normalized(),
                   elbow + 0.04 * (wrist - elbow).normalized(), 0.08)
        stations = [(0.06, 0.08), (0.72, 0.092), (0.75, 0.118), (1.0, 0.108)]
        capped_tube(f'vambrace-{side}', elbow, wrist, stations, [M['iron'], M['black']], [0, 1, 1])
        out = (elbow - shoulder).normalized().cross(wrist - elbow).normalized()
        back = (elbow - wrist).normalized()
        cone(f'couter-{side}', elbow, elbow + 0.16 * (back + 0.3 * out).normalized(), 0.075, 4, M['black'])
        mid = elbow.lerp(wrist, 0.45)
        side_out = V(1 if s == 'l' else -1, 0, 0)
        side_out = (side_out - side_out.dot(back) * back).normalized()
        blade(f'vambrace-fin-{side}', mid + 0.07 * side_out, mid + 0.2 * side_out - 0.1 * back, 0.07 * back,
              0.012, M['iron'])
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', elbow)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', fist)


def ring_hand():
    # The left hand raised open at his shoulder, palm out towards the foe, all five fingers hooked
    # into claws, and on the middle finger the One Ring.
    ahead = (L_WRIST - L_ELBOW).normalized()
    up = (V(0, 0, 1) - V(0, 0, 1).dot(ahead) * ahead).normalized()
    fingers = (ahead + 1.6 * up).normalized()
    palm_out = V(0, -1, 0)
    palm_out = (palm_out - palm_out.dot(fingers) * fingers).normalized()
    inward = palm_out.cross(fingers)
    palm = L_WRIST + 0.075 * fingers
    arm('left', L_SHOULDER, L_ELBOW, L_WRIST, palm + 0.08 * fingers)
    with bone('hand_l'):
        box('palm', palm, [fingers, palm_out, inward], (0.08, 0.036, 0.085), M['black'], 0.92)
        for k, spread in enumerate((-14, -2, 10, 22)):  # from the thumb's side outwards
            a = math.radians(spread)
            fan = math.cos(a) * fingers - math.sin(a) * inward
            base = palm + 0.06 * fingers + (0.062 - 0.041 * k) * inward
            length = (0.12, 0.135, 0.125, 0.1)[k]
            mid = base + length * (fan + 0.12 * palm_out).normalized()
            tip = mid + 0.09 * (fan + 1.1 * palm_out).normalized()
            tube(f'finger-{k}', base, mid, [(0, 0.026), (1, 0.023)], M['black'], n=4, phase=45)
            cone(f'claw-{k}', mid - 0.016 * (tip - mid).normalized(), tip, 0.027, 4, M['black'], 45)
            if k == 1 and RING:
                # The Ring, a band of gold round the finger, broad enough to catch the eye.
                d = (mid - base).normalized()
                tube('the-ring', base + 0.035 * d, base + 0.07 * d, [(0, 0.04), (1, 0.04)], M['gold'], n=6,
                     phase=30)
        base = palm - 0.03 * fingers + 0.075 * inward
        mid = base + 0.1 * (inward + 0.8 * fingers).normalized()
        tip = mid + 0.09 * (fingers + 0.3 * inward + 1.0 * palm_out).normalized()
        tube('thumb', base, mid, [(0, 0.029), (1, 0.025)], M['black'], n=4, phase=45)
        cone('thumb-claw', mid - 0.016 * (tip - mid).normalized(), tip, 0.028, 4, M['black'], 45)


# Head --------------------------------------------------------------------------------------------

# The helm, ten facets round with a prow down the face to a point at the chin, a slit visor across
# the eyes, lit like an ember, and a crown of spikes rising out of it. Each ring: z, half-width,
# half-depth, centre y, how far the front juts, how far the slit's points are set in and how far the
# V of the slit dips.
SLIT_POINTS = {0: 1.0, 1: 0.45, 9: 0.45, 2: 0.1, 8: 0.1}
HELM = [
    (1.57, 0.14, 0.14, 0.02, 0.0, 0.0, 0.0),  # inside the neck
    (1.6, 0.14, 0.16, 0.005, 0.13, 0.0, 0.0),  # the chin, drawn to a point
    (1.75, 0.17, 0.19, 0.0, 0.09, 0.0, 0.03),  # the cheeks
    (1.775, 0.17, 0.188, 0.0, 0.09, 0.03, 0.03),  # the slit, lower edge, set deep
    (1.8, 0.17, 0.188, 0.0, 0.09, 0.008, 0.03),  # the slit, upper edge
    (1.815, 0.185, 0.196, 0.0, 0.1, 0.0, 0.03),  # the brow, over the slit
    (1.9, 0.19, 0.19, 0.005, 0.04, 0.0, 0.0),  # where the crown of spikes rises
    (1.96, 0.15, 0.15, 0.01, 0.0, 0.0, 0.0),
]
HELM_TOP = 2.0
SLIT_BAND = 3
# The spikes of the crown, round the top of the helm from the front: angle from the front (degrees,
# + to his left), height, and how far out it leans. The front spike is the tallest; none at the back.
CROWN_SPIKES = [(0, 0.32), (24, 0.28), (-24, 0.28), (50, 0.24), (-50, 0.24), (78, 0.2), (-78, 0.2),
                (108, 0.15), (-108, 0.15)]
NECK = V(0, 0.02, 1.59)


def head():
    with bone('head'):
        helm()
        crown_of_spikes()
    joint('neck', NECK)
    joint('crown', V(0, 0.01, HELM_TOP))


def helm():
    rings = []
    for z, rx, ry, cy, prow, inset, dip in HELM:
        ring = []
        for i in range(10):
            a = math.radians(-90 + 36 * i)
            p = V(rx * math.cos(a), cy + ry * math.sin(a), z - dip * SLIT_POINTS.get(i, 0))
            if i == 0:
                p.y -= prow
            elif i in (1, 9):
                p.y -= 0.4 * prow  # the face is a wedge, not a barrel
            if i in SLIT_POINTS and inset:
                flat = V(p.x, p.y - cy, 0)
                p -= inset * flat.normalized()
            ring.append(p)
        rings.append(ring)
    verts, faces, bands = loft(rings)
    face_mats = []
    for f, b in zip(faces, bands):
        lit = b == SLIT_BAND and f[0] % 10 in SLIT_POINTS and f[1] % 10 in SLIT_POINTS
        face_mats.append(1 if lit else 0)
    apex, last = len(verts), (len(HELM) - 1) * 10
    verts.append(V(0, 0.01, HELM_TOP))
    faces += [(last + i, last + (i + 1) % 10, apex) for i in range(10)]
    face_mats += [0] * 10
    part('helm', verts, faces, [M['iron'], M['ember']], face_mats, inside=lambda c: V(0, 0.01, c.z))


def crown_of_spikes():
    # Flat blades rising from the helm's crown, leaning out like the tines of a crown, wrought in
    # one piece with it.
    for k, (angle, height) in enumerate(CROWN_SPIKES):
        a = math.radians(-90 + angle)
        out = V(math.cos(a), math.sin(a), 0)
        across = V(-math.sin(a), math.cos(a), 0)
        foot = V(0, 0.01, 1.89) + 0.175 * out
        tip = foot + V(0, 0, height) + (0.03 + 0.12 * height) * out
        blade(f'crown-spike-{k}', foot, tip, 0.038 * across, 0.022, M['iron'])


# Pauldrons ---------------------------------------------------------------------------------------

PAULDRON = [(-0.07, 0.245), (0.015, 0.24), (0.03, 0.212), (0.085, 0.2), (0.1, 0.168), (0.145, 0.13)]
PAULDRON_BANDS = [0, 1, 0, 1, 0]  # iron lames, and the seams between them glowing
PAULDRON_TOP = 0.19
# Spikes along the top of each pauldron, from the front to the back: angle round its axis (degrees,
# 0 is out), and length. They sweep up and out.
PAULDRON_SPIKES = [(-60, 0.24), (-20, 0.33), (20, 0.33), (60, 0.24)]


def pauldron(side, s):
    centre = V(s * 0.38, 0.02, 1.43)
    axis = V(s * 0.42, 0, 1).normalized()
    rings = segment(centre, centre + axis, PAULDRON, 8, 22.5, 0.88)
    verts, faces, bands = loft(rings)
    face_mats = [PAULDRON_BANDS[b] for b in bands]
    apex, last = len(verts), (len(PAULDRON) - 1) * 8
    verts.append(centre + PAULDRON_TOP * axis)
    faces += [(last + i, last + (i + 1) % 8, apex) for i in range(8)]
    face_mats += [0] * 8
    with bone('spine'):
        part(f'pauldron-{side}', verts, faces, [M['iron'], M['team']], face_mats, inside=centre)
        out = V(s, 0, 0)
        forward = V(0, -1, 0)
        top = centre + 0.13 * axis
        for k, (angle, length) in enumerate(PAULDRON_SPIKES):
            a = math.radians(angle)
            towards = (math.cos(a) * out + math.sin(a) * forward)
            foot = top + 0.1 * towards
            tip = foot + length * (V(0, 0, 1.0) + 0.7 * towards + 0.2 * V(0, 1, 0)).normalized()
            blade(f'pauldron-spike-{side}-{k}', foot, tip, 0.05 * towards.cross(V(0, 0, 1)).normalized(), 0.025,
                  M['black'])


# The great mace, in his right hand ----------------------------------------------------------------

HAFT = V(-0.1, -0.1, 1.0).normalized()
HEAD = 0.62
# Each flange's outline from its foot round its edge: along the haft from the head's centre, and out.
# They are long blades drawn to points, top and side.
FLANGE = [(-0.2, 0.05), (-0.08, 0.19), (0.06, 0.23), (0.22, 0.05)]


def mace():
    d = HAFT
    grip = R_FIST
    ahead = (R_WRIST - R_ELBOW).normalized()
    arm('right', R_SHOULDER, R_ELBOW, R_WRIST, R_FIST + 0.07 * ahead)
    with bone('hand_r'):
        mace_parts()
    tip = grip + 1.0 * d
    hold('r', grip, tip, tip + V(0, -0.1, 0))


def mace_parts():
    d = HAFT
    grip = R_FIST
    tube('haft', grip - 0.17 * d, grip + HEAD * d, [(0, 0.036), (1, 0.036)], M['black'])
    cone('pommel', grip - 0.16 * d, grip - 0.3 * d, 0.056, 6, M['trim'], 30)
    tube('collar', grip + 0.33 * d, grip + 0.4 * d, [(0, 0.054), (1, 0.054)], M['trim'], phase=30)

    head = grip + HEAD * d
    rings = segment(head, head + d, [(-0.2, 0.058), (-0.13, 0.1), (0.13, 0.1), (0.2, 0.062)], 6, 30)
    verts, faces, _ = loft(rings)
    top, bottom = len(verts), len(verts) + 1
    verts += [head + 0.42 * d, head - 0.24 * d]
    faces += [(18 + i, 18 + (i + 1) % 6, top) for i in range(6)]
    faces += [(i, (i + 1) % 6, bottom) for i in range(6)]
    part('mace-core', verts, faces, M['iron'], inside=head)

    u = d.cross(V(0, 0, 1)).normalized()
    v = d.cross(u)
    for k in range(6):
        a = math.radians(60 * k)
        out = math.cos(a) * u + math.sin(a) * v
        across = d.cross(out)
        verts = []
        for along, r in FLANGE:
            p = head + along * d + r * out
            verts += [p + 0.012 * across, p - 0.012 * across]
        faces = wind(verts, [(0, 2, 4, 6)], outward=across)
        faces += wind(verts, [(1, 3, 5, 7)], outward=-across)
        faces += wind(verts, [(0, 2, 3, 1), (2, 4, 5, 3), (4, 6, 7, 5)], inside=head + 0.06 * out)
        part(f'flange-{k}', verts, faces, M['iron'])

    ahead = (R_WRIST - R_ELBOW).normalized()
    up = (d - d.dot(ahead) * ahead).normalized()
    across = ahead.cross(up)
    box('fist', R_FIST, [ahead, up, across], (0.072, 0.078, 0.08), M['black'], 0.86)
    centre = R_FIST + 0.015 * ahead + 0.04 * up - 0.075 * across
    box('thumb-right', centre, [ahead, up, across], (0.06, 0.03, 0.026), M['black'], 0.7)


# His clips are the 1★'s (../units/sauron.py), without the cape and the robe.
CLIPS = fit({
    'idle': ('ready', {'seconds': 2.8, 'breath': 0.8, 'sway': 0.6, 'crouch': 0.02}),
    'move': ('run', {'heavy': 0.6, 'stride': 0.4, 'lift': 0.2, 'lean': 8.0, 'off': 'high'}),
    'attack': ('smash', {'onto': True}),
    'cast': ('reap', {'turn': 55.0, 'begin': 1.0}),
    'stun': ('dazed', {'seconds': 1.4, 'low': 0.3, 'off_low': 0.7}),
    'death': ('knees', {'dropped': True, 'behind': 0.0, 'slump': 0.8, 'back': 0.15}),
    'victory': ('raise', {'out': 0.3, 'lean': 10.0}),
}, between=True)


def rig():
    return Rig(kind='large', clips=CLIPS)


def armour():
    """Everything above the legs and the skirt: the torso, the arms, the head and the pauldrons."""
    torso()
    ring_hand()
    head()
    pauldron('right', -1)
    pauldron('left', 1)


def build():
    reset()
    make_materials()
    leg('right', R_FOOT, R_YAW)
    leg('left', L_FOOT, L_YAW)
    skirt()
    lower = set(bpy.context.scene.objects)
    armour()
    mace()
    upper = [o for o in bpy.context.scene.objects if o not in lower]
    for o in upper:
        o.data.transform(Matrix.Translation(V(0, 0, LIFT)))
    lean(upper, V(0, 0, 1.0 + LIFT), 3)
    return rig()


def main():
    finish('sauron', budget=LARGE_BUDGET, rig=build())


if __name__ == '__main__':
    main()
