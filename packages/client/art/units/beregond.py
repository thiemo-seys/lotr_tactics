import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from clips import fit
from kit import (
    BOOTS,
    CLOTH,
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
    flat,
    lean,
    loft,
    material,
    mirror,
    nearest_on_line,
    on_surface,
    part,
    reset,
    strand,
    team_material,
    trim_material,
    tube,
    wind,
)
from rig import Rig, hold, joint

SKIN = 0xC79272
HAIR = 0x2C2521
SABLE = 0x2B2B30
MITHRIL = 0xE3E5E7
FEATHER = 0xF0EEE6
FULLER = 0x7F8A95
GRIP = 0x3B2A1E
STRAP = 0x2C231C

M = {}


def make_materials():
    M.update(
        team=team_material(),
        sable=material('sable', SABLE, roughness=0.9),
        mithril=material('mithril', MITHRIL, roughness=0.45, metallic=0.1),
        feathers=material('feathers', FEATHER, roughness=0.8),
        steel=material('steel', STEEL, roughness=0.5, metallic=0.1),
        fuller=material('fuller', FULLER, roughness=0.45, metallic=0.1),
        mail=material('mail', MAIL, roughness=0.8, metallic=0.05),
        skin=material('skin', SKIN, roughness=0.85),
        hair=material('hair', HAIR, roughness=0.9),
        leather=material('leather', LEATHER, roughness=0.85),
        strap=material('strap', STRAP, roughness=0.85),
        grip=material('grip', GRIP, roughness=0.9),
        boots=material('boots', BOOTS, roughness=0.9),
        cloth=material('cloth', CLOTH, roughness=0.9),
        wood=material('wood', WOOD, roughness=0.85),
        eyes=material('eyes', EYES, roughness=0.6),
        trim=trim_material(),
    )
    M['surcoat'], M['device'] = M['sable'], M['mithril']


def new_objects(before):
    return [o for o in bpy.context.scene.objects if o not in before]


def bend(root, end, upper, lower, pole):
    axis = end - root
    reach = min(max(axis.length, abs(upper - lower) + 1e-4), upper + lower - 1e-4)
    axis.normalize()
    along = (upper * upper - lower * lower + reach * reach) / (2 * reach)
    out = (pole - root) - (pole - root).dot(axis) * axis
    return root + along * axis + math.sqrt(max(upper * upper - along * along, 0.0)) * out.normalized()


TREE_TRUNK = [(-0.2, 0.0), (0.2, 0.0), (0.05, 0.12), (0.045, 0.44), (-0.045, 0.44), (-0.05, 0.12)]
TREE_HUB = (0.0, 0.66)


def _boughs(centres=(-4, 45, 90, 135, 184), half=10, notch=0.78):
    points = []
    for k, c in enumerate(centres):
        points += [(c - half, 1.0), (c + half, 1.0)]
        if k < len(centres) - 1:
            points.append(((c + centres[k + 1]) / 2, notch))
    return [(0.5 * r * math.cos(math.radians(a)), 0.66 + 0.34 * r * math.sin(math.radians(a))) for a, r in points]


TREE_CROWN = _boughs()
TREE_MIDDLE = [(0.0, 0.0), (0.0, 0.12), (0.0, 1.0)]
TREE_POINTS = TREE_TRUNK + [TREE_HUB] + TREE_CROWN + TREE_MIDDLE
_OUTLINE = list(range(7, 7 + len(TREE_CROWN))) + [4, 3]
_TOP = 7 + len(TREE_CROWN) // 2
_ROOT, _NECK, _CREST = 7 + len(TREE_CROWN), 8 + len(TREE_CROWN), 9 + len(TREE_CROWN)
TREE_FACES = [(0, _ROOT, _NECK, 5), (_ROOT, 1, 2, _NECK), (5, 2, 3, 4)]
TREE_FACES += [(6, a, b) for a, b in zip(_OUTLINE, _OUTLINE[1:] + _OUTLINE[:1]) if (a, b) != (_TOP - 1, _TOP)]
TREE_FACES += [(6, _TOP - 1, _CREST), (6, _CREST, _TOP)]

STAR = [(0.0, 1.0), (0.28, 0.0), (0.0, -1.0), (-0.28, 0.0), (1.0, 0.0), (0.0, 0.28), (-1.0, 0.0), (0.0, -0.28)]
STAR_FACES = [(0, 1, 2), (0, 2, 3), (4, 5, 6), (4, 6, 7)]
CROWN_OUTLINE = [(-0.5, 0.0), (0.5, 0.0), (0.56, 0.62), (0.36, 0.38), (0.24, 0.82), (0.11, 0.42), (0.0, 1.0),
                 (-0.11, 0.42), (-0.24, 0.82), (-0.36, 0.38), (-0.56, 0.62)]
CROWN_HUB = (0.0, 0.2)

BREAST_TREE = (0.0, 0.746, 0.098, 0.084)
BREAST_STARS = (0.0, 0.788, 0.068, 0.0082)
BREAST_CROWN = (0.0, 0.869, 0.038, 0.024)


