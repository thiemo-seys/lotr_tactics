import importlib
import math
import os
import sys
from itertools import pairwise

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from clips import Body, Keys, Steed, fit, frames_for, hanging, seated, timed
from kit import (
    EYES,
    MOUNTED_BUDGET,
    STEEL,
    V,
    bent_tube,
    bone,
    box,
    cone,
    finish,
    flat,
    loft,
    material,
    mirror,
    nearest_on_polyline,
    part,
    reset,
    segment,
    strand,
    team_material,
    trim_material,
    tube,
    wind,
)
from mounts import Surface, horse
from rig import Clip, Rig, hold, joint

legolas = importlib.import_module('legolas')
Shell, heading, around_head, line_at, head_ring, leaf = (
    legolas.Shell, legolas.heading, legolas.around_head, legolas.line_at, legolas.head_ring, legolas.leaf)

COAT = 0xEDECE6
POINTS = 0xD2D0C8
GOWN = 0x5E4A78
HEM = 0x46375C
HAIR = 0x2A2220
SKIN = 0xEACDB4
LIPS = 0xA8705F
BOOTS = 0x4A4448
SOLE = 0x2A2426
GRIP = 0x3A2E34
FULLER = 0x7F8A95
GEM = 0xF4F6FA

M = {}
CAP = {}


def make_materials():
    M.update(
        team=team_material(),
        gown=material('gown', GOWN, roughness=0.85),
        hem=material('hem', HEM, roughness=0.85),
        hair=material('hair', HAIR, roughness=0.85),
        skin=material('skin', SKIN, roughness=0.8),
        lips=material('lips', LIPS, roughness=0.8),
        eyes=material('eyes', EYES, roughness=0.6),
        boots=material('boots', BOOTS, roughness=0.85),
        sole=material('sole', SOLE, roughness=0.95),
        grip=material('grip', GRIP, roughness=0.9),
        steel=material('steel', STEEL, roughness=0.4, metallic=0.1),
        fuller=material('fuller', FULLER, roughness=0.45, metallic=0.1),
        gem=material('gem', GEM, roughness=0.3, emission=GEM, emission_strength=0.6),
        trim=trim_material(),
    )


LEAN = 4
PIVOT = V(0, 0.05, 0.80)
LEANING = Matrix.Translation(PIVOT) @ Matrix.Rotation(math.radians(LEAN), 4, 'X') @ Matrix.Translation(-PIVOT)


def interpolate(table, x):
    for (x0, y0), (x1, y1) in pairwise(table):
        if x0 <= x <= x1:
            return y0 + (y1 - y0) * (x - x0) / (x1 - x0)
    raise ValueError(f'{x} is outside the table')


def surface(*meshes):
    verts, faces = [], []
    for mesh_verts, mesh_faces in meshes:
        faces += [tuple(i + len(verts) for i in f) for f in mesh_faces]
        verts += [Vector(v) for v in mesh_verts]
    return BVHTree.FromPolygons([tuple(v) for v in verts], faces)


def back_of(tree, x, z, lift=0.0):
    hit = tree.ray_cast(V(x, 0.8, z), V(0, -1, 0))[0]
    if hit is None:
        raise ValueError(f'nothing behind ({x}, {z})')
    return hit + V(0, lift, 0)


def front_of(tree, x, z, lift=0.0):
    hit = tree.ray_cast(V(x, -0.8, z), V(0, 1, 0))[0]
    if hit is None:
        raise ValueError(f'nothing in front at ({x}, {z})')
    return hit - V(0, lift, 0)


N_BODICE = 12
BODICE = [
    (0.86, 0.118, 0.088, 0.05, 0.0),
    (0.95, 0.122, 0.087, 0.05, 0.0),
    (1.025, 0.143, 0.096, 0.046, 0.018),
    (1.09, 0.158, 0.096, 0.05, 0.0),
    (1.16, 0.054, 0.05, 0.058, 0.0),
]
PELVIS, WAIST = V(0, 0.05, 0.80), V(0, 0.08, 0.90)


def bodice(pendant=True):
    rings = []
    for z, rx, ry, cy, bust in BODICE:
        ring = []
        for i in range(N_BODICE):
            off = 360 * i / N_BODICE
            a = math.radians(-90 + off)
            forward = bust * max(0.0, 1 - min(off, 360 - off) / 50)
            ring.append(V(rx * math.cos(a), cy + ry * math.sin(a) - forward, z))
        rings.append(ring)
    verts, faces, _ = loft(rings)
    with bone('spine'):
        part('bodice', verts, faces, M['gown'], inside=lambda c: V(0, 0.05, c.z))
        if pendant:
            evenstar_pendant(surface((verts, faces)))
    joint('pelvis', PELVIS)
    joint('waist', WAIST)


PENDANT = (0.0, 1.02)
CHAIN_TOP = [(0.05, 1.148), (-0.05, 1.148)]
STAR = [(0.0, 0.03), (0.007, 0.007), (0.02, 0.0), (0.007, -0.007), (0.0, -0.034), (-0.007, -0.007), (-0.02, 0.0),
        (-0.007, 0.007)]


