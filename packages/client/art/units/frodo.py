"""Frodo Baggins, the Ring-bearer: Hobbit, Burglar, a 2-cost unit (docs/design.md section 5), in the
Faceted style of Gimli, the reference model (gimli.py, docs/viewer-spec.md section 4).

After the films' costume design, as he is at Bag End before the road: a hobbit about three and a half
feet tall, round in the face and the belly, with dark-brown curls and no beard, in breeches, a white
linen shirt with braces, a waistcoat, and over it a short corduroy jacket, open at the front, to his
hips; and no shoes, for his feet are big, leather-soled and thatched on top with curling dark hair. He
wears no cloak. Sting, the elven blade that is a sword to a hobbit, is held ready, low and forward:
plain bright steel, with no glow.

Hobbit proportions: 0.88 to the top of his curls, the head a third of that, a round belly, short
sturdy legs and feet bigger than life, the clearest sign of a hobbit at game size. The team colour
is the waistcoat, seen from the front between the jacket's fronts, from the belt up to his chest,
where the shirt's open collar and the braces show above it; the jacket is a brown-olive, so the
waistcoat stands out against it. From behind, as the near side is seen, his dark curls show above the
jacket, his sleeves and Sting beside it and his legs and feet below it.

He is the Hobbits' reference rig (../rig.py), as Gimli is everyone's: every part is bound to the
bone it moves with and his joints are marked as the parts round them are built. To bend, his body is
two pieces that meet at the belt, the breeches on his hips and the waistcoat on his spine from
inside the belt, and each sleeve is two, at the elbow; neither costs a triangle. The jacket and the
braces ride his spine with the waistcoat. He has the 16 bones. His clips (../clips.py) are a
Hobbit's, which the other Hobbits follow: a light, quick run on his big feet, a slash of Sting, and
for his cast, Slip away, a duck down and aside, small and curled over Sting, his free hand up behind
his head. His idle and victory are his own (../character/frodo.py; ../README.md, Idle and victory).

His fittings, Sting's cross-guard and pommel, the belt buckle and the waistcoat's buttons, use
`trim`, which the client colours iron, silver or gold by star level (docs/viewer-spec.md section 4,
"Star levels"). His 2★ model is frodo-2.py, which imports this script and builds him with Faramir's
staff in his left hand (build()), and his 3★ model frodo-3.py.

    blender --background --factory-startup --python-exit-code 1 --python frodo.py [-- <out.glb>]

Coordinates are Blender's: z up, the model faces -Y, so his right hand is at -X.
"""

import math
import os
import sys
from itertools import pairwise

import bpy
from mathutils import Matrix

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from kit import (
    EYES,
    LEATHER,
    V,
    bent_tube,
    bone,
    box,
    cone,
    ellipse,
    finish,
    lean,
    loft,
    material,
    nearest_on_line,
    nearest_on_polyline,
    on_surface,
    part,
    reset,
    team_material,
    trim_material,
    tube,
)
from rig import Rig, hold, joint

SKIN = 0xE3B08C
HAIR = 0x3A2A1E
SHIRT = 0xE8E2D2
JACKET = 0x7A6A4A
BREECHES = 0x5A5040
BLADE = 0xCED3D6
MOUTH = 0x6A4434

M = {}


def make_materials():
    M.update(
        team=team_material(),
        skin=material('skin', SKIN, roughness=0.85),
        hair=material('hair', HAIR, roughness=0.9),
        shirt=material('shirt', SHIRT, roughness=0.9),
        jacket=material('jacket', JACKET, roughness=0.95),
        breeches=material('breeches', BREECHES, roughness=0.9),
        leather=material('leather', LEATHER, roughness=0.85),
        steel=material('steel', BLADE, roughness=0.4, metallic=0.1),
        trim=trim_material(),
        eyes=material('eyes', EYES, roughness=0.6),
        mouth=material('mouth', MOUTH, roughness=0.8),
    )


