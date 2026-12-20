import math
from contextlib import nullcontext
from dataclasses import dataclass
from itertools import pairwise

import bpy
from kit import (
    EYES,
    LEATHER,
    V,
    bone,
    loft,
    material,
    nearest_on_polyline,
    part,
    path_rings,
    team_material,
    trim_material,
    wind,
)
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from rig import MOUNT_LEGS, Mount, joint

M = {}
RIGGED = False
HORN = 0x4A4138


def on(name):
    return bone(name) if RIGGED else nullcontext()


def make_materials(coat, points, blaze):
    M.clear()
    M.update(
        team=team_material(),
        coat=material('coat', coat, roughness=0.85),
        horsehair=material('horsehair', points, roughness=0.9),
        hoof=material('hoof', HORN, roughness=0.7),
        leather=material('leather', LEATHER, roughness=0.85),
        trim=trim_material(),
        eyes=material('eyes', EYES, roughness=0.6),
    )
    if blaze is not None:
        M['blaze'] = material('blaze', blaze, roughness=0.9)


class Surface:
    def __init__(self, *objects):
        verts, faces = [], []
        for obj in objects:
            base = len(verts)
            verts += [obj.matrix_world @ v.co for v in obj.data.vertices]
            faces += [[base + i for i in p.vertices] for p in obj.data.polygons]
        self.tree = BVHTree.FromPolygons(verts, faces)

    def onto(self, inside, direction, margin=0.0):
        d = Vector(direction).normalized()
        hit = self.tree.ray_cast(Vector(inside) + 3.0 * d, -d)[0]
        if hit is None:
            raise ValueError(f'nothing under {tuple(inside)} towards {tuple(d)}')
        return hit + margin * d


class Sheet:
    def __init__(self):
        self.verts, self.faces, self.mats = [], [], []

    def add(self, verts, faces, mat=0, inside=None, outward=None):
        verts = [Vector(v) for v in verts]
        if inside is not None or outward is not None:
            faces = wind(verts, faces, inside, outward)
        base = len(self.verts)
        self.verts += verts
        self.faces += [tuple(base + i for i in f) for f in faces]
        self.mats += [mat] * len(faces) if isinstance(mat, int) else list(mat)

    def make(self, name, mats):
        return part(name, self.verts, self.faces, mats, self.mats)


def lock(root, tip, width, out, bulge=0.0, ridge=0.01):
    root, tip, out = Vector(root), Vector(tip), Vector(out).normalized()
    side = out.cross(tip - root).normalized()
    middle = root.lerp(tip, 0.45) + bulge * out
    verts = [root, middle - width * side, middle + ridge * out, middle + width * side, tip]
    return verts, [(0, 1, 2), (0, 2, 3), (1, 4, 2), (2, 4, 3)]


def rows_at(table, x):
    for a, b in pairwise(table):
        if a[0] <= x <= b[0]:
            t = (x - a[0]) / (b[0] - a[0])
            return tuple(p + t * (q - p) for p, q in zip(a, b))
    raise ValueError(f'nothing at {x}')


C8 = math.cos(math.pi / 8)

BODY = [
    (-0.475, 0.70, 0.52, 0.13, 0.7, 0.72),
    (-0.42, 0.775, 0.445, 0.19, 0.62, 0.8),
    (-0.33, 0.815, 0.395, 0.218, 0.5, 0.86),
    (-0.15, 0.79, 0.35, 0.245, 0.85, 1.0),
    (0.06, 0.75, 0.36, 0.255, 1.0, 1.0),
    (0.22, 0.765, 0.4, 0.258, 1.0, 0.9),
    (0.35, 0.785, 0.44, 0.262, 1.0, 0.78),
    (0.45, 0.755, 0.48, 0.228, 0.9, 0.7),
    (0.505, 0.7, 0.54, 0.145, 0.7, 0.7),
]
BREAST, BUTTOCKS = V(0, -0.505, 0.615), V(0, 0.53, 0.625)
SPINE = [(-0.48, 0.0), (-0.33, 0.014), (-0.2, 0.0), (0.3, 0.0), (0.4, -0.012), (0.51, -0.006)]
BARREL = (90, 58, 24, -12, -50, -90)
N_BARREL = 2 * len(BARREL) - 2


def body_row(y):
    return rows_at(BODY, y)


def body_ring(y, top, bottom, half, k_top=1.0, k_bottom=1.0, grow=0.0):
    cz = (top + bottom) / 2
    rz = (top - bottom) / 2 / C8 + grow
    rx = half / C8 + grow
    ring = []
    for i in range(8):
        a = math.radians(22.5 + 45 * i)
        s = math.sin(a)
        k = k_top if s > 0.7 else k_bottom if s < -0.7 else 1.0
        ring.append(V(k * rx * math.cos(a), y, cz + rz * s))
    return ring


def spine(y):
    return rows_at(SPINE, min(max(y, SPINE[0][0]), SPINE[-1][0]))[1]


