"""Uglúk, captain of the Uruk-hai of Isengard: an Orc Guardian, in the Faceted style
(docs/viewer-spec.md section 4).

Of Gorbag's family (gorbag.py), which sets the Orcs' look: the heavy, jutting jaw with tusks, the
flat nose and slanted eyes under a shelf of brow. But an Uruk of Isengard, as the films' costume and
creature design have the Uruk-hai: a great Orc, heavy and straight-legged, nearly as tall as a Man and
upright where the Orcs of Mordor stoop; the broadest of the Orcs, with thick legs and large hands,
skin of a dark brown-black, a long black mane and the White Hand of Saruman painted across his face.
He is armoured in studded leather over a skirt of mail, with iron bracers, greaves and knee-cops, and
he is a Guardian: a tall, curved shield held forward on his left arm, bearing the White Hand. The team
colour is the shield's face round the White Hand, and his tabard, the livery of Isengard: a ragged
panel hanging from his belt before him and one behind, nearly to the knees.

His 3★ model, the book moment (docs/viewer-spec.md section 4, "Star levels"): Uglúk at his height,
captain of the Uruk-hai on the hunt across Rohan and at his last stand at the eaves of Fangorn, where
Éomer "fought him sword to sword" (The Two Towers, III 3). The same Uruk as ugluk.py, in the same
studded leather and livery, the White Hand painted across his face as at 1★, its fingers up to under
the rim of his helm, and his mane falling from under the helm down his back and in a lock over each
shoulder, with the war-horn of his 2★ model (ugluk-2.py) at his hip, armed as their captain and at his
fiercest. He roars, "We are the fighting Uruk-hai!", his head thrown back and his jaws wide behind his
tusks. His helm is a captain's great helm of black iron, deep, down over the back of his skull, its
S-rune of white metal large on the brow, and a raised comb along its ridge from brow to nape, the
captain's mark, in `trim`, so at 3★ a line of gold rises over his head from in front and runs down the
back of the helm from behind. Where at 1★ he swings a cleaver, here he has the sword the books give
the Uruk-hai, the short, broad blade (III 1), broader and heavier, notched on both edges, and raised
above his shoulder to strike. His shield is battered, a bite hewn out of its top and another out of
its outer edge and two cuts through the paint, but the White Hand is still on it. The team colour
stays in the tabard and the shield's face. Fittings use `trim`: the helm's comb, the shield's rim
binding, the sword's guard and pommel, the buckle, the rivets on his pauldrons and the studs across
his chest, and the horn's mouthpiece and bell.

    blender --background --factory-startup --python-exit-code 1 --python ugluk-3.py [-- <out.glb>]

Coordinates are Blender's: z up, the model faces -Y, so his right hand, with the sword, is at -X.
"""

import math
import os
import sys
from itertools import pairwise

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from kit import (  # noqa: E402
    BOOK_BUDGET,
    BOOTS,
    CLOTH,
    EYES,
    LEATHER,
    MAIL,
    STEEL,
    WOOD,
    V,
    bent_tube,
    box,
    cone,
    ellipse,
    finish,
    lean,
    loft,
    material,
    nearest_on_line,
    part,
    path_rings,
    reset,
    segment,
    team_material,
    trim_material,
    tube,
    wind,
)

# Ugluk's own colours (sRGB); the rest come from the kit.
SKIN = 0x30261F  # the films' Uruk-hai: a dark brown-black
HAIR = 0x131211  # his long black mane
STUDDED = 0x5A4630  # the studded leather of his cuirass and pauldrons
IRON = 0x4C5056  # black iron, a dark grey so its facets still show
BONE = 0xD5CAA8  # his tusks
PAINT = 0xE4E0D4  # the White Hand, on his face and his shield
GLARE = 0xC4AA62  # pale yellow eyes, which show on his dark face
HORN = 0xC2AE86  # his war-horn: a great ox-horn, pale and warm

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
        studded=material('studded-leather', STUDDED, roughness=0.8),
        boots=material('boots', BOOTS, roughness=0.9),
        cloth=material('cloth', CLOTH, roughness=0.9),
        bone=material('bone', BONE, roughness=0.7),
        paint=material('paint', PAINT, roughness=0.8),
        wood=material('wood', WOOD, roughness=0.85),
        eyes=material('eyes', GLARE, roughness=0.6),
        mouth=material('mouth', EYES, roughness=0.6),
        horn=material('horn', HORN, roughness=0.6),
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


# The body above the hips is built upright and leans a little forward about them, into the fight. An
# Uruk stands straight where the Orcs of Mordor stoop.
PIVOT = V(0, 0.03, 0.62)
LEAN = 6


def leaned(p):
    """Where a point of the upright body is once he leans."""
    return PIVOT + Matrix.Rotation(math.radians(LEAN), 3, 'X') @ (Vector(p) - PIVOT)


# Legs: thick and straight, set wide, the shield-side (left) foot forward -----------------------------

