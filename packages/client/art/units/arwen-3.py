import importlib
import os
import sys

import bpy
from mathutils import Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import MOUNTED_BOOK_BUDGET, V, cone, finish, loft, part, tube, unbound

arwen = importlib.import_module('arwen')
M = arwen.M

RAISED_ELBOW, RAISED_WRIST = V(0.27, -0.06, 0.98), V(0.2, -0.27, 1.07)
CIRCLET = [(0.132, 0.0, 1.43), (0.096, 0.096, 1.435), (0.0, 0.133, 1.44), (-0.096, 0.096, 1.435),
           (-0.132, 0.0, 1.43), (-0.098, -0.092, 1.432), (0.0, -0.121, 1.43), (0.098, -0.092, 1.432)]


def gift():
    for name in ('evenstar', 'evenstar-setting'):
        bpy.data.objects.remove(bpy.data.objects[name])
    ahead = (RAISED_WRIST - RAISED_ELBOW).normalized()
    palm = RAISED_WRIST + 0.04 * ahead
    top = palm + V(0, -0.01, -0.02)
    gem = top - V(0, 0, 0.11)
    tube('chain', top, gem + V(0, 0, 0.02), [(0, 0.005), (1, 0.005)], M['trim'], n=3)
    cone('gem-top', gem + V(0, 0, 0.02), gem + V(0, 0, 0.05), 0.032, M['gem'], n=4, phase=45, back=None)
    cone('gem-point', gem + V(0, 0, 0.02), gem - V(0, 0, 0.04), 0.032, M['gem'], n=4, phase=45, back=None)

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
