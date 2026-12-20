import importlib
import math
import os
import sys

from mathutils import Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import (
    GEAR_BUDGET,
    WOOD,
    V,
    bone,
    finish,
    loft,
    material,
    newell,
    part,
)

merry = importlib.import_module('merry')
M = merry.M


SHIELD_TURN = Matrix.Rotation(math.radians(30), 3, 'Z') @ Matrix.Rotation(math.radians(-30), 3, 'X')
SHIELD_SIDES = 12
SHIELD_PROFILE = [
    (0.15, 0.014),
    (0.168, 0.004),
    (0.164, -0.01),
    (0.146, -0.014),
    (0.096, -0.027),
    (0.056, -0.034),
    (0.05, -0.044),
]
SHIELD_BANDS = [1, 1, 1, 0, 0, 1]
BOSS = -0.078
GRIP = 0.044
LOW = 0.035


def rohan_shield(turn, low, grip):
    def shield(fist):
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
        centre = fist + turn @ V(0, -grip, -low)
        placed = [centre + turn @ v for v in verts]
        M['wood'] = material('wood', WOOD, roughness=0.85)
        with bone('hand_l'):
            part('shield', placed, faces, [M['team'], M['trim'], M['wood']], face_mats)

    return shield


shield = rohan_shield(SHIELD_TURN, LOW, GRIP)


def main():
    rig = merry.build(shield=shield)
    finish('merry-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