def device(tree, stars=None, crown=None):
    tx, tz, tw, th = tree
    shapes = [('tree', [(tx + tw * u, tz + th * v) for u, v in TREE_POINTS], TREE_FACES)]
    if stars is not None:
        sx, sz, radius, size = stars
        for k in range(7):
            a = math.radians(18 + 144 * k / 6)
            cx, cz = sx + radius * math.cos(a), sz + radius * math.sin(a)
            s = size * (1.25 if k == 3 else 1.0)
            shapes.append((f'star-{k}', [(cx + s * u, cz + s * v) for u, v in STAR], STAR_FACES))
    if crown is not None:
        cx, cz, cw, ch = crown
        outline = [CROWN_HUB] + CROWN_OUTLINE
        n = len(CROWN_OUTLINE)
        points = [(cx + cw * u, cz + ch * v) for u, v in outline]
        shapes.append(('crown', points, [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)]))
    return shapes


R_HIP, R_ANKLE, R_YAW = V(-0.094, 0.025, 0.66), V(-0.165, 0.1, 0.11), -14
L_HIP, L_ANKLE, L_YAW = V(0.094, -0.01, 0.66), V(0.155, -0.11, 0.11), 10

FOOT = [
    (0.0, [(0.074, -0.016), (0.062, 0.082), (0.056, -0.172)]),
    (0.07, [(0.074, -0.008), (0.064, 0.084), (0.056, -0.132)]),
    (0.17, [(0.068, 0.004), (0.06, 0.068), (0.054, -0.054)]),
]
SHAFT = [(0.27, 0.071), (0.4, 0.079)]
STRAP_BAND = [(0.296, 0.075), (0.322, 0.077)]
GREAVE = [(0.185, 0.0), (0.27, 0.0), (0.36, 0.0), (0.425, 0.008)]
GREAVE_LIFT = [0.003, 0.009, 0.015, 0.009, 0.003]
KNEE_Z, KNEE_AHEAD = 0.4, 0.012


def leg(side, hip, ankle, yaw):
    s = side[0]
    turn = Matrix.Rotation(math.radians(yaw), 3, 'Z')
    at = V(ankle.x, ankle.y, 0)
    up = hip - ankle

    def axis(z):
        return ankle + up * ((z - ankle.z) / up.z) if z > ankle.z else V(at.x, at.y, z)

    def around(z, r, n=6, phase=0.0):
        c = axis(z)
        return [c + turn @ V(r * math.cos(a), r * math.sin(a), 0)
                for a in (math.radians(phase + 360 * i / n) for i in range(n))]

    rings = []
    for z, (side_, heel, toe) in FOOT:
        outline = [side_, heel, (-heel[0], heel[1]), (-side_[0], side_[1]), (-toe[0], toe[1]), toe]
        rings.append([at + turn @ V(x, y, z) for x, y in outline])
    shaft = [rings[2]] + [around(z, r) for z, r in SHAFT]

    def shaft_at(z):
        heights = [FOOT[2][0]] + [h for h, _ in SHAFT]
        k = max(i for i in range(len(heights) - 1) if heights[i] <= z or i == 0)
        k = min(k, len(heights) - 2)
        t = (z - heights[k]) / (heights[k + 1] - heights[k])
        return [a.lerp(b, t) for a, b in zip(shaft[k], shaft[k + 1])]

    with bone(f'foot_{s}'):
        verts, faces, _ = loft(rings[:3])
        part(f'boot-{side}', verts, faces, M['boots'], inside=lambda c: axis(c.z))
    with bone(f'shin_{s}'):
        verts, faces, _ = loft(shaft)
        part(f'shaft-{side}', verts, faces, M['boots'], inside=lambda c: axis(c.z))
        verts, faces, _ = loft([around(z, r) for z, r in STRAP_BAND])
        part(f'strap-{side}', verts, faces, M['strap'], inside=lambda c: axis(c.z))
        rows = []
        for z, flare in GREAVE:
            ring = shaft_at(z)
            front = (ring[4] + ring[5]) / 2
            row = [ring[3], ring[4], front, ring[5], ring[0]]
            centre = axis(z)
            rows.append([p + (lift + flare) * (p - centre - (p - centre).dot(up.normalized()) * up.normalized())
                         .normalized() for p, lift in zip(row, GREAVE_LIFT)])
        verts, faces, _ = loft(rows, closed=False)
        part(f'greave-{side}', verts, faces, M['steel'], inside=lambda c: axis(c.z))
        outward = turn @ V(1 if hip.x > 0 else -1, 0, 0)
        middle = axis(sum(z for z, _ in STRAP_BAND) / 2) + 0.079 * outward
        box(f'greave-buckle-{side}', middle, [outward, V(0, 0, 1), outward.cross(V(0, 0, 1))], (0.006, 0.017, 0.014),
            M['trim'])
    with bone(f'thigh_{s}'):
        tube(f'thigh-{side}', hip, axis(0.39), [(0, 0.094), (1, 0.075)], M['cloth'])
    joint(f'hip_{s}', hip)
    joint(f'knee_{s}', axis(KNEE_Z) + KNEE_AHEAD * (turn @ V(0, -1, 0)))
    joint(f'ankle_{s}', ankle)
    joint(f'toe_{s}', at + turn @ V(0, -0.15, 0.03))


def legs():
    leg('right', R_HIP, R_ANKLE, R_YAW)
    leg('left', L_HIP, L_ANKLE, L_YAW)


LEAN = 4
PIVOT = V(0, 0, 0.62)

