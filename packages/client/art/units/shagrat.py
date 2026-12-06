"""Shagrat, captain of the Tower of Cirith Ungol: an Orc Guardian and Captain of Mordor, in the Faceted
style (docs/viewer-spec.md section 4).

Of Gorbag's family (gorbag.py), which sets the Orcs' look: the heavy, jutting jaw with tusks, the flat
nose and slanted eyes under a shelf of brow. But Shagrat as the books have him: "a large orc with long
arms that, as he ran crouched, reached to the ground" (The Return of the King, VI 1). So he is big and
heavy, broad in the chest, hunched over at the shoulders as the Orcs of Mordor stoop, about 1.33 to the
top of his head as he stands, with long arms that hang to his knees. His skin is the swart grey-brown
of the Orcs of the Tower, his eyes a red glare under the brow, his tusks long, his left ear torn short;
bare-headed, a crest of coarse black hair runs over his skull from his brow to his nape. He wears a
cuirass of black iron plates over a skirt of mail, broad pauldrons of rusted iron, iron bracers,
greaves and knee-cops. He is a Guardian: a tall shield held forward on his left arm, bearing the Red
Eye of Mordor, the badge of the Tower's garrison; and a heavy, broad orc-blade in his right fist,
widening to a clipped end, its edge out to his right. He is a Captain: a short ragged cape hangs from
his shoulders down his back.

The team colour is the shield's face round the Eye, his cape, and his tabard: a ragged panel hanging
from his belt before him and one behind. From behind, his crest, the cape, the pauldrons, the blade
and the back of the shield show.

He is rigged as Gorbag, the Orcs' reference (gorbag.py, ../rig.py), with the Orcs' run, his shield held
up before him as he runs. His attack is an overhand chop with the long arm; his cast (Captain of the
Tower) sweeps the blade round the foes about him and brings the shield up to cover himself. Stunned,
he sways and his guard drops; falling, he lays his shield down before him as he kneels. His idle and
victory are his own (../character/shagrat.py; ../README.md, Idle and victory). His body is built
upright, as Uglúk's is (ugluk.py), and bent by hunched(); his legs bend at the knee, where the thigh
and the greave overlap, and his body at the belt, where the cuirass starts inside it; the tabard
hangs from the belt on his hips and the cape from his spine, so the rig costs no triangles.

His fittings use `trim`, which the client colours iron, silver or gold by star level
(docs/viewer-spec.md section 4, "Star levels"): the binding round the shield's rim, the blade's guard
and pommel, the belt buckle, the rivets on his pauldrons and the studs across his chest. The Eye
stays red: it is a device, not a fitting. His 2★ model is shagrat-2.py, which builds him with a helm
of the Tower (build()), and his 3★ model shagrat-3.py.

    blender --background --factory-startup --python-exit-code 1 --python shagrat.py [-- <out.glb>]

Coordinates are Blender's: z up, the model faces -Y, so his right hand, with the blade, is at -X.
"""

import math
import os
import sys
from itertools import pairwise

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from kit import (  # noqa: E402
    BOOTS,
    EYES,
    LEATHER,
    MAIL,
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
    nearest_on_line,
    part,
    reset,
    segment,
    team_material,
    trim_material,
    tube,
    wind,
)
from clips import Body, Keys, fit, frames_for, sweep_dir, timed  # noqa: E402
from rig import Clip, Rig, hold, joint  # noqa: E402

# Shagrat's own colours (sRGB); the rest come from the kit.
SKIN = 0x4A433C  # the swart grey-brown of the Orcs of the Tower
HAIR = 0x141311  # his crest of coarse black hair
PLATE = 0x35332F  # the black iron plates of his cuirass
RUST = 0x5E4632  # his rusted pauldrons
IRON = 0x4C5056  # black iron, a dark grey so its facets still show
BONE = 0xD5CAA8  # his tusks
GLARE = 0xC9532B  # red eyes
EYE_RED = 0xB3261B  # the Red Eye on his shield
CLOTH = 0x3E3A33  # his breeches, a dark undyed wool

