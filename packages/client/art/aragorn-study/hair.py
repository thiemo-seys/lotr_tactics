import math

import face
import numpy as np
from sculpt import Ellipsoid, Noise, Union, Warp, unit, vec

ATLAS = 2048
LONG = 8
SHORT = 16
SPLIT = 0.25
DARK = np.array([0.026, 0.017, 0.012])
MID = np.array([0.05, 0.034, 0.024])
LIGHT = np.array([0.1, 0.072, 0.05])
GREY = np.array([0.24, 0.23, 0.22])


def tile(kind, index):
    if kind == 'long':
        width = 1.0 / LONG
        return index * width, (index + 1) * width, SPLIT, 1.0
    width = 1.0 / SHORT
    return index * width, (index + 1) * width, 0.0, SPLIT


def strands(w, h, count, rng, reach=(0.72, 1.0), clump=0.55, wave=3.0, thick=(1.1, 2.0), curl=1.6, scatter=0.0):
    cover = np.zeros(h * w, np.float64)
    total = np.zeros(h * w, np.float64)
    paint = np.zeros((h * w, 3), np.float64)
    rows = np.arange(h, dtype=np.float64)
    for _ in range(count):
        x0 = np.clip(rng.normal(0.5, 0.2), 0.06, 0.94) * w
        tip = h * rng.uniform(*reach)
        start = h * rng.uniform(0, scatter)
        t = np.clip((rows - start) / (tip - start), 0, 1)
        target = w * (0.5 + rng.normal(0, 0.06))
        x = x0 + (target - x0) * clump * t ** 1.4
        x += wave * math.sqrt(w / 256) * np.sin(2 * math.pi * curl * t + rng.uniform(0, 2 * math.pi)) * (0.3 + t)
        x += rng.normal(0, 0.6) * t * w * 0.04
        radius = rng.uniform(*thick) * 0.5 * (1 - 0.7 * t ** 2)
        live = (rows < tip) & (rows >= start)
        shade = rng.choice(4, p=[0.5, 0.38, 0.1, 0.02])
        colour = (DARK, MID, LIGHT, GREY)[shade] * rng.uniform(0.85, 1.15)
        root = np.clip(rows / (0.18 * h), 0, 1)[:, None]
        tone = colour * (0.55 + 0.45 * root)
        for offset in range(-2, 3):
            column = np.floor(x).astype(np.int64) + offset
            amount = np.clip(radius + 0.5 - np.abs(column + 0.5 - x), 0, 1) * live
            ok = (column >= 0) & (column < w) & (amount > 0)
            index = rows[ok].astype(np.int64) * w + column[ok]
            a = np.minimum(amount[ok], 0.98)
            cover += np.bincount(index, -np.log1p(-a), h * w)
            total += np.bincount(index, a, h * w)
            for c in range(3):
                paint[:, c] += np.bincount(index, a * tone[ok, c], h * w)
    alpha = 1 - np.exp(-cover)
    colour = np.where(total[:, None] > 1e-6, paint / np.maximum(total, 1e-9)[:, None], DARK)
    return colour.reshape(h, w, 3), alpha.reshape(h, w)


def encode(linear):
    linear = np.clip(linear, 0, 1)
    return np.where(linear <= 0.0031308, 12.92 * linear, 1.055 * linear ** (1 / 2.4) - 0.055)


def atlas(size=ATLAS, seed=5):
    rng = np.random.default_rng(seed)
    out = np.zeros((size, size, 4), np.float32)
    top = int(size * (1 - SPLIT))
    w = size // LONG
    for k in range(LONG):
        colour, alpha = strands(w, top, 170 + 14 * k, rng, clump=0.35 + 0.05 * k, wave=4.5, curl=1.2 + 0.15 * k,
                                scatter=0.05)
        out[:top, k * w:(k + 1) * w, :3] = colour
        out[:top, k * w:(k + 1) * w, 3] = alpha
    w = size // SHORT
    low = size - top
    for k in range(SHORT):
        colour, alpha = strands(w, low, 46 + 3 * k, rng, reach=(0.55, 1.0), clump=0.25, wave=1.4, thick=(0.9, 1.5),
                                curl=0.6, scatter=0.35)
        out[top:, k * w:(k + 1) * w, :3] = colour
        out[top:, k * w:(k + 1) * w, 3] = alpha
    out[..., :3] = encode(out[..., :3])
    return np.flipud(out)


