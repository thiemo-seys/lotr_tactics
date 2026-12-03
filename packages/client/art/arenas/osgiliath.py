"""Osgiliath at dusk: today's ruined court, but on the bank of the Anduin. The paving
gives way to grass and reeds, the river runs along the far side and the left, a broken bridge
crosses it, and ruined towers stand on the far bank against a dusk sky. Warm stone, green grass and
cool blue water, under a low orange sun."""

import math
import os
import random
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
# Its own folder too, for the ruins' columns, walls and statue.
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from arena import (  # noqa: E402
    FLOOR_TOP,
    Layout,
    block,
    box_distance,
    finish_arena,
    frustum,
    ground,
    on_board_or_bench,
    rock,
    slab_floor,
    smooth,
    tuft,
    water,
    zone,
)
from kit import V, material, reset  # noqa: E402
import ruins  # noqa: E402

WATER_Z = -0.95


def river_depth(x, y):
    """0 on dry land, 1 in the river: the Anduin along the far side, a channel down the left."""
    far = smooth((y - 14.5) / 3.0) * (1 - smooth((y - 40) / 3))
    left = smooth((-x - 14.0) / 3.0) * smooth((y + 18) / 4)
    return max(far, left)


def height(x, y):
    d = river_depth(x, y)
    rise = smooth((box_distance(x, y, (13, 13)) - 2) / 20) * 2.2 * (1 - d)
    bank = FLOOR_TOP - 0.12 - d * 2.2
    wave = 0.25 * math.sin(x * 0.37 + 1.3) * math.sin(y * 0.29) * smooth(box_distance(x, y, (11, 11)) / 4)
    return bank + rise + wave * (1 - d)


def build():
    reset()
    M = {
        'slabs': [material(f'slab{i}', c, roughness=0.95) for i, c in enumerate(ruins.SLABS)],
        'column': material('column', ruins.COLUMN, roughness=0.9),
        'plinth': material('plinth', ruins.PLINTH, roughness=0.9),
        'walls': [material(f'wall{i}', c, roughness=0.95) for i, c in enumerate(ruins.WALLS)],
        'rocks': [material(f'rock{i}', c, roughness=0.95) for i, c in enumerate(ruins.ROCKS)],
        'grass': [material(f'grass{i}', c, roughness=1.0) for i, c in enumerate((0x6E8A3A, 0x86A048, 0x5F7A35))],
        'statue': material('statue', ruins.STATUE, roughness=0.9),
        'mortar': material('mortar', ruins.MORTAR, roughness=1.0),
        'bank': material('bank', 0x6B5A44, roughness=1.0),
        'water': material('water', 0x3E6A7E, roughness=0.25),
        'reed': material('reed', 0x9AA35A, roughness=1.0),
        'cypress': material('cypress', 0x34502E, roughness=1.0),
        'far': material('farstone', 0x8F7C66, roughness=0.95),
    }
    from arena import hex_centres, hex_frame

    for i, c in enumerate(hex_centres()):
        hex_frame(f'mortar.{i}', c, 0.9, 1.0, FLOOR_TOP - 0.08, FLOOR_TOP + 0.02, M['mortar'])
    slab_floor('slab', M['slabs'], (14, 13), ruins.SLAB, ruins.GAP, 1, ragged=4.5, skip=lambda x, y: river_depth(x, y) > 0.02)

    def pick(x, y, z, slope):
        if z < WATER_Z + 0.35 or slope > 0.35:
            return 1
        return 0 if (int(x * 3.1 + y * 1.7) % 5) else 2

    grass = [M['grass'][0], M['bank'], M['grass'][2]]
    ground('ground', grass, height, pick, extent=(80, 70), cell=2.2, skip=lambda x, y: abs(x) < 9.5 and abs(y) < 10.5, seed=3)
    water('anduin', M['water'], -80, 80, 14, 44, WATER_Z, cell=4, seed=5)
    water('channel', M['water'], -80, -13, -70, 14, WATER_Z, cell=4, seed=6)

    layout = Layout()
    # The ruins of the court, as today, but fewer, so the river shows past them.
    for k, (x, y, h, whole) in enumerate([(-5.6, 13.2, 2.1, False), (4.0, 13.2, 3.5, False), (13.0, 13.2, 5.1, True)]):
        ruins.column(M, layout, f'far{k}', x, y, h, 100 + k, whole=whole)
    for k, (x, h, whole) in enumerate([(-11.5, 3.9, False), (-5.6, 5.4, True), (0.0, 1.7, False), (5.6, 4.7, False), (11.5, 2.9, False)]):
        ruins.column(M, layout, f'near{k}', x, -13.2, h, 200 + k, whole=whole)
    for k, (y, h) in enumerate([(-6.6, 4.3), (-0.4, 1.9), (6.2, 5.3)]):
        ruins.column(M, layout, f'right{k}', 12.8, y, h, 400 + k)
    for k, (y, h) in enumerate([(-6.2, 2.7), (2.4, 1.5), (-11.0, 3.4)]):
        ruins.column(M, layout, f'left{k}', -12.8, y, h, 300 + k)
    ruins.wall(M, layout, 'nearwall', (-12.5, -16.8), (19, -16.8), [3, 7, 4, 2, 5, 8, 6, 2, 1, 4], 12)
    ruins.wall(M, layout, 'rightwall', (18.2, -15), (18.2, 15), [3, 6, 2, 1, 4, 6, 3, 2], 14)
    ruins.statue(M, layout, 'nearstatue', 15.0, -13.0, 180, 32)
    ruins.fallen_column(M, layout, 'fallenright', 15.0, 1.8, 100, 4, 22)
    ruins.fallen_column(M, layout, 'fallenfar', -1.0, 12.4, 8, 3, 23)

    bridge(M)
    far_bank(M)
    reeds(M)
    scatter(M, layout)


