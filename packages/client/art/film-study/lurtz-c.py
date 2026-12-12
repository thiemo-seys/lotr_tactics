"""Lurtz, design c of the film-look study: Newly bred (README.md, designs.json).

Design a (lurtz-a.py), the bald Uruk-hai with the White Hand painted across his face, smeared with
the mud of the pits he was bred in: patches of it on his skull, his bare arms, his chest plate and his
legs. He stands square, his head thrown back in a roar, his mouth wide on its teeth, and holds his
great black bow across his chest, strung but not drawn, his left fist on the grip and his right on
the upper limb by his shoulder. The team colour stays on his cape and his war-kilt.

It imports design a and changes his stance, head, bow and arms. With the bow no longer drawn he has
no string or arrow bones: he is rigged with the 16, and shoots from rest (`shot` without `drawn`,
which names no muzzle for the viewer's arrow); his cast lifts the bow high over his head (`staff`),
since the heavy cast `shot` is loosed from the draw he no longer stands at.

    blender --background --factory-startup --python-exit-code 1 --python lurtz-c.py -- <out.glb>
"""

import importlib
import math
import os
import random
import sys

import bpy

sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from clips import fit
from kit import V, bone, finish, lean, loft, material, part, tube
from rig import hold, joint

A = importlib.import_module('lurtz-a')
M = A.M
h = A.h

MUD = 0x6A5A44

A.HIPS_YAW, A.TWIST, A.LEAN = 0, 0, -4
A.LEGS = {
    'right': (V(-0.1, 0.01, A.HIP_Z), V(-0.2, 0.05, 0.1), -18),
    'left': (V(0.1, -0.01, A.HIP_Z), V(0.2, -0.05, 0.1), 16),
}
A.QUIVER_FOOT, A.QUIVER_TOP = V(0.06, 0.3, 0.62), V(-0.11, 0.272, 1.08)

HEAD_PITCH = 16

BOW_GRIP = V(0.0, -0.4, 0.82)
BOW_UP = V(-0.86, 0.0, 0.5).normalized()
BOW_FACE = V(0.5, -0.12, 0.86).normalized()
BOW_RADIUS = 1.1
BOW_TIPS = 34
STAVE = [(d * BOW_TIPS / 48, t, w) for d, t, w in A.STAVE]
RIGHT_GRIP = 18


def on_arc(degrees):
    """The point of the stave's middle line that many degrees round the arc from the grip (towards
    the upper tip when positive), and the direction out of the arc there (the bow's back)."""
    a = math.radians(degrees)
    out = math.sin(a) * BOW_UP + math.cos(a) * BOW_FACE
    return BOW_GRIP - BOW_RADIUS * BOW_FACE + BOW_RADIUS * out, out


def slung_bow():
    """The bow, in his left fist, held across his chest, with its string straight between its tips."""
    side = BOW_FACE.cross(BOW_UP)
    with bone('hand_l'):
        rings = []
        for degrees, t, w in STAVE[1:-1]:
            p, out = on_arc(degrees)
            rings.append([p + 0.7 * t * out, p + w * side, p - t * out, p - w * side])
        verts, faces, bands = loft(rings)
        grip_band = len(rings) // 2 - 1
        face_mats = [2 if b == grip_band else 3 if abs(b - grip_band) == 1 else (1 if k % 4 in (0, 3) else 0)
                     for k, b in enumerate(bands)]
        for (degrees, _, _), first in ((STAVE[0], 0), (STAVE[-1], 4 * (len(rings) - 1))):
            verts.append(on_arc(degrees)[0])
            faces += [(first + i, first + (i + 1) % 4, len(verts) - 1) for i in range(4)]
            face_mats += [1, 0, 0, 1]
        path = [on_arc(d)[0] for d, _, _ in STAVE]
        part('bow', verts, faces, [M['bow'], M['bow_back'], M['leather'], M['trim']], face_mats,
             inside=A.nearest_on_polyline(path))
        ends = [on_arc(d)[0] - 0.012 * on_arc(d)[1] for d in (STAVE[1][0], STAVE[-2][0])]
        tube('string', ends[0], ends[1], [(0, 0.008), (1, 0.008)], M['feather'], n=3)
    top = on_arc(STAVE[-1][0])[0]
    hold('l', BOW_GRIP, top, BOW_GRIP + BOW_FACE)


def held_arms():
    """His left fist on the grip, his right on the upper limb by his shoulder, his elbows out."""
    left, right = A.posed(A.SHOULDER), A.posed(V(-A.SHOULDER.x, A.SHOULDER.y, A.SHOULDER.z))
    up = BOW_UP
    A.arm('left', left, BOW_GRIP + V(0, 0.01, 0), left + V(0.3, -0.05, -0.2), up, 'leather')
    fist, _ = on_arc(RIGHT_GRIP)
    A.arm('right', right, fist + V(0, 0.01, 0), right + V(-0.3, 0.05, -0.25), up, 'iron')


