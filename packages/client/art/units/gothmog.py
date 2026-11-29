"""Gothmog, the lieutenant of Minas Morgul: an Orc Captain, in the Faceted style (docs/viewer-spec.md
section 4).

Of Gorbag's people (gorbag.py), the Orcs of Morgul, with their big pointed ears, heavy tusked jaw and
black hair, but a warlord, as the films' costume and creature design have him at the Pelennor: big,
with long arms and bowed legs, and hunched, his back rounded and his head thrust low and forward from
his shoulders, about 1.3 to the top of his skull. He is bare-headed, his skull and face pale and
sallow and swollen with growths: the biggest over his left brow and temple, which pushes his left ear
out, one swelling his left cheek and knobs on his crown. They drag his left eye down into a sagging
socket, the eye clouded and its lower lid hanging raw, while his right glares slanted under a
scowling brow; lank black hair hangs round the back of his skull, and his mouth is open in a roar.
His left arm is withered, thin, bony and bare to a small claw with long nails. He is armoured in black
iron: a ridged cuirass over a skirt of plates, spiked pauldrons, greaves and spiked knee-cops, and on
his right arm a vambrace and a spiked cop at the elbow. He is a Captain: his withered claw clutches the
war-banner of Morgul, planted beside him, and his right hand raises a long hooked blade high, its
broad blade curling out and down at the top into a hook, the edge on the inside of the curl. The team
colour is the banner, which bears the sign of Morgul on both faces, a pale moon with a death's face;
the ragged mantle round his neck, under his pauldrons and down his back; and the ragged tabard
hanging from his belt.

He is rigged as Gorbag, the Orcs' reference (gorbag.py, ../rig.py), with the Orcs' idle and run, his
hunch in his rest pose as Gorbag's stoop is, and as Aragorn (aragorn.py) carries the standard of
Gondor he carries the war-banner (../clips.py, fit(pole=...)): it stays planted while he stands,
fights and is stunned, is carried clear of the ground as he runs, tips over across his hex as he
falls and is lifted as he wins. He hacks straight down with the hooked blade, bringing it over and
back out past his head and ears, his elbow leading it down; his cast (Unleash the Orcs) heaves the
banner up and stamps it down again as he thrusts the blade high, calling the Orcs on, as Balin rallies
his Dwarves. Falling, he sinks to his knees with the blade upright beside him as the banner topples
across his hex. His legs bend at the knee, where the thigh and the greave already overlap, his arms
at the elbow, and his body at the belt, where his cuirass now starts inside it, so the rig costs no
triangles.

His fittings, the rims of his pauldrons, his belt buckle, the band binding the hooked blade to its
haft and its pommel, and the standard's spear-point and the finials of its cross-bar, use `trim`,
which the client colours iron, silver or gold by star level (docs/viewer-spec.md section 4, "Star
levels"). The pale moon stays bone: it is a device, not a fitting. His 2★ model is gothmog-2.py,
which imports this script and builds him with its long black cloak hanging from his shoulders under
the mantle (build()), and his 3★ model gothmog-3.py.

    blender --background --factory-startup --python-exit-code 1 --python gothmog.py [-- <out.glb>]

Coordinates are Blender's: z up, the model faces -Y, so his right hand is at -X.
"""

import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from kit import (  # noqa: E402
    BOOTS,
    CLOTH,
    EYES,
    LEATHER,
    STEEL,
    V,
    bone,
    box,
    cone,
    ellipse,
    finish,
    lean,
    loft,
    lump,
    nearest_on_polyline,
    material,
    part,
    reset,
    stoop,
    stooped,
    team_material,
    trim_material,
    tube,
    turn,
)
from clips import fit  # noqa: E402
from rig import Rig, hold, joint  # noqa: E402

# Gothmog's own colours (sRGB); the rest come from the kit. His skin, hair and bone are his people's,
# as Gorbag has them.
SKIN = 0x8A8670  # pale and sallow
WITHERED = 0x77735F  # his withered arm, greyer
RAW = 0x8A4A40  # the raw rim of his sagging eye
MILKY = 0xCFC7A4  # the sagging eye itself, clouded
HAIR = 0x25201C  # coarse and black
IRON = 0x2E2E31  # black iron, the films' black armour, just light enough for its facets to show
BONE = 0xD5CAA8  # his tusks, and the moon on his banner
POLE = 0x4F3B2A  # the banner's pole, dark with age and smoke

M = {}  # materials by name, made once the scene is reset


