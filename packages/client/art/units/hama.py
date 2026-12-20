import math
import os
import sys

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from clips import fit
from kit import (
    BOOTS,
    BRASS,
    EYES,
    LEATHER,
    MAIL,
    STEEL,
    WOOD,
    V,
    bone,
    box,
    cone,
    ellipse,
    finish,
    flat,
    frame,
    loft,
    material,
    mirror,
    nearest_on_polyline,
    newell,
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

SKIN = 0xD9A383
HAIR = 0xCDAA66
CREST = 0x3B2F27
TUNIC = 0x5A6B44
STRAP = 0x2C231C
SOLE = 0x241C17
FULLER = 0x7F8A95

M = {}


def make_materials():
    M.update(
        team=team_material(),
        steel=material('steel', STEEL, roughness=0.5, metallic=0.1),
        fuller=material('fuller', FULLER, roughness=0.45, metallic=0.1),
        mail=material('mail', MAIL, roughness=0.8, metallic=0.05),
        skin=material('skin', SKIN, roughness=0.85),
        hair=material('hair', HAIR, roughness=0.9),
        crest=material('crest', CREST, roughness=0.95),
        tunic=material('tunic', TUNIC, roughness=0.9),
        leather=material('leather', LEATHER, roughness=0.85),
        strap=material('strap', STRAP, roughness=0.85),
        boots=material('boots', BOOTS, roughness=0.9),
        sole=material('sole', SOLE, roughness=0.9),
        gilt=material('gilt', BRASS, roughness=0.55, metallic=0.1),
        wood=material('wood', WOOD, roughness=0.85),
        eyes=material('eyes', EYES, roughness=0.6),
        trim=trim_material(),
    )
    M['rim'] = M['steel']


LEAN = 3
PIVOT = V(0, 0, 0.40)
LEANING = Matrix.Translation(PIVOT) @ Matrix.Rotation(math.radians(LEAN), 4, 'X') @ Matrix.Translation(-PIVOT)


def mirrored(p, s):
    return V(s * p.x, p.y, p.z)


def surface_tree(objects):
    points, polygons = [], []
    for obj in objects:
        base = len(points)
        points += [v.co.copy() for v in obj.data.vertices]
        polygons += [[base + i for i in p.vertices] for p in obj.data.polygons]
    return BVHTree.FromPolygons(points, polygons)


def clear_of(tree, p, gap):
    near, normal, _, _ = tree.find_nearest(p)
    if near is None:
        return p
    off = (p - near).dot(normal)
    return p if off >= gap else p + (gap - off) * normal


R_HIP, R_ANKLE, R_YAW = V(-0.1, 0.02, 0.62), V(-0.17, 0.07, 0.11), -14
L_HIP, L_ANKLE, L_YAW = V(0.1, -0.01, 0.62), V(0.165, -0.085, 0.11), 12

FOOT = [
    (0.0, [(0.078, -0.016), (0.066, 0.086), (0.06, -0.174)]),
    (0.024, [(0.078, -0.014), (0.066, 0.086), (0.06, -0.168)]),
    (0.075, [(0.078, -0.008), (0.068, 0.088), (0.06, -0.132)]),
    (0.18, [(0.072, 0.004), (0.064, 0.072), (0.058, -0.056)]),
]
SHAFT = [(0.30, 0.077)]
CUFF = [(0.262, 0.084), (0.314, 0.095), (0.338, 0.09)]
KNEE_Z, KNEE_AHEAD = 0.33, 0.012


def leg(side, hip, ankle, yaw):
    s = side[0]
    turn = Matrix.Rotation(math.radians(yaw), 3, 'Z')
    at = V(ankle.x, ankle.y, 0)
    up = hip - ankle

    def axis(z):
        return ankle + up * ((z - ankle.z) / up.z) if z > ankle.z else V(at.x, at.y, z)

    def around(z, r, phase=0.0):
        angles = (math.radians(phase + 60 * i) for i in range(6))
        return [axis(z) + turn @ V(r * math.cos(a), r * math.sin(a), 0) for a in angles]

    rings = []
    for z, (side_, heel, toe) in FOOT:
        outline = [side_, heel, (-heel[0], heel[1]), (-side_[0], side_[1]), (-toe[0], toe[1]), toe]
        rings.append([at + turn @ V(x, y, z) for x, y in outline])
    rings += [around(z, r) for z, r in SHAFT]
    ankle_ring = len(FOOT) - 1
    with bone(f'foot_{s}'):
        verts, faces, bands = loft(rings[:ankle_ring + 1])
        part(f'foot-{side}', verts, faces, [M['boots'], M['sole']], [1 if b == 0 else 0 for b in bands],
             inside=lambda c: axis(c.z))
    with bone(f'shin_{s}'):
        verts, faces, _ = loft(rings[ankle_ring:])
        part(f'boot-{side}', verts, faces, M['boots'], inside=lambda c: axis(c.z))
        verts, faces, _ = loft([around(z, r, 30) for z, r in CUFF])
        part(f'cuff-{side}', verts, faces, M['leather'], inside=lambda c: axis(c.z))
    with bone(f'thigh_{s}'):
        tube(f'leg-{side}', hip, axis(0.3), [(0, 0.1), (1, 0.075)], M['tunic'])
    joint(f'hip_{s}', hip)
    joint(f'knee_{s}', axis(KNEE_Z) + KNEE_AHEAD * (turn @ V(0, -1, 0)))
    joint(f'ankle_{s}', ankle)
    joint(f'toe_{s}', at + turn @ V(0, -0.15, 0.03))


def legs():
    leg('right', R_HIP, R_ANKLE, R_YAW)
    leg('left', L_HIP, L_ANKLE, L_YAW)


N_SKIRT = 13
SKIRT = [
    (0.745, 0.196, 0.146, -0.004, 4, 0.0),
    (0.62, 0.22, 0.17, 0.0, 5, 0.006),
    (0.505, 0.243, 0.2, 0.005, 8, 0.012),
    (0.40, 0.262, 0.228, 0.01, 13, 0.018),
]
SKIRT_RIDGE = 0.014
TUNIC_HEM = [(0.07, -0.024, -0.03, 9), (-0.03, -0.01, -0.012, 13)]
DAG = 0.045
BELT = [(0.705, 0.2, 0.15, -0.004), (0.765, 0.206, 0.154, -0.004)]
BUCKLE = V(0, -0.152, 0.735)
CHEST = [
    (0.73, 0.19, 0.142, -0.004),
    (0.885, 0.237, 0.163, -0.008),
    (0.955, 0.184, 0.124, 0.0),
    (1.0, 0.08, 0.074, 0.01),
]
PELVIS, WAIST = V(0, 0.0, 0.64), V(0, -0.004, 0.735)
SCALE_ROWS = [(0.874, 5), (0.842, 6), (0.81, 5)]
SCALE_PITCH, SCALE_LONG = 0.046, 0.04


def skirt_ring(z, rx, ry, cy, gap, fold, ridge=0.0):
    ring = []
    for i in range(N_SKIRT):
        a = math.radians(-90 + gap + (360 - 2 * gap) * i / (N_SKIRT - 1))
        k = 1 + (fold / ry if i % 2 else 0)
        ring.append(V(k * rx * math.cos(a), cy + k * ry * math.sin(a), z - (ridge if i % 2 else 0)))
    return ring


def torso(skirt=SKIRT):
    with bone('hips'):
        rings = [skirt_ring(*level, ridge=SKIRT_RIDGE if k == len(skirt) - 1 else 0.0)
                 for k, level in enumerate(skirt)]
        verts, faces, _ = loft(rings, closed=False)
        part('skirt', verts, faces, M['mail'], inside=lambda c: V(0, 0, c.z))
        tunic_hem(skirt[-1])
        rings = [ellipse(0, cy, z, rx, ry, 12, 15) for z, rx, ry, cy in BELT]
        verts, faces, _ = loft(rings)
        part('belt', verts, faces, M['leather'], inside=lambda c: V(0, 0, c.z))
        box('buckle', BUCKLE, [V(0, -1, 0), V(1, 0, 0), V(0, 0, 1)], (0.014, 0.036, 0.032), M['trim'], 0.75)
        tongue = [V(0.03, -0.156, 0.722), V(0.052, -0.153, 0.722), V(0.05, -0.152, 0.655), V(0.036, -0.154, 0.645)]
        part('belt-end', tongue, [(0, 1, 2, 3)], M['leather'], outward=V(0, -1, 0))

    rings = [ellipse(0, cy, z, rx, ry, 12, 15) for z, rx, ry, cy in CHEST]
    verts, faces, _ = loft(rings)
    with bone('spine'):
        part('chest', verts, faces, M['mail'], inside=lambda c: V(0, 0, c.z))
        scales(rings)
    joint('pelvis', PELVIS)
    joint('waist', WAIST)


def tunic_hem(hem):
    z, rx, ry, cy, _, _ = hem
    rings = [skirt_ring(z + dz, rx + drx, ry + dry, cy, gap, 0.0) for dz, drx, dry, gap in TUNIC_HEM]
    verts, faces, _ = loft(rings, closed=False)
    bottom = rings[-1]
    start = len(bottom)
    for i in range(N_SKIRT - 1):
        mid = (bottom[i] + bottom[i + 1]) / 2
        out = V(mid.x, mid.y - cy, 0).normalized()
        verts.append(mid + 0.012 * out - V(0, 0, DAG * (0.8 + 0.2 * (i % 3) / 2)))
        faces.append((start + i, start + i + 1, len(verts) - 1))
    part('tunic', verts, faces, M['tunic'], inside=lambda c: V(0, 0, c.z))


def front_triangles(rings):
    triangles = []
    for lo, hi in zip(rings, rings[1:]):
        n = len(lo)
        for i in range(n):
            j = (i + 1) % n
            if lo[i].y < -0.04 and lo[j].y < -0.04:
                triangles += [(lo[i], lo[j], hi[j]), (lo[i], hi[j], hi[i])]
    return triangles


def surface_point(triangles, x, z, lift):
    for a, b, c in triangles:
        det = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z)
        if abs(det) < 1e-9:
            continue
        u = ((x - a.x) * (c.z - a.z) - (c.x - a.x) * (z - a.z)) / det
        v = ((b.x - a.x) * (z - a.z) - (x - a.x) * (b.z - a.z)) / det
        if u >= -1e-6 and v >= -1e-6 and u + v <= 1 + 1e-6:
            p = a + u * (b - a) + v * (c - a)
            normal = (b - a).cross(c - a).normalized()
            if normal.y > 0:
                normal = -normal
            return p + lift * normal
    raise ValueError(f'nothing in front at ({x}, {z})')


