"""Mordor, fine (`mordor-fine`): the Mordor study's design 2, Faceted, fine (mordor-study/README.md),
in the game beside today's Mordor (mordor.py) and the refined one (mordor-refined.py) while
playtesting decides between them. Its budget is 250,000 triangles rather than the arenas' 48,000.

The slopes of Orodruin as today's arena lays them out (mordor.py), still flat-shaded, but
every surface broken into many small planes, like a crafted diorama: ground on a fine grid round the
floor and coarser far out; basalt slabs with chiselled bevels, chipped edges, cracked-off corners and
some split in two; recessed glowing fissures that branch; rivers of fire with cooled crust plates
floating in them between stepped, ember-lit banks; spurs of black rock built from fractured shards
with ledges of strata dusted in ash; ash drifted against the rocks; scree, bones and broken Orc gear
beyond the court; chained iron stakes with torn rags; Mount Doom with its crater and flows of fire;
and Barad-dûr with buttresses, a many-tiered crown, horns and the Eye. The court round the board
stays level and calm.

Everything is built into a few accumulators (Acc) rather than one Blender object per part, so the
build stays quick at this size."""

import math
import os
import random
import sys

import bmesh
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..')]
from arena import (  # noqa: E402
    FLOOR_TOP,
    Layout,
    box_distance,
    hex_centres,
    hex_frame,
    in_hex,
    on_board_or_bench,
    smooth,
    zone,
)
from arena import finish_arena  # noqa: E402
from kit import V, frame, icosphere, material, part, reset, wind  # noqa: E402

NAME = 'mordor-fine'
CEILING = 250000  # placeholder, as ARENA_BUDGET is
FLOOR = (12.0, 12.0)
LAVA_Z = -0.75
# Where the ground's rings start: the floor's mortar bed fills the box inside.
INNER = (9.2, 10.2)
# The way the wind blows the ash: from Mount Doom, off to the far left.
WIND = Vector((0.8, -0.6)).normalized()


# Accumulating geometry -------------------------------------------------------------------------


class Acc:
    """Many parts' faces gathered into one mesh, each face with its material."""

    def __init__(self, name):
        self.name = name
        self.verts = []
        self.faces = []
        self.fm = []
        self.mats = []
        self.index = {}

    def slot(self, mat):
        k = self.index.get(mat.name)
        if k is None:
            k = self.index[mat.name] = len(self.mats)
            self.mats.append(mat)
        return k

    def add_verts(self, verts):
        base = len(self.verts)
        self.verts.extend(Vector(v) for v in verts)
        return base

    def add_faces(self, base, faces, mats, face_mats=None, inside=None, outward=None):
        """Faces indexing the vertices from `base`, wound away from `inside` or along `outward`."""
        mats = list(mats) if isinstance(mats, (list, tuple)) else [mats]
        if inside is not None or outward is not None:
            faces = wind(self.verts[base:], faces, inside, outward)
        slots = [self.slot(m) for m in mats]
        for f, k in zip(faces, face_mats or [0] * len(faces)):
            self.faces.append(tuple(base + i for i in f))
            self.fm.append(slots[k])

    def add(self, verts, faces, mats, face_mats=None, inside=None, outward=None):
        base = self.add_verts(verts)
        self.add_faces(base, faces, mats, face_mats, inside, outward)
        return base

    def triangles(self):
        return sum(len(f) - 2 for f in self.faces)

    def emit(self):
        if self.faces:
            part(self.name, self.verts, self.faces, self.mats, face_mats=self.fm)


def triangulate_quads(quads):
    out = []
    for q in quads:
        if len(q) == 4:
            out += [(q[0], q[1], q[2]), (q[0], q[2], q[3])]
        else:
            out.append(q)
    return out


def bands(rings, closed=True):
    """Quads joining consecutive rings of vertex indices of the same length."""
    faces = []
    for r in range(len(rings) - 1):
        a, b = rings[r], rings[r + 1]
        n = len(a)
        for i in range(n if closed else n - 1):
            j = (i + 1) % n
            faces.append((a[i], a[j], b[j], b[i]))
    return faces


def rotation(x=0.0, y=0.0, z=0.0):
    return Matrix.Rotation(math.radians(z), 3, 'Z') @ Matrix.Rotation(math.radians(y), 3, 'Y') @ Matrix.Rotation(math.radians(x), 3, 'X')


# Noise and the shape of the ground -------------------------------------------------------------


def _hash(i, j, seed):
    h = (i * 374761393 + j * 668265263 + seed * 2246822519) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((h ^ (h >> 16)) & 0xFFFF) / 65535.0


def vnoise(x, y, seed=0):
    """Smooth value noise in 0..1."""
    i, j = math.floor(x), math.floor(y)
    fx, fy = x - i, y - j
    sx, sy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    a, b = _hash(i, j, seed), _hash(i + 1, j, seed)
    c, d = _hash(i, j + 1, seed), _hash(i + 1, j + 1, seed)
    top = a + (b - a) * sx
    return top + (c + (d - c) * sx - top) * sy


def fbm(x, y, seed=0):
    return (vnoise(x, y, seed) * 0.57 + vnoise(x * 2.1, y * 2.1, seed + 1) * 0.29 + vnoise(x * 4.3, y * 4.3, seed + 2) * 0.14)


def channel(x, y):
    """1 in a river of fire, 0 out of it: one sweeping across the far side, one down the right."""
    far = 1 - smooth(abs(y - (17.5 + 2.5 * math.sin(x * 0.12))) / 2.6)
    right = (1 - smooth(abs(x - (17.0 + 1.8 * math.sin(y * 0.15 + 1))) / 2.0)) * smooth((y + 30) / 6)
    return max(far, right)


def base_height(x, y):
    d = box_distance(x, y, FLOOR)
    rough = 0.6 * math.sin(x * 0.41 + 0.3) * math.sin(y * 0.37 + 0.9) + 0.35 * math.sin(x * 0.9 + y * 0.7)
    # Fine relief near the floor, fading far out where the fog has it.
    fine = (fbm(x * 0.55, y * 0.55, 3) - 0.5) * 0.34 + (vnoise(x * 1.6, y * 1.6, 5) - 0.5) * 0.1
    fine *= smooth(d / 3) * (1 - 0.5 * smooth((d - 25) / 20))
    return FLOOR_TOP - 0.1 + smooth(d / 5) * (0.3 + max(rough, -0.35)) + smooth((d - 14) / 25) * 3.5 + fine


def height(x, y):
    """The ground: base_height, sunk into the rivers of fire (their stepped banks are built on it)."""
    base = base_height(x, y)
    return base - channel(x, y) * (base - LAVA_Z + 1.0)


# Materials -------------------------------------------------------------------------------------


def materials():
    def tones(prefix, colours, roughness):
        return [material(f'{prefix}{i}', c, roughness=roughness) for i, c in enumerate(colours)]

    return {
        'slabs': tones('slab', (0x3E3532, 0x4A3F3A, 0x352E2B, 0x443935, 0x3A3130, 0x473B37), 0.9),
        'slabedge': material('slabedge', 0x5A4C46, roughness=0.85),
        'mortar': material('mortar', 0x1C1715, roughness=1.0),
        'ash': tones('ash', (0x3A302C, 0x4A3D36, 0x2B2421, 0x352B27), 1.0),
        'ashdrift': material('ashdrift', 0x4F4139, roughness=1.0),
        'ashdust': material('ashdust', 0x4C3F38, roughness=1.0),
        'scorch': material('scorch', 0x5A2A18, roughness=1.0),
        'cinder': material('cinder', 0x221B19, roughness=0.95),
        'ember': material('ember', 0x6A2410, roughness=0.9, emission=0xC0360C, emission_strength=0.9),
        'rock': tones('rock', (0x2C2624, 0x3A322E, 0x241F1D, 0x332B28), 0.9),
        'rockfresh': material('rockfresh', 0x463B36, roughness=0.85),
        'lava': material('lava', 0xFF5A14, roughness=0.6, emission=0xFF4A0A, emission_strength=3.0),
        'lavahot': material('lavahot', 0xFF9A3A, roughness=0.6, emission=0xFF8A22, emission_strength=3.6),
        'crust': material('crust', 0x2A201C, roughness=0.95),
        'crustdark': material('crustdark', 0x1D1715, roughness=0.95),
        'crustwarm': material('crustwarm', 0x6A2412, roughness=0.9, emission=0xB8300A, emission_strength=1.2),
        'crack': material('crack', 0xE0460E, roughness=0.8, emission=0xFF5010, emission_strength=2.2),
        'crackwall': material('crackwall', 0x7A200C, roughness=0.9, emission=0xA82A08, emission_strength=0.9),
        'char': material('char', 0x161110, roughness=1.0),
        'iron': material('iron', 0x2B2725, roughness=0.6, metallic=0.15),
        'rust': material('rust', 0x4A2C20, roughness=0.8, metallic=0.1),
        'rag': material('rag', 0x5A1E16, roughness=1.0),
        'ragdark': material('ragdark', 0x3A1410, roughness=1.0),
        'bone': material('bone', 0x8A7E6C, roughness=0.9),
        'hide': material('hide', 0x3E2A20, roughness=0.95),
        'haft': material('haft', 0x3A2A20, roughness=0.9),
        'eye': material('eye', 0xFF8A2A, roughness=0.5, emission=0xFF7A1A, emission_strength=5.0),
        'doom': material('doom', 0x2E2522, roughness=1.0),
        'doomash': material('doomash', 0x3A2E29, roughness=1.0),
        'tower': material('tower', 0x1E1A19, roughness=0.8),
        'towertrim': material('towertrim', 0x2A2422, roughness=0.8),
        'smoke': material('smoke', 0x2A201E, roughness=1.0),
    }


# Polygons in the plane -------------------------------------------------------------------------


def area2(poly):
    return sum(p.x * q.y - q.x * p.y for p, q in zip(poly, poly[1:] + poly[:1])) / 2


def ccw(poly):
    return poly if area2(poly) > 0 else list(reversed(poly))


def centroid(poly):
    return sum(poly, Vector((0.0, 0.0))) / len(poly)


def resample(poly, spacing):
    out = []
    for p, q in zip(poly, poly[1:] + poly[:1]):
        k = max(1, math.ceil((q - p).length / spacing))
        out += [p.lerp(q, t / k) for t in range(k)]
    return out


def offset(poly, d):
    """A CCW polygon moved inward by `d`, each corner along its mitre."""
    n = len(poly)
    out = []
    for i in range(n):
        p0, p1, p2 = poly[i - 1], poly[i], poly[(i + 1) % n]
        e1, e2 = (p1 - p0), (p2 - p1)
        e1 = e1.normalized() if e1.length > 1e-9 else e2.normalized()
        e2 = e2.normalized() if e2.length > 1e-9 else e1
        n1, n2 = Vector((-e1.y, e1.x)), Vector((-e2.y, e2.x))
        m = n1 + n2
        m = m.normalized() if m.length > 1e-6 else n1
        out.append(p1 + m * (d / max(0.4, m.dot(n1))))
    return out


# The floor -------------------------------------------------------------------------------------


def under_board(x, y):
    p = V(x, y, 0)
    return any(in_hex(p, c, 0.94) for c in hex_centres())


