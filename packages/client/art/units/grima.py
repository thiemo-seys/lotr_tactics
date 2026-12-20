import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from clips import Body, Keys, fit, frames_for, robed, timed
from kit import (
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
    nearest_on_line,
    on_surface,
    part,
    reset,
    segment,
    stoop,
    strand,
    team_material,
    trim_material,
    tube,
)
from rig import Clip, Rig, joint

ROBE = 0x2C2A29
HAIR = 0x161514
STREAK = 0x161514
SKIN = 0xD9C6B4
LEATHER = 0x231F1C
LINING = 0x1B1A19
LIPS = 0x8A6E6A

M = {}

SCALE = 0.95


def make_materials():
    M.update(
        team=team_material(),
        robe=material('robe', ROBE, roughness=0.9),
        lining=material('lining', LINING, roughness=0.95),
        hair=material('hair', HAIR, roughness=0.9),
        streak=material('streak', STREAK, roughness=0.9),
        skin=material('skin', SKIN, roughness=0.85),
        lips=material('lips', LIPS, roughness=0.8),
        eyes=material('eyes', EYES, roughness=0.6),
        leather=material('leather', LEATHER, roughness=0.8),
        steel=material('steel', STEEL, roughness=0.45, metallic=0.1),
        trim=trim_material(),
    )


def half_ring(z, half):
    left = [V(x, y, z) for x, y in half]
    return left + [mirror(p) for p in reversed(left[1:-1])]


def front_triangles(rings, closed=True):
    verts, faces, _ = loft(rings, closed)
    triangles = []
    for a, b, c, d in faces:
        for t in ((verts[a], verts[b], verts[c]), (verts[a], verts[c], verts[d])):
            facing = (t[1] - t[0]).cross(t[2] - t[0])
            if (t[0] + t[1] + t[2]).y < 0 and abs(facing.y) > 0.2 * facing.length:
                triangles.append(t)
    return triangles


SHOES = [(V(-0.085, -0.13, 0), -10), (V(0.09, -0.12, 0), 12)]
HIP_X, HIP_Z, KNEE_AHEAD = 0.09, 0.68, 0.025
SHOE = [
    (0.0, [(0.0, -0.14), (0.03, -0.11), (0.048, -0.05), (0.044, 0.018), (0.0, 0.036)]),
    (0.024, [(0.0, -0.136), (0.034, -0.106), (0.052, -0.048), (0.047, 0.018), (0.0, 0.04)]),
    (0.068, [(0.0, -0.066), (0.03, -0.058), (0.042, -0.02), (0.04, 0.02), (0.0, 0.034)]),
]


def shoes():
    for k, (at, yaw) in enumerate(SHOES):
        s = 'r' if at.x < 0 else 'l'
        turn = Matrix.Rotation(math.radians(yaw), 3, 'Z')
        rings = [[at + turn @ p for p in half_ring(z, half)] for z, half in SHOE]
        n = len(rings[0])
        verts, faces, _ = loft(rings)
        faces += [tuple(range(n)), tuple(range(2 * n, 3 * n))]
        with bone(f'foot_{s}'):
            part(f'shoe-{k}', verts, faces, M['leather'], inside=at + turn @ V(0, -0.04, 0.03))
        ankle = at + turn @ V(0, -0.02, 0.06)
        hip = V(math.copysign(HIP_X, at.x), 0.0, HIP_Z)
        joint(f'hip_{s}', hip)
        joint(f'knee_{s}', hip.lerp(ankle, 0.5) + KNEE_AHEAD * (turn @ V(0, -1, 0)))
        joint(f'ankle_{s}', ankle)
        joint(f'toe_{s}', at + turn @ V(0, -0.12, 0.015))


N_ROBE = 20
HEM = [
    (0.0, 0.262, 0.24, 0.014, 0.036),
    (0.18, 0.238, 0.214, 0.01, 0.028),
    (0.40, 0.212, 0.188, 0.006, 0.018),
]
KNEES_INSIDE = (0.31, 0.212, 0.19, 0.007, 0.016)
SKIRT = [(0.56, 0.19, 0.164, 0.003, 0.01), (0.80, 0.166, 0.14, 0.0, 0.0)]
HEM_RAG, HEM_RISE = 0.016, 0.022
ROBE_TOP, ROBE_FOOT = V(0, 0.006, 0.40), V(0, 0.012, 0.0)


