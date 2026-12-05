"""Mordor, tier 4 of the high-poly study (README.md, The tiers): Detailed, up to 1,000,000 triangles,
smooth-shaded with hard edges kept on rock fractures and made things.

The same arena as ../arenas/mordor.py, the slopes of Orodruin, built with realistic-leaning forms in
the same palette: worn basalt slabs with rounded, chipped edges, surface relief and ash in their pits,
some split by glowing fissures, sunken and heaved at the floor's ragged edge; terrain with ridges,
radial gullies and erosion on a fine grid near the floor, coarser far out, cut by glowing gashes;
rivers of fire with crust plates, hot seams and churning swells between banks of cooled ropy lava;
spurs of columnar basalt and fractured crags with scree at their feet and ash drifted in their lee;
bones, skulls and broken Orc gear beyond the band; iron stakes with chains, hooks and tattered rags;
Mount Doom with its crater, flows and smoke, and Barad-dûr with buttresses, galleries, spikes and the
crown of horns about the Eye.

Most geometry is made with numpy into one accumulator (`Acc`) and becomes a single mesh, so a
million triangles build in reasonable time. Seeded `random.Random` only; the noise is a seeded
gradient noise.
"""

import math
import os
import random
import sys

import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from arena import FLOOR_TOP, Layout, hex_centres, hex_frame, zone  # noqa: E402
from hd import finish_hd  # noqa: E402
from kit import material, reset  # noqa: E402

NAME = 'mordor-4'
CEILING = 1_000_000
FLOOR = (12.0, 12.0)
LAVA_Z = -0.75
TAU = math.tau
SQ3 = 3**0.5

# Materials -----------------------------------------------------------------------------------

PALETTE = {
    # name: (colour, roughness, metallic, emission, strength)
    'slab0': (0x3E3532, 0.9), 'slab1': (0x4A3F3A, 0.9), 'slab2': (0x352E2B, 0.9),
    'slab3': (0x443935, 0.9), 'slab4': (0x3B3431, 0.88), 'slab5': (0x4D413B, 0.9),
    'slabchip': (0x5A4D46, 0.95), 'ashpit': (0x55473F, 1.0),
    'mortar': (0x1C1715, 1.0), 'grit': (0x211A17, 1.0),
    'ash0': (0x3A302C, 1.0), 'ash1': (0x433731, 1.0), 'ash2': (0x302825, 1.0), 'ashlight': (0x52453E, 1.0),
    'scorch': (0x5A2A18, 1.0),
    'rock0': (0x2C2624, 0.9), 'rock1': (0x3A322E, 0.9), 'rock2': (0x241F1D, 0.9), 'rockfresh': (0x463C36, 0.85),
    'basalt0': (0x29231F, 0.8), 'basalt1': (0x332B27, 0.8), 'basalt2': (0x221C1A, 0.8),
    'lava': (0xFF5A14, 0.6, 0.0, 0xFF4A0A, 3.0),
    'lavahot': (0xFFB040, 0.5, 0.0, 0xFF9A2A, 4.0),
    'lavadim': (0xC8380C, 0.7, 0.0, 0xE0380A, 1.8),
    'crust': (0x2A1F1B, 0.85), 'crust2': (0x3A2620, 0.85),
    'crustglow': (0x8A2A10, 0.8, 0.0, 0xFF4A10, 1.4),
    'flow': (0x221B19, 0.62), 'flow2': (0x2A211D, 0.72),
    'ember': (0x7A2A12, 0.8, 0.0, 0xFF4010, 0.9),
    'crack': (0xE0460E, 0.8, 0.0, 0xFF5010, 2.2),
    'crackwall': (0x5A1C0E, 0.9, 0.0, 0xFF3A0A, 0.8),
    'iron': (0x2B2725, 0.6, 0.15), 'rust': (0x4A2C1E, 0.9),
    'rag': (0x5A1E16, 1.0), 'ragdark': (0x2E1410, 1.0),
    'wood': (0x3B2B20, 0.9), 'bone': (0x6E6354, 0.8), 'socket': (0x1A1412, 1.0),
    'eye': (0xFF8A2A, 0.5, 0.0, 0xFF7A1A, 5.0),
    'window': (0xFF6A1A, 0.6, 0.0, 0xFF5010, 2.0),
    'doom': (0x2E2522, 1.0), 'tower': (0x1E1A19, 0.8), 'towertrim': (0x2A2321, 0.8),
    'smoke': (0x2B2320, 1.0), 'smokeglow': (0x3E2018, 1.0, 0.0, 0xFF4010, 0.3),
}
FLAT = {'mortar'}


def make_materials():
    out = {}
    for name, spec in PALETTE.items():
        colour, rough = spec[0], spec[1]
        metal = spec[2] if len(spec) > 2 else 0.0
        if len(spec) > 3:
            out[name] = material(name, colour, roughness=rough, metallic=metal, emission=spec[3], emission_strength=spec[4])
        else:
            out[name] = material(name, colour, roughness=rough, metallic=metal)
    return out


# Geometry accumulator ------------------------------------------------------------------------


def face_normals(verts, faces):
    P = verts[faces]
    if faces.shape[1] == 3:
        return np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0])
    return np.cross(P[:, 2] - P[:, 0], P[:, 3] - P[:, 1])


def orient(verts, faces, inside=None, outward=None):
    """Faces wound to face away from `inside` (a point or one per face) or along `outward`."""
    n = face_normals(verts, faces)
    if outward is not None:
        away = np.broadcast_to(np.asarray(outward, float), n.shape)
    else:
        away = verts[faces].mean(axis=1) - np.asarray(inside, float)
    flip = (n * away).sum(1) < 0
    faces = faces.copy()
    faces[flip] = faces[flip][:, ::-1]
    return faces


class Acc:
    """Collects geometry from many generators into one mesh, with a material index per face."""

    def __init__(self, mats):
        self.lib = mats
        self.mats = []
        self.index = {}
        self.V = []
        self.nv = 0
        self.F = {}
        self.FM = {}

    def m(self, name):
        if name not in self.index:
            self.index[name] = len(self.mats)
            self.mats.append(self.lib[name])
        return self.index[name]

    def add(self, verts, groups):
        """`groups`: (faces, mats, inside, outward) sharing `verts`; unused vertices are dropped."""
        verts = np.asarray(verts, float).reshape(-1, 3)
        out = []
        for faces, mats, inside, outward in groups:
            faces = np.asarray(faces, dtype=np.int64)
            if faces.size == 0:
                continue
            faces = faces.reshape(len(faces), -1)
            if inside is not None or outward is not None:
                faces = orient(verts, faces, inside, outward)
            mats = np.broadcast_to(np.asarray(mats, dtype=np.int64), (len(faces),)).copy()
            out.append((faces, mats))
        if not out:
            return
        used = np.unique(np.concatenate([f.ravel() for f, _ in out]))
        remap = np.full(len(verts), -1, dtype=np.int64)
        remap[used] = np.arange(len(used))
        self.V.append(verts[used])
        base = self.nv
        self.nv += len(used)
        for faces, mats in out:
            k = faces.shape[1]
            self.F.setdefault(k, []).append(remap[faces] + base)
            self.FM.setdefault(k, []).append(mats)

    def triangles(self):
        return sum((k - 2) * sum(len(f) for f in fs) for k, fs in self.F.items())

    def realize(self, name):
        V = np.concatenate(self.V).astype(np.float32)
        loops, starts, mats = [], [], []
        at = 0
        for k in sorted(self.F):
            f = np.concatenate(self.F[k])
            loops.append(f.ravel())
            starts.append(at + np.arange(len(f)) * k)
            at += len(f) * k
            mats.append(np.concatenate(self.FM[k]))
        loops = np.concatenate(loops).astype(np.int32)
        starts = np.concatenate(starts).astype(np.int32)
        mats = np.concatenate(mats).astype(np.int32)
        me = bpy.data.meshes.new(name)
        me.vertices.add(len(V))
        me.vertices.foreach_set('co', V.ravel())
        me.loops.add(len(loops))
        me.polygons.add(len(starts))
        me.polygons.foreach_set('loop_start', starts)
        me.polygons.foreach_set('vertices', loops)
        me.update(calc_edges=True)
        for mat in self.mats:
            me.materials.append(mat)
        me.polygons.foreach_set('material_index', mats)
        me.validate()
        obj = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(obj)
        return obj


def grid_quads(nu, nv):
    """Quads of an nu x nv vertex grid indexed i * nv + j."""
    I, J = np.meshgrid(np.arange(nu - 1), np.arange(nv - 1), indexing='ij')
    a = I * nv + J
    return np.stack([a, a + nv, a + nv + 1, a + 1], -1).reshape(-1, 4)


def tube(points, radii, n, phase=0.0, squash=1.0, cap0=True, cap1=True, closed=False):
    """A tube along `points` (radius per point): vertices, quads with an inside point per quad,
    and end caps as triangle fans. `closed` joins the last point to the first (a ring)."""
    P = np.asarray(points, float)
    m = len(P)
    T = np.empty_like(P)
    for i in range(m):
        if closed:
            a = P[(i + 1) % m] - P[(i - 1) % m]
        else:
            a = P[min(i + 1, m - 1)] - P[max(i - 1, 0)]
        T[i] = a / (np.linalg.norm(a) + 1e-12)
    ref = np.array([0.0, 0.0, 1.0]) if abs(T[0][2]) < 0.9 else np.array([1.0, 0.0, 0.0])
    u = np.cross(T[0], ref)
    u /= np.linalg.norm(u)
    verts = []
    ang = phase + TAU * np.arange(n) / n
    ca, sa = np.cos(ang), np.sin(ang)
    for i in range(m):
        u = u - T[i] * np.dot(u, T[i])
        u /= np.linalg.norm(u)
        v = np.cross(T[i], u)
        verts.append(P[i] + radii[i] * (ca[:, None] * u + squash * sa[:, None] * v))
    verts = np.concatenate(verts)
    rows = m if closed else m - 1
    quads, inside = [], []
    for i in range(rows):
        i2 = (i + 1) % m
        for k in range(n):
            k2 = (k + 1) % n
            quads.append((i * n + k, i * n + k2, i2 * n + k2, i2 * n + k))
            inside.append((P[i] + P[i2]) / 2)
    tris, tin = [], []
    extra = []
    if not closed:
        for end, cap in ((0, cap0), (m - 1, cap1)):
            if not cap or radii[end] <= 1e-6:
                continue
            sign = -1 if end == 0 else 1
            c = len(verts) + len(extra)
            extra.append(P[end] + T[end] * sign * radii[end] * 0.25)
            for k in range(n):
                tris.append((end * n + k, end * n + (k + 1) % n, c))
                tin.append(P[end] - T[end] * sign * radii[end])
    if extra:
        verts = np.concatenate([verts, np.array(extra)])
    return verts, np.array(quads, dtype=np.int64).reshape(-1, 4), np.array(inside).reshape(-1, 3), np.array(tris, dtype=np.int64).reshape(-1, 3), np.array(tin).reshape(-1, 3)


def add_tube(acc, mat, *args, **kwargs):
    verts, quads, qin, tris, tin = tube(*args, **kwargs)
    acc.add(verts, [(quads, mat, qin, None), (tris, mat, tin, None)])


def rot_z(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1.0]])


def rot_x(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[1.0, 0, 0], [0, c, -s], [0, s, c]])


def rot_y(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, 0, s], [0, 1.0, 0], [-s, 0, c]])


# Noise ---------------------------------------------------------------------------------------


def _fade(t):
    return t * t * t * (t * (t * 6 - 15) + 10)


class Noise:
    """Seeded gradient noise in two and three dimensions, about -1 to 1, on numpy arrays."""

    def __init__(self, seed):
        r = random.Random(seed)
        p = list(range(256))
        r.shuffle(p)
        self.p = np.array(p + p, dtype=np.int64)
        self.g2 = np.array([(math.cos(a), math.sin(a)) for a in (r.uniform(0, TAU) for _ in range(256))])
        g3 = []
        while len(g3) < 256:
            v = (r.uniform(-1, 1), r.uniform(-1, 1), r.uniform(-1, 1))
            length = math.sqrt(sum(c * c for c in v))
            if 0.1 < length <= 1:
                g3.append(tuple(c / length for c in v))
        self.g3 = np.array(g3)

    def n2(self, x, y):
        x = np.asarray(x, float)
        y = np.asarray(y, float)
        x0, y0 = np.floor(x), np.floor(y)
        fx, fy = x - x0, y - y0
        xi, yi = x0.astype(np.int64) & 255, y0.astype(np.int64) & 255
        p, g = self.p, self.g2

        def dot(ix, iy, dx, dy):
            h = p[p[ix] + iy]
            return g[h, 0] * dx + g[h, 1] * dy

        u, v = _fade(fx), _fade(fy)
        a = dot(xi, yi, fx, fy)
        b = dot(xi + 1, yi, fx - 1, fy)
        c = dot(xi, yi + 1, fx, fy - 1)
        d = dot(xi + 1, yi + 1, fx - 1, fy - 1)
        top = a + u * (b - a)
        bottom = c + u * (d - c)
        return (top + v * (bottom - top)) * 1.5

    def n3(self, x, y, z):
        x = np.asarray(x, float)
        y = np.asarray(y, float)
        z = np.asarray(z, float)
        x0, y0, z0 = np.floor(x), np.floor(y), np.floor(z)
        fx, fy, fz = x - x0, y - y0, z - z0
        xi, yi, zi = x0.astype(np.int64) & 255, y0.astype(np.int64) & 255, z0.astype(np.int64) & 255
        p, g = self.p, self.g3

        def dot(ix, iy, iz, dx, dy, dz):
            h = p[p[p[ix] + iy] + iz]
            return g[h, 0] * dx + g[h, 1] * dy + g[h, 2] * dz

        u, v, w = _fade(fx), _fade(fy), _fade(fz)
        out = 0
        corners = {}
        for cx in (0, 1):
            for cy in (0, 1):
                for cz in (0, 1):
                    corners[cx, cy, cz] = dot(xi + cx, yi + cy, zi + cz, fx - cx, fy - cy, fz - cz)
        x00 = corners[0, 0, 0] + u * (corners[1, 0, 0] - corners[0, 0, 0])
        x10 = corners[0, 1, 0] + u * (corners[1, 1, 0] - corners[0, 1, 0])
        x01 = corners[0, 0, 1] + u * (corners[1, 0, 1] - corners[0, 0, 1])
        x11 = corners[0, 1, 1] + u * (corners[1, 1, 1] - corners[0, 1, 1])
        y0_ = x00 + v * (x10 - x00)
        y1_ = x01 + v * (x11 - x01)
        out = y0_ + w * (y1_ - y0_)
        return out * 1.4

    def fbm(self, x, y, octaves=4, lacunarity=2.0, gain=0.5):
        total, amp, f, norm = 0.0, 1.0, 1.0, 0.0
        for o in range(octaves):
            total = total + amp * self.n2(np.asarray(x) * f + o * 19.1, np.asarray(y) * f + o * 7.3)
            norm += amp
            amp *= gain
            f *= lacunarity
        return total / norm

    def fbm3(self, x, y, z, octaves=3, lacunarity=2.0, gain=0.5):
        total, amp, f, norm = 0.0, 1.0, 1.0, 0.0
        for o in range(octaves):
            total = total + amp * self.n3(np.asarray(x) * f + o * 19.1, np.asarray(y) * f + o * 7.3, np.asarray(z) * f + o * 3.7)
            norm += amp
            amp *= gain
            f *= lacunarity
        return total / norm

    def ridged(self, x, y, octaves=4, lacunarity=2.0, gain=0.5):
        total, amp, f, norm = 0.0, 1.0, 1.0, 0.0
        for o in range(octaves):
            n = self.n2(np.asarray(x) * f + o * 13.7, np.asarray(y) * f + o * 5.1)
            total = total + amp * (1 - np.minimum(np.abs(n), 1)) ** 2
            norm += amp
            amp *= gain
            f *= lacunarity
        return total / norm


