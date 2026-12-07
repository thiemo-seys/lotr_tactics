"""Shelob at the mouth of Torech Ungol: her 3★ model, the book moment (docs/viewer-spec.md section 4,
"Star levels").

The same spider as shelob.py, with the web and the leavings of her prey of her 2★ model (shelob-2.py),
rearing over a bundle bound in her cords as Sam found her over Frodo: "there was Shelob ... and
there before her lay ... his master", bound "from ankle to shoulder" (The Two Towers, IV 10). She stands
on her hind legs, her first two pairs raised before her, her fangs spread over the bundle, which lies
across the front of her hex, grey and wound with darker cords; her eyes are lit brighter than at 1★ and
2★.

This script builds the 2★ model (shelob.build() with shelob-2.web()), poses it on her rig as she rears,
each part moved with the bone it is bound to, then makes the bundle and finishes static,
without her rig (kit.unbound()), as the book models are.

    blender --background --factory-startup --python-exit-code 1 --python shelob-3.py [-- <out.glb>]

Coordinates are Blender's: z up, the model faces -Y, so her right is at -X.
"""

import importlib
import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import LARGE_BOOK_BUDGET, V, bent_tube, finish, linear, material, unbound  # noqa: E402

shelob = importlib.import_module('shelob')  # the 1★ model
gear = importlib.import_module('shelob-2')  # her 2★ model, for the web
M = shelob.M

CORD = 0x5F5B53  # the cords binding the bundle, darker than the web
EYES_LIT = 3.0  # her eyes' glow, brighter than at 1★ and 2★ (1.1)

# Her pose, rearing as she does in her victory (shelob.victory()), her fangs spread wide over the bundle.
POSE = shelob.fangs_open({'body': (-22, 0, 0), 'body_at': (0, 0, 0.22), 'abdomen': (10, 0, 0),
                          'sting': (8, 0, 0)}, 30, -16)
POSE = shelob.legs_set(POSE, shelob.FORE, claw=(-0.08, -0.02, 0.7), foot=(-110, 0, 0))
POSE = shelob.legs_set(POSE, shelob.both(2), claw=(-0.05, 0.02, 0.24), foot=(-35, 0, 0))
for _side, _s in shelob.SIDES:
    POSE[('knee', 1, _side)] = (-_s * 0.15, 0.1, 1)

# The bundle, lying across the front of her hex under her fangs: the line it lies along, from its
# feet on her left to its head on her right, and its radius there.
BUNDLE = [V(0.3, -0.44, 0.075), V(0.2, -0.47, 0.095), V(0.08, -0.49, 0.11), V(-0.04, -0.49, 0.11),
          V(-0.14, -0.48, 0.1), V(-0.22, -0.46, 0.085), V(-0.3, -0.43, 0.08)]
BUNDLE_RADII = [0.05, 0.085, 0.105, 0.1, 0.085, 0.07, 0.075]
BUNDLE_BANDS = [1, 0, 1, 0, 1, 0]  # its bands from its feet: the cords (1) and the web between (0)


def posed(rig):
    """Moves every part with the bone it is bound to, into POSE."""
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
    """Her eyes lit brighter (the material is hers alone)."""
    bsdf = M['eyes'].node_tree.nodes['Principled BSDF']
    bsdf.inputs['Emission Strength'].default_value = EYES_LIT
    bsdf.inputs['Emission Color'].default_value = linear(shelob.EYE)


def bundle():
    """The bundle bound in her cords, under her fangs."""
    web, cord = M['web'], material('cord', CORD, roughness=0.95)
    bent_tube('bundle', BUNDLE, BUNDLE_RADII, [web, cord], band_mats=BUNDLE_BANDS, n=6,
              start=BUNDLE[0] + 0.03 * (BUNDLE[0] - BUNDLE[1]).normalized(),
              end=BUNDLE[-1] + 0.05 * (BUNDLE[-1] - BUNDLE[-2]).normalized())


def main():
    rig = shelob.build(gear=gear.web)
    posed(rig)
    unbound()
    lit()
    bundle()
    finish('shelob-3', budget=LARGE_BOOK_BUDGET)


if __name__ == '__main__':
    main()
