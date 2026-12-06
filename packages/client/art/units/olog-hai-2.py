"""The Olog-hai: its 2★ model, with its gear (docs/viewer-spec.md section 4, "Star levels").

The 1★ Olog-hai (olog-hai.py), the armoured troll of Mordor with its war-hammer and round shield, plus
one piece of gear: spikes of black iron, a row of three standing up and back along the ridge of its
hump, through the ragged cloth of its livery, and a great horn of iron on the crown of each pauldron.
They break the line of its back and shoulders into a jagged crest, seen from in front, from behind and
from above, and leave its head for the mail of its 3★ model (olog-hai-3.py). Its fittings use `trim`
as on the 1★ model.

It is rigged as the 1★ is: this script imports olog-hai.py, builds it with the spikes (build()), those
on its hump bound to its spine and those on its pauldrons to its upper arms, as the pauldrons are, and
finishes it with the 1★'s rig, so it has the same bones and clips and moves as it does at 1★
(../README.md, Gear models).

    blender --background --factory-startup --python-exit-code 1 --python olog-hai-2.py [-- <out.glb>]

Coordinates are Blender's: z up, the model faces -Y, so its right hand is at -X.
"""

import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import LARGE_GEAR_BUDGET, V, bone, cone, finish  # noqa: E402

olog = importlib.import_module('olog-hai')  # the 1★ model, which this one is with its gear
M = olog.M  # its materials, made as it builds

# The spikes along its hump, at the measure it is built in, upright, before it stoops (hunched()):
# where each stands on its back, the way it points, its length and the radius of its foot.
HUMP_SPIKES = [
    (V(0, 0.27, 1.8), V(0, 0.45, 0.9), 0.17, 0.05),
    (V(0, 0.33, 1.67), V(0, 0.6, 0.8), 0.2, 0.055),
    (V(0, 0.35, 1.52), V(0, 0.75, 0.66), 0.17, 0.05),
]
HORN = 0.2  # each pauldron's horn: its length


def spikes():
    """The spikes, made once its arms are on (olog-hai.build())."""
    with bone('spine'):
        for k, (at, way, length, radius) in enumerate(HUMP_SPIKES):
            base = olog.hunched(at - 0.03 * way.normalized())
            tip = olog.hunched(at + length * way.normalized())
            cone(f'hump-spike-{k}', base, tip, radius, M['iron'], n=4, back=None)
    for side, s in (('right', -1), ('left', 1)):
        shoulder = olog.SHOULDERS[s]
        base = shoulder + V(s * 0.09, 0.02, 0.15)
        with bone(f'upper_arm_{"l" if s == 1 else "r"}'):
            cone(f'pauldron-horn-{side}', base, base + HORN * V(s * 0.45, 0.1, 0.89).normalized(), 0.045,
                 M['iron'], n=4, back=None)


def main():
    rig = olog.build(gear=spikes)  # the 1★ Olog-hai, with its spikes
    finish('olog-hai-2', budget=LARGE_GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