def barrel_ring(y, top, bottom, half, k_top=1.0, k_bottom=1.0, grow=0.0):
    cz, rz = (top + bottom) / 2, (top - bottom) / 2 + grow
    rx = half / max(math.cos(math.radians(a)) for a in BARREL) + grow
    side = []
    for a in BARREL:
        s = math.sin(math.radians(a))
        k = k_top if s > 0.6 else k_bottom if s < -0.6 else 1.0
        side.append((k * rx * math.cos(math.radians(a)), cz + rz * s))
    lift = spine(y)
    ring = [V(0, y, side[0][1] + lift)] + [V(x, y, z) for x, z in side[1:-1]] + [V(0, y, side[-1][1])]
    return ring + [V(-p.x, y, p.z) for p in reversed(ring[1:-1])]


def horse_body():
    rings = [barrel_ring(*row) for row in BODY]
    verts, faces, _ = loft(rings)
    front, back, last = len(verts), len(verts) + 1, (len(rings) - 1) * N_BARREL
    verts += [BREAST, BUTTOCKS]
    faces += [(i, (i + 1) % N_BARREL, front) for i in range(N_BARREL)]
    faces += [(last + i, last + (i + 1) % N_BARREL, back) for i in range(N_BARREL)]
    return part('horse-body', verts, faces, M['coat'], inside=lambda c: V(0, min(max(c.y, -0.44), 0.46), 0.61))


NECK = [
    ((-0.18, 0.81), (-0.43, 0.53), 0.15),
    ((-0.37, 1.0), (-0.57, 0.72), 0.12),
    ((-0.50, 1.12), (-0.66, 0.88), 0.10),
    ((-0.57, 1.18), (-0.71, 0.98), 0.09),
]
THROAT = [
    ((-0.2, 0.83), (-0.44, 0.53), 0.152, 0.0),
    ((-0.3, 0.945), (-0.52, 0.635), 0.138, 0.012),
    ((-0.4, 1.04), (-0.6, 0.76), 0.118, 0.014),
    ((-0.5, 1.125), (-0.66, 0.88), 0.098, 0.006),
    ((-0.575, 1.18), (-0.715, 0.98), 0.088, 0.0),
]
CREST_SIDES = ((0.42, 0.1), (0.92, 0.36), (0.78, 0.72))


def neck_ring(crest, throat, half):
    c, t = V(0, *crest), V(0, *throat)
    upper, lower = c.lerp(t, 0.3), c.lerp(t, 0.72)
    side = V(1, 0, 0)
    return [c, upper + 0.9 * half * side, lower + 0.8 * half * side, t, lower - 0.8 * half * side,
            upper - 0.9 * half * side]


def throat_ring(crest, throat, half, arch, grow=0.0):
    c, t = V(0, *crest), V(0, *throat)
    out = (c - t).normalized()
    c = c + (arch + grow) * out
    t = t - grow * out
    sides = [c.lerp(t, down) + (w * half + grow) * V(1, 0, 0) for w, down in CREST_SIDES]
    return [c] + sides + [t] + [V(-p.x, p.y, p.z) for p in reversed(sides)]


def neck():
    rings = [throat_ring(*row) for row in THROAT]
    verts, faces, _ = loft(rings)
    axis = [(V(0, *c) + V(0, *t)) / 2 for c, t, _, _ in THROAT]
    return part('horse-neck', verts, faces, M['coat'], inside=nearest_on_polyline(axis))


HEAD_START, HEAD_END = V(0, -0.62, 1.10), V(0, -0.875, 0.81)
HEAD = [
    (0.0, 0.085, 0.11, 0.085, 0.08),
    (0.3, 0.08, 0.125, 0.092, 0.085),
    (0.72, 0.062, 0.07, 0.066, 0.062),
    (1.0, 0.058, 0.06, 0.068, 0.064),
]
DOWN_FACE = (HEAD_END - HEAD_START).normalized()
UP_FACE = DOWN_FACE.cross(V(1, 0, 0))

SKULL = [
    (-0.04, 0.06, 0.09, 0.062, 0.076, 0.07, 0.036),
    (0.13, 0.083, 0.132, 0.094, 0.1, 0.096, 0.052),
    (0.31, 0.084, 0.114, 0.088, 0.09, 0.078, 0.04),
    (0.52, 0.07, 0.08, 0.068, 0.066, 0.054, 0.026),
    (0.73, 0.062, 0.07, 0.061, 0.06, 0.05, 0.024),
    (0.9, 0.068, 0.072, 0.07, 0.073, 0.06, 0.03),
    (1.0, 0.046, 0.06, 0.05, 0.062, 0.052, 0.032),
]
SKULL_LEVELS = (1.0, 0.52, -0.06, -0.62, -0.97, -1.0)
N_SKULL = 2 * len(SKULL_LEVELS) - 2
NOSE_TIP = HEAD_END + 0.028 * DOWN_FACE - 0.018 * UP_FACE


def head_row(t):
    for a, b in pairwise(HEAD):
        if a[0] <= t <= b[0]:
            f = (t - a[0]) / (b[0] - a[0])
            return tuple(p + f * (q - p) for p, q in zip(a, b))
    raise ValueError(f'no head at t = {t}')


