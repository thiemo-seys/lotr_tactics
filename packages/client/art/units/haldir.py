import importlib
import math
import os
import sys
from itertools import pairwise
from typing import NamedTuple

import bpy
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from clips import fit
from kit import (
    EYES,
    V,
    bent_tube,
    bone,
    box,
    cone,
    ellipse,
    finish,
    frame,
    loft,
    lump,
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
)
from rig import Rig, hold, joint

legolas = importlib.import_module('legolas')
M = legolas.M

SKIN = 0xE4C1A2
LIPS = 0xD3A592
HAIR = 0xDDD5B8
BROWS = 0xB8A77E
TUNIC = 0x868D87
LINING = 0x5F6762
LEGGINGS = 0x555B58
BOOTS = 0x4B4741
SOLE = 0x2C2925
LEATHER = 0x51463B
SILVER = 0xD3D7DA
BOW = 0xC2A677
FEATHER = 0xE0DCD0


def make_materials():
    M.update(
        team=team_material(),
        lining=material('lining', LINING, roughness=0.9),
        skin=material('skin', SKIN, roughness=0.85),
        lips=material('lips', LIPS, roughness=0.8),
        hair=material('hair', HAIR, roughness=0.75),
        brows=material('brows', BROWS, roughness=0.8),
        tunic=material('tunic', TUNIC, roughness=0.9),
        leggings=material('leggings', LEGGINGS, roughness=0.9),
        boots=material('boots', BOOTS, roughness=0.9),
        sole=material('sole', SOLE, roughness=0.95),
        leather=material('leather', LEATHER, roughness=0.85),
        silver=material('silver', SILVER, roughness=0.45, metallic=0.1),
        wood=material('wood', BOW, roughness=0.7),
        feather=material('feather', FEATHER, roughness=0.9),
        eyes=material('eyes', EYES, roughness=0.6),
        trim=trim_material(),
    )


HIPS_YAW = -25
TORSO_YAW = -40
TILT = 18
WAIST = 0.8
HEAD_YAW = 40
HEAD_PITCH = 16
HEAD_ROLL = 4
AIM_YAW = 50
AIM_UP = 38
CANT = 10


def rotation(axis, degrees):
    return Matrix.Rotation(math.radians(degrees), 3, axis)


def smooth(t):
    t = min(max(t, 0.0), 1.0)
    return t * t * (3 - 2 * t)


def body(p):
    p = Vector(p)
    k = smooth((p.z - 0.78) / 0.22)
    pivot = V(0, 0, WAIST)
    q = pivot + rotation('Y', -TILT * k) @ (p - pivot)
    return rotation('Z', HIPS_YAW + (TORSO_YAW - HIPS_YAW) * k) @ q


def hips(p):
    return rotation('Z', HIPS_YAW) @ Vector(p)


NECK = V(0, 0.004, 1.13)


def head_point(p):
    p = Vector(p) - NECK
    p = rotation('Z', HEAD_YAW) @ (rotation('Y', -HEAD_ROLL) @ (rotation('X', -HEAD_PITCH) @ p))
    return body(NECK) + p


def carry(objects, place):
    for obj in objects:
        for v in obj.data.vertices:
            v.co = place(v.co)


def new_objects(before):
    return [o for o in bpy.context.scene.objects if o not in before]


STAVE = (
    (-0.66, 0.29, 0.0),
    (-0.632, 0.297, 0.012),
    (-0.6, 0.266, 0.018),
    (-0.5, 0.198, 0.023),
    (-0.38, 0.12, 0.028),
    (-0.24, 0.05, 0.032),
    (-0.1, 0.014, 0.036),
    (0.1, 0.014, 0.036),
    (0.24, 0.05, 0.032),
    (0.38, 0.12, 0.028),
    (0.5, 0.198, 0.023),
    (0.6, 0.266, 0.018),
    (0.632, 0.297, 0.012),
    (0.66, 0.29, 0.0),
)


class Draw(NamedTuple):
    nock: Vector = V(-0.11, -0.115, 1.165)
    draw: float = 0.6
    rest: float = 0.04
    stations: tuple = STAVE
    width: float = 0.9
    strung: float = 0.645
    grip: float = 0.1
    collars: tuple = ((-0.135, -0.1), (0.1, 0.135))


DRAWN = Draw()