def slab_piece(acc, M, poly, origin, turn, mat, rng, relief, inner, notches, spacing=0.22):
    """One stone of the floor: `poly` (2D, CCW, about the stone's middle) as a slab 0.16 thick with a
    chiselled bevel round its top, chips knocked out of its edge (`notches`), and a top of small
    facets that rise and fall by up to `relief`, in `inner` rings."""
    bev = 0.05
    B = resample(poly, spacing) if inner else poly
    n = len(B)
    I = offset(B, bev)
    side = [-bev * 0.8 + rng.uniform(-0.006, 0.004) for _ in range(n)]
    ph = (rng.uniform(0, 6.3), rng.uniform(0, 6.3), rng.uniform(1.5, 3.5), rng.uniform(1.5, 3.5))

    def rel(q):
        wave = 0.5 + 0.5 * math.sin(q.x * ph[2] + ph[0]) * math.sin(q.y * ph[3] + ph[1])
        return -relief * (0.6 * wave + 0.4 * rng.random())

    top = [rel(q) for q in I]
    for _ in range(notches):
        k0, run, depth = rng.randrange(n), rng.randint(2, 4), rng.uniform(0.025, 0.06)
        for m in range(run):
            k = (k0 + m) % n
            w = 1.0 if 0 < m < run - 1 else 0.6
            side[k] -= depth * w
            pull = (I[k] - B[k])
            if pull.length > 1e-6:
                I[k] = I[k] + pull.normalized() * bev * 1.3 * w
            top[k] -= depth * 0.45 * w
    rings2 = [I]
    zs = [top]
    for t in inner:
        ring = [q * (1 - t) for q in I]
        rings2.append(ring)
        zs.append([rel(q) for q in ring])
    middle = Vector((0.0, 0.0))

    def place(p, z):
        return origin + turn @ V(p.x, p.y, z)

    verts = [place(p, -0.16) for p in B] + [place(p, side[i]) for i, p in enumerate(B)]
    for ring, z in zip(rings2, zs):
        verts += [place(q, z[i]) for i, q in enumerate(ring)]
    verts.append(place(middle, rel(middle)))
    centre = len(verts) - 1
    base = acc.add_verts(verts)
    rings = [list(range(k * n, (k + 1) * n)) for k in range(2 + len(rings2))]
    sides = bands(rings[:2])
    acc.add_faces(base, sides, mat, inside=origin + turn @ V(0, 0, -0.08))
    up = turn @ V(0, 0, 1)
    bevel = triangulate_quads(bands(rings[1:3]))
    tops = triangulate_quads(bands(rings[2:]))
    last = rings[-1]
    tops += [(last[i], last[(i + 1) % n], centre) for i in range(n)]
    acc.add_faces(base, bevel, M['slabedge'], outward=up)
    acc.add_faces(base, tops, mat, outward=up)


def slab_pieces(rng, a, where):
    """The stones a slab of half-size `a` breaks into, as (polygon, extra sink, extra tilt)."""
    square = [Vector((-a, -a)), Vector((a, -a)), Vector((a, a)), Vector((-a, a))]
    court = where == 'court'
    # Corners knocked off.
    poly = []
    for k, c in enumerate(square):
        if rng.random() < (0.18 if court else 0.4):
            cut = rng.uniform(0.06, 0.12 if court else 0.24)
            prev, nxt = square[k - 1], square[(k + 1) % 4]
            poly += [c + (prev - c).normalized() * cut, c + (nxt - c).normalized() * cut * rng.uniform(0.7, 1.3)]
        else:
            poly.append(c)
    roll = rng.random()
    if roll < (0.05 if court else 0.28):
        # Split in two along a jagged line.
        y0, y1, y2 = (rng.uniform(-0.35, 0.35) * a for _ in range(3))
        x1 = rng.uniform(-0.3, 0.3) * a
        turn = rng.random() < 0.5
        lower = [Vector((-a, -a)), Vector((a, -a)), Vector((a, y2)), Vector((x1, y1)), Vector((-a, y0))]
        upper = [Vector((-a, y0)), Vector((x1, y1)), Vector((a, y2)), Vector((a, a)), Vector((-a, a))]
        pieces = []
        for half in (lower, upper):
            if turn:
                half = [Vector((-p.y, p.x)) for p in half]
            pieces.append((offset(ccw(half), 0.02), rng.uniform(-0.03, 0.0), (rng.uniform(-2, 2), rng.uniform(-2, 2))))
        return pieces
    if roll < (0.14 if court else 0.55):
        # A corner cracked off.
        k = rng.randrange(4)
        c = square[k]
        prev, nxt = square[k - 1], square[(k + 1) % 4]
        p1 = c + (prev - c).normalized() * rng.uniform(0.35, 0.75)
        p2 = c + (nxt - c).normalized() * rng.uniform(0.35, 0.75)
        mid = (p1 + p2) / 2 + (c - (p1 + p2) / 2) * rng.uniform(-0.25, 0.25) + Vector((rng.uniform(-0.05, 0.05), rng.uniform(-0.05, 0.05)))
        main = []
        for q in square:
            main += [p1, mid, p2] if q is c else [q]
        corner = [p1, c, p2, mid]
        return [
            (offset(ccw(main), 0.012), 0.0, (0.0, 0.0)),
            (offset(ccw(corner), 0.02), rng.uniform(-0.04, -0.01), (rng.uniform(-4, 4), rng.uniform(-4, 4))),
        ]
    return [(ccw(poly), 0.0, (0.0, 0.0))]


def floor(acc, M):
    """The slabs round the board, their mortar bed and the hex frames under the hexes."""
    rng = random.Random(5)
    for i, c in enumerate(hex_centres()):
        hex_frame(f'mortar.{i}', c, 0.9, 1.0, FLOOR_TOP - 0.08, FLOOR_TOP + 0.02, M['mortar'])
    # The mortar bed, under the slabs and in the gaps between them.
    hx, hy = INNER
    nx, ny = 46, 51
    verts = [V(-hx + 2 * hx * i / nx, -hy + 2 * hy * j / ny, FLOOR_TOP - 0.1) for i in range(nx + 1) for j in range(ny + 1)]
    faces = []
    for i in range(nx):
        for j in range(ny):
            x, y = -hx + 2 * hx * (i + 0.5) / nx, -hy + 2 * hy * (j + 0.5) / ny
            if any(in_hex(V(x, y, 0), c, 0.7) for c in hex_centres()):
                continue  # deep under a hex, never seen
            a = i * (ny + 1) + j
            faces.append((a, a + ny + 1, a + ny + 2, a + 1))
    acc.add(verts, faces, M['mortar'], outward=V(0, 0, 1))

    a = (2.0 - 0.1) / 2
    for i in range(-6, 6):
        for j in range(-6, 6):
            cx, cy = (i + 0.5) * 2.0, (j + 0.5) * 2.0
            where = zone(cx, cy)
            out = box_distance(cx, cy, (9.0, 9.0)) / 3.0
            if rng.random() < out * 0.9:
                continue
            sink = rng.uniform(-0.025, 0.012) + (0 if where == 'court' else rng.uniform(-0.03, 0))
            tilt = (0.0, 0.0) if where == 'court' else (rng.uniform(-1.2, 1.2), rng.uniform(-1.2, 1.2))
            mat = rng.choice(M['slabs'])
            hidden = all(under_board(cx + dx, cy + dy) for dx in (-a, 0, a) for dy in (-a, 0, a))
            if hidden:
                poly = [Vector((-a, -a)), Vector((a, -a)), Vector((a, a)), Vector((-a, a))]
                slab_piece(acc, M, poly, V(cx, cy, FLOOR_TOP + sink), rotation(*tilt), mat, rng, 0.0, (), 0)
                continue
            court = where == 'court'
            for poly, extra_sink, extra_tilt in slab_pieces(rng, a, where):
                c = centroid(poly)
                local = [p - c for p in poly]
                turn = rotation(tilt[0] + extra_tilt[0], tilt[1] + extra_tilt[1], 0)
                origin = V(cx + c.x, cy + c.y, FLOOR_TOP + sink + extra_sink)
                relief = 0.006 if court else rng.uniform(0.012, 0.024)
                inner = (0.45,) if court else (0.35, 0.7)
                notches = rng.randint(0, 1) if court else rng.randint(1, 4)
                slab_piece(acc, M, local, origin, turn, mat, rng, relief, inner, notches)


def rubble(acc, M, surface, layout):
    """Broken pieces of the floor beyond its ragged edge, tipped and half sunk in the ash."""
    rng = random.Random(17)
    placed = tries = 0
    while placed < 48 and tries < 5000:
        tries += 1
        x, y = rng.uniform(-15, 15), rng.uniform(-15, 15)
        d = box_distance(x, y, (9.5, 9.5))
        if d < 0.6 or d > 5.0 or channel(x, y) > 0.05 or on_board_or_bench(x, y, 1.3) or not layout.free(x, y, 0.5):
            continue
        layout.take(x, y, 0.35)
        n = rng.randint(4, 6)
        r = rng.uniform(0.28, 0.62)
        poly = [Vector((math.cos(math.tau * (i + rng.uniform(-0.25, 0.25)) / n), math.sin(math.tau * (i + rng.uniform(-0.25, 0.25)) / n))) * r * rng.uniform(0.8, 1.15) for i in range(n)]
        poly = ccw(poly)
        c = centroid(poly)
        poly = [p - c for p in poly]
        turn = rotation(rng.uniform(-14, 14), rng.uniform(-14, 14), rng.uniform(0, 360))
        z = surface.z(x, y) + rng.uniform(0.02, 0.07)
        slab_piece(acc, M, poly, V(x, y, z), turn, rng.choice(M['slabs']), rng, 0.02, (0.5,), rng.randint(1, 2), spacing=0.2)
        placed += 1


# The ground: rings round the floor, fine near it and coarser out ------------------------------


def rr_point(hx, hy, e, s):
    """The point `s` along the rounded rectangle `e` outside the box (hx, hy), from the start of its
    right side, and the outward direction there."""
    q = math.pi / 2 * e
    lens = (2 * hy, q, 2 * hx, q, 2 * hy, q, 2 * hx, q)
    k = 0
    for k, length in enumerate(lens):
        if s <= length or k == 7:
            break
        s -= length
    if k == 0:
        return Vector((hx + e, -hy + s)), Vector((1, 0))
    if k == 2:
        return Vector((hx - s, hy + e)), Vector((0, 1))
    if k == 4:
        return Vector((-hx - e, hy - s)), Vector((-1, 0))
    if k == 6:
        return Vector((-hx + s, -hy - e)), Vector((0, -1))
    cx, cy, a0 = {1: (hx, hy, 0), 3: (-hx, hy, 90), 5: (-hx, -hy, 180), 7: (hx, -hy, 270)}[k]
    a = math.radians(a0) + (min(s, q) / e if e > 0 else 0)
    n = Vector((math.cos(a), math.sin(a)))
    return Vector((cx, cy)) + n * e, n


def ring_step(e):
    return 0.27 if e < 11 else min(5.0, 0.27 + (e - 11) * 0.07)


