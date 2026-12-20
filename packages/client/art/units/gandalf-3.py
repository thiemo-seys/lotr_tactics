import importlib
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import BOOK_BUDGET, V, finish, loft, part, unbound

gandalf = importlib.import_module('gandalf')
gear = importlib.import_module('gandalf-2')
M = gandalf.M

WHITE = {'robe': 0xD9D3C6, 'cloak': 0xC9C2B4, 'lining': 0xA8A193, 'hair': 0xECEAE4, 'wood': 0xD3CBBA}
UPRIGHT = 0.03

L_ELBOW = V(0.37, 0.045, 0.93)
L_FIST = V(0.40, -0.10, 1.16)
SWORD_UP = V(0.22, -0.14, 1.0).normalized()

N_CAP = 12
CAP = [
    ((1.445, 1.4, 1.38), (0.148, 0.134, 0.162), 0.012),
    ((1.488, 1.47, 1.458), (0.118, 0.1, 0.13), 0.008),
]
CAP_TOP = V(0, 0.012, 1.518)


def cap_ring(z, r, ridge):
    (front, side, back), (rx, ry_front, ry_back) = z, r
    ring = []
    for i in range(N_CAP):
        a = math.radians(-90) + math.tau * i / N_CAP
        s = math.sin(a)
        k = 1 + (ridge / rx if i % 2 else 0.0)
        height = side + (back - side) * s if s > 0 else side + (front - side) * -s
        ry = ry_back if s > 0 else ry_front
        ring.append(V(k * rx * math.cos(a), 0.012 + k * ry * s, height))
    return ring


def bare_head():
    rings = [cap_ring(*level) for level in CAP]
    verts, faces, _ = loft(rings)
    apex, last = len(verts), (len(rings) - 1) * N_CAP
    verts.append(CAP_TOP)
    faces += [(last + i, last + (i + 1) % N_CAP, apex) for i in range(N_CAP)]
    part('hair-crown', verts, faces, M['hair'], inside=V(0, 0.01, 1.34))


def livery_mantle():
    gandalf.mantle(M['team'])


def raised(fist):
    gear.glamdring(fist, SWORD_UP)


def main():
    gandalf.build(sword=raised, grip=SWORD_UP, raised=(L_ELBOW, L_FIST), colours=WHITE, hat=bare_head,
                  collar=livery_mantle, bowed=UPRIGHT)
    unbound()
    finish('gandalf-3', budget=BOOK_BUDGET)


if __name__ == '__main__':
    main()
