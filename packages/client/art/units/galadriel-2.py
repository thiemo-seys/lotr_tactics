import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import GEAR_BUDGET, V, cone, finish, loft, material, part

galadriel = importlib.import_module('galadriel')
M = galadriel.M

GOLD = 0xE6CF86


CIRCLET = [(0.126, 0.004, 1.446), (0.101, 0.099, 1.438), (0.0, 0.132, 1.434), (-0.101, 0.099, 1.438),
           (-0.126, 0.004, 1.446), (-0.105, -0.109, 1.446), (0.0, -0.122, 1.458), (0.105, -0.109, 1.446)]
CIRCLET_DEPTH = 0.022
LEAF_OUTLINE = [(0.0, 0.0), (0.28, 1.0), (0.66, 0.82), (1.0, 0.0), (0.66, -0.82), (0.28, -1.0)]
LEAF_RIB = [(0.28, 0.0), (0.66, 0.0)]
LEAF_FACES = [(0, 1, 6), (1, 2, 7), (1, 7, 6), (2, 3, 7), (3, 4, 7), (4, 5, 6), (4, 6, 7), (5, 0, 6)]
LEAF = (0.074, 0.025, 0.36)


def circlet():
    M['gold'] = material('gold', GOLD, roughness=0.45, metallic=0.1)
    lower = [V(*p) for p in CIRCLET]
    upper = [p + V(0, 0, CIRCLET_DEPTH) for p in lower]
    verts, faces, _ = loft([lower, upper])
    part('circlet', verts, faces, M['gold'], inside=lambda c: V(0, 0.004, c.z))

    for k, foot in enumerate(upper):
        out = V(foot.x, foot.y - 0.004, 0).normalized()
        length, half, lean = LEAF
        if k == 6:
            length *= 1.3
        rise = (V(0, 0, 1) + lean * out).normalized()
        across = rise.cross(out).normalized()
        base = foot - V(0, 0, 0.01)
        verts = [base + a * length * rise + b * half * across for a, b in LEAF_OUTLINE]
        verts += [base + a * length * rise + 0.007 * out for a, _ in LEAF_RIB]
        part(f'leaf-{k}', verts, LEAF_FACES, M['gold'], outward=out)

    for k, (a, b) in enumerate(zip(upper, upper[1:] + upper[:1])):
        at = a.lerp(b, 0.5) - V(0, 0, 0.5 * CIRCLET_DEPTH)
        out = V(at.x, at.y - 0.004, 0).normalized()
        cone(f'flower-{k}', at, at + 0.012 * out, 0.019, M['gold'], n=5, phase=90, back=None)
    at = upper[6] - V(0, 0, 0.5 * CIRCLET_DEPTH) + V(0, -0.004, 0)
    cone('flower-front', at, at + V(0, -0.02, 0.004), 0.028, M['gold'], n=5, phase=90, back=None)


def main():
    rig = galadriel.build(circlet=circlet)
    finish('galadriel-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
