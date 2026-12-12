"""Film-look study, Boromir b: Captain at Osgiliath (designs.json).

Design a (boromir-a.py), copied and changed: the same light-brown hair and auburn beard, bare-headed,
now in the plate of Gondor: a steel breastplate with a high collar standing up round his neck, steel
pauldrons edged in blued steel, a fauld of blued lames over mail to his knees, mail sleeves and steel
vambraces. The Horn of Gondor is raised to his lips in his left hand, his sword ready in his right,
and behind him stands the Steward's plain white banner, planted. His cloak, in the team colour, hangs
from his shoulders behind the pauldrons; the fur collar, the shield and the baldric are left off.

The rig is Boromir's: the same bones and clips. His left hand holds the horn at his lips as built, as
his cast (`horn`) brings it there; the banner's pole stands on the ground, bound to `root`, so it stays
planted whatever he does.

    blender --background --factory-startup --python-exit-code 1 --python boromir-b.py [-- <out.glb>]

Coordinates are Blender's: z up, the model faces -Y, so his right hand is at -X.
"""

import math
import os
import sys

from mathutils import Matrix, Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from kit import (
    BOOTS,
    CLOTH,
    EYES,
    STEEL,
    WOOD,
    V,
    bent_tube,
    bone,
    box,
    cone,
    ellipse,
    finish,
    loft,
    material,
    on_surface,
    part,
    path_rings,
    reset,
    segment,
    team_material,
    trim_material,
    tube,
    wind,
)
from clips import fit
from rig import Rig, hold, joint

SKIN = 0xD9A280
HAIR = 0x8A6A4A
BEARD = 0x7E5232
PLATE = 0xB3BAC2
BLUED = 0x5D6A7C
MAIL = 0x5E656E
WHITE = 0xE8E4DA
IVORY = 0xD8C9A3
HOLLOW = 0x3B2E24
BUFF = 0xA5793F

M = {}


def make_materials():
    M.update(
        team=team_material(),
        plate=material('plate', PLATE, roughness=0.5, metallic=0.15),
        blued=material('blued', BLUED, roughness=0.55, metallic=0.15),
        mail=material('mail', MAIL, roughness=0.8, metallic=0.05),
        white=material('white', WHITE, roughness=0.9),
        wood=material('wood', WOOD, roughness=0.85),
        steel=material('steel', STEEL, roughness=0.5, metallic=0.1),
        skin=material('skin', SKIN, roughness=0.85),
        hair=material('hair', HAIR, roughness=0.9),
        beard=material('beard', BEARD, roughness=0.9),
        belt=material('belt', BUFF, roughness=0.8),
        boots=material('boots', BOOTS, roughness=0.9),
        cloth=material('cloth', CLOTH, roughness=0.9),
        horn=material('horn', IVORY, roughness=0.6),
        hollow=material('hollow', HOLLOW, roughness=0.9),
        eyes=material('eyes', EYES, roughness=0.6),
        trim=trim_material(),
    )


R_HIP, R_ANKLE, R_YAW = V(-0.095, -0.01, 0.66), V(-0.165, -0.1, 0.11), -10
L_HIP, L_ANKLE, L_YAW = V(0.095, 0.02, 0.66), V(0.165, 0.095, 0.11), 16

FOOT = [
    (0.0, [(0.074, -0.016), (0.062, 0.082), (0.056, -0.172)]),
    (0.07, [(0.074, -0.008), (0.064, 0.084), (0.056, -0.132)]),
    (0.17, [(0.068, 0.004), (0.06, 0.068), (0.054, -0.054)]),
]
SHAFT = [(0.40, 0.08)]
KNEE_Z, KNEE_AHEAD = 0.39, 0.012


def leg(side, hip, ankle, yaw):
    s = side[0]
    turn = Matrix.Rotation(math.radians(yaw), 3, 'Z')
    at = V(ankle.x, ankle.y, 0)
    up = hip - ankle

    def axis(z):
        return ankle + up * ((z - ankle.z) / up.z) if z > ankle.z else V(at.x, at.y, z)

    rings = []
    for z, (side_, heel, toe) in FOOT:
        outline = [side_, heel, (-heel[0], heel[1]), (-side_[0], side_[1]), (-toe[0], toe[1]), toe]
        rings.append([at + turn @ V(x, y, z) for x, y in outline])
    for z, r in SHAFT:
        c = axis(z)
        rings.append([c + turn @ V(r * math.cos(a), r * math.sin(a), 0)
                      for a in (math.radians(60 * i) for i in range(6))])
    with bone(f'foot_{s}'):
        verts, faces, _ = loft(rings[:3])
        part(f'boot-{side}', verts, faces, M['boots'], inside=lambda c: axis(c.z))
    with bone(f'shin_{s}'):
        verts, faces, _ = loft(rings[2:])
        part(f'shaft-{side}', verts, faces, M['boots'], inside=lambda c: axis(c.z))
    with bone(f'thigh_{s}'):
        tube(f'thigh-{side}', hip, axis(0.38), [(0, 0.095), (1, 0.074)], M['cloth'])
    joint(f'hip_{s}', hip)
    joint(f'knee_{s}', axis(KNEE_Z) + KNEE_AHEAD * (turn @ V(0, -1, 0)))
    joint(f'ankle_{s}', ankle)
    joint(f'toe_{s}', at + turn @ V(0, -0.15, 0.03))


