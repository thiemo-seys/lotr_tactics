"""Gothmog, design b of the film-look study: Mounted on a warg (README.md, designs.json).

Design a's Gothmog (gothmog-a.py), hunched, his pale head swollen with growths, his left eye sagging,
in black iron with spiked pauldrons, riding Sharku's warg (../units/sharku.py, imported as it is): he
crouches forward over its withers as Sharku does, his hooked blade raised in his right hand and the
rein in the claw of his withered left. The war-banner of Morgul, which a Captain carries, rides in a
socket behind the saddle, standing up behind him at his left. The team colour is the banner, his
ragged mantle (Sharku's cloak), the warg's saddle-cloth and the rag at its throat. Like Dáin's boar,
a mount clashes with his Captain class.

He is rigged as Sharku is: the warg's bones and his on one armature, with Sharku's mounted clips
(the banner, socketed on the warg's back, rides `mount_body`).

    blender --background --factory-startup --python-exit-code 1 --python gothmog-b.py -- <out.glb>
"""

import importlib
import os
import sys

import bpy

sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), os.path.join(HERE, '..', 'units'), HERE]  # the kit, Sharku, design a
from kit import MOUNTED_BUDGET, V, bone, box, finish, lean, loft, part, reset, segment, tube, wind  # noqa: E402
from kit import ellipse  # noqa: E402
from mathutils import Vector  # noqa: E402
from rig import Rig, hold, joint  # noqa: E402

A = importlib.import_module('gothmog-a')
sharku = importlib.import_module('sharku')
M = A.M
S = sharku.M

# Gothmog's head on the hunched rider, out in front of his shoulders where Sharku's goes, tipped back so
# his face shows.
A.HEAD = sharku.head_origin() + V(0, -0.01, -0.02)
A.HEAD_SCALE = 1.08
HEAD_PITCH = 12

# His spiked pauldrons on the rider's narrower shoulders, built upright and hunched with his body.
A.SHOULDERS = {s: V(s * 0.215, 0.07, 0.975) for s in (-1, 1)}

# The hooked blade raised in his right fist, as Sharku raises his.
A.R_FIST = V(-0.4, -0.2, 1.15)
A.HAFT = V(-0.2, 0.05, 1.0).normalized()

# The war-banner in a socket behind the saddle, at his left, its foot in the warg's back: its cloth and
# moon at the heights design a has them, on a shorter pole.
FOOT_Z = 0.5
A.POLE_FOOT = V(0.17, 0.27, FOOT_Z)
A.POLE_TOP = 1.9 - FOOT_Z
A.BAR = 1.82 - FOOT_Z
A.FLAG_Y = A.POLE_FOOT.y - 0.03


def legs():
    """Sharku's legs astride the warg (sharku.legs()), in black iron greaves to the knee."""
    for s in (-1, 1):
        flip = V(s, 1, 1)
        side = 'l' if s > 0 else 'r'
        hip, knee, ankle = (Vector(p * flip) for p in (sharku.HIP, sharku.KNEE, sharku.ANKLE))
        with bone(f'thigh_{side}'):
            tube(f'thigh-{s}', hip, knee, [(-0.1, 0.08), (1.1, 0.064)], M['cloth'])
        with bone(f'shin_{side}'):
            tube(f'greave-{s}', knee, ankle, [(-0.1, 0.06), (1.15, 0.052)], M['iron'])
            # An iron cop over the knee that ends in a spike, as on foot.
            out = V(s * 0.6, -1, 0.1).normalized()
            base = segment(knee, knee + out, [(0, 0.06)], 4, 45)[0]
            part(f'knee-{s}', base + [knee + 0.12 * out], [(i, (i + 1) % 4, 4) for i in range(4)], M['iron'],
                 inside=knee)
        axes = [V(s * 0.1, -1, -0.35), V(1, 0, 0), V(0, 0, 1)]
        heel = ankle + V(0, -0.05, -0.03)
        with bone(f'foot_{side}'):
            box(f'foot-{s}', heel, axes, (0.085, 0.045, 0.042), M['boots'], 0.75)
        joint(f'hip_{side}', hip)
        joint(f'knee_{side}', knee)
        joint(f'ankle_{side}', ankle)
        joint(f'toe_{side}', heel + 0.085 * Vector(axes[0]).normalized())


