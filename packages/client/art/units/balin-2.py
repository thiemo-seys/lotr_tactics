import importlib
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import GEAR_BUDGET, V, bone, cone, finish, loft, material, part

balin = importlib.import_module('balin')
M = balin.M

GEM = 0xF4F2EC


GIRDLE = [(0.325, 1.05), (0.4, 1.1), (0.475, 1.05)]
GIRDLE_CORNERS = [337.5, 22.5, 67.5, 112.5, 157.5, 202.5, 247.5, 292.5]
GEM_FACES = [0, 1, 2, 3, 4, 5, 7]


def coat_at(z):
    for (z0, rx0, ry0, cy0), (z1, rx1, ry1, cy1) in zip(balin.TORSO, balin.TORSO[1:]):
        if z0 <= z <= z1:
            t = (z - z0) / (z1 - z0)
            return rx0 + t * (rx1 - rx0), ry0 + t * (ry1 - ry0), cy0 + t * (cy1 - cy0)
    raise ValueError(z)


def girdle():
    M['gem'] = material('gem', GEM, roughness=0.15, emission=GEM, emission_strength=0.4)
    with bone('hips'):
        girdle_parts()


def girdle_parts():
    rings = []
    for z, grow in GIRDLE:
        rx, ry, cy = coat_at(z)
        rings.append([V(grow * rx * math.cos(math.radians(a)), cy + grow * ry * math.sin(math.radians(a)), z)
                      for a in GIRDLE_CORNERS])
    verts, faces, _ = loft(rings)
    part('girdle', verts, faces, M['trim'], inside=lambda c: V(0, 0, c.z))

    middle, n = rings[1], len(rings[1])
    for k in GEM_FACES:
        a, b = middle[k], middle[(k + 1) % n]
        at = (a + b) / 2
        out = V(b.y - a.y, a.x - b.x, 0).normalized()
        if out.dot(V(at.x, at.y, 0)) < 0:
            out = -out
        cone(f'gem-{k}', at - 0.004 * out, at + 0.03 * out, 0.028, M['gem'], n=4, back=None)


def main():
    rig = balin.build(girdle=girdle)
    finish('balin-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
