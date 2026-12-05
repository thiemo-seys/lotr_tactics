"""Mordor study, tier 1: Faceted, refined (README.md, The tiers). The slopes of Orodruin as today's
arena lays them out (../arenas/mordor.py), still flat-shaded low-poly, with big clear facets, but
more crafted: basalt slabs with bevelled and chipped edges and hewn tops in six tones, cracks that
split the slabs into recessed fissures with glowing floors and ember walls, rivers of fire with
terraced, faceted banks, hot threads and a few cooled crust plates, spurs of several shards each
with strata and a broken face, scree, ash drifts, bones and broken Orc spears beyond the band, Orc
stakes with crossbars and torn rags, Mount Doom with its crater and many flows, and Barad-dûr with
buttresses, a stepped crown, its two horns and the Eye between them."""

import itertools
import math
import os
import random
import sys

from mathutils import Vector
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from arena import (  # noqa: E402
    FLOOR_TOP,
    Layout,
    blob,
    box_distance,
    drum,
    frustum,
    hex_centres,
    hex_frame,
    mountain,
    on_board_or_bench,
    rock,
    smooth,
    zone,
)
from kit import V, bent_tube, material, part, reset, wind  # noqa: E402
from kit import cone as point  # noqa: E402

from hd import finish_hd  # noqa: E402

CEILING = 100000
FLOOR = (12.0, 12.0)
SLAB = 2.0
SLAB_GAP = 0.1
LAVA_Z = -0.75


# The lie of the land -------------------------------------------------------------------------


def centre_far(x):
    return 17.5 + 2.5 * math.sin(x * 0.12)


def centre_right(y):
    return 17.0 + 1.8 * math.sin(y * 0.15 + 1)


def channel(x, y):
    """1 in a river of fire, 0 out of it: one sweeping across the far side, one down the right."""
    far = 1 - smooth(abs(y - centre_far(x)) / 2.6)
    right = (1 - smooth(abs(x - centre_right(y)) / 2.0)) * smooth((y + 30) / 6)
    return max(far, right)


def height(x, y):
    """Today's ground, a little rougher, with the rivers' banks terraced: a shelf of scorched rock
    above the fire, then the drop into it."""
    d = box_distance(x, y, FLOOR)
    rough = 0.6 * math.sin(x * 0.41 + 0.3) * math.sin(y * 0.37 + 0.9) + 0.35 * math.sin(x * 0.9 + y * 0.7)
    fine = 0.12 * math.sin(x * 1.7 + 0.4) * math.sin(y * 1.5 + 1.1)
    base = FLOOR_TOP - 0.1 + smooth(d / 5) * (0.3 + max(rough, -0.35) + fine) + smooth((d - 14) / 25) * 3.5
    c = channel(x, y)
    t = smooth((c - 0.12) / 0.22) * 0.36 + smooth((c - 0.52) / 0.2) * 0.64
    return base - t * (base - LAVA_Z + 1.0)


def axis(fine, reach, grow, limit):
    """Grid lines from -limit to limit: `fine` apart out to `reach`, then each `grow` times the last."""
    half = [0.0]
    step = fine
    while half[-1] < limit - 1e-6:
        x = half[-1] + step
        if x > reach:
            step *= grow
        half.append(min(x, limit))
    return [-x for x in reversed(half[1:])] + half