def scales(rings):
    triangles = front_triangles(rings)
    for row, (top, count) in enumerate(SCALE_ROWS):
        for k in range(count):
            x = (k - (count - 1) / 2) * SCALE_PITCH
            left = surface_point(triangles, x - SCALE_PITCH / 2, top, 0.003)
            right = surface_point(triangles, x + SCALE_PITCH / 2, top, 0.003)
            middle = surface_point(triangles, x, top, 0.006)
            tip = surface_point(triangles, x, top - SCALE_LONG, 0.011)
            part(f'scale-{row}-{k}', [left, middle, right, tip], [(0, 1, 3), (1, 2, 3)], M['mail'],
                 outward=V(0, -1, 0))


NECK = V(0, 0.01, 1.03)
HEAD = [
    (0.995, [(0, -0.062), (0.035, -0.058), (0.06, -0.04), (0.076, -0.008), (0.076, 0.03), (0.056, 0.064),
             (0, 0.078)]),
    (1.045, [(0, -0.126), (0.04, -0.116), (0.08, -0.084), (0.104, -0.03), (0.102, 0.04), (0.072, 0.084),
             (0, 0.096)]),
    (1.104, [(0, -0.134), (0.042, -0.128), (0.088, -0.1), (0.12, -0.03), (0.12, 0.05), (0.09, 0.096), (0, 0.11)]),
    (1.15, [(0, -0.13), (0.042, -0.128), (0.098, -0.108), (0.128, -0.034), (0.128, 0.052), (0.1, 0.1),
            (0, 0.118)]),
    (1.192, [(0, -0.128), (0.042, -0.11), (0.092, -0.104), (0.13, -0.03), (0.13, 0.056), (0.103, 0.104),
             (0, 0.122)]),
    (1.226, [(0, -0.136), (0.046, -0.134), (0.094, -0.112), (0.13, -0.026), (0.13, 0.058), (0.104, 0.105),
             (0, 0.124)]),
    (1.272, [(0, -0.122), (0.046, -0.117), (0.088, -0.098), (0.125, -0.02), (0.125, 0.06), (0.1, 0.1), (0, 0.12)]),
]
SKIN_COLUMNS = [set(), set(), {0, 1, 10, 11}, {0, 1, 2, 9, 10, 11}, {0, 1, 2, 9, 10, 11}, {0, 1, 10, 11}]


