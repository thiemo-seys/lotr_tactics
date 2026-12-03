"""What the arenas share: the ground the board stands on and what stands round it (docs/viewer-spec.md
section 3, Arena; README.md, Arenas).

An arena script, in arenas/, calls kit.reset(), builds its floor and props from parts with the
helpers here and in kit.py, and ends with `finish_arena()`, which joins them, bakes ambient
occlusion into the vertex colours and exports the arena to packages/client/public/arenas/. Run it
headless:

    blender --background --factory-startup --python-exit-code 1 --python arenas/<id>.py [-- <out.glb>]

Coordinates are Blender's, as for the models: z up, 1 Blender unit to 1 game unit, and the board's
centre at the origin. Blender's -Y is the game's +Z, towards team A's back row and the camera that
looks from behind it; +Y is towards team B's. The board's hexes are the client's, and their tops
are at 0, so an arena's floor is a little lower (FLOOR_TOP).

An arena is static and drawn as one mesh per material. Its faces are flat-shaded by the client,
so it is exported without normals, its vertices shared between faces, and its only colour beyond
its materials is the baked occlusion, which darkens the corners, gaps and feet of things as the
scene's lights can't.
"""

import math
import os
import random
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import MAX_METALLIC, V, ellipse, frame, part  # noqa: E402

ARENAS = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'arenas'))

# Triangle budget for an arena (placeholder, docs/viewer-spec.md section 3).
ARENA_BUDGET = 48000

# The board, as the client draws it (packages/client/src/layout.ts): 7 columns of pointy-top hexes,
# 8 rows, circumradius 1 apart, centred on the origin, drawn with a radius of 0.94.
BOARD_COLS = 7
BOARD_ROWS = 8
HEX_SPACING = 1.0
SQRT3 = 3**0.5
HALF_X = SQRT3 * (BOARD_COLS - 0.5) / 2
HALF_Y = 1.5 * (BOARD_ROWS - 1) / 2

# The tops of the floor's slabs. The board's hexes stand on a dais of mortar a little above it.
FLOOR_TOP = -0.12

# Where the arena leaves room (Blender coordinates, |x| and |y|): the court round the board and the
# bench, which nothing taller than a pebble or a tuft of grass stands in; the band round it, which
# only low things (up to about knee height) stand in, so the cameras over either team's back row
# see the board and the bench past them; and beyond, where anything can stand.
COURT = (8.6, 9.6)
LOW_BAND = (10.6, 11.2)


def hex_centres():
    """The centres of the board's hexes, in Blender coordinates."""
    for row in range(BOARD_ROWS):
        for col in range(BOARD_COLS):
            yield V(SQRT3 * (col + 0.5 * (row & 1)) - HALF_X, 1.5 * row - HALF_Y, 0)


def in_hex(point, centre, radius):
    """Whether a point, seen from above, is inside the pointy-top hex round `centre`."""
    dx, dy = abs(point.x - centre.x), abs(point.y - centre.y)
    # Pointy-top: corners at ±y, flat sides at ±x.
    if dx > radius * SQRT3 / 2 or dy > radius:
        return False
    return dy <= radius - dx / SQRT3


def zone(x, y):
    """Where a point is: 'court', 'low' or 'open' (COURT and LOW_BAND above)."""
    ax, ay = abs(x), abs(y)
    if ax < COURT[0] and ay < COURT[1]:
        return 'court'
    if ax < LOW_BAND[0] and ay < LOW_BAND[1]:
        return 'low'
    return 'open'


# Shapes ----------------------------------------------------------------------------------------