class Aim:
    def __init__(self, draw):
        yaw, up = math.radians(AIM_YAW), math.radians(AIM_UP)
        self.ahead = V(math.sin(yaw) * math.cos(up), -math.cos(yaw) * math.cos(up), math.sin(up))
        level = (V(0, 0, 1) - self.ahead.z * self.ahead).normalized()
        right = self.ahead.cross(level)
        self.up = math.cos(math.radians(CANT)) * level + math.sin(math.radians(CANT)) * right
        self.side = self.ahead.cross(self.up).normalized()
        self.nock = head_point(draw.nock)
        self.grip = self.nock + draw.draw * self.ahead - draw.rest * self.up
        self.loose = self.nock + (draw.draw - draw.stations[-1][1]) * self.ahead
        self.point = self.grip + draw.rest * self.up + 0.13 * self.ahead


HIP_Z = 0.73
THIGH, SHIN = 0.335, 0.33
LEGS = {
    'right': (V(-0.075, 0.0, HIP_Z), V(-0.15, 0.13, 0.085), -45),
    'left': (V(0.075, 0.0, HIP_Z), V(0.16, -0.12, 0.085), 25),
}

BOOT_RINGS = [
    (0.0, [(0.056, -0.01), (0.046, 0.072), (0.022, -0.162)]),
    (0.016, [(0.056, -0.01), (0.046, 0.072), (0.022, -0.162)]),
    (0.055, [(0.055, 0.0), (0.048, 0.071), (0.02, -0.114)]),
    (0.13, [(0.049, 0.006), (0.044, 0.056), (0.035, -0.038)]),
]
BOOT_BANDS = [1, 0, 0]
SHIN_STATIONS = [(-0.06, 0.062), (0.4, 0.055), (1.0, 0.046)]
BOOT_CUFF = [(0.34, 0.059), (0.43, 0.063)]


def boot(name, ankle, foot_yaw):
    facing = rotation('Z', foot_yaw)
    at = V(ankle.x, ankle.y, 0)
    outlines = [(z, [side, heel, (-heel[0], heel[1]), (-side[0], side[1]), (-toe[0], toe[1]), toe])
                for z, (side, heel, toe) in BOOT_RINGS]
    rings = [[at + facing @ V(x, y, z) for x, y in ring] for z, ring in outlines]
    verts, faces, bands = loft(rings)
    part(name, verts, faces, [M['boots'], M['sole']], [BOOT_BANDS[b] for b in bands], inside=at + V(0, 0, 0.07))


def legs():
    for side, (hip, ankle, foot_yaw) in LEGS.items():
        s = side[0]
        hip = hips(hip)
        ahead = rotation('Z', foot_yaw) @ V(0, -1, 0)
        knee = legolas.bend(hip, ankle, THIGH, SHIN, (hip + ankle) / 2 + 0.3 * ahead)
        with bone(f'thigh_{s}'):
            tube(f'thigh-{side}', hip + V(0, 0, 0.05), knee, [(0, 0.082), (1, 0.062)], M['leggings'])
        with bone(f'shin_{s}'):
            tube(f'shin-{side}', knee, ankle, SHIN_STATIONS, [M['leggings'], M['boots']], [0, 1])
            tube(f'boot-cuff-{side}', knee, ankle, BOOT_CUFF, M['leather'], phase=30)
        with bone(f'foot_{s}'):
            boot(f'boot-{side}', ankle, foot_yaw)
        joint(f'hip_{s}', hip)
        joint(f'knee_{s}', knee)
        joint(f'ankle_{s}', ankle)
        joint(f'toe_{s}', V(ankle.x, ankle.y, 0) + rotation('Z', foot_yaw) @ V(0, -0.14, 0.03))


SKIRT = [
    (0.8, 0.127, 0.092, 0.0, 8, 0.0),
    (0.715, 0.143, 0.103, 0.002, 9, 0.004),
    (0.62, 0.166, 0.126, 0.007, 11, 0.009),
    (0.52, 0.19, 0.15, 0.012, 13, 0.014),
]
SASH = [(0.782, 0.138, 0.101, 0.0), (0.848, 0.131, 0.096, 0.0)]
INSIDE_SASH = (0.815, 0.114, 0.082, 0.0)
CHEST = [
    INSIDE_SASH,
    (0.87, 0.127, 0.091, 0.0),
    (0.975, 0.162, 0.108, -0.006),
    (1.07, 0.172, 0.097, 0.004),
    (1.135, 0.062, 0.056, 0.008),
]
OUTLINE = [level[:4] for level in reversed(SKIRT[1:])] + [(0.785, 0.128, 0.093, 0.0), (0.845, 0.124, 0.09, 0.0)]
OUTLINE += CHEST[2:]
PELVIS = V(0, 0, 0.71)