def pick_ground(M, mid, slope):
    c = channel(mid.x, mid.y)
    if c > 0.2 and mid.z < LAVA_Z + 0.07:
        return M['ember']
    if c > 0.12:
        return M['cinder'] if slope > 0.25 or vnoise(mid.x * 0.7, mid.y * 0.7, 11) < 0.45 else M['scorch']
    if slope > 0.3:
        return M['cinder']
    n = fbm(mid.x * 0.16, mid.y * 0.16, 7)
    if n > 0.6:
        return M['ash'][1]
    if n < 0.4:
        return M['ash'][2]
    return M['ash'][3] if vnoise(mid.x * 0.8, mid.y * 0.8, 13) > 0.55 else M['ash'][0]


def ground(acc, M):
    rng = random.Random(9)
    hx, hy = INNER
    es = [0.0]
    while es[-1] < 96:
        es.append(es[-1] + ring_step(es[-1]))
    verts, rings, shares = [], [], []
    for k, e in enumerate(es):
        length = 4 * (hx + hy) + 2 * math.pi * e
        st = ring_step(e)
        if k == 0:
            # Through the box's corners, so the ground meets the mortar bed without a gap.
            ss, at = [], 0.0
            for side in (2 * hy, 2 * hx, 2 * hy, 2 * hx):
                m = max(1, round(side / st))
                ss += [at + side * i / m for i in range(m)]
                at += side
        else:
            n = max(48, int(round(length / st)))
            ss = [length * i / n for i in range(n)]
        ring = []
        for s in ss:
            p, out = rr_point(hx, hy, e, s)
            if k > 0:
                along = Vector((-out.y, out.x))
                p = p + along * rng.uniform(-0.3, 0.3) * st + out * rng.uniform(-0.28, 0.28) * st
            ring.append(len(verts))
            verts.append(V(p.x, p.y, height(p.x, p.y)))
        rings.append(ring)
        shares.append([s / length for s in ss] + [1.0])
    faces = []
    for a, b, ta, tb in zip(rings, rings[1:], shares, shares[1:]):
        na, nb = len(a), len(b)
        i = j = 0
        while i < na or j < nb:
            if j >= nb or (i < na and ta[i + 1] <= tb[j + 1]):
                faces.append((a[i % na], a[(i + 1) % na], b[j % nb]))
                i += 1
            else:
                faces.append((a[i % na], b[(j + 1) % nb], b[j % nb]))
                j += 1
    kept, mats = [], []
    palette = []
    for f in faces:
        p = [verts[i] for i in f]
        if max(q.z for q in p) < LAVA_Z - 0.2:
            continue  # under the lava, never seen
        nrm = (p[1] - p[0]).cross(p[2] - p[0])
        slope = 1 - abs(nrm.normalized().z) if nrm.length > 0 else 0
        m = pick_ground(M, (p[0] + p[1] + p[2]) / 3, slope)
        if m not in palette:
            palette.append(m)
        kept.append(f)
        mats.append(palette.index(m))
    acc.add(verts, kept, palette, face_mats=mats, outward=V(0, 0, 1))


class Surface:
    """Where the ground, the floor or a slab is under a point, by casting a ray down onto them."""

    def __init__(self, accs):
        verts, faces = [], []
        for acc in accs:
            base = len(verts)
            verts += acc.verts
            faces += [tuple(base + i for i in f) for f in acc.faces]
        self.tree = BVHTree.FromPolygons(verts, faces)

    def z(self, x, y):
        hit = self.tree.ray_cast(V(x, y, 60), V(0, 0, -1), 200)
        return hit[0].z if hit[0] is not None else height(x, y)


# Rivers of fire --------------------------------------------------------------------------------


def spacing(a, b, near, fine, coarse):
    """Grid lines from a to b: `fine` apart within `near` of 0, `coarse` beyond."""
    lines, t = [a], a
    while t < b - 1e-6:
        t = min(b, t + (fine if abs(t) < near else coarse))
        lines.append(t)
    return lines


def lava_sheet(acc, M, xs, ys, seed, along_x):
    """A sheet of fire on the lines `xs` by `ys`, rippled, streaked hotter along its flow."""
    rng = random.Random(seed)
    ny = len(ys)
    verts = [V(x, y, LAVA_Z + rng.uniform(-0.03, 0.03)) for x in xs for y in ys]
    faces, fm = [], []
    for i in range(len(xs) - 1):
        for j in range(ny - 1):
            a, b, c, d = i * ny + j, (i + 1) * ny + j, (i + 1) * ny + j + 1, i * ny + j + 1
            for tri in ((a, b, c), (a, c, d)) if (i + j) % 2 else ((a, b, d), (b, c, d)):
                m = sum((verts[k] for k in tri), Vector()) / 3
                if height(m.x, m.y) > LAVA_Z + 0.5:
                    continue  # under the banks
                u, v = (m.x, m.y) if along_x else (m.y, m.x)
                faces.append(tri)
                fm.append(1 if vnoise(u * 0.25, v * 1.5, seed) > 0.62 else 0)
    acc.add(verts, faces, [M['lava'], M['lavahot']], face_mats=fm, outward=V(0, 0, 1))


def clip(poly, point, normal):
    """The part of a convex polygon on the side of the line through `point` that `normal` points
    away from."""
    out = []
    for p, q in zip(poly, poly[1:] + poly[:1]):
        dp, dq = (p - point).dot(normal), (q - point).dot(normal)
        if dp <= 0:
            out.append(p)
        if dp * dq < 0:
            out.append(p.lerp(q, dp / (dp - dq)))
    return out


def crust_plate(acc, M, pts, rng, hot=False):
    """A plate of cooled crust floating on the fire: `pts` (2D, CCW, world) as a low faceted slab, its
    sides glowing, its top domed a little and broken into facets."""
    n = len(pts)
    c = centroid(pts)
    top = LAVA_Z + rng.uniform(0.035, 0.075)
    turn = rotation(rng.uniform(-3, 3), rng.uniform(-3, 3), 0)
    o = V(c.x, c.y, top)

    def ring(scale, z, jit=0.0):
        return [o + turn @ V((p.x - c.x) * scale, (p.y - c.y) * scale, z + rng.uniform(-jit, jit)) for p in pts]

    verts = ring(0.9, -0.12) + ring(1.0, -0.03) + ring(0.86, 0.0, 0.008) + ring(0.45, 0.012, 0.012)
    verts.append(o + turn @ V(0, 0, rng.uniform(0.01, 0.035)))
    rings = [list(range(k * n, (k + 1) * n)) for k in range(4)]
    faces = triangulate_quads(bands(rings))
    fm = [0] * (2 * n) + [1] * (2 * n) + [2] * (2 * n)
    faces += [(rings[3][i], rings[3][(i + 1) % n], 4 * n) for i in range(n)]
    fm += [2] * n
    mats = [M['crustwarm'], M['crust'], M['crustwarm'] if hot else rng.choice((M['crust'], M['crustdark']))]
    acc.add(verts, faces, mats, face_mats=fm, inside=o - V(0, 0, 0.1))


def raft(acc, M, x, y, along, rx, ry, rng):
    """A raft of crust cracked into plates: the cells round a few seeds in an ellipse, with seams of
    fire between them."""
    d = Vector((math.cos(along), math.sin(along)))
    s = Vector((-d.y, d.x))
    centre = Vector((x, y))
    m = 11
    outline = [centre + d * math.cos(math.tau * i / m) * rx * rng.uniform(0.8, 1.1) + s * math.sin(math.tau * i / m) * ry * rng.uniform(0.8, 1.1) for i in range(m)]
    count = max(1, min(8, int(rx * ry / 0.07)))
    seeds = []
    for _ in range(count):
        a, r = rng.uniform(0, math.tau), math.sqrt(rng.random()) * 0.8
        seeds.append(centre + d * math.cos(a) * r * rx + s * math.sin(a) * r * ry)
    for i, seed in enumerate(seeds):
        cell = list(outline)
        for j, other in enumerate(seeds):
            if i != j and len(cell) >= 3:
                cell = clip(cell, (seed + other) / 2, (other - seed).normalized())
        if len(cell) < 3 or abs(area2(cell)) < 0.01:
            continue
        cell = offset(ccw(cell), rng.uniform(0.03, 0.06))
        if abs(area2(cell)) < 0.008:
            continue
        crust_plate(acc, M, cell, rng, hot=rng.random() < 0.18)


def far_axis(t):
    """The far river's middle at x = t, and the way it flows."""
    return Vector((t, 17.5 + 2.5 * math.sin(t * 0.12))), Vector((1, 0.3 * math.cos(t * 0.12))).normalized()


def right_axis(t):
    """The right river's middle at y = t, and the way it flows."""
    return Vector((17.0 + 1.8 * math.sin(t * 0.15 + 1), t)), Vector((0.27 * math.cos(t * 0.15 + 1), 1)).normalized()


def waterline(centre, out):
    """How far from `centre` along `out` the ground rises out of the fire, or None."""
    lo, hi = 0.0, 4.5
    if height(*(centre + out * lo)) > LAVA_Z or height(*(centre + out * hi)) < LAVA_Z:
        return None
    for _ in range(16):
        mid = (lo + hi) / 2
        if height(*(centre + out * mid)) < LAVA_Z:
            lo = mid
        else:
            hi = mid
    return (lo + hi) / 2


def shelves(acc, M, axis, t0, t1, rng, seed):
    """The banks of a river of fire as shelves of cooled rock stepping down to it: along each bank,
    a glowing lip at the fire, then two or three ledges, each a little above the ground it covers."""
    mats = [M['ember'], M['cinder'], M['crustdark'], M['scorch'], M['ash'][2]]
    for side in (-1, 1):
        runs, run = [], []
        t = t0
        while t <= t1:
            centre, flow = axis(t)
            out = Vector((-flow.y, flow.x)) * side
            w = waterline(centre, out)
            if w is None:
                if len(run) > 2:
                    runs.append(run)
                run = []
            else:
                run.append((t, centre + out * w, out))
            near = abs(centre.x) < 40 and centre.y > -40
            t += 0.3 if near else 0.7
        if len(run) > 2:
            runs.append(run)
        for run in runs:
            verts, rows = [], []
            for t, p, out in run:
                k = vnoise(t * 0.35, side * 3.1, seed)
                widths = (0.22 + 0.25 * k, 0.3 + 0.3 * vnoise(t * 0.5, 7, seed), 0.35 + 0.3 * vnoise(t * 0.4, 9, seed))
                row = [(-0.3, LAVA_Z - 0.12, 0), (0.0, LAVA_Z + 0.03, 0)]
                at, z = 0.06, LAVA_Z + 0.03
                for i, wd in enumerate(widths):
                    end = at + wd
                    ground = height(*(p + out * end))
                    top = max(z + 0.06, ground + 0.03)
                    row += [(at, top, 1), (at + 0.04, top + 0.005, 2 + min(i, 2)), (end, top, 1)]
                    at, z = end + 0.03, top
                row.append((at + 0.12, height(*(p + out * (at + 0.12))) - 0.06, 1))
                rows.append(len(verts))
                for o_, z_, _ in row:
                    q = p + out * (o_ + rng.uniform(-0.03, 0.03))
                    verts.append(V(q.x, q.y, z_ + rng.uniform(-0.012, 0.012)))
                mats_row = [r[2] for r in row]
            width = len(mats_row)
            faces, fm = [], []
            # The band between two profile points takes the material listed at its outer point.
            band_mat = [0] + [mats_row[i + 1] for i in range(width - 1)]
            for r in range(len(rows) - 1):
                a, b = rows[r], rows[r + 1]
                for i in range(width - 1):
                    q = (a + i, a + i + 1, b + i + 1, b + i)
                    faces += [(q[0], q[1], q[2]), (q[0], q[2], q[3])] if (r + i) % 2 else [(q[0], q[1], q[3]), (q[1], q[2], q[3])]
                    m = 0 if i == 0 else band_mat[i + 1]
                    fm += [m, m]
            acc.add(verts, faces, mats, face_mats=fm, outward=V(0, 0, 1))


