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
PAINT = 0xD9CFB4


SHIELD_CENTRE = V(0.3075, -0.07, 0.975)
SHIELD_TURN = Matrix.Rotation(math.radians(45), 3, 'Z') @ Matrix.Rotation(math.radians(-LEAN), 3, 'X')
SHIELD_SIDES = 16
SHIELD_PROFILE = [
    (0.208, 0.016),
    (0.24, 0.0),
    (0.214, -0.02),
    (0.16, -0.03),
    (0.112, -0.035),
    (0.062, -0.037),
    (0.044, -0.068),
]
SHIELD_BANDS = [1, 1, 0, 2, 0, 1]
BOSS = -0.088
TWIST = 0.5


def shield():
    n = SHIELD_SIDES

    def ring(r, y):
        angles = (math.tau * (i + TWIST) / n for i in range(n))
        return [V(r * math.cos(a), y, r * math.sin(a)) for a in angles]

    verts, faces, bands = loft([ring(r, y) for r, y in SHIELD_PROFILE])
    face_mats = [SHIELD_BANDS[b] for b in bands]
    for k, b in enumerate(bands):
        if b == 3 and k % 2:
            face_mats[k] = 0
    apex, last = len(verts), (len(SHIELD_PROFILE) - 1) * n
    verts.append(V(0, BOSS, 0))
    faces += [(last + i, last + (i + 1) % n, apex) for i in range(n)]
    face_mats += [1] * n
    faces.append(tuple(reversed(range(n))))
    face_mats.append(3)
    if newell([verts[i] for i in faces[-2]]).y > 0:
        faces = [tuple(reversed(f)) for f in faces]
    placed = [SHIELD_CENTRE + SHIELD_TURN @ v for v in verts]
    M['shield'] = material('shield', SHIELD, roughness=0.85)
    M['paint'] = material('paint', PAINT, roughness=0.85)
    with bone('forearm_l'):
        part('shield', placed, faces, [M['shield'], M['trim'], M['paint'], M['leather']], face_mats)


def main():
    rig = eomer.build(shield=shield)
    finish('eomer-2', budget=MOUNTED_GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
