import importlib
import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from clips import fit, robed
from kit import V, finish, linear, material, stoop
from rig import Rig

ringwraith = importlib.import_module('ringwraith')
M = ringwraith.M

EMBER = 0xE0482C
PALE = 0xD9E2E4

STOOP = {'low': 0.75, 'high': 1.3, 'forward': 0.2, 'drop': 0.1}

BLADE_DIR = V(-0.38, -0.7, -0.6).normalized()
BLADE_LENGTH = 0.48
BLADE_STATIONS = [(0.0, 0.022, 0.008, 0.007), (0.6, 0.02, 0.008, 0.007), (0.84, 0.013, 0.005, 0.005)]
BLADE_ROLL = 50


def pale_blade():
    M['pale'] = material('pale', PALE, roughness=0.3, metallic=0.1, emission=PALE, emission_strength=0.6)
    return ringwraith.knife(BLADE_DIR, BLADE_LENGTH, BLADE_STATIONS, M['pale'], BLADE_ROLL)


def burning_eyes():
    eyes = M['eyes']
    bsdf = eyes.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = linear(EMBER)
    bsdf.inputs['Emission Color'].default_value = linear(EMBER)


CLIPS = robed(fit({
    'idle': ('ready', {'breath': 0.8, 'sway': 0.6}),
    'move': ('run', {'heavy': 0.4, 'stride': 0.6, 'lift': 0.18, 'lean': 18.0, 'off': 'high'}),
    'attack': ('thrust', {'out': 20.0, 'wide': 0.3}),
    'stun': ('dazed', {}),
    'death': ('knees', {'dropped': True}),
    'victory': ('raise', {'out': 0.35}),
}, between=True))


def build():
    ringwraith.build(blade=pale_blade)
    stoop(bpy.context.scene.objects, **STOOP)
    burning_eyes()
    return Rig(bones={'robe': ('root', 'robe_top', 'robe_foot')}, clips=CLIPS)


def main():
    finish('eye-nazgul', rig=build())


if __name__ == '__main__':
    main()