END = -0.2
FACE = Ellipsoid((0, -0.075, -0.04), (0.058, 0.06, 0.105))
AXIS = vec(0, 0.005, 0.015)
STRANDS = Noise(31)
HAIRLINE = [(0.0, 0.07), (0.5, 0.064), (0.8, 0.04), (0.93, 0.012), (1.02, -0.032), (1.12, -0.032), (1.22, 0.026),
            (1.5, 0.028), (1.75, -0.022), (2.3, -0.062), (math.pi, -0.078)]


def hairline(theta):
    a, z = zip(*HAIRLINE)
    return np.interp(np.abs(theta), a, z)


def angle(p):
    return np.arctan2(p[..., 0], -p[..., 1])


def scalp(p):
    return p[..., 2] > hairline(angle(p))


def scalp_cover(p, jitter):
    return smoothstep((p[..., 2] - hairline(angle(p))) / 0.01 + 0.35 + 0.3 * jitter)


def beard(p):
    x, y, z = p[..., 0], p[..., 1], p[..., 2]
    cheek_line = -0.006 - 0.5 * np.clip(-y - 0.005, 0, None)
    lips = (np.abs(x) < 0.0235) & (z > -0.08) & (z < -0.0555) & (y < -0.083)
    above_mouth = (z > -0.047) & (np.abs(x) < 0.03)
    neck = (z < -0.092) & (y > -0.04 + 0.35 * (z + 0.092))
    return (z < cheek_line) & (y < 0.012) & (z > -0.14) & ~lips & ~above_mouth & ~neck


def moustache(p):
    x, y, z = p[..., 0], p[..., 1], p[..., 2]
    return (z < -0.0465) & (z > -0.0585) & (np.abs(x) < 0.031) & (y < -0.082)


def smoothstep(x):
    t = np.clip(x, 0, 1)
    return t * t * (3 - 2 * t)


def beard_density(p, edge=0.005):
    x, y, z = p[..., 0], p[..., 1], p[..., 2]
    ax = np.abs(x)
    cheek_line = -0.006 - 0.5 * np.clip(-y - 0.005, 0, None)
    lips = np.maximum.reduce([ax - 0.0235, -0.08 - z, z + 0.0555, y + 0.083])
    above = np.maximum(-0.047 - z, ax - 0.03)
    neck = np.maximum(z + 0.092, -0.04 + 0.35 * (z + 0.092) - y)
    jaw = np.minimum.reduce([cheek_line - z, 0.012 - y, z + 0.132, lips, above, neck])
    lip = np.minimum.reduce([z + 0.0585, -0.0465 - z, 0.031 - ax, -0.082 - y])
    return smoothstep(np.maximum(jaw, lip) / edge)


def whiskers(p):
    return STRANDS(np.asarray(p) * np.array([420.0, 420.0, 70.0]))


def beard_depth(p):
    y, z = p[..., 1], p[..., 2]
    chin = smoothstep((-0.085 - z) / 0.03) * smoothstep((-0.03 - y) / 0.04)
    return 0.0024 + 0.004 * chin + 0.0009 * whiskers(p)


def bearded(node):
    return Warp(node, lambda p: -beard_depth(p) * beard_density(p), 0.0095)


def brow_roots(side, count):
    out = []
    for k in range(count):
        t = k / (count - 1)
        x = side * (0.012 + 0.04 * t)
        z = 0.0185 + 0.006 * math.sin(math.pi * min(1.0, t * 1.3)) - 0.004 * t
        out.append((vec(x, -0.094 + 0.024 * t ** 1.6, z), t))
    return out


def gradient(node, p, h=4e-4):
    g = np.zeros_like(p)
    for i in range(3):
        e = np.zeros(3)
        e[i] = h
        g[:, i] = (node.at(p + e) - node.at(p - e)) / (2 * h)
    return g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-9)


def surface(points, node):
    p = np.array(points, np.float64)
    for _ in range(4):
        p -= gradient(node, p) * node.at(p)[:, None]
    return p, gradient(node, p)


