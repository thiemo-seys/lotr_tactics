import importlib
import math
import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from book import stance
from kit import MOUNTED_BOOK_BUDGET, V, bone, finish, loft, material, nearest_on_polyline, part, wind
from mounts import Surface
from rig import aligning, joint

witch_king = importlib.import_module('witch-king')
khamul_book = importlib.import_module('khamul-3')
ringwraith = witch_king.ringwraith
M = witch_king.M
hood_point = witch_king.hood_point

BLADE = 0xC9CDCB
FULLER = 0x9EA4A6
FLAME = 0xF2E8C9


def make_materials():
    M.update(
        blade=material('blade', BLADE, roughness=0.35, metallic=0.1, emission=BLADE, emission_strength=0.3),
        fuller=material('fuller', FULLER, roughness=0.4, metallic=0.1, emission=FULLER, emission_strength=0.2),
        flame=material('flame', FLAME, roughness=0.6, emission=FLAME, emission_strength=1.2),
    )


DARK_N = 8
DARKNESS = [
    (-0.17, 0.138, 0.132),
    (-0.085, 0.088, 0.086),
    (0.0, 0.084, 0.082),
    (0.075, 0.052, 0.052),
]
DARK_TIP = (0.0, 0.15, witch_king.CROWN_CENTRE + 0.045)
EYE_PROUD = 0.005
EYES = [(0.012, 0.024), (0.034, 0.036), (0.056, 0.042), (0.04, 0.004)]


def crowned_darkness():
    witch_king.crown()
    centre = witch_king.CROWN_CENTRE
    rings = []
    for u, rx, rb in DARKNESS:
        angles = [math.radians(22.5 + 360 * i / DARK_N) for i in range(DARK_N)]
        rings.append([hood_point(rx * math.cos(a), u, centre + rb * math.sin(a)) for a in angles])
    verts, faces, _ = loft(rings)
    tip, last = len(verts), (len(rings) - 1) * DARK_N
    verts.append(hood_point(*DARK_TIP))
    faces += [(last + i, last + (i + 1) % DARK_N, tip) for i in range(DARK_N)]
    axis = [hood_point(0, u, centre) for u, _, _ in DARKNESS] + [hood_point(*DARK_TIP)]
    dark = part('darkness', verts, faces, M['void'], inside=nearest_on_polyline(axis))

    surface = Surface(dark)
    for s in (-1, 1):
        verts = [surface.onto(hood_point(s * x, u, centre), -witch_king.BACK, EYE_PROUD)
                 for x, u in EYES]
        part(f'eye-{s}', verts, [(0, 1, 2, 3)], M['gleam'], outward=-witch_king.BACK)


N_FALLEN = 9
FALLEN = [
    (0.162, 0.156, 0.04, 1.282, 1.302, 20, 0.0),
    (0.186, 0.18, 0.038, 1.266, 1.29, 20, 0.0),
    (0.222, 0.214, 0.04, 1.228, 1.258, 24, 0.012),
    (0.248, 0.246, 0.045, 1.13, 1.162, 44, 0.02),
]
FALLEN_RIM = 1
FALLEN_PEAK = V(0, 0.29, 1.03)
FALLEN_CLEAR = 0.012


def fallen_hood():
    surface = Surface(bpy.data.objects['mantle'])

    def clear(p):
        inside = V(0, 0.05, p.z)
        out = V(p.x, p.y - 0.05, 0)
        reach = 0.0
        for turn in (-14, -7, 0, 7, 14):
            a = math.radians(turn)
            way = V(out.x * math.cos(a) - out.y * math.sin(a), out.x * math.sin(a) + out.y * math.cos(a), 0)
            for dz in (-0.035, 0.0, 0.035):
                try:
                    hit = surface.onto(inside + V(0, 0, dz), way)
                except ValueError:
                    continue
                reach = max(reach, (hit - inside - V(0, 0, dz)).length)
        needed = reach + FALLEN_CLEAR
        return inside + needed * out.normalized() if out.length < needed else p

    rows = []
    for rx, ry, cy, ends, back, spread, fold in FALLEN:
        row = []
        for i in range(N_FALLEN):
            a = math.radians(spread + (180 - 2 * spread) * i / (N_FALLEN - 1))
            s = math.sin(a)
            k = 1 + (fold / ry if i % 2 else -witch_king.FOLD_VALLEY * fold / ry)
            row.append(V(k * rx * math.cos(a), cy + k * ry * s, ends + (back - ends) * s * s))
        rows.append([clear(p) for p in row])
    verts, faces, bands = loft(rows, closed=False)
    peak, last = len(verts), (len(rows) - 1) * N_FALLEN
    verts.append(clear(FALLEN_PEAK))
    faces += [(last + i, last + i + 1, peak) for i in range(N_FALLEN - 1)]
    face_mats = [0 if b < FALLEN_RIM else 1 for b in bands] + [1] * (N_FALLEN - 1)
    faces = wind(verts, faces, inside=lambda c: V(0, 0.05, c.z))
    with bone('spine'):
        part('fallen-hood', verts, faces, [M['team'], M['cloak']], face_mats)