def head_ring(z, half):
    left = [V(x, y, z) for x, y in half]
    return left + [mirror(p) for p in reversed(left[1:-1])]


def head_rings():
    return [head_ring(z, half) for z, half in HEAD]


def head(tail=None):
    with bone('head'):
        skull()
        face()
        beard()
        helm()
        crest()
        if tail is not None:
            tail()
    joint('neck', NECK)
    joint('crown', HELM_TOP)


def skull():
    rings = head_rings()
    n = len(rings[0])
    verts, faces, bands = loft(rings)
    face_mats = [0 if k % n in SKIN_COLUMNS[b] else 1 for k, b in enumerate(bands)]
    part('head', verts, faces, [M['skin'], M['hair']], face_mats, inside=V(0, 0.0, 1.15))


def face_triangles():
    rings = head_rings()
    triangles = []
    for lo, hi in zip(rings, rings[1:]):
        for a, b in ((11, 0), (0, 1), (10, 11), (1, 2), (9, 10), (2, 3)):
            triangles += [(lo[a], lo[b], hi[b]), (lo[a], hi[b], hi[a])]
    return triangles


def on_face(triangles, x, z, lift):
    return V(x, on_surface(triangles, x, z) - lift, z)


def face():
    top, bridge, tip = V(0, -0.131, 1.212), V(0, -0.15, 1.176), V(0, -0.168, 1.142)
    under = V(0, -0.143, 1.129)
    wing, cheek = V(0.026, -0.133, 1.134), V(0.016, -0.13, 1.19)
    verts = [top, bridge, tip, under, wing, cheek, mirror(wing), mirror(cheek)]
    faces = [(0, 5, 1), (5, 4, 1), (1, 4, 2), (4, 3, 2), (0, 1, 7), (7, 1, 6), (1, 2, 6), (6, 2, 3)]
    part('nose', verts, faces, M['skin'], inside=V(0, -0.09, 1.16))

    triangles = face_triangles()
    for s in (-1, 1):
        corners = [(s * 0.028, 1.19), (s * 0.052, 1.2), (s * 0.078, 1.193), (s * 0.052, 1.184)]
        part(f'eye-{s}', [on_face(triangles, x, z, 0.003) for x, z in corners], [(0, 1, 2, 3)], M['eyes'],
             outward=V(0, -1, 0))
        brow = [(s * 0.014, 1.212), (s * 0.052, 1.224), (s * 0.094, 1.221), (s * 0.09, 1.208), (s * 0.052, 1.209),
                (s * 0.018, 1.201)]
        verts = [on_face(triangles, x, z, 0.007 if k in (0, 1, 2) else 0.003) for k, (x, z) in enumerate(brow)]
        part(f'brow-{s}', verts, [(0, 1, 4, 5), (1, 2, 3, 4)], M['hair'], outward=V(0, -1, 0.3))

    lips = [(-0.024, 1.083), (0.0, 1.086), (0.024, 1.083), (0.018, 1.077), (0.0, 1.079), (-0.018, 1.077)]
    part('mouth', [on_face(triangles, x, z, 0.004) for x, z in lips], [(0, 1, 4, 5), (1, 2, 3, 4)], M['eyes'],
         outward=V(0, -1, 0))

    tache = [(0.0, 1.113, 0.01), (0.026, 1.11, 0.01), (0.05, 1.092, 0.009), (0.058, 1.064, 0.008),
             (0.04, 1.088, 0.013), (0.0, 1.098, 0.013)]
    verts = [on_face(triangles, x, z, lift) for x, z, lift in tache]
    verts += [mirror(p) for p in verts[1:5]]
    faces = [(0, 1, 4, 5), (1, 2, 4), (2, 3, 4), (0, 5, 9, 6), (6, 9, 7), (7, 9, 8)]
    part('moustache', verts, faces, M['hair'], outward=V(0, -1, 0))


