"""Bandobras at the Battle of the Green Fields: his 3★ model, the book moment (docs/viewer-spec.md section
4, "Star levels").

The same Bandobras as bandobras.py, the big hobbit on his palomino in his waistcoat and short cape, at
his height in the books: charging the ranks of the goblins of Mount Gram in the Green Fields of the
Northfarthing, the day he knocked their king Golfimbul's head off with his club (The Hobbit, I; The
Fellowship of the Ring, Prologue). His horse charges, its left foreleg up, and he has the club swung
up high and back over his head, about to bring it round, his eyes on the foe. Over his curls is the old Took's green hood, thrown back on his shoulders, a
hobbit going to war in his own clothes; the club's head is bound with a second iron ring.

This script builds the 1★ model with the horse unrigged and its foreleg raised (bandobras.build()), his
right arm and the club raised (bandobras.R_ELBOW, R_WRIST and CLUB_UP, read as he is built) and the hood
and the ring on (`gear`), and finishes it static, without its rig (kit.unbound()), as the book models
are.

    blender --background --factory-startup --python-exit-code 1 --python bandobras-3.py [-- <out.glb>]

Coordinates are Blender's: z up, the model faces -Y, so his right hand, with the club, is at -X.
"""

import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import MOUNTED_BOOK_BUDGET, V, finish, loft, material, part, tube, unbound  # noqa: E402

bandobras = importlib.import_module('bandobras')  # the 1★ model
M = bandobras.M

HOOD = 0x4F6B3A  # the Tooks' green

# The right arm raised, the fist high beside his head and the club swung up and back behind it.
RAISED_ELBOW, RAISED_WRIST = V(-0.31, 0.04, 1.03), V(-0.26, 0.0, 1.17)
RAISED_CLUB = V(-0.25, 0.75, 0.6).normalized()


def hood():
    """The green hood thrown back on his shoulders behind his curls, and the second ring on the club."""
    M['hood'] = material('hood', HOOD, roughness=0.9)
    # Three rings of a bunched hood lying on his upper back, behind the neck, from his collar outwards.
    # Made at his own size, so carried up as the 1★'s body is (bandobras.carried()).
    levels = [
        [(-0.11, 0.06, 0.585), (0.0, 0.1, 0.6), (0.11, 0.06, 0.585)],
        [(-0.15, 0.14, 0.56), (0.0, 0.19, 0.58), (0.15, 0.14, 0.56)],
        [(-0.1, 0.17, 0.47), (0.0, 0.2, 0.44), (0.1, 0.17, 0.47)],
    ]
    rings = [[bandobras.carried(V(*p)) for p in level] for level in levels]
    verts, faces, _ = loft(rings, closed=False)
    part('hood', verts, faces, M['hood'], inside=bandobras.carried(V(0, 0.05, 0.5)))
    tip = bandobras.carried(V(0.0, 0.22, 0.36))
    part('hood-point', [rings[-1][0], rings[-1][1], rings[-1][2], tip], [(0, 1, 3), (1, 2, 3)], M['hood'],
         inside=bandobras.carried(V(0, 0.12, 0.45)))
    # The second ring, below the head of the club.
    fist = RAISED_WRIST + 0.032 * (RAISED_WRIST - RAISED_ELBOW).normalized()
    at = fist + 0.28 * RAISED_CLUB
    tube('club-ring', at, at + 0.03 * RAISED_CLUB, [(0, 0.04), (1, 0.042)], M['trim'])


def main():
    bandobras.R_ELBOW, bandobras.R_WRIST, bandobras.CLUB_UP = RAISED_ELBOW, RAISED_WRIST, RAISED_CLUB
    bandobras.build(gear=hood, raised='left')
    unbound()
    finish('bandobras-3', budget=MOUNTED_BOOK_BUDGET)


if __name__ == '__main__':
    main()
