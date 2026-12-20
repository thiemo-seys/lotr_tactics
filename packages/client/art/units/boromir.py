import math
import os
import sys

from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from clips import fit
from kit import (
    BOOTS,
    CLOTH,
    EYES,
    STEEL,
    V,
    bent_tube,
    bone,
    box,
    cone,
    ellipse,
    finish,
    loft,
    material,
    mirror,
    newell,
    part,
    path_rings,
    reset,
    strand,
    team_material,
    trim_material,
    tube,
    wind,
)
from rig import Rig, hold, joint

SKIN = 0xD9A280
HAIR = 0x8A6A4A
BEARD = 0x7E5232
BURGUNDY = 0x6E2430
JERKIN = 0x3A2A20
FUR = 0x6F5A47
IVORY = 0xD8C9A3
HOLLOW = 0x3B2E24
BUFF = 0xA5793F
STRAP = 0x2C231C
FULLER = 0x7F8A95

M = {}


def make_materials():
    M.update(
        team=team_material(),
        burgundy=material('burgundy', BURGUNDY, roughness=0.9),
        jerkin=material('jerkin', JERKIN, roughness=0.8),
        fur=material('fur', FUR, roughness=1.0),
        steel=material('steel', STEEL, roughness=0.5, metallic=0.1),
        fuller=material('fuller', FULLER, roughness=0.45, metallic=0.1),
        skin=material('skin', SKIN, roughness=0.85),
        hair=material('hair', HAIR, roughness=0.9),
        beard=material('beard', BEARD, roughness=0.9),
        baldric=material('baldric', BUFF, roughness=0.8),
        strap=material('strap', STRAP, roughness=0.85),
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
    (0.0, [(0.076, -0.016), (0.064, 0.084), (0.058, -0.175)]),
    (0.024, [(0.076, -0.014), (0.064, 0.084), (0.058, -0.168)]),
    (0.07, [(0.074, -0.008), (0.064, 0.084), (0.056, -0.132)]),
    (0.17, [(0.068, 0.004), (0.06, 0.068), (0.054, -0.054)]),
]
SOLE = 1
SHAFT = [(0.275, 0.072), (0.395, 0.08)]
CUFF = [(0.35, 0.093), (0.445, 0.107)]
STRAP_BAND = [(0.377, 0.1), (0.404, 0.103)]
KNEE_Z, KNEE_AHEAD = 0.39, 0.012


def leg(side, hip, ankle, yaw):
    s = side[0]
    out = 1 if hip.x > 0 else -1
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
    rings += [around(z, r) for z, r in SHAFT]
    ankle_ring = len(FOOT) - 1
    with bone(f'foot_{s}'):
        verts, faces, bands = loft(rings[:ankle_ring + 1])
        part(f'boot-{side}', verts, faces, [M['boots'], M['strap']], [1 if b < SOLE else 0 for b in bands],
             inside=lambda c: axis(c.z))
    with bone(f'shin_{s}'):
        verts, faces, _ = loft(rings[ankle_ring:])
        part(f'shaft-{side}', verts, faces, M['boots'], inside=lambda c: axis(c.z))
        verts, faces, _ = loft([around(z, r, 6, 30) for z, r in CUFF])
        part(f'cuff-{side}', verts, faces, M['boots'], inside=lambda c: axis(c.z))
        verts, faces, _ = loft([around(z, r, 6, 30) for z, r in STRAP_BAND])
        part(f'strap-{side}', verts, faces, M['strap'], inside=lambda c: axis(c.z))
        outward = turn @ V(out, 0, 0)
        middle = axis(0.39) + 0.103 * outward
        box(f'boot-buckle-{side}', middle, [outward, V(0, 0, 1), outward.cross(V(0, 0, 1))], (0.006, 0.018, 0.016),
            M['trim'])
    with bone(f'thigh_{s}'):
        tube(f'thigh-{side}', hip, axis(0.38), [(0, 0.095), (1, 0.074)], M['cloth'])
    joint(f'hip_{s}', hip)
    joint(f'knee_{s}', axis(KNEE_Z) + KNEE_AHEAD * (turn @ V(0, -1, 0)))
    joint(f'ankle_{s}', ankle)
    joint(f'toe_{s}', at + turn @ V(0, -0.15, 0.03))


def legs():
    leg('right', R_HIP, R_ANKLE, R_YAW)
    leg('left', L_HIP, L_ANKLE, L_YAW)


