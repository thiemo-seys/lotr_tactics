"""Film-look study: Treebeard, design c, "Marching to Isengard" (designs.json, README.md).

The oak-like Treebeard (treebeard-a.py) mid-stride: his right foot thrown forward and his left
pushing off behind him, roots torn from the ground trailing from his heels, his trunk bowed forward
into the march, the boulder raised overhead in both hands, ready to hurl, and his beard swinging out
to his right with the stride. His crown is swept a little further back, out of the boulder's way.

He keeps the 1★ rig: this script imports treebeard-a.py, changes its numbers, replaces his feet and
his hands with the marching ones and builds him, so he has the same 19 bones and the same clips. His
rest pose, the one drawn here, is the stride: the boulder rides his right hand (`boulder`), and the
left hand that steadies it is free in his clips, which swat with it.

    film-study/make.sh treebeard-c

Coordinates are Blender's: z up, the model faces -Y, so his right hand is at -X.
"""

import importlib
import math
import os
import sys

import bpy
from mathutils import Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import LARGE_BUDGET, V, bone, box, finish  # noqa: E402
from rig import hold, joint  # noqa: E402

a = importlib.import_module('treebeard-a')
M = a.M

# Mid-stride: the right leg forward, its knee bent over the planted foot, the left leg back and
# straighter, pushing off. The hips drop a little into the stride.
a.LEGS = [
    ('right', V(-0.2, -0.05, 0.93), V(-0.27, -0.31, 0.56), V(-0.31, -0.34, 0.07), -8),
    ('left', V(0.2, 0.07, 0.93), V(0.26, 0.22, 0.51), V(0.31, 0.5, 0.08), 12),
]
a.LEAN = 8  # bowed forward into the march
a.CROWN_SWEEP = 45  # the crown swept back like a mane, clear of the boulder over his head

# Roots trailing from his heels, torn up as he walks: the angle from straight ahead (degrees; 180 is
# straight back), how far each trails, and how thick it is where it leaves the foot.
TRAILING = {
    'left': [(140, 0.32, 0.065), (172, 0.36, 0.07), (204, 0.33, 0.065), (234, 0.26, 0.055)],
    'right': [(160, 0.26, 0.05)],
}

planted_foot = a.foot


def marching_foot(side, ankle, yaw):
    planted_foot(side, ankle, yaw)
    turn = Matrix.Rotation(math.radians(yaw), 3, 'Z')
    at = V(ankle.x, ankle.y, 0)
    for k, (angle, reach, thick) in enumerate(TRAILING[side]):
        out = turn @ V(math.sin(math.radians(angle)), -math.cos(math.radians(angle)), 0)
        across = V(-out.y, out.x, 0)
        wave = 0.06 * (1 if k % 2 else -1)
        root = at + 0.1 * out + V(0, 0, 0.08)
        points = [root, root + 0.3 * reach * out + wave * across + V(0, 0, -0.03),
                  root + 0.65 * reach * out - wave * across + V(0, 0, -0.06),
                  root + reach * out + 0.5 * wave * across + V(0, 0, -0.072)]
        a.limb(f'trailing-root-{side}-{k}', points, [thick, 0.7 * thick, 0.45 * thick], M['root'], n=4, phase=45)


a.foot = marching_foot
# Two patches of lichen left off, for the trailing roots: the back of the head, under the crown, and
# the front of the right shin.
a.HEAD_LICHEN = []
a.LEG_LICHEN = a.LEG_LICHEN[1:]

# The boulder over his head, up and forward of his crown, held on both hands from below its sides.
a.BOULDER = V(0.0, 0.03, 2.41)
R = a.BOULDER_RADIUS
a.R_SHOULDER, a.R_ELBOW = V(-0.47, 0.03, 1.5), V(-0.66, 0.02, 1.9)
a.L_SHOULDER, a.L_ELBOW = V(0.47, 0.03, 1.5), V(0.66, 0.01, 1.9)
a.ARM_TWIG = {'l': (V(0.9, 0.3, -0.2), 0.16)}  # the right arm's twig is left off, for the trailing roots


def overhead_hand(side):
    """The hand on one side of the boulder, from below: its palm against the rock, three long twig
    fingers spread up round it and the thumb round its front. Returns the palm, the wrist and the
    way the fingers point."""
    s = -1 if side == 'right' else 1
    centre = a.BOULDER
    down = V(s * 0.8, 0.05, -0.6).normalized()  # from the boulder's middle to the palm
    up = V(0, 0, 1)
    ahead = (up - up.dot(down) * down).normalized()  # up the rock, where the fingers go
    across = down.cross(ahead).normalized()
    palm = centre + (R + 0.03) * down
    wrist = palm + 0.09 * down
    box(f'palm-{side}', palm, [down, ahead, across], (0.05, 0.1, 0.095), M['face'], 0.85)
    axis = down.cross(up).normalized()
    for k, spread in enumerate((-0.07, 0.0, 0.07)):
        points = []
        for angle in (12, 38, 62):
            d = Matrix.Rotation(math.radians(angle), 3, axis) @ down
            points.append(centre + (R + 0.02) * (d + spread / R * across).normalized())
        a.finger(f'finger-{side}-{k}', points)
    front = (centre + (R + 0.02) * (down + 0.9 * V(0, -1, 0)).normalized())
    a.finger(f'thumb-{side}', [palm + 0.04 * across, palm.lerp(front, 0.5) + 0.02 * down, front], 0.04)
    return palm, wrist, ahead


def boulder_overhead():
    with bone('boulder'):
        a.lump('boulder', a.BOULDER, (R, R * 0.95, R * 0.85), M['stone'], 7, rough=0.08, subdivisions=1,
               turn=(20, 10, 35))
    joint('boulder_middle', a.BOULDER)
    joint('boulder_top', a.BOULDER + V(0, 0, R))
    with bone('hand_r'):
        palm, wrist, ahead = overhead_hand('right')
    hold('r', palm, a.BOULDER, a.BOULDER + V(0, -0.1, 0))
    a.arm('right', a.R_SHOULDER, a.R_ELBOW, wrist, palm + 0.1 * ahead)


def steadying_hand():
    with bone('hand_l'):
        palm, wrist, ahead = overhead_hand('left')
    a.arm('left', a.L_SHOULDER, a.L_ELBOW, wrist, palm + 0.1 * ahead)


a.boulder = boulder_overhead
a.open_hand = steadying_hand

# The beard swings out to his right with the stride, and forward off his bowed trunk: degrees about
# the forward axis (to his right) and about the sideways axis (forward), round its root at his chin.
SWING = (22, -8)
hanging_beard = a.beard


def swinging_beard():
    made = set(bpy.context.scene.objects)
    hanging_beard()
    pivot = a.BEARD_ROOT
    swing = (Matrix.Translation(pivot) @ Matrix.Rotation(math.radians(SWING[1]), 4, 'X')
             @ Matrix.Rotation(math.radians(SWING[0]), 4, 'Y') @ Matrix.Translation(-pivot))
    for o in bpy.context.scene.objects:
        if o not in made and not o.name.startswith('moustache'):
            o.data.transform(swing)


a.beard = swinging_beard


def main():
    # Over the 300,000 bytes a Large 1★ model may have, as design a is; the next limit up (geared()).
    finish('treebeard', budget=LARGE_BUDGET, rig=a.build().geared())


if __name__ == '__main__':
    main()