def head_ring(t, above, below, brow, cheek, grow=0.0):
    p = HEAD_START.lerp(HEAD_END, t)
    above, below, brow, cheek = above + grow, below + grow, brow + grow, cheek + grow
    side = V(1, 0, 0)
    upper, lower = p + 0.35 * above * UP_FACE, p - 0.45 * below * UP_FACE
    return [p + above * UP_FACE, upper + brow * side, lower + cheek * side, p - below * UP_FACE,
            lower - cheek * side, upper - brow * side]


def skull_ring(t, above, below, *widths, grow=0.0):
    p = HEAD_START.lerp(HEAD_END, t)
    half = []
    for w, level in zip((0.0, *widths, 0.0), SKULL_LEVELS):
        up = level * (above if level > 0 else below) + math.copysign(grow, level)
        half.append(p + up * UP_FACE + (w + grow if w else 0.0) * V(1, 0, 0))
    return half + [V(-q.x, q.y, q.z) for q in reversed(half[1:-1])]


def skull_at(t, grow=0.0):
    return skull_ring(*rows_at(SKULL, t), grow=grow)


def on_face(a, b, c, d, u, v, lift):
    p = a.lerp(b, u).lerp(d.lerp(c, u), v)
    normal = (b - a).cross(d - a).normalized()
    return p + lift * normal


def horse_head(blaze):
    rings = [skull_ring(*row) for row in SKULL]
    verts, faces, _ = loft(rings)
    last = (len(rings) - 1) * N_SKULL
    verts.append(NOSE_TIP)
    faces += [(last + i, last + (i + 1) % N_SKULL, len(verts) - 1) for i in range(N_SKULL)]
    faces = wind(verts, faces, inside=nearest_on_polyline([HEAD_START - 0.1 * DOWN_FACE, NOSE_TIP]))
    skull = Sheet()
    skull.add(verts, faces, 0)
    for s in (-1, 1):
        a, b = skull_at(0.87), skull_at(0.985)
        i, j = (1, 2) if s > 0 else (N_SKULL - 1, N_SKULL - 2)
        nostril = [a[i].lerp(a[j], 0.25), b[i].lerp(b[j], 0.1), b[i].lerp(b[j], 0.6), a[i].lerp(a[j], 0.85)]
        out = (nostril[2] - nostril[0]).cross(nostril[1] - nostril[3])
        out = out if out.x * s > 0 else -out
        skull.add([p + 0.003 * out.normalized() for p in nostril], [(0, 1, 2, 3)], 1, outward=out)
    head = skull.make('horse-head', [M['coat'], M['eyes']])

    poll = V(0, *NECK[-1][0])
    for s in (-1, 1):
        ear(s, poll + V(s * 0.05, -0.022, -0.012))

    for s in (-1, 1):
        a, b = skull_at(0.13), skull_at(0.31)
        i, j = (1, 2) if s > 0 else (N_SKULL - 1, N_SKULL - 2)
        corners = [on_face(a[i], a[j], b[j], b[i], u, v, 0.0) for u, v in ((0.1, 0.5), (0.45, 0.18), (0.8, 0.48),
                                                                           (0.42, 0.72))]
        out = (corners[2] - corners[0]).cross(corners[3] - corners[1])
        out = out if out.x * s > 0 else -out
        part(f'horse-eye-{s}', [p + 0.004 * out.normalized() for p in corners], [(0, 1, 2, 3)], M['eyes'],
             outward=out)

    if blaze:
        widths = [(0.13, 0.5), (0.31, 0.32), (0.52, 0.2), (0.73, 0.18), (0.9, 0.3), (1.0, 0.42)]
        rows = []
        for t, f in widths:
            ring = skull_at(t, grow=0.004)
            rows.append([ring[0].lerp(ring[-1], f), ring[0], ring[0].lerp(ring[1], f)])
        verts, faces, _ = loft(rows, closed=False)
        part('horse-blaze', verts, faces, M['blaze'], inside=nearest_on_polyline([HEAD_START, HEAD_END]))
    bridle()
    return head


EAR = [(0.0, 1.0), (0.55, 1.25), (1.0, 0.0)]


def ear(s, root):
    rise = V(s * 0.2, -0.22, 1).normalized()
    ahead = V(-s * 0.35, -1, 0.15).normalized()
    out = rise.cross(ahead).normalized() * s
    if out.x * s < 0:
        out = -out
    base = [0.034 * ahead, 0.03 * out - 0.004 * ahead, -0.03 * ahead, -0.024 * out]
    rings = [[root + h * 0.15 * rise + w * p for p in base] for h, w in EAR[:2]]
    tip = root + 0.15 * rise + 0.01 * ahead
    verts = rings[0] + rings[1] + [tip]
    faces = [(i, (i + 1) % 4, 4 + (i + 1) % 4, 4 + i) for i in range(4)] + [(4 + i, 4 + (i + 1) % 4, 8)
                                                                             for i in range(4)]
    mats = [1, 0, 0, 0, 1, 0, 0, 0]
    part(f'horse-ear-{s}', verts, faces, [M['coat'], M['horsehair']], mats,
         inside=root + 0.06 * rise)


BIT = 0.012


