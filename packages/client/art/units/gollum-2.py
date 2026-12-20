import importlib
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import GEAR_BUDGET, V, bent_tube, bone, finish, material

gollum = importlib.import_module('gollum')
M = gollum.M

ROPE = 0x868C87

TURNS = 0.018, 0.064, 0.034, 2.25, 11, 100
TURN_R = 0.0105
TRAIL = [V(0.3, 0.27, 0.025), V(0.4, 0.31, 0.0)]
COIL = V(0.5, 0.2, 0.0), (0.118, 0.045), 90, 470, 10
ROPE_R = 0.014, 0.019
ROPE_LIE = 0.012
HELD = 0.05


def leash(knee, ankle):
    M['rope'] = material('rope', ROPE, roughness=0.65)
    up = (knee - ankle).normalized()
    out = V(0.7, 0.7, 0)
    out = (out - out.dot(up) * up).normalized()
    side = up.cross(out)
    low, high, radius, turns, n, first = TURNS
    helix = []
    for i in range(n):
        t = i / (n - 1)
        a = math.radians(first) + math.tau * turns * t
        helix.append(ankle + (low + (high - low) * t) * up + radius * (math.cos(a) * out + math.sin(a) * side))
    centre, (outer, inner), first, sweep, n = COIL
    coil = []
    for i in range(n):
        t = i / (n - 1)
        a = math.radians(first - sweep * t)
        r = outer + (inner - outer) * t
        coil.append(centre + V(r * math.cos(a), r * math.sin(a), 0))
    trail = [V(p.x, p.y, max(p.z, ROPE_LIE)) for p in TRAIL + coil]
    axis = ankle + 0.5 * (low + high) * up

    def lying(p):
        return None if (p - axis).length < HELD else 'root'

    with bone('shin_l', follows=lying):
        bent_tube('rope', helix + trail, [TURN_R] * len(helix) + [ROPE_R] * len(trail), M['rope'], n=4,
                  phase=45, side=V(0, 0, 1), start='cap', end='cap')


def main():
    rig = gollum.build(leash=leash)
    finish('gollum-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