R_HIP, R_KNEE, R_ANKLE, R_YAW = V(-0.125, 0.06, 0.62), V(-0.16, 0.05, 0.35), V(-0.18, 0.13, 0.1), -16
L_HIP, L_KNEE, L_ANKLE, L_YAW = V(0.125, 0.0, 0.62), V(0.165, -0.14, 0.36), V(0.18, -0.1, 0.1), 12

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
        tube(f'thigh-{side}', hip, knee, [(-0.1, 0.11), (1.1, 0.086)], M['cloth'])
        tube(f'greave-{side}', knee, ankle, [(-0.1, 0.08), (1.25, 0.068)], M['iron'])
        boot(f'boot-{side}', ankle, yaw)
        # A plain iron cop over the knee, pointing forward.
        forward = V(0, -1, 0)
        base = segment(knee, knee + forward, [(0, 0.075)], 4, 45)[0]
        verts = base + [knee + 0.125 * forward + V(0, 0, 0.015)]
        part(f'knee-{side}', verts, [(i, (i + 1) % 4, 4) for i in range(4)], M['iron'], inside=knee)


# Body --------------------------------------------------------------------------------------------

# A barrel of octagons, built upright: z, half-width, half-depth and centre y. A skirt of mail over
# the hips, then the cuirass of studded leather over a broad chest, as at 1★, and a bull neck.
TORSO = [
    (0.5, 0.245, 0.19, 0.02),  # the mail skirt's hem, flared over the thighs
    (0.62, 0.215, 0.165, 0.02),  # hips
    (0.71, 0.225, 0.17, 0.02),  # waist
    (0.87, 0.29, 0.2, 0.02),  # chest, the broadest of the Orcs
    (1.0, 0.285, 0.18, 0.04),  # shoulders
    (1.1, 0.135, 0.125, 0.03),  # neck
]
TORSO_BANDS = [0, 0, 1, 1, 1]  # mail, then studded leather
STUDS = [(-0.12, 0.8), (0.12, 0.8), (-0.19, 0.9), (0.0, 0.92), (0.19, 0.9)]  # across his chest, (x, z)


def torso():
    rings = [ellipse(0, cy, z, rx, ry, 8, 22.5) for z, rx, ry, cy in TORSO]
    verts, faces, bands = loft(rings)
    face_mats = [TORSO_BANDS[b] for b in bands]  # the top of the neck is left open, inside his head
    part('torso', verts, faces, [M['mail'], M['studded'], M['skin']], face_mats,
         inside=lambda c: V(0, 0.02, min(max(c.z, 0.5), 1.0)))
    # Studs on its front, in two rows across his chest.
    for x, z in STUDS:
        rivet(f'stud-chest-{x}-{z}', V(x, surface(x, z, -1), z), V(x, -1, 0), 0.024, 0.02)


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
    # The front half of the octagon from his right to his left; the back mirrors it.
    angles = (math.radians(a) for a in (202.5, 247.5, 292.5, 337.5))
    corners = [(rx * math.cos(a), ry * math.sin(a)) for a in angles]
    x = min(max(x, corners[0][0]), corners[-1][0])
    for (x0, y0), (x1, y1) in pairwise(corners):
        if x0 <= x <= x1:
            depth = y0 + (x - x0) / (x1 - x0) * (y1 - y0)
            return cy + depth if side < 0 else cy - depth
    raise ValueError(x)


def tabard():
    # The livery of Isengard, laid out as a whole tabard: a yoke round his neck and over his shoulders,
    # in rings of eight from his left (+X), set like the torso's so the front is points 4 to 7 and the
    # back 3 to 0; and from it a panel down his chest and one down his back nearly to the knees, each in
    # three facets that follow the torso's, with a ragged hem. He wears only its panels below the belt,
    # as at 1★, so the studded leather shows above.
    collar = ellipse(0, 0.03, 1.1, 0.155, 0.145, 8, 22.5)
    yoke_z = [0.985, 0.995, 0.995, 0.985, 0.975, 0.99, 0.99, 0.975]
    yoke = ellipse(0, 0.035, 0, 0.32, 0.215, 8, 22.5, yoke_z)
    verts = collar + yoke
    faces = [(i, (i + 1) % 8, 8 + (i + 1) % 8, 8 + i) for i in range(8)]
    faces = wind(verts, faces, inside=lambda c: V(0, 0.03, c.z - 0.12))
    for side, top in ((-1, (4, 5, 6, 7)), (1, (3, 2, 1, 0))):
        rows = [[8 + i for i in top]]
        for z, half, out in ((0.86, 0.22, 0.016), (0.71, 0.17, 0.012)):
            corner = 0.383 * surface_ring(z)[0]
            row = []
            for x in (-half, -corner, corner, half):
                verts.append(V(x, surface(x, z, side) + side * out, z))
                row.append(len(verts) - 1)
            rows.append(row)
        # Hanging free from the belt over the mail, out from it and flatter, in a ragged hem.
        hem = []
        for k, (x, z, out) in enumerate(((-0.19, 0.48, 0.055), (-0.1, 0.45, 0.042), (0.1, 0.46, 0.042),
                                         (0.19, 0.47, 0.055))):
            above = verts[rows[-1][k]]
            verts.append(V(x, above.y + side * out, z))
            hem.append(len(verts) - 1)
        rows.append(hem)
        panel = []
        for upper, lower in pairwise(rows):
            panel += [(upper[k], upper[k + 1], lower[k + 1], lower[k]) for k in range(3)]
        # Rags hang from the hem in points of uneven length.
        for (a, b), drop in zip(pairwise(hem), (0.08, 0.1, 0.06) if side < 0 else (0.07, 0.1, 0.08)):
            mid = (verts[a] + verts[b]) / 2
            verts.append(mid + V(0, side * 0.01, -drop))
            panel.append((a, b, len(verts) - 1))
        faces += wind(verts, panel, outward=V(0, side, 0))

    def centre(f):
        return sum((Vector(verts[i]) for i in f), Vector()) / len(f)

    faces = [f for f in faces if centre(f).z < 0.71]
    used = sorted({i for f in faces for i in f})
    index = {i: k for k, i in enumerate(used)}
    part('tabard', [verts[i] for i in used], [tuple(index[i] for i in f) for f in faces], M['team'])


