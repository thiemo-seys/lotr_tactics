import importlib
import math
import os
import sys
from itertools import pairwise

import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from book import stance
from gorbag import cast, on_front, triangles
from kit import MOUNTED_BOOK_BUDGET, WOOD, V, bone, cone, finish, loft, material, part, tube
from rig import joint

sharku = importlib.import_module('sharku')
gear = importlib.import_module('sharku-2')
M = sharku.M
h = sharku.h

WHITE = 0xE4E1D8
BANNER = 0x26231F
PAINTS = {'white': (WHITE, 0.5), 'wood': (WOOD, 0.85), 'banner': (BANNER, 0.9)}


def paint(name):
    if name not in M:
        colour, roughness = PAINTS[name]
        M[name] = material(name, colour, roughness=roughness)
    return M[name]


N_HELM = 12
HELM_PHASE = -75
RIM = (0.201, 0.031)
BAND = 0.036
LIFT = 0.014
LIP = 0.007
DOME = [(0.5, 0.82), (0.8, 0.45)]
AXIS = (0, -0.01)
HELM_TOP = (0, 0.01, 0.44)
HELM_INSIDE = (0, -0.01, 0.2)
HELM_MATS = [0, 0, 1, 1]
RUNE = [(0.03, 0.348), (-0.028, 0.322), (0.028, 0.298), (-0.03, 0.274)]
RUNE_HALF = 0.0095
RUNE_LIFT = 0.004


def helm_angles():
    return [math.radians(HELM_PHASE + 360 * k / N_HELM) for k in range(N_HELM)]


def rim_z(a):
    return RIM[0] - RIM[1] * math.sin(a)


def axis(z):
    p = h(AXIS[0], AXIS[1], 0)
    return V(p.x, p.y, z)


def surface(tris, a, z, lift):
    way = V(math.cos(a), math.sin(a), 0)
    hit = cast(tris, axis(z), way)
    return None if hit is None else hit + lift * way


def band_ring(tris, rise, lift):
    return [surface(tris, a, h(0, 0, rim_z(a) + rise).z, lift) for a in helm_angles()]


def dome_ring(tris, band, t, s):
    top = h(*HELM_TOP).z
    ring = []
    for a, p in zip(helm_angles(), band):
        z = p.z + (top - p.z) * t
        centre = axis(z)
        point = centre + s * V(p.x - centre.x, p.y - centre.y, 0)
        floor = surface(tris, a, z, LIFT)
        if floor is not None and (floor - centre).length > (point - centre).length:
            point = floor
        ring.append(point)
    return ring


def helm():
    tris = triangles([bpy.data.objects['skull']])
    band_in = band_ring(tris, BAND, LIFT)
    rings = [band_ring(tris, 0.0, LIFT + LIP), band_ring(tris, BAND, LIFT + LIP), band_in]
    rings += [dome_ring(tris, band_in, t, s) for t, s in DOME]
    verts, faces, bands = loft(rings)
    face_mats = [HELM_MATS[min(b, len(HELM_MATS) - 1)] for b in bands]
    apex, last = len(verts), (len(rings) - 1) * N_HELM
    verts.append(h(*HELM_TOP))
    faces += [(last + i, last + (i + 1) % N_HELM, apex) for i in range(N_HELM)]
    face_mats += [1] * N_HELM
    part('helm', verts, faces, [M['trim'], M['iron']], face_mats, inside=h(*HELM_INSIDE))
    rune(triangles([bpy.data.objects['helm']]))


def on_helm(tris, x, z):
    p = h(x, 0, z)
    return on_front(tris, p.x, p.z, RUNE_LIFT)


def rune(tris):
    verts, faces = [], []
    for (x0, z0), (x1, z1) in pairwise(RUNE):
        k = RUNE_HALF / math.hypot(x1 - x0, z1 - z0)
        nx, nz = -(z1 - z0) * k, (x1 - x0) * k
        n = len(verts)
        corners = [(x0 + nx, z0 + nz), (x1 + nx, z1 + nz), (x1 - nx, z1 - nz), (x0 - nx, z0 - nz)]
        verts += [on_helm(tris, x, z) for x, z in corners]
        faces.append((n, n + 1, n + 2, n + 3))
    part('rune', verts, faces, paint('white'), outward=V(0, -1, 0))


