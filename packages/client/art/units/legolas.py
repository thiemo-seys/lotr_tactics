import math
import os
import sys
from itertools import pairwise
from typing import NamedTuple

import bpy
from mathutils import Matrix, Quaternion, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from clips import fit
from kit import (
    BOOTS,
    EYES,
    LEATHER,
    STEEL,
    V,
    bent_tube,
    bone,
    box,
    ellipse,
    finish,
    frame,
    lean,
    loft,
    material,
    mirror,
    part,
    reset,
    segment,
    strand,
    team_material,
    trim_material,
    tube,
)
from rig import Rig, hold, joint

HAIR = 0xE6DCB4
BRAID = 0xB9A473
SKIN = 0xE4C1A2
LIPS = 0xD3A592
JERKIN = 0x5A4630
EDGING = 0x3E2F22
LEGGINGS = 0x4E4434
SOLE = 0x2A211B
BOW = 0xC9A66B
SHAFT = 0xB28C5C
FEATHER = 0xDCD6C8
IVORY = 0xD8D4C8

M = {}


def make_materials():
    M.update(
        team=team_material(),
        skin=material('skin', SKIN, roughness=0.85),
        lips=material('lips', LIPS, roughness=0.8),
        hair=material('hair', HAIR, roughness=0.75),
        braid=material('braid', BRAID, roughness=0.75),
        tunic=team_material(),
        jerkin=material('jerkin', JERKIN, roughness=0.8),
        edging=material('edging', EDGING, roughness=0.8),
        leggings=material('leggings', LEGGINGS, roughness=0.9),
        boots=material('boots', BOOTS, roughness=0.9),
        sole=material('sole', SOLE, roughness=0.95),
        leather=material('leather', LEATHER, roughness=0.85),
        wood=material('wood', BOW, roughness=0.7),
        shaft=material('shaft', SHAFT, roughness=0.7),
        feather=material('feather', FEATHER, roughness=0.9),
        ivory=material('ivory', IVORY, roughness=0.6),
        steel=material('steel', STEEL, roughness=0.5, metallic=0.1),
        eyes=material('eyes', EYES, roughness=0.6),
        trim=trim_material(),
    )


TORSO_YAW = -20
HIPS_YAW = -10
HEAD_YAW = 25
AIM_YAW = 50
CANT = 8

NECK = V(0, 0.008, 1.12)
CROWN = V(0, 0.004, 1.482)
SHOULDER = V(0.165, 0.0, 1.075)
UPPER_ARM, FOREARM = 0.265, 0.255
ANCHOR = V(0.04, -0.1, 1.1)
REACH = 0.6
DRAW = 0.38
REST = 0.04
STRING_BACK = 0.245


class Stance(NamedTuple):
    torso: float = TORSO_YAW
    hips: float = HIPS_YAW
    head: float = HEAD_YAW
    pitch: float = 0.0
    aim: float | None = None
    rise: float = 0.0
    cant: float = CANT
    anchor: Vector = ANCHOR
    reach: float = REACH
    draw: float = DRAW
    rest: float = REST
    point: float = 0.125
    elbow: Vector = V(-0.35, -0.05, 0.12)


DRAWN = Stance()


class Aim:
    def __init__(self, stance):
        heading = math.radians(AIM_YAW if stance.aim is None else stance.aim)
        rise = math.radians(stance.rise)
        self.ahead = V(math.sin(heading) * math.cos(rise), -math.cos(heading) * math.cos(rise), math.sin(rise))
        level = (V(0, 0, 1) - self.ahead.z * self.ahead).normalized()
        right = self.ahead.cross(level)
        cant = math.radians(stance.cant)
        self.up = math.cos(cant) * level + math.sin(cant) * right
        self.side = self.ahead.cross(self.up).normalized()
        self.grip = stance.anchor + stance.reach * self.ahead
        self.nock = self.grip + stance.rest * self.up - stance.draw * self.ahead
        self.loose = self.nock + (stance.draw - STRING_BACK) * self.ahead
        self.point = self.grip + stance.rest * self.up + stance.point * self.ahead


def yaw(degrees):
    return Matrix.Rotation(math.radians(degrees), 3, 'Z')


def turned(point, degrees):
    return yaw(degrees) @ Vector(point)


def swivel(objects, degrees):
    m = yaw(degrees).to_4x4()
    for obj in objects:
        obj.data.transform(m)


def head_point(point, stance):
    nod = Matrix.Rotation(math.radians(-stance.pitch), 3, 'X')
    return yaw(stance.head) @ (NECK + nod @ (Vector(point) - NECK))


def bend(root, end, upper, lower, pole):
    root, end, pole = Vector(root), Vector(end), Vector(pole)
    axis = end - root
    reach = min(axis.length, upper + lower - 1e-3)
    axis.normalize()
    along = (upper * upper - lower * lower + reach * reach) / (2 * reach)
    out = math.sqrt(max(upper * upper - along * along, 0.0))
    side = pole - root
    side = (side - side.dot(axis) * axis).normalized()
    return root + along * axis + out * side


