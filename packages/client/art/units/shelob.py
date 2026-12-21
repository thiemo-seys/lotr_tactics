import math
import os
import sys

from mathutils import Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from clips import EASES, HEX_SPACING, Keys, degrees_of, wave
from footwork import stride_length
from kit import (
    LARGE_BUDGET,
    V,
    bone,
    cone,
    finish,
    loft,
    material,
    mirror,
    nearest_on_polyline,
    part,
    reset,
    team_material,
    trim_material,
    wind,
)
from rig import FPS, Clip, Rig, aligning, joint, turn_of, two_bone

CHITIN = 0x1E1915
LEG = 0x2B231D
KNOB = 0x3C3128
HIDE = 0x151210
LIVID = 0x5C5849
FANG = 0x9E8F72
STING = 0x342920
EYE = 0xE2EBA8
EYE_GLOW = 0xB5C85A

M = {}


def make_materials():
    M.update(
        team=team_material(),
        chitin=material('chitin', CHITIN, roughness=0.45),
        leg=material('leg', LEG, roughness=0.5),
        knob=material('knob', KNOB, roughness=0.5),
        hide=material('hide', HIDE, roughness=0.35),
        livid=material('livid', LIVID, roughness=0.6),
        fang=material('fang', FANG, roughness=0.5),
        sting=material('sting', STING, roughness=0.4),
        eyes=material('shelob-eyes', EYE, roughness=0.3, emission=EYE_GLOW, emission_strength=1.1),
        trim=trim_material(),
    )


def hermite(rows, y):
    ys = [r[0] for r in rows]
    y = min(max(y, ys[0]), ys[-1])
    i = 0
    while i < len(rows) - 2 and y > ys[i + 1]:
        i += 1

    def slope(j):
        a, b = max(j - 1, 0), min(j + 1, len(rows) - 1)
        return [(q - p) / (ys[b] - ys[a]) for p, q in zip(rows[a][1:], rows[b][1:])]

    h = ys[i + 1] - ys[i]
    u = (y - ys[i]) / h
    weights = (2 * u**3 - 3 * u**2 + 1, (u**3 - 2 * u**2 + u) * h, -2 * u**3 + 3 * u**2, (u**3 - u**2) * h)
    return tuple(sum(w * x for w, x in zip(weights, values))
                 for values in zip(rows[i][1:], slope(i), rows[i + 1][1:], slope(i + 1)))


def through(points):
    points = [Vector(p) for p in points]
    k = len(points) - 1

    def at(t):
        s = min(max(t, 0.0), 1.0) * k
        i = min(int(s), k - 1)
        u = s - i
        p0, p1, p2, p3 = points[max(i - 1, 0)], points[i], points[i + 1], points[min(i + 2, k)]
        m1, m2 = 0.5 * (p2 - p0), 0.5 * (p3 - p1)
        return ((2 * u**3 - 3 * u**2 + 1) * p1 + (u**3 - 2 * u**2 + u) * m1
                + (-2 * u**3 + 3 * u**2) * p2 + (u**3 - u**2) * m2)

    return at


def shell(name, rings, mats, paint=None, start=None, end=None):
    n = len(rings[0])
    verts, faces, bands = loft(rings)
    face_mats = [paint(b, k % n) if paint else 0 for k, b in enumerate(bands)]
    centres = [sum(ring, Vector()) / n for ring in rings]
    for close, first, band in ((start, 0, -1), (end, (len(rings) - 1) * n, len(rings) - 1)):
        if close is None:
            continue
        verts.append(Vector(close))
        faces += [(first + i, first + (i + 1) % n, len(verts) - 1) for i in range(n)]
        face_mats += [paint(band, i) if paint else 0 for i in range(n)]
    axis = [Vector(p) for p in (start,) if p is not None] + centres + [Vector(p) for p in (end,) if p is not None]
    return part(name, verts, wind(verts, faces, inside=nearest_on_polyline(axis)), mats, face_mats)


KEEL = ((0, 1.16), (60, 1.0), (122, 0.94), (180, 0.84), (238, 0.94), (300, 1.0))
SHIN = ((0, 1.08), (60, 1.0), (122, 0.94), (180, 0.86), (238, 0.94), (300, 1.0))
SWELL = ((0, 1.08), (60, 1.0), (120, 0.96), (180, 0.92), (240, 0.96), (300, 1.0))


def axis_of(path, t):
    return (path(t + 0.01) - path(t - 0.01)).normalized()


def limb_rings(path, stations, dorsal, profile=KEEL):
    rings = []
    for t, w, d in stations:
        p, axis = path(t), axis_of(path, t)
        up = (dorsal - dorsal.dot(axis) * axis).normalized()
        side = axis.cross(up)
        rings.append([p + f * (w * math.sin(math.radians(a)) * side + d * math.cos(math.radians(a)) * up)
                      for a, f in profile])
    return rings


def limb(name, path, stations, dorsal, mats, band_mats, start=None, end=None, profile=KEEL):
    def paint(band, _):
        return band_mats[min(max(band, 0), len(band_mats) - 1)]

    return shell(name, limb_rings(path, stations, dorsal, profile), mats, paint, start, end)


def spine(name, path, t, dorsal, reach, lean, mat, radius=0.012, length=0.08, sink=0.03):
    p, axis = path(t), axis_of(path, t)
    up = (dorsal - dorsal.dot(axis) * axis).normalized()
    out = (reach * axis.cross(up) + lean * up).normalized()
    base = p + sink * out
    cone(name, base, base + length * (out + 0.5 * axis).normalized(), radius, mat, n=3, back=None)


