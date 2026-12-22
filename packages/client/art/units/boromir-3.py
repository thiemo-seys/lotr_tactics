import importlib
import math
import os
import sys

from mathutils import Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from book import stance
from kit import BOOK_BUDGET, V, bone, ellipse, finish, frame, material, part, tube
from rig import joint

boromir = importlib.import_module('boromir')
M = boromir.M

GOLD = 0xBE9A4C
ARROW = 0x4F3B2A
FEATHERS = 0x1F1C1C

R_FIST = V(-0.4, -0.2, 1.0)
R_POLE = V(-1, 0.4, -0.6)
SWORD = V(-0.32, -0.22, 0.92).normalized()
NOTCHES = [0.3, 0.55]
NOTCH = (0.04, 0.014)

HORN_CURVE = [V(0.0, -0.15, 1.152), V(0.05, -0.36, 1.12), V(0.36, -0.42, 1.24), V(0.47, -0.3, 1.56)]
HORN_GRIP = 0.3
L_POLE = V(1, 0.1, -0.8)

SHIELD_FACE = V(0.5, -0.86, 0.1)
GUARD_FACE = V(0.12, -0.98, 0.1)
SHIELD_UP = V(0, 0, 1)
SHIELD_FROM_ELBOW = (0.1, -0.09, 0.085)
ARROWS = [
    (0.12, 30, 0.35, 0.35, 0.27),
    (0.16, 150, 0.2, -0.45, 0.24),
    (0.1, 300, -0.15, 0.5, 0.26),
    (0.17, 85, 0.5, 0.05, 0.24),
    (0.15, 215, -0.1, -0.2, 0.22),
]
FLETCH = (0.085, 0.03)

LEAF = (0.5, 0.024, 0.008)


def make_materials():
    M.update(
        gold=material('gold', GOLD, roughness=0.5, metallic=0.1),
        shaft=material('shaft', ARROW, roughness=0.85),
        feathers=material('feathers', FEATHERS, roughness=0.95),
    )


def golden_belt():
    make_materials()
    band = boromir.girdle(M['gold'])
    boromir.buckle()
    low, high = (ellipse(0, cy, z, rx, ry, 12, 15) for z, rx, ry, cy in boromir.BELT)
    length, height, rise = LEAF
    for i in range(12):
        a, b = low[i], low[(i + 1) % 12]
        c, d = high[(i + 1) % 12], high[i]
        middle = (a + b + c + d) / 4
        if (middle.y < -0.1 and abs(middle.x) < 0.05) or middle.y > 0.05:
            continue
        along = (b + c - a - d) / 2
        up = V(0, 0, 1)
        out = along.cross(up).normalized()
        if out.dot(V(middle.x, middle.y, 0)) < 0:
            out = -out
        centre = middle + 0.003 * out
        tips = [centre - length * along, centre - height * up, centre + length * along, centre + height * up]
        part(f'leaf-{i}', tips + [centre + rise * out], [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], M['gold'],
             outward=out)
    return band


def blade_at(t):
    for (t0, *a), (t1, *b) in zip(boromir.BLADE, boromir.BLADE[1:]):
        if t0 <= t <= t1:
            k = (t - t0) / (t1 - t0)
            return [x + (y - x) * k for x, y in zip(a, b)]
    raise ValueError(f'no blade at {t}')


def notched_blade(guard, along, across, thick):
    reach, deep = NOTCH
    stations = [(t, 0.0) for t, *_ in boromir.BLADE]
    for at in NOTCHES:
        stations += [(at - reach, 0.0), (at, deep), (at + reach, 0.0)]
    rings = []
    for t, cut in sorted(stations):
        w, f, d = blade_at(t)
        c = guard + t * boromir.BLADE_LENGTH * along
        section = boromir.blade_section(c, across, thick, w, f, d)
        section[0] = c + (w - cut) * across
        rings.append(section)
    return boromir.blade_part(rings, guard, along)


def arm_shield(curve=HORN_CURVE, grip=HORN_GRIP, pole=L_POLE, face=SHIELD_FACE):
    make_materials()
    out = face.normalized()
    top = (SHIELD_UP - SHIELD_UP.dot(out) * out).normalized()
    edge = top.cross(out)
    turn = Matrix((edge, -out, top)).transposed()
    along, up, off = SHIELD_FROM_ELBOW
    fist, _ = boromir.horn_point(curve, grip)
    centre = boromir.elbow(boromir.L_SHOULDER, fist, pole) + along * edge + up * top + off * out
    with bone('shield'):
        boromir.round_shield('shield', centre, turn)
        shot_full(centre, turn, out, top, edge)
    joint('shield_centre', centre)
    joint('shield_top', centre + 0.2 * top)


def shot_full(centre, turn, out, top, edge):
    for k, (r, angle, lean_out, lean_up, length) in enumerate(ARROWS):
        a = math.radians(angle)
        base = centre + turn @ V(r * math.sin(a), -0.03, r * math.cos(a))
        ahead = (out + lean_out * edge + lean_up * top).normalized()
        arrow(f'arrow-{k}', base - 0.02 * ahead, ahead, length)


def arrow(name, start, ahead, length):
    end = start + length * ahead
    tube(name, start, end, [(0, 0.008), (1, 0.008)], M['shaft'], n=3)
    long, high = FLETCH
    u, v = frame(ahead)
    for i, across in enumerate((u, v)):
        verts = [end - 0.008 * ahead + high * across, end - 0.008 * ahead - high * across,
                 end - long * ahead - 0.35 * high * across, end - long * ahead + 0.35 * high * across]
        part(f'{name}-feathers-{i}', verts, [(0, 1, 2, 3)], M['feathers'], outward=across.cross(ahead))


BONES = {'shield': ('forearm_l', 'shield_centre', 'shield_top')}


def last_stand():
    boromir.build(belt=golden_belt, shield=arm_shield, sword_hand=(R_FIST, R_POLE, SWORD), blade=notched_blade,
                  horn_hand=(HORN_CURVE, HORN_GRIP, L_POLE))


def main():
    moment = stance(last_stand)
    rig = boromir.build(belt=golden_belt, shield=lambda: arm_shield(*boromir.HORN_HAND, GUARD_FACE), blade=notched_blade)
    rig.bones.update(BONES)
    finish('boromir-3', budget=BOOK_BUDGET, rig=rig.booked(moment))


if __name__ == '__main__':
    main()
