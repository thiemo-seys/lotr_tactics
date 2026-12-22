import importlib
import os
import sys

from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from book import stance
from kit import BOOK_BUDGET, V, bone, finish, loft, material, nearest_on_line, part
from rig import joint

gollum = importlib.import_module('gollum')
M = gollum.M

FISH = 0x55584A
BELLY = 0xD4D4C9
GLARE = 1.6


def make_materials():
    M.update(
        fish=material('fish', FISH, roughness=0.4),
        belly=material('belly', BELLY, roughness=0.35),
    )


GRIP = [
    ((0.078, 0.022, 0.0), (0.104, 0.026, -0.016), (0.1, 0.025, -0.04), (0.086, 0.024, -0.05), 0.012),
    ((0.084, 0.0, 0.0), (0.11, 0.0, -0.018), (0.104, -0.001, -0.044), (0.09, -0.002, -0.054), 0.012),
    ((0.078, -0.022, 0.0), (0.102, -0.03, -0.016), (0.097, -0.032, -0.04), (0.084, -0.032, -0.05), 0.011),
]
GRIP_THUMB = ((0.02, 0.028, 0.0), (0.05, 0.046, -0.012), (0.07, 0.036, -0.03), (0.076, 0.022, -0.042), 0.012)
FIST = 0.045

L_WRIST, L_AHEAD, L_UP = V(0.21, -0.17, 0.045), V(-0.05, -1, -0.3), V(0, 0, 1)
STANCE = ((V(-0.16, 0.13, 0), -20), (V(0.16, 0.11, 0), 20))


def right_hand(fist, through, pole):
    shoulder = gollum.hunched(V(-0.1, 0.12, 0.405))
    ahead = (fist - shoulder).normalized()
    for _ in range(2):
        wrist = fist - FIST * ahead
        elbow = gollum.bend(shoulder, wrist, gollum.UPPER_ARM, gollum.FOREARM, shoulder + pole)
        ahead = (fist - elbow).normalized()
    up = Vector(through).normalized().cross(ahead)
    if up.dot(V(-1, 0, 0.3)) < 0:
        up = -up
    return fist - FIST * ahead, ahead, up, GRIP, GRIP_THUMB, pole


FISH_BODY = [(0.12, 0.032, 0.016), (0.3, 0.05, 0.022), (0.52, 0.052, 0.021), (0.74, 0.036, 0.015),
             (0.92, 0.016, 0.008)]
TAIL_FIN = 0.075, 0.055, 0.025
FISH_EYE = 0.07, 0.012, 0.006


def fish(name, snout, tail, back, deep=1.0):
    snout, tail = Vector(snout), Vector(tail)
    axis = tail - snout
    length = axis.length
    axis.normalize()
    up = Vector(back) - Vector(back).dot(axis) * axis
    up.normalize()
    side = axis.cross(up)
    rings = []
    for t, h, w in FISH_BODY:
        c = snout + t * length * axis
        h *= deep
        rings.append([c + h * up, c + 0.5 * h * up + w * side, c - 0.5 * h * up + w * side, c - h * up,
                      c - 0.5 * h * up - w * side, c + 0.5 * h * up - w * side])
    verts, faces, _ = loft(rings)
    tip = len(verts)
    verts.append(snout)
    faces += [(i, (i + 1) % 6, tip) for i in range(6)]
    face_mats = [0 if i % 6 in (0, 5) else 1 for i in range(len(faces))]
    last = (len(rings) - 1) * 6
    faces.append(tuple(range(last, last + 6)))
    face_mats.append(0)
    part(name, verts, faces, [M['fish'], M['belly']], face_mats, inside=nearest_on_line(snout, tail))
    end = snout + FISH_BODY[-1][0] * length * axis
    reach, span, fork = (deep * x for x in TAIL_FIN)
    verts = [end + 0.01 * up, end + reach * axis + span * up, end + (reach - fork) * axis,
             end + reach * axis - span * up, end - 0.01 * up]
    part(f'{name}-tail', verts, [(0, 1, 2), (0, 2, 4), (2, 3, 4)], M['fish'], outward=side)
    verts = [snout + 0.34 * length * axis + deep * 0.047 * up, snout + 0.62 * length * axis + deep * 0.044 * up,
             snout + 0.6 * length * axis + deep * 0.08 * up]
    part(f'{name}-fin', verts, [(0, 1, 2)], M['fish'], outward=side)
    at, rise, size = FISH_EYE
    for s in (-1, 1):
        middle = snout + at * length * axis + deep * rise * up + s * (FISH_BODY[0][2] + 0.002) * side
        verts = [middle + size * up, middle - size * axis, middle - size * up, middle + size * axis]
        part(f'{name}-eye-{s}', verts, [(0, 1, 2, 3)], M['pupils'], outward=s * side)


BITTEN = 0.3, V(0.035, -0.024, -0.006), V(1.0, 0.0, -0.3), V(0.0, 0.2, 1.0)
HELD = V(-0.44, -0.06, 0.6), V(-0.3, -0.02, -1.0), V(-1.0, 0.0, 0.0), 0.3, 1.2, V(0, 1, 0)
RIGHT_POLE = V(-0.5, 0.1, -0.4)
HEAD_OUT = 0.03


FISH_BONES = {'fish': ('head', 'fish_snout', 'fish_tail'), 'catch': ('hips', 'catch_snout', 'catch_tail')}


def marked(name, snout, tail):
    joint(f'{name}_snout', snout)
    joint(f'{name}_tail', tail)


def bitten(mouth):
    make_materials()
    length, offset, along, back = BITTEN
    along = along.normalized()
    middle = mouth + offset
    snout, tail = middle - 0.5 * length * along, middle + 0.5 * length * along
    with bone('fish'):
        fish('fish-bitten', snout, tail, back)
    marked('fish', snout, tail)


TUCKED = V(0.13, 0.19, 0.27), V(-1.0, 0.1, 0.25), V(0.0, -0.3, 1.0)


def caught(snout, along, back):
    _, _, _, length, deep, _ = HELD
    snout = snout + gollum.SHIFT
    tail = snout + length * along.normalized()
    with bone('catch'):
        fish('fish-held', snout, tail, back, deep)
    marked('catch', snout, tail)


def feasting():
    fist, hang, back, _, _, through = HELD
    gollum.build(stance=STANCE, mouthful=bitten, pose={
        'left': (L_WRIST, L_AHEAD, L_UP, gollum.CLAW, gollum.CLAW_THUMB, V(0.7, 0.3, 0.12)),
        'right': right_hand(fist, through, RIGHT_POLE),
    })
    caught(fist - HEAD_OUT * hang.normalized(), hang, back)


def main():
    moment = stance(feasting)
    rig = gollum.build(mouthful=bitten)
    caught(*TUCKED)
    M['eyes'].node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = GLARE
    rig.bones.update(FISH_BONES)
    finish('gollum-3', budget=BOOK_BUDGET, rig=rig.booked(moment))


if __name__ == '__main__':
    main()
