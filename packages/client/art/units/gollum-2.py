import importlib
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import GEAR_BUDGET, V, bent_tube, bone, finish, material, tube

gollum = importlib.import_module('gollum')
M = gollum.M

ROPE = 0x868C87


BAND = 0.022, 0.07, 0.05
TRAIL = [V(0.27, 0.27, 0.03), V(0.38, 0.312, 0.0)]
COIL = V(0.5, 0.2, 0.0), (0.118, 0.045), 90, 470, 10
ROPE_R = 0.016, 0.022
ROPE_LIE = 0.012
HELD = 0.05


def leash(knee, ankle):
    M['rope'] = material('rope', ROPE, roughness=0.65)
    up = (knee - ankle).normalized()
    low, high, r = BAND
    with bone('shin_l'):
        tube('rope-turns', ankle + low * up, ankle + high * up, [(0, r), (1, r)], M['rope'], n=6)
    out = V(0.7, 0.7, 0)
    out = (out - out.dot(up) * up).normalized()
    start = ankle + 0.5 * (low + high) * up + (r - 0.01) * out
    centre, (outer, inner), first, sweep, n = COIL
    coil = []
    for i in range(n):
        t = i / (n - 1)
        a = math.radians(first - sweep * t)
        radius = outer + (inner - outer) * t
        coil.append(centre + V(radius * math.cos(a), radius * math.sin(a), 0))
    points = [start] + TRAIL + coil
    points = [V(p.x, p.y, max(p.z, ROPE_LIE)) for p in points]

    def lying(p):
        return None if (p - start).length < HELD else 'root'

    with bone('shin_l', follows=lying):
        bent_tube('rope', points, [ROPE_R] * len(points), M['rope'], n=4, phase=45, side=V(0, 0, 1),
                  end='cap')


def main():
    rig = gollum.build(leash=leash)
    finish('gollum-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
