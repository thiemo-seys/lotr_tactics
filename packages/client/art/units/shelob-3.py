import importlib
import math
import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import LARGE_BOOK_BUDGET, V, bent_tube, cone, finish, linear, lump, material, unbound

shelob = importlib.import_module('shelob')
gear = importlib.import_module('shelob-2')
M = shelob.M

CORD = 0x5F5B53
SKIN = 0xE3B08C
HAIR = 0x3A2A1E
EYES_LIT = 3.0

POSE = shelob.fangs_open({'body': (-22, 0, 0), 'body_at': (0, 0, 0.22), 'abdomen': (10, 0, 0),
                          'sting': (8, 0, 0)}, 30, -16)
POSE = shelob.legs_set(POSE, shelob.FORE, claw=(-0.08, -0.02, 0.7), foot=(-110, 0, 0))
POSE = shelob.legs_set(POSE, shelob.both(2), claw=(-0.05, 0.02, 0.24), foot=(-35, 0, 0))
for _side, _s in shelob.SIDES:
    POSE[('knee', 1, _side)] = (-_s * 0.15, 0.1, 1)

BUNDLE = [V(0.31, -0.44, 0.056), V(0.2, -0.465, 0.074), V(0.08, -0.485, 0.088), V(-0.04, -0.49, 0.094),
          V(-0.14, -0.48, 0.09), V(-0.2, -0.47, 0.085)]
BUNDLE_STATIONS = ((0.0, 0.042, 0.036), (0.12, 0.06, 0.05), (0.3, 0.078, 0.064), (0.5, 0.094, 0.078),
                   (0.68, 0.104, 0.086), (0.86, 0.1, 0.082), (1.0, 0.072, 0.06))
BUNDLE_BANDS = (0, 1, 0, 1, 0, 1)
ROUND = tuple((45 * k, 1.0) for k in range(8))
WINDING = (18, 3.2, 40)
CORD_RADIUS = 0.011
HEAD = V(-0.272, -0.466, 0.088)


def posed(rig):
    rig.read_joints()
    motions = rig.solve(shelob.channels(rig, POSE))
    for obj in bpy.context.scene.objects:
        if obj.type != 'MESH':
            continue
        names = {g.index: g.name for g in obj.vertex_groups}
        to_world, to_local = obj.matrix_world.copy(), obj.matrix_world.inverted()
        for v in obj.data.vertices:
            if v.groups:
                v.co = to_local @ motions[names[v.groups[0].group]](to_world @ v.co)


def lit():
    bsdf = M['eyes'].node_tree.nodes['Principled BSDF']
    bsdf.inputs['Emission Strength'].default_value = EYES_LIT
    bsdf.inputs['Emission Color'].default_value = linear(shelob.EYE)


def girth(t):
    for (t0, w0, d0), (t1, w1, d1) in zip(BUNDLE_STATIONS, BUNDLE_STATIONS[1:]):
        if t0 <= t <= t1:
            u = (t - t0) / (t1 - t0)
            return w0 + u * (w1 - w0), d0 + u * (d1 - d0)
    return BUNDLE_STATIONS[-1][1:]


def bundle():
    web, cord = M['web'], material('cord', CORD, roughness=0.95)
    path = shelob.through(BUNDLE)
    up = V(0, 0, 1)
    rings = shelob.limb_rings(path, BUNDLE_STATIONS, up, ROUND)
    shelob.shell('bundle', rings, [web, cord], lambda band, _: BUNDLE_BANDS[min(max(band, 0), len(BUNDLE_BANDS) - 1)],
                 start=path(0) + 0.03 * (path(0) - path(0.05)).normalized(),
                 end=path(1) + 0.03 * (path(1) - path(0.95)).normalized())
    k, turns, phase = WINDING
    winding = []
    for i in range(k):
        t = 0.04 + 0.9 * i / (k - 1)
        axis = shelob.axis_of(path, t)
        side = axis.cross(up).normalized()
        w, d = girth(t)
        a = math.radians(phase + 360 * turns * t)
        p = path(t) + (w + 0.008) * math.sin(a) * side + (d + 0.008) * math.cos(a) * up
        winding.append(V(p.x, p.y, max(p.z, CORD_RADIUS + 0.002)))
    bent_tube('bundle-cord', winding, [CORD_RADIUS] * k, cord, n=3)


def head():
    skin = material('skin', SKIN, roughness=0.7)
    hair = material('hair', HAIR, roughness=0.85)
    lump('frodo-hair', HEAD + V(-0.014, 0, -0.008), (0.064, 0.07, 0.06), hair, seed=5, rough=0.14, subdivisions=1)
    lump('frodo-face', HEAD + V(0.008, 0, 0.012), (0.056, 0.058, 0.054), skin, seed=3, rough=0.04, subdivisions=1)
    nose = HEAD + V(0.014, 0, 0.06)
    cone('frodo-nose', nose, nose + V(0.006, 0, 0.018), 0.011, skin, n=3, back=None)


def main():
    rig = shelob.build(gear=gear.web)
    posed(rig)
    unbound()
    lit()
    bundle()
    head()
    finish('shelob-3', budget=LARGE_BOOK_BUDGET)


if __name__ == '__main__':
    main()