BODY = [
    (-0.53, 0.07, 0.06, 0.58),
    (-0.46, 0.15, 0.12, 0.58),
    (-0.34, 0.21, 0.15, 0.55),
    (-0.18, 0.22, 0.14, 0.52),
    (-0.05, 0.16, 0.11, 0.52),
    (0.04, 0.07, 0.06, 0.54),
]
BODY_FRONT, BODY_BACK = V(0, -0.555, 0.585), V(0, 0.065, 0.54)
THORAX = V(0, 0.0, 0.55)
BROW = V(0, -0.5, 0.63)
CARAPACE_SIDE = ((58, 1.0), (26, 1.0), (6, 1.05), (-14, 0.9), (-50, 0.97))
CARAPACE_ROWS = ((-0.53, 1.0), (-0.49, 1.02), (-0.43, 1.04), (-0.36, 1.0), (-0.28, 0.94), (-0.19, 1.0),
                 (-0.1, 0.99), (-0.03, 0.97), (0.035, 1.0))


def carapace_profile():
    side = list(CARAPACE_SIDE)
    return [(90, 1.0)] + side + [(-90, 1.0)] + [(180 - a, f) for a, f in reversed(side)]


def carapace_ring(y, top):
    rx, rz, cz = hermite(BODY, y)
    ring = []
    for a, f in carapace_profile():
        r = math.radians(a)
        lift = top if math.sin(r) > 0.5 else 1.0
        ring.append(V(f * rx * math.cos(r), y, cz + f * lift * rz * math.sin(r)))
    return ring


def carapace():
    upper = [math.sin(math.radians(a)) > 0.09 for a, _ in carapace_profile()]
    n = len(upper)

    def paint(_, i):
        return 0 if upper[i] and upper[(i + 1) % n] else 1

    rings = [carapace_ring(y, top) for y, top in CARAPACE_ROWS]
    shell('fore-body', rings, [M['chitin'], M['hide']], paint, BODY_FRONT, BODY_BACK)


EYES = [
    (V(0.048, -0.538, 0.612), V(0.35, -1, 0.35), 0.03, 8),
    (V(0.105, -0.49, 0.648), V(0.9, -0.8, 0.5), 0.018, 6),
    (V(0.038, -0.505, 0.672), V(0.15, -0.7, 0.9), 0.019, 6),
    (V(0.098, -0.43, 0.69), V(0.5, -0.4, 1), 0.016, 6),
]


def circle(centre, nrm, radius, height, k):
    u = nrm.orthogonal().normalized()
    w = nrm.cross(u)
    return [centre + height * nrm + radius * (math.cos(a) * u + math.sin(a) * w)
            for a in (math.tau * j / k for j in range(k))]


def sided(p, s):
    return p if s > 0 else mirror(p)


def eyes():
    for i, (c, look, r, k) in enumerate(EYES):
        nrm = look.normalized()
        dome = [circle(c, nrm, r, -0.004, k), circle(c, nrm, 0.82 * r, 0.32 * r, k)]
        apex = c + 0.62 * r * nrm
        rim = [circle(c, nrm, 1.5 * r, -0.01, k), circle(c, nrm, 1.12 * r, 0.01, k)] if i == 0 else None
        for s in (1, -1):
            shell(f'eye-{i}-{s}', [[sided(p, s) for p in ring] for ring in dome], M['eyes'], end=sided(apex, s))
            if rim:
                verts, faces, _ = loft([[sided(p, s) for p in ring] for ring in rim])
                part(f'eye-rim-{s}', verts, faces, M['chitin'], inside=sided(c - 0.05 * nrm, s))


def fore_body():
    carapace()
    eyes()
    joint('thorax', THORAX)
    joint('brow', BROW)


FANGS = [V(0.055, -0.50, 0.50), V(0.066, -0.585, 0.42), V(0.042, -0.595, 0.31)]
FANG_TIP = V(0.022, -0.565, 0.235)
FANG_LINE = [FANGS[0], V(0.064, -0.553, 0.473), FANGS[1], V(0.06, -0.6, 0.365), FANGS[2], V(0.03, -0.585, 0.268),
             FANG_TIP]
FANG_STATIONS = ((0.0, 0.046, 0.046), (0.07, 0.055, 0.057), (0.15, 0.06, 0.063), (0.24, 0.053, 0.055),
                 (0.31, 0.042, 0.043), (0.36, 0.034, 0.035), (0.5, 0.032, 0.033), (0.67, 0.025, 0.026),
                 (0.84, 0.016, 0.017))
FANG_BANDS = (0, 0, 0, 0, 1, 2, 2, 2)
CHELICERA_BRISTLES = ((0.1, 0.8, 0.6), (0.18, -0.7, 0.7), (0.24, 0.2, 1.0))


def fangs():
    for s, side in ((1, 'l'), (-1, 'r')):
        path = through([V(s * p.x, p.y, p.z) for p in FANG_LINE])
        front = V(0.3 * s, -1, 0.2)
        with bone(f'fang_{side}'):
            limb(f'fang-{side}', path, FANG_STATIONS, front, [M['chitin'], M['hide'], M['fang']], FANG_BANDS,
                 start=path(0) - 0.03 * axis_of(path, 0), end=path(1), profile=SWELL)
            for k, (t, reach, lean) in enumerate(CHELICERA_BRISTLES):
                spine(f'bristle-{side}-{k}', path, t, front, s * reach, lean, M['leg'], radius=0.009, length=0.05)
        joint(f'fang_base_{side}', path(0))
        joint(f'fang_tip_{side}', path(1))