def torso():
    rings = [legolas.skirt_ring(*level, hem=k == len(SKIRT) - 1) for k, level in enumerate(SKIRT)]
    verts, faces, _ = loft(rings, closed=False)
    with bone('hips'):
        part('skirt', verts, faces, M['tunic'], inside=lambda c: V(0, 0.01, c.z))
        verts, faces, _ = loft([ellipse(0, cy, z, rx, ry, 12, 15) for z, rx, ry, cy in SASH])
        part('sash', verts, faces, M['team'], inside=lambda c: V(0, 0, c.z))
    verts, faces, _ = loft([ellipse(0, cy, z, rx, ry, 12, 15) for z, rx, ry, cy in CHEST])
    with bone('spine'):
        part('chest', verts, faces, M['tunic'], inside=lambda c: V(0, 0, c.z))
    joint('pelvis', PELVIS)
    z, _, _, cy = INSIDE_SASH
    joint('waist', V(0, cy, z))


def torso_point(degrees, z, out=0.0):
    for (z0, rx0, ry0, cy0), (z1, rx1, ry1, cy1) in pairwise(OUTLINE):
        if z0 <= z <= z1:
            t = (z - z0) / (z1 - z0)
            rx, ry, cy = rx0 + t * (rx1 - rx0), ry0 + t * (ry1 - ry0), cy0 + t * (cy1 - cy0)
            a = math.radians(degrees)
            normal = V(math.cos(a) / rx, math.sin(a) / ry, 0).normalized()
            return V(rx * math.cos(a), cy + ry * math.sin(a), z) + out * normal
    raise ValueError(f'no torso at {z}')


KNOT = 300
SASH_ENDS = [(292, 300, 0.56), (306, 318, 0.6)]
SASH_LIFT, SASH_NOTCH = 0.022, 0.026


def sash():
    with bone('hips'):
        knot = torso_point(KNOT, 0.815, 0.02)
        lump('sash-knot', knot, (0.032, 0.02, 0.028), M['team'], seed=3, rough=0.12, angles=(0, 0, KNOT - 90))
        out = V(math.cos(math.radians(KNOT)), math.sin(math.radians(KNOT)), 0)
        at = knot + 0.018 * out
        cone('sash-brooch', at, at + 0.012 * out, 0.018, M['trim'], n=8, back=at - 0.006 * out)
        sash_ends()


def sash_ends():
    for k, (a0, a1, low) in enumerate(SASH_ENDS):
        rows = []
        for t in (0.0, 0.4, 0.75, 1.0):
            z, a, w = 0.8 + (low - 0.8) * t, a0 + (a1 - a0) * t, 0.022 + 0.009 * t
            centre = torso_point(a, z, SASH_LIFT)
            normal = V(math.cos(math.radians(a)), math.sin(math.radians(a)), 0)
            across = normal.cross(V(0, 0, 1)).normalized()
            middle = centre + 0.005 * normal + (V(0, 0, SASH_NOTCH) if t == 1.0 else V(0, 0, 0))
            rows.append([centre + w * across, middle, centre - w * across])
        verts, faces, _ = loft(rows, closed=False)
        part(f'sash-end-{k}', verts, faces, M['team'], inside=lambda c: V(0, 0, c.z))


MANTLE = [
    (0.962, 0.99, 0.24, 0.154, 0.006, 0.012, 0.014),
    (1.04, 1.07, 0.247, 0.16, 0.006, 0.006, 0.0),
    (1.06, 1.12, 0.19, 0.13, 0.008, 0.0, 0.0),
    (1.1, 1.16, 0.082, 0.076, 0.01, 0.0, 0.0),
    (1.114, 1.18, 0.09, 0.083, 0.012, 0.0, 0.0),
]
N_MANTLE = 16
MANTLE_BANDS = [0, 0, 0, 1]


def mantle_ring(front, back, rx, ry, cy, fold, ragged):
    ring = []
    for i in range(N_MANTLE):
        a = math.tau * i / N_MANTLE
        ridge = i % 2 == 1
        k = 1 + (fold / ry if ridge else 0.0)
        z = front + (back - front) * (1 + math.sin(a)) / 2 - (ragged if ridge else 0.0)
        ring.append(V(k * rx * math.cos(a), cy + k * ry * math.sin(a), z))
    return ring


def mantle(brooch=None):
    with bone('spine'):
        shoulders()
        hood()
        (brooch or clasp)()


def shoulders():
    verts, faces, bands = loft([mantle_ring(*level) for level in MANTLE])
    part('mantle', verts, faces, [M['team'], M['lining']], [MANTLE_BANDS[b] for b in bands],
         inside=V(0, 0.01, 0.95))


HOOD = [
    (V(0, 0.122, 1.156), V(0.106, 0.09, 1.134), 2.0),
    (V(0, 0.158, 1.136), V(0.13, 0.118, 1.112), 2.0),
    (V(0, 0.226, 1.054), V(0.154, 0.176, 1.024), 1.8),
    (V(0, 0.238, 0.952), V(0.13, 0.202, 0.95), 1.6),
    (V(0, 0.226, 0.9), V(0.078, 0.212, 0.902), 1.5),
]
HOOD_PEAK = V(0, 0.214, 0.858)
HOOD_LINED = 1


