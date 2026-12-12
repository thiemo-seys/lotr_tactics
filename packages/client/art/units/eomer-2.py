import importlib
import math
import os
import sys

from mathutils import Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import MOUNTED_GEAR_BUDGET, V, bone, finish, loft, material, newell, part

eomer = importlib.import_module('eomer')
M = eomer.M
LEAN = eomer.LEAN

SHIELD = 0x4A6340


SHIELD_CENTRE = V(0.3075, -0.07, 0.975)
SHIELD_TURN = Matrix.Rotation(math.radians(45), 3, 'Z') @ Matrix.Rotation(math.radians(-LEAN), 3, 'X')
SHIELD_SIDES = 12
SHIELD_PROFILE = [
    (0.208, 0.016),
    (0.24, 0.0),
    (0.21, -0.02),
    (0.056, -0.034),
]
SHIELD_BANDS = [1, 1, 0]
BOSS = -0.09


def shield():
    n = SHIELD_SIDES

    def ring(r, y):
        angles = (math.tau * (i + 0.5) / n for i in range(n))
        return [V(r * math.cos(a), y, r * math.sin(a)) for a in angles]

    verts, faces, bands = loft([ring(r, y) for r, y in SHIELD_PROFILE])
    face_mats = [SHIELD_BANDS[b] for b in bands]
    apex, last = len(verts), (len(SHIELD_PROFILE) - 1) * n
    verts.append(V(0, BOSS, 0))
    faces += [(last + i, last + (i + 1) % n, apex) for i in range(n)]
    face_mats += [1] * n
    faces.append(tuple(reversed(range(n))))
    face_mats.append(2)
    if newell([verts[i] for i in faces[-2]]).y > 0:
        faces = [tuple(reversed(f)) for f in faces]
    placed = [SHIELD_CENTRE + SHIELD_TURN @ v for v in verts]
    M['shield'] = material('shield', SHIELD, roughness=0.85)
    with bone('forearm_l'):
        part('shield', placed, faces, [M['shield'], M['trim'], M['leather']], face_mats)


def main():
    rig = eomer.build(shield=shield)
    finish('eomer-2', budget=MOUNTED_GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
