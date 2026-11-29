"""Film-look study: Sauron, design b, "The Eye" (designs.json, README.md).

The Eye of the films atop Barad-dur: a great eye of fire, taller than it is wide, a black slit of a
pupil in a yellow iris that burns orange at its rim, wreathed in flames that stream upward, held
between the two black horns of the tower's crown, which curve in over it, jagged along their edges,
on a small stepped plinth of black stone with ember-lit windows. The mace is gone.

The Eye is lidless and looks both ways: its pupil is on both faces, so the near side, which sees its
units from behind, sees it as the far side does.

Team colour: the outermost tongues of the Eye's flames, which burn darkest, and the windows of the
plinth, so the livery reads as the Eye's own fire.

A new script on the kit, and a static model, as the task allows: no rig.

    film-study/make.sh sauron-b

Coordinates are Blender's: z up, the model faces -Y, so its right is at -X.
"""

import math
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from kit import (  # noqa: E402
    LARGE_BUDGET,
    V,
    bent_tube,
    cone,
    finish,
    loft,
    material,
    on_surface,
    part,
    reset,
    team_material,
    trim_material,
    tube,
)

# The palette: black stone and iron, the flame's orange and the iris's pale gold. The black is
# lifted a little so its facets show.
STONE = 0x232428
DARK = 0x16171A
FLAME = 0xF08A2A
IRIS = 0xFFD27A

M = {}


def make_materials():
    M.update(
        team=team_material(),
        stone=material('stone', STONE, roughness=0.8),
        dark=material('dark', DARK, roughness=0.8),
        flame=material('flame', FLAME, roughness=0.7, emission=FLAME, emission_strength=1.4),
        iris=material('iris', IRIS, roughness=0.6, emission=IRIS, emission_strength=1.8),
        pupil=material('pupil', DARK, roughness=0.6),
        trim=trim_material(),
    )


# The plinth --------------------------------------------------------------------------------------

# Octagonal, in steps: z and radius of each ring, from the ground to the top.
PLINTH = [(0.0, 0.6), (0.1, 0.58), (0.1, 0.5), (0.24, 0.48), (0.24, 0.4), (0.3, 0.38)]
WINDOWS = [-90 + 45 * k for k in range(8)]  # one in each face of the upper step


def plinth():
    rings = [[V(r * math.cos(math.radians(22.5 + 45 * i)), r * math.sin(math.radians(22.5 + 45 * i)), z)
              for i in range(8)] for z, r in PLINTH]
    verts, faces, bands = loft(rings)
    mats = [1 if b in (1, 3) else 0 for b in bands]  # the treads of the steps are a darker stone
    top = len(verts)
    verts.append(V(0, 0, PLINTH[-1][0]))
    faces += [(len(rings[-1]) * (len(rings) - 1) + i, len(rings[-1]) * (len(rings) - 1) + (i + 1) % 8, top)
              for i in range(8)]
    mats += [1] * 8
    part('plinth', verts, faces, [M['stone'], M['dark']], mats, inside=V(0, 0, 0.1))
    # Narrow windows lit from within, one in each face of the upper step.
    apothem = 0.49 * math.cos(math.radians(22.5)) + 0.006  # the step's face at the window's middle, and off it
    for k, angle in enumerate(WINDOWS):
        a = math.radians(angle)
        out, across = V(math.cos(a), math.sin(a), 0), V(-math.sin(a), math.cos(a), 0)
        centre = V(0, 0, 0.17) + apothem * out
        w, h = 0.025, 0.05
        verts = [centre - w * across - V(0, 0, h), centre + w * across - V(0, 0, h),
                 centre + w * across + V(0, 0, h * 0.6), centre + V(0, 0, h * 1.2), centre - w * across + V(0, 0, h * 0.6)]
        part(f'window-{k}', verts, [(0, 1, 2, 3, 4)], M['team'], outward=out)


# The two horns ------------------------------------------------------------------------------------

