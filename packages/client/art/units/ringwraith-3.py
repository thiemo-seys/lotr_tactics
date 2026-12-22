import importlib
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from book import stance
from kit import BOOK_BUDGET, V, finish, linear, loft, material, mirror, on_surface, part, strand, tube
from rig import joint

ringwraith = importlib.import_module('ringwraith')
gear = importlib.import_module('ringwraith-2')
M = ringwraith.M

WHITE = 0xDEDBD2
BURN = 0xF4F1DC
HAIR = 0x817E79
SILVER = 0xCFD1D1

RAISED_KNIFE = V(-0.12, -1, 0.55).normalized()
DRAWN_SWORD = V(0.34, -0.12, 0.93).normalized()


def make_materials():
    M.update(
        face=material('face', WHITE, roughness=0.8),
        hair=material('hair', HAIR, roughness=0.9),
        silver=material('silver', SILVER, roughness=0.35, metallic=0.15),
    )
    bsdf = M['eyes'].node_tree.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = linear(BURN)
    bsdf.inputs['Emission Color'].default_value = linear(BURN)
    bsdf.inputs['Emission Strength'].default_value = 2.0


HEAD = [
    (1.11, [(0, -0.135), (0.03, -0.126), (0.05, -0.095), (0.056, -0.045), (0.052, 0.005), (0.034, 0.03), (0, 0.036)]),
    (1.15, [(0, -0.19), (0.03, -0.177), (0.064, -0.126), (0.074, -0.062), (0.07, 0.0), (0.048, 0.04), (0, 0.05)]),
    (1.19, [(0, -0.2), (0.032, -0.19), (0.058, -0.16), (0.08, -0.084), (0.084, 0.0), (0.06, 0.052), (0, 0.064)]),
    (1.235, [(0, -0.205), (0.04, -0.196), (0.08, -0.164), (0.09, -0.082), (0.09, 0.0), (0.066, 0.056), (0, 0.07)]),
    (1.275, [(0, -0.208), (0.042, -0.202), (0.082, -0.172), (0.094, -0.086), (0.094, 0.0), (0.07, 0.058), (0, 0.072)]),
    (1.32, [(0, -0.194), (0.044, -0.186), (0.08, -0.156), (0.092, -0.08), (0.09, 0.0), (0.068, 0.056), (0, 0.07)]),
]
HEAD_TOP = V(0, -0.062, 1.36)
FACE_COLUMNS = {0, 1, 2, 9, 10, 11}
SOCKET = [(0.014, 1.25), (0.04, 1.268), (0.074, 1.27), (0.068, 1.246), (0.034, 1.238)]
EYE = [(0.024, 1.251), (0.066, 1.262), (0.046, 1.248)]
BROW = [(0.008, 1.262), (0.044, 1.282), (0.09, 1.286), (0.088, 1.274), (0.044, 1.27), (0.012, 1.252)]
NOSE = [(0.0, 1.27, 0.0), (0.0, 1.2, 0.034), (0.02, 1.2, -0.002), (0.0, 1.186, 0.012)]
MOUTH = [(0.036, 1.15), (0.0, 1.162), (0.03, 1.145), (0.0, 1.156)]
CHEEK = [(0.05, 1.235), (0.082, 1.225), (0.062, 1.19)]


def head_ring(z, half):
    left = [V(x, y, z) for x, y in half]
    return left + [mirror(p) for p in reversed(left[1:-1])]


def face_surface(rings):
    n = len(rings[0])
    triangles = []
    for low, high in zip(rings, rings[1:]):
        for i in (n - 3, n - 2, n - 1, 0, 1, 2):
            j = (i + 1) % n
            triangles += [(low[i], low[j], high[j]), (low[i], high[j], high[i])]
    return triangles


def skull():
    rings = [head_ring(z, half) for z, half in HEAD]
    n = len(rings[0])
    verts, faces, _ = loft(rings)
    face_mats = [0 if k % n in FACE_COLUMNS else 1 for k in range(len(faces))]
    top, last = len(verts), (len(rings) - 1) * n
    verts.append(HEAD_TOP)
    faces += [(last + i, last + (i + 1) % n, top) for i in range(n)]
    face_mats += [1] * n
    part('head', verts, faces, [M['face'], M['hair']], face_mats, inside=V(0, -0.065, 1.23))
    return face_surface(rings)


