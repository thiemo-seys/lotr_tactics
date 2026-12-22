import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from book import marked_leg, stance
from kit import MOUNTED_BOOK_BUDGET, V, bone, finish, loft, material, part, tube
from mounts import FORE_RAISED

bandobras = importlib.import_module('bandobras')
M = bandobras.M

HOOD_COLOUR = 0x4F6B3A
LINING = 0x3A4F2B

RAISED_ELBOW, RAISED_WRIST = V(-0.31, 0.04, 1.03), V(-0.26, 0.0, 1.17)
RAISED_CLUB = V(-0.25, 0.75, 0.6).normalized()
PONY = 0.82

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
    with bone('cape'):
        part('hood', verts, faces, [M['hood'], M['lining']], face_mats, inside=bandobras.carried(V(0, 0.12, 0.5)))


def club_ring():
    elbow, wrist, up = bandobras.R_ELBOW, bandobras.R_WRIST, bandobras.CLUB_UP
    at = wrist + 0.032 * (wrist - elbow).normalized() + RING_AT * up
    radius = bandobras.club_radius(RING_AT) + RING_OVER
    with bone('hand_r'):
        tube('club-ring', at, at + RING_LONG * up, [(0, radius), (1, radius + 0.002)], M['trim'])


def outfit():
    hood()
    club_ring()


def roaring():
    fighting = bandobras.R_ELBOW, bandobras.R_WRIST, bandobras.CLUB_UP
    bandobras.R_ELBOW, bandobras.R_WRIST, bandobras.CLUB_UP = RAISED_ELBOW, RAISED_WRIST, RAISED_CLUB
    bandobras.build(gear=outfit, raised='left')
    bandobras.R_ELBOW, bandobras.R_WRIST, bandobras.CLUB_UP = fighting
    marked_leg('fore_l', [PONY * (FORE_RAISED[k] + V(0.13, 0, 0)) for k in (0, 1, 2, 4)])


def main():
    moment = stance(roaring)
    rig = bandobras.build(gear=outfit)
    finish('bandobras-3', budget=MOUNTED_BOOK_BUDGET, rig=rig.booked(moment))


if __name__ == '__main__':
    main()