BEARD = [
    [(0.12, -0.034, 1.17), (0.112, -0.086, 1.128), (0.08, -0.128, 1.09), (0.042, -0.145, 1.074),
     (0.0, -0.148, 1.07)],
    [(0.128, -0.024, 1.09), (0.116, -0.094, 1.05), (0.084, -0.142, 1.02), (0.044, -0.163, 1.004),
     (0.0, -0.168, 1.0)],
    [(0.108, 0.0, 1.03), (0.098, -0.08, 0.99), (0.07, -0.134, 0.962), (0.036, -0.162, 0.948),
     (0.0, -0.17, 0.944)],
]
BEARD_RIDGE = 0.008
BEARD_TIPS = [(0, 0.03), (1, 0.05), (2, 0.04), (3, 0.06), (4, 0.06), (5, 0.04), (6, 0.05), (7, 0.03)]


def beard():
    rings = []
    for k, row in enumerate(BEARD):
        left = [V(*p) for p in row]
        ring = [mirror(p) for p in left] + left[-2::-1]
        if k:
            ring = [p + (BEARD_RIDGE if i % 2 else 0.0) * V(p.x, p.y + 0.02, 0).normalized()
                    for i, p in enumerate(ring)]
        rings.append(ring)
    verts, faces, _ = loft(rings, closed=False)
    bottom = (len(rings) - 1) * len(rings[0])
    for i, drop in BEARD_TIPS:
        a, b = verts[bottom + i], verts[bottom + i + 1]
        verts.append((a + b) / 2 + V(0, -0.006, -drop))
        faces.append((bottom + i, bottom + i + 1, len(verts) - 1))
    part('beard', verts, faces, M['hair'], inside=V(0, -0.03, 1.1))


N_HELM = 12
HELM = [
    (1.224, 1.23, 1.238, 0.153, 0.0),
    (1.274, 1.278, 1.284, 0.155, 0.0),
    (1.28, 1.284, 1.29, 0.147, 0.0),
    (1.355, 1.355, 1.36, 0.134, 0.012),
    (1.408, 1.408, 1.408, 0.088, 0.01),
]
HELM_BANDS = [1, 1, 0, 0]
HELM_TOP = V(0, 0, 1.434)
CHEEK_GUARD = [
    (V(0.153, 0.062, 1.236), V(0.151, -0.082, 1.238)),
    (V(0.147, 0.05, 1.17), V(0.143, -0.09, 1.166)),
    (V(0.136, 0.028, 1.112), V(0.13, -0.058, 1.1)),
]
CHEEK_THICK = 0.01
NASAL = [(1.256, 0.017, -0.158), (1.2, 0.013, -0.166), (1.162, 0.018, -0.176)]
NASAL_RIDGE = 0.007
NECK_GUARD = [math.radians(a) for a in (18, 42, 66, 90, 114, 138, 162)]


def helm_ring(z_side, z_back, z_front, r, ridge):
    ring = []
    for i in range(N_HELM):
        a = math.tau * i / N_HELM
        back, front = max(0.0, math.sin(a)) ** 2, max(0.0, -math.sin(a)) ** 2
        z = z_side + (z_back - z_side) * back + (z_front - z_side) * front
        k = r + (ridge if i in (3, 9) else 0.0)
        ring.append(V(k * math.cos(a), k * math.sin(a), z))
    return ring


def helm():
    rings = [helm_ring(*level) for level in HELM]
    verts, faces, bands = loft(rings)
    face_mats = [HELM_BANDS[b] for b in bands]
    apex, last = len(verts), (len(rings) - 1) * N_HELM
    verts.append(HELM_TOP)
    faces += [(last + i, last + (i + 1) % N_HELM, apex) for i in range(N_HELM)]
    face_mats += [0] * N_HELM
    part('helm', verts, faces, [M['steel'], M['trim']], face_mats, inside=V(0, 0, 1.3))
    cheek_guards()
    nasal()
    neck_guard()