def rivet(name, at, out, size=0.022, rise=0.018):
    """A rivet's head: a low four-sided point standing `rise` proud of the surface at `at`, along
    `out`, its foot just under the surface."""
    out = Vector(out).normalized()
    cone(name, at - 0.004 * out, at + rise * out, size, M['trim'], n=4, phase=45, back=None)


def belt():
    rings = [ellipse(0, 0.02, z, 0.25, 0.2, 8, 22.5) for z in (0.675, 0.745)]
    verts, faces, _ = loft(rings)
    part('belt', verts, faces, M['leather'], inside=V(0, 0.02, 0.71))
    axes = [V(0, -1, 0), V(1, 0, 0), V(0, 0, 1)]
    box('buckle', V(0, -0.188, 0.71), axes, (0.018, 0.045, 0.042), M['trim'], 0.75)
    # No studs on its back, as at 1★: his mane hangs over them.


SHOULDERS = {s: V(s * 0.29, 0.04, 0.975) for s in (-1, 1)}  # the middle of each pauldron, upright


def pauldron(s):
    # A broad shell of studded leather over the shoulder, tipped out, and a second lame flaring from under
    # it.
    tip = Matrix.Rotation(math.radians(s * 22), 3, 'Y')
    c = SHOULDERS[s]

    def ring(rx, ry, z):
        angles = (math.tau * (i + 0.5) / 6 for i in range(6))
        return [c + tip @ V(rx * math.cos(a), ry * math.sin(a), z) for a in angles]

    lower, upper = ring(0.182, 0.175, -0.07), ring(0.152, 0.148, 0.03)
    verts, faces, _ = loft([lower, upper])
    verts.append(c + tip @ V(0, 0, 0.078))
    faces += [(6 + i, 6 + (i + 1) % 6, 12) for i in range(6)]
    part(f'pauldron-{s}', verts, faces, M['studded'], inside=c + tip @ V(0, 0, -0.08))
    # Rivets on the shell, low on three of its faces: in front, outside and behind. Face k spans
    # points k and k + 1, from 30 + 60k to 90 + 60k degrees round from +X.
    for k in ((4, 5, 0) if s > 0 else (3, 2, 1)):
        a, b = lower[k], lower[(k + 1) % 6]
        p, q = upper[k], upper[(k + 1) % 6]
        at = (a + b) * 0.32 + (p + q) * 0.18
        out = (b - a).cross(p - a)
        if out.dot(at - (c + tip @ V(0, 0, -0.08))) < 0:
            out = -out
        rivet(f'rivet-{s}-{k}', at, out, 0.027, 0.02)
    verts, faces, _ = loft([ring(0.195, 0.182, -0.145), ring(0.155, 0.15, -0.055)])
    part(f'lame-{s}', verts, faces, M['studded'], inside=c + tip @ V(0, 0, -0.1))


# Head ----------------------------------------------------------------------------------------------

HEAD = V(0, -0.085, 0.982)  # the middle of the underside of his jaw, placed after the lean
HEAD_SCALE = 1.15  # the head is drawn big, as Gimli's is, so it reads at game size
ROAR = 7  # degrees his head is thrown back as he roars

# The skull in rings from under the jaw to the brow, as Gorbag's but broader in the jaw: the height of
# each above HEAD, then the left half of it from HEAD as (x, y): the side, the back corner, the back,
# the front corner and the front. The helm covers it from the brow up.
SKULL = [
    (0.0, (0.148, -0.03), (0.092, 0.055), 0.07, (0.13, -0.16), -0.205),  # under the jaw, jutting
    (0.075, (0.16, -0.005), (0.112, 0.09), 0.115, (0.136, -0.15), -0.186),  # the mouth
    (0.165, (0.146, 0.005), (0.112, 0.105), 0.135, (0.12, -0.115), -0.152),  # cheekbones and eyes
    (0.245, (0.12, 0.015), (0.094, 0.105), 0.13, (0.09, -0.08), -0.1),  # brow and temples
]


def h(x, y, z):
    """A point of the head, from HEAD in the head's own (unscaled) measure."""
    return HEAD + HEAD_SCALE * V(x, y, z)


