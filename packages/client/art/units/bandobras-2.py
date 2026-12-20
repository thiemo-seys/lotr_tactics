import importlib
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import MOUNTED_GEAR_BUDGET, V, bone, cone, finish, loft, material, part

bandobras = importlib.import_module('bandobras')
M = bandobras.M

PLANK = 0x6E4A30
PLANK_DARK = 0x5A3C27

RADIUS = 0.12
FACING = V(0.75, -0.55, 0.18).normalized()
SIDES = 12
FACE_RINGS = [(0.0, 0.034), (0.04, 0.03), (0.075, 0.022), (0.9 * RADIUS, 0.012)]
PLANKS = 3
BOSS = [(0.036, 0.03), (0.024, 0.05)]
BOSS_TOP = 0.06
RIVETS = 6
RIVET_AT, RIVET_OUT = 0.098, 0.016


def buckler():
    M['plank'] = material('plank', PLANK, roughness=0.85)
    M['plank-dark'] = material('plank-dark', PLANK_DARK, roughness=0.85)
    elbow, wrist = bandobras.L_ELBOW, bandobras.L_WRIST
    centre = elbow.lerp(wrist, 0.45) + 0.06 * FACING
    up = (V(0, 0, 1) - V(0, 0, 1).dot(FACING) * FACING).normalized()
    across = FACING.cross(up)

    def point(r, out, a):
        return centre + out * FACING + r * (math.cos(a) * up + math.sin(a) * across)

    def ring(r, out):
        return [point(r, out, math.tau * (k + 0.5) / SIDES) for k in range(SIDES)]

    def plank(p):
        u = (p - centre).dot(across) / (0.9 * RADIUS)
        return min(int((u + 1) / 2 * PLANKS), PLANKS - 1) % 2

    with bone('forearm_l'):
        rings = [ring(r, out) for r, out in FACE_RINGS[1:]]
        verts, faces, _ = loft(rings)
        hub = len(verts)
        verts.append(centre + FACE_RINGS[0][1] * FACING)
        faces += [(i, (i + 1) % SIDES, hub) for i in range(SIDES)]
        mats = [plank(sum((verts[i] for i in face), V(0, 0, 0)) / len(face)) for face in faces]
        part('buckler', verts, faces, [M['plank'], M['plank-dark']], mats, outward=FACING)
        rim = [ring(RADIUS, -0.006), ring(RADIUS, 0.014), ring(0.9 * RADIUS, 0.014)]
        verts, faces, _ = loft(rim)
        part('buckler-rim', verts, faces, M['trim'], inside=centre + 0.004 * FACING)
        back = ring(RADIUS, -0.006)
        part('buckler-back', back, [tuple(range(SIDES))], M['plank'], outward=-FACING)
        rings = [ring(r, out) for r, out in BOSS]
        rings = [[p for k, p in enumerate(r) if k % 2 == 0] for r in rings]
        verts, faces, _ = loft(rings)
        top = len(verts)
        verts.append(centre + BOSS_TOP * FACING)
        faces += [(SIDES // 2 + i, SIDES // 2 + (i + 1) % (SIDES // 2), top) for i in range(SIDES // 2)]
        part('buckler-boss', verts, faces, M['trim'], inside=centre + 0.02 * FACING)
        for k in range(RIVETS):
            a = math.tau * (k + 0.5) / RIVETS
            at = point(RIVET_AT, RIVET_OUT, a)
            cone(f'buckler-rivet-{k}', at - 0.002 * FACING, at + 0.006 * FACING, 0.007, M['trim'], n=3, back=None)


def main():
    rig = bandobras.build(gear=buckler)
    finish('bandobras-2', budget=MOUNTED_GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
