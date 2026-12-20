import math
import os
import sys

import bpy
from mathutils import Matrix, Vector, geometry

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from clips import fit
from kit import (
    BOOTS,
    CLOTH,
    EYES,
    WOOD,
    V,
    bent_tube,
    bone,
    box,
    cone,
    ellipse,
    finish,
    loft,
    material,
    part,
    reset,
    segment,
    team_material,
    trim_material,
    tube,
)
from rig import Rig, hold, joint

SKIN = 0x9A9A8E
HAIR = 0x2A2724
IRON = 0x3A3A36
HORN = 0xC4B48A
LEATHER = 0x5A4630
SCAR = 0x6B4E48
RUST = 0x7D5238
BONE = 0xD5CAA8
FEATHERS = 0x2B2623
CLAWS = 0x2E2924
STRAP = 0x33271E
RAGS = 0x6B6252

M = {}


def make_materials():
    M.update(
        team=team_material(),
        skin=material('skin', SKIN, roughness=0.85),
        hair=material('hair', HAIR, roughness=0.95),
        leather=material('leather', LEATHER, roughness=0.85),
        strap=material('strap', STRAP, roughness=0.85),
        boots=material('boots', BOOTS, roughness=0.9),
        cloth=material('cloth', CLOTH, roughness=0.9),
        rags=material('rags', RAGS, roughness=0.95),
        iron=material('iron', IRON, roughness=0.6, metallic=0.1),
        rust=material('rust', RUST, roughness=0.8),
        horn=material('horn', HORN, roughness=0.6),
        bone=material('bone', BONE, roughness=0.7),
        claws=material('claws', CLAWS, roughness=0.6),
        wood=material('wood', WOOD, roughness=0.85),
        feathers=material('feathers', FEATHERS, roughness=0.95),
        eyes=material('eyes', EYES, roughness=0.6),
        scar=material('scar', SCAR, roughness=0.8),
        trim=trim_material(),
    )


def new_objects(before):
    return [o for o in bpy.context.scene.objects if o not in before]


PIVOT = V(0, 0.03, 0.46)
LEAN = 14
MID = V(0, 0.04, 0.6)
CURL = 24
CURL_SPAN = 0.22
TWIST = -25
TWIST_FROM, TWIST_SPAN = 0.5, 0.3


def hunched(p):
    p = Vector(p)
    t = min(max((p.z - MID.z) / CURL_SPAN, 0.0), 1.0)
    twist = TWIST * min(max((p.z - TWIST_FROM) / TWIST_SPAN, 0.0), 1.0)
    if t > 0:
        p = MID + Matrix.Rotation(math.radians(CURL * t), 3, 'X') @ (p - MID)
    p = PIVOT + Matrix.Rotation(math.radians(LEAN), 3, 'X') @ (p - PIVOT)
    return PIVOT + Matrix.Rotation(math.radians(twist), 3, 'Z') @ (p - PIVOT)


def hunch(objects):
    for obj in objects:
        for v in obj.data.vertices:
            v.co = hunched(v.co)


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
        for a, b in zip(points, points[1:]):
            t = max(0.0, min(1.0, (c - a).dot(b - a) / (b - a).length_squared))
            p = a + t * (b - a)
            if best is None or (c - p).length < (c - best).length:
                best = p
        return best

    return nearest


def triangles(objects):
    tris = []
    for obj in objects:
        mesh = obj.data
        mesh.calc_loop_triangles()
        tris += [tuple(mesh.vertices[i].co.copy() for i in t.vertices) for t in mesh.loop_triangles]
    return tris


def cast(tris, origin, way):
    best = None
    for a, b, c in tris:
        hit = geometry.intersect_ray_tri(a, b, c, way, origin, True)
        if hit is not None and (best is None or (hit - origin).length < (best - origin).length):
            best = hit
    return best


def on_front(tris, x, z, lift=0.0):
    hit = cast(tris, V(x, -1.0, z), V(0, 1, 0))
    if hit is None:
        raise ValueError(f'nothing in front at ({x}, {z})')
    return hit - V(0, lift, 0)


def rivet(name, at, out, size=0.009):
    out = Vector(out).normalized()
    cone(name, at - 0.004 * out, at + size * out, size, M['trim'], n=3, phase=90, back=None)


R_HIP, R_KNEE, R_ANKLE, R_YAW = V(-0.1, 0.06, 0.47), V(-0.235, 0.0, 0.27), V(-0.2, 0.1, 0.1), -26
L_HIP, L_KNEE, L_ANKLE, L_YAW = V(0.1, 0.0, 0.47), V(0.235, -0.12, 0.28), V(0.19, -0.08, 0.1), 18

SOLE = [
    (0.0, [(0.094, -0.02), (0.08, 0.09), (0.062, -0.171)]),
    (0.026, [(0.094, -0.017), (0.08, 0.088), (0.062, -0.168)]),
]
BOOT_RINGS = [
    (0.022, [(0.087, -0.02), (0.073, 0.084), (0.057, -0.163)]),
    (0.068, [(0.088, -0.008), (0.076, 0.08), (0.05, -0.12)]),
    (0.15, [(0.074, 0.0), (0.066, 0.07), (0.056, -0.05)]),
]
CUFF = (0.13, 0.205, 0.08, 0.071)
THIGH = [(-0.1, 0.09), (0.45, 0.097), (1.1, 0.072)]
SHIN = [(-0.1, 0.063), (0.32, 0.068), (1.3, 0.054)]


def outline(side, heel, toe):
    return [side, heel, (-heel[0], heel[1]), (-side[0], side[1]), (-toe[0], toe[1]), toe]


def boot(side, ankle, yaw):
    turn = Matrix.Rotation(math.radians(yaw), 3, 'Z')
    at = V(ankle.x, ankle.y, 0)

    def rings(levels):
        return [[at + turn @ V(x, y, z) for x, y in outline(*ring)] for z, ring in levels]

    verts, faces, _ = loft(rings(SOLE))
    faces.append(tuple(range(6, 12)))
    part(f'sole-{side}', verts, faces, M['strap'], inside=at + V(0, 0, 0.013))
    verts, faces, _ = loft(rings(BOOT_RINGS))
    part(f'boot-{side}', verts, faces, M['boots'], inside=at + V(0, 0, 0.07))