def rivers(acc, M):
    lava_sheet(acc, M, spacing(-90, 90, 40, 0.6, 2.4), spacing(12, 24, 99, 0.6, 0.6), 4, True)
    lava_sheet(acc, M, spacing(12, 22, 99, 0.6, 0.6), spacing(-90, 12, 40, 0.6, 2.4), 5, False)
    rng = random.Random(81)
    shelves(acc, M, far_axis, -60, 60, rng, 21)
    shelves(acc, M, right_axis, -60, 12.5, rng, 22)
    rafts = 0
    for axis, t0, t1 in ((far_axis, -58, 58), (right_axis, -55, 11)):
        t = t0
        while t < t1:
            centre, flow = axis(t)
            near = abs(centre.x) < 40 and centre.y > -40
            across = Vector((-flow.y, flow.x)) * rng.uniform(-0.85, 0.85)
            p = centre + across
            if channel(p.x, p.y) > 0.6 and not (axis is right_axis and p.y > 11.3):
                big = rng.random() < 0.7
                rx = rng.uniform(0.6, 1.4) if big else rng.uniform(0.2, 0.45)
                raft(acc, M, p.x, p.y, math.atan2(flow.y, flow.x) + rng.uniform(-0.3, 0.3), rx, rx * rng.uniform(0.5, 0.75), rng)
                rafts += 1
            t += rng.uniform(0.45, 0.9) if near else rng.uniform(1.6, 2.8)
    return rafts


# Fissures --------------------------------------------------------------------------------------


def fissures(acc, M, surface):
    """Glowing cracks across the floor round the board, off the hexes: a fiery seam sunk between two
    charred lips, branching and tapering."""
    rng = random.Random(31)

    def walk(p, a, steps, step):
        pts = [p]
        for _ in range(steps):
            a += rng.uniform(-0.45, 0.45)
            q = pts[-1] + Vector((math.cos(a), math.sin(a))) * step * rng.uniform(0.8, 1.2)
            if on_board_or_bench(q.x, q.y, 1.05) or channel(q.x, q.y) > 0.1 or abs(q.x) > 15.5 or abs(q.y) > 15:
                break
            pts.append(q)
        return pts

    made = tries = 0
    while made < 24 and tries < 2000:
        tries += 1
        p = Vector((rng.uniform(-14, 14), rng.uniform(-14, 14)))
        if on_board_or_bench(p.x, p.y, 1.1) or channel(p.x, p.y) > 0.05:
            continue
        a = rng.uniform(0, math.tau)
        main = walk(p, a, rng.randint(10, 22), 0.22)
        if len(main) < 6:
            continue
        w = rng.uniform(0.032, 0.052)
        lines = [(main, w, 0.35)]
        for _ in range(rng.randint(0, 2)):
            k = rng.randrange(2, len(main) - 2)
            d = main[k + 1] - main[k - 1]
            ang = math.atan2(d.y, d.x) + rng.choice((-1, 1)) * rng.uniform(0.5, 1.0)
            branch = walk(main[k], ang, rng.randint(4, 10), 0.2)
            if len(branch) >= 3:
                lines.append((branch, w * rng.uniform(0.5, 0.7), 1.0))
        for pts, width, start in lines:
            fissure(acc, M, surface, pts, width, start)
        made += 1


def fissure(acc, M, surface, pts, w, start):
    across = (-2.2, -1.0, -0.35, 0.35, 1.0, 2.2)
    lift = (0.008, 0.02, 0.005, 0.005, 0.02, 0.008)
    verts = []
    n = len(pts)
    for i, p in enumerate(pts):
        d = pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]
        d = d.normalized()
        side = Vector((-d.y, d.x))
        t = i / (n - 1)
        width = w * (start + (1 - start) * min(1.0, t * 3)) * (0.25 + 0.75 * min(1.0, (1 - t) * 2.5))
        z = max(surface.z(*(p + side * k * w * 2.2 + d * s * 0.08)) for k in (-1, 0, 1) for s in (-1, 1))
        for k, h in zip(across, lift):
            q = p + side * k * width
            verts.append(V(q.x, q.y, z + h))
    m = len(across)
    faces, fm = [], []
    strip = (0, 1, 2, 1, 0)  # char, wall, core, wall, char
    for i in range(n - 1):
        for k in range(m - 1):
            a, b = i * m + k, (i + 1) * m + k
            faces += [(a, b, b + 1), (a, b + 1, a + 1)]
            fm += [strip[k]] * 2
    acc.add(verts, faces, [M['char'], M['crackwall'], M['crack']], face_mats=fm, outward=V(0, 0, 1))


# Small shapes ----------------------------------------------------------------------------------


def lump(acc, mat, centre, radii, rng, rough=0.2, sub=0, turn=None):
    unit, faces = icosphere(sub)
    rx, ry, rz = radii
    turn = turn or rotation(rng.uniform(-15, 15), rng.uniform(-15, 15), rng.uniform(0, 360))
    centre = Vector(centre)
    verts = []
    for p in unit:
        k = 1 + rng.uniform(-rough, rough)
        verts.append(centre + turn @ V(p.x * rx * k, p.y * ry * k, p.z * rz * k))
    acc.add(verts, faces, mat, inside=centre)


def angular(acc, mat, centre, radii, rng, points=14, turn=None):
    """A broken stone: the hull of points scattered over a squashed ball, so every face is a flat,
    sharp-edged plane, as basalt breaks."""
    rx, ry, rz = radii
    turn = turn or rotation(rng.uniform(-12, 12), rng.uniform(-12, 12), rng.uniform(0, 360))
    centre = Vector(centre)
    bm = bmesh.new()
    for i in range(points):
        # Spread evenly over the ball (a spiral), then pushed about.
        z = 1 - 2 * (i + 0.5) / points
        r = math.sqrt(max(0.0, 1 - z * z))
        a = i * 2.39996 + rng.uniform(-0.5, 0.5)
        k = rng.uniform(0.75, 1.1)
        bm.verts.new(V(math.cos(a) * r * rx * k, math.sin(a) * r * ry * k, max(z, -0.6) * rz * k))
    bmesh.ops.convex_hull(bm, input=bm.verts)
    bm.verts.ensure_lookup_table()
    used = [v for v in bm.verts if v.link_faces]
    index = {v.index: i for i, v in enumerate(used)}
    verts = [centre + turn @ v.co for v in used]
    faces = []
    for f in bm.faces:
        ids = [index[v.index] for v in f.verts]
        faces += [(ids[0], ids[k], ids[k + 1]) for k in range(1, len(ids) - 1)]
    bm.free()
    acc.add(verts, faces, mat, inside=centre)


def tube(acc, mat, pts, radii, n=5, phase=0.0, caps=(True, True)):
    """A faceted tube along `pts`, `radii` at each point."""
    verts = []
    for i, p in enumerate(pts):
        d = pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]
        u, v = frame(d)
        for k in range(n):
            a = phase + math.tau * k / n
            verts.append(p + (u * math.cos(a) + v * math.sin(a)) * radii[i])
    rings = [list(range(i * n, (i + 1) * n)) for i in range(len(pts))]

    def inside(c):
        best, dist = pts[0], None
        for p, q in zip(pts, pts[1:]):
            d = q - p
            t = 0.0 if d.length_squared == 0 else max(0.0, min(1.0, (c - p).dot(d) / d.length_squared))
            r = p + d * t
            if dist is None or (c - r).length < dist:
                best, dist = r, (c - r).length
        return best

    base = acc.add(verts, bands(rings), mat, inside=inside)
    if caps[0]:
        acc.add_faces(base, [tuple(rings[0])], mat, outward=pts[0] - pts[1])
    if caps[1]:
        acc.add_faces(base, [tuple(rings[-1])], mat, outward=pts[-1] - pts[-2])


def chain_link(acc, mat, centre, d, side, length=0.17, width=0.1, wire=0.022):
    path = [centre + d * math.cos(math.tau * k / 6) * length / 2 + side * math.sin(math.tau * k / 6) * width / 2 for k in range(6)]
    normal = d.cross(side).normalized()
    verts = []
    for k, p in enumerate(path):
        out = (p - centre).normalized()
        for j in range(4):
            a = math.tau * j / 4 + math.pi / 4
            verts.append(p + (out * math.cos(a) + normal * math.sin(a)) * wire)
    rings = [list(range(k * 4, (k + 1) * 4)) for k in range(6)]
    faces = bands(rings + [rings[0]])
    acc.add(verts, faces, mat, inside=lambda c: centre + ((c - centre) - normal * (c - centre).dot(normal)).normalized() * ((length + width) / 4))


def chain(acc, mat, pts, rng):
    """Links along the polyline `pts`, each turned a quarter from the last."""
    step = 0.13
    k = 0
    for p, q in zip(pts, pts[1:]):
        d = q - p
        count = max(1, int(d.length / step))
        dn = d.normalized()
        u, v = frame(dn)
        for i in range(count):
            c = p + d * ((i + 0.5) / count)
            side = u if k % 2 == 0 else v
            chain_link(acc, mat, c, dn, side)
            k += 1


# Spurs of rock ---------------------------------------------------------------------------------


