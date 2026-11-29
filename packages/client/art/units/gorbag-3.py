"""Gorbag, the Orc: an Archer of Minas Morgul, in the Faceted style (docs/viewer-spec.md section 4).

Squat, broad and stooped, as the books have orcs, and pale and scarred, as the films have the orcs of
Minas Morgul: about 1.2 to the top of his head as he stands and 1.35 upright, with long arms, bowed
legs and his head thrust forward on a bull neck. A heavy, jutting jaw with tusks, a wide mouth, a
flat nose, slanted eyes under a shelf of brow, and pointed ears, smaller than a goblin's and swept
back, the left one torn short. His skin is a pale, dead grey, his bald skull misshapen and scarred,
with a few patchy wisps of coarse black hair. He wears scrap armour, blackened and mismatched: plates
lashed on his chest and belly, a crude pauldron of two lames over his bow shoulder, the upper one
rusted, with two spikes, and a plate hanging from his belt over each thigh. He draws a short, sharply
recurved bow of pale horn, a black-feathered arrow on the string, and a quiver of them rides his back.
The team colour is his ragged cowl, which hangs in rags over his hump, long down his back and short in
front over his plates, and his loincloth, whose front flap bears the sign of Minas Morgul: a pale moon
with a death's face.

His 3★ model, the book moment (docs/viewer-spec.md section 4, "Star levels"): Gorbag as captain of
the company from Minas Morgul at the Tower of Cirith Ungol (The Two Towers, IV 10; The Return of the
King, VI 1), the same orc as gorbag.py with the same bow drawn. He wears a captain's black mail over
his chest and arms, under his scrap plates and pauldron, and the orc-helm of his 2★ model
(gorbag-2.py) over his scarred crown, the scar through his right eye and the ends of his wisps
showing below it. The war-standard of his company rides on a pole at his back: a black banner
bearing the sign of Minas Morgul, the Moon disfigured with a ghastly face of death, on both faces.
It flies out to his right from behind his shoulder, so it reads from the front and from behind
without hiding his head or his bow. His bow is a great bow, longer in the limb. The team colour stays
in his cowl and loincloth; fittings, the helm's band and the standard's spear-point use `trim`.

    blender --background --factory-startup --python-exit-code 1 --python gorbag-3.py [-- <out.glb>]

Coordinates are Blender's: z up, the model faces -Y, so his right hand is at -X.
"""

import math
import os
import sys

import bpy
from mathutils import Matrix, Vector, geometry

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from kit import (  # noqa: E402
    BOOK_BUDGET,
    BOOTS,
    CLOTH,
    EYES,
    WOOD,
    V,
    box,
    cone,
    ellipse,
    finish,
    loft,
    material,
    on_surface,
    part,
    reset,
    segment,
    team_material,
    trim_material,
    tube,
    wind,
)

# Gorbag's own colours (sRGB); the rest come from the kit.
SKIN = 0x9A9A8E  # pale, dead grey, as the films' Morgul orcs
HAIR = 0x2A2724  # a few coarse black wisps
IRON = 0x3A3A36  # scrap iron, blackened and mismatched
HORN = 0xC4B48A  # the pale horn of his bow, and its string
LEATHER = 0x5A4630  # grimy straps
SCAR = 0x6B4E48  # raw, puckered scars
RUST = 0x7D5238  # a lame of rusted scrap, mismatched with the rest
BONE = 0xD5CAA8  # his tusks, and the moon on his badge
FEATHERS = 0x2B2623  # black-feathered arrows
MAIL = 0x45484D  # a captain's black mail
BANNER = 0x1F1D1E  # the black banner of Minas Morgul

M = {}  # materials by name, made once the scene is reset


def make_materials():
    M.update(
        team=team_material(),
        skin=material('skin', SKIN, roughness=0.85),
        hair=material('hair', HAIR, roughness=0.95),
        leather=material('leather', LEATHER, roughness=0.85),
        boots=material('boots', BOOTS, roughness=0.9),
        cloth=material('cloth', CLOTH, roughness=0.9),
        iron=material('iron', IRON, roughness=0.6, metallic=0.1),
        horn=material('horn', HORN, roughness=0.6),
        bone=material('bone', BONE, roughness=0.7),
        wood=material('wood', WOOD, roughness=0.85),
        feathers=material('feathers', FEATHERS, roughness=0.95),
        eyes=material('eyes', EYES, roughness=0.6),
        scar=material('scar', SCAR, roughness=0.8),
        rust=material('rust', RUST, roughness=0.8),
        trim=trim_material(),  # fittings, recoloured by star
        mail=material('mail', MAIL, roughness=0.45, metallic=0.15),
        banner=material('banner', BANNER, roughness=0.9),
    )


def new_objects(before):
    return [o for o in bpy.context.scene.objects if o not in before]


# The stoop ---------------------------------------------------------------------------------------
#
# The body above the hips is built upright and then bent by hunched(): it leans forward about the
# hips, and above the small of the back the spine curls further, so the shoulders round into a hump
# and the neck comes out of the front of them.

PIVOT = V(0, 0.03, 0.46)  # the hips
LEAN = 14  # degrees the body above the hips leans forward
MID = V(0, 0.04, 0.6)  # the small of the back
CURL = 24  # further degrees the shoulders curl forward over it
CURL_SPAN = 0.22  # the height over which the curl comes in
TWIST = -25  # degrees his chest turns to his right above square hips, the bow shoulder forward
TWIST_FROM, TWIST_SPAN = 0.5, 0.3  # the height the twist starts at and the height it comes in over


def hunched(p):
    """Where a point of the upright body is once he stoops and turns."""
    p = Vector(p)
    t = min(max((p.z - MID.z) / CURL_SPAN, 0.0), 1.0)
    twist = TWIST * min(max((p.z - TWIST_FROM) / TWIST_SPAN, 0.0), 1.0)
    if t > 0:
        p = MID + Matrix.Rotation(math.radians(CURL * t), 3, 'X') @ (p - MID)
    p = PIVOT + Matrix.Rotation(math.radians(LEAN), 3, 'X') @ (p - PIVOT)
    return PIVOT + Matrix.Rotation(math.radians(twist), 3, 'Z') @ (p - PIVOT)


