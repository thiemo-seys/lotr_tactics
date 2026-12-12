import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import BOOK_BUDGET, V, bone, box, finish, lump, material, unbound

grima = importlib.import_module('grima')
gear = importlib.import_module('grima-2')
M = grima.M

GLOBE = 0x353331
GLOBE_R = 0.075

L_ELBOW, L_WRIST = V(0.33, 0.06, 1.18), V(0.27, 0.1, 1.37)


def palantir():
    M['palantir'] = material('palantir', GLOBE, roughness=0.25)
    ahead = (L_WRIST - L_ELBOW).normalized()
    palm = L_WRIST + 0.04 * ahead
    grima.sleeve('left', grima.L_SHOULDER, L_ELBOW, L_WRIST, palm)
    back = V(0, 1, 0)
    up = (back - back.dot(ahead) * ahead).normalized()
    with bone('hand_l'):
        box('palm', palm, [ahead, up, ahead.cross(up)], (0.048, 0.022, 0.048), M['skin'], 0.9)
        lump('palantir', palm + (GLOBE_R + 0.02) * ahead, GLOBE_R, M['palantir'], seed=3, rough=0.0,
             angles=(10, 20, 0))


def main():
    grima.build(chain=gear.chain, palantir=palantir)
    unbound()
    finish('grima-3', budget=BOOK_BUDGET)


if __name__ == '__main__':
    main()
