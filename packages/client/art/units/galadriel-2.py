import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import GEAR_BUDGET, V, cone, finish, loft, material, part

galadriel = importlib.import_module('galadriel')
M = galadriel.M

GOLD = 0xE6CF86

CIRCLET_LINE = [(0, 40), (45, 35), (90, 36), (135, 26), (180, 22)]
N_CIRCLET = 16
CIRCLET_LIFT = 0.005
CIRCLET_DEPTH = 0.02
CIRCLET_LEAN = 0.004
LEAF_OUTLINE = [(0.0, 0.0), (0.28, 1.0), (0.66, 0.82), (1.0, 0.0), (0.66, -0.82), (0.28, -1.0)]
LEAF_RIB = [(0.28, 0.0), (0.66, 0.0)]
LEAF_FACES = [(0, 1, 6), (1, 2, 7), (1, 7, 6), (2, 3, 7), (3, 4, 7), (4, 5, 6), (4, 6, 7), (5, 0, 6)]
LEAF = (0.07, 0.024, 0.36)
FRONT_LEAF = 1.3
FLOWER = (0.012, 0.018)
FRONT_FLOWER = (0.02, 0.026)


def circlet_ring(shell):
    lower = []
    for k in range(N_CIRCLET):
        phi = 360 * k / N_CIRCLET
        phi = phi if phi <= 180 else phi - 360
        lower.append(shell.out(phi, galadriel.line_at(CIRCLET_LINE, phi), CIRCLET_LIFT))
    outs = [V(p.x, p.y - galadriel.HEAD_CENTRE.y, 0).normalized() for p in lower]
    upper = [p + V(0, 0, CIRCLET_DEPTH) - CIRCLET_LEAN * out for p, out in zip(lower, outs)]
    return lower, upper, outs


def leaf(name, foot, out, length):
    _, half, lean = LEAF
    rise = (V(0, 0, 1) + lean * out).normalized()
    across = rise.cross(out).normalized()
    base = foot - V(0, 0, 0.01)
    verts = [base + a * length * rise + b * half * across for a, b in LEAF_OUTLINE]
    verts += [base + a * length * rise + 0.007 * out for a, _ in LEAF_RIB]
    part(name, verts, LEAF_FACES, M['gold'], outward=out)


def circlet():
    M['gold'] = material('gold', GOLD, roughness=0.45, metallic=0.1)
    shell = galadriel.Shell(*galadriel.merged(galadriel.CAP['skull'], galadriel.CAP['hair']), galadriel.HEAD_CENTRE)
    lower, upper, outs = circlet_ring(shell)
    verts, faces, _ = loft([lower, upper])
    part('circlet', verts, faces, M['gold'], inside=lambda c: V(0, galadriel.HEAD_CENTRE.y, c.z))
    for k in range(0, N_CIRCLET, 2):
        length = LEAF[0] * (FRONT_LEAF if k == 0 else 1.0)
        leaf(f'leaf-{k}', upper[k], outs[k], length)
    for k in range(1, N_CIRCLET, 2):
        at = lower[k].lerp(upper[k], 0.5)
        size, radius = FLOWER
        cone(f'flower-{k}', at, at + size * outs[k], radius, M['gold'], n=5, phase=90, back=None)
    at = lower[0].lerp(upper[0], 0.5) - 0.004 * outs[0]
    size, radius = FRONT_FLOWER
    cone('flower-front', at, at + size * outs[0] + V(0, 0, 0.004), radius, M['gold'], n=5, phase=90, back=None)


def main():
    rig = galadriel.build(circlet=circlet)
    finish('galadriel-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