def hunch(objects):
    for obj in objects:
        for v in obj.data.vertices:
            v.co = hunched(v.co)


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


def nearest_on_path(points):
    """A function giving the point on the polyline through `points` nearest to a point."""
    points = [Vector(p) for p in points]

    def nearest(c):
        best = None
        for a, b in zip(points, points[1:]):
            t = max(0.0, min(1.0, (c - a).dot(b - a) / (b - a).length_squared))
            p = a + t * (b - a)
            if best is None or (c - p).length < (c - best).length:
                best = p
        return best

    return nearest


# Legs: bowed, the knees out and bent, the left foot forward and the right braced behind -----------

R_HIP, R_KNEE, R_ANKLE, R_YAW = V(-0.1, 0.06, 0.47), V(-0.235, 0.0, 0.27), V(-0.2, 0.1, 0.1), -26
L_HIP, L_KNEE, L_ANKLE, L_YAW = V(0.1, 0.0, 0.47), V(0.235, -0.12, 0.28), V(0.19, -0.08, 0.1), 18

# Crude boots from the sole up, in the foot's own frame (toes towards -y): the height of each ring and
# the right half of it, side, heel and toe, mirrored by boot().
BOOT_RINGS = [
    (0.0, [(0.088, -0.02), (0.074, 0.085), (0.058, -0.165)]),  # the sole
    (0.06, [(0.088, -0.01), (0.076, 0.08), (0.05, -0.125)]),  # the toe rises to a blunt point
    (0.15, [(0.074, 0.0), (0.066, 0.07), (0.056, -0.05)]),  # round the ankle
]


def boot(name, ankle, yaw):
    turn = Matrix.Rotation(math.radians(yaw), 3, 'Z')
    at = V(ankle.x, ankle.y, 0)
    outlines = [(z, [side, heel, (-heel[0], heel[1]), (-side[0], side[1]), (-toe[0], toe[1]), toe])
                for z, (side, heel, toe) in BOOT_RINGS]
    rings = [[at + turn @ V(x, y, z) for x, y in ring] for z, ring in outlines]
    verts, faces, _ = loft(rings)
    part(name, verts, faces, M['boots'], inside=at + V(0, 0, 0.07))


def legs():
    for side, hip, knee, ankle, yaw in (('right', R_HIP, R_KNEE, R_ANKLE, R_YAW),
                                        ('left', L_HIP, L_KNEE, L_ANKLE, L_YAW)):
        tube(f'thigh-{side}', hip, knee, [(-0.1, 0.09), (1.1, 0.072)], M['cloth'])
        tube(f'shin-{side}', knee, ankle, [(-0.1, 0.064), (1.3, 0.056)], M['skin'])
        boot(f'boot-{side}', ankle, yaw)
        # A crude iron cop over the knee, which hides the joint: it points out of the bend, and forward.
        forward = knee - (hip + ankle) / 2
        forward = V(forward.x, forward.y - 0.08, 0).normalized()
        base = segment(knee, knee + forward, [(0, 0.062)], 4, 45)[0]
        verts = base + [knee + 0.09 * forward + V(0, 0, 0.01)]
        part(f'knee-{side}', verts, [(i, (i + 1) % 4, 4) for i in range(4)], M['iron'], inside=knee)


# Body --------------------------------------------------------------------------------------------

# A barrel of octagons, built upright and then hunched: z, half-width, half-depth and centre y.
TORSO = [
    (0.36, 0.165, 0.13, 0.03),  # hips
    (0.45, 0.185, 0.145, 0.03),  # belt, lower edge
    (0.53, 0.19, 0.15, 0.03),  # belt, upper edge
    (0.68, 0.25, 0.18, 0.03),  # chest
    (0.84, 0.258, 0.175, 0.05),  # shoulders
    (0.94, 0.14, 0.125, 0.01),  # neck
]
TORSO_BANDS = [0, 1, 2, 2, 2]  # the hauberk's skirt, belt, the hauberk


def torso():
    rings = [ellipse(0, cy, z, rx, ry, 8, 22.5) for z, rx, ry, cy in TORSO]
    verts, faces, bands = loft(rings)
    face_mats = [TORSO_BANDS[b] for b in bands]
    faces.append(tuple(range(len(verts) - 8, len(verts))))  # the top of the neck
    face_mats.append(3)
    mats = [M['mail'], M['boots'], M['mail'], M['skin']]
    part('torso', verts, faces, mats, face_mats, inside=lambda c: V(0, 0.03, min(max(c.z, 0.4), 0.9)))


def cowl():
    # A ragged cowl round his neck and over his shoulders: eight points from his left (+X), the collar
    # rising behind his neck and dipping in front.
    collar_z = [0.95, 0.99, 1.01, 0.99, 0.95, 0.9, 0.88, 0.9]
    collar = ellipse(0, 0.0, 0, 0.16, 0.15, 8, 0, collar_z)
    dome = ellipse(0, 0.02, 0, 0.275, 0.21, 8, 0, [z - 0.06 for z in collar_z])
    shoulder_z = [0.84, 0.82, 0.8, 0.82, 0.84, 0.83, 0.82, 0.83]
    shoulder = ellipse(0, 0.03, 0, 0.31, 0.228, 8, 0, shoulder_z)
    hem_drop = [0.05, 0.1, 0.12, 0.1, 0.05, 0.07, 0.09, 0.07]
    hem = ellipse(0, 0.03, 0, 0.305, 0.232, 8, 0, [z - d for z, d in zip(shoulder_z, hem_drop)])
    verts, faces, _ = loft([hem, shoulder, dome, collar])
    # Rags hang from the hem in points of uneven length, down his back and over his chest.
    drops = [0.1, 0.14, 0.1, 0.15, 0.1, 0.07, 0.08, 0.06]  # short in front, over his scrap plates
    for i in range(8):
        a, b = hem[i], hem[(i + 1) % 8]
        mid = (a + b) / 2
        out = V(mid.x, mid.y - 0.03, 0).normalized()
        verts.append(mid + 0.012 * out - V(0, 0, drops[i]))
        faces.append((i, (i + 1) % 8, len(verts) - 1))
    part('cowl', verts, faces, M['team'], inside=lambda c: V(0, 0.03, min(c.z, 0.82) - 0.1))


