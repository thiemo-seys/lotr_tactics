import importlib
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import LARGE_GEAR_BUDGET, V, bent_tube, bone, cone, finish, frame, material, part, tube

shelob = importlib.import_module('shelob')
M = shelob.M

WEB = 0x8E8A80
IRON = 0x45413D
SHAFT = 0x6E5538


def on_abdomen(y, degrees, out=1.0):
    return shelob.abdomen_at(y, degrees, out)


CORDS = [((0.6, 212), (0.6, -32)), ((0.22, 205), (0.5, -28)), ((0.18, -25), (0.56, 200))]
SHEETS = [((0.17, 0.62), (-38, 30), 1.05), ((0.22, 0.63), (150, 218), 1.05)]
RAGGED = (0.0, 0.035, -0.02, 0.03, -0.01)
WADS = [((2, 'r'), 0.3, 0.62), ((3, 'l'), 0.28, 0.6), ((4, 'r'), 0.3, 0.62), ((4, 'l'), 0.34, 0.6)]
WAD_RADII = (0.064, 0.08, 0.07, 0.078, 0.062)
HELM_SEAT = (0.585, 30, 1.08)
HELM_WAY = V(0.75, 0.5, 0.45)
HELM_CAP = ((0.0, 0.096), (0.055, 0.09), (0.1, 0.062))
HELM_LASH = ((-0.012, 0.114), (0.06, 0.102), (0.108, 0.058), (0.138, 0.0), (0.108, -0.058), (0.06, -0.102),
             (-0.012, -0.114))
SPEAR_FOOT = (0.5, 150, 0.92)
SPEAR_WAY = V(-0.3, 0.25, 0.92)
STUMP = (0.52, 196, 1.04)
STUMP_WAY = V(-0.45, 0.2, -0.87)


def cord(name, a, b, k=9, out=1.035):
    (y0, d0), (y1, d1) = a, b
    points = [on_abdomen(y0 + (y1 - y0) * i / (k - 1), d0 + (d1 - d0) * i / (k - 1), out) for i in range(k)]
    bent_tube(name, points, [0.011] * k, M['web'], n=3, start=points[0] + 0.01 * (points[0] - points[1]),
              end=points[-1] + 0.01 * (points[-1] - points[-2]))


def sheet(name, ys, degrees, out, rows=4, cols=5):
    verts, faces = [], []
    for i in range(rows):
        for j in range(cols):
            u, v = i / (rows - 1), j / (cols - 1)
            sag = 0.03 * math.sin(math.pi * u) * math.sin(math.pi * v)
            fray = abs(RAGGED[(i + 2 * j) % len(RAGGED)]) if i in (0, rows - 1) or j in (0, cols - 1) else 0.0
            y = ys[0] + u * (ys[1] - ys[0]) - fray * (1 if i == rows - 1 else -1 if i == 0 else 0)
            a = degrees[0] + v * (degrees[1] - degrees[0]) - 60 * fray * (1 if j == cols - 1 else -1 if j == 0 else 0)
            verts.append(on_abdomen(y, a, out + sag))
    for i in range(rows - 1):
        for j in range(cols - 1):
            a, b = i * cols + j, i * cols + j + 1
            faces += [(a, b, b + cols), (a, b + cols, a + cols)]
    part(name, verts, faces, M['web'], inside=shelob.abdomen_axis)


def ringed(name, base, way, stations, mats, band_mats=None, n=6, phase=30, apex=None):
    u, w = frame(way)
    rings = [[base + h * way + r * (math.cos(a) * u + math.sin(a) * w)
              for a in (math.radians(phase) + math.tau * k / n for k in range(n))] for h, r in stations]
    paint = (lambda band, _: band_mats[min(max(band, 0), len(band_mats) - 1)]) if band_mats else None
    return shelob.shell(name, rings, mats, paint, end=apex)


