import math

import numpy as np
from sculpt import Box, Cone, Cut, Ellipsoid, Sphere, Squash, Torus, Union, Warp, sculpt, unit, vec

BLADE = 0.93
GUARD_HALF = 0.105
GRIP_END = -0.215


def loft(rings, closed=True):
    n = len(rings[0])
    verts = np.concatenate([np.asarray(r, np.float32) for r in rings])
    faces = []
    for r in range(len(rings) - 1):
        for i in range(n if closed else n - 1):
            j = (i + 1) % n
            faces.append((r * n + i, r * n + j, (r + 1) * n + j, (r + 1) * n + i))
    return verts, faces


def blade_section(z, w, t, f, fw):
    b = min(0.011, w * 0.45)
    fw = min(fw, w - b - 0.001)
    half = [(w, 0), (w - b, t), (fw, t), (0, t - f), (-fw, t), (-w + b, t), (-w, 0)]
    lower = [(-w + b, -t), (-fw, -t), (0, -t + f), (fw, -t), (w - b, -t)]
    return [(x, y, z) for x, y in half + lower]


def blade():
    stations = []
    for k in range(48):
        z = BLADE * 0.965 * k / 47
        s = z / BLADE
        w = 0.0272 - 0.012 * s - 0.006 * max(0.0, s - 0.75) / 0.25
        t = 0.0046 - 0.0017 * s
        fuller = 0.0 if s < 0.045 or s > 0.74 else 0.0016 * min(1.0, (s - 0.045) / 0.03, (0.74 - s) / 0.04)
        stations.append(blade_section(z, max(w, 0.003), t, fuller, 0.0058 - 0.0015 * s))
    tip_rings = stations[-1]
    verts, faces = loft(stations)
    tip = len(verts)
    verts = np.concatenate([verts, np.array([[0, 0, BLADE]], np.float32)])
    last = (len(stations) - 1) * len(tip_rings)
    n = len(tip_rings)
    faces += [(last + i, last + (i + 1) % n, tip) for i in range(n)]
    return verts, faces


def guard():
    pieces = [Box((0, 0, 0.004), (0.02, 0.0095, 0.016), round=0.005)]
    points = []
    for k in range(13):
        x = GUARD_HALF * (k / 12)
        points.append(vec(x, 0, 0.006 + 0.034 * (x / GUARD_HALF) ** 2))
    for side in (-1, 1):
        chain = [p * vec(side, 1, 1) for p in points]
        radii = [0.0105 - 0.0045 * (k / 12) for k in range(13)]
        pieces += [Cone(a, b, ra, rb) for a, b, ra, rb in zip(chain, chain[1:], radii, radii[1:])]
        pieces.append(Ellipsoid(chain[-1] + vec(side * 0.004, 0, 0.006), (0.009, 0.0075, 0.012)))
    pieces.append(Ellipsoid((0, 0, 0.026), (0.012, 0.0062, 0.02)))
    return Squash(Union(pieces, k=0.004), (0, 0, 0), (1.0, 0.8, 1.0))


def grip():
    core = Cone((0, 0, -0.008), (0, 0, GRIP_END), 0.0142, 0.0132)

    def wrap(p):
        angle = np.arctan2(p[..., 1], p[..., 0])
        phase = p[..., 2] / 0.0125 + angle / (2 * math.pi)
        return 0.0013 * np.abs(np.cos(math.pi * phase)) - 0.0004

    leather = Warp(core, wrap, 0.002)
    rings = Union([Torus((0, 0, -0.012), (0, 0, 1), 0.0148, 0.0032), Torus((0, 0, GRIP_END + 0.004), (0, 0, 1),
                                                                                 0.0138, 0.0032)])
    return leather, rings


def pommel():
    body = Ellipsoid((0, 0, GRIP_END - 0.03), (0.0185, 0.0155, 0.031))
    neck = Cone((0, 0, GRIP_END - 0.004), (0, 0, GRIP_END - 0.016), 0.0125, 0.016)
    button = Sphere((0, 0, GRIP_END - 0.062), 0.0065)
    facets = [Box((0, s * 0.0175, GRIP_END - 0.03), (0.02, 0.0035, 0.034), round=0.002) for s in (-1, 1)]
    return Cut(Union([body, neck, button], k=0.004), facets, k=0.002)