NZ = {k: Noise(s) for k, s in (('warp', 11), ('hill', 12), ('ripple', 13), ('gully', 14), ('lava', 16), ('rock', 17), ('slab', 18), ('rope', 19), ('patch', 20), ('doom', 21), ('smoke', 22))}


def sm(t):
    t = np.clip(t, 0.0, 1.0)
    return t * t * (3 - 2 * t)


def box_dist(x, y, half=FLOOR):
    dx = np.maximum(np.abs(x) - half[0], 0.0)
    dy = np.maximum(np.abs(y) - half[1], 0.0)
    return np.hypot(dx, dy)


# The board and the room it needs ------------------------------------------------------------

CENTRES = np.array([(c.x, c.y) for c in hex_centres()])


def on_board(x, y, margin=1.15, bench=True):
    """Numpy `arena.on_board_or_bench`."""
    x = np.asarray(x, float)
    y = np.asarray(y, float)
    dx = np.abs(x[..., None] - CENTRES[:, 0])
    dy = np.abs(y[..., None] - CENTRES[:, 1])
    inside = ((dx <= margin * SQ3 / 2) & (dy <= margin) & (dy <= margin - dx / SQ3)).any(-1)
    if bench:
        inside = inside | ((np.abs(x) < 8.0) & (np.abs(y + 7.45) < 1.1))
    return inside


# The land ------------------------------------------------------------------------------------


def far_centre(x):
    return 17.5 + 2.5 * np.sin(x * 0.12) + 0.5 * np.sin(x * 0.31 + 1.3)


def right_centre(y):
    return 17.0 + 1.8 * np.sin(y * 0.15 + 1) + 0.4 * np.sin(y * 0.37 + 0.4)


def channels(x, y):
    """1 in a river of fire, 0 out of it: one across the far side, one down the right into it."""
    far = 1 - sm(np.abs(y - far_centre(x)) / 2.6)
    right = (1 - sm(np.abs(x - right_centre(y)) / 2.0)) * sm((y + 30) / 6) * (1 - sm((y - 19) / 4))
    return far, right


def channel(x, y):
    far, right = channels(x, y)
    return np.maximum(far, right)


def make_fissures():
    """Glowing gashes in the ash beyond the floor, from its edge outwards."""
    jitter = random.Random(81)
    out = []
    tries = 0
    while len(out) < 9 and tries < 400:
        tries += 1
        side = jitter.randrange(4)
        s = jitter.uniform(-11, 11)
        r = jitter.uniform(12.6, 13.6)
        x, y = [(s, -r), (r, s), (s, r), (-r, s)][side]
        a = math.atan2(y, x) + jitter.uniform(-0.6, 0.6)
        pts = [(x, y)]
        for _ in range(jitter.randint(6, 11)):
            a += jitter.uniform(-0.45, 0.45)
            step = jitter.uniform(0.7, 1.3)
            x, y = pts[-1][0] + math.cos(a) * step, pts[-1][1] + math.sin(a) * step
            if float(channel(x, y)) > 0.2 or zone(x, y) != 'open':
                break
            pts.append((x, y))
        if len(pts) < 4:
            continue
        out.append((np.array(pts), jitter.uniform(0.28, 0.42), jitter.uniform(0.35, 0.55)))
    return out


FISSURES = make_fissures()


def polyline_dist(x, y, pts):
    """Distance from points to a polyline and how far along it the nearest point is (0 to 1)."""
    seg = np.diff(pts, axis=0)
    lens = np.hypot(seg[:, 0], seg[:, 1])
    cum = np.concatenate([[0], np.cumsum(lens)])
    total = cum[-1]
    best = np.full(np.shape(x), np.inf)
    along = np.zeros(np.shape(x))
    for k in range(len(seg)):
        px, py = pts[k]
        dx, dy = seg[k]
        t = np.clip(((x - px) * dx + (y - py) * dy) / (lens[k] ** 2 + 1e-12), 0, 1)
        d = np.hypot(x - (px + t * dx), y - (py + t * dy))
        closer = d < best
        best = np.where(closer, d, best)
        along = np.where(closer, (cum[k] + t * lens[k]) / total, along)
    return best, along


def fissure_carve(x, y):
    carve = np.zeros(np.shape(x))
    for pts, width, depth in FISSURES:
        lo, hi = pts.min(0) - 1.0, pts.max(0) + 1.0
        near = (x > lo[0]) & (x < hi[0]) & (y > lo[1]) & (y < hi[1])
        if not np.any(near):
            continue
        d, along = polyline_dist(x[near], y[near], pts)
        taper = sm(along / 0.25) * sm((1 - along) / 0.35)
        w = width * (0.4 + 0.6 * taper) * (1 + 0.25 * NZ['ripple'].n2(x[near] * 2.1, y[near] * 2.1))
        prof = 1 - sm(d / np.maximum(w, 1e-3))
        carve[near] = np.maximum(carve[near], depth * taper * prof**0.7)
    return carve


def terrain(x, y, fissures=True):
    """The ground's height: ash plains round the floor rising into ridged hills, radial gullies, the
    rivers' channels and the gashes cut in."""
    x, y = np.broadcast_arrays(np.asarray(x, float), np.asarray(y, float))
    shape = x.shape
    x, y = x.ravel(), y.ravel()
    d = box_dist(x, y)
    rough = 0.6 * np.sin(x * 0.41 + 0.3) * np.sin(y * 0.37 + 0.9) + 0.35 * np.sin(x * 0.9 + y * 0.7)
    base = FLOOR_TOP - 0.1 + sm(d / 5) * (0.3 + np.maximum(rough, -0.35)) + sm((d - 14) / 25) * 3.5
    w = NZ['warp'].fbm(x * 0.05, y * 0.05, 2)
    hills = NZ['hill'].ridged(x * 0.04 + w, y * 0.04 - w, 4)
    base = base + sm((d - 9) / 30) * hills * 7.0
    base = base + sm(d / 4) * NZ['ripple'].fbm(x * 0.32, y * 0.32, 4) * (0.09 + 0.012 * d)
    ang = np.arctan2(y, x)
    g = 1 - np.abs(np.sin(ang * 21 + NZ['gully'].fbm(x * 0.05, y * 0.05, 3) * 2.5))
    base = base - g**5 * sm((d - 2.5) / 10) * (0.16 + d * 0.025)
    # Fine erosion streaks running down the slopes.
    streak = (1 - np.minimum(np.abs(NZ['gully'].n3(np.cos(ang) * 9, np.sin(ang) * 9, np.hypot(x, y) * 0.12)), 1)) ** 2
    base = base - streak**3 * sm((d - 6) / 12) * 0.35
    if fissures:
        base = base - fissure_carve(x, y)
    ch = channel(x, y)
    return (base - ch * (base - LAVA_Z + 1.0)).reshape(shape)


def axis(lo, hi, flo, fhi, step, grow=1.1, maxstep=7.0):
    """Coordinates from lo to hi: `step` apart between flo and fhi, growing apart beyond."""
    n = max(1, int(round((fhi - flo) / step)))
    fine = list(np.linspace(flo, fhi, n + 1))
    left, x, s = [], flo, step
    while x > lo + 1e-6:
        s = min(s * grow, maxstep)
        x = max(x - s, lo)
        left.append(x)
    right, x, s = [], fhi, step
    while x < hi - 1e-6:
        s = min(s * grow, maxstep)
        x = min(x + s, hi)
        right.append(x)
    return np.array(left[::-1] + fine + right)


# The floor of slabs --------------------------------------------------------------------------

BED_Z = FLOOR_TOP - 0.2
SLAB_D = 0.07  # depth of a crack's groove


def make_cracks():
    """Glowing cracks across the floor round the board, off the hexes, some forking."""
    jitter = random.Random(31)
    out = []
    while len(out) < 30:
        x, y = jitter.uniform(-13, 13), jitter.uniform(-13, 13)
        if on_board(x, y, 1.15) or max(abs(x), abs(y)) > 12.2:
            continue
        a = jitter.uniform(0, TAU)
        pts = [(x, y)]
        for _ in range(jitter.randint(4, 8)):
            a += jitter.uniform(-0.55, 0.55)
            step = jitter.uniform(0.3, 0.7)
            p = (pts[-1][0] + math.cos(a) * step, pts[-1][1] + math.sin(a) * step)
            if on_board(p[0], p[1], 1.1) or max(abs(p[0]), abs(p[1])) > 12.4:
                break
            pts.append(p)
        if len(pts) < 3:
            continue
        out.append((np.array(pts), jitter.uniform(0.75, 1.25)))
        if jitter.random() < 0.45 and len(pts) > 3:
            k = jitter.randrange(1, len(pts) - 1)
            b = a + jitter.choice((-1, 1)) * jitter.uniform(0.6, 1.1)
            fork = [pts[k]]
            for _ in range(jitter.randint(2, 4)):
                b += jitter.uniform(-0.4, 0.4)
                step = jitter.uniform(0.25, 0.5)
                p = (fork[-1][0] + math.cos(b) * step, fork[-1][1] + math.sin(b) * step)
                if on_board(p[0], p[1], 1.1):
                    break
                fork.append(p)
            if len(fork) > 2:
                out.append((np.array(fork), 0.7))
    return out


class Piece:
    """A basalt slab or a piece of one: a convex quad (counter-clockwise from above), its top worn,
    rounded and chipped at the edges, with relief, ash in its pits and the grooves of cracks."""

    def __init__(self, corners, t0, tilt, mat, rnd, where, cracks, glow_edges=(), step=0.075):
        self.c = np.asarray(corners, float)
        self.centre = self.c.mean(0)
        self.t0, self.tilt, self.mat, self.where = t0, tilt, mat, where
        self.glow_edges = set(glow_edges)
        self.step = step
        b = np.roll(self.c, -1, 0)
        e = b - self.c
        self.len = np.hypot(e[:, 0], e[:, 1])
        self.nl = np.stack([-e[:, 1], e[:, 0]], 1) / self.len[:, None]
        calm = where == 'court'
        self.R = rnd.uniform(0.03, 0.05) if calm else rnd.uniform(0.04, 0.08)
        self.rc = rnd.uniform(0.05, 0.12) if calm else rnd.uniform(0.08, 0.25)
        self.amp = 0.55 if calm else 1.0
        self.off = (rnd.uniform(0, 100), rnd.uniform(0, 100))
        self.chips = []
        for _ in range(rnd.randint(0, 2) if calm else rnd.randint(1, 4)):
            k = rnd.randrange(4)
            s = rnd.choice((rnd.uniform(0.1, 0.9), 0.0, 1.0))
            r = rnd.uniform(0.04, 0.08) if calm else rnd.uniform(0.06, 0.16)
            p = self.c[k] + e[k] * s - self.nl[k] * r * rnd.uniform(0.2, 0.5)
            self.chips.append((p[0], p[1], r))
        lo, hi = self.c.min(0) - 0.12, self.c.max(0) + 0.12
        self.lo, self.hi = self.c.min(0), self.c.max(0)
        self.cracks = []
        for pts, strength in cracks:
            if (pts[:, 0].max() < lo[0] or pts[:, 0].min() > hi[0] or pts[:, 1].max() < lo[1] or pts[:, 1].min() > hi[1]):
                continue
            self.cracks.append((pts, strength))
        if self.cracks:
            self.step = min(self.step, 0.06)

    def edist(self, X, Y):
        """How far inside the slab's worn outline a point is (negative outside it)."""
        d = np.stack([(X - self.c[k, 0]) * self.nl[k, 0] + (Y - self.c[k, 1]) * self.nl[k, 1] for k in range(4)], -1)
        d.sort(-1)
        a, b = d[..., 0], d[..., 1]
        rc = self.rc
        corner = (a < rc) & (b < rc)
        E = np.where(corner, rc - np.hypot(rc - a, rc - b), a)
        for cx, cy, r in self.chips:
            E = np.minimum(E, np.hypot(X - cx, Y - cy) - r)
        return E

    def groove(self, X, Y):
        G = np.zeros(np.shape(X))
        for pts, strength in self.cracks:
            d, along = polyline_dist(X, Y, pts)
            taper = sm(along / 0.12) * sm((1 - along) / 0.2) * strength
            d = d + 0.008 * NZ['slab'].n2(X * 23, Y * 23)
            wf = 0.03 + 0.016 * taper
            wl = 0.05
            prof = np.where(d < wf, 1.0, np.where(d < wf + wl, 0.5 + 0.5 * np.cos(np.pi * np.clip((d - wf) / wl, 0, 1)), 0.0))
            G = np.maximum(G, SLAB_D * np.minimum(taper, 1.0) * prof)
        return G

    def relief(self, X, Y, E):
        n = NZ['slab']
        ox, oy = self.off
        r = 0.005 * n.fbm(X * 2.6 + ox, Y * 2.6 + oy, 3)
        pits = np.maximum(n.n2(X * 6.5 + oy, Y * 6.5 + ox) - 0.42, 0) / 0.58
        r = r - 0.012 * pits**1.5
        r = r - 0.006 * sm(E / 0.5)
        return r * self.amp, pits

    def z(self, X, Y):
        E = self.edist(X, Y)
        R = self.R
        inner = np.sqrt(np.maximum(R * R - (R - np.clip(E, 0, R)) ** 2, 0))
        drop = np.where(E >= R, 0.0, np.where(E >= 0, R - inner, R + (-E) * 1.8))
        drop = np.minimum(drop, 0.2)
        G = self.groove(X, Y) if self.cracks else np.zeros(np.shape(X))
        rel, pits = self.relief(X, Y, E)
        Z = self.t0 + self.tilt[0] * (X - self.centre[0]) + self.tilt[1] * (Y - self.centre[1]) + rel - np.maximum(drop, G)
        return Z, E, G, pits

    def contains(self, x, y, inset=0.0):
        return all((x - self.c[k, 0]) * self.nl[k, 0] + (y - self.c[k, 1]) * self.nl[k, 1] >= inset for k in range(4))

    def build(self, acc, hidden=False):
        def coords(length):
            if hidden:
                inner = np.linspace(0.06, length - 0.06, 4)
                edge = [0.0, 0.02]
            else:
                n = max(2, int(round((length - 0.16) / self.step)) + 1)
                inner = np.linspace(0.08, length - 0.08, n)
                edge = [0.0, 0.009, 0.026, 0.05]
            return np.concatenate([edge, inner, [length - e for e in edge[::-1]]]) / length

        lu = (self.len[0] + self.len[2]) / 2
        lv = (self.len[1] + self.len[3]) / 2
        U, Vv = np.meshgrid(coords(lu), coords(lv), indexing='ij')
        nu, nv = U.shape
        c0, c1, c2, c3 = self.c
        XY = ((1 - U) * (1 - Vv))[..., None] * c0 + (U * (1 - Vv))[..., None] * c1 + (U * Vv)[..., None] * c2 + ((1 - U) * Vv)[..., None] * c3
        X, Y = XY[..., 0].ravel(), XY[..., 1].ravel()
        Z, E, G, pits = self.z(X, Y)
        top = np.stack([X, Y, Z], 1)
        quads = grid_quads(nu, nv)
        avg = lambda a: a[quads].mean(1)  # noqa: E731
        mats = np.full(len(quads), acc.m(self.mat))
        if not hidden:
            mats[avg(E) < -0.004] = acc.m('slabchip')
        # The sides, down from the boundary loop.
        idx = np.arange(nu * nv).reshape(nu, nv)
        loop = np.concatenate([idx[:, 0], idx[-1, 1:], idx[-2::-1, -1], idx[0, -2:0:-1]])
        n = len(loop)
        base = self.t0 + self.tilt[0] * (X[loop] - self.centre[0]) + self.tilt[1] * (Y[loop] - self.centre[1])
        mid = np.minimum(Z[loop] - 0.02, base - 0.1)
        low = base - 0.3
        side = np.concatenate([top, np.stack([X[loop], Y[loop], mid], 1), np.stack([X[loop], Y[loop], low], 1)])
        N = len(top)
        k = np.arange(n)
        k2 = (k + 1) % n
        upper = np.stack([loop[k], loop[k2], N + k2, N + k], 1)
        lower = np.stack([N + k, N + k2, N + n + k2, N + n + k], 1)
        lower_mats = np.full(n, acc.m(self.mat))
        if self.glow_edges:
            px, py = X[loop], Y[loop]
            for e in self.glow_edges:
                d = (px - self.c[e, 0]) * self.nl[e, 0] + (py - self.c[e, 1]) * self.nl[e, 1]
                on = (np.abs(d) < 0.01) & (np.abs(np.roll(d, -1)) < 0.01)
                lower_mats[on] = acc.m('crackwall')
        inside = np.array([self.centre[0], self.centre[1], self.t0 - 0.15])
        acc.add(side, [(quads, mats, None, (0, 0, 1)), (upper, acc.m(self.mat), inside, None), (lower, lower_mats, inside, None)])