N_SKIRT = 13
TUNIC = [
    (0.725, 0.176, 0.13, -0.004, 5, 0.0),
    (0.64, 0.196, 0.152, 0.0, 6, 0.003),
    (0.55, 0.22, 0.18, 0.002, 8, 0.01),
    (0.455, 0.24, 0.204, 0.006, 11, 0.018),
]
TUNIC_HEM = (0.03, 0.012)
SKIRT = [
    (0.74, 0.188, 0.142, -0.004, 13, 0.0),
    (0.655, 0.212, 0.168, 0.0, 17, 0.006),
    (0.57, 0.236, 0.198, 0.002, 24, 0.012),
]
SKIRT_HEM = (0.02, 0.008)
BELT = [(0.7, 0.212, 0.166, -0.004), (0.768, 0.204, 0.158, -0.004)]
CHEST = [
    (0.73, 0.178, 0.13, -0.004),
    (0.89, 0.24, 0.165, -0.01),
    (0.985, 0.232, 0.142, 0.0),
    (1.0, 0.07, 0.066, 0.01),
]
CHEST_OPEN = [{8}, {8}, {7, 8, 9}]
LACES = [0.765, 0.825, 0.885, 0.945]
PELVIS, WAIST = V(0, 0.0, 0.64), V(0, -0.004, 0.73)


def skirt_ring(z, rx, ry, cy, gap, fold, hem=None):
    ring = []
    for i in range(N_SKIRT):
        a = math.radians(-90 + gap + (360 - 2 * gap) * i / (N_SKIRT - 1))
        k = 1 + (fold / ry if i % 2 else 0)
        drop = 0.0
        if hem is not None:
            back, ridge = hem
            drop = back * (1 + math.sin(a)) / 2 + (ridge if i % 2 else 0)
        ring.append(V(k * rx * math.cos(a), cy + k * ry * math.sin(a), z - drop))
    return ring


def skirt(name, levels, hem, mat):
    rings = [skirt_ring(*level, hem=hem if k == len(levels) - 1 else None) for k, level in enumerate(levels)]
    verts, faces, _ = loft(rings, closed=False)
    return part(name, verts, faces, mat, inside=lambda c: V(0, 0.01, c.z))


def girdle(mat):
    rings = [ellipse(0, cy, z, rx, ry, 12, 15) for z, rx, ry, cy in BELT]
    verts, faces, _ = loft(rings)
    return part('belt', verts, faces, mat, inside=lambda c: V(0, 0, c.z))


def buckle():
    box('buckle', V(0, -0.166, 0.734), [V(0, -1, 0), V(1, 0, 0), V(0, 0, 1)], (0.012, 0.03, 0.034), M['trim'], 0.75)


def plain_belt():
    band = girdle(M['baldric'])
    buckle()
    return band


def torso(belt=None):
    with bone('hips'):
        skirt('tunic', TUNIC, TUNIC_HEM, M['burgundy'])
        jerkin = skirt('skirt', SKIRT, SKIRT_HEM, M['jerkin'])
        belted = (belt or plain_belt)()

    rings = [ellipse(0, cy, z, rx, ry, 12, 15) for z, rx, ry, cy in CHEST]
    verts, faces, bands = loft(rings)
    face_mats = [1 if k % 12 in CHEST_OPEN[b] else 0 for k, b in enumerate(bands)]
    with bone('spine'):
        chest = part('chest', verts, faces, [M['jerkin'], M['burgundy']], face_mats, inside=lambda c: V(0, 0, c.z))
        laces(rings)
    joint('pelvis', PELVIS)
    joint('waist', WAIST)
    return [jerkin, belted, chest]


def slit_edge(rings, index, z):
    for lo, hi in zip(rings, rings[1:]):
        if lo[index].z <= z <= hi[index].z:
            t = (z - lo[index].z) / (hi[index].z - lo[index].z)
            return lo[index].lerp(hi[index], t)
    raise ValueError(f'no edge at {z}')


def slit_normal(rings, z):
    for lo, hi in zip(rings, rings[1:]):
        if lo[8].z <= z <= hi[8].z:
            return newell([lo[8], lo[9], hi[9], hi[8]]).normalized()
    raise ValueError(f'no slit at {z}')


def laces(rings):
    rows = [(slit_edge(rings, 8, z), slit_edge(rings, 9, z)) for z in LACES]
    for k, ((r0, l0), (r1, l1)) in enumerate(zip(rows, rows[1:])):
        for j, (a, b) in enumerate(((r0, l1), (l0, r1))):
            out = slit_normal(rings, (a.z + b.z) / 2)
            if out.y > 0:
                out = -out
            across = (b - a).cross(out).normalized()
            lift = 0.004 * out
            verts = [a + lift - 0.005 * across, a + lift + 0.005 * across, b + lift + 0.005 * across,
                     b + lift - 0.005 * across]
            part(f'lace-{k}-{j}', verts, [(0, 1, 2, 3)], M['strap'], outward=out)


