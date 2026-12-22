import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from book import marked_leg, stance
from character.book.arwen import dangling
from kit import MOUNTED_BOOK_BUDGET, V, bone, cone, finish, loft, part, tube
from mounts import FORE_RAISED
from rig import joint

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


def gift(elbow=arwen.L_ELBOW, wrist=arwen.L_WRIST):
    ahead = (wrist - elbow).normalized()
    grip = wrist + 0.03 * ahead
    top = grip - V(0, 0, arwen.FIST_HALF)
    end = top - V(0, 0, CHAIN)
    with bone('hand_l'):
        arwen.fist('left', grip, V(0, 0, 1), wrist - elbow, V(-1, 0, 0))
    with bone('gem'):
        tube('gift-chain', top + V(0, 0, 0.01), end, [(0, 0.004), (1, 0.004)], M['trim'], n=3)
        arwen.jewel(end - V(0, 0, 0.03 * GIFT_SIZE), GIFT_SIZE)
    joint('gem_top', top)
    joint('gem_end', end - V(0, 0, 0.06 * GIFT_SIZE))
    arwen.sleeve('left', arwen.L_SHOULDER, elbow, wrist, grip + 0.036 * ahead)


def giving():
    arwen.build(raised='left', circlet=fillet, left=lambda: gift(RAISED_ELBOW, RAISED_WRIST), pendant=False)
    marked_leg('fore_l', [FORE_RAISED[k] + V(0.13, 0, 0) for k in (0, 1, 2, 4)])


def main():
    moment = stance(giving)
    rig = arwen.build(circlet=fillet, left=gift, pendant=False)
    rig.bones['gem'] = ('hand_l', 'gem_top', 'gem_end')
    rig.specs = dangling(rig.specs)
    finish('arwen-3', budget=MOUNTED_BOOK_BUDGET, rig=rig.booked(moment))


if __name__ == '__main__':
    main()
