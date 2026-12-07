"""Shelob: her 2★ model, with her gear (docs/viewer-spec.md section 4, "Star levels").

The 1★ Shelob (shelob.py), the great spider of Cirith Ungol, with the leavings of her prey caught in her
web: grey cords of it over her abdomen and wadded round her legs, a sheet of it on each flank, and in
them an Orc's helm, its rim in `trim`, on her left flank and a broken spear, its head standing up and
back, on her right. "Little she knew of or cared for towers, or rings, or anything devised by mind or
hand" (The Two Towers, IV 9): what she has eaten is all she wears. The grey of the web breaks her black
from every side, so she reads at 2★ without hiding the livery across the top of her abdomen.

She is rigged as the 1★ is: this script imports shelob.py, builds her with the web (build()), what is on
her abdomen bound to it and each wad on a leg to its femur, and finishes her with the 1★'s rig, so she
has the same bones and clips and moves as she does at 1★ (../README.md, Gear models).

    blender --background --factory-startup --python-exit-code 1 --python shelob-2.py [-- <out.glb>]

Coordinates are Blender's: z up, the model faces -Y, so her right is at -X.
"""

import importlib
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import LARGE_GEAR_BUDGET, V, bent_tube, bone, cone, finish, material, part, tube  # noqa: E402

shelob = importlib.import_module('shelob')  # the 1★ model, which this one is with her gear
M = shelob.M  # her materials, made as she builds

WEB = 0x8E8A80  # old web, grey
IRON = 0x45413D  # the Orc's helm and the spear's head, dark iron
SHAFT = 0x6E5538  # the spear's shaft, old wood


def on_abdomen(y, degrees, out=1.0):
    """A point on her abdomen at `y`, `degrees` round from her left (90 on top, 180 her right), `out`
    times as far from its axis as its skin is."""
    rows = shelob.ABDOMEN
    for (y0, rx0, rz0, cz0), (y1, rx1, rz1, cz1) in zip(rows, rows[1:]):
        if y0 <= y <= y1:
            u = (y - y0) / (y1 - y0)
            rx, rz, cz = rx0 + u * (rx1 - rx0), rz0 + u * (rz1 - rz0), cz0 + u * (cz1 - cz0)
            a = math.radians(degrees)
            return V(out * rx * math.cos(a), y, cz + out * rz * math.sin(a))
    raise ValueError(f'y {y} is off her abdomen')


def axis_at(y):
    """The abdomen's axis at `y`, to wind a sheet's faces away from."""
    p = on_abdomen(y, 0, 0.0)
    return V(0, y, p.z)


# The cords over her abdomen: each from (y, degrees) to (y, degrees), lying on it.
CORDS = [((0.6, 212), (0.6, -32)), ((0.22, 205), (0.5, -28)), ((0.18, -25), (0.56, 200))]
# The sheets on her flanks: the y and the degrees round they span, and how far they stand off her.
SHEETS = [((0.17, 0.62), (-38, 30), 1.05), ((0.22, 0.63), (150, 218), 1.05)]
# The wads round her femurs, by leg, and where along the femur each lies (from the hip, 0 to 1).
WADS = [((2, 'r'), 0.3, 0.62), ((3, 'l'), 0.28, 0.6), ((4, 'r'), 0.3, 0.62), ((4, 'l'), 0.34, 0.6)]


def cord(name, a, b, k=7):
    (y0, d0), (y1, d1) = a, b
    points = [on_abdomen(y0 + (y1 - y0) * i / (k - 1), d0 + (d1 - d0) * i / (k - 1), 1.035) for i in range(k)]
    bent_tube(name, points, [0.011] * k, M['web'], n=3, start=points[0] + 0.01 * (points[0] - points[1]),
              end=points[-1] + 0.01 * (points[-1] - points[-2]))


def sheet(name, ys, degrees, out, rows=3, cols=4):
    """A sheet of web on her flank, standing off her and sagging further from her in its middle."""
    verts, faces = [], []
    for i in range(rows):
        for j in range(cols):
            u, v = i / (rows - 1), j / (cols - 1)
            sag = 0.03 * math.sin(math.pi * u) * math.sin(math.pi * v)
            y = ys[0] + u * (ys[1] - ys[0])
            verts.append(on_abdomen(y, degrees[0] + v * (degrees[1] - degrees[0]), out + sag))
    for i in range(rows - 1):
        for j in range(cols - 1):
            a, b = i * cols + j, i * cols + j + 1
            faces += [(a, b, b + cols), (a, b + cols, a + cols)]
    part(name, verts, faces, M['web'], inside=lambda c: axis_at(c.y))


def helm():
    """An Orc's helm, caught in the web on her left flank, its crown outward and its rim in `trim`."""
    seat = on_abdomen(0.56, 24, 1.08)
    way = V(0.75, 0.5, 0.45).normalized()
    cone('orc-helm', seat, seat + 0.13 * way, 0.1, M['iron'], n=6, phase=30, back=None)
    tube('orc-helm-rim', seat - 0.012 * way, seat + 0.02 * way, [(0, 0.112), (1, 0.104)], M['trim'], n=6, phase=30)
    # The helm's crest, a short spike off its crown.
    crown = seat + 0.11 * way
    cone('orc-helm-spike', crown, crown + 0.07 * V(0.6, 0.3, 0.75).normalized(), 0.02, M['iron'], n=3, back=None)


def spear():
    """A broken spear, snapped in the web on her right flank, its head standing up and back."""
    start = on_abdomen(0.5, 150, 0.92)
    way = V(-0.3, 0.25, 0.92).normalized()
    neck = start + 0.2 * way
    tube('spear-shaft', start, neck, [(0, 0.017), (1, 0.015)], M['shaft'], n=4)
    cone('spear-head', neck, neck + 0.14 * way, 0.035, M['iron'], n=4, phase=45, back=neck - 0.025 * way)
    # The broken butt, splintered, standing out of the web below.
    butt = on_abdomen(0.52, 196, 1.04)
    cone('spear-butt', butt, butt + 0.08 * V(-0.45, 0.2, -0.87).normalized(), 0.016, M['shaft'], n=4, back=None)


def femur_at(n, side, t):
    """A point along leg n's femur, t of the way from its hip to its knee, bowed as shelob.leg() bows it."""
    s = 1 if side == 'l' else -1
    hip, knee, _, claw = shelob.leg_joints(n, s)
    out = V(claw.x - hip.x, claw.y - hip.y, 0).normalized()
    return hip.lerp(knee, t) + math.sin(math.pi * t) * (-0.03 * out + V(0, 0, 0.03))


def wad(n, side, t0, t1):
    """A wad of web wound round a femur, with a strand hanging from it."""
    points = [femur_at(n, side, t0 + (t1 - t0) * k / 3) for k in range(4)]
    with bone(f'leg_{n}_1_{side}'):
        bent_tube(f'wad-{n}-{side}', points, [0.062, 0.078, 0.074, 0.06], M['web'], n=5,
                  start=points[0] - 0.02 * (points[1] - points[0]).normalized(),
                  end=points[-1] + 0.02 * (points[-1] - points[-2]).normalized())
        hang = points[2] - V(0, 0, 0.07)
        cone(f'wad-strand-{n}-{side}', hang + V(0, 0, 0.02), hang - V(0, 0, 0.13), 0.014, M['web'], n=3, back=None)


def web():
    """Her gear, made once she is built (shelob.build())."""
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
    rig = shelob.build(gear=web)  # the 1★ Shelob, with the leavings of her prey
    finish('shelob-2', budget=LARGE_GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