LEAN = 7
HIPS = V(0, 0, 0.27)


def lerp(a, b, t):
    return a + (b - a) * t


R_ANKLE, R_YAW = V(-0.105, -0.05, 0.0), -14
L_ANKLE, L_YAW = V(0.115, 0.075, 0.0), 18

FOOT = [
    [(0.0, 0.075, 0.0), (0.042, 0.05, 0.0), (0.052, -0.04, 0.0), (0.062, -0.12, 0.0), (0.046, -0.2, 0.0),
     (0.02, -0.182, 0.0), (-0.006, -0.192, 0.0), (-0.04, -0.172, 0.0), (-0.064, -0.11, 0.0),
     (-0.046, 0.045, 0.0)],
    [(0.0, 0.07, 0.045), (0.04, 0.046, 0.045), (0.05, -0.04, 0.04), (0.058, -0.116, 0.036),
     (0.042, -0.19, 0.036), (0.02, -0.168, 0.026), (-0.006, -0.18, 0.03), (-0.036, -0.16, 0.026),
     (-0.058, -0.106, 0.034), (-0.044, 0.042, 0.042)],
    [(0.0, 0.034, 0.1), (0.028, 0.024, 0.1), (0.035, -0.008, 0.094), (0.03, -0.042, 0.084),
     (0.018, -0.062, 0.078), (0.005, -0.066, 0.076), (-0.008, -0.065, 0.076), (-0.02, -0.057, 0.078),
     (-0.031, -0.04, 0.084), (-0.031, 0.02, 0.098)],
]
FOOT_SCALE = 1.12
THATCH = [(4.0, 0.42), (4.8, 0.3), (5.5, 0.36), (6.2, 0.28), (7.0, 0.42), (6.8, 0.7), (7.1, 0.95),
          (5.5, 0.85), (3.9, 0.95), (4.2, 0.7)]
THATCH_MIDDLE = (5.5, 0.62)


def foot(name, ankle, yaw, inner):
    """A big bare foot, its big toe towards `inner` (+1 for the right foot, -1 for the left)."""
    turn = Matrix.Rotation(math.radians(yaw), 3, 'Z')
    at = V(ankle.x, ankle.y, 0)

    def place(p):
        return at + turn @ V(FOOT_SCALE * inner * p[0], FOOT_SCALE * p[1], p[2])

    rings = [[place(p) for p in ring] for ring in FOOT]
    verts, faces, _ = loft(rings)
    axis = [place((0, 0.03, 0.04)), place((0, -0.14, 0.018))]
    part(name, verts, faces, M['skin'], inside=nearest_on_polyline(axis))

    def on_top(u, v, lift):
        i = int(u)
        f = u - i
        low = rings[1][i].lerp(rings[1][i + 1], f)
        high = rings[2][i].lerp(rings[2][i + 1], f)
        return low.lerp(high, v) + V(0, 0, lift)

    edge = [on_top(u, v, 0.004) for u, v in THATCH]
    middle = on_top(*THATCH_MIDDLE, 0.026)
    verts = edge + [middle]
    faces = [(i, (i + 1) % len(edge), len(edge)) for i in range(len(edge))]
    part(name + '-hair', verts, faces, M['hair'], inside=middle - V(0, 0, 0.05))
    joint(f'toe_{"r" if inner > 0 else "l"}', place((0, -0.19, 0.02)))


R_HIP, L_HIP = V(-0.078, 0.0, 0.27), V(0.078, 0.01, 0.27)
R_KNEE, L_KNEE = V(-0.1, -0.085, 0.19), V(0.102, 0.014, 0.18)
ANKLE_Z = 0.06
SHIN_TOP = 0.02