def strap(name, centres, half, mat, bodies, lift=0.008):
    points, polygons = [], []
    for body in bodies:
        base = len(points)
        points += [v.co.copy() for v in body.data.vertices]
        polygons += [[base + i for i in p.vertices] for p in body.data.polygons]
    tree = BVHTree.FromPolygons(points, polygons)

    def off(p):
        near, normal, _, _ = tree.find_nearest(p)
        return (p - near).dot(normal), normal

    centres = [Vector(c) for c in centres]
    verts = []
    for k, c in enumerate(centres):
        near, normal, _, _ = tree.find_nearest(c)
        ahead = (centres[min(k + 1, len(centres) - 1)] - centres[max(k - 1, 0)]).normalized()
        across = ahead.cross(normal).normalized()
        middle = near + lift * normal
        verts += [middle + half * across, middle - half * across]
    faces = [(2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2) for k in range(len(centres) - 1)]
    for _ in range(4):
        for face in faces:
            corners = [verts[i] for i in face]
            samples = corners + [(corners[i] + corners[(i + 1) % 4]) / 2 for i in range(4)]
            samples.append(sum(corners, Vector()) / 4)
            for p in samples:
                gap, normal = off(p)
                if gap < lift * 0.75:
                    for i in face:
                        verts[i] += (lift - gap) * normal
                    break
    outward = [off(sum((verts[i] for i in f), Vector()) / 4)[1] for f in faces]
    wound = [f if newell([verts[i] for i in f]).dot(n) > 0 else tuple(reversed(f)) for f, n in zip(faces, outward)]
    part(name, verts, wound, mat)
    return verts


BALDRIC = [
    V(0.215, 0.05, 0.625),
    V(0.2, -0.06, 0.64),
    V(0.15, -0.13, 0.665),
    V(0.085, -0.15, 0.735),
    V(0.02, -0.155, 0.81),
    V(-0.03, -0.2, 0.866),
    V(-0.09, -0.17, 0.93),
    V(-0.14, -0.1, 0.99),
    V(-0.165, 0.0, 1.04),
    V(-0.16, 0.1, 1.02),
    V(-0.15, 0.17, 0.96),
]


def baldric(bodies):
    with bone('spine', follows=lambda p: 'hips' if p.z < WAIST.z else None):
        verts = strap('baldric', BALDRIC, 0.028, M['baldric'], bodies)
    a, b, c, d = verts[12:16]
    centre = (a + b + c + d) / 4
    along = ((c + d) - (a + b)).normalized()
    side = (a - b).normalized()
    out = along.cross(side)
    if out.y > 0:
        out = -out
    centre += 0.004 * out
    verts = [centre + 0.04 * along, centre + 0.033 * side, centre - 0.04 * along, centre - 0.033 * side,
             centre + 0.008 * out]
    with bone('spine'):
        part('mount', verts, [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], M['trim'], outward=out)


HEAD = [
    (1.03, [(0, -0.064), (0.036, -0.06), (0.062, -0.04), (0.078, -0.008), (0.078, 0.03), (0.058, 0.064), (0, 0.078)]),
    (1.09, [(0, -0.13), (0.042, -0.12), (0.084, -0.088), (0.106, -0.03), (0.104, 0.04), (0.074, 0.084), (0, 0.096)]),
    (1.16, [(0, -0.136), (0.044, -0.13), (0.092, -0.102), (0.122, -0.03), (0.122, 0.05), (0.092, 0.096), (0, 0.11)]),
    (1.215, [(0, -0.13), (0.042, -0.128), (0.098, -0.108), (0.128, -0.034), (0.128, 0.052), (0.1, 0.1),
             (0, 0.118)]),
    (1.265, [(0, -0.128), (0.042, -0.11), (0.092, -0.104), (0.13, -0.03), (0.13, 0.056), (0.103, 0.104),
             (0, 0.122)]),
    (1.305, [(0, -0.136), (0.046, -0.134), (0.094, -0.112), (0.13, -0.026), (0.13, 0.058), (0.104, 0.105),
             (0, 0.124)]),
    (1.36, [(0, -0.122), (0.046, -0.117), (0.088, -0.098), (0.125, -0.02), (0.125, 0.06), (0.1, 0.1), (0, 0.12)]),
    (1.405, [(0, -0.08), (0.04, -0.076), (0.07, -0.06), (0.095, -0.005), (0.095, 0.05), (0.075, 0.085), (0, 0.1)]),
]
CROWN = V(0, 0.018, 1.428)
NECK = V(0, 0.01, 1.04)
MOUTH = V(0, -0.15, 1.15)
SKIN_COLUMNS = [set(), set(), {0, 1, 10, 11}, {0, 1, 2, 9, 10, 11}, {0, 1, 2, 9, 10, 11}, {0, 1, 10, 11}, set()]
BEARD_COLUMNS = [{0, 1, 2, 3, 8, 9, 10, 11}, {0, 1, 2, 3, 8, 9, 10, 11}, {2, 3, 8, 9}, {3, 8}, set(), set(), set()]