MAIL_SKIRT = [(0.69, 0.178, 0.134, -0.004), (0.44, 0.228, 0.194, 0.0)]
N_MAIL = 16
SKIRT = [
    (0.725, 0.174, 0.13, -0.004, 5, 0.0),
    (0.64, 0.198, 0.153, 0.0, 6, 0.006),
    (0.565, 0.222, 0.18, 0.0, 8, 0.012),
    (0.49, 0.242, 0.207, 0.0, 10, 0.02),
]
N_SKIRT = 13
BELT = [(0.685, 0.184, 0.139, -0.004), (0.742, 0.188, 0.141, -0.004)]
CHEST = [
    (0.715, 0.176, 0.13, -0.004),
    (0.905, 0.236, 0.162, -0.01),
    (0.985, 0.226, 0.14, 0.0),
    (1.0, 0.07, 0.066, 0.01),
]
CHEST_ANGLES = [-60, -30, 0, 30, 60, 90, 120, 150, 180, 210, 240]
PELVIS, WAIST = V(0, 0.0, 0.64), V(0, -0.004, 0.715)


def skirt_ring(z, rx, ry, cy, gap, fold, hem=False):
    ring = []
    for i in range(N_SKIRT):
        a = math.radians(-90 + gap + (360 - 2 * gap) * i / (N_SKIRT - 1))
        k = 1 + (fold / ry if i % 2 else 0)
        drop = (0.012 if i % 2 else 0.0) if hem else 0.0
        ring.append(V(k * rx * math.cos(a), cy + k * ry * math.sin(a), z - drop))
    return ring


def chest_ring(z, rx, ry, cy):
    return [V(rx * math.cos(math.radians(a)), cy + ry * math.sin(math.radians(a)), z) for a in CHEST_ANGLES]


def torso():
    with bone('hips'):
        mail_skirt()
        rings = [skirt_ring(*level, hem=k == len(SKIRT) - 1) for k, level in enumerate(SKIRT)]
        verts, faces, _ = loft(rings, closed=False)
        part('skirt', verts, faces, M['surcoat'], inside=lambda c: V(0, 0.01, c.z))
        rings = [ellipse(0, cy, z, rx, ry, 12, 15) for z, rx, ry, cy in BELT]
        verts, faces, _ = loft(rings)
        part('belt', verts, faces, M['leather'], inside=lambda c: V(0, 0, c.z))
        axes = [V(0, -1, 0), V(1, 0, 0), V(0, 0, 1)]
        box('buckle', V(0, -0.148, 0.713), axes, (0.012, 0.032, 0.032), M['trim'], 0.75)
        scabbard()
    joint('pelvis', PELVIS)
    joint('waist', WAIST)
    rings = [chest_ring(*level) for level in CHEST]
    verts, faces, _ = loft(rings)
    with bone('spine'):
        part('chest', verts, faces, M['surcoat'], inside=lambda c: V(0, 0, c.z))
        breast(rings)


SCABBARD_MOUTH, SCABBARD_CHAPE = V(0.2, 0.012, 0.69), V(0.288, 0.165, 0.375)


def scabbard():
    along = (SCABBARD_CHAPE - SCABBARD_MOUTH).normalized()
    flat_way = V(0, 0, 1).cross(along).normalized()
    sheath = [(0.0, (0.034, 0.016)), (0.86, (0.028, 0.014)), (1.0, (0.012, 0.01))]
    points = [SCABBARD_MOUTH.lerp(SCABBARD_CHAPE, t) for t, _ in sheath]
    bent_tube('scabbard', points, [r for _, r in sheath], M['leather'], n=4, phase=0, side=flat_way, start='cap')
    for name, t, length in (('locket', 0.0, 0.045), ('chape', 0.86, 0.13)):
        start = SCABBARD_MOUTH.lerp(SCABBARD_CHAPE, t) - 0.006 * along
        end = start + length * along
        w = 0.039 if t == 0 else 0.032
        tube(name, start, end, [(0, w), (1, w * 0.82)], M['trim'], n=4, phase=45, squash=0.5)


def mail_skirt():
    top, hem = MAIL_SKIRT
    rings = [ellipse(0, top[3], top[0], top[1], top[2], N_MAIL, 0)]
    rings.append([p - V(0, 0, 0.012 if i % 2 else 0.0)
                  for i, p in enumerate(ellipse(0, hem[3], hem[0], hem[1], hem[2], N_MAIL, 0))])
    verts, faces, _ = loft(rings)
    part('mail-skirt', verts, faces, M['mail'], inside=lambda c: V(0, 0, c.z))


def breast(rings):
    k = CHEST_ANGLES.index(-60)
    left, right = rings[0][k], rings[0][-1]
    top_left, top_right = rings[1][k], rings[1][-1]
    plate = [(left, right, top_right), (left, top_right, top_left)]
    normal = (right - left).cross(top_left - left)
    if normal.y > 0:
        normal = -normal
    for name, points, faces in device(BREAST_TREE, BREAST_STARS, BREAST_CROWN):
        placed = [V(x, on_surface(plate, x, z), z) for x, z in points]
        flat(f'{name}-breast', placed, faces, M['device'], normal, 0.003)


