import importlib
import math
import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from book import Stance
from character.book.lurtz import rebound, trailing
from character.book.ugluk import CLOTHS
from kit import BOOK_BUDGET, V, finish, loft, part
from rig import joint

ugluk = importlib.import_module('ugluk')
gear = importlib.import_module('ugluk-2')
M = ugluk.M
h, HEAD_SCALE = ugluk.h, ugluk.HEAD_SCALE

AIM_YAW = 60

N_HELM = 12
HELM_PHASE = -90
RIM = (0.19875, 0.0425, 0.00625)
BAND = 0.036
LIFT = 0.012
LIP = 0.008
FLARE = 0.03
DOME = [(0.45, 0.94), (0.8, 0.58)]
AXIS_Y = (-0.01, 0.02)
HELM_TOP = (0, 0.02, 0.418)
HELM_INSIDE = (0, 0.0, 0.2)
HELM_MATS = [0, 0, 1, 1]
RIVETS = (1, 3, 5, 7, 9, 11)

RUNE = [(-0.055, 0.336), (0.045, 0.31), (-0.045, 0.286), (0.055, 0.26)]
RUNE_WIDTH = 0.016
RUNE_LIFT = 0.004

COMB = [(50, 0.012), (64, 0.05), (80, 0.078), (98, 0.09), (116, 0.084), (134, 0.064), (150, 0.036), (164, 0.01)]
COMB_HALF = 0.016
COMB_SINK = 0.01

FLAPS = {'front': (V(0, -0.176, 0.7), V(0, -0.23, 0.4)), 'back': (V(0, 0.216, 0.7), V(0, 0.27, 0.4))}
MANE_ROOT, MANE_FOOT = V(0, 0.17, 0.93), V(0, 0.25, 0.62)
MANE = ('mane', 'mane-layer', 'mane-lock-')
BONES = {'flap_front': ('hips', 'flap_front_top', 'flap_front_hem'), 'flap_back': ('hips', 'flap_back_top', 'flap_back_hem'),
         'mane': ('spine', 'mane_root', 'mane_foot')}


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
    hit = ugluk.cast(tris, axis(t, z), way)
    if hit is None:
        return None
    return hit + lift * way


def flare(a):
    return FLARE * max(0.0, math.sin(a)) ** 2


def band_ring(tris, rise, lift, flared=False):
    return [surface(tris, a, h(0, 0, rim_z(a) + rise).z, lift + (flare(a) if flared else 0.0))
            for a in helm_angles()]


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


def shell(tris):
    rim = band_ring(tris, 0.0, LIFT + LIP, flared=True)
    band_out = band_ring(tris, BAND, LIFT + LIP)
    band_in = band_ring(tris, BAND, LIFT)
    rings = [rim, band_out, band_in] + [dome_ring(tris, band_in, t, s) for t, s in DOME]
    verts, faces, bands = loft(rings)
    face_mats = [HELM_MATS[min(b, len(HELM_MATS) - 1)] for b in bands]
    apex, last = len(verts), (len(rings) - 1) * N_HELM
    verts.append(h(*HELM_TOP))
    faces += [(last + i, last + (i + 1) % N_HELM, apex) for i in range(N_HELM)]
    face_mats += [1] * N_HELM
    obj = part('helm', verts, faces, [M['trim'], M['iron']], face_mats, inside=h(*HELM_INSIDE))
    for k in RIVETS:
        at = rim[k].lerp(band_out[k], 0.5)
        ugluk.rivet(f'helm-rivet-{k}', at, at - h(*HELM_INSIDE), 0.016, 0.012)
    return obj


def rune(tris):
    verts, faces = [], []
    for k, (x, z) in enumerate(RUNE):
        verts += [ugluk.on_face(tris, x, z + RUNE_WIDTH, RUNE_LIFT), ugluk.on_face(tris, x, z - RUNE_WIDTH, RUNE_LIFT)]
        if k:
            faces.append((2 * k - 2, 2 * k - 1, 2 * k + 1, 2 * k))
    part('rune', verts, faces, M['steel'], outward=V(0, -1, 0))


def comb(tris):
    centre = h(*HELM_INSIDE) + V(ugluk.SEAM, 0, 0)
    feet, tops = [], []
    for degrees, height in COMB:
        a = math.radians(degrees)
        way = V(0, -math.cos(a), math.sin(a))
        foot = ugluk.cast(tris, centre + way, -way)
        feet.append(foot - COMB_SINK * way)
        tops.append(foot + HEAD_SCALE * height * way)
    n = len(COMB)
    verts = [p + V(s * COMB_HALF, 0, 0) for s in (-1, 1) for p in feet]
    verts += [p + V(s * 0.8 * COMB_HALF, 0, 0) for s in (-1, 1) for p in tops]
    faces = []
    for k in range(n - 1):
        faces.append((k, k + 1, 2 * n + k + 1, 2 * n + k))
        faces.append((n + k, n + k + 1, 3 * n + k + 1, 3 * n + k))
        faces.append((2 * n + k, 2 * n + k + 1, 3 * n + k + 1, 3 * n + k))
    faces += [(0, n, 3 * n, 2 * n), (n - 1, 2 * n - 1, 4 * n - 1, 3 * n - 1)]
    part('comb', verts, faces, M['trim'], inside=lambda c: centre + 0.5 * (c - centre))


def helm():
    tris = ugluk.triangles([bpy.data.objects[name] for name in ('skull', 'brow')])
    helmet = ugluk.triangles([shell(tris)])
    rune(helmet)
    comb(helmet)


def loose_cloth():
    for side, (top, hem) in FLAPS.items():
        rebound(f'tabard-{side}', f'flap_{side}', lambda p, z=top.z: p.z < z)
        joint(f'flap_{side}_top', ugluk.posed(top))
        joint(f'flap_{side}_hem', ugluk.posed(hem))
    root = ugluk.posed(MANE_ROOT)
    for name in [o.name for o in bpy.data.objects if o.name.startswith(MANE)]:
        rebound(name, 'mane', lambda p: p.z < root.z)
    joint('mane_root', root)
    joint('mane_foot', ugluk.posed(MANE_FOOT))


def main():
    ugluk.AIM_YAW = AIM_YAW
    rig = ugluk.build(horn=gear.war_horn, helm=helm)
    loose_cloth()
    rig.bones.update(BONES)
    rig.specs = trailing(rig.specs, CLOTHS)
    finish('ugluk-3', budget=BOOK_BUDGET, rig=rig.booked(Stance()))


if __name__ == '__main__':
    main()
