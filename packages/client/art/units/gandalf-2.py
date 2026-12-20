import importlib
import os
import sys

from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import GEAR_BUDGET, V, finish, loft, material, part, tube

gandalf = importlib.import_module('gandalf')
M = gandalf.M

BLADE = 0xD6D7D3
FULLER = 0x9AA0A6

SWORD_UP = V(0.22, -0.14, 1.0).normalized()
GUARD = 0.062
GRIP_LENGTH = 0.13
BLADE_LENGTH = 0.58
EDGE = [(0.0, 0.036, 0.011, 0.01), (0.82, 0.03, 0.008, 0.008), (0.92, 0.02, 0.004, 0.006)]


def make_materials():
    M.update(
        blade=material('blade', BLADE, roughness=0.3, metallic=0.1),
        fuller=material('fuller', FULLER, roughness=0.4, metallic=0.1),
    )


def sword_frame(up):
    across = up.cross(V(0, 1, 0)).normalized()
    return across, up.cross(across)


def glamdring(fist, up=SWORD_UP):
    make_materials()
    up = Vector(up).normalized()
    across, thick = sword_frame(up)
    guard = Vector(fist) + GUARD * up

    def section(t, w, f, d):
        c = guard + t * BLADE_LENGTH * up
        return [c + w * across, c + f * across + d * thick, c - f * across + d * thick, c - w * across,
                c - f * across - d * thick, c + f * across - d * thick]

    rings = [section(*s) for s in EDGE]
    verts, faces, _ = loft(rings)
    face_mats = [1 if k % 6 in (1, 4) else 0 for k in range(len(faces))]
    tip = guard + BLADE_LENGTH * up
    verts.append(tip)
    last = (len(rings) - 1) * 6
    faces += [(last + i, last + (i + 1) % 6, len(verts) - 1) for i in range(6)]
    face_mats += [0] * 6
    part('blade', verts, faces, [M['blade'], M['fuller']], face_mats,
         inside=lambda c: guard + (c - guard).dot(up) * up)

    gandalf.guard(guard, -up, across, thick)
    pommel = guard - GRIP_LENGTH * up
    tube('grip', pommel, guard, [(0, 0.016), (1, 0.017)], M['leather'], n=5)
    gandalf.pommel(pommel - 0.006 * up, -up)


def drawn(fist):
    glamdring(fist)


def main():
    rig = gandalf.build(sword=drawn, grip=SWORD_UP)
    finish('gandalf-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