def nearest_on_path(points):
    points = [Vector(p) for p in points]

    def nearest(c):
        best = None
        for a, b in pairwise(points):
            t = max(0.0, min(1.0, (c - a).dot(b - a) / (b - a).length_squared))
            p = a + t * (b - a)
            if best is None or (c - p).length < (c - best).length:
                best = p
        return best

    return nearest


def new_objects(before):
    return [o for o in bpy.context.scene.objects if o not in before]


def leaf(name, base, tip, normal, width, mat, lift=0.003, rib=0.004, fold=0.0):
    base, tip, normal = Vector(base), Vector(tip), Vector(normal).normalized()
    along = tip - base
    across = normal.cross(along).normalized()
    wide = base + 0.42 * along + lift * normal
    wing = wide - fold * width * normal
    verts = [base + lift * normal, wing + width * across, tip + lift * normal, wing - width * across,
             wide + rib * normal]
    return part(name, verts, [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], mat, outward=normal)


HIP_Z = 0.73
THIGH, SHIN = 0.335, 0.33
LEGS = {
    'right': (V(-0.075, 0.0, HIP_Z), V(-0.125, 0.11, 0.085), -30),
    'left': (V(0.075, 0.0, HIP_Z), V(0.13, -0.09, 0.085), 12),
}

BOOT_RINGS = [
    (0.0, [(0.058, -0.011), (0.048, 0.075), (0.023, -0.166)]),
    (0.017, [(0.058, -0.011), (0.048, 0.075), (0.023, -0.166)]),
    (0.06, [(0.054, 0.0), (0.047, 0.07), (0.02, -0.11)]),
    (0.13, [(0.049, 0.006), (0.044, 0.056), (0.035, -0.038)]),
]
BOOT_BANDS = [1, 0, 0]
SHIN_STATIONS = [(-0.06, 0.062), (0.38, 0.055), (1.0, 0.046)]
BOOT_CUFF = [(0.33, 0.06), (0.43, 0.064)]


def boot(name, ankle, foot_yaw):
    facing = yaw(foot_yaw)
    at = V(ankle.x, ankle.y, 0)
    outlines = [(z, [side, heel, (-heel[0], heel[1]), (-side[0], side[1]), (-toe[0], toe[1]), toe])
                for z, (side, heel, toe) in BOOT_RINGS]
    rings = [[at + facing @ V(x, y, z) for x, y in ring] for z, ring in outlines]
    verts, faces, bands = loft(rings)
    part(name, verts, faces, [M['boots'], M['sole']], [BOOT_BANDS[b] for b in bands], inside=at + V(0, 0, 0.07))


def legs(stance):
    for side, (hip, ankle, foot_yaw) in LEGS.items():
        s = side[0]
        hip = turned(hip, stance.hips)
        ahead = turned(V(0, -1, 0), foot_yaw)
        knee = bend(hip, ankle, THIGH, SHIN, (hip + ankle) / 2 + 0.3 * ahead)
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
        joint(f'toe_{s}', V(ankle.x, ankle.y, 0) + yaw(foot_yaw) @ V(0, -0.14, 0.03))


SKIRT = [
    (0.8, 0.128, 0.094, 0.0, 8, 0.0),
    (0.715, 0.146, 0.108, 0.003, 9, 0.004),
    (0.632, 0.163, 0.122, 0.007, 11, 0.009),
    (0.565, 0.179, 0.135, 0.012, 13, 0.013),
]
N_SKIRT = 13
HEM_POINT, HEM_BACK = 0.022, 0.012
BELT = [(0.778, 0.137, 0.101, 0.0), (0.84, 0.132, 0.097, 0.0)]
CHEST = [
    (0.81, 0.114, 0.082, 0.0),
    (0.87, 0.124, 0.09, 0.0),
    (0.975, 0.162, 0.108, -0.006),
    (1.062, 0.17, 0.099, 0.004),
    (1.116, 0.086, 0.068, 0.008),
    (1.158, 0.066, 0.06, 0.01),
]
CLOSURE = [{}, {8: 1}, {8: 1}, {8: 2}, {7: 2, 8: 2, 9: 2}]
OUTLINE = [SKIRT[-1][:4], SKIRT[1][:4]] + BELT + CHEST[1:]
PELVIS, WAIST = V(0, 0, 0.71), V(0, 0, 0.81)


def skirt_ring(z, rx, ry, cy, gap, fold, hem=False):
    ring = []
    for i in range(N_SKIRT):
        a = math.radians(-90 + gap + (360 - 2 * gap) * i / (N_SKIRT - 1))
        k = 1 + (fold / ry if i % 2 else 0)
        drop = HEM_BACK * (1 + math.sin(a)) / 2 + (HEM_POINT if i % 2 else 0) if hem else 0.0
        ring.append(V(k * rx * math.cos(a), cy + k * ry * math.sin(a), z - drop))
    return ring