RAISED = (V(-0.37, 0.07, 1.19), V(-0.41, -0.10, 1.34))
SWORD = V(-0.42, 0.06, 0.905).normalized()
GUARD = 0.075
BLADE_LENGTH = 0.62
BLADE_STATIONS = [(0.0, 0.036, 0.013, 0.012), (0.62, 0.031, 0.011, 0.011), (0.88, 0.021, 0.006, 0.008)]
QUILLON = (0.1, 0.03, 0.016)
HILT = 0.095
POMMEL = (0.045, 0.03)
FLAMES = [
    (-1, 0.02, 0.2, 0.052), (1, 0.08, 0.28, 0.05), (-1, 0.25, 0.44, 0.05), (1, 0.36, 0.55, 0.047),
    (-1, 0.5, 0.68, 0.044), (1, 0.62, 0.79, 0.04), (-1, 0.74, 0.88, 0.034), (1, 0.84, 0.94, 0.028),
]
FLAME_RISE = 0.09
FLAME_TWIST = 0.012
FLAME_CURL = 0.35


def flaming_sword(wrist, elbow):
    make_materials()
    ahead = (wrist - elbow).normalized()
    grip = wrist + witch_king.GRIP * ahead
    ringwraith.gauntlet_fist('right', grip, SWORD, wrist - elbow)
    book = witch_king.LEANING.to_3x3() @ (RAISED[1] - RAISED[0])
    width = aligning(SWORD, book, SWORD, wrist - elbow) @ V(0, 1, 0).cross(SWORD).normalized()
    side = SWORD.cross(width)
    guard = grip + GUARD * SWORD
    point = ringwraith.blade('blade', guard, SWORD, width, side, BLADE_LENGTH, BLADE_STATIONS,
                             [M['blade'], M['fuller']])
    ringwraith.hilt('sword', grip, guard, SWORD, width, side, M['leather'], quillon=QUILLON, length=HILT,
                    pommel=POMMEL)
    flames(guard, width, side)
    return grip, point, point + 0.1 * width


def flames(guard, width, side):
    def half(t):
        stations = [(t0, w0) for t0, w0, _, _ in BLADE_STATIONS]
        for (t0, w0), (t1, w1) in zip(stations, stations[1:]):
            if t <= t1:
                return w0 + (w1 - w0) * (t - t0) / (t1 - t0)
        t0, w0 = stations[-1]
        return w0 * (1 - t) / (1 - t0)

    def edge(t, s):
        return guard + t * BLADE_LENGTH * SWORD + s * half(t) * width

    for k, (s, t0, t1, reach) in enumerate(FLAMES):
        out = s * width
        twist = (1 if k % 2 else -1) * FLAME_TWIST * side
        rise = FLAME_RISE / BLADE_LENGTH
        top = min(t1 + rise, 1.0)
        verts = [
            edge(t0, s),
            edge(t0 + 0.25 * (t1 - t0), s) + 0.75 * reach * out + twist,
            edge(t0 + 0.6 * (t1 - t0), s) + reach * out + 1.3 * twist,
            edge(top, s) + FLAME_CURL * reach * out + 1.6 * twist,
            edge(t1, s),
        ]
        normal = (verts[1] - verts[0]).cross(verts[4] - verts[0])
        facing = normal if normal.dot(side) > 0 else -normal
        part(f'flame-{k}', verts, [(0, 1, 4), (1, 2, 4), (2, 3, 4)], M['flame'], outward=facing)


CLOAK_TOP, CLOAK_HEM = V(0, 0.24, 1.08), V(0, 0.3, 0.82)
CLOAK_FROM = 0.12


def build(raised=None, rigged=True):
    rig = witch_king.build(head=crowned_darkness, cowl=fallen_hood, weapon=flaming_sword, raised=raised, vast=1.1,
                           rigged=rigged)
    top = witch_king.leaned(CLOAK_TOP)
    khamul_book.hung_from(('mantle', 'mantle-rags'), top, CLOAK_FROM)
    joint('cape_top', top)
    joint('cape_hem', witch_king.leaned(CLOAK_HEM))
    return rig


def main():
    moment = stance(lambda: build(RAISED, rigged=False))
    rig = build()
    rig.bones['cape'] = ('spine', 'cape_top', 'cape_hem')
    finish('witch-king-3', budget=MOUNTED_BOOK_BUDGET, rig=rig.booked(moment))


if __name__ == '__main__':
    main()