def head_ring(z, half):
    left = [V(x, y, z) for x, y in half]
    right = [mirror(p) for p in reversed(left[1:-1])]
    return left + right


def skull_point(z, column):
    for (z0, h0), (z1, h1) in zip(HEAD, HEAD[1:]):
        if z0 <= z <= z1:
            t = (z - z0) / (z1 - z0)
            c = min(int(column), len(h0) - 2)
            u = column - c
            x0, y0 = (h0[c][i] + (h0[c + 1][i] - h0[c][i]) * u for i in range(2))
            x1, y1 = (h1[c][i] + (h1[c + 1][i] - h1[c][i]) * u for i in range(2))
            return V(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z)
    raise ValueError(f'no head at {z}')


def off_skull(z, column, depth, drop=0.0):
    p = skull_point(z, column)
    out = V(p.x, p.y, 0).normalized()
    return p + depth * out - V(0, 0, drop)


def head(helm=None):
    with bone('head'):
        skull()
        face()
        beard()
        hair()
        if helm is not None:
            helm()
    joint('neck', NECK)
    joint('crown', CROWN)
    joint('mouth', MOUTH)


def skull():
    rings = [head_ring(z, half) for z, half in HEAD]
    n = len(rings[0])
    verts, faces, bands = loft(rings)
    face_mats = [0 if k % n in SKIN_COLUMNS[b] else 2 if k % n in BEARD_COLUMNS[b] else 1
                 for k, b in enumerate(bands)]
    apex, last = len(verts), (len(rings) - 1) * n
    verts.append(CROWN)
    faces += [(last + i, last + (i + 1) % n, apex) for i in range(n)]
    face_mats += [1] * n
    part('head', verts, faces, [M['skin'], M['hair'], M['beard']], face_mats, inside=V(0, 0.0, 1.22))


def face():
    top, bridge, tip = V(0, -0.132, 1.292), V(0, -0.153, 1.246), V(0, -0.174, 1.203)
    under = V(0, -0.147, 1.187)
    wing, cheek = V(0.03, -0.134, 1.195), V(0.017, -0.13, 1.262)
    verts = [top, bridge, tip, under, wing, cheek, mirror(wing), mirror(cheek)]
    faces = [(0, 5, 1), (5, 4, 1), (1, 4, 2), (4, 3, 2), (0, 1, 7), (7, 1, 6), (1, 2, 6), (6, 2, 3)]
    part('nose', verts, faces, M['skin'], inside=V(0, -0.1, 1.24))

    for s in (-1, 1):
        corners = [V(s * 0.03, -0.122, 1.262), V(s * 0.056, -0.119, 1.272), V(s * 0.082, -0.11, 1.264),
                   V(s * 0.056, -0.121, 1.256)]
        part(f'eye-{s}', corners, [(0, 1, 2, 3)], M['eyes'], outward=V(0, -1, 0))
        brow = [V(s * 0.016, -0.142, 1.288), V(s * 0.058, -0.144, 1.3), V(s * 0.106, -0.12, 1.298),
                V(s * 0.102, -0.125, 1.285), V(s * 0.058, -0.146, 1.288), V(s * 0.02, -0.145, 1.277)]
        part(f'brow-{s}', brow, [(0, 1, 4, 5), (1, 2, 3, 4)], M['beard'], outward=V(0, -1, 0.3))

    tache = [V(0, -0.151, 1.172), V(0.028, -0.148, 1.169), V(0.054, -0.136, 1.146), V(0.062, -0.127, 1.118),
             V(0.042, -0.145, 1.14), V(0, -0.154, 1.152)]
    tache += [mirror(p) for p in tache[1:5]]
    faces = [(0, 1, 4, 5), (1, 2, 4), (2, 3, 4), (0, 5, 9, 6), (6, 9, 7), (7, 9, 8)]
    part('moustache', tache, faces, M['beard'], outward=V(0, -1, 0))


