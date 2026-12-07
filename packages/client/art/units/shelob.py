"""Shelob: a Large Mordor Burglar at 5-cost (roster slice D, docs/roster-plan.md), in the Faceted style
(docs/viewer-spec.md section 4, Models).

After the book's words (The Two Towers, IV 9, "Shelob's Lair") and the films' creature design: "the
most loathly shape that he had ever beheld", a huge spider, "great horns she had, and behind her short
stalk-like neck was her huge swollen body, a vast bloated bag, swaying and sagging between her legs; its
great bulk was black, blotched with livid marks"; "her legs were bent, with great knobbed joints high
above her back", and "a forest of hairs" stood out on them, "and at each leg's end there was a claw".
So: a black, bloated abdomen blotched with livid marks, its sting a horn at its tip; a smaller
fore-body with a cluster of many eyes, glowing, and two fangs below them; and eight legs, their knees
arching high above her, spined, ending in claws. Large, built at her full size within her hex: her
body low, her abdomen about 1.0 to its top, her legs splayed to 0.88 from her centre and their knees
arching to 1.49, so she stands taller than a Man and as wide as her hex.

Her livery, a colour of her own (packages/client/src/livery.json), is on the marks across the top of
her abdomen, a chevron and a bar, and a band at each femur's knee, under its great knob, seen from in
front, from behind and from above; the other marks are a pale livid grey. Her eyes are a cluster of
small facets in an emissive material, the one bright part besides her livery, as the Balrog's fire is.
She has no fittings, so the hooked claws at her legs' ends are `trim`, which the client colours iron,
silver or gold by star level.

She is rigged as a creature of her own shape (../rig.py, Rig(kind='large-creature')): `root`; `body`,
her fore-body with her eyes, hanging from `root` where a figure's `hips` would be; `fang_l` and
`fang_r` on it; `abdomen`, hanging from `body`, and `sting`, its tip with the sting, from `abdomen`, so
her cast can curl it under and forward; and her legs, each a chain of three bones from the body out,
`leg_<n>_<k>_l` and `leg_<n>_<k>_r` (n from 1, the foremost, to 4, and k from 1 at the body to 3, the
claw): 30 bones, within a Large unit's 32. Her clips are her own, written here, as the Watcher's are
(units/watcher.py): her legs are placed by a small IK of their own (`channels()`), each claw on a
target on the ground or in the air, its foot laid the pose's way and its knee bent the pose's way, so
her feet stay planted as her body moves above them. Her long legs set her room: her body can rise only
about 0.2 before her knees leave her hex, so as she rears her first two pairs of legs rise with their
knees bent up and back over her, and her abdomen swings from her waist (`pedicel`).

- `idle`: crouched low, her legs lifting and testing the ground one by one round her, her forelegs
  reaching and tapping, her abdomen pulsing, her fangs working, 2.4 s.
- `move`: a scuttle, her legs in two sets of four stepping in turn (the first and third on one side
  with the second and fourth on the other), one cycle a hex, her body low and level, 0.6 s.
- `attack`: reared a little, her forelegs lifted and her fangs spread, then striking down with her
  fangs and slamming her forelegs ahead on frame 7, 0.67 s.
- `cast`, Sting of Shelob: she rears steeply, her first two pairs of legs raised, lifting her abdomen
  against her rear, then curls it under her and drives it forward between her legs, her forelegs
  spreading to let it through, the sting at the edge of her hex ahead at the release, the end of its
  0.5 s wind-up (frame 15); she holds it, then draws it back, 0.93 s.
- `stun`: her legs splayed as she sags, swaying, her abdomen sagging, 1.2 s.
- `death`: struck, she rears, then sinks, her forelegs curling in under her and her hind legs beside
  her abdomen, ending 1.11 tall inside her hex, 0.5 s.
- `victory`: rearing with her forelegs raised, then drumming them on the ground, and rearing again,
  held, 1.8 s.

Her 2★ gear model (shelob-2.py) is this model with the leavings of her prey in her web, on the same
rig; her 3★ book model (shelob-3.py) poses this one rearing over a bundle bound in her cords.

    blender --background --factory-startup --python-exit-code 1 --python shelob.py [-- <out.glb>]

Coordinates are Blender's: z up, the model faces -Y, so her left is +X.
"""

import math
import os
import sys

from mathutils import Quaternion, Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from clips import EASES, degrees_of, wave  # noqa: E402
from kit import (  # noqa: E402
    LARGE_BUDGET,
    V,
    bent_tube,
    bone,
    cone,
    finish,
    loft,
    material,
    nearest_on_polyline,
    part,
    reset,
    team_material,
    trim_material,
    wind,
)
from rig import FPS, Clip, Rig, aligning, joint, turn_of, two_bone  # noqa: E402