def sword_frame(grip_centre, axis, offset=0.05):
    z = unit(axis)
    x = unit(np.cross(z, (0, 1, 0)))
    y = np.cross(z, x)
    return np.stack([x, y, z], axis=1), np.asarray(grip_centre, np.float64) + z * offset


POLE_TOP = 2.44
BAR_Z = 2.33
BAR_HALF = 0.285
FLAG_TOP = 2.315
FLAG_WIDTH = 0.52
FLAG_HEIGHT = 0.74
FLAG_NOTCH = 0.13


def tube(start, end, radius, n=16, rings=24, taper=1.0):
    start, end = np.asarray(start, np.float64), np.asarray(end, np.float64)
    axis = unit(end - start)
    u = unit(np.cross(axis, (0, 0, 1)) if abs(axis[2]) < 0.9 else np.cross(axis, (1, 0, 0)))
    v = np.cross(axis, u)
    stations = []
    coords = []
    for k in range(rings + 1):
        t = k / rings
        r = radius * (1 + (taper - 1) * t)
        c = start + (end - start) * t
        ring = []
        for i in range(n):
            a = 2 * math.pi * i / n
            ring.append(c + r * (math.cos(a) * u + math.sin(a) * v))
            coords.append((i / n, t))
        stations.append(ring)
    verts, faces = loft(stations)
    return verts, faces, np.asarray(coords, np.float32)


def spearhead(base):
    base = np.asarray(base, np.float64)
    stations = []
    profile = [(0.0, 0.017, 0.017), (0.05, 0.015, 0.015), (0.065, 0.017, 0.012), (0.1, 0.034, 0.008),
               (0.16, 0.026, 0.006), (0.215, 0.009, 0.003)]
    for z, w, t in profile:
        ring = [(w, 0, z), (0, t, z), (-w, 0, z), (0, -t, z)] if z > 0.06 else [
            (w * math.cos(a), t * math.sin(a), z) for a in np.linspace(0, 2 * math.pi, 9)[:-1]]
        stations.append(ring)
    pieces = []
    for a, b in zip(stations, stations[1:]):
        pieces.append((a, b))
    verts, faces = [], []
    for a, b in pieces:
        n = max(len(a), len(b))
        ra = [a[int(i * len(a) / n)] for i in range(n)]
        rb = [b[int(i * len(b) / n)] for i in range(n)]
        v, f = loft([ra, rb])
        faces += [tuple(x + len(verts) for x in q) for q in f]
        verts += [tuple(p) for p in v]
    top = len(verts)
    verts.append((0, 0, 0.245))
    last = stations[-1]
    start = len(verts) - 1 - len(last)
    faces += [(start + i, start + (i + 1) % len(last), top) for i in range(len(last))]
    return np.asarray(verts, np.float32) + base.astype(np.float32), faces


def flag_surface(pole, cols=44, rows=56, seed=3):
    rng = np.random.default_rng(seed)
    phases = rng.uniform(0, 2 * math.pi, 3)
    verts, coords = [], []
    for r in range(rows + 1):
        v = r / rows
        for c in range(cols + 1):
            u = c / cols
            drop = FLAG_HEIGHT - FLAG_NOTCH * abs(2 * u - 1)
            z = FLAG_TOP - v * drop
            sway = (0.006 + 0.024 * v) * math.sin(2 * math.pi * (2.1 * u + 0.12 * v) + phases[0])
            sway += 0.004 * v * math.sin(2 * math.pi * (5.3 * u - 0.4 * v) + phases[1])
            bulge = 0.012 * math.sin(math.pi * u) * v
            x = pole[0] + (u - 0.5) * FLAG_WIDTH * (1 - 0.035 * v * math.sin(math.pi * u))
            verts.append((x, pole[1] - 0.026 + sway - bulge, z))
            coords.append((u, 1 - v * drop / FLAG_HEIGHT))
    faces = []
    for r in range(rows):
        for c in range(cols):
            a = r * (cols + 1) + c
            faces.append((a, a + cols + 1, a + cols + 2, a + 1))
    return np.asarray(verts, np.float32), faces, np.asarray(coords, np.float32)