def head():
    rings = []
    for z, side, corner, back, front_corner, front in SKULL:
        ring = [side, corner, (0, back), (-corner[0], corner[1]), (-side[0], side[1]),
                (-front_corner[0], front_corner[1]), (0, front), front_corner]
        rings.append([h(x, y, z) for x, y in ring])
    verts, faces, bands = loft(rings)
    face_mats = [1 if b > 0 and i % 8 < 4 else 0 for i, b in enumerate(bands)]  # his mane round the back
    faces.append(tuple(range(8)))  # under the jaw
    face_mats.append(0)
    surface = triangles(verts, faces)
    # The helm covers the skull from the brow up, and down to the band below at the back, under his
    # mane: those faces are left out, to pay for the mane.
    kept = [k for k, b in enumerate(bands) if b < 2 and not (b == 1 and k % 8 in (1, 2))] + [len(bands)]
    part('skull', verts, [faces[k] for k in kept], [M['skin'], M['hair']], [face_mats[k] for k in kept],
         inside=h(0, -0.03, 0.14))

    # A heavy shelf of brow, dipping in the middle in a scowl, under the rim of the helm.
    sections = [
        [h(-0.124, -0.05, 0.2), h(-0.124, -0.13, 0.182), h(-0.124, -0.07, 0.156)],
        [h(0, -0.13, 0.196), h(0, -0.205, 0.163), h(0, -0.155, 0.136)],
        [h(0.124, -0.05, 0.2), h(0.124, -0.13, 0.182), h(0.124, -0.07, 0.156)],
    ]
    verts, faces, _ = loft(sections)
    faces += [(0, 1, 2), (6, 7, 8)]
    part('brow', verts, faces, M['skin'], inside=h(0, -0.09, 0.17))
    surface += triangles(verts, faces)

    # A flat, broad nose, painted white with the palm.
    verts = [h(0, -0.156, 0.136), h(0, -0.222, 0.092), h(0.05, -0.166, 0.084), h(-0.05, -0.166, 0.084),
             h(0, -0.18, 0.074)]
    faces = [(0, 2, 1), (0, 1, 3), (2, 4, 1), (4, 3, 1)]
    part('nose', verts, faces, M['paint'], inside=h(0, -0.14, 0.1))

    paint(surface)

    def on(x, z, lift):
        """A point of the head at (x, z) laid `lift` proud of its front, over the paint."""
        p = h(x, 0, z)
        return V(p.x, frontmost(surface, p.x, p.z) - lift, p.z)

    # Slanted eyes under the brow, pale so they show on his dark face.
    for s in (-1, 1):
        outline = ((s * 0.03, 0.125), (s * 0.1, 0.15), (s * 0.07, 0.112))
        part(f'eye-{s}', [on(x, z, 0.012) for x, z in outline], [(0, 1, 2)], M['eyes'], outward=V(0, -1, 0))

    # His jaws wide in a roar, dark behind the tusks, over the palm.
    outline = [(0.104, 0.046), (0.046, 0.07), (-0.046, 0.07), (-0.104, 0.046), (-0.054, 0.008),
               (0.054, 0.008)]
    verts = [on(x, z, 0.012) for x, z in outline]
    part('mouth', verts, [(0, 1, 5), (1, 2, 4, 5), (2, 3, 4)], M['mouth'], outward=V(0, -1, 0))

    # Tusks from the lower jaw, up past the lip.
    for s in (-1, 1):
        x = s * 0.09
        base = on(x, 0.03, 0.0)
        y = (base.y - HEAD.y) / HEAD_SCALE
        verts = [h(x - 0.034, y + 0.01, 0.012), h(x + 0.034, y + 0.01, 0.012), h(x, y + 0.05, 0.008),
                 h(x + s * 0.04, y - 0.065, 0.19)]
        middle = sum(verts, Vector()) / 4
        part(f'tusk-{s}', verts, [(0, 1, 3), (1, 2, 3), (2, 0, 3)], M['bone'], inside=middle)

    # Small pointed ears, as at 1★, through his mane and out from under the helm.
    for s in (-1, 1):
        verts = [h(s * 0.15, -0.02, 0.08), h(s * 0.14, 0.08, 0.1), h(s * 0.14, 0.03, 0.17),
                 h(s * 0.23, 0.12, 0.2)]
        middle = sum(verts, Vector()) / 4
        part(f'ear-{s}', verts, [(0, 2, 3), (2, 1, 3), (1, 0, 3)], M['skin'], inside=middle)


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


# The White Hand painted across his face, as at 1★, in the head's measure (x across, z up from under
# the jaw): the palm over his mouth and chin in rows of (z, half-width), the fingers spread up over his
# eyes and brow to under the rim of the helm, each from its base to its tip with its half-width there,
# and the thumb out along his right cheek.
PAINT_PALM = [(0.012, 0.078), (0.05, 0.094), (0.1, 0.1), (0.142, 0.094)]
PAINT_FINGERS = [
    ((-0.066, 0.142), (-0.084, 0.21), 0.024, 0.021),
    ((-0.023, 0.142), (-0.028, 0.21), 0.023, 0.021),
    ((0.023, 0.142), (0.026, 0.21), 0.023, 0.021),
    ((0.066, 0.142), (0.083, 0.21), 0.024, 0.021),
]
PAINT_THUMB = ((-0.08, 0.06), (-0.135, 0.125), 0.026, 0.018)
PAINT_LIFT = 0.006  # how far the paint stands proud of his skin


def paint(tris):
    """The White Hand laid on the front of the head (the triangles `tris`)."""

    def at(x, z, lift=PAINT_LIFT):
        p = h(x, 0, z)
        return V(p.x, frontmost(tris, p.x, p.z) - lift, p.z)

    verts, faces = [], []
    rows = []
    for z, half in PAINT_PALM:
        rows.append([len(verts) + k for k in range(4)])
        verts += [at(f * half, z) for f in (-1, -1 / 3, 1 / 3, 1)]
    for upper, lower in pairwise(rows):
        faces += [(lower[k], lower[k + 1], upper[k + 1], upper[k]) for k in range(3)]
    for (bx, bz), (tx, tz), bw, tw in PAINT_FINGERS + [PAINT_THUMB]:
        along = Vector((tx - bx, tz - bz))
        steps = max(2, round(along.length / 0.06))
        across = Vector((-along.y, along.x)).normalized()
        ahead = along.normalized()
        previous = None
        for i in range(steps + 1):
            t = i / steps
            cx, cz = bx + t * along.x, bz + t * along.y
            w = bw + t * (tw - bw)
            if i == steps:
                verts.append(at(cx + 0.4 * w * ahead.x, cz + 0.4 * w * ahead.y))
                faces.append((previous[0], previous[1], len(verts) - 1))
                break
            pair = [len(verts), len(verts) + 1]
            verts += [at(cx - w * across.x, cz - w * across.y), at(cx + w * across.x, cz + w * across.y)]
            if previous:
                faces.append((previous[0], previous[1], pair[1], pair[0]))
            previous = pair
    part('white-hand-face', verts, faces, M['paint'], outward=V(0, -1, 0))


