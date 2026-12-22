import importlib
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from book import stance
from clips import made, placed
from kit import BOOK_BUDGET, V, bent_tube, bone, cone, ellipse, finish, loft, material, part, segment, tube
from mathutils import Quaternion
from rig import joint

galadriel = importlib.import_module('galadriel')
gear = importlib.import_module('galadriel-2')
hung = importlib.import_module('elrond-3').hung
M = galadriel.M

SILVER = 0xCDD1D4
WATER = 0x2C2D2E
STONE = 0x8A8072

POURING = (V(0.375, -0.11, 0.82), 58)
CARRIED = (galadriel.L_WRIST, 8)
ELBOW_POLE = V(0.3, 0.05, -0.15)
SLEEVE = [(-0.01, 0.048, 0.0), (0.2, 0.062, 0.03), (0.4, 0.084, 0.1), (0.43, 0.088, 0.11)]


def make_materials():
    M.update(
        silver=material('silver', SILVER, roughness=0.35, metallic=0.15),
        water=material('water', WATER, roughness=0.9),
        stone=material('stone', STONE, roughness=0.85),
    )


def ewer_arm(wrist, tip):
    make_materials()
    shoulder = galadriel.L_SHOULDER
    elbow = galadriel.bend(shoulder, wrist, galadriel.UPPER_ARM, galadriel.FOREARM, shoulder + ELBOW_POLE)
    ahead = (wrist - elbow).normalized()
    with bone('upper_arm_l'):
        galadriel.upper_sleeve('left', shoulder, elbow)
    starts, rings = [], []
    for t, r, drop in SLEEVE:
        c = elbow + t * (wrist - elbow)
        ring = segment(c, c + ahead, [(0, r)], galadriel.BELL, 22.5)[0]
        rings.append([p + V(0, 0, -drop * max(0.0, -(p - c).normalized().z)) for p in ring])
        starts.append(c)
    with bone('forearm_l'):
        galadriel.bell('sleeve-left', rings, starts)
        tube('forearm-left', elbow, wrist, [(-0.05, 0.039), (0.55, 0.034), (1.0, 0.029)], M['skin'])
    grip = wrist + 0.035 * ahead
    axis, front, _ = ewer_frame(grip, tip)
    with bone('hand_l'):
        galadriel.fist('left', grip, axis, wrist - elbow, front)
        ewer(grip, tip)
    for name, at in (('shoulder_l', shoulder), ('elbow_l', elbow), ('wrist_l', wrist), ('fist_l', grip)):
        joint(name, at)


EWER = [(0.0, 0.03), (0.012, 0.036), (0.06, 0.056), (0.12, 0.042), (0.158, 0.022), (0.19, 0.032)]
EWER_BANDS = [1, 0, 0, 0, 1]
SPOUT = [(0.13, 0.026), (0.2, 0.1)]
HANDLE = [(0.165, -0.02), (0.17, -0.082), (0.06, -0.074)]
GRIP = (0.16, -0.084)


def ewer_frame(hand, tipped):
    towards = (BASIN - V(hand.x, hand.y, 0)).normalized()
    tip = math.radians(tipped)
    axis = math.cos(tip) * V(0, 0, 1) + math.sin(tip) * towards
    front = math.cos(tip) * towards - math.sin(tip) * V(0, 0, 1)
    return axis, front, axis.cross(front)


def ewer(hand, tipped):
    axis, front, side = ewer_frame(hand, tipped)
    foot = hand - GRIP[0] * axis - GRIP[1] * front

    def at(a, b):
        return foot + a * axis + b * front

    rings = [[at(a, 0) + r * (math.cos(t) * front + math.sin(t) * side) for t in (math.tau * i / 6 for i in range(6))]
             for a, r in EWER]
    verts, faces, bands = loft(rings)
    face_mats = [EWER_BANDS[b] for b in bands] + [1, 0]
    faces += [tuple(range(6)), tuple(range(len(verts) - 6, len(verts)))]
    part('ewer', verts, faces, [M['silver'], M['trim']], face_mats,
         inside=lambda c: foot + (c - foot).dot(axis) * axis)
    cone('spout', at(*SPOUT[0]), at(*SPOUT[1]), 0.016, M['silver'], n=4, phase=45, back=None)
    bent_tube('handle', [at(a, b) for a, b in HANDLE], [0.01] * len(HANDLE), M['silver'], n=3)