def torso():
    rings = [skirt_ring(*level, hem=k == len(SKIRT) - 1) for k, level in enumerate(SKIRT)]
    verts, faces, _ = loft(rings, closed=False)
    with bone('hips'):
        part('skirt', verts, faces, M['tunic'], inside=lambda c: V(0, 0.01, c.z))
        belt()
    rings = [ellipse(0, cy, z, rx, ry, 12, 15) for z, rx, ry, cy in CHEST]
    verts, faces, bands = loft(rings)
    face_mats = [CLOSURE[b].get(k % 12, 0) for k, b in enumerate(bands)]
    with bone('spine'):
        part('chest', verts, faces, [M['jerkin'], M['edging'], M['tunic']], face_mats,
             inside=lambda c: V(0, 0, c.z))
        collar_clasp()
    joint('pelvis', PELVIS)
    joint('waist', WAIST)


def belt():
    rings = [ellipse(0, cy, z, rx, ry, 12, 15) for z, rx, ry, cy in BELT]
    verts, faces, _ = loft(rings)
    part('belt', verts, faces, M['boots'], inside=lambda c: V(0, 0, c.z))
    axes = [V(0, -1, 0), V(1, 0, 0), V(0, 0, 1)]
    box('buckle', V(0, -0.103, 0.81), axes, (0.007, 0.024, 0.03), M['trim'], 0.7)
    tongue = [V(0.014, -0.104, 0.792), V(0.03, -0.103, 0.792), V(0.03, -0.111, 0.722), V(0.022, -0.113, 0.708),
              V(0.014, -0.112, 0.722)]
    part('belt-end', tongue, [(0, 1, 2, 3, 4)], M['boots'], outward=V(0, -1, 0))


def collar_clasp():
    leaf('collar-leaf', torso_point(270, 1.072, 0.004), torso_point(270, 1.018, 0.004), V(0, -1, 0.25), 0.013,
         M['trim'])


def torso_point(degrees, z, out=0.0):
    for (z0, rx0, ry0, cy0), (z1, rx1, ry1, cy1) in pairwise(OUTLINE):
        if z0 <= z <= z1:
            t = (z - z0) / (z1 - z0)
            rx, ry, cy = rx0 + t * (rx1 - rx0), ry0 + t * (ry1 - ry0), cy0 + t * (cy1 - cy0)
            a = math.radians(degrees)
            normal = V(math.cos(a) / rx, math.sin(a) / ry, 0).normalized()
            return V(rx * math.cos(a), cy + ry * math.sin(a), z) + out * normal
    raise ValueError(f'no torso at {z}')


BALDRIC = [(202.5, 1.03), (225.0, 1.008), (247.5, 0.985), (270.0, 0.948), (292.5, 0.905), (315.0, 0.868),
           (337.5, 0.835), (0.0, 0.81), (22.5, 0.79), (67.5, 0.765)]


def baldric():
    rows = [[torso_point(a, z + dz, 0.009) for a, z in BALDRIC] for dz in (-0.032, 0.032)]
    verts, faces, _ = loft(rows, closed=False)
    with bone('spine'):
        part('baldric', verts, faces, M['team'], inside=lambda c: V(0, 0, c.z))
        k = 2
        low, high = (rows[0][k] + rows[0][k + 1]) / 2, (rows[1][k] + rows[1][k + 1]) / 2
        along = ((rows[0][k + 1] + rows[1][k + 1]) - (rows[0][k] + rows[1][k])).normalized()
        across = (high - low).normalized()
        out = along.cross(across).normalized()
        centre = (low + high) / 2
        if out.dot(V(centre.x, centre.y, 0)) < 0:
            out = -out
        box('baldric-buckle', centre + 0.006 * out, [out, along, across], (0.007, 0.022, 0.036), M['trim'], 0.7)


QUIVER_FOOT, QUIVER_TOP = V(0.075, 0.232, 0.79), V(-0.115, 0.2, 1.19)
QUIVER = [(0.0, 0.045), (0.5, 0.053), (1.0, 0.06)]
QUIVER_BANDS = (0.17, 0.72)
SHEAF = [(0.03, 0.0, 0.14), (-0.026, 0.02, -0.12), (-0.008, -0.032, -0.02), (0.012, 0.034, 0.06),
         (0.0, 0.0, 0.0)]


def back_quiver(made=None):
    with bone('spine'):
        (made or arrows)()
        knives()
    joint('quiver_mouth', QUIVER_TOP)
    joint('quiver_foot', QUIVER_FOOT)


def quiver_axes():
    foot, top = QUIVER_FOOT, QUIVER_TOP
    along = (top - foot).normalized()
    across = along.cross(V(0, 1, 0)).normalized()
    out = across.cross(along).normalized()
    if out.y < 0:
        out = -out
    return along, across, out


def radius_at(stations, t):
    for (t0, r0), (t1, r1) in pairwise(stations):
        if t0 <= t <= t1:
            return r0 + (r1 - r0) * (t - t0) / (t1 - t0)
    raise ValueError(f'no station at {t}')


