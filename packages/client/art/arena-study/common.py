"""What the arena study's options share (README.md): rolling ground, cones, spikes, flames, water,
mountains and trees, on top of art/arena.py and art/kit.py. Coordinates as in art/arena.py: z up,
the board's centre at the origin, Blender's -Y towards team A's back row."""

import math
import os
import random
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), os.path.join(HERE, '..', 'arenas')]
from arena import COURT, FLOOR_TOP, LOW_BAND, block, drum, hex_centres, in_hex, rock, tuft, zone  # noqa: E402,F401
from kit import V, ellipse, material, part, reset  # noqa: E402,F401


class Layout:
    """Where things stand, so props don't sink into each other."""

    def __init__(self):
        self.taken = []

    def free(self, x, y, r):
        return all((x - ox) ** 2 + (y - oy) ** 2 >= (r + orad) ** 2 for ox, oy, orad in self.taken)

    def take(self, x, y, r):
        self.taken.append((x, y, r))


def smooth(t):
    t = min(max(t, 0.0), 1.0)
    return t * t * (3 - 2 * t)


def box_distance(x, y, half):
    """How far (x, y) is outside the box of half-sizes `half`, 0 inside it."""
    dx, dy = max(abs(x) - half[0], 0.0), max(abs(y) - half[1], 0.0)
    return math.hypot(dx, dy)