def cheek_guards():
    for s in (-1, 1):
        outer = [mirrored(p, s) for row in CHEEK_GUARD for p in row]
        inner = [p - V(s * CHEEK_THICK, 0, 0) for p in outer]
        verts = outer + inner
        faces = wind(verts, [(0, 1, 3, 2), (2, 3, 5, 4)], outward=V(s, 0, 0))
        faces += wind(verts, [(6, 7, 9, 8), (8, 9, 11, 10)], outward=V(-s, 0, 0))
        faces += wind(verts, [(1, 7, 9, 3), (3, 9, 11, 5)], outward=V(0, -1, 0))
        faces += wind(verts, [(0, 2, 8, 6), (2, 4, 10, 8)], outward=V(0, 1, 0))
        faces += wind(verts, [(4, 5, 11, 10)], outward=V(0, 0, -1))
        part(f'cheek-guard-{s}', verts, faces, M['steel'])


def nasal():
    rows = [[V(-half, y, z), V(0, y - NASAL_RIDGE, z), V(half, y, z)] for z, half, y in NASAL]
    verts, faces, _ = loft(rows, closed=False)
    part('nasal', verts, faces, M['steel'], outward=V(0, -1, 0))


def neck_guard():
    brim = [V(0.152 * math.cos(a), 0.152 * math.sin(a), 1.232) for a in NECK_GUARD]
    flare = [V(0.168 * math.cos(a), 0.178 * math.sin(a), 1.176 - 0.008 * (k % 2)) for k, a in enumerate(NECK_GUARD)]
    verts, faces, _ = loft([brim, flare], closed=False)
    part('neck-guard', verts, faces, M['steel'], inside=V(0, 0, 1.25))


CREST_CENTRE = V(0, 0, 1.3)
CREST_STATIONS = [
    (V(0, -0.138, 1.35), 0.03, 0.024, 0.006),
    (V(0, -0.102, 1.396), 0.056, 0.036, 0.01),
    (V(0, -0.052, 1.424), 0.07, 0.044, 0.012),
    (V(0, 0.0, 1.434), 0.08, 0.048, 0.014),
    (V(0, 0.052, 1.424), 0.074, 0.048, 0.014),
    (V(0, 0.102, 1.396), 0.07, 0.044, 0.012),
    (V(0, 0.138, 1.346), 0.056, 0.038, 0.01),
]
CREST_BASE = 0.02


def crest_ring(p, h, splay, ridge, k):
    out = (p - CREST_CENTRE).normalized()
    b = p - 0.008 * out
    t = p + h * (1.0 if k % 2 else 0.9) * out
    shoulder = p + 0.6 * h * out
    return [b + V(CREST_BASE, 0, 0), shoulder + V(splay, 0, 0), t + ridge * out + V(0.3 * splay, 0, 0),
            t + ridge * out - V(0.3 * splay, 0, 0), shoulder - V(splay, 0, 0), b - V(CREST_BASE, 0, 0)]


def crest():
    rings = [crest_ring(*station, k) for k, station in enumerate(CREST_STATIONS)]
    inner = [p - 0.03 * (p - CREST_CENTRE).normalized() for p, _, _, _ in CREST_STATIONS]
    verts, faces, _ = loft(rings, closed=False)
    faces = wind(verts, faces, inside=nearest_on_polyline(inner))
    first, last = CREST_STATIONS[0][0], CREST_STATIONS[-1][0]
    end = (len(rings) - 1) * 6
    cap = [(0, 1, 2), (0, 2, 3), (0, 3, 5), (3, 4, 5)]
    faces += wind(verts, cap, outward=first - CREST_STATIONS[1][0])
    faces += wind(verts, [tuple(end + i for i in f) for f in cap], outward=last - CREST_STATIONS[-2][0])
    part('crest', verts, faces, M['crest'])


N_MANTLE = 13
MANTLE = [
    (0.868, 0.312, 0.212, 0.008, 16, 0.018, 0.012),
    (0.932, 0.322, 0.222, 0.008, 14, 0.0, 0.014),
    (0.988, 0.25, 0.18, 0.01, 13, 0.0, 0.02),
    (1.012, 0.114, 0.102, 0.012, 20, 0.0, 0.05),
]
BROOCH = 0.45


def mantle_ring(z, rx, ry, cy, gap, fold, rise):
    ring = []
    for i in range(N_MANTLE):
        a = math.radians(-90 + gap + (360 - 2 * gap) * i / (N_MANTLE - 1))
        k = 1 + (fold / ry if i % 2 else 0)
        lift = rise * (1 + math.sin(a)) / 2 - (0.016 if fold and i % 2 else 0)
        ring.append(V(k * rx * math.cos(a), cy + k * ry * math.sin(a), z + lift))
    return ring


def mantle():
    with bone('spine'):
        rings = [mantle_ring(*level) for level in MANTLE]
        verts, faces, _ = loft(rings, closed=False)
        cloth = part('mantle', verts, faces, M['team'], inside=V(0, 0.01, 0.88))
        for s, i in ((1, 3), (-1, 9)):
            top, edge = rings[2][i], rings[1][i]
            normal = V(s * (top.z - edge.z), 0, abs(edge.x - top.x)).normalized()
            at = top.lerp(edge, BROOCH)
            cone(f'brooch-{s}', at - 0.004 * normal, at + 0.018 * normal, 0.032, M['trim'], n=8, back=None)
    return cloth


