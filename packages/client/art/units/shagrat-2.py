import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import GEAR_BUDGET, V, cone, finish, loft, part

shagrat = importlib.import_module('shagrat')
M = shagrat.M
h, SKULL = shagrat.h, shagrat.SKULL

HELM = [(3, 0.2, 1.14, 0.0), (4, 0.31, 1.18, 0.01)]
PEAK = (0, 0.02, 0.43)
SPIKE = (0, 0.04, 0.5)
EYE = [(-0.06, 0.255), (0.0, 0.29), (0.06, 0.255), (0.0, 0.225)]
SLIT = [(0.0, 0.284), (0.01, 0.255), (0.0, 0.23), (-0.01, 0.255)]


def ring(row, z, grow, ahead):
    _, side, corner, back, front_corner, front = SKULL[row]
    points = [side, corner, (0, back), (-corner[0], corner[1]), (-side[0], side[1]),
              (-front_corner[0], front_corner[1]), (0, front), front_corner]
    return [h(grow * x, grow * y - (ahead if y < 0 else 0.0), z) for x, y in points]


def helm():
    rings = [ring(*row) for row in HELM]
    verts, faces, _ = loft(rings)
    verts.append(h(*PEAK))
    faces += [(8 + i, 8 + (i + 1) % 8, len(verts) - 1) for i in range(8)]
    part('helm', verts, faces, M['iron'], inside=h(0, 0.0, 0.25))
    cone('helm-spike', h(0, 0.02, 0.4), h(*SPIKE), 0.03, M['trim'], n=4, back=None)
    front = rings[0][6].y
    verts = [h(-0.022, 0, 0.21), h(0.022, 0, 0.21), h(0.018, 0, 0.11), h(-0.018, 0, 0.11)]
    for v, y in zip(verts, (front, front, front - 0.04, front - 0.04)):
        v.y = y - 0.004
    part('nose-guard', verts, [(0, 1, 2, 3)], M['iron'], outward=V(0, -1, 0))
    y = (rings[0][6].y + rings[1][6].y) / 2 - 0.012

    def flat(points, lift):
        out = [h(x, 0, z) for x, z in points]
        for v in out:
            v.y = y - lift
        return out

    part('helm-eye', flat(EYE, 0.0), [(0, 1, 2, 3)], M['device'], outward=V(0, -1, 0))
    part('helm-pupil', flat(SLIT, 0.004), [(0, 1, 2, 3)], M['pupil'], outward=V(0, -1, 0))


def main():
    rig = shagrat.build(helm=helm)
    finish('shagrat-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