def torso_surface(x, z, side=-1):
    """The point of the upright torso's front (side -1) or back (side 1) at x and height z, on its
    octagons: flat across the middle face, sloping back round the faces beside it."""
    for (z0, rx0, ry0, cy0), (z1, rx1, ry1, cy1) in zip(TORSO, TORSO[1:]):
        if z0 <= z <= z1:
            break
    t = (z - z0) / (z1 - z0)
    rx, ry, cy = rx0 + t * (rx1 - rx0), ry0 + t * (ry1 - ry0), cy0 + t * (cy1 - cy0)
    flat = 0.383 * rx  # half the middle face
    y = ry * 0.924 + (-max(abs(x) - flat, 0.0) * ry / rx)
    return V(x, cy + side * y, z)


# Scrap plates lashed over the mail, as at 1★: the corners of each (x, z) on the front of his upright
# body, and how far proud of it.
PLATES = [
    ([(-0.075, 0.545), (0.085, 0.56), (0.095, 0.665), (-0.07, 0.655)], 0.012),
    ([(-0.165, 0.6), (-0.04, 0.585), (-0.03, 0.7), (-0.16, 0.715)], 0.02),
    ([(0.06, 0.62), (0.185, 0.64), (0.175, 0.75), (0.055, 0.735)], 0.018),
]


def scrap():
    """Scrap armour, as at 1★: mismatched plates of blackened iron on his chest and belly, and a crude
    pauldron of two lames over his bow shoulder, on the cowl, with a spike."""
    for k, (corners, proud) in enumerate(PLATES):
        verts = [torso_surface(x, z) - V(0, proud, 0) for x, z in corners]
        part(f'plate-{k}', verts, [(0, 1, 2, 3)], M['iron'], outward=V(0, -1, 0))
    # The pauldron: a shell round the shoulder, rows from the top down its outer side, columns from
    # front to back, the lower lame flaring out from under the upper.
    centre, out, up, fore = V(0.2, 0.03, 0.805), V(1, 0, 0), V(0, 0, 1), V(0, -1, 0)

    def shell(alpha, beta, radius):
        a, b = math.radians(alpha), math.radians(beta)
        d = math.sin(a) * out + math.cos(a) * (math.cos(b) * up + math.sin(b) * fore)
        return centre + radius * d

    columns = (-62, -30, 0, 30, 62)
    for name, rows, mat in (('upper', ((5, 0.17), (48, 0.18)), 'rust'), ('lower', ((44, 0.17), (90, 0.195)), 'iron')):
        rings = [[shell(alpha, beta, r) for beta in columns] for alpha, r in rows]
        verts, faces, _ = loft(rings, closed=False)
        part(f'pauldron-{name}', verts, faces, M[mat], inside=centre)
    for k, (alpha, beta) in enumerate(((28, -25), (28, 25))):
        top = shell(alpha, beta, 0.175)
        out_of = (top - centre).normalized()
        cone(f'pauldron-spike-{k}', top - 0.01 * out_of, top + 0.1 * out_of + V(0.0, 0.03, 0.02), 0.024,
             M['iron'], n=3, back=None)


def tassets():
    """A scrap plate hanging from the belt over the front of each thigh, as at 1★."""
    for s, hip, knee in ((1, L_HIP, L_KNEE), (-1, R_HIP, R_KNEE)):
        down = (knee - hip).normalized()
        top = [V(s * 0.085, hip.y - 0.17, 0.46), V(s * 0.2, hip.y - 0.1, 0.455)]
        bottom = [p + 0.17 * down + V(0, -0.035, 0) for p in top]
        verts = top + [bottom[1], bottom[0]]
        part(f'tasset-{s}', verts, [(0, 1, 2, 3)], M['iron'], outward=V(0, -1, 0.3))


QUIVER_BOTTOM, QUIVER_TOP = V(0.1, 0.29, 0.6), V(-0.1, 0.3, 0.94)
# The ends of the arrows in it, fanned out of its mouth: (across his back, away from it) where each
# leaves the mouth, and how far it stands out.
ARROWS = [(-0.024, -0.008, 0.15), (0.024, -0.004, 0.13), (0.0, 0.018, 0.17), (0.004, -0.024, 0.12)]


def quiver():
    # Slung across his back, its mouth over his right shoulder, so he can draw from it: leather, bound
    # in metal at the mouth and round the foot.
    axis = (QUIVER_TOP - QUIVER_BOTTOM).normalized()
    stations = [(0, 0.04), (0.84, 0.048), (0.87, 0.056), (1, 0.056)]
    tube('quiver', QUIVER_BOTTOM, QUIVER_TOP, stations, [M['leather'], M['trim']], [0, 0, 1], n=6)
    tube('quiver-band', QUIVER_BOTTOM, QUIVER_TOP, [(0.1, 0.048), (0.19, 0.049)], M['trim'], n=6)
    ring = segment(QUIVER_BOTTOM, QUIVER_TOP, [(0, 0.04)], 6)[0]
    verts = ring + [QUIVER_BOTTOM - 0.03 * axis]
    part('quiver-end', verts, [(i, (i + 1) % 6, 6) for i in range(6)], M['leather'], inside=QUIVER_BOTTOM)
    # The fletching of the arrows bunched in the mouth, and a few drawn up out of it.
    ring = segment(QUIVER_BOTTOM, QUIVER_TOP, [(1, 0.056)], 6)[0]
    verts = ring + [QUIVER_TOP + 0.035 * axis]
    part('quiver-mouth', verts, [(i, (i + 1) % 6, 6) for i in range(6)], M['feathers'], inside=QUIVER_TOP)
    across = axis.cross(V(0, 1, 0)).normalized()
    out = across.cross(axis)
    for k, (a, b, length) in enumerate(ARROWS):
        base = QUIVER_TOP + a * across + b * out
        end = base + length * axis + 1.5 * (a * across + b * out)
        tube(f'shaft-{k}', base - 0.02 * axis, end, [(0, 0.008), (1, 0.008)], M['wood'], n=3)
        along = (end - base).normalized()
        flat = (across if k % 2 else out) - 0.3 * (out if k % 2 else across)
        flat = (flat - flat.dot(along) * along).normalized()
        verts = [end + 0.01 * along, end - 0.06 * along + 0.03 * flat, end - 0.1 * along,
                 end - 0.06 * along - 0.03 * flat]
        part(f'vane-{k}', verts, [(0, 1, 2, 3)], M['feathers'])