def legs():
    leg('right', R_HIP, R_ANKLE, R_YAW)
    leg('left', L_HIP, L_ANKLE, L_YAW)


TORSO = [
    (0.42, 0.222, 0.186, 0.0),
    (0.55, 0.23, 0.19, 0.0),
    (0.645, 0.2, 0.155, 0.0),
    (0.70, 0.186, 0.14, -0.004),
    (0.76, 0.19, 0.142, -0.004),
]
TORSO_BANDS = [0, 1, 1, 2]
CHEST = [
    (0.73, 0.18, 0.132, -0.004),
    (0.89, 0.244, 0.172, -0.012),
    (0.975, 0.232, 0.146, 0.0),
    (1.0, 0.08, 0.074, 0.01),
]
PELVIS, WAIST = V(0, 0.0, 0.64), V(0, -0.004, 0.73)


def torso():
    rings = [ellipse(0, cy, z, rx, ry, 8, 22.5) for z, rx, ry, cy in TORSO]
    verts, faces, bands = loft(rings)
    face_mats = [TORSO_BANDS[b] for b in bands]
    with bone('hips'):
        part('skirt', verts, faces, [M['mail'], M['plate'], M['belt']], face_mats, inside=lambda c: V(0, 0, c.z))
        axes = [V(0, -1, 0), V(1, 0, 0), V(0, 0, 1)]
        box('buckle', V(0, -0.144, 0.73), axes, (0.014, 0.032, 0.03), M['trim'], 0.75)
    rings = [ellipse(0, cy, z, rx, ry, 8, 22.5) for z, rx, ry, cy in CHEST]
    verts, faces, _ = loft(rings)
    with bone('spine'):
        part('chest', verts, faces, M['plate'], inside=lambda c: V(0, 0, c.z))
        foot = ellipse(0, 0.012, 0, 0.168, 0.15, 8, 22.5, [0.95] * 8)
        rim_z = [1.09 + 0.065 * math.sin(math.radians(22.5 + 45 * i)) for i in range(8)]
        lip = ellipse(0, 0.018, 0, 0.15, 0.142, 8, 22.5, [z - 0.035 for z in rim_z])
        rim = ellipse(0, 0.024, 0, 0.19, 0.18, 8, 22.5, rim_z)
        verts, faces, bands = loft([foot, lip, rim])
        part('collar', verts, faces, [M['plate'], M['blued']], [0 if b == 0 else 1 for b in bands],
             inside=lambda c: V(0, 0.012, c.z))
    joint('pelvis', PELVIS)
    joint('waist', WAIST)


HEAD = [
    (1.03, (0.08, 0.012), (0.058, 0.064), 0.078, (0.06, -0.056), -0.07),
    (1.085, (0.106, 0.004), (0.074, 0.076), 0.092, (0.084, -0.098), -0.13),
    (1.16, (0.124, -0.002), (0.093, 0.088), 0.106, (0.092, -0.106), -0.136),
    (1.245, (0.128, 0.002), (0.102, 0.096), 0.118, (0.096, -0.104), -0.126),
    (1.315, (0.13, 0.008), (0.104, 0.102), 0.124, (0.094, -0.108), -0.127),
    (1.35, (0.128, 0.011), (0.102, 0.102), 0.124, (0.088, -0.102), -0.118),
    (1.39, (0.104, 0.016), (0.084, 0.09), 0.108, (0.072, -0.082), -0.092),
]
CROWN = V(0, 0.018, 1.428)
SKIN_FACES = [set(), set(), {5, 6}, {5, 6}, {5, 6}, {5, 6}]
BEARD_FACES = [{4, 5, 6, 7}, {4, 5, 6, 7}, {4, 7}, set(), set(), set()]


