"""Bandobras: his 2★ model, with his gear (docs/viewer-spec.md section 4, "Star levels").

The 1★ Bandobras (bandobras.py), the big hobbit on his palomino with his club, plus one piece of gear:
a small round buckler of plain wood on his left forearm, the arm that holds the reins, a boss and a rim
of `trim` on its face, turned out and forward from his left side, so it reads from in front, from his
left and from above, and doesn't hide the waistcoat. The client colours the boss and the rim iron,
silver or gold by star level, as every fitting. A Rider's buckler, smaller than Éomer's shield, since it
is a hobbit's.

It is rigged as the 1★ is: this script imports bandobras.py, builds him with the buckler on
(bandobras.build()), bound to the forearm it is strapped to, as Éomer's shield is, so it moves with the
rein hand, and finishes him with the 1★'s rig, so he has the same bones and clips and moves as he does
at 1★ (../README.md, Gear models).

    blender --background --factory-startup --python-exit-code 1 --python bandobras-2.py [-- <out.glb>]

Coordinates are Blender's: z up, the model faces -Y, so his right hand, with the club, is at -X.
"""

import importlib
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import MOUNTED_GEAR_BUDGET, V, bone, cone, finish, loft, material, part  # noqa: E402

bandobras = importlib.import_module('bandobras')  # the 1★ model, which this one is with his gear
M = bandobras.M

PLANK = 0x6E4A30  # the buckler's wood, darker than the horse's coat behind it

RADIUS = 0.125
FACING = V(0.75, -0.55, 0.18).normalized()  # out to his left, forward and a little up
SIDES = 8


def buckler():
    """The buckler on his left forearm, outside it, made before he leans (bandobras.build())."""
    M['plank'] = material('plank', PLANK, roughness=0.85)
    elbow, wrist = bandobras.L_ELBOW, bandobras.L_WRIST
    centre = elbow.lerp(wrist, 0.45) + 0.06 * FACING
    up = (V(0, 0, 1) - V(0, 0, 1).dot(FACING) * FACING).normalized()
    across = FACING.cross(up)

    def ring(r, out):
        return [centre + out * FACING + r * (math.cos(a) * up + math.sin(a) * across)
                for a in (math.tau * (k + 0.5) / SIDES for k in range(SIDES))]

    with bone('forearm_l'):
        # The face, a shallow cone, and its back, flat; the rim a band of trim round its edge.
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