def hood():
    rings = []
    for centre, end, q in HOOD:
        ring = []
        for i in range(7):
            u = (i - 3) / 3
            w = 1 - abs(u) ** q
            ring.append(V(u * end.x, end.y + (centre.y - end.y) * w, end.z + (centre.z - end.z) * w))
        rings.append(ring)
    verts, faces, bands = loft(rings, closed=False)
    face_mats = [1 if b < HOOD_LINED else 0 for b in bands]
    last = (len(rings) - 1) * 7
    verts.append(HOOD_PEAK)
    faces += [(last + i, last + i + 1, len(verts) - 1) for i in range(6)]
    face_mats += [0] * 6
    part('hood', verts, faces, [M['team'], M['lining']], face_mats, inside=V(0, 0.1, 1.0))


def clasp():
    legolas.leaf('clasp', V(0, -0.07, 1.097), V(0, -0.112, 1.067), V(0, -0.581, 0.814), 0.016, M['trim'],
                 lift=0.004, rib=0.005)


CLOAK = [
    (1.035, 1.0, 0.212, 0.132, 0.008, (300, 600), 0.0),
    (0.86, 0.85, 0.228, 0.16, 0.024, (314, 586), 0.01),
    (0.66, 0.68, 0.246, 0.186, 0.04, (325, 562), 0.022),
    (0.47, 0.53, 0.266, 0.212, 0.054, (333, 546), 0.034),
    (0.3, 0.42, 0.28, 0.228, 0.065, (338, 540), 0.046),
]
N_CLOAK = 13
HEM_DIP, HEM_RISE = 0.012, 0.004


def cloak(levels=CLOAK):
    rings = []
    for k, (middle, edge, rx, ry, cy, (start, end), fold) in enumerate(levels):
        hem = k == len(levels) - 1
        ring = []
        for i in range(N_CLOAK):
            a = start + (end - start) * i / (N_CLOAK - 1)
            d = abs(a - 450) / max(450 - start, end - 450)
            z = middle + (edge - middle) * d * d
            ridge = i % 2
            r = 1 + (fold / ry if ridge else -0.35 * fold / ry)
            if hem:
                z -= HEM_DIP if ridge else -HEM_RISE
            t = math.radians(a)
            ring.append(V(r * rx * math.cos(t), cy + r * ry * math.sin(t), z))
        rings.append(ring)
    verts, faces, _ = loft(rings, closed=False)
    with bone('cape'):
        part('cloak', verts, faces, M['team'], inside=lambda c: V(0, 0, c.z))
    joint('cape_top', V(0, 0.13, 1.0))
    joint('cape_hem', V(0, 0.29, 0.36))


QUIVER_TOP, QUIVER_FOOT = V(-0.235, -0.06, 0.86), V(-0.265, 0.05, 0.45)
QUIVER = [(0.0, 0.045), (0.1, 0.046), (0.55, 0.05), (1.0, 0.054)]
QUIVER_BANDS = [0, 1, 1]
QUIVER_BAND = 0.66
SHEAF = [(0.026, 0.0, 0.14), (-0.022, 0.018, -0.12), (-0.006, -0.028, -0.02), (0.012, 0.03, 0.06),
         (0.0, 0.004, 0.0)]
HANGER = (192, 0.815, 0.8)


def quiver():
    with bone('hips'):
        arrows()
        hanger()
    joint('quiver_mouth', QUIVER_TOP)
    joint('quiver_foot', QUIVER_FOOT)


def quiver_frame():
    along = (QUIVER_TOP - QUIVER_FOOT).normalized()
    out = V(-1, 0, 0) - along.x * along
    return along, out.normalized()


