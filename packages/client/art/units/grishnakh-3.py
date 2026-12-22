import importlib
import math
import os
import sys

import bpy
from mathutils import Matrix
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from book import stance
from kit import BOOK_BUDGET, V, bent_tube, bone, box, finish, loft, lump, material, part, tube
from rig import hold, joint

grishnakh = importlib.import_module('grishnakh')
M = grishnakh.M

CLOAK = 0x87927F
HOBBIT = 0xE2AF8A
CHESTNUT = 0x8A522E
STRAW = 0xD4B776
ROPE = 0xB3A685


def make_materials():
    M.update(
        cloak=material('cloak', CLOAK, roughness=0.9),
        hobbit=material('hobbit', HOBBIT, roughness=0.85),
        chestnut=material('chestnut', CHESTNUT, roughness=0.9),
        straw=material('straw', STRAW, roughness=0.9),
        rope=material('rope', ROPE, roughness=0.95),
    )


def new_objects(before):
    return [o for o in bpy.context.scene.objects if o not in before]


def drawn_out(p):
    return grishnakh.lanky(grishnakh.hunched(p))


KNIFE = [(0.0, 0.034, 0.024, 0.011), (0.12, 0.04, 0.02, 0.011), (0.28, 0.038, 0.022, 0.01),
         (0.37, 0.026, 0.007, 0.008)]
DAGGER = [(0.0, 0.028, 0.02, 0.01), (0.12, 0.03, 0.018, 0.009), (0.225, 0.016, 0.009, 0.006)]
BLADES = {
    'knife': ('right', KNIFE, grishnakh.KNIFE_TIP, 0.0),
    'dagger': ('left', DAGGER, grishnakh.DAGGER_TIP, grishnakh.DAGGER_CURVE),
}
BELT_KNIVES = [('knife', 118, V(-0.75, 0.0, 1.0), 0.46, (0.066, 0.02), (0.046, 0.015)),
               ('dagger', 62, V(0.75, 0.0, 1.0), 0.29, (0.054, 0.019), (0.034, 0.014))]
BELT_Z = 0.49
SHEATHS = {}


def belt_tree():
    verts, faces, _ = loft([grishnakh.body_ring(*level) for level in grishnakh.BELT])
    return BVHTree.FromPolygons(verts, faces)


def belt_sheaths():
    make_materials()
    tree = belt_tree()
    for name, degrees, hilt, length, wide, narrow in BELT_KNIVES:
        at, out = grishnakh.lay(tree, V(0, 0.03, BELT_Z), grishnakh.around(degrees))
        up = (hilt - hilt.dot(out) * out).normalized()
        mouth = at + 0.03 * out
        low = mouth - length * up + 0.03 * out
        out = (drawn_out(at + 0.1 * out) - drawn_out(at)).normalized()
        mouth, low = drawn_out(mouth), drawn_out(low)
        down = (low - mouth).normalized()
        with bone('hips'):
            sheath(name, mouth, down, length, out, wide, narrow)


def sheath(name, mouth, down, length, out, wide, narrow):
    side = out.cross(down).normalized()
    curve = BLADES[name][3]
    stops = (0.0, 0.5, 1.0) if curve else (0.0, 1.0)
    points = [mouth + t * length * down - curve * (t * length) ** 2 * side for t in stops]
    radii = [tuple(a + t * (b - a) for a, b in zip(wide, narrow)) for t in stops]
    ahead = (points[-1] - points[-2]).normalized()
    bent_tube(f'{name}-sheath', points, radii, M['boots'], n=4, phase=45, side=side, end=points[-1] + 0.03 * ahead)
    ring = wide[0] + 0.006
    tube(f'{name}-throat', mouth - 0.004 * down, mouth + 0.03 * down, [(0, ring), (1, ring)],
         M['trim'], n=4, phase=45, squash=(wide[1] + 0.004) / ring)
    SHEATHS[name] = (mouth, down, side)


