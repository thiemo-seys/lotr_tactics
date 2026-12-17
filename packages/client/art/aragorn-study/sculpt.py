import math

import numpy as np

F32 = np.float32


def vec(*xs):
    return np.array(xs, dtype=np.float64)


def unit(v):
    v = np.asarray(v, dtype=np.float64)
    return v / np.linalg.norm(v)


def rotation(axis, degrees):
    x, y, z = unit(axis)
    a = math.radians(degrees)
    c, s, t = math.cos(a), math.sin(a), 1 - math.cos(a)
    return np.array([
        [c + x * x * t, x * y * t - z * s, x * z * t + y * s],
        [y * x * t + z * s, c + y * y * t, y * z * t - x * s],
        [z * x * t - y * s, z * y * t + x * s, c + z * z * t],
    ])


def basis(axis, toward):
    w = unit(axis)
    u = np.asarray(toward, dtype=np.float64) - np.dot(toward, w) * w
    u = unit(u)
    return np.stack([u, np.cross(w, u), w], axis=1)


def smin(a, b, k):
    if k <= 0:
        return np.minimum(a, b)
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * (k * 0.25)


def smax(a, b, k):
    return -smin(-a, -b, k)


def blend_min(a, b, k, band):
    hard = np.minimum(a, b)
    if k <= 0:
        return hard
    return np.where(hard >= band - k, hard, smin(a, b, k))


def blend_max(a, b, k, band):
    return -blend_min(-a, -b, k, band)


def widest(node):
    found = getattr(node, 'k', 0.0)
    for name in ('children', 'cuts', 'masks'):
        for c in getattr(node, name, ()):
            found = max(found, widest(c))
    for name in ('base', 'child'):
        c = getattr(node, name, None)
        if c is not None:
            found = max(found, widest(c))
    return found


def length(v):
    return np.sqrt(np.einsum('...i,...i->...', v, v))


class Node:
    def bounds(self):
        raise NotImplementedError

    def at(self, p):
        raise NotImplementedError

    def fill(self, grid, i0, i1):
        w0, w1 = grid.window(*grow(self.bounds(), grid.band), i0, i1)
        out = np.full(tuple(i1 - i0), grid.band, F32)
        if np.any(w1 <= w0):
            return out
        values = self.at(grid.points(w0, w1))
        out[tuple(slice(a - b, c - b) for a, c, b in zip(w0, w1, i0))] = np.clip(values, -grid.band, grid.band)
        return out


def grow(box, by):
    lo, hi = box
    return np.asarray(lo) - by, np.asarray(hi) + by


class Sphere(Node):
    def __init__(self, centre, radius):
        self.c, self.r = np.asarray(centre, F32), float(radius)

    def bounds(self):
        return self.c - self.r, self.c + self.r

    def at(self, p):
        return length(p - self.c) - self.r


class Ellipsoid(Node):
    def __init__(self, centre, radii, turn=None):
        self.c = np.asarray(centre, F32)
        self.r = np.asarray(radii, F32)
        self.m = np.eye(3) if turn is None else np.asarray(turn)

    def bounds(self):
        reach = np.abs(self.m) @ self.r
        return self.c - reach, self.c + reach

    def at(self, p):
        q = (p - self.c) @ self.m.astype(F32)
        k0 = length(q / self.r)
        k1 = length(q / (self.r * self.r))
        return k0 * (k0 - 1) / np.maximum(k1, 1e-9)


class Cone(Node):
    def __init__(self, a, b, ra, rb=None):
        self.a, self.b = np.asarray(a, F32), np.asarray(b, F32)
        self.ra = float(ra)
        self.rb = float(ra if rb is None else rb)

    def bounds(self):
        r = max(self.ra, self.rb)
        return np.minimum(self.a, self.b) - r, np.maximum(self.a, self.b) + r

    def at(self, p):
        ba = self.b - self.a
        l2 = float(np.dot(ba, ba))
        rr = self.ra - self.rb
        a2 = l2 - rr * rr
        pa = p - self.a
        y = pa @ ba
        z = y - l2
        x2 = np.einsum('...i,...i->...', pa * l2 - y[..., None] * ba, pa * l2 - y[..., None] * ba)
        y2 = y * y * l2
        z2 = z * z * l2
        k = math.copysign(1.0, rr) * rr * rr * x2 if rr != 0 else np.zeros_like(x2)
        far = np.sign(z) * a2 * z2 > k
        near = np.sign(y) * a2 * y2 < k
        d = (np.sqrt(np.maximum(x2 * a2 / l2, 0)) + y * rr) / l2 - self.ra
        d = np.where(near, np.sqrt(x2 + y2) / l2 - self.ra, d)
        return np.where(far, np.sqrt(x2 + z2) / l2 - self.rb, d).astype(F32)