M = {}  # materials by name, made once the scene is reset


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
        plate=material('plate', PLATE, roughness=0.5, metallic=0.1),
        rust=material('rust', RUST, roughness=0.8),
        boots=material('boots', BOOTS, roughness=0.9),
        cloth=material('cloth', CLOTH, roughness=0.9),
        bone=material('bone', BONE, roughness=0.7),
        device=material('red-eye', EYE_RED, roughness=0.6, emission=EYE_RED, emission_strength=0.6),
        pupil=material('pupil', EYES, roughness=0.6),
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


# The stoop ---------------------------------------------------------------------------------------
#
# The body above the hips is built upright, in Uglúk's measure, and bent by hunched(): it leans forward
# about the hips, and above the small of the back the spine curls further, so the shoulders round into a
# hump and the head comes out low before them.

PIVOT = V(0, 0.03, 0.6)  # the hips
LEAN = 10  # degrees the body above the hips leans forward
MID = V(0, 0.04, 0.8)  # the small of the back
CURL = 20  # further degrees the shoulders curl forward over it
CURL_SPAN = 0.22  # the height over which the curl comes in


def hunched(p):
    """Where a point of the upright body is once he stoops."""
    p = Vector(p)
    t = min(max((p.z - MID.z) / CURL_SPAN, 0.0), 1.0)
    if t > 0:
        p = MID + Matrix.Rotation(math.radians(CURL * t), 3, 'X') @ (p - MID)
    return PIVOT + Matrix.Rotation(math.radians(LEAN), 3, 'X') @ (p - PIVOT)


def hunch(objects):
    for obj in objects:
        for v in obj.data.vertices:
            v.co = hunched(v.co)


# Legs: thick, a little bowed, set wide, the shield-side (left) foot forward --------------------------

R_HIP, R_KNEE, R_ANKLE, R_YAW = V(-0.125, 0.06, 0.6), V(-0.175, 0.03, 0.34), V(-0.19, 0.13, 0.1), -18
L_HIP, L_KNEE, L_ANKLE, L_YAW = V(0.125, 0.0, 0.6), V(0.18, -0.15, 0.35), V(0.19, -0.1, 0.1), 14