BEARD_ROWS = [
    [(1.255, 3.0, 0.003, 0.0), (1.19, 2.45, 0.007, 0.0), (1.15, 1.55, 0.006, 0.0), (1.13, 0.8, 0.006, 0.0),
     (1.126, 0.0, 0.006, 0.0)],
    [(1.17, 3.0, 0.01, 0.0), (1.1, 2.35, 0.013, 0.006), (1.092, 1.5, 0.014, 0.014), (1.092, 0.75, 0.014, 0.02),
     (1.092, 0.0, 0.016, 0.024)],
    [(1.04, 3.2, 0.002, 0.0), (1.04, 2.5, 0.006, 0.0), (1.035, 1.6, 0.014, 0.0), (1.035, 0.8, 0.032, 0.0),
     (1.035, 0.0, 0.036, 0.0)],
]


def beard():
    rings = []
    for row in BEARD_ROWS:
        left = [off_skull(*p) for p in row]
        rings.append([mirror(p) for p in left] + left[-2::-1])
    verts, faces, _ = loft(rings, closed=False)
    part('beard', verts, faces, M['beard'], inside=V(0, -0.02, 1.16))


HAIR_CAP = (61, 15, [
    (1.405, 0.072, 0.068, 0.014, 0.0, 0.0),
    (1.33, 0.152, 0.144, 0.012, 0.01, 0.0),
    (1.22, 0.162, 0.154, 0.018, 0.012, 0.038),
])
HAIR_FALL = (80, 13, [
    (1.29, 0.144, 0.132, 0.014, 0.0, 0.0),
    (1.17, 0.178, 0.164, 0.022, 0.014, 0.0),
    (1.075, 0.196, 0.178, 0.03, 0.016, 0.045),
])
CAP_FRONT_RISE = 0.07
FALL_BACK_DROP = 0.03
LOCKS = [
    (V(0.022, -0.118, 1.37), V(0.118, 0.02, 1.385), 0.034, V(0.35, -0.5, 0.8), 0.028),
    (V(0.082, -0.097, 1.356), V(0.16, 0.0, 1.24), 0.032, V(0.92, -0.3, 0.25), 0.026),
    (V(0.13, -0.042, 1.27), V(0.176, -0.018, 1.08), 0.03, V(0.97, -0.2, 0.0), 0.02),
    (V(0.05, 0.136, 1.33), V(0.072, 0.208, 1.078), 0.036, V(0.3, 1.0, 0.1), 0.016),
]


def hair_ring(z, rx, ry, cy, ridge, ragged, start, n, last):
    ring = []
    for i in range(n):
        phi = math.radians(start + (360 - 2 * start) * i / (n - 1))
        out = 1 + (ridge / rx if i % 2 else -0.3 * ridge / rx)
        front = max(0.0, math.cos(phi))
        tip = (ragged * (0.6 + 0.4 * ((i * 7) % 5) / 4) if i % 2 else -0.25 * ragged) if last else 0.0
        lift = CAP_FRONT_RISE * front if start < 70 and last else 0.0
        if start >= 70 and last:
            lift = -FALL_BACK_DROP * max(0.0, -math.cos(phi)) ** 2
        ring.append(V(out * rx * math.sin(phi), cy - out * ry * math.cos(phi), z - tip + lift))
    return ring


def hair_layer(name, spec):
    start, n, levels = spec
    rings = [hair_ring(*level, start, n, k == len(levels) - 1) for k, level in enumerate(levels)]
    verts, faces, _ = loft(rings, closed=False)
    part(name, verts, faces, M['hair'], inside=lambda c: V(0, 0.01, min(c.z, 1.3)))


def hair():
    hair_layer('hair-fall', HAIR_FALL)
    hair_layer('hair-cap', HAIR_CAP)
    for s in (-1, 1):
        for k, (root, tip, width, out, bulge) in enumerate(LOCKS):
            root, tip, out = (V(s * p.x, p.y, p.z) for p in (root, tip, out))
            strand(f'lock-{s}-{k}', root, tip, width, out, M['hair'], bulge=bulge)


def mantle():
    with bone('spine'):
        collar()
        return shoulders()


N_FUR = 16
FUR_RINGS = [
    (0.118, 0.11, 0.012, (1.035, 1.072, 1.1), 0.0, 0.0),
    (0.218, 0.18, 0.012, (1.015, 1.052, 1.075), 0.02, -0.014),
    (0.286, 0.21, 0.01, (0.965, 0.948, 0.962), 0.016, 0.03),
]


