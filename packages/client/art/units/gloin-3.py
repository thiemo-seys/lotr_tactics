import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from book import stance
from character.book.gloin import draped, envoy
from kit import BOOK_BUDGET, V, bent_tube, bone, box, cone, ellipse, finish, loft, material, part, tube
from rig import joint

gloin = importlib.import_module('gloin')
M = gloin.M

DIAMOND = 0xEEF2F6

N_CAP = 12
CAP = [(0.998, 0.153, 0.17, 0.002, 0.008), (1.046, 0.12, 0.134, 0.0, 0.006), (1.076, 0.06, 0.066, 0.0, 0.0)]
CAP_TOP = V(0, 0.0, 1.086)
FALL = (62, 298, 11, [
    (1.0, 0.15, 0.17, 0.004, 0.0, 0.0),
    (0.92, 0.166, 0.186, 0.01, 0.012, 0.0),
    (0.842, 0.166, 0.196, 0.022, 0.012, 0.03),
])
TAIL = [V(0, 0.186, 0.94), V(0, 0.226, 0.86), V(0, 0.252, 0.78)]
TAIL_RADII = [(0.04, 0.03), (0.034, 0.026), (0.026, 0.02)]
TAIL_END = V(0, 0.262, 0.716)
TAIL_RING = 0.45

HOOD_BACK = [
    (V(0, 0.2, 0.855), V(0.135, 0.105, 0.835), 2.0),
    (V(0, 0.245, 0.83), V(0.155, 0.12, 0.822), 2.0),
    (V(0, 0.302, 0.852), V(0.184, 0.146, 0.836), 2.0),
    (V(0, 0.348, 0.774), V(0.224, 0.2, 0.772), 1.7),
    (V(0, 0.364, 0.66), V(0.202, 0.294, 0.676), 1.6),
]
HOOD_BACK_PEAK = V(0, 0.352, 0.5)
HOOD_BACK_LINED = 2

CHAIN = [V(0.205, -0.2, 0.765), V(0.174, -0.3, 0.676), V(0.124, -0.388, 0.604), V(0.058, -0.412, 0.572),
         V(0.0, -0.414, 0.565)]
LINKS = 15
LINK = (0.01, 0.017, 0.015)
PENDANT = V(0, -0.418, 0.53)
BELT_PLATES = [22.5, 67.5, 112.5, 157.5]
STONES = 2


def bare_head():
    M['diamond'] = material('diamond', DIAMOND, roughness=0.2)
    gloin.hair_front()
    cap()
    gloin.hair_layer('hair-fall', FALL)
    tail()
    with bone('spine'):
        hood_back()


def cap():
    rings = []
    for z, rx, ry, cy, ridge in CAP:
        ring = ellipse(0, cy, z, rx, ry, N_CAP, 15)
        rings.append([p + (ridge * V(p.x, p.y - cy, 0).normalized() if i % 2 else V(0, 0, 0))
                      for i, p in enumerate(ring)])
    verts, faces, _ = loft(rings)
    apex, last = len(verts), (len(rings) - 1) * N_CAP
    verts.append(CAP_TOP)
    faces += [(last + i, last + (i + 1) % N_CAP, apex) for i in range(N_CAP)]
    part('hair-cap', verts, faces, M['grey'], inside=V(0, 0.0, 0.95))


def tail():
    bent_tube('hair-tail', TAIL, TAIL_RADII, M['grey'], n=5, phase=90, side=V(1, 0, 0), end=TAIL_END)
    a, b = TAIL[0], TAIL[1]
    at = a.lerp(b, TAIL_RING)
    way = (b - a).normalized()
    tube('hair-ring', at - 0.016 * way, at + 0.016 * way, [(0, 0.046), (1, 0.042)], M['trim'], n=6, phase=30,
         squash=0.78)


def hood_back():
    rows = []
    for centre, end, q in HOOD_BACK:
        row = []
        for i in range(7):
            u = (i - 3) / 3
            w = 1 - abs(u) ** q
            row.append(V(u * end.x, end.y + (centre.y - end.y) * w, end.z + (centre.z - end.z) * w))
        rows.append(row)
    verts, faces, bands = loft(rows, closed=False)
    face_mats = [1 if b < HOOD_BACK_LINED else 0 for b in bands]
    last = (len(rows) - 1) * 7
    verts.append(HOOD_BACK_PEAK)
    faces += [(last + i, last + i + 1, len(verts) - 1) for i in range(6)]
    face_mats += [0] * 6
    part('hood-back', verts, faces, [M['team'], M['lining']], face_mats, inside=V(0, 0.2, 0.75))


def chain_path():
    left = CHAIN
    return [V(-p.x, p.y, p.z) for p in left] + [V(p.x, p.y, p.z) for p in reversed(left[:-1])]


def along(points, t):
    lengths = [(b - a).length for a, b in zip(points, points[1:])]
    goal = t * sum(lengths)
    for (a, b), length in zip(zip(points, points[1:]), lengths):
        if goal <= length:
            return a.lerp(b, goal / length), (b - a).normalized()
        goal -= length
    return points[-1], (points[-1] - points[-2]).normalized()


def riches():
    joint('chain_top', (CHAIN[0] + V(-CHAIN[0].x, CHAIN[0].y, CHAIN[0].z)) / 2)
    joint('chain_foot', PENDANT)
    with bone('chain'):
        points = chain_path()
        for k in range(LINKS):
            at, way = along(points, (k + 0.5) / LINKS)
            out = V(0, -1, 0.35)
            out = (out - out.dot(way) * way).normalized()
            mat = M['diamond'] if k % 2 else M['trim']
            box(f'chain-{k}', at, [out, way, way.cross(out)], LINK, mat, 0.7)
        face = V(0, -1, 0.2).normalized()
        tube('pendant-setting', PENDANT - 0.004 * face, PENDANT - 0.02 * face, [(0, 0.042), (1, 0.04)], M['trim'],
             n=6, phase=30)
        cone('pendant', PENDANT - 0.016 * face, PENDANT - 0.05 * face, 0.034, M['diamond'], n=6, phase=30,
             back=PENDANT)
    with bone('hips'):
        for a in BELT_PLATES:
            for s in (-1, 1):
                at, out = gloin.on_belt(270 + s * a, 0.006)
                out = out.normalized()
                axes = [out, V(-out.y, out.x, 0), V(0, 0, 1)]
                box(f'belt-plate-{s}-{a}', at, axes, (0.008, 0.042, 0.03), M['trim'], 0.82)
                if a in BELT_PLATES[:STONES]:
                    cone(f'belt-stone-{s}-{a}', at + 0.006 * out, at + 0.022 * out, 0.016, M['diamond'], n=4,
                         phase=45, back=None)


def main():
    moment = stance(lambda: gloin.build(hood_made=bare_head, attire=riches))
    rig = gloin.build(hood_made=bare_head, attire=riches)
    rig.bones['chain'] = ('spine', 'chain_top', 'chain_foot')
    rig.specs = draped(rig.specs)
    finish('gloin-3', budget=BOOK_BUDGET, rig=rig.booked(moment, adjust=envoy))


if __name__ == '__main__':
    main()