def folded(z, rx, ry, cy, fold, hem=False):
    ring = []
    for i in range(N_ROBE):
        a = math.tau * i / N_ROBE
        depth = fold * (0.35 + 0.65 * (1 + math.sin(a)) / 2)
        ridge = i % 2
        k = 1 + (depth / ry if ridge else -0.35 * depth / ry)
        lift = (0.0 if ridge else HEM_RAG) + HEM_RISE * max(0.0, -math.sin(a)) ** 3 if hem else 0.0
        ring.append(V(k * rx * math.cos(a), cy + k * ry * math.sin(a), z + lift))
    return ring


def skirt_rings():
    return [folded(*KNEES_INSIDE)] + [folded(*level) for level in SKIRT]


def robe():
    with bone('robe'):
        rings = [folded(*HEM[0], hem=True)] + [folded(*level) for level in HEM[1:]]
        verts, faces, _ = loft(rings)
        part('robe-hem', verts, faces, M['robe'], inside=lambda c: V(0, 0.01, c.z))
    with bone('hips'):
        verts, faces, _ = loft(skirt_rings())
        part('skirt', verts, faces, M['robe'], inside=lambda c: V(0, 0.01, c.z))
    joint('robe_top', ROBE_TOP)
    joint('robe_foot', ROBE_FOOT)


N_CHEST = 12
CHEST = [
    (0.79, 0.164, 0.138, 0.0, 0.0),
    (0.93, 0.19, 0.146, 0.004, 0.0),
    (1.03, 0.208, 0.15, 0.012, 0.022),
    (1.1, 0.17, 0.13, 0.022, 0.03),
    (1.165, 0.092, 0.08, 0.026, 0.006),
    (1.2, 0.064, 0.06, 0.022, 0.0),
]
N_BELT = 16
BELT = [(0.772, 0.178, 0.152, 0.0), (0.834, 0.182, 0.155, 0.0)]
BUCKLE = V(0, -0.157, 0.803)
PELVIS, WAIST = V(0, 0.0, 0.68), V(0, 0.09, 0.80)


def chest_ring(z, rx, ry, cy, hunch):
    ring = []
    for i in range(N_CHEST):
        a = math.radians(-90 + 360 * i / N_CHEST)
        ring.append(V(rx * math.cos(a), cy + ry * math.sin(a) + hunch * max(0.0, math.sin(a)) ** 2, z))
    return ring


def chest_rings():
    return [chest_ring(*level) for level in CHEST]


def belt_rings():
    return [ellipse(0, cy, z, rx, ry, N_BELT) for z, rx, ry, cy in BELT]


def upper_front():
    return front_triangles(belt_rings()) + front_triangles(chest_rings())


def torso():
    with bone('hips'):
        verts, faces, _ = loft(belt_rings())
        part('girdle', verts, faces, M['leather'], inside=lambda c: V(0, 0.0, c.z))
        axes = [V(0, -1, 0), V(1, 0, 0), V(0, 0, 1)]
        box('buckle', BUCKLE, axes, (0.008, 0.026, 0.03), M['trim'], 0.7)
        box('tongue', BUCKLE + V(0.018, -0.006, -0.05), [V(0, -1, 0), V(1, 0, 0.12), V(0, 0, 1)],
            (0.004, 0.012, 0.04), M['leather'])
    with bone('spine'):
        verts, faces, _ = loft(chest_rings())
        part('torso', verts, faces, M['robe'], inside=lambda c: V(0, 0.01, c.z))
    joint('pelvis', PELVIS)
    joint('waist', WAIST)


N_MANTLE = 17
MANTLE = [
    (1.2, 1.225, 0.104, 0.1, 0.03, 0.006, 26),
    (1.148, 1.172, 0.142, 0.13, 0.022, 0.008, 32),
    (1.07, 1.098, 0.264, 0.2, 0.014, 0.01, 40),
    (0.98, 0.95, 0.29, 0.222, 0.018, 0.014, 43),
    (0.9, 0.82, 0.302, 0.232, 0.022, 0.02, 45),
]
TUFT_UP, TUFT_DOWN, EDGE_TUFT = 0.022, 0.03, 0.014
CLASP = (0.026, 0.034, 0.012)