def shard(acc, M, base, axis, r, rng, n=6, strata=3, detail=True, pointed=True):
    """A shard of black rock from `base` along `axis`: stacked strata, each stepping in at a ledge
    dusted with ash, their faces fractured, its top a spike or a broken plane."""
    h = axis.length
    a = axis.normalized()
    u, v = frame(a)
    angles = [math.tau * (i + rng.uniform(-0.3, 0.3)) / n for i in range(n)]
    radii = [rng.uniform(0.6, 1.25) for _ in range(n)]
    off = [0.0, 0.0]
    # The strata dip: every cut leans the same way.
    dip = (rng.uniform(-0.07, 0.07), rng.uniform(-0.07, 0.07))

    def ring(t, s, jit):
        pts = []
        for i in range(n):
            ti = t + (math.cos(angles[i]) * dip[0] + math.sin(angles[i]) * dip[1]) * (t > 0)
            k = radii[i] * s * r * (1 + rng.uniform(-jit, jit))
            pts.append(base + a * (ti * h) + u * (math.cos(angles[i]) * k + off[0]) + v * (math.sin(angles[i]) * k + off[1]))
        return pts

    def prof(t):
        return 1.0 - 0.9 * t ** 0.85

    factor = 1.0
    rings, mats = [ring(-0.05, 1.06, 0.03)], []
    band_mat = rng.choice(M['rock'])
    cuts = sorted(rng.uniform(0.14, 0.78) for _ in range(strata))
    prev = 0.0
    for tc in cuts:
        if detail and tc - prev > 0.12:
            tm = (prev + tc) / 2
            rings.append(ring(tm, prof(tm) * factor, 0.09))
            mats.append(band_mat)
        rings.append(ring(tc, prof(tc) * factor * 1.02, 0.03))
        mats.append(band_mat)
        factor *= rng.uniform(0.74, 0.88)
        off[0] += rng.uniform(-0.14, 0.14) * r
        off[1] += rng.uniform(-0.14, 0.14) * r
        rings.append(ring(tc + 0.01, prof(tc) * factor, 0.03))
        mats.append(M['ashdust'])
        band_mat = rng.choice(M['rock'])
        prev = tc
    verts = [p for ring_ in rings for p in ring_]
    faces, fm = [], []
    palette = [band for band in mats]
    for k in range(len(rings) - 1):
        for i in range(n):
            j = (i + 1) % n
            q = (k * n + i, k * n + j, (k + 1) * n + j, (k + 1) * n + i)
            faces += [(q[0], q[1], q[2]), (q[0], q[2], q[3])]
            fm += [k, k]
    last = (len(rings) - 1) * n
    if pointed:
        tm = prev + (1 - prev) * 0.5
        mid = ring(tm, prof(tm) * factor * 0.85, 0.12)
        verts += mid
        for i in range(n):
            j = (i + 1) % n
            q = (last + i, last + j, last + n + j, last + n + i)
            faces += [(q[0], q[1], q[2]), (q[0], q[2], q[3])]
            fm += [len(palette)] * 2
        palette.append(band_mat)
        apex = base + a * h + u * (off[0] + rng.uniform(-0.1, 0.1) * r) + v * (off[1] + rng.uniform(-0.1, 0.1) * r)
        verts.append(apex)
        top = last + n
        faces += [(top + i, top + (i + 1) % n, len(verts) - 1) for i in range(n)]
        fm += [len(palette) - 1] * n
    else:
        tt = prev + (1 - prev) * rng.uniform(0.35, 0.6)
        brk = ring(tt, prof(tt) * factor, 0.06)
        slant = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1))).normalized()
        for i, p in enumerate(brk):
            lean = (math.cos(angles[i]) * slant.x + math.sin(angles[i]) * slant.y) * r * 0.55
            brk[i] = p + a * lean
        verts += brk
        for i in range(n):
            j = (i + 1) % n
            q = (last + i, last + j, last + n + j, last + n + i)
            faces += [(q[0], q[1], q[2]), (q[0], q[2], q[3])]
            fm += [len(palette)] * 2
        palette.append(band_mat)
        centre = sum(brk, Vector()) / n + a * r * 0.08
        verts.append(centre)
        top = last + n
        faces += [(top + i, top + (i + 1) % n, len(verts) - 1) for i in range(n)]
        palette.append(M['rockfresh'])
        fm += [len(palette) - 1] * n
    acc.add(verts, faces, palette, face_mats=fm, inside=lambda c: base + a * max(0.0, min(h, (c - base).dot(a))))


def drift(acc, M, surface, x, y, toward, length, width, hz, rng):
    """A drift of ash: a low faceted mound, highest at its end `toward` the thing it piles against."""
    ang = math.atan2(toward.y, toward.x)
    ca, sa = math.cos(ang), math.sin(ang)
    seg, rings = 14, 4
    ragged = [rng.uniform(0.75, 1.15) for _ in range(seg)]
    verts = [V(x, y, surface.z(x, y) + hz)]
    for k in range(1, rings + 1):
        t = k / rings
        for i in range(seg):
            a = math.tau * (i + (k % 2) * 0.5) / seg
            rr = ragged[i] if k % 2 == 0 else (ragged[i] + ragged[(i + 1) % seg]) / 2
            px, py = math.cos(a) * length * t * rr, math.sin(a) * width * t * rr
            px += length * 0.35 * (1 - t)  # the crest leans towards the obstacle
            wx, wy = x + px * ca - py * sa, y + px * sa + py * ca
            rise = hz * (1 - t * t) ** 0.9 * (1 + 0.35 * math.cos(a)) * rng.uniform(0.88, 1.08)
            verts.append(V(wx, wy, surface.z(wx, wy) + (rise if k < rings else -0.05)))
    verts[0] = V(x + length * 0.35 * ca, y + length * 0.35 * sa, verts[0].z)
    faces = [(0, 1 + i, 1 + (i + 1) % seg) for i in range(seg)]
    for k in range(rings - 1):
        r0, r1 = 1 + k * seg, 1 + (k + 1) * seg
        for i in range(seg):
            j = (i + 1) % seg
            if k % 2 == 0:
                faces += [(r0 + i, r1 + i, r0 + j), (r0 + j, r1 + i, r1 + j)]
            else:
                faces += [(r0 + i, r1 + j, r0 + j), (r0 + i, r1 + i, r1 + j)]
    acc.add(verts, faces, [M['ashdrift'], M['ash'][1]], face_mats=[0 if rng.random() < 0.7 else 1 for _ in faces], outward=V(0, 0, 1))


def scree(acc, M, surface, x, y, spread, count, size, rng, layout=None):
    for _ in range(count):
        a = rng.uniform(0, math.tau)
        d = spread * math.sqrt(rng.random())
        px, py = x + math.cos(a) * d, y + math.sin(a) * d
        if on_board_or_bench(px, py) or channel(px, py) > 0.3:
            continue
        s = size * rng.uniform(0.5, 1.2)
        if zone(px, py) == 'court':
            s = min(s, 0.12)
        z = surface.z(px, py)
        angular(acc, rng.choice(M['rock'] + [M['rockfresh']]), (px, py, z + s * 0.2), (s * rng.uniform(0.9, 1.4), s, s * rng.uniform(0.45, 0.7)), rng, points=9)


def spur(acc, M, surface, x, y, h, r, rng, near):
    z = surface.z(x, y) - 0.15
    count = rng.randint(3, 5) if near else rng.randint(2, 3)
    for k in range(count):
        if k == 0:
            ox = oy = 0.0
            hk, rk = h, r
        else:
            a = rng.uniform(0, math.tau)
            d = r * rng.uniform(0.5, 1.1)
            ox, oy = math.cos(a) * d, math.sin(a) * d
            hk, rk = h * rng.uniform(0.3, 0.75), r * rng.uniform(0.45, 0.75)
        lean = Vector((ox, oy, 0)) * (0.25 / max(r, 0.1)) + V(rng.uniform(-0.12, 0.12), rng.uniform(-0.12, 0.12), 0)
        axis = (V(0, 0, 1) + lean).normalized() * hk
        shard(acc, M, V(x + ox, y + oy, z), axis, rk, rng, n=8 if near else 5, strata=(4 if k == 0 else 3) if near else 2, detail=near, pointed=rng.random() < 0.65)
    if near:
        for _ in range(rng.randint(2, 4)):
            a = rng.uniform(0, math.tau)
            d = r * rng.uniform(1.0, 1.6)
            px, py = x + math.cos(a) * d, y + math.sin(a) * d
            s = r * rng.uniform(0.25, 0.45)
            angular(acc, rng.choice(M['rock']), (px, py, surface.z(px, py) + s * 0.25), (s * 1.3, s, s * 0.8), rng, points=18)
        scree(acc, M, surface, x, y, r * 2.2, rng.randint(10, 20), 0.12, rng)
        # Ash piled on the windward side.
        side = -WIND
        dx, dy = x + side.x * r * 1.1, y + side.y * r * 1.1
        drift(acc, M, surface, dx, dy, WIND, r * rng.uniform(0.5, 0.8), r * rng.uniform(1.4, 1.9), rng.uniform(0.18, 0.32), rng)
    else:
        scree(acc, M, surface, x, y, r * 2.0, rng.randint(4, 8), 0.16, rng)


def spurs(acc, M, surface, layout):
    rng = random.Random(41)
    placed = tries = 0
    while placed < 34 and tries < 4000:
        tries += 1
        x, y = rng.uniform(-40, 40), rng.uniform(-36, 40)
        if zone(x, y) != 'open' or abs(x) < 12.5 and abs(y) < 12.5 or channel(x, y) > 0.05 or not layout.free(x, y, 2.0):
            continue
        d = box_distance(x, y, FLOOR)
        layout.take(x, y, 2.0)
        spur(acc, M, surface, x, y, rng.uniform(2.5, 4.5) + d * 0.18, rng.uniform(0.7, 1.3), rng, d < 22)
        placed += 1
    # Low shards in the band, no higher than the knee.
    placed = tries = 0
    while placed < 16 and tries < 3000:
        tries += 1
        x, y = rng.uniform(-10.6, 10.6), rng.uniform(-11.2, 11.2)
        if zone(x, y) != 'low' or abs(x) < 9.4 and abs(y) < 10.4 or not layout.free(x, y, 0.6):
            continue
        layout.take(x, y, 0.6)
        h = rng.uniform(0.5, 1.05)
        for k in range(rng.randint(1, 3)):
            ox, oy = (0.0, 0.0) if k == 0 else (rng.uniform(-0.3, 0.3), rng.uniform(-0.3, 0.3))
            hk = h if k == 0 else h * rng.uniform(0.35, 0.6)
            axis = V(rng.uniform(-0.2, 0.2) + ox * 0.4, rng.uniform(-0.2, 0.2) + oy * 0.4, 1).normalized() * hk
            shard(acc, M, V(x + ox, y + oy, FLOOR_TOP - 0.06), axis, rng.uniform(0.22, 0.36) * (1 if k == 0 else 0.7), rng, n=6, strata=2, detail=True, pointed=rng.random() < 0.6)
        scree(acc, M, surface, x, y, 0.8, rng.randint(4, 8), 0.07, rng)
        drift(acc, M, surface, x - WIND.x * 0.4, y - WIND.y * 0.4, WIND, 0.3, 0.6, 0.1, rng)
        placed += 1


# The Orcs' marks: stakes, chains, bones and broken gear ----------------------------------------


def skull(acc, M, centre, facing, rng, scale=1.0):
    f = Vector(facing).normalized()
    yaw = math.degrees(math.atan2(f.y, f.x)) - 90
    turn = rotation(rng.uniform(-10, 10), rng.uniform(-10, 10), yaw)
    s = scale
    lump(acc, M['bone'], centre, (0.1 * s, 0.12 * s, 0.1 * s), rng, rough=0.08, sub=1, turn=turn)
    # The jaw and two dark sockets.
    jaw = Vector(centre) + turn @ V(0, 0.07 * s, -0.08 * s)
    lump(acc, M['bone'], jaw, (0.06 * s, 0.05 * s, 0.035 * s), rng, rough=0.1, sub=0, turn=turn)
    for sx in (-1, 1):
        eye = Vector(centre) + turn @ V(sx * 0.04 * s, 0.105 * s, 0.01 * s)
        lump(acc, M['char'], eye, (0.028 * s, 0.012 * s, 0.026 * s), rng, rough=0.05, sub=0, turn=turn)


