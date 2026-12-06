"""Gríma Wormtongue at the window of Orthanc: his 3★ model, the book moment (docs/viewer-spec.md
section 4, "Star levels").

The same Gríma as grima.py, in the chain of office of his 2★ model (grima-2.py), at the moment of his
spite in the books: high in Orthanc, as Saruman spoke with Gandalf below, he hurled down the palantír,
"a heavy shining thing", which missed them and cracked the steps (The Two Towers, III 10). He has it
raised over his left shoulder in his left hand to throw, a dark globe of crystal glinting, his arm
drawn back and his knife still low in his right.

This script builds the 1★ model with the chain and the raised palantír in place of his wringing left
hand (grima.build()) and finishes it static, without its rig (kit.unbound()), as the book models are.
His fittings use `trim` as on the 1★ model.

    blender --background --factory-startup --python-exit-code 1 --python grima-3.py [-- <out.glb>]

Coordinates are Blender's: z up, the model faces -Y, so his right hand, with the knife, is at -X.
"""

import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import BOOK_BUDGET, V, bone, box, finish, lump, material, unbound  # noqa: E402

grima = importlib.import_module('grima')  # the 1★ model
gear = importlib.import_module('grima-2')  # his 2★ model, for the chain
M = grima.M

GLOBE = 0x353331  # the palantír's dark crystal, lifted so its facets show, as Saruman's (saruman.py)
GLOBE_R = 0.075

# His left arm drawn back and up over his shoulder, the globe on his palm.
L_ELBOW, L_WRIST = V(0.33, 0.06, 1.18), V(0.27, 0.1, 1.37)


def palantir():
    """His left arm raised with the palantír, made in place of his wringing hand (grima.build())."""
    M['palantir'] = material('palantir', GLOBE, roughness=0.25)
    ahead = (L_WRIST - L_ELBOW).normalized()
    palm = L_WRIST + 0.04 * ahead
    grima.sleeve('left', grima.L_SHOULDER, L_ELBOW, L_WRIST, palm)
    back = V(0, 1, 0)
    up = (back - back.dot(ahead) * ahead).normalized()
    with bone('hand_l'):
        box('palm', palm, [ahead, up, ahead.cross(up)], (0.048, 0.022, 0.048), M['skin'], 0.9)
        lump('palantir', palm + (GLOBE_R + 0.02) * ahead, GLOBE_R, M['palantir'], seed=3, rough=0.0,
             angles=(10, 20, 0))


def main():
    grima.build(chain=gear.chain, palantir=palantir)
    unbound()
    finish('grima-3', budget=BOOK_BUDGET)


if __name__ == '__main__':
    main()