def fur_ring(rx, ry, cy, heights, tuft, droop):
    front, side, back = heights
    ring = []
    for i in range(N_FUR):
        a = math.tau * i / N_FUR
        s = math.sin(a)
        z = side + (back - side) * s if s > 0 else side + (side - front) * s
        k = 1 + (tuft / ry if i % 2 else 0)
        ring.append(V(k * rx * math.cos(a), cy + k * ry * s, z - (droop if i % 2 else 0)))
    return ring


def collar():
    verts, faces, _ = loft([fur_ring(*level) for level in FUR_RINGS])
    return part('fur', verts, faces, M['fur'], inside=lambda c: V(0, 0.01, c.z + 0.04))


N_MANTLE = 13
MANTLE = [
    (0.95, 0.262, 0.19, 0.008, 14, 0.0, 0.02, 0.0),
    (0.902, 0.31, 0.216, 0.008, 14, 0.01, 0.026, 0.0),
    (0.842, 0.31, 0.218, 0.008, 16, 0.02, 0.036, 0.016),
]


def mantle_ring(z, rx, ry, cy, gap, fold, rise, droop):
    ring = []
    for i in range(N_MANTLE):
        a = math.radians(-90 + gap + (360 - 2 * gap) * i / (N_MANTLE - 1))
        k = 1 + (fold / ry if i % 2 else 0)
        lift = rise * (1 + math.sin(a)) / 2 - (droop if i % 2 else 0)
        ring.append(V(k * rx * math.cos(a), cy + k * ry * math.sin(a), z + lift))
    return ring


def shoulders():
    verts, faces, _ = loft([mantle_ring(*level) for level in MANTLE], closed=False)
    return part('mantle', verts, faces, M['team'], inside=V(0, 0.01, 0.9))


def cloak():
    with bone('cape'):
        folds()
    joint('cape_top', V(0, 0.2, 0.94))
    joint('cape_hem', V(0, 0.33, 0.29))


N_CLOAK = 13
CLOAK = [
    (0.94, 0.94, 0.275, 0.18, 0.02, 24, 0.0),
    (0.74, 0.76, 0.292, 0.212, 0.016, 17, 0.022),
    (0.52, 0.55, 0.318, 0.25, 0.02, 10, 0.036),
    (0.29, 0.34, 0.345, 0.285, 0.025, 6, 0.052),
]


def folds():
    rings = []
    for k, (middle, edge, rx, ry, cy, spread, fold) in enumerate(CLOAK):
        ring = []
        for i in range(N_CLOAK):
            a = math.radians(spread + (180 - 2 * spread) * i / (N_CLOAK - 1))
            ridge = i % 2
            r = 1 + (fold / ry if ridge else -0.35 * fold / ry)
            z = edge + (middle - edge) * math.sin(a) ** 2
            if k == len(CLOAK) - 1:
                z -= 0.01 if ridge else -0.004
            ring.append(V(r * rx * math.cos(a), cy + r * ry * math.sin(a), z))
        rings.append(ring)
    verts, faces, _ = loft(rings, closed=False)
    part('cloak', verts, faces, M['team'], inside=lambda c: V(0, 0, c.z))


SHIELD_CENTRE = V(0.0, 0.262, 0.86)
SHIELD_TILT = 8
SHIELD_TURN = Matrix.Rotation(math.radians(SHIELD_TILT), 3, 'X') @ Matrix.Rotation(math.radians(180), 3, 'Z')
N_SHIELD = 12
SHIELD = [(0.25, 0.0), (0.243, -0.032), (0.214, -0.022), (0.076, -0.04), (0.056, -0.086)]
SHIELD_BANDS = [1, 1, 0, 1]
SHIELD_BOSS = -0.102
STUDS = (8, 0.146, 0.013, 0.012)


def shield_face(r):
    for (r0, y0), (r1, y1) in zip(SHIELD, SHIELD[1:]):
        if r1 <= r <= r0:
            return y0 + (y1 - y0) * (r0 - r) / (r0 - r1)
    raise ValueError(f'no shield face at {r}')


def studs(name, centre, turn):
    count, r, size, height = STUDS
    y = shield_face(r) - 0.002
    for k in range(count):
        a = math.tau * (k + 0.5) / count
        base = V(r * math.cos(a), y, r * math.sin(a))
        verts = [centre + turn @ (base + size * V(math.cos(a + q), 0, math.sin(a + q)))
                 for q in (0, math.pi / 2, math.pi, 3 * math.pi / 2)]
        verts.append(centre + turn @ (base + V(0, -height, 0)))
        part(f'{name}-stud-{k}', verts, [(i, (i + 1) % 4, 4) for i in range(4)], M['trim'],
             inside=centre + turn @ (base + V(0, 0.01, 0)))