def bridle():
    band = [skull_at(t, grow=0.006) for t in (0.64, 0.72)]
    keep = [N_SKULL - 4, N_SKULL - 3, N_SKULL - 2, N_SKULL - 1, 0, 1, 2, 3, 4]
    rows = [[ring[i] for i in keep] for ring in band]
    verts, faces, _ = loft(rows, closed=False)
    noseband = Sheet()
    noseband.add(verts, faces, 0, inside=nearest_on_polyline([HEAD_START, HEAD_END]))
    for k, i in enumerate((4, 2)):
        centre = head_ring(0.86, 0.0, 0.04, 0.0, 0.062)[i]
        out = V(1 if k else -1, 0, 0)
        disc = [centre + out * 0.01 + BIT * (math.cos(a) * DOWN_FACE + math.sin(a) * UP_FACE)
                for a in (math.tau * n / 6 for n in range(6))]
        noseband.add(disc, [(0, 1, 2, 3, 4, 5)], 1, outward=out)
    noseband.make('horse-noseband', [M['leather'], M['trim']])

    for s in (-1, 1):
        i, j = (2, 3) if s > 0 else (N_SKULL - 2, N_SKULL - 3)
        h, k = (1, 2) if s > 0 else (N_SKULL - 1, N_SKULL - 2)
        low = skull_at(0.68, grow=0.007)
        mid = skull_at(0.36, grow=0.007)
        high = skull_at(0.05, grow=0.007)
        path = [low[i].lerp(low[j], 0.15), mid[h].lerp(mid[k], 0.55), high[h].lerp(high[k], 0.2)]
        crown = V(s * 0.07, -0.585, 1.17)
        path.append(crown)
        strap = Sheet()
        for p, q in pairwise(path):
            along = (q - p).normalized()
            across = V(s, 0, 0).cross(along).normalized() * 0.016
            strap.add([p - across, p + across, q + across, q - across], [(0, 1, 2, 3)], 0, outward=V(s, 0, 0.3))
        strap.make(f'horse-cheekpiece-{s}', [M['leather']])

    ring = skull_at(0.06, grow=0.009)
    lower = [ring[2].lerp(ring[1], 0.3), ring[1], ring[0], ring[-1], ring[-2].lerp(ring[-1], 0.3)]
    upper = [p - 0.026 * DOWN_FACE for p in lower]
    verts, faces, _ = loft([lower, upper], closed=False)
    part('horse-browband', verts, faces, M['trim'], inside=nearest_on_polyline([HEAD_START, HEAD_END]))


TURN_FROM, TURN_TO = -0.32, -0.62


def turned(p, turn):
    f = min(max((TURN_FROM - p.y) / (TURN_FROM - TURN_TO), 0.0), 1.0)
    a = math.radians(turn) * f
    x, y = p.x, p.y - TURN_FROM
    return V(x * math.cos(a) - y * math.sin(a), TURN_FROM + x * math.sin(a) + y * math.cos(a), p.z)


def turn_head(objects, turn):
    for obj in objects:
        for v in obj.data.vertices:
            v.co = turned(v.co, turn)


MANE = [(0.0, 0.05, 0.1), (0.14, 0.075, 0.17), (0.29, 0.07, 0.115), (0.44, 0.08, 0.19), (0.59, 0.07, 0.12),
        (0.74, 0.065, 0.17), (0.88, 0.05, 0.1), (1.0, 0.03, 0.06)]
MANE_END = V(0, -0.27, 0.845)
MANE_LOCKS = [(0.2, 0.2), (0.5, 0.22), (0.8, 0.18)]


def crest_line():
    points = [V(0, *c) + 0.012 * V(0, 0, 1) for c, _, _, _ in reversed(THROAT)]
    points[-1] = MANE_END
    lengths = [0.0]
    for a, b in pairwise(points):
        lengths.append(lengths[-1] + (b - a).length)

    def at(u):
        d = u * lengths[-1]
        for (a, b), (la, lb) in zip(pairwise(points), pairwise(lengths)):
            if d <= lb + 1e-9:
                return a.lerp(b, (d - la) / (lb - la))
        return points[-1]

    return at