# Her colours (sRGB).
CHITIN = 0x1E1915  # her fore-body, black-brown
LEG = 0x2B231D  # her legs, a shade browner, so they read against her body
KNOB = 0x3C3128  # the knobbed joints
HIDE = 0x151210  # her abdomen, black
LIVID = 0x5C5849  # the livid marks that aren't her livery: a pale, sickly grey
FANG = 0x9E8F72  # her fangs and the sting's point, old horn
STING = 0x342920  # the sting
EYE = 0xE2EBA8  # her eyes, pale and glowing
EYE_GLOW = 0xB5C85A

M = {}  # materials by name, made once the scene is reset


def make_materials():
    M.update(
        team=team_material(),
        chitin=material('chitin', CHITIN, roughness=0.45),
        leg=material('leg', LEG, roughness=0.5),
        knob=material('knob', KNOB, roughness=0.5),
        hide=material('hide', HIDE, roughness=0.35),
        livid=material('livid', LIVID, roughness=0.6),
        fang=material('fang', FANG, roughness=0.5),
        sting=material('sting', STING, roughness=0.4),
        eyes=material('shelob-eyes', EYE, roughness=0.3, emission=EYE_GLOW, emission_strength=1.1),
        trim=trim_material(),
    )


def ring(y, rx, rz, cz, n, phase=0.0):
    """n points round an ellipse square to the Y axis at `y`, `rx` across and `rz` up round height `cz`,
    counter-clockwise seen from in front, the first `phase` degrees up from her left."""
    return [V(rx * math.cos(a), y, cz + rz * math.sin(a))
            for a in (math.radians(phase) + math.tau * i / n for i in range(n))]


def hull(name, rows, front, back, mats, paint=None, n=8, phase=0.0):
    """A closed faceted body along Y: rings at `rows` (y, half-width, half-height, centre height),
    drawn to a point at each end, its faces in `mats` by `paint(band, segment)` (0 to n - 1 round from
    `phase`, then the end caps as bands -1 and len(rows) - 1), or all the first."""
    rings = [ring(y, rx, rz, cz, n, phase) for y, rx, rz, cz in rows]
    verts, faces, bands = loft(rings)
    face_mats = [paint(b, k % n) if paint else 0 for k, b in enumerate(bands)]
    first, last = len(verts), len(verts) + 1
    verts += [Vector(front), Vector(back)]
    end = (len(rows) - 1) * n
    for i in range(n):
        faces.append((i, (i + 1) % n, first))
        face_mats.append(paint(-1, i) if paint else 0)
        faces.append((end + i, end + (i + 1) % n, last))
        face_mats.append(paint(len(rows) - 1, i) if paint else 0)
    axis = nearest_on_polyline([Vector(front)] + [V(0, y, cz) for y, _, _, cz in rows] + [Vector(back)])
    faces = wind(verts, faces, inside=axis)
    return part(name, verts, faces, mats, face_mats)


# Her fore-body --------------------------------------------------------------------------------------

BODY = [  # y, half-width, half-height, centre height: from her brow back to her waist
    (-0.53, 0.07, 0.06, 0.58),
    (-0.46, 0.15, 0.12, 0.58),
    (-0.34, 0.21, 0.15, 0.55),
    (-0.18, 0.22, 0.14, 0.52),
    (-0.05, 0.16, 0.11, 0.52),
    (0.04, 0.07, 0.06, 0.54),
]
BODY_FRONT, BODY_BACK = V(0, -0.555, 0.585), V(0, 0.065, 0.54)
THORAX = V(0, 0.0, 0.55)  # the body's bone turns about here, at the back of the fore-body
BROW = V(0, -0.5, 0.63)

# Her eyes, a cluster on the front of her fore-body: where each is, the way it looks, its size and its
# sides. Two great ones low in front and six smaller ones round and above them.
EYES = [
    (V(0.048, -0.538, 0.612), V(0.35, -1, 0.35), 0.03, 4),
    (V(0.105, -0.49, 0.648), V(0.9, -0.8, 0.5), 0.018, 3),
    (V(0.038, -0.505, 0.672), V(0.15, -0.7, 0.9), 0.019, 3),
    (V(0.098, -0.43, 0.69), V(0.5, -0.4, 1), 0.016, 3),
]


def fore_body():
    """Her fore-body, low and broad, its carapace faceted, with her eyes in front."""
    hull('fore-body', BODY, BODY_FRONT, BODY_BACK, [M['chitin']])
    for i, (c, look, r, k) in enumerate(EYES):
        for s in (1, -1):
            centre = V(s * c.x, c.y, c.z)
            nrm = V(s * look.x, look.y, look.z).normalized()
            u = nrm.orthogonal().normalized()
            w = nrm.cross(u)
            base = [centre - 0.004 * nrm + r * (math.cos(a) * u + math.sin(a) * w)
                    for a in (math.tau * j / k for j in range(k))]
            apex = centre + 0.55 * r * nrm
            part(f'eye-{i}-{s}', base + [apex], [(j, (j + 1) % k, k) for j in range(k)], M['eyes'],
                 inside=centre - 0.05 * nrm)
    joint('thorax', THORAX)
    joint('brow', BROW)