def evenstar_pendant(chest):
    x, z = PENDANT
    at = front_of(chest, x, z, 0.004)
    for k, (cx, cz) in enumerate(CHAIN_TOP):
        top = front_of(chest, cx, cz, 0.003)
        low = at + V(0.4 * cx, -0.002, 0.03)
        verts = [top, top + V(0, 0, -0.006), low + V(0, 0, -0.006), low]
        part(f'evenstar-chain-{k}', verts, [(0, 1, 2, 3)], M['trim'], outward=V(0, -1, 0.3))
    jewel(at)


def jewel(at, size=1.0):
    outline = [at + size * V(u, 0, v) for u, v in STAR]
    flat('evenstar-setting', [at] + outline, [(0, 1 + i, 1 + (i + 1) % 8) for i in range(8)], M['trim'],
         V(0, -1, 0), lift=0.002)
    gem = at + size * V(0, -0.006, -0.002)
    cone('evenstar', gem, gem + size * V(0, -0.016, 0), size * 0.013, M['gem'], n=4, phase=0, squash=1.5,
         back=gem + size * V(0, 0.004, 0))


GIRDLE = [(0.897, 0.134, 0.101), (0.933, 0.129, 0.096)]
GIRDLE_Y = 0.05
GIRDLE_DIP = 0.014
N_GIRDLE = 12


def girdle():
    rings = []
    for z, rx, ry in GIRDLE:
        ring = []
        for i in range(N_GIRDLE):
            a = math.radians(-90 + 360 * i / N_GIRDLE)
            ring.append(V(rx * math.cos(a), GIRDLE_Y + ry * math.sin(a), z - GIRDLE_DIP * max(0.0, -math.sin(a)) ** 3))
        rings.append(ring)
    verts, faces, _ = loft(rings)
    part('girdle', verts, faces, M['trim'], inside=lambda c: V(0, GIRDLE_Y, c.z))
    front = GIRDLE_Y - GIRDLE[0][2] - 0.006
    top = V(0, front, GIRDLE[1][0] - GIRDLE_DIP + 0.006)
    leaf('girdle-leaf', top, top + V(0, -0.004, -0.06), V(0, -1, -0.05), 0.016, M['trim'])


SKIRT = [
    (0.9, 0.124, 0.094, 0.05, 0.0),
    (0.83, 0.168, 0.128, 0.05, 0.008),
    (0.755, 0.208, 0.158, 0.055, 0.016),
]
N_SKIRT = 9
SKIRT_SPLIT = 10
SKIRT_HEM = 0.014
THIGH_CLEAR = 0.088
SEAT_CLEAR = 0.012


def off_thighs(p):
    for s in (-1, 1):
        a, b = mirrored(HIP, s), mirrored(KNEE, s)
        for _ in range(80):
            t = min(max((p - a).dot(b - a) / (b - a).length_squared, 0.0), 1.0)
            if (p - a.lerp(b, t)).length >= THIGH_CLEAR:
                break
            p = p + V(0, 0, 0.002)
    return p


def skirt_half(s, z, rx, ry, cy, fold, hem, seat):
    ring = []
    for i in range(N_SKIRT):
        a = math.radians(-90 + SKIRT_SPLIT + (180 - 2 * SKIRT_SPLIT) * i / (N_SKIRT - 1))
        k = 1 + (fold / ry if i % 2 else 0)
        drop = (SKIRT_HEM if i % 2 else 0.0) if hem else 0.0
        p = V(s * k * rx * math.cos(a), cy + k * ry * math.sin(a), z - drop)
        if hem:
            p = off_thighs(p)
            top = seat.tree.ray_cast(V(p.x, p.y, 3.0), V(0, 0, -1))[0]
            if top is not None:
                p.z = max(p.z, top.z + SEAT_CLEAR)
        ring.append(p)
    return ring


def skirt(seat):
    with bone('hips'):
        for s in (-1, 1):
            rings = [skirt_half(s, *level, k == len(SKIRT) - 1, seat) for k, level in enumerate(SKIRT)]
            verts, faces, _ = loft(rings, closed=False)
            part(f'skirt-{s}', verts, faces, M['gown'], inside=lambda c: V(0, 0.05, c.z - 0.08))
        girdle()


HIP, KNEE, ANKLE = V(0.1, 0.04, 0.82), V(0.295, -0.1, 0.665), V(0.305, -0.025, 0.435)
KNEE_OVERLAP = 0.03
THIGH = [(0.0, 0.074), (1.0, 0.06)]
FALL = [(-0.1, 0.07, 0.0, 0.0), (0.35, 0.076, 0.08, 0.0), (0.76, 0.094, 0.14, 0.022)]
FALL_HEM = 0.66
BOOT = [(0.0, 0.043), (1.0, 0.037)]
FOOT_WAY = (0.25, -1, -0.15)
HEEL_DROP = V(0, -0.045, -0.025)
FOOT_HALF = 0.07
FOOT = [
    (-0.07, 0.034, 0.026, 0.038),
    (0.076, 0.027, 0.018, 0.016),
]


def mirrored(p, s):
    return V(s * p.x, p.y, p.z)


