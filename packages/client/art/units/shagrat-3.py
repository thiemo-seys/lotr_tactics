import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import BOOK_BUDGET, V, box, finish, material, unbound

shagrat = importlib.import_module('shagrat')
gear = importlib.import_module('shagrat-2')
M = shagrat.M

ELVEN_GREY = 0x6F7568
MITHRIL = 0xE3E8EE

ROLL = V(0.0, 0.3, 0.62)
ROLL_HALF = (0.19, 0.08, 0.085)


def bundle():
    M['elven'] = material('elven-cloak', ELVEN_GREY, roughness=0.9)
    M['mithril'] = material('mithril', MITHRIL, roughness=0.35, metallic=0.12)
    axes = [V(1, 0, 0), V(0, 1, 0.15), V(0, -0.15, 1)]
    with shagrat.bone('hips'):
        box('bundle', ROLL, axes, ROLL_HALF, M['elven'], 0.85)
        box('bundle-mithril', ROLL + V(-0.19, 0.005, 0.0), axes, (0.05, 0.065, 0.07), M['mithril'], 0.8)
        box('bundle-cord', ROLL + V(0.02, 0, 0), axes, (0.018, 0.087, 0.092), M['leather'])


def main():
    shagrat.build(helm=gear.helm, bundle=bundle)
    unbound()
    finish('shagrat-3', budget=BOOK_BUDGET)


if __name__ == '__main__':
    main()
