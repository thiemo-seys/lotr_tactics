import importlib
import math
import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import GEAR_BUDGET, V, cone, finish, loft, part

shagrat = importlib.import_module('shagrat')
M = shagrat.M
h = shagrat.h
HEAD_SCALE = shagrat.HEAD_SCALE

N_HELM = 12
HELM_PHASE = -75
RIM = (0.2075, 0.035, -0.0025)
BAND = 0.034
LIFT = 0.012
LIP = 0.008
DOME = [(0.4, 0.92), (0.75, 0.56)]
AXIS_Y = (-0.02, 0.02)
HELM_TOP = (0, 0.02, 0.43)
HELM_INSIDE = (0, 0.0, 0.2)
HELM_MATS = [0, 0, 1, 1]
SPIKE = (0, 0.04, 0.5)
RIBS = (1, 4, 7, 10)
RIB_HALF = 0.2
RIB_RISE = 0.008
RIB_RIVET = 0.3

NASAL = [(0.258, 0.026), (0.222, 0.026), (0.188, 0.021)]
NASAL_TIP = 0.158
NASAL_LIFT = 0.005
NASAL_RISE = 0.006

EYE_Z = 0.31
EYE = [(-0.064, 0.0), (-0.032, 0.022), (0.032, 0.022), (0.064, 0.0), (0.032, -0.02), (-0.032, -0.02)]
EYE_FACES = [(0, 1, 5), (1, 2, 4, 5), (2, 3, 4)]
EYE_RIM = 1.25
SLIT = [(0.0, 0.02), (0.009, 0.0), (0.0, -0.018), (-0.009, 0.0)]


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
    hit = shagrat.cast(tris, axis(t, z), way)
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
        part(f'helm-rib-{k}', verts, faces, M['plate'], inside=h(*HELM_INSIDE))
        foot = rows[0][1].lerp(rows[1][1], RIB_RIVET)
        shagrat.rivet(f'helm-rivet-{k}', foot, out_of_helm(foot), 0.012, 0.01)


def face_tris():
    return shagrat.triangles([bpy.data.objects[name] for name in ('skull', 'brow', 'snout', 'helm')])


def nasal(tris):
    rows = []
    for z, half in NASAL:
        row = [shagrat.on_face(tris, x, z, NASAL_LIFT) for x in (-half, 0.0, half)]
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


def device(tris):
    def on_helm(points, lift, grow=1.0):
        return [shagrat.on_face(tris, grow * x, EYE_Z + grow * z, lift) for x, z in points]

    part('helm-eye-rim', on_helm(EYE, 0.004, EYE_RIM), EYE_FACES, M['pupil'], outward=V(0, -1, 0))
    part('helm-eye', on_helm(EYE, 0.007), EYE_FACES, M['device'], outward=V(0, -1, 0))
    part('helm-pupil', on_helm(SLIT, 0.01), [(0, 1, 2, 3)], M['pupil'], outward=V(0, -1, 0))


def helm():
    stations = shell(shagrat.triangles([bpy.data.objects['skull']]))
    ribs(stations)
    cone('helm-spike', h(*HELM_TOP) - V(0, 0, 0.02), h(*SPIKE), 0.03, M['trim'], n=4, back=None)
    tris = face_tris()
    nasal(tris)
    device(tris)


def main():
    rig = shagrat.build(helm=helm)
    finish('shagrat-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()