def bridge(M):
    """The broken bridge of Osgiliath: piers marching across the river, some still carrying a stretch
    of deck, one arch fallen into the water."""
    jitter = random.Random(61)
    x = 9.0
    piers = [14.0, 20.5, 27.0, 33.5, 40.0]
    for k, y in enumerate(piers):
        top = 1.6 if k != 2 else 0.4
        block(f'pier{k}', (x, y, WATER_Z - 2 + (top - WATER_Z + 2) / 2), (3.6, 2.6, top - WATER_Z + 2), M['walls'][k % 2], chamfer=0.1)
        block(f'cutwater{k}', (x, y, WATER_Z + 0.4), (4.4, 1.6, 1.0), M['plinth'], yaw=0, chamfer=0.2)
        if k in (0, 3):
            # A stretch of deck to the next pier, its parapet gapped.
            mid = (y + piers[k + 1]) / 2
            block(f'deck{k}', (x, mid, top + 0.25), (3.8, 6.6, 0.5), M['walls'][0], chamfer=0.08)
            for s in (-1, 1):
                for b in range(5):
                    if jitter.random() < 0.3:
                        continue
                    block(f'parapet{k}.{s}.{b}', (x + s * 1.7, y + 0.8 + b * 1.25, top + 0.75), (0.4, 1.1, 0.55), M['walls'][1], chamfer=0.05)
        # Arches' springing, broken off.
        for s in ((1,) if k == 0 else (-1, 1)):
            rock(f'spring{k}.{s}', (x, y + s * 1.8, top - 0.2), (1.4, 0.6, 0.45), M['walls'][1], 640 + k * 2 + s)
    for k in range(5):
        rock(f'fallenarch{k}', (x + jitter.uniform(-2, 2), 23.5 + jitter.uniform(-1.5, 1.5), WATER_Z + 0.1), (0.9, 0.7, 0.5), M['walls'][k % 2], 660 + k)


