"""The Mouth of Sauron before the Black Gate: his 3★ model, the book moment (docs/viewer-spec.md
section 4, "Star levels").

The same Mouth of Sauron as mouth-of-sauron.py, with the Eye of his 2★ model (mouth-of-sauron-2.py)
on his helm, at the moment of his parley in the books: he held up to the Captains of the West the
tokens of Frodo's capture, "first a short sword that Sam had carried, and next a grey cloak with an
elven-brooch, and last the coat of mithril-mail" (The Return of the King, V 10). He holds all three
up in his left fist: the coat as at 1★, the grey cloak hanging behind it, longer, with its green
leaf-brooch at the top, and Sam's short sword upright above his fist, its blade bright.

This script builds the 1★ model with the Eye and the tokens in his fist (build()) and finishes it
static, without its rig (kit.unbound()), as the book models are. His fittings use `trim` as on the
1★ model.

    blender --background --factory-startup --python-exit-code 1 --python mouth-of-sauron-3.py [-- <out.glb>]

Coordinates are Blender's: z up, the model faces -Y, so his right hand is at -X.
"""

import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import BOOK_BUDGET, LEATHER, STEEL, V, box, finish, material, unbound  # noqa: E402

mouth = importlib.import_module('mouth-of-sauron')  # the 1★ model
gear = importlib.import_module('mouth-of-sauron-2')  # his 2★ model, for the Eye
M = mouth.M

ELVEN_GREY = 0x6F7568  # the elven-cloak, grey with a green cast, as Shagrat's spoil (shagrat-3.py)
BROOCH = 0x5E8A4A  # its leaf-brooch, green
BLADE = 0.3  # the short sword's blade, up from its guard


def tokens(fist):
    """The cloak and the sword, made in his left fist with the coat (mouth.left_arm()); returns the
    top of what he holds up, the sword's point."""
    M['cloak'] = material('elven-cloak', ELVEN_GREY, roughness=0.9)
    M['brooch'] = material('brooch', BROOCH, roughness=0.5)
    M['steel'] = material('steel', STEEL, roughness=0.4, metallic=0.12)
    M['grip'] = material('leather', LEATHER, roughness=0.8)
    face = V(0, -1, 0)
    # The cloak, hanging from his fist behind the coat and out past its side, longer than it.
    cloak = fist + V(0.045, -0.025, -0.2)
    box('elven-cloak', cloak, [face, V(1, 0, 0), V(0, 0, 1)], (0.012, 0.075, 0.2), M['cloak'], 0.9)
    box('brooch', fist + V(0.085, -0.04, -0.04), [face, V(1, 0, 0), V(0, 0, 1)], (0.008, 0.018, 0.026),
        M['brooch'], 0.6)
    # The sword, upright above his fist, its point leaning a little out to his left.
    up = V(0.12, 0, 1).normalized()
    guard = fist + 0.07 * up
    box('sword-grip', fist + 0.02 * up, [up, face, up.cross(face)], (0.05, 0.016, 0.016), M['grip'])
    box('sword-guard', guard, [up, face, up.cross(face)], (0.012, 0.018, 0.06), M['grip'])
    box('sword-blade', guard + (BLADE / 2) * up, [up, face, up.cross(face)], (BLADE / 2, 0.008, 0.024),
        M['steel'], 0.7)
    return guard + BLADE * up


def main():
    mouth.build(eye=gear.eye, tokens=tokens)
    unbound()
    finish('mouth-of-sauron-3', budget=BOOK_BUDGET)


if __name__ == '__main__':
    main()
