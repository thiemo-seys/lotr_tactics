"""Mordor study, design 3, Sculpted (README.md, The tiers): the slopes of Orodruin at about
500,000 triangles, the first tier to leave the flat-shaded look.

The same arena as ../arenas/mordor.py, in the same places: the board on a floor of cracked black
basalt slabs, two rivers of fire (the far side and the right), glowing cracks, spurs of black rock,
Orc iron stakes with rags, Mount Doom burning off to the left and Barad-dur far behind with its Eye,
and mountain ranges round. What changes is how it is made:

- the ground, ash, lava and mountains are smooth-shaded, on a fine grid that coarsens with distance
  (rings of quads round the floor, each a little bigger than the last), so they hold soft rolling
  forms: multi-octave relief, wind-cut ash dunes with ripples, drifts of ash over the floor's edge;
- the rivers of fire swell, carry plates of cooling crust split by bright seams, and run between
  smooth lips of cooled rock with glowing seams of their own;
- the spurs are eroded stone, smooth-shaded but with hard edges where they fracture: arrises,
  ledges of strata and broken tops, with scree at their feet;
- what was made stays flat-shaded with crisp bevels: the slabs (worn, chipped, rounded tops, some
  split through by cracks that glow from below), the mortar, the stakes and Barad-dur;
- beyond the band lie bones, skulls, broken Orc blades, spears, shields and helms.

The board and the court stay calm: level slabs, the cracks' glow kept to thin seams, nothing above a
pebble.
"""

import math
import os
import random
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
import bpy  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402

from arena import FLOOR_TOP, Layout, box_distance, hex_centres, hex_frame, in_hex, on_board_or_bench, smooth, zone  # noqa: E402
from hd import finish_hd  # noqa: E402
from kit import V, icosphere, material, part, reset  # noqa: E402

CEILING = 500000
FLOOR = (12.0, 12.0)
HOLE = (9.2, 10.2)  # the ground leaves out what the slabs' bed covers
LAVA_Z = -0.75
BED_Z = FLOOR_TOP - 0.13


# Noise ------------------------------------------------------------------------------------------


class Noise:
    """Smooth deterministic 2D noise: octaves of products of sines along turned axes."""

    def __init__(self, seed, octaves=4, freq=0.1, lacunarity=2.07, gain=0.5):
        r = random.Random(seed)
        self.terms = []
        a, f, total = 1.0, freq, 0.0
        for _ in range(octaves):
            th = r.uniform(0, math.pi)
            self.terms.append((a, f, math.cos(th), math.sin(th), r.uniform(0, math.tau), r.uniform(0, math.tau), r.uniform(0.8, 1.25)))
            total += a
            a *= gain
            f *= lacunarity
        self.norm = 1.6 / total

    def __call__(self, x, y):
        s = 0.0
        for a, f, c, sn, p, q, k in self.terms:
            u, v = x * c + y * sn, -x * sn + y * c
            s += a * math.sin(u * f + p) * math.sin(v * f * k + q)
        return s * self.norm


RELIEF = Noise(3, octaves=5, freq=0.07)
WARP = Noise(5, octaves=2, freq=0.05)
FINE = Noise(7, octaves=3, freq=0.6)
MEANDER = Noise(13, octaves=2, freq=0.09)
PATCH = Noise(17, octaves=3, freq=0.12)


# The lie of the land ------------------------------------------------------------------------------


def river(x, y):
    """How far (x, y) is from the middle of the nearer river of fire, over its half-width: 0 in the
    middle, 1 at the foot of its banks."""
    far = abs(y - far_centre(x)) / 2.6
    right = abs(x - right_centre(y)) / 2.0
    # The right river dies away towards the near side, as today's does.
    right += 3 * (1 - smooth((y + 30) / 6))
    return min(far, right)


def channel(x, y):
    """1 in a river of fire, 0 out of it, as today's arena has it."""
    return 1 - smooth(river(x, y))


def dunes(x, y):
    """Wind-cut ridges of ash, gentle to windward and steep to lee, with ripples on them."""
    u = x * 0.83 + y * 0.56 + 6 * WARP(x, y)
    s = math.sin(u * 0.42)
    ridge = ((s + 1) / 2) ** 2.2
    ripple = 0.035 * math.sin(u * 3.3 + 2 * WARP(y, x)) * (0.4 + ridge)
    return 0.45 * ridge + ripple


def lip(t):
    """The rounded lip of cooled rock along a river's bank, at `t` from river()."""
    return 0.22 * math.exp(-(((t - 0.66) / 0.13) ** 2))


def height(x, y):
    d = box_distance(x, y, FLOOR)
    rough = RELIEF(x, y)
    near = smooth(d / 5)
    base = FLOOR_TOP - 0.1 + 0.015 * FINE(x, y)
    base += near * (0.3 + max(0.7 * rough, -0.32) + dunes(x, y) * smooth((d - 1) / 6))
    base += smooth((d - 14) / 25) * (3.5 + 2.5 * RELIEF(x * 0.4 + 40, y * 0.4))
    t = river(x, y)
    ch = 1 - smooth(t)
    z = base - ch * (base - LAVA_Z + 1.0)
    if t < 1.2:
        z += lip(t) * min(1.0, near * 3 + 0.4)
    return z


def lava_z(x, y):
    """The swelling surface of the fire: higher in the middle of a river, rolling slowly."""
    t = river(x, y)
    return LAVA_Z + 0.04 + 0.09 * smooth(1 - t / 0.5) + 0.035 * FINE(x * 0.35, y * 0.35)


def far_centre(x):
    """The middle of the far river at x."""
    return 17.5 + 2.5 * math.sin(x * 0.12) + 0.9 * MEANDER(x, 3.0)


def right_centre(y):
    """The middle of the right river at y."""
    return 17.0 + 1.8 * math.sin(y * 0.15 + 1) + 0.7 * MEANDER(5.0, y)


# Helpers ---------------------------------------------------------------------------------------


def tris_so_far():
    total = 0
    for o in bpy.context.scene.objects:
        if o.type == 'MESH':
            total += sum(len(p.vertices) - 2 for p in o.data.polygons)
    return total


REPORT = []


def checkpoint(label):
    total = tris_so_far()
    done = sum(n for _, n in REPORT)
    REPORT.append((label, total - done))
    print(f'PART {label}: {total - done} triangles (total {total})')


def rot(yaw=0.0, tx=0.0, ty=0.0):
    return Matrix.Rotation(math.radians(yaw), 3, 'Z') @ Matrix.Rotation(math.radians(ty), 3, 'Y') @ Matrix.Rotation(math.radians(tx), 3, 'X')


def grid_faces(rows, cols, closed=False, offset=0):
    """Quads between `rows` rings of `cols` points."""
    faces = []
    for r in range(rows - 1):
        for i in range(cols if closed else cols - 1):
            j = (i + 1) % cols
            a, b = offset + r * cols + i, offset + r * cols + j
            faces.append((a, b, b + cols, a + cols))
    return faces


def tube(name, points, radii, mat, n=6, caps=True, twist=0.0):
    """A smooth tube through `points`, `radii` wide at each; closed at both ends by a point."""
    verts, faces = [], []
    pts = [Vector(p) for p in points]
    for k, (p, r) in enumerate(zip(pts, radii)):
        d = (pts[min(k + 1, len(pts) - 1)] - pts[max(k - 1, 0)]).normalized()
        u = d.cross(V(0, 0, 1))
        if u.length < 1e-4:
            u = d.cross(V(1, 0, 0))
        u.normalize()
        v = d.cross(u)
        for i in range(n):
            a = math.tau * i / n + twist
            verts.append(p + (u * math.cos(a) + v * math.sin(a)) * r)
    faces = grid_faces(len(pts), n, closed=True)
    if caps:
        d0 = (pts[1] - pts[0]).normalized()
        d1 = (pts[-1] - pts[-2]).normalized()
        verts.append(pts[0] - d0 * radii[0] * 0.6)
        verts.append(pts[-1] + d1 * radii[-1] * 0.6)
        s, e = len(verts) - 2, len(verts) - 1
        last = (len(pts) - 1) * n
        faces += [(i, (i + 1) % n, s) for i in range(n)]
        faces += [(last + i, last + (i + 1) % n, e) for i in range(n)]

    def inside(c):
        best = min(range(len(pts)), key=lambda k: (pts[k] - c).length)
        return pts[best]

    return part(name, verts, faces, mat, inside=inside)


def lump(name, centre, radii, mat, seed, rough=0.15, sub=1, yaw=None, flat_bottom=None):
    """A rough stone: an icosphere pushed about, its bottom flattened at `flat_bottom` if given."""
    jitter = random.Random(seed)
    unit, faces = icosphere(sub)
    rx, ry, rz = radii
    turn = rot(jitter.uniform(0, 360) if yaw is None else yaw, jitter.uniform(-15, 15), jitter.uniform(-15, 15))
    centre = Vector(centre)
    verts = []
    for p in unit:
        k = 1 + jitter.uniform(-rough, rough)
        q = centre + turn @ V(p.x * rx * k, p.y * ry * k, p.z * rz * k)
        if flat_bottom is not None:
            q.z = max(q.z, flat_bottom)
        verts.append(q)
    return part(name, verts, faces, mat, inside=centre)


