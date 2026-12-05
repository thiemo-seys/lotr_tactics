"""Mordor study, design 5: Cinematic (README.md, The tiers): about 2,000,000 triangles, smooth-shaded
with hard edges kept on fractures and made things.

The slopes of Orodruin as today's arena lays them out (../arenas/mordor.py), built as a stylised
film backdrop. Near the board: worn basalt slabs with chipped, bevelled edges, gentle relief, hairline
cracks and deep glowing fissures that split them, ash settled in their gaps, pebbles and grit, embers
in the fissures. Round the floor: eroded ground with ridges, gullies and rippled ash drifts, fissures
glowing in it, two rivers of fire with drifting crust plates, glowing seams, swells and ropy cooled
banks, fractured crags with strata, clusters of columnar basalt, scree, bones, skulls and broken Orc
gear, Orc stakes with bands, barbs, chains and tattered banners. Far off: Mount Doom with its crater,
plume and flows of fire, Barad-dur ribbed and spiked with its Eye, and eroded ranges round.

Everything big is built with numpy on adaptive grids: very fine round the floor, coarse far out, so
the triangles go where the cameras look. Deterministic: every random draw is from a seeded
random.Random, and noise tables are drawn from one too.
"""

import math
import os
import random
import sys

import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from arena import COURT, FLOOR_TOP, LOW_BAND, SQRT3, hex_centres, hex_frame, on_board_or_bench, zone  # noqa: E402
from hd import finish_hd  # noqa: E402
from kit import material, reset  # noqa: E402

CEILING = 2000000
FLOOR = (12.0, 12.0)
SLAB = 2.0
GAP = 0.1
LAVA_Z = -0.75
HEXES = np.array([(c.x, c.y) for c in hex_centres()])


# Noise -----------------------------------------------------------------------------------------


def fade(t):
    return t * t * t * (t * (t * 6 - 15) + 10)


class Perlin:
    """Gradient noise in 2D and 3D on numpy arrays, its tables drawn from random.Random(seed)."""

    def __init__(self, seed):
        r = random.Random(seed)
        p = list(range(256))
        r.shuffle(p)
        self.p = np.array(p * 2, dtype=np.int64)
        self.g2 = np.array([(math.cos(a), math.sin(a)) for a in (r.uniform(0, math.tau) for _ in range(256))])
        g3 = []
        while len(g3) < 256:
            v = [r.uniform(-1, 1) for _ in range(3)]
            length = math.sqrt(sum(c * c for c in v))
            if 0.2 < length <= 1:
                g3.append([c / length for c in v])
        self.g3 = np.array(g3)

    def n2(self, x, y):
        x, y = np.asarray(x, float), np.asarray(y, float)
        x0, y0 = np.floor(x), np.floor(y)
        fx, fy = x - x0, y - y0
        ix, iy = x0.astype(np.int64) & 255, y0.astype(np.int64) & 255
        p, g = self.p, self.g2

        def corner(cx, cy, dx, dy):
            h = p[p[ix + cx] + iy + cy] & 255
            return g[h, 0] * dx + g[h, 1] * dy

        u, v = fade(fx), fade(fy)
        a = corner(0, 0, fx, fy) + u * (corner(1, 0, fx - 1, fy) - corner(0, 0, fx, fy))
        b = corner(0, 1, fx, fy - 1) + u * (corner(1, 1, fx - 1, fy - 1) - corner(0, 1, fx, fy - 1))
        return (a + v * (b - a)) * 1.4

    def n3(self, x, y, z):
        x, y, z = np.asarray(x, float), np.asarray(y, float), np.asarray(z, float)
        x0, y0, z0 = np.floor(x), np.floor(y), np.floor(z)
        fx, fy, fz = x - x0, y - y0, z - z0
        ix, iy, iz = x0.astype(np.int64) & 255, y0.astype(np.int64) & 255, z0.astype(np.int64) & 255
        p, g = self.p, self.g3

        def corner(cx, cy, cz):
            h = p[p[p[ix + cx] + iy + cy] + iz + cz] & 255
            return g[h, 0] * (fx - cx) + g[h, 1] * (fy - cy) + g[h, 2] * (fz - cz)

        u, v, w = fade(fx), fade(fy), fade(fz)

        def lerp(a, b, t):
            return a + t * (b - a)

        x00 = lerp(corner(0, 0, 0), corner(1, 0, 0), u)
        x10 = lerp(corner(0, 1, 0), corner(1, 1, 0), u)
        x01 = lerp(corner(0, 0, 1), corner(1, 0, 1), u)
        x11 = lerp(corner(0, 1, 1), corner(1, 1, 1), u)
        return lerp(lerp(x00, x10, v), lerp(x01, x11, v), w) * 1.6

    def fbm2(self, x, y, octaves=4, gain=0.5, lacunarity=2.03):
        total, amp, norm = 0.0, 1.0, 0.0
        for k in range(octaves):
            f = lacunarity**k
            total = total + amp * self.n2(x * f + 17.3 * k, y * f - 9.1 * k)
            norm += amp
            amp *= gain
        return total / norm

    def ridged2(self, x, y, octaves=4, gain=0.5, lacunarity=2.03):
        """Ridged noise, 0 to 1: sharp crests along the zero lines of the noise, valleys between."""
        total, amp, norm = 0.0, 1.0, 0.0
        for k in range(octaves):
            f = lacunarity**k
            r = 1 - np.abs(self.n2(x * f + 5.7 * k, y * f + 3.3 * k))
            total = total + amp * r * r
            norm += amp
            amp *= gain
        return total / norm

    def fbm3(self, x, y, z, octaves=3, gain=0.5, lacunarity=2.03):
        total, amp, norm = 0.0, 1.0, 0.0
        for k in range(octaves):
            f = lacunarity**k
            total = total + amp * self.n3(x * f + 11.1 * k, y * f - 7.7 * k, z * f + 3.9 * k)
            norm += amp
            amp *= gain
        return total / norm


NOISE = Perlin(5005)
DETAIL = Perlin(5006)
ROCKN = Perlin(5007)


def sstep(t):
    t = np.clip(t, 0.0, 1.0)
    return t * t * (3 - 2 * t)


# Materials -------------------------------------------------------------------------------------

MATS = []
IDX = {}


def mat(name, colour, roughness=0.9, metallic=0.0, emission=None, strength=1.0):
    m = material(name, colour, roughness=roughness, metallic=metallic, emission=emission, emission_strength=strength)
    IDX[name] = len(MATS)
    MATS.append(m)
    return IDX[name]


def materials():
    for i, c in enumerate((0x3E3532, 0x4A3F3A, 0x352E2B, 0x443935)):
        mat(f'slab{i}', c)
    mat('slabchip', 0x4B403A)
    mat('slabhair', 0x2A2220, roughness=1.0)
    mat('slabside', 0x2B2421)
    mat('mortar', 0x1C1715, roughness=1.0)
    for i, c in enumerate((0x3A302C, 0x433731, 0x312925)):
        mat(f'ash{i}', c, roughness=1.0)
    mat('ashfine', 0x4E423B, roughness=1.0)
    mat('ashdrift', 0x52453E, roughness=1.0)
    mat('scorch', 0x5A2A18, roughness=1.0)
    for i, c in enumerate((0x2C2624, 0x3A322E, 0x241F1D)):
        mat(f'rock{i}', c)
    mat('rockfresh', 0x41362F)
    mat('rockstrata', 0x33292A)
    mat('ashdust', 0x4E423B, roughness=1.0)
    mat('basalt0', 0x272223)
    mat('basalt1', 0x312A29)
    mat('basalttop', 0x3D3330)
    mat('crust', 0x231B19, roughness=0.75)
    mat('crustglow', 0x6A1A08, roughness=0.8, emission=0xFF3A0A, strength=1.4)
    mat('lava', 0xFF5A14, roughness=0.6, emission=0xFF4A0A, strength=3.0)
    mat('lavahot', 0xFF8A2A, roughness=0.6, emission=0xFF7018, strength=3.6)
    mat('lavadim', 0xD8400E, roughness=0.65, emission=0xE0380A, strength=2.2)
    mat('crack', 0xE0460E, roughness=0.8, emission=0xFF5010, strength=2.2)
    mat('ember', 0xFFB050, roughness=0.6, emission=0xFF9A30, strength=5.0)
    mat('iron', 0x2B2725, roughness=0.6, metallic=0.15)
    mat('rust', 0x4E2C1E, roughness=0.9, metallic=0.1)
    mat('rag', 0x5A1E16, roughness=1.0)
    mat('ragdark', 0x2E1410, roughness=1.0)
    mat('bone', 0x8E8270, roughness=0.8)
    mat('bonedark', 0x2E2520, roughness=1.0)
    mat('wood', 0x3A2C22, roughness=0.9)
    mat('leather', 0x3B2A1F, roughness=0.9)
    mat('eye', 0xFF8A2A, roughness=0.5, emission=0xFF7A1A, strength=5.0)
    mat('pupil', 0x140806, roughness=1.0)
    mat('doom', 0x2E2522, roughness=1.0)
    mat('doomash', 0x3C302B, roughness=1.0)
    mat('smoke', 0x231A18, roughness=1.0)
    mat('smokeglow', 0x4A1A0E, roughness=1.0, emission=0x8A2A0A, strength=0.8)
    mat('tower', 0x1E1A19, roughness=0.8)
    mat('towerdark', 0x141110, roughness=0.9)
    mat('towerwindow', 0x5A1A0A, roughness=0.8, emission=0xFF4A10, strength=2.0)


# Meshes ----------------------------------------------------------------------------------------


class Bucket:
    """Triangles gathered as numpy arrays and made into one Blender mesh at the end: far faster than
    an object per part. Faces are triangles, wound counter-clockwise seen from outside."""

    def __init__(self, name):
        self.name = name
        self.V, self.F, self.M = [], [], []
        self.n = 0

    def add(self, verts, faces, mats, compact=False):
        verts = np.asarray(verts, dtype=np.float64).reshape(-1, 3)
        faces = np.asarray(faces, dtype=np.int64).reshape(-1, 3)
        if len(faces) == 0:
            return
        if compact:
            used, inverse = np.unique(faces, return_inverse=True)
            verts, faces = verts[used], inverse.reshape(-1, 3)
        if isinstance(mats, str):
            mats = IDX[mats]
        mats = np.broadcast_to(np.asarray(mats, dtype=np.int32), (len(faces),)).copy()
        self.V.append(verts)
        self.F.append(faces + self.n)
        self.M.append(mats)
        self.n += len(verts)

    def triangles(self):
        return sum(len(f) for f in self.F)

    def emit(self):
        if not self.F:
            return None
        V = np.concatenate(self.V).astype(np.float32)
        F = np.concatenate(self.F).astype(np.int32)
        M = np.concatenate(self.M).astype(np.int32)
        me = bpy.data.meshes.new(self.name)
        me.vertices.add(len(V))
        me.vertices.foreach_set('co', V.ravel())
        me.loops.add(F.size)
        me.loops.foreach_set('vertex_index', F.ravel())
        me.polygons.add(len(F))
        me.polygons.foreach_set('loop_start', np.arange(0, F.size, 3, dtype=np.int32))
        for m in MATS:
            me.materials.append(m)
        me.polygons.foreach_set('material_index', M)
        me.update(calc_edges=True)
        me.validate()
        obj = bpy.data.objects.new(self.name, me)
        bpy.context.scene.collection.objects.link(obj)
        self.V = self.F = self.M = None
        return obj


def rot(yaw=0.0, tx=0.0, ty=0.0):
    """Rotation: tip by tx about x and ty about y, then turn by yaw about z (radians)."""
    cx, sx, cy, sy, cz, sz = math.cos(tx), math.sin(tx), math.cos(ty), math.sin(ty), math.cos(yaw), math.sin(yaw)
    rx = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])
    ry = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    rz = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
    return rz @ ry @ rx