def cuff(side, knee, ankle):
    low, high, r_low, r_high = CUFF
    along = (knee - ankle).normalized()
    start, end = ankle + along * ((low - ankle.z) / along.z), ankle + along * ((high - ankle.z) / along.z)
    rings = segment(start, end, [(0, r_low), (1, r_high)], 6, 30)
    rings[1] = [p - (0.014 if i % 2 else 0.0) * along for i, p in enumerate(rings[1])]
    verts, faces, _ = loft(rings)
    part(f'cuff-{side}', verts, faces, M['rags'], inside=lambda c: ankle + along * (c - ankle).dot(along))


def knee_cop(side, hip, knee, ankle):
    forward = knee - (hip + ankle) / 2
    forward = V(forward.x, forward.y - 0.08, 0).normalized()
    rim, dome = segment(knee, knee + forward, [(0, 0.066), (0.045, 0.046)], 5, 90)
    tip = knee + 0.1 * forward + V(0, 0, 0.012)
    verts = rim + dome + [tip]
    faces = [(i, (i + 1) % 5, 5 + (i + 1) % 5, 5 + i) for i in range(5)]
    faces += [(5 + i, 5 + (i + 1) % 5, 10) for i in range(5)]
    part(f'knee-{side}', verts, faces, M['iron'], inside=knee)


def legs():
    for side, hip, knee, ankle, yaw in (('right', R_HIP, R_KNEE, R_ANKLE, R_YAW),
                                        ('left', L_HIP, L_KNEE, L_ANKLE, L_YAW)):
        s = side[0]
        with bone(f'thigh_{s}'):
            tube(f'thigh-{side}', hip, knee, THIGH, M['cloth'])
        with bone(f'shin_{s}'):
            tube(f'shin-{side}', knee, ankle, SHIN, M['skin'], phase=30)
            knee_cop(side, hip, knee, ankle)
            cuff(side, knee, ankle)
        with bone(f'foot_{s}'):
            boot(side, ankle, yaw)
        joint(f'hip_{s}', hip)
        joint(f'knee_{s}', knee)
        joint(f'ankle_{s}', ankle)
        joint(f'toe_{s}', V(ankle.x, ankle.y, 0) + Matrix.Rotation(math.radians(yaw), 3, 'Z') @ V(0, -0.14, 0.03))


N_BODY, BODY_PHASE = 10, 18
BREECHES = [(0.33, 0.158, 0.126, 0.03, 0.0), (0.4, 0.18, 0.14, 0.03, 0.0), (0.475, 0.19, 0.148, 0.03, 0.0)]
BELT = [(0.45, 0.197, 0.157, 0.03, 0.0), (0.53, 0.198, 0.158, 0.03, 0.0)]
INSIDE_BELT = (0.49, 0.172, 0.134, 0.03)
JERKIN = [
    INSIDE_BELT + (0.0,),
    (0.6, 0.214, 0.163, 0.03, 0.006),
    (0.7, 0.252, 0.18, 0.03, 0.016),
    (0.94, 0.14, 0.125, 0.01, 0.0),
]
BUCKLE = (0.49, 0.011)


def body_ring(z, rx, ry, cy, hump):
    ring = ellipse(0, cy, z, rx, ry, N_BODY, BODY_PHASE)
    for i, share in ((1, 0.6), (2, 1.0), (3, 0.6)):
        ring[i].y += share * hump
    return ring


def torso():
    def inside(c):
        return V(0, 0.03, min(max(c.z, 0.4), 0.9))

    with bone('hips'):
        verts, faces, _ = loft([body_ring(*level) for level in BREECHES])
        part('breeches', verts, faces, M['cloth'], inside=inside)
        verts, faces, _ = loft([body_ring(*level) for level in BELT])
        part('belt', verts, faces, M['strap'], inside=inside)
        z, proud = BUCKLE
        front = 0.03 - BELT[0][2] - proud
        box('buckle', V(0, front, z), [V(0, -1, 0), V(1, 0, 0), V(0, 0, 1)], (0.011, 0.036, 0.031), M['trim'], 0.78)
    with bone('spine'):
        rings = [body_ring(*level) for level in JERKIN]
        verts, faces, _ = loft(rings)
        face_mats = [0] * len(faces)
        faces.append(tuple(range(len(verts) - N_BODY, len(verts))))
        face_mats.append(1)
        jerkin = part('jerkin', verts, faces, [M['leather'], M['skin']], face_mats, inside=inside)
    z, rx, ry, cy = INSIDE_BELT
    joint('pelvis', PIVOT)
    joint('waist', V(0, cy, z))
    return jerkin


PLATES = [
    ('rust', [(-0.165, 0.6), (-0.04, 0.585), (-0.03, 0.7), (-0.16, 0.715)], 0.02, (0, 2)),
    ('iron', [(-0.075, 0.545), (0.085, 0.56), (0.095, 0.665), (-0.07, 0.655)], 0.013, (1, 3)),
    ('iron', [(0.06, 0.62), (0.185, 0.64), (0.175, 0.75), (0.055, 0.735)], 0.018, (0, 1)),
]
BALDRIC = [(-0.17, 0.8), (-0.095, 0.735), (-0.02, 0.67), (0.055, 0.605), (0.13, 0.54)]
BALDRIC_WIDTH = 0.022


def scrap(jerkin):
    tris = triangles([jerkin])
    plates = []
    for k, (mat, corners, proud, rivets) in enumerate(PLATES):
        base = [on_front(tris, x, z, -0.004) for x, z in corners]
        top = [p - V(0, proud + 0.004, 0) for p in base]
        verts = top + base
        faces = [(0, 1, 2, 3)] + [(i, (i + 1) % 4, 4 + (i + 1) % 4, 4 + i) for i in range(4)]
        middle = sum(top, Vector()) / 4
        plates.append(part(f'plate-{k}', verts, faces, M[mat], inside=middle + V(0, 0.03, 0)))
        for r in rivets:
            rivet(f'plate-{k}-rivet-{r}', top[r].lerp(middle, 0.22), V(0, -1, 0))
    tris += triangles(plates)
    rows = []
    for k, (x, z) in enumerate(BALDRIC):
        a, b = BALDRIC[max(k - 1, 0)], BALDRIC[min(k + 1, len(BALDRIC) - 1)]
        across = V(b[1] - a[1], 0, a[0] - b[0]).normalized() * BALDRIC_WIDTH
        rows.append([on_front(tris, x + s * across.x, z + s * across.z, 0.005) for s in (-1, 1)])
    verts, faces, _ = loft(rows, closed=False)
    part('baldric', verts, faces, M['strap'], outward=V(0, -1, 0))


