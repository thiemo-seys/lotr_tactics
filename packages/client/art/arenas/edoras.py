"""The terrace of Edoras: the board on a paved terrace on top of a green hill under an open
sky, the ground falling away on every side to golden grassland, the gable of a great hall of Rohan
behind the far side, banners on tall poles, and the White Mountains, capped with snow, fading into
the haze. Bright, airy and cool, the opposite of a closed court."""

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
    ground,
    mountain,
    on_board_or_bench,
    rock,
    slab_floor,
    smooth,
    tuft,
    zone,
)
from kit import V, material, part, reset  # noqa: E402

TERRACE = (12.0, 12.0)
HALL = (0.0, 24.0)


def height(x, y):
    # The hilltop: the terrace, and the rise the hall stands on behind it.
    d = min(box_distance(x, y, TERRACE), box_distance(x - HALL[0], y - HALL[1], (9, 11)) + 0.6)
    drop = smooth(d / 16) * 9.0
    swell = 1.6 * math.sin(x * 0.11 + 0.7) * math.sin(y * 0.09 + 0.2) * smooth((d - 6) / 20)
    hills = smooth((d - 30) / 30) * 5.0
    return FLOOR_TOP - 0.3 - drop + swell + hills


def build():
    reset()
    M = {
        'slabs': [material(f'slab{i}', c, roughness=0.95) for i, c in enumerate((0xB3A88C, 0xA89D82, 0xBDB295, 0x9E937A))],
        'mortar': material('mortar', 0x4A4A3E, roughness=1.0),
        'grass': [material(f'grass{i}', c, roughness=1.0) for i, c in enumerate((0x8FA043, 0xB3A44E, 0x7A8F3C))],
        'earth': material('earth', 0x7A6A4C, roughness=1.0),
        'stone': material('stone', 0x8A8676, roughness=0.95),
        'rocks': [material(f'rock{i}', c, roughness=0.95) for i, c in enumerate((0x7F7B6C, 0x908B7A, 0x6F6B5E))],
        'wood': material('wood', 0x5A3F28, roughness=0.9),
        'beam': material('beam', 0x7A5530, roughness=0.9),
        'thatch': material('thatch', 0xB08A45, roughness=1.0),
        'gold': material('gold', 0xC9A24A, roughness=0.5, metallic=0.15),
        'banner': material('banner', 0x2F5E34, roughness=1.0),
        'bannergold': material('bannergold', 0xD8B653, roughness=1.0),
        'mountain': material('mountain', 0x7C8690, roughness=1.0),
        'snow': material('snow', 0xE8EEF2, roughness=1.0),
    }
    from arena import hex_centres, hex_frame

    for i, c in enumerate(hex_centres()):
        hex_frame(f'mortar.{i}', c, 0.9, 1.0, FLOOR_TOP - 0.08, FLOOR_TOP + 0.02, M['mortar'])
    slab_floor('slab', M['slabs'], TERRACE, 2.0, 0.07, 2, tilt_out=0.3)

    def pick(x, y, z, slope):
        if slope > 0.45:
            return 3
        n = math.sin(x * 0.21) + math.sin(y * 0.17 + x * 0.05)
        return 1 if n > 0.6 else (2 if n < -0.8 else 0)

    ground('ground', M['grass'] + [M['earth']], height, pick, extent=(110, 110), cell=3.0, skip=lambda x, y: abs(x) < TERRACE[0] and abs(y) < TERRACE[1], seed=7, wobble=0.6)
    terrace_edge(M)
    layout = Layout()
    hall(M, layout)
    banners(M, layout)
    mountains(M)
    scatter(M, layout)


def terrace_edge(M):
    """The terrace's retaining wall of big squared stones, its top a low kerb at the paving's edge."""
    jitter = random.Random(21)
    hx, hy = TERRACE
    for side in range(4):
        along_x = side % 2 == 0
        length = hx * 2 if along_x else hy * 2
        s = 1 if side < 2 else -1
        at = -length / 2
        while at < length / 2:
            w = min(jitter.uniform(1.4, 2.2), length / 2 - at)
            mid = at + w / 2
            x, y = (mid, s * (hy + 0.35)) if along_x else (s * (hx + 0.35), mid)
            size = (w - 0.06, 0.8, 1.5) if along_x else (0.8, w - 0.06, 1.5)
            block(f'kerb.{side}.{at:.1f}', (x, y, FLOOR_TOP - 0.75 + 0.18), size, jitter.choice(M['rocks']), chamfer=0.08)
            size2 = (w - 0.1, 1.0, 2.6) if along_x else (1.0, w - 0.1, 2.6)
            block(f'course.{side}.{at:.1f}', (x * 1.02, y * 1.02, FLOOR_TOP - 2.6), size2, M['stone'], chamfer=0.1)
            at += w


