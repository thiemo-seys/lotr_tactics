import importlib
import os
import sys

from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from book import Stance
from clips import swaying
from kit import BOOK_BUDGET, V, bone, finish, loft, material, nearest_on_polyline, part, path_rings, strand, wind
from rig import joint

hama = importlib.import_module('hama')
gear = importlib.import_module('hama-2')
M = hama.M

PLUME = 0xE4DFD2
CORSLET = 0xBAC2C9

LONG_SKIRT = [
    (0.745, 0.196, 0.146, -0.004, 4, 0.0),
    (0.62, 0.22, 0.17, 0.0, 5, 0.006),
    (0.47, 0.25, 0.21, 0.006, 8, 0.012),
    (0.30, 0.272, 0.24, 0.012, 12, 0.02),
]
LONG_CAPE = [
    (0.935, 0.935, 0.282, 0.19, 0.02, 26, 0.0),
    (0.8, 0.82, 0.29, 0.212, 0.02, 20, 0.018),
    (0.6, 0.64, 0.3, 0.244, 0.028, 14, 0.032),
    (0.40, 0.45, 0.312, 0.272, 0.036, 10, 0.046),
]

TAIL = [V(0, 0.03, 1.49), V(0, 0.12, 1.555), V(0, 0.215, 1.53), V(0, 0.285, 1.425), V(0, 0.305, 1.26),
        V(0, 0.3, 1.1)]
TAIL_RADII = [(0.022, 0.016), (0.034, 0.022), (0.044, 0.026), (0.05, 0.028), (0.05, 0.026), (0.044, 0.022)]
TAIL_GROOVE = 0.8
TAIL_LOCKS = [(-0.026, 0.15, 0.022, 0.016, 0.0), (0.0, 0.17, 0.026, 0.02, 0.014), (0.026, 0.13, 0.022, 0.016, 0.006)]


def finery():
    M['crest'] = material('plume', PLUME, roughness=0.95)
    M['mail'] = material('corslet', CORSLET, roughness=0.45, metallic=0.15)
    M['rim'] = M['trim']


def tail():
    with bone('plume'):
        tail_parts()
    joint('plume_root', TAIL[0])
    joint('plume_end', TAIL[-1])


def tail_parts():
    rings = path_rings(TAIL, TAIL_RADII, 6, 90, V(1, 0, 0))
    for ring in rings:
        centre = sum(ring, Vector()) / len(ring)
        for i in (1, 3, 5):
            ring[i] = centre.lerp(ring[i], TAIL_GROOVE)
    verts, faces, _ = loft(rings)
    last = (len(rings) - 1) * 6
    faces.append(tuple(range(last, last + 6)))
    faces = wind(verts, faces, inside=nearest_on_polyline(TAIL))
    part('tail', verts, faces, M['crest'])
    end = TAIL[-1]
    for k, (x, length, width, bulge, back) in enumerate(TAIL_LOCKS):
        root = end + V(x, 0.0, 0.04)
        tip = end + V(1.5 * x, back - 0.008, -length)
        strand(f'tail-lock-{k}', root, tip, width, V(0.3 * x / 0.026, 1, 0), M['crest'], bulge=bulge, ridge=0.014)


def main():
    rig = hama.build(spaulders=gear.spaulders, dress=finery, tail=tail, skirt=LONG_SKIRT, cloak=LONG_CAPE)
    rig.bones['plume'] = ('head', 'plume_root', 'plume_end')
    rig.specs.update(swaying(rig.specs, 'plume', share=0.3, lag=3, drag=0.6))
    finish('hama-3', budget=BOOK_BUDGET, rig=rig.booked(Stance()))


if __name__ == '__main__':
    main()