# Materials -------------------------------------------------------------------------------------


def materials():
    return {
        'slabs': [material(f'slab{i}', c, roughness=0.9) for i, c in enumerate((0x3E3532, 0x4A3F3A, 0x352E2B, 0x443935))],
        'mortar': material('mortar', 0x1C1715, roughness=1.0),
        # Ash in five shades, mid, pale, dark and the two between, so patches shade into each other.
        'ash': [material(f'ash{i}', c, roughness=1.0) for i, c in enumerate((0x3A302C, 0x4A3D36, 0x2B2421, 0x332A27, 0x42372F))],
        'scorch': material('scorch', 0x5A2A18, roughness=1.0),
        'scorch1': material('scorch1', 0x46291E, roughness=1.0),
        'bank': material('bank', 0x262020, roughness=0.85),
        'seam': material('seam', 0xC8380C, roughness=0.8, emission=0xFF4A0A, emission_strength=1.8),
        'rock': [material(f'rock{i}', c, roughness=0.9) for i, c in enumerate((0x2C2624, 0x3A322E, 0x241F1D))],
        'lava': material('lava', 0xFF5A14, roughness=0.6, emission=0xFF4A0A, emission_strength=3.0),
        'crust': material('crust', 0x2E1A14, roughness=0.9, emission=0xA02808, emission_strength=0.35),
        'crack': material('crack', 0xE0460E, roughness=0.8, emission=0xFF5010, emission_strength=2.2),
        # The cracks in the court, dimmer, so they never compete with the board.
        'ember': material('ember', 0x7A2A0C, roughness=0.8, emission=0xE0400A, emission_strength=0.75),
        'iron': material('iron', 0x2B2725, roughness=0.6, metallic=0.15),
        'rag': material('rag', 0x5A1E16, roughness=1.0),
        'bone': material('bone', 0x7A6C5C, roughness=0.9),
        'wood': material('wood', 0x3A2A20, roughness=0.95),
        'eye': material('eye', 0xFF8A2A, roughness=0.5, emission=0xFF7A1A, emission_strength=5.0),
        'doom': material('doom', 0x2E2522, roughness=1.0),
        'tower': material('tower', 0x1E1A19, roughness=0.8),
        'smoke': material('smoke', 0x2A201D, roughness=1.0),
    }


SMOOTH = {
    'ash0', 'ash1', 'ash2', 'ash3', 'ash4', 'scorch', 'scorch1', 'bank', 'seam', 'lava', 'crust',
    'rock0', 'rock1', 'rock2', 'rag', 'bone', 'doom', 'smoke',
}


# The ground and the fire -----------------------------------------------------------------------


def ring_points(a, b, count):
    """`count` points round the rectangle of half-sizes a and b, counter-clockwise, corners kept."""
    nb = round(count * b / (2 * (a + b)))
    na = count // 2 - nb
    pts = []
    for k in range(nb):  # right side, going up
        pts.append((a, -b + 2 * b * k / nb))
    for k in range(na):  # top, going left
        pts.append((a - 2 * a * k / na, b))
    for k in range(nb):  # left, going down
        pts.append((-a, b - 2 * b * k / nb))
    for k in range(na):  # bottom, going right
        pts.append((-a + 2 * a * k / na, -b))
    return pts


