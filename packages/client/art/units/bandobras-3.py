import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import MOUNTED_BOOK_BUDGET, V, finish, loft, material, part, tube, unbound

bandobras = importlib.import_module('bandobras')
M = bandobras.M

HOOD = 0x4F6B3A

RAISED_ELBOW, RAISED_WRIST = V(-0.31, 0.04, 1.03), V(-0.26, 0.0, 1.17)
RAISED_CLUB = V(-0.25, 0.75, 0.6).normalized()


def hood():
    M['hood'] = material('hood', HOOD, roughness=0.9)
    levels = [
        [(-0.11, 0.06, 0.585), (0.0, 0.1, 0.6), (0.11, 0.06, 0.585)],
        [(-0.15, 0.14, 0.56), (0.0, 0.19, 0.58), (0.15, 0.14, 0.56)],
        [(-0.1, 0.17, 0.47), (0.0, 0.2, 0.44), (0.1, 0.17, 0.47)],
    ]
    rings = [[bandobras.carried(V(*p)) for p in level] for level in levels]
    verts, faces, _ = loft(rings, closed=False)
    part('hood', verts, faces, M['hood'], inside=bandobras.carried(V(0, 0.05, 0.5)))
    tip = bandobras.carried(V(0.0, 0.22, 0.36))
    part('hood-point', [rings[-1][0], rings[-1][1], rings[-1][2], tip], [(0, 1, 3), (1, 2, 3)], M['hood'],
         inside=bandobras.carried(V(0, 0.12, 0.45)))
    fist = RAISED_WRIST + 0.032 * (RAISED_WRIST - RAISED_ELBOW).normalized()
    at = fist + 0.28 * RAISED_CLUB
    tube('club-ring', at, at + 0.03 * RAISED_CLUB, [(0, 0.04), (1, 0.042)], M['trim'])


def main():
    bandobras.R_ELBOW, bandobras.R_WRIST, bandobras.CLUB_UP = RAISED_ELBOW, RAISED_WRIST, RAISED_CLUB
    bandobras.build(gear=hood, raised='left')
    unbound()
    finish('bandobras-3', budget=MOUNTED_BOOK_BUDGET)


if __name__ == '__main__':
    main()