def round_shield(name, centre, turn):
    def ring(r, y):
        angles = (math.tau * (i + 0.5) / N_SHIELD for i in range(N_SHIELD))
        return [V(r * math.cos(a), y, r * math.sin(a)) for a in angles]

    verts, faces, bands = loft([ring(r, y) for r, y in SHIELD])
    face_mats = [SHIELD_BANDS[b] for b in bands]
    apex, last = len(verts), (len(SHIELD) - 1) * N_SHIELD
    verts.append(V(0, SHIELD_BOSS, 0))
    faces += [(last + i, last + (i + 1) % N_SHIELD, apex) for i in range(N_SHIELD)]
    face_mats += [1] * N_SHIELD
    faces.append(tuple(reversed(range(N_SHIELD))))
    face_mats.append(2)
    if newell([verts[i] for i in faces[-2]]).y > 0:
        faces = [tuple(reversed(f)) for f in faces]
    verts = [centre + turn @ v for v in verts]
    studs(name, centre, turn)
    return part(name, verts, faces, [M['jerkin'], M['trim'], M['jerkin']], face_mats)


def back_shield():
    with bone('spine'):
        round_shield('shield', SHIELD_CENTRE, SHIELD_TURN)


R_SHOULDER, L_SHOULDER = V(-0.225, 0.015, 0.955), V(0.225, 0.015, 0.96)
UPPER_ARM, FOREARM = 0.21, 0.23


def elbow(shoulder, fist, pole):
    d = fist - shoulder
    reach = min(d.length, UPPER_ARM + FOREARM - 1e-3)
    along = (UPPER_ARM**2 - FOREARM**2 + reach**2) / (2 * reach)
    out = math.sqrt(max(UPPER_ARM**2 - along**2, 0.0))
    d.normalize()
    bend = (pole - pole.dot(d) * d).normalized()
    return shoulder + along * d + out * bend


def arm(side, shoulder, fist, pole, grip):
    s = side[0]
    bend = elbow(shoulder, fist, pole)
    wrist = fist + (bend - fist).normalized() * 0.045
    with bone(f'upper_arm_{s}'):
        tube(f'sleeve-{side}', shoulder, bend, [(0, 0.08), (0.5, 0.075), (1.1, 0.066)], M['burgundy'])
    with bone(f'forearm_{s}'):
        tube(f'forearm-{side}', bend, wrist, [(-0.15, 0.06), (0.45, 0.064)], M['burgundy'])
        tube(f'bracer-{side}', bend, wrist, [(0.34, 0.072), (0.7, 0.075), (1.02, 0.067)], M['jerkin'], phase=30)
    with bone(f'hand_{s}'):
        hand(side, fist, grip, wrist - bend)
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', bend)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', fist)


FIST = [(-0.05, -0.05), (0.028, -0.056), (0.054, -0.024), (0.05, 0.042), (0.018, 0.056), (-0.05, 0.05)]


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


R_FIST = V(-0.355, -0.175, 0.76)
R_POLE = V(-0.3, 1, -0.2)
SWORD = V(-0.5, -0.18, 0.85).normalized()
SWORD_HAND = (R_FIST, R_POLE, SWORD)
GUARD = 0.075
BLADE_LENGTH = 0.62
BLADE = [(0.0, 0.042, 0.013, 0.012), (0.74, 0.036, 0.01, 0.01), (0.87, 0.026, 0.004, 0.007)]


def sword_frame(along):
    across = along.cross(V(0, 1, 0)).normalized()
    return along, across, across.cross(along)


def sword(at=SWORD_HAND, blade=None):
    fist, pole, along = at
    along, across, thick = sword_frame(Vector(along).normalized())
    with bone('hand_r'):
        point = (blade or plain_blade)(fist + GUARD * along, along, across, thick)
        hilt(fist, along, across, thick)
    arm('right', R_SHOULDER, fist, pole, along)
    hold('r', fist, point, point + 0.1 * across)


def blade_section(c, across, thick, w, f, d):
    return [c + w * across, c + f * across + d * thick, c - f * across + d * thick, c - w * across,
            c - f * across - d * thick, c + f * across - d * thick]


def plain_blade(guard, along, across, thick):
    rings = [blade_section(guard + t * BLADE_LENGTH * along, across, thick, w, f, d) for t, w, f, d in BLADE]
    return blade_part(rings, guard, along)


