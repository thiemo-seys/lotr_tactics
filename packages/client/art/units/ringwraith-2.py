import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import GEAR_BUDGET, V, box, cone, finish, loft, material, part

ringwraith = importlib.import_module('ringwraith')
M = ringwraith.M

STEEL = 0xB7BAB9
GRIP = 0x1F1D1C


SWORD = V(0.2, 0.15, 0.97).normalized()
SWORD_LENGTH = 0.62
SWORD_STATIONS = [(0.0, 0.034, 0.011), (0.8, 0.026, 0.009)]
SWORD_GUARD = 0.085
SWORD_GRIP = 0.15


def sword():
    M['steel'] = material('steel', STEEL, roughness=0.4, metallic=0.1)
    M['grip'] = material('grip', GRIP, roughness=0.8)
    ahead = (ringwraith.L_WRIST - ringwraith.L_ELBOW).normalized()
    fist = ringwraith.L_WRIST + 0.045 * ahead
    knuckles = (ahead - ahead.dot(SWORD) * SWORD).normalized()
    box('fist-left', fist, [knuckles, SWORD, knuckles.cross(SWORD)], (0.05, 0.054, 0.05), M['skin'], 0.86)

    width = SWORD.cross(V(0, 1, 0)).normalized()
    side = SWORD.cross(width).normalized()
    guard = fist + 0.072 * SWORD
    rings = []
    for t, w, th in SWORD_STATIONS:
        c = guard + t * SWORD_LENGTH * SWORD
        rings.append([c + w * width, c + th * side, c - w * width, c - th * side])
    verts, faces, _ = loft(rings)
    tip, last = len(verts), (len(rings) - 1) * 4
    verts.append(guard + SWORD_LENGTH * SWORD)
    faces += [(last + i, last + (i + 1) % 4, tip) for i in range(4)]
    part('sword', verts, faces, M['steel'], inside=lambda c: guard + (c - guard).dot(SWORD) * SWORD)

    box('sword-guard', guard, [SWORD, width, side], (0.014, SWORD_GUARD, 0.02), M['trim'], 0.8)
    end = guard - SWORD_GRIP * SWORD
    ringwraith.limb('sword-grip', [end, guard], [0.017, 0.017], M['grip'], n=4, phase=45)
    cone('sword-pommel', end, end - 0.045 * SWORD, 0.03, M['trim'], n=4, phase=45, back=end + 0.016 * SWORD)


def main():
    rig = ringwraith.build(sword=sword)
    finish('ringwraith-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
