"""Gríma Wormtongue: his 2★ model, with his gear (docs/viewer-spec.md section 4, "Star levels").

The 1★ Gríma (grima.py), the stooped, pale counsellor in black with his collar of fur and his knife,
plus one piece of gear: a chain of office, as Théoden's counsellor wore it in Meduseld, of heavy
links of `trim` hung in a deep curve across his chest from one side of his collar to the other, with
a pendant at its lowest, over the stole of his livery. It catches the eye on his black robe from in
front and above, and the client colours it iron, silver or gold by star level, as every fitting.

It is rigged as the 1★ is: this script imports grima.py, builds him with the chain on his chest
(grima.build()), bound to his spine as the collar is, and finishes him with the 1★'s rig, so he has
the same bones and clips and moves as he does at 1★ (../README.md, Gear models).

    blender --background --factory-startup --python-exit-code 1 --python grima-2.py [-- <out.glb>]

Coordinates are Blender's: z up, the model faces -Y, so his right hand, with the knife, is at -X.
"""

import importlib
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import GEAR_BUDGET, V, bone, box, finish  # noqa: E402

grima = importlib.import_module('grima')  # the 1★ model, which this one is with his gear
M = grima.M  # his materials, made as he builds

# The chain hangs from the collar's front edges (ENDS, on his right and left) in a curve to its lowest
# point (LOW), over the front of his chest: LINKS links along it, each a flat box turned along it, and
# a pendant hanging from its middle.
ENDS = V(-0.135, -0.165, 1.085), V(0.135, -0.165, 1.085)
LOW = V(0, -0.205, 0.96)
LINKS = 9
LINK = (0.02, 0.012, 0.016)  # half its length along the chain, its thickness and half its width


def along(t):
    """The point a share t along the chain, from his right end to his left, through LOW."""
    a, b = ENDS
    x = a.x + (b.x - a.x) * t
    sag = math.sin(math.pi * t)
    return V(x, a.y + (LOW.y - a.y) * sag, a.z + (LOW.z - a.z) * sag)


def chain():
    """The chain of office, made on his collar (grima.build())."""
    with bone('spine'):
        for k in range(LINKS):
            t = (k + 0.5) / LINKS
            p = along(t)
            way = (along(min(t + 0.02, 1.0)) - along(max(t - 0.02, 0.0))).normalized()
            out = V(0, -1, 0)
            box(f'chain-{k}', p, [way, out, way.cross(out)], LINK, M['trim'])
        pendant = LOW + V(0, -0.004, -0.045)
        box('pendant', pendant, [V(0, 0, 1), V(0, -1, 0), V(1, 0, 0)], (0.035, 0.012, 0.03), M['trim'], 0.6)


def main():
    rig = grima.build(chain=chain)  # the 1★ Gríma, with the chain
    finish('grima-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