# Head ----------------------------------------------------------------------------------------------

HEAD = V(0, -0.33, 0.875)  # the middle of the underside of his jaw, placed after the stoop
HEAD_SCALE = 1.12  # the head is drawn big, as Gimli's is, so it reads at game size
HEAD_YAW = 35  # degrees his head turns to his left, along the arrow

# The skull in rings from under the jaw to the temples: the height of each above HEAD, then the left
# half of it from HEAD as (x, y): the side, the back corner, the back, the front corner and the front.
SKULL = [
    (0.0, (0.132, -0.03), (0.08, 0.055), 0.07, (0.116, -0.158), -0.2),  # under the jaw, jutting
    (0.075, (0.15, -0.005), (0.105, 0.09), 0.115, (0.128, -0.15), -0.182),  # the mouth
    (0.165, (0.142, 0.005), (0.11, 0.105), 0.135, (0.118, -0.115), -0.152),  # cheekbones and eyes
    (0.245, (0.118, 0.015), (0.092, 0.105), 0.13, (0.088, -0.08), -0.1),  # brow and temples
]
CROWN = (0.02, 0.05, 0.32)  # the crown pushed up and back to his left: a misshapen skull


def h(x, y, z):
    """A point of the head, from HEAD in the head's own (unscaled) measure."""
    return HEAD + HEAD_SCALE * V(x, y, z)


SKULL_CENTRE = (0, -0.01, 0.15)  # inside the skull, where scars and wisps are found from


def on_skull(tris, direction, lift=0.0):
    """The point of the skull seen from inside it along `direction` (in the head's own frame), and
    the way out there, laid `lift` proud of it."""
    origin = h(*SKULL_CENTRE)
    d = V(*direction).normalized()
    best = None
    for a, b, c in tris:
        hit = geometry.intersect_ray_tri(a, b, c, d, origin, True)
        if hit is not None and (best is None or (hit - origin).length < (best - origin).length):
            best = hit
    if best is None:
        raise ValueError(f'nothing of the skull along {direction}')
    return best + lift * d, d


# The scar of his 1★ model's three that shows below the helm, a strip of raw, puckered skin laid on the
# skull down through his right eye: a line of directions from inside it.
SCAR_LINE = [(-0.55, -1.0, 0.45), (-0.45, -1.0, 0.05), (-0.5, -1.0, -0.35)]
SCAR_WIDTH = 0.012


def scar(tris):
    points = [on_skull(tris, d, 0.005) for d in SCAR_LINE]
    verts = []
    for i, (p, out) in enumerate(points):
        ahead = points[min(i + 1, len(points) - 1)][0] - points[max(i - 1, 0)][0]
        across = ahead.cross(out).normalized()
        w = SCAR_WIDTH * (0.45 if i in (0, len(points) - 1) else 1.0)
        verts += [p + w * across, p - w * across]
    faces = [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(len(points) - 1)]
    part('scar', verts, faces, M['scar'], inside=h(*SKULL_CENTRE))


# His patchy wisps of coarse hair, as at 1★, their ends hanging out below the helm: where each grows
# from (a direction from inside the skull), and how far it reaches out, back and down from there.
WISPS = [
    ((0.8, 0.35, 0.5), 0.05, 0.07, 0.1),
    ((0.6, 0.7, 0.45), 0.04, 0.09, 0.16),
    ((-0.75, 0.5, 0.45), 0.05, 0.08, 0.13),
    ((-0.3, 0.85, 0.55), 0.03, 0.1, 0.2),
    ((0.15, 0.8, 0.7), 0.04, 0.1, 0.12),
]


def wisps(tris):
    verts, faces = [], []
    for direction, out, back, down in WISPS:
        p, d = on_skull(tris, direction, -0.004)
        u = d.cross(V(0, 0, 1)).normalized()
        w = d.cross(u)
        first = len(verts)
        verts += [p + 0.02 * u, p - 0.02 * u + 0.012 * w, p - 0.012 * w,
                  p + out * d + V(0, back, -down)]
        inside = (verts[first] + verts[first + 1] + verts[first + 2]) / 3
        inside = inside.lerp(verts[first + 3], 0.05)
        sides = [(first, first + 1, first + 3), (first + 1, first + 2, first + 3), (first + 2, first, first + 3)]
        faces += wind(verts, sides, inside=inside)
    part('wisps', verts, faces, M['hair'])


