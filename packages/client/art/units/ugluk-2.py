import importlib
import math
import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import GEAR_BUDGET, V, bent_tube, bone, finish, material, part, path_rings

ugluk = importlib.import_module('ugluk')
M = ugluk.M

HORN = 0xC2AE86

STRAP = 0.026
LIFT = 0.008
AXIS = V(0, 0.02, 0)
SHOULDER = V(-0.19, 0.04, 0.95)
FRONT = [(-0.19, 1.03), (-0.12, 0.98), (-0.04, 0.925), (0.04, 0.868), (0.11, 0.818), (0.17, 0.765)]
SIDE = [(-38, 0.728), (-14, 0.695), (14, 0.695), (38, 0.728)]
OVER = [35, 70, 105, 140]
SURFACES = ('cuirass', 'belt', 'tabard-front', 'tabard-back', 'skirt')
BELT_TOP = 0.76
HANG = V(0.272, 0.02, 0.66)
STUD_CLEAR = 0.045

HORN_LINE = [V(0.262, 0.012, 0.67), V(0.276, 0.016, 0.64), V(0.302, 0.02, 0.59), V(0.33, 0.024, 0.525),
             V(0.348, 0.028, 0.455), V(0.35, 0.032, 0.395), V(0.343, 0.035, 0.352)]
HORN_RADII = [0.014, 0.017, 0.024, 0.034, 0.046, 0.058, 0.07]
HORN_BANDS = [1, 0, 0, 1, 0, 0]
BELL_RIM = (0.008, 0.078)


def surface_tris():
    return ugluk.triangles([bpy.data.objects[name] for name in SURFACES])


def run(tris):
    points = []
    for x, z in FRONT:
        points.append(ugluk.hit(tris, V(x, -1.0, z), V(0, 1, 0)))
    for degrees, z in SIDE[:2]:
        points.append(around(tris, degrees, z))
    points.append((HANG, V(1, 0, 0)))
    for degrees, z in SIDE[2:]:
        points.append(around(tris, degrees, z))
    for x, z in reversed(FRONT):
        points.append(ugluk.hit(tris, V(x, 1.0, z), V(0, -1, 0)))
    for degrees in reversed(OVER):
        a = math.radians(degrees)
        way = V(0, -math.cos(a), math.sin(a))
        points.append(ugluk.hit(tris, SHOULDER + way, -way))
    return points


def around(tris, degrees, z):
    a = math.radians(degrees)
    way = V(math.cos(a), math.sin(a), 0)
    centre = AXIS + V(0, 0, z)
    return ugluk.hit(tris, centre + way, -way)


def baldric():
    tris = surface_tris()
    points = run(tris)
    n = len(points)
    verts, faces = [], []
    for k, (p, normal) in enumerate(points):
        ahead = points[(k + 1) % n][0] - points[k - 1][0]
        across = ahead.cross(normal).normalized()
        at = p + LIFT * normal
        verts += [at - STRAP * across, at + STRAP * across]
        faces.append((2 * k, 2 * k + 1, (2 * k + 3) % (2 * n), (2 * k + 2) % (2 * n)))
    with bone('spine', follows=lambda p: 'hips' if p.z < BELT_TOP else None):
        part('baldric', verts, faces, M['strap'], inside=lambda c: V(0, 0.02, c.z))
    covered(points)


def covered(points):
    path = [p for p, _ in points]
    for obj in [o for o in bpy.data.objects if o.name.startswith('stud-')]:
        middle = sum((v.co for v in obj.data.vertices), V(0, 0, 0)) / len(obj.data.vertices)
        if min((middle - p).length for p in path) < STUD_CLEAR:
            bpy.data.objects.remove(obj)


def horn():
    with bone('hips'):
        bent_tube('horn', HORN_LINE, HORN_RADII, [M['horn'], M['trim']], HORN_BANDS, n=8, start='cap')
        bell = path_rings(HORN_LINE, HORN_RADII, n=8)[-1]
        way = (HORN_LINE[-1] - HORN_LINE[-2]).normalized()
        drop, radius = BELL_RIM
        centre = HORN_LINE[-1]
        rim = [centre + drop * way + (p - centre).normalized() * radius for p in bell]
        faces = [(i, (i + 1) % 8, 8 + (i + 1) % 8, 8 + i) for i in range(8)]
        part('bell-rim', bell + rim, faces, M['trim'], inside=centre - 0.05 * way)
        part('bell', rim, [tuple(range(8))], M['mouth'], outward=way)


def war_horn():
    M['horn'] = material('horn', HORN, roughness=0.6)
    baldric()
    horn()


def main():
    rig = ugluk.build(horn=war_horn)
    finish('ugluk-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