def drum(name, start, end, radius, mat, n=8, chamfer=0.06, phase=0.0, broken=None, seed=0, cap_start=True):
    """A faceted cylinder from `start` to `end`, its ends chamfered by `chamfer`: a column's drum, a
    shaft, a fallen piece. `broken`, a length, breaks the end at `end` off raggedly: each point of it
    is pulled back along the axis by up to that much, the same every build for the same `seed`.
    `cap_start=False` leaves the start open, where it stands on something."""
    start, end = Vector(start), Vector(end)
    axis = end - start
    length = axis.length
    a = axis.normalized()
    u, v = frame(a)
    jitter = random.Random(seed)
    c = min(chamfer, length / 4)
    stations = [(0.0, radius - c), (c, radius), (length - c, radius), (length, radius - c)]
    if broken is not None:
        stations = stations[:3] + [(length, radius)]
    rings = []
    for k, (t, r) in enumerate(stations):
        ring = []
        for i in range(n):
            angle = math.radians(phase) + math.tau * i / n
            along = t
            if broken is not None and k == len(stations) - 1:
                along = t - jitter.uniform(0.0, broken)
            ring.append(start + a * along + r * math.cos(angle) * u + r * math.sin(angle) * v)
        rings.append(ring)
    verts = [p for ring in rings for p in ring]
    faces = []
    for r in range(len(rings) - 1):
        for i in range(n):
            j = (i + 1) % n
            faces.append((r * n + i, r * n + j, (r + 1) * n + j, (r + 1) * n + i))
    last = (len(rings) - 1) * n
    if broken is not None:
        # A ragged break: a fan from a point in the middle, pulled back too.
        verts.append(end - a * jitter.uniform(0.2 * broken, 0.6 * broken))
        middle = len(verts) - 1
        faces += [(last + i, last + (i + 1) % n, middle) for i in range(n)]
    else:
        faces.append(tuple(range(last, last + n)))
    if cap_start:
        faces.append(tuple(range(n)))
    return part(name, verts, faces, mat, inside=lambda p: start + a * (p - start).dot(a))


def block(name, centre, size, mat, yaw=0.0, tilt=(0.0, 0.0), chamfer=0.05):
    """A squared stone with chamfered top edges: a slab, a wall's ashlar, a plinth. `size` is its
    full width, depth and height; it turns by `yaw` degrees about the upright and tips by `tilt`
    (degrees about x and y). Its bottom is left open, as it stands on something."""
    cx, cy, cz = centre
    w, d, h = (s / 2 for s in size)
    c = min(chamfer, w / 3, d / 3, h)
    rings = [
        [V(-w, -d, -h), V(w, -d, -h), V(w, d, -h), V(-w, d, -h)],
        [V(-w, -d, h - c), V(w, -d, h - c), V(w, d, h - c), V(-w, d, h - c)],
        [V(-w + c, -d + c, h), V(w - c, -d + c, h), V(w - c, d - c, h), V(-w + c, d - c, h)],
    ]
    turn = (
        _rotation('Z', yaw)
        @ _rotation('Y', tilt[1])
        @ _rotation('X', tilt[0])
    )
    verts = [V(cx, cy, cz) + turn @ p for ring in rings for p in ring]
    faces = []
    for r in range(2):
        for i in range(4):
            j = (i + 1) % 4
            faces.append((r * 4 + i, r * 4 + j, (r + 1) * 4 + j, (r + 1) * 4 + i))
    faces.append((8, 9, 10, 11))
    return part(name, verts, faces, mat, inside=V(cx, cy, cz))


def rock(name, centre, radii, mat, seed, yaw=None, squash=0.75):
    """A chunky, blocky rock: a box whose corners are pushed about and whose top is narrowed, so it
    reads as broken stone rather than a pebble. `radii` are half-sizes along x, y and z."""
    jitter = random.Random(seed)
    rx, ry, rz = radii
    yaw = jitter.uniform(0, 360) if yaw is None else yaw
    turn = _rotation('Z', yaw) @ _rotation('X', jitter.uniform(-12, 12)) @ _rotation('Y', jitter.uniform(-12, 12))
    verts = []
    for z, k in ((-rz, 1.0), (rz * 0.35, 1.0), (rz, squash)):
        for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            p = V(sx * rx * k * jitter.uniform(0.8, 1.15), sy * ry * k * jitter.uniform(0.8, 1.15), z * jitter.uniform(0.85, 1.1))
            verts.append(Vector(centre) + turn @ p)
    faces = [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 9, 8), (5, 6, 10, 9), (6, 7, 11, 10), (7, 4, 8, 11), (8, 9, 10, 11), (3, 2, 1, 0)]
    # Each quad as two triangles, since the corners pushed about bend them.
    tris = []
    for f in faces:
        if len(f) == 4:
            tris += [(f[0], f[1], f[2]), (f[0], f[2], f[3])]
    return part(name, verts, tris, mat, inside=Vector(centre))