def leg(side, hip, knee, ankle):
    s = side[0]
    ankle = V(ankle.x, ankle.y, ANKLE_Z)
    shin = (ankle - knee).normalized()
    with bone(f'thigh_{s}'):
        bent_tube(f'thigh-{side}', [hip, knee, knee + 0.015 * shin], [0.074, 0.062, 0.06], M['breeches'])
    with bone(f'shin_{s}'):
        top = -SHIN_TOP / (ankle - knee).length
        tube(f'shin-{side}', knee, ankle, [(top, 0.045), (1, 0.034)], M['skin'])
    joint(f'hip_{s}', hip)
    joint(f'knee_{s}', knee)
    joint(f'ankle_{s}', ankle)


def legs():
    leg('right', R_HIP, R_KNEE, R_ANKLE)
    leg('left', L_HIP, L_KNEE, L_ANKLE)
    with bone('foot_r'):
        foot('foot-right', R_ANKLE, R_YAW, 1)
    with bone('foot_l'):
        foot('foot-left', L_ANKLE, L_YAW, -1)


TORSO = [
    (0.215, 0.128, 0.105, 0.015),
    (0.285, 0.152, 0.128, 0.004),
    (0.325, 0.163, 0.143, -0.01),
]
TORSO_BANDS = [0, 1]
CHEST = [
    (0.295, 0.148, 0.124, 0.0),
    (0.405, 0.18, 0.168, -0.036),
    (0.475, 0.158, 0.132, -0.014),
    (0.53, 0.128, 0.098, 0.0),
    (0.575, 0.062, 0.058, -0.006),
]
CHEST_BANDS = [0, 0, 1, 1]
PELVIS, WAIST = V(0, 0.005, 0.26), V(0, -0.003, 0.305)


def torso():
    rings = [ellipse(0, cy, z, rx, ry, 8, 22.5) for z, rx, ry, cy in TORSO]
    verts, faces, bands = loft(rings)
    face_mats = [TORSO_BANDS[b] for b in bands]
    with bone('hips'):
        part('torso', verts, faces, [M['breeches'], M['leather']], face_mats, inside=lambda c: V(0, -0.01, c.z))
    rings = [ellipse(0, cy, z, rx, ry, 8, 22.5) for z, rx, ry, cy in CHEST]
    verts, faces, bands = loft(rings)
    face_mats = [CHEST_BANDS[b] for b in bands]
    with bone('spine'):
        part('chest', verts, faces, [M['team'], M['shirt']], face_mats, inside=lambda c: V(0, -0.01, min(c.z, 0.55)))
    with bone('head'):
        tube('neck', V(0, 0.005, 0.55), V(0, -0.015, 0.64), [(0, 0.048), (1, 0.046)], M['skin'])
    joint('pelvis', PELVIS)
    joint('waist', WAIST)


HEAD = [
    (0.6, 0.05, 0.045, -0.052),
    (0.632, 0.098, 0.092, -0.03),
    (0.69, 0.127, 0.113, -0.018),
    (0.752, 0.124, 0.112, -0.012),
    (0.81, 0.108, 0.1, -0.008),
]


