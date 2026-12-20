import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import MOUNTED_BOOK_BUDGET, V, bone, cone, finish, loft, part, tube, unbound

arwen = importlib.import_module('arwen')
legolas = importlib.import_module('legolas')
M = arwen.M

RAISED_ELBOW, RAISED_WRIST = V(0.27, -0.06, 0.98), V(0.2, -0.27, 1.07)
CHAIN = 0.045
GIFT_SIZE = 1.6

N_FILLET = 16
FILLET = [(0, 34), (45, 37), (90, 43), (135, 49), (180, 51)]
FILLET_RISE = 8
FILLET_LIFT = 0.004
STONES = (90, 180, 270)


def merged(*meshes):
    verts, faces = [], []
    for mesh_verts, mesh_faces in meshes:
        faces += [tuple(i + len(verts) for i in f) for f in mesh_faces]
        verts += list(mesh_verts)
    return verts, faces


def fillet(_shell):
    head = legolas.Shell(*merged(arwen.CAP['skull'], arwen.CAP['hair']), arwen.HEAD_CENTRE)
    phis = [360 * i / N_FILLET for i in range(N_FILLET)]

    def ring(rise):
        return [head.out(phi, arwen.interpolate(FILLET, min(phi, 360 - phi)) + rise, FILLET_LIFT) for phi in phis]

    verts, faces, _ = loft([ring(0), ring(FILLET_RISE)])
    part('fillet', verts, faces, M['trim'], inside=arwen.HEAD_CENTRE)
    brow = head.out(0, FILLET[0][1] + FILLET_RISE / 2, FILLET_LIFT + 0.004)
    cone('fillet-gem', brow, brow + V(0, -0.01, -0.04), 0.014, M['gem'], n=4, phase=45, back=brow + V(0, 0, 0.026))
    for phi in STONES:
        at = head.out(phi, arwen.interpolate(FILLET, min(phi, 360 - phi)) + FILLET_RISE / 2, FILLET_LIFT)
        out = legolas.heading(phi, 0)
        cone(f'fillet-stone-{phi}', at, at + 0.014 * out, 0.011, M['gem'], n=3, back=None)


def gift():
    ahead = (RAISED_WRIST - RAISED_ELBOW).normalized()
    grip = RAISED_WRIST + 0.03 * ahead
    with bone('hand_l'):
        arwen.fist('left', grip, V(0, 0, 1), RAISED_WRIST - RAISED_ELBOW, V(-1, 0, 0))
        top = grip - V(0, 0, arwen.FIST_HALF)
        end = top - V(0, 0, CHAIN)
        tube('gift-chain', top + V(0, 0, 0.01), end, [(0, 0.004), (1, 0.004)], M['trim'], n=3)
        arwen.jewel(end - V(0, 0, 0.03 * GIFT_SIZE), GIFT_SIZE)
    arwen.sleeve('left', arwen.L_SHOULDER, RAISED_ELBOW, RAISED_WRIST, grip + 0.036 * ahead)


def main():
    arwen.build(raised='left', circlet=fillet, left=gift, pendant=False)
    unbound()
    finish('arwen-3', budget=MOUNTED_BOOK_BUDGET)


if __name__ == '__main__':
    main()
