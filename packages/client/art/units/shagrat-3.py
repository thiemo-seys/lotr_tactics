"""Shagrat, captain of the Tower of Cirith Ungol: his 3★ model, the book moment (docs/viewer-spec.md
section 4, "Star levels").

Shagrat as he fought his way out of the Tower with his spoil (The Return of the King, VI 1): the
same Orc as shagrat.py, in the helm of the Tower of his 2★ model (shagrat-2.py), with the bundle he
was carrying to Barad-dûr slung at the small of his back from his belt: Frodo's grey elven-cloak
rolled up and tied with cord, the mithril coat showing white at its end, "a mail-shirt of silver
rings" the Orcs had fought over. It hangs below his cape, seen from behind and from either side,
the mithril's glint catching the eye against his dark mail.

This script builds the 1★ model with the 2★ helm and the bundle (shagrat.build()) and finishes it
static, without its rig (kit.unbound()), as the book models are. His fittings use `trim` as on the
1★ model; the mithril is white, not trim: it is the spoil, not a fitting.

    blender --background --factory-startup --python-exit-code 1 --python shagrat-3.py [-- <out.glb>]

Coordinates are Blender's: z up, the model faces -Y, so his right hand, with the blade, is at -X.
"""

import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import BOOK_BUDGET, V, box, finish, material, unbound  # noqa: E402

shagrat = importlib.import_module('shagrat')  # the 1★ model
gear = importlib.import_module('shagrat-2')  # his 2★ model, for the helm
M = shagrat.M

ELVEN_GREY = 0x6F7568  # the elven-cloak, grey with a green cast
MITHRIL = 0xE3E8EE  # the mithril coat, bright silver-white

ROLL = V(0.0, 0.3, 0.62)  # the middle of the bundle, at the small of his back below his cape
ROLL_HALF = (0.19, 0.08, 0.085)  # half its length, across his back, and its thickness and height


def bundle():
    """The bundle, made once his arms are on (shagrat.build()): the rolled cloak across his back, the
    mithril showing at its right end, and a cord round its middle."""
    M['elven'] = material('elven-cloak', ELVEN_GREY, roughness=0.9)
    M['mithril'] = material('mithril', MITHRIL, roughness=0.35, metallic=0.12)
    axes = [V(1, 0, 0), V(0, 1, 0.15), V(0, -0.15, 1)]
    with shagrat.bone('hips'):
        box('bundle', ROLL, axes, ROLL_HALF, M['elven'], 0.85)
        box('bundle-mithril', ROLL + V(-0.19, 0.005, 0.0), axes, (0.05, 0.065, 0.07), M['mithril'], 0.8)
        box('bundle-cord', ROLL + V(0.02, 0, 0), axes, (0.018, 0.087, 0.092), M['leather'])


def main():
    shagrat.build(helm=gear.helm, bundle=bundle)
    unbound()
    finish('shagrat-3', budget=BOOK_BUDGET)


if __name__ == '__main__':
    main()