HEAD = [
    (1.01, [(0, -0.066), (0.035, -0.062), (0.06, -0.044), (0.077, -0.01), (0.077, 0.03), (0.056, 0.064),
            (0, 0.078)]),
    (1.064, [(0, -0.116), (0.036, -0.114), (0.079, -0.09), (0.104, -0.036), (0.104, 0.04), (0.075, 0.082),
             (0, 0.095)]),
    (1.098, [(0, -0.133), (0.034, -0.129), (0.086, -0.099), (0.111, -0.032), (0.112, 0.045), (0.082, 0.088),
             (0, 0.102)]),
    (1.135, [(0, -0.136), (0.042, -0.127), (0.09, -0.1), (0.118, -0.03), (0.12, 0.05), (0.09, 0.094),
             (0, 0.108)]),
    (1.19, [(0, -0.131), (0.042, -0.129), (0.096, -0.103), (0.126, -0.034), (0.127, 0.052), (0.099, 0.099),
            (0, 0.116)]),
    (1.238, [(0, -0.128), (0.042, -0.109), (0.094, -0.111), (0.13, -0.03), (0.13, 0.056), (0.102, 0.102),
             (0, 0.12)]),
    (1.282, [(0, -0.137), (0.046, -0.134), (0.094, -0.112), (0.13, -0.026), (0.13, 0.058), (0.104, 0.104),
             (0, 0.124)]),
    (1.34, [(0, -0.122), (0.046, -0.117), (0.088, -0.098), (0.125, -0.02), (0.125, 0.06), (0.1, 0.1),
            (0, 0.12)]),
]
SKIN_COLUMNS = [
    set(range(12)),
    {0, 1, 2, 3, 8, 9, 10, 11},
    {0, 1, 2, 3, 8, 9, 10, 11},
    {0, 1, 2, 9, 10, 11},
    {0, 1, 2, 9, 10, 11},
    {0, 1, 2, 9, 10, 11},
    {0, 1, 10, 11},
]
NECK = V(0, 0.01, 1.03)


def head_ring(z, half):
    left = [V(x, y, z) for x, y in half]
    right = [mirror(p) for p in reversed(left[1:-1])]
    return left + right


def head(helm=None):
    with bone('head'):
        skull()
        face()
        hair()
        cheek_guards()
        (helm or guard_helm)()
    joint('neck', NECK)
    joint('crown', HELM_TOP)


def skull():
    rings = [head_ring(z, half) for z, half in HEAD]
    n = len(rings[0])
    verts, faces, bands = loft(rings)
    face_mats = [0 if k % n in SKIN_COLUMNS[b] else 1 for k, b in enumerate(bands)]
    part('head', verts, faces, [M['skin'], M['hair']], face_mats, inside=V(0, 0.0, 1.2))
    return rings


def face_surface():
    rings = [head_ring(z, half) for z, half in HEAD]
    triangles = []
    for lo, hi in zip(rings, rings[1:]):
        for a, b in ((11, 0), (0, 1), (10, 11), (1, 2)):
            triangles += [(lo[a], lo[b], hi[b]), (lo[a], hi[b], hi[a])]
    return triangles


def face():
    top, bridge, tip = V(0, -0.136, 1.262), V(0, -0.15, 1.222), V(0, -0.168, 1.184)
    under = V(0, -0.142, 1.17)
    wing, cheek = V(0.026, -0.13, 1.176), V(0.016, -0.128, 1.238)
    verts = [top, bridge, tip, under, wing, cheek, mirror(wing), mirror(cheek)]
    faces = [(0, 5, 1), (5, 4, 1), (1, 4, 2), (4, 3, 2), (0, 1, 7), (7, 1, 6), (1, 2, 6), (6, 2, 3)]
    part('nose', verts, faces, M['skin'], inside=V(0, -0.1, 1.22))

    for s in (-1, 1):
        corners = [V(s * 0.028, -0.123, 1.24), V(s * 0.055, -0.119, 1.25), V(s * 0.08, -0.11, 1.242),
                   V(s * 0.055, -0.121, 1.233)]
        part(f'eye-{s}', corners, [(0, 1, 2, 3)], M['eyes'], outward=V(0, -1, 0))
        brow = [V(s * 0.014, -0.143, 1.262), V(s * 0.056, -0.142, 1.276), V(s * 0.1, -0.118, 1.279),
                V(s * 0.097, -0.124, 1.266), V(s * 0.056, -0.146, 1.262), V(s * 0.018, -0.146, 1.252)]
        part(f'brow-{s}', brow, [(0, 1, 4, 5), (1, 2, 3, 4)], M['hair'], outward=V(0, -1, 0.3))

    surface = face_surface()
    corners = [(-0.038, 1.139), (0.0, 1.145), (0.038, 1.139), (0.03, 1.131), (0.0, 1.136), (-0.03, 1.131)]
    verts = [V(x, on_surface(surface, x, z) - 0.003, z) for x, z in corners]
    part('mouth', verts, [(0, 1, 4, 5), (1, 2, 3, 4)], M['eyes'], outward=V(0, -1, 0))


HAIR_FALL = (98, 11, [
    (1.215, 0.136, 0.126, 0.012, 0.0, 0.0),
    (1.1, 0.12, 0.122, 0.016, 0.012, 0.03),
])


