"""Sharku, the Warg-rider: his 2★ model, with his gear (docs/viewer-spec.md section 4, "Star levels").

The 1★ Sharku (sharku.py), the old white-haired chief on his grizzled warg, plus one piece, a round
black shield, strapped to his rein arm near the elbow with its face turned out to his left and tipped
up, so that it shows from in front and from behind, below the white locks over his shoulder; its rim
and boss are bound in `trim`. The rest of the trim is as on the 1★: the blade's guard and pommel, the
bands at the top of his bracers and the ring his rein is tied to.

It is rigged as the 1★ is: this script imports sharku.py, builds him and the warg with the shield on
his left forearm, bound to it (sharku.build()), and finishes them with the 1★'s rig, so they have the
same bones and clips and move as they do at 1★ (../README.md, Gear models).

    blender --background --factory-startup --python-exit-code 1 --python sharku-2.py [-- <out.glb>]

Coordinates are Blender's: z up, the model faces -Y, so his right hand is at -X.
"""

import importlib
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import MOUNTED_GEAR_BUDGET, V, bone, cone, finish, loft, material, part

sharku = importlib.import_module('sharku')
M = sharku.M

SHIELD = 0x26231F


SHIELD_RADIUS = 0.17
SHIELD_AT = 0.2
SHIELD_OFF = 0.07
SHIELD_TILT = 60
SHIELD_DEPTH = 0.025
SHIELD_DOME = 0.03


def rein_forearm():
    """His left elbow and fist, as the 1★'s arms() places them, before build() seats him on the warg
    and the shield with him."""
    left = sharku.hunched(V(0.2, 0.07, 0.99))
    fist = sharku.REIN_FIST
    reach = (fist - left).normalized()
    elbow = sharku.bend(left, fist - 0.05 * reach, sharku.UPPER_ARM, sharku.FOREARM, left + V(0.3, 0.1, -0.2))
    return elbow, fist


def shield():
    """The shield, as main drew it, called inside the 1★'s build after his arms. Strapped on, it moves
    with his left forearm."""
    M['shield'] = material('shield', SHIELD, roughness=0.8)
    elbow, fist = rein_forearm()
    along = (fist - elbow).normalized()
    out = V(-along.y, along.x, 0).normalized()
    if out.x < 0:
        out = -out
    up = (V(0, 0, 1) - along.z * along).normalized()
    tilt = math.radians(SHIELD_TILT)
    face = math.cos(tilt) * out + math.sin(tilt) * up
    across = face.cross(along)
    centre = elbow.lerp(fist, SHIELD_AT) + SHIELD_OFF * face
    rim = [centre + SHIELD_RADIUS * (math.cos(a) * along + math.sin(a) * across)
           for a in (math.tau * (k + 0.5) / 8 for k in range(8))]
    back = [p - SHIELD_DEPTH * face for p in rim]
    with bone('forearm_l'):
        part('shield', rim + [centre + SHIELD_DOME * face], [(k, (k + 1) % 8, 8) for k in range(8)], M['shield'],
             outward=face)
        verts, faces, _ = loft([rim, back])
        part('shield-rim', verts, faces, M['trim'], inside=centre - 0.5 * SHIELD_DEPTH * face)
        part('shield-back', back, [tuple(range(8))], M['leather'], outward=-face)
        cone('shield-boss', centre + 0.02 * face, centre + 0.075 * face, 0.045, M['trim'], n=6, back=None)


def main():
    rig = sharku.build(shield=shield)
    finish('sharku-2', budget=MOUNTED_GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