def mantle_ring(k, front, back, rx, ry, cy, tuft, opening):
    ring = []
    for i in range(N_MANTLE):
        a = math.radians(-90 + opening + (360 - 2 * opening) * i / (N_MANTLE - 1))
        z = front + (back - front) * (1 + math.sin(a)) / 2
        odd = i % 2
        r = 1 + (tuft / ry if odd else -0.3 * tuft / ry)
        if k == 0:
            z += TUFT_UP if odd else -0.004
        elif k == len(MANTLE) - 1:
            z -= TUFT_DOWN * (0.6 + 0.4 * ((i * 7) % 5) / 4) if odd else -0.006
        ring.append(V(r * rx * math.cos(a), cy + r * ry * math.sin(a), z))
    return ring


def mantle():
    rings = [mantle_ring(k, *level) for k, level in enumerate(MANTLE)]
    for ring in rings[1::2]:
        ring[0] += EDGE_TUFT * (ring[0] - ring[1]).normalized()
        ring[-1] += EDGE_TUFT * (ring[-1] - ring[-2]).normalized()
    verts, faces, _ = loft(rings, closed=False)
    with bone('spine'):
        part('mantle', verts, faces, M['team'], inside=lambda c: V(0, 0.01, c.z))
        _, _, rx, ry, cy, _, _ = MANTLE[2]
        w, h, d = CLASP
        for k, edge in enumerate((rings[2][0], rings[2][-1])):
            out = V(edge.x / rx**2, (edge.y - cy) / ry**2, 0).normalized()
            across = V(0, 0, 1).cross(out)
            centre = edge + V(0, 0, -0.03) + 0.006 * out
            verts = [centre + w * across, centre + h * V(0, 0, 1), centre - w * across, centre - h * V(0, 0, 1),
                     centre + d * out, centre - 0.006 * out]
            faces = [(i, (i + 1) % 4, 4) for i in range(4)] + [(i, (i + 1) % 4, 5) for i in range(4)]
            part(f'clasp-{k}', verts, faces, M['trim'], inside=centre)


STOLE = [
    (1.13, 0.056, 0.077, 0.098),
    (1.03, 0.09, 0.126, 0.162),
    (0.92, 0.078, 0.112, 0.148),
    (0.81, 0.07, 0.105, 0.14),
    (0.64, 0.069, 0.105, 0.142),
    (0.46, 0.068, 0.106, 0.144),
]
STOLE_OFF, STOLE_RAISE, STOLE_POINT = 0.014, 0.008, 0.036
STOLE_SPLIT, STOLE_TUCK = 3, (0.85, 0.004)


def stole():
    upper = upper_front()
    lower = front_triangles(skirt_rings())
    (z1, *x1), (z2, *x2) = STOLE[STOLE_SPLIT], STOLE[STOLE_SPLIT + 1]
    tuck_z, tuck_back = STOLE_TUCK
    t = (tuck_z - z2) / (z1 - z2)
    tuck = (tuck_z, *[b + t * (a - b) for a, b in zip(x1, x2)])
    for s in (-1, 1):
        def ring(z, xs, off, point=0.0):
            surface = upper if z >= 0.8 else lower
            points = []
            for k, x in enumerate(xs):
                lift = STOLE_RAISE if k == 1 else 0.0
                drop = point if k == 1 else 0.0
                points.append(V(s * x, on_surface(surface, s * x, z) - off - lift, z - drop))
            return points if s > 0 else list(reversed(points))

        rings = [ring(z, xs, STOLE_OFF) for z, *xs in STOLE[:-1]]
        z, *xs = STOLE[-1]
        rings.append(ring(z, xs, STOLE_OFF, STOLE_POINT))
        with bone('spine'):
            verts, faces, _ = loft(rings[:STOLE_SPLIT + 1], closed=False)
            part(f'stole-{s}', verts, faces, M['team'], outward=V(0, -1, 0))
        with bone('hips'):
            first = ring(tuck[0], tuck[1:], STOLE_OFF - tuck_back)
            verts, faces, _ = loft([first] + rings[STOLE_SPLIT + 1:], closed=False)
            part(f'stole-end-{s}', verts, faces, M['team'], outward=V(0, -1, 0))


