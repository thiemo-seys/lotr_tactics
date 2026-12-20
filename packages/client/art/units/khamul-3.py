import importlib
import math
import os
import sys

import bpy
from mathutils import Vector
from mathutils.geometry import tessellate_polygon

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import (
    MOUNTED_BOOK_BUDGET,
    V,
    cone,
    finish,
    loft,
    material,
    nearest_on_line,
    nearest_on_polyline,
    part,
    tube,
    unbound,
)
from mounts import DOWN_FACE, HEAD_END, HEAD_START, NECK, UP_FACE, head_ring, head_row, neck_ring

khamul = importlib.import_module('khamul')
ringwraith = khamul.ringwraith
M = khamul.M

SHAFT = 0x3A3533
IRON = 0x5A5D62


def make_materials():
    M['shaft'] = material('shaft', SHAFT, roughness=0.7)
    M['iron'] = material('iron', IRON, roughness=0.4, metallic=0.15)


CHANFRON = [0.13, 0.4, 0.63]
CHANFRON_STAND = 0.012
SPIKE_AT, SPIKE_LENGTH = 0.24, 0.15
CRINET_STAND = 0.018


def war_gear(mount):
    make_materials()
    rows = []
    for t in CHANFRON:
        ring = head_ring(*head_row(t), grow=CHANFRON_STAND)
        row = [ring[5].lerp(ring[4], 0.4), ring[5], ring[0], ring[1], ring[1].lerp(ring[2], 0.4)]
        rows.append([mount.turned(p) for p in row])
    verts, faces, _ = loft(rows, closed=False)
    face = nearest_on_polyline([mount.turned(HEAD_START), mount.turned(HEAD_END)])
    part('chanfron', verts, faces, M['iron'], inside=face)
    brow = head_ring(*head_row(SPIKE_AT), grow=CHANFRON_STAND)[0]
    ahead = (UP_FACE - 0.1 * DOWN_FACE).normalized()
    cone('chanfron-spike', mount.turned(brow - 0.01 * ahead), mount.turned(brow + SPIKE_LENGTH * ahead), 0.024,
         M['iron'], n=4, phase=45, back=None)

    bpy.data.objects.remove(bpy.data.objects['horse-mane'])
    rows, crest = [], []
    for c, t, half in NECK:
        ring = neck_ring(c, t, half)
        middle = (ring[0] + ring[3]) / 2
        row = [p + CRINET_STAND * (p - middle).normalized() for p in (ring[5], ring[0], ring[1])]
        row[1] += V(0, 0, 0.012)
        rows.append([mount.turned(p) for p in row])
        crest.append(mount.turned(middle))
    verts, faces, _ = loft(rows, closed=False)
    part('crinet', verts, faces, M['iron'], inside=nearest_on_polyline(crest))


HELM = [
    (0.175, 0.191, 0.174, 0.166, 0.008),
    (0.175, 0.189, 0.172, 0.19, 0.03),
    (0.175, 0.185, 0.168, 0.196, 0.038),
    (0.195, 0.165, 0.15, 0.235, 0.14),
    (0.205, 0.105, 0.1, 0.29, 0.25),
    (0.225, 0.035, 0.035, 0.318, 0.31),
]
HELM_SPIKE = (0.375, 0.25)
N_HELM = 12
HELM_BANDS = [1, 1, 0, 0, 0]


def war_helm():
    make_materials()
    hood_point = khamul.hood_point
    rings = []
    for cb, rx, rb, front, back in HELM:
        ring = []
        for i in range(N_HELM):
            a = math.radians(-90 + 360 * i / N_HELM)
            s = math.sin(a)
            ring.append(hood_point(rx * math.cos(a), front + (back - front) * (1 + s) / 2, cb + rb * s))
        rings.append(ring)
    verts, faces, bands = loft(rings)
    face_mats = [HELM_BANDS[b] for b in bands]
    last = (len(rings) - 1) * N_HELM
    verts.append(hood_point(0, *HELM_SPIKE))
    faces += [(last + i, last + (i + 1) % N_HELM, len(verts) - 1) for i in range(N_HELM)]
    face_mats += [1] * N_HELM
    axis = nearest_on_line(hood_point(0, 0, 0.17), hood_point(0, 1, 0.17))
    part('war-helm', verts, faces, [M['iron'], M['trim']], face_mats, inside=axis)


R_ELBOW, R_WRIST = V(-0.34, 0.035, 0.98), V(-0.39, -0.165, 1.005)
LANCE = V(-0.36, -0.16, 0.92).normalized()
RAISED = (R_ELBOW, R_WRIST, LANCE)
BUTT, TOP = -0.36, 0.58
SHAFT_RADII = (0.021, 0.018)
SOCKET = 0.05
HEAD = [(0.0, 0.028, 0.012, 0.02), (0.24, 0.05, 0.018, 0.017), (0.65, 0.03, 0.011, 0.012)]
HEAD_LENGTH = 0.34
SHOE = 0.07


def lance(grip):
    make_materials()
    butt, socket = grip + BUTT * LANCE, grip + TOP * LANCE
    tube('lance-shaft', butt, socket, [(0, SHAFT_RADII[0]), (1, SHAFT_RADII[1])], M['shaft'], n=6, phase=30)
    neck = socket + SOCKET * LANCE
    tube('lance-socket', socket - 0.01 * LANCE, neck, [(0, 0.024), (1, 0.029)], M['trim'], n=6, phase=30)
    cone('lance-shoe', butt + 0.01 * LANCE, butt - SHOE * LANCE, 0.022, M['trim'], n=6, phase=30)
    width = LANCE.cross(V(0, 1, 0)).normalized()
    side = LANCE.cross(width).normalized()
    ringwraith.blade('lance-head', neck, LANCE, width, side, HEAD_LENGTH, HEAD, [M['blade'], M['fuller']])
    pennon(grip)


PENNON = [
    (0.0, 0.0), (0.0, 1.0), (0.42, 0.9), (1.0, 0.8), (0.7, 0.6), (0.92, 0.42), (0.56, 0.3), (0.62, 0.08),
    (0.3, 0.1),
]
PENNON_FROM, PENNON_HIGH, PENNON_LONG = 0.36, 0.2, 0.31
FLY = V(-0.8, 0.42, 0)
RIPPLE = 0.025


def pennon(grip):
    hoist = grip + PENNON_FROM * LANCE
    out = (FLY - FLY.dot(LANCE) * LANCE).normalized()
    normal = LANCE.cross(out)

    def place(u, v):
        return hoist + u * PENNON_LONG * out + v * PENNON_HIGH * LANCE + RIPPLE * math.sin(math.pi * 1.5 * u) * normal

    verts = [place(u, v) for u, v in PENNON]
    triangles = tessellate_polygon([[Vector((u, v, 0)) for u, v in PENNON]])
    part('pennon', verts, [tuple(t) for t in triangles], M['cloak'], outward=normal)


def main():
    khamul.build(lance=lance, helm=war_helm, barding=war_gear, arm=RAISED, rigged=False)
    unbound()
    finish('khamul-3', budget=MOUNTED_BOOK_BUDGET)


if __name__ == '__main__':
    main()
