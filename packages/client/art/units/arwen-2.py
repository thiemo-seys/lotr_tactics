import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import (
    MOUNTED_GEAR_BUDGET,
    V,
    bone,
    cone,
    finish,
    loft,
    material,
    nearest_on_polyline,
    part,
    path_rings,
    tube,
    wind,
)

arwen = importlib.import_module('arwen')
M = arwen.M

SHEATH = 0x3A2E34

MOUTH, POINT, BOW = V(0.2, 0.0, 0.86), V(0.3, 0.44, 0.55), V(0.03, 0.0, 0.02)


def scabbard():
    M['sheath'] = material('sheath', SHEATH, roughness=0.75)
    points = [MOUTH.lerp(POINT, t) + 4 * t * (1 - t) * BOW for t in (0, 0.25, 0.5, 0.75, 1)]
    edge = V(0, 0, -1)
    radii = [(0.03, 0.012), (0.029, 0.012), (0.026, 0.011), (0.021, 0.01), (0.014, 0.008)]
    with bone('hips'):
        rings = path_rings(points, radii, 4, side=edge)
        verts, faces, _ = loft(rings)
        tip = POINT + 0.035 * (POINT - points[-2]).normalized()
        verts.append(tip)
        last = (len(rings) - 1) * 4
        faces += [(last + i, last + (i + 1) % 4, len(verts) - 1) for i in range(4)]
        part('scabbard', verts, wind(verts, faces, inside=nearest_on_polyline(points + [tip])), M['sheath'])
        along = (points[1] - points[0]).normalized()
        tube('locket', MOUTH - 0.01 * along, MOUTH + 0.05 * along, [(0, 0.036), (1, 0.034)], M['trim'], n=4, phase=45,
             squash=0.45)
        down = (POINT - points[-2]).normalized()
        cone('chape', POINT - 0.05 * down, tip + 0.01 * down, 0.02, M['trim'], n=4, phase=45, back=None)


def main():
    rig = arwen.build(gear=scabbard)
    finish('arwen-2', budget=MOUNTED_GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