def legs():
    for s in (-1, 1):
        side = 'l' if s > 0 else 'r'
        hip, knee, ankle = (mirrored(p, s) for p in (HIP, KNEE, ANKLE))
        out = (knee - hip).normalized()
        with bone(f'thigh_{side}'):
            tube(f'thigh-{s}', hip, knee + KNEE_OVERLAP * out, THIGH, M['gown'], n=6, phase=30)
        with bone(f'shin_{side}'):
            fall(s, knee, ankle)
            tube(f'boot-leg-{s}', knee.lerp(ankle, FALL_HEM), ankle, BOOT, M['boots'], n=5)
        ahead = mirrored(V(*FOOT_WAY), s).normalized()
        heel = ankle + HEEL_DROP
        with bone(f'foot_{side}'):
            foot(s, heel, ahead)
        joint(f'hip_{side}', hip)
        joint(f'knee_{side}', knee)
        joint(f'ankle_{side}', ankle)
        joint(f'toe_{side}', heel + FOOT_HALF * ahead)


def fall(s, knee, ankle):
    rings = segment(knee, ankle, [(t, r) for t, r, _, _ in FALL], 8, 22.5)
    centres = [knee.lerp(ankle, t) for t, _, _, _ in FALL]
    for ring, c, (_, r, fold, drop) in zip(rings, centres, FALL):
        for i, p in enumerate(ring):
            out = p - c
            if i % 2:
                ring[i] = c + (1 + fold) * out
            back = max(0.0, out.normalized().dot(V(s * 0.5, 1, 0).normalized()))
            ring[i] -= V(0, 0, drop * back)
    verts, faces, bands = loft(rings)
    part(f'fall-{s}', verts, faces, [M['gown'], M['hem']], [1 if b == len(FALL) - 2 else 0 for b in bands],
         inside=nearest_on_polyline(centres))


def foot(s, heel, ahead):
    across = ahead.cross(V(0, 0, 1)).normalized()
    up = across.cross(ahead).normalized()
    rings = []
    for t, wide, low, high in FOOT:
        c = heel + t * ahead
        rings.append([c - low * up + wide * across, c + 0.4 * high * up + wide * across,
                      c + high * up + 0.5 * wide * across, c + high * up - 0.5 * wide * across,
                      c + 0.4 * high * up - wide * across, c - low * up - wide * across])
    verts, faces, _ = loft(rings)
    face_mats = [1 if k % 6 == 5 else 0 for k in range(len(faces))]
    faces += [(0, 1, 2, 3, 4, 5), (6, 7, 8, 9, 10, 11)]
    face_mats += [0, 0]
    faces = wind(verts, faces, inside=nearest_on_polyline([heel - 0.05 * ahead, heel + 0.06 * ahead]))
    part(f'foot-{s}', verts, faces, [M['boots'], M['sole']], face_mats)


HEAD_AT = V(0, 0.05, -0.01)
NECK = V(0, 0.008, 1.17)
CROWN = V(0, 0.004, 1.522)
HEAD_CENTRE = V(0, 0.004, 1.36)
HEAD = [
    (1.205, [(0, -0.092), (0.014, -0.087), (0.027, -0.064), (0.042, -0.03), (0.051, 0.02), (0.041, 0.052),
             (0, 0.062)]),
    (1.228, [(0, -0.11), (0.016, -0.106), (0.033, -0.088), (0.052, -0.046), (0.064, 0.028), (0.054, 0.07),
             (0, 0.084)]),
    (1.25, [(0, -0.115), (0.019, -0.11), (0.041, -0.092), (0.062, -0.043), (0.076, 0.036), (0.062, 0.084),
            (0, 0.098)]),
    (1.276, [(0, -0.123), (0.023, -0.115), (0.052, -0.094), (0.074, -0.04), (0.086, 0.044), (0.069, 0.094),
             (0, 0.109)]),
    (1.31, [(0, -0.127), (0.028, -0.116), (0.066, -0.093), (0.088, -0.036), (0.094, 0.05), (0.075, 0.101),
            (0, 0.117)]),
    (1.342, [(0, -0.129), (0.031, -0.12), (0.076, -0.096), (0.098, -0.032), (0.1, 0.054), (0.077, 0.105),
             (0, 0.121)]),
    (1.376, [(0, -0.128), (0.034, -0.117), (0.075, -0.094), (0.098, -0.028), (0.1, 0.056), (0.078, 0.108),
             (0, 0.124)]),
    (1.412, [(0, -0.129), (0.038, -0.123), (0.076, -0.099), (0.099, -0.026), (0.1, 0.058), (0.078, 0.11),
             (0, 0.125)]),
    (1.468, [(0, -0.116), (0.038, -0.109), (0.072, -0.086), (0.092, -0.022), (0.094, 0.054), (0.074, 0.102),
             (0, 0.118)]),
]
SKULL_TOP = V(0, 0.006, 1.51)
JAW = {0, 1, 2, 3, 8, 9, 10, 11}
FACE = {0, 1, 2, 9, 10, 11}
SKIN_COLUMNS = [JAW] * 3 + [FACE] * 5
HAIR_ROOT, HAIR_TIP = V(0, 0.06, 1.38), V(0, 0.27, 0.9)

