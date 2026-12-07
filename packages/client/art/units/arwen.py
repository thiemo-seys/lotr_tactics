"""Arwen Evenstar on Asfaloth: Elf, Rider, Sage (docs/viewer-spec.md section 4).

After the films' design of her ride to the Ford of Bruinen, as the roster's look chose it
(docs/viewer-spec.md section 4, "With roster slice C"), never an actor's likeness: Elrond's daughter,
dark-haired and fair, riding Glorfindel's white horse Asfaloth with Frodo's pursuers behind her, in a
riding gown of dusk violet under a grey riding cloak, the sword Hadhafang, slender and a little curved,
in her right hand. Legolas's people (legolas.py): slender, a smooth face and pointed ears, and from
Galadriel (galadriel.py) the face, the long hair and the build, seated as Éomer is (eomer.py, the
reference rider) on the shared horse from ../mounts.py in white with pale grey points. On her breast
hangs the Evenstar, a white gem in a setting of `trim`. She rides as the Elves rode, without reins:
the bridle has none, and her left hand is free, resting on her thigh.

About 1.53 to the crown of her head in the saddle. The team colour is her cloak, a mantle over the
shoulders and a cape down her back over the saddle, and the horse's saddle-cloth and breast strap: the
Elves' grey, darker than the white horse it lies on. Her dark hair falls over the cloak from her head,
and the violet gown shows in front and in her sleeves, so she is dark and violet against the white
horse from every side.

She is rigged as Éomer is: she and her horse are one model on one armature, the horse rigged by horse()
with bones of its own (mount_...) and her hips hanging from its body. Her body bends at the girdle, the
skirt on her hips and the bodice on her spine; her legs are a thigh and a shin, the gown falling over
each; her cape and her long hair have bones of their own (`cape`, `hair`, clips.hanging()), so they
stream out behind her. Her attack is the library's mounted `cut`, Hadhafang brought down beside the
horse's shoulder; her cast, Evenstar, is her own (evenstar(), below): she lifts her left hand high and
open, palm out over her allies, her head up, as the light the client draws comes from it. Her idle and
victory are her own (../character/arwen.py; ../README.md, Idle and victory).

Her fittings, the Evenstar's setting, Hadhafang's guard and pommel, the girdle's clasp and the horse's
browband, use `trim`, which the client colours iron, silver or gold by star level (docs/viewer-spec.md
section 4, "Star levels"). Her 2★ model is arwen-2.py, which imports this script and builds her with her
gear (build()), and her 3★ model arwen-3.py.

    blender --background --factory-startup --python-exit-code 1 --python arwen.py [-- <out.glb>]

Coordinates are Blender's: z up, the model faces -Y, so her right hand, with the sword, is at -X.
"""