def mane(surface):
    crest = crest_line()
    rows = []
    for u, tuft, drop in MANE:
        c = crest(u)
        along = (crest(min(u + 0.02, 1.0)) - crest(max(u - 0.02, 0.0))).normalized()
        up = V(1, 0, 0).cross(along)
        up = up if up.z > 0 else -up
        root = c + 0.022 * V(1, 0, 0) - 0.012 * up
        top = c + tuft * up - 0.012 * V(1, 0, 0)
        shoulder = surface.onto(c - 0.03 * V(0, 0, 1), V(-1, 0, 0.25), 0.022)
        hem = surface.onto(c - drop * V(0, 0, 1) + 0.03 * V(0, 1, 0) * (u - 0.5), V(-1, 0, 0), 0.014)
        rows.append([root, top, shoulder, hem])
    verts, faces, _ = loft(rows, closed=False)
    hair = Sheet()
    hair.add(verts, faces, 0, inside=lambda c: V(0.03, c.y, c.z - 0.06))
    for u, length in MANE_LOCKS:
        c = crest(u)
        root = surface.onto(c - 0.05 * V(0, 0, 1), V(-1, 0, 0), 0.02)
        tip = surface.onto(c - length * V(0, 0, 1) + V(0, 0.03, 0), V(-1, 0, 0), 0.016)
        verts, faces = lock(root, tip, 0.022, V(-1, 0, 0.1), bulge=0.012)
        hair.add(verts, faces, 0, outward=V(-1, 0, 0))
    hair.make('horse-mane', [M['horsehair']])

    poll = crest(0.0) + V(0, -0.006, 0.01)
    forelock = Sheet()
    for x, t, width in ((-0.022, 0.22, 0.02), (0.0, 0.27, 0.024), (0.024, 0.2, 0.019)):
        root = poll + V(x, -0.02, 0.0)
        tip = skull_at(t, grow=0.012)[0] + V(x * 1.4, 0, 0)
        verts, faces = lock(root, tip, width, UP_FACE, bulge=0.016)
        forelock.add(verts, faces, 0, outward=UP_FACE)
    with on('mount_head'):
        forelock.make('horse-forelock', [M['horsehair']])


FORE = [V(0, -0.30, 0.49), V(0, -0.305, 0.25), V(0, -0.31, 0.095), V(0, -0.33, 0.045), V(0, -0.34, 0.0)]
FORE_RAISED = [V(0, -0.28, 0.47), V(0, -0.47, 0.36), V(0, -0.425, 0.215), V(0, -0.39, 0.18),
               V(0, -0.355, 0.165)]
HIND = [V(0, 0.30, 0.55), V(0, 0.41, 0.25), V(0, 0.385, 0.095), V(0, 0.36, 0.045), V(0, 0.35, 0.0)]
FORE_RADII = [(0.085, 0.095), (0.054, 0.058), (0.05, 0.052), (0.044, 0.046), (0.058, 0.064)]
HIND_RADII = [(0.10, 0.125), (0.054, 0.066), (0.05, 0.052), (0.044, 0.046), (0.058, 0.064)]
LEG_BANDS = [0, 1, 1, 1]

KNEE_OVERLAP, FETLOCK_OVERLAP = 0.032, 0.026

TUCK = 0.84
FETLOCK = (0.046, 0.056, -0.006, 0.0)
HOOF = [
    ((2, 0.0, 0.0), *FETLOCK),
    ((3, 0.0, 0.0), 0.04, 0.043, 0.004, 0.0),
    ((4, 0.0, 0.0), 0.056, 0.064, 0.0, 0.0),
]
FORE_SHAPE = [
    ('upper', [((0, 0.0, 0.0), 0.086, 0.104, 0.0, 0.0), ((1, 0.0, 0.0), 0.053, 0.056, 0.003, 0.0),
               ((1, 0.0, KNEE_OVERLAP), 0.053 * TUCK, 0.056 * TUCK, 0.0, 0.0)], [0, 0]),
    ('lower', [((1, 0.0, -KNEE_OVERLAP), 0.0548, 0.0592, 0.0, 0.0), ((1, 0.0, 0.0), 0.053, 0.056, 0.003, 0.0),
               ((1, 0.5, 0.0), 0.035, 0.044, 0.0, 0.004), ((2, 0.0, 0.0), *FETLOCK),
               ((2, 0.0, FETLOCK_OVERLAP), 0.04, 0.046, -0.004, 0.0)], [0, 1, 1, 1]),
    ('foot', HOOF, [1, 2]),
]
HIND_SHAPE = [
    ('upper', [((0, 0.0, 0.0), 0.1, 0.128, 0.0, 0.0), ((0, 0.5, 0.0), 0.07, 0.086, 0.0, 0.008),
               ((1, 0.0, 0.0), 0.05, 0.06, 0.0, 0.018), ((1, 0.0, KNEE_OVERLAP), 0.042, 0.05, 0.0, 0.006)],
     [0, 0, 0]),
    ('lower', [((1, 0.0, 0.0), 0.05, 0.06, 0.0, 0.018), ((1, 0.45, 0.0), 0.035, 0.046, 0.0, 0.004),
               ((2, 0.0, 0.0), *FETLOCK), ((2, 0.0, FETLOCK_OVERLAP), 0.04, 0.046, -0.004, 0.0)], [1, 1, 1]),
    ('foot', HOOF, [1, 2]),
]


def beyond(ring, before, points, i, j, distance):
    t = distance / (points[j] - points[i]).length
    return [p + t * (p - q) for p, q in zip(ring, before)]


