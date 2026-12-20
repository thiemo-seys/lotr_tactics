import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import BOOK_BUDGET, V, finish, material, part, unbound

beregond = importlib.import_module('beregond')
guard = importlib.import_module('beregond-2')
M = beregond.M

LIVERY = 0xE0DCD1
SILVER = 0xA4A9AF
PENNON = 0xEFEDE6

CAPTAIN_HELM = [
    (1.272, 1.19, 1.292, 0.16, 0.012),
    (1.287, 1.222, 1.307, 0.161, 0.008),
    (1.325, 1.285, 1.34, 0.159, 0.004),
    (1.338, 1.3, 1.35, 0.153, 0.0),
    (1.44, 1.425, 1.445, 0.137, 0.0),
    (1.527, 1.519, 1.527, 0.1, 0.0),
    (1.58, 1.577, 1.58, 0.052, 0.0),
]
CAPTAIN_RIDGE = [0.0, 0.0, 0.0, 0.0, 0.01, 0.009, 0.006]
CAPTAIN_TOP = V(0, 0.008, 1.614)
GILDED = {1}
CAPTAIN_WINGS = V(0.12, 0.03, 1.35)

CLOAK = [
    (0.94, 0.94, 0.27, 0.18, 0.02, 24, 0.0),
    (0.75, 0.77, 0.288, 0.214, 0.025, 21, 0.03),
    (0.51, 0.56, 0.318, 0.258, 0.03, 13, 0.048),
    (0.25, 0.31, 0.345, 0.29, 0.035, 8, 0.062),
]

SPEAR = V(0.27, 0.25, 1.0).normalized()
SPEAR_BUTT = -0.5
PENNON_FOOT = 0.79
PENNON_FLY = V(0.9, 0.42, 0.0)
PENNON_POINTS = [
    (0.0, 0.0, 0.0), (0.0, 0.18, 0.0),
    (0.115, 0.006, 0.016), (0.115, 0.173, 0.016),
    (0.23, 0.017, -0.006), (0.23, 0.161, -0.006),
    (0.32, 0.03, 0.008), (0.248, 0.09, 0.004), (0.32, 0.15, 0.008),
]
PENNON_FACES = [(0, 2, 3, 1), (2, 4, 5, 3), (4, 6, 7), (4, 7, 5), (5, 7, 8)]


def white_company():
    M.update(
        livery=material('livery', LIVERY, roughness=0.9),
        silver=material('silver', SILVER, roughness=0.5, metallic=0.1),
        pennon=material('pennon', PENNON, roughness=0.85),
    )
    M['surcoat'], M['device'] = M['livery'], M['silver']


def captain_helm():
    beregond.helmet(CAPTAIN_HELM, CAPTAIN_RIDGE, CAPTAIN_TOP, band=GILDED)
    beregond.wings(CAPTAIN_WINGS)


def pennon():
    d, fly = SPEAR, PENNON_FLY.normalized()
    normal = d.cross(fly).normalized()
    foot = guard.L_FIST + PENNON_FOOT * d
    verts = [foot + u * fly + v * d + w * normal for u, v, w in PENNON_POINTS]
    part('pennon', verts, PENNON_FACES, M['pennon'], outward=normal)


def captains_spear():
    guard.spear_parts(SPEAR, SPEAR_BUTT)
    pennon()


def main():
    beregond.build(spear=captains_spear, dress=white_company, helm=captain_helm, cloak=CLOAK)
    unbound()
    finish('beregond-3', budget=BOOK_BUDGET)


if __name__ == '__main__':
    main()
