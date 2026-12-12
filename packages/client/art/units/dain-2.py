"""Dáin Ironfoot, Dwarf, Guardian: his 2★ model, with his gear (docs/viewer-spec.md section 4, "Star
levels").

The 1★ Dáin (dain.py) plus one piece: the short broad sword the Dwarves of the Iron Hills wore
besides their mattocks ("each of them had also a short broad sword at his side and a round shield
slung at his back", The Hobbit, "The Clouds Burst"). It hangs behind his left hip in a leather
scabbard, slung back across his skirt of mail below his shield, its hilt rising at his left side
behind his elbow: from behind the whole sword reads across his skirt, and from the side its
broad cross-guard. Main's model hung it at his left side, its cross-guard under his elbow, where the
rigged arm goes through it (the comment on SWORD_THROAT below). Its cross-guard, pommel, locket and
chape are `trim`.

Everything else is as at 1★: the team colour on his shield's face, seen from behind, and the tabard
over the front of his mail, seen from the front; `trim` on the clasps on his beard's locks, the belt
buckle, the shield's rim and boss and the hammer's socket and butt cap; the rims of his pauldrons in
gold.

It is rigged as the 1★ is: this script imports dain.py, builds him with the sword behind his hip, bound
to his hips as the belt it hangs from is (dain.build()), and finishes him with the 1★'s rig, so he
has the same bones and clips and moves as he does at 1★ (../README.md, Gear models).

    blender --background --factory-startup --python-exit-code 1 --python dain-2.py [-- <out.glb>]

Coordinates are Blender's: z up, the model faces -Y, so his right hand is at -X.
"""

import importlib
import math
import os
import sys

from mathutils import Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import GEAR_BUDGET, V, bone, cone, finish, part

dain = importlib.import_module('dain')
M = dain.M
block = dain.block


SWORD_THROAT = V(0.265, 0.2, 0.375)
SWORD_DOWN = V(-0.492, 0.413, -0.766).normalized()
SWORD_TWIST = 120
SCABBARD = 0.27
SCABBARD_HALF = [(0.056, 0.02), (0.046, 0.017)]
CHAPE = 0.07
GRIP = 0.072


def sword():
    with bone('hips'):
        sword_parts()


def sword_parts():
    down = SWORD_DOWN
    broad = V(1, 0, 0).cross(down).normalized()
    broad = Matrix.Rotation(math.radians(SWORD_TWIST), 3, down) @ broad
    thick = down.cross(broad)
    throat, chape = SWORD_THROAT, SWORD_THROAT + (SCABBARD - CHAPE) * down
    block('scabbard', throat, chape, broad, thick, *SCABBARD_HALF, M['leather'])
    block('chape', chape - 0.012 * down, chape + 0.4 * CHAPE * down, broad, thick,
          (SCABBARD_HALF[1][0] + 0.006, SCABBARD_HALF[1][1] + 0.005), (0.03, 0.016), M['trim'])
    foot = chape + 0.4 * CHAPE * down
    corners = [foot + sb * 0.03 * broad + st * 0.016 * thick for sb, st in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    part('chape-point', corners + [chape + CHAPE * down], [(i, (i + 1) % 4, 4) for i in range(4)], M['trim'],
         inside=foot)
    block('locket', throat - 0.012 * down, throat + 0.04 * down, broad, thick,
          (SCABBARD_HALF[0][0] + 0.007, SCABBARD_HALF[0][1] + 0.006),
          (SCABBARD_HALF[0][0] + 0.006, SCABBARD_HALF[0][1] + 0.006), M['trim'])

    up = -down
    guard = throat + 0.026 * up
    block('guard', guard - 0.015 * up, guard + 0.015 * up, broad, thick, (0.118, 0.026), (0.11, 0.024), M['trim'])
    block('grip', guard + 0.014 * up, guard + (0.014 + GRIP) * up, broad, thick, (0.022, 0.02), (0.019, 0.018),
          M['leather'])
    pommel = guard + (0.014 + GRIP) * up
    cone('pommel', pommel - 0.004 * up, pommel + 0.05 * up, 0.042, M['trim'], n=4, phase=45,
         back=pommel - 0.024 * up)


def main():
    rig = dain.build(sword=sword)
    finish('dain-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
