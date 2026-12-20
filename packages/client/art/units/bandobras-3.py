import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import MOUNTED_BOOK_BUDGET, V, finish, loft, material, part, tube, unbound

bandobras = importlib.import_module('bandobras')
M = bandobras.M

HOOD_COLOUR = 0x4F6B3A
LINING = 0x3A4F2B

RAISED_ELBOW, RAISED_WRIST = V(-0.31, 0.04, 1.03), V(-0.26, 0.0, 1.17)
RAISED_CLUB = V(-0.25, 0.75, 0.6).normalized()

HOOD = [
    (V(0, 0.104, 0.63), V(0.086, 0.058, 0.6), 2.0),
    (V(0, 0.152, 0.612), V(0.104, 0.078, 0.59), 2.0),
    (V(0, 0.18, 0.596), V(0.122, 0.096, 0.576), 2.0),
    (V(0, 0.186, 0.55), V(0.13, 0.1, 0.548), 1.7),
    (V(0, 0.2, 0.48), V(0.132, 0.128, 0.49), 1.6),
    (V(0, 0.218, 0.41), V(0.09, 0.175, 0.43), 1.5),
]
HOOD_PEAK = V(0, 0.222, 0.33)
HOOD_LINED = 2
HOOD_SEAM = 0.012
RING_AT, RING_LONG, RING_OVER = 0.28, 0.03, 0.004


def hood():
    M['hood'] = material('hood', HOOD_COLOUR, roughness=0.9)
    M['lining'] = material('lining', LINING, roughness=0.9)
    rings = []
    for k, (centre, end, q) in enumerate(HOOD):
        ring = []
        for i in range(7):
            u = (i - 3) / 3
            w = 1 - abs(u) ** q
            p = V(u * end.x, end.y + (centre.y - end.y) * w, end.z + (centre.z - end.z) * w)
            if i == 3 and k > HOOD_LINED:
                p.y += HOOD_SEAM
            ring.append(bandobras.carried(p))
        rings.append(ring)
    verts, faces, bands = loft(rings, closed=False)
    face_mats = [1 if b < HOOD_LINED else 0 for b in bands]
    last = (len(rings) - 1) * 7
    verts.append(bandobras.carried(HOOD_PEAK))
    faces += [(last + i, last + i + 1, len(verts) - 1) for i in range(6)]
    face_mats += [0] * 6
    part('hood', verts, faces, [M['hood'], M['lining']], face_mats, inside=bandobras.carried(V(0, 0.12, 0.5)))
    fist = RAISED_WRIST + 0.032 * (RAISED_WRIST - RAISED_ELBOW).normalized()
    at = fist + RING_AT * RAISED_CLUB
    radius = bandobras.club_radius(RING_AT) + RING_OVER
    tube('club-ring', at, at + RING_LONG * RAISED_CLUB, [(0, radius), (1, radius + 0.002)], M['trim'])


def main():
    bandobras.R_ELBOW, bandobras.R_WRIST, bandobras.CLUB_UP = RAISED_ELBOW, RAISED_WRIST, RAISED_CLUB
    bandobras.build(gear=hood, raised='left')
    unbound()
    finish('bandobras-3', budget=MOUNTED_BOOK_BUDGET)


if __name__ == '__main__':
    main()