def head():
    rings = [ellipse(0, cy, z, rx, ry, 8, 0) for z, rx, ry, cy in HEAD]
    verts, faces, _ = loft(rings)
    faces.append(tuple(range(8)))
    part('head', verts, faces, M['skin'], inside=lambda c: V(0, -0.02, min(max(c.z, 0.65), 0.8)))

    def plane(a, b, low, high):
        p, q, r, s = rings[low][a], rings[low][b], rings[high][b], rings[high][a]
        return [(p, q, r), (p, r, s)]

    cheeks = plane(5, 6, 2, 3) + plane(6, 7, 2, 3)
    jaw = plane(5, 6, 1, 2) + plane(6, 7, 1, 2)

    for s in (-1, 1):
        x, z = s * 0.045, 0.729
        corners = [(x - 0.017, z), (x - 0.009, z + 0.015), (x + 0.009, z + 0.015), (x + 0.017, z),
                   (x + 0.009, z - 0.014), (x - 0.009, z - 0.014)]
        verts = [V(u, on_surface(cheeks, u, w) - 0.005, w) for u, w in corners]
        part(f'eye-{s}', verts, [(0, 1, 2, 3, 4, 5)], M['eyes'], outward=V(0, -1, 0))

    corners = [(-0.034, 0.668), (0, 0.656), (0.034, 0.668), (0, 0.646)]
    verts = [V(x, on_surface(jaw, x, z) - 0.004, z) for x, z in corners]
    part('mouth', verts, [(0, 3, 1), (1, 3, 2)], M['mouth'], outward=V(0, -1, 0))

    top, tip, under = V(0, -0.127, 0.724), V(0, -0.15, 0.699), V(0, -0.133, 0.683)
    left, right = V(0.026, -0.121, 0.697), V(-0.026, -0.121, 0.697)
    verts = [top, left, under, right, tip]
    faces = [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)]
    part('nose', verts, faces, M['skin'], inside=V(0, -0.1, 0.7))

    for s in (-1, 1):
        verts = [V(s * 0.024, 0, 0.768), V(s * 0.07, 0, 0.771), V(s * 0.068, 0, 0.762), V(s * 0.026, 0, 0.76)]
        verts = [V(p.x, on_surface(cheeks + plane(5, 6, 3, 4) + plane(6, 7, 3, 4), p.x, p.z) - 0.006, p.z)
                 for p in verts]
        part(f'brow-{s}', verts, [(0, 1, 2, 3)], M['hair'], outward=V(0, -1, 0.2))

    for s in (-1, 1):
        base = [V(s * 0.118, -0.018, 0.686), V(s * 0.12, 0.028, 0.698), V(s * 0.115, 0.014, 0.75),
                V(s * 0.118, -0.022, 0.735)]
        tip = V(s * 0.158, 0.026, 0.762)
        verts = base + [tip]
        faces = [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)]
        part(f'ear-{s}', verts, faces, M['skin'], inside=V(s * 0.09, 0.0, 0.72))


def head_ring(z):
    """The head's half-width, half-depth and centre y at height z."""
    for (z0, *low), (z1, *high) in pairwise(HEAD):
        if z0 <= z <= z1:
            t = (z - z0) / (z1 - z0)
            return [lerp(a, b, t) for a, b in zip(low, high)]
    raise ValueError(z)


HAIRLINE = [(0, 0.765), (45, 0.67), (90, 0.628), (135, 0.67), (180, 0.765), (225, 0.775), (270, 0.79),
            (315, 0.775), (360, 0.765)]
HAIR_POINTS = 16
CURL = 0.018
MOP = V(0, -0.006, 0.728), (0.15, 0.144, 0.15)
BUMP = 0.2


def hairline(degrees):
    for (a0, z0), (a1, z1) in pairwise(HAIRLINE):
        if a0 <= degrees <= a1:
            return lerp(z0, z1, (degrees - a0) / (a1 - a0))
    raise ValueError(degrees)


def hair():
    centre, (rx, ry, rz) = MOP
    n = HAIR_POINTS
    rings = [[], [], [], []]
    high = set()
    for i in range(n):
        a = math.tau * i / n
        cos, sin = math.cos(a), math.sin(a)
        z = hairline(360 * i / n)
        curl = i % 2 == 1
        z0 = z - CURL if curl else z + 0.006
        hx, hy, hc = head_ring(z0)
        rings[0].append(V(0.94 * hx * cos, hc + 0.94 * hy * sin, z0))
        low = math.asin((z + 0.028 - centre.z) / rz)
        for k, t in enumerate((0.0, 0.4, 0.75)):
            up = low + (math.pi / 2 - low) * t
            out = (i + k) % 2 == 1
            if out:
                high.add((k + 1) * n + i)
            r = math.cos(up) * (1 + BUMP * out)
            z = rz * math.sin(up) * (1 + 0.5 * BUMP * out) - (0.022 if out and k == 0 else 0.0)
            rings[k + 1].append(centre + V(rx * r * cos, ry * r * sin, z))
    verts, quads, _ = loft(rings)
    faces = []
    for a, b, c, d in quads:
        if a in high or c in high:
            faces += [(a, b, d), (b, c, d)]
        else:
            faces += [(a, b, c), (a, c, d)]
    crown = len(verts)
    verts.append(centre + V(0, 0, rz))
    last = 3 * n
    faces += [(last + i, last + (i + 1) % n, crown) for i in range(n)]
    part('hair', verts, faces, M['hair'], inside=centre)


