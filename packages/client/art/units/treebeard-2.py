"""Treebeard, the Ent: his 2★ model, with his gear (docs/viewer-spec.md section 4, "Star levels").

Fangorn, the oldest of the Ents, after the films' creature design: a huge, gnarled old oak that
walks, a thick trunk of knotted bark on legs like the trunks of oaks splaying into roots, long branch
arms ending in twig fingers, a long beard of grey moss and twigs under a broad, slow face with heavy
brows, and leafy branches growing out of his crown, with a boulder in his right hand for Boulder, his
ability. Built at full size, about 2.4 to the top of his crown and inside his hex.

Team colour is on his leaves: the crown of branches on his head, the leafy twigs on his arms and, here,
the young branches on his shoulders. The moss on his shoulders and the ends of his beard are a mossy
green of their own.

His 2★ model, with his gear: the 1★ Treebeard (treebeard.py) plus one piece. An Ent's gear is what
grows on him, so it is young branches in leaf: the leafy twigs on the backs of his shoulders have
grown on into two young boughs, each rising behind his head, forking and spreading in leaf, so that
with his crown they make the crown of a tree, from the front, from behind and from above, and his arms
stay free. His lichen, as on the 1★, uses `trim`, which the client colours by star level.

It is rigged as the 1★ is: this script imports treebeard.py, builds him with the young branches
(treebeard.build()), bound to his spine with the twigs they grow from, and finishes him with the 1★'s
rig, so he has the same bones and clips and moves as he does at 1★ (../README.md, Gear models).

    blender --background --factory-startup --python-exit-code 1 --python treebeard-2.py [-- <out.glb>]

Coordinates are Blender's: z up, the model faces -Y, so his right hand is at -X.
"""

import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import LARGE_GEAR_BUDGET, V, bone, finish, material

treebeard = importlib.import_module('treebeard')
M = treebeard.M

BRANCHES_BARK = 0x6E5A40


BOUGHS = [
    ([V(-0.42, 0.32, 1.92), V(-0.44, 0.37, 2.08), V(-0.41, 0.42, 2.21), V(-0.36, 0.5, 2.29)], [0.034, 0.028, 0.021]),
    ([V(-0.44, 0.37, 2.08), V(-0.47, 0.45, 2.13), V(-0.47, 0.5, 2.16)], [0.02, 0.014]),
    ([V(0.46, 0.3, 1.98), V(0.48, 0.36, 2.12), V(0.45, 0.41, 2.25), V(0.39, 0.48, 2.33)], [0.036, 0.029, 0.022]),
    ([V(0.48, 0.36, 2.12), V(0.5, 0.45, 2.17), V(0.5, 0.5, 2.21)], [0.02, 0.014]),
]
SIDES = [5, 4, 5, 4]
YOUNG_LEAVES = [
    (V(-0.36, 0.5, 2.3), (0.14, 0.12, 0.1), 61),
    (V(-0.46, 0.5, 2.16), (0.09, 0.08, 0.08), 62),
    (V(-0.24, 0.5, 2.18), (0.1, 0.09, 0.08), 63),
    (V(0.39, 0.48, 2.34), (0.15, 0.12, 0.11), 64),
    (V(0.49, 0.5, 2.21), (0.09, 0.08, 0.08), 65),
    (V(0.27, 0.5, 2.22), (0.1, 0.09, 0.08), 66),
]


def young_branches():
    """The young boughs, called by the 1★ build after his lichen, before he stoops and is scaled.
    They ride his spine, with the twigs they grow on from."""
    M['branches'] = material('branches', BRANCHES_BARK, roughness=0.9)
    with bone('spine'):
        for k, (points, radii) in enumerate(BOUGHS):
            treebeard.limb(f'branch-{k}', points, radii, M['branches'], n=SIDES[k])
        for k, (centre, size, seed) in enumerate(YOUNG_LEAVES):
            treebeard.leaf_clump(f'young-leaves-{k}', centre, size, seed, 40 * k)


def main():
    rig = treebeard.build(branches=young_branches)
    finish('treebeard-2', budget=LARGE_GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