ABDOMEN = [
    (0.02, 0.10, 0.08, 0.57),
    (0.10, 0.29, 0.24, 0.63),
    (0.23, 0.41, 0.34, 0.67),
    (0.38, 0.44, 0.36, 0.67),
    (0.52, 0.40, 0.32, 0.64),
    (0.62, 0.29, 0.23, 0.59),
    (0.69, 0.15, 0.12, 0.55),
]
ABDOMEN_FRONT, ABDOMEN_TIP = V(0, -0.02, 0.57), V(0, 0.73, 0.53)
ABDOMEN_ROWS = (0.02, 0.06, 0.11, 0.17, 0.24, 0.31, 0.38, 0.45, 0.52, 0.575, 0.625, 0.665, 0.69)
ABDOMEN_FOLDS = (1, 1, 1, 0.975, 1, 0.975, 1, 0.975, 1, 0.975, 1, 1, 1)
ABDOMEN_END = (0.712, 0.085, 0.07, 0.546)
ABDOMEN_SIDES = 16
ABDOMEN_SCALE = 0.975
ABDOMEN_RIDGE = 1.03
PEDICEL = V(0, 0.03, 0.6)
BLOTCHES = [
    (0.17, 90, 0.05, 0), (0.3, 18, 0.075, 1), (0.28, 164, 0.07, 2), (0.45, 204, 0.07, 3), (0.46, 336, 0.072, 4),
    (0.585, 150, 0.055, 5), (0.58, 30, 0.06, 6), (0.665, 90, 0.04, 0), (0.33, 240, 0.06, 1),
    (0.57, 300, 0.06, 2), (0.17, 304, 0.05, 3), (0.37, 128, 0.035, 4), (0.36, 52, 0.035, 5), (0.15, 214, 0.045, 6),
]
JITTER = (0.0, 0.22, -0.12, 0.16, -0.18, 0.1, -0.06)
BRISTLES = [(0.64, 30, 0.07), (0.6, 62, 0.07), (0.67, 340, 0.06), (0.6, 300, 0.07), (0.26, 300, 0.07),
            (0.42, 286, 0.07)]
CHEVRON = [(0.15 + 0.125 * (1 - abs(k - 4) / 4), 54 + 9 * k) for k in range(9)]
BAR = [(0.45, 34 + 14 * k) for k in range(9)]
TAIL = [(0.525, 90), (0.575, 90), (0.63, 90)]
STING_LINE = [V(0, 0.62, 0.56), V(0, 0.72, 0.51), V(0, 0.775, 0.43)]
STING_POINT = V(0, 0.775, 0.34)


def abdomen_ring(y, rx, rz, cz, fold=1.0):
    rx, rz = ABDOMEN_SCALE * rx, ABDOMEN_SCALE * rz
    ring = []
    for i in range(ABDOMEN_SIDES):
        a = math.radians(90 + 360 * i / ABDOMEN_SIDES)
        f = (ABDOMEN_RIDGE if i == 0 else 1.0) * (1 - (1 - fold) * max(0.0, math.sin(a)))
        ring.append(V(f * rx * math.cos(a), y, cz + f * rz * math.sin(a)))
    return ring


def abdomen_rings():
    rings = [abdomen_ring(y, *hermite(ABDOMEN, y), fold) for y, fold in zip(ABDOMEN_ROWS, ABDOMEN_FOLDS)]
    return rings + [abdomen_ring(*ABDOMEN_END)]


def angle_on_abdomen(p):
    rx, rz, cz = hermite(ABDOMEN, p.y)
    return math.degrees(math.atan2((p.z - cz) / rz, p.x / rx)) % 360


def on_hull(rings, y, degrees):
    ys = ABDOMEN_ROWS
    j = 0
    while j < len(ys) - 2 and y > ys[j + 1]:
        j += 1
    v = (y - ys[j]) / (ys[j + 1] - ys[j])
    u = ((degrees - 90) % 360) / (360 / ABDOMEN_SIDES)
    i0 = int(u) % ABDOMEN_SIDES
    i1 = (i0 + 1) % ABDOMEN_SIDES
    f = u - int(u)
    near = rings[j][i0].lerp(rings[j][i1], f)
    far = rings[j + 1][i0].lerp(rings[j + 1][i1], f)
    return near.lerp(far, v)


def abdomen_axis(p):
    return V(0, p.y, hermite(ABDOMEN, p.y)[2])


def hull_normal(rings, y, degrees):
    along = on_hull(rings, y + 0.004, degrees) - on_hull(rings, y - 0.004, degrees)
    round_ = on_hull(rings, y, degrees + 1) - on_hull(rings, y, degrees - 1)
    n = along.cross(round_).normalized()
    p = on_hull(rings, y, degrees)
    return n if n.dot(p - abdomen_axis(p)) > 0 else -n


def abdomen_at(y, degrees, out=1.0):
    p = on_hull(abdomen_rings(), y, degrees)
    centre = abdomen_axis(p)
    return centre + out * (p - centre)


def blotch(name, rings, y, a, size, turn, mat, edge=-0.003, crest=0.006):
    rx, rz, _ = hermite(ABDOMEN, y)
    reach = math.sqrt((rx * math.cos(math.radians(a))) ** 2 + (rz * math.sin(math.radians(a))) ** 2)
    k = len(JITTER)
    edge_points = []
    for j in range(k):
        b = math.tau * j / k
        r = size * (1 + JITTER[(j + turn) % k])
        at_y, at_a = y + r * math.sin(b), a + math.degrees(r * math.cos(b) / reach)
        edge_points.append(on_hull(rings, at_y, at_a) + edge * hull_normal(rings, at_y, at_a))
    centre = on_hull(rings, y, a) + crest * hull_normal(rings, y, a)
    verts = edge_points + [centre]
    part(name, verts, [(j, (j + 1) % k, k) for j in range(k)], mat, inside=abdomen_axis)