def hair_ring(z, rx, ry, cy, ridge, ragged, start, n, last):
    ring = []
    for i in range(n):
        phi = math.radians(start + (360 - 2 * start) * i / (n - 1))
        out = 1 + (ridge / rx if i % 2 else -0.3 * ridge / rx)
        tip = (ragged * (0.6 + 0.4 * ((i * 7) % 5) / 4) if i % 2 else -0.25 * ragged) if last else 0.0
        ring.append(V(out * rx * math.sin(phi), cy - out * ry * math.cos(phi), z - tip))
    return ring


def hair():
    start, n, levels = HAIR_FALL
    rings = [hair_ring(*level, start, n, k == len(levels) - 1) for k, level in enumerate(levels)]
    verts, faces, _ = loft(rings, closed=False)
    part('hair-fall', verts, faces, M['hair'], inside=lambda c: V(0, 0.01, min(c.z, 1.2)))
    for s in (-1, 1):
        strand(f'lock-{s}', V(s * 0.118, 0.072, 1.2), V(s * 0.11, 0.07, 1.075), 0.022, V(s, 0.4, 0), M['hair'],
               bulge=0.008)


N_HELM = 12
HELM = [
    (1.272, 1.19, 1.292, 0.16, 0.012),
    (1.305, 1.245, 1.325, 0.161, 0.004),
    (1.318, 1.266, 1.336, 0.153, 0.0),
    (1.415, 1.4, 1.42, 0.136, 0.0),
    (1.478, 1.47, 1.478, 0.098, 0.0),
    (1.52, 1.517, 1.52, 0.05, 0.0),
]
HELM_CENTRE = 0.008
HELM_RIDGE = [0.0, 0.0, 0.0, 0.01, 0.009, 0.006]
HELM_TOP = V(0, 0.008, 1.55)


def helm_ring(z_side, z_back, z_front, r, flare, ridge):
    ring = []
    for i in range(N_HELM):
        a = math.tau * i / N_HELM
        back, front = max(0.0, math.sin(a)) ** 2, max(0.0, -math.sin(a)) ** 2
        z = z_side + (z_back - z_side) * back + (z_front - z_side) * front
        k = r + flare * back + (ridge if i in (3, 9) else 0.0)
        ring.append(V(k * math.cos(a), HELM_CENTRE + 0.98 * k * math.sin(a), z))
    return ring


def guard_helm():
    helmet(HELM, HELM_RIDGE, HELM_TOP)
    wings(WING_ROOT)


def helmet(levels, ridge, top, band=()):
    rings = [helm_ring(*level, r) for level, r in zip(levels, ridge)]
    verts, faces, bands = loft(rings)
    face_mats = [1 if b in band else 0 for b in bands]
    apex, last = len(verts), (len(rings) - 1) * N_HELM
    verts.append(top)
    faces += [(last + i, last + (i + 1) % N_HELM, apex) for i in range(N_HELM)]
    face_mats += [0] * N_HELM
    part('helm', verts, faces, [M['steel'], M['trim']], face_mats, inside=V(0, HELM_CENTRE, 1.32))


CHEEK_GUARD = [
    (V(0.156, 0.048, 1.262), V(0.133, -0.104, 1.284)),
    (V(0.149, 0.04, 1.18), V(0.127, -0.114, 1.188)),
    (V(0.128, 0.026, 1.098), V(0.104, -0.1, 1.085)),
]
CHEEK_THICK = 0.012


def cheek_guards():
    for s in (-1, 1):
        outer = [V(s * p.x, p.y, p.z) for row in CHEEK_GUARD for p in row]
        inner = [p - V(s * CHEEK_THICK, 0, 0) for p in outer]
        verts = outer + inner
        faces = wind(verts, [(0, 1, 3, 2), (2, 3, 5, 4)], outward=V(s, 0, 0))
        faces += wind(verts, [(6, 7, 9, 8), (8, 9, 11, 10)], outward=V(-s, 0, 0))
        faces += wind(verts, [(1, 7, 9, 3), (3, 9, 11, 5)], outward=V(0, -1, 0))
        faces += wind(verts, [(0, 2, 8, 6), (2, 4, 10, 8)], outward=V(0, 1, 0))
        faces += wind(verts, [(0, 6, 7, 1)], outward=V(0, 0, 1)) + wind(verts, [(4, 5, 11, 10)], outward=V(0, 0, -1))
        part(f'cheek-guard-{s}', verts, faces, M['steel'])


WING_ROOT = V(0.12, 0.03, 1.33)
WING_ALONG = V(0.62, 0.14, 0.78).normalized()
WING_SCALE = 1.22
WING_OUTLINE = [
    (0.0, 0.026), (0.12, 0.062), (0.25, 0.046), (0.365, -0.008), (0.29, -0.032), (0.318, -0.068),
    (0.238, -0.068), (0.255, -0.106), (0.18, -0.09), (0.178, -0.13), (0.11, -0.094), (0.09, -0.122),
    (0.036, -0.07), (0.0, -0.036),
]
WING_SPINE = [(0.02, -0.004, 0.014), (0.13, 0.016, 0.016), (0.255, -0.008, 0.01), (0.15, -0.05, 0.012)]
WING_FACES = [
    (0, 1, 14), (1, 15, 14), (1, 2, 15), (2, 16, 15), (2, 3, 16), (3, 4, 16), (4, 5, 16), (5, 6, 16),
    (16, 6, 17), (15, 16, 17), (14, 15, 17), (6, 7, 17), (7, 8, 17), (8, 9, 17), (9, 10, 17), (10, 11, 17),
    (11, 12, 17), (12, 14, 17), (12, 13, 14), (13, 0, 14),
]