def slab_floor(acc, cracks):
    """The floor: 2-unit slabs over |x|, |y| < 12, level in the court, tipped beyond it, ragged at the
    edge, where some are split by glowing fissures, heaved up or sunk into the ash."""
    jitter = random.Random(5)
    slab_mats = [f'slab{i}' for i in range(6)]
    pieces = []
    seams = []
    # Glowing seams between slabs: chosen first, so the slabs' sides beside them glow too.
    glowing = set()
    for i in range(-6, 7):
        for j in range(-6, 6):
            for vertical in (True, False):
                x, y = (i * 2.0, (j + 0.5) * 2.0) if vertical else ((j + 0.5) * 2.0, i * 2.0)
                if abs(x) > 11.0 or abs(y) > 11.0:
                    continue
                if on_board(x, y, 1.25) or on_board(x + (0 if vertical else 0.9), y + (0.9 if vertical else 0), 1.25) or on_board(x - (0 if vertical else 0.9), y - (0.9 if vertical else 0), 1.25):
                    continue
                p = 0.08 if zone(x, y) == 'court' else 0.3
                if jitter.random() < p:
                    glowing.add((vertical, i, j))
    for i in range(-6, 6):
        for j in range(-6, 6):
            cx, cy = (i + 0.5) * 2.0, (j + 0.5) * 2.0
            where = zone(cx, cy)
            out = float(box_dist(cx, cy, (9.0, 9.0))) / 3.0
            rnd = random.Random(1000 + (i + 6) * 20 + j)
            if jitter.random() < out * 0.9:
                if out > 0.3 and rnd.random() < 0.55:
                    fragments(acc, pieces, cx, cy, rnd, cracks, slab_mats)
                continue
            g = [rnd.uniform(0.035, 0.065) for _ in range(4)]
            x0, x1, y0, y1 = cx - 1 + g[0], cx + 1 - g[1], cy - 1 + g[2], cy + 1 - g[3]
            glow = set()
            if (False, j, i) in glowing:
                glow.add(0)
            if (True, i + 1, j) in glowing:
                glow.add(1)
            if (False, j + 1, i) in glowing:
                glow.add(2)
            if (True, i, j) in glowing:
                glow.add(3)
            for e in glow:
                seams.append(((x0, y0), (x1, y0)) if e == 0 else ((x1, y0), (x1, y1)) if e == 1 else ((x0, y1), (x1, y1)) if e == 2 else ((x0, y0), (x0, y1)))
            sink = rnd.uniform(-0.022, 0.008)
            tilt = (0.0, 0.0)
            mat = rnd.choice(slab_mats)
            step = 0.085 if where != 'open' else 0.095
            if where != 'court':
                sink += rnd.uniform(-0.03, 0.0)
                t = math.radians(1.2)
                tilt = (rnd.uniform(-t, t), rnd.uniform(-t, t))
            edge = out > 0.0
            if edge:
                # Heaved or sunk at the ragged edge.
                kind = rnd.random()
                if kind < 0.3:
                    sink -= rnd.uniform(0.06, 0.2)
                elif kind < 0.55:
                    t = math.radians(rnd.uniform(3, 7))
                    a = rnd.uniform(0, TAU)
                    tilt = (math.cos(a) * t, math.sin(a) * t)
                    sink += rnd.uniform(0.02, 0.08)
            t0 = FLOOR_TOP + sink
            split = where != 'court' and rnd.random() < (0.35 if edge else 0.22)
            if split:
                gap = rnd.uniform(0.03, 0.06)
                lit = rnd.random() < 0.7
                if rnd.random() < 0.5:
                    ya, yb = y0 + (y1 - y0) * rnd.uniform(0.3, 0.7), y0 + (y1 - y0) * rnd.uniform(0.3, 0.7)
                    a = [(x0, y0), (x1, y0), (x1, yb - gap), (x0, ya - gap)]
                    b = [(x0, ya + gap), (x1, yb + gap), (x1, y1), (x0, y1)]
                    ga, gb = ({2} if lit else set()) | (glow & {0, 1, 3}), ({0} if lit else set()) | (glow & {1, 2, 3})
                    cut = ((x0, ya), (x1, yb))
                else:
                    xa, xb = x0 + (x1 - x0) * rnd.uniform(0.3, 0.7), x0 + (x1 - x0) * rnd.uniform(0.3, 0.7)
                    a = [(x0, y0), (xa - gap, y0), (xb - gap, y1), (x0, y1)]
                    b = [(xa + gap, y0), (x1, y0), (x1, y1), (xb + gap, y1)]
                    ga, gb = ({1} if lit else set()) | (glow & {0, 2, 3}), ({3} if lit else set()) | (glow & {0, 1, 2})
                    cut = ((xa, y0), (xb, y1))
                if lit:
                    seams.append(cut)
                for corners, ge in ((a, ga), (b, gb)):
                    t = math.radians(rnd.uniform(0.5, 3.0 if edge else 1.5))
                    ang = rnd.uniform(0, TAU)
                    pt = (tilt[0] + math.cos(ang) * t, tilt[1] + math.sin(ang) * t)
                    pieces.append(Piece(corners, t0 + rnd.uniform(-0.03, 0.02), pt, rnd.choice(slab_mats), rnd, where, cracks, ge, step))
            else:
                pieces.append(Piece([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], t0, tilt, mat, rnd, where, cracks, glow, step))
    for p in pieces:
        p.build(acc, hidden=hidden_piece(p))
    return pieces, seams


def hidden_piece(p):
    """Whether a slab lies wholly under the board's hexes and their frames."""
    u = np.linspace(0.02, 0.98, 9)
    U, Vv = np.meshgrid(u, u, indexing='ij')
    c0, c1, c2, c3 = p.c
    XY = ((1 - U) * (1 - Vv))[..., None] * c0 + (U * (1 - Vv))[..., None] * c1 + (U * Vv)[..., None] * c2 + ((1 - U) * Vv)[..., None] * c3
    return bool(on_board(XY[..., 0], XY[..., 1], 0.995, bench=False).all())


def fragments(acc, pieces, cx, cy, rnd, cracks, slab_mats):
    """A slab broken up at the floor's edge: a few smaller pieces, tipped and half sunk."""
    for _ in range(rnd.randint(1, 3)):
        px, py = cx + rnd.uniform(-0.6, 0.6), cy + rnd.uniform(-0.6, 0.6)
        r = rnd.uniform(0.35, 0.6)
        a0 = rnd.uniform(0, TAU)
        angs = sorted(a0 + TAU * k / 4 + rnd.uniform(-0.35, 0.35) for k in range(4))
        corners = [(px + math.cos(a) * r * rnd.uniform(0.8, 1.1), py + math.sin(a) * r * rnd.uniform(0.8, 1.1)) for a in angs]
        t = math.radians(rnd.uniform(3, 12))
        a = rnd.uniform(0, TAU)
        ground = float(terrain(px, py))
        pieces.append(Piece(corners, ground + rnd.uniform(-0.02, 0.07), (math.cos(a) * t, math.sin(a) * t), rnd.choice(slab_mats), rnd, 'open', [], (), 0.07))


def slab_bed(acc, seams):
    """Grit under the slabs, seen in the gaps, with glowing seams along some of them."""
    xs = np.linspace(-9.9, 9.9, 12)
    X, Y = np.meshgrid(xs, xs, indexing='ij')
    verts = np.stack([X.ravel(), Y.ravel(), np.full(X.size, BED_Z)], 1)
    acc.add(verts, [(grid_quads(12, 12), acc.m('grit'), None, (0, 0, 1))])
    verts, quads = [], []
    jitter = random.Random(91)
    for (ax, ay), (bx, by) in seams:
        length = math.hypot(bx - ax, by - ay)
        n = max(2, int(length / 0.12))
        dx, dy = (bx - ax) / length, (by - ay) / length
        nx, ny = -dy, dx
        base = len(verts)
        for k in range(n + 1):
            t = k / n
            w = 0.022 + 0.012 * jitter.random()
            x, y = ax + (bx - ax) * t, ay + (by - ay) * t
            verts += [(x + nx * w, y + ny * w, BED_Z + 0.004), (x - nx * w, y - ny * w, BED_Z + 0.004)]
        quads += [(base + 2 * k, base + 2 * k + 1, base + 2 * k + 3, base + 2 * k + 2) for k in range(n)]
    acc.add(verts, [(quads, acc.m('crack'), None, (0, 0, 1))])


def crack_strips(acc, cracks, pieces):
    """The glowing floor of each crack: a thin strip down its groove, or in the gap between slabs."""
    verts, quads, mats = [], [], []
    for pts, strength in cracks:
        seg = np.diff(pts, axis=0)
        lens = np.hypot(seg[:, 0], seg[:, 1])
        total = lens.sum()
        n = max(2, int(total / 0.025))
        cum = np.concatenate([[0], np.cumsum(lens)])
        s = np.linspace(0, total, n + 1)
        k = np.clip(np.searchsorted(cum, s, side='right') - 1, 0, len(seg) - 1)
        t = (s - cum[k]) / lens[k]
        P = pts[k] + seg[k] * t[:, None]
        along = s / total
        taper = sm(along / 0.12) * sm((1 - along) / 0.2) * strength
        prev = None
        for q in range(n + 1):
            x, y = P[q]
            dvec = seg[k[q]] / lens[k[q]]
            nx, ny = -dvec[1], dvec[0]
            owner = None
            for p in pieces:
                if p.lo[0] - 0.01 <= x <= p.hi[0] + 0.01 and p.lo[1] - 0.01 <= y <= p.hi[1] + 0.01 and p.contains(x, y):
                    owner = p
                    break
            hw = 0.02 * min(taper[q], 1.0)
            if owner is not None:
                e = float(owner.edist(np.array(x), np.array(y)))
                if e < 0.06 or hw < 0.005:
                    prev = None
                    continue
                offs = np.array([2.1, 1.0, 0.0, -1.0, -2.1]) * hw
                px, py = x + nx * offs, y + ny * offs
                zs = owner.z(px, py)[0] + np.array([0.02, 0.014, 0.009, 0.014, 0.02])
                rows = list(zip(px, py, zs))
                key = id(owner)
            else:
                if max(abs(x), abs(y)) > 10.0 or hw < 0.005:
                    prev = None
                    continue
                offs = np.array([0.06, 0.035, 0.0, -0.035, -0.06])
                rows = [(x + nx * o, y + ny * o, BED_Z + 0.004) for o in offs]
                key = 'gap'
            base = len(verts)
            verts += rows
            if prev is not None and prev[0] == key:
                b = prev[1]
                quads += [(b + i, b + i + 1, base + i + 1, base + i) for i in range(4)]
                mats += [acc.m('crackwall'), acc.m('crack'), acc.m('crack'), acc.m('crackwall')]
            prev = (key, base)
    acc.add(verts, [(quads, np.array(mats), None, (0, 0, 1))])


def piece_at(pieces, x, y):
    for p in pieces:
        if p.lo[0] <= x <= p.hi[0] and p.lo[1] <= y <= p.hi[1] and p.contains(x, y, 0.02):
            return p
    return None


def surface(pieces, x, y):
    """The top of whatever is at (x, y): a slab or the ground."""
    p = piece_at(pieces, x, y)
    if p is not None:
        return float(p.z(np.array([x]), np.array([y]))[0][0])
    return float(terrain(x, y))


GROUND_F, GROUND_N = 26.0, 290

# Ground --------------------------------------------------------------------------------------