# Heavy boots from the sole up, in the foot's own frame (toes towards -y): the height of each ring and
# the right half of it, side, heel and toe, mirrored by boot().
BOOT_RINGS = [
    (0.0, [(0.1, -0.02), (0.085, 0.095), (0.066, -0.185)]),  # the sole
    (0.07, [(0.1, -0.01), (0.087, 0.09), (0.058, -0.142)]),  # the toe rises to a blunt point
    (0.17, [(0.084, 0.0), (0.076, 0.078), (0.064, -0.058)]),  # round the ankle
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
        # The thigh and the greave overlap at the knee, so the knee bends without a gap.
        with bone(f'thigh_{s}'):
            tube(f'thigh-{side}', hip, knee, [(-0.1, 0.11), (1.1, 0.086)], M['cloth'])
        with bone(f'shin_{s}'):
            tube(f'greave-{side}', knee, ankle, [(-0.1, 0.08), (1.25, 0.068)], M['iron'])
            # A plain iron cop over the knee, pointing forward, on the greave.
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


# Body, built upright, then hunched -----------------------------------------------------------------

# A barrel of octagons: z, half-width, half-depth and centre y. A skirt of mail over the hips, then the
# black iron cuirass over a broad chest, and a bull neck.
TORSO = [
    (0.48, 0.245, 0.19, 0.02),  # the mail skirt's hem, flared over the thighs
    (0.6, 0.215, 0.165, 0.02),  # hips
    (0.69, 0.225, 0.17, 0.02),  # waist
    (0.86, 0.3, 0.205, 0.02),  # chest, broad and deep
    (1.0, 0.29, 0.18, 0.04),  # shoulders
    (1.1, 0.135, 0.125, 0.03),  # neck
]
TORSO_BANDS = [0, 0, 1, 1, 1]  # mail, then iron
INSIDE_BELT = (0.67, 0.214, 0.162, 0.02)
STUDS = [(-0.12, 0.79), (0.12, 0.79), (-0.19, 0.9), (0.0, 0.92), (0.19, 0.9)]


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


def rivet(name, at, out, size=0.022, rise=0.018):
    """A rivet's head: a low four-sided point standing `rise` proud of the surface at `at`, along `out`."""
    out = Vector(out).normalized()
    cone(name, at - 0.004 * out, at + rise * out, size, M['trim'], n=4, phase=45, back=None)


def torso():
    rings = [ellipse(0, cy, z, rx, ry, 8, 22.5) for z, rx, ry, cy in TORSO]
    mats = [M['mail'], M['plate'], M['skin']]

    def inside(c):
        return V(0, 0.02, min(max(c.z, 0.5), 1.0))

    with bone('hips'):
        verts, faces, bands = loft(rings[:3])
        part('skirt', verts, faces, mats, [TORSO_BANDS[b] for b in bands], inside=inside)
    z, rx, ry, cy = INSIDE_BELT
    with bone('spine'):
        verts, faces, _ = loft([ellipse(0, cy, z, rx, ry, 8, 22.5)] + rings[3:])
        face_mats = [1] * len(faces)
        faces.append(tuple(range(len(verts) - 8, len(verts))))  # the top of the neck
        face_mats.append(2)
        part('cuirass', verts, faces, mats, face_mats, inside=inside)
        for x, z in STUDS:
            rivet(f'stud-chest-{x}-{z}', V(x, surface(x, z, -1), z), V(x, -1, 0), 0.024, 0.02)
    joint('pelvis', PIVOT)
    joint('waist', V(0, cy, z))


def tabard():
    # A ragged panel hanging from his belt before him and one behind, in three facets each.
    for side in (-1, 1):
        rows = []
        verts = []
        for z, half, out in ((0.69, 0.17, 0.012), (0.58, 0.19, 0.03)):
            corner = 0.383 * surface_ring(z)[0]
            row = []
            for x in (-half, -corner, corner, half):
                verts.append(V(x, surface(x, z, side) + side * out, z))
                row.append(len(verts) - 1)
            rows.append(row)
        hem = []
        for k, (x, z, out) in enumerate(((-0.19, 0.44, 0.06), (-0.1, 0.41, 0.048), (0.1, 0.42, 0.048),
                                         (0.19, 0.43, 0.06))):
            above = verts[rows[-1][k]]
            verts.append(V(x, above.y + side * out, z))
            hem.append(len(verts) - 1)
        rows.append(hem)
        faces = []
        for upper, lower in pairwise(rows):
            faces += [(upper[k], upper[k + 1], lower[k + 1], lower[k]) for k in range(3)]
        for (a, b), drop in zip(pairwise(hem), (0.08, 0.11, 0.06) if side < 0 else (0.07, 0.1, 0.08)):
            mid = (verts[a] + verts[b]) / 2
            verts.append(mid + V(0, side * 0.01, -drop))
            faces.append((a, b, len(verts) - 1))
        with bone('hips'):
            part(f'tabard-{side}', verts, wind(verts, faces, outward=V(0, side, 0)), M['team'])


def belt():
    rings = [ellipse(0, 0.02, z, 0.25, 0.2, 8, 22.5) for z in (0.655, 0.725)]
    verts, faces, _ = loft(rings)
    with bone('hips'):
        part('belt', verts, faces, M['leather'], inside=V(0, 0.02, 0.69))
        axes = [V(0, -1, 0), V(1, 0, 0), V(0, 0, 1)]
        box('buckle', V(0, -0.188, 0.69), axes, (0.018, 0.045, 0.042), M['trim'], 0.75)


# The captain's cape: short and ragged, from his collar over his shoulders and down his back to his
# belt, open at the front, built upright and hunched with him.
CAPE_SPAN = 300.0, 600.0  # degrees from +X: from the front of his left shoulder round his back to his right
CAPE_RAGS = [0.08, 0.11, 0.13, 0.09, 0.14, 0.1, 0.12, 0.08]  # how far each rag hangs below the hem


def cape_ring(rx, ry, cy, heights, fold=0.0, n=9):
    """n points round CAPE_SPAN at heights interpolated from (degrees from the middle of his back, z),
    every other one pushed out by `fold`."""
    start, end = CAPE_SPAN
    points = []
    for i in range(n):
        a = start + (end - start) * i / (n - 1)
        d = abs(a - 450.0)
        z = heights[-1][1]
        for (d0, z0), (d1, z1) in pairwise(heights):
            if d0 <= d <= d1:
                z = z0 + (z1 - z0) * (d - d0) / (d1 - d0)
        f = 1 + (fold / ry if i % 2 else 0.0)
        r = math.radians(a)
        points.append(V(f * rx * math.cos(r), cy + f * ry * math.sin(r), z))
    return points


def cape():
    rings = [
        cape_ring(0.15, 0.14, 0.04, [(0, 1.105), (150, 1.06)]),  # the collar
        cape_ring(0.31, 0.205, 0.03, [(0, 1.02), (90, 1.0), (150, 0.99)]),  # over the shoulders
        cape_ring(0.325, 0.235, 0.035, [(0, 0.86), (90, 0.88), (150, 0.85)], fold=0.014),
        cape_ring(0.33, 0.25, 0.04, [(0, 0.66), (60, 0.7), (100, 0.78), (150, 0.74)], fold=0.025),  # the hem
    ]
    verts, faces, _ = loft(rings, closed=False)
    hem = len(verts) - len(rings[-1])
    for i, drop in enumerate(CAPE_RAGS):
        mid = (verts[hem + i] + verts[hem + i + 1]) / 2
        out = V(mid.x, mid.y, 0).normalized()
        verts.append(mid + 0.012 * out - V(0, 0, drop))
        faces.append((hem + i, hem + i + 1, len(verts) - 1))
    with bone('spine'):
        part('cape', verts, faces, M['team'], inside=lambda c: V(0, 0.03, min(c.z, 1.0) - 0.1))


SHOULDERS = {s: V(s * 0.3, 0.04, 0.975) for s in (-1, 1)}  # the middle of each pauldron, upright


def pauldron(s):
    # A broad shell of rusted iron over the shoulder, tipped out, and a second lame flaring from under it.
    tip = Matrix.Rotation(math.radians(s * 22), 3, 'Y')
    c = SHOULDERS[s]

    def ring(rx, ry, z):
        angles = (math.tau * (i + 0.5) / 6 for i in range(6))
        return [c + tip @ V(rx * math.cos(a), ry * math.sin(a), z) for a in angles]

    with bone('spine'):
        lower, upper = ring(0.19, 0.18, -0.07), ring(0.158, 0.152, 0.03)
        verts, faces, _ = loft([lower, upper])
        verts.append(c + tip @ V(0, 0, 0.08))
        faces += [(6 + i, 6 + (i + 1) % 6, 12) for i in range(6)]
        part(f'pauldron-{s}', verts, faces, M['rust'], inside=c + tip @ V(0, 0, -0.08))
        for k in ((4, 5, 0) if s > 0 else (3, 2, 1)):
            a, b = lower[k], lower[(k + 1) % 6]
            p, q = upper[k], upper[(k + 1) % 6]
            at = (a + b) * 0.32 + (p + q) * 0.18
            out = (b - a).cross(p - a)
            if out.dot(at - (c + tip @ V(0, 0, -0.08))) < 0:
                out = -out
            rivet(f'rivet-{s}-{k}', at, out, 0.027, 0.02)
        verts, faces, _ = loft([ring(0.2, 0.188, -0.145), ring(0.16, 0.155, -0.055)])
        part(f'lame-{s}', verts, faces, M['rust'], inside=c + tip @ V(0, 0, -0.1))


# Head ----------------------------------------------------------------------------------------------

HEAD = hunched(V(0, -0.035, 0.99)) + V(0, -0.035, -0.005)  # the middle of the underside of his jaw
HEAD_SCALE = 1.15  # the head is drawn big, as Gimli's is, so it reads at game size

# The skull in rings from under the jaw to the crown, as Uglúk's but heavier in the jaw: the height of
# each above HEAD, then the left half of it from HEAD as (x, y): the side, the back corner, the back,
# the front corner and the front. Bare-headed, closed at TOP.
SKULL = [
    (0.0, (0.152, -0.03), (0.094, 0.055), 0.07, (0.134, -0.165), -0.215),  # under the jaw, jutting
    (0.075, (0.162, -0.005), (0.112, 0.09), 0.115, (0.138, -0.155), -0.19),  # the mouth
    (0.165, (0.146, 0.005), (0.112, 0.105), 0.135, (0.12, -0.115), -0.152),  # cheekbones and eyes
    (0.245, (0.13, 0.015), (0.1, 0.11), 0.138, (0.09, -0.08), -0.1),  # brow and temples
    (0.315, (0.115, 0.025), (0.09, 0.104), 0.126, (0.068, -0.054), -0.074),  # the crown
]
TOP = (0, 0.03, 0.375)


def h(x, y, z):
    """A point of the head, from HEAD in the head's own (unscaled) measure."""
    return HEAD + HEAD_SCALE * V(x, y, z)


def head(helm=None):
    """His head on `head`, and with `helm` (his 2★ model's), the helm made in place of the crest."""
    with bone('head'):
        features(crest=helm is None)
        if helm is not None:
            helm()
    joint('neck', h(0, 0.05, 0.05))  # at the back of his skull, on his bull neck
    joint('crown', h(*TOP))


def features(crest=True):
    rings = []
    for z, side, corner, back, front_corner, front in SKULL:
        ring = [side, corner, (0, back), (-corner[0], corner[1]), (-side[0], side[1]),
                (-front_corner[0], front_corner[1]), (0, front), front_corner]
        rings.append([h(x, y, z) for x, y in ring])
    verts, faces, _ = loft(rings)
    faces.append(tuple(range(8)))  # under the jaw
    verts.append(h(*TOP))
    last = len(verts) - 9
    faces += [(last + i, last + (i + 1) % 8, len(verts) - 1) for i in range(8)]  # the crown
    part('skull', verts, faces, M['skin'], inside=h(0, -0.01, 0.18))

    # A heavy shelf of brow, dipping in the middle in a scowl.
    sections = [
        [h(-0.126, -0.05, 0.2), h(-0.126, -0.135, 0.182), h(-0.126, -0.07, 0.156)],
        [h(0, -0.13, 0.196), h(0, -0.21, 0.163), h(0, -0.155, 0.136)],
        [h(0.126, -0.05, 0.2), h(0.126, -0.135, 0.182), h(0.126, -0.07, 0.156)],
    ]
    verts, faces, _ = loft(sections)
    faces += [(0, 1, 2), (6, 7, 8)]
    part('brow', verts, faces, M['skin'], inside=h(0, -0.09, 0.17))

    # A flat, broad nose.
    verts = [h(0, -0.156, 0.136), h(0, -0.225, 0.092), h(0.052, -0.168, 0.084), h(-0.052, -0.168, 0.084),
             h(0, -0.182, 0.074)]
    faces = [(0, 2, 1), (0, 1, 3), (2, 4, 1), (4, 3, 1)]
    part('nose', verts, faces, M['skin'], inside=h(0, -0.14, 0.1))

    # Slanted red eyes under the brow.
    for s in (-1, 1):
        outline = (h(s * 0.03, -0.142, 0.125), h(s * 0.1, -0.113, 0.15), h(s * 0.07, -0.128, 0.112))
        part(f'eye-{s}', list(outline), [(0, 1, 2)], M['eyes'], outward=V(0, -1, 0))

    # A wide mouth, turned down at the corners.
    outline = [(0.1, -0.168, 0.036), (0.042, -0.19, 0.058), (-0.042, -0.19, 0.058), (-0.1, -0.168, 0.036),
               (-0.042, -0.19, 0.044), (0.042, -0.19, 0.044)]
    verts = [h(*p) for p in outline]
    part('mouth', verts, [(0, 1, 5), (1, 2, 4, 5), (2, 3, 4)], M['mouth'], outward=V(0, -1, 0))

    # Long tusks from the lower jaw, up past the lip.
    for s in (-1, 1):
        x = s * 0.092
        verts = [h(x - 0.036, -0.17, 0.012), h(x + 0.036, -0.17, 0.012), h(x, -0.13, 0.008),
                 h(x + s * 0.03, -0.232, 0.155)]
        middle = sum(verts, Vector()) / 4
        part(f'tusk-{s}', verts, [(0, 1, 3), (1, 2, 3), (2, 0, 3)], M['bone'], inside=middle)

    # Pointed ears, the left one torn short.
    for s, length in ((-1, 1.0), (1, 0.55)):
        tip = V(s * (0.15 + 0.07 * length), 0.03 + 0.09 * length, 0.17 + 0.03 * length)
        verts = [h(s * 0.15, -0.02, 0.08), h(s * 0.14, 0.08, 0.1), h(s * 0.14, 0.03, 0.17), h(*tip)]
        middle = sum(verts, Vector()) / 4
        part(f'ear-{s}', verts, [(0, 2, 3), (2, 1, 3), (1, 0, 3)], M['skin'], inside=middle)

    if crest:
        # A crest of coarse black hair from his brow over his skull to his nape, thin and tall.
        path = [h(0, -0.06, 0.3), h(0, 0.03, 0.375), h(0, 0.12, 0.33), h(0, 0.165, 0.2)]
        radii = [(0.02, 0.02), (0.028, 0.05), (0.03, 0.05), (0.022, 0.03)]
        bent_tube('crest', path, radii, M['hair'], n=4, phase=45, side=V(1, 0, 0), start=h(0, -0.1, 0.27),
                  end=h(0, 0.17, 0.12))


# Shield, on his left arm, with the Red Eye ----------------------------------------------------------

SHIELD_CENTRE = V(0.37, -0.36, 0.64)
SHIELD_TURN = Matrix.Rotation(math.radians(34), 3, 'Z') @ Matrix.Rotation(math.radians(-8), 3, 'X')
SHIELD_W = 0.2  # half its width
BULGE = 0.05  # how far forward its middle stands of its sides
OUTLINE = [
    (0.2, -0.24), (0.2, 0.24), (0.14, 0.31), (0.05, 0.325), (-0.05, 0.325), (-0.14, 0.31),
    (-0.2, 0.24), (-0.2, -0.24), (-0.14, -0.31), (-0.05, -0.32), (0.05, -0.32), (0.14, -0.31),
]
STRIPS = [(7, 6, 5, 8), (8, 5, 4, 9), (9, 4, 3, 10), (10, 3, 2, 11), (11, 2, 1, 0)]
# The lidless Eye, an almond of red laid across the face above its middle, and its black slit.
EYE_DEVICE = [(-0.15, 0.06), (-0.075, 0.125), (0.0, 0.145), (0.075, 0.125), (0.15, 0.06), (0.075, 0.0),
              (0.0, -0.02), (-0.075, 0.0)]
SLIT = [(0.0, 0.135), (0.022, 0.06), (0.0, -0.01), (-0.022, 0.06)]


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
    face_mats = [1] * (2 * n)  # the binding round its rim, in trim
    faces += wind(verts, [tuple(2 * n + i for i in s) for s in STRIPS], outward=forward)
    face_mats += [0] * len(STRIPS)
    faces += wind(verts, STRIPS, outward=-forward)
    face_mats += [2] * len(STRIPS)
    part('shield', verts, faces, [M['team'], M['trim'], M['wood']], face_mats)

    # The Red Eye, just proud of the face, and its black slit on it.
    lift = 0.009
    verts = [on_shield(u, v, lift) for u, v in EYE_DEVICE]
    faces = [(0, 1, 7), (1, 2, 6, 7), (2, 3, 5, 6), (3, 4, 5)]
    part('red-eye', verts, wind(verts, faces, outward=forward), M['device'])
    verts = [on_shield(u, v, lift + 0.003) for u, v in SLIT]
    part('slit', verts, wind(verts, [(0, 1, 2, 3)], outward=forward), M['pupil'])


# The blade, upright in his right fist: a heavy, broad orc-blade, widening to a clipped end ------------

R_FIST = V(-0.46, -0.2, 0.74)  # low: his long arm hangs to his knee
BLADE = V(-0.05, -0.12, 1.0).normalized()  # up, a little out and forward

SPINE = [(-0.05, 0.08), (-0.04, 0.6)]  # the back, from the heel to its top
BEVEL = [(0.035, 0.08), (0.075, 0.6)]  # where the edge's bevel starts
EDGE = [(0.07, 0.06), (0.135, 0.66)]  # the cutting edge, from the heel to the clipped end
SPINE_T, BEVEL_T = 0.02, 0.013


def blade_axes():
    d = BLADE
    across = d.cross(V(0, 1, 0)).normalized()  # out to his right, the way the edge faces
    return d, across, across.cross(d).normalized()


def blade():
    with bone('hand_r'):
        steel()
    d, across, _ = blade_axes()
    point = R_FIST + EDGE[1][0] * across + EDGE[1][1] * d
    hold('r', R_FIST, point, point + 0.1 * across)


def steel():
    d, across, flat = blade_axes()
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
    part('blade', verts, faces, [M['steel'], M['iron']], [1, 1, 0, 0, 1, 0, 1])


# Arms: long, as the books give him ------------------------------------------------------------------

UPPER_ARM, FOREARM = 0.34, 0.33


def arm(side, shoulder, fist, pole, fist_up, ahead=None):
    """An arm from the shoulder to a fist at `fist`, its elbow bent towards `pole`; the fist points
    along the forearm, or along `ahead` when it grips something square to it."""
    s = side[0]
    reach = (fist - shoulder).normalized()
    elbow = bend(shoulder, fist - 0.06 * reach, UPPER_ARM, FOREARM, pole)
    wrist = fist - 0.03 * (fist - elbow).normalized()
    with bone(f'upper_arm_{s}'):
        tube(f'upper-arm-{side}', shoulder, elbow, [(-0.1, 0.092), (1.08, 0.076)], M['skin'])
    with bone(f'forearm_{s}'):
        tube(f'forearm-{side}', elbow, wrist, [(-0.12, 0.074), (0.35, 0.086), (1.0, 0.06)],
             [M['skin'], M['iron']], [0, 1])
    ahead = (fist - elbow).normalized() if ahead is None else Vector(ahead).normalized()
    up = (Vector(fist_up) - Vector(fist_up).dot(ahead) * ahead).normalized()
    with bone(f'hand_{s}'):
        box(f'fist-{side}', fist, [ahead, up, ahead.cross(up)], (0.06, 0.066, 0.068), M['skin'], 0.85)
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', elbow)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', fist)


