import importlib
import math
import os
import sys

import numpy as np
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from book import marked_leg, rigid, stance
from kit import (
    MOUNTED_BOOK_BUDGET,
    V,
    finish,
    loft,
    material,
    nearest_on_polyline,
    part,
    path_rings,
    strand,
    wind,
)
from mounts import FORE_RAISED, horse, leg_joints

gamling = importlib.import_module('gamling')
geared = importlib.import_module('gamling-2')
M = gamling.M

CORSLET = 0xBAC2C9

REAR = 12
LEAN = REAR + gamling.LEAN
REAR_PIVOT = V(0, 0.365, 0.0)
REARING = (Matrix.Translation(REAR_PIVOT) @ Matrix.Rotation(math.radians(-REAR), 4, 'X')
           @ Matrix.Translation(-REAR_PIVOT))
PAWING = [V(0.13, -0.30, 0.49), V(0.13, -0.42, 0.31), V(0.13, -0.425, 0.16), V(0.13, -0.40, 0.115),
          V(0.13, -0.37, 0.09)]


def corslet():
    M['mail'] = material('corslet', CORSLET, roughness=0.45, metallic=0.15)
    M['tunic'] = M['mail']


def mark(leg, points):
    marked_leg(leg, [points[k] for k in (0, 1, 2, 4)])


def rearing():
    mount = horse(gamling.COAT, gamling.POINTS, tack='saddle-cloth', raised='right', turn=-30)
    mark('fore_l', PAWING)
    mark('fore_r', [p + V(-0.13, 0, 0) for p in FORE_RAISED])
    for s, leg in ((1, 'hind_l'), (-1, 'hind_r')):
        points = leg_joints('hind', s)
        mark(leg, points[:-1] + [REARING.inverted() @ points[-1]])
    return mount


CREST = [V(0, gamling.HEAD_Y, 1.672), V(0, 0.085, 1.718), V(0, 0.18, 1.703), V(0.004, 0.27, 1.62),
         V(0.008, 0.325, 1.485), V(0.012, 0.345, 1.34)]
CREST_RADII = [(0.024, 0.02), (0.042, 0.032), (0.054, 0.038), (0.062, 0.04), (0.06, 0.038), (0.05, 0.032)]
CREST_TIP = V(0.014, 0.338, 1.2)
CREST_GROOVE = 0.78
CREST_LOCKS = [(-0.04, 0.17, 0.024, 0.018), (0.0, 0.2, 0.028, 0.022), (0.04, 0.15, 0.022, 0.016)]


def crest():
    rings = path_rings(CREST, CREST_RADII, 6, 90, V(1, 0, 0))
    for ring in rings:
        centre = sum(ring, Vector()) / len(ring)
        for i in (1, 3, 5):
            ring[i] = centre.lerp(ring[i], CREST_GROOVE)
    verts, faces, _ = loft(rings)
    last = (len(rings) - 1) * 6
    verts.append(CREST_TIP)
    faces += [(last + i, last + (i + 1) % 6, len(verts) - 1) for i in range(6)]
    faces = wind(verts, faces, inside=nearest_on_polyline(CREST + [CREST_TIP]))
    hair = material('horsehair', gamling.POINTS, roughness=0.9)
    part('crest', verts, faces, hair)
    end = CREST[-1]
    for k, (x, length, width, bulge) in enumerate(CREST_LOCKS):
        root = end + V(x, 0.01, 0.04)
        tip = end + V(1.5 * x, 0.02, -length)
        strand(f'crest-lock-{k}', root, tip, width, V(0.3 * x / 0.04, 1, 0), hair, bulge=bulge, ridge=0.014)


HORN_CURVE = [V(0.0, -0.15, 1.285), V(0.08, -0.34, 1.365), V(0.31, -0.41, 1.52), V(0.37, -0.5, 1.7)]
HORN = [
    (0.0, 0.018, True),
    (0.04, 0.022, True),
    (0.08, 0.022, False),
    (0.3, 0.033, True),
    (0.36, 0.037, False),
    (0.62, 0.056, True),
    (0.68, 0.06, False),
    (0.88, 0.08, True),
    (0.94, 0.088, True),
    (1.0, 0.11, None),
]
L_SHOULDER = V(0.21, -0.03, 1.18)
L_POLE = V(1, 0.2, -0.6)
HEM = [(0.745, 0.785, 0.235, 0.26, 0.12, 16, 0.044)]
HEM_SEATED = [(0.79, 0.8, 0.245, 0.29, 0.14, 16, 0.044)]


def lowered():
    turn, centre, there = rigid(np.array([p[:] for p in HORN_CURVE]), np.array([p[:] for p in gamling.HORN_CURVE]))
    curve = [there + turn @ (p - centre) for p in HORN_CURVE]
    fist = gamling.horn_at(gamling.HORN_GRIP)[0] - gamling.horn_at(gamling.HORN_GRIP, curve)[0]
    return [p + fist for p in curve]


def winding():
    horn = {'curve': HORN_CURVE, 'stations': HORN, 'shoulder': L_SHOULDER, 'pole': L_POLE}
    gamling.build(sword=geared.sword, steed=rearing, lean=LEAN, corslet=corslet, crest=crest, horn=horn, hem=HEM)


def main():
    moment = stance(winding).move(REARING)
    horn = {'curve': lowered(), 'stations': HORN}
    rig = gamling.build(sword=geared.sword, corslet=corslet, crest=crest, horn=horn, hem=HEM_SEATED)
    finish('gamling-3', budget=MOUNTED_BOOK_BUDGET, rig=rig.booked(moment))


if __name__ == '__main__':
    main()