def head_ring(z, side, back_corner, back_y, front_corner, front_y):
    (sx, sy), (bx, by), (fx, fy) = side, back_corner, front_corner
    return [V(sx, sy, z), V(bx, by, z), V(0, back_y, z), V(-bx, by, z), V(-sx, sy, z), V(-fx, fy, z),
            V(0, front_y, z), V(fx, fy, z)]


NECK = V(0, 0.01, 1.04)


def head(helm=None):
    with bone('head'):
        features()
        hair()
        if helm is not None:
            helm()
    joint('neck', NECK)
    joint('crown', CROWN)
    joint('mouth', V(0, -0.15, 1.15))


def features():
    rings = [head_ring(*r) for r in HEAD]
    verts, faces, bands = loft(rings)
    face_mats = [0 if i % 8 in SKIN_FACES[b] else 2 if i % 8 in BEARD_FACES[b] else 1
                 for i, b in zip(range(len(faces)), bands)]
    apex, last = len(verts), (len(rings) - 1) * 8
    verts.append(CROWN)
    faces += [(last + i, last + (i + 1) % 8, apex) for i in range(8)]
    face_mats += [1] * 8
    part('head', verts, faces, [M['skin'], M['hair'], M['beard']], face_mats, inside=V(0, 0.0, 1.22))

    face = []
    for r in range(1, 4):
        lo, hi = rings[r], rings[r + 1]
        for a, b in ((5, 6), (6, 7)):
            face += [(lo[a], lo[b], hi[b]), (lo[a], hi[b], hi[a])]

    for s in (-1, 1):
        corners = [(s * 0.024, 1.27), (s * 0.08, 1.274), (s * 0.052, 1.252)]
        verts = [V(x, on_surface(face, x, z) - 0.004, z) for x, z in corners]
        part(f'eye-{s}', verts, [(0, 1, 2)], M['eyes'], outward=V(0, -1, 0))

    corners = [(-0.062, 1.13), (-0.028, 1.176), (0, 1.17), (0.028, 1.176), (0.062, 1.13), (0, 1.152)]
    verts = [V(x, on_surface(face, x, z) - 0.006, z) for x, z in corners]
    part('moustache', verts, [(0, 1, 2, 5), (5, 2, 3, 4)], M['beard'], outward=V(0, -1, 0))

    top, tip = V(0, -0.12, 1.292), V(0, -0.164, 1.198)
    left, right, under = V(-0.028, -0.114, 1.196), V(0.028, -0.114, 1.196), V(0, -0.124, 1.184)
    verts = [top, tip, left, right, under]
    part('nose', verts, [(0, 2, 1), (0, 1, 3), (2, 4, 1), (4, 3, 1)], M['skin'], inside=V(0, -0.08, 1.24))

    sections = [
        [V(x, y, 1.32 + dz), V(x, y - 0.024, 1.303 + dz), V(x, y + 0.004, 1.288 + dz)]
        for x, y, dz in ((-0.096, -0.09, 0.004), (0, -0.122, -0.004), (0.096, -0.09, 0.004))
    ]
    verts, faces, _ = loft(sections)
    faces += [(0, 1, 2), (6, 7, 8)]
    part('brows', verts, faces, M['hair'], inside=V(0, -0.07, 1.3))


def hair():
    angles = [math.radians(a) for a in (-24, 2, 28, 52, 72, 90, 108, 128, 152, 178, 204)]
    top = [(0.128, -0.072, 1.358), (0.146, -0.03, 1.37), (0.15, 0.02, 1.376), (0.134, 0.07, 1.384),
           (0.1, 0.108, 1.39), (0, 0.136, 1.4)]
    middle = (0.176, 0.17, 0.012, 1.17)
    ends = [
        (0.17, 1.11), (0.186, 1.09), (0.19, 1.105), (0.194, 1.085), (0.19, 1.1), (0.196, 1.08), (0.19, 1.1),
        (0.194, 1.085), (0.19, 1.105), (0.186, 1.09), (0.17, 1.11),
    ]
    rx, ry, cy, z = middle
    rings = [[V(*p) for p in top] + [V(-x, y, zz) for x, y, zz in reversed(top[:-1])]]
    rings.append([V(rx * math.cos(a), cy + ry * math.sin(a), z + (0.04 if math.sin(a) < 0.2 else 0))
                  for a in angles])
    rings.append([V(r * math.cos(a), 0.03 + 0.95 * r * math.sin(a), zz) for a, (r, zz) in zip(angles, ends)])
    verts, faces, _ = loft(rings, closed=False)
    part('hair', verts, faces, M['hair'], inside=lambda c: V(0, 0.0, c.z))

    for s in (-1, 1):
        verts = [V(0, -0.1, 1.398), V(s * 0.092, -0.1, 1.37), V(s * 0.142, -0.02, 1.38),
                 V(s * 0.03, 0.07, 1.428)]
        part(f'lock-{s}', verts, [(0, 1, 2, 3)], M['hair'], outward=V(0, -0.5, 1))