import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from clips import Body, Keys, Steed, fit, frames_for, hanging, seated, timed  # noqa: E402
from kit import (  # noqa: E402
    EYES,
    MOUNTED_BUDGET,
    STEEL,
    V,
    bone,
    box,
    cone,
    ellipse,
    finish,
    loft,
    material,
    nearest_on_polyline,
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
from mounts import horse  # noqa: E402
from rig import Clip, Rig, hold, joint  # noqa: E402

# Arwen's own colours (sRGB); the rest come from the kit.
COAT = 0xEDECE6  # Asfaloth, white
POINTS = 0xD2D0C8  # his mane, tail and lower legs, a pale grey so they show
GOWN = 0x5E4A78  # dusk violet
HAIR = 0x2A2220  # dark, near black, lifted so its facets show
SKIN = 0xEACDB4  # fair
LIPS = 0xA8705F
BOOTS = 0x4A4448  # soft grey riding boots
GEM = 0xF4F6FA  # the Evenstar's white

M = {}  # materials by name, made once the scene is reset


def make_materials():
    M.update(
        team=team_material(),
        gown=material('gown', GOWN, roughness=0.85),
        hair=material('hair', HAIR, roughness=0.85),
        skin=material('skin', SKIN, roughness=0.8),
        lips=material('lips', LIPS, roughness=0.8),
        eyes=material('eyes', EYES, roughness=0.6),
        boots=material('boots', BOOTS, roughness=0.85),
        steel=material('steel', STEEL, roughness=0.4, metallic=0.1),
        gem=material('gem', GEM, roughness=0.3, emission=GEM, emission_strength=0.6),
        trim=trim_material(),  # fittings, recoloured by star
    )


# Rider: seated as Éomer is, leaning a little forward above the saddle --------------------------------

LEAN = 4
PIVOT = V(0, 0.05, 0.80)
LEANING = Matrix.Translation(PIVOT) @ Matrix.Rotation(math.radians(LEAN), 4, 'X') @ Matrix.Translation(-PIVOT)

# The body as octagons: z, half-width, half-depth and centre y. The skirt and the girdle on her hips;
# the bodice on her spine, from a ring inside the girdle up to her neck.
SKIRT = [
    (0.75, 0.15, 0.12, 0.06),  # in the saddle
    (0.88, 0.128, 0.098, 0.05),  # the girdle, lower edge
    (0.91, 0.132, 0.1, 0.05),  # the girdle, upper edge
]
SKIRT_BANDS = [0, 1]  # the gown, then the girdle
BODICE = [
    (0.885, 0.122, 0.092, 0.05),  # inside the girdle
    (1.0, 0.145, 0.108, 0.045),  # the breast
    (1.075, 0.158, 0.1, 0.05),  # the shoulders, inside the mantle
    (1.16, 0.052, 0.05, 0.058),  # the neck
]
PELVIS, WAIST = V(0, 0.05, 0.80), V(0, 0.08, 0.90)


def body():
    rings = [ellipse(0, cy, z, rx, ry, 8, 22.5) for z, rx, ry, cy in SKIRT]
    verts, faces, bands = loft(rings)
    face_mats = [SKIRT_BANDS[b] for b in bands]
    with bone('hips'):
        part('skirt', verts, faces, [M['gown'], M['trim']], face_mats, inside=lambda c: V(0, 0.05, c.z))
    rings = [ellipse(0, cy, z, rx, ry, 8, 22.5) for z, rx, ry, cy in BODICE]
    verts, faces, _ = loft(rings)
    with bone('spine'):
        part('bodice', verts, faces, M['gown'], inside=lambda c: V(0, 0.05, c.z))
        # The Evenstar on her breast, a white gem in a setting, on a fine chain hidden by the mantle.
        at = V(0, -0.075, 1.02)
        box('evenstar-setting', at, [V(0, -1, 0.2), V(1, 0, 0), V(0, 0.2, 1)], (0.006, 0.026, 0.032), M['trim'])
        cone('evenstar', at + V(0, -0.006, 0.0), at + V(0, -0.03, -0.004), 0.02, M['gem'], n=4, phase=45,
             back=at + V(0, -0.006, 0.0))
    joint('pelvis', PELVIS)
    joint('waist', WAIST)


# Legs astride the horse, as Éomer's: thighs forward and down along the saddle, the gown falling over
# her knees to her boots.
HIP, KNEE, ANKLE = V(0.1, 0.04, 0.82), V(0.295, -0.1, 0.665), V(0.305, -0.025, 0.435)
KNEE_OVERLAP = 0.03


def legs():
    for s in (-1, 1):
        flip = V(s, 1, 1)
        side = 'l' if s > 0 else 'r'
        hip, knee, ankle = (Vector(p * flip) for p in (HIP, KNEE, ANKLE))
        rings = path_rings([hip, knee, ankle], [0.07, 0.056, 0.04], side=V(0, 1, 0))
        thigh = [rings[0], [p + KNEE_OVERLAP / (knee - hip).length * (p - q) for p, q in zip(rings[1], rings[0])]]
        with bone(f'thigh_{side}'):
            verts, faces, _ = loft(thigh)
            part(f'thigh-{s}', verts, wind(verts, faces, inside=nearest_on_polyline([hip, knee])), M['gown'])
        # The gown falls from the knee, flaring to a hem above the boot.
        down = (ankle - knee).normalized()
        hem = knee + 0.75 * (ankle - knee)
        with bone(f'shin_{side}'):
            tube(f'fall-{s}', knee - 0.03 * down, hem, [(0, 0.06), (1, 0.085)], M['gown'])
            tube(f'boot-leg-{s}', hem - 0.04 * down, ankle, [(0, 0.04), (1, 0.036)], M['boots'], n=5)
        axes = [V(s * 0.25, -1, -0.15), V(1, 0, 0), V(0, 0, 1)]
        heel = ankle + V(0, -0.045, -0.025)
        with bone(f'foot_{side}'):
            box(f'foot-{s}', heel, axes, (0.07, 0.034, 0.034), M['boots'], 0.7)
        joint(f'hip_{side}', hip)
        joint(f'knee_{side}', knee)
        joint(f'ankle_{side}', ankle)
        joint(f'toe_{side}', heel + 0.07 * Vector(axes[0]).normalized())


# Head: Galadriel's (galadriel.py), carried back to her seat, with dark hair -------------------------

HEAD_AT = V(0, 0.05, -0.01)  # where Galadriel's head goes on her
HAIR_RINGS = [
    [(0.116, 0.0, 1.2), (0.088, 0.094, 1.19), (0.0, 0.122, 1.19), (-0.088, 0.094, 1.19),
     (-0.116, 0.0, 1.2), (-0.072, -0.035, 1.24), (0.0, -0.03, 1.24), (0.072, -0.035, 1.24)],
    [(0.134, -0.004, 1.37), (0.106, 0.1, 1.38), (0.0, 0.136, 1.38), (-0.106, 0.1, 1.38),
     (-0.134, -0.004, 1.37), (-0.104, -0.086, 1.37), (0.0, -0.076, 1.38), (0.104, -0.086, 1.37)],
    [(0.114, 0.006, 1.465), (0.088, 0.088, 1.47), (0.0, 0.116, 1.47), (-0.088, 0.088, 1.47),
     (-0.114, 0.006, 1.465), (-0.096, -0.1, 1.44), (0.0, -0.118, 1.496), (0.096, -0.1, 1.44)],
    [(0.07, 0.008, 1.51), (0.05, 0.054, 1.512), (0.0, 0.07, 1.512), (-0.05, 0.054, 1.512),
     (-0.07, 0.008, 1.51), (-0.05, -0.06, 1.512), (0.0, -0.074, 1.518), (0.05, -0.06, 1.512)],
]
CROWN = V(0, 0.004, 1.522)
BROW, CHEEKBONE = V(-0.088, -0.098, 1.414), V(-0.094, -0.084, 1.325)
JAW, CHEEK = V(-0.07, -0.036, 1.25), V(-0.042, -0.106, 1.266)
FOREHEAD, NOSE_ROOT, MOUTH, CHIN, UNDER_CHIN = (
    V(0, -0.111, 1.47), V(0, -0.128, 1.388), V(0, -0.124, 1.266), V(0, -0.11, 1.222), V(0, -0.05, 1.204))
NECK = V(0, 0.008, 1.17)


def mirror(p):
    return V(-p.x, p.y, p.z)


def features():
    verts, faces, _ = loft([[V(*p) for p in ring] for ring in HAIR_RINGS])
    last = len(verts) - 8
    verts.append(CROWN)
    faces += [(last + i, last + (i + 1) % 8, len(verts) - 1) for i in range(8)]
    part('hair', verts, faces, M['hair'], inside=V(0, 0.0, 1.34))

    verts = [FOREHEAD, NOSE_ROOT, MOUTH, CHIN, UNDER_CHIN]
    faces = []
    for s in (BROW, CHEEKBONE, JAW, CHEEK), tuple(mirror(p) for p in (BROW, CHEEKBONE, JAW, CHEEK)):
        b, c, j, k = range(len(verts), len(verts) + 4)
        verts += list(s)
        faces += [(0, b, 1), (1, b, c), (1, c, k), (1, k, 2), (c, j, k), (k, j, 3), (k, 3, 2), (j, 4, 3)]
    part('face', verts, faces, M['skin'], inside=V(0, 0.0, 1.34))
    verts = [mirror(JAW), UNDER_CHIN, JAW, V(-0.1, 0.03, 1.15), V(0, 0.04, 1.13), V(0.1, 0.03, 1.15)]
    part('jaw', verts, [(0, 1, 4, 5), (1, 2, 3, 4)], M['skin'], inside=V(0, 0.0, 1.34))
    sockets = {s: [(NOSE_ROOT, p(BROW), p(CHEEKBONE)), (NOSE_ROOT, p(CHEEKBONE), p(CHEEK)),
                   (FOREHEAD, p(BROW), NOSE_ROOT)]
               for s, p in ((-1, lambda q: q), (1, mirror))}
    for s in (-1, 1):
        corners = [(s * 0.022, 1.374), (s * 0.05, 1.388), (s * 0.084, 1.385), (s * 0.054, 1.364)]
        verts = [V(x, on_surface(sockets[s], x, z) - 0.006, z) for x, z in corners]
        part(f'eye-{s}', verts, [(0, 1, 2, 3)], M['eyes'], outward=V(0, -1, 0))
    top, tip, under = V(0, -0.131, 1.383), V(0, -0.152, 1.316), V(0, -0.124, 1.306)
    left, right = V(0.019, -0.122, 1.318), V(-0.019, -0.122, 1.318)
    part('nose', [top, tip, under, left, right], [(0, 3, 1), (0, 1, 4), (3, 2, 1), (1, 2, 4)], M['skin'],
         inside=V(0, -0.1, 1.34))
    # Dark brows, level and fine, so her face reads as hers and not Galadriel's.
    for s in (-1, 1):
        verts = [V(s * 0.018, -0.134, 1.405), V(s * 0.054, -0.128, 1.418), V(s * 0.094, -0.104, 1.412),
                 V(s * 0.092, -0.104, 1.401), V(s * 0.054, -0.129, 1.407), V(s * 0.02, -0.131, 1.396)]
        part(f'brow-{s}', verts, [(0, 1, 4, 5), (1, 2, 3, 4)], M['hair'], outward=V(0, -1, 0.3))
    verts = [V(-0.026, -0.121, 1.272), V(0, -0.127, 1.278), V(0.026, -0.121, 1.272), V(0, -0.126, 1.263)]
    part('mouth', verts, [(0, 1, 2, 3)], M['lips'], outward=V(0, -1, 0))
    for s in (-1, 1):
        base = [V(s * 0.116, -0.012, 1.322), V(s * 0.118, 0.032, 1.342), V(s * 0.12, -0.002, 1.39)]
        tip = V(s * 0.158, 0.045, 1.448)
        part(f'ear-{s}', base + [tip], [(0, 1, 3), (1, 2, 3), (2, 0, 3)], M['skin'], inside=V(0, 0.01, 1.36))
    tube('neck', V(0, 0.01, 1.12), V(0, -0.004, 1.28), [(0, 0.042), (1, 0.038)], M['skin'])


# Her long hair falls from the back of her head over the cloak to the saddle, in locks ending in
# points, on a bone of its own that hangs from her head (clips.hanging()).
HAIR_ROOT, HAIR_TIP = V(0, 0.06, 1.38), V(0, 0.27, 0.9)


def hair_fall():
    def level(z, rx, ry, cy, angles, zs=None):
        return [V(rx * math.cos(math.radians(a)), cy + ry * math.sin(math.radians(a)), zs[i] if zs else z)
                for i, a in enumerate(angles)]

    rows = [
        level(1.40, 0.13, 0.13, 0.0, [10, 50, 90, 130, 170]),
        level(1.2, 0.135, 0.16, 0.0, [25, 57, 90, 123, 155]),
        level(1.05, 0.14, 0.215, 0.02, [40, 65, 90, 115, 140]),
        level(0, 0.12, 0.25, 0.03, [55, 72, 90, 108, 125], [0.92, 0.89, 0.86, 0.89, 0.92]),
    ]
    verts, faces, _ = loft(rows, closed=False)
    start = (len(rows) - 1) * 5
    for i in range(4):
        mid = (verts[start + i] + verts[start + i + 1]) / 2
        verts.append(mid + 0.015 * V(mid.x, mid.y - 0.05, 0).normalized() - V(0, 0, 0.07))
        faces.append((start + i, start + i + 1, len(verts) - 1))
    part('hair-fall', verts, faces, M['hair'], inside=lambda c: V(0, 0.0, c.z))


def head():
    built = set(bpy.context.scene.objects)
    with bone('head'):
        features()
    with bone('hair'):
        hair_fall()
    joint('neck', NECK)
    joint('crown', CROWN)
    joint('hair_root', HAIR_ROOT)
    joint('hair_tip', HAIR_TIP)
    for obj in set(bpy.context.scene.objects) - built:
        obj.data.transform(Matrix.Translation(HEAD_AT))


# The cloak, in the team colour: a mantle over her shoulders, and a cape down her back over the saddle

def mantle():
    neck_z = [1.15, 1.16, 1.17, 1.16, 1.15, 1.13, 1.12, 1.13]
    neck = ellipse(0, 0.055, 0, 0.09, 0.085, 8, 0, neck_z)
    shoulder_z = [1.09, 1.1, 1.11, 1.1, 1.09, 1.07, 1.06, 1.07]
    shoulder = ellipse(0, 0.05, 0, 0.215, 0.15, 8, 0, shoulder_z)
    hem = ellipse(0, 0.05, 0, 0.215, 0.148, 8, 0, [z - 0.07 for z in shoulder_z])
    verts, faces, _ = loft([hem, shoulder, neck])
    with bone('spine'):
        part('mantle', verts, faces, M['team'], inside=V(0, 0.05, 1.0))
        # A clasp at her throat, pinning the mantle.
        cone('clasp', V(0, -0.03, 1.125), V(0, -0.05, 1.12), 0.024, M['trim'], n=6, back=None)


def cape():
    levels = [  # z at the middle and at the edges, half-width, half-depth, centre y, spread, fold
        (1.08, 1.08, 0.215, 0.15, 0.05, 30, 0.0),
        (0.94, 0.96, 0.23, 0.18, 0.07, 22, 0.02),
        (0.76, 0.8, 0.25, 0.21, 0.09, 16, 0.03),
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
    with bone('cape'):
        part('cape', verts, faces, M['team'], inside=lambda c: V(0, 0.05, c.z))
    joint('cape_top', V(0, 0.18, 1.07))
    joint('cape_hem', V(0, 0.27, 0.78))


# Arms: violet sleeves with a long bell at the wrist, and slender hands. The right holds Hadhafang up
# beside her; the left rests open on her thigh.
R_SHOULDER, L_SHOULDER = V(-0.165, 0.05, 1.07), V(0.165, 0.05, 1.07)
R_ELBOW, R_WRIST = V(-0.255, 0.06, 0.9), V(-0.26, -0.07, 0.91)
L_ELBOW, L_WRIST = V(0.255, 0.07, 0.9), V(0.245, -0.055, 0.835)
SWORD = V(-0.12, -0.3, 0.95).normalized()  # upright, leaning forward and out a little


def sleeve(side, shoulder, elbow, wrist, hand_end):
    s = side[0]
    with bone(f'upper_arm_{s}'):
        tube(f'sleeve-{side}', shoulder, elbow, [(0, 0.062), (1.12, 0.052)], M['gown'])
    with bone(f'forearm_{s}'):
        tube(f'wrist-{side}', elbow.lerp(wrist, 0.5), wrist, [(0, 0.03), (1, 0.027)], M['skin'], n=4, phase=45)
        cuff = elbow.lerp(wrist, 0.85)
        rings = segment_bell(elbow, cuff)
        verts, faces, _ = loft(rings)
        part(f'bell-{side}', verts, faces, M['gown'], inside=nearest_on_polyline([elbow, cuff]))
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', elbow)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', hand_end)


def segment_bell(elbow, cuff):
    """The bell sleeve's rings, from inside the upper sleeve to a wide mouth hanging below the wrist."""
    rings = segment(elbow, cuff, [(-0.12, 0.05), (0.5, 0.06), (1.0, 0.095)], 6, 30)
    for p in rings[-1]:
        drop = cuff.z - p.z
        if drop > 0:
            p.z -= 0.08 * drop / 0.095
    return rings


def sword_arm():
    ahead = (R_WRIST - R_ELBOW).normalized()
    fist = R_WRIST + 0.03 * ahead
    up = (SWORD - SWORD.dot(ahead) * ahead).normalized()
    across = ahead.cross(up)
    with bone('hand_r'):
        box('fist-right', fist, [ahead, up, across], (0.036, 0.04, 0.04), M['skin'], 0.88)
        point = hadhafang(fist)
    sleeve('right', R_SHOULDER, R_ELBOW, R_WRIST, fist + 0.036 * ahead)
    return fist, point


def open_left():
    ahead = (L_WRIST - L_ELBOW).normalized()
    palm = L_WRIST + 0.04 * ahead
    up = V(0, 0, 1)
    up = (up - up.dot(ahead) * ahead).normalized()
    across = ahead.cross(up)
    with bone('hand_l'):
        box('hand-left', palm, [ahead, up, across], (0.05, 0.016, 0.034), M['skin'], 0.8)
        box('thumb-left', palm - 0.01 * ahead + 0.035 * across, [ahead, up, across], (0.024, 0.012, 0.012), M['skin'])
    sleeve('left', L_SHOULDER, L_ELBOW, L_WRIST, palm + 0.05 * ahead)


# Hadhafang: a slender blade, a little curved, its edge forward, a long grip and a small guard ---------

BLADE = 0.6
CURVE = 0.06  # how far the middle of the blade bows back from a straight line, against its edge


def hadhafang(fist):
    along = SWORD
    edge = V(0, -1, 0)
    edge = (edge - edge.dot(along) * along).normalized()
    guard = fist + 0.05 * along
    pommel = fist - 0.07 * along
    tube('grip', pommel, guard, [(0, 0.016), (1, 0.016)], M['hair'], n=4)
    cone('pommel', pommel + 0.01 * along, pommel - 0.03 * along, 0.022, M['trim'], n=4, back=pommel + 0.02 * along)
    box('guard', guard, [along, edge, along.cross(edge)], (0.008, 0.05, 0.014), M['trim'], 0.8)
    points = []
    for k in range(5):
        t = k / 4
        bow = CURVE * 4 * t * (1 - t) + 0.02 * t * t
        points.append(guard + t * BLADE * along - bow * edge)
    radii = [(0.026, 0.005), (0.025, 0.005), (0.022, 0.004), (0.017, 0.004), (0.01, 0.003)]
    rings = path_rings(points, radii, 4, side=edge)
    verts, faces, _ = loft(rings)
    tip = points[-1] + 0.05 * (points[-1] - points[-2]).normalized() + 0.012 * edge
    verts.append(tip)
    last = (len(rings) - 1) * 4
    faces += [(last + i, last + (i + 1) % 4, len(verts) - 1) for i in range(4)]
    part('blade', verts, wind(verts, faces, inside=nearest_on_polyline(points + [tip])), M['steel'])
    return tip


# Her cast, Evenstar: her left hand lifted high and open over her allies ---------------------------

def evenstar(rig, seconds=0.8, height=4):
    """Hadhafang lowered to her side, her left hand drawn in to the Evenstar on her breast, then lifted
    high and open, palm out over her allies, her head up and her body drawn tall, at its height on frame
    `height`; held as the light goes out from it, and lowered to rest. Timed to the sim (timed())."""
    b = Body(rig, 'r')
    m = Steed(rig)
    n = frames_for(seconds)
    off = b.off
    k = Keys(lag={'head': 1, 'cape': 2, 'hair': 2, 'mount_head': 1, 'mount_tail': 2})
    k.key(0, **seated(b, m, legs=False))
    lowered = b.arm('r', b.wrist('r', 0.05, 0.05, -0.12), b.tip(30))
    up = b.aim((0, -0.1, 1), (0, -1, 0), off)
    # Drawn in to her breast, the head bowed.
    k.key(1, **b.arm(off, b.near(-0.45, -0.55, -0.35, off), None, (0.8, 0.0, -0.6)), **lowered, spine=V(6, 0, 0),
          head=V(14, 0, 0), cape=V(2, 0, 0))
    # Lifted high and open, palm out, her head up.
    k.key(height, 'out', **b.arm(off, b.near(0.15, -0.3, 0.92, off), up, (0.9, 0.2, -0.3), world=1.0),
          hips_at=V(0, 0, 0.02), spine=V(-8, 0, b.yaw(-6)), head=V(-18, 0, b.yaw(-8)), cape=V(10, 0, 0),
          hair=V(8, 0, 0), mount_neck=V(-6, 0, 0), mount_head=V(-4, 0, 0))
    k.key(height + 10, **b.arm(off, b.near(0.16, -0.28, 0.9, off), up, world=1.0), spine=V(-7, 0, b.yaw(-5)),
          head=V(-15, 0, b.yaw(-6)))
    k.key(n, **seated(b, m, legs=False))
    return timed(rig, 'cast', Clip(n, k, marks={'height': height}))


# Her clips (../clips.py): the library's mounted ones, the horse on its own bones and she riding it,
# Hadhafang brought down beside the horse's shoulder for her attack (cut) and her own lifted hand for
# her cast (evenstar(), above). Her hair hangs from her head (hanging()), and fit() keeps the sword in
# the hex between frames as well.
CLIPS = hanging(fit({
    'move': ('gallop', {}),
    'attack': ('cut', {}),
    'cast': evenstar,
    'stun': ('reel', {}),
    'death': ('fall', {}),
}, between=True), bone='hair')


def build(gear=None, raised=None):
    """Makes her and her horse in a fresh scene, every part bound to its bone and the joints marked,
    and returns the rig to finish() them with. Her 2★ model (arwen-2.py) passes its gear as `gear`, a
    function that makes it on her before she leans; her 3★ model (arwen-3.py) builds the horse unrigged
    with a foreleg `raised` (mounts.horse()), and gets no rig back."""
    reset()
    make_materials()
    mount = horse(COAT, POINTS, tack='saddle-cloth', raised=raised, turn=20, rigged=raised is None)
    legs()
    fixed = set(bpy.context.scene.objects)
    body()
    head()
    mantle()
    cape()
    fist, point = sword_arm()
    open_left()
    if gear is not None:
        gear()
    for obj in set(bpy.context.scene.objects) - fixed:
        obj.data.transform(LEANING)
    # Held by the grip, its point up the blade and its edge forward.
    grip, tip = LEANING @ fist, LEANING @ point
    hold('r', grip, tip, tip + V(0, -0.1, 0))
    if mount.rig is None:
        return None
    bones = {'cape': ('spine', 'cape_top', 'cape_hem'), 'hair': ('head', 'hair_root', 'hair_tip')}
    return Rig(kind='mounted', mount=mount.rig, bones=bones, clips=CLIPS)


def main():
    finish('arwen', budget=MOUNTED_BUDGET, rig=build())


if __name__ == '__main__':
    main()