EYE = [(0.02, 1.376), (0.036, 1.389), (0.06, 1.392), (0.08, 1.387), (0.062, 1.372), (0.038, 1.369)]
EYE_FACES = [(0, 1, 5), (1, 2, 4, 5), (2, 3, 4)]
BROW = [(0.017, 1.411, 0.009), (0.05, 1.421, 0.01), (0.088, 1.415, 0.007)]
BROW_LIFT = (0.009, 0.003)
UPPER_LIP = [(-0.022, 1.273), (-0.008, 1.28), (0.0, 1.278), (0.008, 1.28), (0.022, 1.273), (0.0, 1.271)]
UPPER_LIP_FACES = [(0, 1, 5), (1, 2, 5), (2, 3, 5), (3, 4, 5)]
LOWER_LIP = [(-0.019, 1.271), (0.0, 1.27), (0.019, 1.271), (0.01, 1.26), (-0.01, 1.26)]
LOWER_LIP_FACES = [(0, 1, 4), (1, 3, 4), (1, 2, 3)]
EAR = [V(0.096, 0.0, 1.326), V(0.11, 0.018, 1.316), V(0.124, 0.05, 1.37), V(0.156, 0.05, 1.452),
       V(0.116, 0.016, 1.41), V(0.097, -0.008, 1.385), V(0.105, 0.028, 1.36), V(0.094, 0.046, 1.362)]
EAR_FACES = [(0, 1, 6), (1, 2, 6), (2, 3, 6), (3, 4, 6), (4, 5, 6), (1, 2, 7), (2, 3, 7)]


def head(circlet=None):
    built = set(bpy.context.scene.objects)
    with bone('head'):
        shell = skull()
        nose()
        eyes(shell)
        brows(shell)
        lips(shell)
        ears()
        tube('neck', V(0, 0.012, 1.12), V(0, 0.0, 1.27), [(0, 0.043), (1, 0.039)], M['skin'])
        hair_cap(shell)
        side_locks(shell)
        if circlet is not None:
            circlet(shell)
    joint('neck', NECK)
    joint('crown', CROWN)
    joint('hair_root', HAIR_ROOT)
    joint('hair_tip', HAIR_TIP)
    for obj in set(bpy.context.scene.objects) - built:
        obj.data.transform(Matrix.Translation(HEAD_AT))
    return shell


def skull():
    rings = [head_ring(z, half) for z, half in HEAD]
    n = len(rings[0])
    verts, faces, bands = loft(rings)
    face_mats = [0 if k % n in SKIN_COLUMNS[b] else 1 for k, b in enumerate(bands)]
    apex, last = len(verts), (len(rings) - 1) * n
    verts.append(SKULL_TOP)
    faces += [(last + i, last + (i + 1) % n, apex) for i in range(n)]
    face_mats += [1] * n
    part('skull', verts, faces, [M['skin'], M['hair']], face_mats, inside=HEAD_CENTRE - V(0, 0, 0.04))
    CAP.update(skull=(verts, faces))
    return Shell(verts, faces, HEAD_CENTRE)


def nose():
    top, bridge, tip, under = V(0, -0.131, 1.392), V(0, -0.139, 1.352), V(0, -0.149, 1.32), V(0, -0.134, 1.307)
    wing, cheek = V(0.016, -0.126, 1.311), V(0.012, -0.129, 1.358)
    verts = [top, bridge, tip, under, wing, cheek, mirror(wing), mirror(cheek)]
    faces = [(0, 5, 1), (5, 4, 1), (1, 4, 2), (4, 3, 2), (0, 1, 7), (7, 1, 6), (1, 2, 6), (6, 2, 3)]
    part('nose', verts, faces, M['skin'], inside=V(0, -0.1, 1.34))


def eyes(shell):
    for s in (-1, 1):
        part(f'eye-{s}', [shell.front(s * x, z) for x, z in EYE], EYE_FACES, M['eyes'], outward=V(0, -1, 0))


def brows(shell):
    for s in (-1, 1):
        top = [shell.front(s * x, z + h / 2, BROW_LIFT[0]) for x, z, h in BROW]
        low = [shell.front(s * x, z - h / 2, BROW_LIFT[1]) for x, z, h in BROW]
        part(f'brow-{s}', top + low[::-1], [(0, 1, 4, 5), (1, 2, 3, 4)], M['hair'], outward=V(0, -1, 0.3))


def lips(shell):
    part('upper-lip', [shell.front(x, z, 0.002) for x, z in UPPER_LIP], UPPER_LIP_FACES, M['lips'],
         outward=V(0, -1, 0))
    part('lower-lip', [shell.front(x, z, 0.003) for x, z in LOWER_LIP], LOWER_LIP_FACES, M['lips'],
         outward=V(0, -1, -0.2))


def ears():
    for s in (-1, 1):
        part(f'ear-{s}', [V(s * p.x, p.y, p.z) for p in EAR], EAR_FACES, M['skin'], inside=V(0, 0.01, 1.36))