def arms():
    left, right = hunched(V(0.3, 0.04, 0.94)), hunched(V(-0.3, 0.04, 0.94))
    grip = on_shield(0, 0, -0.072)
    arm('left', left, grip, left + V(0.12, 0.12, -0.35), SHIELD_TURN @ V(0, 0, 1), SHIELD_TURN @ V(0, -1, 0))
    # The blade arm hangs long at his side, the blade held up from a fist by his knee, the elbow back.
    arm('right', right, R_FIST, right + V(-0.15, 0.25, -0.3), BLADE)


# His cast, Captain of the Tower: a wide sweep of the blade round the foes about him, as clips.sweep()
# draws one, but lower, at his belly, under his head, which hangs forward at the height of his
# shoulders (DROP), and further out from his middle, for his chest stands forward of an upright
# figure's (WIDE); the blade tipped up as it goes, so it keeps in his hex. Then back the way it came,
# rather than across his face, and the shield brought up before him and held, braced, the blade let
# down at his side, as he hardens.
WIDE = 0.45  # how far from his middle the blade's hand sweeps round
DROP = 0.45  # how far below his shoulder, in arm's reach, it sweeps: under his head, which hangs low
TIGHTEN = 6  # the frames after the sweep that the shield comes up over


def captain(rig, seconds=0.8, height=4):
    """His cast, timed to the sim (timed()): sweep, sweep back, and the shield up."""
    b = Body(rig, 'r')
    n = frames_for(seconds)
    leg = b.leg
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    ring = rig.joint('shoulder_r').z - DROP * rig.reach('arm_r')

    def level(phi, round_at, elbow, rise=0.0, wide=WIDE):
        aim, face = sweep_dir(270 + phi, rise)
        p = math.radians(270 + round_at)
        at = V(wide * math.cos(p), wide * math.sin(p), ring)
        return b.arm('r', at, rig.aim('r', aim, face), elbow, world=1.0)

    k.key(0, **level(-105, -88, (0.2, 0.6, -0.8), 40, 0.38), hips_at=V(0, 0, -0.06 * leg), hips=V(0, 0, b.yaw(18)),
          spine=V(4, 0, b.yaw(30)), head=V(4, 0, b.yaw(-20)), cape=V(4, 0, b.yaw(-6)))
    k.key(height - 2, 'in', **level(-55, -50, (0.4, 0.5, -0.7), 32, 0.42), spine=V(6, 0, b.yaw(14)), hips=V(0, 0, b.yaw(8)))
    k.key(height, 'linear', **level(0, -12, (0.6, 0.4, -0.6), 6), spine=V(8, 0, b.yaw(-10)), hips=V(0, 0, b.yaw(-6)),
          hips_at=V(0, -0.01, -0.08 * leg), head=V(-4, 0, 0), cape=V(6, 0, b.yaw(6)))
    k.key(height + 2, 'out', **level(50, 30, (0.7, 0.2, -0.5), 12), spine=V(8, 0, b.yaw(-28)), hips=V(0, 0, b.yaw(-15)))
    k.key(height + 4, 'out', **level(70, 45, (0.7, 0.2, -0.4), 22), spine=V(6, 0, b.yaw(-30)), hips=V(0, 0, b.yaw(-15)))
    # Back the way it came, level, and down to his side.
    k.key(height + 8, 'smooth', **level(-10, -20, (0.6, 0.4, -0.6), 10), spine=V(6, 0, b.yaw(-4)), hips=V(0, 0, b.yaw(-2)))
    k.key(height + 11, 'smooth', **level(-80, -75, (0.3, 0.5, -0.8), 25), spine=V(4, 0, b.yaw(10)), hips=V(0, 0, b.yaw(5)))
    # The shield up before him, braced.
    shield = b.aim((0.15, 0.05, 1), (-0.3, -1, 0.1), 'l')
    k.key(height + 11 + TIGHTEN, **b.arm('l', b.near(-0.2, -0.8, -0.05, 'l'), shield, (0.8, 0.1, -0.6)),
          **b.held('r'), spine=V(8, 0, b.yaw(-4)), hips=V(0, 0, 0), hips_at=V(0, 0, -0.1 * leg), head=V(-6, 0, 0),
          cape=V(2, 0, 0))
    k.key(n - 4, **{'hand_l_at': b.near(-0.2, -0.78, -0.08, 'l')}, spine=V(7, 0, b.yaw(-3)), hips_at=V(0, 0, -0.095 * leg))
    k.key(n, **b.still())
    return timed(rig, 'cast', Clip(n, k, marks={'height': height}))


