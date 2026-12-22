import importlib
import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from book import stance
from kit import BOOK_BUDGET, V, bone, cone, finish, loft, material, newell, part
from rig import joint

eowyn = importlib.import_module('eowyn')
legolas = importlib.import_module('legolas')
M = eowyn.M

GOWN = 0xD2CCBF
STARS = 0xDDE1E6

STANDING = 2
IN_THE_MANTLE, AT_THE_BREAST = V(0.16, -0.02, 0.6), V(0.09, -0.215, 0.725)
UPPER_ARM, FOREARM = 0.19, 0.23
LEFT_ELBOW = V(0.24, 0.12, 0.6)


def leaning(degrees):
    return (Matrix.Translation(eowyn.PIVOT) @ Matrix.Rotation(math.radians(degrees), 4, 'X')
            @ Matrix.Translation(-eowyn.PIVOT))


SHAPES = {}


def dress():
    M['gown'] = material('gown', GOWN, roughness=0.9)
    M['stars'] = material('stars', STARS, roughness=0.4, metallic=0.1)
    M['mail'] = M['gown']
    M['tunic'] = M['gown']


def star(name, centre, normal, up, radius, points=5):
    n = Vector(normal).normalized()
    u = Vector(up) - Vector(up).dot(n) * n
    u.normalize()
    w = n.cross(u)
    verts = [Vector(centre) + 0.2 * radius * n]
    for k in range(2 * points):
        a = math.pi * k / points
        r = radius if k % 2 == 0 else 0.42 * radius
        verts.append(Vector(centre) + r * (math.cos(a) * u + math.sin(a) * w))
    faces = [(0, 1 + k, 1 + (k + 1) % (2 * points)) for k in range(2 * points)]
    part(name, verts, faces, M['stars'], outward=n)


N_GOWN = 16
GOWN_SKIRT = [
    (0.64, 0.15, 0.12, 0.0, 0.0),
    (0.5, 0.178, 0.15, 0.004, 0.008),
    (0.3, 0.21, 0.186, 0.008, 0.018),
    (0.12, 0.234, 0.21, 0.01, 0.026),
    (0.0, 0.248, 0.224, 0.012, 0.032),
]
GOWN_KNEE = 2
GOWN_INSIDE = (0.2, 0.205, 0.18, 0.008, 0.012)
KNEE = 0.45
HEM_WAVE = 0.008


def gown_ring(z, rx, ry, cy, fold, hem):
    ring = []
    for i in range(N_GOWN):
        a = math.tau * (i + 0.5) / N_GOWN
        ridge = i % 2
        k = 1 + (fold / ry if ridge else -0.3 * fold / ry)
        lift = HEM_WAVE if hem and not ridge else 0.0
        ring.append(V(k * rx * math.cos(a), cy + k * ry * math.sin(a), z + lift))
    return ring


def gown():
    rings = [gown_ring(*level, k == len(GOWN_SKIRT) - 1) for k, level in enumerate(GOWN_SKIRT)]
    verts, faces, _ = loft(rings)
    SHAPES['front'] = eowyn.triangles(verts, faces, lambda c: c.y < -0.05)
    for name, bone_name, levels in (('gown-skirt', 'hips', rings[:GOWN_KNEE + 1] + [gown_ring(*GOWN_INSIDE, False)]),
                                    ('gown-hem', 'robe', rings[GOWN_KNEE:])):
        verts, faces, _ = loft(levels)
        with bone(bone_name):
            part(name, verts, faces, M['gown'], inside=lambda c: V(0, 0.0, c.z))
    joint('pelvis', eowyn.PELVIS)
    joint('robe_top', V(0, 0.008, GOWN_SKIRT[GOWN_KNEE][0]))
    joint('robe_foot', V(0, 0.012, 0))
    hidden_legs()


def hidden_legs():
    for s, hip, ankle, yaw in (('r', eowyn.R_HIP, eowyn.R_ANKLE, eowyn.R_YAW),
                               ('l', eowyn.L_HIP, eowyn.L_ANKLE, eowyn.L_YAW)):
        turn = Matrix.Rotation(math.radians(yaw), 3, 'Z')
        joint(f'hip_{s}', hip)
        joint(f'knee_{s}', hip.lerp(ankle, KNEE) + eowyn.KNEE_AHEAD * (turn @ V(0, -1, 0)))
        joint(f'ankle_{s}', ankle)
        joint(f'toe_{s}', V(ankle.x, ankle.y, 0) + turn @ V(0, -0.13, 0.03))


N_LONG = 15
LONG_MANTLE = [
    (0.94, 0.93, 0.212, 0.15, 0.012, -40, 150, 0.0),
    (0.72, 0.73, 0.242, 0.188, 0.018, -56, 172, 0.016),
    (0.36, 0.38, 0.282, 0.25, 0.024, -63, 197, 0.03),
    (0.17, 0.19, 0.3, 0.27, 0.026, -65, 206, 0.036),
    (0.04, 0.06, 0.31, 0.28, 0.026, -65, 209, 0.04),
]
MANTLE_HANGS, MANTLE_BENDS = 0.85, 0.5
MANTLE_JOINTS = {'cape_top': V(0, 0.16, 0.93), 'cape_fold': V(0, 0.24, 0.6), 'cape_hem': V(0, 0.29, 0.05)}
MANTLE_BONES = {'cape': ('spine', 'cape_top', 'cape_fold'), 'cape_low': ('cape', 'cape_fold', 'cape_hem')}
HEM_STAR = 0.04
THROAT_STARS = (214, 242, 298, 326)
THROAT_STAR = 0.019