HEAD_STOOP = (1.1, 1.49, 0.075, 0.035)
NECK = V(0, 0.01, 1.19)
CROWN_TOP = V(0, 0.012, 1.488)

HEAD = [
    (1.12, [(0, -0.048), (0.03, -0.044), (0.05, -0.026), (0.058, 0.004), (0.056, 0.034), (0.04, 0.052), (0, 0.058)]),
    (1.17, [(0, -0.094), (0.022, -0.088), (0.044, -0.058), (0.058, -0.016), (0.06, 0.032), (0.044, 0.056), (0, 0.064)]),
    (1.195, [(0, -0.12), (0.02, -0.115), (0.044, -0.084), (0.066, -0.03), (0.078, 0.034), (0.06, 0.074),
             (0, 0.084)]),
    (1.228, [(0, -0.127), (0.027, -0.121), (0.054, -0.092), (0.08, -0.034), (0.096, 0.042), (0.074, 0.09),
             (0, 0.1)]),
    (1.268, [(0, -0.132), (0.034, -0.126), (0.06, -0.096), (0.094, -0.036), (0.11, 0.048), (0.084, 0.098),
             (0, 0.11)]),
    (1.31, [(0, -0.136), (0.04, -0.13), (0.09, -0.108), (0.114, -0.038), (0.12, 0.054), (0.092, 0.104),
            (0, 0.118)]),
    (1.345, [(0, -0.134), (0.044, -0.114), (0.09, -0.106), (0.118, -0.034), (0.124, 0.058), (0.096, 0.106),
             (0, 0.122)]),
    (1.38, [(0, -0.142), (0.048, -0.14), (0.094, -0.116), (0.12, -0.032), (0.126, 0.062), (0.098, 0.108),
            (0, 0.124)]),
    (1.42, [(0, -0.13), (0.046, -0.126), (0.088, -0.106), (0.116, -0.03), (0.12, 0.06), (0.094, 0.102), (0, 0.118)]),
    (1.452, [(0, -0.104), (0.042, -0.1), (0.074, -0.08), (0.096, -0.022), (0.1, 0.054), (0.076, 0.088),
             (0, 0.098)]),
    (1.472, [(0, -0.06), (0.03, -0.058), (0.05, -0.044), (0.062, -0.008), (0.064, 0.036), (0.05, 0.058),
             (0, 0.064)]),
]
SKULL_TOP = V(0, 0.004, 1.482)
FACE = {0, 1, 2, 9, 10, 11}
SKIN_COLUMNS = [set(range(12)), FACE | {3, 8}, FACE, FACE, FACE, FACE, FACE, FACE, {0, 1, 10, 11}, set()]


def head():
    with bone('head'):
        skull()
        features()
        hair()
    joint('neck', NECK)
    joint('crown', CROWN_TOP)


def skull():
    rings = [half_ring(z, half) for z, half in HEAD]
    n = len(rings[0])
    verts, faces, bands = loft(rings)
    face_mats = [0 if k % n in SKIN_COLUMNS[b] else 1 for k, b in enumerate(bands)]
    apex, last = len(verts), (len(rings) - 1) * n
    verts.append(SKULL_TOP)
    faces += [(last + i, last + (i + 1) % n, apex) for i in range(n)]
    face_mats += [1] * n
    part('skull', verts, faces, [M['skin'], M['hair']], face_mats, inside=V(0, 0.0, 1.3))


NOSE = [V(0, -0.146, 1.372), V(0, -0.166, 1.336), V(0, -0.188, 1.298), V(0, -0.194, 1.272), V(0, -0.156, 1.258),
        V(0.022, -0.134, 1.264), V(0.018, -0.128, 1.33)]
EYE = [(0.022, -0.126, 1.346), (0.052, -0.123, 1.355), (0.084, -0.109, 1.347), (0.052, -0.118, 1.338)]
LID = [(0.019, -0.129, 1.351), (0.052, -0.126, 1.362), (0.088, -0.111, 1.352), (0.052, -0.124, 1.347)]
BROW = [(0.012, -0.146, 1.376), (0.054, -0.147, 1.393), (0.096, -0.114, 1.389),
        (0.014, -0.153, 1.367), (0.054, -0.154, 1.381), (0.095, -0.119, 1.378),
        (0.018, -0.146, 1.357), (0.054, -0.146, 1.37), (0.09, -0.116, 1.368)]