FANGS = [V(0.055, -0.50, 0.50), V(0.066, -0.585, 0.42), V(0.042, -0.595, 0.31)]  # on her left
FANG_TIP = V(0.022, -0.565, 0.235)


def fangs():
    """Her two fangs, hanging from under her eyes: a thick base in her chitin, curving down and in to
    a point of old horn."""
    for s, side in ((1, 'l'), (-1, 'r')):
        points = [V(s * p.x, p.y, p.z) for p in FANGS]
        tip = V(s * FANG_TIP.x, FANG_TIP.y, FANG_TIP.z)
        with bone(f'fang_{side}'):
            bent_tube(f'fang-{side}', points, [0.05, 0.036, 0.022], [M['chitin'], M['fang']], band_mats=[0, 1],
                      n=5, end=tip)
        joint(f'fang_base_{side}', points[0])
        joint(f'fang_tip_{side}', tip)


# Her abdomen ----------------------------------------------------------------------------------------

ABDOMEN = [  # y, half-width, half-height, centre height: from her waist back to the sting
    (0.02, 0.10, 0.08, 0.57),
    (0.10, 0.29, 0.24, 0.63),
    (0.23, 0.41, 0.34, 0.67),
    (0.38, 0.44, 0.36, 0.67),
    (0.52, 0.40, 0.32, 0.64),
    (0.62, 0.29, 0.23, 0.59),
    (0.69, 0.15, 0.12, 0.55),
]
ABDOMEN_FRONT, ABDOMEN_TIP = V(0, -0.02, 0.57), V(0, 0.73, 0.53)
ABDOMEN_SIDES = 10  # round it, the first face on top (ABDOMEN_PHASE)
ABDOMEN_PHASE = 72
PEDICEL = V(0, 0.03, 0.6)  # her waist, where the abdomen turns
# The marks on her abdomen, by band (0 the first, from her waist back) and face (0 on top, then round
# to her right, 9 to her left): her livery's across the top, a chevron and a bar, and the livid grey's
# blotched down her sides.
MARKS = {
    'team': {(1, 9), (1, 1), (2, 0), (3, 9), (3, 0), (3, 1), (4, 0)},
    'livid': {(1, 0), (2, 2), (2, 8), (3, 3), (3, 7), (4, 2), (4, 8), (5, 0), (2, 4), (4, 6)},
}
STING_LINE = [V(0, 0.62, 0.56), V(0, 0.72, 0.51), V(0, 0.775, 0.43)]
STING_POINT = V(0, 0.775, 0.34)


def abdomen():
    """Her abdomen, a vast bloated bag, black and blotched, its marks across the top in her livery."""

    def paint(band, face):
        for k, name in enumerate(('team', 'livid'), 1):
            if (band, face) in MARKS[name]:
                return k
        return 0

    hull('abdomen', ABDOMEN, ABDOMEN_FRONT, ABDOMEN_TIP, [M['hide'], M['team'], M['livid']], paint,
         n=ABDOMEN_SIDES, phase=ABDOMEN_PHASE)
    joint('pedicel', PEDICEL)
    joint('sting_base', STING_LINE[0])


def sting():
    """Her sting, a horn at the abdomen's tip curving down, its point of old horn."""
    bent_tube('sting', STING_LINE, [0.06, 0.045, 0.03], [M['sting'], M['fang']], band_mats=[0, 1], n=5,
              end=STING_POINT)
    joint('sting_tip', STING_POINT)


# Her legs -------------------------------------------------------------------------------------------
#
# Four on each side: each leg's angle round from straight ahead to her side, its hip on her fore-body
# (on her left), how high its knee arches, how far out from her centre its claw stands and how high its
# ankle is. The knee is KNEE of the way out from the hip to the claw, the ankle ANKLE of the way.
LEGS = {
    1: (32, V(0.11, -0.40, 0.54), 1.30, 0.84, 0.3),
    2: (68, V(0.16, -0.31, 0.54), 1.40, 0.86, 0.32),
    3: (108, V(0.17, -0.20, 0.54), 1.33, 0.86, 0.32),
    4: (134, V(0.13, -0.10, 0.54), 1.20, 0.82, 0.3),
}
KNEE, ANKLE = 0.56, 0.9
SIDES = (('l', 1), ('r', -1))
LEG_SIDES = 5  # facets round a leg


