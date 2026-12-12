import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import BOOK_BUDGET, LEATHER, STEEL, V, box, finish, material, unbound

mouth = importlib.import_module('mouth-of-sauron')
gear = importlib.import_module('mouth-of-sauron-2')
M = mouth.M

ELVEN_GREY = 0x6F7568
BROOCH = 0x5E8A4A
BLADE = 0.3


def tokens(fist):
    M['cloak'] = material('elven-cloak', ELVEN_GREY, roughness=0.9)
    M['brooch'] = material('brooch', BROOCH, roughness=0.5)
    M['steel'] = material('steel', STEEL, roughness=0.4, metallic=0.12)
    M['grip'] = material('leather', LEATHER, roughness=0.8)
    face = V(0, -1, 0)
    cloak = fist + V(0.045, -0.025, -0.2)
    box('elven-cloak', cloak, [face, V(1, 0, 0), V(0, 0, 1)], (0.012, 0.075, 0.2), M['cloak'], 0.9)
    box('brooch', fist + V(0.085, -0.04, -0.04), [face, V(1, 0, 0), V(0, 0, 1)], (0.008, 0.018, 0.026),
        M['brooch'], 0.6)
    up = V(0.12, 0, 1).normalized()
    guard = fist + 0.07 * up
    box('sword-grip', fist + 0.02 * up, [up, face, up.cross(face)], (0.05, 0.016, 0.016), M['grip'])
    box('sword-guard', guard, [up, face, up.cross(face)], (0.012, 0.018, 0.06), M['grip'])
    box('sword-blade', guard + (BLADE / 2) * up, [up, face, up.cross(face)], (BLADE / 2, 0.008, 0.024),
        M['steel'], 0.7)
    return guard + BLADE * up


def main():
    mouth.build(eye=gear.eye, tokens=tokens)
    unbound()
    finish('mouth-of-sauron-3', budget=BOOK_BUDGET)


if __name__ == '__main__':
    main()