def jointed_leg(name, leg, points, rings, mats, band_mats):
    kind, side = leg.split('_')
    last = len(points) - 1
    pieces = [
        ('upper', [rings[0], beyond(rings[1], rings[0], points, 0, 1, KNEE_OVERLAP)], points[:2], 0),
        ('lower', [beyond(rings[1], rings[2], points, 2, 1, KNEE_OVERLAP),
                   beyond(rings[2], rings[1], points, 1, 2, FETLOCK_OVERLAP)], points[1:3], 1),
        ('foot', [beyond(rings[2], rings[3], points, 3, 2, FETLOCK_OVERLAP)] + rings[3:], points[2:], 2),
    ]
    bones = []
    for piece, piece_rings, through, first in pieces:
        verts, faces, bands = loft(piece_rings)
        faces = wind(verts, faces, inside=nearest_on_polyline(through))
        bones.append(f'mount_{kind}_{piece}_{side}')
        with bone(bones[-1]):
            part(f'{name}-{piece}', verts, faces, mats, [band_mats[first + b] for b in bands])
    for where, point in zip(('top', 'knee', 'fetlock', 'toe'), (points[0], points[1], points[2], points[last])):
        joint(f'mount_{leg}_{where}', point)
    return tuple(bones)


def leg_ring(centre, axis, across, deep, ahead=0.0, heel=0.0):
    axis = axis.normalized()
    a = (V(1, 0, 0) - axis.x * axis).normalized()
    d = axis.cross(a)
    centre = centre + ahead * d
    ring = []
    for i in range(6):
        t = math.radians(30 + 60 * i)
        ring.append(centre + across * math.cos(t) * a + (deep * math.sin(t) - (heel if i == 4 else 0.0)) * d)
    return ring


def leg_axis(points, i, piece_axis):
    if 0 < i < len(points) - 1:
        return (points[i] - points[i - 1]).normalized() + (points[i + 1] - points[i]).normalized()
    return piece_axis


def leg_pieces(points, shape, level):
    pieces = []
    for piece, stations, band_mats in shape:
        first = stations[0][0][0]
        axis = (points[-1] if piece == 'foot' else points[first + 1]) - points[first]
        rings = []
        for k, ((i, f, extend), across, deep, ahead, heel) in enumerate(stations):
            centre = points[i].lerp(points[min(i + 1, len(points) - 1)], f) + extend * axis.normalized()
            way = leg_axis(points, i, axis) if f == 0.0 and extend == 0.0 else axis
            if piece == 'foot' and k == len(stations) - 1:
                way = V(0, 0, -1) if level else points[-1] - points[-2]
            rings.append(leg_ring(centre, way, across, deep, ahead, heel))
        verts, faces, bands = loft(rings)
        mats = [band_mats[b] for b in bands]
        through = [rings[0][0].lerp(rings[0][3], 0.5), rings[-1][0].lerp(rings[-1][3], 0.5)]
        faces = wind(verts, faces, inside=nearest_on_polyline(through))
        if piece == 'foot':
            faces += wind(verts, [tuple(range(len(verts) - 6, len(verts)))], outward=way)
            mats.append(band_mats[-1])
        pieces.append((piece, verts, faces, mats))
    return pieces


def leg_mats():
    return [M['coat'], M['horsehair'], M['hoof']]


def horse_leg(name, leg, points, shape):
    kind, side = leg.split('_')
    bones = []
    for piece, verts, faces, mats in leg_pieces(points, shape, True):
        bones.append(f'mount_{kind}_{piece}_{side}')
        with bone(bones[-1]):
            part(f'{name}-{piece}', verts, faces, leg_mats(), mats)
    for where, point in zip(('top', 'knee', 'fetlock', 'toe'), (points[0], points[1], points[2], points[-1])):
        joint(f'mount_{leg}_{where}', point)
    return tuple(bones)


def leg_joints(kind, s):
    if kind == 'hind':
        return [j + V(s * 0.14, 0.03 if s > 0 else 0, 0) for j in HIND]
    return [j + V(s * 0.13, 0, 0) for j in FORE]


def legs(raised):
    for s in (-1, 1):
        for kind in ('hind', 'fore'):
            points = leg_joints(kind, s)
            lifted = kind == 'fore' and raised == ('left' if s > 0 else 'right')
            if lifted:
                points = [j + V(s * 0.13, 0, 0) for j in FORE_RAISED]
            whole = Sheet()
            for _, verts, faces, mats in leg_pieces(points, FORE_SHAPE if kind == 'fore' else HIND_SHAPE,
                                                     not lifted):
                whole.add(verts, faces, mats)
            whole.make(f'horse-{kind}-{s}', leg_mats())


def standing_legs():
    chains = {}
    for s in (-1, 1):
        side = 'l' if s > 0 else 'r'
        for kind, shape in (('hind', HIND_SHAPE), ('fore', FORE_SHAPE)):
            chains[f'{kind}_{side}'] = horse_leg(f'horse-{kind}-{side}', f'{kind}_{side}', leg_joints(kind, s), shape)
    return chains


TAIL = [V(0, 0.46, 0.72), V(0, 0.56, 0.755), V(0.01, 0.655, 0.67), V(0.02, 0.705, 0.5), V(0.03, 0.715, 0.32)]
TAIL_RADII = [(0.04, 0.035), (0.06, 0.045), (0.08, 0.05), (0.085, 0.05), (0.07, 0.042)]
TAIL_TIPS = [0.12, 0.08, 0.13, 0.1, 0.07]
N_TAIL = len(TAIL_TIPS)
TAIL_LOCKS = [(2, -1, 0.3), (3, 1, 0.26)]


