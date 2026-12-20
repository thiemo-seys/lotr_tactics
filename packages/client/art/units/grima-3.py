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
CUPPED = 0.016

L_ELBOW, L_WRIST = V(0.33, 0.06, 1.18), V(0.27, 0.1, 1.37)
FINGERS = [(-0.03, 0.62), (-0.01, 0.7), (0.01, 0.7), (0.03, 0.62)]
THUMB = (0.02, -0.75)


def finger(name, base, tip, width):
    way = tip - base
    across = way.cross(V(0, 0, 1)).normalized() if abs(way.normalized().z) < 0.95 else V(1, 0, 0)
    box(name, base.lerp(tip, 0.5), [way, across, way.cross(across)], (way.length / 2, width, width * 0.85),
        M['skin'], 0.8)


def palantir():
    M['palantir'] = material('palantir', GLOBE, roughness=0.25)
    ahead = (L_WRIST - L_ELBOW).normalized()
    palm = L_WRIST + 0.04 * ahead
    grima.sleeve('left', grima.L_SHOULDER, L_ELBOW, L_WRIST, palm)
    back = V(0, 1, 0)
    up = (back - back.dot(ahead) * ahead).normalized()
    side = ahead.cross(up)
    globe = palm + (GLOBE_R + CUPPED) * ahead
    with bone('hand_l'):
        box('palm', palm, [ahead, up, side], (0.014, 0.05, 0.044), M['skin'], 0.9)
        for k, (across, rise) in enumerate(FINGERS):
            base = palm + 0.046 * up + across * 2.2 * side + 0.008 * ahead
            reach = (rise * up + (1 - rise) * ahead + across * 4 * side).normalized()
            finger(f'finger-{k}', base, globe + (GLOBE_R + 0.006) * reach, 0.01)
        across, rise = THUMB
        base = palm - 0.04 * up + across * side
        reach = (rise * up + (1 + rise) * ahead).normalized()
        finger('thumb', base, globe + (GLOBE_R + 0.006) * reach, 0.012)
        lump('palantir', globe, GLOBE_R, M['palantir'], seed=3, rough=0.0, subdivisions=1, angles=(10, 20, 0))


def main():
    grima.build(chain=gear.chain, palantir=palantir)
    unbound()
    finish('grima-3', budget=BOOK_BUDGET)


if __name__ == '__main__':
    main()