def ground(name, mats, height, pick, extent=(70, 70), cell=2.0, skip=None, seed=0, wobble=0.3):
    """Rolling ground over |x| < extent[0], |y| < extent[1]: a grid of `cell`, each vertex at
    `height(x, y)` and nudged by up to `wobble` along the ground, each triangle its own facet, its
    material `pick(x, y, z, slope)` (an index into `mats`). Cells whose middle `skip(x, y)` leaves
    out are left out, where a floor of slabs lies instead."""
    jitter = random.Random(seed)
    nx, ny = int(extent[0] * 2 // cell), int(extent[1] * 2 // cell)
    x0, y0 = -nx * cell / 2, -ny * cell / 2
    grid = {}
    verts = []
    for i in range(nx + 1):
        for j in range(ny + 1):
            x, y = x0 + i * cell, y0 + j * cell
            edge = i in (0, nx) or j in (0, ny)
            ox, oy = (0, 0) if edge else (jitter.uniform(-wobble, wobble), jitter.uniform(-wobble, wobble))
            grid[i, j] = len(verts)
            verts.append(V(x + ox, y + oy, height(x + ox, y + oy)))
    faces, face_mats = [], []
    for i in range(nx):
        for j in range(ny):
            cx, cy = x0 + (i + 0.5) * cell, y0 + (j + 0.5) * cell
            if skip is not None and skip(cx, cy):
                continue
            a, b, c, d = grid[i, j], grid[i + 1, j], grid[i + 1, j + 1], grid[i, j + 1]
            for tri in ((a, b, c), (a, c, d)) if (i + j) % 2 else ((a, b, d), (b, c, d)):
                p = [verts[k] for k in tri]
                n = (p[1] - p[0]).cross(p[2] - p[0])
                slope = 1 - abs(n.normalized().z) if n.length > 0 else 0
                mid = (p[0] + p[1] + p[2]) / 3
                faces.append(tri)
                face_mats.append(pick(mid.x, mid.y, mid.z, slope))
    return part(name, verts, faces, mats, face_mats=face_mats, outward=V(0, 0, 1))


def slab_floor(name, mats, half, slab, gap, seed, top=FLOOR_TOP, ragged=0.0, tilt_out=0.6, skip=None):
    """A floor of squared slabs over |x| < half[0], |y| < half[1], level in the court and a little
    sunk and tipped beyond it; past the box shrunk by `ragged`, slabs go missing more and more, and
    none lies where `skip(x, y)`."""
    jitter = random.Random(seed)
    nx, ny = int(half[0] // slab), int(half[1] // slab)
    for i in range(-nx, nx):
        for j in range(-ny, ny):
            cx, cy = (i + 0.5) * slab, (j + 0.5) * slab
            where = zone(cx, cy)
            if skip is not None and skip(cx, cy):
                continue
            if ragged > 0:
                out = box_distance(cx, cy, (half[0] - ragged, half[1] - ragged)) / ragged
                if jitter.random() < out * 0.9:
                    continue
            sink = jitter.uniform(-0.025, 0.012) + (0 if where == 'court' else jitter.uniform(-0.03, 0))
            tilt = (0, 0) if where == 'court' else (jitter.uniform(-tilt_out, tilt_out), jitter.uniform(-tilt_out, tilt_out))
            block(f'{name}.{i}.{j}', (cx, cy, top - 0.08 + sink), (slab - gap, slab - gap, 0.16), jitter.choice(mats), tilt=tilt, chamfer=0.06)


def cone(name, base, radius, height, mat, n=7, seed=0, lean=(0.0, 0.0), squash=1.0):
    """A faceted cone or spire, its tip pushed by `lean` (x, y), its base `radius` wide."""
    jitter = random.Random(seed)
    ring = ellipse(base.x, base.y, base.z, radius, radius * squash, n, phase=jitter.uniform(0, 360))
    ring = [p + V(jitter.uniform(-0.12, 0.12) * radius, jitter.uniform(-0.12, 0.12) * radius, 0) for p in ring]
    tip = base + V(lean[0], lean[1], height)
    verts = ring + [tip]
    faces = [(i, (i + 1) % n, n) for i in range(n)]
    return part(name, verts, faces, mat, inside=base + V(0, 0, height * 0.25))


def frustum(name, base, r0, r1, height, mat, n=8, phase=0.0, cap=True):
    """A faceted tapering shaft from `base`, `r0` wide at its foot and `r1` at its top."""
    bottom = ellipse(base.x, base.y, base.z, r0, r0, n, phase=phase)
    top = ellipse(base.x, base.y, base.z + height, r1, r1, n, phase=phase)
    faces = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    if cap:
        faces.append(tuple(range(n, 2 * n)))
    return part(name, bottom + top, faces, mat, inside=base + V(0, 0, height / 2))


def blob(name, centre, radii, mat, seed, n=6, rings=3):
    """A lumpy faceted ball: a canopy of leaves, a bush, a cloud of smoke."""
    jitter = random.Random(seed)
    rx, ry, rz = radii
    verts = [centre + V(0, 0, -rz * jitter.uniform(0.7, 0.9))]
    for r in range(rings):
        phi = math.pi * (r + 1) / (rings + 1) - math.pi / 2
        for i in range(n):
            a = math.tau * (i + 0.5 * (r % 2)) / n
            k = jitter.uniform(0.82, 1.12)
            verts.append(centre + V(math.cos(a) * math.cos(phi) * rx * k, math.sin(a) * math.cos(phi) * ry * k, math.sin(phi) * rz * k))
    verts.append(centre + V(0, 0, rz * jitter.uniform(0.85, 1.05)))
    top = len(verts) - 1
    faces = [(0, 1 + (i + 1) % n, 1 + i) for i in range(n)]
    for r in range(rings - 1):
        for i in range(n):
            a0, a1 = 1 + r * n + i, 1 + r * n + (i + 1) % n
            b0, b1 = 1 + (r + 1) * n + i, 1 + (r + 1) * n + (i + 1) % n
            faces += [(a0, a1, b1), (a0, b1, b0)]
    last = 1 + (rings - 1) * n
    faces += [(last + i, last + (i + 1) % n, top) for i in range(n)]
    return part(name, verts, faces, mat, inside=centre)


def flame(name, base, size, mats, seed):
    """A fire: a tall flickering tongue with smaller ones round it, orange, and a pale yellow core,
    all glowing (`mats`: outer, inner)."""
    jitter = random.Random(seed)
    cone(f'{name}.tongue', base, size * 0.3, size * 1.5, mats[0], n=5, seed=seed, lean=(jitter.uniform(-0.12, 0.12) * size, jitter.uniform(-0.12, 0.12) * size))
    for k in range(3):
        a = math.tau * k / 3 + jitter.uniform(-0.4, 0.4)
        off = V(math.cos(a), math.sin(a), 0) * size * 0.22
        cone(f'{name}.side{k}', base + off, size * 0.17, size * jitter.uniform(0.6, 0.95), mats[0], n=4, seed=seed + 10 + k, lean=(off.x * 0.8, off.y * 0.8))
    cone(f'{name}.core', base + V(0, 0, 0.02), size * 0.16, size * 0.8, mats[1], n=4, seed=seed + 1)


def water(name, mat, x0, x1, y0, y1, z, cell=3.0, seed=0, ripple=0.04):
    """A sheet of water, faceted by small ripples so the light catches it."""
    jitter = random.Random(seed)
    nx, ny = max(1, int((x1 - x0) // cell)), max(1, int((y1 - y0) // cell))
    verts, faces = [], []
    for i in range(nx + 1):
        for j in range(ny + 1):
            verts.append(V(x0 + (x1 - x0) * i / nx, y0 + (y1 - y0) * j / ny, z + jitter.uniform(-ripple, ripple)))
    for i in range(nx):
        for j in range(ny):
            a, b, c, d = i * (ny + 1) + j, (i + 1) * (ny + 1) + j, (i + 1) * (ny + 1) + j + 1, i * (ny + 1) + j + 1
            faces += [(a, b, c), (a, c, d)]
    return part(name, verts, faces, mat, outward=V(0, 0, 1))


def mountain(name, base, radius, height, mats, seed, snow=None, n=9):
    """A faceted peak with a ragged ring of shoulders; with `snow` (a height share), the top above it
    is capped in `mats[1]`."""
    jitter = random.Random(seed)
    rings = [(0.0, 1.0), (0.45, 0.62), (0.78, 0.3)]
    pts = []
    for t, r in rings:
        ring = []
        for i in range(n):
            a = math.tau * i / n + jitter.uniform(-0.15, 0.15)
            k = r * jitter.uniform(0.75, 1.2)
            ring.append(base + V(math.cos(a) * radius * k, math.sin(a) * radius * k, height * t * jitter.uniform(0.9, 1.1)))
        pts.append(ring)
    tip = base + V(jitter.uniform(-0.1, 0.1) * radius, jitter.uniform(-0.1, 0.1) * radius, height)
    verts = [p for ring in pts for p in ring] + [tip]
    faces, fm = [], []
    for r in range(len(rings) - 1):
        for i in range(n):
            j = (i + 1) % n
            q = (r * n + i, r * n + j, (r + 1) * n + j, (r + 1) * n + i)
            faces += [(q[0], q[1], q[2]), (q[0], q[2], q[3])]
            capped = snow is not None and rings[r][0] >= snow
            fm += [1 if capped else 0] * 2
    last = (len(rings) - 1) * n
    for i in range(n):
        faces.append((last + i, last + (i + 1) % n, len(verts) - 1))
        fm.append(1 if snow is not None else 0)
    return part(name, verts, faces, mats, face_mats=fm, inside=base + V(0, 0, height * 0.2))


def pine(name, base, height, mats, seed):
    """A conifer: a trunk (`mats[0]`) and three stacked cones of needles (`mats[1]`)."""
    jitter = random.Random(seed)
    frustum(f'{name}.trunk', base, height * 0.05, height * 0.03, height * 0.3, mats[0], n=5, cap=False)
    for k in range(3):
        z = height * (0.22 + 0.22 * k)
        r = height * (0.3 - 0.07 * k) * jitter.uniform(0.9, 1.1)
        cone(f'{name}.cone{k}', base + V(0, 0, z), r, height * 0.42, mats[1], n=6, seed=seed * 3 + k)


def leaves(name, mats, count, area, seed, avoid, size=(0.1, 0.18), z=FLOOR_TOP + 0.005):
    """Fallen leaves or petals: small flat diamonds scattered over `area` (x0, x1, y0, y1), none
    where `avoid(x, y)`."""
    jitter = random.Random(seed)
    verts, faces, fm = [], [], []
    x0, x1, y0, y1 = area
    placed = 0
    while placed < count:
        x, y = jitter.uniform(x0, x1), jitter.uniform(y0, y1)
        if avoid(x, y):
            continue
        s = jitter.uniform(*size)
        a = jitter.uniform(0, math.tau)
        u, v = V(math.cos(a), math.sin(a), 0), V(-math.sin(a), math.cos(a), 0)
        c = V(x, y, z + jitter.uniform(0, 0.02))
        k = len(verts)
        verts += [c + u * s, c + v * s * 0.45, c - u * s, c - v * s * 0.45]
        faces.append((k, k + 1, k + 2, k + 3))
        fm.append(jitter.randrange(len(mats)))
        placed += 1
    return part(name, verts, faces, mats, face_mats=fm, outward=V(0, 0, 1))


def on_board_or_bench(x, y, margin=1.15):
    """Whether (x, y) is on a hex of the board or on the bench in front of team A."""
    p = V(x, y, 0)
    if any(in_hex(p, c, margin) for c in hex_centres()):
        return True
    return abs(x) < 8.0 and abs(y + 7.45) < 1.1


def run(build, name):
    from arena import finish_arena

    build()
    finish_arena(name)