PAULDRON = V(0.2, 0.03, 0.805)
LAMES = [
    ('rust', ((2, 0.168), (38, 0.182))),
    ('iron', ((32, 0.172), (64, 0.194))),
    ('rust', ((58, 0.183), (90, 0.208))),
]
LAME_COLUMNS = (-66, -33, 0, 33, 66)
LAME_LIP = 0.012
PAULDRON_RIVETS = [(0, 20, -33), (0, 20, 33), (1, 50, 0)]
SPIKES = [(26, -25), (26, 25)]


def shell(alpha, beta, radius):
    out, up, fore = V(1, 0, 0), V(0, 0, 1), V(0, -1, 0)
    a, b = math.radians(alpha), math.radians(beta)
    d = math.sin(a) * out + math.cos(a) * (math.cos(b) * up + math.sin(b) * fore)
    return PAULDRON + radius * d


def pauldron():
    for k, (mat, ((a0, r0), (a1, r1))) in enumerate(LAMES):
        upper = [shell(a0, b, r0) for b in LAME_COLUMNS]
        lower = [shell(a1, b, r1) for b in LAME_COLUMNS]
        lip = [p + LAME_LIP * (PAULDRON - p).normalized() + V(0, 0, 0.006) for p in lower]
        verts, faces, _ = loft([upper, lower, lip], closed=False)
        part(f'pauldron-{k}', verts, faces, M[mat], inside=PAULDRON)
    for k, (lame, alpha, beta) in enumerate(PAULDRON_RIVETS):
        radius = LAMES[lame][1][0][1] + (LAMES[lame][1][1][1] - LAMES[lame][1][0][1]) * 0.5
        at = shell(alpha, beta, radius)
        rivet(f'pauldron-rivet-{k}', at, at - PAULDRON)
    for k, (alpha, beta) in enumerate(SPIKES):
        top = shell(alpha, beta, 0.175)
        out_of = (top - PAULDRON).normalized()
        cone(f'pauldron-spike-{k}', top - 0.01 * out_of, top + 0.11 * out_of + V(0.0, 0.03, 0.02), 0.026,
             M['iron'], n=3, back=None)


N_COWL = 16
COWL_FOLD = (0.0, 0.006, 0.016)
TONGUES = [0.1, 0.05, 0.13, 0.06, 0.11, 0.05, 0.14, 0.07, 0.12, 0.05, 0.1, 0.06, 0.12, 0.05, 0.11, 0.07]


def cowl_angles():
    return [math.tau * i / N_COWL for i in range(N_COWL)]


def collar_z(a):
    return 0.945 + 0.065 * math.sin(a)


def shoulder_z(a):
    return 0.825 + 0.015 * math.cos(2 * a) - 0.01 * math.sin(a)


def hem_drop(a):
    return 0.0775 - 0.0275 * math.cos(2 * a) + 0.015 * math.sin(a)


def cowl_ring(rx, ry, cy, zs, fold):
    ring = []
    for i, (a, z) in enumerate(zip(cowl_angles(), zs)):
        k = 1 + (fold / ry if i % 2 else -0.3 * fold / ry)
        ring.append(V(k * rx * math.cos(a), cy + k * ry * math.sin(a), z))
    return ring


def cowl():
    angles = cowl_angles()
    collar = cowl_ring(0.16, 0.15, 0.0, [collar_z(a) for a in angles], COWL_FOLD[0])
    dome = cowl_ring(0.275, 0.212, 0.02, [collar_z(a) - 0.06 for a in angles], COWL_FOLD[0])
    shoulder = cowl_ring(0.31, 0.228, 0.03, [shoulder_z(a) for a in angles], COWL_FOLD[1])
    hem = cowl_ring(0.307, 0.233, 0.03, [shoulder_z(a) - hem_drop(a) for a in angles], COWL_FOLD[2])
    verts, faces, _ = loft([hem, shoulder, dome, collar])
    for i, drop in enumerate(TONGUES):
        a, b = hem[i], hem[(i + 1) % N_COWL]
        mid = a.lerp(b, 0.45 + 0.1 * (i % 3))
        out = V(mid.x, mid.y - 0.03, 0).normalized()
        verts.append(mid + 0.01 * out - V(0, 0, drop))
        faces.append((i, (i + 1) % N_COWL, len(verts) - 1))
    part('cowl', verts, faces, M['team'], inside=lambda c: V(0, 0.03, min(c.z, 0.82) - 0.1))


QUIVER_BOTTOM, QUIVER_TOP = V(0.1, 0.29, 0.6), V(-0.1, 0.3, 0.94)
ARROWS = [(-0.024, -0.008, 0.15), (0.024, -0.004, 0.13), (0.0, 0.018, 0.17), (0.004, -0.024, 0.12)]


def quiver():
    axis = (QUIVER_TOP - QUIVER_BOTTOM).normalized()
    stations = [(0, 0.04), (0.84, 0.048), (0.87, 0.056), (1, 0.056)]
    tube('quiver', QUIVER_BOTTOM, QUIVER_TOP, stations, [M['leather'], M['trim']], [0, 0, 1], n=6)
    tube('quiver-band', QUIVER_BOTTOM, QUIVER_TOP, [(0.1, 0.048), (0.19, 0.049)], M['trim'], n=6)
    ring = segment(QUIVER_BOTTOM, QUIVER_TOP, [(0, 0.04)], 6)[0]
    verts = ring + [QUIVER_BOTTOM - 0.03 * axis]
    part('quiver-end', verts, [(i, (i + 1) % 6, 6) for i in range(6)], M['leather'], inside=QUIVER_BOTTOM)
    ring = segment(QUIVER_BOTTOM, QUIVER_TOP, [(1, 0.056)], 6)[0]
    verts = ring + [QUIVER_TOP + 0.035 * axis]
    part('quiver-mouth', verts, [(i, (i + 1) % 6, 6) for i in range(6)], M['feathers'], inside=QUIVER_TOP)
    across = axis.cross(V(0, 1, 0)).normalized()
    out = across.cross(axis)
    for k, (a, b, length) in enumerate(ARROWS):
        base = QUIVER_TOP + a * across + b * out
        end = base + length * axis + 1.5 * (a * across + b * out)
        tube(f'shaft-{k}', base - 0.02 * axis, end, [(0, 0.008), (1, 0.008)], M['wood'], n=3)
        along = (end - base).normalized()
        flat = (across if k % 2 else out) - 0.3 * (out if k % 2 else across)
        flat = (flat - flat.dot(along) * along).normalized()
        verts = [end + 0.01 * along, end - 0.06 * along + 0.03 * flat, end - 0.1 * along,
                 end - 0.06 * along - 0.03 * flat]
        part(f'vane-{k}', verts, [(0, 1, 2, 3)], M['feathers'])