MOUTH = [(0.032, -0.119, 1.221), (0.012, -0.13, 1.231), (0.0, -0.131, 1.232), (0.011, -0.128, 1.224),
         (0.0, -0.129, 1.224)]


def sided(points, s):
    return [V(s * x, y, z) for x, y, z in points]


def features():
    verts = NOSE + [mirror(p) for p in NOSE[5:]]
    faces = [(0, 6, 1), (1, 6, 5), (1, 5, 2), (2, 5, 3), (3, 5, 4),
             (0, 1, 8), (1, 7, 8), (1, 2, 7), (2, 3, 7), (3, 4, 7)]
    part('nose', verts, faces, M['skin'], inside=V(0, -0.1, 1.3))

    for s in (-1, 1):
        part(f'eye-{s}', sided(EYE, s), [(0, 1, 2, 3)], M['eyes'], outward=V(0, -1, 0))
        part(f'lid-{s}', sided(LID, s), [(0, 1, 2, 3)], M['skin'], outward=V(0, -1, 0.2))
        faces = [(0, 1, 4, 3), (1, 2, 5, 4), (3, 4, 7, 6), (4, 5, 8, 7)]
        part(f'brow-{s}', sided(BROW, s), faces, M['streak'], outward=V(0, -1, 0.2))

    corner, upper, middle, lower, low = MOUTH
    mouth = [V(*corner), V(*upper), V(*middle), mirror(V(*upper)), mirror(V(*corner)), mirror(V(*lower)), V(*low),
             V(*lower)]
    faces = [(0, 1, 7), (1, 2, 6, 7), (2, 3, 5, 6), (3, 4, 5)]
    part('mouth', mouth, faces, M['lips'], outward=V(0, -1, 0))


N_HAIR = 15
HAIR_LEVELS = [
    (1.476, 1.472, 0.012, 10, 0.0),
    (1.452, 1.452, 0.012, 16, 0.004),
    (1.415, 1.415, 0.012, 30, 0.006),
    (1.37, 1.37, 0.013, 50, 0.008),
    (1.3, 1.31, 0.015, 60, 0.01),
    (1.23, 1.31, 0.017, 64, 0.01),
    (1.16, 1.31, 0.019, 67, 0.01),
]
HAIR_CENTRE = 0.008
HAIR_RAGGED = 0.032
LOCKS = [
    (V(0.112, -0.074, 1.405), V(0.132, -0.07, 1.16), 0.022, V(1.0, -0.7, 0.0), 0.012),
    (V(0.13, -0.035, 1.42), V(0.152, -0.03, 1.13), 0.026, V(1.0, -0.25, 0.0), 0.016),
    (V(0.05, -0.108, 1.452), V(0.1, -0.1, 1.33), 0.018, V(0.6, -0.8, 0.4), 0.008),
]


def skull_at(z):
    rings = [(lz, half_ring(lz, half)) for lz, half in HEAD]
    for (z0, r0), (z1, r1) in zip(rings, rings[1:]):
        if z0 <= z <= z1:
            t = (z - z0) / (z1 - z0)
            return [a.lerp(b, t) for a, b in zip(r0, r1)]
    return rings[-1][1] if z > rings[-1][0] else rings[0][1]


def skull_reach(outline, phi):
    way = V(math.sin(phi), -math.cos(phi), 0)
    centre = V(0, HAIR_CENTRE, 0)
    best = 0.0
    for a, b in zip(outline, outline[1:] + outline[:1]):
        a2, b2 = V(a.x, a.y, 0) - centre, V(b.x, b.y, 0) - centre
        edge = b2 - a2
        det = way.x * (-edge.y) - way.y * (-edge.x)
        if abs(det) < 1e-9:
            continue
        r = (a2.x * (-edge.y) - a2.y * (-edge.x)) / det
        u = (way.x * a2.y - way.y * a2.x) / det
        if r > 0 and -1e-6 <= u <= 1 + 1e-6:
            best = max(best, r)
    return best