def leg_joints(n, s):
    """Leg n's joints on side s (1 her left, -1 her right): hip, knee, ankle and claw."""
    angle, hip, knee_z, reach, ankle_z = LEGS[n]
    a = math.radians(angle)
    hip = V(s * hip.x, hip.y, hip.z)
    claw = V(s * reach * math.sin(a), -reach * math.cos(a), 0)
    out = V(claw.x - hip.x, claw.y - hip.y, 0)
    knee = V(hip.x + KNEE * out.x, hip.y + KNEE * out.y, knee_z)
    ankle = V(hip.x + ANKLE * out.x, hip.y + ANKLE * out.y, ankle_z)
    return hip, knee, ankle, claw


def leg(n, side, s):
    """Leg n: its femur, bowed out a little and swelling to the great knob of its knee, banded in her
    livery; its tibia, spined, down to the knob of its ankle; and its foot, tapering to a hooked claw."""
    hip, knee, ankle, claw = leg_joints(n, s)
    out = V(claw.x - hip.x, claw.y - hip.y, 0).normalized()
    with bone(f'leg_{n}_1_{side}'):
        points = [hip, hip.lerp(knee, 0.5) - 0.03 * out + V(0, 0, 0.03), hip.lerp(knee, 0.86), knee]
        peak = knee + 0.07 * (knee - points[2]).normalized() + V(0, 0, 0.03)
        bent_tube(f'femur-{n}-{side}', points, [0.05, 0.046, 0.064, 0.078], [M['leg'], M['team']],
                  band_mats=[0, 0, 1], n=LEG_SIDES, phase=18 * s, end=peak)
    with bone(f'leg_{n}_2_{side}'):
        points = [knee, knee.lerp(ankle, 0.1), knee.lerp(ankle, 0.5) + 0.06 * out, knee.lerp(ankle, 0.92), ankle]
        bent_tube(f'tibia-{n}-{side}', points, [0.06, 0.054, 0.04, 0.048, 0.05],
                  [M['knob'], M['leg']], band_mats=[0, 1, 1, 0], n=LEG_SIDES, phase=18 * s,
                  start=knee + 0.015 * (knee - points[1]).normalized())
        # Spines standing out and down from the tibia, on its outer side.
        way = (ankle - knee).normalized()
        across = way.cross(V(0, 0, 1)).normalized() * s
        if across.dot(out) < 0:
            across = -across
        for k, t in enumerate((0.3, 0.62)):
            base = knee.lerp(ankle, t) + 0.06 * out * (1 - abs(t - 0.5) / 0.5)
            tip = base + 0.075 * (0.8 * across + 0.2 * way + V(0, 0, 0.25)).normalized()
            cone(f'spine-{n}-{side}-{k}', base - 0.012 * across, tip, 0.016, M['leg'], n=3, back=None)
    with bone(f'leg_{n}_3_{side}'):
        points = [ankle, ankle.lerp(claw, 0.55), ankle.lerp(claw, 0.84)]
        bent_tube(f'foot-{n}-{side}', points, [0.048, 0.034, 0.026], M['leg'], n=LEG_SIDES, phase=18 * s)
        bend = 0.03 * out
        cone(f'claw-{n}-{side}', points[-1], claw + bend * 0.3, 0.027, M['trim'], n=LEG_SIDES, phase=18 * s,
             back=None)
    for k, at in enumerate((hip, knee, ankle, claw)):
        joint(f'leg_{n}_{side}_{k}', at)


def legs():
    for n in LEGS:
        for side, s in SIDES:
            leg(n, side, s)


def bones():
    out = {
        'body': ('root', 'thorax', 'brow'),
        'fang_l': ('body', 'fang_base_l', 'fang_tip_l'),
        'fang_r': ('body', 'fang_base_r', 'fang_tip_r'),
        'abdomen': ('body', 'pedicel', 'sting_base'),
        'sting': ('abdomen', 'sting_base', 'sting_tip'),
    }
    for n in LEGS:
        for side, _ in SIDES:
            for k in (1, 2, 3):
                parent = 'body' if k == 1 else f'leg_{n}_{k - 1}_{side}'
                out[f'leg_{n}_{k}_{side}'] = (parent, f'leg_{n}_{side}_{k - 1}', f'leg_{n}_{side}_{k}')
    return out


# Posing ---------------------------------------------------------------------------------------------
#
# A pose is a dict: the turns (pitch, tilt, yaw, in degrees, rig.py) of `body`, `abdomen`, `sting`,
# `fang_l` and `fang_r`, where the body and the abdomen move to (`body_at`, `abdomen_at`), and for each
# leg, named (n, side), where its claw goes and how its foot lies: as an offset from where the claw
# stands (`claw`) and a turn of the foot from how it lies (`foot`), or outright (`claw_at`, a point,
# and `sole`, the way from the ankle to the claw), and the way its knee bends (`knee`), all on the
# ground's frame. Left out, each is as it stands. `channels()` turns a pose into the rig's channels,
# placing each leg by IK: its foot laid along its line to the claw, its femur and tibia reaching the
# ankle, the knee bending its way.