def arrows():
    foot, top = QUIVER_FOOT, QUIVER_TOP
    along, _, out = quiver_axes()
    tube('quiver', foot, top, QUIVER, M['leather'], n=8, phase=22.5)
    for k, t in enumerate(QUIVER_BANDS):
        r = radius_at(QUIVER, t) + 0.005
        tube(f'quiver-band-{k}', foot.lerp(top, t - 0.03), foot.lerp(top, t + 0.03), [(0, r), (1, r)], M['trim'],
             n=8, phase=22.5)
    ring = segment(foot, top, [(0, QUIVER[0][1])], 8, 22.5)[0]
    part('quiver-foot', ring + [foot - 0.035 * along], [(i, (i + 1) % 8, 8) for i in range(8)], M['leather'],
         inside=foot)
    rim = segment(top - 0.045 * along, top + 0.008 * along, [(0, 0.066), (1, 0.066)], 8, 22.5)
    verts, faces, _ = loft(rim)
    faces.append(tuple(range(8, 16)))
    part('quiver-rim', verts, faces, M['boots'], inside=top - 0.02 * along)
    middle = foot.lerp(top, 0.45)
    face = middle + radius_at(QUIVER, 0.45) * out
    leaf('quiver-leaf', face - 0.05 * along, face + 0.07 * along, out, 0.022, M['trim'])
    across, other = frame(along)
    for k, (du, dv, tilt) in enumerate(SHEAF):
        base = top + du * across + dv * other - 0.01 * along
        up = (along + tilt * across + 0.5 * tilt * other).normalized()
        fletching(f'fletching-{k}', base, up, 0.135, 0.024)


def fletching(name, base, up, length, width):
    a, b = frame(up)
    verts, faces = [], []
    for w in (a, b):
        n = len(verts)
        middle = base + 0.35 * length * up
        verts += [base, middle + width * w, base + length * up, middle - width * w]
        faces.append((n, n + 1, n + 2, n + 3))
    part(name, verts, faces, M['feather'])


def flat_ring(centre, across, out, width, depth, n=6):
    return [centre + width * math.cos(math.tau * i / n) * across + depth * math.sin(math.tau * i / n) * out
            for i in range(n)]


def knives():
    along, across, out = quiver_axes()
    for k, s in enumerate((-1, 1)):
        splay = (along + s * 0.2 * across).normalized()
        side = s * 0.09 * across + 0.012 * out
        mouth = QUIVER_TOP + side - 0.06 * along
        tip = mouth - 0.36 * splay
        flat_across = (across - across.dot(splay) * splay).normalized()
        rings = [flat_ring(mouth.lerp(tip, t), flat_across, out, w, 0.5 * w) for t, w in ((0.0, 0.026), (0.72, 0.021))]
        verts, faces, _ = loft(rings)
        verts.append(tip)
        faces += [(6 + i, 6 + (i + 1) % 6, 12) for i in range(6)]
        faces.append(tuple(range(6)))
        part(f'sheath-{k}', verts, faces, M['boots'], inside=nearest_on_path([mouth, tip]))
        chape = mouth.lerp(tip, 0.72)
        rings = [flat_ring(chape + d * splay, flat_across, out, 0.025, 0.014, 4) for d in (-0.014, 0.014)]
        verts, faces, _ = loft(rings)
        part(f'chape-{k}', verts, faces, M['trim'], inside=nearest_on_path([mouth, tip]))
        box(f'guard-{k}', mouth + 0.006 * splay, [splay, flat_across, out], (0.008, 0.036, 0.016), M['trim'], 0.8)
        grip = mouth + 0.012 * splay
        end = mouth + 0.1 * splay
        rings = [flat_ring(grip.lerp(end, t), flat_across, out, w, 0.8 * w, 4) for t, w in ((0.0, 0.014),
                                                                                         (0.55, 0.017),
                                                                                         (1.0, 0.012))]
        verts, faces, _ = loft(rings)
        verts.append(end + 0.016 * splay)
        faces += [(8 + i, 8 + (i + 1) % 4, 12) for i in range(4)]
        part(f'handle-{k}', verts, faces, M['ivory'], inside=nearest_on_path([grip, end]))