# His mane, as at 1★: a long black fall from under the back of the helm down his back to below his
# shoulder blades, and a lock either side from under its rim down over the front of his shoulders.
# Each: its path, and its radii across and deep, its top open inside the helm. It is built once his
# head is thrown back, so it falls straight from under the helm; the fall starts at the back of the
# rim rather than at his crown, as at 1★, since the helm's back would cut through it there.
MANE_FALL = ([V(0, 0.07, 1.1), V(0, 0.2, 0.98), V(0, 0.25, 0.84)],
             [(0.12, 0.055), (0.16, 0.05), (0.15, 0.04)], V(0, 0.235, 0.7))
MANE_LOCK = ([V(0.13, -0.06, 1.2), V(0.19, -0.13, 1.06), V(0.19, -0.23, 0.9)],
             [(0.04, 0.04), (0.042, 0.032), (0.036, 0.026)], V(0.18, -0.245, 0.79))


def mane():
    points, radii, end = MANE_FALL
    bent_tube('mane', points, radii, M['hair'], n=5, phase=90, side=V(1, 0, 0), end=end)
    # Ragged ends hanging below it.
    for k, x in enumerate((-0.11, 0.0, 0.1)):
        base = [V(x - 0.05, 0.25, 0.83), V(x + 0.05, 0.25, 0.83), V(x, 0.28, 0.84)]
        tip = V(x * 1.2, 0.245, 0.66 + 0.04 * abs(k - 1))
        part(f'mane-end-{k}', base + [tip], [(0, 1, 3), (1, 2, 3), (2, 0, 3)], M['hair'],
             inside=sum(base, Vector()) / 3 + V(0, 0, 0.01))
    for s in (-1, 1):
        points, radii, end = MANE_LOCK
        flip = V(s, 1, 1)
        bent_tube(f'lock-{s}', [p * flip for p in points], radii, M['hair'], n=4, side=V(1, 0, 0),
                  end=end * flip)


# The captain's great helm: rings of eight, deep and tall, of black iron, flat on the brow for a
# larger S-rune, with a comb along its ridge. Each ring: the height above HEAD, its half-width,
# half-depth and centre y. The rim comes down lower at the sides and lowest behind, over the back of
# his skull: RIM_Z is its height at each point, from his left (+X) round behind to his brow.
HELM = [
    (0.16, 0.182, 0.2, 0.0),  # the rim
    (0.27, 0.186, 0.203, 0.0),  # the top of the brow-band
    (0.345, 0.16, 0.176, 0.01),  # the bowl
    (0.395, 0.1, 0.112, 0.016),  # the crown
]
RIM_Z = [0.1, 0.075, 0.075, 0.1, 0.135, 0.16, 0.16, 0.135]
# The ridge along the crown, under the comb: its front and back ends.
RIDGE = [(0, -0.078, 0.424), (0, 0.11, 0.42)]
# The S-rune, larger: (x, z) in the head's measure, from its top down.
RUNE = [(-0.056, 0.245), (0.043, 0.22), (-0.043, 0.2), (0.056, 0.176)]
RUNE_WIDTH = 0.016
# A comb along the crown from brow to nape, the captain's mark, in trim: its edge and its foot, sunk in
# the helm, as (y, z) in the head's measure from front to back, and half its thickness.
COMB_TOP = [(-0.2, 0.29), (-0.174, 0.38), (-0.112, 0.452), (-0.02, 0.494), (0.07, 0.496),
            (0.142, 0.462), (0.197, 0.382), (0.214, 0.29)]
COMB_FOOT = [(-0.178, 0.28), (-0.145, 0.34), (-0.085, 0.385), (-0.02, 0.41), (0.07, 0.41), (0.12, 0.39),
             (0.165, 0.34), (0.18, 0.28)]
COMB_HALF = 0.016