class Ground:
    """The faceted ground as a mesh and a tree to find heights on it."""

    def __init__(self, M):
        jitter = random.Random(9)
        xs = axis(0.9, 27, 1.17, 90)
        ys = axis(0.9, 27, 1.17, 90)
        nx, ny = len(xs) - 1, len(ys) - 1
        verts, index = [], {}
        for i, x in enumerate(xs):
            for j, y in enumerate(ys):
                edge = i in (0, nx) or j in (0, ny)
                w = 0.24 * min(xs[min(i + 1, nx)] - xs[max(i - 1, 0)], ys[min(j + 1, ny)] - ys[max(j - 1, 0)]) / 2
                ox, oy = (0, 0) if edge else (jitter.uniform(-w, w), jitter.uniform(-w, w))
                index[i, j] = len(verts)
                verts.append(V(x + ox, y + oy, height(x + ox, y + oy)))
        ash = M['ash']
        mats = ash + [M['scorch'], M['ember'], M['rock'][0], M['rock'][1]]
        SCORCH, EMBER, ROCK = len(ash), len(ash) + 1, len(ash) + 2
        faces, fm = [], []
        for i in range(nx):
            for j in range(ny):
                cx, cy = (xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2
                if abs(cx) < 9.2 and abs(cy) < 10.2:
                    continue
                a, b, c, d = index[i, j], index[i + 1, j], index[i + 1, j + 1], index[i, j + 1]
                for tri in ((a, b, c), (a, c, d)) if (i + j) % 2 else ((a, b, d), (b, c, d)):
                    p = [verts[k] for k in tri]
                    n = (p[1] - p[0]).cross(p[2] - p[0])
                    slope = 1 - abs(n.normalized().z) if n.length > 0 else 0
                    mid = (p[0] + p[1] + p[2]) / 3
                    ch = channel(mid.x, mid.y)
                    if max(q.z for q in p) < LAVA_Z + 0.25 and ch > 0.2:
                        m = EMBER
                    elif ch > 0.12 and slope > 0.28:
                        m = ROCK + jitter.randrange(2)
                    elif 0.12 < ch < 0.62:
                        m = SCORCH
                    elif slope > 0.42:
                        m = ROCK + jitter.randrange(2)
                    else:
                        n1 = math.sin(mid.x * 0.29 + mid.y * 0.11) + math.sin(mid.y * 0.33 - mid.x * 0.07)
                        n2 = math.sin(mid.x * 0.83 - mid.y * 0.61)
                        m = 1 if n1 > 0.8 else (2 if n1 < -0.7 else (3 if n2 > 0.55 else (4 if n2 < -0.75 else 0)))
                    faces.append(tri)
                    fm.append(m)
        faces = [f if (verts[f[1]] - verts[f[0]]).cross(verts[f[2]] - verts[f[0]]).z >= 0 else (f[0], f[2], f[1]) for f in faces]
        part('ground', verts, faces, mats, face_mats=fm)
        self.tree = BVHTree.FromPolygons([tuple(v) for v in verts], faces)

    def z(self, x, y):
        hit = self.tree.ray_cast(V(x, y, 400), V(0, 0, -1))
        return hit[0].z if hit[0] is not None else height(x, y)

    def normal(self, x, y):
        hit = self.tree.ray_cast(V(x, y, 400), V(0, 0, -1))
        return hit[1] if hit[1] is not None else V(0, 0, 1)


def surface(G, x, y):
    """The top of whatever is underfoot: a slab of the floor or the ground."""
    if abs(x) < FLOOR[0] - 2.5 and abs(y) < FLOOR[1] - 2.5:
        return FLOOR_TOP
    return max(G.z(x, y), FLOOR_TOP - 0.06) if box_distance(x, y, FLOOR) < 0.1 else G.z(x, y)


# Slabs and fissures ----------------------------------------------------------------------------


def inset(poly, widths):
    """A counter-clockwise outline moved inward by `widths` (one per point, or one for all)."""
    n = len(poly)
    widths = widths if isinstance(widths, (list, tuple)) else [widths] * n
    out = []
    for i in range(n):
        p, v, q = poly[i - 1], poly[i], poly[(i + 1) % n]
        e1, e2 = (v - p).normalized(), (q - v).normalized()
        n1, n2 = V(-e1.y, e1.x, 0), V(-e2.y, e2.x, 0)
        m = n1 + n2
        m = n1 if m.length < 1e-6 else m.normalized()
        out.append(v + m * (widths[i] / max(m.dot(n1), 0.4)))
    return out


def slab_piece(name, outline, place, mats, mat, seed, relief, fissure=(), ember=None, drop=(), spall=1.0):
    """One slab, or one piece of a broken slab, from its outline seen from above (counter-clockwise,
    local to the slab), placed by `place` (local point to world): straight sides, a bevel round the
    top that is deeper at its chips, and a hewn top of a few facets. Sides along the edges in
    `fissure` are split, their lower half in `ember`, the fire showing up the crack. Points in
    `drop` are chips, their bevel taken lower."""
    jitter = random.Random(seed)
    n = len(outline)
    bevel_h = jitter.uniform(0.025, 0.04)
    bevel_w = jitter.uniform(0.04, 0.07)
    top_ring = inset(outline, bevel_w)
    rings = [
        [V(p.x, p.y, -0.17) for p in outline],
        [V(p.x, p.y, -0.05 if fissure else -0.075) for p in outline],
        [V(p.x, p.y, -bevel_h - (jitter.uniform(0.01, 0.025) * spall if i in drop else 0)) for i, p in enumerate(outline)],
        [V(p.x, p.y, (-jitter.uniform(0.02, 0.04) * spall if i in drop else jitter.uniform(-relief, relief) * 0.4)) for i, p in enumerate(top_ring)],
    ]
    verts = [p for r in rings for p in r]
    faces, fm = [], []
    for r in range(3):
        for i in range(n):
            j = (i + 1) % n
            a, b, c, d = r * n + i, r * n + j, (r + 1) * n + j, (r + 1) * n + i
            m = 1 if (r == 0 and i in fissure and ember is not None) else 0
            if r == 2:
                faces += [(a, b, c), (a, c, d)]
                fm += [m, m]
            else:
                faces.append((a, b, c, d))
                fm.append(m)
    centre = sum(top_ring, Vector()) / n
    if relief > 0:
        # The hewn top: a ring halfway in, each point a little up or down, and a fan to the middle.
        mid = [centre.lerp(p, 0.55) + V(0, 0, jitter.uniform(-relief, relief)) for p in rings[3]]
        k = len(verts)
        verts += mid + [V(centre.x, centre.y, jitter.uniform(-relief, relief) * 0.5)]
        for i in range(n):
            j = (i + 1) % n
            a, b, c, d = 3 * n + i, 3 * n + j, k + j, k + i
            faces += [(a, b, c), (a, c, d), (k + i, k + j, k + n)]
            fm += [0, 0, 0]
    else:
        faces.append(tuple(range(3 * n, 4 * n)))
        fm.append(0)
    verts = [place(p) for p in verts]
    return part(name, verts, faces, [mat, ember] if ember is not None else [mat], face_mats=fm)


def slab_place(cx, cy, top, tilt, yaw=0.0):
    from mathutils import Matrix

    turn = Matrix.Rotation(math.radians(yaw), 3, 'Z') @ Matrix.Rotation(math.radians(tilt[1]), 3, 'Y') @ Matrix.Rotation(math.radians(tilt[0]), 3, 'X')
    origin = V(cx, cy, top)
    return lambda p: origin + turn @ p


def chipped_outline(h, jitter, where):
    """A squared slab's outline, half-size `h`, its corners knocked off and its edges notched.
    Returns the points and which of them are chips."""
    corners = [V(-h, -h, 0), V(h, -h, 0), V(h, h, 0), V(-h, h, 0)]
    big = 0.3 if where == 'court' else 0.45
    out, chips = [], set()
    for k in range(4):
        c, nxt, prv = corners[k], corners[(k + 1) % 4], corners[k - 1]
        cut = jitter.uniform(0.12, 0.3 if where == 'court' else 0.42) if jitter.random() < big else jitter.uniform(0.03, 0.07)
        if cut > 0.1:
            chips.update({len(out), len(out) + 1})
        out.append(c + (prv - c).normalized() * cut)
        out.append(c + (nxt - c).normalized() * cut * jitter.uniform(0.7, 1.3))
        along = (nxt - c).normalized()
        inward = V(-along.y, along.x, 0)
        if jitter.random() < 0.4:
            s = jitter.uniform(0.75, 1.15)
            span = jitter.uniform(0.12, 0.26)
            chips.update({len(out), len(out) + 1, len(out) + 2})
            out += [c + along * (s - span / 2), c + along * s + inward * jitter.uniform(0.03, 0.07), c + along * (s + span / 2)]
        else:
            out.append(c + along * jitter.uniform(0.7, 1.3) + inward * jitter.uniform(0.0, 0.015))
    return out, chips


def clip_chain(points, h):
    """The part of a crack (local points) that crosses the square of half-size `h` from one side to
    another: entry, inner points and exit, or None."""
    def inside(p):
        return abs(p.x) <= h and abs(p.y) <= h

    def exit_point(p, q):
        # Where the segment from p (inside) towards q leaves the square.
        d = q - p
        t = 1e9
        for comp in ('x', 'y'):
            dv = getattr(d, comp)
            pv = getattr(p, comp)
            if abs(dv) > 1e-9:
                for wall in (-h, h):
                    s = (wall - pv) / dv
                    if s > 1e-9:
                        t = min(t, s)
        return p + d * t

    chain = None
    for i in range(len(points) - 1):
        p, q = points[i], points[i + 1]
        if chain is None:
            if inside(q) and not inside(p):
                chain = [exit_point(q, p), q]
            elif inside(p) and i == 0:
                chain = [exit_point(p, p + (p - q)), p]
                if inside(q):
                    chain.append(q)
                else:
                    chain.append(exit_point(p, q))
                    return chain
            elif inside(p) and inside(q):
                chain = [p, q]
        else:
            if inside(q):
                chain.append(q)
            else:
                chain.append(exit_point(p, q))
                return chain
    if chain is not None and len(chain) >= 2:
        # The crack ends inside: carry it on to the side.
        p, q = chain[-2], chain[-1]
        if abs(q.x) < h - 1e-6 and abs(q.y) < h - 1e-6:
            chain.append(exit_point(q, q + (q - p)))
        return chain
    return None


def side_of(p, h):
    """Which side of the square a point on its edge is on (0 bottom, 1 right, 2 top, 3 left) and
    how far along it, counter-clockwise."""
    d = [abs(p.y + h), abs(p.x - h), abs(p.y - h), abs(p.x + h)]
    s = d.index(min(d))
    along = [p.x + h, p.y + h, h - p.x, h - p.y][s]
    return s, along


def snap(p, h, keep=0.14):
    """A point on the square's edge, kept `keep` from its corners."""
    s, along = side_of(p, h)
    along = min(max(along, keep), 2 * h - keep)
    return [V(-h + along, -h, 0), V(h, -h + along, 0), V(h - along, h, 0), V(-h, h - along, 0)][s]


def split_square(h, chain, gap):
    """The square of half-size `h` broken along `chain` into two counter-clockwise pieces, drawn
    apart by `gap`. Returns each piece's outline and the indices of its edges along the crack."""
    corners = [V(-h, -h, 0), V(h, -h, 0), V(h, h, 0), V(-h, h, 0)]
    entry, exit_ = snap(chain[0], h), snap(chain[-1], h)
    se, _ = side_of(entry, h)
    sx, _ = side_of(exit_, h)
    if se == sx:
        return None
    inner = chain[1:-1]
    line = [entry] + inner + [exit_]

    def walk(frm, s_from, to, s_to):
        # Corners passed going counter-clockwise from one point on the edge to another.
        out, s = [], s_from
        while s != s_to:
            s = (s + 1) % 4
            out.append(corners[s])
        return out

    # Offsets of the line: its left normal at each point.
    normals = []
    for i, p in enumerate(line):
        a = line[max(i - 1, 0)]
        b = line[min(i + 1, len(line) - 1)]
        d = (b - a).normalized()
        normals.append(V(-d.y, d.x, 0))

    def moved(i, sign):
        p = line[i]
        if i in (0, len(line) - 1):
            s, _ = side_of(p, h)
            tangent = [V(1, 0, 0), V(0, 1, 0), V(-1, 0, 0), V(0, -1, 0)][s]
            k = tangent.dot(normals[i])
            if abs(k) < 1e-6:
                return p
            return p + tangent * (math.copysign(gap / 2, k * sign) / max(abs(k), 0.45))
        return p + normals[i] * sign * gap / 2

    # Piece A runs counter-clockwise from the exit round to the entry, then back along the crack;
    # the crack's left side faces it when the walk turns left, as it does round a square.
    a_corners = walk(exit_, sx, entry, se)
    b_corners = walk(entry, se, exit_, sx)
    # Which side of the line each piece is on.
    mid_a = sum(a_corners, Vector()) / len(a_corners)
    probe = line[len(line) // 2]
    sign_a = 1 if (mid_a - probe).dot(normals[len(line) // 2]) > 0 else -1
    last = len(line) - 1
    a = [moved(last, sign_a)] + a_corners + [moved(0, sign_a)] + [moved(i, sign_a) for i in range(1, last)]
    b = [moved(0, -sign_a)] + b_corners + [moved(last, -sign_a)] + [moved(i, -sign_a) for i in range(last - 1, 0, -1)]
    # Edges along the crack: from the entry (a) or exit (b) back round to the start.
    fa = set(range(len(a_corners) + 1, len(a)))
    fb = set(range(len(b_corners) + 1, len(b)))
    for outline in (a, b):
        area = sum(outline[i].x * outline[(i + 1) % len(outline)].y - outline[(i + 1) % len(outline)].x * outline[i].y for i in range(len(outline)))
        if area <= 0.05:
            return None
    return (a, fa), (b, fb), line


def crack_lines():
    """Cracks across the floor round the board, off the hexes, as today's arena lays them, a little
    longer: each a jagged line of points, some with a branch."""
    jitter = random.Random(31)
    lines = []
    tries = 0
    while len(lines) < 30 and tries < 4000:
        tries += 1
        x, y = jitter.uniform(-11, 11), jitter.uniform(-11, 11)
        if on_board_or_bench(x, y, 1.15):
            continue
        a = jitter.uniform(0, math.tau)
        points = [V(x, y, 0)]
        for _ in range(jitter.randint(4, 8)):
            a += jitter.uniform(-0.55, 0.55)
            step = jitter.uniform(0.35, 0.75)
            p = points[-1] + V(math.cos(a) * step, math.sin(a) * step, 0)
            if on_board_or_bench(p.x, p.y, 1.1) or box_distance(p.x, p.y, (FLOOR[0] - 0.4, FLOOR[1] - 0.4)) > 0:
                break
            points.append(p)
        if len(points) < 3:
            continue
        lines.append(points)
    return lines


def floor(M, G):
    """The floor: hex frames under the hexes, a bed of mortar, slabs chipped and bevelled, some
    broken by the cracks into pieces over glowing fissures."""
    for i, c in enumerate(hex_centres()):
        hex_frame(f'mortar.{i}', c, 0.9, 1.0, FLOOR_TOP - 0.08, FLOOR_TOP + 0.02, M['mortar'])
    bz = FLOOR_TOP - 0.16
    bed = [V(-9.3, -10.3, bz), V(9.3, -10.3, bz), V(9.3, 10.3, bz), V(-9.3, 10.3, bz)]
    part('bed', bed, [(0, 1, 2, 3)], M['mortar'], outward=V(0, 0, 1))

    cracks = crack_lines()
    jitter = random.Random(5)
    h = (SLAB - SLAB_GAP) / 2
    nx, ny = int(FLOOR[0] // SLAB), int(FLOOR[1] // SLAB)
    used = set()
    glow_v, glow_f = [], []
    for i in range(-nx, nx):
        for j in range(-ny, ny):
            cx, cy = (i + 0.5) * SLAB, (j + 0.5) * SLAB
            where = zone(cx, cy)
            out = box_distance(cx, cy, (FLOOR[0] - 3, FLOOR[1] - 3)) / 3
            if jitter.random() < out * 0.9:
                rubble(M, G, cx, cy, jitter.randint(1, 3), 8000 + (i + 20) * 50 + j)
                continue
            sink = jitter.uniform(-0.025, 0.012) + (0 if where == 'court' else jitter.uniform(-0.03, 0))
            tilt = (0, 0) if where == 'court' else (jitter.uniform(-1.2, 1.2), jitter.uniform(-1.2, 1.2))
            top = FLOOR_TOP + sink
            mat = jitter.choice(M['slabs'])
            seed = 3000 + (i + 20) * 50 + j
            relief = 0.006 if where == 'court' else 0.02
            place = slab_place(cx, cy, top, tilt)
            # A crack across this slab breaks it in two.
            broken = None
            for k, line in enumerate(cracks):
                local = [p - V(cx, cy, 0) for p in line]
                chain = clip_chain(local, h)
                if chain is None or len(chain) < 2:
                    continue
                gap = jitter.uniform(0.07, 0.11)
                broken = split_square(h, chain, gap)
                if broken is not None:
                    used.add(k)
                    break
            if broken is None:
                outline, chips = chipped_outline(h, jitter, where)
                slab_piece(f'slab.{i}.{j}', outline, place, M['slabs'], mat, seed, relief, drop=chips, spall=1.0 if where == 'court' else 1.5)
                continue
            (a, fa), (b, fb), line = broken
            other = jitter.choice(M['slabs'])
            settle = slab_place(cx, cy, top - jitter.uniform(0.005, 0.025), (tilt[0] + jitter.uniform(-0.8, 0.8), tilt[1] + jitter.uniform(-0.8, 0.8)))
            slab_piece(f'slab.{i}.{j}.a', a, place, M['slabs'], mat, seed, 0, fissure=fa, ember=M['ember'])
            slab_piece(f'slab.{i}.{j}.b', b, settle, M['slabs'], other if jitter.random() < 0.3 else mat, seed + 1, 0, fissure=fb, ember=M['ember'])
            # The glowing floor of the fissure, a little past the slab's edges into the gaps.
            ends = [line[0] + (line[0] - line[1]).normalized() * 0.07] + line[1:-1] + [line[-1] + (line[-1] - line[-2]).normalized() * 0.07]
            for p, q in itertools.pairwise(ends):
                d = (q - p).normalized()
                nrm = V(-d.y, d.x, 0) * 0.075
                z = top - 0.1
                k = len(glow_v)
                glow_v += [V(cx + p.x, cy + p.y, z) + nrm, V(cx + q.x, cy + q.y, z) + nrm, V(cx + q.x, cy + q.y, z) - nrm, V(cx + p.x, cy + p.y, z) - nrm]
                glow_f.append((k, k + 1, k + 2, k + 3))
    part('fissures', glow_v, glow_f, M['crack'], outward=V(0, 0, 1))


def rubble(M, G, cx, cy, count, seed):
    """Where a slab of the floor's ragged edge is gone, its broken pieces lie tipped in the ash."""
    jitter = random.Random(seed)
    for k in range(count):
        x, y = cx + jitter.uniform(-0.6, 0.6), cy + jitter.uniform(-0.6, 0.6)
        if on_board_or_bench(x, y, 1.5):
            continue
        h = jitter.uniform(0.2, 0.42)
        n = jitter.randint(5, 7)
        outline = []
        for s in range(n):
            a = math.tau * s / n + jitter.uniform(-0.3, 0.3)
            r = h * jitter.uniform(0.7, 1.25)
            outline.append(V(math.cos(a) * r, math.sin(a) * r, 0))
        tilt = (jitter.uniform(-14, 14), jitter.uniform(-14, 14))
        place = slab_place(x, y, surface(G, x, y) + jitter.uniform(-0.02, 0.05), tilt, yaw=jitter.uniform(0, 360))
        slab_piece(f'rubble.{seed}.{k}', outline, place, M['slabs'], jitter.choice(M['slabs']), seed * 3 + k, 0.012, drop={jitter.randrange(n)}, spall=1.5)


def ground_cracks(M, G):
    """Glowing cracks in the ash beyond the floor, each a bright thread between dark lips."""
    jitter = random.Random(33)
    verts, faces, fm = [], [], []
    made = tries = 0
    while made < 30 and tries < 4000:
        tries += 1
        x, y = jitter.uniform(-30, 30), jitter.uniform(-24, 32)
        if box_distance(x, y, FLOOR) < 0.6 or channel(x, y) > 0.02 or abs(x) > 26 and abs(y) > 20:
            continue
        a = jitter.uniform(0, math.tau)
        points = [(x, y)]
        for _ in range(jitter.randint(6, 12)):
            a += jitter.uniform(-0.5, 0.5)
            step = jitter.uniform(0.35, 0.7)
            px, py = points[-1][0] + math.cos(a) * step, points[-1][1] + math.sin(a) * step
            if box_distance(px, py, FLOOR) < 0.4 or channel(px, py) > 0.05:
                break
            points.append((px, py))
        if len(points) < 4:
            continue
        width = jitter.uniform(0.04, 0.08)
        last = len(points) - 1
        rows = []
        for k, (px, py) in enumerate(points):
            q = points[min(k + 1, last)]
            p0 = points[max(k - 1, 0)]
            d = V(q[0] - p0[0], q[1] - p0[1], 0).normalized()
            nrm = V(-d.y, d.x, 0)
            taper = 0.3 if k in (0, last) else 1.0
            z = G.z(px, py)
            c = V(px, py, z + 0.012)
            w = width * taper
            rows.append([c - nrm * (w + 0.09), c - nrm * w + V(0, 0, 0.01), c + nrm * w + V(0, 0, 0.01), c + nrm * (w + 0.09)])
            rows[-1][0].z = G.z(rows[-1][0].x, rows[-1][0].y) + 0.01
            rows[-1][3].z = G.z(rows[-1][3].x, rows[-1][3].y) + 0.01
            rows[-1][1].z = c.z + 0.035
            rows[-1][2].z = c.z + 0.035
            rows[-1].insert(2, c - V(0, 0, 0.0))
        # Rows: outer lip, lip edge, floor, lip edge, outer lip.
        for k in range(last):
            base = len(verts) + k * 5
            for s in range(4):
                a0, a1, b1, b0 = base + s, base + s + 1, base + 5 + s + 1, base + 5 + s
                faces.append((a0, a1, b1, b0))
                fm.append(1 if s in (1, 2) else 0)
        for r in rows:
            verts += r
        made += 1
    faces = wind(verts, faces, outward=V(0, 0, 1))
    part('groundcracks', verts, faces, [M['mortar'], M['crack']], face_mats=fm)


# Rivers of fire --------------------------------------------------------------------------------


def lava(M, G):
    """The rivers' surface: a fine sheet near the board, coarser beyond, rippled along the flow,
    with a hot thread wandering down each river's middle."""
    jitter = random.Random(4)
    mats = [M['lava'], M['lavahot'], M['lavadim']]

    def sheet(name, xs, ys, hot):
        verts, faces, fm = [], [], []
        ny = len(ys)
        for x in xs:
            for y in ys:
                verts.append(V(x, y, LAVA_Z + jitter.uniform(-0.04, 0.04) + 0.05 * math.sin(x * 0.7 + y * 0.25) * math.sin(y * 0.9 - x * 0.2)))
        for i in range(len(xs) - 1):
            for j in range(ny - 1):
                a, b, c, d = i * ny + j, (i + 1) * ny + j, (i + 1) * ny + j + 1, i * ny + j + 1
                mx, my = (xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2
                if height(mx, my) > LAVA_Z + 0.6 and all(height(xs[i + u], ys[j + w]) > LAVA_Z + 0.3 for u in (0, 1) for w in (0, 1)):
                    continue
                m = hot(mx, my)
                for tri in ((a, b, c), (a, c, d)) if (i + j) % 2 else ((a, b, d), (b, c, d)):
                    faces.append(tri)
                    fm.append(m)
        part(name, verts, wind(verts, faces, outward=V(0, 0, 1)), mats, face_mats=fm)

    def hot_far(x, y):
        off = y - centre_far(x) - 0.7 * math.sin(x * 0.31 + 1.0)
        if abs(off) < 0.42:
            return 1
        return 2 if abs(y - centre_far(x)) > 1.9 else 0

    def hot_right(x, y):
        off = x - centre_right(y) - 0.5 * math.sin(y * 0.37)
        if abs(off) < 0.36 and y < 13:
            return 1
        return 2 if abs(x - centre_right(y)) > 1.45 else 0

    xs = axis(0.9, 30, 1.2, 90)
    sheet('lava.far', xs, [13.5 + k * (11.0 / 12) for k in range(13)], hot_far)
    ys = [y for y in axis(0.9, 30, 1.2, 90) if y < 13.5] + [13.5]
    xr = [12.0 + k * (10.0 / 11) for k in range(12)]
    # The right river's grid runs the other way: x across, y along.
    verts_xs = xr
    sheet('lava.right', verts_xs, ys, hot_right)


def crusts(M, G):
    """A few cooled crust plates riding the fire, in rafts of two or three with glowing seams."""
    jitter = random.Random(81)
    made = tries = 0
    while made < 46 and tries < 6000:
        tries += 1
        if jitter.random() < 0.65:
            x = jitter.uniform(-34, 34)
            y = centre_far(x) + jitter.uniform(-1.6, 1.6)
        else:
            y = jitter.uniform(-30, 12)
            x = centre_right(y) + jitter.uniform(-1.2, 1.2)
        if channel(x, y) < 0.55:
            continue
        for k in range(jitter.randint(1, 3)):
            px, py = x + jitter.uniform(-0.9, 0.9) * k, y + jitter.uniform(-0.6, 0.6) * k
            r = jitter.uniform(0.35, 0.85)
            n = jitter.randint(6, 8)
            outline = []
            for s in range(n):
                a = math.tau * s / n + jitter.uniform(-0.25, 0.25)
                rr = r * jitter.uniform(0.65, 1.15)
                outline.append(V(px + math.cos(a) * rr * 1.3, py + math.sin(a) * rr, 0))
            if any(height(p.x, p.y) > LAVA_Z - 0.15 for p in outline):
                continue
            z = LAVA_Z + jitter.uniform(0.04, 0.07)
            top = inset(outline, jitter.uniform(0.05, 0.1))
            rings = [[V(p.x, p.y, LAVA_Z - 0.08) for p in outline], [V(p.x, p.y, z) for p in outline], [V(p.x, p.y, z + jitter.uniform(0.02, 0.05)) for p in top]]
            verts = [p for ring in rings for p in ring]
            faces = []
            for r_ in range(2):
                for s in range(n):
                    t = (s + 1) % n
                    faces.append((r_ * n + s, r_ * n + t, (r_ + 1) * n + t, (r_ + 1) * n + s))
            c = sum(top, Vector()) / n
            verts.append(V(c.x, c.y, z + jitter.uniform(0.04, 0.09)))
            faces += [(2 * n + s, 2 * n + (s + 1) % n, 3 * n) for s in range(n)]
            fm = [1] * n + [0] * (len(faces) - n)
            part(f'crust.{made}.{k}', verts, faces, [M['crust'], M['ember']], face_mats=fm, inside=V(c.x, c.y, LAVA_Z))
        made += 1


# Rock ------------------------------------------------------------------------------------------


def shard(name, base, r, h, lean, M, seed, n=6):
    """A shard of black rock: a leaning, tapering prism in bands of strata, each band stepping in a
    little, its top snapped off along a slanting broken face of fresher rock."""
    jitter = random.Random(seed)
    stations = [(0.0, 1.0), (0.3, 0.8), (0.33, 0.72), (0.62, 0.52), (0.65, 0.45)]
    cut_dir = jitter.uniform(0, math.tau)
    cut_slope = jitter.uniform(0.25, 0.55)
    top_t = jitter.uniform(0.82, 0.95)
    phase = jitter.uniform(0, math.tau)
    radii = [jitter.uniform(0.75, 1.2) for _ in range(n)]
    angles = [phase + math.tau * i / n + jitter.uniform(-0.2, 0.2) for i in range(n)]
    rings = []
    for t, k in stations:
        centre = base + V(lean[0] * t, lean[1] * t, h * t)
        rings.append([centre + V(math.cos(a) * r * k * q, math.sin(a) * r * k * q, 0) for a, q in zip(angles, radii)])
    # The broken top: a plane through the shaft at top_t, slanting along cut_dir.
    centre = base + V(lean[0] * top_t, lean[1] * top_t, h * top_t)
    k = 0.3
    top = []
    for a, q in zip(angles, radii):
        off = V(math.cos(a) * r * k * q, math.sin(a) * r * k * q, 0)
        top.append(centre + off + V(0, 0, math.cos(a - cut_dir) * r * k * q * cut_slope * 3))
    rings.append(top)
    verts = [p for ring in rings for p in ring]
    faces, fm = [], []
    tones = [jitter.randrange(len(M['rock'])) for _ in range(len(rings))]
    for s in range(len(rings) - 1):
        for i in range(n):
            j = (i + 1) % n
            a, b, c, d = s * n + i, s * n + j, (s + 1) * n + j, (s + 1) * n + i
            faces += [(a, b, c), (a, c, d)]
            m = tones[s] if s not in (1, 3) else tones[s + 1]
            fm += [m, m]
    # The broken face, fresher rock, with a low peak.
    last = (len(rings) - 1) * n
    verts.append(sum(top, Vector()) / n + V(0, 0, r * 0.06))
    faces += [(last + i, last + (i + 1) % n, len(verts) - 1) for i in range(n)]
    fm += [len(M['rock'])] * n
    return part(name, verts, faces, M['rock'] + [M['broken']], face_mats=fm, inside=base + V(lean[0] * 0.3, lean[1] * 0.3, h * 0.3))


def spur(M, G, name, x, y, h, r, seed):
    """A spur of black rock: three to five leaning shards together, scree at their feet."""
    jitter = random.Random(seed)
    count = jitter.randint(3, 5)
    for k in range(count):
        if k == 0:
            ox, oy, hh, rr = 0, 0, h, r
        else:
            a = jitter.uniform(0, math.tau)
            d = r * jitter.uniform(0.5, 1.0)
            ox, oy = math.cos(a) * d, math.sin(a) * d
            hh, rr = h * jitter.uniform(0.35, 0.8), r * jitter.uniform(0.45, 0.75)
        lean = (ox * 0.4 + jitter.uniform(-0.18, 0.18) * hh, oy * 0.4 + jitter.uniform(-0.18, 0.18) * hh)
        z = G.z(x + ox, y + oy) - 0.25
        shard(f'{name}.{k}', V(x + ox, y + oy, z), rr, hh, lean, M, seed * 7 + k, n=jitter.choice((5, 6, 6)))
    for k in range(jitter.randint(3, 6)):
        a = jitter.uniform(0, math.tau)
        d = r * jitter.uniform(1.1, 1.9)
        px, py = x + math.cos(a) * d, y + math.sin(a) * d
        if channel(px, py) > 0.1:
            continue
        s = jitter.uniform(0.12, 0.35) * r
        rock(f'{name}.scree{k}', (px, py, G.z(px, py) + s * 0.3), (s * 1.3, s, s * 0.7), jitter.choice(M['rock']), seed * 13 + k)


def spurs(M, G, layout):
    jitter = random.Random(41)
    placed = tries = 0
    while placed < 60 and tries < 8000:
        tries += 1
        x, y = jitter.uniform(-42, 42), jitter.uniform(-36, 42)
        if zone(x, y) != 'open' or abs(x) < 12.5 and abs(y) < 12.5 or channel(x, y) > 0.05 or not layout.free(x, y, 2.0):
            continue
        d = box_distance(x, y, FLOOR)
        layout.take(x, y, 2.0)
        spur(M, G, f'spur{placed}', x, y, jitter.uniform(2.5, 4.5) + d * 0.18, jitter.uniform(0.7, 1.3), 500 + placed)
        placed += 1
    # Low shards in the band, under the knee.
    placed = tries = 0
    while placed < 28 and tries < 5000:
        tries += 1
        x, y = jitter.uniform(-10.6, 10.6), jitter.uniform(-11.2, 11.2)
        if zone(x, y) != 'low' or abs(x) < 9.4 and abs(y) < 10.4 or on_board_or_bench(x, y, 1.6) or not layout.free(x, y, 0.6):
            continue
        layout.take(x, y, 0.6)
        h = jitter.uniform(0.5, 1.0)
        r = jitter.uniform(0.22, 0.36)
        shard(f'shard{placed}', V(x, y, FLOOR_TOP - 0.08), r, h, (jitter.uniform(-0.15, 0.15), jitter.uniform(-0.15, 0.15)), M, 700 + placed, n=5)
        if jitter.random() < 0.6:
            a = jitter.uniform(0, math.tau)
            sx, sy = x + math.cos(a) * r * 1.4, y + math.sin(a) * r * 1.4
            shard(f'shard{placed}.b', V(sx, sy, FLOOR_TOP - 0.08), r * 0.6, h * 0.55, (math.cos(a) * 0.12, math.sin(a) * 0.12), M, 760 + placed, n=5)
        placed += 1


def scatter(M, G, layout):
    """Stones over the floor and the ash: pebbles in the court, bigger beyond."""
    jitter = random.Random(71)
    placed = tries = 0
    while placed < 320 and tries < 16000:
        tries += 1
        x, y = jitter.uniform(-30, 30), jitter.uniform(-26, 30)
        if on_board_or_bench(x, y) or not layout.free(x, y, 0.2) or channel(x, y) > 0.05:
            continue
        where = zone(x, y)
        if where == 'court' and jitter.random() < 0.5:
            continue
        s = jitter.uniform(0.06, 0.12) if where == 'court' else jitter.uniform(0.1, 0.3 if where == 'low' else 0.55)
        z = surface(G, x, y)
        rock(f'stone.{placed}', (x, y, z + s * 0.4), (s * 1.2, s, s * 0.7), jitter.choice(M['rock']), 900 + placed)
        if where == 'open' and jitter.random() < 0.5:
            # A few chips round a bigger stone.
            for k in range(jitter.randint(1, 3)):
                a = jitter.uniform(0, math.tau)
                px, py = x + math.cos(a) * s * 1.8, y + math.sin(a) * s * 1.8
                t = s * jitter.uniform(0.2, 0.4)
                rock(f'stone.{placed}.{k}', (px, py, surface(G, px, py) + t * 0.3), (t * 1.2, t, t * 0.7), jitter.choice(M['rock']), 1900 + placed * 4 + k)
        placed += 1


def drifts(M, G):
    """Low drifts of ash blown over the floor's ragged edge and banked against the spurs."""
    jitter = random.Random(91)
    made = tries = 0
    while made < 56 and tries < 5000:
        tries += 1
        x, y = jitter.uniform(-22, 22), jitter.uniform(-20, 24)
        d = box_distance(x, y, (FLOOR[0] - 1.5, FLOOR[1] - 1.5))
        if d <= 0 or d > 8 or zone(x, y) == 'court' or on_board_or_bench(x, y, 1.6) or channel(x, y) > 0.03:
            continue
        rx, ry = jitter.uniform(0.6, 1.6), jitter.uniform(0.4, 1.0)
        blob(f'drift.{made}', V(x, y, surface(G, x, y) - 0.04), (rx, ry, jitter.uniform(0.1, 0.2)), jitter.choice(M['ash'][:2] + [M['ash'][3]]), 4000 + made, n=7, rings=2)
        made += 1


# Orc leavings ----------------------------------------------------------------------------------


def stakes(M, G, layout):
    """Iron stakes with crossbars and torn red rags, the Orcs' marks, along the floor's edge beyond
    the band."""
    jitter = random.Random(51)
    from arena import block

    for k, (x, y) in enumerate([(-12.0, 11.8), (12.0, 11.8), (-12.0, -11.8), (12.0, -11.8), (-12.4, 1.0), (-5.0, -12.6), (5.5, -12.6), (-6, 12.4)]):
        layout.take(x, y, 0.5)
        h = jitter.uniform(3.2, 4.2)
        z0 = surface(G, x, y) - 0.1
        tilt = (jitter.uniform(-6, 6), jitter.uniform(-6, 6))
        block(f'stake{k}', (x, y, z0 + h / 2), (0.16, 0.16, h), M['iron'], tilt=tilt, chamfer=0.03)
        top = V(x, y, z0 + h) + V(math.radians(tilt[1]) * h / 2, -math.radians(tilt[0]) * h / 2, 0)
        point(f'stake{k}.tip', top - V(0, 0, 0.05), top + V(0, 0, 0.55), 0.13, M['iron'], n=4, phase=45)
        bar = top - V(0, 0, 0.75)
        block(f'stake{k}.bar', (bar.x, bar.y, bar.z), (0.1, 1.3, 0.1), M['iron'], yaw=jitter.uniform(-8, 8), tilt=(jitter.uniform(-8, 8), 0), chamfer=0.02)
        for s in (-1, 1):
            end = bar + V(0, s * 0.62, 0)
            point(f'stake{k}.barb{s}', end, end + V(0, s * 0.18, 0.32), 0.05, M['iron'], n=3)
        # The rag: three torn strips hanging from the crossbar.
        verts, faces = [], []
        sway = jitter.uniform(-0.12, 0.12)
        for s in range(3):
            y0, y1 = -0.55 + s * 0.38, -0.55 + s * 0.38 + jitter.uniform(0.3, 0.36)
            length = jitter.uniform(0.9, 1.6)
            kk = len(verts)
            row = [bar + V(0.07, y0, -0.03), bar + V(0.07, y1, -0.03)]
            mid = [bar + V(0.07 + sway * 0.5, y0 + 0.03, -length * 0.5), bar + V(0.07 + sway * 0.5, y1 - 0.02, -length * 0.55)]
            tip = [bar + V(0.07 + sway, (y0 + y1) / 2 + jitter.uniform(-0.06, 0.06), -length)]
            verts += row + mid + tip
            faces += [(kk, kk + 1, kk + 3, kk + 2), (kk + 2, kk + 3, kk + 4)]
        part(f'stake{k}.rag', verts, faces, M['rag'], outward=V(1, 0, 0))
        # A skull on the spike, now and then.
        if k % 3 == 0:
            skull = top + V(0, 0, 0.12)
            blob(f'stake{k}.skull', skull, (0.13, 0.16, 0.13), M['bone'], 5000 + k, n=6, rings=2)


def bones(M, G, layout):
    """Bones and broken Orc spears in the ash beyond the band: a beast's ribcage now and then, loose
    bones, skulls, and spears lying or stuck in the ground."""
    jitter = random.Random(61)

    def spot(near):
        for _ in range(400):
            x, y = jitter.uniform(-near, near), jitter.uniform(-near * 0.85, near)
            if zone(x, y) == 'open' and box_distance(x, y, (10.6, 11.2)) > 0.4 and channel(x, y) < 0.03 and layout.free(x, y, 0.8):
                return x, y
        return None

    for k in range(5):
        p = spot(22)
        if p is None:
            continue
        x, y = p
        layout.take(x, y, 1.6)
        a = jitter.uniform(0, math.tau)
        u, v = V(math.cos(a), math.sin(a), 0), V(-math.sin(a), math.cos(a), 0)
        z = surface(G, x, y)
        spine = [V(x, y, z) + u * (t - 1.0) + V(0, 0, 0.22 + 0.1 * math.sin(t * 2.2)) for t in (0.0, 0.5, 1.0, 1.5, 2.0)]
        bent_tube(f'ribs{k}.spine', spine, [0.06, 0.07, 0.075, 0.07, 0.05], M['bone'], n=4, start='cap', end='cap')
        for r in range(6):
            t = 0.25 + r * 0.28
            root = V(x, y, z) + u * (t - 1.0) + V(0, 0, 0.26 + 0.1 * math.sin(t * 2.2))
            size = 0.55 - abs(r - 2.2) * 0.07
            for side in (-1, 1):
                if jitter.random() < 0.18:
                    continue
                pts = []
                for s in range(4):
                    th = math.radians(100 - s * 38)
                    pts.append(root + v * side * size * (1 - math.cos(math.radians(100) - th)) * 0.8 + V(0, 0, size * (math.sin(th) - math.sin(math.radians(100))) * 0.9) + u * s * 0.04)
                pts[-1].z = max(pts[-1].z, surface(G, pts[-1].x, pts[-1].y) + 0.02)
                bent_tube(f'ribs{k}.{r}.{side}', pts, [0.03, 0.028, 0.024, 0.016], M['bone'], n=3, end=pts[-1] + (pts[-1] - pts[-2]).normalized() * 0.08)
        skull = V(x, y, z) + u * 1.4 + v * 0.3 + V(0, 0, 0.12)
        blob(f'ribs{k}.skull', skull, (0.32, 0.17, 0.14), M['bone'], 5100 + k, n=6, rings=2)
        point(f'ribs{k}.horn', skull + u * 0.1 + V(0, 0, 0.08), skull + u * -0.25 + v * 0.25 + V(0, 0, 0.3), 0.05, M['bone'], n=4)

    # Loose bones and skulls.
    for k in range(26):
        p = spot(20)
        if p is None:
            continue
        x, y = p
        layout.take(x, y, 0.3)
        z = surface(G, x, y)
        a = jitter.uniform(0, math.tau)
        u = V(math.cos(a), math.sin(a), 0)
        if k % 4 == 3:
            blob(f'skull{k}', V(x, y, z + 0.09), (0.13, 0.11, 0.1), M['bone'], 5200 + k, n=6, rings=2)
            continue
        length = jitter.uniform(0.35, 0.6)
        s, e = V(x, y, z + 0.035) - u * length / 2, V(x, y, z + 0.035) + u * length / 2
        drum(f'bone{k}', s, e, 0.025, M['bone'], n=4, chamfer=0.01)
        for end in (s, e):
            blob(f'bone{k}.knob{end.x:.2f}', end, (0.05, 0.05, 0.04), M['bone'], 5300 + k, n=4, rings=1)

    # Broken spears.
    for k in range(22):
        p = spot(24)
        if p is None:
            continue
        x, y = p
        layout.take(x, y, 0.4)
        z = surface(G, x, y)
        a = jitter.uniform(0, math.tau)
        u = V(math.cos(a), math.sin(a), 0)
        if jitter.random() < 0.45:
            # Stuck in the ash, leaning, snapped off.
            tilt = jitter.uniform(0.25, 0.7)
            d = (u * math.sin(tilt) + V(0, 0, math.cos(tilt))).normalized()
            length = jitter.uniform(0.9, 1.8)
            drum(f'spear{k}', V(x, y, z - 0.2), V(x, y, z - 0.2) + d * length, 0.032, M['wood'], n=4, broken=0.12, seed=6000 + k)
        else:
            length = jitter.uniform(1.2, 2.2)
            base = V(x, y, z + 0.03)
            tip = base + u * length
            tip.z = surface(G, tip.x, tip.y) + 0.03
            drum(f'spear{k}', base, tip, 0.03, M['wood'], n=4, broken=0.1, seed=6000 + k)
            head = base - u * 0.02
            d = (base - tip).normalized()
            point(f'spear{k}.head', head, head + d * 0.42, 0.075, M['iron'], n=4, squash=0.35)
            point(f'spear{k}.barb', head + d * 0.12, head + d * 0.02 + V(-d.y, d.x, 0) * 0.14, 0.03, M['iron'], n=3)


# Far off ---------------------------------------------------------------------------------------


def doom(M, G):
    """Mount Doom, burning, off to the left: a faceted cone with a broken crater, its fire, and
    rivers of fire down its flanks, some forking."""
    jitter = random.Random(61)
    cx, cy = -70.0, 55.0
    base_z = height(cx, cy) - 2
    H, R = 47.0, 34.0
    n = 18
    profile = [(0.0, 1.0), (0.12, 0.8), (0.26, 0.6), (0.42, 0.44), (0.58, 0.32), (0.72, 0.23), (0.84, 0.17), (0.93, 0.13), (0.96, 0.12), (0.9, 0.085)]
    verts, faces, fm = [], [], []
    for r, (t, k) in enumerate(profile):
        for i in range(n):
            a = math.tau * i / n + jitter.uniform(-0.08, 0.08)
            q = k * (jitter.uniform(0.86, 1.14) if r < 8 else jitter.uniform(0.92, 1.08))
            z = H * t * (jitter.uniform(0.96, 1.04) if 0 < r < 8 else 1.0)
            if r == 8:
                z = H * t * jitter.uniform(0.94, 1.03)
            verts.append(V(cx + math.cos(a) * R * q, cy + math.sin(a) * R * q, base_z + z))
    for r in range(len(profile) - 1):
        for i in range(n):
            j = (i + 1) % n
            a, b, c, d = r * n + i, r * n + j, (r + 1) * n + j, (r + 1) * n + i
            faces += [(a, b, c), (a, c, d)]
            m = 1 if r >= 7 and jitter.random() < 0.4 else 0
            fm += [m, m]
    mountain_obj = part('doom', verts, faces, [M['doom'], M['doomrock']], face_mats=fm, inside=V(cx, cy, base_z + H * 0.3))
    pool = (len(profile) - 1) * n
    pool_verts = [verts[pool + i] for i in range(n)]
    c = sum(pool_verts, Vector()) / n - V(0, 0, 0.4)
    part('doom.fire', pool_verts + [c], [(i, (i + 1) % n, n) for i in range(n)], M['lavahot'], outward=V(0, 0, 1))
    tree = BVHTree.FromPolygons([tuple(v) for v in verts], faces)

    def on_flank(a, t):
        # The point on the flank at angle `a` and height share `t`, a little proud of it.
        z = base_z + H * t
        start = V(cx + math.cos(a) * R * 1.5, cy + math.sin(a) * R * 1.5, z)
        hit = tree.ray_cast(start, V(-math.cos(a), -math.sin(a), 0))
        if hit[0] is None:
            return None
        return hit[0] + hit[1] * 0.5

    flows = 0
    for k in range(7):
        a0 = math.radians(-120 + k * 37 + jitter.uniform(-10, 10))
        t_start = jitter.uniform(0.78, 0.9)
        steps = 14
        pts = []
        a = a0
        for s in range(steps + 1):
            t = t_start * (1 - s / steps)
            a += jitter.uniform(-0.05, 0.05)
            p = on_flank(a, max(t, 0.01))
            if p is not None:
                pts.append((p, 0.3 + 1.2 * s / steps * jitter.uniform(0.8, 1.2)))
        if len(pts) < 4:
            continue
        lava_strip(f'doom.flow{k}', pts, M['lava'])
        flows += 1
        if jitter.random() < 0.55:
            # A fork, splitting off partway down.
            s0 = jitter.randint(4, 8)
            fork = []
            a = math.atan2(pts[s0][0].y - cy, pts[s0][0].x - cx)
            da = jitter.choice((-1, 1)) * 0.025
            for s in range(s0, steps + 1):
                t = t_start * (1 - s / steps)
                a += da
                p = on_flank(a, max(t, 0.01))
                if p is not None:
                    fork.append((p, 0.25 + 0.8 * (s - s0) / steps))
            if len(fork) >= 3:
                lava_strip(f'doom.fork{k}', fork, M['lavadim'])
    # Sammath Naur's door, a glow in the side facing the board.
    a = math.atan2(-cy, -cx)
    p = on_flank(a, 0.66)
    if p is not None:
        out = V(math.cos(a), math.sin(a), 0)
        side = V(-out.y, out.x, 0)
        door = [p - side * 1.2, p + side * 1.2, p + side * 0.8 + V(0, 0, 2.4), p - side * 0.8 + V(0, 0, 2.4)]
        part('doom.door', door, [(0, 1, 2, 3)], M['eye'], outward=out)
    # Smoke rising from the crater: a few faceted puffs, dark.
    for k in range(5):
        c = V(cx + jitter.uniform(-3, 3) + k * 2.5, cy + jitter.uniform(-3, 3) + k * 1.5, base_z + H + 4 + k * 5.5)
        r = 4 + k * 1.6
        blob(f'doom.smoke{k}', c, (r, r * 0.9, r * 0.55), M['smoke'], 7000 + k, n=7, rings=3)
    return mountain_obj


def lava_strip(name, pts, mat):
    """A ribbon of fire along points on a slope, each (point, half-width)."""
    verts, faces = [], []
    for k, (p, w) in enumerate(pts):
        q = pts[min(k + 1, len(pts) - 1)][0]
        o = pts[max(k - 1, 0)][0]
        d = (q - o)
        d.z = 0
        d = d.normalized() if d.length > 1e-6 else V(1, 0, 0)
        side = V(-d.y, d.x, 0)
        verts += [p + side * w, p - side * w]
    for k in range(len(pts) - 1):
        faces.append((2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2))
    part(name, verts, faces, mat, outward=V(0, 0, 1))


def barad_dur(M, G):
    """Barad-dûr far behind: a stepped plinth, a shaft girt with buttresses in tiers, a stepped crown
    of spikes, and two horns curving up round the Eye."""
    bx, by = 34.0, 92.0
    z = height(bx, by) - 1
    T, trim = M['tower'], M['towertrim']
    frustum('tower.plinth0', V(bx, by, z), 13, 11.5, 4, T, n=8, phase=22.5)
    frustum('tower.plinth1', V(bx, by, z + 4), 10.5, 9.2, 5, trim, n=8, phase=22.5)
    frustum('tower.base', V(bx, by, z + 9), 8.2, 6.0, 12, T, n=8, phase=22.5)
    frustum('tower.mid', V(bx, by, z + 21), 5.6, 3.8, 26, T, n=8, phase=22.5)
    for k, (zz, r) in enumerate(((z + 21, 5.9), (z + 33, 5.0), (z + 45, 4.1))):
        frustum(f'tower.band{k}', V(bx, by, zz - 0.6), r, r * 0.97, 1.2, trim, n=8, phase=22.5)
    # Buttresses at the eight corners, stepping in at each tier.
    for k in range(8):
        a = math.radians(22.5 + 45 * k)
        out, side = V(math.cos(a), math.sin(a), 0), V(-math.sin(a), math.cos(a), 0)
        foot = V(bx, by, z + 9)
        profile = [(0, 5.0, 4.0, 0.9), (9, 3.2, 3.6, 0.8), (9.6, 2.4, 3.2, 0.7), (20, 1.4, 2.8, 0.6), (20.6, 0.9, 2.5, 0.5), (32, 0.2, 2.1, 0.4)]
        rings = []
        for hgt, reach, inner, w in profile:
            c = foot + V(0, 0, hgt)
            rings.append([c + out * inner - side * w, c + out * (inner + reach) - side * w, c + out * (inner + reach) + side * w, c + out * inner + side * w])
        verts = [p for r in rings for p in r]
        faces = []
        for r in range(len(rings) - 1):
            for i in range(4):
                j = (i + 1) % 4
                faces.append((r * 4 + i, r * 4 + j, (r + 1) * 4 + j, (r + 1) * 4 + i))
        faces.append(tuple(range(len(verts) - 4, len(verts))))
        part(f'tower.buttress{k}', verts, faces, T, inside=lambda p, foot=foot: V(foot.x, foot.y, p.z))
    # The crown: steps flaring out, then in, spikes round its rim.
    top = z + 47
    frustum('tower.neck', V(bx, by, top), 3.8, 5.2, 2.5, trim, n=8, phase=22.5)
    frustum('tower.crown0', V(bx, by, top + 2.5), 5.2, 4.8, 1.5, T, n=8, phase=22.5)
    frustum('tower.crown1', V(bx, by, top + 4), 4.2, 3.9, 1.6, T, n=8, phase=22.5)
    frustum('tower.crown2', V(bx, by, top + 5.6), 3.3, 2.9, 1.6, T, n=8, phase=22.5)
    for k in range(8):
        a = math.radians(22.5 + 45 * k)
        for r, zz, hh in ((4.9, top + 4, 2.6), (3.9, top + 5.6, 2.0)):
            p = V(bx + math.cos(a) * r, by + math.sin(a) * r, zz)
            point(f'tower.spike{k}.{r}', p, p + V(math.cos(a) * 0.6, math.sin(a) * 0.6, hh), 0.45, T, n=4, back=None)
    # The horns, rising from the crown's sides and curving in over the Eye.
    for s in (-1, 1):
        pts = [V(bx + s * 2.2, by, top + 6), V(bx + s * 3.0, by, top + 10), V(bx + s * 3.1, by - 0.3, top + 14), V(bx + s * 2.4, by - 0.6, top + 17.5), V(bx + s * 1.2, by - 0.8, top + 19.5)]
        bent_tube(f'tower.horn{s}', pts, [1.1, 0.9, 0.7, 0.45, 0.25], T, n=5, end=pts[-1] + V(-s * 0.9, -0.2, 0.6))
        # A smaller tine off each horn.
        point(f'tower.tine{s}', pts[1] + V(s * 0.3, 0, 0), pts[1] + V(s * 2.2, -0.2, 2.8), 0.35, T, n=4, back=None)
    # The Eye: a lidless slit of fire between the horns.
    eye = V(bx, by - 0.9, top + 12)
    verts = [eye + V(0, 0, 2.6), eye + V(1.0, -0.15, 0), eye + V(0, 0, -2.6), eye + V(-1.0, -0.15, 0), eye + V(0, 0.4, 0), eye + V(0, -0.6, 0)]
    part('tower.eye', verts, [(0, 1, 5), (1, 2, 5), (2, 3, 5), (3, 0, 5), (1, 0, 4), (2, 1, 4), (3, 2, 4), (0, 3, 4)], M['eye'], inside=eye)
    pupil = [eye + V(0, -0.65, 1.8), eye + V(0.16, -0.7, 0), eye + V(0, -0.65, -1.8), eye + V(-0.16, -0.7, 0)]
    part('tower.pupil', pupil, [(0, 1, 2, 3)], M['tower'], outward=V(0, -1, 0))


def ranges(M):
    """Mountain ranges round, as today's, with a lower shoulder beside each peak."""
    jitter = random.Random(62)
    bx = 34
    for k in range(16):
        a = jitter.uniform(0, math.tau)
        r = jitter.uniform(85, 120)
        x, y = math.cos(a) * r, math.sin(a) * r
        if abs(x - bx) < 25 and y > 60 or math.hypot(x + 70, y - 55) < 40:
            continue
        mats = [M['doom'], M['doomrock']]
        mountain(f'range{k}', V(x, y, height(x, y) - 2), jitter.uniform(22, 32), jitter.uniform(18, 34), mats, 70 + k, snow=0.7, n=10)
        a2 = a + jitter.choice((-1, 1)) * jitter.uniform(0.12, 0.2)
        mountain(f'range{k}.b', V(math.cos(a2) * r * 1.05, math.sin(a2) * r * 1.05, height(x, y) - 2), jitter.uniform(16, 24), jitter.uniform(12, 22), mats, 170 + k, n=8)


# Build -----------------------------------------------------------------------------------------


def build():
    reset()
    M = {
        'slabs': [material(f'slab{i}', c, roughness=0.9) for i, c in enumerate((0x3E3532, 0x4A3F3A, 0x352E2B, 0x443935, 0x504540, 0x2F2826))],
        'mortar': material('mortar', 0x1C1715, roughness=1.0),
        'ash': [material(f'ash{i}', c, roughness=1.0) for i, c in enumerate((0x3A302C, 0x4A3D36, 0x2B2421, 0x423631, 0x332A26))],
        'scorch': material('scorch', 0x5A2A18, roughness=1.0),
        'ember': material('ember', 0x4A1A0E, roughness=0.9, emission=0xC8320A, emission_strength=0.9),
        'rock': [material(f'rock{i}', c, roughness=0.9) for i, c in enumerate((0x2C2624, 0x3A322E, 0x241F1D, 0x332B28))],
        'broken': material('broken', 0x4A403B, roughness=0.85),
        'crust': material('crust', 0x251C19, roughness=1.0),
        'lava': material('lava', 0xFF5A14, roughness=0.6, emission=0xFF4A0A, emission_strength=3.0),
        'lavahot': material('lavahot', 0xFF9A3A, roughness=0.5, emission=0xFF7A1E, emission_strength=3.6),
        'lavadim': material('lavadim', 0xD8400E, roughness=0.7, emission=0xE0380A, emission_strength=2.2),
        'crack': material('crack', 0xE0460E, roughness=0.8, emission=0xFF5010, emission_strength=2.2),
        'iron': material('iron', 0x2B2725, roughness=0.6, metallic=0.15),
        'rag': material('rag', 0x5A1E16, roughness=1.0),
        'bone': material('bone', 0x8A7F70, roughness=0.95),
        'wood': material('wood', 0x3E2F25, roughness=0.95),
        'eye': material('eye', 0xFF8A2A, roughness=0.5, emission=0xFF7A1A, emission_strength=5.0),
        'doom': material('doom', 0x2E2522, roughness=1.0),
        'doomrock': material('doomrock', 0x3A2C27, roughness=1.0),
        'smoke': material('smoke', 0x241C1A, roughness=1.0),
        'tower': material('tower', 0x1E1A19, roughness=0.8),
        'towertrim': material('towertrim', 0x2A2321, roughness=0.8),
    }
    G = Ground(M)
    floor(M, G)
    ground_cracks(M, G)
    lava(M, G)
    crusts(M, G)
    layout = Layout()
    stakes(M, G, layout)
    spurs(M, G, layout)
    bones(M, G, layout)
    drifts(M, G)
    scatter(M, G, layout)
    doom(M, G)
    barad_dur(M, G)
    ranges(M)


if __name__ == '__main__':
    build()
    finish_hd('mordor-1', CEILING, smooth=set())