def rag(acc, M, top_left, top_right, drop, rng):
    cols, rows = 6, 8
    verts = []
    sway = rng.uniform(-0.18, 0.18)
    ph = rng.uniform(0, 6)
    across = top_right - top_left
    normal = across.cross(V(0, 0, 1)).normalized()
    cut = [rng.uniform(0.55, 1.0) if c % 2 else rng.uniform(0.75, 1.0) for c in range(cols + 1)]
    for c in range(cols + 1):
        for r in range(rows + 1):
            t = r / rows
            p = top_left + across * (c / cols) * (1 - 0.15 * t)
            z = -drop * t * (cut[c] if r == rows else 1.0)
            if r == rows:
                z = max(z, -drop * cut[c])
            fold = 0.05 * math.sin(c * 1.9 + r * 0.4 + ph) + sway * t * t
            verts.append(p + normal * fold + V(0, 0, z))
    faces, fm = [], []
    for c in range(cols):
        for r in range(rows):
            if r >= rows - 2 and rng.random() < 0.25:
                continue  # torn away
            a, b = c * (rows + 1) + r, (c + 1) * (rows + 1) + r
            faces += [(a, b, b + 1), (a, b + 1, a + 1)]
            m = 1 if (r > rows * 0.6 and rng.random() < 0.5) else 0
            fm += [m, m]
    acc.add(verts, faces, [M['rag'], M['ragdark']], face_mats=fm, outward=normal)


def stake(acc, M, surface, x, y, h, k, rng):
    """An iron stake with a crossbar, a spearhead and barbs, a torn rag, and a chain hung on it."""
    z0 = surface.z(x, y) - 0.05
    turn = rotation(rng.uniform(-6, 6), rng.uniform(-6, 6), rng.uniform(-30, 30))
    o = V(x, y, z0)

    def at(p):
        return o + turn @ Vector(p)

    # The shaft: a chamfered square, hammered a little crooked.
    sec = []
    for i in range(8):
        a = math.tau * i / 8 + math.pi / 8
        sec.append((math.cos(a), math.sin(a)))
    levels = [0.0, 0.7, 1.5, 2.3, h - 0.9, h]
    verts = []
    for li, z in enumerate(levels):
        w = 0.09 - 0.02 * z / h
        bend = (rng.uniform(-0.02, 0.02), rng.uniform(-0.02, 0.02)) if 0 < li < len(levels) - 1 else (0, 0)
        verts += [at((c * w + bend[0], s * w + bend[1], z)) for c, s in sec]
    rings = [list(range(i * 8, (i + 1) * 8)) for i in range(len(levels))]
    acc.add(verts, bands(rings), M['iron'], inside=lambda c: at((0, 0, 0)) + turn @ V(0, 0, (c - o).dot(turn @ V(0, 0, 1))))
    # Bands of rusted iron.
    for z in (0.55, h - 1.05):
        verts = []
        for dz, w in ((-0.05, 0.1), (-0.03, 0.115), (0.03, 0.115), (0.05, 0.1)):
            verts += [at((c * w, s * w, z + dz)) for c, s in sec]
        rings = [list(range(i * 8, (i + 1) * 8)) for i in range(4)]
        acc.add(verts, bands(rings), M['rust'], inside=at((0, 0, z)))
    # The spearhead: a leaf of four faces.
    head = [at((0, 0, h - 0.02))]
    for i, (c, s) in enumerate(((1, 0), (0, 1), (-1, 0), (0, -1))):
        w = 0.16 if i % 2 == 0 else 0.06
        head.append(at((c * w, s * w, h + 0.2)))
    head.append(at((0, 0, h + 0.62)))
    acc.add(head, [(0, 1, 2), (0, 2, 3), (0, 3, 4), (0, 4, 1), (5, 2, 1), (5, 3, 2), (5, 4, 3), (5, 1, 4)], M['iron'], inside=at((0, 0, h + 0.2)))
    # Barbs below it.
    for s in (-1, 1):
        tube(acc, M['iron'], [at((s * 0.07, 0, h - 0.45)), at((s * 0.22, 0, h - 0.3)), at((s * 0.28, 0, h - 0.08))], [0.035, 0.022, 0.004], n=3, caps=(True, False))
    # The crossbar and the rag hung from it.
    bar = h - 0.75
    tube(acc, M['iron'], [at((-0.48, 0, bar)), at((0, 0, bar + 0.02)), at((0.48, 0, bar))], [0.035, 0.04, 0.035], n=6)
    for s in (-1, 1):
        head = [at((s * 0.48, 0, bar)), at((s * 0.6, 0, bar + 0.1))]
        tube(acc, M['iron'], head, [0.04, 0.003], n=4, caps=(True, False))
    rag(acc, M, at((-0.42, 0.07, bar - 0.04)), at((0.42, 0.07, bar - 0.04)), rng.uniform(1.1, 1.5), rng)
    if k % 3 == 0:
        skull(acc, M, at((0, -0.02, h + 0.05)), turn @ V(0, -1, 0), rng)
    # A chain: from the crossbar's end down to the ground, then trailing.
    if k % 2 == 0:
        top = at((0.44, 0, bar - 0.04))
        a = rng.uniform(0, math.tau)
        foot = top.copy()
        foot.z = z0 + 0.03
        pts = [top]
        for i in range(1, 6):
            t = i / 6
            pts.append(top.lerp(foot, t) + V(math.cos(a), math.sin(a), 0) * 0.15 * t * t)
        trail = pts[-1]
        for i in range(1, 4):
            q = trail + V(math.cos(a + 0.3 * i), math.sin(a + 0.3 * i), 0) * 0.22 * i
            q.z = surface.z(q.x, q.y) + 0.025
            pts.append(q)
        chain(acc, M['iron'], pts, rng)
    else:
        # Wound round the shaft, its end hanging free.
        pts = []
        turns, z_lo, z_hi = 1.6, 0.9, 1.7
        for i in range(17):
            t = i / 16
            a = math.tau * turns * t
            pts.append(at((math.cos(a) * 0.15, math.sin(a) * 0.15, z_lo + (z_hi - z_lo) * t)))
        end = at((0.17, 0, z_lo))
        pts = [end + V(0.05, 0.05, -0.75), end + V(0.03, 0.02, -0.4)] + pts
        chain(acc, M['iron'], pts, rng)


def bones(acc, M, surface, x, y, rng):
    """A few bones lying where something fell: long bones, a rib cage, a skull."""
    z = surface.z(x, y)
    a0 = rng.uniform(0, math.tau)
    for i in range(rng.randint(2, 4)):
        a = a0 + rng.uniform(-1.2, 1.2)
        L = rng.uniform(0.3, 0.55)
        cx, cy = x + rng.uniform(-0.4, 0.4), y + rng.uniform(-0.4, 0.4)
        d = V(math.cos(a), math.sin(a), 0)
        c = V(cx, cy, surface.z(cx, cy) + 0.03)
        pts = [c - d * L / 2, c - d * L * 0.42, c, c + d * L * 0.42, c + d * L / 2]
        tube(acc, M['bone'], pts, [0.04, 0.03, 0.022, 0.03, 0.04], n=5)
    if rng.random() < 0.6:
        # A rib cage: a spine and curved ribs.
        d = V(math.cos(a0), math.sin(a0), 0)
        side = V(-d.y, d.x, 0)
        c = V(x, y, z + 0.04)
        tube(acc, M['bone'], [c - d * 0.35, c, c + d * 0.35], [0.03, 0.035, 0.03], n=5)
        for i in range(5):
            p = c + d * (-0.24 + 0.12 * i)
            for s in (-1, 1):
                arc = [p, p + side * s * 0.1 + V(0, 0, 0.1), p + side * s * 0.2 + V(0, 0, 0.12) - d * 0.03, p + side * s * 0.25 + V(0, 0, 0.03) - d * 0.06]
                tube(acc, M['bone'], arc, [0.018, 0.016, 0.014, 0.01], n=4)
    if rng.random() < 0.7:
        px, py = x + rng.uniform(-0.5, 0.5), y + rng.uniform(-0.5, 0.5)
        skull(acc, M, (px, py, surface.z(px, py) + 0.08), V(rng.uniform(-1, 1), rng.uniform(-1, 1), 0.2), rng, 0.9)


def shield(acc, M, surface, x, y, rng):
    """A broken Orc shield lying tipped on the ground: a round face of hide with a wedge torn out, an
    iron rim and a spiked boss."""
    n = 14
    gap = rng.randrange(n)
    r = rng.uniform(0.38, 0.48)
    z = surface.z(x, y)
    turn = rotation(rng.uniform(-14, 14), rng.uniform(-14, 14), rng.uniform(0, 360))
    o = V(x, y, z + 0.08)
    pts = []
    for i in range(n):
        if i in (gap, (gap + 1) % n):
            k = rng.uniform(0.35, 0.6)  # torn in
        else:
            k = rng.uniform(0.97, 1.03)
        a = math.tau * i / n
        pts.append((math.cos(a) * r * k, math.sin(a) * r * k))
    verts = [o + turn @ V(px, py, -0.03) for px, py in pts] + [o + turn @ V(px * 0.93, py * 0.93, 0.0) for px, py in pts] + [o + turn @ V(px * 0.45, py * 0.45, 0.04) for px, py in pts] + [o + turn @ V(0, 0, 0.06)]
    rings = [list(range(i * n, (i + 1) * n)) for i in range(3)]
    faces = triangulate_quads(bands(rings))
    fm = [0] * (2 * n) + [1] * (2 * n)
    faces += [(rings[2][i], rings[2][(i + 1) % n], 3 * n) for i in range(n)]
    fm += [1] * n
    faces.append(tuple(reversed(rings[0])))
    fm.append(1)
    acc.add(verts, faces, [M['rust'], M['hide']], face_mats=fm, inside=o - turn @ V(0, 0, 0.1))
    tube(acc, M['iron'], [o + turn @ V(0, 0, 0.03), o + turn @ V(0, 0, 0.1), o + turn @ V(0, 0, 0.22)], [0.09, 0.07, 0.004], n=6, caps=(True, False))


def helm(acc, M, surface, x, y, rng):
    """An Orc helm fallen on its side: a dome with a brim, a nose guard and a spike."""
    z = surface.z(x, y)
    n = 10
    turn = rotation(rng.uniform(60, 100), rng.uniform(-20, 20), rng.uniform(0, 360))
    o = V(x, y, z + 0.13)
    prof = [(0.17, -0.02), (0.16, 0.0), (0.15, 0.07), (0.12, 0.13), (0.07, 0.17)]
    verts = []
    for r_, h_ in prof:
        verts += [o + turn @ V(math.cos(math.tau * i / n) * r_, math.sin(math.tau * i / n) * r_, h_) for i in range(n)]
    verts.append(o + turn @ V(0, 0, 0.19))
    rings = [list(range(i * n, (i + 1) * n)) for i in range(len(prof))]
    faces = triangulate_quads(bands(rings)) + [(rings[-1][i], rings[-1][(i + 1) % n], len(verts) - 1) for i in range(n)]
    acc.add(verts, faces, M['iron'], inside=o + turn @ V(0, 0, 0.05))
    tube(acc, M['iron'], [o + turn @ V(0, 0, 0.18), o + turn @ V(0, 0.02, 0.3)], [0.03, 0.003], n=4, caps=(True, False))
    tube(acc, M['rust'], [o + turn @ V(0.16, 0, 0.06), o + turn @ V(0.2, 0, -0.08)], [0.02, 0.015], n=4)


