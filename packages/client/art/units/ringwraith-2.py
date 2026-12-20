import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import GEAR_BUDGET, V, finish, material

ringwraith = importlib.import_module('ringwraith')
M = ringwraith.M

STEEL = 0xB7BAB9
FULLER = 0x80878B
GRIP = 0x1F1D1C

SWORD = V(0.2, 0.15, 0.97).normalized()
SWORD_LENGTH = 0.62
SWORD_STATIONS = [(0.0, 0.034, 0.012, 0.011), (0.72, 0.028, 0.01, 0.009), (0.86, 0.019, 0.007, 0.007)]
SWORD_FIST = 0.045
SWORD_GUARD = 0.072
SWORD_QUILLON = (0.085, 0.02, 0.015)
SWORD_GRIP = 0.078
SWORD_POMMEL = (0.045, 0.03)


def make_materials():
    M.update(
        steel=material('steel', STEEL, roughness=0.4, metallic=0.1),
        fuller=material('fuller', FULLER, roughness=0.45, metallic=0.1),
        grip=material('grip', GRIP, roughness=0.8),
    )


def long_sword(direction=SWORD):
    make_materials()
    forearm = ringwraith.L_WRIST - ringwraith.L_ELBOW
    grip = ringwraith.L_WRIST + SWORD_FIST * forearm.normalized()
    ringwraith.gauntlet_fist('left', grip, direction, forearm)
    width = direction.cross(V(0, 1, 0)).normalized()
    side = direction.cross(width).normalized()
    guard = grip + SWORD_GUARD * direction
    ringwraith.blade('sword', guard, direction, width, side, SWORD_LENGTH, SWORD_STATIONS, [M['steel'], M['fuller']])
    ringwraith.hilt('sword', grip, guard, direction, width, side, M['grip'], quillon=SWORD_QUILLON,
                    length=SWORD_GRIP, pommel=SWORD_POMMEL)


def main():
    rig = ringwraith.build(sword=long_sword)
    finish('ringwraith-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
