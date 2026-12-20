import importlib
import math
import os
import sys
from itertools import pairwise

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import BOOK_BUDGET, V, cone, finish, loft, material, part, unbound

lurtz = importlib.import_module('lurtz')
gear = importlib.import_module('lurtz-2')
M = lurtz.M
h = lurtz.h

AIM_YAW = 66
CANT = 14
BLADE_LENGTH = 0.4
SAPWOOD = 0xD3BF95
FLETCHING = 0x28231F
MAIL = 0x5B5F65
MAIL_DARK = 0x3A3D42
YEW_STAVE = [(-48, 0, 0), (-45, 0.014, 0.012), (-40, 0.018, 0.016), (-32, 0.022, 0.02), (-24, 0.026, 0.023),
             (-16, 0.031, 0.026), (-10, 0.038, 0.031), (-6, 0.04, 0.032), (6, 0.04, 0.032), (10, 0.038, 0.031),
             (16, 0.031, 0.026), (24, 0.026, 0.023), (32, 0.022, 0.02), (40, 0.018, 0.016), (45, 0.014, 0.012),
             (48, 0, 0)]
MAILED = ('thigh-left', 'thigh-right', 'upper-arm-left', 'upper-arm-right')
BLACK_FEATHERED = ('fletching-', 'vane-')

HAUBERK = [(0.4, 0.222, 0.176, 0.012), (0.5, 0.218, 0.172, 0.01), (0.61, 0.2, 0.156, 0.008)]
HAUBERK_MATS = [0, 1]
HEM_JAG = 0.03

N_HELM = 12
HELM_PHASE = -75
RIM = (0.198, 0.0305, 0.002)
BAND = 0.034
LIFT = 0.012
LIP = 0.007
DOME = [(0.42, 0.97), (0.78, 0.7)]
AXIS_Y = (-0.012, 0.012)
HELM_TOP = (0, 0.016, 0.42)
HELM_INSIDE = (0, -0.005, 0.2)
HELM_MATS = [0, 0, 1, 1]
BAND_RIVETS = (1, 4, 7, 10)
CHEEK = ((-16, -32, -48), [(None, 1.0), (0.12, 0.92), (0.045, 0.62)])
NAPE = (4, 8, 1.22, 0.09)
RUNE = [(0.03, 0.338), (-0.02, 0.315), (0.022, 0.294), (-0.03, 0.272)]
RUNE_WIDTH = 0.01


def make_materials():
    M.update(
        sapwood=material('sapwood', SAPWOOD, roughness=0.7),
        fletching=material('fletching', FLETCHING, roughness=0.95),
        mail=material('mail', MAIL, roughness=0.45, metallic=0.15),
        mail_dark=material('mail_dark', MAIL_DARK, roughness=0.5, metallic=0.15),
    )


def hauberk():
    make_materials()
    rings = [lurtz.body_ring(*level) for level in HAUBERK]
    for i, p in enumerate(rings[0]):
        p.z -= HEM_JAG * (i % 2)
    verts, faces, bands = loft(rings)
    part('hauberk', verts, faces, [M['mail'], M['mail_dark']], [HAUBERK_MATS[b] for b in bands],
         inside=lambda c: V(0, 0.005, c.z))


def helm_angles():
    return [math.radians(HELM_PHASE + 360 * k / N_HELM) for k in range(N_HELM)]


def rim_z(a):
    c0, c1, c2 = RIM
    return c0 - c1 * math.sin(a) + c2 * math.cos(2 * a)


def axis(t, z):
    p = h(0, AXIS_Y[0] + (AXIS_Y[1] - AXIS_Y[0]) * t, 0)
    return V(p.x, p.y, z)


def on_skull(tree, a, z, lift, t=0.0):
    way = V(math.cos(a), math.sin(a), 0)
    hit = tree.ray_cast(axis(t, z), way)[0]
    return None if hit is None else hit + lift * way


def band_ring(tree, rise, lift):
    return [on_skull(tree, a, h(0, 0, rim_z(a) + rise).z, lift) for a in helm_angles()]


def dome_ring(tree, band, t, s):
    ring = []
    top = h(*HELM_TOP).z
    for a, p in zip(helm_angles(), band):
        z = p.z + (top - p.z) * t
        centre = axis(t, z)
        point = centre + s * V(p.x - centre.x, p.y - centre.y, 0)
        floor = on_skull(tree, a, z, LIFT, t)
        if floor is not None and (floor - centre).length > (point - centre).length:
            point = floor
        ring.append(point)
    return ring