HEAD = V(0, -0.33, 0.875)
HEAD_SCALE = 1.12
HEAD_YAW = 35
CROWN = (0.02, 0.05, 0.32)
NECK = V(0, 0.065, 0.01)
SKULL_CENTRE = (0, -0.01, 0.15)

SKULL = [
    (0.0, [(0, -0.172), (0.052, -0.166), (0.098, -0.138), (0.122, -0.078), (0.122, -0.01), (0.088, 0.045),
           (0, 0.06)]),
    (0.04, [(0, -0.206), (0.062, -0.196), (0.12, -0.156), (0.15, -0.085), (0.15, -0.005), (0.11, 0.075),
            (0, 0.095)]),
    (0.085, [(0, -0.19), (0.062, -0.182), (0.106, -0.145), (0.136, -0.08), (0.148, 0.005), (0.115, 0.095),
             (0, 0.118)]),
    (0.13, [(0, -0.186), (0.056, -0.176), (0.1, -0.14), (0.142, -0.074), (0.152, 0.01), (0.12, 0.105),
            (0, 0.132)]),
    (0.165, [(0, -0.168), (0.052, -0.162), (0.126, -0.143), (0.162, -0.066), (0.156, 0.02), (0.122, 0.108),
             (0, 0.14)]),
    (0.205, [(0, -0.152), (0.056, -0.15), (0.108, -0.124), (0.144, -0.06), (0.15, 0.026), (0.12, 0.11),
             (0, 0.142)]),
    (0.245, [(0, -0.1), (0.05, -0.098), (0.096, -0.08), (0.128, -0.032), (0.134, 0.032), (0.106, 0.1),
             (0, 0.126)]),
    (0.28, [(0, -0.03), (0.04, -0.028), (0.072, -0.014), (0.094, 0.014), (0.096, 0.05), (0.074, 0.088),
            (0, 0.098)]),
]
SKULL_TOP = (0, 0.03, 0.304)
SKULL_BASE = (0, -0.03, -0.012)
LUMPS = [(6, 0, (0, 0, 0.008)), (7, 0, (0, 0, 0.012)), (7, 6, (0, 0, 0.012)), (6, 3, (0.007, 0.0, 0.008)),
         (5, 7, (-0.008, 0.008, 0.0)), (6, 8, (0.006, 0.0, -0.004))]


def h(x, y, z):
    return HEAD + HEAD_SCALE * V(x, y, z)


def head(helm=None):
    before = set(bpy.context.scene.objects)
    with bone('head'):
        features(helm)
    joint('neck', HEAD + NECK)
    joint('crown', h(*CROWN))
    turn = Matrix.Rotation(math.radians(HEAD_YAW), 4, 'Z')
    turn = Matrix.Translation(HEAD) @ turn @ Matrix.Translation(-HEAD)
    for obj in new_objects(before):
        obj.data.transform(turn)


def head_ring(z, half):
    left = [h(x, y, z) for x, y in half]
    right = [h(-x, y, z) for x, y in reversed(half[1:-1])]
    return left + right


def skull():
    rings = [head_ring(z, half) for z, half in SKULL]
    for ring, point, offset in LUMPS:
        rings[ring][point] += HEAD_SCALE * V(*offset)
    n = len(rings[0])
    verts, faces, _ = loft(rings)
    top, last = len(verts), (len(rings) - 1) * n
    verts += [h(*SKULL_TOP), h(*SKULL_BASE)]
    faces += [(last + i, last + (i + 1) % n, top) for i in range(n)]
    faces += [((i + 1) % n, i, top + 1) for i in range(n)]
    obj = part('skull', verts, faces, M['skin'], inside=h(*SKULL_CENTRE))
    return triangles([obj])


def on_skull(tris, direction, lift=0.0):
    d = V(*direction).normalized()
    hit = cast(tris, h(*SKULL_CENTRE), d)
    if hit is None:
        raise ValueError(f'nothing of the skull along {direction}')
    return hit + lift * d, d


def on_face(tris, x, z, lift):
    p = h(x, 0, z)
    return on_front(tris, p.x, p.z, lift)


BROW = [(0.146, 0.206, 0.19, 0.172, 0.016), (0.1, 0.226, 0.202, 0.162, 0.048), (0.05, 0.222, 0.192, 0.158, 0.054),
        (0.0, 0.204, 0.172, 0.156, 0.04)]


def brow(tris):
    sections = []
    for x, top, front, under, depth in BROW + [(-x, *rest) for x, *rest in reversed(BROW[:-1])]:
        sections.append([on_face(tris, x, top, -0.004), on_face(tris, x, front, depth),
                         on_face(tris, x, under, -0.004)])
    verts, faces, _ = loft(sections, closed=False)
    last = len(verts) - 3
    faces += [(0, 1, 2), (last, last + 1, last + 2)]
    part('brow', verts, faces, M['skin'], inside=h(0, -0.09, 0.18))


SNOUT = [(0, -0.163, 0.168), (0, -0.202, 0.148), (0, -0.234, 0.128), (0, -0.216, 0.103), (0, -0.184, 0.098)]
SNOUT_SIDE = [(0.024, -0.163, 0.156), (0.052, -0.17, 0.125), (0.037, -0.224, 0.121), (0.06, -0.2, 0.103)]
SNOUT_FACES = [(0, 5, 1), (5, 6, 1), (1, 6, 7), (1, 7, 2), (6, 8, 7), (7, 8, 3), (7, 3, 2), (8, 4, 3), (6, 4, 8)]


