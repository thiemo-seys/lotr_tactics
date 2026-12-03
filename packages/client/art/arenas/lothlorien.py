"""The woods of Lothlórien: the board on a floor of pale elven stone in a glade, ringed by
the vast silver-grey trunks of mallorn trees with their roots flaring into the grass, golden leaves
in the canopy above and fallen all over the ground, white and gold flowers, and silver lanterns on
slender posts glowing blue-white. Cool, soft and bright, with gold for warmth."""

import math
import os
import random
import sys

sys.path[:0] = [os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')]
from arena import (  # noqa: E402
    FLOOR_TOP,
    Layout,
    blob,
    block,
    box_distance,
    cone,
    finish_arena,
    frustum,
    ground,
    leaves,
    on_board_or_bench,
    slab_floor,
    smooth,
    tuft,
    zone,
)
from kit import V, material, reset  # noqa: E402

FLOOR = (10.0, 11.0)


def height(x, y):
    d = box_distance(x, y, FLOOR)
    roll = 0.5 * math.sin(x * 0.23 + 0.4) * math.sin(y * 0.19 + 1.1) + 0.3 * math.sin(x * 0.07 - y * 0.05)
    return FLOOR_TOP - 0.1 + smooth(d / 6) * roll + smooth((d - 20) / 30) * 2.0


def build():
    reset()
    M = {
        'slabs': [material(f'slab{i}', c, roughness=0.8) for i, c in enumerate((0xC9C4B0, 0xBDB8A3, 0xD2CDB9, 0xB3AE99))],
        'mortar': material('mortar', 0x6E7466, roughness=1.0),
        'grass': [material(f'grass{i}', c, roughness=1.0) for i, c in enumerate((0x4F8A5E, 0x629A68, 0x467A52))],
        'bark': material('bark', 0xC4C9C6, roughness=0.7),
        'barkdark': material('barkdark', 0x9EA39F, roughness=0.85),
        'canopy': [material(f'canopy{i}', c, roughness=0.9) for i, c in enumerate((0xD9B347, 0xC99E3A, 0xE3C25E))],
        'fallen': [material(f'fallen{i}', c, roughness=1.0) for i, c in enumerate((0xDDB64A, 0xC79A38, 0xE8C860))],
        'flowers': [material('elanor', 0xF2CF4A, roughness=0.8, emission=0x806010, emission_strength=0.6), material('niphredil', 0xF4F6F8, roughness=0.8)],
        'post': material('post', 0xE6E8E4, roughness=0.6),
        'lantern': material('lantern', 0xDCEBFF, roughness=0.3, emission=0xB8D8FF, emission_strength=3.0),
        'flet': material('flet', 0xD9D6C8, roughness=0.8),
    }
    from arena import hex_centres, hex_frame

    for i, c in enumerate(hex_centres()):
        hex_frame(f'mortar.{i}', c, 0.9, 1.0, FLOOR_TOP - 0.08, FLOOR_TOP + 0.02, M['mortar'])
    slab_floor('slab', M['slabs'], FLOOR, 2.0, 0.09, 4, ragged=1.5, tilt_out=0.3)

    def pick(x, y, z, slope):
        n = math.sin(x * 0.31 + y * 0.13) + math.sin(y * 0.27 - x * 0.08)
        return 1 if n > 0.7 else (2 if n < -0.9 else 0)

    ground('ground', M['grass'], height, pick, extent=(70, 70), cell=2.2, skip=lambda x, y: abs(x) < 8.8 and abs(y) < 9.8, seed=8)
    layout = Layout()
    trees(M, layout)
    lanterns(M, layout)
    floor_cover(M, layout)


def mallorn(M, layout, name, x, y, radius, seed, canopy=True):
    """A mallorn: a smooth silver trunk, eight-sided, its roots flaring in buttresses into the grass,
    rising out of sight, with a few great boughs and golden leaves high up."""
    jitter = random.Random(seed)
    layout.take(x, y, radius * 1.9)
    base = V(x, y, height(x, y) - 0.3)
    phase = jitter.uniform(0, 45)
    frustum(f'{name}.foot', base, radius * 1.35, radius, 3.0, M['bark'], n=8, phase=phase, cap=False)
    frustum(f'{name}.trunk', base + V(0, 0, 3.0), radius, radius * 0.72, 34.0, M['bark'], n=8, phase=phase)
    for k in range(5):
        a = math.radians(phase + 72 * k + jitter.uniform(-15, 15))
        out = radius * 1.0
        rx, ry = x + math.cos(a) * out, y + math.sin(a) * out
        reach = radius * jitter.uniform(1.0, 1.6)
        ex, ey = x + math.cos(a) * (out + reach), y + math.sin(a) * (out + reach)
        # A root buttress: a sloping fin from the trunk down to the grass.
        verts = [V(rx, ry, base.z + 2.2), V(ex, ey, height(ex, ey) - 0.1), V(rx + math.cos(a + 1.57) * 0.35, ry + math.sin(a + 1.57) * 0.35, base.z), V(rx - math.cos(a + 1.57) * 0.35, ry - math.sin(a + 1.57) * 0.35, base.z)]
        from kit import part

        part(f'{name}.root{k}', verts, [(0, 2, 1), (0, 1, 3)], M['barkdark'], inside=V(x, y, base.z + 1))
    if canopy:
        for k in range(4):
            # Boughs reach away from the glade, never over the board.
            a = math.atan2(y, x) + math.radians(-80 + 53 * k + jitter.uniform(-12, 12))
            z = base.z + jitter.uniform(9, 16)
            d = radius + jitter.uniform(2.5, 5.0)
            blob(f'{name}.leaves{k}', V(x + math.cos(a) * d, y + math.sin(a) * d, z), (jitter.uniform(3, 4.5), jitter.uniform(3, 4.5), jitter.uniform(1.4, 2.0)), jitter.choice(M['canopy']), seed * 11 + k, n=7)
    return base


def trees(M, layout):
    ring = [(-14.5, 13.5, 2.2), (1.5, 16.5, 2.6), (14.5, 13.0, 2.0), (-15.5, -1.5, 2.4), (15.5, 2.5, 2.3), (-14.0, -14.5, 2.0), (6.5, -16.0, 2.2), (-7.5, 23.0, 1.9), (22.0, 9.0, 1.9), (-22, 6, 2.0)]
    for k, (x, y, r) in enumerate(ring):
        base = mallorn(M, layout, f'mallorn{k}', x, y, r, 100 + k)
        if k == 1:
            # A flet round this one, high up, with a white rail.
            from kit import ellipse
            from kit import part

            z = base.z + 7.5
            outer = ellipse(x, y, z, r + 2.6, r + 2.6, 10)
            inner = ellipse(x, y, z, r * 0.8, r * 0.8, 10)
            under = ellipse(x, y, z - 0.35, r + 2.6, r + 2.6, 10)
            verts = outer + inner + under
            faces = [(i, (i + 1) % 10, 10 + (i + 1) % 10, 10 + i) for i in range(10)] + [(20 + i, 20 + (i + 1) % 10, (i + 1) % 10, i) for i in range(10)]
            part('flet', verts, faces, M['flet'], inside=V(x, y, z - 0.2))
            for i in range(10):
                p = outer[i]
                block(f'flet.post{i}', (p.x, p.y, z + 0.45), (0.12, 0.12, 0.9), M['post'], chamfer=0.02)
            lantern(M, 'flet.lantern', x, y - r - 2.3, z, 1.2)
    jitter = random.Random(9)
    placed = tries = 0
    while placed < 30 and tries < 4000:
        tries += 1
        a = jitter.uniform(0, math.tau)
        d = jitter.uniform(26, 60)
        x, y = math.cos(a) * d, math.sin(a) * d
        r = jitter.uniform(1.6, 2.8)
        if not layout.free(x, y, r * 2.2):
            continue
        mallorn(M, layout, f'far{placed}', x, y, r, 300 + placed, canopy=d < 40)
        placed += 1


def lantern(M, name, x, y, z, height):
    """A slender white post with a hooked arm and a glowing lantern."""
    block(f'{name}.post', (x, y, z + height / 2), (0.1, 0.1, height), M['post'], chamfer=0.02)
    block(f'{name}.arm', (x + 0.15, y, z + height - 0.05), (0.35, 0.07, 0.07), M['post'], chamfer=0.01)
    top = V(x + 0.3, y, z + height - 0.45)
    cone(f'{name}.lamp', top, 0.13, 0.3, M['lantern'], n=6, seed=1)
    cone(f'{name}.cap', top + V(0, 0, 0.32), 0.16, 0.12, M['post'], n=6, seed=2)


def lanterns(M, layout):
    # Tall ones beyond the band; short ones in it, under knee height.
    for k, (x, y) in enumerate([(-8.0, 12.2), (8.0, 12.2), (-11.6, -8.0), (11.6, -8.0), (-11.4, 8.0), (11.4, 8.0), (-1.5, -12.6), (-12.0, 2.0)]):
        layout.take(x, y, 0.4)
        lantern(M, f'lantern{k}', x, y, height(x, y) if zone(x, y) == 'open' else FLOOR_TOP, 2.6)
    for k, (x, y) in enumerate([(-9.6, 6.5), (9.6, -6.5), (-9.6, -4.0), (9.6, 4.0)]):
        layout.take(x, y, 0.3)
        lantern(M, f'small{k}', x, y, FLOOR_TOP, 1.0)


def floor_cover(M, layout):
    """Fallen golden leaves everywhere, thicker off the paving; white and gold flowers in the grass;
    a few tufts."""

    def on_paving(x, y):
        return abs(x) < FLOOR[0] - 1 and abs(y) < FLOOR[1] - 1

    leaves('leaves.court', M['fallen'], 260, (-12, 12, -12, 12), 1, lambda x, y: on_board_or_bench(x, y, 1.0), size=(0.1, 0.17), z=FLOOR_TOP + 0.004)
    leaves('leaves.out', M['fallen'], 900, (-34, 34, -30, 30), 2, lambda x, y: on_paving(x, y), size=(0.14, 0.24), z=FLOOR_TOP + 0.03)
    jitter = random.Random(13)
    placed = tries = 0
    while placed < 260 and tries < 6000:
        tries += 1
        x, y = jitter.uniform(-30, 30), jitter.uniform(-28, 28)
        if on_paving(x, y) or not layout.free(x, y, 0.2):
            continue
        z = height(x, y)
        # A flower: a little star of petals on a short stem.
        stem = jitter.uniform(0.12, 0.32)
        mat = M['flowers'][0 if jitter.random() < 0.55 else 1]
        cone(f'flower{placed}', V(x, y, z + stem), 0.11, -0.08, mat, n=5, seed=placed)
        placed += 1
    tufts = 0
    while tufts < 140:
        x, y = jitter.uniform(-28, 28), jitter.uniform(-26, 26)
        if on_paving(x, y) and jitter.random() < 0.85 or on_board_or_bench(x, y):
            continue
        z = FLOOR_TOP - 0.02 if on_paving(x, y) else height(x, y) - 0.02
        tuft(f'tuft{tufts}', (x, y, z), jitter.choice(M['grass']), 2000 + tufts, height=0.24 if zone(x, y) == 'court' else jitter.uniform(0.3, 0.55), blades=5)
        tufts += 1


if __name__ == '__main__':
    build()
    finish_arena('lothlorien')
