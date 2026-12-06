"""The Mouth of Sauron: his 2★ model, with his gear (docs/viewer-spec.md section 4, "Star levels").

The 1★ Mouth of Sauron (mouth-of-sauron.py), the tall herald in black with his closed helm and his
huge mouth, plus one piece of gear: the Red Eye of his master on the brow of his helm, above its band
of `trim`, "the token of the Eye" (The Return of the King, V 10) where his own eyes would be. It is a
red almond with a black slit, glowing a little, as on Shagrat's shield (shagrat.py), laid on the
helm's faceted front; it catches the eye on the black of the helm from in front and from above.

It is rigged as the 1★ is: this script imports mouth-of-sauron.py, builds him with the Eye on his
helm (build()), bound to his head as the helm is, and finishes him with the 1★'s rig, so he has the
same bones and clips and moves as he does at 1★ (../README.md, Gear models).

    blender --background --factory-startup --python-exit-code 1 --python mouth-of-sauron-2.py [-- <out.glb>]

Coordinates are Blender's: z up, the model faces -Y, so his right hand is at -X.
"""

import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import EYES, GEAR_BUDGET, V, finish, material, part  # noqa: E402

mouth = importlib.import_module('mouth-of-sauron')  # the 1★ model, which this one is with his gear
M = mouth.M  # his materials, made as he builds

EYE_RED = 0xB3261B  # the Red Eye, as on Shagrat's shield (shagrat.py)
# The Eye on the helm's brow, as (x, z): its outer corners, its top and its bottom; and the slit.
EYE = [(-0.062, 1.458), (0.0, 1.494), (0.062, 1.458), (0.0, 1.422)]
SLIT = [(0.0, 1.488), (0.011, 1.458), (0.0, 1.428), (-0.011, 1.458)]


def helm_y(x, z):
    """How far forward the front of the helm is at (x, z), between its brow and the ring above
    (mouth.HELM's second and third rings), on the facets either side of its middle."""
    low, high = mouth.HELM[1], mouth.HELM[2]
    t = (z - low[0][2]) / (high[0][2] - low[0][2])
    middle = low[6][1] + t * (high[6][1] - low[6][1])
    side_x = low[7][0] + t * (high[7][0] - low[7][0])
    side_y = low[7][1] + t * (high[7][1] - low[7][1])
    return middle + abs(x) / side_x * (side_y - middle)


def eye():
    """The Red Eye, made on his helm (mouth.head()); split down its middle so each half lies on its
    facet of the helm."""
    M['device'] = material('red-eye', EYE_RED, roughness=0.6, emission=EYE_RED, emission_strength=0.6)
    M['pupil'] = material('pupil', EYES, roughness=0.6)
    for name, points, lift, mat in (('helm-eye', EYE, 0.005, 'device'), ('helm-pupil', SLIT, 0.009, 'pupil')):
        verts = [V(x, helm_y(x, z) - lift, z) for x, z in points]
        part(name, verts, [(0, 1, 3), (1, 2, 3)], M[mat], outward=V(0, -1, 0))


def main():
    rig = mouth.build(eye=eye)  # the 1★ Mouth of Sauron, with the Eye on his helm
    finish('mouth-of-sauron-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