N_CAPE = 13
CAPE = [
    (0.935, 0.935, 0.282, 0.19, 0.02, 26, 0.0),
    (0.835, 0.85, 0.288, 0.205, 0.02, 21, 0.014),
    (0.735, 0.758, 0.294, 0.224, 0.025, 16, 0.026),
    (0.63, 0.665, 0.30, 0.244, 0.03, 12, 0.04),
]


def cape(levels=CAPE):
    with bone('cape'):
        rings = []
        for k, (middle, edge, rx, ry, cy, spread, fold) in enumerate(levels):
            ring = []
            for i in range(N_CAPE):
                a = math.radians(spread + (180 - 2 * spread) * i / (N_CAPE - 1))
                ridge = i % 2
                r = 1 + (fold / ry if ridge else -0.35 * fold / ry)
                z = edge + (middle - edge) * math.sin(a) ** 2
                if k == len(levels) - 1:
                    z -= 0.014 if ridge else -0.004
                ring.append(V(r * rx * math.cos(a), cy + r * ry * math.sin(a), z))
            rings.append(ring)
        verts, faces, _ = loft(rings, closed=False)
        cloth = part('cape', verts, faces, M['team'], inside=lambda c: V(0, 0.0, c.z))
    joint('cape_top', V(0, 0.19, 0.935))
    joint('cape_hem', V(0, 0.27, 0.63))
    return cloth


N_HAIR = 13
HAIR_FALL = (96, [
    (1.236, 0.14, 0.14, 0.0, 0.0, 0.0, 0.0),
    (1.12, 0.154, 0.176, 0.03, 0.012, 0.0, 0.03),
    (0.95, 0.15, 0.228, 0.03, 0.016, 0.05, 0.13),
])
HAIR_OVER = (112, [
    (1.24, 0.146, 0.146, 0.0, 0.0, 0.0, 0.0),
    (1.075, 0.16, 0.196, 0.03, 0.014, 0.045, 0.05),
])
HAIR_GAP = 0.012
LOCKS = [
    (V(0.142, 0.06, 1.2), V(0.168, 0.1, 1.06), 0.022, V(0.9, 0.3, 0.2), 0.012),
]


def hair_ring(z, rx, ry, cy, ridge, ragged, rise, start, last):
    ring = []
    for i in range(N_HAIR):
        phi = math.radians(start + (360 - 2 * start) * i / (N_HAIR - 1))
        out = 1 + (ridge / rx if i % 2 else -0.3 * ridge / rx)
        tip = (ragged * (0.6 + 0.4 * ((i * 7) % 5) / 4) if i % 2 else -0.25 * ragged) if last else 0.0
        lift = rise * max(0.0, math.sin(phi)) ** 2
        ring.append(V(out * rx * math.sin(phi), cy - out * ry * math.cos(phi), z - tip + lift))
    return ring


def hair_layer(name, spec, tree):
    start, levels = spec
    rings = [hair_ring(*level, start, k == len(levels) - 1) for k, level in enumerate(levels)]
    rings = [rings[0]] + [[clear_of(tree, p, HAIR_GAP) for p in ring] for ring in rings[1:]]
    verts, faces, _ = loft(rings, closed=False)
    return part(name, verts, faces, M['hair'], inside=lambda c: V(0, 0.0, min(c.z, 1.2)))


def hair(beneath):
    with bone('spine'):
        fall = hair_layer('hair-fall', HAIR_FALL, surface_tree(beneath))
        hair_layer('hair-over', HAIR_OVER, surface_tree(beneath + [fall]))
        for s in (-1, 1):
            for k, (root, tip, width, out, bulge) in enumerate(LOCKS):
                strand(f'lock-{s}-{k}', mirrored(root, s), mirrored(tip, s), width, mirrored(out, s), M['hair'],
                       bulge=bulge)
        braids()


BRAID = [V(0.13, -0.03, 1.15), V(0.152, -0.09, 1.07), V(0.168, -0.155, 0.99), V(0.176, -0.2, 0.92),
         V(0.178, -0.216, 0.875)]
BRAID_LOBES, BRAID_OVERLAP = 4, 0.035
BRAID_WIDTH, BRAID_DEPTH, BRAID_TWIST = 0.032, 0.024, 22
BRAID_TIE = (0.034, 0.021)
BRAID_TIP = V(0.18, -0.232, 0.81)


def along_path(points, t):
    lengths = [(b - a).length for a, b in zip(points, points[1:])]
    goal = min(max(t, 0.0), 1.0) * sum(lengths)
    for a, b, length in zip(points, points[1:], lengths):
        if goal <= length:
            return a.lerp(b, goal / length)
        goal -= length
    return points[-1].copy()


def lobe(name, a, b, s, tilt):
    centre, along = (a + b) / 2, (b - a).normalized()
    side = V(s, 0, 0) - V(s, 0, 0).dot(along) * along
    side.normalize()
    deep = along.cross(side)
    twist = Matrix.Rotation(math.radians(tilt), 3, deep)
    along, side = twist @ along, twist @ side
    half = (b - a).length / 2
    verts = [centre - half * along, centre + half * along, centre + BRAID_WIDTH * side, centre + BRAID_DEPTH * deep,
             centre - BRAID_WIDTH * side, centre - BRAID_DEPTH * deep]
    faces = [(0, 2, 3), (0, 3, 4), (0, 4, 5), (0, 5, 2), (1, 3, 2), (1, 4, 3), (1, 5, 4), (1, 2, 5)]
    part(name, verts, faces, M['hair'], inside=centre)