def helm():
    rings = [[h(p.x, p.y, z) for p in ellipse(0, cy, 0, rx, ry, 8, 22.5)] for z, rx, ry, cy in HELM]
    rings[0] = [h((p.x - HEAD.x) / HEAD_SCALE, (p.y - HEAD.y) / HEAD_SCALE, z)
                for p, z in zip(rings[0], RIM_Z)]
    verts, faces, _ = loft(rings)
    # The crown's points are 0 and 7 on his left, 1 and 2 behind, 3 and 4 on his right and 5 and 6 in
    # front: a gable at each end of the ridge, and a roof down each side.
    c = (len(HELM) - 1) * 8
    f, b = len(verts), len(verts) + 1
    verts += [h(*p) for p in RIDGE]
    faces += [(c + 5, c + 6, f), (c + 1, c + 2, b), (c + 6, c + 7, f), (c + 7, c, b, f), (c, c + 1, b),
              (c + 2, c + 3, b), (c + 3, c + 4, f, b), (c + 4, c + 5, f)]
    part('helm', verts, faces, M['iron'], inside=h(0, 0.0, 0.2))

    # The rune, laid just proud of the brow-band's flat front.
    z0, _, ry0, _ = HELM[0]
    z1, _, ry1, _ = HELM[1]

    def on_band(x, z):
        t = (z - z0) / (z1 - z0)
        ry = ry0 + t * (ry1 - ry0)
        return h(x, -0.924 * ry - 0.005, z)

    verts, faces = [], []
    for k, (x, z) in enumerate(RUNE):
        verts += [on_band(x, z + RUNE_WIDTH), on_band(x, z - RUNE_WIDTH)]
        if k:
            faces.append((2 * k - 2, 2 * k - 1, 2 * k + 1, 2 * k))
    part('rune', verts, faces, M['steel'], outward=V(0, -1, 0))
    comb()


def comb():
    """The comb: a raised fin of trim along the helm's ridge, a little thinner at its edge."""
    n = len(COMB_TOP)
    foot = [[h(side * COMB_HALF, y, z) for y, z in COMB_FOOT] for side in (-1, 1)]
    edge = [[h(side * COMB_HALF * 0.8, y, z) for y, z in COMB_TOP] for side in (-1, 1)]
    verts = foot[0] + foot[1] + edge[0] + edge[1]
    faces = []
    for k in range(n - 1):
        faces.append((k, k + 1, 2 * n + k + 1, 2 * n + k))  # its right side
        faces.append((n + k, n + k + 1, 3 * n + k + 1, 3 * n + k))  # its left side
        faces.append((2 * n + k, 2 * n + k + 1, 3 * n + k + 1, 3 * n + k))  # its edge
    faces += [(0, n, 3 * n, 2 * n), (n - 1, 2 * n - 1, 4 * n - 1, 3 * n - 1)]  # its ends
    part('comb', verts, faces, M['trim'], inside=lambda c: h(0, (c.y - HEAD.y) / HEAD_SCALE, 0.3))


# Shield, on his left arm ---------------------------------------------------------------------------

SHIELD_CENTRE = V(0.37, -0.32, 0.68)
SHIELD_TURN = Matrix.Rotation(math.radians(34), 3, 'Z') @ Matrix.Rotation(math.radians(-8), 3, 'X')
SHIELD_W = 0.2  # half its width
BULGE = 0.05  # how far forward its middle stands of its sides: it curves round him
# Its outline, tall with cut corners and a little arched at the top and bottom: (u, v), u across to
# his left and v up, from the bottom of its left side up and round. It is battered: a bite hewn out of
# its outer (left) edge and another out of its top.
OUTLINE = [
    (0.2, -0.24), (0.2, -0.02), (0.148, 0.045), (0.2, 0.1),  # the bite in its outer edge
    (0.2, 0.24), (0.14, 0.31), (0.05, 0.325), (0.004, 0.258), (-0.05, 0.325),  # the bite in its top
    (-0.14, 0.31), (-0.2, 0.24), (-0.2, -0.24), (-0.14, -0.31), (-0.05, -0.32), (0.05, -0.32),
    (0.14, -0.31),
]
# The strips its face and back are filled with, between columns of the outline, round the bites.
STRIPS = [(11, 10, 9, 12), (12, 9, 8, 13), (13, 8, 7, 6, 14), (14, 6, 5, 15), (15, 5, 4, 3, 2, 1, 0)]
# Cuts through the paint to the wood: (u, v) of each end, and each one's half-width in the middle.
CUTS = [((-0.17, -0.02), (-0.075, -0.2), 0.013), ((0.075, 0.2), (0.165, 0.13), 0.011)]

# The White Hand, laid on the face: (u, v) of the palm, and of each digit its base, its tip and its
# half-widths there; thumb first.
PALM = [(-0.042, -0.135), (0.042, -0.135), (0.064, -0.04), (0.058, 0.01), (-0.058, 0.012),
        (-0.066, -0.05)]
DIGITS = [
    ((-0.055, -0.06), (-0.125, 0.0), 0.02, 0.016),
    ((-0.042, 0.0), (-0.068, 0.11), 0.016, 0.013),
    ((-0.013, 0.004), (-0.016, 0.13), 0.016, 0.013),
    ((0.016, 0.002), (0.035, 0.118), 0.015, 0.012),
    ((0.044, -0.008), (0.08, 0.085), 0.014, 0.011),
]


def on_shield(u, v, w):
    """A point of the shield: u across, v up, and w forward of the plane of its edge, on its curve."""
    bulge = BULGE * (1 - min((u / SHIELD_W) ** 2, 1.0))
    return SHIELD_CENTRE + SHIELD_TURN @ V(u, -(bulge + w), v)