WING_SOCKET = (0.036, 0.072, 0.024)


def socket(s, root, along):
    start, end, radius = WING_SOCKET
    base, tip, back = (root + t * along for t in (start, end, 0.0))
    if s < 0:
        base, tip, back = mirror(base), mirror(tip), mirror(back)
    cone(f'wing-socket-{s}', base, tip, radius, M['steel'], n=6, phase=30, back=back)


def wings(root):
    along = WING_ALONG
    normal = along.cross(V(0, 0, 1)).normalized()
    across = normal.cross(along).normalized()
    n = len(WING_OUTLINE)
    for s in (1, -1):
        socket(s, root, along)

        def at(u, v, w=0.0, s=s):
            p = root + WING_SCALE * (u * along + v * across) + w * normal
            return V(s * p.x, p.y, p.z)

        verts = [at(u, v) for u, v in WING_OUTLINE]
        verts += [at(u, v, t) for u, v, t in WING_SPINE] + [at(u, v, -t) for u, v, t in WING_SPINE]
        out = V(s * normal.x, normal.y, normal.z)
        back = [tuple(i + len(WING_SPINE) if i >= n else i for i in f) for f in WING_FACES]
        faces = wind(verts, WING_FACES, outward=out) + wind(verts, back, outward=-out)
        part(f'wing-{s}', verts, faces, M['feathers'])


def mantle():
    with bone('spine'):
        shoulders()


N_MANTLE = 12
MANTLE = [
    (0.1, 0.094, 0.012, (1.03, 1.064, 1.09), 0.0, 0.0),
    (0.238, 0.174, 0.01, (0.985, 1.019, 1.045), 0.0, 0.0),
    (0.312, 0.212, 0.008, (0.948, 0.958, 0.975), 0.006, 0.0),
    (0.304, 0.19, 0.012, (0.93, 0.893, 0.908), 0.016, 0.012),
]


def mantle_ring(rx, ry, cy, heights, fold, drop):
    front, side, back = heights
    ring = []
    for i in range(N_MANTLE):
        a = math.tau * i / N_MANTLE
        b, f = max(0.0, math.sin(a)), max(0.0, -math.sin(a))
        z = side + (back - side) * b * b + (front - side) * f * f
        folded = i % 2 == 0
        k = 1 + (fold / ry if folded else 0.0)
        ring.append(V(k * rx * math.cos(a), cy + k * ry * math.sin(a), z - (drop if folded else 0.0)))
    return ring


def shoulders():
    rings = [mantle_ring(*level) for level in reversed(MANTLE)]
    verts, faces, _ = loft(rings)
    part('mantle', verts, faces, M['team'], inside=V(0, 0.01, 0.9))
    at = V(0, -0.088, 1.032)
    cone('clasp', at, at + V(0, -0.02, 0.006), 0.022, M['trim'], n=6, phase=90, back=at + V(0, 0.012, 0))


def cape(levels=None):
    with bone('cape'):
        folds(levels or CAPE)
    joint('cape_top', V(0, 0.19, 0.94))
    joint('cape_hem', V(0, 0.27, 0.6))


CAPE = [
    (0.94, 0.94, 0.27, 0.18, 0.02, 24, 0.0),
    (0.78, 0.8, 0.286, 0.212, 0.025, 21, 0.026),
    (0.6, 0.655, 0.302, 0.242, 0.03, 17, 0.046),
]
N_CAPE = 13


def folds(levels):
    rings = []
    for k, (middle, edge, rx, ry, cy, spread, fold) in enumerate(levels):
        ring = []
        for i in range(N_CAPE):
            a = math.radians(spread + (180 - 2 * spread) * i / (N_CAPE - 1))
            ridge = i % 2
            r = 1 + (fold / ry if ridge else -0.35 * fold / ry)
            z = edge + (middle - edge) * math.sin(a) ** 2
            if k == len(levels) - 1:
                z -= 0.01 if ridge else -0.004
            ring.append(V(r * rx * math.cos(a), cy + r * ry * math.sin(a), z))
        rings.append(ring)
    verts, faces, _ = loft(rings, closed=False)
    part('cape', verts, faces, M['team'], inside=lambda c: V(0, 0, c.z))


R_SHOULDER, L_SHOULDER = V(-0.205, 0.015, 0.935), V(0.205, 0.015, 0.935)
UPPER_ARM, FOREARM = 0.23, 0.235
FIST = [(-0.05, -0.05), (0.028, -0.056), (0.054, -0.024), (0.05, 0.042), (0.018, 0.056), (-0.05, 0.05)]


