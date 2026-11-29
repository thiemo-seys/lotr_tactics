"""Film-look study: Sauron, design c, "The Necromancer" (designs.json, README.md).

The Necromancer of the Hobbit films: a shifting figure of flame and smoke with a faint armoured
outline inside it. The outline is the armour of design a (sauron-a.py), which this script imports,
from the waist up, the helm with its crown of spikes, the spiked pauldrons, the gauntlets and the
great mace, drawn in smoke grey over black, without the Ring. Below the waist he has no legs: a column
of smoke twists up out of a smoky pool on the ground, and tongues of flame lick up round him, orange
with bright cores, rising behind his shoulders and his crown and curling round the smoke in front.
The visor's slit burns brightest.

Team colour: the ember at his joints and in the seams of his pauldrons, as in design a.

A static model, as the task allows: no rig. A smoke column has no legs to walk on, so it would need
clips of its own (a glide rather than a stride); the armour's parts are built on their bones by
sauron-a.py and unbound here before it is finished. Flat shading still applies; the flames use the
kit's emission, which the glTF carries as an emissive colour, so they glow in the game too.

    film-study/make.sh sauron-c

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
from kit import (  # noqa: E402
    LARGE_BUDGET,
    V,
    bent_tube,
    finish,
    lean,
    loft,
    lump,
    material,
    part,
    reset,
)

a = importlib.import_module('sauron-a')
M = a.M

# The palette: smoke black and smoke grey, flame orange and its bright core. The armour is smoke too,
# a shade off the black, and the fire inside it shows through every seam where its plates part.
a.IRON = 0x26262B
a.BLACK = 0x161619
a.SLIT = 0xF3A24A
a.RING = False
SMOKE = 0x1A1A1E
SMOKE_GREY = 0x2E2E34
FLAME = 0xE05A1E
CORE = 0xF3A24A


def make_materials():
    a.make_materials()
    M.update(
        smoke=material('smoke', SMOKE, roughness=1.0),
        haze=material('haze', SMOKE_GREY, roughness=1.0),
        flame=material('flame', FLAME, roughness=0.8, emission=FLAME, emission_strength=1.0),
        core=material('core', CORE, roughness=0.8, emission=CORE, emission_strength=1.6),
    )
    M['livery'] = M['team']


# The column of smoke, from a pool on the ground up into the belt: z, half-width, half-depth and how
# far every other point billows out. It twists as it rises, in spiralling bands of black and of smoke
# lit red by the fire inside it, which is the team colour.
SMOKE_RINGS = [(0.0, 0.5, 0.46, 0.1), (0.07, 0.42, 0.38, 0.08), (0.3, 0.27, 0.24, 0.06),
               (0.62, 0.2, 0.18, 0.05), (0.88, 0.21, 0.18, 0.04), (1.1, 0.22, 0.18, 0.0)]
SMOKE_POINTS, SMOKE_TWIST = 12, 32


def smoke_column():
    rings = []
    for k, (z, rx, ry, billow) in enumerate(SMOKE_RINGS):
        ring = []
        for i in range(SMOKE_POINTS):
            a_ = math.radians(SMOKE_TWIST * k + 360 * i / SMOKE_POINTS)
            out = billow if i % 2 else 0.0
            ring.append(V((rx + out) * math.cos(a_), 0.02 + (ry + out) * math.sin(a_), z))
        rings.append(ring)
    verts, faces, bands = loft(rings)
    mats = [((i % SMOKE_POINTS + b) // 2) % 2 for i, b in zip(range(len(faces)), bands)]
    part('smoke-column', verts, faces, [M['smoke'], M['livery']], mats, inside=lambda c: V(0, 0.02, c.z))
    # Puffs of smoke billowing round the foot of the column.
    for k, (angle, r, size) in enumerate(PUFFS):
        a_ = math.radians(angle)
        centre = V(r * math.cos(a_), 0.02 + r * math.sin(a_), 0.7 * size)
        lump(f'puff-{k}', centre, (1.2 * size, 1.2 * size, 0.55 * size), M['smoke'], 300 + k, rough=0.25,
             angles=(0, 0, 37 * k))


PUFFS = [(-60, 0.42, 0.14), (-150, 0.4, 0.13), (20, 0.4, 0.15), (110, 0.38, 0.14), (200, 0.44, 0.12)]


# Tongues of flame and wisps of smoke round him: the angle round him where each rises (degrees from
# his left, counter-clockwise from above; his front is -90), how high its root is and how far out,
# how tall it is, how wide at the root, how far it spirals round as it rises (degrees), how far it
# bows out, and its material.
TONGUES = [
    # Tall flames behind his shoulders and his crown, a burning backdrop to the armour.
    (62, 0.85, 0.28, 1.45, 0.13, 25, 0.12, 'flame'),
    (118, 0.85, 0.28, 1.4, 0.13, -25, 0.12, 'flame'),
    (90, 1.15, 0.27, 1.38, 0.15, 8, 0.1, 'flame'),
    (25, 0.6, 0.24, 1.25, 0.11, 35, 0.14, 'flame'),
    (155, 0.6, 0.24, 1.25, 0.11, -35, 0.14, 'flame'),
    (200, 1.2, 0.28, 0.95, 0.09, -20, 0.08, 'flame'),
    # Flames curling round the smoke in front, where his legs would be, and up over his belly.
    (-35, 0.12, 0.3, 0.95, 0.11, 45, 0.1, 'flame'),
    (-145, 0.12, 0.3, 0.9, 0.11, -45, 0.1, 'flame'),
    (-90, 0.08, 0.36, 0.75, 0.1, 30, 0.08, 'flame'),
    (-5, 0.25, 0.3, 0.85, 0.09, 40, 0.1, 'flame'),
    (-72, 0.95, 0.26, 0.5, 0.08, 25, 0.06, 'flame'),
    (-118, 0.98, 0.26, 0.42, 0.07, -25, 0.06, 'flame'),
    # Bright cores in front of the flames.
    (-50, 0.14, 0.33, 0.62, 0.07, 40, 0.08, 'core'),
    (-130, 0.14, 0.33, 0.58, 0.07, -40, 0.08, 'core'),
    (75, 1.0, 0.32, 0.95, 0.08, 20, 0.08, 'core'),
    (108, 1.0, 0.32, 0.9, 0.08, -20, 0.08, 'core'),
    (10, 0.62, 0.28, 0.8, 0.07, 30, 0.1, 'core'),
    (-95, 0.9, 0.28, 0.32, 0.05, 20, 0.05, 'core'),
    # Wisps of smoke curling up off the pool.
    (-115, 0.06, 0.38, 0.5, 0.16, -50, 0.08, 'haze'),
    (40, 0.06, 0.38, 0.55, 0.16, 50, 0.08, 'haze'),
    (150, 0.06, 0.38, 0.45, 0.16, -40, 0.08, 'haze'),
]


def tongues():
    for k, (angle, z0, r0, height, width, spiral, bow, mat) in enumerate(TONGUES):
        points = []
        for t in (0.0, 0.3, 0.62, 0.88):
            a_ = math.radians(angle + spiral * t)
            r = r0 + bow * math.sin(math.pi * t)
            points.append(V(r * math.cos(a_), 0.02 + r * math.sin(a_), z0 + height * t))
        a_ = math.radians(angle + spiral)
        tip = V((r0 + 0.5 * bow) * math.cos(a_), 0.02 + (r0 + 0.5 * bow) * math.sin(a_), z0 + height)
        across = V(-math.sin(math.radians(angle)), math.cos(math.radians(angle)), 0)
        radii = [(width, 0.35 * width), (0.85 * width, 0.3 * width), (0.6 * width, 0.22 * width),
                 (0.32 * width, 0.15 * width)]
        made = bent_tube(f'tongue-{k}', points, radii, M[mat], n=4, phase=0, side=across, end=tip)
        for v in made.data.vertices:  # a root that tips under the ground is flattened onto it
            v.co.z = max(v.co.z, 0.0)


def unbind():
    """A static model: the armour's joints removed and its parts unbound from their bones."""
    for o in list(bpy.context.scene.objects):
        if o.get('joint'):
            bpy.data.objects.remove(o)
        elif o.type == 'MESH':
            o.vertex_groups.clear()


def main():
    reset()
    make_materials()
    # The fire inside shows through the armour's seams: they are built in flame, not the team colour.
    M['team'] = M['flame']
    a.armour()
    a.mace()
    M['team'] = M['livery']
    armour = list(bpy.context.scene.objects)
    for o in armour:
        o.data.transform(Matrix.Translation(V(0, 0, a.LIFT)))
    lean(armour, V(0, 0, 1.0 + a.LIFT), 3)
    smoke_column()
    tongues()
    unbind()
    finish('sauron', budget=LARGE_BUDGET)


if __name__ == '__main__':
    main()