def ground(acc):
    """The ash-waste: a fine grid out to 26 from the board, rings coarsening out to 150, the floor
    left out where the slabs lie and the rivers' beds where the lava hides them."""
    F, n = GROUND_F, GROUND_N
    xs = np.linspace(-F, F, n + 1)
    X, Y = np.meshgrid(xs, xs, indexing='ij')
    pts = [np.stack([X.ravel(), Y.ravel()], 1)]
    quads = grid_quads(n + 1, n + 1)
    idx = np.arange((n + 1) ** 2).reshape(n + 1, n + 1)
    sides = [idx[:, 0], idx[-1, :], idx[::-1, -1], idx[0, ::-1]]
    count = (n + 1) ** 2
    tris = []
    r, m, k = F, n, 0
    while r < 150 - 1e-6:
        step = min(0.22 * 1.13**k, 9.0)
        k += 1
        r = min(r + step, 150.0)
        mn = max(4, min(m, int(round(2 * r / (step * 1.3)))))
        corners = np.array([(-r, -r), (r, -r), (r, r), (-r, r)])
        loop = []
        for s in range(4):
            a, b = corners[s], corners[(s + 1) % 4]
            for t in range(mn):
                loop.append(a + (b - a) * t / mn)
        pts.append(np.array(loop))
        new = count + np.arange(4 * mn)
        count += 4 * mn
        new_sides = [np.append(new[s * mn:(s + 1) * mn], new[((s + 1) * mn) % (4 * mn)]) for s in range(4)]
        for s in range(4):
            A, B = sides[s], new_sides[s]
            ma, mb = len(A) - 1, len(B) - 1
            i = j = 0
            while i < ma or j < mb:
                if i < ma and (j == mb or (i + 1) / ma <= (j + 1) / mb):
                    tris.append((A[i], A[i + 1], B[j]))
                    i += 1
                else:
                    tris.append((A[i], B[j + 1], B[j]))
                    j += 1
        sides, m = new_sides, mn
    P = np.concatenate(pts)
    Z = terrain(P[:, 0], P[:, 1])
    verts = np.stack([P[:, 0], P[:, 1], Z], 1)
    tris = np.array(tris)
    # Leave out what the slabs or the lava cover.
    cxy = verts[quads].mean(1)
    keep = ~((np.abs(cxy[:, 0]) < 9.6) & (np.abs(cxy[:, 1]) < 9.6))
    keep &= ~(Z[quads].max(1) < LAVA_Z - 0.25)
    quads = quads[keep]
    tz = Z[tris].max(1)
    tris = tris[~(tz < LAVA_Z - 0.25)]
    ch = channel(P[:, 0], P[:, 1])
    carve = fissure_carve(P[:, 0], P[:, 1])
    n1 = NZ['patch'].fbm(P[:, 0] * 0.12, P[:, 1] * 0.12, 3)
    n2 = NZ['patch'].fbm(P[:, 0] * 0.5 + 40, P[:, 1] * 0.5, 2)

    def pick(faces):
        fn = face_normals(verts, faces)
        slope = 1 - np.abs(fn[:, 2]) / (np.linalg.norm(fn, axis=1) + 1e-12)
        z, c, cv = Z[faces].mean(1), ch[faces].mean(1), carve[faces].mean(1)
        a, b = n1[faces].mean(1), n2[faces].mean(1)
        mats = np.full(len(faces), acc.m('ash0'))
        mats[a > 0.22] = acc.m('ash1')
        mats[a < -0.22] = acc.m('ash2')
        mats[slope > 0.5] = acc.m('rock1')
        mats[(slope > 0.32) & (b < -0.3)] = acc.m('rock0')
        del c, z
        mats[cv > 0.1] = acc.m('rock2')
        return mats

    acc.add(verts, [(quads, pick(quads), None, (0, 0, 1)), (tris, pick(tris), None, (0, 0, 1))])


def fissure_strips(acc):
    """The glowing floor of each gash in the ash, a strip laid in its bottom."""
    step = 2 * GROUND_F / GROUND_N

    def mesh_z(x, y):
        # The ground grid's own surface there, interpolated between its corners.
        fx, fy = (x + GROUND_F) / step, (y + GROUND_F) / step
        i, j = np.floor(fx), np.floor(fy)
        tx, ty = fx - i, fy - j
        z00, z10 = terrain(i * step - GROUND_F, j * step - GROUND_F), terrain((i + 1) * step - GROUND_F, j * step - GROUND_F)
        z01, z11 = terrain(i * step - GROUND_F, (j + 1) * step - GROUND_F), terrain((i + 1) * step - GROUND_F, (j + 1) * step - GROUND_F)
        return (z00 * (1 - tx) + z10 * tx) * (1 - ty) + (z01 * (1 - tx) + z11 * tx) * ty

    for pts, width, depth in FISSURES:
        seg = np.diff(pts, axis=0)
        lens = np.hypot(seg[:, 0], seg[:, 1])
        cum = np.concatenate([[0], np.cumsum(lens)])
        total = cum[-1]
        n = max(2, int(total / 0.06))
        sv = np.linspace(0, total, n + 1)
        k = np.clip(np.searchsorted(cum, sv, side='right') - 1, 0, len(seg) - 1)
        t = (sv - cum[k]) / lens[k]
        P = pts[k] + seg[k] * t[:, None]
        along = sv / total
        taper = sm(along / 0.25) * sm((1 - along) / 0.35)
        D = seg[k] / lens[k][:, None]
        N = np.stack([-D[:, 1], D[:, 0]], 1)
        hw = (0.02 + 0.07 * taper)[:, None]
        rows = [P + N * hw, P, P - N * hw]
        verts = []
        for q in range(n + 1):
            for r, lift in zip(rows, (0.03, 0.015, 0.03)):
                x, y = r[q]
                verts.append((x, y, max(float(terrain(x, y)), float(mesh_z(x, y))) + lift))
        quads = []
        for q in range(n):
            if taper[q] < 0.05 and taper[q + 1] < 0.05:
                continue
            b = 3 * q
            quads += [(b, b + 1, b + 4, b + 3), (b + 1, b + 2, b + 5, b + 4)]
        acc.add(verts, [(quads, acc.m('crack'), None, (0, 0, 1))])


# Rivers of fire -------------------------------------------------------------------------------


def lava_surface(x, y):
    far, right = channels(x, y)
    w = far / (far + right + 1e-6)
    n = NZ['lava']
    along_far = n.fbm(x * 0.35, y * 1.1, 3)
    along_right = n.fbm(x * 1.1 + 50, y * 0.35, 3)
    swell = w * along_far + (1 - w) * along_right
    return LAVA_Z + 0.06 * swell + 0.02 * np.sin(x * 1.3 + y * 0.4) * np.sin(y * 1.1 - x * 0.3)


def lava(acc):
    xs = axis(-130, 130, -36, 36, 0.25)
    ys = axis(-40, 27, -32, 27, 0.25)
    X, Y = np.meshgrid(xs, ys, indexing='ij')
    X, Y = X.ravel(), Y.ravel()
    quads = grid_quads(len(xs), len(ys))
    T = terrain(X, Y, fissures=False)
    cxy = np.stack([X[quads].mean(1), Y[quads].mean(1)], 1)
    keep = (T[quads].min(1) < LAVA_Z + 0.25) | (channel(cxy[:, 0], cxy[:, 1]) > 0.35)
    quads = quads[keep]
    cxy = cxy[keep]
    Z = lava_surface(X, Y)
    verts = np.stack([X, Y, Z], 1)
    mats = np.full(len(quads), acc.m('lava'))
    acc.add(verts, [(quads, mats, None, (0, 0, 1))])


def river_frames():
    """Each river as (point of a station along it, across direction) functions and the stretch seen."""
    def far(s, u):
        return s, far_centre(s) + u

    def right(s, u):
        return right_centre(s) + u, s

    return far, right


def clip(poly, n, offset):
    """The part of a convex polygon where p . n <= offset."""
    out = []
    m = len(poly)
    for k in range(m):
        a, b = poly[k], poly[(k + 1) % m]
        da, db = a[0] * n[0] + a[1] * n[1] - offset, b[0] * n[0] + b[1] * n[1] - offset
        if da <= 0:
            out.append(a)
        if (da < 0) != (db < 0) and da != db:
            t = da / (da - db)
            out.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
    return out


def crust(acc):
    """Plates of cooled crust riding the lava, tiled like cracked ice with hot seams between them:
    crowded along the banks, broken up in the open middle of each river."""
    jitter = random.Random(101)
    far, right = river_frames()
    verts, tris, quads, tmats, qmats, tin, qin = [], [], [], [], [], [], []
    for frame, lo, hi in ((far, -72, 72), (right, -30, 16.5)):
        seeds = []
        s = lo
        while s < hi:
            for row in range(5):
                if jitter.random() < 0.15:
                    continue
                u = -1.3 + row * 0.65 + jitter.uniform(-0.25, 0.25)
                seeds.append((s + jitter.uniform(-0.4, 0.4) + (0.4 if row % 2 else 0), u))
            s += jitter.uniform(0.6, 1.1)
        seeds = np.array(seeds)
        for i, (si, ui) in enumerate(seeds):
            keep = 0.12 + 0.88 * float(sm((abs(ui) - 0.2) / 0.75))
            if jitter.random() > keep:
                continue
            poly = [(si - 1.5, ui - 1.2), (si + 1.5, ui - 1.2), (si + 1.5, ui + 1.2), (si - 1.5, ui + 1.2)]
            near = np.nonzero((np.abs(seeds[:, 0] - si) < 2.4) & (np.abs(seeds[:, 1] - ui) < 2.0))[0]
            seam = jitter.uniform(0.035, 0.07)
            for j in near:
                if j == i:
                    continue
                d = seeds[j] - seeds[i]
                length = math.hypot(d[0], d[1])
                n = (d[0] / length, d[1] / length)
                mid = (seeds[i] + seeds[j]) / 2
                poly = clip(poly, n, mid[0] * n[0] + mid[1] * n[1] - seam / 2)
                if len(poly) < 3:
                    break
            poly = clip(poly, (0, 1), 1.38)
            poly = clip(poly, (0, -1), 1.38) if len(poly) >= 3 else poly
            if len(poly) < 3:
                continue
            P = np.array(poly)
            area = 0.5 * abs(np.dot(P[:, 0], np.roll(P[:, 1], -1)) - np.dot(P[:, 1], np.roll(P[:, 0], -1)))
            if area < 0.06:
                continue
            wx, wy = frame(P[:, 0], P[:, 1])
            W = np.stack([np.asarray(wx, float) * np.ones(len(P)), np.asarray(wy, float) * np.ones(len(P))], 1)
            c = W.mean(0)
            if float(channel(c[0], c[1])) < 0.55 or float(terrain(c[0], c[1], False)) > LAVA_Z - 0.05:
                continue
            plate(verts, tris, quads, tmats, qmats, tin, qin, acc, W, jitter)
    acc.add(np.array(verts), [(np.array(tris), np.array(tmats), np.array(tin), None), (np.array(quads), np.array(qmats), np.array(qin), None)])


def plate(verts, tris, quads, tmats, qmats, tin, qin, acc, W, jitter):
    """One crust plate over the outline W: a low dome, its rim sunk in the lava and glowing."""
    c = W.mean(0)
    # Each side broken at its middle, pushed a little in or out, so the rims are ragged.
    mids = (W + np.roll(W, -1, 0)) / 2
    mids = c + (mids - c) * np.array([[jitter.uniform(0.9, 1.04)] for _ in range(len(W))])
    W = np.stack([W, mids], 1).reshape(-1, 2)
    k = len(W)
    rings = [(1.0, -0.03), (0.9, 0.022), (0.68, 0.045), (0.36, 0.058)]
    base = len(verts)
    zc = float(lava_surface(c[0], c[1]))
    verts.append((c[0], c[1], zc + 0.066 + jitter.uniform(-0.008, 0.01)))
    for scale, lift in rings:
        P = c + (W - c) * scale
        Z = lava_surface(P[:, 0], P[:, 1]) + lift + np.array([jitter.uniform(-0.007, 0.007) for _ in range(k)])
        verts.extend(zip(P[:, 0], P[:, 1], Z))
    centre = (c[0], c[1], zc - 0.3)
    top = acc.m(jitter.choice(('crust', 'crust', 'crust2')))
    inner = base + 1 + (len(rings) - 1) * k
    for j in range(k):
        tris.append((base, inner + j, inner + (j + 1) % k))
        tmats.append(top)
        tin.append(centre)
    for r in range(len(rings) - 1):
        for j in range(k):
            a, b = base + 1 + r * k + j, base + 1 + r * k + (j + 1) % k
            quads.append((a, b, b + k, a + k))
            qmats.append(acc.m('crustglow') if r == 0 else top)
            qin.append(centre)


def banks(acc):
    """Banks of cooled, ropy lava along both sides of both rivers, hot at the lava's edge."""
    far, right = river_frames()
    for frame, side, lo, hi in ((far, -1, -40, 12.8), (far, 1, -34, 34), (right, -1, -30, 12.5), (right, 1, -22, 13.0)):
        ns = int((hi - lo) / 0.14)
        nu = 25
        s = np.linspace(lo, hi, ns + 1)
        t = np.linspace(0, 1, nu)
        S, Tt = np.meshgrid(s, t, indexing='ij')
        lobe = 2.15 + 0.55 * NZ['rope'].fbm(S * 0.16 + side * 10, 3.0, 2) + 0.25 * np.sin(S * 0.9 + side)
        u0 = 0.95
        U = u0 + Tt * (lobe - u0)
        x, y = frame(S, side * U)
        x, y = np.asarray(x, float) * np.ones_like(S), np.asarray(y, float) * np.ones_like(S)
        base = terrain(x, y, fissures=False)
        lift = 0.16 * sm(Tt / 0.22) * (1 - sm((Tt - 0.35) / 0.6)) + 0.05 * sm(Tt / 0.2) - 0.08 * sm((Tt - 0.8) / 0.2)
        phase = (U - u0) / 0.5 + 0.8 * np.sin(S * 0.5 + side) + 0.6 * NZ['rope'].fbm(S * 0.3, U * 0.5 + 9, 2)
        rope = (0.5 + 0.5 * np.cos(TAU * phase)) ** 1.6
        env = sm(Tt / 0.12) * (1 - sm((Tt - 0.6) / 0.35))
        Z = base + lift + 0.075 * rope * env
        Z = np.maximum(Z, LAVA_Z - 0.1)
        verts = np.stack([x.ravel(), y.ravel(), Z.ravel()], 1)
        quads = grid_quads(ns + 1, nu)
        tf = Tt.ravel()[quads].mean(1)
        rf = rope.ravel()[quads].mean(1)
        pf = NZ['patch'].fbm(x.ravel()[quads].mean(1) * 0.6, y.ravel()[quads].mean(1) * 0.6, 2)
        mats = np.full(len(quads), acc.m('flow'))
        mats[pf > 0.15] = acc.m('flow2')
        mats[tf < 0.06] = acc.m('ember')
        del rf
        mats[tf > 0.88] = acc.m('ash2')
        acc.add(verts, [(quads, mats, None, (0, 0, 1))])


# Rock ----------------------------------------------------------------------------------------


def fracture(verts, rnd, centre, size, planes):
    """Flattens the rock beyond a few random planes, as if split off: returns which plane, if any,
    each vertex was pressed onto (-1 for none)."""
    hit = np.full(len(verts), -1)
    for k in range(planes):
        a = rnd.uniform(0, TAU)
        nz = rnd.uniform(-0.25, 0.75)
        n = np.array([math.cos(a), math.sin(a), nz])
        n /= np.linalg.norm(n)
        q = centre + n * size * rnd.uniform(0.45, 0.8)
        d = (verts - q) @ n
        over = d > 0
        verts[over] -= np.outer(d[over], n)
        hit[over] = k
    return hit