HAND_PALM = [(-0.17, -0.5), (0.17, -0.5), (0.25, -0.1), (0.24, 0.08), (-0.24, 0.1), (-0.26, -0.12)]
HAND_FINGERS = [
    (-0.18, 0.052, 0.34, 10), (-0.06, 0.054, 0.42, 3), (0.06, 0.054, 0.4, -3), (0.18, 0.05, 0.3, -11),
]
HAND_THUMB = [(-0.25, -0.18), (-0.24, 0.02), (-0.4, 0.2), (-0.46, 0.1)]
HAND_LIFT = 0.005
SHIELD_HAND = 0.2
SHIELD_HAND_LIFT = 0.008


def white_hand(name, centre, face, up, size, onto=None, lift=HAND_LIFT):
    face = Vector(face).normalized()
    up = (Vector(up) - Vector(up).dot(face) * face).normalized()
    right = up.cross(face)

    def at(u, v):
        p = centre + size * (u * right + v * up)
        if onto is not None:
            p = cast(onto, p + 0.1 * face, -face)
        return p + lift * face

    verts = [at(u, v) for u, v in HAND_PALM]
    faces = [(0, 1, 2, 5), (5, 2, 3, 4)]
    for u, w, length, splay in HAND_FINGERS:
        a = math.radians(splay)
        du, dv = -math.sin(a), math.cos(a)
        base = len(verts)
        tip = (u + length * du, 0.08 + length * dv)
        verts += [at(u - w, 0.08), at(u + w, 0.08), at(tip[0] + 0.8 * w, tip[1]), at(tip[0] - 0.8 * w, tip[1])]
        faces.append((base, base + 1, base + 2, base + 3))
    base = len(verts)
    verts += [at(u, v) for u, v in HAND_THUMB]
    faces.append((base, base + 1, base + 2, base + 3))
    part(name, verts, faces, paint('white'), outward=face)


def shield_hand(top, face):
    centre = top - gear.SHIELD_DOME * face
    white_hand('shield-hand', centre, face, V(0, 0, 1) - face.z * face, SHIELD_HAND,
               onto=triangles([bpy.data.objects['shield']]), lift=SHIELD_HAND_LIFT)


def war_shield():
    gear.shield(device=shield_hand)


WAR_SPIKES = (0, 2, 5, 7)
WAR_SPIKE = 0.07


def war_collar():
    start, end, grow_back, grow_front = sharku.COLLAR
    back, front = sharku.collar_ring(start, grow_back), sharku.collar_ring(end, grow_front)
    centre = sum(back + front, Vector()) / 16
    spikes = []
    for i in WAR_SPIKES:
        a, b, c, d = back[i], back[(i + 1) % 8], front[(i + 1) % 8], front[i]
        mid = (a + b + c + d) / 4
        out = (mid - centre).normalized()
        spikes.append(([mid.lerp(a, 0.5), mid.lerp(b, 0.5), mid.lerp((c + d) / 2, 0.6)], mid + WAR_SPIKE * out))
    sharku.tufts('war-collar-spikes', spikes, M['iron'])


CHANFRON = [0.24, 0.4, 0.56, 0.7]
CHANFRON_TIP = 0.8
CHANFRON_REACH = 0.7
CHANFRON_LIFT = 0.012
CHANFRON_RIDGE = 0.01


def chanfron():
    rows = []
    for t in CHANFRON:
        ring = sharku.skull_at(t, CHANFRON_LIFT)
        ridge = ring[0] + CHANFRON_RIDGE * sharku.UP
        rows.append([ring[0].lerp(ring[1], CHANFRON_REACH), ridge, ring[0].lerp(ring[-1], CHANFRON_REACH)])
    verts, faces, _ = loft(rows, closed=False)
    verts.append(sharku.skull_at(CHANFRON_TIP, CHANFRON_LIFT)[0])
    last, tip = 3 * (len(rows) - 1), len(verts) - 1
    faces += [(last, last + 1, tip), (last + 1, last + 2, tip)]
    part('chanfron', verts, faces, M['iron'], outward=sharku.UP)


SHOULDER_PLATE = [-0.48, -0.4, -0.32]
PLATE_LIFT = 0.03
PLATE_POINTS = {1: (1, 2, 3), -1: (9, 8, 7)}


def shoulder_plates():
    for s, (top, side, low) in PLATE_POINTS.items():
        rows = []
        for y in SHOULDER_PLATE:
            ring = sharku.barrel(*sharku.body_row(y), grow=PLATE_LIFT)
            rows.append([ring[top], ring[side], ring[side].lerp(ring[low], 0.6)])
        verts, faces, _ = loft(rows, closed=False)
        part(f'shoulder-plate-{s}', verts, faces, M['iron'], inside=V(0, -0.4, 0.5))
        for k, p in enumerate(rows[1][:2]):
            out = V(s * 0.6, 0, 1).normalized() if k == 0 else V(s, 0, 0)
            cone(f'plate-rivet-{s}-{k}', p, p + 0.022 * out, 0.02, M['trim'], n=4, back=None)


