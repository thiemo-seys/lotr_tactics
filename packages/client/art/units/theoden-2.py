import importlib
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import MOUNTED_GEAR_BUDGET, V, bone, finish, loft, nearest_on_polyline, part
from mounts import CLOTH, barrel_ring, body_row

theoden = importlib.import_module('theoden')
M = theoden.M
LEANING = theoden.LEANING

N_CLOAK = 13
CLOAK_BACK = [
    (1.13, 1.13, 0.27, 0.20, 0.05, 30, 0.0),
    (1.0, 1.0, 0.256, 0.202, 0.064, 24, 0.016),
    (0.86, 0.8, 0.245, 0.21, 0.09, 14, 0.026),
]
CLOAK_CROUP = [
    (0.32, 0.34, 0.03, 0.47, 0.06, 0.53, 0.21, 0.032),
    (0.39, 0.47, 0.04, 0.53, 0.09, 0.6, 0.3, 0.038),
]
CLOAK_SWEEP = V(-0.06, 0.0, 0.03)
CLOAK_OVER = (3, 2, 1, 0, 9, 8, 7)
CLOAK_DAGS = [0.06, 0.085]
CLOAK_TAILS = [(2, 0.05), (4, 0.035), (8, 0.035), (10, 0.05)]
CLOAK_INSIDE = [V(0, 0.05, 1.2), V(0, 0.05, 0.85), V(0, 0.3, 0.6), V(0, 0.6, 0.6)]
CLOAK_BONES = ['cape', 'cape', 'hips', 'mount_body', 'mount_body']


def resampled(points, n):
    lengths = [0.0]
    for a, b in zip(points, points[1:]):
        lengths.append(lengths[-1] + (b - a).length)
    out = []
    for k in range(n):
        at = lengths[-1] * k / (n - 1)
        i = max(j for j in range(len(points) - 1) if lengths[j] <= at + 1e-9)
        i = min(i, len(points) - 2)
        t = (at - lengths[i]) / (lengths[i + 1] - lengths[i])
        out.append(points[i].lerp(points[i + 1], t))
    return out


def back_row(middle, edge, rx, ry, cy, spread, fold):
    row = []
    for i in range(N_CLOAK):
        a = math.radians(spread + (180 - 2 * spread) * i / (N_CLOAK - 1))
        r = 1 + (fold / ry if i % 2 else -0.35 * fold / ry)
        z = edge + (middle - edge) * math.sin(a) ** 2
        row.append(LEANING @ V(r * rx * math.cos(a), cy + r * ry * math.sin(a), z))
    return row


def croup_row(shape, y, off, left_hem, left_flare, right_hem, right_flare, fold):
    ring = [V(p.x, y, p.z) for p in barrel_ring(*body_row(shape), grow=CLOTH + off)]
    across = [ring[i] for i in CLOAK_OVER]
    across[-2] += 0.4 * CLOAK_SWEEP
    across[-1] += CLOAK_SWEEP
    left, right = across[0], across[-1]
    row = resampled([V(left.x + left_flare, y, left_hem)] + across + [V(right.x - right_flare, y, right_hem)],
                    N_CLOAK)
    centre = V(0, y, 0.6)
    return [p + (fold if i % 2 else -0.3 * fold) * V(p.x, 0, p.z - centre.z).normalized() for i, p in enumerate(row)]


def draped_rows():
    return [back_row(*level) for level in CLOAK_BACK] + [croup_row(*level) for level in CLOAK_CROUP]


def cloak(rows=None, row_bones=CLOAK_BONES, inside=None):
    rows = rows or draped_rows()
    verts, faces, _ = loft(rows, closed=False)
    width = N_CLOAK
    bones = [b for b in row_bones for _ in range(width)]
    for r, drop in zip(range(len(CLOAK_BACK) - 1, len(rows) - 1), CLOAK_DAGS):
        for i in (0, width - 1):
            a, b = r * width + i, (r + 1) * width + i
            verts.append((verts[a] + verts[b]) / 2 - V(0, 0, drop))
            faces.append((a, b, len(verts) - 1))
            bones.append(row_bones[r + 1])
    last = (len(rows) - 1) * width
    for i, reach in CLOAK_TAILS:
        a, b = verts[last + i], verts[last + i + 1]
        verts.append((a + b) / 2 + V(0, reach, -0.5 * reach))
        faces.append((last + i, last + i + 1, len(verts) - 1))
        bones.append(row_bones[-1])

    def follows(p):
        return bones[min(range(len(verts)), key=lambda k: (verts[k] - p).length_squared)]

    with bone('cape', follows=follows):
        part('cloak', verts, faces, M['team'], inside=inside or nearest_on_polyline(CLOAK_INSIDE))


def main():
    rig = theoden.build(cloak=cloak)
    finish('theoden-2', budget=MOUNTED_GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