def roaring():
    """Design a's face with its mouth thrown wide on its teeth."""
    painted()
    mouth = bpy.data.objects['mouth']
    bpy.data.objects.remove(mouth)
    skull = bpy.data.objects['skull'].data
    tris = A.triangles([v.co for v in skull.vertices], [tuple(p.vertices) for p in skull.polygons])

    def on(x, z, lift):
        p = h(x, 0, z)
        return V(p.x, A.frontmost(tris, p.x, p.z) - lift, p.z)

    outline = [(0.11, 0.05), (0.05, 0.088), (-0.05, 0.088), (-0.11, 0.05), (-0.06, 0.012), (0.06, 0.012)]
    verts = [on(x, z, 0.012) for x, z in outline]
    part('mouth', verts, [(0, 1, 5), (1, 2, 4, 5), (2, 3, 4)], M['jerkin'], outward=V(0, -1, 0))
    teeth = [(0.06, 0.084, 0.06), (0.02, 0.087, 0.066), (-0.02, 0.087, 0.066), (-0.06, 0.084, 0.06),
             (0.075, 0.03, 0.06), (0.03, 0.014, 0.04), (-0.03, 0.014, 0.04), (-0.075, 0.03, 0.06)]
    verts, faces = [], []
    for x, root, tip in teeth:
        n = len(verts)
        verts += [on(x - 0.016, root, 0.016), on(x + 0.016, root, 0.016), on(x, tip, 0.016)]
        faces.append((n, n + 1, n + 2))
    part('teeth', verts, faces, M['bone'], outward=V(0, -1, 0))


painted = A.features


def thrown_back_head():
    """Design a's head, square to his body rather than turned down an arrow, and thrown back."""
    before = set(bpy.context.scene.objects)
    with bone('head'):
        roaring()
    joint('neck', A.HEAD + V(0, 0.03, 0.08))
    joint('crown', h(*A.TOP))
    lean([o for o in bpy.context.scene.objects if o not in before], A.HEAD + V(0, 0.03, 0.08), -HEAD_PITCH)


SMEARED = {
    'boot-left': (1.0, None), 'boot-right': (1.0, None), 'shin-left': (1.0, None), 'shin-right': (1.0, None),
    'thigh-left': (0.5, None), 'thigh-right': (0.5, None),
    'fist-left': (1.0, None), 'fist-right': (1.0, None), 'forearm-left': (0.9, None), 'forearm-right': (0.9, None),
    'upper-arm-left': (0.5, None), 'upper-arm-right': (0.5, None),
    'chest-plate': (0.7, ('below', 0.8)), 'neck': (0.6, None),
    'skull': (0.85, ('above', 1.3)), 'brow': (0.3, None), 'skirt': (0.4, None),
}


def smear():
    mud = M['mud']
    pick = random.Random(7)
    for name, (share, where) in SMEARED.items():
        obj = bpy.data.objects[name]
        obj.data.materials.append(mud)
        index = len(obj.data.materials) - 1
        for poly in obj.data.polygons:
            if obj.data.materials[poly.material_index].name in ('white', 'trim', 'eyes', 'team'):
                continue
            z = poly.center.z
            if where and ((where[0] == 'below' and z > where[1]) or (where[0] == 'above' and z < where[1])):
                continue
            if pick.random() < share:
                poly.material_index = index


CLIPS = fit({
    'idle': ('ready', {'hand': 'l', 'seconds': 2.0, 'crouch': 0.06}),
    'move': ('run', {'hand': 'l', 'seconds': 0.43, 'heavy': 0.7, 'stride': 0.3, 'lift': 0.25, 'lean': 6.0,
                     'carry': 'steady'}),
    'attack': ('shot', {}),
    'cast': ('staff', {'hand': 'l'}),
    'stun': ('dazed', {'hand': 'l', 'low': 0.8, 'droop': 0.5}),
    'death': ('knees', {'hand': 'l', 'dropped': True}),
    'victory': ('raise', {'hand': 'l', 'out': 0.4}),
}, between=True)


def main():
    A.head = thrown_back_head
    A.bow = slung_bow
    A.arms = held_arms
    A.CLIPS, A.BONES = CLIPS, {}
    make = A.make_materials

    def materials():
        make()
        M['mud'] = material('mud', MUD, roughness=0.95)

    A.make_materials = materials
    rig = A.build()
    smear()
    finish('lurtz', budget=800, rig=rig)


if __name__ == '__main__':
    main()
