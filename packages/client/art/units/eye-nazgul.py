import importlib
import math
import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from clips import fit, robed
from kit import V, box, cone, finish, linear, loft, material, part, stoop
from rig import Rig

ringwraith = importlib.import_module('ringwraith')
M = ringwraith.M

EMBER = 0xE0482C
PALE = 0xD9E2E4

STOOP = {'low': 0.75, 'high': 1.3, 'forward': 0.2, 'drop': 0.1}

BLADE_DIR = V(-0.38, -0.7, -0.6).normalized()
BLADE_LENGTH = 0.48
BLADE_STATIONS = [(0.0, 0.022, 0.008), (0.6, 0.02, 0.007), (0.88, 0.014, 0.006)]
BLADE_ROLL = 50


def pale_blade():
    M['pale'] = material('pale', PALE, roughness=0.3, metallic=0.1, emission=PALE, emission_strength=0.6)
    elbow, wrist = ringwraith.R_ELBOW, ringwraith.R_WRIST
    ahead = (wrist - elbow).normalized()
    fist = wrist + 0.05 * ahead
    d = BLADE_DIR
    up = (d - d.dot(ahead) * ahead).normalized()
    across = ahead.cross(up)
    box('fist', fist, [ahead, up, across], (0.048, 0.05, 0.052), M['skin'], 0.85)

    level = V(d.y, -d.x, 0).normalized()
    upright = level.cross(d).normalized()
    if upright.z < 0:
        upright = -upright
    roll = math.radians(BLADE_ROLL)
    width = math.cos(roll) * upright + math.sin(roll) * level
    side = d.cross(width).normalized()

    guard = fist + 0.07 * d
    rings = []
    for t, w, th in BLADE_STATIONS:
        c = guard + t * BLADE_LENGTH * d
        rings.append([c + w * width, c + th * side, c - w * width, c - th * side])
    verts, faces, _ = loft(rings)
    tip, last = len(verts), (len(rings) - 1) * 4
    point = guard + BLADE_LENGTH * d
    verts.append(point)
    faces += [(last + i, last + (i + 1) % 4, tip) for i in range(4)]
    part('blade', verts, faces, M['pale'], inside=lambda c: guard + (c - guard).dot(d) * d)

    box('guard', guard, [d, width, side], (0.012, 0.06, 0.014), M['trim'], 0.8)
    end = fist - 0.075 * d
    ringwraith.limb('grip', [end, guard], [0.017, 0.017], M['leather'], n=4, phase=45)
    cone('pommel', end, end - 0.04 * d, 0.026, M['trim'], n=4, phase=45, back=end + 0.016 * d)
    return fist, point, width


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
