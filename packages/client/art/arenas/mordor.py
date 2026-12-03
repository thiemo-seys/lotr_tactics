"""The slopes of Orodruin: the board on a floor of cracked black basalt in the ash-wastes
of Mordor, glowing rivers of fire in the ground round it, jagged spurs of rock and the iron spikes
of Orc banners, Mount Doom burning on one side and the tower of Barad-dûr in the haze beyond. Dark
and red, the fire lighting the units from below the smoke."""

import math
import os
import random
import sys

sys.path[:0] = [os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')]
from arena import (  # noqa: E402
    FLOOR_TOP,
    Layout,
    block,
    box_distance,
    cone,
    finish_arena,
    frustum,
    ground,
    mountain,
    on_board_or_bench,
    rock,
    slab_floor,
    smooth,
    water,
    zone,
)
from kit import V, material, part, reset  # noqa: E402

FLOOR = (12.0, 12.0)
LAVA_Z = -0.75


def channel(x, y):
    """1 in a river of fire, 0 out of it: one sweeping across the far side, one down the right."""
    far = 1 - smooth(abs(y - (17.5 + 2.5 * math.sin(x * 0.12))) / 2.6)
    right = (1 - smooth(abs(x - (17.0 + 1.8 * math.sin(y * 0.15 + 1))) / 2.0)) * smooth((y + 30) / 6)
    return max(far, right)


def height(x, y):
    d = box_distance(x, y, FLOOR)
    rough = 0.6 * math.sin(x * 0.41 + 0.3) * math.sin(y * 0.37 + 0.9) + 0.35 * math.sin(x * 0.9 + y * 0.7)
    base = FLOOR_TOP - 0.1 + smooth(d / 5) * (0.3 + max(rough, -0.35)) + smooth((d - 14) / 25) * 3.5
    return base - channel(x, y) * (base - LAVA_Z + 1.0)


def build():
    reset()
    M = {
        'slabs': [material(f'slab{i}', c, roughness=0.9) for i, c in enumerate((0x3E3532, 0x4A3F3A, 0x352E2B, 0x443935))],
        'mortar': material('mortar', 0x1C1715, roughness=1.0),
        'ash': [material(f'ash{i}', c, roughness=1.0) for i, c in enumerate((0x3A302C, 0x4A3D36, 0x2B2421))],
        'scorch': material('scorch', 0x5A2A18, roughness=1.0),
        'rock': [material(f'rock{i}', c, roughness=0.9) for i, c in enumerate((0x2C2624, 0x3A322E, 0x241F1D))],
        'lava': material('lava', 0xFF5A14, roughness=0.6, emission=0xFF4A0A, emission_strength=3.0),
        'crack': material('crack', 0xE0460E, roughness=0.8, emission=0xFF5010, emission_strength=2.2),
        'iron': material('iron', 0x2B2725, roughness=0.6, metallic=0.15),
        'rag': material('rag', 0x5A1E16, roughness=1.0),
        'eye': material('eye', 0xFF8A2A, roughness=0.5, emission=0xFF7A1A, emission_strength=5.0),
        'doom': material('doom', 0x2E2522, roughness=1.0),
        'tower': material('tower', 0x1E1A19, roughness=0.8),
    }
    from arena import hex_centres, hex_frame

    for i, c in enumerate(hex_centres()):
        hex_frame(f'mortar.{i}', c, 0.9, 1.0, FLOOR_TOP - 0.08, FLOOR_TOP + 0.02, M['mortar'])
    slab_floor('slab', M['slabs'], FLOOR, 2.0, 0.1, 5, ragged=3.0, tilt_out=1.2)

    def pick(x, y, z, slope):
        if channel(x, y) > 0.15 and channel(x, y) < 0.6:
            return 3
        n = math.sin(x * 0.29 + y * 0.11) + math.sin(y * 0.33 - x * 0.07)
        return 1 if n > 0.8 else (2 if n < -0.7 else 0)

    ground('ground', M['ash'] + [M['scorch']], height, pick, extent=(90, 90), cell=2.2, skip=lambda x, y: abs(x) < 9.2 and abs(y) < 10.2, seed=9, wobble=0.5)
    water('lava', M['lava'], -90, 90, 12, 24, LAVA_Z, cell=3.0, seed=4, ripple=0.06)
    water('lavaright', M['lava'], 12, 22, -90, 14, LAVA_Z, cell=3.0, seed=5, ripple=0.06)
    layout = Layout()
    cracks(M)
    spurs(M, layout)
    stakes(M, layout)
    distance(M)
    scatter(M, layout)


def cracks(M):
    """Thin glowing cracks across the floor round the board, off the hexes."""
    jitter = random.Random(31)
    made = 0
    while made < 26:
        x, y = jitter.uniform(-13, 13), jitter.uniform(-13, 13)
        if on_board_or_bench(x, y, 1.1):
            continue
        a = jitter.uniform(0, math.tau)
        points = [V(x, y, 0)]
        for _ in range(jitter.randint(3, 6)):
            a += jitter.uniform(-0.6, 0.6)
            step = jitter.uniform(0.4, 0.9)
            p = points[-1] + V(math.cos(a) * step, math.sin(a) * step, 0)
            if on_board_or_bench(p.x, p.y, 1.05):
                break
            points.append(p)
        if len(points) < 3:
            continue
        verts, faces = [], []
        for i in range(len(points) - 1):
            p, q = points[i], points[i + 1]
            d = (q - p).normalized()
            n = V(-d.y, d.x, 0) * jitter.uniform(0.03, 0.07)
            z = FLOOR_TOP + 0.004
            k = len(verts)
            verts += [V(p.x, p.y, z) + n, V(q.x, q.y, z) + n * 0.6, V(q.x, q.y, z) - n * 0.6, V(p.x, p.y, z) - n]
            faces.append((k, k + 1, k + 2, k + 3))
        part(f'crack{made}', verts, faces, M['crack'], outward=V(0, 0, 1))
        made += 1


def spur(M, name, x, y, h, r, seed):
    """A jagged spur of black rock, two or three leaning shards together."""
    jitter = random.Random(seed)
    for k in range(jitter.randint(2, 3)):
        ox, oy = jitter.uniform(-r, r) * 0.5, jitter.uniform(-r, r) * 0.5
        lean = (jitter.uniform(-0.25, 0.25) * h, jitter.uniform(-0.25, 0.25) * h)
        cone(f'{name}.{k}', V(x + ox, y + oy, height(x + ox, y + oy) - 0.2), r * jitter.uniform(0.6, 1.0), h * jitter.uniform(0.55, 1.0), jitter.choice(M['rock']), n=5, seed=seed * 7 + k, lean=lean)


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
        spur(M, f'spur{placed}', x, y, jitter.uniform(2.5, 4.5) + d * 0.18, jitter.uniform(0.7, 1.3), 500 + placed)
        placed += 1
    # Low shards in the band.
    placed = tries = 0
    while placed < 16 and tries < 3000:
        tries += 1
        x, y = jitter.uniform(-10.6, 10.6), jitter.uniform(-11.2, 11.2)
        if zone(x, y) != 'low' or abs(x) < 9.4 and abs(y) < 10.4 or not layout.free(x, y, 0.6):
            continue
        layout.take(x, y, 0.6)
        cone(f'shard{placed}', V(x, y, FLOOR_TOP - 0.05), jitter.uniform(0.25, 0.4), jitter.uniform(0.5, 1.1), jitter.choice(M['rock']), n=5, seed=700 + placed, lean=(jitter.uniform(-0.2, 0.2), jitter.uniform(-0.2, 0.2)))
        placed += 1


def stakes(M, layout):
    """Iron stakes with torn red rags, the Orcs' marks, along the floor's edge beyond the band."""
    jitter = random.Random(51)
    for k, (x, y) in enumerate([(-12.0, 11.8), (12.0, 11.8), (-12.0, -11.8), (12.0, -11.8), (-12.4, 1.0), (-5.0, -12.6), (5.5, -12.6), (-6, 12.4)]):
        layout.take(x, y, 0.5)
        h = jitter.uniform(3.2, 4.2)
        block(f'stake{k}', (x, y, FLOOR_TOP + h / 2), (0.16, 0.16, h), M['iron'], tilt=(jitter.uniform(-6, 6), jitter.uniform(-6, 6)), chamfer=0.02)
        cone(f'stake{k}.tip', V(x, y, FLOOR_TOP + h), 0.14, 0.5, M['iron'], n=4, seed=k)
        for s in (-1, 1):
            cone(f'stake{k}.barb{s}', V(x, y, FLOOR_TOP + h - 0.5), 0.06, 0.6, M['iron'], n=3, seed=k * 3 + s, lean=(s * 0.4, 0))
        top, bottom = FLOOR_TOP + h - 0.7, FLOOR_TOP + h - 2.0
        w = 0.4
        sway = jitter.uniform(-0.15, 0.15)
        verts = [V(x + 0.08, y - w, top), V(x + 0.08, y + w, top), V(x + 0.08 + sway, y + w * 0.6, bottom + 0.3), V(x + 0.08 + sway, y, bottom), V(x + 0.08 + sway, y - w * 0.8, bottom + 0.4)]
        part(f'stake{k}.rag', verts, [(0, 1, 2, 3, 4)], M['rag'], outward=V(1, 0, 0))


def distance(M):
    """Mount Doom, burning, off to the left, and Barad-dûr far behind, its Eye a point of fire."""
    jitter = random.Random(61)
    mountain('doom', V(-70, 55, height(-70, 55) - 2), 34, 46, [M['doom'], M['doom']], 3, n=11)
    lava_top = V(-70, 55, 44)
    cone('doom.glow', lava_top - V(0, 0, 1.5), 5.5, 3.0, M['lava'], n=8, seed=4)
    for k in range(4):
        a = math.radians(-60 + k * 25 + jitter.uniform(-6, 6))
        # A river of fire down its flank: a long thin strip.
        start = lava_top + V(math.cos(a) * 3, math.sin(a) * 3, -2)
        end = V(-70 + math.cos(a) * 30, 55 + math.sin(a) * 30, height(-70 + math.cos(a) * 30, 55 + math.sin(a) * 30) + 0.3)
        d = (end - start).normalized()
        n = V(-d.y, d.x, 0) * 0.9
        part(f'doom.flow{k}', [start + n, end + n * 1.6, end - n * 1.6, start - n], [(0, 1, 2, 3)], M['lava'], outward=V(0, 0, 1))
    # Barad-dûr.
    bx, by = 34, 92
    z = height(bx, by) - 1
    frustum('tower.base', V(bx, by, z), 9, 6, 14, M['tower'], n=8)
    frustum('tower.mid', V(bx, by, z + 14), 5.5, 3.6, 30, M['tower'], n=8)
    frustum('tower.top', V(bx, by, z + 44), 3.6, 2.4, 10, M['tower'], n=8)
    for s in (-1, 1):
        cone(f'tower.horn{s}', V(bx + s * 1.8, by, z + 54), 0.9, 9, M['tower'], n=5, seed=8 + s, lean=(s * 1.2, 0))
    cone('tower.eye', V(bx, by - 0.3, z + 55.5), 1.1, 2.0, M['eye'], n=6, seed=9, squash=0.5)
    for k in range(14):
        a = jitter.uniform(0, math.tau)
        r = jitter.uniform(85, 120)
        x, y = math.cos(a) * r, math.sin(a) * r
        if abs(x - bx) < 25 and y > 60:
            continue
        mountain(f'range{k}', V(x, y, height(x, y) - 2), jitter.uniform(22, 32), jitter.uniform(18, 34), [M['doom'], M['doom']], 70 + k, n=8)


def scatter(M, layout):
    jitter = random.Random(71)
    placed = tries = 0
    while placed < 110 and tries < 6000:
        tries += 1
        x, y = jitter.uniform(-26, 26), jitter.uniform(-24, 24)
        if on_board_or_bench(x, y) or not layout.free(x, y, 0.2) or channel(x, y) > 0.05:
            continue
        where = zone(x, y)
        s = jitter.uniform(0.06, 0.13) if where == 'court' else jitter.uniform(0.1, 0.3 if where == 'low' else 0.55)
        z = FLOOR_TOP if abs(x) < FLOOR[0] - 3 and abs(y) < FLOOR[1] - 3 else max(FLOOR_TOP, height(x, y))
        rock(f'stone.{placed}', (x, y, z + s * 0.45), (s * 1.2, s, s * 0.7), jitter.choice(M['rock']), 900 + placed)
        placed += 1


if __name__ == '__main__':
    build()
    finish_arena('mordor')