# His clips (../clips.py): the Orcs' run, as Gorbag's (gorbag.py), the shield held up as he runs; an
# overhand chop, drawn back wide of his head; and for his cast (Captain of the Tower) his own wide sweep
# round the foes about him (captain(), above), then the shield brought up before him. Falling, he lays
# his shield down before him and holds his blade upright beside him.
CLIPS = fit({
    'move': ('run', {'seconds': 0.43, 'heavy': 0.7, 'stride': 0.3, 'lift': 0.25, 'lean': 6.0, 'off': 'high'}),
    'attack': ('chop', {'wide': 0.3}),
    'cast': captain,
    'stun': ('dazed', {}),
    'death': ('knees', {'slump': 0.7, 'dropped': True}),
}, between=True)


def build(helm=None, bundle=None):
    """Makes him in a fresh scene, every part bound to its bone and his joints marked, and returns the
    rig to finish() him with. His 2★ model (shagrat-2.py) passes its helm as `helm`, a function that
    makes it on his head, in place of his crest; his 3★ model (shagrat-3.py) passes `bundle`, made
    after his arms."""
    reset()
    make_materials()
    legs()
    before = set(bpy.context.scene.objects)
    torso()
    tabard()
    belt()
    cape()
    for s in (-1, 1):
        pauldron(s)
    hunch(new_objects(before))
    head(helm)
    shield()
    blade()
    arms()
    if bundle is not None:
        bundle()
    return Rig(clips=CLIPS)


def main():
    finish('shagrat', rig=build())


if __name__ == '__main__':
    main()