def icosphere(sub):
    t = (1 + 5**0.5) / 2
    verts = [(-1, t, 0), (1, t, 0), (-1, -t, 0), (1, -t, 0), (0, -1, t), (0, 1, t), (0, -1, -t), (0, 1, -t), (t, 0, -1), (t, 0, 1), (-t, 0, -1), (-t, 0, 1)]
    verts = [np.array(v, float) / np.linalg.norm(v) for v in verts]
    faces = [(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)]
    for _ in range(sub):
        cache = {}

        def mid(a, b):
            key = (min(a, b), max(a, b))
            if key not in cache:
                v = verts[a] + verts[b]
                verts.append(v / np.linalg.norm(v))
                cache[key] = len(verts) - 1
            return cache[key]

        new = []
        for a, b, c in faces:
            ab, bc, ca = mid(a, b), mid(b, c), mid(c, a)
            new += [(a, ab, ca), (b, bc, ab), (c, ca, bc), (ab, bc, ca)]
        faces = new
    verts = np.array(verts)
    faces = orient(verts, np.array(faces), inside=(0, 0, 0))
    return verts, faces


def rock_templates():
    """Broken stones of a few kinds: pebbles, stones and boulders, each with fractured faces."""
    out = []
    for k in range(18):
        sub = 0 if k < 6 else (1 if k < 14 else 2)
        rnd = random.Random(300 + k)
        v, f = icosphere(sub)
        v = v * (1 + 0.22 * NZ['rock'].fbm3(v[:, 0] * 1.3 + k * 3.1, v[:, 1] * 1.3, v[:, 2] * 1.3, 2)[:, None])
        hit = fracture(v, rnd, np.zeros(3), 1.0, 2 if sub == 0 else 3)
        v[:, 2] = np.maximum(v[:, 2], -0.55)
        fresh = (hit[f] >= 0).all(1) & (hit[f] == hit[f][:, :1]).all(1)
        out.append((v, f, fresh))
    return out


class Rocks:
    """Many stones placed from the templates, gathered and added at once."""

    def __init__(self, acc):
        self.acc = acc
        self.tpl = rock_templates()
        self.verts, self.faces, self.mats = [], [], []
        self.n = 0

    def place(self, x, y, z, size, rnd, kind=None, flat=0.7, mat=None):
        if kind is None:
            kind = rnd.randrange(6) if size < 0.12 else (6 + rnd.randrange(8) if size < 0.45 else 14 + rnd.randrange(4))
        v, f, fresh = self.tpl[kind]
        M = rot_z(rnd.uniform(0, TAU)) @ rot_x(rnd.uniform(-0.3, 0.3)) @ np.diag([size * rnd.uniform(0.85, 1.25), size * rnd.uniform(0.75, 1.1), size * flat * rnd.uniform(0.8, 1.2)])
        w = v @ M.T + np.array([x, y, z + size * flat * 0.3])
        self.verts.append(w)
        self.faces.append(f + self.n)
        self.n += len(w)
        acc = self.acc
        m = np.full(len(f), acc.m(mat or rnd.choice(('rock0', 'rock1', 'rock2'))))
        m[fresh] = acc.m('rockfresh')
        if size > 0.3:
            fn = face_normals(w, f)
            up = fn[:, 2] / (np.linalg.norm(fn, axis=1) + 1e-12)
            m[up > 0.88] = acc.m('ashlight')
        self.mats.append(m)

    def flush(self):
        if self.verts:
            self.acc.add(np.concatenate(self.verts), [(np.concatenate(self.faces), np.concatenate(self.mats), None, None)])


def crag_shard(acc, base, h, r, rnd, segs=22, rings=20, lean=(0.0, 0.0), squash=0.7):
    """A jagged shard of black rock: a tapering, noisy, strata-banded spire with fractured faces."""
    off = rnd.uniform(0, 100)
    yaw = rnd.uniform(0, TAU)
    shard_mat = acc.m(rnd.choice(('rock0', 'rock0', 'rock2', 'rock1')))
    t = np.linspace(0, 1, rings + 1)[:-1]
    a = TAU * np.arange(segs) / segs
    T, A = np.meshgrid(t, a, indexing='ij')
    z = -0.6 + T * (h + 0.6)
    prof = (1 - T) ** 0.8 * (1 + 0.25 * np.sin(T * 7 + off))
    ca, sa = np.cos(A), np.sin(A)
    n = NZ['rock'].fbm3(ca * 1.2 + off, sa * 1.2, T * 2.8 * h / 3, 3)
    ledge = (z * rnd.uniform(1.6, 2.4) + 0.6 * n + off) % 1.0
    strata = 1 + 0.035 * np.sin(z * 9.5 + n * 2.5) - 0.11 * ledge
    rr = r * prof * (1 + 0.38 * n) * strata
    lx, ly = ca * rr, sa * rr * squash
    c, s = math.cos(yaw), math.sin(yaw)
    lean_t = T**1.4
    X = base[0] + lx * c - ly * s + lean[0] * lean_t
    Y = base[1] + lx * s + ly * c + lean[1] * lean_t
    Z = base[2] + z
    verts = np.stack([X.ravel(), Y.ravel(), Z.ravel()], 1)
    apex = np.array([[base[0] + lean[0], base[1] + lean[1], base[2] + h]])
    verts = np.concatenate([verts, apex])
    hit = np.full(len(verts), -1)
    planes = rnd.randint(4, 7)
    for k in range(planes + 1):
        if k == planes:
            # A slanted break near the tip, sometimes.
            if rnd.random() < 0.5:
                break
            tq = rnd.uniform(0.8, 0.92)
            a = rnd.uniform(0, TAU)
            nv = np.array([math.cos(a) * 0.8, math.sin(a) * 0.8, 1.0])
            off = 0.0
        else:
            tq = rnd.uniform(0.15, 0.8)
            a = rnd.uniform(0, TAU)
            # Parallel to the shard's taper, so it cuts a facet down its length.
            nv = np.array([math.cos(a), math.sin(a), (r / h) * rnd.uniform(0.6, 1.2) + rnd.uniform(-0.06, 0.06)])
            off = r * (1 - tq) ** 0.8 * rnd.uniform(0.6, 0.88)
        nv /= np.linalg.norm(nv)
        q = np.array([base[0] + lean[0] * tq**1.4, base[1] + lean[1] * tq**1.4, base[2] + h * tq]) + nv * off
        d = (verts - q) @ nv
        over = d > 0
        verts[over] -= np.outer(d[over], nv)
        hit[over] = k
    nr = rings
    I, K = np.meshgrid(np.arange(nr - 1), np.arange(segs), indexing='ij')
    q = np.stack([I * segs + K, I * segs + (K + 1) % segs, (I + 1) * segs + (K + 1) % segs, (I + 1) * segs + K], -1).reshape(-1, 4)
    top = (nr - 1) * segs
    apex_i = len(verts) - 1
    tri = np.array([(top + k, top + (k + 1) % segs, apex_i) for k in range(segs)])
    axis_pts = lambda f: np.stack([np.full(len(f), base[0]), np.full(len(f), base[1]), verts[f][:, :, 2].mean(1)], 1) + np.outer(np.clip((verts[f][:, :, 2].mean(1) - base[2]) / h, 0, 1) ** 1.4, [lean[0], lean[1], 0])  # noqa: E731

    def mats(f):
        fn = face_normals(verts, f)
        up = fn[:, 2] / (np.linalg.norm(fn, axis=1) + 1e-12)
        zc = verts[f][:, :, 2].mean(1)
        m = np.full(len(f), shard_mat)
        fresh = (hit[f] >= 0).all(1) & (hit[f] == hit[f][:, :1]).all(1)
        m[fresh] = acc.m('rockfresh')
        m[up > 0.72] = acc.m('ashlight')
        return m

    q = orient(verts, q, inside=axis_pts(q))
    tri = orient(verts, tri, inside=axis_pts(tri))
    acc.add(verts, [(q, mats(q), None, None), (tri, mats(tri), None, None)])


def crag(acc, x, y, h, r, seed, detail):
    rnd = random.Random(seed)
    g = float(terrain(x, y))
    segs, rings = (26, 24) if detail == 2 else ((18, 15) if detail == 1 else (11, 9))
    for k in range(rnd.randint(2, 4)):
        ox, oy = rnd.uniform(-r, r) * 0.55, rnd.uniform(-r, r) * 0.55
        hh = h * (1.0 if k == 0 else rnd.uniform(0.35, 0.8))
        lean = (rnd.uniform(-0.22, 0.22) * hh, rnd.uniform(-0.22, 0.22) * hh)
        gz = float(terrain(x + ox, y + oy))
        crag_shard(acc, (x + ox, y + oy, min(g, gz)), hh, r * rnd.uniform(0.75, 1.1), rnd, segs, rings, lean, rnd.uniform(0.55, 0.9))


def column(acc, x, y, z0, top, rad, rnd, lean, detail, mat, tilt_top):
    """One basalt column: an irregular five- to seven-sided prism with worn corners, jointed, its top
    broken off at a slant."""
    sides = rnd.choice((5, 6, 6, 6, 7))
    ph = rnd.uniform(0, TAU)
    angs = [ph + TAU * k / sides + rnd.uniform(-0.12, 0.12) for k in range(sides)]
    corners = [np.array([math.cos(a), math.sin(a)]) * rad * rnd.uniform(0.88, 1.08) for a in angs]
    ch = 0.12 if detail else 0.0
    ring2d = []
    for k in range(sides):
        p, prev, nxt = corners[k], corners[k - 1], corners[(k + 1) % sides]
        if ch:
            ring2d += [p + (prev - p) * ch, p + (nxt - p) * ch]
        else:
            ring2d.append(p)
    ring2d = np.array(ring2d)
    m = len(ring2d)
    stations = [(z0, 1.0)]
    if detail:
        z = z0 + rnd.uniform(0.3, 0.9)
        while z < top - 0.35:
            stations += [(z - 0.025, 1.0), (z, 0.94), (z + 0.025, 1.0)]
            z += rnd.uniform(0.45, 1.0)
    stations.append((top, 1.0))
    tx, ty = tilt_top
    verts = []
    for zs, sc in stations:
        for p in ring2d:
            dz = tx * p[0] + ty * p[1] if zs == top else 0.0
            zz = zs + dz
            verts.append((x + p[0] * sc + lean[0] * (zz - z0), y + p[1] * sc + lean[1] * (zz - z0), zz))
    # Bevelled cap.
    inset = 0.82
    zb = top + 0.035
    for p in ring2d:
        zz = zb + tx * p[0] * inset + ty * p[1] * inset
        verts.append((x + p[0] * inset + lean[0] * (zz - z0), y + p[1] * inset + lean[1] * (zz - z0), zz))
    cz = zb + 0.012
    verts.append((x + lean[0] * (cz - z0), y + lean[1] * (cz - z0), cz))
    verts = np.array(verts)
    ns = len(stations)
    quads, qin = [], []
    for i in range(ns):
        for k in range(m):
            k2 = (k + 1) % m
            if i < ns - 1:
                quads.append((i * m + k, i * m + k2, (i + 1) * m + k2, (i + 1) * m + k))
            else:
                quads.append((i * m + k, i * m + k2, (i + 1) * m + k2, (i + 1) * m + k))
            zc = stations[min(i, ns - 1)][0]
            qin.append((x + lean[0] * (zc - z0), y + lean[1] * (zc - z0), zc - (0.2 if i == ns - 1 else 0)))
    c = len(verts) - 1
    tris = [(ns * m + k, ns * m + (k + 1) % m, c) for k in range(m)]
    tin = [(x + lean[0] * (top - z0), y + lean[1] * (top - z0), top - 0.3)] * m
    qm = np.full(len(quads), acc.m(mat))
    qm[-m:] = acc.m('rockfresh')
    acc.add(verts, [(np.array(quads), qm, np.array(qin), None), (np.array(tris), acc.m('ashlight' if rnd.random() < 0.4 else 'rockfresh'), np.array(tin), None)])


def columns(acc, rocks, x, y, h, r, seed, detail):
    """A spur of columnar basalt: a cluster of columns, tallest in the middle, broken at slants,
    with fallen drums at its foot."""
    rnd = random.Random(seed)
    spacing = rnd.uniform(0.42, 0.55)
    R = r * 1.25
    lean = (rnd.uniform(-0.08, 0.08), rnd.uniform(-0.08, 0.08))
    mats = ('basalt0', 'basalt1', 'basalt2')
    for i in range(-8, 9):
        for j in range(-8, 9):
            px = (i + 0.5 * (j & 1)) * spacing
            py = j * spacing * SQ3 / 2
            d = math.hypot(px, py)
            if d > R * rnd.uniform(0.75, 1.0):
                continue
            px += x + rnd.uniform(-0.04, 0.04)
            py += y + rnd.uniform(-0.04, 0.04)
            g = float(terrain(px, py))
            hh = h * (1 - 0.75 * (d / R) ** 1.6) * rnd.uniform(0.6, 1.05)
            if rnd.random() < 0.12:
                hh *= 0.3
            hh = max(hh, 0.25)
            t = rnd.uniform(0.15, 0.55)
            a = rnd.uniform(0, TAU)
            column(acc, px, py, g - 0.4, g + hh, spacing * 0.5 * 0.96, rnd, lean, detail > 0, rnd.choice(mats), (math.cos(a) * t, math.sin(a) * t))
    # Fallen drums.
    for k in range(rnd.randint(2, 5) if detail else 0):
        a = rnd.uniform(0, TAU)
        d = R + rnd.uniform(0.2, 1.2)
        px, py = x + math.cos(a) * d, y + math.sin(a) * d
        if float(channel(px, py)) > 0.05 or zone(px, py) != 'open':
            continue
        length = rnd.uniform(0.4, 1.0)
        b = rnd.uniform(0, TAU)
        g = float(terrain(px, py))
        rad = spacing * 0.46
        p0 = np.array([px - math.cos(b) * length / 2, py - math.sin(b) * length / 2, g + rad * 0.6])
        p1 = np.array([px + math.cos(b) * length / 2, py + math.sin(b) * length / 2, g + rad * 0.5])
        add_tube(acc, acc.m(rnd.choice(mats)), [p0, p1], [rad, rad], rnd.choice((5, 6, 6)), phase=rnd.uniform(0, TAU))


def spurs(acc, rocks, layout):
    """Spurs of black rock round the floor, beyond the band: columnar basalt and fractured crags,
    scree fanning from their feet, and low shards in the band."""
    jitter = random.Random(41)
    placed = tries = 0
    while placed < 34 and tries < 4000:
        tries += 1
        x, y = jitter.uniform(-40, 40), jitter.uniform(-36, 40)
        if zone(x, y) != 'open' or abs(x) < 12.5 and abs(y) < 12.5 or float(channel(x, y)) > 0.05 or not layout.free(x, y, 2.0):
            continue
        d = float(box_dist(x, y))
        layout.take(x, y, 2.0)
        h = jitter.uniform(2.5, 4.5) + d * 0.18
        r = jitter.uniform(0.7, 1.3)
        far = math.hypot(x, y)
        detail = 2 if far < 22 else (1 if far < 34 else 0)
        if jitter.random() < 0.45:
            columns(acc, rocks, x, y, h * 0.8, r, 500 + placed, detail)
        else:
            crag(acc, x, y, h, r, 500 + placed, detail)
        scree(rocks, x, y, r, jitter, 55 if detail == 2 else (30 if detail else 12))
        placed += 1
    placed = tries = 0
    while placed < 16 and tries < 3000:
        tries += 1
        x, y = jitter.uniform(-10.6, 10.6), jitter.uniform(-11.2, 11.2)
        if zone(x, y) != 'low' or abs(x) < 9.4 and abs(y) < 10.4 or not layout.free(x, y, 0.6):
            continue
        layout.take(x, y, 0.6)
        rnd = random.Random(700 + placed)
        for k in range(rnd.randint(1, 3)):
            hh = rnd.uniform(0.45, 1.05) * (1 if k == 0 else 0.6)
            ox, oy = rnd.uniform(-0.25, 0.25), rnd.uniform(-0.25, 0.25)
            crag_shard(acc, (x + ox, y + oy, FLOOR_TOP - 0.05), hh, rnd.uniform(0.2, 0.36), rnd, 20, 16, (rnd.uniform(-0.12, 0.12), rnd.uniform(-0.12, 0.12)), rnd.uniform(0.6, 0.95))
        placed += 1