HAIRLINE = [(0, 52), (16, 44), (34, 25), (54, 3), (70, -20), (86, -52), (120, -42), (154, -32), (180, -28)]
CAP_LEVELS = [(0.0, 0.01), (0.38, 0.02), (0.72, 0.021)]
CAP_RIDGE, CAP_TIPS = 0.004, 9
PARTING = 0.008


def hair_cap(shell):
    edge = around_head(HAIRLINE)
    rings = []
    for share, lift in CAP_LEVELS:
        ring = []
        for k, (phi, low) in enumerate(edge):
            el = low + share * (90 - low)
            if share == 0 and k % 2 and 60 < abs(phi) < 100:
                el -= CAP_TIPS
            ridge = CAP_RIDGE if share and k % 2 else 0.0
            parting = PARTING if share and k == 0 else 0.0
            ring.append(shell.out(phi, el, lift + ridge - parting))
        rings.append(ring)
    n = len(edge)
    verts, faces, _ = loft(rings)
    last = (len(rings) - 1) * n
    verts.append(shell.out(0, 90, CAP_LEVELS[-1][1]))
    faces += [(last + i, last + (i + 1) % n, len(verts) - 1) for i in range(n)]
    part('hair-cap', verts, faces, M['hair'], inside=HEAD_CENTRE)
    CAP.update(hair=(verts, faces))


SIDE_LOCKS = [((30, 38), (66, -52), 0.019), ((48, 24), (78, -64), 0.022)]


def side_locks(shell):
    for s in (-1, 1):
        for k, ((phi0, el0), (phi1, el1), width) in enumerate(SIDE_LOCKS):
            root = shell.out(s * phi0, el0, 0.016)
            tip = shell.out(s * phi1, el1, 0.022)
            out = heading(s * (phi0 + phi1) / 2, (el0 + el1) / 2)
            strand(f'side-lock-{s}-{k}', root, tip, width, out, M['hair'], bulge=0.009, ridge=0.007)


FALL_PHIS = [104 + 15.2 * k for k in range(11)]
FALL_TOP = 0.006
FALL_NAPE = 0.4
FALL_NAPE_OUT = 0.022
FALL_ROWS = [(1.1, 0.14, 0.042), (0.98, 0.13, 0.052), (0.875, 0.108, 0.062)]
FALL_RIDGE = 0.009
FALL_TIPS = [0.1, 0.05, 0.085, 0.035, 0.1, 0.06, 0.09, 0.03, 0.08, 0.055]
BACK_LOCKS = [
    ([(0.0, 1.35), (0.004, 1.2), (0.0, 1.09)], 0.03),
    ([(0.052, 1.34), (0.07, 1.1), (0.084, 0.9)], 0.026),
    ([(-0.052, 1.34), (-0.074, 1.08), (-0.088, 0.87)], 0.026),
    ([(0.024, 0.99), (0.02, 0.88), (0.012, 0.79)], 0.024),
    ([(-0.028, 0.99), (-0.032, 0.88), (-0.033, 0.8)], 0.024),
]
LOCK_LIFT, LOCK_RIDGE = 0.008, 0.007


def hair_fall(shell, cloak):
    n = len(FALL_PHIS)
    top = [shell.out(phi, line_at(HAIRLINE, min(phi, 360 - phi)), FALL_TOP) + HEAD_AT for phi in FALL_PHIS]
    rows = []
    for z, half, lift in FALL_ROWS:
        rows.append([back_of(cloak, half * (1 - 2 * k / (n - 1)), z, lift + (FALL_RIDGE if k % 2 else 0.0))
                     for k in range(n)])
    nape = [a.lerp(b, FALL_NAPE) + V(0, FALL_NAPE_OUT, 0) for a, b in zip(top, rows[0])]
    rows = [top, nape] + rows
    verts, faces, _ = loft(rows, closed=False)
    last = (len(rows) - 1) * n
    for k in range(n - 1):
        middle = verts[last + k].lerp(verts[last + k + 1], 0.5)
        verts.append(back_of(cloak, middle.x, middle.z - FALL_TIPS[k], FALL_ROWS[-1][2] + 0.004))
        faces.append((last + k, last + k + 1, len(verts) - 1))
    cap_verts, cap_faces = CAP['hair']
    sheet = surface((verts, faces), ([v + HEAD_AT for v in cap_verts], cap_faces))
    with bone('hair'):
        part('hair-fall', verts, faces, M['hair'], inside=lambda c: V(0, 0.05, c.z))
        for k, (points, width) in enumerate(BACK_LOCKS):
            root, middle, tip = (back_of(sheet, x, z, LOCK_LIFT) for x, z in points)
            out = V(3 * points[1][0], 1, 0).normalized()
            side = out.cross(tip - root).normalized()
            verts = [root, middle - width * side, middle + LOCK_RIDGE * out, middle + width * side, tip]
            part(f'back-lock-{k}', verts, [(0, 1, 2), (0, 2, 3), (1, 4, 2), (2, 4, 3)], M['hair'], outward=out)