def grid_faces(ni, nj, alternate=True):
    """Triangles of a grid of (ni + 1) x (nj + 1) vertices, index i * (nj + 1) + j, counter-clockwise
    seen from +z when i runs along x and j along y."""
    i, j = np.meshgrid(np.arange(ni), np.arange(nj), indexing='ij')
    a = (i * (nj + 1) + j).ravel()
    b, c, d = a + nj + 1, a + nj + 2, a + 1
    flip = ((i + j) % 2 == 1).ravel() if alternate else np.zeros(a.shape, bool)
    t1 = np.where(flip[:, None], np.stack([a, b, d], 1), np.stack([a, b, c], 1))
    t2 = np.where(flip[:, None], np.stack([b, c, d], 1), np.stack([a, c, d], 1))
    return np.concatenate([t1, t2]), np.concatenate([np.arange(len(a))] * 2)


def loft(rings, closed=True, cap_top=False, cap_bottom=False):
    """Triangles joining rings (k, n, 3), each counter-clockwise about the direction the rings go:
    vertices and faces, with fans closing the ends if asked."""
    rings = np.asarray(rings, float)
    k, n = rings.shape[:2]
    V = rings.reshape(-1, 3)
    faces = []
    m = n if closed else n - 1
    for r in range(k - 1):
        for i in range(m):
            j = (i + 1) % n
            a, b, c, d = r * n + i, r * n + j, (r + 1) * n + j, (r + 1) * n + i
            faces += [(a, b, c), (a, c, d)]
    V = [V]
    if cap_top:
        centre = len(rings.reshape(-1, 3))
        V.append(rings[-1].mean(0)[None])
        faces += [((k - 1) * n + i, (k - 1) * n + (i + 1) % n, centre) for i in range(n)]
    if cap_bottom:
        centre = sum(len(v) for v in V)
        V.append(rings[0].mean(0)[None])
        faces += [((i + 1) % n, i, centre) for i in range(n)]
    return np.concatenate(V), np.array(faces, dtype=np.int64)


def frames_along(points):
    """Tangents and two normals along a polyline, carried along it without twisting."""
    points = np.asarray(points, float)
    t = np.gradient(points, axis=0)
    t /= np.linalg.norm(t, axis=1)[:, None]
    up = np.array([0, 0, 1.0]) if abs(t[0, 2]) < 0.9 else np.array([1.0, 0, 0])
    u = np.cross(up, t[0])
    u /= np.linalg.norm(u)
    us, vs = [], []
    for k in range(len(points)):
        u = u - t[k] * u.dot(t[k])
        u /= np.linalg.norm(u)
        v = np.cross(t[k], u)
        us.append(u)
        vs.append(v)
    return t, np.array(us), np.array(vs)


def tube(points, radii, n=6, cap_top=True, cap_bottom=True, phase=0.0):
    """A tube along a polyline, `radii` one per point (or a number)."""
    points = np.asarray(points, float)
    radii = np.broadcast_to(np.asarray(radii, float), (len(points),))
    _, us, vs = frames_along(points)
    a = phase + np.arange(n) * math.tau / n
    # u x v = t, so a ring by angle round (u, v) is counter-clockwise about the tangent.
    rings = points[:, None, :] + radii[:, None, None] * (np.cos(a)[None, :, None] * us[:, None, :] + np.sin(a)[None, :, None] * vs[:, None, :])
    return loft(rings, cap_top=cap_top, cap_bottom=cap_bottom)


def torus(R, r, n=8, m=4):
    a = np.arange(n) * math.tau / n
    pts = np.stack([np.cos(a) * R, np.sin(a) * R, np.zeros(n)], 1)
    b = np.arange(m) * math.tau / m
    rings = []
    for k in range(n):
        radial = np.array([math.cos(a[k]), math.sin(a[k]), 0])
        tangent = np.array([-math.sin(a[k]), math.cos(a[k]), 0])
        up = np.cross(tangent, radial) * -1  # radial x up = tangent, so the ring winds about it
        rings.append(pts[k] + r * (np.cos(b)[:, None] * radial + np.sin(b)[:, None] * up))
    rings = np.array(rings + [rings[0]])
    V, F = loft(rings)
    return V, F


def icosphere(level):
    """A unit icosphere, faces outward."""
    t = (1 + 5**0.5) / 2
    verts = [(-1, t, 0), (1, t, 0), (-1, -t, 0), (1, -t, 0), (0, -1, t), (0, 1, t), (0, -1, -t), (0, 1, -t), (t, 0, -1), (t, 0, 1), (-t, 0, -1), (-t, 0, 1)]
    verts = [np.array(v, float) / np.linalg.norm(v) for v in verts]
    faces = [(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8),
             (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)]
    for _ in range(level):
        cache = {}

        def mid(a, b):
            key = (a, b) if a < b else (b, a)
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
    V = np.array(verts)
    F = np.array(faces, dtype=np.int64)
    n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    flip = np.einsum('ij,ij->i', n, V[F].mean(1)) < 0
    F[flip] = F[flip][:, ::-1]
    return V, F


ICO = {k: icosphere(k) for k in range(5)}


def face_normals(V, F):
    n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    length = np.linalg.norm(n, axis=1)
    return n / np.maximum(length, 1e-12)[:, None]


# The ground -------------------------------------------------------------------------------------


def channel(x, y):
    """1 in a river of fire, 0 out of it: one sweeping across the far side, one down the right."""
    far = 1 - sstep(np.abs(y - (17.5 + 2.5 * np.sin(x * 0.12))) / 2.6)
    right = (1 - sstep(np.abs(x - (17.0 + 1.8 * np.sin(y * 0.15 + 1))) / 2.0)) * sstep((y + 30) / 6)
    return np.maximum(far, right)


def box_dist(x, y, half):
    dx, dy = np.maximum(np.abs(x) - half[0], 0.0), np.maximum(np.abs(y) - half[1], 0.0)
    return np.hypot(dx, dy)


def drift(x, y):
    """0 to 1: where wind-blown ash lies deep, kept out of the court and band."""
    d = box_dist(x, y, (10.4, 11.0))
    n = NOISE.fbm2(x * 0.11 + 40, y * 0.11 - 12, 3)
    return sstep((n - 0.12) / 0.3) * sstep(d / 2.5)


def height(x, y):
    """The ground: today's slopes, eroded into ridges and gullies, with ash drifts and the rivers of
    fire cut into it. Inside the floor, the bed of ash under the slabs, seen in their gaps."""
    x, y = np.asarray(x, float), np.asarray(y, float)
    d = box_dist(x, y, FLOOR)
    rough = 0.6 * np.sin(x * 0.41 + 0.3) * np.sin(y * 0.37 + 0.9) + 0.35 * np.sin(x * 0.9 + y * 0.7)
    base = FLOOR_TOP - 0.1 + sstep(d / 5) * (0.3 + np.maximum(rough, -0.35)) + sstep((d - 14) / 25) * 3.5
    # Erosion: ridges and gullies from domain-warped ridged noise, rising with distance.
    wx = x + 4.0 * NOISE.fbm2(x * 0.05, y * 0.05, 2)
    wy = y + 4.0 * NOISE.fbm2(x * 0.05 + 31, y * 0.05 + 17, 2)
    ridges = NOISE.ridged2(wx * 0.09, wy * 0.09, 4) - 0.45
    base = base + ridges * (sstep((d - 1) / 9) * 1.1 + sstep((d - 18) / 30) * 3.5)
    # Fine bumps and broken ground.
    base = base + DETAIL.fbm2(x * 0.6, y * 0.6, 4) * (0.04 + 0.22 * sstep(d / 14))
    # Ash drifts with wind ripples.
    dr = drift(x, y)
    ripple = 0.014 * np.sin((x * 0.83 + y * 0.56) * 11 + 3 * DETAIL.n2(x * 0.3, y * 0.3))
    base = base + dr * (0.42 + ripple)
    # The bed of ash under the floor, heaped in places so the gaps look filled.
    bed = FLOOR_TOP - 0.135 + 0.1 * np.clip(DETAIL.fbm2(x * 0.7 + 3, y * 0.7 - 5, 3) * 1.6 + 0.2, 0, 1)
    inner = 1 - sstep(d / 1.2)
    base = base * (1 - inner) + bed * inner
    ch = channel(x, y)
    z = base - ch * (base - LAVA_Z + 1.0)
    # Ropy cooled banks: folds across the flow on the slopes down into the fire.
    far = 1 - sstep(np.abs(y - (17.5 + 2.5 * np.sin(x * 0.12))) / 2.6)
    along = np.where(far >= ch - 1e-9, x + 0.35 * (y - (17.5 + 2.5 * np.sin(x * 0.12))) ** 2, y + 0.35 * (x - 17.0 - 1.8 * np.sin(y * 0.15 + 1)) ** 2)
    bank = sstep((ch - 0.2) / 0.1) * (1 - sstep((ch - 0.36) / 0.08))
    swirl = 2.6 * DETAIL.n2(x * 0.45, y * 0.45) + 1.2 * DETAIL.n2(x * 1.3 + 7, y * 1.3)
    amp = 0.05 * (0.6 + 0.4 * NOISE.n2(x * 0.7 + 3, y * 0.7))
    z = z + bank * amp * np.sin(along * (math.tau / 0.62) + swirl)
    return z


def surface(x, y):
    return float(height(np.array([x]), np.array([y]))[0])


def channel1(x, y):
    return float(channel(np.array([x]), np.array([y]))[0])


def graded(lo, hi, fine, h_fine, coarse=None, growth=1.055, h_max=3.2):
    """Positions from lo to hi along an axis: `fine` is a list of (start, end, spacing) spans, laid
    edge to edge in order; outside them the spacing grows by `growth` up to `h_max`."""
    pts = []
    for a, b, h in fine:
        n = max(1, int(round((b - a) / h)))
        span = np.linspace(a, b, n + 1)
        pts.extend(span if not pts else span[1:])
    first, last = pts[0], pts[-1]
    up, u, s = [], last, fine[-1][2]
    while u < hi - 1e-6:
        s = min(s * growth, h_max)
        u = min(u + s, hi)
        up.append(u)
    down, u, s = [], first, fine[0][2]
    while u > lo + 1e-6:
        s = min(s * growth, h_max)
        u = max(u - s, lo)
        down.append(u)
    return np.array(down[::-1] + pts + up)


def in_hexes(x, y, radius):
    """Whether points are inside any of the board's hexes of this radius (pointy-top)."""
    x, y = np.asarray(x, float), np.asarray(y, float)
    out = np.zeros(x.shape, bool)
    near = (np.abs(x) < 7) & (np.abs(y) < 6.5)
    if near.any():
        dx = np.abs(x[near][:, None] - HEXES[None, :, 0])
        dy = np.abs(y[near][:, None] - HEXES[None, :, 1])
        inside = (dx <= radius * SQRT3 / 2) & (dy <= radius) & (dy <= radius - dx / SQRT3)
        out[near] = inside.any(1)
    return out


class Fissures:
    """Polylines of glowing fissures, with their half-widths, and distances to them."""

    def __init__(self):
        self.segments = []  # (ax, ay, bx, by, wa, wb)
        self.lines = []

    def add(self, points, widths):
        for (a, b), (wa, wb) in zip(zip(points, points[1:]), zip(widths, widths[1:])):
            self.segments.append((a[0], a[1], b[0], b[1], wa, wb))

    def field(self, x, y, pad=0.0):
        """For points, the smallest distance to a fissure divided by its half-width there (inf far
        from any), so under 1 is inside one."""
        x, y = np.asarray(x, float), np.asarray(y, float)
        best = np.full(x.shape, np.inf)
        for ax, ay, bx, by, wa, wb in self.segments:
            w = max(wa, wb) + pad
            box = (x > min(ax, bx) - w) & (x < max(ax, bx) + w) & (y > min(ay, by) - w) & (y < max(ay, by) + w)
            if not box.any():
                continue
            px, py = x[box] - ax, y[box] - ay
            ex, ey = bx - ax, by - ay
            t = np.clip((px * ex + py * ey) / max(ex * ex + ey * ey, 1e-12), 0, 1)
            dist = np.hypot(px - t * ex, py - t * ey)
            width = wa + (wb - wa) * t + pad
            best[box] = np.minimum(best[box], dist / width)
        return best


