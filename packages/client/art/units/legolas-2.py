import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import GEAR_BUDGET, finish, frame, loft, material, part, segment, tube

legolas = importlib.import_module('legolas')
M = legolas.M

QUIVER = 0x7D8070


ALONG = (legolas.QUIVER_TOP - legolas.QUIVER_FOOT).normalized()
QUIVER_FOOT, QUIVER_TOP = legolas.QUIVER_FOOT - 0.08 * ALONG, legolas.QUIVER_TOP + 0.1 * ALONG
QUIVER_RADII = 0.056, 0.072
QUIVER_BANDS = 0.12, 0.5, 0.86
SHEAF = [(0.04, 0.0, 0.3), (-0.038, 0.02, -0.28), (-0.012, -0.044, -0.06), (0.016, 0.046, 0.1), (0.0, 0.0, 0.0),
         (0.03, -0.03, 0.2), (-0.03, -0.02, -0.18), (-0.02, 0.04, -0.1), (0.028, 0.03, 0.16)]


def quiver():
    M['quiver'] = material('quiver', QUIVER, roughness=0.85)
    foot, top = QUIVER_FOOT, QUIVER_TOP
    low, high = QUIVER_RADII
    along = (top - foot).normalized()
    tube('quiver', foot, top, [(0, low), (1, high)], M['quiver'], n=6)
    for k, t in enumerate(QUIVER_BANDS):
        r = low + (high - low) * t + 0.007
        tube(f'quiver-band-{k}', foot.lerp(top, t - 0.035), foot.lerp(top, t + 0.035), [(0, r), (1, r)], M['trim'], n=6)
    ring = segment(foot, top, [(0, low)], 6)[0]
    verts = ring + [foot - 0.04 * along]
    part('quiver-foot', verts, [(i, (i + 1) % 6, 6) for i in range(6)], M['quiver'], inside=foot)
    rim = segment(top - 0.04 * along, top + 0.01 * along, [(0, high + 0.008), (1, high + 0.008)], 6)
    verts, faces, _ = loft(rim)
    faces.append(tuple(range(6, 12)))
    part('quiver-rim', verts, faces, M['trim'], inside=top - 0.02 * along)
    across, other = frame(along)
    for k, (du, dv, tilt) in enumerate(SHEAF):
        base = top + du * across + dv * other - 0.01 * along
        up = (along + tilt * across + 0.5 * tilt * other).normalized()
        legolas.fletching(f'fletching-{k}', base, up, 0.22, 0.03)


def main():
    rig = legolas.build(quiver=quiver)
    finish('legolas-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