def shield():
    forward = SHIELD_TURN @ V(0, -1, 0)
    # Its outline three times: the outer edge, the crest of the rim's binding and its inner edge.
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

    # Cuts through the paint, between the face and the White Hand.
    for k, ((u0, v0), (u1, v1), half) in enumerate(CUTS):
        # A thin lens from end to end, widest in the middle.
        along = Vector((u1 - u0, v1 - v0)).normalized()
        du, dv = -along.y * half, along.x * half
        um, vm = (u0 + u1) / 2, (v0 + v1) / 2
        verts = [on_shield(u0, v0, 0.005), on_shield(um + du, vm + dv, 0.005), on_shield(u1, v1, 0.005),
                 on_shield(um - du, vm - dv, 0.005)]
        part(f'cut-{k}', verts, wind(verts, [(0, 1, 2, 3)], outward=forward), M['wood'])

    # The iron straps across the back of the boards are left out, as at 1★, to pay for his mane.

    # The White Hand of Saruman, just proud of the face.
    lift = 0.009
    verts = [on_shield(u, v, lift) for u, v in PALM]
    faces = [(0, 1, 2, 5), (5, 2, 3, 4)]
    for (bu, bv), (tu, tv), bw, tw in DIGITS:
        along = Vector((tu - bu, tv - bv)).normalized()
        across = Vector((-along.y, along.x))
        first = len(verts)
        for (cu, cv), half in (((bu, bv), bw), ((tu, tv), tw)):
            verts += [on_shield(cu + half * across.x, cv + half * across.y, lift + 0.002),
                      on_shield(cu - half * across.x, cv - half * across.y, lift + 0.002)]
        faces.append((first, first + 1, first + 3, first + 2))
    part('white-hand', verts, wind(verts, faces, outward=forward), M['paint'])


# The sword, raised in his right fist to strike: the broad blade of the Uruk-hai, heavier and notched -

R_FIST = V(-0.46, -0.03, 1.26)
BLADE = V(-0.28, -0.08, 0.96).normalized()  # up, a little out and forward: it shows from both sides
# Down the blade from the fist: (distance, half-width to its outer edge and to its inner edge,
# half-thickness), broad and swelling a little before it narrows to the point,
# with a notch hacked in each edge where it met the Riders' blades.
BLADE_STATIONS = [
    (0.09, 0.056, 0.056, 0.016), (0.25, 0.07, 0.07, 0.015), (0.275, 0.07, 0.042, 0.015),
    (0.3, 0.072, 0.072, 0.014), (0.38, 0.074, 0.074, 0.013), (0.405, 0.048, 0.074, 0.013),
    (0.43, 0.074, 0.074, 0.012), (0.51, 0.058, 0.058, 0.01),
]
BLADE_TIP = 0.63


def sword():
    d = BLADE
    across = d.cross(V(0, 1, 0)).normalized()
    flat = across.cross(d).normalized()  # square to the flat of the blade
    g = R_FIST
    tube('grip', g - 0.08 * d, g + 0.07 * d, [(0, 0.026), (1, 0.026)], M['leather'], n=4)
    cone('pommel', g - 0.085 * d, g - 0.135 * d, 0.04, M['trim'], n=4, back=g - 0.065 * d)
    box('guard', g + 0.08 * d, [d, across, flat], (0.02, 0.115, 0.032), M['trim'])
    # A diamond in section, its edges notched.
    rings = [[g + t * d + a * across, g + t * d + k * flat, g + t * d - b * across, g + t * d - k * flat]
             for t, a, b, k in BLADE_STATIONS]
    verts, faces, _ = loft(rings)
    verts.append(g + BLADE_TIP * d)
    last = (len(rings) - 1) * 4
    faces += [(last + i, last + (i + 1) % 4, len(verts) - 1) for i in range(4)]
    part('blade', verts, faces, M['steel'], inside=nearest_on_line(g, g + d))


# Arms ----------------------------------------------------------------------------------------------

UPPER_ARM, FOREARM = 0.3, 0.29  # long arms, as orcs have


def arm(side, shoulder, fist, pole, fist_up, ahead=None):
    """An arm from the shoulder to a fist at `fist`, its elbow bent towards `pole`; the fist points
    along the forearm, or along `ahead` when it grips something square to it."""
    reach = (fist - shoulder).normalized()
    elbow = bend(shoulder, fist - 0.06 * reach, UPPER_ARM, FOREARM, pole)
    wrist = fist - 0.03 * (fist - elbow).normalized()  # inside the fist, which hides the bracer's end
    tube(f'upper-arm-{side}', shoulder, elbow, [(-0.1, 0.09), (1.08, 0.074)], M['skin'])
    tube(f'forearm-{side}', elbow, wrist, [(-0.12, 0.072), (0.35, 0.084), (1.0, 0.058)],
         [M['skin'], M['iron']], [0, 1])
    ahead = (fist - elbow).normalized() if ahead is None else Vector(ahead).normalized()
    up = (Vector(fist_up) - Vector(fist_up).dot(ahead) * ahead).normalized()
    box(f'fist-{side}', fist, [ahead, up, ahead.cross(up)], (0.058, 0.064, 0.066), M['skin'], 0.85)


def arms():
    left, right = leaned(V(0.3, 0.04, 0.94)), leaned(V(-0.3, 0.04, 0.94))
    # The shield arm hangs from the shoulder, and the forearm reaches forward to the grip behind the
    # middle of the shield, the fist square to the boards and just behind them.
    grip = on_shield(0, 0, -0.072)
    arm('left', left, grip, left + V(0.1, 0.12, -0.35), SHIELD_TURN @ V(0, 0, 1),
        SHIELD_TURN @ V(0, -1, 0))
    # The sword arm is raised, the elbow out to his side, the blade above his shoulder.
    arm('right', right, R_FIST, right + V(-0.4, 0.05, -0.05), BLADE)


# The war-horn of his 2★ model, kept ----------------------------------------------------------------

