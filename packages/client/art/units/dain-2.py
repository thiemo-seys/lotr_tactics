import importlib
import math
import os
import sys

from mathutils import Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import GEAR_BUDGET, V, bent_tube, bone, finish, part, segment, tube

dain = importlib.import_module('dain')
M = dain.M


SWORD_THROAT = V(0.265, 0.2, 0.375)
SWORD_DOWN = V(-0.492, 0.413, -0.766).normalized()
SWORD_TWIST = 120
SCABBARD = 0.27
SCABBARD_HALF = [(0.056, 0.02), (0.052, 0.019), (0.046, 0.017)]
CHAPE = 0.07
GRIP = 0.072
LOCKET = 0.04
GUARD = [(-0.118, (0.024, 0.022)), (-0.07, (0.018, 0.026)), (0.0, (0.02, 0.03)), (0.07, (0.018, 0.026)),
         (0.118, (0.024, 0.022))]
GUARD_DROP = 0.018
GRIP_RINGS = (0.3, 0.7)


def sword():
    with bone('hips'):
        sword_parts()


def lens(name, points, halves, broad, mat, start=None, end=None):
    return bent_tube(name, points, halves, mat, n=6, side=broad, start=start, end=end)


def sword_parts():
    down = SWORD_DOWN
    broad = V(1, 0, 0).cross(down).normalized()
    broad = Matrix.Rotation(math.radians(SWORD_TWIST), 3, down) @ broad
    throat, chape = SWORD_THROAT, SWORD_THROAT + (SCABBARD - CHAPE) * down
    points = [throat, throat.lerp(chape, 0.5), chape]
    lens('scabbard', points, SCABBARD_HALF, broad, M['leather'], start='cap')
    tip = chape + CHAPE * down
    lens('chape', [chape - 0.012 * down, chape + 0.45 * CHAPE * down],
         [(SCABBARD_HALF[-1][0] + 0.006, SCABBARD_HALF[-1][1] + 0.005), (0.032, 0.016)], broad, M['trim'], end=tip)
    lens('locket', [throat - 0.012 * down, throat + LOCKET * down],
         [(SCABBARD_HALF[0][0] + 0.007, SCABBARD_HALF[0][1] + 0.006),
          (SCABBARD_HALF[0][0] + 0.006, SCABBARD_HALF[0][1] + 0.006)], broad, M['trim'])

    up = -down
    guard = throat + 0.026 * up
    bar = [guard + w * broad - (abs(w) / 0.118) ** 2 * GUARD_DROP * up for w, _ in GUARD]
    bent_tube('guard', bar, [r for _, r in GUARD], M['trim'], n=4, phase=45, side=up, start='cap', end='cap')
    grip_from, grip_to = guard + 0.02 * up, guard + (0.02 + GRIP) * up
    tube('grip', grip_from, grip_to, [(0, 0.021), (0.5, 0.023), (1, 0.019)], M['leather'], n=6)
    for k, t in enumerate(GRIP_RINGS):
        at = grip_from.lerp(grip_to, t)
        tube(f'grip-ring-{k}', at - 0.006 * up, at + 0.006 * up, [(0, 0.025), (1, 0.025)], M['trim'], n=6)
    pommel = grip_to
    ring = segment(pommel + 0.022 * up, pommel + up, [(0, 0.04)], 6, 30)[0]
    verts = ring + [pommel - 0.002 * up, pommel + 0.05 * up]
    faces = [(i, (i + 1) % 6, 6) for i in range(6)] + [(i, (i + 1) % 6, 7) for i in range(6)]
    part('pommel', verts, faces, M['trim'], inside=pommel + 0.022 * up)


def main():
    rig = dain.build(sword=sword)
    finish('dain-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
