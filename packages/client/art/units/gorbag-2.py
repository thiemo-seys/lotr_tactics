import importlib
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import GEAR_BUDGET, V, finish, loft, part

gorbag = importlib.import_module('gorbag')
M = gorbag.M
h = gorbag.h
HEAD_SCALE = gorbag.HEAD_SCALE


OUTLINE = [(0.118, 0.015), (0.092, 0.105), (0, 0.13), (-0.092, 0.105), (-0.118, 0.015), (-0.088, -0.08),
           (0, -0.1), (0.088, -0.08)]
OUTLINE_MIDDLE = (0, 0.015)
HELM = [
    (1.3, (0.195, 0.165, 0.15, 0.205, 0.205)),
    (1.29, (0.24, 0.21, 0.195, 0.25, 0.25)),
    (1.12, (0.3, 0.285, 0.27, 0.305, 0.305)),
    (0.6, (0.36, 0.35, 0.345, 0.365, 0.365)),
]
HELM_TOP = (0, 0.03, 0.392)
HELM_BANDS = [0, 1, 1]


def helm_ring(grow, heights):
    side, corner, back, front_corner, front = heights
    zs = [side, corner, back, corner, side, front_corner, front, front_corner]
    mx, my = OUTLINE_MIDDLE
    return [h(mx + grow * (x - mx), my + grow * (y - my), z) for (x, y), z in zip(OUTLINE, zs)]


def helm():
    rings = [helm_ring(grow, heights) for grow, heights in HELM]
    verts, faces, bands = loft(rings)
    face_mats = [HELM_BANDS[b] for b in bands]
    apex, last = len(verts), (len(rings) - 1) * 8
    verts.append(h(*HELM_TOP))
    faces += [(last + i, last + (i + 1) % 8, apex) for i in range(8)]
    face_mats += [1] * 8
    part('helm', verts, faces, [M['trim'], M['iron']], face_mats, inside=h(0, 0.02, 0.22))

    verts = [h(-0.026, -0.134, 0.24), h(0, -0.148, 0.245), h(0.026, -0.134, 0.24),
             h(-0.021, -0.19, 0.178), h(0, -0.214, 0.183), h(0.021, -0.19, 0.178), h(0, -0.232, 0.112)]
    faces = [(0, 1, 4, 3), (1, 2, 5, 4), (3, 4, 6), (4, 5, 6)]
    part('nose-guard', verts, faces, M['iron'], outward=V(0, -1, 0.3))

    centre, out = h(0, -0.13, 0.282), V(0, -0.945, 0.326)
    up = V(0, 0.326, 0.945)
    across = V(1, 0, 0)
    r = 0.034 * HEAD_SCALE
    ring = [centre + r * (math.cos(a) * across + math.sin(a) * up)
            for a in (math.radians(30 + 60 * k) for k in range(6))]
    part('helm-moon', ring + [centre + 0.008 * out], [(k, (k + 1) % 6, 6) for k in range(6)], M['bone'],
         outward=out)
    for s in (-1, 1):
        corners = [(s * 0.006, 0.008), (s * 0.024, 0.01), (s * 0.014, -0.006)]
        verts = [centre + 0.009 * out + HEAD_SCALE * (x * across + z * up) for x, z in corners]
        part(f'helm-moon-eye-{s}', verts, [(0, 1, 2)], M['eyes'], outward=out)


def main():
    rig = gorbag.build(helm=helm)
    finish('gorbag-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