def arrows():
    top, foot = QUIVER_TOP, QUIVER_FOOT
    along, out = quiver_frame()
    tube('quiver', foot, top, QUIVER, [M['trim'], M['leather']], QUIVER_BANDS, n=8, phase=22.5)
    ring = segment(foot, top, [(0, QUIVER[0][1])], 8, 22.5)[0]
    part('quiver-foot', ring + [foot - 0.03 * along], [(i, (i + 1) % 8, 8) for i in range(8)], M['trim'],
         inside=foot)
    r = legolas.radius_at(QUIVER, QUIVER_BAND) + 0.005
    tube('quiver-band', foot.lerp(top, QUIVER_BAND - 0.03), foot.lerp(top, QUIVER_BAND + 0.03), [(0, r), (1, r)],
         M['trim'], n=8, phase=22.5)
    rim = segment(top - 0.04 * along, top + 0.008 * along, [(0, 0.062), (1, 0.062)], 8, 22.5)
    verts, faces, _ = loft(rim)
    faces.append(tuple(range(8, 16)))
    part('quiver-rim', verts, faces, [M['trim'], M['leather']], [0] * 8 + [1], inside=top - 0.02 * along)
    face = foot.lerp(top, 0.36) + legolas.radius_at(QUIVER, 0.36) * out
    legolas.leaf('quiver-leaf', face - 0.05 * along, face + 0.07 * along, out, 0.02, M['trim'])
    across, other = frame(along)
    for k, (du, dv, tilt) in enumerate(SHEAF):
        base = top + du * across + dv * other - 0.01 * along
        up = (along + tilt * across + 0.5 * tilt * other).normalized()
        legolas.fletching(f'fletching-{k}', base, up, 0.12, 0.022)


def hanger():
    degrees, high, t = HANGER
    start = torso_point(degrees, high, 0.012)
    axis = QUIVER_FOOT.lerp(QUIVER_TOP, t)
    inward = V(start.x - axis.x, start.y - axis.y, 0).normalized()
    end = axis + 0.04 * inward
    middle = start.lerp(end, 0.5) - V(0, 0, 0.012)
    rows = [[p + V(0, 0, 0.012), p - V(0, 0, 0.012)] for p in (start, middle, end)]
    verts, faces, _ = loft(rows, closed=False)
    part('hanger', verts, faces, M['leather'], outward=V(-1, -0.3, 0))


HEAD = [
    (1.163, [(0, -0.108), (0.013, -0.1), (0.025, -0.074), (0.04, -0.036), (0.05, 0.014), (0.04, 0.047), (0, 0.058)]),
    (1.188, [(0, -0.126), (0.014, -0.12), (0.031, -0.1), (0.05, -0.054), (0.064, 0.02), (0.053, 0.064), (0, 0.08)]),
    (1.212, [(0, -0.123), (0.018, -0.118), (0.039, -0.1), (0.06, -0.052), (0.077, 0.028), (0.062, 0.079),
             (0, 0.094)]),
    (1.238, [(0, -0.131), (0.022, -0.122), (0.049, -0.102), (0.072, -0.05), (0.088, 0.036), (0.071, 0.089),
             (0, 0.105)]),
    (1.272, [(0, -0.134), (0.028, -0.122), (0.066, -0.101), (0.089, -0.044), (0.097, 0.044), (0.078, 0.097),
             (0, 0.113)]),
    (1.3, [(0, -0.136), (0.033, -0.125), (0.083, -0.102), (0.103, -0.037), (0.104, 0.05), (0.08, 0.101),
           (0, 0.117)]),
    (1.336, [(0, -0.134), (0.036, -0.115), (0.079, -0.098), (0.103, -0.032), (0.105, 0.052), (0.082, 0.104),
             (0, 0.12)]),
    (1.372, [(0, -0.138), (0.041, -0.132), (0.082, -0.106), (0.104, -0.03), (0.105, 0.054), (0.082, 0.106),
             (0, 0.121)]),
    (1.43, [(0, -0.12), (0.04, -0.113), (0.076, -0.09), (0.097, -0.026), (0.099, 0.05), (0.078, 0.098),
            (0, 0.114)]),
]
SKULL_TOP = V(0, 0.002, 1.472)
HEAD_CENTRE = V(0, 0.0, 1.32)
CROWN = V(0, 0.004, 1.484)
JAW = {0, 1, 2, 3, 8, 9, 10, 11}
FACE = {0, 1, 2, 9, 10, 11}
SKIN_COLUMNS = [JAW] * 3 + [FACE] * 5

EYE = [(0.022, 1.333), (0.047, 1.346), (0.078, 1.35), (0.051, 1.325)]
BROW = [(0.015, 1.363, 0.011), (0.052, 1.37, 0.013), (0.094, 1.38, 0.01)]
BROW_LIFT = (0.009, 0.003)
LIP = [(-0.015, 1.228), (0.015, 1.228), (0.01, 1.221), (-0.01, 1.221)]
EAR = [V(0.1, -0.004, 1.288), V(0.116, 0.014, 1.278), V(0.128, 0.052, 1.33), V(0.178, 0.072, 1.446),
       V(0.12, 0.014, 1.372), V(0.102, -0.012, 1.345), V(0.11, 0.024, 1.32), V(0.098, 0.042, 1.322)]
EAR_FACES = [(0, 1, 6), (1, 2, 6), (2, 3, 6), (3, 4, 6), (4, 5, 6), (1, 2, 7), (2, 3, 7)]