def braids():
    for s in (-1, 1):
        points = [mirrored(p, s) for p in BRAID]
        for k in range(BRAID_LOBES):
            a = along_path(points, k / BRAID_LOBES - BRAID_OVERLAP)
            b = along_path(points, (k + 1) / BRAID_LOBES + BRAID_OVERLAP)
            lobe(f'braid-{s}-{k}', a, b, s, BRAID_TWIST if k % 2 else -BRAID_TWIST)
        length, r = BRAID_TIE
        at = points[-1]
        below = at + (at - points[-2]).normalized() * length
        tube(f'braid-tie-{s}', at - 0.3 * length * (at - points[-2]).normalized(), below, [(0, r), (1, r * 0.9)],
             M['leather'], n=4, phase=45)
        cone(f'braid-tip-{s}', below, mirrored(BRAID_TIP, s), 0.022, M['hair'], n=4, phase=45 * s, back=None)


R_SHOULDER, R_ELBOW = V(-0.225, 0.01, 0.905), V(-0.335, 0.05, 0.72)
R_FIST = V(-0.392, -0.1, 0.95)
L_SHOULDER, L_ELBOW = V(0.225, 0.01, 0.905), V(0.315, 0.0, 0.715)
SLEEVE = [(-0.04, 0.086), (1.1, 0.07)]
FOREARM = [(-0.15, 0.064), (0.32, 0.068)]
BRACER = [(0.28, 0.071), (0.38, 0.075), (1.02, 0.065)]
FIST = [(-0.05, -0.05), (0.028, -0.056), (0.054, -0.024), (0.05, 0.042), (0.018, 0.056), (-0.05, 0.05)]
FIST_HALF = 0.057


def arm(side, shoulder, elbow, fist, grip):
    s = side[0]
    wrist = fist + (elbow - fist).normalized() * 0.046
    with bone(f'upper_arm_{s}'):
        tube(f'sleeve-{side}', shoulder, elbow, SLEEVE, M['mail'], n=8, phase=22.5)
    with bone(f'forearm_{s}'):
        tube(f'forearm-{side}', elbow, wrist, FOREARM, M['tunic'])
        tube(f'bracer-{side}', elbow, wrist, BRACER, [M['strap'], M['leather']], [0, 1], phase=30)
    with bone(f'hand_{s}'):
        hand(side, fist, grip, wrist - elbow)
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
    rings = [[fist + h * along + a * ahead + p * palm for a, p in FIST] for h in (-FIST_HALF, FIST_HALF)]
    verts, faces, _ = loft(rings)
    faces += [(0, 1, 2, 3, 4, 5), (6, 7, 8, 9, 10, 11)]
    part(f'fist-{side}', verts, faces, M['skin'], inside=fist)
    base = fist - 0.032 * ahead + 0.048 * palm + 0.03 * along
    end = fist + 0.036 * ahead + 0.058 * palm + 0.044 * along
    way = (end - base).normalized()
    box(f'thumb-{side}', base.lerp(end, 0.5), [way, along, palm], ((end - base).length / 2, 0.015, 0.014), M['skin'],
        0.75)


SHIELD_CENTRE = V(0.235, -0.3, 0.78)
SHIELD_TURN = Matrix.Rotation(math.radians(16), 3, 'Z') @ Matrix.Rotation(math.radians(-8), 3, 'X')
SHIELD_SIDES = 12
SHIELD_PROFILE = [
    (0.288, 0.012),
    (0.276, -0.04),
    (0.252, -0.034),
    (0.084, -0.046),
    (0.07, -0.054),
    (0.05, -0.09),
]
SHIELD_BANDS = ['rim', 'rim', 'team', 'trim', 'trim']
SHIELD_FACE = (2, 3)
BOSS = -0.108
SUN_RAYS = 8


def shield():
    with bone('hand_l'):
        board()
    fist = SHIELD_CENTRE + SHIELD_TURN @ V(0, 0.055, 0)
    top = SHIELD_CENTRE + SHIELD_TURN @ V(0, 0, SHIELD_PROFILE[0][0])
    hold('l', fist, top, top + SHIELD_TURN @ V(0, -0.1, 0))
    arm('left', L_SHOULDER, L_ELBOW, fist, SHIELD_TURN @ V(0, 0, 1))


def board():
    n = SHIELD_SIDES

    def ring(r, y):
        angles = (math.tau * (i + 0.5) / n for i in range(n))
        return [V(r * math.cos(a), y, r * math.sin(a)) for a in angles]

    rings = [ring(r, y) for r, y in SHIELD_PROFILE]
    verts, faces, bands = loft(rings)
    mats = []
    for name in ('team', 'rim', 'trim', 'wood'):
        if M[name] not in mats:
            mats.append(M[name])
    slot = {name: mats.index(M[name]) for name in ('team', 'rim', 'trim', 'wood')}
    face_mats = [slot[SHIELD_BANDS[b]] for b in bands]
    apex, last = len(verts), (len(SHIELD_PROFILE) - 1) * n
    verts.append(V(0, BOSS, 0))
    faces += [(last + i, last + (i + 1) % n, apex) for i in range(n)]
    face_mats += [slot['trim']] * n
    faces.append(tuple(reversed(range(n))))
    face_mats.append(slot['wood'])
    if newell([verts[i] for i in faces[-2]]).y > 0:
        faces = [tuple(reversed(f)) for f in faces]
    placed = [SHIELD_CENTRE + SHIELD_TURN @ v for v in verts]
    part('shield', placed, faces, mats, face_mats)
    sun(rings)