def scree(rocks, x, y, r, jitter, count):
    """Broken stone fanned out from a spur's foot, thicker towards the floor."""
    towards = math.atan2(-y, -x)
    for _ in range(count):
        a = towards + jitter.gauss(0, 1.0)
        d = r * (0.8 + abs(jitter.gauss(0, 1.0)) * 1.2)
        px, py = x + math.cos(a) * d, y + math.sin(a) * d
        if zone(px, py) != 'open' or float(channel(px, py)) > 0.1:
            continue
        size = jitter.uniform(0.05, 0.2) * (1.6 if jitter.random() < 0.15 else 1.0)
        rocks.place(px, py, float(terrain(px, py)) - size * 0.25, size, jitter)


def stones(rocks, pieces, layout):
    """Loose stones: a few pebbles in the court, more in the band and the ash beyond."""
    jitter = random.Random(71)
    placed = tries = 0
    while placed < 460 and tries < 20000:
        tries += 1
        x, y = jitter.uniform(-28, 28), jitter.uniform(-26, 26)
        where = zone(x, y)
        if where == 'court' and jitter.random() < 0.8:
            continue
        if on_board(x, y) or not layout.free(x, y, 0.15) or float(channel(x, y)) > 0.05:
            continue
        s = jitter.uniform(0.04, 0.1) if where == 'court' else jitter.uniform(0.05, 0.25 if where == 'low' else 0.5)
        z = surface(pieces, x, y)
        rocks.place(x, y, z - s * 0.2, s, jitter)
        placed += 1


def drift(acc, pieces, x, y, length, width, height, yaw, rnd):
    """A drift of ash: a soft mound, steep on its windward side, draped over what it lies on."""
    nr, na = 7, 18
    verts = []
    ca, sa = math.cos(yaw), math.sin(yaw)
    zc = surface(pieces, x, y)
    for i in range(nr + 1):
        t = i / nr
        for k in range(na if i else 1):
            a = TAU * k / na
            lx = math.cos(a) * length * t * rnd.uniform(0.9, 1.1)
            ly = math.sin(a) * width * t * rnd.uniform(0.9, 1.1)
            px, py = x + lx * ca - ly * sa, y + lx * sa + ly * ca
            under = surface(pieces, px, py) if i else zc
            skew = 1 - 0.35 * math.cos(a) * t
            hh = height * (1 - t * t) ** 1.4 * skew
            verts.append((px, py, max(under, zc - 0.05) + hh - (0.03 if i == nr else 0)))
    tris, quads = [], []
    for k in range(na):
        tris.append((0, 1 + k, 1 + (k + 1) % na))
    for i in range(1, nr):
        for k in range(na):
            a = 1 + (i - 1) * na + k
            b = 1 + (i - 1) * na + (k + 1) % na
            quads.append((a, a + na, b + na, b))
    mat = acc.m('ashlight' if rnd.random() < 0.15 else 'ash1')
    acc.add(verts, [(tris, mat, None, (0, 0, 1)), (quads, mat, None, (0, 0, 1))])


def drifts(acc, pieces, layout):
    jitter = random.Random(111)
    placed = tries = 0
    while placed < 60 and tries < 5000:
        tries += 1
        x, y = jitter.uniform(-24, 24), jitter.uniform(-22, 24)
        where = zone(x, y)
        if where == 'court' or float(channel(x, y)) > 0.02 or on_board(x, y, 1.6):
            continue
        d = float(box_dist(x, y, (9.5, 9.5)))
        if d <= 0 and where != 'low':
            continue
        big = where == 'open'
        length = jitter.uniform(0.5, 1.3) * (1.4 if big else 1.0)
        width = length * jitter.uniform(0.35, 0.6)
        height = jitter.uniform(0.06, 0.14) * (2.0 if big else 1.0)
        drift(acc, pieces, x, y, length, width, height, jitter.uniform(-0.5, 0.5) + math.pi, jitter)
        placed += 1


# Remains -------------------------------------------------------------------------------------


def ellipsoid(centre, radii, M, nu=10, nv=7):
    """Vertices and faces of a UV ellipsoid turned by M."""
    verts = [(0, 0, -1.0)]
    for i in range(1, nv):
        phi = -math.pi / 2 + math.pi * i / nv
        for k in range(nu):
            a = TAU * k / nu
            verts.append((math.cos(phi) * math.cos(a), math.cos(phi) * math.sin(a), math.sin(phi)))
    verts.append((0, 0, 1.0))
    verts = np.array(verts) * np.array(radii)
    verts = verts @ M.T + np.asarray(centre)
    tris, quads = [], []
    top = len(verts) - 1
    for k in range(nu):
        tris.append((0, 1 + (k + 1) % nu, 1 + k))
        tris.append((top, 1 + (nv - 2) * nu + k, 1 + (nv - 2) * nu + (k + 1) % nu))
    for i in range(nv - 2):
        for k in range(nu):
            a, b = 1 + i * nu + k, 1 + i * nu + (k + 1) % nu
            quads.append((a, b, b + nu, a + nu))
    return verts, np.array(tris), np.array(quads)


def add_ellipsoid(acc, mat, centre, radii, M, nu=10, nv=7):
    v, t, q = ellipsoid(centre, radii, M, nu, nv)
    acc.add(v, [(t, mat, centre, None), (q, mat, centre, None)])


def skull(acc, x, y, z, s, rnd, M=None):
    """A skull: the brain-case, a heavy brow, cheekbones, the face below with dark sockets and nose,
    and the jaw."""
    if M is None:
        M = rot_z(rnd.uniform(0, TAU)) @ rot_x(rnd.uniform(-0.4, 0.4)) @ rot_y(rnd.uniform(-0.3, 0.3))
    o = np.array([x, y, z])
    k = s / 0.12
    bone = acc.m('bone')
    add_ellipsoid(acc, bone, o + M @ np.array([0, 0.015, 0.075]) * k, np.array([0.068, 0.088, 0.07]) * k, M, 12, 8)
    add_ellipsoid(acc, bone, o + M @ np.array([0, -0.058, 0.07]) * k, np.array([0.06, 0.02, 0.022]) * k, M, 10, 5)
    add_ellipsoid(acc, bone, o + M @ np.array([0, -0.058, 0.028]) * k, np.array([0.042, 0.03, 0.036]) * k, M, 10, 6)
    for sx in (-1, 1):
        add_ellipsoid(acc, bone, o + M @ np.array([sx * 0.045, -0.045, 0.035]) * k, np.array([0.02, 0.03, 0.016]) * k, M, 6, 4)
        add_ellipsoid(acc, acc.m('socket'), o + M @ np.array([sx * 0.025, -0.078, 0.052]) * k, np.array([0.017, 0.008, 0.015]) * k, M, 8, 5)
    add_ellipsoid(acc, acc.m('socket'), o + M @ np.array([0, -0.088, 0.03]) * k, np.array([0.007, 0.005, 0.011]) * k, M, 6, 4)
    add_ellipsoid(acc, bone, o + M @ np.array([0, -0.05, -0.008]) * k, np.array([0.04, 0.038, 0.013]) * k, M, 8, 5)


def long_bone(acc, p, q, r):
    p, q = np.asarray(p, float), np.asarray(q, float)
    pts = [p + (q - p) * t for t in (0.0, 0.06, 0.16, 0.5, 0.84, 0.94, 1.0)]
    radii = [r * 0.9, r * 1.35, r * 0.75, r * 0.62, r * 0.75, r * 1.35, r * 0.9]
    add_tube(acc, acc.m('bone'), pts, radii, 6)


def ribcage(acc, x, y, size, yaw, rnd):
    """The bones of some great beast lying on its side, half sunk in the ash: the upper ribs curving
    up and over like sickles from a buried spine, the lower ones splayed flat in the ash."""
    g = float(terrain(x, y))
    R = rot_z(yaw)
    o = np.array([x, y, g])
    n = 8
    spine = [o + R @ np.array([(k - n / 2) * size * 0.19, 0, size * 0.03 * math.sin(math.pi * k / n)]) for k in range(n + 1)]
    add_tube(acc, acc.m('bone'), spine, [size * 0.045] * (n + 1), 6)
    for k in range(n + 1):
        add_ellipsoid(acc, acc.m('bone'), spine[k], (size * 0.05, size * 0.065, size * 0.07), R, 8, 5)
    for k in range(1, n):
        reach = size * (0.5 + 0.35 * math.sin(math.pi * k / n)) * rnd.uniform(0.85, 1.05)
        sweep = (k - n / 2) * 0.05
        for side in (1, -1):
            if rnd.random() < 0.15:
                continue
            m = 10 if rnd.random() > 0.25 else rnd.randint(5, 8)
            pts = []
            for i in range(m):
                a = 2.1 * i / 9
                if side > 0:
                    local = (sweep * a * size, reach * (1 - math.cos(a)) * 0.55, reach * math.sin(a) * 0.85)
                else:
                    local = (sweep * a * size, -reach * a / 2.1 * 1.1, -0.02 * size + reach * 0.06 * math.sin(a * 1.5))
                pts.append(spine[k] + R @ np.array(local))
            radii = [size * 0.03 * (1 - 0.6 * i / 9) for i in range(m)]
            add_tube(acc, acc.m('bone'), pts, radii, 5)


def beast_skull(acc, x, y, z, s, yaw):
    """A great horned skull, long in the snout, its sockets dark."""
    M = rot_z(yaw) @ rot_x(-0.15)
    o = np.array([x, y, z])
    bone = acc.m('bone')
    add_ellipsoid(acc, bone, o + M @ np.array([0, 0, 0.35]) * s, np.array([0.4, 0.45, 0.35]) * s, M, 12, 8)
    add_ellipsoid(acc, bone, o + M @ np.array([0, -0.6, 0.18]) * s, np.array([0.22, 0.55, 0.18]) * s, M, 10, 6)
    add_ellipsoid(acc, bone, o + M @ np.array([0, -0.55, -0.02]) * s, np.array([0.18, 0.5, 0.07]) * s, M, 8, 5)
    for sx in (-1, 1):
        add_ellipsoid(acc, acc.m('socket'), o + M @ np.array([sx * 0.22, -0.25, 0.4]) * s, np.array([0.1, 0.08, 0.09]) * s, M, 8, 5)
        horn = [o + M @ (np.array([sx * (0.3 + 0.5 * t + 0.2 * t * t), 0.15 + 0.5 * t * t, 0.55 + 0.45 * t - 0.5 * t * t]) * s) for t in np.linspace(0, 1, 8)]
        add_tube(acc, bone, horn, [0.1 * s * (1 - t) + 0.001 for t in np.linspace(0, 1, 8)][:-1] + [0.0], 6, cap1=False)


def spear(acc, base, direction, length, rnd, broken=True):
    """A broken Orc spear: a shaft splintered at the break and its crude iron head."""
    d = np.asarray(direction, float)
    d /= np.linalg.norm(d)
    b = np.asarray(base, float)
    shaft = length * (rnd.uniform(0.4, 0.75) if broken else 1.0)
    r = 0.022
    pts = [b + d * shaft * t for t in (0.0, 0.5, 1.0)]
    add_tube(acc, acc.m('wood'), pts, [r, r, r], 6, cap0=True, cap1=not broken)
    if broken:
        # Splinters at the break.
        u = np.cross(d, [0, 0, 1.0])
        if np.linalg.norm(u) < 1e-6:
            u = np.array([1.0, 0, 0])
        u /= np.linalg.norm(u)
        v = np.cross(d, u)
        for k in range(4):
            a = TAU * k / 4 + rnd.uniform(-0.4, 0.4)
            off = (u * math.cos(a) + v * math.sin(a)) * r * 0.5
            tip = b + d * (shaft + rnd.uniform(0.04, 0.12)) + off * 1.4
            add_tube(acc, acc.m('wood'), [b + d * shaft * 0.98 + off, tip], [r * 0.45, 0.0], 3, cap1=False)
        return
    head = b + d * shaft
    add_tube(acc, acc.m('iron'), [head - d * 0.04, head + d * 0.02], [r * 1.3, r * 1.2], 6)
    u = np.cross(d, [0, 0, 1.0])
    u /= np.linalg.norm(u) + 1e-12
    w = np.cross(d, u)
    blade = [head, head + d * 0.08 + u * 0.05, head + d * 0.26, head + d * 0.08 - u * 0.05]
    verts = [p + w * t for t in (0.008, -0.008) for p in blade]
    verts.append(head + d * 0.3)
    tris = [(0, 1, 2), (0, 2, 3), (4, 6, 5), (4, 7, 6)] + [(k, (k + 1) % 4, 4 + (k + 1) % 4) for k in range(4)] + [(k, 4 + (k + 1) % 4, 4 + k) for k in range(4)]
    acc.add(verts, [(np.array(tris), acc.m('iron'), head + d * 0.12, None)])


def shield(acc, x, y, z, rnd, M):
    """A round Orc shield of iron-bound planks with a spiked boss."""
    r = rnd.uniform(0.3, 0.42)
    n = 16
    verts = [(0, 0, 0.05)]
    for i, (rr, zz) in enumerate(((0.35, 0.045), (0.7, 0.03), (0.92, 0.012), (1.0, 0.0), (1.0, -0.025))):
        for k in range(n):
            a = TAU * k / n
            verts.append((math.cos(a) * rr * r, math.sin(a) * rr * r, zz))
    verts = np.array(verts) @ M.T + np.array([x, y, z])
    tris = [(0, 1 + k, 1 + (k + 1) % n) for k in range(n)]
    quads = []
    mats = []
    for i in range(4):
        for k in range(n):
            a, b = 1 + i * n + k, 1 + i * n + (k + 1) % n
            quads.append((a, b, b + n, a + n))
            mats.append(acc.m('iron') if i >= 2 else acc.m('wood'))
    centre = np.array([x, y, z]) + M @ np.array([0, 0, -0.2])
    acc.add(verts, [(np.array(tris), acc.m('wood'), centre, None), (np.array(quads), np.array(mats), centre, None)])
    boss = np.array([x, y, z]) + M @ np.array([0, 0, 0.04])
    add_tube(acc, acc.m('iron'), [boss, boss + M @ np.array([0, 0, 0.05]), boss + M @ np.array([0, 0, 0.16])], [0.07, 0.05, 0.0], 8, cap1=False)