def mark(name, rings, path, half, mat, edge=0.003, crest=0.013):
    centres = [on_hull(rings, y, a) for y, a in path]
    normals = [hull_normal(rings, y, a) for y, a in path]
    rows = []
    for k, (p, n) in enumerate(zip(centres, normals)):
        ways = [(centres[j + 1] - centres[j]).normalized() for j in (k - 1, k) if 0 <= j < len(centres) - 1]
        sides = [n.cross(w).normalized() for w in ways]
        side = sum(sides, Vector()).normalized()
        side *= 1 / max(0.5, side.dot(sides[0]))
        row = []
        for q in (p + half * side, p - half * side):
            y = q.y
            a = angle_on_abdomen(q)
            row.append(on_hull(rings, y, a) + edge * hull_normal(rings, y, a))
        rows.append([row[0], p + crest * n, row[1]])
    verts = [q for row in rows for q in row]
    faces = []
    for k in range(len(rows) - 1):
        a, b = 3 * k, 3 * (k + 1)
        faces += [(a, a + 1, b + 1, b), (a + 1, a + 2, b + 2, b + 1)]
    part(name, verts, faces, mat, inside=abdomen_axis)


def abdomen():
    rings = abdomen_rings()

    shell('abdomen', rings, M['hide'], start=ABDOMEN_FRONT, end=ABDOMEN_TIP)
    for k, (y, a, size, turn) in enumerate(BLOTCHES):
        blotch(f'blotch-{k}', rings, y, a, size, turn, M['livid'])
    for k, (y, a, length) in enumerate(BRISTLES):
        for s in (1, -1):
            at = a if s > 0 else 180 - a
            n = hull_normal(rings, y, at)
            base = on_hull(rings, y, at) - 0.01 * n
            cone(f'abdomen-bristle-{k}-{s}', base, base + length * (n + V(0, 0.6, 0.15)).normalized(), 0.011,
                 M['leg'], n=3, back=None)
    mark('chevron', rings, CHEVRON, 0.075, M['team'])
    mark('bar', rings, BAR, 0.078, M['team'])
    mark('bar-tail', rings, TAIL, 0.058, M['team'])
    joint('pedicel', PEDICEL)
    joint('sting_base', STING_LINE[0])


STING_STATIONS = ((0.0, 0.064, 0.064), (0.22, 0.058, 0.06), (0.36, 0.044, 0.045), (0.47, 0.048, 0.05),
                  (0.6, 0.036, 0.037), (0.78, 0.025, 0.026))
STING_BANDS = (0, 0, 0, 0, 1)


def sting():
    path = through(STING_LINE + [STING_POINT])
    limb('sting', path, STING_STATIONS, V(0, 1, 0.3), [M['sting'], M['fang']], STING_BANDS, end=path(1))
    joint('sting_tip', STING_POINT)


LEGS = {
    1: (32, V(0.11, -0.40, 0.54), 1.30, 0.84, 0.3),
    2: (68, V(0.16, -0.31, 0.54), 1.40, 0.86, 0.32),
    3: (108, V(0.17, -0.20, 0.54), 1.33, 0.86, 0.32),
    4: (134, V(0.13, -0.10, 0.54), 1.20, 0.82, 0.3),
}
KNEE, ANKLE = 0.56, 0.9
SIDES = (('l', 1), ('r', -1))
FEMUR = ((0.02, 0.05, 0.05), (0.11, 0.055, 0.055), (0.19, 0.043, 0.044), (0.3, 0.056, 0.058), (0.58, 0.047, 0.049),
         (0.8, 0.05, 0.052), (0.87, 0.064, 0.066), (0.94, 0.08, 0.082), (0.99, 0.077, 0.079))
FEMUR_BANDS = (1, 1, 3, 0, 0, 0, 2, 2)
TIBIA = ((0.0, 0.05, 0.05), (0.06, 0.055, 0.055), (0.12, 0.061, 0.061), (0.17, 0.043, 0.045), (0.22, 0.052, 0.054),
         (0.5, 0.044, 0.046), (0.86, 0.037, 0.039), (0.93, 0.048, 0.05), (1.0, 0.045, 0.046))
TIBIA_BANDS = (1, 1, 1, 3, 0, 0, 1, 1)
FOOT = ((0.0, 0.038, 0.038), (0.45, 0.031, 0.032), (0.63, 0.022, 0.023), (0.69, 0.027, 0.028), (0.88, 0.019, 0.02))
FOOT_BANDS = (0, 0, 3, 0)
SPINED_FEMURS = (1, 2, 3)
FEMUR_SPINES = ((0.4, 0.6, -0.8), (0.52, -0.6, -0.8), (0.66, 0.6, -0.8))
TIBIA_SPINES = ((0.27, 1, 0), (0.4, -1, 0), (0.53, 1, 0), (0.68, -1, 0))
HIND_TIBIA_SPINES = ((0.27, 0.35, 1), (0.4, -0.35, 1), (0.53, 0.35, 1), (0.68, -0.35, 1))


def leg_joints(n, s):
    angle, hip, knee_z, reach, ankle_z = LEGS[n]
    a = math.radians(angle)
    hip = V(s * hip.x, hip.y, hip.z)
    claw = V(s * reach * math.sin(a), -reach * math.cos(a), 0)
    out = V(claw.x - hip.x, claw.y - hip.y, 0)
    knee = V(hip.x + KNEE * out.x, hip.y + KNEE * out.y, knee_z)
    ankle = V(hip.x + ANKLE * out.x, hip.y + ANKLE * out.y, ankle_z)
    return hip, knee, ankle, claw


