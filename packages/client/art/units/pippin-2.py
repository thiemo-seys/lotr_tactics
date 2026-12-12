import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import (
    GEAR_BUDGET,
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

pippin = importlib.import_module('pippin')
M = pippin.M

BLADE = 0xCED3D6


BLADE_ALONG = V(0.45, -0.45, 0.77).normalized()
BLADE_LENGTH = 0.34
BLADE_STATIONS = [(0.0, 0.022, 0.008), (0.55, 0.03, 0.008), (0.84, 0.02, 0.006)]


def barrow_blade():
    M['steel'] = material('steel', BLADE, roughness=0.4, metallic=0.1)
    wrist, end = pippin.twisted(pippin.L_WRIST), pippin.twisted(pippin.L_FIST)
    fist = wrist + 0.03 * (end - wrist).normalized()

    along = BLADE_ALONG
    forward = V(0, -1, 0)
    flat = (forward - forward.dot(along) * along).normalized()
    width = flat.cross(along)
    guard = fist + 0.055 * along
    rings = []
    for t, w, th in BLADE_STATIONS:
        c = guard + t * BLADE_LENGTH * along
        rings.append([c + w * width, c + th * flat, c - w * width, c - th * flat])
    verts, faces, _ = loft(rings)
    tip, last = len(verts), (len(rings) - 1) * 4
    verts.append(guard + BLADE_LENGTH * along)
    faces += [(last + i, last + (i + 1) % 4, tip) for i in range(4)]

    with bone('forearm_l'):
        part('blade', verts, faces, M['steel'], inside=nearest_on_line(guard, guard + along))
        box('guard', guard, [along, width, flat], (0.011, 0.056, 0.016), M['trim'], 0.8)
        end = fist - 0.058 * along
        tube('grip', end, guard, [(0, 0.015), (1, 0.015)], M['leather'], n=4, phase=45)
        cone('pommel', end, end - 0.03 * along, 0.023, M['trim'], n=4, phase=45, back=end + 0.012 * along)


def main():
    rig = pippin.build(blade=barrow_blade)
    finish('pippin-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