def helm(acc, x, y, z, rnd, M):
    """An Orc helm: an iron cap with a brim, a nose-guard and a spike."""
    o = np.array([x, y, z])
    r = rnd.uniform(0.13, 0.16)
    v, t, q = ellipsoid((0, 0, 0), (r, r * 1.1, r * 0.95), np.eye(3), 12, 8)
    keep_t = [f for f in t if v[f][:, 2].min() > -1e-6]
    keep_q = [f for f in q if v[f][:, 2].min() > -1e-6]
    v = v @ M.T + o
    centre = o + M @ np.array([0, 0, r * 0.3])
    mat = acc.m('iron' if rnd.random() < 0.6 else 'rust')
    acc.add(v, [(np.array(keep_t), mat, centre, None), (np.array(keep_q), mat, centre, None)])
    brim = [o + M @ np.array([math.cos(a) * r * 1.08, math.sin(a) * r * 1.18, 0.0]) for a in np.linspace(0, TAU, 17)[:-1]]
    add_tube(acc, acc.m('iron'), brim + [brim[0]], [0.014] * 17, 4)
    add_tube(acc, mat, [o + M @ np.array([0, -r * 1.12, 0.02]), o + M @ np.array([0, -r * 1.14, -0.09])], [0.016, 0.01], 4)
    add_tube(acc, acc.m('iron'), [o + M @ np.array([0, 0, r * 0.9]), o + M @ np.array([0, 0.03, r * 0.9 + 0.14])], [0.022, 0.0], 5, cap1=False)


def remains(acc, pieces, layout):
    """Bones, skulls and the broken gear of Orcs beyond the band."""
    jitter = random.Random(121)
    placed = tries = 0
    while placed < 140 and tries < 9000:
        tries += 1
        x, y = jitter.uniform(-19, 19), jitter.uniform(-17, 19)
        if zone(x, y) != 'open' or float(channel(x, y)) > 0.03 or not layout.free(x, y, 0.4):
            continue
        d = float(box_dist(x, y, (10.6, 11.2)))
        if d > 7.5:
            continue
        z = surface(pieces, x, y)
        kind = jitter.random()
        layout.take(x, y, 0.3)
        if kind < 0.28:
            skull(acc, x, y, z + 0.02, jitter.uniform(0.1, 0.14), jitter)
        elif kind < 0.55:
            a = jitter.uniform(0, TAU)
            length = jitter.uniform(0.3, 0.5)
            p = np.array([x - math.cos(a) * length / 2, y - math.sin(a) * length / 2, z + 0.02])
            q = np.array([x + math.cos(a) * length / 2, y + math.sin(a) * length / 2, z + 0.03])
            long_bone(acc, p, q, jitter.uniform(0.018, 0.026))
        elif kind < 0.72:
            a = jitter.uniform(0, TAU)
            if jitter.random() < 0.35:
                # Driven into the ground, leaning.
                tilt = jitter.uniform(0.2, 0.6)
                dvec = (math.cos(a) * math.sin(tilt), math.sin(a) * math.sin(tilt), math.cos(tilt))
                spear(acc, (x, y, z - 0.15), dvec, jitter.uniform(1.4, 1.9), jitter, broken=jitter.random() < 0.5)
            else:
                spear(acc, (x, y, z + 0.02), (math.cos(a), math.sin(a), 0.02), jitter.uniform(1.2, 1.8), jitter, broken=True)
        elif kind < 0.84:
            M = rot_z(jitter.uniform(0, TAU)) @ rot_x(jitter.uniform(0.05, 0.35))
            shield(acc, x, y, z + 0.06, jitter, M)
        else:
            M = rot_z(jitter.uniform(0, TAU)) @ rot_x(jitter.uniform(0.3, 1.6))
            helm(acc, x, y, z + 0.08, jitter, M)
        placed += 1
    for k, (x, y) in enumerate(((-15.5, -4.5), (14.0, -12.5))):
        layout.take(x, y, 1.5)
        yaw = jitter.uniform(0, TAU)
        size = jitter.uniform(1.7, 2.2)
        ribcage(acc, x, y, size, yaw, jitter)
        hx, hy = x + math.cos(yaw) * size * 1.05, y + math.sin(yaw) * size * 1.05
        beast_skull(acc, hx, hy, float(terrain(hx, hy)) - 0.05, size * 0.3, yaw + math.pi / 2 + jitter.uniform(-0.4, 0.4))


# Stakes --------------------------------------------------------------------------------------


def chain(acc, p, q, sag, rnd):
    """An iron chain hanging from p to q, sagging by `sag`, its links turned alternately."""
    p, q = np.asarray(p, float), np.asarray(q, float)
    length = np.linalg.norm(q - p) + sag
    n = max(3, int(length / 0.075))
    pts = []
    for k in range(n + 1):
        t = k / n
        pts.append(p + (q - p) * t - np.array([0, 0, sag * 4 * t * (1 - t)]))
    verts, quads, qin = [], [], []
    for k in range(n):
        a, b = pts[k], pts[k + 1]
        d = b - a
        L = np.linalg.norm(d)
        d /= L
        side = np.cross(d, [0, 0, 1.0])
        if np.linalg.norm(side) < 1e-6:
            side = np.array([1.0, 0, 0])
        side /= np.linalg.norm(side)
        if k % 2:
            side = np.cross(d, side)
        centre = (a + b) / 2
        w = 0.03
        path = []
        for i in range(10):
            ang = TAU * i / 10
            path.append(centre + d * math.cos(ang) * (L * 0.5 + 0.012) + side * math.sin(ang) * w)
        v, qq, qi, _, _ = tube(path, [0.008] * 10, 4, closed=True)
        base = len(verts)
        verts += list(v)
        quads += [tuple(i + base for i in f) for f in qq]
        qin += list(qi)
    acc.add(np.array(verts), [(np.array(quads), acc.m('iron'), np.array(qin), None)])
    return pts[-1]


def hook(acc, top, yaw):
    pts = []
    R = rot_z(yaw)
    for k in range(9):
        t = k / 8
        if t < 0.45:
            local = np.array([0, 0, -t / 0.45 * 0.16])
        else:
            a = (t - 0.45) / 0.55 * math.pi * 1.15
            local = np.array([0.055 - math.cos(a) * 0.055, 0, -0.16 - math.sin(a) * 0.06])
        pts.append(np.asarray(top) + R @ local)
    add_tube(acc, acc.m('iron'), pts, [0.012] * 8 + [0.0], 5, cap1=False)


def banner(acc, left, right, height, yaw, rnd):
    """A torn red rag hanging from a crossbar, rippling, its bottom edge in tatters, holes burnt."""
    cols, rows = 10, 16
    left, right = np.asarray(left, float), np.asarray(right, float)
    out = np.array([math.cos(yaw + math.pi / 2), math.sin(yaw + math.pi / 2), 0])
    lengths = []
    level = rnd.uniform(0.7, 1.0)
    for c in range(cols + 1):
        level = min(1.0, max(0.45, level + rnd.uniform(-0.2, 0.2)))
        lengths.append(level * (rnd.uniform(0.72, 0.85) if c % 2 else 1.0))
    phase = rnd.uniform(0, TAU)
    sway = rnd.uniform(-0.25, 0.25)
    verts = []
    for c in range(cols + 1):
        u = c / cols
        top = left + (right - left) * u
        for r in range(rows + 1):
            v = r / rows * lengths[c]
            ripple = 0.05 * math.sin(u * 7 + v * 5 + phase) + 0.03 * math.sin(v * 11 - u * 3)
            verts.append(top + np.array([0, 0, -v * height]) + out * (ripple * (0.3 + v) + sway * v * v))
    quads, mats = [], []
    for c in range(cols):
        for r in range(rows):
            a = c * (rows + 1) + r
            quads.append((a, a + rows + 1, a + rows + 2, a + 1))
            mats.append(acc.m('ragdark') if r >= rows - 2 else acc.m('rag'))
    acc.add(verts, [(np.array(quads), np.array(mats), None, out)])


def stakes(acc, layout):
    """Iron stakes of the Orcs along the floor's edge beyond the band: a spiked shaft with collars, a
    barbed crossbar hung with a torn rag, chains and hooks, and on some a skull."""
    jitter = random.Random(51)
    spots = [(-12.0, 11.8), (12.0, 11.8), (-12.0, -11.8), (12.0, -11.8), (-12.4, 1.0), (-5.0, -12.6), (5.5, -12.6), (-6, 12.4)]
    for k, (x, y) in enumerate(spots):
        layout.take(x, y, 0.9)
        rnd = random.Random(600 + k)
        h = jitter.uniform(3.2, 4.2)
        g = float(terrain(x, y))
        tilt = (math.radians(jitter.uniform(-6, 6)), math.radians(jitter.uniform(-6, 6)))
        M = rot_x(tilt[0]) @ rot_y(tilt[1])
        o = np.array([x, y, g - 0.3])
        up = M @ np.array([0, 0, 1.0])

        def at(z, local=(0, 0)):
            return o + M @ np.array([local[0], local[1], z])

        stations = [0.0, 0.3, 0.9, 0.95, 1.0, 1.05, h * 0.55, h * 0.55 + 0.05, h * 0.55 + 0.1, h * 0.55 + 0.15, h + 0.3 - 0.15]
        radii = [0.09, 0.085, 0.08, 0.1, 0.1, 0.08, 0.07, 0.09, 0.09, 0.07, 0.06]
        add_tube(acc, acc.m('iron'), [at(z) for z in stations], radii, 8, phase=math.pi / 8)
        add_tube(acc, acc.m('iron'), [at(h + 0.15), at(h + 0.3), at(h + 0.85)], [0.075, 0.07, 0.0], 4, cap1=False)
        for s in (-1, 1):
            base = at(h + 0.4)
            add_tube(acc, acc.m('iron'), [base, base + M @ np.array([s * 0.22, 0, 0.35])], [0.03, 0.0], 4, cap1=False)
        # Crossbar, facing the board.
        yaw = math.atan2(-y, -x) + math.pi / 2 + jitter.uniform(-0.3, 0.3)
        bar = np.array([math.cos(yaw), math.sin(yaw), 0])
        cz = h + 0.3 - 0.55
        mid = at(cz)
        half = jitter.uniform(0.55, 0.75)
        ends = [mid - bar * half, mid + bar * half]
        add_tube(acc, acc.m('iron'), [ends[0], mid, ends[1]], [0.04, 0.045, 0.04], 6)
        for e, s in zip(ends, (-1, 1)):
            add_tube(acc, acc.m('iron'), [e, e + bar * s * 0.22 + np.array([0, 0, 0.08])], [0.03, 0.0], 4, cap1=False)
        top_l = ends[0] + bar * 0.08 - np.array([0, 0, 0.05])
        top_r = ends[1] - bar * 0.08 - np.array([0, 0, 0.05])
        if k % 3 != 2:
            banner(acc, top_l + np.array([0, 0, 0]) - (top_l - mid) * 0.1, top_r - (top_r - mid) * 0.1, jitter.uniform(1.3, 1.9), yaw, rnd)
        # Chains: one from each end of the bar; one hangs free with a hook, one runs down to the ground.
        for e, s in zip(ends, (-1, 1)):
            p = e + bar * s * 0.06
            if rnd.random() < 0.5:
                end = chain(acc, p, p + np.array([rnd.uniform(-0.05, 0.05), rnd.uniform(-0.05, 0.05), -rnd.uniform(0.6, 1.3)]), 0.02, rnd)
                hook(acc, end, rnd.uniform(0, TAU))
            else:
                a = yaw + (0 if s > 0 else math.pi) + rnd.uniform(-0.5, 0.5)
                gx, gy = x + math.cos(a) * rnd.uniform(0.8, 1.4), y + math.sin(a) * rnd.uniform(0.8, 1.4)
                chain(acc, p, (gx, gy, float(terrain(gx, gy)) + 0.02), rnd.uniform(0.15, 0.4), rnd)
        if k in (0, 3, 5):
            skull(acc, *at(h + 0.5), 0.12, rnd, rot_z(yaw + math.pi / 2) @ rot_x(0.15))
        del up


# The distance --------------------------------------------------------------------------------


def radial(acc, cx, cy, rs, angles, zfun, matfun, inside_z):
    """A mountain as rings of points round (cx, cy): z = zfun(R, A); rings[0] may be a point."""
    R, A = np.meshgrid(rs, angles, indexing='ij')
    X = cx + R * np.cos(A)
    Y = cy + R * np.sin(A)
    Z = zfun(R, A, X, Y)
    nr, na = R.shape
    verts = np.stack([X.ravel(), Y.ravel(), Z.ravel()], 1)
    I, K = np.meshgrid(np.arange(nr - 1), np.arange(na), indexing='ij')
    q = np.stack([I * na + K, I * na + (K + 1) % na, (I + 1) * na + (K + 1) % na, (I + 1) * na + K], -1).reshape(-1, 4)
    q = orient(verts, q, outward=(0, 0, 1))
    mats = matfun(verts, q)
    acc.add(verts, [(q, mats, None, (0, 0, 1))])
    return X, Y, Z


