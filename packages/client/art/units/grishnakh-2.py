import importlib
import math
import os
import sys

import bpy
from mathutils import Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import GEAR_BUDGET, V, bent_tube, bone, box, cone, finish, loft, part, tube

grishnakh = importlib.import_module('grishnakh')
M = grishnakh.M
surface, lay, around = grishnakh.surface, grishnakh.lay, grishnakh.around

STRAP_RISE = 0.1
STRAP_WIDTH, STRAP_LIFT = 0.072, 0.012
STRAP_STATIONS = 24
KNIVES = [65, 90, 115]
SHEATH = 0.105
GRIP = 0.075
BUCKLE = 238
RING_LIFT = 0.016


def strap_z(degrees):
    a = math.radians(degrees)
    return grishnakh.HARNESS_Z + grishnakh.HARNESS_TILT * math.cos(a) + STRAP_RISE * max(math.sin(a), 0.0) ** 2


def hem_at(degrees):
    front_z, back_z = grishnakh.CAPE[0][4:6]
    return front_z + (1 + math.sin(math.radians(degrees))) / 2 * (back_z - front_z)


def strap_point(trees, degrees):
    z = strap_z(degrees)
    tree = trees['under'] if z < hem_at(degrees) + 0.01 else trees['over']
    hit, normal = lay(tree, V(0, 0.03, z), around(degrees))
    return hit + STRAP_LIFT * normal, normal


def across_at(trees, degrees, normal):
    ahead = strap_point(trees, degrees + 4)[0] - strap_point(trees, degrees - 4)[0]
    across = normal.cross(ahead).normalized()
    return -across if across.z < 0 else across


def bandolier():
    objects = bpy.data.objects
    body = [objects[name] for name in ('breeches', 'belt', 'chest', 'strap-left', 'strap-right')]
    trees = {'over': surface(body + [objects['cape']]), 'under': surface(body)}
    with bone('spine'):
        rows = []
        for k in range(STRAP_STATIONS):
            degrees = 360 * k / STRAP_STATIONS
            c, normal = strap_point(trees, degrees)
            across = across_at(trees, degrees, normal)
            rows.append([c + 0.5 * STRAP_WIDTH * across, c - 0.5 * STRAP_WIDTH * across])
        verts, faces, _ = loft(rows + rows[:1], closed=False)
        part('bandolier', verts, faces, M['leather'], inside=lambda c: V(0, 0.03, c.z))
        buckle(trees)
        for degrees in KNIVES:
            c, normal = strap_point(trees, degrees)
            up = across_at(trees, degrees, normal)
            mouth = c + (0.5 * STRAP_WIDTH + 0.006) * up + 0.014 * normal
            low, low_normal = lay(trees['over'], c - SHEATH * up, normal)
            knife(f'knife-{degrees}', mouth, low + (STRAP_LIFT + 0.006) * low_normal, up.cross(normal))
    ring_over_bandolier()


def buckle(trees):
    c, normal = strap_point(trees, BUCKLE)
    up = across_at(trees, BUCKLE, normal)
    side = up.cross(normal)
    box('bandolier-buckle', c + 0.008 * normal, [normal, side, up], (0.008, 0.03, 0.046), M['trim'], 0.8)
    inset = [c + 0.017 * normal + x * side + z * up for x, z in ((-0.016, -0.03), (0.016, -0.03),
                                                                 (0.016, 0.03), (-0.016, 0.03))]
    part('bandolier-buckle-hole', inset, [(0, 1, 2, 3)], M['leather'], outward=normal)


def ring_over_bandolier():
    ring = bpy.data.objects['harness-ring']
    _, normal = lay(surface([bpy.data.objects['chest']]), V(0, 0.03, grishnakh.HARNESS_Z), around(270))
    ring.data.transform(Matrix.Translation(RING_LIFT * normal))


def knife(name, mouth, low, side):
    along = (mouth - low).normalized()
    bent_tube(f'{name}-sheath', [mouth, low], [(0.024, 0.012), (0.015, 0.009)], M['boots'], n=4, phase=45,
              side=side, start='cap', end=low - 0.03 * along)
    cone(f'{name}-chape', low + 0.012 * along, low - 0.034 * along, 0.018, M['trim'], n=4, phase=45, back=None)
    guard = mouth + 0.01 * along
    box(f'{name}-guard', guard, [along, side, along.cross(side)], (0.01, 0.036, 0.016), M['trim'])
    top = guard + (0.01 + GRIP) * along
    tube(f'{name}-grip', guard, top, [(0, 0.013), (1, 0.014)], M['leather'], n=4, phase=45)
    cone(f'{name}-pommel', top - 0.006 * along, top + 0.03 * along, 0.019, M['trim'], n=4, phase=45,
         back=top - 0.016 * along)


def main():
    rig = grishnakh.build(bandolier=bandolier)
    finish('grishnakh-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
