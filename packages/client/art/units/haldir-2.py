import importlib
import math
import os
import sys

import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import GEAR_BUDGET, V, bone, finish, loft, material, nearest_on_line, nearest_on_polyline, part

haldir = importlib.import_module('haldir')
M = haldir.M

ROPE = 0x8A8C85


COIL_TOP, COIL_BOTTOM = V(-0.115, 0.01, 1.16), V(0.2, 0.02, 0.78)
COIL_ANGLES = [0, 16, 34, 55, 78, 102, 126, 148, 166, 180, 194, 212, 235, 260, 285, 310, 330, 346]
COIL_ACROSS, COIL_RIDGE = 0.036, 0.03
COIL_BINDING = 180
COIL_CAPE = 0.4
COIL_SURFACES = {'skirt', 'chest', 'mantle', 'hood', 'cloak', 'hair-tail', 'hair-clasp', 'sash-knot',
                 'sash-brooch', 'clasp'}


def lay_on(start, target):
    bpy.context.view_layer.update()
    depsgraph = bpy.context.evaluated_depsgraph_get()
    direction = (target - start).normalized()
    at = Vector(start)
    for _ in range(40):
        hit, location, _, _, obj, _ = bpy.context.scene.ray_cast(depsgraph, at, direction)
        if not hit:
            break
        if obj.name.split('.')[0] in COIL_SURFACES:
            return location, obj.name.split('.')[0]
        at = location + 1e-4 * direction
    raise ValueError(f'nothing to lie on between {start} and {target}')


def coil():
    M['rope'] = material('rope', ROPE, roughness=0.8)
    middle = (COIL_TOP + COIL_BOTTOM) / 2
    up = (COIL_TOP - middle).normalized()
    back = V(0, 1, 0) - up.y * up
    back.normalize()
    points, outs, on_cloak = [], [], []
    for a in COIL_ANGLES:
        r = math.radians(a)
        d = math.cos(r) * up + math.sin(r) * back
        start, target = haldir.body(middle + 0.7 * d), haldir.body(middle)
        out = (start - target).normalized()
        at, name = lay_on(start, target)
        points.append(at + 0.004 * out)
        outs.append(out)
        on_cloak.append(name == 'cloak' and d.y > COIL_CAPE)
    n = len(points)
    for _ in range(3):
        for k in range(n):
            between = (points[k - 1] + points[(k + 1) % n]) / 2
            points[k] = points[k] + max(0.0, (between - points[k]).dot(outs[k])) * outs[k]
    frames = []
    for k in range(n):
        ahead = (points[(k + 1) % n] - points[k - 1]).normalized()
        out = (outs[k] - outs[k].dot(ahead) * ahead).normalized()
        frames.append((ahead, ahead.cross(out).normalized(), out))

    def ring(p, across, out, ra, ridge):
        return [p + ra * across, p + ridge * out, p - ra * across]

    rings = [ring(p, across, out, COIL_ACROSS, COIL_RIDGE) for p, (_, across, out) in zip(points, frames)]
    caped = [v for r, c in zip(rings, on_cloak) if c for v in r]

    def follows(v):
        return 'cape' if any((v - q).length < 1e-5 for q in caped) else None

    with bone('spine', follows=follows):
        verts, faces, _ = loft(rings + rings[:1])
        middles = [p + COIL_RIDGE / 3 * out for p, (_, _, out) in zip(points, frames)]
        part('coil', verts, faces, M['rope'], inside=nearest_on_polyline(middles + middles[:1]))
        k = COIL_ANGLES.index(COIL_BINDING)
        ahead, across, out = frames[k]
        base = points[k] - 0.004 * out
        rings = [ring(base + t * ahead, across, out, COIL_ACROSS + 0.01, COIL_RIDGE + 0.01) for t in (-0.024, 0.024)]
        verts, faces, _ = loft(rings)
        middle = base + COIL_RIDGE / 3 * out
        part('coil-binding', verts, faces, M['trim'], inside=nearest_on_line(middle, middle + ahead))


def main():
    rig = haldir.build(coil=coil)
    finish('haldir-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