# The right horn's path from its root in the plinth to its point, and its radius at each point but
# the last; the left is its mirror. They rise apart, then curve in over the Eye.
HORN = [V(-0.3, 0.04, 0.2), V(-0.39, 0.04, 0.9), V(-0.5, 0.04, 1.62), V(-0.44, 0.04, 2.12), V(-0.28, 0.04, 2.42),
        V(-0.1, 0.04, 2.55)]
HORN_RADII = [0.15, 0.12, 0.1, 0.075, 0.045]
# Jagged teeth along each horn: how far up its path (a point's index and a fraction to the next),
# which way (out from the Eye, or in towards it, and up) and how long.
TEETH = [(0, 0.7, 'out', 0.16), (1, 0.3, 'out', 0.2), (1, 0.8, 'out', 0.22), (2, 0.4, 'out', 0.2),
         (3, 0.3, 'out', 0.16), (1, 0.5, 'in', 0.12), (3, 0.7, 'in', 0.1)]


def horns():
    for s in (-1, 1):
        points = [V(s * -p.x, p.y, p.z) for p in HORN]
        bent_tube(f'horn-{s}', points[:-1], HORN_RADII, M['stone'], n=4, phase=45, end=points[-1])
        tube(f'horn-collar-{s}', points[0] + V(0, 0, 0.08), points[0] + V(0, 0, 0.13),
             [(0, 0.165), (1, 0.16)], M['trim'], n=6, phase=30)
        for k, (i, t, way, length) in enumerate(TEETH):
            at = points[i].lerp(points[i + 1], t)
            r = HORN_RADII[i] * (1 - t) + HORN_RADII[i + 1] * t
            side = V(s, 0, 0) if way == 'out' else V(-s, 0, 0)
            foot = at + 0.6 * r * side
            tip = foot + length * (side + V(0, 0, 1.1)).normalized()
            cone(f'tooth-{s}-{k}', foot, tip, 0.04, M['stone'], n=4, phase=45, back=None)


# The Eye -----------------------------------------------------------------------------------------

EYE = V(0, 0, 1.7)  # its middle
HALF_WIDTH, HALF_HEIGHT, HALF_DEPTH = 0.26, 0.44, 0.13
# The eye's outline, its right half from the top down, in halves of its width and height: a pointed
# almond, taller than it is wide.
OUTLINE = [(0.0, 1.0), (0.45, 0.74), (0.85, 0.36), (1.0, 0.0), (0.85, -0.36), (0.45, -0.74), (0.0, -1.0)]
INNER = 0.55  # the iris's inner ring, as a share of the outline
# The pupil, a tall slit: rows from the top down, each its height and half-width (in halves of the
# eye's height and width), laid on the iris row by row so it follows its curve.
PUPIL = [(0.9, 0.0), (0.45, 0.1), (0.0, 0.14), (-0.45, 0.1), (-0.9, 0.0)]


def outline():
    right = [(x, z) for x, z in OUTLINE]
    left = [(-x, z) for x, z in reversed(OUTLINE[1:-1])]
    return right + left