def long_mantle():
    rings = []
    for k, (middle, edge, rx, ry, cy, start, end, fold) in enumerate(LONG_MANTLE):
        ring = []
        for i in range(N_LONG):
            a = math.radians(start + (end - start) * i / (N_LONG - 1))
            ridge = i % 2
            r = 1 + (fold / ry if ridge else -0.35 * fold / ry)
            z = edge + (middle - edge) * math.sin(a) ** 2
            if k == len(LONG_MANTLE) - 1:
                z -= 0.01 if ridge else -0.006
            ring.append(V(r * rx * math.cos(a), cy + r * ry * math.sin(a), z))
        rings.append(ring)
    verts, faces, _ = loft(rings, closed=False)
    with bone('cape_low', follows=lambda p: 'spine' if p.z > MANTLE_HANGS else 'cape' if p.z > MANTLE_BENDS else None):
        part('long-mantle', verts, faces, M['team'], inside=lambda c: V(0, 0.0, c.z))
        hem_stars(rings[-1], rings[-2])
    for name, point in MANTLE_JOINTS.items():
        joint(name, point)
    throat()
    return eowyn.triangles(verts, faces, lambda c: c.y > 0.03)


def hem_stars(lo, hi):
    for i in range(N_LONG - 1):
        corners = [lo[i], lo[i + 1], hi[i + 1], hi[i]]
        centre = sum(corners, Vector()) / 4
        normal = newell(corners).normalized()
        if normal.dot(V(centre.x, centre.y, 0)) < 0:
            normal = -normal
        up = (hi[i] + hi[i + 1]) / 2 - (lo[i] + lo[i + 1]) / 2
        star(f'hem-star-{i}', centre + 0.004 * normal, normal, up, HEM_STAR)


def throat():
    rings = eowyn.mantle_rings()
    dome, neck = rings[-2], rings[-1]
    n = len(dome)
    for k, angle in enumerate(THROAT_STARS):
        i = int(angle / 360 * n)
        u = angle / 360 * n - i
        j = (i + 1) % n
        low, high = dome[i].lerp(dome[j], u), neck[i].lerp(neck[j], u)
        centre = low.lerp(high, 0.45)
        normal = newell([dome[i], dome[j], neck[j], neck[i]]).normalized()
        if normal.z < 0:
            normal = -normal
        star(f'throat-star-{k}', centre + 0.004 * normal, normal, high - low, THROAT_STAR)
    at = neck[3 * n // 4] + V(0, -0.012, -0.012)
    cone('throat-clasp', at, at + V(0, -0.02, 0.004), 0.024, M['trim'], n=6, back=at + V(0, 0.01, 0))


def girdle_end(lean):
    top = leaning(lean) @ (eowyn.BUCKLE + V(0, -0.006, -0.02))
    half = 0.017
    front = SHAPES['front']
    rows = [[top + V(half, 0, 0), top + V(-half, 0, 0)]]
    for z in (0.6, 0.45, 0.32):
        rows.append([V(x, eowyn.surface_y(front, x, z, -1) - 0.006, z) for x in (half, -half)])
    verts, faces, _ = loft(rows, closed=False)
    verts.append(V(0, eowyn.surface_y(front, 0, 0.27, -1) - 0.006, 0.27))
    faces.append((len(verts) - 3, len(verts) - 2, len(verts) - 1))
    with bone('hips'):
        part('girdle-end', verts, faces, M['trim'], outward=V(0, -1, 0))


def sleeves_and_girdle():
    for name in ('pouch', 'pouch-flap', 'belt-end'):
        bpy.data.objects.remove(bpy.data.objects[name])
    bpy.data.objects['belt'].data.materials[0] = M['trim']
    for side in ('right', 'left'):
        bpy.data.objects[f'bracer-{side}'].data.materials[0] = M['gown']
    bpy.data.objects['bracer-strap-right'].data.materials[0] = M['trim']


def left_arm(wrist):
    shoulder = eowyn.L_SHOULDER
    elbow = legolas.bend(shoulder, wrist, UPPER_ARM, FOREARM, LEFT_ELBOW)
    ahead = (wrist - elbow).normalized()
    eowyn.arm('left', shoulder, elbow, wrist, wrist + 0.04 * ahead, V(0, 0, 1) - ahead.z * ahead)


def white_lady(wrist, lean):
    eowyn.MAIL_DAG = 0.0
    rig = eowyn.build(gown=gown, dress=dress, cloak=long_mantle, left=lambda: left_arm(wrist), leaning=lean)
    sleeves_and_girdle()
    girdle_end(lean)
    return rig


def main():
    moment = stance(lambda: white_lady(IN_THE_MANTLE, STANDING))
    rig = white_lady(AT_THE_BREAST, eowyn.LEAN)
    rig.bones.update({'robe': ('root', 'robe_top', 'robe_foot'), **MANTLE_BONES})
    finish('eowyn-3', budget=BOOK_BUDGET, rig=rig.booked(moment))


if __name__ == '__main__':
    main()