def doom(acc):
    """Orodruin: a broad ashen shield, a steep upper cone, its crater full of fire, glowing flows down
    its flanks and a plume of smoke leaning away on the wind."""
    cx, cy = -70.0, 55.0
    g = float(terrain(cx, cy)) - 2
    nd = NZ['doom']

    def height(R, A, X, Y):
        cone = np.where(R < 14, 46 - 24 * ((np.maximum(R, 4.2) - 4.2) / 9.8) ** 0.9, 22 * np.clip(1 - (R - 14) / 24, 0, 1) ** 1.7)
        crater = np.where(R < 4.2, 46 + 0.8 * sm((R - 3.2) / 1.0) - 5.5 * (1 - sm((R - 1.0) / 2.6)), 0)
        z = np.where(R < 4.2, crater, cone)
        gul = 1 - np.abs(np.sin(A * 13 + nd.fbm(X * 0.08, Y * 0.08, 2) * 2.5))
        z = z - gul**4 * np.clip((R - 5) / 6, 0, 1) * np.clip(1 - (R - 26) / 12, 0, 1) * 1.8
        z = z + nd.fbm(X * 0.12, Y * 0.12, 4) * np.clip(R / 8, 0, 1) * 1.6
        return g + z + np.minimum(terrain(X, Y, False) - g, 0) * sm((R - 30) / 8)

    rs = np.concatenate([np.linspace(0, 4.2, 9)[1:], np.linspace(4.5, 14, 22), np.linspace(15, 40, 22)])
    angles = TAU * np.arange(144) / 144

    def mats(verts, q):
        fn = face_normals(verts, q)
        up = fn[:, 2] / (np.linalg.norm(fn, axis=1) + 1e-12)
        c = verts[q].mean(1)
        r = np.hypot(c[:, 0] - cx, c[:, 1] - cy)
        m = np.full(len(q), acc.m('doom'))
        m[NZ['patch'].fbm(c[:, 0] * 0.1, c[:, 1] * 0.1, 2) > 0.2] = acc.m('ash2')
        m[up < 0.55] = acc.m('rock2')
        m[(r < 4.3) & (c[:, 2] < g + 44)] = acc.m('crackwall')
        m[r < 2.0] = acc.m('lava')
        return m

    X, Y, Z = radial(acc, cx, cy, rs, angles, height, mats, g)
    # The crater's lake of fire.
    lake = []
    for k in range(24):
        a = TAU * k / 24
        lake.append((cx + math.cos(a) * 2.4, cy + math.sin(a) * 2.4, g + 41.4))
    lake.append((cx, cy, g + 41.6))
    acc.add(lake, [([(24, k, (k + 1) % 24) for k in range(24)], acc.m('lavahot'), None, (0, 0, 1))])
    # Flows from notches in the rim, down the gullies.
    jitter = random.Random(131)
    for f in range(9):
        a = math.radians(-120 + f * 26 + jitter.uniform(-8, 8))
        r = 3.8
        rows = []
        width0 = jitter.uniform(0.5, 0.9)
        while r < 36:
            a += float(nd.n2(r * 0.15, f * 3.1)) * 0.03
            px, py = cx + math.cos(a) * r, cy + math.sin(a) * r
            z = float(height(np.array(r), np.array(a), np.array(px), np.array(py))) + 0.12
            w = width0 + r * 0.035
            nx, ny = -math.sin(a), math.cos(a)
            rows.append([(px + nx * w * s, py + ny * w * s, z - abs(s) * 0.08) for s in (-1, -0.45, 0, 0.45, 1)])
            r += 0.6 + r * 0.02
        verts = [p for row in rows for p in row]
        quads, mats = [], []
        for i in range(len(rows) - 1):
            for s in range(4):
                a0 = i * 5 + s
                quads.append((a0, a0 + 5, a0 + 6, a0 + 1))
                mats.append(acc.m('ember') if s in (0, 3) else (acc.m('lavahot') if i < 6 else acc.m('lava')))
        acc.add(verts, [(np.array(quads), np.array(mats), None, (0, 0, 1))])
    # Smoke: billows rising from the crater, spreading and leaning away on the wind.
    for k in range(40):
        t = (k / 39) ** 0.8
        spread = 1.0 + 9.0 * t
        p = np.array([cx - 30 * t**1.3, cy + 10 * t**1.2, g + 47 + 55 * t - 12 * t * t])
        p = p + np.array([jitter.gauss(0, spread), jitter.gauss(0, spread * 0.8), jitter.gauss(0, spread * 0.35)])
        size = (2.5 + 8.5 * t) * jitter.uniform(0.7, 1.25)
        v, f = icosphere(2)
        v = v * (1 + 0.3 * NZ['smoke'].fbm3(v[:, 0] * 1.4 + k * 2.3, v[:, 1] * 1.4, v[:, 2] * 1.4, 3)[:, None])
        v = v * np.array([size * jitter.uniform(1.0, 1.5), size, size * (0.85 - 0.35 * t)]) + p
        acc.add(v, [(f, acc.m('smokeglow' if t < 0.12 else 'smoke'), p, None)])


def barad_dur(acc):
    """The Dark Tower: a rocky mound, a stepped body with buttresses and galleries, windows lit
    within, rows of spikes, and above all the crown of horns about the Eye."""
    bx, by = 34.0, 92.0
    g = float(terrain(bx, by)) - 1
    jitter = random.Random(141)
    tower, trim = acc.m('tower'), acc.m('towertrim')

    def mound_h(R, A, X, Y):
        return g + 8 * (1 - sm((R - 8) / 16)) + NZ['doom'].fbm(X * 0.3, Y * 0.3, 3) * 1.2 * sm((R - 9) / 3) - 1

    def mound_m(verts, q):
        return np.full(len(q), acc.m('rock2'))

    radial(acc, bx, by, np.linspace(8, 26, 12), TAU * np.arange(64) / 64, mound_h, mound_m, g)
    stages = [(g + 6, 11.0, 9.6, 12), (g + 18, 7.6, 6.6, 15), (g + 33, 5.3, 4.5, 16), (g + 49, 3.8, 3.1, 12), (g + 61, 2.9, 2.6, 4)]
    n = 8
    ph = math.pi / 8
    for i, (z0, r0, r1, hgt) in enumerate(stages):
        ztop = z0 + hgt
        rmid = (r0 + r1) / 2
        zm = z0 + hgt * 0.5
        # The stage: an octagon with a flared plinth and a recessed band halfway up.
        pts = [(bx, by, z0 - (6 if i == 0 else 0.5)), (bx, by, z0 + 0.9), (bx, by, z0 + 1.1), (bx, by, zm - 0.35), (bx, by, zm - 0.2), (bx, by, zm + 0.2), (bx, by, zm + 0.35), (bx, by, ztop)]
        radii = [r0 * 1.08, r0 * 1.08, r0, rmid, rmid * 0.96, rmid * 0.96, rmid, r1]
        add_tube(acc, tower, pts, radii, n, phase=ph)
        # Pilasters up the corners.
        for k in range(n):
            a = ph + TAU * k / n
            pa = [(bx + math.cos(a) * r0 * 1.0, by + math.sin(a) * r0 * 1.0, z0 + 1.0), (bx + math.cos(a) * r1 * 1.0, by + math.sin(a) * r1 * 1.0, ztop)]
            add_tube(acc, trim, pa, [0.32 * r0 / 6, 0.28 * r0 / 6], 4, phase=a + math.pi / 4)
        # The gallery on top: a ledge on corbels, crenellated.
        add_tube(acc, trim, [(bx, by, ztop - 0.6), (bx, by, ztop - 0.3), (bx, by, ztop)], [r1 + 0.05, r1 + 0.7, r1 + 0.7], n, phase=ph)
        for k in range(n * 3):
            a = TAU * (k + 0.5) / (n * 3)
            rr = r1 * math.cos(math.pi / n) / math.cos(((a - ph) % (TAU / n)) - math.pi / n)
            p0 = (bx + math.cos(a) * rr, by + math.sin(a) * rr, ztop - 1.6)
            p1 = (bx + math.cos(a) * (rr + 0.55), by + math.sin(a) * (rr + 0.55), ztop - 0.6)
            add_tube(acc, trim, [p0, p1], [0.12, 0.2], 4, phase=a + math.pi / 4)
        teeth = int(r1 * 7)
        for k in range(teeth):
            a = TAU * k / teeth
            cxk, cyk = bx + math.cos(a) * (r1 + 0.55), by + math.sin(a) * (r1 + 0.55)
            add_tube(acc, trim, [(cxk, cyk, ztop), (cxk, cyk, ztop + 0.55), (cxk, cyk, ztop + 0.85)], [0.2, 0.2, 0.05], 4, phase=a + math.pi / 4, cap1=False)
        # Windows: lit slits in the walls' faces.
        for k in range(n):
            a = TAU * k / n
            for slot in ((-0.28, 0.28) if i < 3 else (0.0,)):
                for row in range(max(1, hgt // 4)):
                    zw = z0 + 2 + row * 3.6
                    if zw > ztop - 2.2 or jitter.random() < 0.5:
                        continue
                    rr = (r0 + (r1 - r0) * (zw - z0) / hgt) * math.cos(math.pi / n)
                    side = 2 * rr * math.tan(math.pi / n)
                    ca, sa = math.cos(a), math.sin(a)
                    px, py = bx + ca * (rr + 0.08) - sa * slot * side, by + sa * (rr + 0.08) + ca * slot * side
                    tx, ty = -sa * 0.17, ca * 0.17
                    verts = [(px - tx, py - ty, zw), (px + tx, py + ty, zw), (px + tx, py + ty, zw + 1.1), (px - tx, py - ty, zw + 1.1)]
                    acc.add(verts, [([(0, 1, 2, 3)], acc.m('window'), None, (ca, sa, 0))])
        # Buttresses on the lower stages, each crowned with a spike.
        if i < 3:
            for k in range(n):
                a = TAU * k / n
                foot = r0 + (4.5 if i == 0 else 2.6)
                pb = [(bx + math.cos(a) * foot, by + math.sin(a) * foot, z0 - (5 if i == 0 else 0)), (bx + math.cos(a) * (foot - 0.6), by + math.sin(a) * (foot - 0.6), z0 + hgt * 0.3), (bx + math.cos(a) * (r0 + 0.8), by + math.sin(a) * (r0 + 0.8), z0 + hgt * 0.65), (bx + math.cos(a) * (r1 + 0.3), by + math.sin(a) * (r1 + 0.3), ztop + 1.5)]
                add_tube(acc, tower, pb, [1.0, 0.85, 0.6, 0.35], 5, phase=a, squash=0.45)
                tip = np.array(pb[-1])
                add_tube(acc, trim, [tip, tip + np.array([math.cos(a) * 0.3, math.sin(a) * 0.3, 1.5]), tip + np.array([math.cos(a) * 0.8, math.sin(a) * 0.8, 3.2])], [0.35, 0.22, 0.0], 5, cap1=False)
        # Spikes jutting from the stages, in two rows.
        if i >= 1:
            count = 24 if i < 4 else 12
            for row in (0.3, 0.75):
                for k in range(count):
                    a = TAU * (k + 0.5 * (i % 2) + row) / count
                    zz = z0 + hgt * (row + jitter.uniform(-0.08, 0.08))
                    rr = (r0 + (r1 - r0) * (zz - z0) / hgt) * math.cos(math.pi / n)
                    base = np.array([bx + math.cos(a) * rr * 0.98, by + math.sin(a) * rr * 0.98, zz])
                    out = np.array([math.cos(a), math.sin(a), jitter.uniform(0.25, 0.9)])
                    L = jitter.uniform(1.2, 2.6)
                    add_tube(acc, trim, [base, base + out * L * 0.5, base + out * L + np.array([0, 0, L * 0.15])], [0.2, 0.12, 0.0], 5, cap1=False)
    # The crown of horns about the Eye: two great horns and a ring of lesser ones.
    ztop = stages[-1][0] + stages[-1][3]
    for s in (-1, 1):
        pts = []
        for k in range(22):
            t = k / 21
            pts.append((bx + s * (1.9 + 1.6 * math.sin(t * 2.2) - t * t * 2.6), by + 0.4 * math.sin(t * 3), ztop - 1 + t * 15))
        radii = [0.95 * (1 - t) ** 0.8 * (1 + 0.08 * math.sin(t * 40)) + 0.001 for t in np.linspace(0, 1, 22)][:-1] + [0.0]
        add_tube(acc, tower, pts, radii, 9, cap1=False)
        for k in range(3, 18, 3):
            p = np.array(pts[k])
            out = np.array([s * 0.8, jitter.uniform(-0.5, 0.5), 0.5])
            add_tube(acc, trim, [p, p + out * 1.2], [radii[k] * 0.4, 0.0], 4, cap1=False)
    for k in range(14):
        a = TAU * k / 14 + 0.2
        if abs(math.cos(a)) > 0.92:
            continue
        pts = []
        L = jitter.uniform(4, 8)
        for j in range(12):
            t = j / 11
            rr = 2.2 + math.sin(t * 2.0) * 1.3 - t * t * 0.9
            pts.append((bx + math.cos(a) * rr, by + math.sin(a) * rr, ztop - 0.5 + t * L))
        add_tube(acc, trim, pts, [0.42 * (1 - t) + 0.001 for t in np.linspace(0, 1, 12)][:-1] + [0.0], 6, cap1=False)
    eye = np.array([bx, by - 0.4, ztop + 8.5])
    add_ellipsoid(acc, acc.m('eye'), eye, (1.3, 0.55, 2.4), np.eye(3), 16, 10)
    add_ellipsoid(acc, acc.m('socket'), eye + np.array([0, -0.5, 0]), (0.18, 0.12, 1.7), np.eye(3), 8, 6)


def ranges(acc):
    """Ash-grey mountain ranges round the plain, ridged and gullied."""
    jitter = random.Random(61)
    bx, by = 34, 92
    placed = 0
    for k in range(40):
        if placed >= 20:
            break
        a = jitter.uniform(0, TAU)
        r = jitter.uniform(85, 125)
        x, y = math.cos(a) * r, math.sin(a) * r
        if abs(x - bx) < 28 and y > 60 or math.hypot(x + 70, y - 55) < 40:
            continue
        rad = jitter.uniform(22, 34)
        hgt = jitter.uniform(18, 36)
        seed = 70 + k
        nm = Noise(seed)
        g = float(terrain(x, y)) - 2

        def height(R, A, X, Y, rad=rad, hgt=hgt, nm=nm, g=g):
            t = np.clip(R / rad, 0, 1)
            z = hgt * (1 - t) ** 1.5 * (0.75 + 0.5 * nm.ridged(X * 0.05, Y * 0.05, 4))
            z = z - (1 - np.abs(np.sin(A * 9 + nm.n2(X * 0.04, Y * 0.04) * 2))) ** 4 * (1 - t) * 3.0
            return g + z

        def mats(verts, q):
            fn = face_normals(verts, q)
            up = fn[:, 2] / (np.linalg.norm(fn, axis=1) + 1e-12)
            m = np.full(len(q), acc.m('doom'))
            m[up < 0.6] = acc.m('rock2')
            return m

        radial(acc, x, y, np.concatenate([[0.5], np.linspace(2, rad, 13)]), TAU * np.arange(44) / 44, height, mats, g)
        placed += 1


# Building it ---------------------------------------------------------------------------------


def build():
    reset()
    mats = make_materials()
    acc = Acc(mats)
    for i, c in enumerate(hex_centres()):
        hex_frame(f'mortar.{i}', c, 0.9, 1.0, FLOOR_TOP - 0.08, FLOOR_TOP + 0.02, mats['mortar'])
    cracks = make_cracks()
    report = []

    def mark(what):
        report.append((what, acc.triangles()))

    pieces, seams = slab_floor(acc, cracks)
    mark('slabs')
    slab_bed(acc, seams)
    crack_strips(acc, cracks, pieces)
    mark('cracks and seams')
    ground(acc)
    fissure_strips(acc)
    mark('ground')
    lava(acc)
    mark('lava')
    crust(acc)
    mark('crust')
    banks(acc)
    mark('banks')
    layout = Layout()
    stakes(acc, layout)
    mark('stakes')
    rocks = Rocks(acc)
    spurs(acc, rocks, layout)
    mark('spurs')
    stones(rocks, pieces, layout)
    rocks.flush()
    mark('stones')
    drifts(acc, pieces, layout)
    mark('drifts')
    remains(acc, pieces, layout)
    mark('remains')
    doom(acc)
    mark('doom')
    barad_dur(acc)
    mark('tower')
    ranges(acc)
    mark('ranges')
    last = 0
    for what, n in report:
        print(f'PART {what}: {n - last} triangles')
        last = n
    acc.realize(NAME)
    return [m.name for m in acc.mats if m.name not in FLAT]


if __name__ == '__main__':
    smooth_mats = build()
    finish_hd(NAME, CEILING, smooth=smooth_mats, samples=16)