def femur_path(n, s):
    hip, knee, _, claw = leg_joints(n, s)
    out = V(claw.x - hip.x, claw.y - hip.y, 0).normalized()
    bow = -0.03 * out + V(0, 0, 0.03)
    return lambda t: hip.lerp(knee, t) + math.sin(math.pi * t) * bow


def leg(n, side, s):
    hip, knee, ankle, claw = leg_joints(n, s)
    out = V(claw.x - hip.x, claw.y - hip.y, 0).normalized()
    dorsal = knee - hip.lerp(ankle, 0.5)
    femur = femur_path(n, s)

    def tibia(t):
        return knee.lerp(ankle, t) + math.sin(math.pi * t) * 0.06 * out

    def foot(t):
        return ankle.lerp(claw, t)

    mats = [M['leg'], M['knob'], M['team'], M['chitin']]
    with bone(f'leg_{n}_1_{side}'):
        peak = knee + 0.07 * axis_of(femur, 0.97) + V(0, 0, 0.03)
        limb(f'femur-{n}-{side}', femur, FEMUR, dorsal, mats, FEMUR_BANDS,
             start=hip - 0.03 * axis_of(femur, 0), end=peak)
        for k, (t, reach, lean) in enumerate(FEMUR_SPINES if n in SPINED_FEMURS else ()):
            spine(f'spine-{n}-{side}-f{k}', femur, t, dorsal, s * reach, lean, M['knob'])
    with bone(f'leg_{n}_2_{side}'):
        limb(f'tibia-{n}-{side}', tibia, TIBIA, dorsal, mats, TIBIA_BANDS,
             start=knee + 0.02 * (knee - tibia(0.1)).normalized(), end=ankle + 0.02 * axis_of(tibia, 1), profile=SHIN)
        for k, (t, reach, lean) in enumerate(HIND_TIBIA_SPINES if n == max(LEGS) else TIBIA_SPINES):
            spine(f'spine-{n}-{side}-t{k}', tibia, t, dorsal, s * reach, lean, M['knob'])
    with bone(f'leg_{n}_3_{side}'):
        limb(f'foot-{n}-{side}', foot, FOOT, dorsal, mats, FOOT_BANDS,
             start=ankle - 0.015 * axis_of(foot, 0), end=foot(0.93), profile=SHIN)
        hook = foot(0.95) + 0.006 * out + V(0, 0, 0.004)
        shell(f'claw-{n}-{side}', limb_rings(through([foot(0.86), hook, claw]), ((0.0, 0.021, 0.021),
              (0.5, 0.015, 0.015)), dorsal, ((0, 1), (90, 1), (180, 1), (270, 1))), M['trim'], end=claw)
    for k, at in enumerate((hip, knee, ankle, claw)):
        joint(f'leg_{n}_{side}_{k}', at)


def legs():
    for n in LEGS:
        for side, s in SIDES:
            leg(n, side, s)


def bones():
    out = {
        'body': ('root', 'thorax', 'brow'),
        'fang_l': ('body', 'fang_base_l', 'fang_tip_l'),
        'fang_r': ('body', 'fang_base_r', 'fang_tip_r'),
        'abdomen': ('body', 'pedicel', 'sting_base'),
        'sting': ('abdomen', 'sting_base', 'sting_tip'),
    }
    for n in LEGS:
        for side, _ in SIDES:
            for k in (1, 2, 3):
                parent = 'body' if k == 1 else f'leg_{n}_{k - 1}_{side}'
                out[f'leg_{n}_{k}_{side}'] = (parent, f'leg_{n}_{side}_{k - 1}', f'leg_{n}_{side}_{k}')
    return out


LEG_IDS = [(n, side) for n in LEGS for side, _ in SIDES]
TURNS = ('body', 'abdomen', 'sting', 'fang_l', 'fang_r')
MOVES = ('body_at', 'abdomen_at')


class Legs:
    def __init__(self, rig):
        self.rest = {}
        for n, side in LEG_IDS:
            hip, knee, ankle, claw = (rig.joint(f'leg_{n}_{side}_{k}') for k in range(4))
            hinge = (knee - hip).cross(ankle - knee).normalized()
            line = (ankle - hip).normalized()
            pole = (knee - hip) - (knee - hip).dot(line) * line
            self.rest[(n, side)] = (hip, knee, ankle, claw, hinge, pole.normalized())


_LEGS = {}


def measured(rig):
    if id(rig) not in _LEGS:
        _LEGS[id(rig)] = Legs(rig)
    return _LEGS[id(rig)]


def resolved(rig, pose):
    out = {name: tuple(pose.get(name, (0, 0, 0))) for name in TURNS + MOVES}
    for n, side in LEG_IDS:
        _, _, ankle0, claw0, _, pole = measured(rig).rest[(n, side)]
        claw = pose.get(('claw_at', n, side))
        if claw is None:
            claw = claw0 + V(*pose.get(('claw', n, side), (0, 0, 0)))
        sole = pose.get(('sole', n, side))
        if sole is None:
            sole = turn_of(pose.get(('foot', n, side), (0, 0, 0))) @ (claw0 - ankle0).normalized()
        out[('claw_at', n, side)] = tuple(claw)
        out[('sole', n, side)] = tuple(Vector(sole).normalized())
        out[('knee', n, side)] = tuple(pose.get(('knee', n, side), pole))
    return out