BASIN = V(0.44, -0.07, 0.0)
BOWL = [(0.07, 0.43), (0.18, 0.468), (0.205, 0.512), (0.186, 0.516)]
TRUNK = 0.44
BRANCHES = 3
ROOTS = 3


def mirror_basin():
    rings = [ellipse(BASIN.x, BASIN.y, z, r, r, 12, 15) for r, z in BOWL]
    verts, faces, _ = loft(rings)
    part('basin', verts, faces, M['silver'], inside=lambda c: V(BASIN.x, BASIN.y, c.z))
    r, z = BOWL[-1]
    part('water', ellipse(BASIN.x, BASIN.y, z - 0.002, r, r, 12, 15), [tuple(range(12))], M['water'],
         outward=V(0, 0, 1))
    root = V(BASIN.x, BASIN.y, 0)
    tube('trunk', root, root + V(0, 0, TRUNK), [(0, 0.07), (0.3, 0.046), (1, 0.05)], M['stone'], phase=30)
    for k in range(ROOTS):
        out = V(math.cos(math.radians(120 * k)), math.sin(math.radians(120 * k)), 0)
        cone(f'root-{k}', root + 0.03 * out + V(0, 0, 0.1), root + 0.15 * out, 0.036, M['stone'], n=3, back=None)
    for k in range(BRANCHES):
        out = V(math.cos(math.radians(60 + 120 * k)), math.sin(math.radians(60 + 120 * k)), 0)
        cone(f'branch-{k}', root + V(0, 0, 0.27), root + 0.155 * out + V(0, 0, 0.462), 0.036, M['stone'], n=4,
             back=None)


CAPE_BONES = {'cape': ('spine', 'cape_top', 'cape_hem')}
MIRROR_BONES = {'mirror': ('root', 'mirror_foot', 'mirror_rim')}
MANTLE_JOINTS = {'cape_top': V(0, 0.11, 1.09), 'cape_hem': V(0, 0.2, 0.6)}
MANTLE_HANGS = 1.02
BACK_LOCKS = [f'back-lock-{k}' for k in range(len(galadriel.BACK_LOCKS))]
UNDER_GOWN = V(0, 0.03, BOWL[-1][1] + 0.004)
UPSIDE_DOWN = Quaternion((1, 0, 0), math.pi)


def leaving_the_mirror(spec):
    def moving(rig):
        clip = made(rig, 'move', spec)

        def hidden(f):
            ch = clip.pose(f)
            robe = rig.solve(ch)['robe']
            at = robe.at + V(0, 0, -robe.at.z)
            return placed(rig, ch, 'mirror', at + UNDER_GOWN, UPSIDE_DOWN)

        return clip.with_pose(hidden)

    return moving


def at_the_mirror(wrist, tipped):
    rig = galadriel.build(circlet=gear.circlet, left=lambda: ewer_arm(wrist, tipped))
    with bone('mirror'):
        mirror_basin()
    joint('mirror_foot', BASIN)
    joint('mirror_rim', BASIN + V(0, 0, BOWL[-1][1]))
    hung(['mantle', 'facing-left', 'facing-right', 'hair-fall', *BACK_LOCKS], MANTLE_HANGS)
    for name, point in MANTLE_JOINTS.items():
        joint(name, point)
    return rig


def main():
    moment = stance(lambda: at_the_mirror(*POURING))
    rig = at_the_mirror(*CARRIED)
    rig.bones.update(CAPE_BONES | MIRROR_BONES)
    rig.specs['move'] = leaving_the_mirror(rig.specs['move'])
    finish('galadriel-3', budget=BOOK_BUDGET, rig=rig.booked(moment))


if __name__ == '__main__':
    main()
