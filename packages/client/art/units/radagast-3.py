import importlib
import math
import os
import sys

from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from book import stance
from kit import BOOK_BUDGET, V, bent_tube, bone, cone, finish, lump, material, part
from rig import joint

radagast = importlib.import_module('radagast')
M = radagast.M

EAGLE = 0x6A4E37
EAGLE_GOLD = 0xB39462
QUILLS = 0x4B3A2B
BILL = 0xCDB27A

R_ELBOW, R_WRIST, R_FIST = V(-0.4, 0.03, 0.93), V(-0.53, -0.04, 1.015), V(-0.55, -0.06, 1.05)

EAGLE_SIZE = 1.3
EAGLE_YAW = 60
EAGLE_BODY = [
    (V(0, 0.11, 0.09), (0.046, 0.04)),
    (V(0, 0.055, 0.15), (0.086, 0.078)),
    (V(0, -0.008, 0.235), (0.096, 0.088)),
    (V(0, -0.026, 0.298), (0.07, 0.062)),
    (V(0, -0.03, 0.332), (0.05, 0.046)),
]
EAGLE_VENT = V(0, 0.14, 0.07)
EAGLE_BODY_BANDS = [0, 0, 0, 1]
EAGLE_HEAD = V(0, -0.034, 0.362)
EAGLE_BROW = [(0.014, -0.09, 0.374), (0.052, -0.05, 0.384), (0.03, -0.072, 0.394), (0.036, -0.078, 0.37)]
BEAK = [(V(0, -0.042, 0.006), (0.024, 0.026)), (V(0, -0.078, 0.004), (0.018, 0.021)),
        (V(0, -0.1, -0.012), (0.012, 0.013))]
BEAK_END = V(0, -0.108, -0.04)
LEG = [(V(0.04, 0.04, 0.14), 0.034), (V(0.036, 0.012, 0.064), 0.03), (V(0.03, 0.0, 0.03), 0.022)]
TOES = [V(0.05, -0.05, -0.012), V(0.012, -0.056, -0.014), V(0.034, 0.052, -0.012)]
TAIL_ROOT = V(0, 0.12, 0.085)
TAIL = [V(-0.085, 0.2, -0.05), V(-0.06, 0.2, -0.07), V(-0.04, 0.22, -0.1), V(-0.02, 0.2, -0.085), V(0, 0.225, -0.11),
        V(0.02, 0.2, -0.085), V(0.04, 0.22, -0.1), V(0.06, 0.2, -0.07), V(0.085, 0.2, -0.05)]

WING_LENGTH = 0.34
WING_SHOULDER = V(0.06, 0.0, 0.29)
WING_SPAN = V(0.66, 0.12, 0.74)
WRIST_U, WRIST_BEND = 0.56, -14
WING = {
    'l0': (0.0, 0.0), 'l1': (0.28, -0.07), 'l2': (0.56, -0.05),
    'c0': (0.0, 0.16), 'c1': (0.28, 0.12), 'c2': (0.56, 0.1),
    'g0': (0.0, 0.26), 'g1': (0.28, 0.23), 'g2': (0.56, 0.2),
    's0': (0.02, 0.46), 's0b': (0.12, 0.51), 's1': (0.22, 0.45), 's1b': (0.32, 0.5), 's2': (0.42, 0.43),
    's2b': (0.5, 0.46), 's3': (0.58, 0.38),
    'p0': (0.64, -0.03), 'p1': (0.66, 0.06), 'p2': (0.66, 0.15), 'p3': (0.63, 0.24), 'p4': (0.6, 0.31),
    't0': (1.0, -0.08), 't1': (1.04, 0.04), 't2': (1.0, 0.15), 't3': (0.92, 0.25), 't4': (0.8, 0.35),
}
WING_FACES = [
    ('l0 l1 c1 c0', 1), ('l1 l2 c2 c1', 1),
    ('c0 c1 g1 g0', 0), ('c1 c2 g2 g1', 0),
    ('g0 g1 s1 s0', 2), ('s0 s1 s0b', 2), ('g1 g2 s2', 2), ('g1 s2 s1', 2), ('g2 s3 s2', 2), ('s1 s2 s1b', 2),
    ('s2 s3 s2b', 2),
    ('l2 p0 p1 c2', 0), ('c2 p1 p2 g2', 0), ('g2 p2 p3', 0), ('g2 p3 p4', 0), ('g2 p4 s3', 0),
    ('p0 p1 t0', 2), ('p1 p2 t1', 2), ('p2 p3 t2', 2), ('p3 p4 t3', 2), ('p4 s3 t4', 2),
]


WING_BONES = {f'wing_{side}': ('bird', f'wing_{side}_root', f'wing_{side}_tip') for side in ('l', 'r')}


