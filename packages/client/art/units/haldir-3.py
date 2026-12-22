import importlib
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from book import stance
from clips import made, placed
from kit import BOOK_BUDGET, V, bone, finish, loft, lump, material, part
from mathutils import Quaternion
from rig import joint

haldir = importlib.import_module('haldir')
M = haldir.M

TUNIC = 0xA3AAA4
GEM = 0xF4F2EA
ELANOR = 0xD8C47E
NIPHREDIL = 0xECEEE4
GRASS = 0x6E7D58

GREAT_BOW = tuple((1.12 * u, 1.1 * w, 1.03 * t) for u, w, t in haldir.STAVE)
ON_GUARD = haldir.Draw(stations=GREAT_BOW, strung=0.722, grip=0.112, collars=((-0.15, -0.112), (0.112, 0.15)))
AT_CERIN_AMROTH = ON_GUARD._replace(nock=V(-0.065, -0.085, 1.19))
TO_THE_ANKLES = haldir.CLOAK + [(0.08, 0.22, 0.3, 0.252, 0.08, (343, 535), 0.056)]

CIRCLET = [(0, 31), (30, 34), (60, 40), (90, 44), (120, 46), (150, 47), (180, 47)]
CIRCLET_HEIGHT, CIRCLET_LEAN = 0.02, 0.93
ON_SKIN, ON_HAIR = 0.004, 0.022


def circlet(shell):
    M['gem'] = material('gem', GEM, roughness=0.15, emission=GEM, emission_strength=0.4)
    half = [(phi, el) for phi, el in CIRCLET]
    around = half + [(-phi, el) for phi, el in reversed(half[1:-1])]
    lower = []
    for phi, el in around:
        lift = ON_SKIN if abs(phi) < 45 else ON_HAIR
        lower.append(shell.out(phi, el, lift))
    upper = [V(CIRCLET_LEAN * p.x, CIRCLET_LEAN * p.y, p.z + CIRCLET_HEIGHT) for p in lower]
    verts, faces, _ = loft([lower, upper])
    part('circlet', verts, faces, M['trim'], inside=lambda c: V(0, 0, c.z))
    front = (lower[0] + upper[0]) / 2
    out = V(0, -1, 0.35).normalized()
    centre = front + 0.002 * out
    verts = [centre + V(0, 0, 0.022), centre + V(-0.014, 0, 0), centre + V(0, 0, -0.016), centre + V(0.014, 0, 0),
             centre + 0.014 * out]
    part('gem', verts, [(i, (i + 1) % 4, 4) for i in range(4)], M['gem'], inside=centre - 0.01 * out)


def mallorn_brooch():
    c = V(0, -0.166, 1.015)
    verts = [c + V(0, -0.014, 0.004), c + V(0, 0.012, 0.064), c + V(-0.04, 0.0, 0.018), c + V(-0.008, 0.0, -0.044),
             c + V(0.04, 0.0, 0.018), c + V(-0.03, 0.004, 0.04), c + V(0.008, 0.0, -0.044), c + V(0.03, 0.004, 0.04)]
    faces = [(0, 5, 1), (0, 2, 5), (0, 3, 2), (0, 6, 3), (0, 4, 6), (0, 7, 4), (0, 1, 7)]
    part('brooch', verts, faces, M['trim'], outward=V(0, -1, 0.2))


TUFTS = [
    (V(0.4, 0.08, 0), (0.11, 0.09, 0.04), [
        (-0.03, -0.03, 'elanor', 0.075, 330),
        (0.05, 0.0, 'elanor', 0.065, 10),
        (-0.01, 0.06, 'niphredil', 0.09, 60),
        (0.06, -0.06, 'niphredil', 0.08, 300),
    ]),
    (V(-0.42, -0.02, 0), (0.1, 0.1, 0.04), [
        (0.02, -0.04, 'elanor', 0.075, 220),
        (-0.05, 0.02, 'elanor', 0.065, 170),
        (0.03, 0.06, 'niphredil', 0.09, 120),
        (-0.04, -0.07, 'niphredil', 0.08, 250),
    ]),
]
KINDS = {'elanor': (5, 0.036, 0.015, 25), 'niphredil': (6, 0.026, 0.011, 70)}


def flower(name, root, kind, high, lean):
    out = V(math.cos(math.radians(lean)), math.sin(math.radians(lean)), 0)
    side = V(-out.y, out.x, 0)
    points, reach, hollow, tip = KINDS[kind]
    t = math.radians(tip)
    facing = math.cos(t) * V(0, 0, 1) + math.sin(t) * out
    up = facing.cross(side).normalized()
    centre = root + V(0, 0, high) + 0.015 * out
    rim = []
    for i in range(2 * points):
        a = math.pi * i / points
        r = reach if i % 2 == 0 else hollow
        rim.append(centre + r * (math.cos(a) * side + math.sin(a) * up))
    verts = rim + [centre + 0.008 * facing]
    faces = [(i, (i + 1) % len(rim), len(rim)) for i in range(len(rim))]
    part(f'{name}-head', verts, faces, M[kind], outward=facing)
    foot, top = root + V(0, 0, 0.015), centre - 0.006 * facing
    for k, width in enumerate((side, out)):
        part(f'{name}-stalk-{k}', [foot - 0.005 * width, foot + 0.005 * width, top], [(0, 1, 2)], M['grass'],
             outward=width.cross(top - foot))


def flowers():
    M['elanor'] = material('elanor', ELANOR, roughness=0.7)
    M['niphredil'] = material('niphredil', NIPHREDIL, roughness=0.7)
    M['grass'] = material('grass', GRASS, roughness=0.9)
    for t, (middle, size, blooms) in enumerate(TUFTS):
        with bone(f'tuft_{t}'):
            tuft = lump(f'tuft-{t}', middle, size, M['grass'], seed=t + 1, rough=0.3)
            for v in tuft.data.vertices:
                v.co.z = max(v.co.z, 0.0)
            for k, (x, y, kind, high, lean) in enumerate(blooms):
                flower(f'flower-{t}-{k}', middle + V(x, y, 0), kind, high, lean)
        joint(f'tuft_{t}_root', middle)
        joint(f'tuft_{t}_top', middle + V(0, 0, 0.1))


TUFT_BONES = {f'tuft_{t}': ('root', f'tuft_{t}_root', f'tuft_{t}_top') for t in range(len(TUFTS))}
UNDER_TUNIC = {'tuft_0': ('hips', V(0, 0.01, 0.68)), 'tuft_1': ('spine', V(0, 0.01, 0.86))}
ENDWISE = Quaternion((0, 0, 1), 0.0)


def leaving_the_flowers(spec):
    def moving(rig):
        clip = made(rig, 'move', spec)

        def hidden(f):
            ch = clip.pose(f)
            motions = rig.solve(ch)
            for tuft, (inside, at) in UNDER_TUNIC.items():
                placed(rig, ch, tuft, motions[inside](at), motions[inside].turn @ ENDWISE)
            return ch

        return clip.with_pose(hidden)

    return moving


def build(draw):
    rig = haldir.build(circlet=circlet, brooch=mallorn_brooch, cloak_levels=TO_THE_ANKLES, draw=draw)
    flowers()
    return rig


def main():
    haldir.TUNIC = TUNIC
    moment = stance(lambda: build(AT_CERIN_AMROTH))
    rig = build(ON_GUARD)
    rig.bones.update(TUFT_BONES)
    rig.specs['move'] = leaving_the_flowers(rig.specs['move'])
    finish('haldir-3', budget=BOOK_BUDGET, rig=rig.booked(moment))


if __name__ == '__main__':
    main()