def circle_sdf(px, py, cx, cy, r):
    return np.hypot(px - cx, py - cy) - r


def segment_sdf(px, py, a, b, ra, rb):
    ax, ay = a
    bx, by = b
    dx, dy = bx - ax, by - ay
    t = np.clip(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy), 0, 1)
    return np.hypot(px - ax - t * dx, py - ay - t * dy) - (ra + (rb - ra) * t)


def polygon_sdf(px, py, points):
    d = np.full(px.shape, np.inf)
    inside = np.zeros(px.shape, bool)
    for (ax, ay), (bx, by) in zip(points, points[1:] + points[:1]):
        d = np.minimum(d, segment_sdf(px, py, (ax, ay), (bx, by), 0, 0))
        cross = ((ay > py) != (by > py)) & (px < (bx - ax) * (py - ay) / (by - ay + 1e-12) + ax)
        inside ^= cross
    return np.where(inside, -d, d)


def star_points(cx, cy, outer, inner, n=5, turn=-90.0):
    points = []
    for k in range(2 * n):
        a = math.radians(turn + 180 * k / n)
        r = outer if k % 2 == 0 else inner
        points.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return points


def bezier(a, c, b, steps=10):
    out = []
    for k in range(steps + 1):
        t = k / steps
        out.append(((1 - t) ** 2 * a[0] + 2 * (1 - t) * t * c[0] + t * t * b[0],
                    (1 - t) ** 2 * a[1] + 2 * (1 - t) * t * c[1] + t * t * b[1]))
    return out


def tree_strokes():
    strokes, blossoms = [], []
    base, fork = (0.5, 0.875), (0.5, 0.585)
    strokes.append((base, fork, 0.03, 0.017))
    for dx, dy in ((-0.06, 0.03), (0.06, 0.03), (-0.025, 0.035), (0.025, 0.035)):
        strokes.append(((0.5 + dx * 0.15, 0.86), (0.5 + dx, 0.86 + dy), 0.012, 0.004))
    for k, angle in enumerate((-74, -50, -26, 0, 26, 50, 74)):
        a = math.radians(angle)
        length = 0.25 - 0.02 * abs(angle) / 74
        tip = (fork[0] + length * math.sin(a), fork[1] - length * math.cos(a) * 0.95)
        bend = (fork[0] + 0.4 * length * math.sin(a), fork[1] - 0.75 * length * math.cos(a) - 0.05)
        path = bezier(fork, bend, tip)
        widths = np.linspace(0.0125, 0.004, len(path))
        for p, q, wa, wb in zip(path, path[1:], widths, widths[1:]):
            strokes.append((p, q, wa, wb))
        blossoms.append(tip)
        for side, at in ((-1, 0.45), (1, 0.62), (-1, 0.78)):
            if abs(angle) == 74 and side * angle > 0:
                continue
            p = path[int(at * (len(path) - 1))]
            twig = (p[0] + side * 0.055 * math.cos(a) + 0.02 * math.sin(a), p[1] - 0.045 - side * 0.01 * math.sin(a))
            strokes.append((p, twig, 0.0055, 0.0025))
            blossoms.append(twig)
    return strokes, blossoms


def crown_points():
    pts = [(0.395, 0.175), (0.605, 0.175), (0.615, 0.12), (0.575, 0.145), (0.555, 0.075), (0.525, 0.13),
           (0.5, 0.045), (0.475, 0.13), (0.445, 0.075), (0.425, 0.145), (0.385, 0.12)]
    return pts


def outline(sx, inset):
    corner = 1 - FLAG_NOTCH / FLAG_HEIGHT
    slope = math.hypot(0.5 * sx, 1 - corner) / (0.5 * sx)
    return [(inset, inset * 0.8), (sx - inset, inset * 0.8), (sx - inset, corner - inset * slope),
            (0.5 * sx, 1 - inset * slope * 1.6), (inset, corner - inset * slope)]


