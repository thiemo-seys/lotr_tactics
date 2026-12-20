import importlib
import math
import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import GEAR_BUDGET, V, finish, loft, part

gorbag = importlib.import_module('gorbag')
M = gorbag.M
h = gorbag.h
HEAD_SCALE = gorbag.HEAD_SCALE

N_HELM = 12
HELM_PHASE = -75
RIM = (0.1855, 0.031, 0.0045)
BAND = 0.034
LIFT = 0.012
LIP = 0.007
DOME = [(0.45, 0.94), (0.8, 0.58)]
AXIS_Y = (-0.01, 0.03)
HELM_TOP = (0, 0.03, 0.392)
HELM_INSIDE = (0, 0.01, 0.16)
HELM_MATS = [0, 0, 1, 1]
RIBS = (1, 4, 7, 10)
RIB_HALF = 0.2
RIB_RISE = 0.008
RIB_RIVET = 0.3

NASAL = [(0.246, 0.026), (0.212, 0.026), (0.172, 0.021)]
NASAL_TIP = 0.146
NASAL_LIFT = 0.005
NASAL_RISE = 0.006

MOON_Z = 0.283
MOON_R = 0.033
MOON_LIFT = 0.004
MOON_EYE = [(0.006, 0.008), (0.024, 0.01), (0.014, -0.006)]


def helm_angles():
    return [math.radians(HELM_PHASE + 360 * k / N_HELM) for k in range(N_HELM)]


def rim_z(a):
    c0, c1, c2 = RIM
    return c0 - c1 * math.sin(a) + c2 * math.cos(2 * a)


def axis(t, z):
    p = h(0, AXIS_Y[0] + (AXIS_Y[1] - AXIS_Y[0]) * t, 0)
    return V(p.x, p.y, z)


def surface(tris, a, z, lift, t=0.0):
    way = V(math.cos(a), math.sin(a), 0)
    hit = gorbag.cast(tris, axis(t, z), way)
    if hit is None:
        return None
    return hit + lift * way


def dome_ring(tris, band, t, s):
    ring = []
    top = h(*HELM_TOP).z
    for a, p in zip(helm_angles(), band):
        z = p.z + (top - p.z) * t
        centre = axis(t, z)
        point = centre + s * V(p.x - centre.x, p.y - centre.y, 0)
        floor = surface(tris, a, z, LIFT, t)
        if floor is not None and (floor - centre).length > (point - centre).length:
            point = floor
        ring.append(point)
    return ring


def band_ring(tris, rise, lift):
    return [surface(tris, a, h(0, 0, rim_z(a) + rise).z, lift) for a in helm_angles()]


def shell(tris):
    rim = band_ring(tris, 0.0, LIFT + LIP)
    band_out = band_ring(tris, BAND, LIFT + LIP)
    band_in = band_ring(tris, BAND, LIFT)
    rings = [rim, band_out, band_in] + [dome_ring(tris, band_in, t, s) for t, s in DOME]
    verts, faces, bands = loft(rings)
    face_mats = [HELM_MATS[min(b, len(HELM_MATS) - 1)] for b in bands]
    apex, last = len(verts), (len(rings) - 1) * N_HELM
    verts.append(h(*HELM_TOP))
    faces += [(last + i, last + (i + 1) % N_HELM, apex) for i in range(N_HELM)]
    face_mats += [1] * N_HELM
    part('helm', verts, faces, [M['trim'], M['iron']], face_mats, inside=h(*HELM_INSIDE))
    return rings[2:] + [[h(*HELM_TOP)] * N_HELM]


def out_of_helm(p):
    return (p - h(*HELM_INSIDE)).normalized()


def ribs(stations):
    for k in RIBS:
        rows = []
        for ring in stations[:-1]:
            middle = ring[k]
            out = out_of_helm(middle)
            rows.append([ring[k].lerp(ring[(k - 1) % N_HELM], RIB_HALF) + 0.002 * out, middle + RIB_RISE * out,
                         ring[k].lerp(ring[(k + 1) % N_HELM], RIB_HALF) + 0.002 * out])
        verts, faces, _ = loft(rows, closed=False)
        tip = len(verts)
        verts.append(stations[-1][k] + 0.004 * out_of_helm(stations[-2][k]))
        last = 3 * (len(rows) - 1)
        faces += [(last, last + 1, tip), (last + 1, last + 2, tip)]
        part(f'helm-rib-{k}', verts, faces, M['iron'], inside=h(*HELM_INSIDE))
        foot = rows[0][1].lerp(rows[1][1], RIB_RIVET)
        gorbag.rivet(f'helm-rivet-{k}', foot, out_of_helm(foot))


def face_tris():
    return gorbag.triangles([bpy.data.objects[name] for name in ('skull', 'brow', 'snout', 'helm')])


def nasal(tris):
    rows = []
    for z, half in NASAL:
        row = [gorbag.on_face(tris, x, z, NASAL_LIFT) for x in (-half, 0.0, half)]
        if rows:
            row = [V(p.x, min(p.y, above.y), p.z) for p, above in zip(row, rows[-1])]
        rows.append(row)
    for row in rows:
        row[1] -= V(0, NASAL_RISE, 0)
    verts, faces, _ = loft(rows, closed=False)
    tip = h(0, 0, NASAL_TIP)
    verts.append(V(0, rows[-1][1].y + 0.5 * NASAL_RISE, tip.z))
    last = 3 * (len(rows) - 1)
    faces += [(last, last + 1, len(verts) - 1), (last + 1, last + 2, len(verts) - 1)]
    part('nose-guard', verts, faces, M['iron'], outward=V(0, -1, 0))


def moon(tris):
    def at(x, z):
        return gorbag.on_face(tris, x, z, 0.0)

    centre = at(0, MOON_Z)
    out = (at(0.02, MOON_Z) - centre).cross(at(0, MOON_Z + 0.02) - centre).normalized()
    if out.y > 0:
        out = -out
    across = V(1, 0, 0)
    up = out.cross(across).normalized()
    if up.z < 0:
        up = -up
    base = centre + MOON_LIFT * out
    r = MOON_R * HEAD_SCALE
    ring = [base + r * (math.cos(a) * across + math.sin(a) * up)
            for a in (math.radians(30 + 60 * k) for k in range(6))]
    part('helm-moon', ring + [base + 0.008 * out], [(k, (k + 1) % 6, 6) for k in range(6)], M['bone'],
         outward=out)
    for s in (-1, 1):
        verts = [base + 0.009 * out + HEAD_SCALE * (s * x * across + z * up) for x, z in MOON_EYE]
        part(f'helm-moon-eye-{s}', verts, [(0, 1, 2)], M['eyes'], outward=out)


def helm():
    stations = shell(gorbag.triangles([bpy.data.objects['skull']]))
    ribs(stations)
    tris = face_tris()
    nasal(tris)
    moon(tris)


def main():
    rig = gorbag.build(helm=helm)
    finish('gorbag-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