def tuft(name, centre, mat, seed, height=0.35, blades=5):
    """A tuft of grass: thin blades fanning out from a point, each a narrow three-sided spike."""
    jitter = random.Random(seed)
    objects = []
    base = Vector(centre)
    for b in range(blades):
        angle = math.tau * b / blades + jitter.uniform(-0.4, 0.4)
        lean = jitter.uniform(0.15, 0.45)
        h = height * jitter.uniform(0.6, 1.1)
        tip = base + V(math.cos(angle) * lean * h, math.sin(angle) * lean * h, h)
        root = base + V(math.cos(angle) * 0.03, math.sin(angle) * 0.03, 0)
        w = 0.045
        side = V(-math.sin(angle), math.cos(angle), 0)
        out = V(math.cos(angle), math.sin(angle), 0)
        verts = [root + side * w, root - side * w, root - out * w * 0.8, tip]
        faces = [(0, 1, 3), (1, 2, 3), (2, 0, 3)]
        objects.append(part(f'{name}.{b}', verts, faces, mat, inside=root + V(0, 0, h * 0.2)))
    return objects


def _rotation(axis, degrees):
    from mathutils import Matrix

    return Matrix.Rotation(math.radians(degrees), 3, axis)


def hex_prism(name, centre, radius, z0, z1, mat):
    """A pointy-top hex prism, as the board's hexes are (a corner towards ±y), open underneath."""
    bottom = ellipse(centre.x, centre.y, z0, radius, radius, 6, phase=90)
    top = ellipse(centre.x, centre.y, z1, radius, radius, 6, phase=90)
    faces = [(i, (i + 1) % 6, 6 + (i + 1) % 6, 6 + i) for i in range(6)] + [tuple(range(6, 12))]
    return part(name, bottom + top, faces, mat, inside=V(centre.x, centre.y, (z0 + z1) / 2))


def hex_frame(name, centre, inner, outer, z0, z1, mat):
    """A pointy-top hex frame, as the board's hexes are (a corner towards ±y): its top between
    `inner` and `outer` from the centre, its outer side down to `z0`, its inner side down to `z0`
    too, open underneath."""

    def ring(radius, z):
        return ellipse(centre.x, centre.y, z, radius, radius, 6, phase=90)

    verts = ring(outer, z0) + ring(outer, z1) + ring(inner, z1) + ring(inner, z0)
    faces = []
    for band in range(3):
        for i in range(6):
            j = (i + 1) % 6
            faces.append((band * 6 + i, band * 6 + j, (band + 1) * 6 + j, (band + 1) * 6 + i))
    mid = (inner + outer) / 2

    def inside(p):
        # The middle of the frame's wall nearest the face.
        d = Vector((p.x - centre.x, p.y - centre.y, 0))
        return Vector((centre.x, centre.y, (z0 + z1) / 2)) + (d.normalized() * mid if d.length > 0 else d)

    return part(name, verts, faces, mat, inside=inside)


# Ground, water, trees and fire ------------------------------------------------------------------
# What the arenas beyond the ruins share: rolling ground and floors of slabs, cones and shafts, lumps
# of leaves, fire, water, mountains, trees and fallen leaves.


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


# Export ----------------------------------------------------------------------------------------


def output_path(name: str) -> str:
    """The .glb path given after `--` on the command line, or the arena's place in public/arenas."""
    argv = sys.argv
    if '--' in argv and len(argv) > argv.index('--') + 1:
        return argv[argv.index('--') + 1]
    os.makedirs(ARENAS, exist_ok=True)
    return os.path.join(ARENAS, f'{name}.glb')