def hall(M, layout):
    """The gable end of a great hall beyond the far side: a stone plinth, dark timber walls, a steep
    thatched roof, and crossed beams carved like horses' heads at the peak, gilded."""
    cx, cy = HALL
    w, d, wall_h, roof_h = 12.0, 18.0, 3.6, 7.0
    base = FLOOR_TOP + 0.6
    layout.take(cx, cy, 9)
    block('hall.plinth', (cx, cy, base - 1.6), (w + 2, d + 2, 3.4), M['stone'], chamfer=0.12)
    # Steps down to the terrace.
    for k in range(4):
        block(f'hall.step{k}', (cx, cy - d / 2 - 1.3 - k * 0.6, base - 0.4 - k * 0.22), (6 - k * 0.2, 0.7, 0.5), M['stone'], chamfer=0.06)
    block('hall.walls', (cx, cy, base + wall_h / 2), (w, d, wall_h), M['wood'], chamfer=0.05)
    # Pillars along the front.
    for k in range(5):
        x = cx - w / 2 + 0.6 + k * (w - 1.2) / 4
        block(f'hall.post{k}', (x, cy - d / 2 - 0.2, base + wall_h / 2), (0.5, 0.5, wall_h), M['beam'], chamfer=0.06)
    # The roof: two slopes and the gable's triangle.
    over = 1.0
    z0, z1 = base + wall_h, base + wall_h + roof_h
    y0, y1 = cy - d / 2 - over, cy + d / 2 + over
    verts = [V(cx - w / 2 - over, y0, z0 - 0.4), V(cx, y0, z1), V(cx + w / 2 + over, y0, z0 - 0.4), V(cx - w / 2 - over, y1, z0 - 0.4), V(cx, y1, z1), V(cx + w / 2 + over, y1, z0 - 0.4)]
    part('hall.roof', verts, [(0, 1, 4, 3), (1, 2, 5, 4)], M['thatch'], inside=V(cx, cy, z0))
    gable = [V(cx - w / 2, cy - d / 2 + 0.05, z0), V(cx + w / 2, cy - d / 2 + 0.05, z0), V(cx, cy - d / 2 + 0.05, z1 - 0.6)]
    part('hall.gable', gable, [(0, 1, 2)], M['beam'], outward=V(0, -1, 0))
    # Crossed horse-head beams at the peak.
    for s in (-1, 1):
        a = V(cx + s * 0.4, y0 - 0.05, z1 - 0.6)
        b = V(cx - s * 1.8, y0 - 0.05, z1 + 1.8)
        block(f'hall.horse{s}', ((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), (0.36, 0.3, (b - a).length), M['gold'], tilt=(0, s * 37), chamfer=0.05)
        block(f'hall.head{s}', (b.x - s * 0.25, b.y, b.z + 0.1), (0.7, 0.32, 0.4), M['gold'], tilt=(0, -s * 25), chamfer=0.08)
    # The doors.
    block('hall.door', (cx, cy - d / 2 - 0.08, base + 1.3), (2.2, 0.15, 2.6), M['gold'], chamfer=0.04)


def banner(M, name, x, y, z, height, seed):
    """A tall pole with a crossbar and a long green banner with a gold border hanging from it."""
    jitter = random.Random(seed)
    block(f'{name}.pole', (x, y, z + height / 2), (0.18, 0.18, height), M['beam'], chamfer=0.03)
    block(f'{name}.bar', (x, y, z + height - 0.25), (1.8, 0.12, 0.12), M['beam'], chamfer=0.02)
    cone(f'{name}.tip', V(x, y, z + height), 0.12, 0.45, M['gold'], n=4, seed=seed)
    top, bottom = z + height - 0.3, z + height - 4.2
    sway = jitter.uniform(-0.25, 0.25)
    w = 0.75
    verts = [V(x - w, y, top), V(x + w, y, top), V(x + w + sway, y + 0.15, bottom + 0.6), V(x + sway, y + 0.2, bottom), V(x - w + sway, y + 0.15, bottom + 0.6)]
    part(f'{name}.cloth', verts, [(0, 1, 2, 3, 4)], M['banner'], outward=V(0, -1, 0))
    back = [V(x - w, y + 0.02, top), V(x - w + sway, y + 0.17, bottom + 0.6), V(x + sway, y + 0.22, bottom), V(x + w + sway, y + 0.17, bottom + 0.6), V(x + w, y + 0.02, top)]
    part(f'{name}.back', back, [(0, 1, 2, 3, 4)], M['banner'], outward=V(0, 1, 0))
    # A gold stripe across it.
    sv = [V(x - w + sway * 0.4, y - 0.01, top - 1.2), V(x + w + sway * 0.4, y - 0.01, top - 1.2), V(x + w + sway * 0.5, y - 0.01, top - 1.55), V(x - w + sway * 0.5, y - 0.01, top - 1.55)]
    part(f'{name}.stripe', sv, [(0, 1, 2, 3)], M['bannergold'], outward=V(0, -1, 0))


def banners(M, layout):
    for k, (x, y) in enumerate([(-11.4, 11.4), (11.4, 11.4), (-11.4, -11.4), (11.4, -11.4), (-11.8, 0.0), (11.8, 0.0), (-6.5, 11.5), (6.5, 11.5)]):
        layout.take(x, y, 0.6)
        banner(M, f'banner{k}', x, y, FLOOR_TOP, 6.5 if abs(y) > 6 else 5.5, 30 + k)


def mountains(M):
    """The White Mountains, all round, far off in the haze."""
    jitter = random.Random(41)
    for k in range(22):
        a = math.tau * k / 22 + jitter.uniform(-0.1, 0.1)
        r = jitter.uniform(105, 135)
        x, y = math.cos(a) * r, math.sin(a) * r * 0.9
        h = jitter.uniform(28, 52) * (1.25 if y > 0 else 1.0)
        mountain(f'mountain{k}', V(x, y, height(x, y) - 2), jitter.uniform(26, 36), h, [M['mountain'], M['snow']], 400 + k, snow=0.45)


def scatter(M, layout):
    jitter = random.Random(51)
    tufts = stones = tries = 0
    while tufts < 340 and tries < 8000:
        tries += 1
        x, y = jitter.uniform(-40, 40), jitter.uniform(-40, 40)
        on_terrace = abs(x) < TERRACE[0] and abs(y) < TERRACE[1]
        if on_board_or_bench(x, y) or not layout.free(x, y, 0.3):
            continue
        if on_terrace and jitter.random() < 0.5:
            continue
        where = zone(x, y)
        z = FLOOR_TOP - 0.02 if on_terrace else height(x, y) - 0.05
        tuft(f'tuft.{tufts}', (x, y, z), jitter.choice(M['grass']), 1000 + tufts, height=0.24 if abs(x) < 9.6 and abs(y) < 10.6 else jitter.uniform(0.4, 0.8), blades=6)
        tufts += 1
    tries = 0
    while stones < 40 and tries < 4000:
        tries += 1
        x, y = jitter.uniform(-12, 12), jitter.uniform(-12, 12)
        if on_board_or_bench(x, y) or not layout.free(x, y, 0.3):
            continue
        where = zone(x, y)
        s = jitter.uniform(0.06, 0.12) if where == 'court' else jitter.uniform(0.1, 0.28)
        rock(f'stone.{stones}', (x, y, FLOOR_TOP + s * 0.45), (s * 1.2, s, s * 0.7), jitter.choice(M['rocks']), 700 + stones)
        stones += 1
    # Boulders on the slopes.
    for k in range(30):
        a = jitter.uniform(0, math.tau)
        r = jitter.uniform(18, 40)
        x, y = math.cos(a) * r, math.sin(a) * r
        if abs(x) < 10 and y > 14:
            continue
        s = jitter.uniform(0.5, 1.4)
        rock(f'boulder.{k}', (x, y, height(x, y) + s * 0.3), (s * 1.3, s, s * 0.8), jitter.choice(M['rocks']), 1500 + k)


if __name__ == '__main__':
    build()
    finish_arena('edoras')