def tail():
    rings = path_rings(TAIL, TAIL_RADII, N_TAIL, 90, V(1, 0, 0))
    last = rings[-1]
    centre = sum(last, Vector()) / N_TAIL
    tips = [centre.lerp(p, 0.62) - V(0, 0, drop) for p, drop in zip(last, TAIL_TIPS)]
    rings.append(tips)
    verts, faces, _ = loft(rings)
    end = len(verts)
    verts.append(centre - V(0, 0, 0.06))
    first = (len(rings) - 1) * N_TAIL
    faces += [(first + i, first + (i + 1) % N_TAIL, end) for i in range(N_TAIL)]
    hair = Sheet()
    hair.add(verts, faces, 0, inside=nearest_on_polyline(TAIL + [TAIL_END]))
    for k, s, length in TAIL_LOCKS:
        root = TAIL[k] + V(s * 0.055, 0.02, 0.0)
        tip = root + V(s * 0.01, -0.01, -length)
        verts, faces = lock(root, tip, 0.024, V(s, 0.4, 0), bulge=0.01)
        hair.add(verts, faces, 0, outward=V(s, 0.4, 0))
    hair.make('horse-tail', [M['horsehair']])


def dorsal_stripe():
    rows = []
    for y in (0.22, 0.35, 0.45):
        ring = barrel_ring(*body_row(y), grow=0.003)
        rows.append([ring[-1].lerp(ring[0], 0.62), ring[0], ring[1].lerp(ring[0], 0.62)])
    verts, faces, _ = loft(rows, closed=False)
    part('horse-stripe', verts, faces, M['horsehair'], outward=V(0, 0, 1))


CLOTH = 0.016
CLOTH_ROWS = [(-0.2, 0.095), (-0.04, 0.115), (0.12, 0.13), (0.29, 0.16)]
CLOTH_HEM = 0.026
OVER = (N_BARREL - 3, N_BARREL - 2, N_BARREL - 1, 0, 1, 2, 3)


def saddle_cloth():
    rows = []
    for y, drop in CLOTH_ROWS:
        ring = barrel_ring(*body_row(y), grow=CLOTH)
        across = [ring[i] for i in OVER]
        left, right = across[0], across[-1]
        hems = [p - V(0, 0, drop) + V(math.copysign(0.004, p.x), 0, 0) for p in (left, right)]
        rows.append([hems[0], hems[0] + V(0, 0, CLOTH_HEM)] + across + [hems[1] + V(0, 0, CLOTH_HEM), hems[1]])
    rows[0] = [p + V(0, -0.012, 0) if k in (0, 1, len(rows[0]) - 2, len(rows[0]) - 1) else p
               for k, p in enumerate(rows[0])]
    verts, faces, _ = loft(rows, closed=False)
    width = len(rows[0])
    mats = [1 if k % (width - 1) in (0, width - 2) else 0 for k in range(len(faces))]
    part('horse-cloth', verts, faces, [M['team'], M['leather']], mats, inside=lambda c: V(0, c.y, 0.58))


CAPARISON = [(-0.22, 0.34), (-0.02, 0.3), (0.2, 0.3), (0.43, 0.34)]
FLARE = 0.025
DAGS = [0.08, 0.055, 0.09]


def caparison():
    rows = []
    for y, hem in CAPARISON:
        ring = barrel_ring(*body_row(y), grow=CLOTH)
        across = [ring[i] for i in OVER]
        left, right = across[0], across[-1]
        rows.append([V(left.x - FLARE, y, hem)] + across + [V(right.x + FLARE, y, hem)])
    for i in (0, -1):
        rows[0][i] += V(0, -0.07, 0)
        rows[-1][i] += V(0, 0.04, 0)
    verts, faces, _ = loft(rows, closed=False)
    width = len(rows[0])
    for r in range(len(rows) - 1):
        for i in (0, width - 1):
            a, b = r * width + i, (r + 1) * width + i
            verts.append((verts[a] + verts[b]) / 2 - V(0, 0, DAGS[r]))
            faces.append((a, b, len(verts) - 1))
    part('horse-caparison', verts, faces, M['team'], inside=lambda c: V(0, c.y, 0.58))


