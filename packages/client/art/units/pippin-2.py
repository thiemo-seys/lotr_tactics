import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import (
    GEAR_BUDGET,
    V,
    bent_tube,
    bone,
    cone,
    finish,
    loft,
    material,
    part,
    tube,
)

pippin = importlib.import_module('pippin')
M = pippin.M

BLADE = 0xCED3D6
FULLER = 0x8C969E

BLADE_ALONG = pippin.L_GRIP.normalized()
BLADE_LENGTH = 0.34
BLADE_STATIONS = [(0.0, 0.019, 0.008, 0.0065), (0.18, 0.026, 0.01, 0.007), (0.52, 0.031, 0.011, 0.0075),
                  (0.8, 0.021, 0.0075, 0.0055), (0.92, 0.011, 0.004, 0.004)]
FULLER_BANDS = 3
GUARD = 0.055
QUILLON = [(0.026, -0.002, (0.009, 0.008)), (0.046, 0.008, (0.006, 0.006)), (0.054, 0.022, (0.004, 0.004))]
POMMEL = 0.058
GRIP_RADII = [(0, 0.0145), (0.45, 0.0155), (1, 0.0145)]


def steel():
    M['steel'] = material('steel', BLADE, roughness=0.4, metallic=0.1)
    M['fuller'] = material('fuller', FULLER, roughness=0.45, metallic=0.1)


def blade_frame(along):
    forward = V(0, -1, 0)
    flat = (forward - forward.dot(along) * along).normalized()
    return along, flat.cross(along), flat


def blade_at(fist, along):
    steel()
    along, width, flat = blade_frame(along)
    guard = fist + GUARD * along

    def section(t, w, f, d):
        c = guard + t * BLADE_LENGTH * along
        return [c + w * width, c + f * width + d * flat, c - f * width + d * flat, c - w * width,
                c - f * width - d * flat, c + f * width - d * flat]

    rings = [section(*s) for s in BLADE_STATIONS]
    verts, faces, bands = loft(rings)
    mats = [1 if k % 6 in (1, 4) and b < FULLER_BANDS else 0 for k, b in enumerate(bands)]
    verts.append(guard + BLADE_LENGTH * along)
    last = (len(rings) - 1) * 6
    faces += [(last + i, last + (i + 1) % 6, len(verts) - 1) for i in range(6)]
    mats += [0] * 6
    part('blade', verts, faces, [M['steel'], M['fuller']], mats,
         inside=lambda c: guard + (c - guard).dot(along) * along)
    hilt(fist, along, width, flat)


def hilt(fist, along, width, flat):
    guard = fist + GUARD * along
    left = [guard - s * width + h * along for s, h, _ in reversed(QUILLON)]
    right = [guard + s * width + h * along for s, h, _ in QUILLON]
    radii = [r for _, _, r in reversed(QUILLON)] + [(0.012, 0.01)] + [r for _, _, r in QUILLON]
    ends = [left[0] + 0.01 * (left[0] - left[1]).normalized(), right[-1] + 0.01 * (right[-1] - right[-2]).normalized()]
    bent_tube('guard', left + [guard] + right, radii, M['trim'], n=4, phase=45, side=flat, start=ends[0], end=ends[1])
    end = fist - POMMEL * along
    tube('grip', end, guard, GRIP_RADII, M['leather'], n=6)
    cone('pommel', end + 0.004 * along, end - 0.03 * along, 0.022, M['trim'], n=6, back=end + 0.014 * along)


def barrow_blade():
    wrist, end = pippin.twisted(pippin.L_WRIST), pippin.twisted(pippin.L_FIST)
    fist = wrist + 0.03 * (end - wrist).normalized()
    with bone('forearm_l'):
        blade_at(fist, BLADE_ALONG)


def main():
    rig = pippin.build(blade=barrow_blade)
    finish('pippin-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