def features(surface):
    def on_face(x, z, lift):
        return V(x, on_surface(surface, x, z) - lift, z)

    out = V(0, -1, 0)
    for s in (-1, 1):
        part(f'socket-{s}', [on_face(s * x, z, 0.003) for x, z in SOCKET], [(0, 1, 2, 3, 4)], M['void'], outward=out)
        part(f'eye-{s}', [on_face(s * x, z, 0.006) for x, z in EYE], [(0, 1, 2)], M['eyes'], outward=out)
        brow = [on_face(s * x, z, 0.008) for x, z in BROW]
        part(f'brow-{s}', brow, [(0, 1, 4, 5), (1, 2, 3, 4)], M['hair'], outward=out + V(0, 0, 0.4))
        cheek = [on_face(s * x, z, 0.004) for x, z in CHEEK]
        part(f'cheekbone-{s}', cheek, [(0, 1, 2)], M['face'], outward=out + V(s * 0.6, 0, 0.3))
    top, tip, wing, under = (on_face(x, z, -lift) for x, z, lift in NOSE)
    verts = [top, tip, wing, mirror(wing), under]
    part('nose', verts, [(0, 2, 1), (0, 1, 3), (2, 4, 1), (4, 3, 1)], M['face'], inside=V(0, -0.1, 1.22))
    mouth = [on_face(x, z, 0.003) for x, z in MOUTH]
    verts = [mirror(mouth[0]), mouth[1], mouth[0], mouth[2], mouth[3], mirror(mouth[2])]
    part('mouth', verts, [(0, 1, 4, 5), (1, 2, 3, 4)], M['void'], outward=out)


N_HELM = 12
HELM = [
    (1.296, 1.232, 0.106, 0.146, -0.066),
    (1.336, 1.292, 0.11, 0.15, -0.066),
    (1.408, 1.396, 0.1, 0.134, -0.068),
    (1.468, 1.468, 0.07, 0.092, -0.072),
    (1.514, 1.514, 0.034, 0.046, -0.076),
]
HELM_PEAK = V(0, -0.08, 1.55)
HELM_RIDGE = 0.012