def head():
    before = set(bpy.context.scene.objects)
    rings = []
    for z, side, corner, back, front_corner, front in SKULL:
        ring = [side, corner, (0, back), (-corner[0], corner[1]), (-side[0], side[1]),
                (-front_corner[0], front_corner[1]), (0, front), front_corner]
        rings.append([h(x, y, z) for x, y in ring])
    verts, faces, _ = loft(rings)
    # A bald, pale skull, misshapen, its crown pushed up and back to his left (CROWN), under the helm.
    apex = len(verts)
    verts.append(h(*CROWN))
    last = 3 * 8
    faces += [(last + i, last + (i + 1) % 8, apex) for i in range(8)]
    faces.append(tuple(range(8)))  # under the jaw
    part('skull', verts, faces, M['skin'], inside=h(0, -0.03, 0.14))
    skull_tris = [(verts[f[0]], verts[f[k]], verts[f[k + 1]]) for f in faces for k in range(1, len(f) - 1)]
    scar(skull_tris)
    wisps(skull_tris)

    helm()

    def front(band):
        tris = []
        for i in (4, 5, 6, 7):
            a, b = rings[band][i], rings[band][(i + 1) % 8]
            c, d = rings[band + 1][(i + 1) % 8], rings[band + 1][i]
            tris += [(a, b, c), (a, c, d)]
        return tris

    face, jaw = front(1), front(0)

    def on(tris, x, z, lift):
        """A point of the head at (x, z) laid `lift` proud of the surface `tris`."""
        p = h(x, 0, z)
        return V(p.x, on_surface(tris, p.x, p.z) - lift, p.z)

    # Slanted eyes under the brow.
    for s in (-1, 1):
        corners = [on(face, x, z, 0.006) for x, z in ((s * 0.03, 0.127), (s * 0.1, 0.152), (s * 0.07, 0.116))]
        part(f'eye-{s}', corners, [(0, 1, 2)], M['eyes'], outward=V(0, -1, 0))

    # A heavy shelf of brow, dipping in the middle in a scowl.
    sections = [
        [h(-0.118, -0.05, 0.2), h(-0.118, -0.125, 0.183), h(-0.118, -0.07, 0.158)],
        [h(0, -0.13, 0.195), h(0, -0.2, 0.165), h(0, -0.155, 0.14)],
        [h(0.118, -0.05, 0.2), h(0.118, -0.125, 0.183), h(0.118, -0.07, 0.158)],
    ]
    verts, faces, _ = loft(sections)
    faces += [(0, 1, 2), (6, 7, 8)]
    part('brow', verts, faces, M['skin'], inside=h(0, -0.09, 0.17))

    # A flat, broad nose.
    verts = [h(0, -0.156, 0.138), h(0, -0.218, 0.095), h(0.046, -0.165, 0.086), h(-0.046, -0.165, 0.086),
             h(0, -0.178, 0.076)]
    faces = [(0, 2, 1), (0, 1, 3), (2, 4, 1), (4, 3, 1)]
    part('nose', verts, faces, M['skin'], inside=h(0, -0.14, 0.1))

    # A wide mouth, turned down at the corners.
    outline = [(0.096, 0.042), (0.04, 0.066), (-0.04, 0.066), (-0.096, 0.042), (-0.04, 0.05), (0.04, 0.05)]
    verts = [on(jaw, x, z, 0.005) for x, z in outline]
    part('mouth', verts, [(0, 1, 5), (1, 2, 4, 5), (2, 3, 4)], M['eyes'], outward=V(0, -1, 0))

    # Tusks from the lower jaw, up past the lip.
    for s in (-1, 1):
        x = s * 0.085
        base = on(jaw, x, 0.03, 0.0)
        y = (base.y - HEAD.y) / HEAD_SCALE
        verts = [h(x - 0.028, y + 0.008, 0.018), h(x + 0.028, y + 0.008, 0.018), h(x, y + 0.04, 0.014),
                 h(x + s * 0.035, y - 0.05, 0.16)]
        part(f'tusk-{s}', verts, [(0, 1, 3), (1, 2, 3), (2, 0, 3)], M['bone'], inside=h(x, y + 0.01, 0.05))

    # Smaller pointed ears than a goblin's, swept back; the left one torn short.
    for s in (-1, 1):
        tip = (s * 0.215, 0.12, 0.2) if s > 0 else (s * 0.255, 0.1, 0.265)
        verts = [h(s * 0.128, -0.035, 0.11), h(s * 0.122, 0.07, 0.13), h(s * 0.115, 0.02, 0.215), h(*tip)]
        part(f'ear-{s}', verts, [(0, 2, 3), (2, 1, 3), (1, 0, 3)], M['skin'], inside=h(s * 0.1, 0.02, 0.15))

    # Built square to his body, then turned on his neck to look along the arrow.
    turn = Matrix.Rotation(math.radians(HEAD_YAW), 4, 'Z')
    turn = Matrix.Translation(HEAD) @ turn @ Matrix.Translation(-HEAD)
    for obj in new_objects(before):
        obj.data.transform(turn)


# The gear for 2 stars: an orc-helm of Minas Morgul -------------------------------------------------

# The helm in rings from its rim up, each the outline of the skull at the temples (SKULL's last ring)
# grown round its middle by a factor: the factor, then the height of the side, the back corner, the
# back, the front corner and the front. It sits on his brow in front and comes down over the back of
# his skull behind; its lowest band, between the first two rings, is `trim`.
OUTLINE = [(0.118, 0.015), (0.092, 0.105), (0, 0.13), (-0.092, 0.105), (-0.118, 0.015), (-0.088, -0.08),
           (0, -0.1), (0.088, -0.08)]
OUTLINE_MIDDLE = (0, 0.015)
HELM = [
    (1.3, (0.195, 0.165, 0.15, 0.205, 0.205)),  # the rim
    (1.29, (0.24, 0.21, 0.195, 0.25, 0.25)),  # the top of its band
    (1.12, (0.3, 0.285, 0.27, 0.305, 0.305)),  # the cap rounds in
    (0.6, (0.36, 0.35, 0.345, 0.365, 0.365)),
]
HELM_TOP = (0, 0.03, 0.392)
HELM_BANDS = [0, 1, 1]  # trim, iron


def helm_ring(grow, heights):
    side, corner, back, front_corner, front = heights
    zs = [side, corner, back, corner, side, front_corner, front, front_corner]
    mx, my = OUTLINE_MIDDLE
    return [h(mx + grow * (x - mx), my + grow * (y - my), z) for (x, y), z in zip(OUTLINE, zs)]


