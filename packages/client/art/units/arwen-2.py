import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import (
    MOUNTED_GEAR_BUDGET,
    V,
    bent_tube,
    bone,
    cone,
    finish,
    material,
    part,
    tube,
)

arwen = importlib.import_module('arwen')
M = arwen.M

SHEATH = 0x3A2E34

MOUTH, POINT, BOW = V(0.2, 0.0, 0.86), V(0.3, 0.44, 0.55), V(0.03, 0.0, 0.02)
SHEATH_RADII = [(0.03, 0.012), (0.029, 0.012), (0.026, 0.011), (0.021, 0.01), (0.014, 0.008)]
BANDS = [(0.0, 0.07, 0.036), (0.47, 0.035, 0.031)]
CHAPE = 0.06
HANGER = [(0.139, 0.036, 0.915), (0.162, 0.01, 0.878)]


def sheath_points():
    return [MOUTH.lerp(POINT, t) + 4 * t * (1 - t) * BOW for t in (0, 0.25, 0.5, 0.75, 1)]


def scabbard():
    M['sheath'] = material('sheath', SHEATH, roughness=0.75)
    points = sheath_points()
    edge = V(0, 0, -1)
    tip = POINT + 0.035 * (POINT - points[-2]).normalized()
    with bone('hips'):
        bent_tube('scabbard', points, SHEATH_RADII, M['sheath'], n=6, side=edge, start='cap', end=tip)
        for k, (t, long, radius) in enumerate(BANDS):
            at = MOUTH.lerp(POINT, t) + 4 * t * (1 - t) * BOW
            along = (points[1] - points[0]).normalized() if t == 0 else (points[3] - points[1]).normalized()
            tube(f'band-{k}', at - 0.008 * along, at + long * along, [(0, radius), (1, radius * 0.94)], M['trim'],
                 n=6, squash=0.45)
        down = (POINT - points[-2]).normalized()
        cone('chape', POINT - CHAPE * down, tip + 0.008 * down, 0.019, M['trim'], n=6, squash=0.5, back=None)
        hanger(points)


def hanger(points):
    top, low = (V(*p) for p in HANGER)
    mouth = points[0] + V(0, 0, 0.02)
    path = [top, low, mouth]
    across = V(0, 0.012, 0)
    verts = [p + across for p in path] + [p - across for p in path]
    part('hanger', verts, [(0, 1, 4, 3), (1, 2, 5, 4)], M['sheath'], outward=V(1, 0, 0))


def main():
    rig = arwen.build(gear=scabbard)
    finish('arwen-2', budget=MOUNTED_GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