class Box(Node):
    def __init__(self, centre, half, turn=None, round=0.0):
        self.c = np.asarray(centre, F32)
        self.h = np.asarray(half, F32)
        self.m = np.eye(3) if turn is None else np.asarray(turn)
        self.round = float(round)

    def bounds(self):
        reach = np.abs(self.m) @ self.h
        return self.c - reach, self.c + reach

    def at(self, p):
        q = np.abs((p - self.c) @ self.m.astype(F32)) - self.h + self.round
        outside = length(np.maximum(q, 0))
        inside = np.minimum(np.max(q, axis=-1), 0)
        return outside + inside - self.round


class Torus(Node):
    def __init__(self, centre, axis, major, minor, squash=(1.0, 1.0)):
        self.c = np.asarray(centre, F32)
        self.m = basis(axis, [1, 0, 0] if abs(unit(axis)[0]) < 0.9 else [0, 1, 0])
        self.R, self.r = float(major), float(minor)
        self.squash = np.asarray(squash, F32)

    def bounds(self):
        reach = self.R + self.r
        return self.c - reach, self.c + reach

    def at(self, p):
        q = (p - self.c) @ self.m.astype(F32)
        ring = np.sqrt((q[..., 0] / self.squash[0]) ** 2 + (q[..., 1] / self.squash[1]) ** 2)
        ring = ring * min(self.squash) - self.R
        return np.sqrt(ring * ring + q[..., 2] * q[..., 2]) - self.r


class Slab(Node):
    def __init__(self, point, normal, reach=4.0, around=None):
        self.p = np.asarray(point, F32)
        self.n = unit(normal).astype(F32)
        self.reach = reach
        self.around = self.p if around is None else np.asarray(around, F32)

    def bounds(self):
        return self.around - self.reach, self.around + self.reach

    def at(self, p):
        return (p - self.p) @ self.n


class Union(Node):
    def __init__(self, children, k=0.0):
        self.children = [c for c in children if c is not None]
        self.k = float(k)

    def bounds(self):
        los, his = zip(*(c.bounds() for c in self.children))
        return np.min(los, axis=0), np.max(his, axis=0)

    def at(self, p):
        d = self.children[0].at(p)
        for c in self.children[1:]:
            d = smin(d, c.at(p), self.k)
        return d

    def fill(self, grid, i0, i1):
        out = np.full(tuple(i1 - i0), grid.band, F32)
        for c in self.children:
            w0, w1 = grid.window(*grow(c.bounds(), grid.band + self.k), i0, i1)
            if np.any(w1 <= w0):
                continue
            where = tuple(slice(a - b, c_ - b) for a, c_, b in zip(w0, w1, i0))
            out[where] = np.clip(blend_min(out[where], c.fill(grid, w0, w1), self.k, grid.band),
                                 -grid.band, grid.band)
        return out


class Cut(Node):
    def __init__(self, base, cuts, k=0.0):
        self.base = base
        self.cuts = cuts if isinstance(cuts, list) else [cuts]
        self.k = float(k)

    def bounds(self):
        return self.base.bounds()

    def at(self, p):
        d = self.base.at(p)
        for c in self.cuts:
            d = smax(d, -c.at(p), self.k)
        return d

    def fill(self, grid, i0, i1):
        out = self.base.fill(grid, i0, i1)
        for c in self.cuts:
            w0, w1 = grid.window(*grow(c.bounds(), grid.band + self.k), i0, i1)
            if np.any(w1 <= w0):
                continue
            where = tuple(slice(a - b, c_ - b) for a, c_, b in zip(w0, w1, i0))
            out[where] = np.clip(blend_max(out[where], -c.fill(grid, w0, w1), self.k, grid.band),
                                 -grid.band, grid.band)
        return out


class Keep(Node):
    def __init__(self, base, masks, k=0.0):
        self.base = base
        self.masks = masks if isinstance(masks, list) else [masks]
        self.k = float(k)

    def bounds(self):
        lo, hi = self.base.bounds()
        for m in self.masks:
            mlo, mhi = m.bounds()
            lo, hi = np.maximum(lo, mlo), np.minimum(hi, mhi)
        return lo, hi

    def at(self, p):
        d = self.base.at(p)
        for m in self.masks:
            d = smax(d, m.at(p), self.k)
        return d

    def fill(self, grid, i0, i1):
        out = self.base.fill(grid, i0, i1)
        for m in self.masks:
            out = np.clip(blend_max(out, m.fill(grid, i0, i1), self.k, grid.band), -grid.band, grid.band)
        return out


class Offset(Node):
    def __init__(self, child, by):
        self.child, self.by = child, float(by)

    def bounds(self):
        return grow(self.child.bounds(), max(self.by, 0))

    def at(self, p):
        return self.child.at(p) - self.by

    def fill(self, grid, i0, i1):
        return np.clip(self.child.fill(grid, i0, i1) - self.by, -grid.band, grid.band)