def finish_arena(name: str, budget: int = ARENA_BUDGET, ao_distance=1.6, ao_floor=0.32, samples=48) -> bpy.types.Object:
    """Joins every mesh into one object called `name`, checks it, bakes ambient occlusion into its
    vertex colours and exports it as a .glb, without normals (the client shades it flat).

    The occlusion is reached within `ao_distance`, and the darkest it makes anything is `ao_floor`
    of its colour. Fails over the triangle `budget`, with an image texture or with a material more
    metallic than MAX_METALLIC. Prints a summary line starting with MODEL."""
    out = output_path(name)
    scene = bpy.context.scene
    layer = bpy.context.view_layer
    parts = [o for o in scene.objects if o.type == 'MESH']
    if not parts:
        raise RuntimeError('nothing to export')
    for o in scene.objects:
        o.select_set(o in parts)
    layer.objects.active = parts[0]
    bpy.ops.object.join()
    arena = layer.objects.active
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    arena.name = name
    arena.data.name = name
    arena.data.polygons.foreach_set('use_smooth', [False] * len(arena.data.polygons))
    bpy.ops.object.material_slot_remove_unused()

    materials = [m for m in arena.data.materials if m is not None]
    for m in materials:
        if m.use_nodes and any(n.type == 'TEX_IMAGE' for n in m.node_tree.nodes):
            raise RuntimeError(f'{name}: material "{m.name}" uses an image texture')
        bsdf = m.node_tree.nodes.get('Principled BSDF') if m.use_nodes else None
        if bsdf is not None and bsdf.inputs['Metallic'].default_value > MAX_METALLIC + 1e-6:
            raise RuntimeError(f'{name}: material "{m.name}" is more metallic than {MAX_METALLIC}')

    arena.data.calc_loop_triangles()
    triangles = len(arena.data.loop_triangles)
    xs, ys, zs = zip(*(v.co for v in arena.data.vertices))
    print(
        f'MODEL {name}: {triangles} triangles (budget {budget}), {len(arena.data.vertices)} vertices, '
        f'x {min(xs):.1f} to {max(xs):.1f}, y {min(ys):.1f} to {max(ys):.1f}, height {max(zs):.2f}, '
        f'materials {", ".join(m.name for m in materials)}'
    )
    if triangles > budget:
        raise RuntimeError(f'{name} has {triangles} triangles, over the budget of {budget}')

    bake_occlusion(arena, ao_distance, ao_floor, samples)

    for o in scene.objects:
        o.select_set(o is arena)
    bpy.ops.export_scene.gltf(
        filepath=out,
        export_format='GLB',
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_texcoords=False,
        export_normals=False,
        export_materials='EXPORT',
        export_vertex_color='ACTIVE',
        export_animations=False,
        export_cameras=False,
        export_lights=False,
        export_extras=False,
    )
    print(f'EXPORTED {out}')
    return arena


def bake_occlusion(arena, distance, floor, samples):
    """Bakes ambient occlusion into a colour attribute on the arena's vertices, with Cycles, and
    lifts it so nothing goes darker than `floor` of its colour."""
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = samples
    world = bpy.data.worlds.new('arena') if scene.world is None else scene.world
    scene.world = world
    world.light_settings.distance = distance
    scene.render.bake.target = 'VERTEX_COLORS'
    attribute = arena.data.color_attributes.new('occlusion', 'BYTE_COLOR', 'POINT')
    arena.data.color_attributes.active_color = attribute
    arena.data.attributes.active_color = attribute
    bpy.context.view_layer.objects.active = arena
    arena.select_set(True)
    bpy.ops.object.bake(type='AO')
    values = [0.0] * (len(attribute.data) * 4)
    attribute.data.foreach_get('color', values)
    for i in range(0, len(values), 4):
        # The bake's grey, as linear light, lifted to the floor.
        ao = values[i]
        lifted = floor + (1 - floor) * ao
        values[i] = values[i + 1] = values[i + 2] = lifted
        values[i + 3] = 1.0
    attribute.data.foreach_set('color', values)
