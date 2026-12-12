import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import MOUNTED_GEAR_BUDGET, V, bent_tube, bone, box, cone, finish, material, tube

gamling = importlib.import_module('gamling')
M = gamling.M

SCABBARD_LEATHER = 0xA08360


SWORD_GUARD = V(0.255, 0.075, 0.905)
SWORD_DOWN = V(0.19, 0.12, -0.56).normalized()
SCABBARD = [(0.012, (0.03, 0.017)), (0.085, (0.029, 0.016)), (0.56, (0.024, 0.014)), (0.6, (0.023, 0.014))]
SCABBARD_BANDS = [0, 1, 0]
SCABBARD_TIP = 0.645
GRIP, POMMEL = 0.12, 0.138


def sword():
    M['scabbard'] = material('scabbard', SCABBARD_LEATHER, roughness=0.8)
    down, guard = SWORD_DOWN, SWORD_GUARD
    across = V(1, 0, 0) - V(1, 0, 0).dot(down) * down
    across.normalize()
    deep = down.cross(across)
    points = [guard + t * down for t, _ in SCABBARD]
    with bone('hips'):
        bent_tube('scabbard', points, [r for _, r in SCABBARD], [M['trim'], M['scabbard']], SCABBARD_BANDS,
                  n=6, side=across, end=guard + SCABBARD_TIP * down)
        box('cross-guard', guard, [down, across, deep], (0.015, 0.092, 0.018), M['trim'])
        tube('grip', guard, guard - GRIP * down, [(0, 0.017), (1, 0.016)], M['leather'], n=4)
        pommel = guard - POMMEL * down
        cone('pommel', pommel - 0.02 * down, pommel + 0.036 * down, 0.032, M['trim'], n=4,
             back=pommel - 0.058 * down)


def main():
    rig = gamling.build(sword=sword)
    finish('gamling-2', budget=MOUNTED_GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