def blade(name, root, along, edge):
    side, stations, tip, curve = BLADES[name]
    with bone(name):
        point, toward = grishnakh.blade(f'blade-{side}', root, along, edge, stations, tip, curve)
    joint(f'{name}_root', root)
    joint(f'{name}_tip', point)
    return point, toward


BUNDLE = [
    (-0.13, 0.072, 0.058, 0.0),
    (-0.05, 0.088, 0.071, 0.004),
    (0.06, 0.085, 0.069, 0.008),
    (0.17, 0.061, 0.05, 0.0),
    (0.26, 0.042, 0.036, -0.006),
]
BUNDLE_SIDES = 8
HEAD_AT, HEAD_RADII = V(0, -0.232, 0.05), (0.104, 0.1, 0.098)
CURLS = [(V(0, -0.286, 0.034), (0.104, 0.072, 0.092)), (V(0, -0.24, -0.006), (0.108, 0.094, 0.066))]
EYE_AT, EYE_HALF = V(0.036, -0.222, 0.151), (0.012, 0.017)
HOOD_AT, HOOD_RADII = V(0, -0.15, 0.062), (0.09, 0.062, 0.05)
ROPES = [(-0.035, 0.012), (0.225, 0.008)]
FOOT_AT = V(0.036, 0.29, -0.05)
FOOT_HALF = (0.074, 0.034, 0.02)
CAPTIVE_SCALE = 1.2

CAPTIVES = [
    ('merry', 'chestnut', V(-0.31, 0.0, 0.5), 190, 18, -24),
    ('pippin', 'straw', V(0.33, 0.06, 0.5), 190, -18, -24),
]
SEEDS = {'merry': 7, 'pippin': 11}
SLUNG = {
    'merry': (V(-0.125, 0.365, 0.7), V(0.14, 0.42, -1.0)),
    'pippin': (V(0.125, 0.375, 0.69), V(-0.14, 0.42, -1.0)),
}
OUTWARD = V(0, 1, 0.25)
BONES = {
    'knife': ('hand_r', 'knife_root', 'knife_tip'),
    'dagger': ('hand_l', 'dagger_root', 'dagger_tip'),
    'merry': ('spine', 'merry_hood', 'merry_heels'),
    'pippin': ('spine', 'pippin_hood', 'pippin_heels'),
}


def captive_frame(centre, yaw, roll, pitch):
    return (Matrix.Translation(centre) @ Matrix.Rotation(math.radians(yaw), 4, 'Z')
            @ Matrix.Rotation(math.radians(roll), 4, 'Y') @ Matrix.Rotation(math.radians(pitch), 4, 'X')
            @ Matrix.Scale(CAPTIVE_SCALE, 4))


def slung_frame(centre, down):
    down = down.normalized()
    out = (OUTWARD - OUTWARD.dot(down) * down).normalized()
    turn = Matrix((down.cross(out), down, out)).transposed().to_4x4()
    return Matrix.Translation(centre) @ turn @ Matrix.Scale(CAPTIVE_SCALE, 4)


def bundle_ring(y, a, b, cz, fold=0.0):
    ring = []
    for i in range(BUNDLE_SIDES):
        t = math.tau * i / BUNDLE_SIDES
        k = 1 + (fold if i % 2 else 0.0)
        ring.append(V(k * a * math.cos(t), y, cz + k * b * math.sin(t)))
    return ring


def captive(name, hair, frame):
    before = set(bpy.context.scene.objects)
    with bone(name):
        bundled(name, hair, SEEDS[name])
    joint(f'{name}_hood', HOOD_AT)
    joint(f'{name}_heels', FOOT_AT)
    for obj in new_objects(before):
        obj.data.transform(frame)


