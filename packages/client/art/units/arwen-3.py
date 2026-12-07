"""Arwen giving the Evenstar: her 3★ model, the book moment (docs/viewer-spec.md section 4, "Star levels").

The same Arwen as arwen.py, Elrond's daughter on white Asfaloth, dark-haired, in her violet gown and the
Elves' grey cloak, Hadhafang upright in her right hand, at her height in the books: Queen Arwen, who
chose a mortal life, holding out to the Ring-bearer the white gem that hung on her breast on a chain of
silver, her gift to him (The Return of the King, VI 6). Her left hand is raised before her, the gem
hanging from it on its chain, and the Evenstar is gone from her breast; about her dark hair is a fillet
of silver set with white gems, after the cap of silver lace netted with them she wore at the feast in
Rivendell (The Fellowship of the Ring, II 1); and Asfaloth stands with his left foreleg raised, as the
book riders' horses do.

This script builds the 1★ model with the horse unrigged and its foreleg raised (arwen.build()), her left
arm raised (arwen.L_ELBOW and L_WRIST, read as she is built), the gem on her breast taken off and the
chain, the gem and the fillet on (`gear`), and finishes it static, without its rig (kit.unbound()), as the
book models are. The fillet and the gem's chain are `trim`, which the client colours muted gold at 3★.

    blender --background --factory-startup --python-exit-code 1 --python arwen-3.py [-- <out.glb>]

Coordinates are Blender's: z up, the model faces -Y, so her right hand, with the sword, is at -X.
"""

import importlib
import os
import sys

import bpy
from mathutils import Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import MOUNTED_BOOK_BUDGET, V, cone, finish, loft, part, tube, unbound  # noqa: E402

arwen = importlib.import_module('arwen')  # the 1★ model
M = arwen.M

# Her left arm raised before her, the open hand at the height of her shoulder, palm up.
RAISED_ELBOW, RAISED_WRIST = V(0.27, -0.06, 0.98), V(0.2, -0.27, 1.07)
# The fillet round her head above her brows and ears, lower at the front: eight points, (x, y, z),
# from her left round the back to her right and across her forehead.
CIRCLET = [(0.132, 0.0, 1.43), (0.096, 0.096, 1.435), (0.0, 0.133, 1.44), (-0.096, 0.096, 1.435),
           (-0.132, 0.0, 1.43), (-0.098, -0.092, 1.432), (0.0, -0.121, 1.43), (0.098, -0.092, 1.432)]


def gift():
    """The Evenstar off her breast and hanging from her raised hand on its chain; the fillet on her hair.
    Made before she leans (arwen.build())."""
    for name in ('evenstar', 'evenstar-setting'):
        bpy.data.objects.remove(bpy.data.objects[name])
    ahead = (RAISED_WRIST - RAISED_ELBOW).normalized()
    palm = RAISED_WRIST + 0.04 * ahead
    top = palm + V(0, -0.01, -0.02)
    gem = top - V(0, 0, 0.11)
    tube('chain', top, gem + V(0, 0, 0.02), [(0, 0.005), (1, 0.005)], M['trim'], n=3)
    cone('gem-top', gem + V(0, 0, 0.02), gem + V(0, 0, 0.05), 0.032, M['gem'], n=4, phase=45, back=None)
    cone('gem-point', gem + V(0, 0, 0.02), gem - V(0, 0, 0.04), 0.032, M['gem'], n=4, phase=45, back=None)

    # The fillet of silver about her brow, its front dipping to a white gem over her forehead, and gems
    # set round it, as the lace of her cap was netted with them.
    def ring(lift, out):
        pts = []
        for x, y, z in CIRCLET:
            pts.append(V(x * (1 + out), y * (1 + out), z + lift))
        return pts

    rings = [ring(0.0, 0.0), ring(0.024, 0.0), ring(0.024, -0.06)]
    verts, faces, _ = loft(rings)
    made = [part('fillet', verts, faces, M['trim'], inside=V(0, 0.0, 1.43))]
    brow = V(*CIRCLET[6]) + V(0, -0.006, 0.004)
    made.append(cone('fillet-gem', brow, brow + V(0, -0.012, -0.045), 0.02, M['gem'], n=4, phase=45,
                     back=brow + V(0, 0.0, 0.03)))
    for i in (0, 2, 4):
        p = V(*CIRCLET[i]) + V(0, 0, 0.012)
        out = V(p.x, p.y, 0).normalized()
        made.append(cone('fillet-stone', p + 0.003 * out, p + 0.02 * out, 0.012, M['gem'], n=3, back=None))
    for obj in made:
        obj.data.transform(Matrix.Translation(arwen.HEAD_AT))


def main():
    arwen.L_ELBOW, arwen.L_WRIST = RAISED_ELBOW, RAISED_WRIST
    arwen.build(gear=gift, raised='left')
    unbound()
    finish('arwen-3', budget=MOUNTED_BOOK_BUDGET)


if __name__ == '__main__':
    main()