def tower(M, name, x, y, height, width, seed):
    """A ruined tower on the far bank: squared courses, its top broken off unevenly."""
    jitter = random.Random(seed)
    course = 1.4
    for c in range(int(height / course)):
        for side in range(4):
            if c > height / course - 3 and jitter.random() < 0.45:
                continue
            a = math.radians(90 * side)
            ox, oy = math.cos(a) * width * 0.38, math.sin(a) * width * 0.38
            size = (width * 0.25, width, course - 0.05) if side % 2 == 0 else (width, width * 0.25, course - 0.05)
            block(f'{name}.{c}.{side}', (x + ox, y + oy, FLOOR_TOP + c * course + course / 2), size, M['far'], chamfer=0.1)


def far_bank(M):
    jitter = random.Random(71)
    for k, (x, y, h, w) in enumerate([(-30, 50, 16, 6), (-12, 56, 22, 7), (8, 52, 12, 5), (26, 58, 19, 6), (44, 50, 10, 5), (-48, 46, 13, 5)]):
        tower(M, f'tower{k}', x, y, h, w, 800 + k)
    for k in range(28):
        x, y = jitter.uniform(-60, 60), jitter.uniform(46, 64)
        h = jitter.uniform(5, 9)
        frustum(f'cypress{k}', V(x, y, height(x, y) - 0.1), 0.9, 0.15, h, M['cypress'], n=6)
    # Across the channel on the left, a few cypresses too.
    for k in range(10):
        x, y = jitter.uniform(-44, -28), jitter.uniform(-30, 16)
        h = jitter.uniform(5, 8)
        frustum(f'leftcypress{k}', V(x, y, height(x, y) - 0.1), 0.8, 0.12, h, M['cypress'], n=6)


def reeds(M):
    """Reeds along the water's edge."""
    jitter = random.Random(81)
    placed = 0
    while placed < 120:
        x, y = jitter.uniform(-40, 40), jitter.uniform(-30, 30)
        d = river_depth(x, y)
        if not 0.1 < d < 0.55 or zone(x, y) != 'open':
            continue
        tuft(f'reed{placed}', (x, y, height(x, y) - 0.02), M['reed'], 900 + placed, height=jitter.uniform(0.7, 1.2), blades=5)
        placed += 1


def near_court(x, y):
    """In the court or so close to it that a leaning blade of grass could reach in."""
    return abs(x) < 9.6 and abs(y) < 10.6


def scatter(M, layout):
    jitter = random.Random(51)
    stones = tufts = tries = 0
    while stones < 80 and tries < 4000:
        tries += 1
        x, y = jitter.uniform(-20, 20), jitter.uniform(-18, 18)
        if on_board_or_bench(x, y) or not layout.free(x, y, 0.2) or river_depth(x, y) > 0.05:
            continue
        where = zone(x, y)
        s = jitter.uniform(0.06, 0.13) if where == 'court' else jitter.uniform(0.08, 0.3 if where == 'low' else 0.45)
        rock(f'stone.{stones}', (x, y, max(FLOOR_TOP, height(x, y)) + s * 0.45), (s * 1.2, s, s * 0.7), jitter.choice(M['rocks']), 800 + stones)
        stones += 1
    tries = 0
    while tufts < 300 and tries < 6000:
        tries += 1
        x, y = jitter.uniform(-26, 26), jitter.uniform(-22, 22)
        if on_board_or_bench(x, y) or river_depth(x, y) > 0.05:
            continue
        where = zone(x, y)
        z = FLOOR_TOP - 0.02 if abs(x) < 11 and abs(y) < 11 else max(FLOOR_TOP, height(x, y)) - 0.02
        tuft(f'tuft.{tufts}', (x, y, z), jitter.choice(M['grass']), 1000 + tufts, height=0.24 if near_court(x, y) else jitter.uniform(0.35, 0.7), blades=6)
        tufts += 1


if __name__ == '__main__':
    build()
    finish_arena('osgiliath')