def helm():
    rings = [helm_ring(grow, heights) for grow, heights in HELM]
    verts, faces, bands = loft(rings)
    face_mats = [HELM_BANDS[b] for b in bands]
    apex, last = len(verts), (len(rings) - 1) * 8
    verts.append(h(*HELM_TOP))
    faces += [(last + i, last + (i + 1) % 8, apex) for i in range(8)]
    face_mats += [1] * 8
    part('helm', verts, faces, [M['trim'], M['iron']], face_mats, inside=h(0, 0.02, 0.22))

    # A beak-like nose-guard from the band down over his brow, in front of his nose.
    verts = [h(-0.026, -0.134, 0.24), h(0, -0.148, 0.245), h(0.026, -0.134, 0.24),
             h(-0.021, -0.19, 0.178), h(0, -0.214, 0.183), h(0.021, -0.19, 0.178), h(0, -0.232, 0.112)]
    faces = [(0, 1, 4, 3), (1, 2, 5, 4), (3, 4, 6), (4, 5, 6)]
    part('nose-guard', verts, faces, M['iron'], outward=V(0, -1, 0.3))

    # The pale moon of Morgul on its brow, above the nose-guard, with a death's face: two dark eyes.
    centre, out = h(0, -0.13, 0.282), V(0, -0.945, 0.326)
    up = V(0, 0.326, 0.945)
    across = V(1, 0, 0)
    r = 0.034 * HEAD_SCALE
    ring = [centre + r * (math.cos(a) * across + math.sin(a) * up)
            for a in (math.radians(30 + 60 * k) for k in range(6))]
    part('helm-moon', ring + [centre + 0.008 * out], [(k, (k + 1) % 6, 6) for k in range(6)], M['bone'],
         outward=out)
    for s in (-1, 1):
        corners = [(s * 0.006, 0.008), (s * 0.024, 0.01), (s * 0.014, -0.006)]
        verts = [centre + 0.009 * out + HEAD_SCALE * (x * across + z * up) for x, z in corners]
        part(f'helm-moon-eye-{s}', verts, [(0, 1, 2)], M['eyes'], outward=out)



# The war-standard of Minas Morgul, on a pole at his back -------------------------------------------

# The pole stands upright behind his right shoulder, its foot in a leather cup, strapped to his back
# over his hump and under it. The banner flies from its top out to his right, behind his ear and no
# higher than it must be: the game's camera looks down at about 45 degrees, and his head is thrust
# forward, so from behind the banner draws beside his head and below its top wherever he stands on
# the board, and from the front above it. Columns out from the pole, each its distance u, its lift
# (towards his back, so it ripples) and the heights of its top, middle and foot; the fly is
# swallow-tailed, and its foot is ragged.
POLE = V(-0.18, 0.195, 0)
POLE_FOOT, POLE_TOP = 0.6, 1.6
STRAPS = [(0.765, 0.06), (0.645, 0.075)]  # the straps tying it to his back: height and reach forward
FLAG = [
    (0.02, 0.0, (1.565, 1.385, 1.205)),
    (0.085, 0.02, (1.565, 1.385, 1.175)),  # the device lies on the flat panel between these two
    (0.295, -0.006, (1.56, 1.385, 1.215)),
    (0.38, 0.016, (1.555, 1.385, 1.19)),
]
FLAG_NOTCH = 0.3  # how far out the swallow-tail's notch reaches
EMBLEM = (0.19, 1.385)  # the middle of the moon on the banner: u and height
EMBLEM_R = 0.095


def flag_y(u):
    """The banner's y at `u` out from the pole, along its ripples."""
    for (u0, y0, _), (u1, y1, _) in zip(FLAG, FLAG[1:]):
        if u <= u1:
            return POLE.y + y0 + (y1 - y0) * (u - u0) / (u1 - u0)
    return POLE.y + FLAG[-1][1]


def device(name, points, faces, lift, normal, mat):
    """A flat device on the banner: (u, z) points, laid on its ripples and lifted off its face."""
    verts = [V(POLE.x - u, flag_y(u) + lift, z) for u, z in points]
    part(name, verts, faces, mat, outward=normal)


# The death's face on the moon, in its own measure (u across, z up, the moon's radius 1): hollow eyes,
# slanting like those on his badge, the hole of a nose and a lipless slot of a mouth.
EYE = [(0.1, 0.3), (0.52, 0.38), (0.54, 0.04), (0.16, -0.02)]
NOSE = [(-0.09, -0.16), (0.09, -0.16), (0.0, 0.04)]
MOUTH = [(-0.44, -0.38), (0.44, -0.38), (0.38, -0.52), (-0.38, -0.52)]


def standard():
    foot, top = V(POLE.x, POLE.y, POLE_FOOT), V(POLE.x, POLE.y, POLE_TOP)
    tube('pole', foot, top, [(0, 0.017), (1, 0.015)], M['wood'], n=4, phase=45)
    # A spear-point on its top, and a leather cup holding its foot.
    cone('pole-point', top - V(0, 0, 0.01), top + V(0, 0, 0.1), 0.026, M['trim'], n=4, phase=45,
         back=top - V(0, 0, 0.04))
    tube('pole-cup', foot - V(0, 0, 0.03), foot + V(0, 0, 0.09), [(0, 0.026), (1, 0.03)], M['leather'], n=4,
         phase=45)
    # Leather straps tying it to his back, over his hump and under it.
    for k, (z, reach) in enumerate(STRAPS):
        box(f'pole-strap-{k}', V(POLE.x + 0.025, POLE.y - reach / 2, z), [V(0, 0, 1), V(1, 0, 0), V(0, 1, 0)],
            (0.018, 0.05, reach / 2 + 0.02), M['leather'])

    # The banner, from the pole out to its swallow-tailed fly.
    columns = []
    for k, (u, lift, zs) in enumerate(FLAG):
        us = [u, FLAG_NOTCH if k == len(FLAG) - 1 else u, u]
        columns.append([V(POLE.x - c, POLE.y + lift, z) for c, z in zip(us, zs)])
    verts, faces, _ = loft(columns, closed=False)
    part('banner', verts, faces, M['banner'], outward=V(0, -1, 0))

    # The Moon disfigured with a ghastly face of death, on both faces.
    cu, cz = EMBLEM

    def face(points):
        return [(cu + EMBLEM_R * u, cz + EMBLEM_R * z) for u, z in points]

    moon = face([(math.cos(a), math.sin(a)) for a in (math.radians(22.5 + 45 * k) for k in range(8))])
    moon_faces = [(0, 1, 2), (0, 2, 3), (0, 3, 4), (0, 4, 5), (0, 5, 6), (0, 6, 7)]
    for side, lift, normal in (('front', -0.005, V(0, -1, 0)), ('back', 0.005, V(0, 1, 0))):
        device(f'moon-{side}', moon, moon_faces, lift, normal, M['bone'])
        for s in (-1, 1):
            eye = face([(s * u, z) for u, z in EYE])
            device(f'moon-eye-{side}-{s}', eye, [(0, 1, 2, 3)], 2 * lift, normal, M['eyes'])
        device(f'moon-nose-{side}', face(NOSE), [(0, 1, 2)], 2 * lift, normal, M['eyes'])
        device(f'moon-mouth-{side}', face(MOUTH), [(0, 1, 2, 3)], 2 * lift, normal, M['eyes'])