def channels(rig, pose):
    pose = resolved(rig, pose) if ('claw_at', 1, 'l') not in pose else pose
    ch = {name: V(*pose[name]) for name in TURNS + MOVES}
    body = rig.solve({'body': ch['body'], 'body_at': ch['body_at']})['body']
    rest = measured(rig).rest
    for n, side in LEG_IDS:
        hip0, knee0, ankle0, claw0, hinge, _ = rest[(n, side)]
        claw = V(*pose[('claw_at', n, side)])
        ankle = claw - (claw0 - ankle0).length * V(*pose[('sole', n, side)]).normalized()
        hip = body(hip0)
        knee, end = two_bone(hip, ankle, (knee0 - hip0).length, (ankle0 - knee0).length,
                             V(*pose[('knee', n, side)]))
        bent = (knee - hip).cross(end - knee)
        bent = bent.normalized() if bent.length > 1e-9 else body.turn @ hinge
        femur = aligning(knee0 - hip0, hinge, knee - hip, bent)
        tibia = aligning(ankle0 - knee0, hinge, end - knee, bent)
        sole = aligning(claw0 - ankle0, hinge, claw - end, bent)
        ch[f'leg_{n}_1_{side}'] = degrees_of(body.turn.inverted() @ femur)
        ch[f'leg_{n}_2_{side}'] = degrees_of(femur.inverted() @ tibia)
        ch[f'leg_{n}_3_{side}'] = degrees_of(tibia.inverted() @ sole)
    return ch


def mixed(a, b, u):
    return {key: tuple(x + (y - x) * u for x, y in zip(a[key], b[key])) for key in a}


def keyed(rig, keys, adjust=None):
    keys = [(f, ease, resolved(rig, pose)) for f, ease, pose in keys]

    def at(f):
        pose = dict(keys[0][2] if f <= keys[0][0] else keys[-1][2])
        for (f0, _, p0), (f1, ease, p1) in zip(keys, keys[1:]):
            if f0 <= f <= f1:
                pose = mixed(p0, p1, EASES[ease]((f - f0) / (f1 - f0)))
                break
        if adjust:
            adjust(f, pose)
        return channels(rig, pose)

    return at


def legs_set(pose, legs, claw=None, foot=None):
    out = dict(pose)
    for n, side in legs:
        s = 1 if side == 'l' else -1
        if claw is not None:
            out[('claw', n, side)] = (s * claw[0], claw[1], claw[2])
        if foot is not None:
            out[('foot', n, side)] = (foot[0], s * foot[1], s * foot[2])
    return out


def fangs_open(pose, yaw, pitch=0.0):
    return {**pose, 'fang_l': (pitch, 0, yaw), 'fang_r': (pitch, 0, -yaw)}


def both(n):
    return [(n, 'l'), (n, 'r')]


FORE = both(1)


def out_of(n, side, r):
    a = math.radians(LEGS[n][0])
    s = 1 if side == 'l' else -1
    way = V(s * math.sin(a), -math.cos(a), 0)
    return r * way, way


def idle(rig):
    n = round(2.4 * FPS)
    order = [(1, 'l'), (3, 'r'), (2, 'l'), (4, 'r'), (1, 'r'), (3, 'l'), (2, 'r'), (4, 'l')]
    span = n // len(order)

    def pose(f):
        p = {
            'body': (1.5 * wave(f, n, 2, 0.1), 1.2 * wave(f, n, 1, 0.3), 5 * wave(f, n, 1)),
            'body_at': (0, 0, -0.04 + 0.008 * wave(f, n, 2)),
            'abdomen': (-2 + 2.5 * wave(f, n, 3), 0, -3 * wave(f, n, 1, 0.15)),
            'abdomen_at': (0, 0, 0.01 * wave(f, n, 3, 0.25)),
            'sting': (3 * wave(f, n, 3, 0.4), 0, 0),
        }
        p = fangs_open(p, 4 + 5 * wave(f, n, 4), 3 * wave(f, n, 4, 0.25))
        for i, (leg_n, side) in enumerate(order):
            u = ((f - i * span) % n) / span
            lift = math.sin(math.pi * u) if u < 1 else 0.0
            s = 1 if side == 'l' else -1
            if leg_n == 1:
                p[('claw', leg_n, side)] = (s * -0.03 * lift, -0.04 * lift, 0.11 * lift)
                p[('foot', leg_n, side)] = (-25 * lift, 0, 0)
            else:
                p[('claw', leg_n, side)] = (0, 0, 0.05 * lift)
        return channels(rig, p)

    return Clip(n, pose, loop=True)


def move(rig):
    n = round(0.8 * FPS)
    first = {(1, 'l'), (3, 'l'), (2, 'r'), (4, 'r')}
    duty = 1 / 3
    reach = HEX_SPACING * duty / 4
    rest = measured(rig).rest

    def pose(f):
        p = {
            'body': (0, 2.5 * wave(f, n, 2, 0.1), 2 * wave(f, n, 2)),
            'body_at': (0, 0, -0.05 - 0.018 * wave(f, n, 4, -0.05)),
            'abdomen': (-2 + 3 * wave(f, n, 4, -0.2), 0, -4 * wave(f, n, 2, -0.1)),
            'sting': (3 * wave(f, n, 4, -0.35), 0, 0),
        }
        p = fangs_open(p, 3, 0)
        for leg_n, side in LEG_IDS:
            claw = rest[(leg_n, side)][3]
            v = (2 * f / n + (0 if (leg_n, side) in first else 0.5) - (leg_n - 1) / 12) % 1
            if v < duty:
                dy = -reach + HEX_SPACING * v / 2
                dz = 0.0
            else:
                k = (v - duty) / (1 - duty)
                dy = reach * (1 - 2 * EASES['smooth'](k))
                dz = (0.1 if leg_n in (1, 4) else 0.08) * math.sin(math.pi * k)
            dx = (0.055 if leg_n == 4 else -0.09) * claw.x
            p[('claw', leg_n, side)] = (dx, dy - 0.16 * claw.y, dz + 0.001)
            p[('foot', leg_n, side)] = (-130 * dz, 0, 0)
        return channels(rig, p)

    return Clip(n, pose, loop=True)