def cloak():
    with bone('cape'):
        folds()
    joint('cape_top', V(0, 0.2, 0.94))
    joint('cape_hem', V(0, 0.33, 0.29))


def folds():
    levels = [
        (0.99, 0.97, 0.275, 0.17, 0.012, 4, 0.0),
        (0.64, 0.66, 0.315, 0.24, 0.015, 8, 0.03),
        (0.29, 0.35, 0.35, 0.29, 0.025, 4, 0.05),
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
    part('cloak', verts, faces, M['team'], inside=lambda c: V(0, 0, c.z))


STAFF = V(-0.4, 0.3, 0.0)
STAFF_TOP = 2.0
STAFF_BAR = 1.94
STAFF_FLAG = [-0.22, -0.075, 0.075, 0.22]
STAFF_ROWS = [1.94, 1.62, 1.24]
STAFF_FOLD = [0.03, -0.008, -0.008, 0.03]
STAFF_Y = STAFF.y - 0.026


def steward_banner():
    with bone('root'):
        top = STAFF + V(0, 0, STAFF_TOP)
        tube('staff', STAFF, top, [(0, 0.021), (1, 0.018)], M['wood'])
        ring = segment(top, top + V(0, 0, 1), [(0, 0.03)], 4, 0)[0]
        verts = ring + [top + V(0, 0, 0.09)]
        faces = [(i, (i + 1) % 4, 4) for i in range(4)]
        part('staff-head', verts, faces, M['trim'], inside=top + V(0, 0, 0.02))
        tube('staff-bar', STAFF + V(-0.235, -0.012, STAFF_BAR), STAFF + V(0.235, -0.012, STAFF_BAR),
             [(0, 0.013), (1, 0.013)], M['wood'], n=4, phase=45)
        rows = [[V(STAFF.x + u, STAFF_Y + f, z) for u, f in zip(STAFF_FLAG, STAFF_FOLD)] for z in STAFF_ROWS]
        verts, faces, _ = loft(rows, closed=False)
        part('steward-banner', verts, faces, M['white'], outward=V(0, -1, 0))


R_SHOULDER, L_SHOULDER = V(-0.225, 0.015, 0.955), V(0.225, 0.015, 0.96)
UPPER_ARM, FOREARM = 0.21, 0.23


def elbow(shoulder, fist, pole):
    """Where the elbow goes for an arm from `shoulder` to `fist`, bent towards `pole`."""
    d = fist - shoulder
    reach = min(d.length, UPPER_ARM + FOREARM - 1e-3)
    along = (UPPER_ARM**2 - FOREARM**2 + reach**2) / (2 * reach)
    out = math.sqrt(max(UPPER_ARM**2 - along**2, 0.0))
    d.normalize()
    bend = (pole - pole.dot(d) * d).normalized()
    return shoulder + along * d + out * bend


PAULDRON = [(-0.08, 0.1), (0.1, 0.152), (0.3, 0.144), (0.44, 0.088)]


def arm(side, shoulder, fist, pole, grip):
    """A mail sleeve under a steel pauldron, a steel vambrace and a fist closed round a grip running
    along `grip`."""
    s = side[0]
    bend = elbow(shoulder, fist, pole)
    wrist = fist + (bend - fist).normalized() * 0.045
    with bone(f'upper_arm_{s}'):
        tube(f'sleeve-{side}', shoulder, bend, [(0, 0.08), (1.1, 0.066)], M['mail'])
        tube(f'pauldron-{side}', shoulder, bend, PAULDRON, [M['plate'], M['blued']], [0, 0, 1], n=8, phase=22.5)
    with bone(f'forearm_{s}'):
        forearm = [(-0.15, 0.06), (0.4, 0.072), (1.0, 0.062)]
        tube(f'forearm-{side}', bend, wrist, forearm, [M['mail'], M['plate']], [0, 1])
    along = Vector(grip).normalized()
    ahead = wrist - bend
    ahead = (ahead - ahead.dot(along) * along).normalized()
    with bone(f'hand_{s}'):
        box(f'fist-{side}', fist, [ahead, along, ahead.cross(along)], (0.05, 0.057, 0.055), M['skin'], 0.88)
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', bend)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', fist)