def emblem(width=1024, height=1456, samples=2):
    w, h = width * samples, height * samples
    ys, xs = np.mgrid[0:h, 0:w].astype(np.float32)
    px, py = (xs + 0.5) / w, (ys + 0.5) / h
    sx = FLAG_WIDTH / FLAG_HEIGHT
    gx = px * sx
    d = np.full(px.shape, np.inf, np.float32)
    strokes, blossoms = tree_strokes()
    for a, b, ra, rb in strokes:
        d = np.minimum(d, segment_sdf(gx, py, (a[0] * sx, a[1]), (b[0] * sx, b[1]), ra, rb))
    for cx, cy in blossoms:
        d = np.minimum(d, circle_sdf(gx, py, cx * sx, cy, 0.0105))
        for k in range(5):
            a = 2 * math.pi * k / 5 - math.pi / 2
            d = np.minimum(d, circle_sdf(gx, py, cx * sx + 0.011 * math.cos(a), cy + 0.011 * math.sin(a), 0.0068))
    for k in range(7):
        t = (k - 3) / 3
        cx = 0.5 + 0.21 * t
        cy = 0.255 + 0.045 * t * t
        d = np.minimum(d, polygon_sdf(gx, py, [(x * sx, y) for x, y in star_points(cx, cy, 0.026, 0.011, 6)]))
    d = np.minimum(d, polygon_sdf(gx, py, [(x * sx, y) for x, y in crown_points()]))
    for gx_, gy in ((0.5, 0.032), (0.445, 0.062), (0.555, 0.062)):
        d = np.minimum(d, circle_sdf(gx, py, gx_ * sx, gy, 0.009))
    d = np.minimum(d, np.abs(polygon_sdf(gx, py, outline(sx, 0.03))) - 0.0035)
    pixel = 1.0 / h
    cover = np.clip(0.5 - d / pixel, 0, 1)
    cover = cover.reshape(height, samples, width, samples).mean(axis=(1, 3))
    return np.flipud(cover)


def placed(verts, m, t):
    return np.asarray(verts, np.float64) @ np.asarray(m).T + np.asarray(t)


def sword_parts(grip_centre, axis, voxel=0.0007):
    m, t = sword_frame(grip_centre, axis)
    bv, bf = blade()
    leather, rings = grip()
    parts = [('blade', placed(bv, m, t), bf, 'steel', 'sharp')]
    for name, node, material in (('guard', guard(), 'steel'), ('rings', rings, 'steel'), ('grip', leather, 'grip'),
                                 ('pommel', pommel(), 'steel')):
        v, q = sculpt(node, voxel)
        parts.append((name, placed(v, m, t), q, material, 'smooth'))
    return parts


def banner_parts(pole, voxel=0.0008):
    pole = np.asarray(pole, np.float64)
    x, y = pole[0], pole[1]
    shaft_v, shaft_f, shaft_uv = tube((x, y, 0.0), (x, y, POLE_TOP + 0.02), 0.0155, n=14, rings=40, taper=0.82)
    bar_v, bar_f, bar_uv = tube((x - BAR_HALF, y, BAR_Z), (x + BAR_HALF, y, BAR_Z), 0.0105, n=12, rings=16)
    caps = Union([Sphere((x + s * (BAR_HALF + 0.012), y, BAR_Z), 0.019) for s in (-1, 1)]
                 + [Cone((x + s * BAR_HALF, y, BAR_Z), (x + s * (BAR_HALF + 0.03), y, BAR_Z), 0.012, 0.007)
                    for s in (-1, 1)]
                 + [Cone((x, y, POLE_TOP - 0.02), (x, y, POLE_TOP + 0.03), 0.019, 0.017),
                    Torus((x, y, BAR_Z), (1, 0, 0), 0.0165, 0.0055),
                    Cone((x, y, 0.0), (x, y, 0.06), 0.0145, 0.0155)], k=0.003)
    cap_v, cap_q = sculpt(caps, voxel)
    head_v, head_f = spearhead((x, y, POLE_TOP + 0.03))
    flag_v, flag_f, flag_uv = flag_surface(pole)
    return [
        ('pole', shaft_v, shaft_f, 'wood', 'smooth', shaft_uv),
        ('crossbar', bar_v, bar_f, 'wood', 'smooth', bar_uv),
        ('fittings', cap_v, cap_q, 'steel', 'smooth', None),
        ('spearhead', head_v, head_f, 'steel', 'sharp', None),
        ('flag', flag_v, flag_f, 'flag', 'smooth', flag_uv),
    ]