R_SHOULDER, R_ELBOW, R_WRIST = V(-0.138, 0.0, 0.495), V(-0.212, -0.035, 0.39), V(-0.205, -0.17, 0.33)
L_SHOULDER, L_ELBOW, L_WRIST = V(0.138, 0.0, 0.495), V(0.235, -0.012, 0.4), V(0.3, -0.115, 0.415)


ELBOW = 0.02


def arm(side, shoulder, elbow, wrist, up):
    """A full linen sleeve gathered at the wrist, in two that overlap at the elbow, and a big fist;
    `up` is where its thumb points. Returns the middle of the fist."""
    s = side[0]
    with bone(f'upper_arm_{s}'):
        past = 1 + ELBOW / (elbow - shoulder).length
        tube(f'sleeve-{side}', shoulder, elbow, [(0, 0.054), (past, 0.05)], M['jacket'])
    with bone(f'forearm_{s}'):
        tube(f'cuff-{side}', elbow, wrist, [(-ELBOW / (wrist - elbow).length, 0.052), (0.72, 0.046), (1, 0.041)],
             [M['jacket'], M['shirt']], [0, 1])
    ahead = (wrist - elbow).normalized()
    up = (up - up.dot(ahead) * ahead).normalized()
    across = ahead.cross(up)
    fist = wrist + 0.03 * ahead
    with bone(f'hand_{s}'):
        box(f'fist-{side}', fist, [ahead, up, across], (0.038, 0.04, 0.042), M['skin'], 0.86)
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', elbow)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', fist + 0.038 * ahead)
    return fist


STING = V(-0.45, -0.84, 0.3).normalized()
STING_LENGTH = 0.33
STING_ROLL = 65
STING_STATIONS = [(0.0, 0.026, 0.009), (0.55, 0.022, 0.008), (0.86, 0.013, 0.006)]


def sting():
    fist = arm('right', R_SHOULDER, R_ELBOW, R_WRIST, STING)
    with bone('hand_r'):
        point, edge = blade(fist)
    hold('r', fist, point, point + edge)


def blade(fist):
    """Sting from the fist out: returns its point and the way its right-hand edge faces."""
    level = V(STING.y, -STING.x, 0).normalized()
    upright = level.cross(STING).normalized()
    if upright.z < 0:
        upright = -upright
    roll = math.radians(STING_ROLL)
    width = math.cos(roll) * upright + math.sin(roll) * level
    flat = STING.cross(width).normalized()

    guard = fist + 0.055 * STING
    rings = []
    for t, w, th in STING_STATIONS:
        c = guard + t * STING_LENGTH * STING
        rings.append([c + w * width, c + th * flat, c - w * width, c - th * flat])
    verts, faces, _ = loft(rings)
    tip, last = len(verts), (len(rings) - 1) * 4
    verts.append(guard + STING_LENGTH * STING)
    faces += [(last + i, last + (i + 1) % 4, tip) for i in range(4)]
    part('blade', verts, faces, M['steel'], inside=nearest_on_line(guard, guard + STING))

    box('guard', guard, [STING, width, flat], (0.011, 0.058, 0.016), M['trim'], 0.8)
    end = fist - 0.06 * STING
    tube('grip', end, guard, [(0, 0.015), (1, 0.015)], M['leather'], n=4, phase=45)
    cone('pommel', end, end - 0.032 * STING, 0.024, M['trim'], n=4, phase=45, back=end + 0.012 * STING)
    return guard + STING_LENGTH * STING, width