def war_harness():
    before = set(bpy.context.scene.objects)
    with bone('mount_neck'):
        war_collar()
    with bone('mount_head'):
        chanfron()
    for obj in sharku.new_objects(before):
        for v in obj.data.vertices:
            v.co = sharku.turned(v.co)
    with bone('mount_body'):
        shoulder_plates()


POLE = V(0.16, 0.1, 0)
POLE_FOOT, POLE_TOP = 0.74, 1.6
FLY = V(0.93, 0.37, 0).normalized()
FRONT = FLY.cross(V(0, 0, 1))
FLAG = [
    (0.02, 0.0, (1.57, 1.425, 1.28)),
    (0.06, 0.018, (1.57, 1.425, 1.27)),
    (0.3, -0.008, (1.565, 1.425, 1.285)),
    (0.38, 0.012, (1.56, 1.425, 1.29)),
]
FLAG_NOTCH = 0.32
FLAG_HAND = (0.18, 1.425, 0.24)
FLAG_HINGES = (0.05, 0.31)
FLAG_BONES = {'pole': ('hips', 'pole_foot', 'pole_top'), 'flag_1': ('pole', 'flag_root', 'flag_fold'),
              'flag_2': ('flag_1', 'flag_fold', 'flag_end')}
FLYING = {'flag_1': (10, 0.0, 45), 'flag_2': (18, 0.2, 16)}


def flag_point(u, lift, z):
    return V(POLE.x, POLE.y, z) + u * FLY - lift * FRONT


def standard():
    with bone('pole'):
        pole()
    flag()


def pole():
    foot, top = V(POLE.x, POLE.y, POLE_FOOT), V(POLE.x, POLE.y, POLE_TOP)
    tube('pole', foot, top, [(0, 0.017), (1, 0.015)], paint('wood'), n=4, phase=45)
    cone('pole-point', top - V(0, 0, 0.01), top + V(0, 0, 0.09), 0.026, M['trim'], n=4, phase=45,
         back=top - V(0, 0, 0.04))
    tube('pole-cup', foot - V(0, 0, 0.02), foot + V(0, 0, 0.08), [(0, 0.026), (1, 0.03)], M['leather'], n=4,
         phase=45)
    joint('pole_foot', foot)
    joint('pole_top', top)


def flag():
    def panel(p):
        u = (p - POLE).dot(FLY)
        return 'pole' if u < FLAG_HINGES[0] else 'flag_1' if u < FLAG_HINGES[1] else 'flag_2'

    columns = []
    for k, (u, lift, zs) in enumerate(FLAG):
        us = [u, FLAG_NOTCH if k == len(FLAG) - 1 else u, u]
        columns.append([flag_point(c, lift, z) for c, z in zip(us, zs)])
    verts, faces, _ = loft(columns, closed=False)
    with bone('pole', follows=panel):
        part('banner', verts, faces, paint('banner'), outward=FRONT)
    (u0, l0, _), (u1, l1, _) = FLAG[1], FLAG[2]
    along = (flag_point(u1, l1, 0) - flag_point(u0, l0, 0)).normalized()
    face = along.cross(V(0, 0, 1))
    u, z, size = FLAG_HAND
    centre = flag_point(u, l0 + (l1 - l0) * (u - u0) / (u1 - u0), z)
    with bone('flag_1'):
        white_hand('banner-hand-front', centre, face, V(0, 0, 1), size)
        white_hand('banner-hand-back', centre, -face, V(0, 0, 1), size)
    for name, u in (('flag_root', FLAG[0][0]), ('flag_fold', FLAG[2][0]), ('flag_end', FLAG[-1][0])):
        joint(name, flag_point(u, 0.0, z))


def build():
    for name in PAINTS:
        M.pop(name, None)
    return sharku.build(shield=war_shield, helm=helm, harness=war_harness, standard=standard)


def main():
    moment = stance(build)
    rig = build()
    rig.bones.update(FLAG_BONES)
    finish('sharku-3', budget=MOUNTED_BOOK_BUDGET, rig=rig.booked(moment, flags=FLYING))


if __name__ == '__main__':
    main()
