import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import GEAR_BUDGET, V, bone, cone, finish, loft, material, part

balin = importlib.import_module('balin')
M = balin.M

GEM = 0xF4F2EC

GIRDLE = [(0.325, 1.03), (0.34, 1.075), (0.46, 1.075), (0.475, 1.03)]
GEM_FACES = [0, 1, 2, 3, 4, 5, 6, 10, 11]
GEM_AT = 0.4


def girdle():
    M['gem'] = material('gem', GEM, roughness=0.15, emission=GEM, emission_strength=0.4)
    with bone('hips'):
        girdle_parts()


def grown(ring, grow):
    return [V(grow * p.x, grow * p.y, p.z) for p in ring]


def outward(a, b):
    at = (a + b) / 2
    out = V(b.y - a.y, a.x - b.x, 0).normalized()
    return at, out if out.dot(V(at.x, at.y, 0)) > 0 else -out


def girdle_parts():
    rings = [grown(balin.skirt_at(z), grow) for z, grow in GIRDLE]
    verts, faces, _ = loft(rings)
    part('girdle', verts, faces, M['trim'], inside=lambda c: V(0, 0, c.z))

    middle = grown(balin.skirt_at(GEM_AT), GIRDLE[1][1])
    n = len(middle)
    for k in GEM_FACES:
        at, out = outward(middle[k], middle[(k + 1) % n])
        cone(f'setting-{k}', at - 0.004 * out, at + 0.014 * out, 0.046, M['trim'], n=4, back=None)
        cone(f'gem-{k}', at + 0.004 * out, at + 0.036 * out, 0.026, M['gem'], n=4, back=None)


def main():
    rig = balin.build(girdle=girdle)
    finish('balin-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