HEAD = [
    (1.165, [(0, -0.104), (0.016, -0.096), (0.03, -0.07), (0.046, -0.034), (0.054, 0.016), (0.042, 0.048),
             (0, 0.058)]),
    (1.188, [(0, -0.124), (0.017, -0.117), (0.036, -0.097), (0.056, -0.05), (0.068, 0.024), (0.056, 0.066),
             (0, 0.08)]),
    (1.21, [(0, -0.121), (0.02, -0.116), (0.044, -0.097), (0.066, -0.047), (0.08, 0.032), (0.064, 0.08), (0, 0.094)]),
    (1.236, [(0, -0.129), (0.024, -0.119), (0.054, -0.098), (0.077, -0.044), (0.09, 0.04), (0.072, 0.09),
             (0, 0.105)]),
    (1.27, [(0, -0.133), (0.029, -0.12), (0.068, -0.097), (0.091, -0.04), (0.098, 0.046), (0.078, 0.097),
            (0, 0.113)]),
    (1.302, [(0, -0.135), (0.033, -0.124), (0.079, -0.1), (0.102, -0.036), (0.104, 0.05), (0.08, 0.101),
             (0, 0.117)]),
    (1.336, [(0, -0.134), (0.036, -0.116), (0.079, -0.098), (0.103, -0.032), (0.105, 0.052), (0.082, 0.104),
             (0, 0.12)]),
    (1.372, [(0, -0.135), (0.04, -0.128), (0.08, -0.104), (0.104, -0.03), (0.105, 0.054), (0.082, 0.106),
             (0, 0.121)]),
    (1.428, [(0, -0.121), (0.04, -0.113), (0.076, -0.09), (0.097, -0.026), (0.099, 0.05), (0.078, 0.098),
             (0, 0.114)]),
]
SKULL_TOP = V(0, 0.002, 1.47)
HEAD_CENTRE = V(0, 0.0, 1.32)
JAW = {0, 1, 2, 3, 8, 9, 10, 11}
FACE = {0, 1, 2, 9, 10, 11}
SKIN_COLUMNS = [JAW] * 3 + [FACE] * 5

EYE = [(0.021, 1.333), (0.046, 1.348), (0.077, 1.347), (0.05, 1.325)]
BROW = [(0.015, 1.36, 0.013), (0.052, 1.375, 0.015), (0.094, 1.391, 0.011)]
BROW_LIFT = (0.009, 0.003)
LIP = [(-0.016, 1.231), (0.016, 1.231), (0.011, 1.222), (-0.011, 1.222)]
EAR = [V(0.1, -0.004, 1.288), V(0.116, 0.014, 1.278), V(0.128, 0.05, 1.33), V(0.164, 0.07, 1.43),
       V(0.12, 0.014, 1.372), V(0.102, -0.012, 1.345), V(0.11, 0.024, 1.32), V(0.098, 0.042, 1.322)]
EAR_FACES = [(0, 1, 6), (1, 2, 6), (2, 3, 6), (3, 4, 6), (4, 5, 6), (1, 2, 7), (2, 3, 7)]


def head_ring(z, half):
    left = [V(x, y, z) for x, y in half]
    return left + [mirror(p) for p in reversed(left[1:-1])]


def heading(phi, el):
    p, e = math.radians(phi), math.radians(el)
    return V(math.cos(e) * math.sin(p), -math.cos(e) * math.cos(p), math.sin(e))


class Shell:
    def __init__(self, verts, faces, centre):
        self.tree = BVHTree.FromPolygons([tuple(v) for v in verts], [tuple(f) for f in faces])
        self.centre = Vector(centre)

    def cast(self, start, way):
        hit = self.tree.ray_cast(start, way)[0]
        if hit is None:
            raise ValueError(f'nothing under {tuple(start)}')
        return hit

    def above(self, inner, way, lift=0.0):
        way = Vector(way).normalized()
        return self.cast(Vector(inner) + 0.5 * way, -way) + lift * way

    def front(self, x, z, lift=0.003):
        return self.cast(V(x, -0.5, z), V(0, 1, 0)) - V(0, lift, 0)

    def out(self, phi, el, lift=0.0):
        return self.above(self.centre, heading(phi, el), lift)


def head():
    with bone('head'):
        shell = skull()
        nose()
        eyes(shell)
        brows(shell)
        lips(shell)
        ears()
        tube('neck', V(0, 0.01, 1.08), V(0, -0.004, 1.24), [(0, 0.05), (1, 0.046)], M['skin'])
        hair_cap(shell)
        side_strands(shell)
        temple_braids(shell)
    joint('neck', NECK)
    joint('crown', CROWN)


def skull():
    rings = [head_ring(z, half) for z, half in HEAD]
    n = len(rings[0])
    verts, faces, bands = loft(rings)
    face_mats = [0 if k % n in SKIN_COLUMNS[b] else 1 for k, b in enumerate(bands)]
    apex, last = len(verts), (len(rings) - 1) * n
    verts.append(SKULL_TOP)
    faces += [(last + i, last + (i + 1) % n, apex) for i in range(n)]
    face_mats += [1] * n
    part('skull', verts, faces, [M['skin'], M['hair']], face_mats, inside=V(0, 0.0, 1.3))
    return Shell(verts, faces, HEAD_CENTRE)


def nose():
    top, bridge, tip, under = V(0, -0.137, 1.352), V(0, -0.149, 1.31), V(0, -0.163, 1.273), V(0, -0.142, 1.262)
    wing, cheek = V(0.018, -0.134, 1.266), V(0.013, -0.136, 1.318)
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
        part(f'brow-{s}', top + low[::-1], [(0, 1, 4, 5), (1, 2, 3, 4)], M['braid'], outward=V(0, -1, 0.3))


def lips(shell):
    part('lips', [shell.front(x, z, 0.002) for x, z in LIP], [(0, 1, 2, 3)], M['lips'], outward=V(0, -1, 0))