LEG_IDS = [(n, side) for n in LEGS for side, _ in SIDES]
TURNS = ('body', 'abdomen', 'sting', 'fang_l', 'fang_r')
MOVES = ('body_at', 'abdomen_at')


class Legs:
    """Each leg's measurements as it stands, from the rig's joints."""

    def __init__(self, rig):
        self.rest = {}
        for n, side in LEG_IDS:
            hip, knee, ankle, claw = (rig.joint(f'leg_{n}_{side}_{k}') for k in range(4))
            hinge = (knee - hip).cross(ankle - knee).normalized()
            line = (ankle - hip).normalized()
            pole = (knee - hip) - (knee - hip).dot(line) * line
            self.rest[(n, side)] = (hip, knee, ankle, claw, hinge, pole.normalized())


_LEGS = {}


def measured(rig):
    if id(rig) not in _LEGS:
        _LEGS[id(rig)] = Legs(rig)
    return _LEGS[id(rig)]


def resolved(rig, pose):
    """A pose with every value given outright: each turn and move, and each leg's `claw_at`, `sole` and
    `knee`, so two poses mix value by value (mixed())."""
    out = {name: tuple(pose.get(name, (0, 0, 0))) for name in TURNS + MOVES}
    for n, side in LEG_IDS:
        _, _, ankle0, claw0, _, pole = measured(rig).rest[(n, side)]
        claw = pose.get(('claw_at', n, side))
        if claw is None:
            claw = claw0 + V(*pose.get(('claw', n, side), (0, 0, 0)))
        sole = pose.get(('sole', n, side))
        if sole is None:
            sole = turn_of(pose.get(('foot', n, side), (0, 0, 0))) @ (claw0 - ankle0).normalized()
        out[('claw_at', n, side)] = tuple(claw)
        out[('sole', n, side)] = tuple(Vector(sole).normalized())
        out[('knee', n, side)] = tuple(pose.get(('knee', n, side), pole))
    return out


def channels(rig, pose):
    """The rig's channels for a pose (above)."""
    pose = resolved(rig, pose) if ('claw_at', 1, 'l') not in pose else pose
    ch = {name: V(*pose[name]) for name in TURNS + MOVES}
    body = rig.solve({'body': ch['body'], 'body_at': ch['body_at']})['body']
    rest = measured(rig).rest
    for n, side in LEG_IDS:
        hip0, knee0, ankle0, claw0, hinge, _ = rest[(n, side)]
        claw = V(*pose[('claw_at', n, side)])
        ankle = claw - (claw0 - ankle0).length * V(*pose[('sole', n, side)]).normalized()
        hip = body(hip0)
        knee, end = two_bone(hip, ankle, (knee0 - hip0).length, (ankle0 - knee0).length,
                             V(*pose[('knee', n, side)]))
        bent = (knee - hip).cross(end - knee)
        bent = bent.normalized() if bent.length > 1e-9 else body.turn @ hinge
        femur = aligning(knee0 - hip0, hinge, knee - hip, bent)
        tibia = aligning(ankle0 - knee0, hinge, end - knee, bent)
        sole = aligning(claw0 - ankle0, hinge, claw - end, bent)
        ch[f'leg_{n}_1_{side}'] = degrees_of(body.turn.inverted() @ femur)
        ch[f'leg_{n}_2_{side}'] = degrees_of(femur.inverted() @ tibia)
        ch[f'leg_{n}_3_{side}'] = degrees_of(tibia.inverted() @ sole)
    return ch


def mixed(a, b, u):
    """A pose a share `u` of the way from resolved pose `a` to resolved pose `b`, value by value."""
    return {key: tuple(x + (y - x) * u for x, y in zip(a[key], b[key])) for key in a}


def keyed(rig, keys):
    """A one-shot pose function from keys, [(frame, ease, pose)], each pose eased into from the key
    before with its ease (clips.EASES); before the first key the first pose, after the last the last."""
    keys = [(f, ease, resolved(rig, pose)) for f, ease, pose in keys]

    def at(f):
        if f <= keys[0][0]:
            return channels(rig, keys[0][2])
        for (f0, _, p0), (f1, ease, p1) in zip(keys, keys[1:]):
            if f <= f1:
                return channels(rig, mixed(p0, p1, EASES[ease]((f - f0) / (f1 - f0))))
        return channels(rig, keys[-1][2])

    return at


def legs_set(pose, legs, claw=None, foot=None):
    """A pose with the claws and feet of some legs set to the same offset and turn, given for the left
    side and mirrored for the right (x and the tilt and yaw negated)."""
    out = dict(pose)
    for n, side in legs:
        s = 1 if side == 'l' else -1
        if claw is not None:
            out[('claw', n, side)] = (s * claw[0], claw[1], claw[2])
        if foot is not None:
            out[('foot', n, side)] = (foot[0], s * foot[1], s * foot[2])
    return out