def attack(rig):
    t = rig.timing.strike
    n = round(0.67 * FPS)
    reared = fangs_open({'body': (-12, 0, 0), 'body_at': (0, 0, 0.1), 'abdomen': (6, 0, 0)}, 22, -15)
    reared = legs_set(reared, FORE, claw=(-0.14, -0.02, 0.42), foot=(-70, 0, 0))
    reared = legs_set(reared, both(2), claw=(-0.03, -0.02, 0.1), foot=(-20, 0, 0))
    high = fangs_open({'body': (-17, 0, 0), 'body_at': (0, 0, 0.14), 'abdomen': (8, 0, 0)}, 30, -22)
    high = legs_set(high, FORE, claw=(-0.15, -0.0, 0.55), foot=(-90, 0, 0))
    high = legs_set(high, both(2), claw=(-0.03, -0.02, 0.12), foot=(-22, 0, 0))
    strike = fangs_open({'body': (15, 0, 0), 'body_at': (0, -0.24, -0.04), 'abdomen': (-6, 0, 0)}, -8, -12)
    strike = legs_set(strike, FORE, claw=(-0.06, -0.2, 0.004), foot=(10, 0, 0))
    strike = legs_set(strike, both(2), claw=(0, -0.1, 0))
    follow = fangs_open({'body': (11, 0, 0), 'body_at': (0, -0.2, -0.05), 'abdomen': (-4, 0, 0)}, -6, -6)
    follow = legs_set(follow, FORE, claw=(-0.06, -0.19, 0))
    follow = legs_set(follow, both(2), claw=(0, -0.08, 0))
    keys = [(0, 'smooth', {}), (t - 4, 'smooth', reared), (t - 3, 'out', high),
            (t, 'in', strike), (t + 4, 'out', follow),
            (n, 'smooth', {})]
    stride = stride_length(rig)
    retreat = [stride * EASES['smooth'](i / 7) for i in range(4)]
    still = V(0, 0, 0)
    k = Keys()
    k.key(-4, rear=still, brace=still)
    k.key(-3, brace=V(-0.02, 0.03, 0.075))
    k.key(-2, brace=V(-0.04, -0.07, 0.002))
    k.key(-1, brace=V(-0.04, stride / 2 - stride * EASES['smooth'](1 / 4) - 0.07, 0.002))
    k.key(0, brace=V(-0.02, 0.07, 0.085))
    k.key(1, brace=still)
    k.key(5, brace=still)
    k.key(6, brace=V(-0.02, 0.03, 0.06))
    k.key(7, brace=V(-0.04, 0.1, 0.002))
    k.key(8, brace=V(-0.04, 0.1 + retreat[1] - retreat[2], 0.002))
    k.key(10, brace=V(-0.05, 0.08, 0.1))
    k.key(12, brace=V(0, retreat[1], 0))
    k.key(13, brace=still)
    k.key(-3, rear=V(0, stride * EASES['smooth'](1 / 4), 0))
    k.key(-2, rear=V(0, 0.08, 0.09))
    k.key(-1, rear=V(0, 0.03, 0.065))
    k.key(0, rear=still, fore=V(-0.06, -0.2, 0.004), middle=V(0, -0.1, 0))
    k.key(5, rear=still, middle=V(0, -0.1, 0))
    k.key(6, fore=V(-0.06, -0.2, 0.004))
    k.key(7, fore=V(-0.06, -0.2 - retreat[1], 0.004), middle=V(-0.02, 0, 0.1))
    k.key(8, fore=V(-0.06, -0.22, 0.1), rear=V(-0.04, 0.09, 0.11))
    k.key(9, middle=V(-0.04, stride / 2 - retreat[3], 0.002))
    k.key(10, fore=V(-0.03, -0.07, 0.13), middle=V(-0.04, retreat[3] - stride / 2, 0.002))
    k.key(11, rear=V(0, retreat[2], 0))
    k.key(12, middle=V(-0.03, 0, 0.08), rear=V(0, retreat[1], 0))
    k.key(13, fore=still, middle=still, rear=still)

    def transfer(f, pose):
        offset = k(f - t)
        for leg, side in LEG_IDS:
            group = ('fore', 'middle', 'brace', 'rear')[leg - 1]
            if leg < 3 and f < t:
                continue
            x, y, z = offset[group]
            claw = measured(rig).rest[(leg, side)][3]
            pose[('claw_at', leg, side)] = claw + V(x if side == 'l' else -x, y, z)

    return Clip(n, keyed(rig, keys, transfer), marks={'strike': t})


def reared_legs(p, lift=1.0):
    p.update(legs_set({}, FORE, claw=(-0.12, 0.02, 0.62 * lift), foot=(-105 * lift, 0, 0)))
    p.update(legs_set({}, both(2), claw=(-0.16, -0.06, 0.48 * lift), foot=(-75 * lift, 0, 0)))
    for side, s in SIDES:
        p[('knee', 1, side)] = (-s * 0.12, 0.35, 1)
        p[('knee', 2, side)] = (-s * 0.3, 0, 1)
    return p