def terrain(M, count=512, outer=93.0):
    """The ash-wastes on rings of quads round the floor, each ring a little bigger than the last, so
    cells are about 0.16 across at the floor's edge and grow with distance; and the fire in the
    rivers on the same grid."""
    a0, b0 = HOLE
    base = ring_points(a0, b0, count)
    count = len(base)
    grow = 1 + 4 * (a0 + b0) / (count * b0)
    rings = math.ceil(math.log(outer / a0) / math.log(grow))
    xy, zs, lz, ts = [], [], [], []
    for k in range(rings + 1):
        f = grow**k
        for x, y in base:
            x, y = x * f, y * f
            xy.append((x, y))
            zs.append(height(x, y))
            t = river(x, y)
            ts.append(t)
            lz.append(lava_z(x, y) if t < 0.75 else None)
    ground_faces, ground_mats = [], []
    lava_faces = []
    for quad in grid_faces(rings + 1, count, closed=True):
        under = all(lz[i] is not None and zs[i] < lz[i] - 0.12 for i in quad)
        a, b, c, d = quad
        split = ((a, b, c), (a, c, d)) if (a + (a // count)) % 2 else ((a, b, d), (b, c, d))
        if not under:
            for tri in split:
                tx = sum(xy[i][0] for i in tri) / 3
                ty = sum(xy[i][1] for i in tri) / 3
                ground_faces.append(tri)
                ground_mats.append(ground_pick(tx, ty))
        if all(lz[i] is not None for i in quad) and any(zs[i] < lz[i] + 0.03 for i in quad):
            lava_faces.append(quad)
    verts = [V(x, y, z) for (x, y), z in zip(xy, zs)]
    part('ground', verts, ground_faces, M['ash'] + [M['scorch'], M['scorch1'], M['bank']], face_mats=ground_mats, outward=V(0, 0, 1))
    # The fire, on its own vertices.
    used = sorted({i for f in lava_faces for i in f})
    remap = {i: k for k, i in enumerate(used)}
    lverts = [V(xy[i][0], xy[i][1], lz[i]) for i in used]
    lfaces = [tuple(remap[i] for i in f) for f in lava_faces]
    part('fire', lverts, lfaces, M['lava'], outward=V(0, 0, 1))


def ground_pick(x, y):
    """Which of the ground's materials a face is: 0 to 4 the ash's shades, 5 and 6 scorched, 7 the
    cooled rock of the banks."""
    t = river(x, y)
    if t < 0.9:
        return 7
    if t < 1.0:
        return 6
    if t < 1.18 + 0.1 * PATCH(x, y):
        return 5
    if t < 1.4 + 0.1 * PATCH(x, y):
        return 6
    n = PATCH(x, y) + 0.25 * FINE(x * 0.3, y * 0.3)
    d = box_distance(x, y, FLOOR)
    if d > 2:
        crest = dunes(x, y)
        if crest > 0.38:
            return 1  # pale ash on the dunes' crests
        if crest > 0.3:
            return 4
    if n > 0.62:
        return 1
    if n > 0.35:
        return 4
    if n < -0.62:
        return 2
    if n < -0.35:
        return 3
    return 0


def plates(M):
    """Plates of cooling crust on the fire: Voronoi cells round jittered points, shrunk so a seam of
    bright fire shows between them, domed, their edges dipping under the fire. More of them near the
    banks than in the middle; finer near the board."""
    spacing = (1.25, 0.95)
    cells = {}

    def seed_at(i, j):
        if (i, j) not in cells:
            r = random.Random(i * 92821 + j * 68917 + 7)
            cells[i, j] = ((i + r.uniform(0.15, 0.85)) * spacing[0], (j + r.uniform(0.15, 0.85)) * spacing[1], r.random(), r.random())
        return cells[i, j]

    made = 0
    for i in range(math.floor(-64 / spacing[0]), math.ceil(64 / spacing[0])):
        for j in range(math.floor(-34 / spacing[1]), math.ceil(30 / spacing[1])):
            sx, sy, roll, roll2 = seed_at(i, j)
            t = river(sx, sy)
            if t > 0.5:
                continue
            keep = 0.3 + 0.62 * smooth((t - 0.05) / 0.4)
            if roll > keep:
                continue
            poly = [(sx - 2, sy - 2), (sx + 2, sy - 2), (sx + 2, sy + 2), (sx - 2, sy + 2)]
            seam = 0.07 + 0.08 * roll2 * (1 - t)
            for di in (-2, -1, 0, 1, 2):
                for dj in (-2, -1, 0, 1, 2):
                    if di == dj == 0:
                        continue
                    nx_, ny_, _, _ = seed_at(i + di, j + dj)
                    vx, vy = sx - nx_, sy - ny_
                    L = math.hypot(vx, vy)
                    mx, my = (sx + nx_) / 2, (sy + ny_) / 2
                    poly = clip(poly, vx / L, vy / L, (vx * mx + vy * my) / L + seam)
                    if len(poly) < 3:
                        break
            if len(poly) < 3 or abs(area(poly)) < 0.08:
                continue
            far = math.hypot(sx, sy)
            plate(f'plate{made}', poly, M['crust'], 4000 + made, spacing=0.13 if far < 26 else (0.26 if far < 45 else 0.5))
            made += 1


def plate(name, poly, mat, seed, spacing):
    jitter = random.Random(seed)
    pts = []
    for i in range(len(poly)):
        p, q = poly[i], poly[(i + 1) % len(poly)]
        m = max(1, round(math.hypot(q[0] - p[0], q[1] - p[1]) / spacing))
        pts += [(p[0] + (q[0] - p[0]) * s / m, p[1] + (q[1] - p[1]) * s / m) for s in range(m)]
    n = len(pts)
    if n < 6:
        return
    for _ in range(2):
        pts = [((pts[i - 1][0] + 2 * pts[i][0] + pts[(i + 1) % n][0]) / 4, (pts[i - 1][1] + 2 * pts[i][1] + pts[(i + 1) % n][1]) / 4) for i in range(n)]
    cx = sum(p[0] for p in pts) / n
    cy = sum(p[1] for p in pts) / n
    lift = jitter.uniform(0.04, 0.08)
    verts = []
    for f, dz in ((0.0, -0.03), (0.12, lift * 0.6), (0.45, lift * 0.95), (0.8, lift)):
        for x, y in pts:
            px, py = x + (cx - x) * f, y + (cy - y) * f
            verts.append(V(px, py, lava_z(px, py) + dz + 0.012 * FINE(px * 2, py * 2) * f))
    verts.append(V(cx, cy, lava_z(cx, cy) + lift * 1.02))
    faces = grid_faces(4, n, closed=True)
    faces += [(3 * n + i, 3 * n + (i + 1) % n, 4 * n) for i in range(n)]
    part(name, verts, faces, mat, outward=V(0, 0, 1))


def groove(name, points, width, M, depth=0.09):
    """A glowing fissure sunk in the ground along `points`: a charred lip each side and fire at the
    bottom, tapering at both ends."""
    verts, faces, fm = [], [], []
    m = len(points)
    for k, (px, py) in enumerate(points):
        q0, q1 = points[max(k - 1, 0)], points[min(k + 1, m - 1)]
        dx, dy = q1[0] - q0[0], q1[1] - q0[1]
        L = math.hypot(dx, dy) or 1.0
        nx, ny = -dy / L, dx / L
        w = width * (0.25 + 0.75 * math.sin(math.pi * k / (m - 1)))
        g = height(px, py)
        for off, dz in ((-2.2, -0.02), (-1.0, 0.025), (-0.55, -depth * 0.6), (0.0, -depth), (0.55, -depth * 0.6), (1.0, 0.025), (2.2, -0.02)):
            verts.append(V(px + nx * w * off, py + ny * w * off, g + dz * (0.3 + 0.7 * w / width)))
    cols = 7
    for k in range(m - 1):
        for c in range(cols - 1):
            s = k * cols + c
            faces.append((s, s + 1, s + 1 + cols, s + cols))
            fm.append(1 if c in (2, 3) else 0)
    part(name, verts, faces, [M['bank'], M['seam']], face_mats=fm, outward=V(0, 0, 1))


def bank_seams(M):
    """Seams of fire along the cooled lips of the banks, broken, with short cracks running up the
    bank from them."""
    jitter = random.Random(29)
    made = 0
    for which in ('far', 'right'):
        for side in (-1, 1):
            s = -56.0 if which == 'far' else -24.0
            end = 56.0 if which == 'far' else 13.0
            phase = jitter.uniform(0, 6)
            while s < end:
                length = jitter.uniform(1.5, 5.0)
                pts = []
                u = s
                while u < min(s + length, end):
                    t = 0.64 + 0.09 * math.sin(u * 0.37 + phase) + 0.04 * math.sin(u * 1.3 + phase * 2)
                    if which == 'far':
                        x, y = u, far_centre(u) + side * t * 2.6
                    else:
                        x, y = right_centre(u) + side * t * 2.0, u
                    if abs(river(x, y) - t) > 0.05 or box_distance(x, y, FLOOR) < 0.5:
                        break
                    pts.append((x, y))
                    u += 0.22 if abs(u) < 30 else 0.5
                if len(pts) >= 4:
                    groove(f'seam{made}', pts, jitter.uniform(0.1, 0.16), M, depth=0.08)
                    made += 1
                    # A crack running up the bank from it.
                    if jitter.random() < 0.6:
                        k = jitter.randrange(len(pts))
                        bx, by = pts[k]
                        ox, oy = (0, side) if which == 'far' else (side, 0)
                        a = math.atan2(oy, ox) + jitter.uniform(-0.6, 0.6)
                        up = [(bx + math.cos(a) * r, by + math.sin(a) * r + 0.1 * math.sin(r * 5)) for r in [q * 0.12 for q in range(jitter.randint(4, 8))]]
                        if all(river(*p) < 1.0 for p in up):
                            groove(f'seam{made}', up, 0.08, M, depth=0.06)
                            made += 1
                s += length + jitter.uniform(0.8, 3.5)


def drifts(M, layout):
    """Drifts of pale ash blown over the floor's ragged edge, gentle to windward, steep to lee."""
    jitter = random.Random(81)
    placed = tries = 0
    while placed < 24 and tries < 4000:
        tries += 1
        x, y = jitter.uniform(-14, 14), jitter.uniform(-14, 14)
        d = box_distance(x, y, (9.0, 9.6))
        if not 1.8 < d < 4.5 or abs(x) < COURT_PAD[0] and abs(y) < COURT_PAD[1] or channel(x, y) > 0:
            continue
        if not layout.free(x, y, 0.9):
            continue
        layout.take(x, y, 0.9)
        rx, ry = jitter.uniform(1.4, 2.6), jitter.uniform(0.55, 0.95)
        # Along the floor's edge.
        yaw = 0.0 if abs(y) - 9.6 > abs(x) - 9.0 else 90.0
        yaw += jitter.uniform(-25, 25)
        h = jitter.uniform(0.18, 0.3) if zone(x, y) != 'open' else jitter.uniform(0.25, 0.5)
        drift(f'drift{placed}', x, y, rx, ry, h, yaw, M['ash'][0], 300 + placed)
        placed += 1


COURT_PAD = (9.0, 10.0)


def drift(name, x, y, rx, ry, h, yaw, mat, seed, rings=7, seg=22):
    jitter = random.Random(seed)
    turn = rot(yaw)
    skew = jitter.choice((-1, 1)) * jitter.uniform(0.3, 0.5)
    c = Vector((x, y, 0))

    def ground_at(px, py):
        g = height(px, py) - 0.04
        if abs(px) < FLOOR[0] and abs(py) < FLOOR[1]:
            g = max(g, FLOOR_TOP - 0.035)
        return g

    def lift(rho, a):
        lee = 1 + skew * math.cos(a)
        return h * (1 - rho**2) ** 2 * lee * (1 + 0.12 * math.sin(a * 3 + seed))

    verts = [V(x, y, ground_at(x, y) + lift(0, 0))]
    faces = []
    for r in range(1, rings + 1):
        rho = r / rings
        for i in range(seg):
            a = math.tau * i / seg
            wob = 1 + 0.12 * math.sin(a * 2 + seed) + 0.06 * math.sin(a * 5 + seed * 2)
            p = c + turn @ V(math.cos(a) * rx * rho * wob, math.sin(a) * ry * rho * wob, 0)
            verts.append(V(p.x, p.y, ground_at(p.x, p.y) + lift(rho, a)))
    faces += [(0, 1 + i, 1 + (i + 1) % seg) for i in range(seg)]
    faces += grid_faces(rings, seg, closed=True, offset=1)
    part(name, verts, faces, mat, outward=V(0, 0, 1))


# The floor -------------------------------------------------------------------------------------


def covered(x, y):
    """Whether (x, y) is under the board's hexes and their mortar frames."""
    p = V(x, y, 0)
    return any(in_hex(p, c, 0.995) for c in hex_centres())


def clip(poly, nx, ny, k):
    """The part of a convex polygon where nx*x + ny*y >= k."""
    out = []
    for i in range(len(poly)):
        p, q = poly[i], poly[(i + 1) % len(poly)]
        dp, dq = nx * p[0] + ny * p[1] - k, nx * q[0] + ny * q[1] - k
        if dp >= 0:
            out.append(p)
        if (dp >= 0) != (dq >= 0):
            t = dp / (dp - dq)
            out.append((p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t))
    return out


def area(poly):
    return 0.5 * sum(poly[i][0] * poly[(i + 1) % len(poly)][1] - poly[(i + 1) % len(poly)][0] * poly[i][1] for i in range(len(poly)))


def slab_piece(name, poly, top, mats, seed, tilt=(0.0, 0.0), spacing=0.15, calm=False):
    """A slab, or a piece of one, from a convex outline: straight sides, a rounded bevel, chipped
    here and there, and a worn top with a little relief. Flat-shaded."""
    jitter = random.Random(seed)
    # An even outline, its corners rounded by relaxing it.
    pts = []
    for i in range(len(poly)):
        p, q = poly[i], poly[(i + 1) % len(poly)]
        m = max(1, round(math.hypot(q[0] - p[0], q[1] - p[1]) / spacing))
        pts += [(p[0] + (q[0] - p[0]) * s / m, p[1] + (q[1] - p[1]) * s / m) for s in range(m)]
    n = len(pts)
    for _ in range(2):
        pts = [((pts[i - 1][0] + 2 * pts[i][0] + pts[(i + 1) % n][0]) / 4, (pts[i - 1][1] + 2 * pts[i][1] + pts[(i + 1) % n][1]) / 4) for i in range(n)]
    cx = sum(p[0] for p in pts) / n
    cy = sum(p[1] for p in pts) / n
    # Chips: a few spans of the arris knocked in.
    chip = [0.0] * n
    for _ in range(jitter.randint(0, 1 if calm else 3)):
        at, width, depth = jitter.randrange(n), jitter.randint(1, 3), jitter.uniform(0.03, 0.06 if calm else 0.09)
        for k in range(-width, width + 1):
            chip[(at + k) % n] = max(chip[(at + k) % n], depth * (1 - abs(k) / (width + 1)))
    b = 0.05
    thick = 0.19
    profile = [(0.0, -thick, 0.0), (0.0, -b, 0.0), (b * (1 - math.cos(math.radians(35))), -b + b * math.sin(math.radians(35)), 0.6), (b * (1 - math.cos(math.radians(65))), -b + b * math.sin(math.radians(65)), 1.0), (b, 0.0, 1.0)]
    wear = jitter.uniform(0.004, 0.012) * (0.5 if calm else 1.0)
    turn = rot(0, *tilt)
    centre = V(cx, cy, top)
    verts = []

    def place(x, y, z):
        return centre + turn @ V(x - cx, y - cy, z)

    for inset, dz, chipped in profile:
        for i, (x, y) in enumerate(pts):
            dx, dy = cx - x, cy - y
            L = math.hypot(dx, dy) or 1.0
            e = inset + chip[i] * chipped
            verts.append(place(x + dx / L * e, y + dy / L * e, dz - chip[i] * chipped * 0.7))
    edge = [(x + (cx - x) / (math.hypot(cx - x, cy - y) or 1) * (b + chip[i]), y + (cy - y) / (math.hypot(cx - x, cy - y) or 1) * (b + chip[i])) for i, (x, y) in enumerate(pts)]
    for f in (0.3, 0.62, 0.88):
        for x, y in edge:
            px, py = x + (cx - x) * f, y + (cy - y) * f
            relief = wear * (0.6 * f + FINE(px * 3.1, py * 3.1))
            verts.append(place(px, py, relief))
    verts.append(place(cx, cy, wear * 0.9))
    rings = len(profile) + 3
    faces = grid_faces(rings, n, closed=True)
    last = (rings - 1) * n
    faces += [(last + i, last + (i + 1) % n, len(verts) - 1) for i in range(n)]
    mats_list = mats if isinstance(mats, list) else [mats]
    return part(name, verts, faces, mats_list, inside=centre + V(0, 0, -thick / 2))


def crack_chains():
    """Cracks that run across the floor, slab to slab, off the board: lists of points."""
    jitter = random.Random(31)
    chains = []
    while len(chains) < 18:
        x, y = jitter.uniform(-12.5, 12.5), jitter.uniform(-12.5, 12.5)
        if on_board_or_bench(x, y, 1.15):
            continue
        a = jitter.uniform(0, math.tau)
        points = [(x, y)]
        for _ in range(jitter.randint(3, 7)):
            a += jitter.uniform(-0.55, 0.55)
            step = jitter.uniform(0.6, 1.3)
            p = (points[-1][0] + math.cos(a) * step, points[-1][1] + math.sin(a) * step)
            if on_board_or_bench(p[0], p[1], 1.1) or max(abs(p[0]), abs(p[1])) > 13.5:
                break
            points.append(p)
        if len(points) >= 3:
            chains.append(points)
    return chains


def segment_box(p, q, x0, x1, y0, y1):
    """Whether the segment pq crosses the box."""
    for t in [k / 12 for k in range(13)]:
        x, y = p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t
        if x0 < x < x1 and y0 < y < y1:
            return True
    return False


def floor(M):
    """The slabs on a bed of mortar, the mortar frames under the hexes, and the cracks."""
    for i, c in enumerate(hex_centres()):
        hex_frame(f'mortar.{i}', c, 0.9, 1.0, FLOOR_TOP - 0.08, FLOOR_TOP + 0.02, M['mortar'])
    # The bed the slabs lie on, dark in the joints.
    a, b = HOLE[0] + 0.3, HOLE[1] + 0.3
    part('bed', [V(-a, -b, BED_Z), V(a, -b, BED_Z), V(a, b, BED_Z), V(-a, b, BED_Z)], [(0, 1, 2, 3)], M['mortar'], outward=V(0, 0, 1))
    chains = crack_chains()
    jitter = random.Random(5)
    slab, gap = 2.0, 0.1
    n = int(FLOOR[0] // slab)
    ragged = 3.0
    count = 0
    for i in range(-n, n):
        for j in range(-n, n):
            cx, cy = (i + 0.5) * slab, (j + 0.5) * slab
            where = zone(cx, cy)
            out = box_distance(cx, cy, (FLOOR[0] - ragged, FLOOR[1] - ragged)) / ragged
            if jitter.random() < out * 0.9:
                continue
            sink = jitter.uniform(-0.025, 0.012) + (0 if where == 'court' else jitter.uniform(-0.03, 0))
            tilt = (0.0, 0.0) if where == 'court' else (jitter.uniform(-1.2, 1.2), jitter.uniform(-1.2, 1.2))
            h = (slab - gap) / 2
            x0, x1, y0, y1 = cx - h, cx + h, cy - h, cy + h
            mats = jitter.choice(M['slabs'])
            seed = 1000 + count
            count += 1
            if all(covered(x0 + (x1 - x0) * u / 6, y0 + (y1 - y0) * v / 6) for u in range(7) for v in range(7)):
                # Hidden under the board: a plain block will do.
                part(f'slab{i}.{j}', [V(x0, y0, FLOOR_TOP - 0.04), V(x1, y0, FLOOR_TOP - 0.04), V(x1, y1, FLOOR_TOP - 0.04), V(x0, y1, FLOOR_TOP - 0.04)], [(0, 1, 2, 3)], mats, outward=V(0, 0, 1))
                continue
            pieces = [[(x0, y0), (x1, y0), (x1, y1), (x0, y1)]]
            glow = []
            for chain in chains:
                for p, q in zip(chain, chain[1:]):
                    if segment_box(p, q, x0, x1, y0, y1):
                        glow.append((p, q))
                        break
            splits = [(p, q, jitter.uniform(0.05, 0.075)) for p, q in glow[:2]]
            if not splits and where != 'court' and jitter.random() < 0.4 or not splits and jitter.random() < 0.12:
                # A dark break, without fire under it.
                a = jitter.uniform(0, math.pi)
                px, py = cx + jitter.uniform(-0.4, 0.4), cy + jitter.uniform(-0.4, 0.4)
                splits.append(((px, py), (px + math.cos(a), py + math.sin(a)), jitter.uniform(0.025, 0.04)))
            for s_, (p, q, g) in enumerate(splits):
                dx, dy = q[0] - p[0], q[1] - p[1]
                L = math.hypot(dx, dy)
                nx, ny = -dy / L, dx / L
                k0 = nx * p[0] + ny * p[1]
                if s_ < len(glow):
                    calm = where == 'court'
                    fissure(f'fissure{i}.{j}.{s_}', (p, q), (x0 - 0.06, x1 + 0.06, y0 - 0.06, y1 + 0.06), g * (0.4 if calm else 1.0), FLOOR_TOP + sink - 0.04, M['ember' if calm else 'crack'])
                cut = []
                for piece in pieces:
                    for side in (1, -1):
                        part_poly = clip(piece, nx * side, ny * side, k0 * side + g / 2)
                        if len(part_poly) >= 3 and abs(area(part_poly)) > 0.05:
                            cut.append(part_poly)
                pieces = cut
            for k, piece in enumerate(pieces):
                if area(piece) < 0:
                    piece = piece[::-1]
                ptilt = tilt
                psink = sink
                if k > 0 and where != 'court':
                    ptilt = (tilt[0] + jitter.uniform(-1.5, 1.5), tilt[1] + jitter.uniform(-1.5, 1.5))
                    psink = sink - jitter.uniform(0.0, 0.03)
                elif k > 0:
                    psink = sink - jitter.uniform(0.0, 0.01)
                slab_piece(f'slab{i}.{j}.{k}', piece, FLOOR_TOP + psink, mats, seed * 7 + k, ptilt, calm=where == 'court')


def fissure(name, line, box, gap, z, mat):
    """The fire in a crack through a slab: a glowing strip a little below the slab's top, along the
    crack's line across the slab and into the joints each side, seen down the sunk crack."""
    (px, py), (qx, qy) = line
    dx, dy = qx - px, qy - py
    L = math.hypot(dx, dy)
    dx, dy = dx / L, dy / L
    x0, x1, y0, y1 = box
    lo, hi = -1e9, 1e9
    for p0, d0, a, b in ((px, dx, x0, x1), (py, dy, y0, y1)):
        if abs(d0) < 1e-9:
            if not a < p0 < b:
                return
            continue
        t0, t1 = (a - p0) / d0, (b - p0) / d0
        lo, hi = max(lo, min(t0, t1)), min(hi, max(t0, t1))
    if hi <= lo:
        return
    # No fire showing between the board's hexes or the bench's tiles.
    if any(on_board_or_bench(px + dx * (lo + (hi - lo) * k / 10), py + dy * (lo + (hi - lo) * k / 10), 1.02) for k in range(11)):
        return
    w = gap / 2 + 0.03
    nx, ny = -dy * w, dx * w
    a = V(px + dx * lo, py + dy * lo, z)
    b = V(px + dx * hi, py + dy * hi, z)
    n = V(nx, ny, 0)
    part(name, [a + n, b + n, b - n, a - n], [(0, 1, 2, 3)], mat, outward=V(0, 0, 1))


def cracks_in_ash(M):
    """Glowing fissures in the ash beyond the floor: a sunk groove with a charred lip, fire at its
    bottom."""
    jitter = random.Random(37)
    made = 0
    while made < 14:
        x, y = jitter.uniform(-16, 16), jitter.uniform(-16, 16)
        if box_distance(x, y, FLOOR) < 0.4 or channel(x, y) > 0 or max(abs(x), abs(y)) > 16:
            continue
        a = jitter.uniform(0, math.tau)
        points = [(x, y)]
        for _ in range(jitter.randint(4, 8)):
            a += jitter.uniform(-0.5, 0.5)
            step = jitter.uniform(0.35, 0.7)
            p = (points[-1][0] + math.cos(a) * step, points[-1][1] + math.sin(a) * step)
            if box_distance(p[0], p[1], FLOOR) < 0.3 or channel(*p) > 0:
                break
            points.append(p)
        if len(points) < 4:
            continue
        groove(f'ashcrack{made}', points, 0.12, M, depth=0.1)
        made += 1


# Rock ------------------------------------------------------------------------------------------


def shard(name, base, h, r, mat, seed, lean=(0.0, 0.0), corners=6, sub=3, rings=12):
    """An eroded shard of black rock: straight arrises, a waist and ledges of strata, leaning, its
    top broken off on a slant. Smooth-shaded; the arrises, ledges and break stay hard."""
    jitter = random.Random(seed)
    angles = [math.tau * i / corners + jitter.uniform(-0.22, 0.22) for i in range(corners)]
    radii = [jitter.uniform(0.72, 1.15) for _ in range(corners)]
    outline = []
    for i in range(corners):
        p = V(math.cos(angles[i]) * radii[i], math.sin(angles[i]) * radii[i], 0)
        q = V(math.cos(angles[(i + 1) % corners]) * radii[(i + 1) % corners], math.sin(angles[(i + 1) % corners]) * radii[(i + 1) % corners], 0)
        e = q - p
        nrm = V(e.y, -e.x, 0).normalized()
        for s in range(sub):
            t = s / sub
            outline.append(p + e * t + nrm * (0.05 * math.sin(math.pi * t)))
    m = len(outline)
    ledges = sorted(jitter.uniform(0.2, 0.75) for _ in range(jitter.randint(1, 3)))
    ts = [-0.06] + [k / (rings - 1) * 0.97 for k in range(rings)]
    for l in ledges:
        ts += [l - 0.004, l + 0.004]
    ts = sorted(ts)
    break_dir = jitter.uniform(0, math.tau)
    break_slope = math.tan(math.radians(jitter.uniform(25, 45)))
    top_scale = jitter.uniform(0.18, 0.38)
    waist = jitter.uniform(0.0, 0.12)
    verts = []
    for t in ts:
        tt = max(t, 0.0)
        scale = (1 - tt) * (1 - top_scale) + top_scale
        scale *= 1 - waist * math.sin(math.pi * tt)
        for l in ledges:
            if t > l:
                scale *= 0.88
        off = V(lean[0], lean[1], 0) * (tt**1.4)
        z = t * h
        for k, p in enumerate(outline):
            ero = 1 + 0.05 * math.sin(k * 1.7 + t * 9 + seed) + 0.03 * math.sin(k * 0.6 - t * 23)
            q = p * (r * scale * ero)
            zz = z
            if t >= ts[-1] - 1e-6:
                zz += (q.x * math.cos(break_dir) + q.y * math.sin(break_dir)) * break_slope
            verts.append(base + off + V(q.x, q.y, zz))
    faces = grid_faces(len(ts), m, closed=True)
    last = (len(ts) - 1) * m
    top = sum(verts[last:], Vector()) / m
    verts.append(top + V(0, 0, -0.04 * r))
    faces += [(last + i, last + (i + 1) % m, len(verts) - 1) for i in range(m)]
    def inside(c):
        t = max(0.0, min(1.0, (c.z - base.z) / h))
        return base + V(lean[0], lean[1], 0) * t**1.4 + V(0, 0, t * h * 0.9)

    return part(name, verts, faces, mat, inside=inside)


def spur(M, name, x, y, h, r, seed, detail=1.0):
    jitter = random.Random(seed)
    objects = []
    for k in range(jitter.randint(2, 3)):
        ox, oy = jitter.uniform(-r, r) * 0.55, jitter.uniform(-r, r) * 0.55
        lean = (jitter.uniform(-0.25, 0.25) * h, jitter.uniform(-0.25, 0.25) * h)
        hh = h * jitter.uniform(0.55, 1.0)
        rr = r * jitter.uniform(0.6, 1.0)
        corners = jitter.randint(5, 7)
        sub = 4 if detail > 0.7 else 3
        rings = max(8, round((10 + hh * 1.3) * detail))
        objects.append(shard(f'{name}.{k}', V(x + ox, y + oy, height(x + ox, y + oy) - 0.2), hh, rr, jitter.choice(M['rock']), seed * 7 + k, lean, corners, sub, rings))
    # Scree fallen at its foot.
    for k in range(int(jitter.randint(5, 10) * detail)):
        a = jitter.uniform(0, math.tau)
        dd = r * jitter.uniform(0.9, 1.9)
        sx, sy = x + math.cos(a) * dd, y + math.sin(a) * dd
        if channel(sx, sy) > 0.05:
            continue
        s = r * jitter.uniform(0.1, 0.28)
        g = height(sx, sy)
        lump(f'{name}.scree{k}', (sx, sy, g + s * 0.3), (s * 1.3, s, s * 0.7), jitter.choice(M['rock']), seed * 13 + k, rough=0.2, sub=1, flat_bottom=g - 0.05)
    return objects


def spurs(M, layout):
    jitter = random.Random(41)
    placed = tries = 0
    while placed < 34 and tries < 4000:
        tries += 1
        x, y = jitter.uniform(-40, 40), jitter.uniform(-36, 40)
        if zone(x, y) != 'open' or abs(x) < 12.5 and abs(y) < 12.5 or channel(x, y) > 0.05 or not layout.free(x, y, 2.0):
            continue
        d = box_distance(x, y, FLOOR)
        layout.take(x, y, 2.0)
        near = math.hypot(x, y) < 26
        spur(M, f'spur{placed}', x, y, jitter.uniform(2.5, 4.5) + d * 0.18, jitter.uniform(0.7, 1.3), 500 + placed, 1.0 if near else 0.6)
        placed += 1
    # Low shards in the band.
    placed = tries = 0
    while placed < 16 and tries < 3000:
        tries += 1
        x, y = jitter.uniform(-10.6, 10.6), jitter.uniform(-11.2, 11.2)
        if zone(x, y) != 'low' or abs(x) < 9.4 and abs(y) < 10.4 or not layout.free(x, y, 0.6):
            continue
        layout.take(x, y, 0.6)
        h = jitter.uniform(0.5, 1.05)
        shard(f'shard{placed}', V(x, y, FLOOR_TOP - 0.12), h, jitter.uniform(0.22, 0.36), jitter.choice(M['rock']), 700 + placed, (jitter.uniform(-0.15, 0.15), jitter.uniform(-0.15, 0.15)), jitter.randint(5, 6), 3, 8)
        placed += 1


def scree(M, layout):
    """Stones in the court (pebbles only), the band and beyond, and along the banks of fire."""
    jitter = random.Random(71)
    placed = tries = 0
    while placed < 260 and tries < 20000:
        tries += 1
        x, y = jitter.uniform(-28, 28), jitter.uniform(-26, 26)
        if on_board_or_bench(x, y) or not layout.free(x, y, 0.15) or channel(x, y) > 0.3:
            continue
        where = zone(x, y)
        if where == 'court' and jitter.random() < 0.6:
            continue
        s = jitter.uniform(0.05, 0.11) if where == 'court' else jitter.uniform(0.08, 0.26 if where == 'low' else 0.5)
        if channel(x, y) > 0:
            s *= 0.7
        z = FLOOR_TOP if abs(x) < FLOOR[0] - 3 and abs(y) < FLOOR[1] - 3 else max(FLOOR_TOP, height(x, y))
        sub = 0 if s < 0.1 else 1
        lump(f'stone.{placed}', (x, y, z + s * 0.35), (s * 1.25, s, s * 0.65), jitter.choice(M['rock']), 900 + placed, rough=0.22, sub=sub, flat_bottom=z - 0.03)
        placed += 1


# The Orcs' marks -------------------------------------------------------------------------------


def stakes(M, layout):
    """Iron stakes with torn red rags on a crossbar, a skull spiked below the point, a cairn at the
    foot, along the floor's edge beyond the band."""
    jitter = random.Random(51)
    for k, (x, y) in enumerate([(-12.0, 11.8), (12.0, 11.8), (-12.0, -11.8), (12.0, -11.8), (-12.4, 1.0), (-5.0, -12.6), (5.5, -12.6), (-6, 12.4)]):
        layout.take(x, y, 0.5)
        h = jitter.uniform(3.2, 4.2)
        tilt = (jitter.uniform(-5, 5), jitter.uniform(-5, 5))
        turn = rot(jitter.uniform(-30, 30), *tilt)
        foot = V(x, y, FLOOR_TOP - 0.1)

        def at(p, foot=foot, turn=turn):
            return foot + turn @ p

        # The shaft: a chamfered square, tapering, with raised bands.
        verts, faces = [], []
        stations = [(0.0, 0.1), (0.4, 0.095), (0.42, 0.11), (0.52, 0.11), (0.54, 0.093), (h * 0.55, 0.085), (h * 0.55 + 0.02, 0.1), (h * 0.55 + 0.12, 0.1), (h * 0.55 + 0.14, 0.082), (h - 0.05, 0.07)]
        sec = 8
        for z, r in stations:
            for i in range(sec):
                a = math.tau * (i + 0.5) / sec
                c = 0.78 if i % 2 else 1.0
                verts.append(at(V(math.cos(a) * r * c * 1.08, math.sin(a) * r * c * 1.08, z)))
        faces = grid_faces(len(stations), sec, closed=True)
        verts.append(at(V(0, 0, h + 0.55)))
        last = (len(stations) - 1) * sec
        faces += [(last + i, last + (i + 1) % sec, len(verts) - 1) for i in range(sec)]
        part(f'stake{k}', verts, faces, M['iron'], inside=lambda c, foot=foot, turn=turn, h=h: foot + turn @ V(0, 0, max(0.0, min(h, (turn.inverted() @ (c - foot)).z))))
        # Barbs.
        for s in (-1, 1):
            base = at(V(0, 0, h - 0.45))
            tip = at(V(s * 0.34, 0, h - 0.05))
            tube(f'stake{k}.barb{s}', [base, base.lerp(tip, 0.5), tip], [0.045, 0.03, 0.004], M['iron'], n=4, caps=True)
        # The crossbar and the rag.
        bar = h - 0.8
        tube(f'stake{k}.bar', [at(V(-0.55, 0, bar)), at(V(0.55, 0, bar))], [0.035, 0.035], M['iron'], n=5)
        for s in (-1, 1):
            tube(f'stake{k}.hook{s}', [at(V(s * 0.55, 0, bar)), at(V(s * 0.6, 0, bar + 0.08)), at(V(s * 0.66, 0, bar + 0.1))], [0.03, 0.022, 0.004], M['iron'], n=4)
        rag(M, f'stake{k}.rag', at, bar, 0.5, jitter.uniform(1.0, 1.5), 60 + k)
        # A skull spiked under the point.
        lump(f'stake{k}.skull', at(V(0, 0, h - 0.25)), (0.11, 0.13, 0.12), M['bone'], 90 + k, rough=0.05, sub=2)
        for s in (-1, 1):
            lump(f'stake{k}.socket{s}', at(V(s * 0.04, -0.105, h - 0.24)), (0.03, 0.02, 0.025), M['mortar'], 95 + k * 2 + s, rough=0.0, sub=1)
        # A cairn at its foot.
        for c in range(5):
            a = math.tau * c / 5 + jitter.uniform(-0.3, 0.3)
            s = jitter.uniform(0.12, 0.2)
            px, py = x + math.cos(a) * 0.22, y + math.sin(a) * 0.22
            g = max(FLOOR_TOP, height(px, py))
            lump(f'stake{k}.cairn{c}', (px, py, g + s * 0.3), (s * 1.2, s, s * 0.7), jitter.choice(M['rock']), 120 + k * 5 + c, rough=0.2, sub=1, flat_bottom=g - 0.03)


def rag(M, name, at, top, half, length, seed, cols=8, rows=10):
    """A torn rag hanging from the crossbar, in folds, its hem ragged: both sides, smooth."""
    jitter = random.Random(seed)
    hem = [length * jitter.uniform(0.55, 1.0) for _ in range(cols + 1)]
    sway = jitter.uniform(-0.25, 0.25)
    front, back = [], []
    for r in range(rows + 1):
        v = r / rows
        for c in range(cols + 1):
            u = c / cols
            drop = hem[c] * v
            fold = 0.05 * math.sin(u * math.pi * 3.2 + seed) * (0.4 + v) + 0.04 * math.sin(u * 9 + v * 4)
            x = (u * 2 - 1) * half * (1 - 0.15 * v)
            p = V(x, 0.05 + fold + sway * v * v * 0.6, top - drop)
            front.append(at(p + V(0, -0.006, 0)))
            back.append(at(p + V(0, 0.006, 0)))
    faces = grid_faces(rows + 1, cols + 1)
    out = at(V(0, -1, top)) - at(V(0, 0, top))
    part(name + '.front', front, faces, M['rag'], outward=out)
    part(name + '.back', back, faces, M['rag'], outward=-out)


# Bones and broken arms beyond the band ---------------------------------------------------------


def bone(M, name, x, y, length, yaw, seed):
    jitter = random.Random(seed)
    g = height(x, y)
    d = V(math.cos(math.radians(yaw)), math.sin(math.radians(yaw)), 0)
    c = V(x, y, g + 0.02)
    p0, p1 = c - d * length / 2, c + d * length / 2
    p1.z += jitter.uniform(-0.02, 0.05)
    r = length * 0.055
    pts = [p0, p0.lerp(p1, 0.08), p0.lerp(p1, 0.2), p0.lerp(p1, 0.5), p0.lerp(p1, 0.8), p0.lerp(p1, 0.92), p1]
    radii = [r * 1.5, r * 1.35, r * 0.75, r * 0.65, r * 0.75, r * 1.3, r * 1.45]
    tube(name, pts, radii, M['bone'], n=6)


def skull(M, name, x, y, seed, s=1.0):
    jitter = random.Random(seed)
    g = height(x, y)
    yaw = jitter.uniform(0, 360)
    lump(name, (x, y, g + 0.09 * s), (0.13 * s, 0.16 * s, 0.12 * s), M['bone'], seed, rough=0.05, sub=2, yaw=yaw, flat_bottom=g - 0.02)
    f = V(math.cos(math.radians(yaw - 90)), math.sin(math.radians(yaw - 90)), 0)
    side = V(-f.y, f.x, 0)
    for k in (-1, 1):
        p = V(x, y, g + 0.11 * s) + f * 0.14 * s + side * 0.05 * s * k
        lump(f'{name}.socket{k}', p, (0.035 * s, 0.025 * s, 0.03 * s), M['mortar'], seed + k, rough=0.0, sub=1)
    # A jaw, set down beside it.
    lump(f'{name}.jaw', V(x, y, g + 0.03 * s) + f * 0.2 * s + side * 0.08 * s, (0.09 * s, 0.05 * s, 0.03 * s), M['bone'], seed + 3, rough=0.1, sub=1, flat_bottom=g - 0.02)


def ribcage(M, name, x, y, seed):
    jitter = random.Random(seed)
    yaw = jitter.uniform(0, 360)
    d = V(math.cos(math.radians(yaw)), math.sin(math.radians(yaw)), 0)
    side = V(-d.y, d.x, 0)
    g = height(x, y)
    spine = [V(x, y, g + 0.05) + d * (k * 0.14 - 0.42) for k in range(7)]
    tube(f'{name}.spine', spine, [0.035] * 7, M['bone'], n=5)
    for k in range(1, 6):
        for s in (-1, 1):
            root = spine[k]
            ribs = []
            for t in range(6):
                u = t / 5
                a = u * math.pi * 0.75
                ribs.append(root + side * s * math.sin(a) * 0.32 + V(0, 0, math.sin(a) * 0.22 * (1 - 0.5 * u)) - V(0, 0, u * u * 0.18) + d * u * 0.05)
            tube(f'{name}.rib{k}{s}', ribs, [0.022, 0.02, 0.019, 0.018, 0.016, 0.01], M['bone'], n=4)


def blade(M, name, x, y, seed):
    """A broken Orc scimitar: a curved, chipped blade, its hilt bound in leather."""
    jitter = random.Random(seed)
    yaw = math.radians(jitter.uniform(0, 360))
    d = V(math.cos(yaw), math.sin(yaw), 0)
    side = V(-d.y, d.x, 0)
    g = max(height(x, y), FLOOR_TOP) + 0.025
    length = jitter.uniform(0.6, 0.95)
    st = 8
    top, bot = [], []
    for k in range(st + 1):
        u = k / st
        curve = 0.12 * u * u
        w = 0.07 * (1 + 0.5 * u) * (1 - (u > 0.9) * (u - 0.9) * 7)
        spine_p = V(x, y, g) + d * u * length + side * curve
        edge_p = spine_p + side * w * (1 + jitter.uniform(-0.12, 0.05))
        top += [spine_p + V(0, 0, 0.012), edge_p + V(0, 0, 0.004)]
        bot += [spine_p - V(0, 0, 0.004), edge_p - V(0, 0, 0.004)]
    verts = top + bot
    faces = []
    n = st + 1
    for k in range(st):
        a, b = 2 * k, 2 * (k + 1)
        faces.append((a, b, b + 1, a + 1))  # top
        faces.append((2 * n + a, 2 * n + a + 1, 2 * n + b + 1, 2 * n + b))  # bottom
        faces.append((a, 2 * n + a, 2 * n + b, b))  # back
        faces.append((a + 1, b + 1, 2 * n + b + 1, 2 * n + a + 1))  # edge
    faces.append((2 * st, 2 * st + 1, 2 * n + 2 * st + 1, 2 * n + 2 * st))
    faces.append((0, 2 * n, 2 * n + 1, 1))
    mids = [(top[2 * k] + top[2 * k + 1]) / 2 - V(0, 0, 0.004) for k in range(n)]
    part(name, verts, faces, M['iron'], inside=lambda c: V(*min(mids, key=lambda m: (m - c).length).xy, g + 0.003))
    hilt0 = V(x, y, g + 0.01) - d * 0.02 + side * 0.03
    tube(f'{name}.hilt', [hilt0, hilt0 - d * 0.2], [0.025, 0.025], M['wood'], n=5)
    tube(f'{name}.guard', [hilt0 - side * 0.07, hilt0 + side * 0.1], [0.018, 0.018], M['iron'], n=4)


def spear(M, name, x, y, seed):
    jitter = random.Random(seed)
    yaw = math.radians(jitter.uniform(0, 360))
    d = V(math.cos(yaw), math.sin(yaw), 0)
    g = max(height(x, y), FLOOR_TOP) + 0.025
    length = jitter.uniform(0.8, 1.6)
    p0 = V(x, y, g)
    p1 = p0 + d * length + V(0, 0, jitter.uniform(0.0, 0.25))
    tube(f'{name}.shaft', [p0, p0.lerp(p1, 0.5), p1], [0.025, 0.025, 0.02], M['wood'], n=5)
    if jitter.random() < 0.6:
        head = p1 + (p1 - p0).normalized() * 0.3
        mid = p1.lerp(head, 0.4)
        tube(f'{name}.head', [p1, mid, head], [0.02, 0.055, 0.003], M['iron'], n=4)


def shield(M, name, x, y, seed):
    """A round Orc shield of iron plates, rimmed and bossed, fallen and tipped."""
    jitter = random.Random(seed)
    g = max(height(x, y), FLOOR_TOP)
    r = jitter.uniform(0.32, 0.45)
    turn = rot(jitter.uniform(0, 360), jitter.uniform(8, 28), jitter.uniform(-10, 10))
    c = V(x, y, g + 0.06)
    seg = 16
    verts = []
    profile = [(r, -0.02), (r, 0.025), (r * 0.9, 0.035), (r * 0.88, 0.02), (r * 0.5, 0.04), (r * 0.22, 0.05), (r * 0.18, 0.09), (0.0, 0.11)]
    for rr, z in profile[:-1]:
        for i in range(seg):
            a = math.tau * i / seg
            dent = 1 - 0.06 * (i == 3)
            verts.append(c + turn @ V(math.cos(a) * rr * dent, math.sin(a) * rr * dent, z))
    verts.append(c + turn @ V(0, 0, profile[-1][1]))
    faces = grid_faces(len(profile) - 1, seg, closed=True)
    last = (len(profile) - 2) * seg
    faces += [(last + i, last + (i + 1) % seg, len(verts) - 1) for i in range(seg)]
    part(name, verts, faces, M['iron'], inside=c + turn @ V(0, 0, -0.1))


def helm(M, name, x, y, seed):
    jitter = random.Random(seed)
    g = max(height(x, y), FLOOR_TOP)
    s = jitter.uniform(0.85, 1.1)
    c = V(x, y, g + 0.02)
    unit, faces = icosphere(2)
    turn = rot(jitter.uniform(0, 360), jitter.uniform(-30, 30), jitter.uniform(-30, 30))
    verts = [c + turn @ V(p.x * 0.15 * s, p.y * 0.17 * s, max(p.z, -0.1) * 0.15 * s) for p in unit]
    part(name, verts, faces, M['iron'], inside=c)
    tip = c + turn @ V(0, 0.02, 0.32 * s)
    tube(f'{name}.spike', [c + turn @ V(0, 0, 0.12 * s), tip], [0.03, 0.003], M['iron'], n=4)


def remains(M, layout):
    """Bones, skulls, broken blades and spears, shields and helms on the ash beyond the band, none
    in the fire or the band, more of them nearer the floor."""
    jitter = random.Random(91)
    kinds = ['bone'] * 7 + ['skull'] * 3 + ['blade'] * 3 + ['spear'] * 3 + ['shield'] * 2 + ['helm'] * 2 + ['ribs']
    placed = tries = 0
    while placed < 150 and tries < 20000:
        tries += 1
        x, y = jitter.uniform(-26, 26), jitter.uniform(-24, 26)
        d = box_distance(x, y, (10.8, 11.4))
        if zone(x, y) != 'open' or d < 0.2 or channel(x, y) > 0.02 or jitter.random() < d / 16:
            continue
        if not layout.free(x, y, 0.45):
            continue
        layout.take(x, y, 0.45)
        kind = jitter.choice(kinds)
        name = f'{kind}{placed}'
        seed = 2000 + placed
        if kind == 'bone':
            for b in range(jitter.randint(1, 3)):
                bone(M, f'{name}.{b}', x + jitter.uniform(-0.3, 0.3), y + jitter.uniform(-0.3, 0.3), jitter.uniform(0.3, 0.6), jitter.uniform(0, 360), seed * 3 + b)
        elif kind == 'skull':
            skull(M, name, x, y, seed, jitter.uniform(0.9, 1.3))
        elif kind == 'ribs':
            ribcage(M, name, x, y, seed)
        elif kind == 'blade':
            blade(M, name, x, y, seed)
        elif kind == 'spear':
            spear(M, name, x, y, seed)
        elif kind == 'shield':
            shield(M, name, x, y, seed)
        else:
            helm(M, name, x, y, seed)
        placed += 1


# Far off ---------------------------------------------------------------------------------------


def radial(name, centre, R, surface, mats, pick, seg, rings, rho0=0.0):
    """A mesh on rings round `centre` out to R, each point at `surface(r, a)` above it."""
    verts, faces, fm = [], [], []
    for k in range(rings + 1):
        rr = R * (rho0 + (1 - rho0) * (k / rings) ** 1.25) if k else R * rho0
        for i in range(seg):
            a = math.tau * i / seg
            verts.append(centre + V(math.cos(a) * rr, math.sin(a) * rr, surface(rr, a)))
    for k in range(rings):
        for i in range(seg):
            j = (i + 1) % seg
            q = (k * seg + i, k * seg + j, (k + 1) * seg + j, (k + 1) * seg + i)
            faces.append(q)
            fm.append(pick(R * (k + 0.5) / rings, math.tau * (i + 0.5) / seg))
    return part(name, verts, faces, mats, face_mats=fm, outward=V(0, 0, 1))


def doom(M):
    """Mount Doom: smooth flanks cut by gullies, a crater brimming with fire, flows of it down the
    gullies, and smoke rising."""
    cx, cy = -70.0, 55.0
    base = V(cx, cy, height(cx, cy) - 3)
    R, H, rim = 36.0, 46.0, 6.0
    gul = Noise(61, octaves=2, freq=0.35)

    def surface(r, a):
        if r < rim:
            return H - 5 * (1 - (r / rim) ** 2) + 0.6 * math.sin(a * 5)
        u = (r - rim) / (R - rim)
        z = H * (1 - u) ** 1.7 + 2.5 * math.sin(math.pi * u) * math.sin(a * 2 + 1)
        g = abs(math.sin(a * 7 + 0.6 * math.sin(r * 0.12))) ** 0.4
        z -= 1.6 * (1 - g) * math.sin(math.pi * min(u * 1.4, 1.0))
        z += 0.6 * gul(r * math.cos(a), r * math.sin(a))
        return z - 2.0 * u * u

    flows = [math.radians(a) for a in (-75, -48, -18, 12)]

    def pick(r, a):
        return 0

    radial('doom', base, R, surface, [M['doom']], pick, seg=128, rings=48)
    # The crater's fire.
    radial('doom.fire', base, rim * 0.8, lambda r, a: H - 3.2 + 0.2 * math.sin(a * 3 + r), [M['lava']], lambda r, a: 0, seg=24, rings=3)
    # Flows down the gullies, on the flank.
    for k, a0 in enumerate(flows):
        # Find the gully near this angle: where sin(7a) is nearest 0.
        a0 = round(a0 * 7 / math.pi) * math.pi / 7
        verts, faces = [], []
        steps = 40
        end = R * (0.55 + 0.1 * k)
        for s in range(steps + 1):
            r = rim * 0.95 + (end - rim) * s / steps
            a = a0 - 0.6 * math.sin(r * 0.12) / 7 + 0.015 * math.sin(r * 0.3 + k)
            w = (0.5 + 1.8 * s / steps) / max(r, 1)
            for o in (-1, -0.5, 0, 0.5, 1):
                aa = a + o * w
                z = surface(r, aa) + 0.35 - 0.12 * abs(o)
                verts.append(base + V(math.cos(aa) * r, math.sin(aa) * r, z))
        faces = grid_faces(steps + 1, 5)
        part(f'doom.flow{k}', verts, faces, M['lava'], outward=V(0, 0, 1))
    # Smoke rising and leaning away on the wind.
    jitter = random.Random(62)
    for k in range(9):
        t = k / 8
        c = base + V(6 + t * 26, 4 + t * 10, H + 4 + t * 34) + V(jitter.uniform(-2, 2), jitter.uniform(-2, 2), 0)
        s = 6 + t * 12
        lump(f'doom.smoke{k}', c, (s * 1.2, s, s * 0.55), M['smoke'], 600 + k, rough=0.12, sub=2)


def barad_dur(M):
    """Barad-dur: a black stepped foundation with bastions, a ribbed shaft rising in tiers, a crown
    of spikes and two great horns holding the Eye."""
    bx, by = 34.0, 92.0
    z0 = height(bx, by) - 1
    jitter = random.Random(63)

    def ring_shaft(name, z, r0, r1, h, n=12, phase=0.0):
        verts = [V(bx + math.cos(math.tau * i / n + phase) * r0, by + math.sin(math.tau * i / n + phase) * r0, z) for i in range(n)]
        verts += [V(bx + math.cos(math.tau * i / n + phase) * r1, by + math.sin(math.tau * i / n + phase) * r1, z + h) for i in range(n)]
        faces = grid_faces(2, n, closed=True) + [tuple(range(n, 2 * n))]
        part(name, verts, faces, M['tower'], inside=V(bx, by, z + h / 2))

    # The foundation, stepped.
    z = z0
    for k, (r0, r1, h) in enumerate(((22, 20, 4), (18, 16.5, 5), (14, 12.5, 6))):
        ring_shaft(f'tower.step{k}', z, r0, r1, h, n=16, phase=0.2 * k)
        z += h
    # Bastions round the foundation.
    for k in range(8):
        a = math.tau * k / 8 + 0.2
        px, py = bx + math.cos(a) * 17, by + math.sin(a) * 17
        bh = jitter.uniform(16, 24)
        verts = []
        n = 8
        for zz, rr in ((z0, 3.0), (z0 + bh, 2.4), (z0 + bh, 2.9), (z0 + bh + 1.5, 2.9)):
            verts += [V(px + math.cos(math.tau * i / n) * rr, py + math.sin(math.tau * i / n) * rr, zz) for i in range(n)]
        verts.append(V(px, py, z0 + bh + 9))
        faces = grid_faces(4, n, closed=True) + [(3 * n + i, 3 * n + (i + 1) % n, 4 * n) for i in range(n)]
        part(f'tower.bastion{k}', verts, faces, M['tower'], inside=V(px, py, z0 + bh / 2))
    # The shaft, in tiers, each with ribs.
    tiers = ((11, 9, 12), (8.5, 7, 13), (6.5, 5, 12), (4.6, 3.6, 7))
    for k, (r0, r1, h) in enumerate(tiers):
        ring_shaft(f'tower.tier{k}', z, r0, r1, h, n=16)
        # A ledge where it steps in.
        ring_shaft(f'tower.ledge{k}', z + h - 0.8, r1 + 0.9, r1 + 0.9, 0.8, n=16)
        for i in range(12):
            a = math.tau * i / 12 + 0.13
            c0 = V(bx + math.cos(a) * r0, by + math.sin(a) * r0, z)
            c1 = V(bx + math.cos(a) * r1, by + math.sin(a) * r1, z + h - 0.8)
            out = V(math.cos(a), math.sin(a), 0)
            sd = V(-math.sin(a), math.cos(a), 0) * 0.35
            fin = [c0 - sd, c0 + sd, c0 + sd + out * 1.4, c0 - sd + out * 1.4, c1 - sd, c1 + sd, c1 + sd + out * 0.5, c1 - sd + out * 0.5]
            ff = [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7)]
            part(f'tower.rib{k}.{i}', fin, ff, M['tower'], inside=(c0 + c1) / 2 - out * 0.5)
        # Spikes round the ledge.
        for i in range(16):
            a = math.tau * i / 16
            p = V(bx + math.cos(a) * (r1 + 0.7), by + math.sin(a) * (r1 + 0.7), z + h)
            tube(f'tower.spike{k}.{i}', [p, p + V(math.cos(a) * 0.6, math.sin(a) * 0.6, 2.2 + (i % 2) * 1.2)], [0.35, 0.02], M['tower'], n=4)
        z += h
    # The horns, curving up and in round the Eye.
    for s in (-1, 1):
        pts, radii = [], []
        for k in range(10):
            u = k / 9
            pts.append(V(bx + s * (2.4 + 2.2 * math.sin(u * math.pi * 0.8) - 1.2 * u * u), by + 0.6 * u, z + u * 14))
            radii.append(1.5 * (1 - u) + 0.05)
        tube(f'tower.horn{s}', pts, radii, M['tower'], n=7)
    # The Eye: a lidless lens of fire, a slit of dark in it, looking at the board.
    ez = z + 10
    unit, faces = icosphere(2)
    verts = [V(bx + p.x * 1.9, by - 0.4 + p.y * 0.5, ez + p.z * 1.1) for p in unit]
    part('tower.eye', verts, faces, M['eye'], inside=V(bx, by - 0.4, ez))
    pupil = [V(bx + p.x * 0.18, by - 0.75 + p.y * 0.2, ez + p.z * 0.95) for p in unit]
    part('tower.pupil', pupil, faces, M['tower'], inside=V(bx, by - 0.75, ez))


def ranges(M):
    """The mountains round, far off in the haze: smooth ridges with gullies."""
    jitter = random.Random(64)
    bx = 34
    for k in range(14):
        a = jitter.uniform(0, math.tau)
        r = jitter.uniform(85, 120)
        x, y = math.cos(a) * r, math.sin(a) * r
        if abs(x - bx) < 25 and y > 60:
            continue
        if math.hypot(x + 70, y - 55) < 36:
            continue
        R, H = jitter.uniform(22, 32), jitter.uniform(18, 34)
        noise = Noise(700 + k, octaves=3, freq=0.12)
        sx, sy = jitter.uniform(0.6, 1.0), jitter.uniform(0.9, 1.4)

        def surface(rr, aa, R=R, H=H, noise=noise, sx=sx, sy=sy):
            u = rr / R
            ridge = abs(math.sin(aa * 5 + 0.3 * noise(rr, aa * 4)))
            z = H * (1 - u) ** 1.4 * (0.75 + 0.25 * ridge)
            return z + 1.5 * noise(rr * math.cos(aa), rr * math.sin(aa)) * (1 - u) - 3 * u * u

        base = V(x, y, height(x, y) - 3)
        radial(f'range{k}', base, R, surface, [M['doom']], lambda rr, aa: 0, seg=36, rings=12)


# Build -----------------------------------------------------------------------------------------


def build():
    reset()
    M = materials()
    layout = Layout()
    terrain(M)
    checkpoint('ground and fire')
    plates(M)
    checkpoint('crust')
    bank_seams(M)
    checkpoint('seams')
    floor(M)
    checkpoint('floor')
    cracks_in_ash(M)
    checkpoint('cracks in the ash')
    stakes(M, layout)
    checkpoint('stakes')
    spurs(M, layout)
    checkpoint('spurs')
    drifts(M, layout)
    checkpoint('drifts')
    remains(M, layout)
    checkpoint('remains')
    scree(M, layout)
    checkpoint('scree')
    doom(M)
    checkpoint('doom')
    barad_dur(M)
    checkpoint('barad-dur')
    ranges(M)
    checkpoint('ranges')


if __name__ == '__main__':
    build()
    finish_hd('mordor-3', CEILING, smooth=SMOOTH, samples=16)