def ears():
    for s in (-1, 1):
        verts = [V(s * p.x, p.y, p.z) for p in EAR]
        part(f'ear-{s}', verts, EAR_FACES, M['skin'], inside=V(0, 0.01, 1.32))


HAIRLINE = [(0, 42), (24, 39), (46, 28), (64, 6), (82, -46), (120, -40), (154, -30), (180, -26)]
BRAID_LINE = [(0, 48), (30, 45), (60, 37), (90, 25), (120, 2), (150, -14), (180, -20)]
CAP_LEVELS = [(0.0, 0.007), (0.42, 0.013), (0.76, 0.015)]
CAP_RIDGE, CAP_TIPS = 0.003, 7
BRAID_PHIS = [50, 68, 86, 104, 122, 140, 158, 176]
BRAID_LIFT = 0.014
PARTING = 0.006


def around_head(half):
    return half + [(-phi, el) for phi, el in reversed(half[1:-1])]


def line_at(line, phi):
    phi = abs(phi)
    for (p0, e0), (p1, e1) in pairwise(line):
        if p0 <= phi <= p1:
            return e0 + (e1 - e0) * (phi - p0) / (p1 - p0)
    raise ValueError(f'nothing at {phi}')


def hair_cap(shell):
    edge = around_head(HAIRLINE)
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


SIDE_STRANDS = [((52, 30), (70, -50), 0.018), ((64, 20), (82, -58), 0.02)]


def side_strands(shell):
    for s in (-1, 1):
        for k, ((phi0, el0), (phi1, el1), width) in enumerate(SIDE_STRANDS):
            root = shell.out(s * phi0, el0, 0.01)
            tip = shell.out(s * phi1, el1, 0.016)
            out = heading(s * (phi0 + phi1) / 2, (el0 + el1) / 2)
            strand(f'strand-{s}-{k}', root, tip, width, out, M['hair'], bulge=0.006, ridge=0.006)


def plait(name, points, width, mat, rise=0.007, twist=26):
    verts, faces = [], []
    for k, (a, b) in enumerate(pairwise(points)):
        middle = (a + b) / 2
        normal = (middle - HEAD_CENTRE).normalized()
        across = normal.cross(b - a).normalized()
        side = Quaternion(normal, math.radians(twist if k % 2 else -twist)) @ across
        n = len(verts)
        verts += [a, middle + width * side, b, middle - width * side, middle + rise * normal]
        faces += [(n, n + 1, n + 4), (n + 1, n + 2, n + 4), (n + 2, n + 3, n + 4), (n + 3, n, n + 4)]
    part(name, verts, faces, mat, inside=HEAD_CENTRE)


def temple_braids(shell):
    for s in (-1, 1):
        points = [shell.out(s * phi, line_at(BRAID_LINE, phi), BRAID_LIFT) for phi in BRAID_PHIS]
        points.append(shell.out(180, line_at(BRAID_LINE, 180), BRAID_LIFT))
        plait(f'braid-{s}', points, 0.012, M['braid'])
    knot = shell.out(180, line_at(BRAID_LINE, 180), BRAID_LIFT)
    tail = [knot + V(0, 0.006 * k, -0.034 * k) for k in range(4)]
    plait('braid-tail', tail, 0.011, M['braid'])


FALL = [
    (1.3, [(0.106, 0.04), (0.092, 0.075), (0.066, 0.104), (0.034, 0.12), (0.0, 0.126)]),
    (1.13, [(0.142, 0.062), (0.11, 0.1), (0.074, 0.122), (0.037, 0.132), (0.0, 0.137)]),
    (1.0, [(0.12, 0.09), (0.094, 0.112), (0.062, 0.126), (0.031, 0.132), (0.0, 0.136)]),
    (0.87, [(0.1, 0.098), (0.076, 0.114), (0.05, 0.126), (0.025, 0.131), (0.0, 0.134)]),
]
FALL_ENDS = [0.032, -0.006, 0.024, -0.014, 0.014]
FALL_RIDGE = 0.008


def fall_row(z, half, last):
    left = [V(x, y, z) for x, y in half]
    row = left + [mirror(p) for p in reversed(left[:-1])]
    for i, p in enumerate(row):
        if i % 2:
            p.y += FALL_RIDGE
        if last:
            p.z += FALL_ENDS[min(i, len(row) - 1 - i)]
    return row


def hair_tail(stance):
    rows = [fall_row(z, half, k == len(FALL) - 1) for k, (z, half) in enumerate(FALL)]
    rows[0] = [head_point(p, stance) for p in rows[0]]
    rows[1:] = [[turned(p, stance.torso) for p in row] for row in rows[1:]]
    verts, faces, _ = loft(rows, closed=False)
    with bone('spine', follows=lambda p: 'head' if p.z > 1.2 else None):
        part('hair-fall', verts, faces, M['hair'], inside=lambda c: V(0, 0, c.z))
        for s in (-1, 1):
            points = [head_point(V(s * 0.1, 0.034, 1.31), stance), head_point(V(s * 0.12, 0.022, 1.235), stance),
                      turned(V(s * 0.134, -0.028, 1.1), stance.torso),
                      turned(V(s * 0.124, -0.086, 0.985), stance.torso)]
            bent_tube(f'lock-{s}', points, [(0.028, 0.01), (0.032, 0.011), (0.03, 0.011), (0.022, 0.009)],
                      M['hair'], n=3, end=turned(V(s * 0.116, -0.102, 0.912), stance.torso))