def cast(rig):
    h = rig.timing.release
    n = 28
    gather = reared_legs(fangs_open({'body': (-8, 0, 0), 'body_at': (0, 0.02, 0.06), 'abdomen': (8, 0, 0)}, 8), 0.3)
    rear = fangs_open({'body': (-40, 0, 0), 'body_at': (0, 0.02, 0.2), 'abdomen': (24, 0, 0),
                       'sting': (-20, 0, 0)}, 26, -10)
    curl = fangs_open({'body': (-44, 0, 0), 'body_at': (0, -0.02, 0.22), 'abdomen': (-52, 0, 0),
                       'sting': (-60, 0, 0)}, 30, -14)
    thrust = fangs_open({'body': (-34, 0, 0), 'body_at': (0, -0.24, 0.18), 'abdomen': (-122, 0, 0),
                         'sting': (-45, 0, 0)}, 24, -10)
    back = fangs_open({'body': (-30, 0, 0), 'body_at': (0, -0.08, 0.2), 'abdomen': (20, 0, 0),
                       'sting': (-10, 0, 0)}, 14, -4)
    for p, lift in ((rear, 1.0), (curl, 1.05), (thrust, 0.95), (back, 0.7)):
        reared_legs(p, lift)
    thrust.update(legs_set({}, FORE, claw=(0.08, -0.02, 0.6), foot=(-100, 0, 0)))
    keys = [(0, 'smooth', gather), (h - 7, 'smooth', rear), (h - 2, 'smooth', curl), (h, 'in', thrust),
            (h + 4, 'out', thrust), (h + 9, 'smooth', back), (n, 'smooth', {})]
    return Clip(n, keyed(rig, keys), marks={'height': h})


def stun(rig):
    n = round(1.2 * FPS)

    def pose(f):
        p = {
            'body': (4 + 2 * wave(f, n, 1, 0.25), 6 * wave(f, n, 1), 4 * wave(f, n, 1, 0.1)),
            'body_at': (0.03 * wave(f, n, 1), 0, -0.13 + 0.012 * wave(f, n, 2)),
            'abdomen': (-10 + 2 * wave(f, n, 2), -4 * wave(f, n, 1, 0.2), 0),
            'sting': (-8, 0, 0),
        }
        return channels(rig, fangs_open(p, 12 + 2 * wave(f, n, 2), 8))

    return Clip(n, pose, loop=True)


def death(rig):
    n = round(0.5 * FPS)
    struck = fangs_open({'body': (-14, 0, 0), 'body_at': (0, 0, 0.1), 'abdomen': (8, 0, 0)}, 24)
    struck = legs_set(struck, FORE, claw=(-0.12, 0.0, 0.32), foot=(-60, 0, 0))
    curled = fangs_open({'body': (-4, 4, 0), 'body_at': (0, 0, -0.26), 'abdomen': (5, 3, 0),
                         'sting': (-12, 0, 0)}, -6, 30)
    for leg_n, side in LEG_IDS:
        hind = leg_n >= 3
        at, way = out_of(leg_n, side, 0.62 if hind else 0.5)
        curled[('claw_at', leg_n, side)] = tuple(at + V(0, 0, 0.05))
        curled[('sole', leg_n, side)] = tuple(-0.5 * way + V(0, 0, -0.85))
        knee = 0.5 * way + V(0, 0, 0.25) if hind else -0.6 * way + V(0, 0, 0.35)
        curled[('knee', leg_n, side)] = tuple(knee)
    keys = [(0, 'smooth', {}), (4, 'out', struck), (n, 'in', curled)]
    return Clip(n, keyed(rig, keys))


def victory(rig):
    n = round(1.8 * FPS)

    def reared(lift=1.0):
        p = fangs_open({'body': (-22 * lift, 0, 0), 'body_at': (0, 0, 0.22 * lift),
                        'abdomen': (10 * lift, 0, 0), 'sting': (8 * lift, 0, 0)}, 26 * lift, -12 * lift)
        p = legs_set(p, FORE, claw=(-0.08, 0.02, 0.72 * lift), foot=(-120 * lift, 0, 0))
        for side, s in SIDES:
            p[('knee', 1, side)] = (s * 0.1, 0.05, 1)
        return legs_set(p, both(2), claw=(-0.03, 0, 0.2 * lift), foot=(-30 * lift, 0, 0))

    def drum(down):
        p = fangs_open({'body': (2, 0, 0), 'body_at': (0, -0.03, 0.02), 'abdomen': (4, 0, 0)}, 14)
        for side in ('l', 'r'):
            s = 1 if side == 'l' else -1
            if side == down:
                p[('claw', 1, side)] = (-s * 0.08, -0.1, 0.003)
            else:
                p[('claw', 1, side)] = (-s * 0.06, -0.06, 0.34)
                p[('foot', 1, side)] = (-60, 0, 0)
            p[('knee', 1, side)] = (s * 0.1, 0.05, 1)
        return p

    keys = [(0, 'smooth', {}), (10, 'out', reared()), (16, 'smooth', reared(0.95)),
            (20, 'in', drum('l')), (24, 'out', drum('r')), (28, 'in', drum('l')), (32, 'out', drum('r')),
            (36, 'in', drum('l')), (46, 'out', reared()), (n, 'smooth', reared(0.97))]
    return Clip(n, keyed(rig, keys))


CLIPS = {'idle': idle, 'move': move, 'attack': attack, 'cast': cast, 'stun': stun, 'death': death,
         'victory': victory}


def build(gear=None, book=None):
    reset()
    make_materials()
    with bone('body'):
        fore_body()
    fangs()
    with bone('abdomen'):
        abdomen()
    with bone('sting'):
        sting()
    legs()
    for extra in (gear, book):
        if extra is not None:
            extra()
    return Rig(kind='large-creature', bones=bones(), clips=dict(CLIPS))


def main():
    finish('shelob', budget=LARGE_BUDGET, rig=build())


if __name__ == '__main__':
    main()