JACKET_RINGS = [
    (0.262, 0.166, 0.14, 0.012, 50),
    (0.325, 0.182, 0.162, -0.008, 52),
    (0.405, 0.2, 0.188, -0.034, 46),
    (0.475, 0.178, 0.152, -0.014, 36),
    (0.53, 0.15, 0.12, 0.0, 30),
    (0.578, 0.078, 0.072, -0.002, 34),
]
JACKET_POINTS = 9


def jacket():
    rings = []
    for z, rx, ry, cy, gap in JACKET_RINGS:
        ring = []
        for i in range(JACKET_POINTS):
            a = math.radians(gap - 90 + (360 - 2 * gap) * i / (JACKET_POINTS - 1))
            ring.append(V(rx * math.cos(a), cy + ry * math.sin(a), z))
        rings.append(ring)
    verts, faces, _ = loft(rings, closed=False)
    part('jacket', verts, faces, M['jacket'], inside=lambda c: V(0, 0, min(max(c.z, 0.3), 0.5)))

    def front(z):
        t = (z - 0.475) / 0.055
        return lerp(-0.136, -0.0905, t) - 0.004

    for s in (-1, 1):
        x0, x1, w = s * 0.046, s * 0.04, 0.009
        verts = [V(x0 - w, front(0.47), 0.47), V(x0 + w, front(0.47), 0.47), V(x1 + w, front(0.53), 0.53),
                 V(x1 - w, front(0.53), 0.53)]
        part(f'brace-{s}', verts, [(0, 1, 2, 3)], M['leather'], outward=V(0, -1, 0.5))


def fittings():
    """The belt buckle and the waistcoat's buttons, on the front of the torso: the buckle on the belt,
    with his hips, and the buttons on the waistcoat, with his spine."""
    with bone('hips'):
        box('buckle', V(0, -0.132, 0.305), [V(1, 0, 0), V(0, 0, 1), V(0, 1, 0)], (0.026, 0.024, 0.008), M['trim'],
            0.85)
    with bone('spine'):
        for y, z in ((-0.17, 0.37), (-0.188, 0.41), (-0.165, 0.445)):
            at = V(0, y, z)
            cone(f'button-{z}', at, at + V(0, -0.016, 0), 0.013, M['trim'], n=4, phase=45, back=at + V(0, 0.01, 0))


NECK, CROWN = V(0, 0.0, 0.58), V(0, -0.006, 0.878)

RIG = Rig(
    clips={
        'move': ('run', {'heavy': 0.25, 'stride': 0.7, 'lift': 0.45}),
        'attack': ('swing', {'wide': 0.2, 'ahead': 0.35}),
        'cast': ('duck', {}),
        'stun': ('dazed', {}),
        'death': ('knees', {}),
    },
)


def build(staff=None):
    """Makes him in a fresh scene, every part bound to its bone and his joints marked, and returns
    the rig to finish() him with. His 2★ model (frodo-2.py) passes its staff as `staff`, a function
    that makes it in his left fist, given the fist's middle, before he leans."""
    reset()
    make_materials()
    legs()
    lower = set(bpy.context.scene.objects)
    torso()
    with bone('head'):
        head()
        hair()
    joint('neck', NECK)
    joint('crown', CROWN)
    with bone('spine'):
        jacket()
    fittings()
    fist = arm('left', L_SHOULDER, L_ELBOW, L_WRIST, V(0, 0, 1))
    if staff is not None:
        staff(fist)
    sting()
    lean([o for o in bpy.context.scene.objects if o not in lower], HIPS, LEAN)
    return RIG


def main():
    finish('frodo', rig=build())


if __name__ == '__main__':
    main()