def broken_spear(acc, M, surface, x, y, rng):
    a = rng.uniform(0, math.tau)
    d = V(math.cos(a), math.sin(a), 0)
    L = rng.uniform(0.6, 1.1)
    p = V(x, y, surface.z(x, y) + 0.03)
    q = p + d * L
    q.z = surface.z(q.x, q.y) + 0.03
    tube(acc, M['haft'], [p, p.lerp(q, 0.5), q], [0.025, 0.024, 0.022], n=5)
    side = V(-d.y, d.x, 0)
    tip = q + d * 0.3
    verts = [q, q + d * 0.1 + side * 0.06 + V(0, 0, 0.01), tip, q + d * 0.1 - side * 0.06 + V(0, 0, 0.01), q + d * 0.12 + V(0, 0, 0.03)]
    acc.add(verts, [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], M['iron'], outward=V(0, 0, 1))


def debris(acc, M, surface, layout):
    """Bones and broken Orc gear beyond the court, and stones scattered everywhere off the board."""
    rng = random.Random(91)
    placed = tries = 0
    while placed < 22 and tries < 4000:
        tries += 1
        x, y = rng.uniform(-18, 18), rng.uniform(-16, 16)
        where = zone(x, y)
        if where == 'court' or on_board_or_bench(x, y) or channel(x, y) > 0.08 or not layout.free(x, y, 0.8):
            continue
        layout.take(x, y, 0.8)
        kind = placed % 5
        if kind in (0, 3):
            bones(acc, M, surface, x, y, rng)
        elif kind == 1:
            shield(acc, M, surface, x, y, rng)
            broken_spear(acc, M, surface, x + 0.5, y + 0.3, rng)
        elif kind == 2:
            helm(acc, M, surface, x, y, rng)
            bones(acc, M, surface, x + 0.4, y - 0.3, rng)
        else:
            broken_spear(acc, M, surface, x, y, rng)
            broken_spear(acc, M, surface, x + 0.3, y + 0.4, rng)
        placed += 1
    # Stones: small in the court, bigger beyond.
    placed = tries = 0
    while placed < 170 and tries < 8000:
        tries += 1
        x, y = rng.uniform(-26, 26), rng.uniform(-24, 24)
        if on_board_or_bench(x, y) or not layout.free(x, y, 0.2) or channel(x, y) > 0.05:
            continue
        where = zone(x, y)
        s = rng.uniform(0.05, 0.11) if where == 'court' else rng.uniform(0.1, 0.28 if where == 'low' else 0.5)
        z = surface.z(x, y)
        big = s > 0.25
        angular(acc, rng.choice(M['rock']), (x, y, z + s * 0.25), (s * 1.2, s, s * 0.65), rng, points=16 if big else 10)
        if big and rng.random() < 0.3:
            drift(acc, M, surface, x - WIND.x * s * 1.1, y - WIND.y * s * 1.1, WIND, s * 0.7, s * 1.6, s * 0.4, rng)
        placed += 1
    # Ash drifted along the floor's ragged edge.
    placed = tries = 0
    while placed < 14 and tries < 3000:
        tries += 1
        x, y = rng.uniform(-15, 15), rng.uniform(-15, 15)
        d = box_distance(x, y, (10.6, 11.2))
        if d <= 0.3 or d > 3.5 or channel(x, y) > 0.05 or not layout.free(x, y, 0.6):
            continue
        layout.take(x, y, 0.4)
        inward = Vector((-x, -y)).normalized()
        drift(acc, M, surface, x, y, inward, rng.uniform(0.4, 0.7), rng.uniform(1.0, 1.8), rng.uniform(0.08, 0.18), rng)
        placed += 1


def stakes(acc, M, surface, layout):
    rng = random.Random(51)
    for k, (x, y) in enumerate([(-12.0, 11.8), (12.0, 11.8), (-12.0, -11.8), (12.0, -11.8), (-12.4, 1.0), (-5.0, -12.6), (5.5, -12.6), (-6, 12.4)]):
        layout.take(x, y, 0.9)
        stake(acc, M, surface, x, y, rng.uniform(3.2, 4.2), k, rng)
        scree(acc, M, surface, x, y, 0.9, 6, 0.08, rng)
        bones(acc, M, surface, x + rng.uniform(-0.6, 0.6), y + rng.uniform(-0.6, 0.6), rng) if k % 2 else None


# Far off: Mount Doom, Barad-dûr and the mountains round ----------------------------------------


def lathe(acc, centre, profile, n, mats, rng, jitter=0.0, phase=0.0):
    """A shape turned about the upright through `centre`: `profile` is (radius, height, material
    index) per ring, the material for the band above it; the top is capped."""
    verts = []
    for r, z, _ in profile:
        for i in range(n):
            a = phase + math.tau * i / n
            k = r * (1 + rng.uniform(-jitter, jitter))
            verts.append(centre + V(math.cos(a) * k, math.sin(a) * k, z))
    rings = [list(range(i * n, (i + 1) * n)) for i in range(len(profile))]
    faces, fm = [], []
    for k in range(len(rings) - 1):
        for i in range(n):
            j = (i + 1) % n
            faces.append((rings[k][i], rings[k][j], rings[k + 1][j], rings[k + 1][i]))
            fm.append(profile[k][2])
    faces.append(tuple(rings[-1]))
    fm.append(profile[-1][2])
    acc.add(verts, faces, mats, face_mats=fm, inside=lambda c: V(centre.x, centre.y, c.z - 0.3))


def doom(acc, M, rng):
    """Orodruin: a faceted cone ridged with gullies, a jagged crater rim round a pool of fire, flows of
    fire down its flanks, the glow of Sammath Naur and smoke rising."""
    cx, cy = -70.0, 55.0
    z0 = height(cx, cy) - 2
    R, H, n, levels = 34.0, 44.0, 44, 14
    ridge = [rng.uniform(0, 6.3) for _ in range(3)]

    def g(a):
        return 1 + 0.07 * math.sin(5 * a + ridge[0]) + 0.05 * math.sin(9 * a + ridge[1]) + 0.03 * math.sin(17 * a + ridge[2])

    verts = []
    for li in range(levels + 1):
        t = li / levels
        r = R * (1 - t) ** 1.25 + 5.5 * t
        for i in range(n):
            a = math.tau * i / n
            k = r * g(a) * (1 + rng.uniform(-0.03, 0.03)) if li < levels else r * (1 + rng.uniform(-0.06, 0.06))
            z = z0 + H * t + (rng.uniform(-1.2, 1.2) if li == levels else rng.uniform(-0.4, 0.4) * (li > 0))
            verts.append(V(cx + math.cos(a) * k, cy + math.sin(a) * k, z))
    # The crater: an inner wall down to the fire.
    for r, dz in ((4.4, -2.4), (3.4, -3.4)):
        verts += [V(cx + math.cos(math.tau * i / n) * r, cy + math.sin(math.tau * i / n) * r, z0 + H + dz) for i in range(n)]
    verts.append(V(cx, cy, z0 + H - 3.5))
    rings = [list(range(i * n, (i + 1) * n)) for i in range(levels + 3)]
    cone, cone_fm, crater, crater_fm = [], [], [], []
    for k in range(len(rings) - 1):
        for i in range(n):
            j = (i + 1) % n
            q = (rings[k][i], rings[k][j], rings[k + 1][j], rings[k + 1][i])
            if k >= levels:
                crater += [(q[0], q[1], q[2]), (q[0], q[2], q[3])]
                crater_fm += [2 if k == levels else 3] * 2
                continue
            gully = math.sin(5 * math.tau * (i + 0.5) / n + ridge[0]) < -0.6
            m = 2 if gully else (1 if k > levels * 0.55 and rng.random() < 0.6 else 0)
            cone += [(q[0], q[1], q[2]), (q[0], q[2], q[3])]
            cone_fm += [m, m]
    last = rings[-1]
    crater += [(last[i], last[(i + 1) % n], len(verts) - 1) for i in range(n)]
    crater_fm += [3] * n
    acc_doom = Acc('doom')
    mats = [M['doom'], M['doomash'], M['cinder'], M['lava']]
    base = acc_doom.add(verts, cone, mats, face_mats=cone_fm, inside=lambda c: V(cx, cy, c.z - 6))
    acc_doom.add_faces(base, crater, mats, face_mats=crater_fm, outward=V(0, 0, 1))
    tree = BVHTree.FromPolygons(acc_doom.verts, acc_doom.faces)

    def on_cone(x, y, lift):
        hit = tree.ray_cast(V(x, y, z0 + H + 20), V(0, 0, -1), 200)
        return V(x, y, (hit[0].z if hit[0] is not None else z0) + lift)

    def flow(start_a, start_r, end_r, width, steps, ph):
        """A flow of fire down the flank: ragged, swelling and narrowing, crusted at its edges and
        hottest near its source. Returns its middle line."""
        pts = []
        for i in range(steps + 1):
            t = i / steps
            r = start_r + (end_r - start_r) * t
            aa = start_a + 0.08 * math.sin(t * 7 + ph) * (0.3 + t) + rng.uniform(-0.006, 0.006)
            w = width * (0.55 + 0.9 * t) * (0.65 + 0.7 * vnoise(t * 9, ph, 3))
            pts.append((cx + math.cos(aa) * r, cy + math.sin(aa) * r, w))
        fv = []
        across = (-1.0, -0.6, -0.2, 0.2, 0.6, 1.0)
        for i, (x, y, w) in enumerate(pts):
            j0, j1 = max(i - 1, 0), min(i + 1, steps)
            dx, dy = pts[j1][0] - pts[j0][0], pts[j1][1] - pts[j0][1]
            ln = math.hypot(dx, dy)
            sx, sy = -dy / ln, dx / ln
            for s in across:
                k = s * (1 + rng.uniform(-0.18, 0.18) * (abs(s) == 1.0))
                fv.append(on_cone(x + sx * w * k, y + sy * w * k, 0.25 if abs(s) == 1.0 else 0.4))
        m = len(across)
        ff, ffm = [], []
        for i in range(steps):
            t = i / steps
            for s in range(m - 1):
                a_, b_ = i * m + s, (i + 1) * m + s
                ff += [(a_, b_, b_ + 1), (a_, b_ + 1, a_ + 1)]
                if s in (0, m - 2):
                    mat = 2  # crusted edge
                elif s == 2 and t < 0.6 and vnoise(t * 6, ph, 4) > 0.45:
                    mat = 1
                else:
                    mat = 0 if vnoise(t * 14 + s, ph, 5) > 0.22 else 3
                ffm += [mat, mat]
        acc_doom.add(fv, ff, [M['lava'], M['lavahot'], M['crustwarm'], M['crust']], face_mats=ffm, outward=V(0, 0, 1))
        return pts

    # Flows of fire meandering down from the rim, one from Sammath Naur, some splitting in two.
    for k in range(5):
        a = math.radians(-75 + k * 24 + rng.uniform(-6, 6))
        ph = rng.uniform(0, 6)
        start_r = 6.0 if k != 2 else 16.0
        line = flow(a, start_r, 31, 0.9, 40, ph)
        if k % 2 == 0:
            x, y, _ = line[18]
            branch_a = math.atan2(y - cy, x - cx) + rng.choice((-1, 1)) * 0.05
            flow(branch_a, math.hypot(x - cx, y - cy), 30, 0.6, 20, ph + 2)
    # Sammath Naur: a dark mouth on the near flank, the fire inside it.
    a = math.radians(-27)
    door = on_cone(cx + math.cos(a) * 15.2, cy + math.sin(a) * 15.2, 0.0)
    out = V(math.cos(a), math.sin(a), 0)
    side = V(-out.y, out.x, 0)
    mouth = [door + side * 1.6 + V(0, 0, -0.3), door + side * 1.1 + V(0, 0, 1.6), door + V(0, 0, 2.3), door - side * 1.1 + V(0, 0, 1.6), door - side * 1.6 + V(0, 0, -0.3)]
    rim = [p + out * 0.6 + (p - door - V(0, 0, 0.8)).normalized() * 0.7 for p in mouth]
    fire = [door + (p - door) * 0.6 + out * 0.15 + V(0, 0, -0.2) for p in mouth]
    base = acc_doom.add_verts(rim + mouth + fire)
    acc_doom.add_faces(base, bands([[0, 1, 2, 3, 4], [5, 6, 7, 8, 9]], closed=False), M['char'], outward=out)
    acc_doom.add_faces(base, bands([[5, 6, 7, 8, 9], [10, 11, 12, 13, 14]], closed=False), M['cinder'], outward=out)
    acc_doom.add_faces(base, [(10, 11, 12, 13, 14)], M['eye'], outward=out)
    # Smoke rising and drifting east.
    for i in range(7):
        t = i / 6
        c = V(cx + 4 + t * 26, cy - 2 + t * 6, z0 + H + 4 + t * 22)
        s = 5 + t * 9
        lump(acc_doom, M['smoke'], c, (s * 1.3, s, s * 0.55), rng, rough=0.18, sub=1)
    acc.add(acc_doom.verts, acc_doom.faces, acc_doom.mats, face_mats=acc_doom.fm)


