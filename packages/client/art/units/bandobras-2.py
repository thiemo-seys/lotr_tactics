import importlib
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import MOUNTED_GEAR_BUDGET, V, bone, cone, finish, loft, material, part

bandobras = importlib.import_module('bandobras')
M = bandobras.M

PLANK = 0x6E4A30

RADIUS = 0.125
FACING = V(0.75, -0.55, 0.18).normalized()
SIDES = 8


def buckler():
    M['plank'] = material('plank', PLANK, roughness=0.85)
    elbow, wrist = bandobras.L_ELBOW, bandobras.L_WRIST
    centre = elbow.lerp(wrist, 0.45) + 0.06 * FACING
    up = (V(0, 0, 1) - V(0, 0, 1).dot(FACING) * FACING).normalized()
    across = FACING.cross(up)

    def ring(r, out):
        return [centre + out * FACING + r * (math.cos(a) * up + math.sin(a) * across)
                for a in (math.tau * (k + 0.5) / SIDES for k in range(SIDES))]

    with bone('forearm_l'):
        face = ring(RADIUS * 0.9, 0.012)
        verts = face + [centre + 0.03 * FACING]
        part('buckler', verts, [(i, (i + 1) % SIDES, SIDES) for i in range(SIDES)], M['plank'], outward=FACING)
        rim = [ring(RADIUS, -0.006), ring(RADIUS, 0.012), face]
        verts, faces, bands = loft(rim)
        part('buckler-rim', verts, faces, M['trim'], inside=centre)
        back = ring(RADIUS, -0.006)
        part('buckler-back', back, [tuple(range(SIDES))], M['plank'], outward=-FACING)
        cone('buckler-boss', centre + 0.026 * FACING, centre + 0.06 * FACING, 0.032, M['trim'], n=6, back=None)


def main():
    rig = bandobras.build(gear=buckler)
    finish('bandobras-2', budget=MOUNTED_GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