def hair_ring(z, lookup, thick, opening, ridge, last):
    outline = skull_at(lookup)
    ring = []
    for i in range(N_HAIR):
        phi = math.radians(opening + (360 - 2 * opening) * i / (N_HAIR - 1))
        odd = i % 2
        r = skull_reach(outline, phi) + thick + (ridge if odd else -0.3 * ridge)
        tip = (HAIR_RAGGED * (0.6 + 0.4 * ((i * 7) % 5) / 4) if odd else -0.2 * HAIR_RAGGED) if last else 0.0
        ring.append(V(r * math.sin(phi), HAIR_CENTRE - r * math.cos(phi), z - tip))
    return ring


def hair():
    rings = [hair_ring(*level, k == len(HAIR_LEVELS) - 1) for k, level in enumerate(HAIR_LEVELS)]
    verts, faces, _ = loft(rings, closed=False)
    apex = len(verts)
    verts.append(CROWN_TOP)
    faces += [(i, i + 1, apex) for i in range(N_HAIR - 1)]
    part('hair', verts, faces, M['hair'], inside=lambda c: V(0, HAIR_CENTRE, min(max(c.z, 1.2), 1.36)))
    for s in (-1, 1):
        for k, (root, tip, width, out, bulge) in enumerate(LOCKS):
            if s < 0:
                root, tip, out = mirror(root), mirror(tip), mirror(out)
            strand(f'lock-{s}-{k}', root, tip, width, out, M['hair'], bulge=bulge)


FALL = [
    (1.31, [(0.096, 0.09), (0.076, 0.112), (0.05, 0.126), (0.025, 0.132), (0.0, 0.134)]),
    (1.2, [(0.102, 0.132), (0.082, 0.164), (0.055, 0.182), (0.028, 0.188), (0.0, 0.192)]),
    (1.09, [(0.1, 0.232), (0.08, 0.256), (0.054, 0.27), (0.027, 0.276), (0.0, 0.28)]),
]
FALL_TIPS = [0.03, -0.012, 0.04, -0.01, 0.035]
FALL_STRANDS = 0.008


def fall():
    rings = []
    for k, (z, half) in enumerate(FALL):
        tips = FALL_TIPS if k == len(FALL) - 1 else [0.0] * len(half)
        left = [V(x, y + (FALL_STRANDS if i % 2 else 0.0), z - dz) for i, ((x, y), dz) in enumerate(zip(half, tips))]
        right = [mirror(p) for p in reversed(left[:-1])]
        rings.append(right + left)
    verts, faces, _ = loft(rings, closed=False)
    with bone('spine', follows=lambda p: 'head' if p.z > 1.25 else None):
        part('fall', verts, faces, M['hair'], inside=lambda c: V(0, 0.0, c.z))


R_SHOULDER, R_ELBOW, R_WRIST = V(-0.205, 0.005, 1.065), V(-0.3, 0.06, 0.86), V(-0.25, -0.1, 0.8)
L_SHOULDER, L_ELBOW, L_WRIST = V(0.205, 0.005, 1.065), V(0.29, 0.02, 0.87), V(0.14, -0.15, 0.95)
SLEEVE_DROOP = 0.045
BELL = [(-0.12, 0.068), (0.5, 0.088), (1.0, 0.128)]
CUFF_AT, LINING_BACK, LINING_IN = 0.92, 0.05, 0.8


def droop(ring, cuff, radius):
    for p in ring:
        drop = cuff.z - p.z
        if drop > 0:
            p.z -= SLEEVE_DROOP * drop / radius


def bell(side, elbow, wrist):
    cuff = elbow.lerp(wrist, CUFF_AT)
    rings = segment(elbow, cuff, BELL, 8, 22.5)
    radius = BELL[-1][1]
    back = 1 - LINING_BACK / (cuff - elbow).length
    rings += segment(elbow, cuff, [(back, LINING_IN * radius)], 8, 22.5)
    for ring in rings[-2:]:
        droop(ring, cuff, radius)
    verts, faces, bands = loft(rings)
    mats = [1 if b == len(rings) - 2 else 0 for b in bands]
    part(f'bell-{side}', verts, faces, [M['robe'], M['lining']], mats, inside=nearest_on_line(elbow, cuff))


def sleeve(side, shoulder, elbow, wrist, hand):
    s = side[0]
    with bone(f'upper_arm_{s}'):
        tube(f'sleeve-{side}', shoulder, elbow, [(0, 0.08), (0.6, 0.077), (1.1, 0.07)], M['robe'], n=8,
             phase=22.5)
    with bone(f'forearm_{s}'):
        tube(f'wrist-{side}', elbow.lerp(wrist, 0.55), hand, [(0, 0.032), (1, 0.029)], M['skin'], n=4, phase=45)
        bell(side, elbow, wrist)
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', elbow)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', hand)