def breast_strap(surface):
    centre, steps, half = V(0, -0.3, 0), 12, 0.032
    upper, lower = [], []
    for k in range(steps + 1):
        a = math.radians(10 - 200 * k / steps)
        z = 0.605 + 0.095 * math.cos(a) ** 2
        reach = 0.0
        for da in (-100 / steps, 0, 100 / steps):
            out = V(math.cos(a + math.radians(da)), math.sin(a + math.radians(da)), 0)
            for dz in (-half, 0, half):
                hit = surface.onto(centre + V(0, 0, z + dz), out)
                reach = max(reach, (hit - centre - V(0, 0, hit.z)).length)
        out = V(math.cos(a), math.sin(a), 0)
        upper.append(centre + (reach + 0.016) * out + V(0, 0, z + half))
        lower.append(centre + (reach + 0.016) * out + V(0, 0, z - half))
    verts, faces, _ = loft([lower, upper], closed=False)
    part('horse-strap', verts, faces, M['team'], inside=V(0, -0.3, 0.6))
    front = (lower[steps // 2] + upper[steps // 2]) / 2
    boss = [front + 0.024 * (math.cos(a) * V(1, 0, 0) + math.sin(a) * V(0, 0, 1)) for a in
            (math.tau * n / 6 for n in range(6))]
    verts = boss + [front + V(0, -0.016, 0)]
    part('horse-boss', verts, [(i, (i + 1) % 6, 6) for i in range(6)], M['trim'], inside=front + V(0, 0.01, 0))


SEAT_Y = 0.04
STIRRUPS = (V(-0.31, -0.025, 0.43), V(0.31, -0.025, 0.43))


@dataclass
class Horse:
    seat: Vector
    stirrups: tuple[Vector, Vector]
    bits: tuple[Vector, Vector]
    turn: float
    rig: Mount | None = None
    scale: float = 1.0

    @property
    def saddle_height(self) -> float:
        return self.seat.z

    def turned(self, point) -> Vector:
        if self.scale == 1.0:
            return turned(Vector(point), self.turn)
        return self.scale * turned(Vector(point), self.turn)


TACK = ('saddle-cloth', 'caparison')
RAISED = ('left', 'right', None)

MOUNT_BONES = {
    'mount_body': ('root', 'mount_middle', 'mount_breast'),
    'mount_neck': ('mount_body', 'mount_neck_root', 'mount_poll'),
    'mount_head': ('mount_neck', 'mount_poll', 'mount_muzzle'),
    'mount_tail': ('mount_body', 'mount_dock', 'mount_tail_end'),
}
MIDDLE, BREAST_POINT = V(0, 0.0, 0.6), V(0, -0.45, 0.62)
NECK_ROOT, POLL = V(0, -0.31, 0.68), V(0, -0.6, 1.12)
DOCK, TAIL_END = V(0, 0.46, 0.72), V(0.025, 0.69, 0.16)
BENDS = {'fore_l': V(0, -1, 0), 'fore_r': V(0, -1, 0), 'hind_l': V(0, 1, 0), 'hind_r': V(0, 1, 0)}


def mount_rig(chains, bones=MOUNT_BONES, bends=BENDS, raised=None, free=()):
    out = dict(bones)
    for leg in MOUNT_LEGS:
        upper, lower, foot = chains[leg]
        out[upper] = ('mount_body', f'mount_{leg}_top', f'mount_{leg}_knee')
        out[lower] = (upper, f'mount_{leg}_knee', f'mount_{leg}_fetlock')
        out[foot] = (lower, f'mount_{leg}_fetlock', f'mount_{leg}_toe')
    return Mount(out, {leg: chains[leg] for leg in MOUNT_LEGS}, bends, raised=raised, free=free)


def horse(coat, points, blaze=None, stripe=False, tack='saddle-cloth', raised='left', turn=20, rigged=False,
          scale=1.0):
    global RIGGED
    made = set(bpy.context.scene.objects)
    if tack not in TACK or raised not in RAISED:
        raise ValueError(f'tack is one of {TACK} and raised one of {RAISED}: not {tack!r}, {raised!r}')
    RIGGED = rigged
    make_materials(coat, points, blaze)
    with on('mount_body'):
        body = horse_body()
    before = set(bpy.context.scene.objects)
    with on('mount_neck'):
        throat = neck()
    with on('mount_head'):
        horse_head(blaze is not None)
    with on('mount_neck'):
        mane(Surface(throat, body))
    if rigged:
        joint('mount_neck_root', NECK_ROOT)
        joint('mount_poll', POLL)
        joint('mount_muzzle', HEAD_END)
    turn_head(set(bpy.context.scene.objects) - before, turn)
    chains = standing_legs() if rigged else legs(raised)
    with on('mount_tail'):
        tail()
    with on('mount_body'):
        if stripe:
            dorsal_stripe()
        if tack == 'caparison':
            caparison()
        else:
            saddle_cloth()
        breast_strap(Surface(body, throat))
    mount = None
    if rigged:
        for name, point in (('mount_middle', MIDDLE), ('mount_breast', BREAST_POINT), ('mount_dock', DOCK),
                            ('mount_tail_end', TAIL_END)):
            joint(name, point)
        mount = mount_rig(chains, raised={'left': 'fore_l', 'right': 'fore_r', None: None}[raised])
    RIGGED = False

    top = body_ring(*body_row(SEAT_Y), grow=CLOTH)
    bits = tuple(turned(head_ring(0.86, 0.0, 0.04, 0.0, 0.062)[i], turn) for i in (4, 2))
    if scale == 1.0:
        return Horse(seat=(top[1] + top[2]) / 2, stirrups=STIRRUPS, bits=bits, turn=turn, rig=mount)
    sized = Matrix.Scale(scale, 4)
    for obj in set(bpy.context.scene.objects) - made:
        obj.data.transform(sized)
    return Horse(seat=scale * (top[1] + top[2]) / 2, stirrups=tuple(scale * p for p in STIRRUPS),
                 bits=tuple(scale * p for p in bits), turn=turn, rig=mount, scale=scale)