def tower(acc, M, rng):
    """Barad-dûr: on a rocky mound, a buttressed foot, a shaft rising in tiers with spiked ledges, a
    crown of pinnacles, two horns and the Eye between them."""
    bx, by = 34.0, 92.0
    z = height(bx, by) - 1
    o = V(bx, by, z)
    T, R = M['tower'], M['towertrim']
    mats = [T, R]
    lump(acc, M['rock'][2], o + V(0, 0, -2), (17, 15, 7), rng, rough=0.15, sub=1)
    profile = [
        (10.0, -1, 0), (8.6, 6, 1), (9.0, 6.6, 1), (7.4, 7.4, 0), (6.6, 15, 1), (7.2, 15.6, 1), (5.8, 16.4, 0),
        (5.2, 26, 1), (5.8, 26.6, 1), (4.7, 27.4, 0), (4.2, 36, 1), (4.8, 36.6, 1), (3.9, 37.4, 0),
        (3.5, 45, 1), (4.4, 45.8, 1), (4.6, 47, 0), (3.6, 49, 0), (3.2, 50, 1), (2.6, 53, 0), (2.2, 53.4, 0),
    ]
    lathe(acc, o, profile, 16, mats, rng, jitter=0.015, phase=math.pi / 16)
    # Buttresses: six fins leaning on the foot.
    for k in range(6):
        a = math.tau * k / 6 + math.pi / 6
        d, s = V(math.cos(a), math.sin(a), 0), V(-math.sin(a), math.cos(a), 0)
        for lo, hi, r0, r1, w in ((-1, 10, 12.5, 9.6, 0.7), (10, 20, 9.6, 7.4, 0.55), (20, 28, 7.4, 5.6, 0.45)):
            pts = [o + d * r0 + s * w + V(0, 0, lo), o + d * r0 - s * w + V(0, 0, lo), o + d * 5 - s * w + V(0, 0, lo), o + d * 5 + s * w + V(0, 0, lo),
                   o + d * r1 + s * w * 0.8 + V(0, 0, hi), o + d * r1 - s * w * 0.8 + V(0, 0, hi), o + d * 4 - s * w * 0.8 + V(0, 0, hi + 1.2), o + d * 4 + s * w * 0.8 + V(0, 0, hi + 1.2)]
            faces = [(0, 1, 5, 4), (1, 2, 6, 5), (3, 0, 4, 7), (4, 5, 6, 7)]
            acc.add(pts, triangulate_quads(faces), T if lo < 20 else R, inside=o + d * 4 + V(0, 0, (lo + hi) / 2))
    # Spikes round each ledge.
    for zz, rr, count, size in ((6.6, 9.2, 16, 1.6), (15.6, 7.4, 16, 1.4), (26.6, 6.0, 14, 1.3), (36.6, 5.0, 12, 1.2), (45.8, 4.6, 12, 1.6)):
        for i in range(count):
            a = math.tau * (i + 0.5) / count
            d = V(math.cos(a), math.sin(a), 0)
            base = o + d * rr + V(0, 0, zz)
            tube(acc, R, [base, base + d * size * 0.3 + V(0, 0, size * 0.6), base + d * size * 0.55 + V(0, 0, size * 1.4)], [0.35, 0.22, 0.01], n=4, caps=(False, False))
    # A crown of pinnacles.
    for i in range(10):
        a = math.tau * i / 10
        d = V(math.cos(a), math.sin(a), 0)
        base = o + d * 4.0 + V(0, 0, 47)
        lathe(acc, base, [(0.55, 0, 0), (0.45, 2.8, 1), (0.6, 3.1, 0), (0.05, 5.4 + rng.uniform(0, 1.5), 0)], 6, mats, rng)
    # The horns, curving up and out, and the Eye between them.
    top = o + V(0, 0, 53.4)
    for s in (-1, 1):
        pts = [top + V(s * 1.4, 0, -0.5), top + V(s * 2.4, 0, 3), top + V(s * 3.0, -0.3, 6.5), top + V(s * 2.7, -0.6, 9.5), top + V(s * 1.8, -0.9, 12)]
        tube(acc, R, pts, [1.0, 0.85, 0.6, 0.35, 0.02], n=6, caps=(False, False))
    eye = top + V(0, -0.6, 4.5)
    n = 12
    verts = [eye + V(math.cos(math.tau * i / n) * 1.5, -0.25 * (1 - abs(math.sin(math.tau * i / n))), math.sin(math.tau * i / n) * 0.8) for i in range(n)]
    verts.append(eye + V(0, -0.7, 0))
    acc.add(verts, [(i, (i + 1) % n, n) for i in range(n)], M['eye'], inside=eye + V(0, 1, 0))
    # A ragged corona of flame round it.
    for i in range(14):
        t = math.tau * (i + 0.5) / 14
        d = V(math.cos(t) * 1.5, 0, math.sin(t) * 0.8)
        length = rng.uniform(0.5, 1.2)
        root = eye + d * 0.95 + V(0, -0.15, 0)
        side = V(-math.sin(t), 0, math.cos(t)) * 0.22
        acc.add([root + side, root + d.normalized() * length + V(0, -0.05, 0), root - side], [(0, 1, 2)], M['eye'], outward=V(0, -1, 0))
    slit = [eye + V(0, -0.75, 0.75), eye + V(0.16, -0.78, 0), eye + V(0, -0.75, -0.75), eye + V(-0.16, -0.78, 0)]
    acc.add(slit, [(0, 1, 2, 3)], M['char'], outward=V(0, -1, 0))


def mountain(acc, M, base, radius, h, rng, n=16):
    rings = [(0.0, 1.0), (0.2, 0.82), (0.42, 0.6), (0.62, 0.42), (0.8, 0.24)]
    verts = []
    for t, r in rings:
        for i in range(n):
            a = math.tau * i / n + rng.uniform(-0.12, 0.12)
            k = r * rng.uniform(0.78, 1.18)
            verts.append(base + V(math.cos(a) * radius * k, math.sin(a) * radius * k, h * t * rng.uniform(0.9, 1.1)))
    verts.append(base + V(rng.uniform(-0.1, 0.1) * radius, rng.uniform(-0.1, 0.1) * radius, h))
    rr = [list(range(i * n, (i + 1) * n)) for i in range(len(rings))]
    faces = triangulate_quads(bands(rr)) + [(rr[-1][i], rr[-1][(i + 1) % n], len(verts) - 1) for i in range(n)]
    fm = [1 if (f[0] // n >= 3 and rng.random() < 0.5) else 0 for f in faces]
    acc.add(verts, faces, [M['doom'], M['doomash']], face_mats=fm, inside=base + V(0, 0, h * 0.2))


def distance(acc, M):
    rng = random.Random(61)
    doom(acc, M, rng)
    tower(acc, M, rng)
    bx = 34  # Barad-dûr, which the ranges leave room behind
    for k in range(14):
        a = rng.uniform(0, math.tau)
        r = rng.uniform(85, 120)
        x, y = math.cos(a) * r, math.sin(a) * r
        if abs(x - bx) < 25 and y > 60:
            continue
        mountain(acc, M, V(x, y, height(x, y) - 2), rng.uniform(22, 32), rng.uniform(18, 34), rng)
    # Foothills nearer in, low under the fog.
    placed = 0
    while placed < 10:
        a = rng.uniform(0, math.tau)
        r = rng.uniform(58, 78)
        x, y = math.cos(a) * r, math.sin(a) * r
        if (x + 70) ** 2 + (y - 55) ** 2 < 40 ** 2 or (abs(x - bx) < 22 and y > 50):
            continue
        mountain(acc, M, V(x, y, height(x, y) - 1.5), rng.uniform(10, 16), rng.uniform(7, 13), rng, n=12)
        placed += 1


# Checks and the build ----------------------------------------------------------------------------


def check_room(accs):
    """Nothing tall in the court or the band (arena.py, COURT and LOW_BAND)."""
    worst = {'court': 0.0, 'low': 0.0}
    for acc in accs:
        for p in acc.verts:
            where = zone(p.x, p.y)
            if where in worst and p.z > worst[where]:
                worst[where] = p.z
    print(f'ROOM {NAME}: highest in the court {worst["court"]:.2f} (limit 0.3), in the band {worst["low"]:.2f} (limit 1.2)')
    if worst['court'] > 0.3 or worst['low'] > 1.2:
        raise RuntimeError(f'{NAME}: something stands too tall round the board')


def build():
    reset()
    M = materials()
    layout = Layout()
    accs = {k: Acc(k) for k in ('floor', 'ground', 'lava', 'cracks', 'rocks', 'marks', 'far')}
    floor(accs['floor'], M)
    ground(accs['ground'], M)
    surface = Surface([accs['floor'], accs['ground']])
    plates = rivers(accs['lava'], M)
    fissures(accs['cracks'], M, surface)
    stakes(accs['marks'], M, surface, layout)
    rubble(accs['rocks'], M, surface, layout)
    spurs(accs['rocks'], M, surface, layout)
    debris(accs['marks'], M, surface, layout)
    distance(accs['far'], M)
    check_room(accs.values())
    total = 0
    for acc in accs.values():
        t = acc.triangles()
        total += t
        print(f'PART {acc.name}: {t} triangles')
        acc.emit()
    print(f'PARTS total {total} triangles (and the hex frames), {plates} crust plates')


if __name__ == '__main__':
    build()
    finish_arena(NAME, CEILING, samples=24)