FIST = [(-0.042, -0.042), (0.024, -0.047), (0.046, -0.02), (0.042, 0.034), (0.014, 0.046), (-0.042, 0.042)]
FIST_RINGS = [(-0.044, 0.84), (0.004, 1.0), (0.044, 0.94)]


def hand(side, fist, grip, forearm):
    along = Vector(grip).normalized()
    ahead = (forearm - forearm.dot(along) * along).normalized()
    palm = ahead.cross(along)
    if palm.x * fist.x > 0:
        palm = -palm
    rings = [[fist + h * along + k * (a * ahead + p * palm) for a, p in FIST] for h, k in FIST_RINGS]
    verts, faces, _ = loft(rings)
    faces += [tuple(range(6)), tuple(range(12, 18))]
    part(f'fist-{side}', verts, faces, M['skin'], inside=fist)
    base = fist - 0.027 * ahead + 0.04 * palm + 0.024 * along
    end = fist + 0.029 * ahead + 0.047 * palm + 0.034 * along
    way = (end - base).normalized()
    box(f'thumb-{side}', base.lerp(end, 0.5), [way, along, palm], ((end - base).length / 2, 0.013, 0.012),
        M['skin'], 0.75)


KNIFE_UP = V(0.05, -0.25, 1.0).normalized()
GUARD_AT, KNIFE_MID, KNIFE_TIP = 0.05, 0.13, 0.22
POMMEL_AT = 0.052
BLADE = [(0.0, 0.017, 0.0055), (0.34, 0.021, 0.005), (0.74, 0.013, 0.0038)]
SHEATH_MOUTH, SHEATH_TIP = V(-0.16, -0.105, 0.79), V(-0.175, -0.13, 0.57)


def knife(fist, side, face):
    u = KNIFE_UP
    guard = fist + GUARD_AT * u
    knob = fist - POMMEL_AT * u
    tube('knife-grip', knob, guard, [(0, 0.012), (0.5, 0.014), (1, 0.012)], M['leather'], n=6)
    cone('knife-pommel', knob, knob - 0.016 * u, 0.017, M['trim'], n=6, back=knob + 0.008 * u)
    ends = [guard + k * 0.04 * side + 0.01 * u for k in (-1, 1)]
    bent_tube('knife-guard', [ends[0], guard, ends[1]], [(0.006, 0.007), (0.009, 0.011), (0.006, 0.007)],
              M['trim'], n=4, phase=45, side=face, start='cap', end='cap')
    heel = guard + 0.006 * u
    length = KNIFE_TIP - GUARD_AT - 0.006

    def section(t, w, d):
        c = heel + t * length * u
        return [c + w * side, c + d * face, c - w * side, c - d * face]

    rings = [section(*s) for s in BLADE]
    verts, faces, _ = loft(rings)
    tip = fist + KNIFE_TIP * u
    verts.append(tip)
    last = (len(rings) - 1) * 4
    faces += [(last + i, last + (i + 1) % 4, len(verts) - 1) for i in range(4)]
    faces.append((3, 2, 1, 0))
    part('knife-blade', verts, faces, M['steel'], inside=lambda c: heel + (c - heel).dot(u) * u)


def knife_hand():
    ahead = (R_WRIST - R_ELBOW).normalized()
    fist = R_WRIST + 0.045 * ahead
    sleeve('right', R_SHOULDER, R_ELBOW, R_WRIST, fist)
    with bone('hand_r'):
        hand('right', fist, KNIFE_UP, R_WRIST - R_ELBOW)
    side = ahead.cross(KNIFE_UP).normalized()
    face = KNIFE_UP.cross(side)
    with bone('knife'):
        knife(fist, side, face)
    joint('knife_mid', fist + KNIFE_MID * KNIFE_UP)
    joint('knife_top', fist + KNIFE_TIP * KNIFE_UP)


