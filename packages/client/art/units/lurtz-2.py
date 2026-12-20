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
BLADE = [(0.0, 0.044, 0.026, 0.024, 0.011), (0.58, 0.054, 0.034, 0.03, 0.01), (0.8, 0.057, 0.036, 0.032, 0.009)]
BLADE_MATS = [0, 1, 1, 1, 0]
POINT = (1.0, -0.018)
SPUR = (0.6, 0.74, 0.022)
GRIP = 0.1
GRIP_BANDS = [(0, 0.018), (0.3, 0.019), (0.5, 0.017), (0.75, 0.019), (1, 0.018)]
BELT_RING = V(0.22, -0.01, 0.6)
FROG_LOOP = 0.06


def frame():
    down = SWORD_DOWN.normalized()
    face = (SWORD_FACE - SWORD_FACE.dot(down) * down).normalized()
    return down, face, down.cross(face).normalized()


def blade():
    down, face, width = frame()
    guard = SWORD_GUARD
    rings = []
    for t, edge, bevel, back, thick in BLADE:
        c = guard + t * BLADE_LENGTH * down
        rings.append([c + edge * width, c + bevel * width + thick * face, c - back * width + thick * face,
                      c - back * width - thick * face, c + bevel * width - thick * face])
    verts, faces, bands = loft(rings)
    face_mats = [BLADE_MATS[k % 5] for k in range(len(faces))]
    t, across = POINT
    tip, last = len(verts), (len(rings) - 1) * 5
    verts.append(guard + t * BLADE_LENGTH * down + across * width)
    faces += [(last + i, last + (i + 1) % 5, tip) for i in range(5)]
    face_mats += BLADE_MATS
    part('blade', verts, faces, [M['steel'], M['iron']], face_mats, inside=nearest_on_line(guard, guard + down))

    start, end, rise = SPUR
    back = BLADE[-1][3]
    spine = [guard + t * BLADE_LENGTH * down - back * width for t in (start, end)]
    verts = spine + [spine[1] + 0.012 * down - rise * width]
    part('blade-spur', verts, [(0, 1, 2)], M['iron'], outward=face)


def hilt():
    down, face, width = frame()
    guard = SWORD_GUARD
    box('guard', guard - 0.004 * down, [down, width, face], (0.014, 0.08, 0.022), M['trim'], 0.8)
    end = guard - GRIP * down
    tube('grip', end, guard, GRIP_BANDS, [M['leather'], M['strap']], [0, 1, 0, 1], n=4, phase=45)
    cone('pommel', end, end - 0.036 * down, 0.03, M['trim'], n=4, phase=45, back=end + 0.012 * down)


def frog():
    down, face, width = frame()
    below = SWORD_GUARD + FROG_LOOP * down
    tube('frog', BELT_RING, below - 0.01 * face, [(0, 0.016), (1, 0.016)], M['strap'], n=4, phase=45)
    box('frog-loop', below, [down, width, face], (0.013, 0.062, 0.017), M['strap'])


def sword():
    M['steel'] = material('steel', STEEL, roughness=0.4, metallic=0.1)
    before = set(bpy.context.scene.objects)
    with bone('hips'):
        blade()
        hilt()
        frog()
    for obj in lurtz.new_objects(before):
        obj.data.transform(yaw(HIPS_YAW).to_4x4())


def main():
    rig = lurtz.build(sword=sword)
    finish('lurtz-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
