import importlib
import math
import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import BOOK_BUDGET, V, box, cone, finish, loft, material, part, tube, unbound

gorbag = importlib.import_module('gorbag')
gear = importlib.import_module('gorbag-2')
M = gorbag.M

AIM_YAW = 60
MAIL = 0x45484D
BANNER = 0x1F1D1E
BOW_LENGTH = 1.45
MAILED = ('jerkin', 'breeches', 'upper-arm-left', 'upper-arm-right')

POLE = V(-0.18, 0.195, 0)
POLE_FOOT, POLE_TOP = 0.6, 1.6
STRAPS = [0.765, 0.645]
STRAP = (0.018, 0.02)
LASHINGS = [(1.545, 1.575), (1.19, 1.22)]
FLAG = [
    (0.02, 0.0, 1.565, 1.205),
    (0.085, 0.018, 1.565, 1.182),
    (0.16, 0.0096, 1.563, 1.214),
    (0.23, 0.0018, 1.561, 1.178),
    (0.3, -0.006, 1.559, 1.208),
    (0.38, 0.016, 1.555, 1.19),
]
FLAG_NOTCH = 0.3
EMBLEM = (0.19, 1.385)
EMBLEM_R = 0.095
EMBLEM_SIDES = 10
EYE = [(0.1, 0.3), (0.52, 0.38), (0.54, 0.04), (0.16, -0.02)]
NOSE = [(-0.09, -0.16), (0.09, -0.16), (0.0, 0.04)]
MOUTH = [(-0.44, -0.38), (0.44, -0.38), (0.38, -0.52), (-0.38, -0.52)]


def make_materials():
    M.update(
        mail=material('mail', MAIL, roughness=0.45, metallic=0.15),
        banner=material('banner', BANNER, roughness=0.9),
    )


def mail_shirt():
    for name in MAILED:
        bpy.data.objects[name].data.materials[0] = M['mail']


def flag_y(u):
    for (u0, y0, _, _), (u1, y1, _, _) in zip(FLAG, FLAG[1:]):
        if u <= u1:
            return POLE.y + y0 + (y1 - y0) * (u - u0) / (u1 - u0)
    return POLE.y + FLAG[-1][1]


def on_flag(u, z, lift=0.0):
    return V(POLE.x - u, flag_y(u) + lift, z)


def device(name, points, faces, lift, normal, mat):
    part(name, [on_flag(u, z, lift) for u, z in points], faces, mat, outward=normal)


def body_behind(z):
    tris = gorbag.triangles([bpy.data.objects[name] for name in ('jerkin', 'cowl', 'quiver')])
    hit = gorbag.cast(tris, V(POLE.x, POLE.y + 0.3, z), V(0, -1, 0))
    return hit.y if hit is not None else POLE.y - 0.06


def pole():
    foot, top = V(POLE.x, POLE.y, POLE_FOOT), V(POLE.x, POLE.y, POLE_TOP)
    tube('pole', foot, top, [(0, 0.017), (1, 0.015)], M['wood'], n=4, phase=45)
    cone('pole-point', top - V(0, 0, 0.01), top + V(0, 0, 0.1), 0.026, M['trim'], n=4, phase=45,
         back=top - V(0, 0, 0.04))
    tube('pole-cup', foot - V(0, 0, 0.03), foot + V(0, 0, 0.09), [(0, 0.026), (1, 0.03)], M['leather'], n=4,
         phase=45)
    for k, (low, high) in enumerate(LASHINGS):
        tube(f'pole-lashing-{k}', V(POLE.x, POLE.y, low), V(POLE.x, POLE.y, high), [(0, 0.021), (1, 0.021)],
             M['strap'], n=4)
    for k, z in enumerate(STRAPS):
        front = body_behind(z) - 0.01
        half_y = (POLE.y + 0.022 - front) / 2
        box(f'pole-strap-{k}', V(POLE.x, front + half_y, z), [V(0, 0, 1), V(1, 0, 0), V(0, 1, 0)],
            (STRAP[0], STRAP[1] + 0.006, half_y), M['strap'])


def banner():
    columns = []
    for k, (u, _, high, low) in enumerate(FLAG):
        middle = FLAG_NOTCH if k == len(FLAG) - 1 else u
        columns.append([on_flag(u, high), on_flag(middle, (high + low) / 2), on_flag(u, low)])
    verts, faces, _ = loft(columns, closed=False)
    part('banner', verts, faces, M['banner'], outward=V(0, -1, 0))

    cu, cz = EMBLEM

    def face(points):
        return [(cu + EMBLEM_R * u, cz + EMBLEM_R * z) for u, z in points]

    step = 360 / EMBLEM_SIDES
    moon = face([(math.cos(a), math.sin(a)) for a in (math.radians(step / 2 + step * k) for k in range(EMBLEM_SIDES))])
    moon_faces = [(0, k, k + 1) for k in range(1, EMBLEM_SIDES - 1)]
    for side, lift, normal in (('front', -0.005, V(0, -1, 0)), ('back', 0.005, V(0, 1, 0))):
        device(f'moon-{side}', moon, moon_faces, lift, normal, M['bone'])
        for s in (-1, 1):
            eye = face([(s * u, z) for u, z in EYE])
            device(f'moon-eye-{side}-{s}', eye, [(0, 1, 2, 3)], 2 * lift, normal, M['eyes'])
        device(f'moon-nose-{side}', face(NOSE), [(0, 1, 2)], 2 * lift, normal, M['eyes'])
        device(f'moon-mouth-{side}', face(MOUTH), [(0, 1, 2, 3)], 2 * lift, normal, M['eyes'])


def standard():
    make_materials()
    mail_shirt()
    pole()
    banner()


def main():
    gorbag.AIM_YAW = AIM_YAW
    gorbag.build(helm=gear.helm, bow_length=BOW_LENGTH, standard=standard)
    unbound()
    finish('gorbag-3', budget=BOOK_BUDGET)


if __name__ == '__main__':
    main()