def shell(tree):
    rim = band_ring(tree, 0.0, LIFT + LIP)
    band_out = band_ring(tree, BAND, LIFT + LIP)
    band_in = band_ring(tree, BAND, LIFT)
    rings = [rim, band_out, band_in] + [dome_ring(tree, band_in, t, s) for t, s in DOME]
    verts, faces, bands = loft(rings)
    face_mats = [HELM_MATS[min(b, len(HELM_MATS) - 1)] for b in bands]
    apex, last = len(verts), (len(rings) - 1) * N_HELM
    verts.append(h(*HELM_TOP))
    faces += [(last + i, last + (i + 1) % N_HELM, apex) for i in range(N_HELM)]
    face_mats += [1] * N_HELM
    helm = part('helm', verts, faces, [M['trim'], M['iron']], face_mats, inside=h(*HELM_INSIDE))
    return helm, rim, band_out


def out_of_helm(p):
    return (p - h(*HELM_INSIDE)).normalized()


def band_rivets(rim, band_out):
    for k in BAND_RIVETS:
        at = rim[k].lerp(band_out[k], 0.5)
        out = out_of_helm(at)
        cone(f'helm-rivet-{k}', at - 0.004 * out, at + 0.01 * out, 0.01, M['iron'], n=3, phase=90, back=None)


def cheeks(tree):
    angles, rows = CHEEK
    for s in (-1, 1):
        grid = []
        for z, share in rows:
            row = []
            for a in angles:
                a = math.radians(a if s > 0 else -180 - a)
                level = rim_z(a) - 0.004 if z is None else z
                row.append(on_skull(tree, a, h(0, 0, level).z, LIFT + LIP))
            grid.append([row[1].lerp(p, share) for p in row])
        verts = [p for row in grid for p in row]
        faces = [(r * 3 + c, r * 3 + c + 1, (r + 1) * 3 + c + 1, (r + 1) * 3 + c) for r in range(2) for c in range(2)]
        part(f'cheek-{s}', verts, faces, M['iron'], inside=h(0, -0.06, 0.1))


def nape(rim):
    first, last, flare, drop = NAPE
    top = rim[first:last]
    low = []
    for p in top:
        centre = axis(0.0, p.z)
        low.append(centre + flare * (p - centre) - V(0, 0, lurtz.HEAD_SCALE * drop))
    verts = top + low
    n = len(top)
    faces = [(i, i + 1, n + i + 1, n + i) for i in range(n - 1)]
    part('nape-guard', verts, faces, M['iron'], inside=h(0, 0.0, 0.2))


def rune(helm):
    tree = lurtz.surface([helm])
    verts, faces = [], []
    for (x0, z0), (x1, z1) in pairwise(RUNE):
        dx, dz = x1 - x0, z1 - z0
        k = RUNE_WIDTH / math.hypot(dx, dz)
        nx, nz = -dz * k, dx * k
        n = len(verts)
        for x, z in ((x0 + nx, z0 + nz), (x1 + nx, z1 + nz), (x1 - nx, z1 - nz), (x0 - nx, z0 - nz)):
            p = h(x, 0, z)
            verts.append(lurtz.landed(tree, V(p.x, -1.0, p.z), V(0, 1, 0), 0.003))
        faces.append((n, n + 1, n + 2, n + 3))
    part('rune', verts, faces, M['white'], outward=V(0, -1, 0))


def helm():
    make_materials()
    tree = lurtz.surface([bpy.data.objects['skull']])
    shell_part, rim, band_out = shell(tree)
    band_rivets(rim, band_out)
    cheeks(tree)
    nape(rim)
    rune(shell_part)


def war_gear():
    for name in MAILED:
        bpy.data.objects[name].data.materials[0] = M['mail']
    bow = bpy.data.objects['bow'].data.materials
    bow[0], bow[1] = M['wood'], M['sapwood']
    for obj in bpy.context.scene.objects:
        if obj.name.startswith(BLACK_FEATHERED):
            obj.data.materials[0] = M['fletching']


def main():
    lurtz.AIM_YAW = AIM_YAW
    lurtz.CANT = CANT
    lurtz.STAVE = YEW_STAVE
    gear.BLADE_LENGTH = BLADE_LENGTH
    lurtz.build(sword=gear.sword, helm=helm, hauberk=hauberk)
    war_gear()
    unbound()
    finish('lurtz-3', budget=BOOK_BUDGET)


if __name__ == '__main__':
    main()