def eagle(perch_top):
    M['eagle'] = material('eagle', EAGLE, roughness=0.9)
    M['eagle_gold'] = material('eagle-gold', EAGLE_GOLD, roughness=0.85)
    M['quills'] = material('quills', QUILLS, roughness=0.85)
    M['bill'] = material('bill', BILL, roughness=0.6)
    place = (Matrix.Translation(perch_top) @ Matrix.Rotation(math.radians(EAGLE_YAW), 4, 'Z')
             @ Matrix.Scale(EAGLE_SIZE, 4))
    with bone('bird'):
        parts = eagle_body()
    for s, side in ((-1, 'r'), (1, 'l')):
        with bone(f'wing_{side}'):
            parts.append(wing(s))
        shoulder = V(s * WING_SHOULDER.x, WING_SHOULDER.y, WING_SHOULDER.z)
        span = V(s * WING_SPAN.x, WING_SPAN.y, WING_SPAN.z).normalized()
        joint(f'wing_{side}_root', place @ shoulder)
        joint(f'wing_{side}_tip', place @ (shoulder + WING_LENGTH * span))
    joint('bird_seat', perch_top)
    joint('bird_top', place @ EAGLE_HEAD)
    for obj in parts:
        obj.data.transform(place)


def eagle_body():
    points = [p for p, _ in EAGLE_BODY]
    radii = [r for _, r in EAGLE_BODY]
    parts = [bent_tube('eagle-body', points, radii, [M['eagle'], M['eagle_gold']], EAGLE_BODY_BANDS, n=8,
                       phase=22.5, side=V(1, 0, 0), start=EAGLE_VENT)]
    parts += eagle_head()
    for s in (-1, 1):
        leg = [V(s * p.x, p.y, p.z) for p, _ in LEG]
        parts.append(bent_tube(f'eagle-leg-{s}', leg, [r for _, r in LEG], M['eagle'], n=5))
        for k, toe in enumerate(TOES):
            parts.append(cone(f'eagle-toe-{s}-{k}', leg[-1], V(s * toe.x, toe.y, toe.z), 0.014, M['bill'], n=4,
                              phase=45, back=None))
    verts = [TAIL_ROOT] + TAIL
    faces = [(0, k, k + 1) for k in range(1, len(TAIL))]
    parts.append(part('eagle-tail', verts, faces, M['quills'], outward=V(0, 1, 0.3)))
    return parts


def eagle_head():
    head = lump('eagle-head', EAGLE_HEAD, (0.05, 0.062, 0.05), M['eagle_gold'], seed=3, rough=0.06)
    parts = [head]
    verts = [Vector(v.co) for v in head.data.vertices]
    faces = [tuple(p.vertices) for p in head.data.polygons]
    for s in (-1, 1):
        brow = [V(s * x, y, z) for x, y, z in EAGLE_BROW]
        parts.append(part(f'eagle-brow-{s}', brow, [(0, 1, 2), (0, 3, 1)], M['eagle'], outward=V(s * 0.6, -0.6, 0.5)))
        look = V(s * 0.75, -0.6, 0.1).normalized()
        face = max(faces, key=lambda f: (sum((verts[i] for i in f), Vector()) / 3 - EAGLE_HEAD).normalized().dot(look))
        corners = [verts[i] for i in face]
        middle = sum(corners, Vector()) / 3
        eye = [middle.lerp(p, 0.24) + 0.002 * look for p in corners]
        parts.append(part(f'eagle-eye-{s}', eye, [(0, 1, 2)], M['eyes'], outward=look))
    beak = [EAGLE_HEAD + p for p, _ in BEAK]
    parts.append(bent_tube('eagle-beak', beak, [r for _, r in BEAK], [M['bill'], M['quills']], [0, 1], n=4, phase=45,
                           end=EAGLE_HEAD + BEAK_END))
    return parts


def wing(s):
    span = V(s * WING_SPAN.x, WING_SPAN.y, WING_SPAN.z).normalized()
    back = V(0, 1, 0)
    back = (back - back.dot(span) * span).normalized()
    hand = Matrix.Rotation(math.radians(s * WRIST_BEND), 3, back) @ span
    shoulder = V(s * WING_SHOULDER.x, WING_SHOULDER.y, WING_SHOULDER.z)
    names = list(WING)
    verts = []
    for u, v in WING.values():
        verts.append(shoulder + WING_LENGTH * (min(u, WRIST_U) * span + max(u - WRIST_U, 0.0) * hand + v * back))
    faces = [tuple(names.index(n) for n in f.split()) for f, _ in WING_FACES]
    face_mats = [m for _, m in WING_FACES]
    return part(f'eagle-wing-{s}', verts, faces, [M['eagle'], M['eagle_gold'], M['quills']], face_mats,
                outward=span.cross(back) * s)


def main():
    from character.book.radagast import alighting, beating, perched

    moment = stance(lambda: radagast.build(reach=(R_ELBOW, R_WRIST, R_FIST), perched=eagle))
    rig = radagast.build(perched=eagle)
    rig.bones.update(WING_BONES)
    rig.specs = beating(alighting(perched(rig.specs)))
    finish('radagast-3', budget=BOOK_BUDGET, rig=rig.booked(moment))


if __name__ == '__main__':
    main()