N_MANTLE = 13
MANTLE = [
    (0.228, 0.136, 0.05, 22, [(0, 0.985), (90, 1.02), (180, 1.035)], 0.016),
    (0.233, 0.136, 0.05, 18, [(0, 1.055), (90, 1.1), (180, 1.1)], 0.0),
    (0.172, 0.124, 0.052, 15, [(0, 1.122), (90, 1.15), (180, 1.152)], 0.0),
    (0.092, 0.086, 0.056, 16, [(0, 1.148), (90, 1.178), (180, 1.19)], 0.0),
]
MANTLE_HEM = (0.016, 0.004)


def mantle_ring(rx, ry, cy, gap, heights, fold, hem=False):
    ring = []
    for i in range(N_MANTLE):
        a = -90 + gap + (360 - 2 * gap) * i / (N_MANTLE - 1)
        ridge = i % 2
        k = 1 + (fold / ry if ridge else -0.35 * fold / ry)
        z = interpolate(heights, min(a + 90, 270 - a))
        if hem:
            z += -MANTLE_HEM[0] if ridge else MANTLE_HEM[1]
        r = math.radians(a)
        ring.append(V(k * rx * math.cos(r), cy + k * ry * math.sin(r), z))
    return ring


def mantle():
    rings = [mantle_ring(*level, hem=k == 0) for k, level in enumerate(MANTLE)]
    verts, faces, _ = loft(rings, closed=False)
    with bone('spine'):
        part('mantle', verts, faces, M['team'], inside=V(0, 0.05, 1.0))
        a, b = rings[-1][0], rings[-1][-1]
        at = a.lerp(b, 0.5) + V(0, -0.008, -0.022)
        leaf('clasp', at + V(0, 0, 0.022), at - V(0, 0.004, 0.034), V(0, -1, 0.15), 0.017, M['trim'], lift=0.004)
    return verts, faces


N_CAPE = 13
CAPE = [
    (1.08, 1.08, 0.215, 0.15, 0.05, 30, 0.0),
    (0.98, 0.99, 0.225, 0.17, 0.058, 25, 0.012),
    (0.87, 0.9, 0.238, 0.19, 0.07, 20, 0.022),
    (0.765, 0.8, 0.25, 0.21, 0.088, 16, 0.032),
]


def cape():
    rings = []
    for k, (middle, edge, rx, ry, cy, spread, fold) in enumerate(CAPE):
        ring = []
        for i in range(N_CAPE):
            a = math.radians(spread + (180 - 2 * spread) * i / (N_CAPE - 1))
            ridge = i % 2
            r = 1 + (fold / ry if ridge else -0.35 * fold / ry)
            z = edge + (middle - edge) * math.sin(a) ** 2
            if k == len(CAPE) - 1:
                z -= 0.012 if ridge else -0.004
            ring.append(V(r * rx * math.cos(a), cy + r * ry * math.sin(a), z))
        rings.append(ring)
    verts, faces, _ = loft(rings, closed=False)
    with bone('cape'):
        part('cape', verts, faces, M['team'], inside=lambda c: V(0, 0.05, c.z))
    joint('cape_top', V(0, 0.18, 1.07))
    joint('cape_hem', V(0, 0.27, 0.78))
    return verts, faces


R_SHOULDER, L_SHOULDER = V(-0.165, 0.05, 1.07), V(0.165, 0.05, 1.07)
R_ELBOW, R_WRIST = V(-0.255, 0.06, 0.9), V(-0.26, -0.07, 0.91)
L_ELBOW, L_WRIST = V(0.255, 0.07, 0.9), V(0.245, -0.055, 0.835)
SWORD = V(-0.12, -0.3, 0.95).normalized()
UPPER_SLEEVE = [(0.0, 0.058), (1.1, 0.049)]
BELL = [(-0.12, 0.049, 0.0, 0.0), (0.45, 0.058, 0.0, 0.02), (0.82, 0.08, 0.1, 0.06), (1.0, 0.096, 0.12, 0.085)]
BELL_REACH = 0.86


def sleeve(side, shoulder, elbow, wrist, hand_end):
    s = side[0]
    with bone(f'upper_arm_{s}'):
        tube(f'sleeve-{side}', shoulder, elbow, UPPER_SLEEVE, M['gown'], n=8, phase=22.5)
    with bone(f'forearm_{s}'):
        tube(f'wrist-{side}', elbow.lerp(wrist, 0.5), wrist, [(0, 0.03), (1, 0.026)], M['skin'], n=4, phase=45)
        bell(side, elbow, elbow.lerp(wrist, BELL_REACH))
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', elbow)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', hand_end)


def bell(side, elbow, cuff):
    stations = [(t, r) for t, r, _, _ in BELL]
    rings = segment(elbow, cuff, stations, 8, 22.5)
    centres = [elbow.lerp(cuff, t) for t, _, _, _ in BELL]
    for ring, c, (_, r, fold, drop) in zip(rings, centres, BELL):
        for i, p in enumerate(ring):
            out = p - c
            k = 1 + (fold if i % 2 else -0.35 * fold)
            ring[i] = c + k * out - V(0, 0, drop * max(0.0, -out.normalized().z))
    verts, faces, bands = loft(rings)
    part(f'bell-{side}', verts, faces, [M['gown'], M['hem']], [1 if b == len(BELL) - 2 else 0 for b in bands],
         inside=nearest_on_polyline(centres))