# Loincloth, hanging from the belt -------------------------------------------------------------------


FLAP_TOP = V(0, -0.142, 0.47)  # the middle of the top of the front flap, tucked under the belt
FLAP_KNEE, FLAP_OUT = 0.34, 0.03  # the height where the flaps fall straight, and how far out they are there


def loincloth():
    # Front and back flaps, each a sheet of three columns with a ragged hem.
    columns = (-0.125, -0.042, 0.042, 0.125)
    hems = {'front': (0.17, 0.225, 0.16, 0.215), 'back': (0.24, 0.2, 0.25, 0.21)}
    for name, sign, top_y, top_z in (('front', -1, FLAP_TOP.y, FLAP_TOP.z), ('back', 1, 0.19, 0.52)):
        top = [V(x, top_y, top_z) for x in columns]
        mid = [V(0.95 * x, top_y + sign * FLAP_OUT, FLAP_KNEE) for x in columns]
        bottom = [V(0.86 * x, top_y + sign * FLAP_OUT, z) for x, z in zip(columns, hems[name])]
        verts, faces, _ = loft([top, mid, bottom], closed=False)
        part(f'loincloth-{name}', verts, faces, M['team'], outward=V(0, sign, 0))
    # The badge of Minas Morgul on the front flap, laid on its slope: a pale moon with a death's face.
    def on_flap(x, z, lift):
        return V(x, FLAP_TOP.y - FLAP_OUT * (FLAP_TOP.z - z) / (FLAP_TOP.z - FLAP_KNEE) - lift, z)

    # A shallow cone, `radius` across and `rise` proud of the flap at its middle.
    centre, radius, rise = V(0, 0, 0.39), 0.05, 0.01

    def on_badge(x, z, lift):
        return on_flap(x, centre.z + z, 0.003 + rise * (1 - math.hypot(x, z) / radius) + lift)

    ring = ellipse(0, 0, 0, radius, radius, 8, 22.5)
    verts = [on_badge(p.x, p.y, 0) for p in ring] + [on_badge(0, 0, 0)]
    part('badge', verts, [(i, (i + 1) % 8, 8) for i in range(8)], M['bone'], outward=V(0, -1, 0))
    for s in (-1, 1):
        corners = ((s * 0.008, 0.012), (s * 0.032, 0.014), (s * 0.02, -0.006))
        verts = [on_badge(x, z, 0.003) for x, z in corners]
        part(f'badge-eye-{s}', verts, [(0, 1, 2)], M['eyes'], outward=V(0, -1, 0))


def belt_buckle():
    # A crude square buckle on the front of the belt, over the top of the front flap. The belt leans
    # forward with his body, so the buckle faces a little down.
    out = V(0, -1, -0.17).normalized()
    up = V(0, -0.17, 1).normalized()
    box('buckle', BUCKLE, [out, V(1, 0, 0), up], (0.014, 0.034, 0.028), M['trim'], 0.75)


BUCKLE = V(0, -0.15, 0.478)  # the middle of the buckle


# Bow, arrow and arms ---------------------------------------------------------------------------------

# He draws to under his chin in an archer's open stance, his chest turned to his right and the arrow
# aimed well to his left of where his feet point, as Legolas's is. A bow aimed straight ahead shows the
# camera in front or behind only its edge, and from behind it hides behind his head and ears; turned
# like this it stands clear beside his head and shows its curve to both.
NOCK = V(0.07, -0.41, 0.8)  # where the string is drawn to, under his chin
AIM_YAW = 60  # degrees to his left of straight ahead that the arrow points
ELEVATION = 8  # degrees the arrow points up
CANT = 10  # degrees the top of the bow tips to his right from square to the arrow
DRAW = 0.38  # from the nock forward to where the arrow crosses the bow
REST = 0.058  # from the middle of the grip up the bow to where the arrow crosses it
BOW_SCALE = 1.2  # the bow is drawn in the measure of STAVE, then scaled
BOW_LENGTH = 1.45  # and a great bow is longer: the scale up the bow

# The upper limb of the bow from the end of the grip, in the bow's plane: (u, w, t, h), with u up the
# bow, w forward along the arrow, t the half-thickness in the bow's plane and h across it. The lower
# limb mirrors it. TIP is (u, w) of the point of each ear.
STAVE = [
    (0.05, 0.008, 0.033, 0.024),  # the end of the grip
    (0.15, 0.04, 0.03, 0.023),  # the limb swells forward
    (0.24, 0.012, 0.026, 0.02),  # and runs back
    (0.305, -0.04, 0.022, 0.018),  # to where the string leaves it
    (0.33, 0.02, 0.017, 0.014),  # and curls forward in a horn ear
]
TIP = (0.34, 0.085)
FERRULE = (0.05, 0.085)  # where the ferrules start and end, up the limb from the middle of the grip


def bow_axes():
    """The arrow's direction, the way up the bow and the direction across the bow's plane."""
    y, e, c = (math.radians(a) for a in (AIM_YAW, ELEVATION, CANT))
    aim = V(math.sin(y) * math.cos(e), -math.cos(y) * math.cos(e), math.sin(e))
    right = aim.cross(V(0, 0, 1)).normalized()  # to his right of the arrow
    upright = right.cross(aim)  # square to the arrow, in its vertical plane
    up = math.cos(c) * upright + math.sin(c) * right
    return aim, up, aim.cross(up)