def fangs_open(pose, yaw, pitch=0.0):
    """Her fangs spread `yaw` degrees out (or in, below 0) and tipped `pitch` degrees, forward below 0."""
    return {**pose, 'fang_l': (pitch, 0, yaw), 'fang_r': (pitch, 0, -yaw)}


def both(n):
    return [(n, 'l'), (n, 'r')]


FORE = both(1)


def out_of(n, side, r):
    """The point `r` from her centre on the ground along leg n's line, and the way out along it."""
    a = math.radians(LEGS[n][0])
    s = 1 if side == 'l' else -1
    way = V(s * math.sin(a), -math.cos(a), 0)
    return r * way, way

# Her clips ------------------------------------------------------------------------------------------


def idle(rig):
    """Crouched low, her legs shifting and testing the ground one by one round her, the forelegs reaching
    out and tapping; her abdomen pulsing, her fore-body turning to look about, her fangs working. 2.4 s."""
    n = round(2.4 * FPS)
    order = [(1, 'l'), (3, 'r'), (2, 'l'), (4, 'r'), (1, 'r'), (3, 'l'), (2, 'r'), (4, 'l')]
    span = n // len(order)

    def pose(f):
        p = {
            'body': (1.5 * wave(f, n, 2, 0.1), 1.2 * wave(f, n, 1, 0.3), 5 * wave(f, n, 1)),
            'body_at': (0, 0, -0.04 + 0.008 * wave(f, n, 2)),
            'abdomen': (-2 + 2.5 * wave(f, n, 3), 0, -3 * wave(f, n, 1, 0.15)),
            'abdomen_at': (0, 0, 0.01 * wave(f, n, 3, 0.25)),
            'sting': (3 * wave(f, n, 3, 0.4), 0, 0),
        }
        p = fangs_open(p, 4 + 5 * wave(f, n, 4), 3 * wave(f, n, 4, 0.25))
        for i, (leg_n, side) in enumerate(order):
            u = ((f - i * span) % n) / span
            lift = math.sin(math.pi * u) if u < 1 else 0.0
            s = 1 if side == 'l' else -1
            if leg_n == 1:  # the forelegs reach out ahead and tap
                p[('claw', leg_n, side)] = (s * -0.03 * lift, -0.04 * lift, 0.11 * lift)
                p[('foot', leg_n, side)] = (-25 * lift, 0, 0)
            else:
                p[('claw', leg_n, side)] = (0, 0, 0.05 * lift)
        return channels(rig, p)

    return Clip(n, pose, loop=True)


def move(rig):
    """A scuttle, one cycle a hex: her legs in two sets of four stepping in turn, the first and third on
    one side with the second and fourth on the other, each lifted and swung ahead as the other set
    pushes back; her body low and level, bobbing at each footfall. 0.6 s."""
    n = round(0.6 * FPS)
    first = {(1, 'l'), (3, 'l'), (2, 'r'), (4, 'r')}
    strides = {1: 0.07, 2: 0.12, 3: 0.12, 4: 0.07}  # the fore and hind legs shorter, to keep in the hex
    lift = 0.13

    def pose(f):
        u = f / n
        p = {
            'body': (0, 1.5 * wave(f, n, 1, 0.25), 2.5 * wave(f, n, 1)),
            'body_at': (0, 0, -0.05 + 0.014 * wave(f, n, 2, 0.25)),
            'abdomen': (-2 + 2 * wave(f, n, 2), 0, -3.5 * wave(f, n, 1, 0.1)),
            'sting': (2 * wave(f, n, 2, 0.3), 0, 0),
        }
        p = fangs_open(p, 3, 0)
        for leg_n, side in LEG_IDS:
            stride = strides[leg_n]
            v = (u + (0.0 if (leg_n, side) in first else 0.5)) % 1.0
            if v < 0.5:  # planted, pushed back under her as she goes forward
                dy = -stride + 2 * stride * (v / 0.5)
                dz = 0.0
            else:  # lifted and swung ahead
                w = EASES['smooth']((v - 0.5) / 0.5)
                dy = stride - 2 * stride * w
                dz = lift * math.sin(math.pi * (v - 0.5) / 0.5) * (1.0 if leg_n in (1, 4) else 0.8)
            p[('claw', leg_n, side)] = (0, dy, dz)
            p[('foot', leg_n, side)] = (-18 * dz / lift, 0, 0)
        return channels(rig, p)

    return Clip(n, pose, loop=True)


