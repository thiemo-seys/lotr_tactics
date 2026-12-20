import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import GEAR_BUDGET, V, bent_tube, bone, box, cone, finish, tube

faramir = importlib.import_module('faramir')
M = faramir.M


SWORD_MOUTH = V(0.27, 0.08, 0.62)
SWORD_DOWN = V(0.1983, 0.7399, -0.6428).normalized()
SCABBARD = 0.56
CHAPE_POINT = 0.05
HILT = 0.12
SHEATH = [(0.0, (0.033, 0.016)), (0.84, (0.028, 0.0135)), (1.0, (0.02, 0.011))]
FITTINGS = [('locket', 0.0, 0.075, 0.037), ('band', 0.43, 0.035, 0.034), ('chape', 0.84, 0.16, 0.031)]
GUARD = [(-0.1, -0.014, (0.009, 0.008)), (-0.062, -0.002, (0.013, 0.01)), (0.0, 0.004, (0.018, 0.013)),
         (0.062, -0.002, (0.013, 0.01)), (0.1, -0.014, (0.009, 0.008))]
HANGERS = [(0.03, V(0.181, 0.02, 0.702)), (0.28, V(0.15, 0.078, 0.702))]


def sword_frame():
    d = SWORD_DOWN
    out = (V(1, 0, 0) - d.x * d).normalized()
    wide = d.cross(out).normalized()
    return d, out, wide


def sword():
    with bone('hips'):
        scabbard()
        hilt()
        hangers()


def scabbard():
    d, out, wide = sword_frame()
    points = [SWORD_MOUTH + t * SCABBARD * d for t, _ in SHEATH]
    tip = SWORD_MOUTH + (SCABBARD + CHAPE_POINT) * d
    bent_tube('scabbard', points, [r for _, r in SHEATH], M['leather'], n=6, phase=0, side=wide,
              end=tip - 0.006 * d, start='cap')
    for name, t, length, w in FITTINGS:
        start = SWORD_MOUTH + (t * SCABBARD - 0.004) * d
        end = start + length * SCABBARD * d
        if name == 'chape':
            bent_tube(name, [start, end], [(w, w * 0.5), (0.022, 0.012)], M['trim'], n=6, phase=0, side=wide,
                      end=tip)
        else:
            bent_tube(name, [start, end], [(w, w * 0.52), (w * 0.97, w * 0.5)], M['trim'], n=6, phase=0, side=wide)


def hilt():
    d, out, wide = sword_frame()
    guard = SWORD_MOUTH - 0.014 * d
    points = [guard + u * wide - h * d for u, h, _ in GUARD]
    ends = [points[0] + 0.012 * (points[0] - points[1]).normalized(),
            points[-1] + 0.012 * (points[-1] - points[-2]).normalized()]
    bent_tube('guard', points, [r for _, _, r in GUARD], M['trim'], n=4, phase=45, side=out, start=ends[0],
              end=ends[1])
    end = guard - HILT * d
    tube('grip', guard, end, [(0, 0.017), (0.5, 0.02), (1, 0.018)], M['strap'], n=6)
    tube('grip-ring', guard, end, [(0.47, 0.0215), (0.53, 0.0215)], M['trim'], n=6)
    cone('pommel', end - 0.014 * d, end - 0.056 * d, 0.032, M['trim'], n=6, back=end + 0.004 * d)


def hangers():
    d, out, wide = sword_frame()
    for k, (t, top) in enumerate(HANGERS):
        low = SWORD_MOUTH + t * SCABBARD * d - 0.01 * out
        way = (low - top).normalized()
        face = (out - out.dot(way) * way).normalized()
        box(f'hanger-{k}', top.lerp(low, 0.5), [way, face.cross(way), face], ((low - top).length / 2, 0.012, 0.003),
            M['strap'])


def main():
    rig = faramir.build(sword=sword)
    finish('faramir-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
