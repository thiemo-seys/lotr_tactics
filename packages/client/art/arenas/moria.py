"""The Dwarrowdelf: the board on a platform of dark polished stone in the great halls of
Moria, its edges dropping sheer into darkness, narrow bridges running out to vast square pillars
that rise out of the deep and up past the light, fire in braziers round the platform, and lines of
inlaid silver in the floor. Dark and cool, with the warm firelight on the units."""

import os
import random
import sys

sys.path[:0] = [os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')]
from arena import (  # noqa: E402
    FLOOR_TOP,
    block,
    finish_arena,
    flame,
    on_board_or_bench,
    rock,
    zone,
)
from kit import V, material, part, reset  # noqa: E402

PLATFORM = (14.4, 14.4)  # six flags of 2.4 each way from the middle
DEEP = -36.0


def build():
    reset()
    M = {
        'slabs': [material(f'slab{i}', c, roughness=0.6) for i, c in enumerate((0x4A4E55, 0x41454C, 0x54585F, 0x3B3F46))],
        'mortar': material('mortar', 0x23252A, roughness=1.0),
        'edge': material('edge', 0x5D5F63, roughness=0.8),
        'cliff': material('cliff', 0x34363B, roughness=0.9),
        'pillar': material('pillar', 0x4C4F56, roughness=0.85),
        'band': material('band', 0x5E6067, roughness=0.8),
        'iron': material('iron', 0x2A2826, roughness=0.6, metallic=0.15),
        'silver': material('silver', 0x9FB8D0, roughness=0.4, emission=0x7FA6D8, emission_strength=1.2),
        'fire': material('fire', 0xFF7A1A, roughness=1.0, emission=0xFF6A10, emission_strength=3.0),
        'firecore': material('firecore', 0xFFD877, roughness=1.0, emission=0xFFD060, emission_strength=4.0),
        'embers': material('embers', 0x7A2A0C, roughness=1.0, emission=0xC0400C, emission_strength=1.5),
        'rocks': [material(f'rock{i}', c, roughness=0.9) for i, c in enumerate((0x3E4046, 0x4A4C52, 0x35373C))],
    }
    from arena import hex_centres, hex_frame

    for i, c in enumerate(hex_centres()):
        hex_frame(f'mortar.{i}', c, 0.9, 1.0, FLOOR_TOP - 0.08, FLOOR_TOP + 0.02, M['mortar'])
    floor(M)
    inlay(M)
    bridges_and_pillars(M)
    braziers(M)
    scatter(M)


def floor(M):
    """Big square flags laid in a grid, set level, the platform's edge a kerb of long blocks over a
    sheer drop, its sides stepped in as they go down."""
    jitter = random.Random(1)
    hx, hy = PLATFORM
    slab = 2.4
    nx, ny = round(hx / slab), round(hy / slab)
    for i in range(-nx, nx):
        for j in range(-ny, ny):
            cx, cy = (i + 0.5) * slab, (j + 0.5) * slab
            block(f'flag.{i}.{j}', (cx, cy, FLOOR_TOP - 0.08 + jitter.uniform(-0.01, 0.005)), (slab - 0.06, slab - 0.06, 0.16), jitter.choice(M['slabs']), chamfer=0.04)
    ex, ey = nx * slab, ny * slab
    # The kerb, and the cliff under it, in steps.
    for k, (inset, top, depth) in enumerate([(0, FLOOR_TOP + 0.12, 1.2), (-0.6, FLOOR_TOP - 1.2, 3.0), (-1.4, FLOOR_TOP - 4.4, 8.0), (-2.6, FLOOR_TOP - 12.6, 24.0)]):
        mat = M['edge'] if k == 0 else M['cliff']
        w, d = ex + 0.6 + inset, ey + 0.6 + inset
        for s in (-1, 1):
            block(f'side.{k}.x{s}', (s * w, 0, top - depth / 2), (1.2, 2 * d + 1.2, depth), mat, chamfer=0.08)
            block(f'side.{k}.y{s}', (0, s * d, top - depth / 2), (2 * w - 1.2, 1.2, depth), mat, chamfer=0.08)


def inlay(M):
    """Lines of inlaid silver in the floor round the court, glowing faintly, with a rune at each
    corner."""
    z = FLOOR_TOP + 0.003
    for half, width in (((9.9, 10.8), 0.09), ((11.3, 12.2), 0.05)):
        hx, hy = half
        for s in (-1, 1):
            verts = [V(-hx, s * hy - width, z), V(hx, s * hy - width, z), V(hx, s * hy + width, z), V(-hx, s * hy + width, z)]
            part(f'inlay.{hx}.y{s}', verts, [(0, 1, 2, 3)], M['silver'], outward=V(0, 0, 1))
            verts = [V(s * hx - width, -hy, z), V(s * hx + width, -hy, z), V(s * hx + width, hy, z), V(s * hx - width, hy, z)]
            part(f'inlay.{hx}.x{s}', verts, [(0, 1, 2, 3)], M['silver'], outward=V(0, 0, 1))
    for sx in (-1, 1):
        for sy in (-1, 1):
            cx, cy = sx * 10.6, sy * 11.5
            r = 0.55
            verts = [V(cx, cy + r, z + 0.001), V(cx + r, cy, z + 0.001), V(cx, cy - r, z + 0.001), V(cx - r, cy, z + 0.001)]
            part(f'rune.{sx}.{sy}', verts, [(0, 1, 2, 3)], M['silver'], outward=V(0, 0, 1))


def pillar(M, name, x, y, width=3.4, top=34.0, seed=0):
    """A vast square pillar rising from the deep past the light, with carved bands every few
    courses and a wider footing where a bridge meets it."""
    jitter = random.Random(seed)
    block(f'{name}.shaft', (x, y, (DEEP + top) / 2), (width, width, top - DEEP), M['pillar'], yaw=0, chamfer=0.15)
    z = DEEP + 6
    while z < top - 2:
        block(f'{name}.band{z:.0f}', (x, y, z), (width + 0.5, width + 0.5, 0.7), M['band'], chamfer=0.12)
        z += jitter.uniform(5.5, 7.5)
    block(f'{name}.collar', (x, y, FLOOR_TOP - 0.9), (width + 1.4, width + 1.4, 1.8), M['band'], chamfer=0.15)
    block(f'{name}.flare', (x, y, top - 4), (width + 1.6, width + 1.6, 2.0), M['band'], chamfer=0.3)


def bridge(M, name, start, end, width=2.2):
    """A narrow bridge of long stones without a rail, under it a thin arch going down into the dark."""
    sx, sy = start
    ex, ey = end
    along_x = abs(ex - sx) > abs(ey - sy)
    length = abs(ex - sx) if along_x else abs(ey - sy)
    mid = ((sx + ex) / 2, (sy + ey) / 2)
    size = (length, width, 0.6) if along_x else (width, length, 0.6)
    block(f'{name}.deck', (mid[0], mid[1], FLOOR_TOP - 0.3), size, M['edge'], chamfer=0.06)
    under = (length, width * 0.6, 1.6) if along_x else (width * 0.6, length, 1.6)
    block(f'{name}.under', (mid[0], mid[1], FLOOR_TOP - 1.3), under, M['cliff'], chamfer=0.1)


def bridges_and_pillars(M):
    hx, hy = PLATFORM
    # Bridges off the middle of each side, to a pillar, and on to the next.
    bridge(M, 'bridge.far', (0, hy + 0.6), (0, 30))
    pillar(M, 'pillar.far', 0, 31.7, seed=1)
    bridge(M, 'bridge.left', (-hx - 0.6, 3.0), (-30, 3.0))
    pillar(M, 'pillar.left', -31.7, 3.0, seed=2)
    bridge(M, 'bridge.right', (hx + 0.6, -3.0), (30, -3.0))
    pillar(M, 'pillar.right', 31.7, -3.0, seed=3)
    bridge(M, 'bridge.near', (0, -hy - 0.6), (0, -30))
    pillar(M, 'pillar.near', 0, -31.7, seed=4)
    # The rows of the hall, off into the dark.
    rows = [(-22, 20), (22, 20), (-22, -20), (22, -20), (-22, 42), (22, 42), (-44, 20), (44, 20), (-44, -20), (44, -20), (0, 54), (-44, 42), (44, 42), (-22, -42), (22, -42), (0, -54)]
    for k, (x, y) in enumerate(rows):
        pillar(M, f'pillar.{k}', x, y, width=3.8, seed=10 + k)


def brazier(M, name, x, y, size=1.0):
    """A dwarven brazier: a squared stone foot, an iron bowl, embers and a fire."""
    block(f'{name}.foot', (x, y, FLOOR_TOP + 0.25 * size), (0.9 * size, 0.9 * size, 0.5 * size), M['band'], chamfer=0.06)
    block(f'{name}.stem', (x, y, FLOOR_TOP + 0.5 * size + 0.35 * size), (0.45 * size, 0.45 * size, 0.7 * size), M['iron'], chamfer=0.04)
    top = FLOOR_TOP + 1.2 * size
    bowl = [V(x - 0.45 * size, y - 0.45 * size, top - 0.3 * size), V(x + 0.45 * size, y - 0.45 * size, top - 0.3 * size), V(x + 0.45 * size, y + 0.45 * size, top - 0.3 * size), V(x - 0.45 * size, y + 0.45 * size, top - 0.3 * size)]
    rim = [V(x - 0.75 * size, y - 0.75 * size, top), V(x + 0.75 * size, y - 0.75 * size, top), V(x + 0.75 * size, y + 0.75 * size, top), V(x - 0.75 * size, y + 0.75 * size, top)]
    part(f'{name}.bowl', bowl + rim, [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (3, 2, 1, 0)], M['iron'], inside=V(x, y, top + 1))
    coals = [V(x - 0.6 * size, y - 0.6 * size, top - 0.08), V(x + 0.6 * size, y - 0.6 * size, top - 0.08), V(x + 0.6 * size, y + 0.6 * size, top - 0.08), V(x - 0.6 * size, y + 0.6 * size, top - 0.08)]
    part(f'{name}.coals', coals, [(0, 1, 2, 3)], M['embers'], outward=V(0, 0, 1))
    flame(f'{name}.fire', V(x, y, top - 0.1), 1.1 * size, (M['fire'], M['firecore']), seed=sum(map(ord, name)))


def braziers(M):
    hx, hy = PLATFORM
    for k, (x, y) in enumerate([(-12.2, 11.9), (12.2, 11.9), (-12.2, -11.9), (12.2, -11.9), (-12.2, -3.5), (12.2, 3.5), (-5.0, 12.4), (5.0, 12.4), (-5.0, -12.4), (5.0, -12.4)]):
        brazier(M, f'brazier{k}', x, y, size=1.0 if abs(x) > 11 and abs(y) > 11 else 0.85)
    # Tall fires on the far pillars' footings.
    for k, (x, y) in enumerate([(-2.6, 29.4), (2.6, 29.4), (-29.4, 5.6), (29.4, -5.6)]):
        brazier(M, f'pillarfire{k}', x, y, size=1.3)


def scatter(M):
    """A few broken stones and a fallen axe-head's worth of rubble along the edges; the court bare."""
    jitter = random.Random(51)
    placed = tries = 0
    while placed < 50 and tries < 3000:
        tries += 1
        x, y = jitter.uniform(-13.5, 13.5), jitter.uniform(-13.2, 13.2)
        if on_board_or_bench(x, y) or zone(x, y) == 'court' and jitter.random() < 0.7:
            continue
        where = zone(x, y)
        s = jitter.uniform(0.06, 0.12) if where == 'court' else jitter.uniform(0.1, 0.3 if where == 'low' else 0.45)
        rock(f'stone.{placed}', (x, y, FLOOR_TOP + s * 0.45), (s * 1.2, s, s * 0.7), jitter.choice(M['rocks']), 800 + placed)
        placed += 1


if __name__ == '__main__':
    build()
    finish_arena('moria')