FIST = [(-0.04, -0.036), (0.014, -0.043), (0.036, -0.032), (0.045, -0.007), (0.041, 0.022), (0.025, 0.041),
        (-0.013, 0.045), (-0.04, 0.038)]
FIST_HALF = 0.04


def fist(side, at, along, forearm, inward):
    along = Vector(along).normalized()
    ahead = (forearm - forearm.dot(along) * along).normalized()
    palm = ahead.cross(along)
    if palm.dot(inward) < 0:
        palm = -palm
    rings = [[at + h * along + a * ahead + p * palm for a, p in FIST] for h in (-FIST_HALF, FIST_HALF)]
    verts, faces, _ = loft(rings)
    n = len(FIST)
    faces += [tuple(range(n)), tuple(range(n, 2 * n))]
    part(f'fist-{side}', verts, faces, M['skin'], inside=at)
    base = at - 0.024 * ahead + 0.04 * palm + 0.022 * along
    end = at + 0.028 * ahead + 0.046 * palm + 0.034 * along
    way = (end - base).normalized()
    box(f'thumb-{side}', base.lerp(end, 0.5), [way, along, palm], ((end - base).length / 2, 0.012, 0.011),
        M['skin'], 0.75)


def sword_arm():
    ahead = (R_WRIST - R_ELBOW).normalized()
    grip = R_WRIST + 0.03 * ahead
    with bone('hand_r'):
        fist('right', grip, SWORD, R_WRIST - R_ELBOW, V(1, 0, 0))
        point = hadhafang(grip)
    sleeve('right', R_SHOULDER, R_ELBOW, R_WRIST, grip + 0.036 * ahead)
    return grip, point


BLADE = 0.6
CURVE = 0.06
EDGES = [(0.024, 0.0055), (0.023, 0.005), (0.021, 0.0045), (0.017, 0.004), (0.011, 0.003)]
FLAT = 0.45
FULLER_END = 3
GUARD = [(-0.056, 0.02), (0.0, 0.0), (0.056, 0.02)]


def hadhafang(at):
    along = SWORD
    edge = V(0, -1, 0)
    edge = (edge - edge.dot(along) * along).normalized()
    guard = at + 0.05 * along
    pommel = at - 0.07 * along
    points = []
    for k in range(5):
        t = k / 4
        bow = CURVE * 4 * t * (1 - t) + 0.02 * t * t
        points.append(guard + t * BLADE * along - bow * edge)
    tip = points[-1] + 0.05 * (points[-1] - points[-2]).normalized() + 0.012 * edge
    blade(points, tip, edge)
    thick = along.cross(edge)
    quillons = [guard + u * edge + v * along for u, v in GUARD]
    ends = [quillons[0] + 0.02 * (quillons[0] - quillons[1]).normalized(),
            quillons[-1] + 0.02 * (quillons[-1] - quillons[-2]).normalized()]
    bent_tube('guard', quillons, [(0.009, 0.007), (0.014, 0.01), (0.009, 0.007)], M['trim'], n=4, phase=45,
              side=thick, start=ends[0], end=ends[1])
    tube('grip', pommel, guard, [(0, 0.016), (1, 0.015)], M['grip'], n=6)
    cone('pommel', pommel + 0.008 * along, pommel - 0.03 * along, 0.021, M['trim'], n=6, phase=30,
         back=pommel + 0.022 * along)
    return tip


def blade(points, tip, edge):
    rings = []
    for k, (p, (w, d)) in enumerate(zip(points, EDGES)):
        way = (points[min(k + 1, 4)] - points[max(k - 1, 0)]).normalized()
        across = (edge - edge.dot(way) * way).normalized()
        thick = way.cross(across)
        f = FLAT * w
        rings.append([p + w * across, p + f * across + d * thick, p - f * across + d * thick, p - w * across,
                      p - f * across - d * thick, p + f * across - d * thick])
    verts, faces, bands = loft(rings)
    face_mats = [1 if k % 6 in (1, 4) and bands[k] < FULLER_END else 0 for k in range(len(faces))]
    last = (len(rings) - 1) * 6
    verts.append(tip)
    faces += [(last + i, last + (i + 1) % 6, len(verts) - 1) for i in range(6)]
    face_mats += [0] * 6
    faces = wind(verts, faces, inside=nearest_on_polyline(points + [tip]))
    part('blade', verts, faces, [M['steel'], M['fuller']], face_mats)


FINGERS = [(-0.024, 0.038), (-0.008, 0.043), (0.008, 0.041), (0.023, 0.034)]
FINGER_CURL = (0.008, 0.018)
PALM = [(-0.038, -0.023), (0.0, -0.029), (0.03, -0.029), (0.03, 0.029), (0.0, 0.031), (-0.038, 0.025)]
PALM_HALF = 0.01