def head(circlet=None):
    with bone('head'):
        shell = skull()
        nose()
        eyes(shell)
        brows(shell)
        lips(shell)
        ears()
        hair_cap(shell)
        side_strands(shell)
        if circlet is not None:
            circlet(shell)
    joint('neck', NECK)
    joint('crown', CROWN)


def skull():
    rings = [legolas.head_ring(z, half) for z, half in HEAD]
    n = len(rings[0])
    verts, faces, bands = loft(rings)
    face_mats = [0 if k % n in SKIN_COLUMNS[b] else 1 for k, b in enumerate(bands)]
    apex, last = len(verts), (len(rings) - 1) * n
    verts.append(SKULL_TOP)
    faces += [(last + i, last + (i + 1) % n, apex) for i in range(n)]
    face_mats += [1] * n
    part('skull', verts, faces, [M['skin'], M['hair']], face_mats, inside=V(0, 0.0, 1.3))
    return legolas.Shell(verts, faces, HEAD_CENTRE)


def nose():
    top, bridge, tip, under = V(0, -0.139, 1.352), V(0, -0.151, 1.31), V(0, -0.165, 1.271), V(0, -0.143, 1.26)
    wing, cheek = V(0.017, -0.134, 1.265), V(0.012, -0.138, 1.318)
    verts = [top, bridge, tip, under, wing, cheek, mirror(wing), mirror(cheek)]
    faces = [(0, 5, 1), (5, 4, 1), (1, 4, 2), (4, 3, 2), (0, 1, 7), (7, 1, 6), (1, 2, 6), (6, 2, 3)]
    part('nose', verts, faces, M['skin'], inside=V(0, -0.1, 1.3))


def eyes(shell):
    for s in (-1, 1):
        corners = [shell.front(s * x, z) for x, z in EYE]
        part(f'eye-{s}', corners, [(0, 1, 2, 3)], M['eyes'], outward=V(0, -1, 0))


def brows(shell):
    for s in (-1, 1):
        top = [shell.front(s * x, z + h / 2, BROW_LIFT[0]) for x, z, h in BROW]
        low = [shell.front(s * x, z - h / 2, BROW_LIFT[1]) for x, z, h in BROW]
        part(f'brow-{s}', top + low[::-1], [(0, 1, 4, 5), (1, 2, 3, 4)], M['brows'], outward=V(0, -1, 0.3))


def lips(shell):
    part('lips', [shell.front(x, z, 0.002) for x, z in LIP], [(0, 1, 2, 3)], M['lips'], outward=V(0, -1, 0))


def ears():
    for s in (-1, 1):
        part(f'ear-{s}', [V(s * p.x, p.y, p.z) for p in EAR], EAR_FACES, M['skin'], inside=V(0, 0.01, 1.32))


HAIRLINE = [(0, 44), (24, 42), (44, 32), (60, 6), (76, -46), (112, -50), (150, -46), (180, -44)]
CAP_LEVELS = [(0.0, 0.008), (0.42, 0.015), (0.76, 0.018)]
CAP_RIDGE, CAP_TIPS = 0.004, 8
PARTING = 0.006
SIDE_STRANDS = [((42, 30), (66, -50), 0.017), ((56, 18), (78, -58), 0.02)]


def hair_cap(shell):
    edge = legolas.around_head(HAIRLINE)
    rings = []
    for share, lift in CAP_LEVELS:
        ring = []
        for k, (phi, low) in enumerate(edge):
            el = low + share * (90 - low)
            if share == 0 and k % 2 and abs(phi) > 100:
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


def side_strands(shell):
    for s in (-1, 1):
        for k, ((phi0, el0), (phi1, el1), width) in enumerate(SIDE_STRANDS):
            root = shell.out(s * phi0, el0, 0.012)
            tip = shell.out(s * phi1, el1, 0.018)
            out = legolas.heading(s * (phi0 + phi1) / 2, (el0 + el1) / 2)
            strand(f'strand-{s}-{k}', root, tip, width, out, M['hair'], bulge=0.006, ridge=0.006)


def neck():
    with bone('head'):
        tube('neck', body(V(0, 0.008, 1.06)), head_point(V(0, -0.004, 1.24)), [(0, 0.05), (1, 0.046)], M['skin'])


FALL = [
    (1.3, [(0.104, 0.03), (0.096, 0.07), (0.07, 0.1), (0.036, 0.114), (0.0, 0.118)]),
    (1.13, [(0.126, 0.118), (0.102, 0.15), (0.07, 0.17), (0.035, 0.178), (0.0, 0.181)]),
    (0.99, [(0.11, 0.232), (0.084, 0.256), (0.056, 0.27), (0.028, 0.277), (0.0, 0.28)]),
    (0.86, [(0.088, 0.244), (0.066, 0.257), (0.044, 0.265), (0.022, 0.27), (0.0, 0.272)]),
    (0.74, [(0.066, 0.232), (0.05, 0.242), (0.033, 0.248), (0.016, 0.252), (0.0, 0.253)]),
]
CLASP_Z, CLASP_HALF = 0.9, 0.022