def arm(side, shoulder, fist, pole, grip, ahead=None):
    s = side[0]
    reach = (fist - shoulder).normalized()
    elbow = bend(shoulder, fist - 0.05 * reach, UPPER_ARM, FOREARM, pole)
    wrist = fist - 0.035 * (fist - elbow).normalized()
    with bone(f'upper_arm_{s}'):
        tube(f'sleeve-{side}', shoulder, elbow, [(0, 0.08), (0.55, 0.075), (1.1, 0.067)], M['mail'])
    with bone(f'forearm_{s}'):
        tube(f'forearm-{side}', elbow, wrist, [(-0.15, 0.062), (0.42, 0.064)], M['mail'])
        tube(f'bracer-{side}', elbow, wrist, [(0.36, 0.071), (0.7, 0.073), (1.02, 0.066)], M['leather'], phase=30)
    with bone(f'hand_{s}'):
        hand(side, fist, grip, (fist - elbow) if ahead is None else Vector(ahead))
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', elbow)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', fist)


def hand(side, fist, grip, forearm):
    along = Vector(grip).normalized()
    ahead = (forearm - forearm.dot(along) * along).normalized()
    palm = ahead.cross(along)
    if palm.x * fist.x > 0:
        palm = -palm
    rings = [[fist + h * along + a * ahead + p * palm for a, p in FIST] for h in (-0.057, 0.057)]
    verts, faces, _ = loft(rings)
    faces += [(0, 1, 2, 3, 4, 5), (6, 7, 8, 9, 10, 11)]
    part(f'fist-{side}', verts, faces, M['skin'], inside=fist)
    base = fist - 0.032 * ahead + 0.048 * palm + 0.03 * along
    end = fist + 0.036 * ahead + 0.058 * palm + 0.044 * along
    way = (end - base).normalized()
    box(f'thumb-{side}', base.lerp(end, 0.5), [way, along, palm], ((end - base).length / 2, 0.015, 0.014), M['skin'],
        0.75)


SHIELD_CENTRE = V(0.33, -0.31, 0.68)
SHIELD_TURN = Matrix.Rotation(math.radians(28), 3, 'Z') @ Matrix.Rotation(math.radians(-6), 3, 'X')
SHIELD_W = 0.205
BULGE = 0.045
SHIELD = [
    (0.0, -0.4), (0.075, -0.31), (0.145, -0.19), (0.192, -0.04), (0.205, 0.1), (0.19, 0.22), (0.13, 0.295),
    (0.0, 0.325), (-0.13, 0.295), (-0.19, 0.22), (-0.205, 0.1), (-0.192, -0.04), (-0.145, -0.19), (-0.075, -0.31),
]
RIM = 0.024
FACE_LIFT, BACK_LIFT = 0.006, -0.004
SHIELD_TREE = (0.0, -0.17, 0.25, 0.36)


def on_shield(u, v, w=0.0):
    bulge = BULGE * (1 - min((u / SHIELD_W) ** 2, 1.0))
    return SHIELD_CENTRE + SHIELD_TURN @ V(u, -(bulge + w), v)


def inset(outline, width):
    points = [Vector((u, v)) for u, v in outline]
    n = len(points)
    moved = []
    for i, p in enumerate(points):
        a, b = points[i - 1], points[(i + 1) % n]
        e1, e2 = (p - a).normalized(), (b - p).normalized()
        n1, n2 = Vector((-e1.y, e1.x)), Vector((-e2.y, e2.x))
        mid = (n1 + n2).normalized()
        moved.append(tuple(p + mid * (width / max(mid.dot(n1), 0.3))))
    return moved


def board_faces(n, first, middle):
    faces = [(first, first + 1, middle), (first, middle, first + n - 1)]
    half = n // 2
    for k in range(1, half - 1):
        faces += [(first + k, first + k + 1, middle + k, middle + k - 1),
                  (middle + k - 1, middle + k, first + n - k - 1, first + n - k)]
    faces += [(first + half - 1, first + half, middle + half - 2), (middle + half - 2, first + half, first + half + 1)]
    return faces