def arms(stance, aim):
    left_shoulder = turned(SHOULDER, stance.torso)
    right_shoulder = turned(V(-SHOULDER.x, SHOULDER.y, SHOULDER.z), stance.torso)

    fist = aim.grip
    reach = (fist - left_shoulder).normalized()
    wrist = fist - 0.05 * reach
    elbow = bend(left_shoulder, wrist, UPPER_ARM, FOREARM, (left_shoulder + wrist) / 2 + V(0.1, 0.05, -0.3))
    limb('left', left_shoulder, elbow, wrist, fist)
    with bone('hand_l'):
        hand('left', fist, aim.up, wrist - elbow, aim.side)

    fist = aim.nock - 0.012 * aim.ahead - 0.012 * aim.up
    wrist = fist - 0.055 * aim.ahead + V(-0.02, 0.02, -0.01)
    elbow = bend(right_shoulder, wrist, UPPER_ARM, FOREARM, right_shoulder + stance.elbow)
    limb('right', right_shoulder, elbow, wrist, fist)
    with bone('hand_r'):
        hand('right', fist, aim.up, wrist - elbow, -aim.side)


SLEEVE = [(-0.12, 0.066), (0.45, 0.061), (1.08, 0.054)]
CUFF = [(-0.08, 0.054), (0.42, 0.053)]
BRACER = [(0.3, 0.058), (0.36, 0.064), (0.72, 0.06), (1.04, 0.055)]


def limb(side, shoulder, elbow, wrist, fist):
    s = side[0]
    with bone(f'upper_arm_{s}'):
        tube(f'sleeve-{side}', shoulder, elbow, SLEEVE, M['tunic'])
    with bone(f'forearm_{s}'):
        tube(f'forearm-{side}', elbow, wrist, CUFF, M['tunic'])
        tube(f'bracer-{side}', elbow, wrist, BRACER, M['leather'], phase=30)
        along = (wrist - elbow).normalized()
        top = (V(0, 0, 1) - along.z * along).normalized()
        leaf(f'bracer-leaf-{side}', elbow.lerp(wrist, 0.44) + 0.059 * top, elbow.lerp(wrist, 0.88) + 0.054 * top, top,
             0.015, M['trim'])
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', elbow)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', fist)


FIST = [(-0.044, -0.04), (0.016, -0.048), (0.04, -0.036), (0.05, -0.008), (0.046, 0.024), (0.028, 0.046),
        (-0.014, 0.05), (-0.044, 0.042)]
FIST_HALF = 0.044


def hand(side, fist, along, forearm, inward):
    along = Vector(along).normalized()
    ahead = (forearm - forearm.dot(along) * along).normalized()
    palm = ahead.cross(along)
    if palm.dot(inward) < 0:
        palm = -palm
    rings = [[fist + h * along + a * ahead + p * palm for a, p in FIST] for h in (-FIST_HALF, FIST_HALF)]
    verts, faces, _ = loft(rings)
    n = len(FIST)
    faces += [tuple(range(n)), tuple(range(n, 2 * n))]
    part(f'fist-{side}', verts, faces, M['skin'], inside=fist)
    base = fist - 0.026 * ahead + 0.044 * palm + 0.024 * along
    end = fist + 0.03 * ahead + 0.05 * palm + 0.036 * along
    way = (end - base).normalized()
    box(f'thumb-{side}', base.lerp(end, 0.5), [way, along, palm], ((end - base).length / 2, 0.013, 0.012),
        M['skin'], 0.75)


STAVE = [
    (-0.75, 0.2, 0.0),
    (-0.725, 0.233, 0.01),
    (-0.7, 0.245, 0.014),
    (-0.63, 0.236, 0.018),
    (-0.52, 0.185, 0.022),
    (-0.4, 0.115, 0.026),
    (-0.26, 0.052, 0.029),
    (-0.1, 0.012, 0.031),
    (0.1, 0.012, 0.031),
    (0.26, 0.052, 0.029),
    (0.4, 0.115, 0.026),
    (0.52, 0.185, 0.022),
    (0.63, 0.236, 0.018),
    (0.7, 0.245, 0.014),
    (0.725, 0.233, 0.01),
    (0.75, 0.2, 0.0),
]
GRIP_HALF = 0.1
GRIP_COLLARS = ((-0.135, -0.1), (0.1, 0.135))
STRUNG = 0.7


def stave_at(aim, stations, u):
    for (u0, w0, t0), (u1, w1, t1) in pairwise(stations):
        if u0 <= u <= u1:
            k = (u - u0) / (u1 - u0)
            centre = aim.grip + u * aim.up - (w0 + k * (w1 - w0)) * aim.ahead
            ahead = (aim.up - (w1 - w0) / (u1 - u0) * aim.ahead).normalized()
            return centre, ahead, t0 + k * (t1 - t0)
    raise ValueError(f'no stave at {u}')


