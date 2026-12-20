import importlib
import math
import os
import sys

from mathutils import Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import GEAR_BUDGET, V, bent_tube, bone, cone, finish, loft, material, part

radagast = importlib.import_module('radagast')
M = radagast.M

BADGER = 0x8A847A
BADGER_WHITE = 0xE2DDD2
BADGER_BLACK = 0x2A2522


BADGER_AT, BADGER_YAW = V(-0.48, 0.0, 0), -30
BADGER_SIZE = 1.25
N_COAT = 8
BADGER_RINGS = [
    (0.2, 0.066, 0.05, 0.135),
    (0.13, 0.108, 0.076, 0.145),
    (0.02, 0.124, 0.084, 0.146),
    (-0.08, 0.114, 0.08, 0.142),
    (-0.15, 0.08, 0.062, 0.132),
    (-0.215, 0.066, 0.052, 0.12),
    (-0.29, 0.032, 0.028, 0.1),
]
HEAD_FROM = 4
COAT = [0, 0, 0, 0, 2, 2, 2, 0]
MASK = [2, 1, 2, 1, 2, 2, 2, 1]
BADGER_SNOUT = V(0, -0.35, 0.094)
BADGER_RUMP = V(0, 0.25, 0.14)
BADGER_TAIL = [V(0, 0.235, 0.15), V(0, 0.31, 0.13)]
BADGER_EAR = [(0.036, -0.18, 0.168), (0.07, -0.172, 0.15), (0.082, -0.18, 0.178), (0.054, -0.186, 0.194)]
BADGER_LEGS = [(0.075, -0.09), (-0.075, -0.09), (0.08, 0.1), (-0.08, 0.1)]


def coat_ring(y, w, h, z):
    return [V(w * math.cos(a), y, z + h * math.sin(a))
            for a in (math.radians(22.5 + 360 * k / N_COAT) for k in range(N_COAT))]


def badger():
    M['badger'] = material('badger', BADGER, roughness=0.95)
    M['badger_white'] = material('badger-white', BADGER_WHITE, roughness=0.9)
    M['badger_black'] = material('badger-black', BADGER_BLACK, roughness=0.9)
    mats = [M['badger'], M['badger_white'], M['badger_black']]

    with bone('root'):
        rings = [coat_ring(*r) for r in BADGER_RINGS]
        verts, faces, bands = loft(rings)
        face_mats = [(MASK if b >= HEAD_FROM else COAT)[k % N_COAT] for k, b in enumerate(bands)]
        for centre, first, colours in ((BADGER_SNOUT, (len(rings) - 1) * N_COAT, MASK), (BADGER_RUMP, 0, COAT)):
            verts.append(centre)
            faces += [(first + i, first + (i + 1) % N_COAT, len(verts) - 1) for i in range(N_COAT)]
            face_mats += colours
        body = part('badger', verts, faces, mats, face_mats, inside=lambda c: V(0, c.y, 0.13))
        parts = [body]

        parts.append(cone('badger-nose', BADGER_SNOUT + V(0, 0.018, 0.002), BADGER_SNOUT + V(0, -0.014, -0.004),
                          0.018, M['badger_black'], n=4, phase=45, back=None))
        parts.append(cone('badger-tail', BADGER_TAIL[0], BADGER_TAIL[1], 0.026, M['badger'], n=4, phase=45, back=None))
        for s in (-1, 1):
            verts = [V(s * x, y, z) for x, y, z in BADGER_EAR]
            parts.append(part(f'badger-ear-{s}', verts, [(0, 1, 2, 3)], M['badger_white'], outward=V(s * 0.3, -1, 0.3)))

        for k, (x, y) in enumerate(BADGER_LEGS):
            points = [V(x, y, 0.11), V(1.1 * x, y - 0.012, 0.05), V(1.15 * x, y - 0.03, 0.0)]
            parts.append(bent_tube(f'badger-leg-{k}', points, [0.032, 0.026, 0.024], M['badger_black'], n=4,
                                   phase=45, level_end=True))

    place = (Matrix.Translation(BADGER_AT) @ Matrix.Rotation(math.radians(BADGER_YAW), 4, 'Z')
             @ Matrix.Scale(BADGER_SIZE, 4))
    for obj in parts:
        obj.data.transform(place)


def main():
    rig = radagast.build(badger=badger)
    finish('radagast-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
