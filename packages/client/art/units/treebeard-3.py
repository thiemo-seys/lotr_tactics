import importlib
import math
import os
import random
import sys

import bpy
from mathutils import Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import LARGE_BOOK_BUDGET, V, finish, linear, loft, material, part, unbound

treebeard = importlib.import_module('treebeard')
M = treebeard.M

STONE = 0x7A7772
MORTAR = 0x3A3734
GLINT = 0xD9C78E
GLINT_STRENGTH = 0.6

LEAN = -2
CROWN_SWEEP = 50

BLOCK = V(0.0, -0.03, 2.66)
BLOCK_HALF = (0.46, 0.17)
COURSE = 0.165
JOINT = 0.014
BEVEL = 0.018
HEWN = 0.006
COURSES = [
    [(-0.46, -0.03), (-0.03, 0.46)],
    [(-0.46, -0.24), (-0.24, 0.24)],
]
RAISED = {
    'right': (V(-0.3, 0.03, 1.4), V(-0.7, -0.02, 2.07)),
    'left': (V(0.3, 0.03, 1.4), V(0.71, -0.02, 2.09)),
}
RAISED_TWIG = {'right': (V(-0.6, 0.6, 0.2), 0.13), 'left': (V(0.6, 0.6, 0.2), 0.13)}
TILT = -8


def recolour(mat, colour, glow=None, strength=None):
    bsdf = mat.node_tree.nodes['Principled BSDF']
    if glow is None:
        bsdf.inputs['Base Color'].default_value = linear(colour)
        mat.diffuse_color = linear(colour)
    else:
        bsdf.inputs['Emission Color'].default_value = linear(glow)
        bsdf.inputs['Emission Strength'].default_value = strength


def hewn(name, centre, half, mat, seed):
    jitter = random.Random(seed)
    hx, hy, hz = half
    rings = []
    for y, inset in ((-hy, BEVEL), (-hy + BEVEL, 0.0), (hy - BEVEL, 0.0), (hy, BEVEL)):
        corners = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
        rings.append([centre + V(sx * (hx - inset + jitter.uniform(-HEWN, HEWN)), y,
                                 sz * (hz - inset + jitter.uniform(-HEWN, HEWN))) for sx, sz in corners])
    verts, faces, _ = loft(rings)
    faces += [(0, 1, 2, 3), (12, 13, 14, 15)]
    part(name, verts, faces, mat, inside=centre)


def block():
    M['mortar'] = material('mortar', MORTAR, roughness=0.95)
    bottom = BLOCK.z - COURSE
    for c, stones in enumerate(COURSES):
        z = bottom + (c + 0.5) * COURSE
        for k, (x0, x1) in enumerate(stones):
            centre = V(BLOCK.x + (x0 + x1) / 2, BLOCK.y, z)
            hewn(f'stone-{c}-{k}', centre, ((x1 - x0 - JOINT) / 2, BLOCK_HALF[1], (COURSE - JOINT) / 2), M['stone'],
                 10 * c + k)
        x0, x1 = stones[0][0] + 0.02, stones[-1][1] - 0.02
        low = bottom + c * COURSE + (0.012 if c == 0 else -JOINT)
        high = bottom + (c + 1) * COURSE - 0.012
        centre = V(BLOCK.x + (x0 + x1) / 2, BLOCK.y, (low + high) / 2)
        hewn(f'mortar-{c}', centre, ((x1 - x0) / 2, BLOCK_HALF[1] - 0.02, (high - low) / 2), M['mortar'], 20 + c)


def gripping_hand(side):
    s = -1 if side == 'right' else 1
    stones = [course[0 if s < 0 else -1] for course in COURSES]
    courses = sum(1 for x0, x1 in stones if abs((x0 if s < 0 else x1) - s * BLOCK_HALF[0]) < 1e-6)
    end_x = BLOCK.x + s * BLOCK_HALF[0]
    top = BLOCK.z - COURSE + courses * COURSE - JOINT / 2
    out, up, across = V(s, 0, 0), V(0, 0, 1), V(0, 1, 0)
    middle = V(end_x + s * 0.045, BLOCK.y + 0.01, top - 0.11)
    treebeard.palm(f'palm-{side}', middle, up, out, across, (0.1, 0.045, 0.095), 0.85)
    for k, dy in enumerate((-0.065, 0.0, 0.065)):
        y = BLOCK.y + 0.01 + dy
        treebeard.finger(f'finger-{side}-{k}', [V(end_x + s * 0.035, y, top - 0.05), V(end_x + s * 0.035, y, top + 0.02),
                                                V(end_x - s * 0.02, y, top + 0.045), V(end_x - s * 0.075, y, top + 0.04)])
    front = BLOCK.y - BLOCK_HALF[1]
    thumb = [V(end_x + s * 0.03, BLOCK.y - 0.08, top - 0.15), V(end_x - s * 0.01, front - 0.035, top - 0.12),
             V(end_x - s * 0.09, front - 0.04, top - 0.1)]
    treebeard.finger(f'thumb-{side}', thumb, 0.04)
    return middle + V(s * 0.01, 0.0, -0.06)


def raised_arms():
    before = set(bpy.context.scene.objects)
    block()
    wrists = {side: gripping_hand(side) for side in RAISED}
    tip = Matrix.Translation(BLOCK) @ Matrix.Rotation(math.radians(TILT), 4, 'Y') @ Matrix.Translation(-BLOCK)
    for o in bpy.context.scene.objects:
        if o not in before:
            o.data.transform(tip)
    for side, (shoulder, elbow) in RAISED.items():
        wrist = tip @ wrists[side]
        treebeard.arm(side, shoulder, elbow, wrist, wrist, RAISED_TWIG[side])


def main():
    treebeard.build(arms=raised_arms, tilt=LEAN, sweep=CROWN_SWEEP, domes=True)
    recolour(M['stone'], STONE)
    recolour(M['eyes'], None, GLINT, GLINT_STRENGTH)
    unbound()
    finish('treebeard-3', budget=LARGE_BOOK_BUDGET)


if __name__ == '__main__':
    main()
