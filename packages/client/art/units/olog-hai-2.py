import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import LARGE_GEAR_BUDGET, V, bone, cone, finish, tube

olog = importlib.import_module('olog-hai')
M = olog.M

HUMP_SPIKES = [
    (1.76, V(0, 0.45, 0.9), 0.2, 0.05),
    (1.63, V(0, 0.6, 0.8), 0.25, 0.058),
    (1.5, V(0, 0.75, 0.66), 0.21, 0.05),
]
SPIKE_SINK = 0.05
SPIKE_COLLAR = 0.012
HORN = 0.2


def rag_grow(z):
    rows = olog.RAG_ROWS
    for (z0, g0), (z1, g1) in zip(rows, rows[1:]):
        if z1 <= z <= z0:
            return g0 + (g1 - g0) * (z0 - z) / (z0 - z1)
    raise ValueError(f'no rag at z = {z}')


def spikes():
    with bone('spine'):
        for k, (z, way, length, radius) in enumerate(HUMP_SPIKES):
            way = way.normalized()
            skin = olog.body_point(90, z, rag_grow(z) + olog.RAG_FOLD, belly=False)
            base, tip = olog.hunched(skin - SPIKE_SINK * way), olog.hunched(skin + length * way)
            cone(f'hump-spike-{k}', base, tip, radius, M['iron'], n=4, back=None)
            ring = olog.hunched(skin)
            tube(f'hump-collar-{k}', ring - SPIKE_COLLAR * way, ring + SPIKE_COLLAR * way,
                 [(0, radius + 0.012), (1, radius + 0.006)], M['trim'], n=4, phase=45)
    for side, s in (('right', -1), ('left', 1)):
        shoulder = olog.SHOULDERS[s]
        base = shoulder + V(s * 0.09, 0.02, 0.15)
        with bone(f'upper_arm_{"l" if s == 1 else "r"}'):
            cone(f'pauldron-horn-{side}', base, base + HORN * V(s * 0.45, 0.1, 0.89).normalized(), 0.045,
                 M['iron'], n=4, back=None)


def main():
    rig = olog.build(gear=spikes)
    finish('olog-hai-2', budget=LARGE_GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