def attack(rig):
    """Reared a little, her forelegs lifted and her fangs spread; then striking down and ahead with her
    fangs, her forelegs slammed down before her, the blow on frame 7 as the sim lands it; then settling
    back. 0.67 s."""
    t = rig.timing.strike
    n = round(0.67 * FPS)
    reared = fangs_open({'body': (-12, 0, 0), 'body_at': (0, 0, 0.1), 'abdomen': (6, 0, 0)}, 22, -15)
    reared = legs_set(reared, FORE, claw=(-0.14, -0.02, 0.42), foot=(-70, 0, 0))
    reared = legs_set(reared, both(2), claw=(-0.03, -0.02, 0.1), foot=(-20, 0, 0))
    high = fangs_open({'body': (-17, 0, 0), 'body_at': (0, 0, 0.14), 'abdomen': (8, 0, 0)}, 30, -22)
    high = legs_set(high, FORE, claw=(-0.15, -0.0, 0.55), foot=(-90, 0, 0))
    high = legs_set(high, both(2), claw=(-0.03, -0.02, 0.12), foot=(-22, 0, 0))
    strike = fangs_open({'body': (15, 0, 0), 'body_at': (0, -0.24, -0.04), 'abdomen': (-6, 0, 0)}, -8, -12)
    strike = legs_set(strike, FORE, claw=(-0.06, -0.2, 0.004), foot=(10, 0, 0))
    strike = legs_set(strike, both(2), claw=(0, -0.1, 0))
    follow = fangs_open({'body': (11, 0, 0), 'body_at': (0, -0.2, -0.05), 'abdomen': (-4, 0, 0)}, -6, -6)
    follow = legs_set(follow, FORE, claw=(-0.06, -0.19, 0))
    follow = legs_set(follow, both(2), claw=(0, -0.08, 0))
    keys = [(0, 'smooth', reared), (t - 3, 'out', high), (t, 'in', strike), (t + 3, 'out', follow),
            (n, 'smooth', {})]
    return Clip(n, keyed(rig, keys), marks={'strike': t})


def reared_legs(p, lift=1.0):
    """Her threat as she rears: her first two pairs of legs raised high before her, the first pair's
    knees bent up and back over her and the second's up and in, so they keep to her room and clear of
    her body, as she stands on the other two."""
    p.update(legs_set({}, FORE, claw=(-0.12, 0.02, 0.62 * lift), foot=(-105 * lift, 0, 0)))
    p.update(legs_set({}, both(2), claw=(-0.16, -0.06, 0.48 * lift), foot=(-75 * lift, 0, 0)))
    for side, s in SIDES:
        p[('knee', 1, side)] = (-s * 0.12, 0.35, 1)
        p[('knee', 2, side)] = (-s * 0.3, 0, 1)
    return p


def cast(rig):
    """Sting of Shelob: she rears up steeply through the wind-up, her forelegs raised and her fangs
    spread, her abdomen swinging down under her; at the release she lunges, the abdomen curled forward
    between her legs, driving the sting into the hex ahead; she holds it there a moment, then draws it
    back and settles. 0.93 s."""
    h = rig.timing.release
    n = 28
    gather = reared_legs(fangs_open({'body': (-8, 0, 0), 'body_at': (0, 0.02, 0.06), 'abdomen': (8, 0, 0)}, 8), 0.3)
    # Rearing tips her abdomen back into the ground, so it is lifted against the rear and swung down
    # under her only once she is up: down as she curls, forward as she lunges.
    rear = fangs_open({'body': (-40, 0, 0), 'body_at': (0, 0.02, 0.2), 'abdomen': (24, 0, 0),
                       'sting': (-20, 0, 0)}, 26, -10)
    curl = fangs_open({'body': (-44, 0, 0), 'body_at': (0, -0.02, 0.22), 'abdomen': (-52, 0, 0),
                       'sting': (-60, 0, 0)}, 30, -14)
    thrust = fangs_open({'body': (-34, 0, 0), 'body_at': (0, -0.24, 0.18), 'abdomen': (-122, 0, 0),
                         'sting': (-45, 0, 0)}, 24, -10)
    back = fangs_open({'body': (-30, 0, 0), 'body_at': (0, -0.08, 0.2), 'abdomen': (20, 0, 0),
                       'sting': (-10, 0, 0)}, 14, -4)
    for p, lift in ((rear, 1.0), (curl, 1.05), (thrust, 0.95), (back, 0.7)):
        reared_legs(p, lift)
    # As she lunges her forelegs spread wide, to let the abdomen through between them.
    thrust.update(legs_set({}, FORE, claw=(0.08, -0.02, 0.6), foot=(-100, 0, 0)))
    keys = [(0, 'smooth', gather), (h - 7, 'smooth', rear), (h - 2, 'smooth', curl), (h, 'in', thrust),
            (h + 4, 'out', thrust), (h + 9, 'smooth', back), (n, 'smooth', {})]
    return Clip(n, keyed(rig, keys), marks={'height': h})