STRAP = 0.028  # half the baldric's width
# Each run of the baldric, down his chest (side -1) and down his back (side 1), built upright like the
# cuirass it lies on: from under his left pauldron, (x, z), to his right side over the belt.
STRAP_RUN = ((0.2, 0.975), (-0.205, 0.705))
STRAP_OFF = 0.026  # how far it stands off the torso, over the studs on his chest
BELT_RING = (0.25, 0.2, 0.02)  # the belt's half-width, half-depth and centre y, from belt()
BELT_Z = (0.66, 0.76)  # where the baldric rides over the belt
HANG = V(-0.255, 0.025, 0.655)  # where the two runs meet at his right hip, and the horn hangs
# The horn, from its mouthpiece down to its bell: its centre line and radius at each ring. It curves
# out from his thigh and back in, so it hangs clear of his leg and his sword arm.
HORN_LINE = [V(-0.262, 0.025, 0.676), V(-0.274, 0.025, 0.646), V(-0.316, 0.027, 0.572),
             V(-0.345, 0.03, 0.485), V(-0.345, 0.034, 0.4), V(-0.336, 0.036, 0.35)]
HORN_RADII = [0.016, 0.02, 0.031, 0.045, 0.06, 0.072]
HORN_BANDS = [1, 0, 0, 0, 1]  # the mouthpiece and the bell's rim in trim


def octagon_y(x, rx, ry, cy, side):
    """The y of the front (side -1) or back (side 1) of an octagon set like the torso's rings."""
    angles = (math.radians(a) for a in (202.5, 247.5, 292.5, 337.5))
    corners = [(rx * math.cos(a), ry * math.sin(a)) for a in angles]
    x = min(max(x, corners[0][0]), corners[-1][0])
    for (x0, y0), (x1, y1) in pairwise(corners):
        if x0 <= x <= x1:
            depth = y0 + (x - x0) / (x1 - x0) * (y1 - y0)
            return cy + depth if side < 0 else cy - depth
    raise ValueError(x)


def facet(x, z):
    """Which facet of the torso's front or back is under x at height z, and its band of rings."""
    rx = surface_ring(z)[0]
    corner = 0.383 * rx
    band = sum(z > ring[0] for ring in TORSO)
    return (x > -corner) + (x > corner), band


def strap_run(side):
    """Points down one run of the baldric, on the torso and over the belt, with a point wherever it
    crosses a crease of the torso, so it never dips into the cuirass."""
    (x0, z0), (x1, z1) = STRAP_RUN

    def at(t):
        return x0 + t * (x1 - x0), z0 + t * (z1 - z0)

    ts = [0.0, 1.0]
    steps = 64
    for k in range(steps):
        a, b = k / steps, (k + 1) / steps
        if facet(*at(a)) != facet(*at(b)):
            for _ in range(20):  # bisect to the crease
                m = (a + b) / 2
                a, b = (m, b) if facet(*at(a)) == facet(*at(m)) else (a, m)
            ts.append((a + b) / 2)
    points = []
    for t in sorted(ts):
        x, z = at(t)
        y = surface(x, z, side) + side * STRAP_OFF
        if BELT_Z[0] <= z <= BELT_Z[1]:
            belt_y = octagon_y(x, *BELT_RING, side) + side * 0.012
            y = max(y, belt_y) if side > 0 else min(y, belt_y)
        points.append(V(x, y, z))
    return points


def baldric():
    """A strap of dark leather from under his left pauldron, across his chest and his back, to the
    horn at his right hip, built upright to lean with his body."""
    line = strap_run(-1) + [HANG] + strap_run(1)[::-1]
    verts, faces = [], []
    for k, p in enumerate(line):
        ahead = line[min(k + 1, len(line) - 1)] - line[max(k - 1, 0)]
        rx, ry, cy = surface_ring(min(max(p.z, 0.5), 1.1))
        out = V(p.x / (rx * rx), (p.y - cy) / (ry * ry), 0).normalized()
        if p is HANG:
            out = V(-1, 0, 0)
        across = ahead.cross(out).normalized()
        verts += [p - STRAP * across, p + STRAP * across]
        if k:
            faces.append((2 * k - 2, 2 * k - 1, 2 * k + 1, 2 * k))
    part('baldric', verts, wind(verts, faces, inside=lambda c: V(0, 0.02, c.z)), M['leather'])


def horn():
    """The great war-horn, hanging at his right hip: mouthpiece up, curving out and down to its bell,
    whose mouth is dark inside the trim rim. Five-sided where the 2★'s is six, to pay for his mane."""
    bent_tube('horn', HORN_LINE, HORN_RADII, [M['horn'], M['trim']], HORN_BANDS, n=5, start='cap')
    bell = path_rings(HORN_LINE, HORN_RADII, n=5)[-1]
    part('bell', bell, [tuple(range(5))], M['mouth'], outward=HORN_LINE[-1] - HORN_LINE[-2])


def main():
    reset()
    make_materials()
    legs()
    before = set(bpy.context.scene.objects)
    torso()
    tabard()
    belt()
    for s in (-1, 1):
        pauldron(s)
    baldric()
    horn()
    lean(new_objects(before), PIVOT, LEAN)
    before = set(bpy.context.scene.objects)
    head()
    helm()
    lean(new_objects(before), HEAD + V(0, 0.07, 0.04), -ROAR)  # his head thrown back as he roars
    mane()
    shield()
    sword()
    arms()
    finish('ugluk-3', budget=BOOK_BUDGET)


main()