def hair_tail():
    rows = [legolas.fall_row(z, half, k == len(FALL) - 1) for k, (z, half) in enumerate(FALL)]
    top = [head_point(p) for p in rows[0]]
    rows = [top] + [[body(p) for p in row] for row in rows[1:]]
    verts, faces, _ = loft(rows, closed=False)
    spine = [head_point(V(0, 0.0, 1.3)), body(V(0, 0.12, 1.1)), body(V(0, 0.2, 0.95)), body(V(0, 0.2, 0.75))]
    with bone('spine', follows=lambda p: 'head' if any((p - q).length < 1e-5 for q in top) else None):
        part('hair-tail', verts, faces, M['hair'], inside=nearest_on_polyline(spine))
    with bone('spine'):
        hair_clasp()


def fall_across(z):
    levels = [(level, legolas.fall_row(level, half, False)) for level, half in FALL[1:]]
    for (z0, a), (z1, b) in pairwise(levels):
        if z1 <= z <= z0:
            t = (z0 - z) / (z0 - z1)
            return [p.lerp(q, t) for p, q in zip(a, b)]
    raise ValueError(f'no hair at {z}')


def hair_clasp():
    rows = []
    for dz, lift in ((-CLASP_HALF, 0.006), (0.0, 0.013), (CLASP_HALF, 0.006)):
        rows.append([body(p + V(0, lift, 0)) for p in fall_across(CLASP_Z + dz)[2:7]])
    verts, faces, _ = loft(rows, closed=False)
    inner = body(V(0, 0.18, CLASP_Z))
    part('hair-clasp', verts, faces, M['trim'], inside=inner)


SHOULDER = V(0.165, 0.0, 1.075)
UPPER_ARM, FOREARM = 0.27, 0.26
SLEEVE = [(-0.12, 0.064), (0.45, 0.059), (1.08, 0.051)]
BRACER = [(0.3, 0.056), (0.37, 0.062), (1.03, 0.052)]
WRAP = [(0.76, 0.051), (1.02, 0.049)]


HAND = 0.9


def hand(side, fist, along, forearm, inward):
    along = Vector(along).normalized()
    ahead = (forearm - forearm.dot(along) * along).normalized()
    palm = ahead.cross(along)
    if palm.dot(inward) < 0:
        palm = -palm
    rings = [[fist + HAND * (h * along + a * ahead + p * palm) for a, p in legolas.FIST]
             for h in (-legolas.FIST_HALF, legolas.FIST_HALF)]
    verts, faces, _ = loft(rings)
    n = len(legolas.FIST)
    faces += [tuple(range(n)), tuple(range(n, 2 * n))]
    part(f'fist-{side}', verts, faces, M['skin'], inside=fist)
    base = fist + HAND * (-0.026 * ahead + 0.044 * palm + 0.024 * along)
    end = fist + HAND * (0.03 * ahead + 0.05 * palm + 0.036 * along)
    way = (end - base).normalized()
    box(f'thumb-{side}', base.lerp(end, 0.5), [way, along, palm], ((end - base).length / 2, 0.012, 0.011), M['skin'],
        0.75)


def forearm(side, elbow, wrist, start, guarded):
    with bone(f'forearm_{side[0]}'):
        if not guarded:
            tube(f'forearm-{side}', elbow, wrist, [(start, 0.052), (0.4, 0.054), (1.0, 0.046)], M['tunic'])
            tube(f'cuff-{side}', elbow, wrist, WRAP, M['leather'], phase=30)
            return
        tube(f'forearm-{side}', elbow, wrist, [(start, 0.053), (0.42, 0.05)], M['tunic'])
        tube(f'bracer-{side}', elbow, wrist, BRACER, M['leather'], phase=30)
        along = (wrist - elbow).normalized()
        top = (V(0, 0, 1) - along.z * along).normalized()
        legolas.leaf(f'bracer-leaf-{side}', elbow.lerp(wrist, 0.46) + 0.06 * top, elbow.lerp(wrist, 0.9) + 0.053 * top,
                     top, 0.015, M['trim'])