def walk(r, x, y, steps, step, turn, avoid=None):
    a = r.uniform(0, math.tau)
    pts = [(x, y)]
    for _ in range(steps):
        a += r.uniform(-turn, turn)
        s = r.uniform(*step)
        p = (pts[-1][0] + math.cos(a) * s, pts[-1][1] + math.sin(a) * s)
        if avoid is not None and avoid(*p):
            break
        pts.append(p)
    return pts


def taper(n, w):
    """Half-widths along a fissure of n points: widest in the middle, narrowing to its ends."""
    return [w * (0.35 + 0.65 * math.sin(math.pi * (k + 0.5) / n)) for k in range(n)]


def make_fissures():
    """Today's cracks across the floor (the same walk) and longer fissures in the ground round it."""
    floor, ground = Fissures(), Fissures()
    jitter = random.Random(31)
    made = 0
    while made < 26:
        x, y = jitter.uniform(-13, 13), jitter.uniform(-13, 13)
        if on_board_or_bench(x, y, 1.1):
            continue
        a = jitter.uniform(0, math.tau)
        points = [(x, y)]
        for _ in range(jitter.randint(3, 6)):
            a += jitter.uniform(-0.6, 0.6)
            step = jitter.uniform(0.4, 0.9)
            p = (points[-1][0] + math.cos(a) * step, points[-1][1] + math.sin(a) * step)
            if on_board_or_bench(p[0], p[1], 1.05):
                break
            points.append(p)
        if len(points) < 3:
            continue
        w = jitter.uniform(0.05, 0.085)
        # Finer kinks between the walk's points, so the crack zigzags.
        fine = [points[0]]
        for p, q in zip(points, points[1:]):
            for k in (1, 2, 3):
                t = k / 3
                nx, ny = -(q[1] - p[1]), q[0] - p[0]
                off = jitter.uniform(-0.06, 0.06) if k < 3 else 0
                fine.append((p[0] + (q[0] - p[0]) * t + nx * off, p[1] + (q[1] - p[1]) * t + ny * off))
        floor.add(fine, taper(len(fine), w))
        made += 1
    jitter = random.Random(37)
    made = tries = 0
    while made < 34 and tries < 4000:
        tries += 1
        x, y = jitter.uniform(-30, 30), jitter.uniform(-22, 34)
        d = float(box_dist(np.array(x), np.array(y), FLOOR))
        if d < 0.8 or d > 18 or channel1(x, y) > 0.08:
            continue
        pts = walk(jitter, x, y, jitter.randint(6, 12), (0.6, 1.3), 0.5, avoid=lambda px, py: channel1(px, py) > 0.15 or abs(px) < 12.2 and abs(py) < 12.2)
        if len(pts) < 4:
            continue
        widths = taper(len(pts), jitter.uniform(0.12, 0.24))
        ground.add(pts, widths)
        ground.lines.append((pts, widths))
        made += 1
    return floor, ground


FISSURE_PAD = 0.25
FISSURE_DEPTH = 0.34
FISSURE_GLOW = 0.2


def fissure_glow(B, ground_cracks, polylines):
    """The glow at the bottom of each fissure in the ground: a ribbon a little below the ground,
    which the fissure's walls cut off along a smooth line, not the grid's steps."""
    for points, widths in polylines:
        pts = np.asarray(points, float)
        seg = np.linalg.norm(np.diff(pts, axis=0), axis=1)
        s = np.concatenate([[0], np.cumsum(seg)])
        n = max(3, int(s[-1] / 0.09))
        t = np.linspace(0, s[-1], n)
        P = np.stack([np.interp(t, s, pts[:, 0]), np.interp(t, s, pts[:, 1])], 1)
        w = np.interp(t / s[-1], np.linspace(0, 1, len(widths)), widths) + FISSURE_PAD
        d = np.gradient(P, axis=0)
        d /= np.linalg.norm(d, axis=1)[:, None]
        nrm = np.stack([-d[:, 1], d[:, 0]], 1)
        across = np.array([-1, -0.5, 0, 0.5, 1]) * 0.62
        XY = P[:, None, :] + nrm[:, None, :] * (w[:, None, None] * across[None, :, None])
        x, y = XY[..., 0].ravel(), XY[..., 1].ravel()
        z = height(x, y) - FISSURE_GLOW
        V = np.stack([x, y, z], 1)
        F, cell = grid_faces(n - 1, 4, alternate=False)
        nr = face_normals(V, F)
        F = np.where((nr[:, 2] < 0)[:, None], F[:, ::-1], F)
        j = cell % 4
        B.add(V, F, np.where((j == 1) | (j == 2), IDX['lavahot'], IDX['crack']))


def terrain(B, floor_cracks, ground_cracks):
    xs = graded(-140, 140, [(-28, -9, 0.13), (-9, 9, 0.22), (9, 28, 0.13)], 0.13)
    ys = graded(-140, 140, [(-16, -9, 0.14), (-9, 9, 0.22), (9, 30, 0.12)], 0.12)
    X, Y = np.meshgrid(xs, ys, indexing='ij')
    x, y = X.ravel(), Y.ravel()
    z = height(x, y)
    # Fissures: a V cut into the ground with raised lips, glowing at the bottom.
    f = ground_cracks.field(x, y, pad=FISSURE_PAD)
    cut = np.clip(1 - f, 0, 1)
    lip = np.clip(1 - np.abs(f - 1.4) / 0.5, 0, 1)
    z = z - FISSURE_DEPTH * cut**0.7 + 0.03 * lip
    V = np.stack([x, y, z], 1)
    F, cell = grid_faces(len(xs) - 1, len(ys) - 1)
    ci, cj = cell // (len(ys) - 1), cell % (len(ys) - 1)
    cx, cy = (xs[ci] + xs[ci + 1]) / 2, (ys[cj] + ys[cj + 1]) / 2
    keep = ~in_hexes(cx, cy, 0.86)
    F, cx, cy = F[keep], cx[keep], cy[keep]
    # Materials, face by face.
    n = face_normals(V, F)
    slope = 1 - np.abs(n[:, 2])
    zc = V[F][:, :, 2].mean(1)
    ch = channel(cx, cy)
    d = box_dist(cx, cy, FLOOR)
    # Patches with dithered edges, so the grid's steps don't show where one colour meets another.
    patch = NOISE.fbm2(cx * 0.21 + 7, cy * 0.21 - 3, 3) + 0.09 * DETAIL.n2(cx * 4.1, cy * 4.1)
    m = np.where(patch > 0.18, IDX['ash1'], np.where(patch < -0.2, IDX['ash2'], IDX['ash0']))
    m = np.where((ch > 0.08) & (ch < 0.3) & (patch > -0.15), IDX['scorch'], m)
    m = np.where(drift(cx, cy) + 0.12 * DETAIL.n2(cx * 3.7 + 9, cy * 3.7) > 0.45, IDX['ashdrift'], m)
    m = np.where((slope > 0.3) & (d > 2), np.where(patch > 0, IDX['rock1'], IDX['rock0']), m)
    m = np.where((slope > 0.55) & (d > 2), np.where(np.sin(zc * 7 + patch * 3) > 0.2, IDX['rockstrata'], IDX['rock2']), m)
    m = np.where(d <= 0.4, np.where(zc > FLOOR_TOP - 0.085, IDX['ashfine'], IDX['ash2']), m)
    bank = (ch > 0.22) & (zc < LAVA_Z + 0.4 + 0.25 * patch)
    m = np.where(bank, IDX['crust'], m)
    B.add(V, F, m, compact=True)
    print(f'TERRAIN grid {len(xs)} x {len(ys)}, {len(F)} triangles')


def lava(B):
    """The rivers of fire: a swelling sheet, hottest down the middle, with cooled crust plates
    drifting on it, the glowing seams between them."""
    xs = graded(-140, 140, [(-30, 30, 0.22)], 0.22, h_max=2.5)
    ys = graded(-140, 140, [(-20, 30, 0.22)], 0.22, h_max=2.5)
    X, Y = np.meshgrid(xs, ys, indexing='ij')
    x, y = X.ravel(), Y.ravel()
    swell = 0.06 * NOISE.fbm2(x * 0.18, y * 0.18, 3) + 0.018 * DETAIL.fbm2(x * 1.1, y * 1.1, 2)
    z = LAVA_Z + swell
    V = np.stack([x, y, z], 1)
    F, cell = grid_faces(len(xs) - 1, len(ys) - 1)
    ci, cj = cell // (len(ys) - 1), cell % (len(ys) - 1)
    cx, cy = (xs[ci] + xs[ci + 1]) / 2, (ys[cj] + ys[cj + 1]) / 2
    ch = channel(cx, cy)
    keep = ch > 0.3
    F, cx, cy, ch = F[keep], cx[keep], cy[keep], ch[keep]
    heat = NOISE.fbm2(cx * 0.35 + 9, cy * 0.35, 3) + (ch - 0.8)
    m = np.where(heat > 0.28, IDX['lavahot'], np.where(heat < -0.12, IDX['lavadim'], IDX['lava']))
    B.add(V, F, m, compact=True)
    # Crust plates.
    jitter = random.Random(81)
    plates = 0
    for spacing, (x0, x1, y0, y1) in ((0.95, (-34, 34, -24, 30)), (1.8, (-120, 120, -120, 120))):
        nx, ny = int((x1 - x0) / spacing), int((y1 - y0) / spacing)
        for i in range(nx):
            for j in range(ny):
                px = x0 + (i + jitter.uniform(0.1, 0.9)) * spacing
                py = y0 + (j + jitter.uniform(0.1, 0.9)) * spacing
                pick = jitter.random()
                if spacing > 1 and -34 < px < 34 and -24 < py < 30:
                    continue
                c = channel1(px, py)
                if c < 0.5 or pick > (0.95 if c < 0.82 else 0.55) or surface(px, py) > LAVA_Z - 0.06:
                    continue
                plate(B, jitter, px, py, spacing * jitter.uniform(0.4, 0.55))
                plates += 1
    print(f'LAVA {plates} plates')


def plate(B, jitter, x, y, r):
    n = 9
    a0 = jitter.uniform(0, math.tau)
    radii = [r * jitter.uniform(0.7, 1.15) for _ in range(n)]
    radii = [(radii[k - 1] + 2 * radii[k] + radii[(k + 1) % n]) / 4 for k in range(n)]
    angles = [a0 + math.tau * k / n + jitter.uniform(-0.15, 0.15) for k in range(n)]
    stretch = jitter.uniform(1.0, 1.35)
    yaw = jitter.uniform(0, math.tau)
    top = LAVA_Z + 0.035 + jitter.uniform(-0.01, 0.015)
    rings = []
    for frac, dz in ((1.08, -0.06), (1.0, -0.005), (0.9, 0.012), (0.55, 0.03), (0.2, 0.04)):
        ring = []
        for k in range(n):
            ca, sa = math.cos(angles[k]) * radii[k] * frac * stretch, math.sin(angles[k]) * radii[k] * frac
            px = x + ca * math.cos(yaw) - sa * math.sin(yaw)
            py = y + ca * math.sin(yaw) + sa * math.cos(yaw)
            ring.append((px, py, top + dz + jitter.uniform(-0.006, 0.006)))
        rings.append(ring)
    V, F = loft(rings, cap_top=True)
    # The ring order runs inward and upward; the faces must face up and out.
    nrm = face_normals(V, F)
    if nrm[:, 2].mean() < 0:
        F = F[:, ::-1]
    m = np.full(len(F), IDX['crust'])
    m[: 2 * n] = IDX['crustglow']
    B.add(V, F, m)


# The floor ------------------------------------------------------------------------------------


class Slabs:
    """Where each slab lies, to set things on it."""

    def __init__(self):
        self.at = {}

    def top(self, x, y):
        """The slab top's height at (x, y), or None in a gap or where no slab lies."""
        i, j = math.floor(x / SLAB), math.floor(y / SLAB)
        s = self.at.get((i, j))
        if s is None:
            return None
        cx, cy, R, z0 = s
        lx, ly = x - cx, y - cy
        h = (SLAB - GAP) / 2 - 0.08
        if abs(lx) > h or abs(ly) > h:
            return None
        # The plane through the slab's top after its tilt.
        nrm = R @ np.array([0, 0, 1.0])
        return z0 - (nrm[0] * lx + nrm[1] * ly) / nrm[2]