def stave(aim, stations=STAVE, width=0.9, strung=STRUNG, wood='wood', string='feather', grip=GRIP_HALF,
          collars=GRIP_COLLARS):
    centres = [aim.grip + u * aim.up - w * aim.ahead for u, w, _ in stations]

    def ring(c, ahead, t):
        back = aim.side.cross(ahead)
        return [c + t * back, c + width * t * aim.side, c - t * back, c - width * t * aim.side]

    rings, kinds = [], []
    for k, (u, _w, t) in enumerate(stations):
        if t == 0:
            continue
        rings.append(ring(centres[k], (centres[k + 1] - centres[k - 1]).normalized(), t))
        kinds.append(u)
    verts, faces, bands = loft(rings)
    face_mats = [1 if abs(kinds[b]) <= grip and abs(kinds[b + 1]) <= grip else 0 for b in bands]
    for tip, start in ((centres[0], 0), (centres[-1], 4 * (len(rings) - 1))):
        verts.append(tip)
        faces += [(start + i, start + (i + 1) % 4, len(verts) - 1) for i in range(4)]
        face_mats += [2] * 4
    part('bow', verts, faces, [M[wood], M['leather'], M['trim']], face_mats, inside=nearest_on_path(centres))

    for k, (u0, u1) in enumerate(collars):
        low, high = stave_at(aim, stations, u0), stave_at(aim, stations, u1)
        verts, faces, _ = loft([ring(c, a, 1.3 * t) for c, a, t in (low, high)])
        part(f'grip-collar-{k}', verts, faces, M['trim'], inside=nearest_on_path(centres))

    for name, u in (('string-top', strung), ('string-bottom', -strung)):
        end = stave_at(aim, stations, u)[0]
        tube(name, aim.nock, end, [(0, 0.006), (1, 0.006)], M[string], n=3)
    return centres[-1]


def longbow(aim, made=None):
    with bone('hand_l', follows=lambda p: 'string' if (p - aim.nock).length < 0.02 else None):
        top = (made or stave)(aim)
    with bone('arrow'):
        tip = nocked(aim)
    hold('l', aim.grip, top, aim.grip + aim.ahead)
    joint('nock', aim.nock)
    joint('loose', aim.loose)
    joint('arrow_point', tip)


def nocked(aim):
    tube('arrow', aim.nock - 0.015 * aim.ahead, aim.point, [(0, 0.008), (1, 0.008)], M['shaft'], n=3)
    for k in range(3):
        a = math.radians(90 + 120 * k)
        out = math.cos(a) * aim.up + math.sin(a) * aim.side
        base = aim.nock + 0.022 * aim.ahead
        vane = [base, base + 0.07 * aim.ahead, base + 0.058 * aim.ahead + 0.015 * out, base + 0.016 * out]
        part(f'vane-{k}', vane, [(0, 1, 2, 3)], M['feather'])
    tip = aim.point + 0.075 * aim.ahead
    wide = aim.point + 0.03 * aim.ahead
    up = aim.ahead.cross(aim.side)
    verts = [aim.point, wide + 0.019 * aim.side, tip, wide - 0.019 * aim.side, wide + 0.006 * up, wide - 0.006 * up]
    faces = [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4), (1, 0, 5), (2, 1, 5), (3, 2, 5), (0, 3, 5)]
    part('arrowhead', verts, faces, M['steel'], inside=wide)
    return tip


CLIPS = fit({
    'move': ('run', {'hand': 'l', 'heavy': 0.1, 'stride': 0.42, 'lift': 0.32, 'lean': 6.0, 'carry': 'steady'}),
    'attack': ('shot', {'drawn': True, 'deeper': 1.0, 'anchor': 'chin'}),
    'cast': ('flurry', {'snap': (0.14, -0.02, 0.02), 'surf': 0.16}),
    'stun': ('dazed', {'hand': 'l', 'low': 0.6}),
    'death': ('knees', {'hand': 'r'}),
}, bow='l')
BONES = {'string': ('hand_l', 'nock', 'loose'), 'arrow': ('hand_l', 'nock', 'arrow_point')}


def build(quiver=None, stance=DRAWN, bow=None):
    reset()
    make_materials()
    legs(stance)
    before = set(bpy.context.scene.objects)
    torso()
    baldric()
    back_quiver(quiver)
    swivel(new_objects(before), stance.torso)
    before = set(bpy.context.scene.objects)
    head()
    if stance.pitch:
        lean(new_objects(before), NECK, -stance.pitch)
    swivel(new_objects(before), stance.head)
    hair_tail(stance)
    aim = Aim(stance)
    arms(stance, aim)
    longbow(aim, bow)
    return Rig(bones=BONES, clips=CLIPS)


def main():
    finish('legolas', rig=build())


if __name__ == '__main__':
    main()
