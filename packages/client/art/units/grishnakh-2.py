import importlib
import math
import os
import sys

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import GEAR_BUDGET, V, bent_tube, bone, box, cone, finish, part, tube

grishnakh = importlib.import_module('grishnakh')
M = grishnakh.M


STRAP_RISE = 0.1
STRAP_WIDTH, STRAP_LIFT = 0.072, 0.012
STRAP_STATIONS = 16
KNIVES = [65, 90, 115]
SHEATH = 0.105
GRIP = 0.075


def strap_z(degrees):
    a = math.radians(degrees)
    return grishnakh.HARNESS_Z + grishnakh.HARNESS_TILT * math.cos(a) + STRAP_RISE * max(math.sin(a), 0.0) ** 2


def hem_at(degrees):
    _, _, _, _, front_z, back_z = grishnakh.CAPE[0]
    return front_z + (1 + math.sin(math.radians(degrees))) / 2 * (back_z - front_z)


def surface(objects):
    verts, polys = [], []
    for obj in objects:
        base = len(verts)
        verts += [v.co.copy() for v in obj.data.vertices]
        polys += [[base + i for i in p.vertices] for p in obj.data.polygons]
    return BVHTree.FromPolygons(verts, polys)


def lay(tree, at, out):
    out = Vector(out).normalized()
    hit, normal, _, _ = tree.ray_cast(Vector(at) + 0.6 * out, -out, 1.2)
    if hit is None:
        raise ValueError(f'nothing to lay on at {tuple(at)}')
    return hit, (normal if normal.dot(out) > 0 else -normal)


def strap_point(trees, degrees):
    a = math.radians(degrees)
    z = strap_z(degrees)
    tree = trees['under'] if z < hem_at(degrees) + 0.01 else trees['over']
    hit, normal = lay(tree, V(0, 0.03, z), V(math.cos(a), math.sin(a), 0))
    return hit + STRAP_LIFT * normal, normal


def bandolier():
    objects = bpy.data.objects
    body = [objects['breeches'], objects['chest'], objects['strap-left'], objects['strap-right']]
    trees = {'over': surface(body + [objects['cape']]), 'under': surface(body)}
    with bone('spine'):
        stations = [strap_point(trees, 360 * k / STRAP_STATIONS) for k in range(STRAP_STATIONS)]
        verts, faces = [], []
        n = len(stations)
        for k, (c, normal) in enumerate(stations):
            ahead = stations[(k + 1) % n][0] - stations[k - 1][0]
            across = normal.cross(ahead).normalized()
            if across.z < 0:
                across = -across
            verts += [c + 0.5 * STRAP_WIDTH * across, c - 0.5 * STRAP_WIDTH * across]
            faces.append((2 * k, 2 * ((k + 1) % n), 2 * ((k + 1) % n) + 1, 2 * k + 1))
        part('bandolier', verts, faces, M['leather'], inside=lambda c: V(0, 0.03, c.z))

        for degrees in KNIVES:
            c, normal = strap_point(trees, degrees)
            ahead = strap_point(trees, degrees + 4)[0] - strap_point(trees, degrees - 4)[0]
            up = normal.cross(ahead).normalized()
            if up.z < 0:
                up = -up
            lift = 0.014
            mouth = c + (0.5 * STRAP_WIDTH + 0.006) * up + lift * normal
            low, low_normal = lay(trees['over'], c - SHEATH * up, normal)
            knife(f'knife-{degrees}', mouth, low + (STRAP_LIFT + 0.006) * low_normal, up.cross(normal))


def knife(name, mouth, low, side):
    along = (mouth - low).normalized()
    bent_tube(f'{name}-sheath', [mouth, low], [(0.024, 0.012), (0.015, 0.009)], M['boots'], n=4, phase=45,
              side=side, start='cap', end=low - 0.03 * along)
    guard = mouth + 0.01 * along
    box(f'{name}-guard', guard, [along, side, along.cross(side)], (0.01, 0.036, 0.016), M['trim'])
    top = guard + (0.01 + GRIP) * along
    tube(f'{name}-grip', guard, top, [(0, 0.013), (1, 0.013)], M['leather'], n=4, phase=45)
    cone(f'{name}-pommel', top - 0.006 * along, top + 0.03 * along, 0.019, M['trim'], n=4, phase=45,
         back=top - 0.016 * along)


def main():
    rig = grishnakh.build(bandolier=bandolier)
    finish('grishnakh-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