def slab_floor(B, floor_cracks, slabs):
    """Worn basalt slabs: a fine grid each, with relief, worn and chipped edges, hairline cracks,
    and split by the deep glowing fissures, whose floors glow and hold embers."""
    jitter = random.Random(5)
    s = SLAB - GAP
    nx, ny = int(FLOOR[0] // SLAB), int(FLOOR[1] // SLAB)
    ember_tris = 0
    for i in range(-nx, nx):
        for j in range(-ny, ny):
            cx, cy = (i + 0.5) * SLAB, (j + 0.5) * SLAB
            where = zone(cx, cy)
            out = float(box_dist(np.array(cx), np.array(cy), (FLOOR[0] - 3.0, FLOOR[1] - 3.0))) / 3.0
            if jitter.random() < out * 0.9:
                continue
            sink = jitter.uniform(-0.025, 0.012) + (0 if where == 'court' else jitter.uniform(-0.03, 0))
            tilt = (0, 0) if where == 'court' else (jitter.uniform(-1.2, 1.2), jitter.uniform(-1.2, 1.2))
            base = jitter.randrange(4)
            seed = jitter.randrange(1 << 30)
            # Hidden under the board's hexes: a plain slab.
            sx, sy = np.meshgrid(np.linspace(cx - s / 2, cx + s / 2, 6), np.linspace(cy - s / 2, cy + s / 2, 6))
            hidden = in_hexes(sx.ravel(), sy.ravel(), 0.97).all()
            R = rot(0, math.radians(tilt[0]), math.radians(tilt[1]))
            z0 = FLOOR_TOP + sink
            slabs.at[(i, j)] = (cx, cy, R, z0)
            ember_tris += slab(B, cx, cy, s, R, z0, base, seed, 4 if hidden else 34, floor_cracks if not hidden else None)
    print(f'SLABS {len(slabs.at)}')


def slab(B, cx, cy, s, R, z0, base, seed, N, cracks):
    r = random.Random(seed)
    u = np.linspace(-s / 2, s / 2, N + 1)
    U, W = np.meshgrid(u, u, indexing='ij')
    lu, lv = U.ravel(), W.ravel()
    wx, wy = lu + cx, lv + cy
    edge = np.minimum(s / 2 - np.abs(lu), s / 2 - np.abs(lv))
    # Worn edges, wider where chipped.
    chipn = DETAIL.n2(wx * 3.1 + 50, wy * 3.1 - 20)
    width = 0.055 + 0.16 * np.clip(chipn - 0.2, 0, 1)
    t = np.clip(1 - edge / width, 0, 1)
    drop = 0.03 * t**1.6 + 0.06 * np.clip(chipn - 0.25, 0, 1) * t**0.8
    relief = 0.011 * DETAIL.fbm2(wx * 2.6, wy * 2.6, 3) + 0.006 * NOISE.n2(wx * 0.9 + seed % 97, wy * 0.9)
    lz = relief - drop
    F, _ = grid_faces(N, N)
    m = np.full(len(F), IDX[f'slab{base}'])
    if N > 6:
        fc = (lu[F].mean(1) + cx, lv[F].mean(1) + cy)
        tdrop = drop[F].max(1)
        m = np.where(tdrop > 0.05, IDX['slabchip'], m)
        # Hairline cracks: short wandering lines, a little sunk.
        hair = Fissures()
        for _ in range(r.choice((0, 0, 0, 1, 1, 2))):
            pts = walk(r, r.uniform(-s / 3, s / 3), r.uniform(-s / 3, s / 3), r.randint(3, 6), (0.12, 0.28), 0.7, avoid=lambda px, py: max(abs(px), abs(py)) > s / 2 - 0.02)
            if len(pts) > 2:
                hair.add(pts, [0.03] * len(pts))
        if hair.segments:
            hv = hair.field(lu, lv)
            lz = lz - 0.008 * np.clip(1.2 - hv, 0, 1)
            hf = hair.field(lu[F].mean(1), lv[F].mean(1))
            m = np.where(hf < 0.9, IDX['slabhair'], m)
    keep = np.ones(len(F), bool)
    if cracks is not None:
        fc = cracks.field(lu[F].mean(1) + cx, lv[F].mean(1) + cy)
        keep = fc >= 1.0
    V = np.stack([lu, lv, lz], 1)
    top_kept = F[keep]
    parts_V, parts_F, parts_M = [V], [top_kept], [m[keep]]
    nv = len(V)
    # Walls down every open edge: round the slab and along the fissures.
    edges = np.concatenate([top_kept[:, [0, 1]], top_kept[:, [1, 2]], top_kept[:, [2, 0]]])
    key = np.minimum(edges[:, 0], edges[:, 1]) * (nv + 1) + np.maximum(edges[:, 0], edges[:, 1])
    _, first, counts = np.unique(key, return_index=True, return_counts=True)
    open_edges = edges[first[counts == 1]]
    a, b = open_edges[:, 0], open_edges[:, 1]
    bottom = V.copy()
    bottom[:, 2] = -0.17
    wa = np.arange(len(a)) * 2 + nv
    WV = np.empty((len(a) * 2, 3))
    WV[0::2] = bottom[a]
    WV[1::2] = bottom[b]
    parts_V.append(WV)
    parts_F.append(np.concatenate([np.stack([b, a, wa], 1), np.stack([b, wa, wa + 1], 1)]))
    # Round the slab plain stone; down a fissure, lit red from below.
    rim = (np.minimum(edge[a], edge[b]) < 1e-6) & (np.maximum(edge[a], edge[b]) < 1e-6)
    wm = np.where(rim, IDX['slabside'], IDX['crustglow'])
    parts_M.append(np.concatenate([wm, wm]))
    count = nv + len(WV)
    embers = 0
    if (~keep).any():
        # The fissure's floor: the cut-out triangles, sunk and glowing.
        gone = F[~keep]
        used, inverse = np.unique(gone, return_inverse=True)
        GV = V[used].copy()
        GV[:, 2] = GV[:, 2] - 0.05 - 0.02 * np.abs(DETAIL.n2(GV[:, 0] * 9 + cx, GV[:, 1] * 9 + cy))
        parts_V.append(GV)
        parts_F.append(inverse.reshape(-1, 3) + count)
        parts_M.append(np.full(len(gone), IDX['crack']))
        count += len(GV)
        # Embers lying in it.
        cent = V[gone].mean(1)
        for k in range(0, len(cent), 9):
            p = cent[k] + np.array([0, 0, -0.045])
            ev, ef = ember_shape(r, p, r.uniform(0.012, 0.022))
            parts_V.append(ev)
            parts_F.append(ef + count)
            parts_M.append(np.full(len(ef), IDX['ember']))
            count += len(ev)
            embers += len(ef)
    allV = np.concatenate(parts_V)
    allV = allV @ R.T + np.array([cx, cy, z0])
    B.add(allV, np.concatenate(parts_F), np.concatenate(parts_M))
    return embers


def ember_shape(r, p, size):
    V, F = ICO[0]
    S = np.array([size, size * r.uniform(0.7, 1.2), size * 0.6])
    return V * S @ rot(r.uniform(0, 6.3), r.uniform(-0.4, 0.4)).T + p, F


def mortar(B):
    """The board's dais: a mortar hex frame under each hex, as today, its edge softly bevelled."""
    for c in hex_centres():
        hex_frame('mortar', c, 0.9, 1.0, FLOOR_TOP - 0.08, FLOOR_TOP + 0.02, MATS[IDX['mortar']])


# Rock ------------------------------------------------------------------------------------------


def fracture(P, r, planes, spread=(0.12, 0.3), tilt=(-0.25, 0.55)):
    """Cuts flat fracture faces into a cloud of points: each plane pushes the points beyond it back
    onto it. Returns the points and, for each, the plane it lies on (-1 for none)."""
    on = np.full(len(P), -1)
    for k in range(planes):
        phi, theta = r.uniform(0, math.tau), r.uniform(*tilt)
        n = np.array([math.cos(phi) * math.cos(theta), math.sin(phi) * math.cos(theta), math.sin(theta)])
        s = P @ n
        s0 = s.max() - r.uniform(*spread) * (s.max() - s.min())
        over = s > s0
        P[over] -= np.outer(s[over] - s0, n)
        on[over] = k
    return P, on


def on_one_plane(on, F):
    o = on[F]
    return (o[:, 0] >= 0) & (o[:, 0] == o[:, 1]) & (o[:, 1] == o[:, 2])


def crag(B, x, y, z, r, h, seed, level, lean=(0.0, 0.0), top=None):
    """A fractured crag of black rock: a tall shard with strata ledges, its faces broken by flat
    fracture planes, ash settled on its ledges."""
    rr = random.Random(seed)
    V, F = ICO[level]
    P = V.copy()
    t = (P[:, 2] + 1) / 2
    o = rr.uniform(0, 200)
    nse = ROCKN.fbm3(P[:, 0] * 1.6 + o, P[:, 1] * 1.6, P[:, 2] * 1.6 * max(1.0, h / r * 0.35), 4)
    radial = 1 + 0.24 * nse
    zz = (t - 0.2) / 0.8 * h
    band = rr.uniform(0.22, 0.42) * max(1.0, h / 4)
    phase = zz / band + 0.5 * ROCKN.n3(P[:, 0] * 1.1 + o, P[:, 1] * 1.1, 0.5)
    ledge = phase % 1.0
    radial = radial * (1 + 0.07 * (ledge**3 - 0.25))
    k = (1.18 - 0.9 * t**1.15) * radial
    sq = rr.uniform(0.65, 1.0)
    L = np.stack([P[:, 0] * r * k, P[:, 1] * r * sq * k, zz], 1)
    above = np.clip(zz / h, 0, 1)
    L[:, 0] += lean[0] * above**2
    L[:, 1] += lean[1] * above**2
    L, on = fracture(L, rr, rr.randint(2, 4), spread=(0.08, 0.22))
    L = L @ rot(rr.uniform(0, math.tau)).T
    if top is not None and L[:, 2].max() > top:
        L[:, 2] = np.where(L[:, 2] > 0, L[:, 2] * top / L[:, 2].max(), L[:, 2])
    W = L + np.array([x, y, z])
    keep = (L[F][:, :, 2] > -0.5 - 0.1 * h).any(1)
    F = F[keep]
    n = face_normals(W, F)
    zc = L[F][:, :, 2].mean(1)
    base = IDX[rr.choice(('rock0', 'rock1', 'rock2'))]
    m = np.full(len(F), base)
    strata = (np.floor(phase[F].mean(1)) % 3 == 0)
    m = np.where(strata, IDX['rockstrata'], m)
    m = np.where(on_one_plane(on, F), IDX['rockfresh'], m)
    m = np.where((n[:, 2] > 0.72) & (zc > 0.15), IDX['ashdust'], m)
    B.add(W, F, m, compact=True)


def rock_templates(level, count, seed):
    out = []
    for k in range(count):
        r = random.Random(seed + k)
        V, F = ICO[level]
        o = r.uniform(0, 200)
        P = V * (1 + 0.26 * ROCKN.fbm3(V[:, 0] * 1.3 + o, V[:, 1] * 1.3, V[:, 2] * 1.3, 3))[:, None]
        P, on = fracture(P, r, r.randint(2, 4), spread=(0.15, 0.38), tilt=(-0.6, 0.9))
        P[:, 2] = np.maximum(P[:, 2], -0.55)
        P /= np.abs(P).max(0)
        out.append((P, F, on_one_plane(on, F)))
    return out


def stone(B, tpl, x, y, z, size, r, mats, squash=0.65, sink=0.3):
    P, F, cut = tpl
    S = np.array([size * r.uniform(0.85, 1.3), size * r.uniform(0.7, 1.0), size * squash * r.uniform(0.8, 1.2)])
    W = (P * S) @ rot(r.uniform(0, math.tau), r.uniform(-0.25, 0.25), r.uniform(-0.25, 0.25)).T + np.array([x, y, z - S[2] * sink])
    base = IDX[r.choice(mats)]
    m = np.where(cut, IDX['rockfresh'] if r.random() < 0.6 else base, base)
    B.add(W, F, m)


def column(B, x, y, z, r, h, seed, mats, phase):
    """A column of basalt: a hexagon with worn corners, cracked across at joints, its top broken
    off at a slant."""
    rr = random.Random(seed)
    ang = phase + np.arange(6) * math.tau / 6 + np.array([rr.uniform(-0.08, 0.08) for _ in range(6)])
    ring = np.stack([np.cos(ang), np.sin(ang)], 1) * r * np.array([rr.uniform(0.9, 1.05) for _ in range(6)])[:, None]
    tilt_a = rr.uniform(0, math.tau)
    slope = math.tan(rr.uniform(0.05, 0.38))
    tilt = ring @ np.array([math.cos(tilt_a), math.sin(tilt_a)]) * slope
    tops = h + tilt - tilt.max()
    rings, kinds = [], []

    def add(zs, scale, kind):
        rings.append(np.concatenate([ring * scale, zs[:, None]], 1))
        kinds.append(kind)

    add(np.full(6, -0.45), 1.0, 0)
    joints = sorted(rr.uniform(0.25, 0.8) * tops.min() for _ in range(rr.randint(0, 3)) if tops.min() > 0.7)
    for j in joints:
        add(np.full(6, j - 0.025), 1.0, 0)
        add(np.full(6, j), 0.95, 1)
        add(np.full(6, j + 0.025), 1.0, 0)
    add(tops - 0.06, 1.0, 0)
    add(tops, 0.9, 2)
    V, F = loft(rings, cap_top=True)
    # The cap's centre a little sunk or raised: broken, not sawn.
    V[-1, 2] += rr.uniform(-0.05, 0.03)
    V = V + np.array([x, y, z])
    m = np.where(np.repeat(np.array(kinds[1:]), 12) == 2, IDX['basalttop'], IDX[mats])
    m = np.concatenate([m, np.full(6, IDX['basalttop'])])
    B.add(V, F, m)


def column_cluster(B, x, y, R, H, seed, top=None):
    rr = random.Random(seed)
    sp = rr.uniform(0.5, 0.75)
    r = sp / SQRT3 * 0.94
    yaw = rr.uniform(0, math.tau)
    c, s = math.cos(yaw), math.sin(yaw)
    lean = rr.uniform(0, math.tau)
    n = int(R / sp) + 2
    count = 0
    for a in range(-n, n + 1):
        for b in range(-n, n + 1):
            px, py = (a + b / 2) * sp, b * sp * SQRT3 / 2
            d = math.hypot(px, py)
            reach = R * (1 + 0.25 * math.sin(math.atan2(py, px) * 3 + seed))
            if d > reach or rr.random() < 0.08:
                continue
            wx, wy = x + px * c - py * s, y + px * s + py * c
            hh = H * (1 - d / reach) ** 0.6 * rr.uniform(0.55, 1.1) + 0.15
            hh += 0.4 * math.cos(math.atan2(py, px) - lean) * d / R * H * 0.3
            if top is not None:
                hh = min(hh, top)
            column(B, wx, wy, surface(wx, wy) - 0.05, r, max(hh, 0.12), rr.randrange(1 << 30), rr.choice(('basalt0', 'basalt1')), yaw + math.pi / 6 + rr.uniform(-0.06, 0.06))
            count += 1
    return count


class Layout:
    def __init__(self):
        self.taken = []

    def free(self, x, y, r):
        return all((x - ox) ** 2 + (y - oy) ** 2 >= (r + orad) ** 2 for ox, oy, orad in self.taken)

    def take(self, x, y, r):
        self.taken.append((x, y, r))


def spurs(B, small, layout, T1, T2):
    """Today's spurs of black rock, each now two or three fractured crags with scree at their feet,
    the nearest finest; columnar basalt in clusters; low shards in the band."""
    jitter = random.Random(41)
    placed = tries = 0
    feet = []
    while placed < 34 and tries < 4000:
        tries += 1
        x, y = jitter.uniform(-40, 40), jitter.uniform(-36, 40)
        if zone(x, y) != 'open' or abs(x) < 12.5 and abs(y) < 12.5 or channel1(x, y) > 0.05 or not layout.free(x, y, 2.0):
            continue
        d = float(box_dist(np.array(x), np.array(y), FLOOR))
        layout.take(x, y, 2.0)
        h, r = jitter.uniform(2.5, 4.5) + d * 0.18, jitter.uniform(0.7, 1.3)
        seed = 500 + placed
        sj = random.Random(seed)
        near = math.hypot(x, y * (0.7 if y > 0 else 1.3)) < 30
        for k in range(sj.randint(2, 3)):
            ox, oy = sj.uniform(-r, r) * 0.5, sj.uniform(-r, r) * 0.5
            lean = (sj.uniform(-0.25, 0.25) * h, sj.uniform(-0.25, 0.25) * h)
            cr = r * sj.uniform(0.6, 1.0) * 1.15
            crag(B, x + ox, y + oy, surface(x + ox, y + oy) - 0.15, cr, h * sj.uniform(0.55, 1.0), seed * 7 + k, 4 if near else 3, lean)
        feet.append((x, y, r, near))
        placed += 1
    # Scree at their feet.
    sj = random.Random(43)
    screes = 0
    for x, y, r, near in feet:
        for _ in range(70 if near else 26):
            a, dist = sj.uniform(0, math.tau), r * (0.7 + 2.4 * sj.random() ** 1.5)
            px, py = x + math.cos(a) * dist, y + math.sin(a) * dist
            if channel1(px, py) > 0.3 or zone(px, py) != 'open':
                continue
            size = sj.uniform(0.07, 0.38) * (1.3 - dist / (3.5 * r))
            tpl = T2[sj.randrange(len(T2))] if size > 0.2 and near else T1[sj.randrange(len(T1))]
            stone(small, tpl, px, py, surface(px, py), max(size, 0.05), sj, ('rock0', 'rock1', 'rock2'))
            screes += 1
    # Columnar basalt.
    cj = random.Random(47)
    cols = clusters = tries = 0
    while clusters < 9 and tries < 3000:
        tries += 1
        x, y = cj.uniform(-30, 30), cj.uniform(-24, 34)
        d = float(box_dist(np.array(x), np.array(y), FLOOR))
        if d < 1.5 or d > 16 or channel1(x, y) > 0.02 or not layout.free(x, y, 2.6) or zone(x, y) != 'open':
            continue
        layout.take(x, y, 2.4)
        cols += column_cluster(B, x, y, cj.uniform(1.3, 2.4), cj.uniform(1.0, 2.6) + d * 0.08, 900 + clusters)
        clusters += 1
    # Low shards and stubs of columns in the band.
    placed = tries = 0
    while placed < 18 and tries < 3000:
        tries += 1
        x, y = jitter.uniform(-10.6, 10.6), jitter.uniform(-11.2, 11.2)
        if zone(x, y) != 'low' or abs(x) < 9.4 and abs(y) < 10.4 or not layout.free(x, y, 0.6):
            continue
        layout.take(x, y, 0.6)
        if placed % 3 == 2:
            cols += column_cluster(B, x, y, 0.55, 0.7, 950 + placed, top=1.05)
        else:
            h = jitter.uniform(0.5, 1.05)
            crag(B, x, y, FLOOR_TOP - 0.08, jitter.uniform(0.25, 0.4), h, 700 + placed, 3, (jitter.uniform(-0.2, 0.2), jitter.uniform(-0.2, 0.2)), top=1.1)
        placed += 1
    print(f'ROCK {len(feet)} spurs, {screes} scree, {clusters} clusters, {cols} columns')


def scatter(B, layout, slabs, T0, T1, T2, floor_cracks, ground_cracks):
    """Stones over the ground beyond the band, pebbles and grit on and between the slabs, a few in
    the court (small and the slabs' own colours, so the board stays calm), embers in the fissures."""
    jitter = random.Random(71)
    stones = pebbles = grit = embers = 0
    tries = 0
    while stones < 650 and tries < 20000:
        tries += 1
        x, y = jitter.uniform(-30, 30), jitter.uniform(-22, 34)
        if zone(x, y) != 'open' or channel1(x, y) > 0.2 or not layout.free(x, y, 0.15):
            continue
        d = float(box_dist(np.array(x), np.array(y), FLOOR))
        size = jitter.uniform(0.08, 0.3) * (1 + d * 0.04) * (2.2 if jitter.random() < 0.08 else 1)
        z = slabs.top(x, y)
        z = surface(x, y) if z is None else max(z, surface(x, y))
        tpl = T2[jitter.randrange(len(T2))] if size > 0.22 else T1[jitter.randrange(len(T1))]
        stone(B, tpl, x, y, z, size, jitter, ('rock0', 'rock1', 'rock2', 'rock1'))
        stones += 1
    # Pebbles and grit on the floor and in its gaps, off the board and bench.
    tries = 0
    while (pebbles < 900 or grit < 3200) and tries < 60000:
        tries += 1
        x, y = jitter.uniform(-12.5, 12.5), jitter.uniform(-12.5, 12.5)
        if on_board_or_bench(x, y, 1.08):
            continue
        where = zone(x, y)
        top = slabs.top(x, y)
        gap = top is None
        # Fewer in the court; more in gaps, by the fissures and towards the floor's ragged edge.
        edge = float(box_dist(np.array(x), np.array(y), (8.0, 9.0)))
        near_crack = floor_cracks.field(np.array([x]), np.array([y]), pad=0.15)[0] < 2.5
        want = 0.12 + 0.6 * gap + 0.4 * near_crack + 0.25 * min(edge, 3)
        if where == 'court':
            want *= 0.45
        if jitter.random() > want:
            continue
        z = surface(x, y) if gap else max(top, surface(x, y))
        if pebbles < 900 and jitter.random() < 0.3:
            size = jitter.uniform(0.025, 0.06) if where == 'court' else jitter.uniform(0.04, 0.12)
            stone(B, T1[jitter.randrange(len(T1))], x, y, z, size, jitter, ('slab0', 'slab2', 'rock0', 'slab3'), sink=0.25)
            pebbles += 1
        elif grit < 3200:
            size = jitter.uniform(0.012, 0.028)
            stone(B, T0[jitter.randrange(len(T0))], x, y, z, size, jitter, ('slab2', 'ash0', 'rock1', 'slab0'), squash=0.8, sink=0.2)
            grit += 1
    # Embers in the ground's fissures.
    for ax, ay, bx, by, wa, wb in ground_cracks.segments:
        length = math.hypot(bx - ax, by - ay)
        for _ in range(int(length * 3.5)):
            t = jitter.random()
            px, py = ax + (bx - ax) * t, ay + (by - ay) * t
            w = (wa + (wb - wa) * t) * 0.35
            px += jitter.uniform(-w, w)
            py += jitter.uniform(-w, w)
            V, F = ember_shape(jitter, np.array([px, py, surface(px, py) - FISSURE_GLOW + 0.005]), jitter.uniform(0.02, 0.045))
            B.add(V, F, 'ember')
            embers += 1
    print(f'SCATTER {stones} stones, {pebbles} pebbles, {grit} grit, {embers} embers')


# Bones and broken gear ------------------------------------------------------------------------


def place(B, V, F, m, x, y, z, yaw, tilt=(0.0, 0.0)):
    B.add(np.asarray(V) @ rot(yaw, tilt[0], tilt[1]).T + np.array([x, y, z]), F, m)


def skull(r):
    V, F = ICO[2]
    P = V * np.array([0.1, 0.085, 0.085])
    # A long Orc muzzle forwards (+x) and down.
    front = np.clip(V[:, 0], 0, 1)
    low = np.clip(-V[:, 2], 0, 1)
    P[:, 0] += 0.05 * front * low
    P[:, 2] -= 0.02 * front * low
    dark = np.zeros(len(P), bool)
    for side in (-1, 1):
        c = np.array([0.82, 0.36 * side, 0.22])
        d = np.linalg.norm(V - c, axis=1)
        sink = np.clip(1 - d / 0.38, 0, 1)
        P -= (V * 0.035) * sink[:, None]
        dark |= sink > 0.35
    nose = np.linalg.norm(V - np.array([0.95, 0, -0.08]), axis=1) < 0.25
    dark |= nose
    P += np.array([0, 0, 0.06])
    m = np.where(dark[F].sum(1) >= 2, IDX['bonedark'], IDX['bone'])
    return P, F, m


def long_bone(r, length):
    xs = np.linspace(-length / 2, length / 2, 8)
    radii = np.array([0.028, 0.03, 0.017, 0.014, 0.014, 0.017, 0.03, 0.028]) * (length / 0.5) ** 0.5
    pts = np.stack([xs, np.zeros(8), np.zeros(8)], 1)
    pts[:, 1] = 0.01 * np.sin(np.linspace(0, math.pi, 8)) * r.uniform(-1, 1)
    V, F = tube(pts, radii, n=6)
    return V + np.array([0, 0, 0.012]), F


def ribcage(r):
    Vs, Fs, n = [], [], 0
    spine = np.stack([np.linspace(-0.3, 0.3, 9), np.zeros(9), 0.02 + 0.015 * np.sin(np.linspace(0, 3, 9))], 1)
    V, F = tube(spine, 0.018, n=5)
    Vs.append(V)
    Fs.append(F)
    n += len(V)
    for k in range(6):
        xk = -0.2 + k * 0.08
        for side in (-1, 1):
            if r.random() < 0.15:
                continue
            a = np.linspace(0.1, 2.4 - 0.1 * abs(k - 2.5) * 0.3, 7)
            rad = 0.2 - 0.012 * abs(k - 2)
            pts = np.stack([xk + 0.04 * np.sin(a), side * rad * np.sin(a), 0.02 + rad * 0.85 * (1 - np.cos(a)) * 0.55], 1)
            V, F = tube(pts, 0.009, n=4)
            Vs.append(V)
            Fs.append(F + n)
            n += len(V)
    return np.concatenate(Vs), np.concatenate(Fs)


def blade(r, length, curve=0.18, width=0.045):
    """A broken Orc scimitar lying flat: a curved blade ending in a jagged break, a guard and a
    grip."""
    k = 10
    t = np.linspace(0, 1, k)
    xs = t * length
    ys = curve * length * t**2
    w = width * (1 - 0.35 * t)
    nx, ny = np.gradient(ys), -np.gradient(xs)
    nl = np.hypot(nx, ny)
    nx, ny = nx / nl, ny / nl
    edge = np.stack([xs + nx * w, ys + ny * w], 1)
    spine = np.stack([xs - nx * w * 0.3, ys - ny * w * 0.3], 1)
    # The jagged break at the end.
    edge[-1] += np.array([r.uniform(-0.03, 0.0), 0])
    rings = []
    for z in (0.004, 0.0):
        rings.append(np.concatenate([np.column_stack([spine, np.full(k, 0.006 + z)]), np.column_stack([edge, np.full(k, 0.002 + z)])]))
    top = rings[0]
    F = []
    for i in range(k - 1):
        F += [(i, i + 1, k + i + 1), (i, k + i + 1, k + i)]
    V = top
    F = np.array(F)
    nrm = face_normals(V, F)
    F = np.where((nrm[:, 2] < 0)[:, None], F[:, ::-1], F)
    gV, gF = tube(np.array([[-0.02, -0.06, 0.012], [-0.02, 0.06, 0.012]]), 0.012, n=4)
    hV, hF = tube(np.array([[-0.03, 0, 0.014], [-0.16, -0.01, 0.014]]), 0.014, n=5)
    V = np.concatenate([V, gV, hV])
    F = np.concatenate([F, gF + len(top), hF + len(top) + len(gV)])
    m = np.concatenate([np.full(len(F) - len(gF) - len(hF), IDX['iron' if r.random() < 0.5 else 'rust']), np.full(len(gF), IDX['iron']), np.full(len(hF), IDX['leather'])])
    return V, F, m


def spear(r):
    length = r.uniform(0.6, 1.3)
    shaft = np.array([[0, 0, 0.02], [length, 0.01, 0.02]])
    V, F = tube(shaft, 0.016, n=5, cap_top=False)
    # A splintered end.
    tip = np.array([[length, 0.01, 0.02]])
    cone = [length + r.uniform(0.03, 0.09), r.uniform(-0.01, 0.02), 0.02 + r.uniform(-0.01, 0.01)]
    sV = np.concatenate([V[-5:], np.array([cone])])
    sF = np.array([(i, (i + 1) % 5, 5) for i in range(5)])
    hV = np.array([[0, -0.035, 0.02], [-0.2, 0, 0.022], [0, 0.035, 0.02], [0.03, 0, 0.022], [-0.08, 0, 0.034]])
    hF = np.array([(0, 4, 1), (1, 4, 2), (2, 4, 3), (3, 4, 0)])
    nrm = face_normals(sV, sF)
    sF = np.where((np.einsum('ij,ij->i', nrm, sV[sF].mean(1) - tip) < 0)[:, None], sF[:, ::-1], sF)
    hn = face_normals(hV, hF)
    hF = np.where((hn[:, 2] < 0)[:, None], hF[:, ::-1], hF)
    V2 = np.concatenate([V, sV, hV])
    F2 = np.concatenate([F, sF + len(V), hF + len(V) + len(sV)])
    m = np.concatenate([np.full(len(F) + len(sF), IDX['wood']), np.full(len(hF), IDX['rust'])])
    return V2, F2, m


def shield(r):
    """A round Orc shield, dished, with a spiked boss and an iron rim, a wedge broken out."""
    n = 18
    radius = r.uniform(0.26, 0.36)
    profile = [(0.0, 0.085), (0.1, 0.075), (0.18, 0.05), (0.22, 0.035), (0.6, 0.025), (0.92, 0.03), (1.0, 0.04), (1.04, 0.015)]
    gap = r.uniform(0, math.tau)
    width = r.uniform(0.5, 1.0) if r.random() < 0.6 else 0
    a = np.arange(n) * math.tau / n
    rings = []
    for rho, z in profile:
        rings.append(np.stack([np.cos(a) * rho * radius, np.sin(a) * rho * radius, np.full(n, z)], 1))
    V, F = loft(rings)
    nrm = face_normals(V, F)
    F = np.where((nrm[:, 2] < 0)[:, None], F[:, ::-1], F)
    band = np.repeat(np.arange(len(profile) - 1), 2 * n)
    seg = np.tile(np.repeat(np.arange(n), 2), len(profile) - 1)
    keep = np.ones(len(F), bool)
    if width:
        da = (a[seg] - gap + math.pi) % math.tau - math.pi
        keep = ~((np.abs(da) < width / 2) & (band >= 4))
    m = np.where(band <= 2, IDX['iron'], np.where(band >= 5, IDX['rust'], IDX['leather' if r.random() < 0.5 else 'wood']))
    # The boss's spike.
    sV = np.array([[0.05, 0, 0.08], [-0.03, 0.04, 0.08], [-0.03, -0.04, 0.08], [0, 0, 0.2]])
    sF = np.array([(0, 3, 1), (1, 3, 2), (2, 3, 0)])
    sn = face_normals(sV, sF)
    sF = np.where((np.einsum('ij,ij->i', sn, sV[sF].mean(1) - np.array([0, 0, 0.1])) < 0)[:, None], sF[:, ::-1], sF)
    V2 = np.concatenate([V, sV])
    F2 = np.concatenate([F[keep], sF + len(V)])
    m2 = np.concatenate([m[keep], np.full(3, IDX['iron'])])
    return V2, F2, m2


def helmet(r):
    V, F = ICO[2]
    P = V * np.array([0.13, 0.115, 0.12])
    P[:, 2] = np.maximum(P[:, 2], -0.01)
    keep = ~(V[F][:, :, 2] < -0.05).all(1)
    F = F[keep]
    sV, sF = tube(np.array([[0, 0, 0.1], [0.02, 0, 0.2], [0.05, 0, 0.26]]), np.array([0.03, 0.015, 0.002]), n=4, cap_bottom=False)
    V2 = np.concatenate([P, sV])
    F2 = np.concatenate([F, sF + len(P)])
    m = np.concatenate([np.where(r.random() < 0.5, IDX['iron'], IDX['rust']) * np.ones(len(F), int), np.full(len(sF), IDX['iron'])])
    return V2, F2, m


def remains(B, layout, slabs):
    """Bones, skulls and broken Orc gear beyond the band: the leavings of old fights."""
    jitter = random.Random(91)
    counts = {}
    placed = tries = 0
    while placed < 150 and tries < 8000:
        tries += 1
        x, y = jitter.uniform(-24, 24), jitter.uniform(-18, 30)
        if zone(x, y) != 'open' or channel1(x, y) > 0.25 or not layout.free(x, y, 0.4):
            continue
        d = float(box_dist(np.array(x), np.array(y), (10.6, 11.2)))
        if d > 12 or jitter.random() < d / 16:
            continue
        top = slabs.top(x, y)
        z = surface(x, y) if top is None else max(top, surface(x, y))
        kind = jitter.choice(('skull', 'skull', 'bone', 'bone', 'bone', 'ribs', 'blade', 'blade', 'spear', 'shield', 'helmet'))
        yaw = jitter.uniform(0, math.tau)
        tilt = (jitter.uniform(-0.15, 0.15), jitter.uniform(-0.15, 0.15))
        if kind == 'skull':
            P, F, m = skull(jitter)
            place(B, P, F, m, x, y, z - 0.03, yaw, (jitter.uniform(-0.4, 0.4), jitter.uniform(-0.3, 0.3)))
        elif kind == 'bone':
            for _ in range(jitter.randint(1, 3)):
                V, F = long_bone(jitter, jitter.uniform(0.3, 0.55))
                place(B, V, F, 'bone', x + jitter.uniform(-0.2, 0.2), y + jitter.uniform(-0.2, 0.2), z - 0.01, jitter.uniform(0, math.tau), tilt)
        elif kind == 'ribs':
            V, F = ribcage(jitter)
            place(B, V, F, 'bone', x, y, z - 0.04, yaw, tilt)
        elif kind == 'blade':
            V, F, m = blade(jitter, jitter.uniform(0.35, 0.6))
            place(B, V, F, m, x, y, z, yaw, tilt)
        elif kind == 'spear':
            V, F, m = spear(jitter)
            place(B, V, F, m, x, y, z, yaw, tilt)
        elif kind == 'shield':
            V, F, m = shield(jitter)
            place(B, V, F, m, x, y, z - 0.01, yaw, (jitter.uniform(-0.25, 0.25), jitter.uniform(-0.25, 0.25)))
        else:
            V, F, m = helmet(jitter)
            place(B, V, F, m, x, y, z - 0.02, yaw, (jitter.uniform(-1.2, 1.2), jitter.uniform(-0.4, 0.4)))
        layout.take(x, y, 0.3)
        counts[kind] = counts.get(kind, 0) + 1
        placed += 1
    print('REMAINS ' + ', '.join(f'{k} {v}' for k, v in sorted(counts.items())))


# Stakes --------------------------------------------------------------------------------------


def banner(r, width, length, x_off):
    """A torn banner of the Red Eye hanging from a crossbar along y: a cloth grid waved and frayed
    at the bottom, holed, both sides, the Eye on it dark."""
    nu, nv = 10, 22
    u = np.linspace(0, 1, nu + 1)
    v = np.linspace(0, 1, nv + 1)
    U, Vv = np.meshgrid(u, v, indexing='ij')
    ph = r.uniform(0, 6)
    px = x_off + 0.05 * np.sin(Vv * 4.2 + U * 2.0 + ph) * Vv + 0.025 * np.sin(U * 9 + ph) + 0.12 * Vv**2 * r.uniform(-1, 1)
    py = (U - 0.5) * width * (1 - 0.12 * Vv)
    pz = -Vv * length
    P = np.stack([px.ravel(), py.ravel(), pz.ravel()], 1)
    F, cell = grid_faces(nu, nv, alternate=False)
    ci, cj = cell // nv, cell % nv
    cu, cv = (ci + 0.5) / nu, (cj + 0.5) / nv
    tear = np.array([r.uniform(0.55, 1.0) for _ in range(nu)])
    keep = cv < tear[ci]
    hole = np.array([r.random() < 0.05 for _ in range(len(cu))]) & (cv > 0.25)
    keep &= ~hole
    # The grid is laid out with i along y and j down: faces face -x or +x; make the front face +x.
    nrm = face_normals(P, F)
    F = np.where((nrm[:, 0] < 0)[:, None], F[:, ::-1], F)
    eye = ((cu - 0.5) / 0.26) ** 2 + ((cv - 0.3) / 0.09) ** 2 < 1
    pupil = (np.abs(cu - 0.5) < 0.045) & (np.abs(cv - 0.3) < 0.085)
    burnt = cv > tear[ci] - 0.12
    m = np.where(eye & ~pupil, IDX['ragdark'], IDX['rag'])
    m = np.where(burnt, IDX['ragdark'], m)
    F, m = F[keep], m[keep]
    back = P - np.array([0.006, 0, 0])
    V2 = np.concatenate([P, back])
    F2 = np.concatenate([F, F[:, ::-1] + len(P)])
    return V2, F2, np.concatenate([m, m])


def chain(r, start, drop, links):
    Vs, Fs, n = [], [], 0
    base_V, base_F = torus(0.035, 0.009, n=8, m=4)
    for k in range(links):
        t = k / max(links - 1, 1)
        p = np.array(start) + np.array([0.02 * math.sin(t * 3), 0.05 * t * t, -drop * t])
        # Links stand along the chain, every other one turned a quarter about it.
        R = rot(math.pi / 2 * (k % 2), math.pi / 2, 0)
        Vs.append(base_V * np.array([1, 1.5, 1]) @ R.T + p)
        Fs.append(base_F + n)
        n += len(base_V)
    return np.concatenate(Vs), np.concatenate(Fs)


def stakes(B, layout):
    """Today's Orc stakes along the floor's edge: tapering iron with bands and barbs, a crossbar
    with a torn banner and a chain, some with a skull on the spike."""
    jitter = random.Random(51)
    for k, (x, y) in enumerate([(-12.0, 11.8), (12.0, 11.8), (-12.0, -11.8), (12.0, -11.8), (-12.4, 1.0), (-5.0, -12.6), (5.5, -12.6), (-6, 12.4)]):
        layout.take(x, y, 0.5)
        h = jitter.uniform(3.2, 4.2)
        R = rot(jitter.uniform(-0.5, 0.5), math.radians(jitter.uniform(-6, 6)), math.radians(jitter.uniform(-6, 6)))
        base = np.array([x, y, FLOOR_TOP])
        parts = []
        # The shaft: a square with bevelled corners, tapering, rings every so often.
        ang = []
        for c in range(4):
            a = math.pi / 4 + c * math.pi / 2
            ang += [a - 0.3, a + 0.3]
        ang = np.array(ang)
        rings = []
        for z in np.linspace(-0.3, h, 14):
            w = 0.1 - 0.035 * max(z, 0) / h
            rings.append(np.stack([np.cos(ang) * w, np.sin(ang) * w, np.full(8, z)], 1))
        tipV = np.array([[0, 0, h + 0.6]])
        V, F = loft(rings)
        V = np.concatenate([V, tipV])
        F = np.concatenate([F, np.array([(13 * 8 + i, 13 * 8 + (i + 1) % 8, len(V) - 1) for i in range(8)])])
        parts.append((V, F, 'iron'))
        for zb in (0.5, h * 0.55, h - 0.25):
            w = 0.1 - 0.035 * zb / h + 0.018
            bv, bf = tube(np.array([[0, 0, zb - 0.05], [0, 0, zb + 0.05]]), w, n=8, phase=math.pi / 8)
            parts.append((bv, bf, 'rust'))
        # Barbs, curving up and out.
        for b in range(jitter.randint(2, 4)):
            a = jitter.uniform(0, math.tau)
            zb = h - jitter.uniform(0.35, 1.3)
            d = np.array([math.cos(a), math.sin(a), 0])
            pts = np.array([d * 0.05 + [0, 0, zb], d * 0.25 + [0, 0, zb + 0.08], d * 0.36 + [0, 0, zb + 0.28]])
            bv, bf = tube(pts, np.array([0.03, 0.018, 0.002]), n=4, cap_top=False)
            parts.append((bv, bf, 'iron'))
        # Crossbar, banner and chain.
        zc = h - 0.65
        bar = np.array([[0.0, -0.55, zc], [0.0, 0.55, zc]])
        bv, bf = tube(bar, 0.035, n=6)
        parts.append((bv, bf, 'iron'))
        width, length = jitter.uniform(0.75, 0.95), jitter.uniform(1.4, 1.9)
        cv, cf, cm = banner(jitter, width, length, 0.05)
        parts.append((cv + np.array([0, 0, zc - 0.03]), cf, cm))
        side = jitter.choice((-1, 1))
        chv, chf = chain(jitter, (0.0, side * 0.5, zc - 0.03), jitter.uniform(0.9, 1.6), jitter.randint(13, 22))
        parts.append((chv, chf, 'iron'))
        if k % 3 == 0:
            sv, sf, sm = skull(jitter)
            sv = sv * 1.3 @ rot(jitter.uniform(0, 6.3), 0.2).T + np.array([0, 0, h + 0.18])
            parts.append((sv, sf, sm))
        for V, F, m in parts:
            if isinstance(m, str):
                m = IDX[m]
            B.add(np.asarray(V) @ R.T + base, F, m)


# Far off ------------------------------------------------------------------------------------


def radial(cx, cy, z0, R, prof, nr, na, warp=None):
    """A mountain as a polar grid round (cx, cy): `prof(rho, theta)` gives each point's height above
    z0, rho from 0 (its top) to 1 (its foot, R away)."""
    rho = np.linspace(0, 1, nr + 1)[1:] ** 1.35
    theta = np.arange(na) * math.tau / na
    Rh, Th = np.meshgrid(rho, theta, indexing='ij')
    rr = Rh * R
    if warp is not None:
        rr = rr * warp(Rh, Th)
    x = cx + rr * np.cos(Th)
    y = cy + rr * np.sin(Th)
    z = z0 + prof(Rh, Th)
    top = np.array([[cx, cy, z0 + float(prof(np.array([0.0]), np.array([0.0]))[0])]])
    V = np.concatenate([top, np.stack([x.ravel(), y.ravel(), z.ravel()], 1)])
    F = [np.stack([np.zeros(na, int), 1 + (np.arange(na) + 1) % na, 1 + np.arange(na)], 1)]
    i, j = np.meshgrid(np.arange(nr - 1), np.arange(na), indexing='ij')
    a = 1 + i * na + j
    b = 1 + i * na + (j + 1) % na
    c, d = b + na, a + na
    F += [np.stack([a.ravel(), d.ravel(), c.ravel()], 1), np.stack([a.ravel(), c.ravel(), b.ravel()], 1)]
    F = np.concatenate(F)
    nrm = face_normals(V, F)
    F = np.where((nrm[:, 2] < 0)[:, None], F[:, ::-1], F)
    return V, F


def doom(B):
    """Mount Doom: a broad base under a steep cone, gullied, its crater full of fire, flows of lava
    down its flanks and a plume of smoke leaning off."""
    cx, cy = -70.0, 55.0
    z0 = surface(cx, cy) - 2
    R = 36.0
    rc = 0.075
    flows = [(math.radians(a), e, k) for k, (a, e) in enumerate(((-75, 0.92), (-48, 0.7), (-20, 0.85), (8, 0.55), (-100, 0.6), (150, 0.5)))]

    def prof(rho, th):
        p = 19 * (1 - rho) ** 1.5 + 29 * np.maximum(0, 1 - rho / 0.42) ** 1.25
        rim = 19 * (1 - rc) ** 1.5 + 29 * (1 - rc / 0.42) ** 1.25
        crater = rim + 1.0 - 6.5 * (1 - (rho / rc) ** 2)
        p = np.where(rho < rc, np.maximum(crater, rim - 4.0), p + 1.0 * np.exp(-((rho - rc) / 0.02) ** 2))
        g = 1 - np.abs(ROCKN.n3(np.cos(th) * 3.2, np.sin(th) * 3.2, rho * 4.5))
        w = np.sin(np.clip(rho, 0, 1) * math.pi) * (rho > rc)
        p = p + (g - 0.6) * 3.2 * w + 0.9 * ROCKN.fbm3(np.cos(th) * 6, np.sin(th) * 6, rho * 9, 3) * w
        for a, e, k in flows:
            path = a + 0.14 * np.sin(rho * 9 + k)
            da = np.abs((th - path + math.pi) % math.tau - math.pi) * np.maximum(rho, 0.05) * R
            hw = 0.5 + 1.6 * rho
            on = np.clip(1 - da / hw, 0, 1) * (rho > rc) * (rho < e)
            p = p + 0.35 * on
        return p

    V, F = radial(cx, cy, z0, R, prof, 110, 300)
    c = V[F].mean(1)
    rho = np.hypot(c[:, 0] - cx, c[:, 1] - cy) / R
    th = np.arctan2(c[:, 1] - cy, c[:, 0] - cx)
    n = face_normals(V, F)
    m = np.where(n[:, 2] > 0.8, IDX['doomash'], IDX['doom'])
    m = np.where((n[:, 2] < 0.55) & (rho > 0.1), IDX['rock0'], m)
    rim_z = z0 + 19 * (1 - rc) ** 1.5 + 29 * (1 - rc / 0.42) ** 1.25
    m = np.where((rho < rc) & (c[:, 2] < rim_z - 3.6), IDX['lavahot'], m)
    m = np.where((rho < rc) & (c[:, 2] >= rim_z - 3.6) & (c[:, 2] < rim_z - 2.0), IDX['crustglow'], m)
    for a, e, k in flows:
        path = a + 0.14 * np.sin(rho * 9 + k)
        da = np.abs((th - path + math.pi) % math.tau - math.pi) * np.maximum(rho, 0.05) * R
        hw = 0.5 + 1.6 * rho
        crust = ROCKN.n3(c[:, 0] * 0.6, c[:, 1] * 0.6, k) > 0.25
        on = (da < hw * 0.75) & (rho > rc) & (rho < e)
        m = np.where(on & ~crust, IDX['lava'], m)
        m = np.where(on & crust, IDX['crust'], m)
        m = np.where((da >= hw * 0.75) & (da < hw * 1.1) & (rho > rc) & (rho < e), IDX['crust'], m)
    B.add(V, F, m)
    # The plume.
    pj = random.Random(63)
    top = np.array([cx, cy, rim_z])
    for k in range(16):
        t = k / 15
        centre = top + np.array([t * 26 + pj.uniform(-1, 1), t * 9 + pj.uniform(-1, 1), 3 + t * 52])
        r = 3.0 + t * 11 + pj.uniform(-0.6, 0.6)
        P, F = ICO[3]
        o = pj.uniform(0, 100)
        Q = P * (1 + 0.3 * ROCKN.fbm3(P[:, 0] * 1.5 + o, P[:, 1] * 1.5, P[:, 2] * 1.5, 3))[:, None]
        Q = Q * np.array([r * 1.2, r, r * 0.8]) + centre
        nrm = face_normals(Q, F)
        m = np.where((k < 4) & (nrm[:, 2] < 0.2), IDX['smokeglow'], IDX['smoke'])
        B.add(Q, F, m)


def barad_dur(B):
    """Barad-dur: a stepped foundation with walls and turrets, a ribbed tower narrowing in tiers,
    spikes and windows of fire, two horns at its crown with the Eye between."""
    bx, by = 34.0, 92.0
    z = surface(bx, by) - 1
    tj = random.Random(67)

    def ribbed(cz, r0, r1, h, ribs, depth, rings=8, mat='tower', twist=0.0):
        n = ribs * 4
        a = np.arange(n) * math.tau / n
        prof = np.tile(np.array([1.0, 1.0, 1 - depth, 1 - depth]), ribs)
        R = []
        for k in range(rings + 1):
            t = k / rings
            rad = r0 + (r1 - r0) * t ** 0.9
            aa = a + twist * t
            R.append(np.stack([bx + np.cos(aa) * rad * prof, by + np.sin(aa) * rad * prof, np.full(n, cz + h * t)], 1))
        V, F = loft(R, cap_top=True)
        B.add(V, F, mat)

    # The foundation, stepped, with buttresses.
    ribbed(z - 2, 18, 15, 6, 20, 0.06, rings=2)
    ribbed(z + 4, 14, 12, 7, 16, 0.08, rings=3)
    # A curtain wall with turrets round it.
    for k in range(10):
        a = k * math.tau / 10
        tx, ty = bx + math.cos(a) * 22, by + math.sin(a) * 22
        V, F = loft([np.stack([tx + np.cos(np.arange(8) * math.tau / 8) * rr, ty + np.sin(np.arange(8) * math.tau / 8) * rr, np.full(8, zz)], 1) for rr, zz in ((2.4, z - 2), (2.0, z + 9), (2.6, z + 9.5), (2.6, z + 10.5))], cap_top=True)
        B.add(V, F, 'tower')
        cv = np.array([[tx, ty, z + 10.5]])
        sV = np.concatenate([V[-9:-1], cv + [0, 0, 5]])
        sF = np.array([(i, (i + 1) % 8, 8) for i in range(8)])
        B.add(sV, sF, 'towerdark')
        b = (k + 1) * math.tau / 10
        ux, uy = bx + math.cos(b) * 22, by + math.sin(b) * 22
        d = np.array([ux - tx, uy - ty, 0])
        length = np.linalg.norm(d)
        d /= length
        nrm = np.array([-d[1], d[0], 0])
        p0 = np.array([tx, ty, z - 2]) + d * 2
        p1 = np.array([ux, uy, z - 2]) - d * 2
        wv = np.array([p0 - nrm, p1 - nrm, p1 + nrm, p0 + nrm, p0 - nrm * 0.8 + [0, 0, 9], p1 - nrm * 0.8 + [0, 0, 9], p1 + nrm * 0.8 + [0, 0, 9], p0 + nrm * 0.8 + [0, 0, 9]])
        wf = np.array([(0, 1, 5), (0, 5, 4), (1, 2, 6), (1, 6, 5), (2, 3, 7), (2, 7, 6), (3, 0, 4), (3, 4, 7), (4, 5, 6), (4, 6, 7)])
        wn = face_normals(wv, wf)
        wf = np.where((np.einsum('ij,ij->i', wn, wv[wf].mean(1) - (p0 + p1) / 2 - [0, 0, 4]) < 0)[:, None], wf[:, ::-1], wf)
        B.add(wv, wf, 'tower')
        # Crenels along the wall's top.
        for s in np.linspace(0.05, 0.95, int(length / 1.6)):
            c = p0 + (p1 - p0) * s + [0, 0, 9]
            for side in (-1, 1):
                q = c + nrm * side * 0.6
                cvv = np.array([q + d * -0.35 + nrm * -0.25, q + d * 0.35 + nrm * -0.25, q + d * 0.35 + nrm * 0.25, q + d * -0.35 + nrm * 0.25])
                cvv = np.concatenate([cvv, cvv + [0, 0, 0.9]])
                cf = np.array([(0, 1, 5), (0, 5, 4), (1, 2, 6), (1, 6, 5), (2, 3, 7), (2, 7, 6), (3, 0, 4), (3, 4, 7), (4, 5, 6), (4, 6, 7)])
                cn = face_normals(cvv, cf)
                cf = np.where((np.einsum('ij,ij->i', cn, cvv[cf].mean(1) - q - [0, 0, 0.45]) < 0)[:, None], cf[:, ::-1], cf)
                B.add(cvv, cf, 'towerdark')
    # The tower in tiers, each ribbed, with a ledge of spikes between.
    tiers = [(z + 11, 9.5, 7.5, 13, 18), (z + 24, 7.2, 5.6, 14, 16), (z + 38, 5.4, 4.0, 12, 14), (z + 50, 3.9, 3.0, 7, 12)]
    for cz, r0, r1, h, ribs in tiers:
        ribbed(cz, r0, r1, h, ribs, 0.12, rings=6, twist=0.05)
        ribbed(cz - 0.6, r0 * 1.12, r0 * 1.08, 0.9, ribs * 2, 0.05, rings=1, mat='towerdark')
        for s in range(ribs * 2):
            a = s * math.tau / (ribs * 2) + tj.uniform(-0.05, 0.05)
            d = np.array([math.cos(a), math.sin(a), 0])
            root = np.array([bx, by, cz + 0.2]) + d * r0 * 1.08
            tipp = root + d * tj.uniform(1.0, 2.4) + [0, 0, tj.uniform(0.8, 2.2)]
            sv, sf = tube(np.array([root, (root + tipp) / 2 + [0, 0, 0.2], tipp]), np.array([0.35, 0.18, 0.01]), n=4, cap_top=False)
            B.add(sv, sf, 'towerdark')
        # Windows of fire on the tier.
        for w in range(int(ribs * 1.5)):
            a = tj.uniform(0, math.tau)
            t = tj.uniform(0.15, 0.85)
            rad = (r0 + (r1 - r0) * t) * 1.005
            c = np.array([bx + math.cos(a) * rad, by + math.sin(a) * rad, cz + h * t])
            tang = np.array([-math.sin(a), math.cos(a), 0])
            out = np.array([math.cos(a), math.sin(a), 0])
            wv = np.array([c - tang * 0.25, c + tang * 0.25, c + tang * 0.25 + [0, 0, 0.9], c - tang * 0.25 + [0, 0, 0.9], c + [0, 0, 1.2]]) + out * 0.05
            wf = np.array([(0, 1, 2), (0, 2, 3), (3, 2, 4)])
            wn = face_normals(wv, wf)
            wf = np.where((wn @ out < 0)[:, None], wf[:, ::-1], wf)
            B.add(wv, wf, 'towerwindow')
    # The crown: two horns curving up and out, the Eye between.
    crown = z + 57
    for s in (-1, 1):
        pts = []
        for k in range(14):
            t = k / 13
            pts.append([bx + s * (1.6 + 2.2 * t + 1.6 * t**3), by + 0.4 * math.sin(t * 2), crown + t * 13 - 3 * t**3])
        hv, hf = tube(np.array(pts), np.linspace(1.3, 0.04, 14), n=8, cap_top=False)
        B.add(hv, hf, 'tower')
        for k in range(3, 12, 2):
            root = np.array(pts[k])
            d = np.array([s * 0.5, -0.8, 0.4])
            sv, sf = tube(np.array([root, root + d * 1.6]), np.array([0.3, 0.01]), n=4, cap_top=False)
            B.add(sv, sf, 'towerdark')
    # The Eye: a lid of fire round a dark slit, flames flickering off it.
    ev, ef = ICO[3]
    eye_c = np.array([bx, by - 0.5, crown + 6])
    B.add(ev * np.array([2.3, 0.7, 1.1]) + eye_c, ef, 'eye')
    pv, pf = ICO[2]
    B.add(pv * np.array([0.22, 0.4, 0.95]) + eye_c + [0, -0.55, 0], pf, 'pupil')
    for k in range(14):
        a = k * math.tau / 14
        d = np.array([math.cos(a) * 2.3, 0, math.sin(a) * 1.1])
        root = eye_c + d * 0.9
        sv, sf = tube(np.array([root, root + d * 0.5 + [tj.uniform(-0.3, 0.3), 0, 0.3], root + d * 0.9 + [0, 0, 0.8]]), np.array([0.35, 0.2, 0.01]), n=4, cap_top=False)
        B.add(sv, sf, 'eye')


def ranges(B):
    """The mountains round, as today's (the same draws), each eroded into ridges and gullies."""
    jitter = random.Random(61)
    for _ in range(4):
        jitter.uniform(-6, 6)
    bx = 34
    for k in range(14):
        a = jitter.uniform(0, math.tau)
        r = jitter.uniform(85, 120)
        x, y = math.cos(a) * r, math.sin(a) * r
        if abs(x - bx) < 25 and y > 60:
            continue
        radius, h = jitter.uniform(22, 32), jitter.uniform(18, 34)
        seed = 70 + k
        lump = random.Random(seed)
        lobes = [(lump.uniform(0, math.tau), lump.uniform(0.75, 1.25)) for _ in range(4)]

        def warp(rho, th, lobes=lobes):
            w = np.ones_like(rho)
            for a0, s in lobes:
                w = w * (1 + 0.12 * (s - 1) * 4 * np.cos(th - a0))
            return w

        def prof(rho, th, h=h, seed=seed):
            g = 1 - np.abs(ROCKN.n3(np.cos(th) * 2.4 + seed, np.sin(th) * 2.4, rho * 3.5))
            base = h * (1 - rho) ** 1.25
            return base * (1 + 0.28 * (g - 0.6)) + 1.6 * ROCKN.fbm3(np.cos(th) * 5 + seed, np.sin(th) * 5, rho * 6, 3) * np.sin(rho * math.pi)

        V, F = radial(x, y, surface(x, y) - 2, radius, prof, 30, 90, warp)
        n = face_normals(V, F)
        m = np.where(n[:, 2] > 0.75, IDX['doomash'], np.where(n[:, 2] < 0.5, IDX['rock2'], IDX['doom']))
        B.add(V, F, m)


# The arena --------------------------------------------------------------------------------------


def check_room(buckets):
    """The room the game needs (arena.py, COURT and LOW_BAND): fails if anything stands too tall in
    the court or the band, or above the floor on the board's hexes."""
    worst = {'court': -9.0, 'low': -9.0, 'hex': -9.0}
    for b in buckets.values():
        if not b.V:
            continue
        V = np.concatenate(b.V)
        ax, ay = np.abs(V[:, 0]), np.abs(V[:, 1])
        court = (ax < COURT[0]) & (ay < COURT[1])
        band = (ax < LOW_BAND[0]) & (ay < LOW_BAND[1]) & ~court
        if court.any():
            worst['court'] = max(worst['court'], V[court, 2].max())
            hexed = court & in_hexes(V[:, 0], V[:, 1], 0.94)
            if hexed.any():
                worst['hex'] = max(worst['hex'], V[hexed, 2].max())
        if band.any():
            worst['low'] = max(worst['low'], V[band, 2].max())
    print(f"ROOM highest in the court {worst['court']:.3f}, in the band {worst['low']:.3f}, on the hexes {worst['hex']:.3f}")
    if worst['court'] > 0.3 or worst['low'] > 1.2 or worst['hex'] > 0.0:
        raise RuntimeError('mordor-5: something stands where the game needs room')


def build():
    reset()
    materials()
    floor_cracks, ground_cracks = make_fissures()
    buckets = {k: Bucket(k) for k in ('ground', 'fire', 'floor', 'rock', 'small', 'props', 'far')}
    terrain(buckets['ground'], floor_cracks, ground_cracks)
    fissure_glow(buckets['fire'], ground_cracks, ground_cracks.lines)
    lava(buckets['fire'])
    slabs = Slabs()
    slab_floor(buckets['floor'], floor_cracks, slabs)
    mortar(buckets['floor'])
    layout = Layout()
    T0 = rock_templates(0, 6, 3000)
    T1 = rock_templates(1, 14, 3100)
    T2 = rock_templates(2, 10, 3200)
    stakes(buckets['props'], layout)
    spurs(buckets['rock'], buckets['small'], layout, T1, T2)
    remains(buckets['props'], layout, slabs)
    scatter(buckets['small'], layout, slabs, T0, T1, T2, floor_cracks, ground_cracks)
    doom(buckets['far'])
    barad_dur(buckets['far'])
    ranges(buckets['far'])
    check_room(buckets)
    total = 0
    for name, b in buckets.items():
        print(f'BUCKET {name}: {b.triangles()} triangles')
        total += b.triangles()
        b.emit()
    print(f'BUCKETS {total} triangles')


if __name__ == '__main__':
    build()
    finish_hd('mordor-5', CEILING, smooth=[m.name for m in MATS], sharp_angle=36.0, samples=12)
