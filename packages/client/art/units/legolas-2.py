import importlib
import math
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
SIDES, PHASE = 8, 22.5
BODY = [(0.0, 0.05), (0.07, 0.056), (0.55, 0.065), (1.0, 0.072)]
BANDS = [(0.12, 0.036), (0.5, 0.036), (0.86, 0.044)]
BAND_RISE = 0.006
RIM = [(-0.04, 0.008), (0.012, 0.013), (0.012, -0.004), (-0.025, -0.004)]
CHAPE = [(0.05, 0.004), (0.0, 0.004)]
CHAPE_POINT = 0.04
SPRIGS = (0.31, 0.69)
VINE = [(0.0, -42, 0.05, 0.011), (0.024, 42, 0.05, 0.011), (0.048, -42, 0.048, 0.01), (0.066, 0, 0.056, 0.012)]
SHEAF = [(0.04, 0.0, 0.3), (-0.038, 0.02, -0.28), (-0.012, -0.044, -0.06), (0.016, 0.046, 0.1), (0.0, 0.0, 0.0),
         (0.03, -0.03, 0.2), (-0.03, -0.02, -0.18), (-0.02, 0.04, -0.1), (0.028, 0.03, 0.16)]


def length():
    return (QUIVER_TOP - QUIVER_FOOT).length


def ring_at(t, grow=0.0):
    return segment(QUIVER_FOOT, QUIVER_TOP, [(t, legolas.radius_at(BODY, t) + grow)], SIDES, PHASE)[0]


def quiver():
    M['quiver'] = material('quiver', QUIVER, roughness=0.85)
    body = tube('quiver', QUIVER_FOOT, QUIVER_TOP, BODY, M['quiver'], n=SIDES, phase=PHASE)
    shell = legolas.Shell([v.co for v in body.data.vertices], [p.vertices for p in body.data.polygons],
                          QUIVER_FOOT)
    bands()
    chape()
    rim()
    sprigs(shell)
    sheaf()


def bands():
    for k, (t, width) in enumerate(BANDS):
        half = width / length() / 2
        rings = [ring_at(t - half, BAND_RISE), ring_at(t + half, BAND_RISE)]
        verts, faces, _ = loft(rings)
        part(f'quiver-band-{k}', verts, faces, M['trim'], inside=QUIVER_FOOT.lerp(QUIVER_TOP, t))


def chape():
    rings = [ring_at(t / length(), grow) for t, grow in CHAPE]
    verts, faces, _ = loft(rings)
    point = QUIVER_FOOT - CHAPE_POINT * ALONG
    verts.append(point)
    last = SIDES * (len(rings) - 1)
    faces += [(last + i, last + (i + 1) % SIDES, len(verts) - 1) for i in range(SIDES)]
    part('quiver-chape', verts, faces, M['trim'], inside=QUIVER_FOOT)


def rim():
    top = legolas.radius_at(BODY, 1.0)
    rings = [segment(QUIVER_TOP + d * ALONG, QUIVER_TOP + ALONG, [(0, top + grow)], SIDES, PHASE)[0]
             for d, grow in RIM]
    verts, faces, _ = loft(rings, closed=True)
    face_mats = [0] * len(faces)
    floor = len(verts) - SIDES
    faces.append(tuple(range(floor, floor + SIDES)))
    face_mats.append(1)
    part('quiver-rim', verts, faces, [M['trim'], M['boots']], face_mats, inside=rim_inside(top))


def rim_inside(top):
    def inside(c):
        axis = QUIVER_TOP + (c - QUIVER_TOP).dot(ALONG) * ALONG
        away = c - axis
        if away.length < 0.01:
            return c - 0.01 * ALONG
        if away.length < top - 0.002:
            return axis + 2 * away
        return QUIVER_TOP - 0.06 * ALONG

    return inside


def sprigs(shell):
    _, across, out = legolas.quiver_axes()
    for k, t in enumerate(SPRIGS):
        stem = QUIVER_FOOT.lerp(QUIVER_TOP, t)
        for j, (up, angle, reach, width) in enumerate(VINE):
            way = math.cos(math.radians(angle)) * ALONG + math.sin(math.radians(angle)) * across
            base = shell.above(stem + up * ALONG, out, 0.002)
            tip = shell.above(stem + up * ALONG + reach * way, out, 0.002)
            legolas.leaf(f'quiver-leaf-{k}-{j}', base, tip, out, width, M['trim'])


def sheaf():
    across, other = frame(ALONG)
    for k, (du, dv, tilt) in enumerate(SHEAF):
        base = QUIVER_TOP + du * across + dv * other - 0.01 * ALONG
        up = (ALONG + tilt * across + 0.5 * tilt * other).normalized()
        legolas.fletching(f'fletching-{k}', base, up, 0.22, 0.03)


def main():
    rig = legolas.build(quiver=quiver)
    finish('legolas-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