def snout():
    middle = [h(*p) for p in SNOUT]
    left = [h(*p) for p in SNOUT_SIDE]
    right = [h(-x, y, z) for x, y, z in SNOUT_SIDE]
    verts = middle + left + right

    def mirrored(face):
        return tuple(i if i < 5 else i + 4 for i in reversed(face))

    faces = SNOUT_FACES + [mirrored(f) for f in SNOUT_FACES]
    part('snout', verts, faces, M['skin'], inside=h(0, -0.15, 0.13))
    for s, side in ((1, left), (-1, right)):
        a, b, c = side[2], side[3], middle[3]
        centre = (a + b + c) / 3
        nostril = [centre.lerp(p, 0.6) - V(0, 0, 0.003) for p in (a, b, c)]
        part(f'nostril-{s}', nostril, [(0, 1, 2)], M['eyes'], outward=V(0, -0.4, -1))


EYE = [(0.03, 0.142), (0.066, 0.157), (0.102, 0.153), (0.064, 0.136)]


def eyes(tris):
    for s in (-1, 1):
        corners = [on_face(tris, s * x, z, 0.004) for x, z in EYE]
        part(f'eye-{s}', corners, [(0, 1, 2, 3)], M['eyes'], outward=V(0, -1, 0))


MOUTH = [(0.088, 0.064), (0.05, 0.088), (0.018, 0.081), (-0.016, 0.09), (-0.054, 0.083), (-0.088, 0.066),
         (-0.05, 0.056), (0.0, 0.051), (0.05, 0.056)]
MOUTH_CENTRE = (0.0, 0.07)
LIP = 6
LOWER_TEETH = [(-0.052, 0.024), (-0.012, 0.015), (0.034, 0.026)]
UPPER_TEETH = [(-0.03, 0.018), (0.012, 0.013), (0.05, 0.017)]
TOOTH = 0.009


