import importlib
import math
import os
import sys
from itertools import pairwise

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import GEAR_BUDGET, V, bent_tube, bone, finish, material, part, path_rings, wind

ugluk = importlib.import_module('ugluk')
M = ugluk.M
TORSO = ugluk.TORSO
surface, surface_ring = ugluk.surface, ugluk.surface_ring

HORN = 0xC2AE86


STRAP = 0.028
STRAP_RUN = ((-0.2, 0.975), (0.205, 0.705))
STRAP_OFF = 0.026
BELT_RING = (0.25, 0.2, 0.02)
BELT_Z = (0.66, 0.76)
HANG = V(0.255, 0.025, 0.655)
HORN_LINE = [V(0.262, 0.025, 0.676), V(0.274, 0.025, 0.646), V(0.316, 0.027, 0.572),
             V(0.345, 0.03, 0.485), V(0.345, 0.034, 0.4), V(0.336, 0.036, 0.35)]
HORN_RADII = [0.016, 0.02, 0.031, 0.045, 0.06, 0.072]
HORN_BANDS = [1, 0, 0, 0, 1]


def octagon_y(x, rx, ry, cy, side):
    angles = (math.radians(a) for a in (202.5, 247.5, 292.5, 337.5))
    corners = [(rx * math.cos(a), ry * math.sin(a)) for a in angles]
    x = min(max(x, corners[0][0]), corners[-1][0])
    for (x0, y0), (x1, y1) in pairwise(corners):
        if x0 <= x <= x1:
            depth = y0 + (x - x0) / (x1 - x0) * (y1 - y0)
            return cy + depth if side < 0 else cy - depth
    raise ValueError(x)


def facet(x, z):
    rx = surface_ring(z)[0]
    corner = 0.383 * rx
    band = sum(z > ring[0] for ring in TORSO)
    return (x > -corner) + (x > corner), band


def strap_run(side):
    (x0, z0), (x1, z1) = STRAP_RUN

    def at(t):
        return x0 + t * (x1 - x0), z0 + t * (z1 - z0)

    ts = [0.0, 1.0]
    steps = 64
    for k in range(steps):
        a, b = k / steps, (k + 1) / steps
        if facet(*at(a)) != facet(*at(b)):
            for _ in range(20):
                m = (a + b) / 2
                a, b = (m, b) if facet(*at(a)) == facet(*at(m)) else (a, m)
            ts.append((a + b) / 2)
    points = []
    for t in sorted(ts):
        x, z = at(t)
        y = surface(x, z, side) + side * STRAP_OFF
        if BELT_Z[0] <= z <= BELT_Z[1]:
            belt_y = octagon_y(x, *BELT_RING, side) + side * 0.012
            y = max(y, belt_y) if side > 0 else min(y, belt_y)
        points.append(V(x, y, z))
    return points


def on_belt(p):
    return 'hips' if p.z < BELT_Z[1] else None


def baldric():
    line = strap_run(-1) + [HANG] + strap_run(1)[::-1]
    verts, faces = [], []
    for k, p in enumerate(line):
        ahead = line[min(k + 1, len(line) - 1)] - line[max(k - 1, 0)]
        rx, ry, cy = surface_ring(min(max(p.z, 0.5), 1.1))
        out = V(p.x / (rx * rx), (p.y - cy) / (ry * ry), 0).normalized()
        if p is HANG:
            out = V(1, 0, 0)
        across = ahead.cross(out).normalized()
        verts += [p - STRAP * across, p + STRAP * across]
        if k:
            faces.append((2 * k - 2, 2 * k - 1, 2 * k + 1, 2 * k))
    with bone('spine', follows=on_belt):
        part('baldric', verts, wind(verts, faces, inside=lambda c: V(0, 0.02, c.z)), M['leather'])


def horn():
    with bone('hips'):
        bent_tube('horn', HORN_LINE, HORN_RADII, [M['horn'], M['trim']], HORN_BANDS, n=6, start='cap')
        bell = path_rings(HORN_LINE, HORN_RADII, n=6)[-1]
        part('bell', bell, [tuple(range(6))], M['mouth'], outward=HORN_LINE[-1] - HORN_LINE[-2])


def war_horn():
    M['horn'] = material('horn', HORN, roughness=0.6)
    baldric()
    horn()


def main():
    rig = ugluk.build(horn=war_horn)
    finish('ugluk-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