def grow(roots, normals, lengths, starts, node, lift, steps=12, stiffness=0.55, body=None, to_world=None):
    paths = np.zeros((len(roots), steps + 1, 3))
    paths[:, 0] = roots + normals * lift[:, None] * 0.35
    d = starts.copy()
    down = np.array([0.0, 0.0, -1.0])
    for k in range(1, steps + 1):
        f = k / steps
        bend = (1 - stiffness) * (0.25 + 0.75 * f)
        d = d * (1 - bend) + down * bend
        d /= np.linalg.norm(d, axis=1, keepdims=True)
        p = paths[:, k - 1] + d * (lengths / steps)[:, None]
        for _ in range(3):
            dist = node.at(p)
            inside = dist < lift
            if inside.any():
                p[inside] += gradient(node, p[inside]) * (lift[inside] - dist[inside])[:, None]
            if body is not None:
                world = to_world(p)
                dist = body.at(world)
                hit = dist < 0.006
                if hit.any():
                    g = gradient(body, world[hit])
                    p[hit] += to_local_dir(g, to_world) * (0.006 - dist[hit])[:, None]
        step = p - paths[:, k - 1]
        d = step / np.maximum(np.linalg.norm(step, axis=1, keepdims=True), 1e-9)
        paths[:, k] = p
    return paths


def to_local_dir(g, to_world):
    m = to_world.matrix
    return g @ m


class Placement:
    def __init__(self, m, t):
        self.matrix = np.asarray(m, np.float64)
        self.shift = np.asarray(t, np.float64)

    def __call__(self, p):
        return np.asarray(p) @ self.matrix.T + self.shift


def card_strip(path, out, width, taper=0.55, twist=0.0):
    n = len(path)
    verts, normals = [], []
    for i in range(n):
        if i == 0:
            d = path[1] - path[0]
        elif i == n - 1:
            d = path[-1] - path[-2]
        else:
            d = path[i + 1] - path[i - 1]
        d = unit(d)
        o = unit(out[i] - np.dot(out[i], d) * d)
        side = unit(np.cross(d, o))
        a = twist * i / (n - 1)
        side = side * math.cos(a) + o * math.sin(a)
        half = 0.5 * width * (1 - (1 - taper) * i / (n - 1))
        verts += [path[i] - side * half, path[i] + side * half]
        normals += [out[i], out[i]]
    return np.array(verts), np.array(normals)


def layer_paths(rng, on_scalp, node, hull, count, lift, spread, body, place, fly=False, steps=12):
    pick = on_scalp[rng.choice(len(on_scalp), count, replace=False)]
    roots, normals = surface(pick, node)
    side = np.where(np.abs(roots[:, 0]) < 0.008, rng.choice([-1.0, 1.0], len(roots)), np.sign(roots[:, 0]))
    front = np.clip(-roots[:, 1] / 0.09, 0, 1)
    wish = np.stack([side * (0.6 + 0.9 * front), 0.35 + 0.9 * front, -np.ones(len(roots)) * (1 - 0.6 * front)],
                    axis=1)
    wish += rng.normal(0, 0.18, wish.shape)
    tangent = wish - normals * np.sum(wish * normals, axis=1, keepdims=True)
    starts = tangent / np.linalg.norm(tangent, axis=1, keepdims=True) + normals * 0.12
    starts /= np.linalg.norm(starts, axis=1, keepdims=True)
    lengths = (1.1 * (roots[:, 2] - END) + 0.02 * front) * rng.uniform(0.88, 1.12, len(roots))
    if fly:
        lengths *= rng.uniform(0.75, 1.15, len(roots))
    lifts = np.full(len(roots), lift) + rng.uniform(0, spread * 0.5, len(roots))
    return grow(roots, normals, lengths, starts, hull, lifts, steps=steps, body=body, to_world=place, stiffness=0.3)


def guides(head_mesh, m, t, body=None, seed=8, count=120, lift=0.012, steps=9):
    rng = np.random.default_rng(seed)
    node = face.head()
    local = np.asarray(head_mesh, np.float64)
    return layer_paths(rng, local[scalp(local)], node, Union([node, FACE]), count, lift, 0.008, body,
                       Placement(m, t), steps=steps)