def stun(rig):
    """Dazed: her body sagging low so her legs splay, swaying from side to side, her abdomen sagging
    behind her, her fangs hanging open. 1.2 s."""
    n = round(1.2 * FPS)

    def pose(f):
        p = {
            'body': (4 + 2 * wave(f, n, 1, 0.25), 6 * wave(f, n, 1), 4 * wave(f, n, 1, 0.1)),
            'body_at': (0.03 * wave(f, n, 1), 0, -0.13 + 0.012 * wave(f, n, 2)),
            'abdomen': (-10 + 2 * wave(f, n, 2), -4 * wave(f, n, 1, 0.2), 0),
            'sting': (-8, 0, 0),
        }
        return channels(rig, fangs_open(p, 12 + 2 * wave(f, n, 2), 8))

    return Clip(n, pose, loop=True)


def death(rig):
    """Struck, she rears, her forelegs flung up; then she sinks, her abdomen settling on the ground and
    her legs curling in over and under her as a dead spider's do, ending low and inside her hex. 0.5 s."""
    n = round(0.5 * FPS)
    struck = fangs_open({'body': (-14, 0, 0), 'body_at': (0, 0, 0.1), 'abdomen': (8, 0, 0)}, 24)
    struck = legs_set(struck, FORE, claw=(-0.12, 0.0, 0.32), foot=(-60, 0, 0))
    curled = fangs_open({'body': (-4, 4, 0), 'body_at': (0, 0, -0.26), 'abdomen': (5, 3, 0),
                         'sting': (-12, 0, 0)}, -6, 30)
    for leg_n, side in LEG_IDS:
        hind = leg_n >= 3  # the hind legs curl beside her abdomen, their knees out, not into it
        at, way = out_of(leg_n, side, 0.62 if hind else 0.5)
        curled[('claw_at', leg_n, side)] = tuple(at + V(0, 0, 0.05))
        curled[('sole', leg_n, side)] = tuple(-0.5 * way + V(0, 0, -0.85))
        knee = 0.5 * way + V(0, 0, 0.25) if hind else -0.6 * way + V(0, 0, 0.35)
        curled[('knee', leg_n, side)] = tuple(knee)
    keys = [(0, 'smooth', {}), (4, 'out', struck), (n, 'in', curled)]
    return Clip(n, keyed(rig, keys))


def victory(rig):
    """She rears with her forelegs raised high, then drums them on the ground before her, one and the
    other, and rears again, her forelegs held up and her fangs spread. 1.8 s."""
    n = round(1.8 * FPS)

    def reared(lift=1.0):
        p = fangs_open({'body': (-22 * lift, 0, 0), 'body_at': (0, 0, 0.22 * lift),
                        'abdomen': (10 * lift, 0, 0), 'sting': (8 * lift, 0, 0)}, 26 * lift, -12 * lift)
        p = legs_set(p, FORE, claw=(-0.08, 0.02, 0.72 * lift), foot=(-120 * lift, 0, 0))
        for side, s in SIDES:  # the raised forelegs' knees bent up, clear of her fore-body
            p[('knee', 1, side)] = (s * 0.1, 0.05, 1)
        return legs_set(p, both(2), claw=(-0.03, 0, 0.2 * lift), foot=(-30 * lift, 0, 0))

    def drum(down):
        p = fangs_open({'body': (2, 0, 0), 'body_at': (0, -0.03, 0.02), 'abdomen': (4, 0, 0)}, 14)
        for side in ('l', 'r'):
            s = 1 if side == 'l' else -1
            if side == down:
                p[('claw', 1, side)] = (-s * 0.08, -0.1, 0.003)
            else:
                p[('claw', 1, side)] = (-s * 0.06, -0.06, 0.34)
                p[('foot', 1, side)] = (-60, 0, 0)
            p[('knee', 1, side)] = (s * 0.1, 0.05, 1)
        return p

    keys = [(0, 'smooth', {}), (10, 'out', reared()), (16, 'smooth', reared(0.95)),
            (20, 'in', drum('l')), (24, 'out', drum('r')), (28, 'in', drum('l')), (32, 'out', drum('r')),
            (36, 'in', drum('l')), (46, 'out', reared()), (n, 'smooth', reared(0.97))]
    return Clip(n, keyed(rig, keys))


CLIPS = {'idle': idle, 'move': move, 'attack': attack, 'cast': cast, 'stun': stun, 'death': death,
         'victory': victory}


def build(gear=None, book=None):
    """Makes her in a fresh scene, every part bound to its bone and its joints marked, and returns the
    rig to finish() her with. Her 2★ model (shelob-2.py) passes the leavings of her prey as `gear`, and
    her 3★ model (shelob-3.py) its book moment as `book`, each made once she is built."""
    reset()
    make_materials()
    with bone('body'):
        fore_body()
    fangs()
    with bone('abdomen'):
        abdomen()
    with bone('sting'):
        sting()
    legs()
    for extra in (gear, book):
        if extra is not None:
            extra()
    return Rig(kind='large-creature', bones=bones(), clips=dict(CLIPS))


def main():
    finish('shelob', budget=LARGE_BUDGET, rig=build())


if __name__ == '__main__':
    main()