R_FIST = V(-0.355, -0.175, 0.76)
R_POLE = V(-0.3, 1, -0.2)
SWORD = V(-0.5, -0.18, 0.85).normalized()


def sword():
    with bone('hand_r'):
        point, edge = blade()
    arm('right', R_SHOULDER, R_FIST, R_POLE, SWORD)
    hold('r', R_FIST, point, point + 0.1 * edge)


def blade():
    """Builds the sword and returns its point and the way one edge faces."""
    along = SWORD
    across = along.cross(V(0, 1, 0)).normalized()
    thick = across.cross(along)
    guard = R_FIST + 0.075 * along

    def section(c, w, t):
        return [c + w * across, c + t * thick, c - w * across, c - t * thick]

    rings = [section(guard, 0.041, 0.012), section(guard + 0.5 * along, 0.034, 0.01)]
    verts, faces, _ = loft(rings)
    verts.append(guard + 0.62 * along)
    faces += [(4 + i, 4 + (i + 1) % 4, 8) for i in range(4)]
    part('blade', verts, faces, M['steel'], inside=guard + 0.3 * along)

    box('guard', guard, [along, across, thick], (0.017, 0.1, 0.022), M['trim'], 0.8)
    cone('pommel', R_FIST - 0.085 * along, R_FIST - 0.125 * along, 0.03, M['trim'], n=4,
         back=R_FIST - 0.05 * along)
    return guard + 0.62 * along, across


HORN_CURVE = [V(0.012, -0.146, 1.152), V(0.13, -0.27, 1.11), V(0.36, -0.25, 1.17), V(0.48, -0.13, 1.4)]
HORN = [
    (0.0, 0.022, 'trim'),
    (0.08, 0.025, 'horn'),
    (0.3, 0.038, 'horn'),
    (0.55, 0.054, 'trim'),
    (0.62, 0.058, 'horn'),
    (0.86, 0.08, 'trim'),
    (1.0, 0.1, None),
]
HORN_GRIP = 0.5
L_POLE = V(1, 0.1, -0.7)


def horn_at(t):
    """The point of the horn's centre line at t, and the way it runs there."""
    a, b, c, d = HORN_CURVE
    p = (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t**3 * d
    ahead = 3 * (1 - t) ** 2 * (b - a) + 6 * (1 - t) * t * (c - b) + 3 * t * t * (d - c)
    return p, ahead.normalized()


def great_horn():
    with bone('hand_l'):
        horn()
    fist, along = horn_at(HORN_GRIP)
    arm('left', L_SHOULDER, fist, L_POLE, along)
    bell, ahead = horn_at(1.0)
    hold('l', fist, bell, bell + 0.1 * ahead)
    joint('mouthpiece', HORN_CURVE[0])


def horn():
    points = [horn_at(t)[0] for t, _, _ in HORN]
    radii = [r for _, r, _ in HORN]
    mats = ['trim', 'horn']
    band_mats = [mats.index(m) for _, _, m in HORN[:-1]]
    bent_tube('horn', points, radii, [M['trim'], M['horn']], band_mats, n=6, start='cap')

    bell, ahead = horn_at(1.0)
    verts = path_rings(points, radii, 6)[-1] + [bell - 0.08 * ahead]
    faces = wind(verts, [(i, (i + 1) % 6, 6) for i in range(6)], outward=ahead)
    part('horn-hollow', verts, faces, M['hollow'])


CLIPS = fit({
    'idle': ('ready', {}),
    'move': ('run', {'heavy': 0.3, 'lean': 10.0, 'off': 'high'}),
    'attack': ('swing', {'ahead': 0.25}),
    'cast': ('horn', {}),
    'stun': ('dazed', {'off_low': 1.0}),
    'death': ('knees', {'dropped': True}),
    'victory': ('raise', {}),
}, between=True)


def build(helm=None):
    """Makes him in a fresh scene, every part bound to its bone and his joints marked, and returns
    the rig to finish() him with. His 2★ model (boromir-2.py) passes its helm as `helm`, a function
    that makes it, which he wears over his hair, bound to his head."""
    reset()
    make_materials()
    legs()
    torso()
    head(helm)
    cloak()
    steward_banner()
    sword()
    great_horn()
    return Rig(bones={'cape': ('spine', 'cape_top', 'cape_hem')}, clips=CLIPS)


def main():
    finish('boromir', rig=build())


if __name__ == '__main__':
    main()
