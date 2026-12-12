import importlib
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import BOOK_BUDGET, V, cone, finish, loft, material, part, unbound

alatar = importlib.import_module('alatar')
M = alatar.M

CLOAK = 0x8A8174
FIRE = 0x7CCBEB

RAISED_ELBOW, RAISED_WRIST = V(0.34, -0.03, 0.94), V(0.31, -0.25, 1.1)

CLOAK_LEVELS = [
    (1.16, 1.18, 0.122, 0.112, 0.02, 0.0, 30),
    (1.07, 1.1, 0.262, 0.192, 0.012, 0.0, 44),
    (0.72, 0.6, 0.31, 0.25, 0.03, 0.02, 62),
    (0.52, 0.36, 0.33, 0.276, 0.036, 0.03, 70),
]
N_CLOAK = 11


def cloak_ring(front, back, rx, ry, cy, fold, opening):
    ring = []
    for i in range(N_CLOAK):
        a = math.radians(-90 + opening + (360 - 2 * opening) * i / (N_CLOAK - 1))
        z = front + (back - front) * (1 + math.sin(a)) / 2
        k = 1 + (fold / ry if i % 2 else 0)
        ring.append(V(k * rx * math.cos(a), cy + k * ry * math.sin(a), z))
    return ring


def flame(name, base, height, radius, lean):
    for k, (dx, dy, h, w) in enumerate(((0.0, 0.0, 1.0, 1.0), (1.0, 0.2, 0.62, 0.7), (-0.9, 0.3, 0.68, 0.7),
                                        (0.1, -1.0, 0.55, 0.65))):
        root = base + V(dx * radius, dy * radius, 0)
        flare = V(dx, dy, 0) * 0.45
        tip = root + h * height * (V(lean.x, lean.y, 1) + flare).normalized()
        cone(f'{name}-{k}', root, tip, radius * w, M['fire'], n=5, phase=18 * k, back=root - V(0, 0, 0.25 * radius))


def road():
    M['cloak'] = material('cloak', CLOAK, roughness=0.9)
    M['fire'] = material('fire', FIRE, roughness=0.5, emission=FIRE, emission_strength=1.5)
    rings = [cloak_ring(*level) for level in CLOAK_LEVELS]
    verts, faces, _ = loft(rings, closed=False)
    part('cloak', verts, faces, M['cloak'], inside=lambda c: V(0, 0.02, c.z))
    edge = rings[1][0]
    cone('cloak-clasp', edge + V(0, 0.004, -0.02), edge + V(0.0, -0.016, -0.02), 0.028, M['trim'], n=6, back=None)

    ahead = RAISED_WRIST - RAISED_ELBOW
    ahead = V(ahead.x, ahead.y, 0).normalized()
    palm = RAISED_WRIST + 0.05 * ahead + V(0, 0, 0.02)
    flame('flame', palm, 0.2, 0.04, V(0.0, 0.08, 0))
    top = alatar.STAFF_GRIP + (alatar.CRYSTAL_AT + 0.02) * alatar.STAFF_UP
    flame('staff-fire', top, 0.15, 0.03, V(-0.05, 0.05, 0))


def main():
    alatar.L_ELBOW, alatar.L_WRIST = RAISED_ELBOW, RAISED_WRIST
    alatar.build(gear=road)
    unbound()
    finish('alatar-3', budget=BOOK_BUDGET)


if __name__ == '__main__':
    main()