class Shell(Node):
    def __init__(self, child, thickness):
        self.child, self.t = child, float(thickness)

    def bounds(self):
        return grow(self.child.bounds(), self.t)

    def at(self, p):
        return np.abs(self.child.at(p)) - self.t

    def fill(self, grid, i0, i1):
        return np.clip(np.abs(self.child.fill(grid, i0, i1)) - self.t, -grid.band, grid.band)


class Warp(Node):
    def __init__(self, child, amount, reach, region=None, slope=None):
        self.child, self.amount, self.reach, self.region, self.slope = child, amount, float(reach), region, slope

    def bounds(self):
        return grow(self.child.bounds(), self.reach)

    def extra(self, p):
        extra = self.amount(p)
        if self.region is not None:
            extra = extra * self.region(p)
        return extra

    def push(self, p, d):
        extra = self.extra(p)
        if self.slope is None:
            return d + extra
        return (d + extra) / np.sqrt(1 + self.slope(p))

    def at(self, p):
        return self.push(p, self.child.at(p))

    def fill(self, grid, i0, i1):
        base = self.child.fill(grid, i0, i1)
        near = np.abs(base) < grid.band * 0.999
        if not near.any():
            return base
        p = grid.points(i0, i1)[near]
        base[near] = np.clip(self.push(p, base[near]), -grid.band, grid.band)
        return base


class Moved(Node):
    def __init__(self, child, turn=None, shift=(0, 0, 0)):
        self.child = child
        self.m = np.eye(3) if turn is None else np.asarray(turn)
        self.t = np.asarray(shift, dtype=np.float64)

    def bounds(self):
        lo, hi = self.child.bounds()
        corners = np.array([[x, y, z] for x in (lo[0], hi[0]) for y in (lo[1], hi[1]) for z in (lo[2], hi[2])])
        moved = corners @ self.m.T + self.t
        return moved.min(axis=0), moved.max(axis=0)

    def at(self, p):
        return self.child.at(((p - self.t) @ self.m).astype(F32))


class Squash(Node):
    def __init__(self, child, centre, scale):
        self.child = child
        self.c = np.asarray(centre, F32)
        self.s = np.asarray(scale, F32)

    def bounds(self):
        lo, hi = self.child.bounds()
        return self.c + (np.asarray(lo) - self.c) * self.s, self.c + (np.asarray(hi) - self.c) * self.s

    def at(self, p):
        return self.child.at(self.c + (p - self.c) / self.s) * float(self.s.min())


class Grid:
    def __init__(self, lo, hi, voxel, band):
        self.lo = np.asarray(lo, dtype=np.float64)
        self.voxel = float(voxel)
        self.band = float(band)
        self.shape = np.array([int(math.ceil((top - low) / voxel)) + 1 for low, top in zip(lo, hi)])

    def window(self, lo, hi, i0, i1):
        a = np.floor((np.asarray(lo) - self.lo) / self.voxel).astype(int)
        b = np.ceil((np.asarray(hi) - self.lo) / self.voxel).astype(int) + 1
        return np.maximum(a, i0), np.minimum(b, i1)

    def points(self, i0, i1):
        axes = [(self.lo[d] + self.voxel * np.arange(i0[d], i1[d])).astype(F32) for d in range(3)]
        return np.stack(np.meshgrid(*axes, indexing='ij'), axis=-1)

    def sample(self, node, chunk=48):
        values = np.empty(tuple(self.shape), F32)
        for x0 in range(0, self.shape[0], chunk):
            i0 = np.array([x0, 0, 0])
            i1 = np.array([min(x0 + chunk, self.shape[0]), self.shape[1], self.shape[2]])
            values[x0:i1[0]] = node.fill(self, i0, i1)
        return values


class Noise:
    def __init__(self, seed=0):
        rng = np.random.default_rng(seed)
        self.perm = np.tile(rng.permutation(256), 2).astype(np.int32)
        g = rng.normal(size=(256, 3))
        self.grad = (g / np.linalg.norm(g, axis=1, keepdims=True)).astype(F32)

    def __call__(self, p):
        p = np.asarray(p, F32)
        cell = np.floor(p)
        f = p - cell
        c = cell.astype(np.int64) & 255
        u = f * f * f * (f * (f * 6 - 15) + 10)
        perm, grad = self.perm, self.grad
        total = np.zeros(p.shape[:-1], F32)
        for dx in (0, 1):
            wx = u[..., 0] if dx else 1 - u[..., 0]
            px = perm[c[..., 0] + dx]
            for dy in (0, 1):
                wy = wx * (u[..., 1] if dy else 1 - u[..., 1])
                py = perm[px + c[..., 1] + dy]
                for dz in (0, 1):
                    w = wy * (u[..., 2] if dz else 1 - u[..., 2])
                    g = grad[perm[py + c[..., 2] + dz]]
                    off = f - np.array([dx, dy, dz], F32)
                    total += w * np.einsum('...i,...i->...', g, off)
        return total

    def fbm(self, p, octaves=4, lacunarity=2.0, gain=0.5):
        total, amp, scale = 0.0, 1.0, 1.0
        p = np.asarray(p, F32)
        for o in range(octaves):
            total = total + amp * self(p * scale + o * 17.31)
            amp *= gain
            scale *= lacunarity
        return total


