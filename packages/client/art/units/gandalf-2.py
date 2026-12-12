import importlib
import os
import sys

from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import GEAR_BUDGET, V, box, finish, loft, material, nearest_on_polyline, part, tube

gandalf = importlib.import_module('gandalf')
M = gandalf.M

BLADE = 0xD6D7D3


FIST = gandalf.HILT + 0.075 * gandalf.HILT_DIR
SWORD_UP = V(0.22, -0.14, 1.0).normalized()
GUARD = 0.062
GRIP_LENGTH = 0.13
BLADE_LENGTH = 0.58
BLADE_WIDTH, BLADE_THICK = 0.034, 0.009
POINT = 0.84


def drawn():
    M['blade'] = material('blade', BLADE, roughness=0.3, metallic=0.1)
    width = SWORD_UP.cross(V(0, 1, 0)).normalized()
    thick = SWORD_UP.cross(width)
    guard = Vector(FIST) + GUARD * SWORD_UP
    box('crossguard', guard, [SWORD_UP, width, thick], (0.014, 0.08, 0.02), M['trim'], 0.8)

    rings = []
    for t, k in ((0.0, 1.0), (POINT, 0.82)):
        c = guard + t * BLADE_LENGTH * SWORD_UP
        rings.append([c + k * BLADE_WIDTH * width, c + k * BLADE_THICK * thick,
                      c - k * BLADE_WIDTH * width, c - k * BLADE_THICK * thick])
    verts, faces, _ = loft(rings)
    tip = len(verts)
    verts.append(guard + BLADE_LENGTH * SWORD_UP)
    faces += [(4 + i, 4 + (i + 1) % 4, tip) for i in range(4)]
    part('blade', verts, faces, M['blade'], inside=nearest_on_polyline([guard, verts[tip]]))

    pommel = guard - GRIP_LENGTH * SWORD_UP
    tube('grip', pommel, guard, [(0, 0.016), (1, 0.016)], M['leather'], n=4, phase=45)
    verts = [pommel + 0.026 * d for d in (width, thick, -width, -thick)]
    verts += [pommel + 0.02 * SWORD_UP, pommel - 0.03 * SWORD_UP]
    faces = [(i, (i + 1) % 4, 4) for i in range(4)] + [(i, (i + 1) % 4, 5) for i in range(4)]
    part('pommel', verts, faces, M['trim'], inside=pommel)


def main():
    rig = gandalf.build(sword=drawn)
    finish('gandalf-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