def sheath():
    along = (SHEATH_TIP - SHEATH_MOUTH).normalized()
    out = V(-0.8, -0.6, 0).normalized()
    across = along.cross(out).normalized()
    with bone('hips'):
        points = [SHEATH_MOUTH, SHEATH_MOUTH.lerp(SHEATH_TIP, 0.8), SHEATH_TIP]
        bent_tube('sheath', points, [(0.025, 0.013), (0.02, 0.011), (0.007, 0.006)], M['leather'], n=6,
                  side=across, start='cap', end='cap')
        mouth = [SHEATH_MOUTH - 0.004 * along, SHEATH_MOUTH + 0.028 * along]
        bent_tube('locket', mouth, [(0.029, 0.016), (0.028, 0.015)], M['trim'], n=6, side=across)
        chape = [SHEATH_MOUTH.lerp(SHEATH_TIP, 0.78), SHEATH_TIP + 0.012 * along]
        bent_tube('chape', chape, [(0.023, 0.014), (0.006, 0.006)], M['trim'], n=6, side=across, end='cap')
        frog = SHEATH_MOUTH + V(0.004, 0.02, 0.014)
        box('frog', frog, [V(0.3, -1, 0), V(1, 0.3, 0), V(0, 0, 1)], (0.022, 0.011, 0.02), M['leather'])
    joint('pouch', SHEATH_MOUTH + V(0, 0, -0.04))


def wringing_hand():
    ahead = (L_WRIST - L_ELBOW).normalized()
    fist = L_WRIST + 0.045 * ahead
    sleeve('left', L_SHOULDER, L_ELBOW, L_WRIST, fist)
    with bone('hand_l'):
        hand('left', fist, V(0, 0, 1), L_WRIST - L_ELBOW)


def whisper(rig, seconds=0.9, height=4):
    b = Body(rig, 'r')
    n = frames_for(seconds)
    leg = b.leg
    k = Keys(lag={'head': 1})
    k.key(0, **b.still())
    k.key(1, hips_at=V(0, 0.02 * leg, 0.0), spine=V(-4, 0, b.yaw(10)), head=V(2, 0, b.yaw(28)),
          **b.arm('l', b.wrist('l', 0.0, 0.05, 0.05)))
    cupped = b.arm('l', b.near(-0.45, -0.75, 0.42, 'l'), b.tip(-50), (0.6, 0.2, -0.8))
    k.key(height, 'in', **cupped, hips_at=V(0, -0.1 * leg, -0.06 * leg), hips=V(4, 0, b.yaw(4)),
          spine=V(16, 0, b.yaw(-8)), head=V(-12, 0, b.yaw(-14)),
          **b.arm('r', b.wrist('r', 0.0, -0.05, 0.02)))
    k.key(height + 5, 'out', **b.arm('l', b.near(-0.43, -0.72, 0.4, 'l'), b.tip(-50), (0.6, 0.2, -0.8)),
          hips_at=V(0, -0.09 * leg, -0.06 * leg), spine=V(15, 0, b.yaw(-8)), head=V(-10, 0, b.yaw(-12)))
    k.key(n, **b.still())
    return timed(rig, 'cast', Clip(n, k, marks={'height': height}))


CLIPS = robed(fit({
    'move': ('run', {'heavy': 0.15, 'stride': 0.34, 'lift': 0.2, 'lean': 12.0, 'off': 'steady'}),
    'attack': ('pelt', {'stone': 'knife'}),
    'cast': whisper,
    'stun': ('dazed', {'low': 0.4}),
    'death': ('knees', {'slump': 0.8, 'dropped': True, 'behind': -0.06}),
}))
BONES = {'robe': ('root', 'robe_top', 'robe_foot'), 'knife': ('hand_r', 'knife_mid', 'knife_top')}


def build(chain=None, palantir=None):
    reset()
    make_materials()
    shoes()
    robe()
    torso()
    if chain is not None:
        chain()
    stole()
    built = set(bpy.context.scene.objects)
    mantle()
    head()
    fall()
    stoop([o for o in bpy.context.scene.objects if o not in built], *HEAD_STOOP)
    knife_hand()
    sheath()
    if palantir is not None:
        palantir()
    else:
        wringing_hand()
    for o in bpy.context.scene.objects:
        o.data.transform(Matrix.Scale(SCALE, 4))
    return Rig(bones=BONES, clips=CLIPS)


def main():
    finish('grima', rig=build())


if __name__ == '__main__':
    main()