def arms(aim):
    left_shoulder = body(SHOULDER)
    right_shoulder = body(V(-SHOULDER.x, SHOULDER.y, SHOULDER.z))

    fist = aim.grip
    reach = (fist - left_shoulder).normalized()
    wrist = fist - 0.05 * reach
    elbow = legolas.bend(left_shoulder, wrist, UPPER_ARM, FOREARM, (left_shoulder + wrist) / 2 + V(0.1, 0.1, -0.3))
    with bone('upper_arm_l'):
        tube('sleeve-left', left_shoulder, elbow, SLEEVE, M['tunic'])
    forearm('left', elbow, wrist, -0.08, True)
    with bone('hand_l'):
        hand('left', fist, aim.up, wrist - elbow, aim.side)
    marks('l', left_shoulder, elbow, wrist, fist)

    fist = aim.nock - 0.012 * aim.ahead - 0.012 * aim.up
    wrist = fist - 0.055 * aim.ahead + V(-0.02, 0.02, -0.01)
    elbow = legolas.bend(right_shoulder, wrist, UPPER_ARM, FOREARM, right_shoulder + V(-0.3, 0.0, 0.1))
    upper = (elbow - right_shoulder).normalized()
    start = right_shoulder - 0.03 * upper
    with bone('upper_arm_r'):
        bent_tube('sleeve-right', [start, elbow], [0.064, 0.053], M['tunic'], end=elbow + 0.04 * upper)
    forearm('right', elbow, wrist, 0.04, False)
    with bone('hand_r'):
        hand('right', fist, aim.up, wrist - elbow, -aim.side)
    marks('r', right_shoulder, elbow, wrist, fist)


def marks(s, shoulder, elbow, wrist, fist):
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', elbow)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', fist)


def bow(aim, draw):
    with bone('hand_l', follows=lambda p: 'string' if (p - aim.nock).length < 0.02 else None):
        top = legolas.stave(aim, draw.stations, width=draw.width, strung=draw.strung, wood='wood', string='feather',
                            grip=draw.grip, collars=draw.collars)
    with bone('arrow'):
        tip = nocked(aim)
    hold('l', aim.grip, top, aim.grip + aim.ahead)
    joint('nock', aim.nock)
    joint('loose', aim.loose)
    joint('arrow_point', tip)


def nocked(aim):
    tube('arrow', aim.nock - 0.015 * aim.ahead, aim.point, [(0, 0.009), (1, 0.009)], M['wood'], n=3)
    for k in range(3):
        a = math.radians(90 + 120 * k)
        out = math.cos(a) * aim.up + math.sin(a) * aim.side
        base = aim.nock + 0.022 * aim.ahead
        vane = [base, base + 0.07 * aim.ahead, base + 0.058 * aim.ahead + 0.016 * out, base + 0.016 * out]
        part(f'vane-{k}', vane, [(0, 1, 2, 3)], M['feather'])
    tip = aim.point + 0.08 * aim.ahead
    wide = aim.point + 0.032 * aim.ahead
    up = aim.ahead.cross(aim.side)
    verts = [aim.point, wide + 0.024 * aim.side, tip, wide - 0.024 * aim.side, wide + 0.007 * up, wide - 0.007 * up]
    faces = [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4), (1, 0, 5), (2, 1, 5), (3, 2, 5), (0, 3, 5)]
    part('arrowhead', verts, faces, M['silver'], inside=wide)
    return tip


CLIPS = fit({
    'move': ('run', {'hand': 'l', 'heavy': 0.1, 'stride': 0.42, 'lift': 0.32, 'lean': 6.0, 'carry': 'steady'}),
    'attack': ('shot', {'drawn': True, 'quiver': 'hip'}),
    'cast': ('shot', {'quiver': 'hip', 'rise': 10.0}),
    'stun': ('dazed', {'hand': 'l', 'low': 0.6, 'off_low': 0.6}),
    'death': ('knees', {'hand': 'l', 'dropped': True}),
}, bow='l', between=True)
BONES = {
    'cape': ('spine', 'cape_top', 'cape_hem'),
    'string': ('hand_l', 'nock', 'loose'),
    'arrow': ('hand_l', 'nock', 'arrow_point'),
}


def build(coil=None, circlet=None, brooch=None, cloak_levels=CLOAK, draw=DRAWN):
    reset()
    make_materials()
    legs()
    before = set(bpy.context.scene.objects)
    torso()
    sash()
    mantle(brooch)
    cloak(cloak_levels)
    carry(new_objects(before), body)
    before = set(bpy.context.scene.objects)
    quiver()
    carry(new_objects(before), hips)
    before = set(bpy.context.scene.objects)
    head(circlet)
    carry(new_objects(before), head_point)
    neck()
    hair_tail()
    aim = Aim(draw)
    arms(aim)
    bow(aim, draw)
    if coil is not None:
        coil()
    return Rig(bones=BONES, clips=CLIPS)


def main():
    finish('haldir', rig=build())


if __name__ == '__main__':
    main()