def finger(name, points, radii):
    rings = segment(points[0], points[1], [(0, radii[0])], 3, 90)
    middle = segment(points[1], points[2], [(0, radii[1])], 3, 90)
    verts, faces, _ = loft(rings + middle)
    verts.append(points[2])
    faces += [(3 + i, 3 + (i + 1) % 3, 6) for i in range(3)]
    part(name, verts, faces, M['skin'], inside=nearest_on_polyline(points))


def open_hand(name, wrist, ahead, fingers, palm_way):
    palm = (palm_way - palm_way.dot(fingers) * fingers).normalized()
    across = fingers.cross(palm)
    outer = across if across.x > 0 else -across
    middle = wrist + 0.03 * ahead + 0.046 * fingers
    rings = [[middle + f * fingers + a * outer + h * palm for f, a in PALM] for h in (-PALM_HALF, PALM_HALF)]
    verts, faces, _ = loft(rings)
    faces += [tuple(range(6)), tuple(range(6, 12))]
    part(f'hand-{name}', verts, faces, M['skin'], inside=middle)
    for k, (a, length) in enumerate(FINGERS):
        base = middle + 0.026 * fingers + a * outer
        knuckle = base + 0.5 * length * fingers + FINGER_CURL[0] * palm
        tip = base + length * fingers + FINGER_CURL[1] * palm
        finger(f'finger-{name}-{k}', [base, knuckle, tip], [0.0085, 0.0075])
    base = middle - 0.022 * fingers + 0.026 * outer
    bend_at = base + 0.026 * outer + 0.014 * fingers + 0.008 * palm
    tip = bend_at + 0.012 * outer + 0.022 * fingers + 0.01 * palm
    finger(f'thumb-{name}', [base, bend_at, tip], [0.0095, 0.008])
    return middle


def open_left():
    ahead = (L_WRIST - L_ELBOW).normalized()
    fingers = (ahead + V(0.15, 0.0, -0.25)).normalized()
    with bone('hand_l'):
        open_hand('left', L_WRIST, ahead, fingers, V(0, 0, -1))
    sleeve('left', L_SHOULDER, L_ELBOW, L_WRIST, L_WRIST + 0.09 * ahead)


def evenstar(rig, seconds=0.8, height=4):
    b = Body(rig, 'r')
    m = Steed(rig)
    n = frames_for(seconds)
    off = b.off
    k = Keys(lag={'head': 1, 'cape': 2, 'hair': 2, 'mount_head': 1, 'mount_tail': 2})
    k.key(0, **seated(b, m, legs=False))
    lowered = b.arm('r', b.wrist('r', 0.05, 0.05, -0.12), b.tip(30))
    up = b.aim((0, -0.1, 1), (0, -1, 0), off)
    k.key(1, **b.arm(off, b.near(-0.45, -0.55, -0.35, off), None, (0.8, 0.0, -0.6)), **lowered, spine=V(6, 0, 0),
          head=V(14, 0, 0), cape=V(2, 0, 0))
    k.key(height, 'out', **b.arm(off, b.near(0.15, -0.3, 0.92, off), up, (0.9, 0.2, -0.3), world=1.0),
          hips_at=V(0, 0, 0.02), spine=V(-8, 0, b.yaw(-6)), head=V(-18, 0, b.yaw(-8)), cape=V(10, 0, 0),
          hair=V(8, 0, 0), mount_neck=V(-6, 0, 0), mount_head=V(-4, 0, 0))
    k.key(height + 10, **b.arm(off, b.near(0.16, -0.28, 0.9, off), up, world=1.0), spine=V(-7, 0, b.yaw(-5)),
          head=V(-15, 0, b.yaw(-6)))
    k.key(n, **seated(b, m, legs=False))
    return timed(rig, 'cast', Clip(n, k, marks={'height': height}))


CLIPS = hanging(fit({
    'move': ('gallop', {}),
    'attack': ('cut', {}),
    'cast': evenstar,
    'stun': ('reel', {}),
    'death': ('fall', {}),
}, between=True), bone='hair')


def seat_surface():
    return Surface(*(bpy.data.objects[name] for name in ('horse-body', 'horse-cloth')))


def build(gear=None, raised=None, circlet=None, left=None, pendant=True):
    reset()
    make_materials()
    mount = horse(COAT, POINTS, tack='saddle-cloth', raised=raised, turn=20, rigged=raised is None)
    legs()
    fixed = set(bpy.context.scene.objects)
    skirt(seat_surface())
    bodice(pendant)
    shell = head(circlet)
    cloak = surface(mantle(), cape())
    hair_fall(shell, cloak)
    grip, point = sword_arm()
    (left or open_left)()
    if gear is not None:
        gear()
    for obj in set(bpy.context.scene.objects) - fixed:
        obj.data.transform(LEANING)
    grip, tip = LEANING @ grip, LEANING @ point
    hold('r', grip, tip, tip + V(0, -0.1, 0))
    if mount.rig is None:
        return None
    bones = {'cape': ('spine', 'cape_top', 'cape_hem'), 'hair': ('head', 'hair_root', 'hair_tip')}
    return Rig(kind='mounted', mount=mount.rig, bones=bones, clips=CLIPS)


def main():
    finish('arwen', budget=MOUNTED_BUDGET, rig=build())


if __name__ == '__main__':
    main()
