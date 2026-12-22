import importlib
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from book import stance
from kit import BOOK_BUDGET, V, bone, cone, finish, loft, material, part
from rig import joint

alatar = importlib.import_module('alatar')
M = alatar.M

CLOAK = 0x8A8174
CLOAK_LINING = 0x5E574E
FIRE = 0x7CCBEB

RAISED_ELBOW, RAISED_WRIST = V(0.34, -0.03, 0.94), V(0.31, -0.25, 1.1)

N_CLOAK = 13
CLOAK_LEVELS = [
    (1.165, 1.185, 0.118, 0.11, 0.02, 0.0, 26),
    (1.08, 1.105, 0.262, 0.194, 0.012, 0.006, 44),
    (0.88, 0.84, 0.292, 0.232, 0.022, 0.016, 56),
    (0.7, 0.6, 0.312, 0.254, 0.03, 0.026, 63),
    (0.52, 0.38, 0.334, 0.28, 0.036, 0.036, 70),
]
CLOAK_HEM = 0.018
LINING_IN = 0.007

HOOD = [
    (1.165, 0.13, 0.122, 0.03),
    (1.1, 0.2, 0.2, 0.03),
    (0.99, 0.15, 0.236, 0.03),
    (0.91, 0.075, 0.242, 0.03),
]
HOOD_TIP = V(0, 0.262, 0.85)
HOOD_ARC = (20, 160)
N_HOOD = 7

TONGUES = [(0.0, 0.0, 1.0, 1.0), (1.0, 0.2, 0.62, 0.7), (-0.9, 0.3, 0.68, 0.7), (0.1, -1.0, 0.55, 0.65)]
HEART = (0.34, 0.95)


def cloak_ring(front, back, rx, ry, cy, fold, opening, hem=False, inset=0.0):
    ring = []
    for i in range(N_CLOAK):
        a = math.radians(-90 + opening + (360 - 2 * opening) * i / (N_CLOAK - 1))
        ridge = i % 2
        k = 1 + (fold / ry if ridge else -0.35 * fold / ry)
        z = front + (back - front) * (1 + math.sin(a)) / 2
        if hem and not ridge:
            z += CLOAK_HEM
        ring.append(V((k * rx - inset) * math.cos(a), cy + (k * ry - inset) * math.sin(a), z))
    return ring


def cloak_rings(inset=0.0):
    last = len(CLOAK_LEVELS) - 1
    return [cloak_ring(*level, hem=k == last, inset=inset) for k, level in enumerate(CLOAK_LEVELS)]


CLOAK_SPLITS = (1.0, 0.56)
CLOAK_JOINTS = {'cape_top': V(0, 0.08, 1.06), 'cape_fold': V(0, 0.1, 0.7), 'cape_hem': V(0, 0.3, 0.4)}
BONES = {
    'cape': ('spine', 'cape_top', 'cape_fold'),
    'cape_low': ('cape', 'cape_fold', 'cape_hem'),
    'flame': ('hand_l', 'flame_root', 'flame_tip'),
    'staff_flame': ('hand_r', 'staff_flame_root', 'staff_flame_tip'),
}


def on_cloak(p):
    return 'spine' if p.z > CLOAK_SPLITS[0] else 'cape' if p.z > CLOAK_SPLITS[1] else 'cape_low'


def cloak():
    verts, faces, _ = loft(cloak_rings(), closed=False)
    part('cloak', verts, faces, M['cloak'], inside=lambda c: V(0, 0.02, c.z))
    inner = cloak_rings(LINING_IN)
    for side, columns in (('left', slice(0, 2)), ('right', slice(N_CLOAK - 2, N_CLOAK))):
        verts, faces, _ = loft([ring[columns] for ring in inner], closed=False)
        part(f'cloak-lining-{side}', verts, faces, M['cloak-lining'], inside=lambda c: V(0, 0.02, c.z))
    edge = cloak_rings()[1][0]
    cone('cloak-clasp', edge + V(0, 0.004, -0.02), edge + V(0.0, -0.016, -0.02), 0.028, M['trim'], n=6, back=None)


def hood():
    start, end = HOOD_ARC
    rings = []
    for z, rx, ry, cy in HOOD:
        ring = []
        for i in range(N_HOOD):
            a = math.radians(start + (end - start) * i / (N_HOOD - 1))
            ring.append(V(rx * math.cos(a), cy + ry * math.sin(a), z))
        rings.append(ring)
    verts, faces, _ = loft(rings, closed=False)
    tip = len(verts)
    verts.append(HOOD_TIP)
    last = (len(rings) - 1) * N_HOOD
    faces += [(last + i, last + i + 1, tip) for i in range(N_HOOD - 1)]
    part('hood', verts, faces, M['cloak'], outward=V(0, 1, 0.3))


def flame(name, to, base, height, radius, lean):
    rise, wide = HEART
    with bone(to):
        cone(f'{name}-heart', base - V(0, 0, 0.2 * radius), base + rise * height * V(0, 0, 1), wide * radius,
             M['light'], n=5)
        for k, (dx, dy, h, w) in enumerate(TONGUES):
            root = base + V(dx * radius, dy * radius, 0)
            flare = V(dx, dy, 0) * 0.45
            tip = root + h * height * (V(lean.x, lean.y, 1) + flare).normalized()
            cone(f'{name}-{k}', root, tip, radius * w, M['fire'], n=5, phase=18 * k,
                 back=root - V(0, 0, 0.25 * radius))
    joint(f'{to}_root', base)
    joint(f'{to}_tip', base + V(0, 0, height))


def road(elbow, wrist):
    M['cloak'] = material('cloak', CLOAK, roughness=0.9)
    M['cloak-lining'] = material('cloak-lining', CLOAK_LINING, roughness=0.95)
    M['fire'] = material('fire', FIRE, roughness=0.5, emission=FIRE, emission_strength=1.5)
    with bone('spine', follows=on_cloak):
        cloak()
    with bone('spine'):
        hood()
    for name, point in CLOAK_JOINTS.items():
        joint(name, point)
    flame('flame', 'flame', alatar.palm_at(elbow, wrist) + V(0, 0, 0.02), 0.2, 0.04, V(0.0, 0.08, 0))
    top = alatar.STAFF_GRIP + (alatar.CRYSTAL_AT + 0.02) * alatar.STAFF_UP
    flame('staff-fire', 'staff_flame', top, 0.15, 0.03, V(-0.05, 0.05, 0))


def on_the_road(elbow=alatar.L_ELBOW, wrist=alatar.L_WRIST):
    return alatar.build(gear=lambda: road(elbow, wrist), raised=(elbow, wrist))


def main():
    from character.book.alatar import WAVES, burning
    from character.book.gandalf import billowing

    moment = stance(lambda: on_the_road(RAISED_ELBOW, RAISED_WRIST))
    rig = on_the_road()
    rig.bones.update(BONES)
    rig.specs = burning(billowing(rig.specs, waves=WAVES))
    finish('alatar-3', budget=BOOK_BUDGET, rig=rig.booked(moment))


if __name__ == '__main__':
    main()