def torso():
    """Sharku's body in the saddle (sharku.torso()), in a cuirass of black iron over the breeches."""
    mats = [M['cloth'], M['leather'], M['iron'], M['skin']]

    def inside(c):
        return V(0, 0.05, min(max(c.z, 0.66), 1.06))

    rings = [ellipse(0, cy, z, rx, ry, 8, 22.5) for z, rx, ry, cy in sharku.TORSO]
    verts, faces, bands = loft(rings)
    with bone('hips'):
        part('breeches', verts, wind(verts, faces, inside=inside), mats, [sharku.TORSO_BANDS[b] for b in bands])
    rings = [ellipse(0, cy, z, rx * 1.1, ry * 1.05, 8, 22.5) for z, rx, ry, cy in sharku.CHEST]
    verts, faces, bands = loft(rings)
    faces = wind(verts, faces, inside=inside)
    top = tuple(range(len(verts) - 8, len(verts)))  # the top of the neck
    faces += wind(verts, [top], outward=V(0, 0, 1))
    with bone('spine'):
        part('cuirass', verts, faces, mats, [2] * len(bands) + [3])
    joint('pelvis', sharku.PIVOT)
    joint('waist', V(0, sharku.PELVIS_Y, 0.76))
    joint('neck', V(0, 0.04, 1.08))


def head():
    before = set(bpy.context.scene.objects)
    with bone('head'):
        A.features()
    joint('crown', A.h(*A.TOP))
    lean([o for o in bpy.context.scene.objects if o not in before], A.h(0, 0.04, 0.04), -HEAD_PITCH)


def arms(mount):
    left, right = sharku.hunched(V(0.2, 0.07, 0.99)), sharku.hunched(V(-0.2, 0.07, 0.99))
    # The hooked blade raised, the elbow out to his right and down.
    with bone('hand_r'):
        A.blade()
    A.arm('right', right, A.R_FIST, right + V(-0.3, 0.1, -0.15), A.HAFT)
    out = A.cleaver_out()
    top = A.R_FIST + A.HOOK_TOP[0] * out + A.HOOK_TOP[1] * A.HAFT
    hold('r', A.R_FIST, top, top + 0.1 * out)
    # The withered rein hand low over the warg's withers, the elbow out to his left.
    fist = sharku.REIN_FIST
    A.arm('left', left, fist, left + V(0.3, 0.1, -0.2), V(0, -0.3, 1), withered=True)
    # The rein, from his claw over the ruff to the rag round the warg's throat, as Sharku's.
    width = V(0, 0, 0.013)
    held = fist + V(0, -0.04, 0)
    path = [held, (fist + mount.knot) / 2 + V(0, 0, 0.03), mount.knot]
    verts = [p + width for p in path] + [p - width for p in path]
    with bone('mount_neck', follows=lambda p: 'hand_l' if (p - held).length < 0.02 else None):
        part('rein', verts, [(0, 1, 4, 3), (1, 2, 5, 4)], M['leather'], outward=V(1, 0, 0))
    sharku.rein_ring(mount.knot)


def build():
    reset()
    A.make_materials()
    sharku.make_materials()  # the warg's own; those of the same name are design a's
    mount = sharku.warg()
    legs()
    before = set(bpy.context.scene.objects)
    torso()
    sharku.cloak()  # his ragged mantle, in the team colour
    for s in (-1, 1):
        A.pauldron(s)
    sharku.hunch([o for o in bpy.context.scene.objects if o not in before])
    head()
    arms(mount)
    with bone('mount_body'):
        A.standard()
    return Rig(kind='mounted', mount=mount.rig, clips=sharku.CLIPS)


# Left out to keep to the mounted budget (1,200 triangles; with them he is 1,357): the trim rims and the
# spikes of his pauldrons, his elbow cops, the spikes of his knee cops, the two knobs on his crown, the moon on the back of the banner and the spikes of its cross-bar, and of the
# warg's, the shaggy fringe under its belly and the ring on its throat-rag.
LEFT_OUT = ['pauldron-rim--1', 'pauldron-rim-1', 'spike-up--1', 'spike-out--1', 'spike-up-1', 'spike-out-1',
            'elbow-right', 'elbow-left', 'knee--1', 'knee-1', 'growth-2', 'growth-3', 'moon-back',
            'moon-face-back-0', 'moon-face-back-1', 'moon-face-back-2', 'moon-face-back-3', 'bar-spike-0',
            'bar-spike-1', 'warg-fringe', 'rein-ring']


def main():
    rig = build()
    for name in LEFT_OUT:
        bpy.data.objects.remove(bpy.data.objects[name])
    finish('gothmog', budget=MOUNTED_BUDGET, rig=rig)


if __name__ == '__main__':
    main()
