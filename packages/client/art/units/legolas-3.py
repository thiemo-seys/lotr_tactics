import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from book import stance
from kit import BOOK_BUDGET, V, finish, material

legolas = importlib.import_module('legolas')
gear = importlib.import_module('legolas-2')
M = legolas.M

GALADHRIM_BOW = 0xE6D7B2
ELF_HAIR = 0xF3F1EB

AT_SARN_GEBIR = legolas.Stance(
    torso=-26,
    hips=-12,
    head=38,
    pitch=11,
    aim=56,
    rise=16,
    cant=6,
    anchor=V(-0.02, -0.105, 1.16),
    reach=0.57,
    draw=0.5,
    rest=0.045,
    point=0.005,
    elbow=V(-0.33, 0.17, 0.1),
)

GALADHRIM = [
    (-0.78, 0.35, 0.0),
    (-0.755, 0.33, 0.014),
    (-0.72, 0.307, 0.022),
    (-0.64, 0.253, 0.029),
    (-0.55, 0.195, 0.033),
    (-0.45, 0.138, 0.036),
    (-0.32, 0.075, 0.039),
    (-0.12, 0.012, 0.042),
    (0.12, 0.012, 0.042),
    (0.32, 0.075, 0.039),
    (0.45, 0.138, 0.036),
    (0.55, 0.195, 0.033),
    (0.64, 0.253, 0.029),
    (0.72, 0.307, 0.022),
    (0.755, 0.33, 0.014),
    (0.78, 0.35, 0.0),
]
BOW_WIDTH = 1.1
GRIP_HALF = 0.12
GRIP_COLLARS = ((-0.165, -0.12), (0.12, 0.165))
STRUNG = 0.755
STRUNG_BACK = 0.33
LIMB_LEAVES = [(0.2, 0.33, 0.016), (0.36, 0.47, 0.013)]


def bow_of_the_galadhrim(aim):
    M['bow'] = material('pale-wood', GALADHRIM_BOW, roughness=0.6)
    M['string'] = material('elf-hair', ELF_HAIR, roughness=0.5)
    top = legolas.stave(aim, GALADHRIM, width=BOW_WIDTH, strung=STRUNG, wood='bow', string='string', grip=GRIP_HALF,
                        collars=GRIP_COLLARS)
    for s in (-1, 1):
        for k, (u0, u1, width) in enumerate(LIMB_LEAVES):
            limb_leaf(aim, f'bow-leaf-{s}-{k}', s * u0, s * u1, width)
    return top


def limb_leaf(aim, name, u0, u1, width):
    base, tangent, thick = legolas.stave_at(aim, GALADHRIM, u0)
    tip, _, tip_thick = legolas.stave_at(aim, GALADHRIM, u1)
    face = -aim.side.cross(tangent).normalized()
    legolas.leaf(name, base + thick * face, tip + tip_thick * face, face, width, M['trim'], lift=0.003,
                 fold=1 / BOW_WIDTH)


def main():
    legolas.STRING_BACK = STRUNG_BACK
    moment = stance(lambda: legolas.build(quiver=gear.quiver, stance=AT_SARN_GEBIR, bow=bow_of_the_galadhrim))
    rig = legolas.build(quiver=gear.quiver, bow=bow_of_the_galadhrim)
    finish('legolas-3', budget=BOOK_BUDGET, rig=rig.booked(moment))


if __name__ == '__main__':
    main()