def surface_nets(values, lo, voxel):
    inside = values < 0
    n = np.array(values.shape)
    cells = tuple(n - 1)
    sums = np.zeros(cells + (3,), F32)
    counts = np.zeros(cells, F32)
    for axis in range(3):
        a = np.take(values, np.arange(n[axis] - 1), axis=axis)
        b = np.take(values, np.arange(1, n[axis]), axis=axis)
        cross = np.take(inside, np.arange(n[axis] - 1), axis=axis) != np.take(inside, np.arange(1, n[axis]), axis=axis)
        t = np.where(cross, a / np.where(cross, a - b, 1), 0).astype(F32)
        mask = cross.astype(F32)
        others = [d for d in range(3) if d != axis]
        for s0 in (0, 1):
            for s1 in (0, 1):
                where = [slice(None)] * 3
                where[others[0]] = slice(s0, s0 + cells[others[0]])
                where[others[1]] = slice(s1, s1 + cells[others[1]])
                where = tuple(where)
                counts += mask[where]
                sums[..., axis] += t[where]
                sums[..., others[0]] += s0 * mask[where]
                sums[..., others[1]] += s1 * mask[where]
    active = counts > 0
    index = np.full(cells, -1, np.int64)
    index[active] = np.arange(int(active.sum()))
    rel = sums[active] / counts[active][:, None]
    verts = (np.asarray(lo, F32) + voxel * (np.argwhere(active).astype(F32) + rel)).astype(F32)
    quads = []
    for axis in range(3):
        o0, o1 = [d for d in range(3) if d != axis]
        a = np.take(inside, np.arange(n[axis] - 1), axis=axis)
        b = np.take(inside, np.arange(1, n[axis]), axis=axis)
        edges = np.argwhere(a != b)
        keep = (edges[:, o0] > 0) & (edges[:, o0] < n[o0] - 1) & (edges[:, o1] > 0) & (edges[:, o1] < n[o1] - 1)
        edges = edges[keep]
        flip = a[tuple(edges.T)]
        ring = []
        for d0, d1 in ((-1, -1), (0, -1), (0, 0), (-1, 0)):
            c = edges.copy()
            c[:, o0] += d0
            c[:, o1] += d1
            ring.append(index[tuple(c.T)])
        q = np.stack(ring, axis=1)
        cyclic = (o0 + 1) % 3 == o1
        if not cyclic:
            flip = ~flip
        q[~flip] = q[~flip][:, ::-1]
        quads.append(q)
    return verts, np.concatenate(quads)


def taubin(verts, quads, rounds=4, lam=0.5, mu=-0.53, pinned=None):
    edges = np.concatenate([quads[:, [0, 1]], quads[:, [1, 2]], quads[:, [2, 3]], quads[:, [3, 0]]])
    edges = np.concatenate([edges, edges[:, ::-1]])
    degree = np.bincount(edges[:, 0], minlength=len(verts)).astype(F32)
    degree[degree == 0] = 1
    v = verts.astype(F32).copy()
    n = len(v)
    for _ in range(rounds):
        for factor in (lam, mu):
            near = v[edges[:, 1]]
            total = np.stack([np.bincount(edges[:, 0], weights=near[:, d], minlength=n) for d in range(3)], axis=1)
            step = total.astype(F32) / degree[:, None] - v
            if pinned is not None:
                step[pinned] = 0
            v += factor * step
    return v


def sculpt(node, voxel, band=None, pad=None, smooth=3):
    band = max(band or 0.0, 6 * voxel, 2.5 * widest(node))
    pad = pad if pad is not None else 3 * voxel
    lo, hi = node.bounds()
    grid = Grid(np.asarray(lo) - pad, np.asarray(hi) + pad, voxel, band)
    values = grid.sample(node)
    verts, quads = surface_nets(values, grid.lo, voxel)
    if smooth:
        verts = taubin(verts, quads, smooth)
    return verts, quads


def centres(verts, quads):
    return verts[quads].mean(axis=1)


def nearest(parts, points, chunk=200000):
    out = np.empty(len(points), np.int32)
    for s in range(0, len(points), chunk):
        p = points[s:s + chunk].astype(F32)
        out[s:s + chunk] = np.argmin(np.stack([part.at(p) for part in parts]), axis=0)
    return out