def bundled(name, hair, seed):
    rings = [bundle_ring(y, a, b, cz, 0.08 if 0 < k < len(BUNDLE) - 1 else 0.0)
             for k, (y, a, b, cz) in enumerate(BUNDLE)]
    verts, faces, _ = loft(rings)
    n = BUNDLE_SIDES
    faces.append(tuple(range(len(verts) - n, len(verts))))
    part(f'{name}-cloak', verts, faces, M['cloak'], inside=lambda c: V(0, min(max(c.y, -0.1), 0.23), 0))
    for k, (y, lift) in enumerate(ROPES):
        _, a, b, cz = min(BUNDLE, key=lambda r: abs(r[0] - y))
        band = [bundle_ring(y + dy, a + lift + 0.008, b + lift + 0.008, cz) for dy in (-0.013, 0.013)]
        verts, faces, _ = loft(band)
        part(f'{name}-rope-{k}', verts, faces, M['rope'], inside=lambda c, y=y: V(0, y, 0))
    lump(f'{name}-hood', HOOD_AT, HOOD_RADII, M['cloak'], seed + 2, rough=0.12)
    lump(f'{name}-head', HEAD_AT, HEAD_RADII, M['hobbit'], seed, rough=0.05)
    for k, (at, radii) in enumerate(CURLS):
        lump(f'{name}-curls-{k}', at, radii, M[hair], seed + 1 + 3 * k, rough=0.2)
    for s in (-1, 1):
        at, (w, h) = V(s * EYE_AT.x, EYE_AT.y, EYE_AT.z), EYE_HALF
        eye = [at + V(x, y, 0) for x, y in ((-w, -h), (w, -h), (w, h), (-w, h))]
        part(f'{name}-eye-{s}', eye, [(0, 1, 2, 3)], M['eyes'], outward=V(0, 0, 1))
        at = V(s * FOOT_AT.x, FOOT_AT.y, FOOT_AT.z)
        box(f'{name}-foot-{s}', at, [V(0, 0.25, -1), V(1, 0, 0), V(0, 1, 0.25)], FOOT_HALF, M['hobbit'], 1.3)


HAND_AT = V(0.0, 0.215, 0.02)
POLE = V(0.15, 0.35, -0.1)


def carry():
    for (name, hair, centre, yaw, roll, pitch), side, sign in zip(CAPTIVES, ('right', 'left'), (-1, 1)):
        frame = captive_frame(centre, yaw, roll, pitch)
        captive(name, hair, frame)
        hand = frame @ HAND_AT
        along = frame.to_3x3().normalized() @ V(0, 1, 0)
        shoulder = grishnakh.shoulder_at(sign)
        grishnakh.arm(side, shoulder, hand, shoulder + V(sign * POLE.x, POLE.y, POLE.z), along)
    for name in BLADES:
        blade(name, *SHEATHS[name])


def fight():
    for name, hair, *_ in CAPTIVES:
        captive(name, hair, slung_frame(*SLUNG[name]))
    for name, sign, fist, aim, edge in (
        ('knife', -1, grishnakh.R_FIST, grishnakh.R_BLADE, grishnakh.R_EDGE),
        ('dagger', 1, grishnakh.L_FIST, grishnakh.L_BLADE, grishnakh.L_EDGE),
    ):
        side = BLADES[name][0]
        shoulder = grishnakh.shoulder_at(sign)
        pole = shoulder + V(sign * 0.35, 0.15, -0.15)
        grip = grishnakh.arm(side, shoulder, fist, pole, aim.normalized())
        point, toward = blade(name, fist + 0.065 * grip, grip, edge)
        hold(side[0], fist, point, point + 0.1 * toward)


def main():
    moment = stance(lambda: grishnakh.build(hands=carry, belt=belt_sheaths))
    rig = grishnakh.build(hands=fight, belt=belt_sheaths)
    rig.bones.update(BONES)
    finish('grishnakh-3', budget=BOOK_BUDGET, rig=rig.booked(moment))


if __name__ == '__main__':
    main()