def surface_w(outline, w, u, v):
    pairs = [(outline[k], outline[len(outline) - k]) for k in range(1, len(outline) // 2)]
    levels = [(p[1], p, q) for p, q in pairs]
    for (v0, p0, q0), (v1, p1, q1) in zip(levels, levels[1:]):
        if v0 <= v <= v1 or v1 <= v <= v0:
            t = (v - v0) / (v1 - v0)
            edge = p0[0] + (p1[0] - p0[0]) * t
            break
    else:
        edge = levels[0][1][0] if v < levels[0][0] else levels[-1][1][0]
    middle = BULGE + w
    rim = BULGE * (1 - min((edge / SHIELD_W) ** 2, 1.0)) + w
    return middle + (rim - middle) * min(abs(u) / max(edge, 1e-6), 1.0)


def shield():
    with bone('hand_l'):
        board()
        grip()
    top = on_shield(0, SHIELD[7][1])
    hold('l', on_shield(0, 0.05, -0.066), top, top + SHIELD_TURN @ V(0, -0.1, 0))


def board():
    forward = SHIELD_TURN @ V(0, -1, 0)
    n = len(SHIELD)
    inner = inset(SHIELD, RIM)
    crest = inset(SHIELD, 0.006)
    rings = [[on_shield(u, v, w) for u, v in ring] for ring, w in ((SHIELD, -0.004), (crest, 0.02), (inner, FACE_LIFT))]
    verts, faces, _ = loft(rings)
    axis = nearest_on_line(SHIELD_CENTRE, SHIELD_CENTRE + forward)
    faces = wind(verts, faces[:n], inside=axis) + wind(verts, faces[n:], outward=forward)
    face_mats = [1] * (2 * n)
    middles = []
    for ring, w, outline in ((inner, FACE_LIFT, inner), (SHIELD, BACK_LIFT, SHIELD)):
        middles.append(len(verts))
        for k in range(1, n // 2):
            v = outline[k][1]
            verts.append(SHIELD_CENTRE + SHIELD_TURN @ V(0, -surface_w(outline, w, 0, v), v))
    front = board_faces(n, 2 * n, middles[0])
    faces += wind(verts, front, outward=forward)
    face_mats += [0] * len(front)
    back = board_faces(n, 0, middles[1])
    faces += wind(verts, back, outward=-forward)
    face_mats += [2] * len(back)
    part('shield', verts, faces, [M['team'], M['trim'], M['wood']], face_mats)

    for name, points, faces in device(SHIELD_TREE):
        placed = [SHIELD_CENTRE + SHIELD_TURN @ V(u, -(surface_w(inner, FACE_LIFT, u, v) + 0.005), v)
                  for u, v in points]
        part(f'{name}-shield', placed, wind(placed, faces, outward=forward), M['mithril'])


HANDLE = [(-0.07, -0.012), (-0.035, -0.05), (0.135, -0.05), (0.17, -0.012)]


def grip():
    points = [on_shield(0, v, w) for v, w in HANDLE]
    bent_tube('grip-bar', points, [0.013] * len(points), M['strap'], n=4, phase=45, side=SHIELD_TURN @ V(1, 0, 0))


R_FIST = V(-0.365, -0.19, 0.8)
BLADE = V(-0.38, -0.12, 1.0).normalized()
GUARD = 0.078
BLADE_TIP = 0.64
BLADE_SECTIONS = [(0.094, 0.04, 0.012, 0.011), (0.46, 0.035, 0.009, 0.009), (0.56, 0.026, 0.005, 0.007)]


def sword():
    with bone('hand_r'):
        point, edge = blade()
        hilt()
    hold('r', R_FIST, point, point + 0.1 * edge)


def sword_frame():
    along = BLADE
    across = along.cross(V(0, 1, 0)).normalized()
    return along, across, across.cross(along).normalized()


def blade():
    along, across, thick = sword_frame()
    g = R_FIST

    def section(t, w, f, d):
        c = g + t * along
        return [c + w * across, c + f * across + d * thick, c - f * across + d * thick, c - w * across,
                c - f * across - d * thick, c + f * across - d * thick]

    rings = [section(*s) for s in BLADE_SECTIONS]
    verts, faces, _ = loft(rings)
    face_mats = [1 if k % 6 in (1, 4) else 0 for k in range(len(faces))]
    tip = g + BLADE_TIP * along
    verts.append(tip)
    last = (len(rings) - 1) * 6
    faces += [(last + i, last + (i + 1) % 6, len(verts) - 1) for i in range(6)]
    face_mats += [0] * 6
    part('blade', verts, faces, [M['steel'], M['fuller']], face_mats, inside=nearest_on_line(g, g + along))
    return tip, across


def hilt():
    along, across, thick = sword_frame()
    guard = R_FIST + GUARD * along
    points = [guard - 0.088 * across + 0.012 * along, guard, guard + 0.088 * across + 0.012 * along]
    radii = [(0.012, 0.01), (0.02, 0.016), (0.012, 0.01)]
    ends = [points[0] - 0.012 * across + 0.005 * along, points[2] + 0.012 * across + 0.005 * along]
    bent_tube('guard', points, radii, M['trim'], n=4, phase=45, side=thick, start=ends[0], end=ends[1])
    tube('grip', R_FIST - 0.07 * along, guard, [(0, 0.017), (1, 0.015)], M['grip'])
    knob = R_FIST - 0.09 * along
    cone('pommel', knob, knob - 0.035 * along, 0.03, M['trim'], n=6, back=knob + 0.02 * along)


def arms():
    grip_at = on_shield(0, 0.05, -0.066)
    arm('left', L_SHOULDER, grip_at, L_SHOULDER + V(0.16, 0.0, -0.3), SHIELD_TURN @ V(0, 0, 1),
        SHIELD_TURN @ V(0, -1, 0))
    arm('right', R_SHOULDER, R_FIST, R_SHOULDER + V(-0.2, -0.02, -0.3), BLADE)


CLIPS = fit({
    'move': ('run', {'heavy': 0.3, 'lead': 'r', 'lean': 10.0, 'off': 'high'}),
    'attack': ('thrust', {'guard': True, 'out': 25.0}),
    'cast': ('bash', {}),
    'stun': ('dazed', {}),
    'death': ('knees', {'slump': 0.7}),
})


def build(spear=None, dress=None, helm=None, cloak=None):
    reset()
    make_materials()
    if dress is not None:
        dress()
    legs()
    before = set(bpy.context.scene.objects)
    torso()
    head(helm)
    mantle()
    cape(cloak)
    shield()
    sword()
    arms()
    if spear is not None:
        spear()
    lean(new_objects(before), PIVOT, LEAN)
    return Rig(bones={'cape': ('spine', 'cape_top', 'cape_hem')}, clips=CLIPS)


def main():
    finish('beregond', rig=build())


if __name__ == '__main__':
    main()
