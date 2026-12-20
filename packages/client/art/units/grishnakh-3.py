import importlib
import math
import os
import sys

import bpy
from mathutils import Matrix
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import BOOK_BUDGET, V, bent_tube, box, cone, finish, loft, lump, material, part, tube, unbound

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


BELT_KNIVES = [('knife', 118, V(-0.75, 0.0, 1.0), 0.3), ('dagger', 62, V(0.75, 0.0, 1.0), 0.22)]
BELT_Z = 0.49


def belt_tree():
    verts, faces, _ = loft([grishnakh.body_ring(*level) for level in grishnakh.BELT])
    return BVHTree.FromPolygons(verts, faces)


def belt_knives():
    make_materials()
    tree = belt_tree()
    for name, degrees, hilt, length in BELT_KNIVES:
        at, out = grishnakh.lay(tree, V(0, 0.03, BELT_Z), grishnakh.around(degrees))
        up = (hilt - hilt.dot(out) * out).normalized()
        mouth = at + 0.03 * out
        low = mouth - length * up + 0.03 * out
        side = (drawn_out(at + 0.1 * out) - drawn_out(at)).normalized()
        mouth, low = drawn_out(mouth), drawn_out(low)
        low = mouth + length * (low - mouth).normalized()
        sheathed(name, mouth, low, side)


def sheathed(name, mouth, low, out):
    along = (mouth - low).normalized()
    side = along.cross(out).normalized()
    bent_tube(f'{name}-sheath', [mouth, low], [(0.034, 0.015), (0.022, 0.011)], M['boots'], n=4, phase=45,
              side=side, start='cap', end=low - 0.04 * along)
    cone(f'{name}-chape', low + 0.016 * along, low - 0.044 * along, 0.026, M['trim'], n=4, phase=45, back=None)
    tube(f'{name}-throat', mouth - 0.03 * along, mouth, [(0, 0.038), (1, 0.038)], M['trim'], n=4, phase=45)
    guard = mouth + 0.012 * along
    bent_tube(f'{name}-guard', [guard + 0.05 * side + 0.012 * along, guard, guard - 0.05 * side + 0.012 * along],
              [0.011, 0.016, 0.011], M['trim'], n=4, phase=45, side=out, start='cap', end='cap')
    top = guard + 0.012 * along + 0.13 * along
    tube(f'{name}-grip', guard, top, [(0, 0.022), (1, 0.022)], M['leather'], n=5)
    cone(f'{name}-pommel', top - 0.01 * along, top + 0.045 * along, 0.03, M['trim'], n=5, back=top - 0.03 * along)


BUNDLE = [
    (-0.13, 0.072, 0.058, 0.0),
    (-0.05, 0.088, 0.071, 0.004),
    (0.06, 0.085, 0.069, 0.008),
    (0.17, 0.061, 0.05, 0.0),
    (0.26, 0.042, 0.036, -0.006),
]
BUNDLE_SIDES = 8
HEAD_AT, HEAD_RADII = V(0, -0.232, 0.05), (0.104, 0.1, 0.098)
CURLS = [(V(0, -0.23, 0.105), (0.09, 0.08, 0.07)), (V(0.062, -0.205, 0.08), (0.062, 0.07, 0.066)),
         (V(-0.062, -0.205, 0.08), (0.062, 0.07, 0.066))]
HOOD_AT, HOOD_RADII = V(0, -0.15, 0.062), (0.09, 0.062, 0.05)
ROPES = [(-0.035, 0.012), (0.225, 0.008)]
FOOT_AT = V(0.036, 0.29, -0.05)
FOOT_HALF = (0.074, 0.034, 0.02)
CAPTIVE_SCALE = 1.2

CAPTIVES = [
    ('merry', 'chestnut', V(-0.31, 0.0, 0.5), 190, 18, -24),
    ('pippin', 'straw', V(0.33, 0.06, 0.5), 190, -18, -24),
]


def captive_frame(centre, yaw, roll, pitch):
    return (Matrix.Translation(centre) @ Matrix.Rotation(math.radians(yaw), 4, 'Z')
            @ Matrix.Rotation(math.radians(roll), 4, 'Y') @ Matrix.Rotation(math.radians(pitch), 4, 'X')
            @ Matrix.Scale(CAPTIVE_SCALE, 4))


def bundle_ring(y, a, b, cz, fold=0.0):
    ring = []
    for i in range(BUNDLE_SIDES):
        t = math.tau * i / BUNDLE_SIDES
        k = 1 + (fold if i % 2 else 0.0)
        ring.append(V(k * a * math.cos(t), y, cz + k * b * math.sin(t)))
    return ring


def captive(name, hair, frame, seed):
    before = set(bpy.context.scene.objects)
    rings = [bundle_ring(y, a, b, cz, 0.08 if 0 < k < len(BUNDLE) - 1 else 0.0)
             for k, (y, a, b, cz) in enumerate(BUNDLE)]
    verts, faces, _ = loft(rings)
    n = BUNDLE_SIDES
    faces += [tuple(range(n)), tuple(range(len(verts) - n, len(verts)))]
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
        at = V(s * FOOT_AT.x, FOOT_AT.y, FOOT_AT.z)
        box(f'{name}-foot-{s}', at, [V(0, 0.25, -1), V(1, 0, 0), V(0, 1, 0.25)], FOOT_HALF, M['hobbit'], 1.3)
    for obj in new_objects(before):
        obj.data.transform(frame)


HAND_AT = V(0.0, 0.215, 0.02)
POLE = V(0.15, 0.35, -0.1)


def carry():
    for (name, hair, centre, yaw, roll, pitch), side, sign, seed in zip(CAPTIVES, ('right', 'left'), (-1, 1), (7, 11)):
        frame = captive_frame(centre, yaw, roll, pitch)
        captive(name, hair, frame, seed)
        hand = frame @ HAND_AT
        along = frame.to_3x3().normalized() @ V(0, 1, 0)
        shoulder = grishnakh.shoulder_at(sign)
        grishnakh.arm(side, shoulder, hand, shoulder + V(sign * POLE.x, POLE.y, POLE.z), along)


def main():
    grishnakh.build(hands=carry, belt=belt_knives)
    unbound()
    finish('grishnakh-3', budget=BOOK_BUDGET)


if __name__ == '__main__':
    main()