def make_materials():
    M.update(
        team=team_material(),
        trim=trim_material(),
        skin=material('skin', SKIN, roughness=0.85),
        withered=material('withered', WITHERED, roughness=0.9),
        raw=material('raw', RAW, roughness=0.7),
        milky=material('milky', MILKY, roughness=0.5),
        hair=material('hair', HAIR, roughness=0.95),
        iron=material('iron', IRON, roughness=0.45, metallic=0.12),
        steel=material('steel', STEEL, roughness=0.5, metallic=0.1),
        leather=material('leather', LEATHER, roughness=0.85),
        boots=material('boots', BOOTS, roughness=0.9),
        cloth=material('cloth', CLOTH, roughness=0.9),
        bone=material('bone', BONE, roughness=0.7),
        wood=material('wood', POLE, roughness=0.85),
        eyes=material('eyes', EYES, roughness=0.6),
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


# The body above the hips is built upright and leans forward about them, then hunches: above the belt
# his back rounds, carrying his shoulders forward and down.
PIVOT = V(0, 0.03, 0.5)
LEAN = 10
HUNCH = (0.62, 0.98, 0.15, 0.06)  # stoop()'s low and high, and how far forward and down


def leaned(p):
    """Where a point of the upright body is once he leans."""
    return PIVOT + Matrix.Rotation(math.radians(LEAN), 3, 'X') @ (Vector(p) - PIVOT)


def hunched(p):
    """Where a point of the upright body is once he leans and hunches."""
    return stooped(leaned(p), *HUNCH)


# Legs: bowed, the knees out, the left foot forward by the banner and the right braced behind --------

R_HIP, R_KNEE, R_ANKLE, R_YAW = V(-0.11, 0.06, 0.5), V(-0.25, 0.03, 0.29), V(-0.215, 0.11, 0.1), -24
L_HIP, L_KNEE, L_ANKLE, L_YAW = V(0.11, 0.0, 0.5), V(0.25, -0.1, 0.3), V(0.2, -0.08, 0.1), 16

# Heavy boots from the sole up, in the foot's own frame (toes towards -y): the height of each ring and
# the right half of it, side, heel and toe, mirrored by boot().
BOOT_RINGS = [
    (0.0, [(0.095, -0.02), (0.08, 0.09), (0.062, -0.178)]),  # the sole
    (0.065, [(0.095, -0.01), (0.082, 0.085), (0.054, -0.136)]),  # the toe rises to a blunt point
    (0.16, [(0.08, 0.0), (0.072, 0.075), (0.06, -0.055)]),  # round the ankle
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
        # The thigh and the greave already overlap at the knee, so the knee bends without a gap.
        with bone(f'thigh_{s}'):
            tube(f'thigh-{side}', hip, knee, [(-0.1, 0.1), (1.1, 0.078)], M['cloth'])
        with bone(f'shin_{s}'):
            tube(f'greave-{side}', knee, ankle, [(-0.1, 0.072), (1.3, 0.062)], M['iron'])
            # An iron cop over the knee that ends in a spike, pointing out of the bend and forward, on
            # the greave.
            forward = knee - (hip + ankle) / 2
            forward = V(forward.x, forward.y - 0.1, 0).normalized()
            cone(f'knee-{side}', knee, knee + 0.14 * forward + V(0, 0, 0.02), 0.075, M['iron'], n=4, phase=45,
                 back=None)
        with bone(f'foot_{s}'):
            boot(f'boot-{side}', ankle, yaw)
        joint(f'hip_{s}', hip)
        joint(f'knee_{s}', knee)
        joint(f'ankle_{s}', ankle)
        joint(f'toe_{s}', V(ankle.x, ankle.y, 0) + Matrix.Rotation(math.radians(yaw), 3, 'Z') @ V(0, -0.15, 0.03))


# Body --------------------------------------------------------------------------------------------

# A barrel of octagons with a ridge down the front, built upright: z, half-width, half-depth and
# centre y. A skirt of iron plates over the hips, the belt, the cuirass and a bull neck.
TORSO = [
    (0.37, 0.255, 0.205, 0.02),  # the skirt's hem, flared over the thighs
    (0.5, 0.205, 0.158, 0.02),  # hips
    (0.55, 0.208, 0.162, 0.02),  # belt, lower edge
    (0.62, 0.218, 0.168, 0.02),  # belt, upper edge
    (0.77, 0.278, 0.198, 0.02),  # chest
    (0.92, 0.282, 0.182, 0.04),  # shoulders
    (1.0, 0.13, 0.12, 0.01),  # neck
]
TORSO_BANDS = [0, 1, 2, 0, 0, 0]  # iron, except the breeches over the hips and the belt
SKIRT_DIP = 0.04  # every other point of the skirt's hem hangs lower, so it reads as plates
# It is in two pieces, which bend at the belt: the skirt, the breeches and the belt on his hips, and the
# cuirass on his spine from a ring inside the belt (the waist) up, in as many bands as it had.
INSIDE_BELT = (0.585, 0.198, 0.152, 0.02)


def torso():
    rings = []
    for k, (z, rx, ry, cy) in enumerate(TORSO):
        zs = [z - (SKIRT_DIP if i % 2 else 0) for i in range(8)] if k == 0 else None
        rings.append(ellipse(0, cy, z, rx, ry, 8, 0, zs))
    mats = [M['iron'], M['cloth'], M['leather'], M['skin']]

    def inside(c):
        return V(0, 0.02, min(max(c.z, 0.42), 0.95))

    with bone('hips'):
        verts, faces, bands = loft(rings[:4])
        part('skirt', verts, faces, mats, [TORSO_BANDS[b] for b in bands], inside=inside)
    z, rx, ry, cy = INSIDE_BELT
    with bone('spine'):
        verts, faces, _ = loft([ellipse(0, cy, z, rx, ry, 8, 0)] + rings[4:])
        face_mats = [0] * len(faces)
        faces.append(tuple(range(len(verts) - 8, len(verts))))  # the top of the neck
        face_mats.append(3)
        part('cuirass', verts, faces, mats, face_mats, inside=inside)
    joint('pelvis', PIVOT)
    joint('waist', V(0, cy, z))


SHOULDERS = {s: V(s * 0.29, 0.035, 0.9) for s in (-1, 1)}  # the middle of each pauldron, upright


def pauldron(s):
    with bone('spine'):
        shell(s)


def shell(s):
    # A shell of iron over the shoulder in rings of six, tipped out, with two spikes: one standing up
    # and out from its crown, and one out from its side.
    tip = Matrix.Rotation(math.radians(s * 28), 3, 'Y')
    c = SHOULDERS[s]

    def at(x, y, z):
        return c + tip @ V(x, y, z)

    rim = [at(0.19 * math.cos(a), 0.185 * math.sin(a), -0.075) for a in (math.tau * i / 6 for i in range(6))]
    dome = [at(0.162 * math.cos(a), 0.158 * math.sin(a), 0.04) for a in (math.tau * i / 6 for i in range(6))]
    verts, faces, _ = loft([rim, dome])
    verts.append(at(0, 0, 0.095))
    faces += [(6 + i, 6 + (i + 1) % 6, 12) for i in range(6)]
    part(f'pauldron-{s}', verts, faces, M['iron'], inside=at(0, 0, -0.08))
    # A rim of trim round its lower edge, standing a little proud of the shell.
    band = [[at(1.05 * rx * math.cos(a), 1.05 * ry * math.sin(a), z) for a in (math.tau * i / 6 for i in range(6))]
            for z, rx, ry in ((-0.078, 0.19, 0.185), (-0.035, 0.18, 0.176))]
    verts, faces, _ = loft(band)
    part(f'pauldron-rim-{s}', verts, faces, M['trim'], inside=at(0, 0, -0.06))
    cone(f'spike-up-{s}', at(0.03, 0, 0.07), at(0.11, 0.0, 0.27), 0.045, M['iron'], n=4, back=None)
    cone(f'spike-out-{s}', at(0.14, 0, 0.0), at(0.31, 0.0, 0.04), 0.04, M['iron'], n=4, back=None)


def mantle():
    # A short, ragged cape of the team colour round his neck and over his shoulders, under the
    # pauldrons: eight points from his left (+X), the collar rising behind his neck, the hem short over
    # his chest and long down his back, where it hangs in rags.
    collar_z = [1.0, 1.03, 1.05, 1.03, 1.0, 0.97, 0.955, 0.97]
    collar = ellipse(0, 0.01, 0, 0.152, 0.142, 8, 0, collar_z)
    dome = ellipse(0, 0.025, 0, 0.27, 0.205, 8, 0, [z - 0.065 for z in collar_z])
    hem_z = [0.8, 0.7, 0.64, 0.7, 0.8, 0.84, 0.82, 0.84]
    hem = ellipse(0, 0.02, 0, 0.3, 0.25, 8, 0, hem_z)
    verts, faces, _ = loft([hem, dome, collar])
    drops = [0.1, 0.16, 0.19, 0.13, 0.06, 0.08, 0.07, 0.06]
    for i in range(8):
        a, b = hem[i], hem[(i + 1) % 8]
        mid = (a + b) / 2
        out = V(mid.x, mid.y - 0.02, 0).normalized()
        verts.append(mid + 0.012 * out - V(0, 0, drops[i]))
        faces.append((i, (i + 1) % 8, len(verts) - 1))
    with bone('spine'):
        part('mantle', verts, faces, M['team'], inside=lambda c: V(0, 0.02, min(c.z, 0.9) - 0.12))


TABARD_Z = 0.565  # the height of the top of the tabard, tucked under the belt


def buckle():
    # A square buckle on the ridge down the front of the belt, over the top of the tabard, on his
    # hips with the belt.
    centre = leaned(V(0, 0.02 - 0.165 - 0.012, 0.585))
    out = leaned(V(0, -1, 0)) - leaned(V(0, 0, 0))
    up = leaned(V(0, 0, 1)) - leaned(V(0, 0, 0))
    with bone('hips'):
        box('buckle', centre, [out, V(1, 0, 0), up], (0.014, 0.05, 0.04), M['trim'], 0.75)


def tabard():
    # A ragged tabard hanging from his belt in front to below his knees. Its top follows the ridge
    # down the front of the belt, and it falls straight down from there, keeping the fold.
    columns = (-0.135, -0.045, 0.045, 0.135)
    z, rx, ry, cy = TABARD_Z, 0.21, 0.163, 0.02  # the belt's octagon at that height
    slope = (1 - math.sqrt(0.5)) * ry / (math.sqrt(0.5) * rx)  # how its front faces run back to the sides
    top = [leaned(V(x, cy - ry - 0.012 + slope * abs(x), z)) for x in columns]
    rows = [top, [V(0.96 * p.x, p.y - 0.035, 0.38) for p in top]]
    hem = [0.2, 0.26, 0.18, 0.24]
    rows.append([V(0.9 * p.x, p.y - 0.035, z) for p, z in zip(top, hem)])
    verts, faces, _ = loft(rows, closed=False)
    with bone('hips'):
        part('tabard', verts, faces, M['team'], outward=V(0, -1, 0))


# Head ----------------------------------------------------------------------------------------------

# The head is thrust low and forward from his hunched shoulders: the middle of the underside of his
# jaw, placed from where the top of his neck goes once he hunches.
HEAD = hunched(V(0, 0.01, 1.0)) + V(0, -0.1, -0.06)
HEAD_SCALE = 1.12  # the head is drawn big, as Gimli's is, so it reads at game size
HEAD_PITCH = 14  # degrees his head tips back, his chin up as he roars, so his face shows from above

# The skull in rings from under the jaw to the crown, as Gorbag's: the height of each above HEAD, then
# the left half of it from HEAD as (x, y): the side, the back corner, the back, the front corner and
# the front. Bare, a lumpen dome above the temples, closed at TOP; SWELL pushes his left side out.
SKULL = [
    (0.0, (0.14, -0.03), (0.085, 0.055), 0.07, (0.122, -0.165), -0.21),  # under the jaw, jutting
    (0.075, (0.155, -0.005), (0.108, 0.09), 0.115, (0.132, -0.152), -0.188),  # the mouth
    (0.165, (0.142, 0.005), (0.11, 0.105), 0.135, (0.118, -0.115), -0.152),  # cheekbones and eyes
    (0.245, (0.13, 0.015), (0.1, 0.11), 0.14, (0.09, -0.08), -0.1),  # brow and temples
    (0.32, (0.115, 0.025), (0.09, 0.105), 0.13, (0.07, -0.05), -0.07),  # the dome
]
TOP = (0.01, 0.03, 0.385)
SWELL = {2: 1.12, 3: 1.16, 4: 1.1}  # by ring: how much further out his left side bulges

# The growths, in the head's measure: where each sits, its half-sizes and its seed. The biggest over
# his left brow and temple, one swelling his left cheek under the sagging eye, and knobs on his crown.
GROWTHS = [
    ((0.105, -0.065, 0.24), (0.085, 0.075, 0.08), 3),
    ((0.115, -0.105, 0.11), (0.06, 0.055, 0.055), 5),
    ((0.03, 0.03, 0.37), (0.06, 0.06, 0.045), 8),
    ((-0.08, 0.06, 0.32), (0.05, 0.055, 0.045), 11),
]


def h(x, y, z):
    """A point of the head, from HEAD in the head's own (unscaled) measure."""
    return HEAD + HEAD_SCALE * V(x, y, z)


def head():
    with bone('head'):
        features()
    joint('neck', h(0, 0.06, 0.05))  # at the back of his skull, on his bull neck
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


def features():
    rings = []
    for k, (z, side, corner, back, front_corner, front) in enumerate(SKULL):
        ring = [side, corner, (0, back), (-corner[0], corner[1]), (-side[0], side[1]),
                (-front_corner[0], front_corner[1]), (0, front), front_corner]
        swell = SWELL.get(k, 1.0)
        rings.append([h(x * swell if x > 0 else x, y, z) for x, y in ring])
    verts, faces, bands = loft(rings)
    # Sallow skin, with lank black hair round the back of his skull, below the dome.
    face_mats = [1 if 1 <= b <= 3 and i % 8 < 4 else 0 for i, b in enumerate(bands)]
    faces.append(tuple(range(8)))  # under the jaw
    face_mats.append(0)
    verts.append(h(*TOP))
    last = len(verts) - 9
    faces += [(last + i, last + (i + 1) % 8, len(verts) - 1) for i in range(8)]  # the crown
    face_mats += [0] * 8
    part('skull', verts, faces, [M['skin'], M['hair']], face_mats, inside=h(0, -0.01, 0.18))
    surface = triangles(verts, faces)

    def on(x, z, lift):
        """A point of the head at (x, z) laid `lift` proud of its front."""
        p = h(x, 0, z)
        return V(p.x, frontmost(surface, p.x, p.z) - lift, p.z)

    # His right eye slanted under the brow; his left dragged down by the swelling into a sagging socket,
    # bigger, its lower lid hanging raw below it.
    corners = [on(x, z, 0.006) for x, z in ((-0.03, 0.125), (-0.1, 0.15), (-0.07, 0.112))]
    part('eye-right', corners, [(0, 1, 2)], M['eyes'], outward=V(0, -1, 0))
    lid = [on(x, z, 0.005) for x, z in ((0.024, 0.11), (0.122, 0.104), (0.104, 0.04), (0.05, 0.048))]
    part('eye-lid', lid, [(0, 1, 2, 3)], M['raw'], outward=V(0, -1, 0))
    corners = [on(x, z, 0.009) for x, z in ((0.034, 0.104), (0.11, 0.098), (0.085, 0.06), (0.05, 0.066))]
    part('eye-left', corners, [(0, 1, 2, 3)], M['milky'], outward=V(0, -1, 0))

    # The shelf of brow over his right eye only, dipping in the middle in a scowl; his left is lost in
    # the swelling.
    sections = [
        [h(-0.122, -0.05, 0.205), h(-0.122, -0.13, 0.185), h(-0.122, -0.07, 0.158)],
        [h(0, -0.13, 0.2), h(0, -0.205, 0.165), h(0, -0.155, 0.138)],
        [h(0.07, -0.11, 0.215), h(0.07, -0.18, 0.19), h(0.07, -0.14, 0.16)],
    ]
    verts, faces, _ = loft(sections)
    faces += [(0, 1, 2), (6, 7, 8)]
    part('brow', verts, faces, M['skin'], inside=h(-0.03, -0.09, 0.17))

    # A flat, broad nose.
    verts = [h(0, -0.156, 0.136), h(0, -0.222, 0.092), h(0.048, -0.166, 0.084), h(-0.048, -0.166, 0.084),
             h(0, -0.18, 0.074)]
    faces = [(0, 2, 1), (0, 1, 3), (2, 4, 1), (4, 3, 1)]
    part('nose', verts, faces, M['skin'], inside=h(0, -0.14, 0.1))

    # A wide mouth open in a roar, turned down at the corners: the top edge, from his left corner to
    # his right, then the bottom edge back.
    outline = [(0.105, 0.046), (0.05, 0.068), (0, 0.072), (-0.05, 0.068), (-0.105, 0.046), (-0.05, 0.022),
               (0, 0.018), (0.05, 0.022)]
    verts = [on(x, z, 0.005) for x, z in outline]
    faces = [(0, 1, 7), (1, 2, 6, 7), (2, 3, 5, 6), (3, 4, 5)]
    part('mouth', verts, faces, M['eyes'], outward=V(0, -1, 0))

    # Tusks from the lower jaw at the corners of his mouth, up past the lip.
    for s in (-1, 1):
        x = s * 0.085
        base = on(x, 0.03, 0.0)
        y = (base.y - HEAD.y) / HEAD_SCALE
        verts = [h(x - 0.03, y + 0.01, 0.012), h(x + 0.03, y + 0.01, 0.012), h(x, y + 0.045, 0.008),
                 h(x + s * 0.03, y - 0.05, 0.165)]
        part(f'tusk-{s}', verts, [(0, 1, 3), (1, 2, 3), (2, 0, 3)], M['bone'], inside=h(x, y + 0.01, 0.05))

    # Big pointed ears, swept back and up, the left one pushed out by the swelling.
    for s in (-1, 1):
        out = 1.1 if s > 0 else 1.0
        verts = [h(s * 0.13 * out, -0.04, 0.09), h(s * 0.124 * out, 0.075, 0.115), h(s * 0.12 * out, 0.02, 0.2),
                 h(s * 0.37, 0.12, 0.3)]
        part(f'ear-{s}', verts, [(0, 2, 3), (2, 1, 3), (1, 0, 3)], M['skin'], inside=h(s * 0.1, 0.02, 0.15))

    # The growths.
    for k, (centre, radii, seed) in enumerate(GROWTHS):
        lump(f'growth-{k}', h(*centre), [HEAD_SCALE * r for r in radii], M['skin'], seed, rough=0.18)


# Arms ----------------------------------------------------------------------------------------------

UPPER_ARM, FOREARM = 0.28, 0.29  # long arms, as orcs have


def arm(side, shoulder, fist, pole, grip, withered=False):
    """An arm from the shoulder to a fist at `fist` closed round a grip along `grip`, the elbow bent
    towards `pole`: bare, with an iron vambrace on the forearm; or `withered`, thin, bony and bare to
    a small clawed hand."""
    s = side[0]
    reach = (fist - shoulder).normalized()
    elbow = bend(shoulder, fist - 0.05 * reach, UPPER_ARM, FOREARM, pole)
    wrist = fist - 0.05 * (fist - elbow).normalized()
    point = ((elbow - shoulder).normalized() + (elbow - wrist).normalized()).normalized()
    # The upper arm and the forearm already overlap at the elbow, so it bends without a gap.
    if withered:
        with bone(f'upper_arm_{s}'):
            tube(f'upper-arm-{side}', shoulder, elbow, [(-0.1, 0.06), (1.08, 0.036)], M['withered'], n=5)
        with bone(f'forearm_{s}'):
            tube(f'forearm-{side}', elbow, wrist, [(-0.1, 0.04), (1.0, 0.027)], M['withered'], n=5)
            # The knob of his elbow, bony under the wasted skin.
            cone(f'elbow-{side}', elbow - 0.02 * point, elbow + 0.05 * point, 0.038, M['withered'], n=4, back=None)
    else:
        with bone(f'upper_arm_{s}'):
            tube(f'upper-arm-{side}', shoulder, elbow, [(-0.1, 0.08), (1.08, 0.066)], M['skin'])
        with bone(f'forearm_{s}'):
            tube(f'forearm-{side}', elbow, wrist, [(-0.12, 0.064), (0.35, 0.076), (1.0, 0.068)],
                 [M['skin'], M['iron']], [0, 1])
            # A spiked iron cop on the point of the elbow, out of the bend, which goes with the forearm.
            cone(f'elbow-{side}', elbow - 0.02 * point, elbow + 0.12 * point, 0.06, M['iron'], n=4, back=None)
    ahead = (fist - elbow).normalized()
    up = (Vector(grip) - Vector(grip).dot(ahead) * ahead).normalized()
    with bone(f'hand_{s}'):
        if withered:
            # A small, bony claw, its long nails curled round the grip.
            box(f'fist-{side}', fist, [ahead, up, ahead.cross(up)], (0.04, 0.042, 0.04), M['withered'], 0.8)
            for k, t in enumerate((-0.025, 0.0, 0.025)):
                base = fist + 0.03 * ahead + t * up - 0.03 * ahead.cross(up)
                cone(f'claw-{side}-{k}', base, base + 0.045 * ahead - 0.03 * ahead.cross(up), 0.01, M['bone'], n=3,
                     back=None)
        else:
            box(f'fist-{side}', fist, [ahead, up, ahead.cross(up)], (0.052, 0.058, 0.056), M['skin'], 0.85)
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', elbow)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', fist)
    return elbow


# The hooked blade, raised in his right hand ----------------------------------------------------------

R_FIST = V(-0.46, -0.14, 1.18)
HAFT = V(-0.18, 0.06, 1.0).normalized()  # up, leaning out from his head and a little back
EDGE_TURN = 20  # degrees the edge turns forward from straight out, so the blade shows from the side too

# The blade in its own plane, u out from his head and v along the haft from his fist: its middle line
# up from the fist, curling out and down at the top into a hook, with its width and the half-thickness
# of its back at each station; the edge is on the inside of the curl. HOOK_TIP is the hook's point and
# HOOK_TOP its highest.
HOOK = [(0.0, 0.08, 0.075, 0.016), (0.006, 0.42, 0.08, 0.015), (0.05, 0.565, 0.07, 0.013),
        (0.125, 0.615, 0.055, 0.011), (0.19, 0.575, 0.036, 0.009)]
HOOK_TIP, HOOK_TOP = (0.205, 0.5), (0.125, 0.64)


def hooked_blade():
    with bone('hand_r'):
        blade()
    shoulder = hunched(V(-0.255, 0.03, 0.86))
    arm('right', shoulder, R_FIST, shoulder + V(-0.35, 0.08, -0.05), HAFT)
    # Held by the haft in his fist, up to the top of the hook, its edge out away from his head.
    out = edge_out()
    top = R_FIST + HOOK_TOP[0] * out + HOOK_TOP[1] * HAFT
    hold('r', R_FIST, top, top + 0.1 * out)


def edge_out():
    """The way the blade's edge faces: out from his head, turned EDGE_TURN degrees forward."""
    out = V(-math.cos(math.radians(EDGE_TURN)), -math.sin(math.radians(EDGE_TURN)), 0)
    return (out - out.dot(HAFT) * HAFT).normalized()


def blade():
    along = HAFT
    out = edge_out()
    flat = along.cross(out)  # square to the blade's faces

    def at(u, v, w=0.0):
        return R_FIST + u * out + v * along + w * flat

    middle = [Vector((u, v)) for u, v, _, _ in HOOK] + [Vector(HOOK_TIP)]
    rings = []
    for k, (u, v, width, thick) in enumerate(HOOK):
        ahead = (middle[k + 1] - middle[max(k - 1, 0)]).normalized()
        e = Vector((ahead.y, -ahead.x))  # to the edge, on the inside of the curl
        c = Vector((u, v))
        edge, back = c + 0.5 * width * e, c - 0.5 * width * e
        rings.append([at(*edge), at(*back, thick), at(*back, -thick)])
    verts, faces, _ = loft(rings)
    face_mats = [0 if k % 3 != 1 else 1 for k in range(len(faces))]  # pale edges, the back black iron
    verts.append(at(*HOOK_TIP))
    last = len(verts) - 4
    faces += [(last + i, last + (i + 1) % 3, len(verts) - 1) for i in range(3)]
    face_mats += [0, 1, 0]
    faces.append((0, 1, 2))
    face_mats.append(1)
    path = [at(*p) for p in middle]
    part('hooked-blade', verts, faces, [M['steel'], M['iron']], face_mats, inside=nearest_on_polyline(path))
    # The haft through his fist to a pommel of trim.
    tube('haft', at(0, -0.12), at(0, 0.09), [(0, 0.024), (1, 0.024)], M['leather'], n=4)
    cone('pommel', at(0, -0.12), at(0, -0.17), 0.036, M['trim'], n=4)
    # A band of trim binding the heel of the blade to the haft, just above his fist.
    box('blade-band', at(0.0, 0.085), [along, out, flat], (0.022, 0.045, 0.03), M['trim'])


# The war-banner of Morgul, planted in his left hand --------------------------------------------------

POLE_FOOT = V(0.5, -0.12, 0.0)
POLE_TOP = 1.9
BAR = 1.82  # the cross-bar the banner hangs from
FLAG = [-0.2, -0.1, 0.0, 0.1, 0.2]  # the banner's columns, across from the pole
FLAG_FOLD = [0.03, 0.0, 0.0, 0.0, 0.03]  # its sides curl back
FLAG_ROWS = [1.805, 1.55]  # its rows, down from the bar
FLAG_HEM = [1.33, 1.38, 1.31, 1.38, 1.34]  # the hem at each column
FLAG_RAGS = [1.24, 1.27, 1.26, 1.23]  # rags hanging lower between them
FLAG_Y = POLE_FOOT.y - 0.03  # it hangs in front of the pole
MOON = (1.62, 0.106)  # the height of the moon's middle, and its radius
BANNER_TURN = 20  # degrees the banner turns on its pole, its outer edge back, so it shows from the side too
L_FIST = V(POLE_FOOT.x, POLE_FOOT.y, 0.86)


def banner():
    with bone('hand_l'):
        standard()
    shoulder = hunched(V(0.255, 0.03, 0.86))
    arm('left', shoulder, L_FIST, shoulder + V(0.12, 0.12, -0.4), V(0, 0, 1), withered=True)
    # Held by the grip in his fist, up the pole to its top, the banner's face to the front.
    top = POLE_FOOT + V(0, 0, POLE_TOP)
    hold('l', L_FIST, top, top + Matrix.Rotation(math.radians(BANNER_TURN), 3, 'Z') @ V(0, -0.1, 0))


def standard():
    tube('pole', POLE_FOOT, POLE_FOOT + V(0, 0, POLE_TOP), [(0, 0.024), (1, 0.02)], M['wood'], n=6)
    top = POLE_FOOT + V(0, 0, POLE_TOP)
    cone('pole-spike', top - V(0, 0, 0.02), top + V(0, 0, 0.13), 0.034, M['trim'], n=4, phase=45)
    before = set(bpy.context.scene.objects)
    bar = [POLE_FOOT + V(-0.225, -0.012, BAR), POLE_FOOT + V(0.225, -0.012, BAR)]
    tube('bar', bar[0], bar[1], [(0, 0.016), (1, 0.016)], M['iron'], n=4, phase=45)
    for k, (end, out) in enumerate(((bar[0], V(-1, 0, 0.35)), (bar[1], V(1, 0, 0.35)))):
        cone(f'bar-spike-{k}', end, end + 0.08 * out.normalized(), 0.022, M['trim'], n=4, phase=45)

    # The banner, hanging from the bar in front of the pole, its hem torn into rags.
    x0 = POLE_FOOT.x
    rows = [[V(x0 + u, FLAG_Y + f, z) for u, f in zip(FLAG, FLAG_FOLD)] for z in FLAG_ROWS]
    rows.append([V(x0 + u, FLAG_Y + f, z) for u, f, z in zip(FLAG, FLAG_FOLD, FLAG_HEM)])
    verts, faces, _ = loft(rows, closed=False)
    for i, z in enumerate(FLAG_RAGS):
        verts.append(V(x0 + (FLAG[i] + FLAG[i + 1]) / 2, FLAG_Y + (FLAG_FOLD[i] + FLAG_FOLD[i + 1]) / 2, z))
        faces.append((10 + i, 10 + i + 1, len(verts) - 1))
    part('banner', verts, faces, M['team'], outward=V(0, -1, 0))

    # The sign of Morgul on both faces: a pale moon with a death's face.
    mz, r = MOON
    for name, sign in (('front', -1), ('back', 1)):
        y = FLAG_Y + sign * 0.004

        def at(u, v, lift=0.0, y=y, sign=sign):
            return V(x0 + u, y + sign * lift, mz + v)

        disc = [at(r * math.cos(a), r * math.sin(a)) for a in (math.tau * (i + 0.5) / 10 for i in range(10))]
        part(f'moon-{name}', disc + [at(0, 0)], [(i, (i + 1) % 10, 10) for i in range(10)], M['bone'],
             outward=V(0, sign, 0))
        # The death's face: great hollow eyes, the hole of the nose and a grin of teeth.
        dark = []
        for s in (-1, 1):
            dark.append([(s * 0.012, 0.03), (s * 0.04, 0.05), (s * 0.068, 0.028), (s * 0.052, -0.004),
                         (s * 0.02, -0.004)])
        dark.append([(0, -0.012), (0.016, -0.04), (-0.016, -0.04)])
        dark.append([(-0.05, -0.05), (0.05, -0.05), (0.036, -0.072), (-0.036, -0.072)])
        for k, outline in enumerate(dark):
            verts = [at(u, v, 0.003) for u, v in outline]
            faces = [(0, i, i + 1) for i in range(1, len(verts) - 1)]
            part(f'moon-face-{name}-{k}', verts, faces, M['eyes'], outward=V(0, sign, 0))
    turn(new_objects(before), POLE_FOOT, BANNER_TURN)


# His clips (../clips.py): the Orcs' idle and run, as Gorbag's (gorbag.py), fitted by fit() to the
# banner he holds as Aragorn holds his standard; a hack down with the hooked blade, and for his cast
# (Unleash the Orcs) a Captain's rally to the banner, heaved up and stamped down as the blade goes up,
# as Balin's (balin.py). Dazed, he lets the blade he holds up hang by his hip.
#
# The blade is long, held up by his big head and its swept-back ears, and fit() draws a blade that
# would reach out of the hex in towards him. So the hack is steep, the blade cleaving straight down
# in front (steep) rather than reaching level, turned out to his right so it shows past him from
# behind (out), and it comes over the top and is lifted back out on his own side, past his head and
# ears (wide, clear), the blade still pointing ahead as his fist comes back (lift), so its pommel
# passes outside his chest. His elbow leads it down (elbow), coming a quarter of the way forward and
# down the frame before the blow, so his arm turns less as it lands: his hunch carries his shoulder
# lower and further forward than an upright Orc's, and without it the blade swung out past the side of
# his hex between those frames, and drawing it in there (between) took its hook 5 mm into the ground
# as it lands. In his rally the blade goes up well out from his head (out), and as he wins he holds it
# up beside his head rather than over it (out). Falling, he keeps the blade upright beside him as the
# banner topples (knees with the banner hand as its weapon hand: holding() lays the banner down, and
# the blade is in the hand it rests upright), rather than laying it down in front of him.
CLIPS = fit({
    'idle': ('ready', {'seconds': 2.0, 'crouch': 0.06}),
    'move': ('run', {'seconds': 0.43, 'heavy': 0.7, 'stride': 0.3, 'lift': 0.25, 'lean': 6.0}),
    'attack': ('chop', {'wide': 0.5, 'steep': 60.0, 'out': 40.0, 'clear': 0.7, 'lift': 80.0, 'elbow': 0.25}),
    'cast': ('plant', {'out': 0.45}),
    'stun': ('dazed', {'low': 1.0}),
    'death': ('knees', {'hand': 'l'}),
    'victory': ('raise', {'out': 0.4}),
}, pole='l', free=('cast',), between=True)


def build(cloak=None):
    """Makes him in a fresh scene, every part bound to its bone and his joints marked, and returns
    the rig to finish() him with. His 2★ model (gothmog-2.py) passes its cloak as `cloak`, a function
    that makes it hanging from his shoulders, once he leans and hunches, after the tabard and the buckle."""
    reset()
    make_materials()
    legs()
    before = set(bpy.context.scene.objects)
    torso()
    for s in (-1, 1):
        pauldron(s)
    mantle()
    lean(new_objects(before), PIVOT, LEAN)
    stoop(new_objects(before), *HUNCH)
    tabard()
    buckle()
    if cloak is not None:
        cloak()
    before = set(bpy.context.scene.objects)
    head()
    lean(new_objects(before), h(0, 0.04, 0.04), -HEAD_PITCH)
    hooked_blade()
    banner()
    return Rig(clips=CLIPS)


def main():
    finish('gothmog', rig=build())


if __name__ == '__main__':
    main()