def build(head_mesh, m, t, body=None, seed=21, budget=1.0, beard_cards=500):
    rng = np.random.default_rng(seed)
    node = bearded(face.head())
    hull = Union([node, FACE])
    place = Placement(m, t)
    local = np.asarray(head_mesh, np.float64)
    cards = []
    on_scalp = local[scalp(local)]
    layers = [(int(170 * budget), 0.003, 0.004, (0.028, 0.036), 'inner'),
              (int(150 * budget), 0.007, 0.006, (0.028, 0.038), 'mid'),
              (int(110 * budget), 0.012, 0.008, (0.024, 0.034), 'outer'),
              (int(40 * budget), 0.017, 0.01, (0.008, 0.014), 'fly')]
    theta = angle(on_scalp)
    edge = on_scalp[(on_scalp[:, 2] - hairline(theta) < 0.015) & (np.abs(theta) < 1.25)]
    layers.insert(0, (int(70 * budget), 0.002, 0.003, (0.022, 0.03), 'edge'))
    for count, lift, spread, width, name in layers:
        roots = edge if name == 'edge' else on_scalp
        paths = layer_paths(rng, roots, node, hull, count, lift, spread, body, place, fly=name == 'fly')
        for path in paths:
            out = path - AXIS
            out[:, 2] = np.where(out[:, 2] > 0, out[:, 2], 0.15 * out[:, 2])
            out /= np.linalg.norm(out, axis=1, keepdims=True)
            wide = rng.uniform(*width)
            twist = rng.normal(0, 0.4)
            verts, normals_ = card_strip(path, out, wide, twist=twist)
            cards.append((verts, normals_, ('long', int(rng.integers(LONG)))))
    on_face = local[beard(local)]
    pick = on_face[rng.choice(len(on_face), min(len(on_face), int(beard_cards * budget)), replace=False)]
    roots, normals = surface(pick, node)
    rim = (normals[:, 1] > -0.6) | (roots[:, 2] < -0.105)
    for root, n in zip(roots[rim], normals[rim]):
        chin = np.clip((-root[2] - 0.08) / 0.04, 0, 1) * np.clip((-root[1] - 0.04) / 0.04, 0, 1)
        along = np.array([0.0, 0.0, -1.0]) - n * n[2]
        along = unit(unit(along) + n * 0.16 + vec(0, -0.1, 0) * chin + rng.normal(0, 0.12, 3))
        length = rng.uniform(0.006, 0.01) + 0.006 * chin
        path = np.array([root + n * 0.0012 + along * length * s for s in (0, 1.0)])
        out = np.repeat(n[None], 2, axis=0)
        verts, normals_ = card_strip(path, out, rng.uniform(0.005, 0.008), taper=0.7, twist=rng.normal(0, 0.3))
        cards.append((verts, normals_, ('short', int(rng.integers(SHORT)))))
    on_lip = local[moustache(local)]
    pick = on_lip[rng.choice(len(on_lip), min(len(on_lip), int(45 * budget)), replace=False)]
    roots, normals = surface(pick, node)
    for root, n in zip(roots, normals):
        side = np.sign(root[0]) if abs(root[0]) > 0.002 else 1.0
        along = unit(vec(side * 0.55, 0, -1.0) + n * 0.25)
        length = rng.uniform(0.008, 0.013)
        path = np.array([root + n * 0.001 + along * length * s for s in (0, 0.5, 1.0)])
        out = np.repeat(n[None], 3, axis=0)
        verts, normals_ = card_strip(path, out, rng.uniform(0.0045, 0.0065), taper=0.7)
        cards.append((verts, normals_, ('short', int(rng.integers(SHORT)))))
    for side in (-1, 1):
        for root, t in brow_roots(side, 22):
            root, n = surface(root[None], node)
            root, n = root[0], n[0]
            along = unit(vec(side * (0.6 + 0.6 * t), 0, 0.5 - 0.7 * t) + n * 0.3)
            path = np.array([root + n * 0.0008 + along * 0.009 * s for s in (0, 0.5, 1.0)])
            out = np.repeat(n[None], 3, axis=0)
            verts, normals_ = card_strip(path, out, 0.0075, taper=0.6)
            cards.append((verts, normals_, ('short', int(rng.integers(SHORT)))))
    return assemble(cards, place)


def assemble(cards, place):
    verts, normals, faces, coords = [], [], [], []
    base = 0
    for v, n, (kind, index) in cards:
        u0, u1, v0, v1 = tile(kind, index)
        rows = len(v) // 2
        for i in range(rows):
            f = i / (rows - 1)
            coords += [(u0, v1 - (v1 - v0) * f), (u1, v1 - (v1 - v0) * f)]
        for i in range(rows - 1):
            a = base + 2 * i
            faces.append((a, a + 1, a + 3, a + 2))
        verts.append(place(v))
        normals.append(np.asarray(n) @ place.matrix.T)
        base += len(v)
    return np.concatenate(verts), faces, np.array(coords, np.float32), np.concatenate(normals)
