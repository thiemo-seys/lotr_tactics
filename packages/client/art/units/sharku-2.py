import importlib
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import MOUNTED_GEAR_BUDGET, V, bone, cone, finish, loft, material, part

sharku = importlib.import_module('sharku')
M = sharku.M

SHIELD = 0x26231F


SHIELD_RADIUS = 0.17
SHIELD_AT = 0.2
SHIELD_OFF = 0.085
SHIELD_TILT = 60
SHIELD_DEPTH = 0.025
SHIELD_DOME = 0.03
N_SHIELD = 12
LIP = (0.01, 0.007)
INNER = 0.62
RIVETS = 6
RIVET = 0.012
RIVET_AT = 0.8


def rein_forearm():
    left = sharku.hunched(V(0.2, 0.07, 0.99))
    fist = sharku.REIN_FIST
    reach = (fist - left).normalized()
    elbow = sharku.bend(left, fist - 0.05 * reach, sharku.UPPER_ARM, sharku.FOREARM, left + V(0.3, 0.1, -0.2))
    return elbow, fist


def shield_frame():
    elbow, fist = rein_forearm()
    along = (fist - elbow).normalized()
    out = V(-along.y, along.x, 0).normalized()
    if out.x < 0:
        out = -out
    up = (V(0, 0, 1) - along.z * along).normalized()
    tilt = math.radians(SHIELD_TILT)
    face = math.cos(tilt) * out + math.sin(tilt) * up
    across = face.cross(along)
    centre = elbow.lerp(fist, SHIELD_AT) + SHIELD_OFF * face
    return centre, face, along, across


def circle(centre, along, across, radius):
    return [centre + radius * (math.cos(a) * along + math.sin(a) * across)
            for a in (math.tau * (k + 0.5) / N_SHIELD for k in range(N_SHIELD))]


def shield(device=None):
    M['shield'] = material('shield', SHIELD, roughness=0.8)
    centre, face, along, across = shield_frame()
    rim = circle(centre, along, across, SHIELD_RADIUS)
    inner = [p + INNER * SHIELD_DOME * face for p in circle(centre, along, across, INNER * SHIELD_RADIUS)]
    top = centre + SHIELD_DOME * face
    lip = [p + LIP[0] * (p - centre).normalized() + LIP[1] * face for p in rim]
    back = [p - SHIELD_DEPTH * face for p in rim]
    n = N_SHIELD
    with bone('forearm_l'):
        verts, faces, _ = loft([rim, inner])
        verts.append(top)
        faces += [(n + k, n + (k + 1) % n, 2 * n) for k in range(n)]
        part('shield', verts, faces, M['shield'], outward=face)
        verts, faces, _ = loft([back, rim, lip])
        part('shield-rim', verts, faces, M['trim'], inside=centre - 0.5 * SHIELD_DEPTH * face)
        part('shield-back', back, [tuple(range(n))], M['leather'], outward=-face)
        for k in range(RIVETS):
            a = math.tau * (k + 0.25) / RIVETS
            at = centre + RIVET_AT * SHIELD_RADIUS * (math.cos(a) * along + math.sin(a) * across)
            at += INNER * SHIELD_DOME * (1 - RIVET_AT) / (1 - INNER) * face
            cone(f'shield-rivet-{k}', at - 0.004 * face, at + RIVET * face, RIVET, M['trim'], n=3, back=None)
        if device is None:
            cone('shield-boss', top - 0.01 * face, top + 0.05 * face, 0.045, M['trim'], n=6, back=None)
        else:
            device(top, face)


def main():
    rig = sharku.build(shield=shield)
    finish('sharku-2', budget=MOUNTED_GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