def eye():
    points = outline()
    n = len(points)
    rim = [EYE + V(HALF_WIDTH * x, 0, HALF_HEIGHT * z) for x, z in points]
    verts, faces, mats = list(rim), [], []
    sides = {}  # each face's triangles, for laying its pupil on it
    for sign in (-1, 1):  # the front, then the back
        inner = [EYE + V(INNER * HALF_WIDTH * x, sign * 0.75 * HALF_DEPTH, INNER * HALF_HEIGHT * z) for x, z in points]
        first = len(verts)
        verts += inner
        centre = len(verts)
        verts.append(EYE + V(0, sign * HALF_DEPTH, 0))
        band = [(i, (i + 1) % n, first + (i + 1) % n, first + i) for i in range(n)]
        fan = [(first + i, first + (i + 1) % n, centre) for i in range(n)]
        faces += band + fan
        mats += [0] * n + [1] * n
        sides[sign] = [(verts[f[0]], verts[f[1]], verts[f[2]]) for f in band + fan]
        sides[sign] += [(verts[f[0]], verts[f[2]], verts[f[3]]) for f in band]
    part('eye', verts, faces, [M['flame'], M['iris']], mats, inside=EYE)
    # The pupil, a black slit on each face, standing a little proud of the iris.
    for sign in (-1, 1):
        def on_iris(x, z, surface=sides[sign], sign=sign):
            px, pz = EYE.x + HALF_WIDTH * x, EYE.z + HALF_HEIGHT * z
            return V(px, on_surface(surface, px, pz) + sign * 0.012, pz)

        slit, faces = [on_iris(0, PUPIL[0][0])], []
        for k, (z, w) in enumerate(PUPIL[1:-1]):
            slit += [on_iris(-w, z), on_iris(0, z), on_iris(w, z)]
            row = 1 + 3 * k
            if k == 0:
                faces += [(0, row, row + 1), (0, row + 1, row + 2)]
            else:
                above = row - 3
                faces += [(above, row, row + 1, above + 1), (above + 1, row + 1, row + 2, above + 2)]
        slit.append(on_iris(0, PUPIL[-1][0]))
        last, row = len(slit) - 1, len(slit) - 4
        faces += [(row, last, row + 1), (row + 1, last, row + 2)]
        part(f'pupil-{sign}', slit, faces, M['pupil'], outward=V(0, sign, 0))


# The flames round the Eye: where each leaves the outline (an index into outline()), how far it
# reaches, how wide it is at its root, how much it streams upward, and its layer: the team colour's
# outer tongues sit behind and reach furthest, the orange ones in front of them.
CORONA = [
    (0, 0.62, 0.13, 3.0, 'team'),
    (1, 0.56, 0.12, 2.2, 'team'), (11, 0.5, 0.12, 2.2, 'team'),
    (2, 0.46, 0.11, 1.8, 'team'), (10, 0.5, 0.11, 1.8, 'team'),
    (3, 0.4, 0.1, 1.6, 'team'), (9, 0.36, 0.1, 1.6, 'team'),
    (4, 0.34, 0.09, 1.6, 'team'), (8, 0.3, 0.09, 1.6, 'team'),
    (5, 0.24, 0.08, 1.8, 'team'), (7, 0.26, 0.08, 1.8, 'team'),
    (0, 0.4, 0.1, 3.0, 'flame'),
    (1, 0.34, 0.09, 2.4, 'flame'), (11, 0.38, 0.09, 2.4, 'flame'),
    (2, 0.3, 0.085, 2.0, 'flame'), (10, 0.26, 0.085, 2.0, 'flame'),
    (3, 0.24, 0.08, 1.8, 'flame'), (9, 0.27, 0.08, 1.8, 'flame'),
    (4, 0.2, 0.075, 1.8, 'flame'), (8, 0.18, 0.075, 1.8, 'flame'),
]
LAYER_DEPTH = {'team': 0.03, 'flame': -0.0}  # how far behind the Eye's middle plane each layer sits


def corona():
    points = outline()
    for k, (i, reach, width, rise, layer) in enumerate(CORONA):
        x, z = points[i]
        root = EYE + V(0.9 * HALF_WIDTH * x, LAYER_DEPTH[layer], 0.9 * HALF_HEIGHT * z)
        out = V(x, 0, z).normalized()
        flow = (out + rise * V(0, 0, 1)).normalized()
        # Curling up as it goes: three points along it, each turned further upward.
        p1 = root + 0.35 * reach * out
        p2 = p1 + 0.35 * reach * flow
        tip = p2 + 0.3 * reach * (flow + 0.8 * V(0, 0, 1)).normalized()
        across = V(0, 1, 0)
        radii = [(0.35 * width, width), (0.3 * width, 0.85 * width), (0.22 * width, 0.55 * width)]
        bent_tube(f'flame-{k}', [root, p1, p2], radii, M[layer], n=4, phase=0, side=across, end=tip)


def main():
    reset()
    make_materials()
    plinth()
    horns()
    eye()
    corona()
    finish('sauron', budget=LARGE_BUDGET)


if __name__ == '__main__':
    main()