def blade_part(rings, guard, along):
    verts, faces, _ = loft(rings)
    face_mats = [1 if k % 6 in (1, 4) else 0 for k in range(len(faces))]
    tip = guard + BLADE_LENGTH * along
    verts.append(tip)
    last = (len(rings) - 1) * 6
    faces += [(last + i, last + (i + 1) % 6, len(verts) - 1) for i in range(6)]
    face_mats += [0] * 6
    part('blade', verts, faces, [M['steel'], M['fuller']], face_mats,
         inside=lambda c: guard + (c - guard).dot(along) * along)
    return tip


def hilt(fist, along, across, thick):
    guard = fist + GUARD * along
    arms = [guard + s * 0.064 * across - 0.002 * along for s in (-1, 1)]
    tips = [guard + s * 0.104 * across + 0.008 * along for s in (-1, 1)]
    points = [tips[0], arms[0], guard, arms[1], tips[1]]
    radii = [(0.012, 0.016), (0.011, 0.009), (0.018, 0.016), (0.011, 0.009), (0.012, 0.016)]
    ends = [tip + 0.012 * (tip - arm).normalized() for tip, arm in zip(tips, arms)]
    bent_tube('guard', points, radii, M['trim'], n=4, phase=45, side=thick, start=ends[0], end=ends[1])
    tube('grip', fist - 0.072 * along, guard, [(0, 0.018), (1, 0.016)], M['jerkin'])
    knob = fist - 0.088 * along
    cone('pommel', knob, knob - 0.028 * along, 0.028, M['trim'], n=6, back=knob + 0.018 * along)


HORN_CURVE = [V(0.3, -0.05, 1.18), V(0.56, -0.08, 1.12), V(0.72, -0.12, 1.4), V(0.58, -0.18, 1.64)]
HORN = [
    (0.0, 0.021, 'trim'),
    (0.08, 0.025, 'horn'),
    (0.3, 0.038, 'horn'),
    (0.55, 0.054, 'trim'),
    (0.62, 0.058, 'horn'),
    (0.86, 0.08, 'trim'),
    (1.0, 0.1, None),
]
HORN_GRIP = 0.25
L_POLE = V(1, 0.25, -0.6)
HORN_HAND = (HORN_CURVE, HORN_GRIP, L_POLE)


def horn_point(curve, t):
    a, b, c, d = curve
    p = (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t**3 * d
    ahead = 3 * (1 - t) ** 2 * (b - a) + 6 * (1 - t) * t * (c - b) + 3 * t * t * (d - c)
    return p, ahead.normalized()


def great_horn(at=HORN_HAND):
    curve, grip, pole = at
    with bone('hand_l'):
        horn(curve)
    fist, along = horn_point(curve, grip)
    arm('left', L_SHOULDER, fist, pole, along)
    bell, ahead = horn_point(curve, 1.0)
    hold('l', fist, bell, bell + 0.1 * ahead)
    joint('mouthpiece', curve[0])


def horn(curve):
    points = [horn_point(curve, t)[0] for t, _, _ in HORN]
    radii = [r for _, r, _ in HORN]
    mats = ['trim', 'horn']
    band_mats = [mats.index(m) for _, _, m in HORN[:-1]]
    bent_tube('horn', points, radii, [M['trim'], M['horn']], band_mats, n=8, phase=22.5, start='cap')

    bell, ahead = horn_point(curve, 1.0)
    verts = path_rings(points, radii, 8, 22.5)[-1] + [bell - 0.08 * ahead]
    faces = wind(verts, [(i, (i + 1) % 8, 8) for i in range(8)], outward=ahead)
    part('horn-hollow', verts, faces, M['hollow'])


CLIPS = fit({
    'move': ('run', {'heavy': 0.3, 'lean': 10.0, 'off': 'high'}),
    'attack': ('swing', {'draw_back': True, 'ahead': 0.25}),
    'cast': ('horn', {}),
    'stun': ('dazed', {'off_low': 1.0}),
    'death': ('knees', {'dropped': True}),
}, between=True)


def build(helm=None, belt=None, shield=None, sword_hand=SWORD_HAND, blade=None, horn_hand=HORN_HAND):
    reset()
    make_materials()
    legs()
    body = torso(belt)
    head(helm)
    cape = mantle()
    baldric(body + [cape])
    cloak()
    (shield or back_shield)()
    sword(sword_hand, blade)
    great_horn(horn_hand)
    return Rig(bones={'cape': ('spine', 'cape_top', 'cape_hem')}, clips=CLIPS)


def main():
    finish('boromir', rig=build())


if __name__ == '__main__':
    main()