def sun(rings):
    n = SHIELD_SIDES
    outer, inner = (rings[k] for k in SHIELD_FACE)
    plane = []
    for i in range(n):
        j = (i + 1) % n
        a, b, c, d = outer[i], outer[j], inner[j], inner[i]
        plane += [(a, b, c), (a, c, d)]

    def on_face(r, degrees, lift):
        a = math.radians(degrees)
        x, z = r * math.cos(a), r * math.sin(a)
        return V(x, on_surface(plane, x, z) - lift, z)

    verts, faces = [], []
    for k in range(2 * SUN_RAYS):
        a = 90 + 180 * k / SUN_RAYS
        spread, reach = (10, 0.228) if k % 2 == 0 else (6, 0.168)
        base = len(verts)
        verts += [on_face(0.09, a - spread, 0.004), on_face(0.092, a, 0.009), on_face(0.09, a + spread, 0.004),
                  on_face(reach, a, 0.004)]
        faces += [(base, base + 1, base + 3), (base + 1, base + 2, base + 3)]
    placed = [SHIELD_CENTRE + SHIELD_TURN @ v for v in verts]
    flat('sun', placed, faces, M['gilt'], SHIELD_TURN @ V(0, -1, 0))


SPEAR_BUTT = V(-0.40, -0.035, 0.0)
SPEAR_LENGTH = 1.6
SPEAR_POINT = 0.33
SOCKET, SOCKET_LONG = [(0.0, 0.024), (1.0, 0.019)], 0.075
BLADE = [(0.075, 0.018, 0.007, 0.014), (0.15, 0.056, 0.014, 0.013), (0.25, 0.034, 0.008, 0.008)]


def spear(fist):
    with bone('hand_r'):
        point, flat_ = spear_parts(fist)
    hold('r', fist, point, point + 0.1 * flat_)
    arm('right', LEANING @ R_SHOULDER, LEANING @ R_ELBOW, fist, (fist - SPEAR_BUTT).normalized())


def spear_parts(fist):
    along = (fist - SPEAR_BUTT).normalized()
    top = SPEAR_BUTT + SPEAR_LENGTH * along
    tube('shaft', SPEAR_BUTT + 0.06 * along, top, [(0, 0.02), (1, 0.018)], M['wood'])
    cone('shoe', SPEAR_BUTT + 0.075 * along, SPEAR_BUTT, 0.025, M['steel'], n=4, phase=45)
    tube('socket', top - 0.01 * along, top + SOCKET_LONG * along, SOCKET, M['trim'], n=6, phase=30)
    u, v = frame(along)
    return spearhead(top, along, u, v), u


def spearhead(top, along, u, v):
    rings = []
    for t, wide, flat_, thick in BLADE:
        c = top + t * along
        rings.append([c + wide * u, c + flat_ * u + thick * v, c - flat_ * u + thick * v, c - wide * u,
                      c - flat_ * u - thick * v, c + flat_ * u - thick * v])
    verts, faces, _ = loft(rings)
    face_mats = [1 if k % 6 in (1, 4) else 0 for k in range(len(faces))]
    point, last = top + SPEAR_POINT * along, (len(rings) - 1) * 6
    verts.append(point)
    faces += [(last + i, last + (i + 1) % 6, len(verts) - 1) for i in range(6)]
    face_mats += [0] * 6
    faces += [tuple(range(6))]
    face_mats += [0]
    faces = wind(verts, faces, inside=nearest_on_polyline([top - 0.01 * along, point]))
    part('spearhead', verts, faces, [M['steel'], M['fuller']], face_mats)
    return point


CLIPS = fit({
    'move': ('run', {'heavy': 0.3, 'lean': 10.0, 'off': 'high'}),
    'attack': ('thrust', {'guard': True, 'rise': 55.0, 'out': 35.0, 'wide': 0.15}),
    'cast': ('brace', {}),
    'stun': ('dazed', {}),
    'death': ('knees', {'slump': 0.6}),
}, pole='r', free=('attack',), between=True)


def build(spaulders=None, dress=None, tail=None, skirt=SKIRT, cloak=CAPE):
    reset()
    make_materials()
    if dress is not None:
        dress()
    legs()
    fixed = set(bpy.context.scene.objects)
    torso(skirt)
    head(tail)
    beneath = [mantle(), cape(cloak), bpy.data.objects['chest']]
    hair(beneath)
    shield()
    if spaulders is not None:
        spaulders()
    for obj in bpy.context.scene.objects:
        if obj not in fixed:
            obj.data.transform(LEANING)
    spear(LEANING @ R_FIST)
    return Rig(bones={'cape': ('spine', 'cape_top', 'cape_hem')}, clips=CLIPS)


def main():
    finish('hama', rig=build())


if __name__ == '__main__':
    main()