def helm():
    seat = on_abdomen(*HELM_SEAT)
    way = HELM_WAY.normalized()
    ringed('orc-helm', seat, way, HELM_CAP, M['iron'], apex=seat + 0.13 * way)
    tube('orc-helm-rim', seat - 0.014 * way, seat + 0.022 * way, [(0, 0.107), (1, 0.101)], M['trim'], n=6, phase=30)
    u, w = frame(way)
    brow = seat - 0.1 * u + 0.01 * way
    nasal = [brow - 0.01 * w, brow + 0.01 * w, brow - 0.07 * u - 0.03 * way + 0.007 * w,
             brow - 0.07 * u - 0.03 * way - 0.007 * w]
    part('orc-helm-nasal', nasal, [(0, 1, 2, 3)], M['iron'], outward=-u + 0.6 * way)
    crown = seat + 0.11 * way
    cone('orc-helm-spike', crown, crown + 0.08 * V(0.6, 0.3, 0.75).normalized(), 0.022, M['iron'], n=4, back=None)
    lash = [seat + h * way + r * u - 0.03 * w for h, r in HELM_LASH]
    bent_tube('orc-helm-lash', lash, [0.009] * len(lash), M['web'], n=3, start=lash[0] - 0.01 * way,
              end=lash[-1] - 0.01 * way)


def spear():
    start = on_abdomen(*SPEAR_FOOT)
    way = SPEAR_WAY.normalized()
    neck = start + 0.2 * way
    tube('spear-shaft', start, neck, [(0, 0.017), (1, 0.015)], M['shaft'], n=5)
    tube('spear-socket', neck - 0.02 * way, neck + 0.025 * way, [(0, 0.019), (1, 0.017)], M['iron'], n=5)
    tip = neck + 0.14 * way
    ringed('spear-head', neck + 0.02 * way, way, ((0.0, 0.016), (0.05, 0.035)), M['iron'], n=4, phase=45,
           apex=tip)
    wrap = [start + 0.05 * way + 0.02 * V(1, 0, 0), start + 0.09 * way - 0.02 * V(0, 1, 0),
            start + 0.13 * way + 0.02 * V(1, 0, 0)]
    bent_tube('spear-binding', wrap, [0.022, 0.024, 0.021], M['web'], n=4, start=wrap[0] - 0.01 * way,
              end=wrap[-1] + 0.01 * way)
    butt = on_abdomen(*STUMP)
    down = STUMP_WAY.normalized()
    stub = butt + 0.07 * down
    tube('spear-stump', butt, stub, [(0, 0.017), (1, 0.016)], M['shaft'], n=5)
    u, w = frame(down)
    for k, (a, length) in enumerate(((0, 0.045), (130, 0.03), (250, 0.038))):
        side = math.cos(math.radians(a)) * u + math.sin(math.radians(a)) * w
        base = stub - 0.004 * down + 0.008 * side
        cone(f'spear-splinter-{k}', base, base + length * (down + 0.25 * side).normalized(), 0.007,
             M['shaft'], n=3, back=None)


def femur_at(n, side, t):
    s = 1 if side == 'l' else -1
    return shelob.femur_path(n, s)(t)


def wad(n, side, t0, t1):
    k = len(WAD_RADII)
    points = [femur_at(n, side, t0 + (t1 - t0) * i / (k - 1)) for i in range(k)]
    with bone(f'leg_{n}_1_{side}'):
        bent_tube(f'wad-{n}-{side}', points, list(WAD_RADII), M['web'], n=5,
                  start=points[0] - 0.02 * (points[1] - points[0]).normalized(),
                  end=points[-1] + 0.02 * (points[-1] - points[-2]).normalized())
        hang = points[2] - V(0, 0, 0.07)
        cone(f'wad-strand-{n}-{side}', hang + V(0, 0, 0.02), hang - V(0, 0, 0.13), 0.014, M['web'], n=3, back=None)


def web():
    M['web'] = material('web', WEB, roughness=0.95)
    M['iron'] = material('iron', IRON, roughness=0.6, metallic=0.1)
    M['shaft'] = material('wood', SHAFT, roughness=0.8)
    with bone('abdomen'):
        for k, (a, b) in enumerate(CORDS):
            cord(f'cord-{k}', a, b)
        for k, (ys, degrees, out) in enumerate(SHEETS):
            sheet(f'web-sheet-{k}', ys, degrees, out)
        helm()
        spear()
    for (n, side), t0, t1 in WADS:
        wad(n, side, t0, t1)


def main():
    rig = shelob.build(gear=web)
    finish('shelob-2', budget=LARGE_GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
