import importlib
import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import (
    GEAR_BUDGET,
    STEEL,
    V,
    bone,
    box,
    cone,
    finish,
    loft,
    material,
    nearest_on_line,
    part,
    tube,
)

lurtz = importlib.import_module('lurtz')
M = lurtz.M
HIPS_YAW, yaw = lurtz.HIPS_YAW, lurtz.yaw


SWORD_GUARD = V(0.3, 0.0, 0.53)
SWORD_DOWN = V(0.12, 0.22, -1.0)
SWORD_FACE = V(0.3, 1.0, 0.0)
BLADE_LENGTH = 0.33
BLADE = [(0.0, 0.046, 0.012), (0.7, 0.056, 0.011), (0.86, 0.047, 0.009)]
BELT_RING = V(0.22, -0.01, 0.6)


def sword():
    M['steel'] = material('steel', STEEL, roughness=0.4, metallic=0.1)
    before = set(bpy.context.scene.objects)
    down = SWORD_DOWN.normalized()
    face = (SWORD_FACE - SWORD_FACE.dot(down) * down).normalized()
    width = down.cross(face).normalized()
    guard = SWORD_GUARD
    with bone('hips'):
        rings = []
        for t, w, th in BLADE:
            c = guard + t * BLADE_LENGTH * down
            rings.append([c + w * width, c + th * face, c - w * width, c - th * face])
        verts, faces, _ = loft(rings)
        tip, last = len(verts), (len(rings) - 1) * 4
        verts.append(guard + BLADE_LENGTH * down)
        faces += [(last + i, last + (i + 1) % 4, tip) for i in range(4)]
        part('blade', verts, faces, M['steel'], inside=nearest_on_line(guard, guard + down))

        box('guard', guard, [down, width, face], (0.015, 0.078, 0.024), M['trim'], 0.85)
        end = guard - 0.1 * down
        tube('grip', end, guard, [(0, 0.017), (1, 0.017)], M['leather'], n=4, phase=45)
        cone('pommel', end, end - 0.034 * down, 0.03, M['trim'], n=4, phase=45, back=end + 0.012 * down)

        below = guard + 0.04 * down
        tube('frog', BELT_RING, below, [(0, 0.016), (1, 0.016)], M['leather'], n=4, phase=45)

    for obj in lurtz.new_objects(before):
        obj.data.transform(yaw(HIPS_YAW).to_4x4())


def main():
    rig = lurtz.build(sword=sword)
    finish('lurtz-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
