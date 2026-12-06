"""Shagrat, captain of the Tower of Cirith Ungol: his 2★ model, with his gear (docs/viewer-spec.md
section 4, "Star levels").

The 1★ Shagrat (shagrat.py), the hunched, long-armed Orc of the Tower with his shield of the Red Eye
and his broad orc-blade, plus one piece of gear: a helm of the Tower in place of his crest of hair. It
is a tall, peaked cap of black iron, down over his brow and the back of his skull, with a nose-guard
before his nose, a short spike at its peak in `trim`, the captain's mark, and the Red Eye of Mordor
on its brow, as on his shield, "the badge of the Eye" the Orcs of the Tower wore (The Two Towers, IV
10). Its peak rises over his hunched shoulders, seen from in front, from behind and from above. His
other fittings use `trim` as on the 1★ model.

It is rigged as the 1★ is: this script imports shagrat.py, builds him with the helm on his head
(shagrat.build()), bound to his head as the crest was, and finishes him with the 1★'s rig, so he has
the same bones and clips and moves as he does at 1★ (../README.md, Gear models).

    blender --background --factory-startup --python-exit-code 1 --python shagrat-2.py [-- <out.glb>]

Coordinates are Blender's: z up, the model faces -Y, so his right hand, with the blade, is at -X.
"""

import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import GEAR_BUDGET, V, cone, finish, loft, part  # noqa: E402

shagrat = importlib.import_module('shagrat')  # the 1★ model, which this one is with its gear
M = shagrat.M  # its materials, made as he builds
h, SKULL = shagrat.h, shagrat.SKULL

# The helm, in rings of the skull's eight points (shagrat.SKULL) grown outwards: the SKULL row each
# follows, its height above the jaw in the head's measure, how much it grows and how much further it
# reaches forward over the brow. Its rim comes down over the brow and the back of the skull.
HELM = [(3, 0.2, 1.14, 0.0), (4, 0.31, 1.18, 0.01)]
PEAK = (0, 0.02, 0.43)  # its peak, a little behind the middle, so it sweeps back
SPIKE = (0, 0.04, 0.5)  # the tip of the spike at its peak
# The Red Eye on its brow, as (x, z) round it in the head's measure, laid on the helm's front.
EYE = [(-0.06, 0.255), (0.0, 0.29), (0.06, 0.255), (0.0, 0.225)]
SLIT = [(0.0, 0.284), (0.01, 0.255), (0.0, 0.23), (-0.01, 0.255)]


def ring(row, z, grow, ahead):
    _, side, corner, back, front_corner, front = SKULL[row]
    points = [side, corner, (0, back), (-corner[0], corner[1]), (-side[0], side[1]),
              (-front_corner[0], front_corner[1]), (0, front), front_corner]
    return [h(grow * x, grow * y - (ahead if y < 0 else 0.0), z) for x, y in points]


def helm():
    """The helm, made on his head (shagrat.head()), in place of his crest."""
    rings = [ring(*row) for row in HELM]
    verts, faces, _ = loft(rings)
    verts.append(h(*PEAK))
    faces += [(8 + i, 8 + (i + 1) % 8, len(verts) - 1) for i in range(8)]
    part('helm', verts, faces, M['iron'], inside=h(0, 0.0, 0.25))
    cone('helm-spike', h(0, 0.02, 0.4), h(*SPIKE), 0.03, M['trim'], n=4, back=None)
    # The nose-guard, a bar of iron down from the rim before his nose.
    front = rings[0][6].y
    verts = [h(-0.022, 0, 0.21), h(0.022, 0, 0.21), h(0.018, 0, 0.11), h(-0.018, 0, 0.11)]
    for v, y in zip(verts, (front, front, front - 0.04, front - 0.04)):
        v.y = y - 0.004
    part('nose-guard', verts, [(0, 1, 2, 3)], M['iron'], outward=V(0, -1, 0))
    # The Red Eye, on the front of the helm between its rim and its peak.
    y = (rings[0][6].y + rings[1][6].y) / 2 - 0.012

    def flat(points, lift):
        out = [h(x, 0, z) for x, z in points]
        for v in out:
            v.y = y - lift
        return out

    part('helm-eye', flat(EYE, 0.0), [(0, 1, 2, 3)], M['device'], outward=V(0, -1, 0))
    part('helm-pupil', flat(SLIT, 0.004), [(0, 1, 2, 3)], M['pupil'], outward=V(0, -1, 0))


def main():
    rig = shagrat.build(helm=helm)  # the 1★ Shagrat, in the helm
    finish('shagrat-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
