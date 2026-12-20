import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import GEAR_BUDGET, finish, loft, material, part

bilbo = importlib.import_module('bilbo')
frodo = bilbo.frodo
M = bilbo.M

STING_LENGTH = 0.30


def blade(fist, along, length):
    along, width, flat = frodo.sting_frame(along)
    guard = fist + 0.055 * along

    def section(t, w, f, d):
        c = guard + t * length * along
        return [c + w * width, c + f * width + d * flat, c - f * width + d * flat, c - w * width,
                c - f * width - d * flat, c + f * width - d * flat]

    rings = [section(*s) for s in frodo.STING_BLADE]
    verts, faces, bands = loft(rings)
    mats = [1 if k % 6 in (1, 4) and b < frodo.FULLER_BANDS else 0 for k, b in enumerate(bands)]
    tip = guard + length * along
    verts.append(tip)
    last = (len(rings) - 1) * 6
    faces += [(last + i, last + (i + 1) % 6, len(verts) - 1) for i in range(6)]
    mats += [0] * 6
    part('sting', verts, faces, [M['steel'], M['fuller']], mats,
         inside=lambda c: guard + (c - guard).dot(along) * along)


def sting(fist, along, length=STING_LENGTH):
    M['grip'] = material('grip', frodo.GRIP, roughness=0.9)
    blade(fist, along, length)
    frodo.hilt(fist, along)
    return bilbo.seax_tip(fist, along)


def main():
    rig = bilbo.build(blade=sting)
    finish('bilbo-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
