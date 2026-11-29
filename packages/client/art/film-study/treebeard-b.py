"""Film-look study: Treebeard, design b, "Rowan-like" (designs.json, README.md).

The oak-like Treebeard (treebeard-a.py) grown as a rowan: taller and thinner, on longer legs, with
longer, slimmer branch arms, a narrow face of paler, smoother bark, and clusters of red berries in the
leaves of his crown, his shoulders and his arm. Still towering, but less bulky; less moss, a lighter
beard. He keeps his boulder and the 1★ rig: this script imports treebeard-a.py, changes its numbers
and builds him with them, so he has the same 19 bones and the same clips.

Team colour is on his leaves, as in design a; the berries are a red of their own.

    film-study/make.sh treebeard-b

Coordinates are Blender's: z up, the model faces -Y, so his right hand is at -X.
"""

import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import LARGE_BUDGET, V, finish  # noqa: E402

a = importlib.import_module('treebeard-a')

# Rowan colours: paler, greyer bark, and red berries.
a.BARK, a.FURROW, a.FACE, a.ROOT = 0x6A5A44, 0x4A3F31, 0x80705A, 0x54463A
a.BERRY = 0xB33A2A

# Longer legs: the body above them is raised by LIFT, and the hips with it.
a.LIFT = 0.2
a.LEGS = [
    ('right', V(-0.15, 0.04, 1.18), V(-0.22, 0.01, 0.64), V(-0.26, 0.1, 0.07), -14),
    ('left', V(0.15, -0.0, 1.18), V(0.23, -0.11, 0.64), V(0.26, -0.1, 0.07), 12),
]
a.LEG_RADII = [0.16, 0.13, 0.14, 0.15]
a.LEG_GROOVE = 0.22
a.FOOT = [(0.0, -0.03, 0.2, 0.22), (0.1, -0.01, 0.16, 0.17), (0.2, 0.0, 0.1, 0.1)]
a.TOES = [(-60, 0.17, 0.04), (-28, 0.25, 0.045), (0, 0.29, 0.05), (28, 0.24, 0.045), (60, 0.16, 0.04)]

# A slimmer trunk (in the body's own heights, before it is raised).
a.TRUNK = [
    (0.80, 0.24, 0.2, 0.0),
    (1.00, 0.33, 0.265, 0.0),
    (1.20, 0.34, 0.27, 0.0),
    (1.40, 0.36, 0.275, 0.005),
    (1.53, 0.36, 0.26, 0.015),
    (1.63, 0.29, 0.22, 0.02),
    (1.70, 0.19, 0.17, 0.02),
]
a.WAIST_INSIDE = (1.12, 0.3, 0.235, 0.0)
a.GROOVE = 0.2
a.BURLS = [
    (V(0.25, -0.2, 1.08), (0.08, 0.06, 0.09), 81),
    (V(-0.3, -0.14, 1.43), (0.07, 0.06, 0.08), 82),
]
a.MOSS_CLUMPS = []  # a rowan carries little moss
a.SHOULDER_TWIGS = [
    ([V(0.24, 0.15, 1.6), V(0.31, 0.22, 1.84), V(0.35, 0.26, 2.02)], [0.04, 0.026],
     (V(0.36, 0.26, 2.06), (0.12, 0.1, 0.1), 32)),
    ([V(-0.24, 0.14, 1.6), V(-0.3, 0.23, 1.8), V(-0.33, 0.28, 1.95)], [0.036, 0.024],
     (V(-0.34, 0.28, 1.98), (0.1, 0.09, 0.09), 31)),
]

# A narrow face: the head drawn in from the sides, the eyes, brows and moustache closer together,
# and a thinner nose.
a.HEAD = [(z, 0.8 * rx, 0.92 * ry, cy, push) for z, rx, ry, cy, push in a.HEAD]
a.FACE_WIDTH = 0.8
a.NOSE_RADII = (0.045, 0.045, 0.05)

# A lighter beard, narrower, lying closer on the slimmer trunk.
a.BEARD_LEVELS = [[(0.78 * x, y + (0.0 if k == 0 else 0.075), z) for x, y, z in level]
                  for k, level in enumerate(a.BEARD_LEVELS)]
a.BEARD = 0x9A9A80
a.BEARD_TWIGS = [([V(0.78 * p.x, p.y + 0.075, p.z) for p in points], radii) for points, radii in a.BEARD_TWIGS]

# Longer, slimmer arms, closer in.
a.R_SHOULDER, a.R_ELBOW = V(-0.37, 0.03, 1.5), V(-0.52, 0.12, 1.02)
a.L_SHOULDER, a.L_ELBOW, a.L_WRIST = V(0.37, 0.03, 1.5), V(0.54, 0.1, 1.0), V(0.59, -0.14, 0.76)
a.ARM_RADII = (0.1, 0.088, 0.078, 0.07, 0.06)
a.BOULDER = V(-0.58, -0.3, 1.02)
a.BOULDER_INSIDE = V(0, 0.03, 1.3)

# A slender crown, more upright, berries among its leaves.
a.CROWN_BRANCHES = [
    ([V(0.0, 0.06, 2.1), V(0.0, 0.1, 2.32), V(-0.01, 0.16, 2.5), V(-0.02, 0.2, 2.62)], [0.06, 0.045, 0.03]),
    ([V(0.06, 0.03, 2.1), V(0.15, 0.06, 2.27), V(0.23, 0.11, 2.4), V(0.28, 0.15, 2.48)], [0.05, 0.036, 0.024]),
    ([V(-0.06, 0.04, 2.1), V(-0.15, 0.08, 2.26), V(-0.22, 0.13, 2.38), V(-0.27, 0.18, 2.45)], [0.05, 0.036, 0.024]),
    ([V(0.0, 0.1, 2.32), V(0.1, 0.07, 2.44), V(0.15, 0.06, 2.51)], [0.024, 0.016]),
    ([V(-0.15, 0.08, 2.26), V(-0.12, 0.0, 2.38), V(-0.1, -0.02, 2.45)], [0.022, 0.014]),
]
a.BERRY_RADIUS = 0.042
a.BERRY_CLUSTER = [1.2 * p for p in a.BERRY_CLUSTER]
a.CROWN_LEAVES = [
    (V(-0.02, 0.2, 2.63), (0.2, 0.16, 0.14), 1),
    (V(0.28, 0.15, 2.48), (0.14, 0.12, 0.11), 2),
    (V(-0.27, 0.18, 2.45), (0.14, 0.12, 0.11), 3),
    (V(0.15, 0.06, 2.52), (0.11, 0.1, 0.09), 4),
    (V(-0.1, -0.02, 2.46), (0.1, 0.09, 0.08), 5),
    (V(0.14, 0.26, 2.55), (0.13, 0.11, 0.1), 6),
    (V(-0.16, 0.28, 2.52), (0.12, 0.1, 0.1), 7),
]


def main():
    # Over the 300,000 bytes a Large 1★ model may have, as design a is; the next limit up (geared()).
    finish('treebeard', budget=LARGE_BUDGET, rig=a.build().geared())


if __name__ == '__main__':
    main()