def grip():
    aim, up, _ = bow_axes()
    return NOCK + DRAW * aim - REST * up


def bow():
    aim, up, side = bow_axes()
    middle = grip()

    def at(u, w):
        return middle + BOW_LENGTH * u * up + BOW_SCALE * w * aim

    stations = [(-u, w, t, hh) for u, w, t, hh in reversed(STAVE)] + list(STAVE)
    centres = [at(u, w) for u, w, _, _ in stations]
    rings = []
    for k, (u, w, t, hh) in enumerate(stations):
        before, after = centres[max(k - 1, 0)], centres[min(k + 1, len(centres) - 1)]
        along = (after - before).normalized()
        normal = side.cross(along).normalized()  # in the bow's plane, across the stave
        c = centres[k]
        rings.append([c + t * normal, c + hh * side, c - t * normal, c - hh * side])
    verts, faces, bands = loft(rings)
    face_mats = [1 if b == len(STAVE) - 1 else 0 for b in bands]  # leather round the grip
    for end, (u, w) in ((0, (-TIP[0], TIP[1])), (len(rings) - 1, TIP)):
        verts.append(at(u, w))
        faces += [(end * 4 + i, end * 4 + (i + 1) % 4, len(verts) - 1) for i in range(4)]
        face_mats += [0] * 4
    path = [at(-TIP[0], TIP[1])] + centres + [at(*TIP)]
    part('bow', verts, faces, [M['horn'], M['leather']], face_mats, inside=nearest_on_path(path))

    # Metal ferrules either side of the grip, just clear of his fist.
    (u0, w0, t0, h0), (u1, w1, t1, h1) = STAVE[0], STAVE[1]
    for s in (-1, 1):
        along = (at(s * u1, w1) - at(s * u0, w0)).normalized()
        normal = side.cross(along).normalized()
        rings = []
        for u in FERRULE:
            k = (u - u0) / (u1 - u0)
            c = at(s * u, w0 + k * (w1 - w0))
            t, hh = t0 + k * (t1 - t0) + 0.006, h0 + k * (h1 - h0) + 0.006
            rings.append([c + t * normal, c + hh * side, c - t * normal, c - hh * side])
        verts, faces, _ = loft(rings)
        ends = [at(s * u, w0) for u in FERRULE]
        part(f'ferrule-{s}', verts, faces, M['trim'], inside=nearest_on_path(ends))

    # The string, from where it leaves each limb back to the nock.
    u, w, t, _ = STAVE[3]
    for name, end in (('upper', at(u, w - t)), ('lower', at(-u, w - t))):
        tube(f'string-{name}', end, NOCK, [(0, 0.006), (1, 0.006)], M['horn'], n=3)

    # The arrow: a shaft, a black-feathered end and a crude iron head.
    head = NOCK + (DRAW + 0.12) * aim
    tube('arrow', NOCK - 0.01 * aim, head, [(0, 0.009), (1, 0.009)], M['wood'], n=3)
    ring = [head + 0.026 * side, head + 0.012 * up, head - 0.026 * side, head - 0.012 * up]
    verts = ring + [head + 0.075 * aim, head - 0.02 * aim]
    faces = [(i, (i + 1) % 4, 4) for i in range(4)] + [(i, (i + 1) % 4, 5) for i in range(4)]
    part('arrowhead', verts, faces, M['iron'], inside=head + 0.02 * aim)
    for k, across in enumerate((up, side)):
        a, b = NOCK + 0.02 * aim, NOCK + 0.1 * aim
        verts = [a, b, b + 0.03 * across - 0.01 * aim, a + 0.032 * across, b - 0.03 * across - 0.01 * aim,
                 a - 0.032 * across]
        part(f'feather-{k}', verts, [(0, 1, 2, 3), (0, 5, 4, 1)], M['feathers'])


UPPER_ARM, FOREARM = 0.27, 0.28  # long arms, as orcs have


def arm(side, shoulder, fist, pole, fist_up):
    """An arm from the shoulder to a fist at `fist`, its elbow bent towards `pole`."""
    reach = (fist - shoulder).normalized()
    wrist_at = fist - 0.05 * reach
    elbow = bend(shoulder, wrist_at, UPPER_ARM, FOREARM, pole)
    wrist = fist - 0.05 * (fist - elbow).normalized()
    tube(f'upper-arm-{side}', shoulder, elbow, [(-0.1, 0.076), (1.08, 0.066)], M['mail'])
    tube(f'forearm-{side}', elbow, wrist, [(-0.12, 0.058), (0.4, 0.066), (1.0, 0.06)],
         [M['skin'], M['iron']], [0, 1])
    tube(f'vambrace-band-{side}', elbow, wrist, [(0.4, 0.073), (0.52, 0.072)], M['trim'])
    ahead = (fist - elbow).normalized()
    up = (Vector(fist_up) - Vector(fist_up).dot(ahead) * ahead).normalized()
    box(f'fist-{side}', fist, [ahead, up, ahead.cross(up)], (0.046, 0.05, 0.05), M['skin'], 0.85)


def arms():
    aim, up, _ = bow_axes()
    left, right = hunched(V(0.225, 0.04, 0.79)), hunched(V(-0.225, 0.04, 0.79))
    # The bow arm reaches forward and up, the elbow turned down and out.
    arm('left', left, grip(), (left + grip()) / 2 + V(0.25, 0.05, -0.2), up)
    # The drawing hand holds the string at the nock, the elbow out to his right and back.
    arm('right', right, NOCK - 0.02 * aim - 0.03 * up, right + V(-0.3, 0.12, 0.05), up)


def main():
    reset()
    make_materials()
    legs()
    before = set(bpy.context.scene.objects)
    torso()
    cowl()
    scrap()
    quiver()
    hunch(new_objects(before))
    head()
    loincloth()
    tassets()
    belt_buckle()
    bow()
    arms()
    standard()
    finish('gorbag-3', budget=BOOK_BUDGET)


main()