def mouth(tris):
    verts = [on_face(tris, x, z, 0.004) for x, z in [MOUTH_CENTRE] + MOUTH]
    n = len(MOUTH)
    part('mouth', verts, [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)], M['eyes'], outward=V(0, -1, 0))
    upper, lower = MOUTH[:LIP], MOUTH[LIP - 1:] + MOUTH[:1]
    teeth = []
    for row, sign, edge in ((LOWER_TEETH, 1, lower), (UPPER_TEETH, -1, upper)):
        for x, size in row:
            base = edge_z(edge, x)
            teeth += [(x - TOOTH, base - sign * 0.004), (x + TOOTH, base - sign * 0.004), (x, base + sign * size)]
    verts = [on_face(tris, x, z, 0.007) for x, z in teeth]
    part('teeth', verts, [(3 * k, 3 * k + 1, 3 * k + 2) for k in range(len(teeth) // 3)], M['bone'],
         outward=V(0, -1, 0))


def edge_z(edge, x):
    points = sorted(edge)
    for (x0, z0), (x1, z1) in zip(points, points[1:]):
        if x0 <= x <= x1:
            return z0 + (z1 - z0) * (x - x0) / (x1 - x0)
    return points[0][1] if x < points[0][0] else points[-1][1]


TUSK = [((0.078, -0.158, 0.02), 0.022), ((0.09, -0.19, 0.085), 0.015)]
TUSK_TIP = (0.113, -0.175, 0.152)


def tusks():
    for s in (-1, 1):
        points = [h(s * x, y, z) for (x, y, z), _ in TUSK]
        radii = [r * HEAD_SCALE for _, r in TUSK]
        tip = h(s * TUSK_TIP[0], TUSK_TIP[1], TUSK_TIP[2])
        bent_tube(f'tusk-{s}', points, radii, M['bone'], n=3, phase=90, end=tip)


EARS = {
    1: ((0.138, 0.0, 0.152), (0.62, 0.66, 0.42), (0.75, -0.55, 0.2), 0.25,
        [(0.0, 0.05, -0.046), (0.05, 0.06, -0.05), (0.1, 0.046, -0.036), (0.14, 0.014, -0.028),
         (0.18, 0.024, -0.012)]),
    -1: ((-0.138, 0.0, 0.155), (-0.7, 0.42, 0.58), (-0.75, -0.55, 0.2), 0.235,
         [(0.0, 0.05, -0.046), (0.05, 0.058, -0.05), (0.095, 0.044, -0.03), (0.12, 0.04, -0.012),
          (0.17, 0.022, -0.016)]),
}
EAR_CUP = 0.014


def ears():
    for s, (root, along, facing, length, rows) in EARS.items():
        u = V(*along).normalized()
        n = V(*facing)
        n = (n - n.dot(u) * u).normalized()
        v = n.cross(u)
        if v.z < 0:
            v = -v
        origin = h(*root)
        scale = HEAD_SCALE * length / 0.235
        verts = []
        for k, (t, up, low) in enumerate(rows):
            cup = EAR_CUP if 0 < k < len(rows) - 1 else 0.0
            for w, sink in ((up, 0.0), ((up + low) / 2, cup), (low, 0.0)):
                verts.append(origin + scale * (t * u + w * v - sink * n))
        verts.append(origin + HEAD_SCALE * length * u)
        tip = len(verts) - 1
        faces = []
        for k in range(len(rows) - 1):
            a, b = 3 * k, 3 * (k + 1)
            faces += [(a, b, b + 1, a + 1), (a + 1, b + 1, b + 2, a + 2)]
        last = 3 * (len(rows) - 1)
        faces += [(last, tip, last + 1), (last + 1, tip, last + 2)]
        part(f'ear-{s}', verts, faces, M['skin'], outward=n)


SCARS = [
    [(0.5, -0.75, 0.55), (0.35, -0.35, 1.0), (0.05, 0.15, 1.0), (-0.25, 0.55, 0.8)],
    [(0.95, -0.25, 0.55), (0.85, 0.2, 0.75), (0.55, 0.55, 0.75)],
    [(-0.5, -1.0, 0.42), (-0.42, -1.0, 0.05), (-0.48, -1.0, -0.32)],
]
FACE_SCARS = (2,)
SCAR_WIDTH = 0.012


def scars(tris, helmed=False):
    for k, line in enumerate(SCARS):
        if helmed and k not in FACE_SCARS:
            continue
        points = [on_skull(tris, d, 0.005) for d in line]
        verts = []
        for i, (p, out) in enumerate(points):
            ahead = points[min(i + 1, len(points) - 1)][0] - points[max(i - 1, 0)][0]
            across = ahead.cross(out).normalized()
            w = SCAR_WIDTH * (0.45 if i in (0, len(points) - 1) else 1.0)
            verts += [p + w * across, p - w * across]
        faces = [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(len(points) - 1)]
        part(f'scar-{k}', verts, faces, M['scar'], inside=h(*SKULL_CENTRE))


LOCKS = [
    ((0.68, 0.6, 0.6), (0.035, 0.035, -0.2), 0.04),
    ((0.38, 0.84, 0.62), (0.02, 0.05, -0.23), 0.046),
    ((-0.22, 0.86, 0.66), (-0.015, 0.05, -0.22), 0.044),
    ((-0.6, 0.66, 0.6), (-0.04, 0.03, -0.19), 0.038),
    ((0.08, 0.6, 0.9), (0.01, 0.1, -0.12), 0.034),
]
NAPE_LOCKS = [
    ((0.38, 0.95, -0.02), (0.02, 0.03, -0.14), 0.038),
    ((-0.04, 1.0, -0.05), (0.0, 0.035, -0.16), 0.042),
    ((-0.42, 0.92, -0.02), (-0.02, 0.03, -0.13), 0.036),
]
LOCK_PEEL = (0.018, 0.045)


def lock(name, root, out, hang, width):
    hang = HEAD_SCALE * Vector(hang)
    across = out.cross(hang).normalized()
    middle = root + 0.5 * hang + LOCK_PEEL[0] * out
    tip = root + hang + LOCK_PEEL[1] * out
    verts = [root - 0.5 * width * across - 0.004 * out, root + 0.004 * out, root + 0.5 * width * across - 0.004 * out,
             middle - 0.35 * width * across, middle + 0.006 * out, middle + 0.35 * width * across, tip]
    faces = [(0, 3, 4, 1), (1, 4, 5, 2), (3, 6, 4), (4, 6, 5)]
    part(name, verts, faces, M['hair'], outward=out)


def hair(tris, helmed=False):
    for k, (root_way, hang, width) in enumerate(NAPE_LOCKS if helmed else LOCKS):
        root, out = on_skull(tris, root_way, 0.0)
        lock(f'lock-{k}', root, out, hang, width * HEAD_SCALE)


def features(helm=None):
    tris = skull()
    brow(tris)
    snout()
    eyes(tris)
    mouth(tris)
    tusks()
    ears()
    scars(tris, helm is not None)
    hair(tris, helm is not None)
    if helm is not None:
        helm()


FLAP_TOP = V(0, -0.142, 0.47)
FLAP_KNEE, FLAP_OUT = 0.34, 0.03
FLAP_COLUMNS = (-0.13, -0.078, -0.026, 0.026, 0.078, 0.13)
FLAP_FOLD = 0.008
HEMS = {'front': (0.19, 0.155, 0.215, 0.165, 0.205, 0.16), 'back': (0.24, 0.198, 0.25, 0.2, 0.238, 0.205)}


def loincloth():
    with bone('hips'):
        flaps()


def flaps():
    for name, sign, top_y, top_z in (('front', -1, FLAP_TOP.y, FLAP_TOP.z), ('back', 1, 0.19, 0.52)):
        rows = []
        for z_of, out, shrink in ((lambda k: top_z, 0.0, 1.0), (lambda k: FLAP_KNEE, FLAP_OUT, 0.95),
                                  (lambda k: HEMS[name][k], FLAP_OUT, 0.88)):
            rows.append([V(shrink * x, top_y + sign * (out + (FLAP_FOLD if k % 2 else 0.0) * (out > 0)), z_of(k))
                         for k, x in enumerate(FLAP_COLUMNS)])
        verts, faces, _ = loft(rows, closed=False)
        part(f'loincloth-{name}', verts, faces, M['team'], outward=V(0, sign, 0))
    badge()


def on_flap(x, z, lift):
    return V(x, FLAP_TOP.y - FLAP_OUT * (FLAP_TOP.z - z) / (FLAP_TOP.z - FLAP_KNEE) - lift, z)


BADGE_CENTRE, BADGE_RADIUS, BADGE_RISE = V(0, 0, 0.39), 0.05, 0.01
BADGE_MOUTH = [(-0.024, -0.016), (0.024, -0.016), (0.016, -0.026), (-0.016, -0.026)]


def badge():
    def on_badge(x, z, lift):
        return on_flap(x, BADGE_CENTRE.z + z,
                       0.003 + BADGE_RISE * (1 - math.hypot(x, z) / BADGE_RADIUS) + FLAP_FOLD + lift)

    ring = ellipse(0, 0, 0, BADGE_RADIUS, BADGE_RADIUS, 8, 22.5)
    verts = [on_badge(p.x, p.y, 0) for p in ring] + [on_badge(0, 0, 0)]
    part('badge', verts, [(i, (i + 1) % 8, 8) for i in range(8)], M['bone'], outward=V(0, -1, 0))
    for s in (-1, 1):
        corners = ((s * 0.008, 0.012), (s * 0.032, 0.014), (s * 0.02, -0.006))
        verts = [on_badge(x, z, 0.003) for x, z in corners]
        part(f'badge-eye-{s}', verts, [(0, 1, 2)], M['eyes'], outward=V(0, -1, 0))
    verts = [on_badge(x, z, 0.003) for x, z in BADGE_MOUTH]
    part('badge-mouth', verts, [(0, 1, 2, 3)], M['eyes'], outward=V(0, -1, 0))


TASSET = 0.012


def tassets():
    for s, hip, knee in ((1, L_HIP, L_KNEE), (-1, R_HIP, R_KNEE)):
        down = (knee - hip).normalized()
        top = [V(s * 0.085, hip.y - 0.17, 0.46), V(s * 0.2, hip.y - 0.1, 0.455)]
        bottom = [p + 0.17 * down + V(0, -0.035, 0) for p in top]
        base = top + [bottom[1], bottom[0]]
        out = (base[1] - base[0]).cross(base[3] - base[0]).normalized()
        if out.y > 0:
            out = -out
        face = [p + TASSET * out for p in base]
        verts = face + base
        faces = [(0, 1, 2, 3), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)]
        middle = sum(face, Vector()) / 4
        part(f'tasset-{s}', verts, faces, M['iron'], inside=middle - 0.03 * out)
        rivet(f'tasset-rivet-{s}', face[0].lerp(face[1], 0.5).lerp(middle, 0.3), out)


KNIFE_GRIP = (V(-0.17, -0.07, 0.6), V(-0.2, 0.0, 0.52))
KNIFE = [(0.0, 0.026, 0.02), (0.07, 0.03, 0.006), (0.13, 0.034, 0.02), (0.19, 0.032, 0.004), (0.24, 0.022, 0.012)]
KNIFE_LENGTH = 0.29
KNIFE_SWEEP = V(-0.12, 0.85, -0.5)
KNIFE_THICK = 0.007


def knife():
    with bone('hips'):
        pommel, guard = KNIFE_GRIP
        along = KNIFE_SWEEP.normalized()
        flat_way = V(1, 0, 0) - V(1, 0, 0).dot(along) * along
        flat_way.normalize()
        edge = along.cross(flat_way).normalized()
        if edge.z > 0:
            edge = -edge
        rings = []
        for t, w, notch in KNIFE:
            c = guard + t * along
            rings.append([c + w * edge, c + KNIFE_THICK * flat_way, c - (w * 0.35 + notch) * edge,
                          c - KNIFE_THICK * flat_way])
        verts, faces, _ = loft(rings)
        point = guard + KNIFE_LENGTH * along + 0.012 * edge
        verts.append(point)
        last = 4 * (len(rings) - 1)
        faces += [(last + i, last + (i + 1) % 4, len(verts) - 1) for i in range(4)]
        part('knife', verts, faces, M['iron'], inside=lambda c: guard + (c - guard).dot(along) * along)
        grip_way = (guard - pommel).normalized()
        tube('knife-grip', pommel, guard, [(0, 0.016), (1, 0.014)], M['strap'], n=4, phase=45)
        box('knife-guard', guard, [grip_way, flat_way, grip_way.cross(flat_way)], (0.008, 0.012, 0.03), M['trim'])
        cone('knife-pommel', pommel + 0.01 * grip_way, pommel - 0.02 * grip_way, 0.02, M['trim'], n=4, phase=45)


NOCK = V(0.07, -0.41, 0.8)
AIM_YAW = 60
ELEVATION = 8
CANT = 10
DRAW = 0.38
REST = 0.058
BOW_SCALE = 1.2

STAVE = [
    (0.05, 0.008, 0.033, 0.024),
    (0.1, 0.03, 0.032, 0.0235),
    (0.15, 0.04, 0.03, 0.023),
    (0.24, 0.012, 0.026, 0.02),
    (0.275, -0.016, 0.024, 0.019),
    (0.305, -0.04, 0.022, 0.018),
    (0.33, 0.02, 0.017, 0.014),
]
STRING_AT = STAVE[5]
TIP = (0.34, 0.085)
FERRULE = (0.05, 0.085)


def bow_axes():
    y, e, c = (math.radians(a) for a in (AIM_YAW, ELEVATION, CANT))
    aim = V(math.sin(y) * math.cos(e), -math.cos(y) * math.cos(e), math.sin(e))
    right = aim.cross(V(0, 0, 1)).normalized()
    upright = right.cross(aim)
    up = math.cos(c) * upright + math.sin(c) * right
    return aim, up, aim.cross(up)


def grip():
    aim, up, _ = bow_axes()
    return NOCK + DRAW * aim - REST * up


STRING_END = STRING_AT[1] - STRING_AT[2]


def bow(length=None):
    aim, up, _ = bow_axes()
    with bone('hand_l', follows=lambda p: 'string' if (p - NOCK).length < 0.02 else None):
        stave(length or BOW_SCALE)
    with bone('arrow'):
        point = nocked()
    top = grip() + BOW_SCALE * (STRING_AT[0] * up + STRING_END * aim)
    hold('l', grip(), top, grip() + aim)
    joint('nock', NOCK)
    joint('loose', grip() + REST * up + BOW_SCALE * STRING_END * aim)
    joint('arrow_point', point)


def stave(length):
    aim, up, side = bow_axes()
    middle = grip()

    def at(u, w):
        return middle + length * u * up + BOW_SCALE * w * aim

    stations = [(-u, w, t, hh) for u, w, t, hh in reversed(STAVE)] + list(STAVE)
    centres = [at(u, w) for u, w, _, _ in stations]
    rings = []
    for k, (u, w, t, hh) in enumerate(stations):
        before, after = centres[max(k - 1, 0)], centres[min(k + 1, len(centres) - 1)]
        along = (after - before).normalized()
        normal = side.cross(along).normalized()
        c = centres[k]
        rings.append([c + t * normal, c + hh * side, c - t * normal, c - hh * side])
    verts, faces, bands = loft(rings)
    face_mats = [1 if b == len(STAVE) - 1 else 0 for b in bands]
    for end, (u, w) in ((0, (-TIP[0], TIP[1])), (len(rings) - 1, TIP)):
        verts.append(at(u, w))
        faces += [(end * 4 + i, end * 4 + (i + 1) % 4, len(verts) - 1) for i in range(4)]
        face_mats += [2] * 4
    path = [at(-TIP[0], TIP[1])] + centres + [at(*TIP)]
    part('bow', verts, faces, [M['horn'], M['leather'], M['bone']], face_mats, inside=nearest_on_path(path))

    (u0, w0, t0, h0), (u1, w1, t1, h1) = STAVE[0], STAVE[1]
    for s in (-1, 1):
        along = (at(s * u1, w1) - at(s * u0, w0)).normalized()
        normal = side.cross(along).normalized()
        rings = []
        for u in FERRULE:
            k = (u - u0) / (u1 - u0)
            c = at(s * u, w0 + k * (w1 - w0))
            t, hh = t0 + k * (t1 - t0) + 0.006, h0 + k * (h1 - h0) + 0.006
            rings.append([c + t * normal, c + hh * side, c - t * normal, c - hh * side])
        verts, faces, _ = loft(rings)
        ends = [at(s * u, w0) for u in FERRULE]
        part(f'ferrule-{s}', verts, faces, M['trim'], inside=nearest_on_path(ends))

    u, w, t, _ = STRING_AT
    for name, end in (('upper', at(u, w - t)), ('lower', at(-u, w - t))):
        tube(f'string-{name}', end, NOCK, [(0, 0.006), (1, 0.006)], M['horn'], n=3)


def nocked():
    aim, up, side = bow_axes()
    head = NOCK + (DRAW + 0.12) * aim
    tube('arrow', NOCK - 0.01 * aim, head, [(0, 0.009), (1, 0.009)], M['wood'], n=3)
    ring = [head + 0.026 * side, head + 0.012 * up, head - 0.026 * side, head - 0.012 * up]
    verts = ring + [head + 0.075 * aim, head - 0.02 * aim]
    faces = [(i, (i + 1) % 4, 4) for i in range(4)] + [(i, (i + 1) % 4, 5) for i in range(4)]
    part('arrowhead', verts, faces, M['iron'], inside=head + 0.02 * aim)
    for k, across in enumerate((up, side)):
        a, b = NOCK + 0.02 * aim, NOCK + 0.1 * aim
        verts = [a, b, b + 0.03 * across - 0.01 * aim, a + 0.032 * across, b - 0.03 * across - 0.01 * aim,
                 a - 0.032 * across]
        part(f'feather-{k}', verts, [(0, 1, 2, 3), (0, 5, 4, 1)], M['feathers'])
    return head + 0.075 * aim


UPPER_ARM, FOREARM = 0.27, 0.28
UPPER = [(-0.1, 0.072), (0.4, 0.079), (1.08, 0.058)]
VAMBRACE = [(0.36, 0.068), (1.02, 0.074)]
FIST = [(-0.046, -0.05), (0.03, -0.054), (0.052, -0.02), (0.05, 0.044), (0.016, 0.054), (-0.046, 0.05)]
FIST_HALF = 0.05
CLAW_ROWS = (-0.034, -0.011, 0.012, 0.035)
CLAW = 0.032


def arm(side, shoulder, fist, pole, fist_up):
    reach = (fist - shoulder).normalized()
    wrist_at = fist - 0.05 * reach
    elbow = bend(shoulder, wrist_at, UPPER_ARM, FOREARM, pole)
    wrist = fist - 0.05 * (fist - elbow).normalized()
    s = side[0]
    with bone(f'upper_arm_{s}'):
        tube(f'upper-arm-{side}', shoulder, elbow, UPPER, M['skin'])
    with bone(f'forearm_{s}'):
        tube(f'forearm-{side}', elbow, wrist, [(-0.12, 0.058), (0.42, 0.062)], M['skin'])
        tube(f'vambrace-{side}', elbow, wrist, VAMBRACE, M['iron'], phase=30)
        tube(f'vambrace-band-{side}', elbow, wrist, [(0.4, 0.075), (0.52, 0.076)], M['trim'], phase=30)
        tube(f'vambrace-strap-{side}', elbow, wrist, [(0.76, 0.077), (0.86, 0.078)], M['strap'], phase=30)
    with bone(f'hand_{s}'):
        claw_fist(side, fist, fist_up, fist - elbow)
    joint(f'shoulder_{s}', shoulder)
    joint(f'elbow_{s}', elbow)
    joint(f'wrist_{s}', wrist)
    joint(f'fist_{s}', fist)


def claw_fist(side, fist, grip_way, forearm):
    along = Vector(grip_way).normalized()
    ahead = (forearm - forearm.dot(along) * along).normalized()
    palm = ahead.cross(along)
    if palm.x * fist.x > 0:
        palm = -palm
    rings = [[fist + h * along + a * ahead + p * palm for a, p in FIST] for h in (-FIST_HALF, FIST_HALF)]
    verts, faces, _ = loft(rings)
    faces += [(0, 1, 2, 3, 4, 5), (6, 7, 8, 9, 10, 11)]
    part(f'fist-{side}', verts, faces, M['skin'], inside=fist)
    base = fist - 0.03 * ahead + 0.046 * palm + 0.032 * along
    end = fist + 0.034 * ahead + 0.056 * palm + 0.046 * along
    way = (end - base).normalized()
    box(f'thumb-{side}', base.lerp(end, 0.5), [way, along, palm], ((end - base).length / 2, 0.015, 0.014),
        M['skin'], 0.75)
    hook = (0.5 * ahead + palm).normalized()
    for k, h in enumerate(CLAW_ROWS):
        root = fist + h * along + 0.036 * ahead + 0.044 * palm
        cone(f'claw-{side}-{k}', root, root + CLAW * hook - 0.008 * ahead, 0.009, M['claws'], n=3, phase=90,
             back=None)


def arms():
    aim, up, _ = bow_axes()
    left, right = hunched(V(0.225, 0.04, 0.79)), hunched(V(-0.225, 0.04, 0.79))
    arm('left', left, grip(), (left + grip()) / 2 + V(0.25, 0.05, -0.2), up)
    arm('right', right, NOCK - 0.02 * aim - 0.03 * up, right + V(-0.3, 0.12, 0.05), up)


CLIPS = fit({
    'move': ('run', {'hand': 'l', 'seconds': 0.43, 'heavy': 0.7, 'stride': 0.3, 'lift': 0.25, 'lean': 6.0,
                     'carry': 'steady'}),
    'attack': ('shot', {'drawn': True, 'anchor': 'chin', 'snap': (0.16, -0.04, 0.0), 'point': 35.0, 'gather': 0.3}),
    'cast': ('flurry', {'seconds': 0.7, 'shots': 3, 'every': 3, 'deeper': 0.1, 'snap': (0.14, -0.02, -0.03),
                        'point': 35.0}),
    'stun': ('dazed', {'hand': 'l', 'low': 0.45, 'droop': 0.8}),
    'death': ('knees', {'hand': 'r', 'slump': 0.7}),
}, bow='l', between=True)
BONES = {'string': ('hand_l', 'nock', 'loose'), 'arrow': ('hand_l', 'nock', 'arrow_point')}


def build(helm=None, bow_length=None, standard=None):
    reset()
    make_materials()
    legs()
    before = set(bpy.context.scene.objects)
    jerkin = torso()
    with bone('spine'):
        scrap(jerkin)
        pauldron()
        cowl()
        quiver()
    joint('quiver_mouth', QUIVER_TOP)
    joint('quiver_foot', QUIVER_BOTTOM)
    hunch(new_objects(before))
    head(helm)
    loincloth()
    with bone('hips'):
        tassets()
    knife()
    bow(bow_length)
    arms()
    if standard is not None:
        standard()
    return Rig(bones=BONES, clips=CLIPS)


def main():
    finish('gorbag', rig=build())


if __name__ == '__main__':
    main()