def helm():
    rings = []
    for k, (front, back, rx, ry, cy) in enumerate(HELM):
        ring = []
        for i in range(N_HELM):
            a = math.radians(-90 + 360 * i / N_HELM)
            ridge = HELM_RIDGE * k / len(HELM) if i in (0, N_HELM // 2) else 0.0
            z = front + (back - front) * (1 + math.sin(a)) / 2
            ring.append(V((rx + ridge) * math.cos(a), cy + (ry + ridge) * math.sin(a), z))
        rings.append(ring)
    verts, faces, _ = loft(rings)
    peak, last = len(verts), (len(rings) - 1) * N_HELM
    verts.append(HELM_PEAK)
    faces += [(last + i, last + (i + 1) % N_HELM, peak) for i in range(N_HELM)]
    part('helm', verts, faces, M['silver'], inside=lambda c: V(0, -0.068, min(c.z, 1.45)))


HAIR_START = -55
N_HAIR = 13
HAIR_LEVELS = [
    (1.272, 1.232, 0.1, 0.14, -0.064),
    (1.2, 1.14, 0.12, 0.16, -0.05),
    (1.13, 1.05, 0.142, 0.176, -0.036),
]
HAIR_ENDS = [(0.5, 0.05), (0.4, 0.08), (0.55, 0.06), (0.45, 0.09), (0.5, 0.07), (0.4, 0.1)]
LOCKS = [
    (V(0.07, -0.16, 1.27), V(0.1, -0.17, 1.12), 0.022, 0.02),
    (V(0.09, -0.12, 1.27), V(0.13, -0.11, 1.07), 0.026, 0.024),
]


def hair_ring(front, back, rx, ry, cy):
    ring = []
    for i in range(N_HAIR):
        a = math.radians(-90 + (HAIR_START + 90)) + (math.tau - 2 * math.radians(HAIR_START + 90)) * i / (N_HAIR - 1)
        z = front + (back - front) * (1 + math.sin(a)) / 2
        ring.append(V(rx * math.cos(a), cy + ry * math.sin(a), z))
    return ring


def hair():
    rings = [hair_ring(*level) for level in HAIR_LEVELS]
    verts, faces, _ = loft(rings, closed=False)
    inside = ringwraith.around(V(0, -0.06, 0))
    part('hair', verts, faces, M['hair'], inside=inside)
    ends = rings[-1]
    tips = []
    for k, (a, b) in enumerate(zip(ends, ends[1:])):
        along, drop = HAIR_ENDS[k % len(HAIR_ENDS)]
        root = a.lerp(b, along)
        tips.append(root - V(0, 0, drop) + 0.01 * ringwraith.outward(root, inside))
    ringwraith.tatters('hair-ends', ends, tips, M['hair'], inside)
    for s in (-1, 1):
        for k, (root, tip, width, bulge) in enumerate(LOCKS):
            strand(f'lock-{s}-{k}', V(s * root.x, root.y, root.z), V(s * tip.x, tip.y, tip.z), width,
                   V(s * 0.9, -0.4, 0.2), M['hair'], bulge=bulge)


COWL = [
    (0.09, 0.1, -0.03, 1.12, 1.16),
    (0.13, 0.15, -0.012, 1.14, 1.215),
    (0.17, 0.19, 0.006, 1.08, 1.14),
]
COWL_SPAN = (-40, 220)
N_COWL = 11


def cowl_ring(rx, ry, cy, front, back):
    start, end = (math.radians(a) for a in COWL_SPAN)
    ring = []
    for i in range(N_COWL):
        a = start + (end - start) * i / (N_COWL - 1)
        z = front + (back - front) * (1 + math.sin(a)) / 2
        ring.append(V(rx * math.cos(a), cy + ry * math.sin(a), z))
    return ring


def fallen_hood():
    rings = [cowl_ring(*level) for level in COWL]
    centre = V(0, -0.03, 0)
    verts, faces, _ = loft(rings[:2], closed=False)
    part('hood-lining', verts, faces, M['team'], inside=lambda c: V(centre.x, centre.y, c.z - 0.06))
    verts, faces, _ = loft(rings[1:], closed=False)
    part('hood-roll', verts, faces, M['cloak'], inside=lambda c: V(centre.x, centre.y, c.z - 0.06))
    for k in (0, N_COWL - 1):
        part(f'hood-end-{k}', [rings[0][k], rings[1][k], rings[2][k]], [(0, 1, 2)], M['cloak'], outward=V(0, -1, 0))


NECK = (V(0, -0.05, 1.02), V(0, -0.058, 1.13), 0.046)


def neck():
    start, end, radius = NECK
    tube('neck', start, end, [(0.0, radius), (1.0, radius)], M['face'], n=6)


def revealed():
    make_materials()
    neck()
    features(skull())
    helm()
    hair()
    fallen_hood()


CHEST_OPENING = [3, 3, 21, 27]
ROBE_OPEN = 10
NECKLINE = 1.1


def open_chest():
    levels = [level[:5] + (opening,) for level, opening in
              zip((ringwraith.WAIST_INSIDE, ringwraith.WAIST, ringwraith.CHEST, ringwraith.SHOULDERS), CHEST_OPENING)]
    rings = [ringwraith.cloak_ring(*level, n=ringwraith.N_CHEST) for level in levels]
    verts, faces, _ = loft(rings, closed=False)
    part('cloak-chest', verts, faces, M['cloak'], inside=ringwraith.around(V(0, 0, 0)))
    robe = [ringwraith.robe_ring(*level, spread=ROBE_OPEN) for level in levels[1:3] + [(NECKLINE,) + levels[3][1:]]]
    verts, faces, _ = loft(robe, closed=False)
    part('robe-chest', verts, faces, M['robe'], inside=ringwraith.around(V(0, 0.1, 0)))


def build(knife, sword):
    return ringwraith.build(sword=lambda: gear.long_sword(sword), blade=lambda: ringwraith.knife(knife),
                            head=revealed, chest=open_chest)


def mark_sword():
    forearm = (ringwraith.L_WRIST - ringwraith.L_ELBOW).normalized()
    grip = ringwraith.L_WRIST + gear.SWORD_FIST * forearm
    joint('sword_grip', grip)
    joint('sword_tip', grip + (gear.SWORD_GUARD + gear.SWORD_LENGTH) * gear.SWORD)
    joint('sword_edge', grip + gear.SWORD.cross(V(0, 1, 0)).normalized())


def main():
    moment = stance(lambda: build(RAISED_KNIFE, DRAWN_SWORD))
    rig = build(ringwraith.KNIFE, gear.SWORD)
    mark_sword()
    finish('ringwraith-3', budget=BOOK_BUDGET, rig=rig.booked(moment))


if __name__ == '__main__':
    main()
