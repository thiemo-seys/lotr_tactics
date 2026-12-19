import math
import os
import sys

import numpy as np
from mathutils import Quaternion, Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from beasts import tufts
from clips import EASES, degrees_of, wave
from kit import (
    LARGE_BUDGET,
    V,
    bone,
    finish,
    loft,
    lump,
    material,
    nearest_on_polyline,
    part,
    path_rings,
    reset,
    team_material,
    trim_material,
    wind,
)
from rig import FPS, Clip, Rig, crowding, joint, turn_of

WATER = 0x101b18
SLIME = 0x26332c
ARM = 0xA9CC98
ARM_GLOW = 0x5E8A58
UNDER = 0x86AC7C
FINGERS = 0xC7DDB4
EYE = 0xD6E8B0
EYE_GLOW = 0x8FB070

M = {}


def make_materials():
    M.update(
        team=team_material(),
        water=material('water', WATER, roughness=0.12),
        slime=material('slime', SLIME, roughness=0.3),
        arm=material('arm', ARM, roughness=0.35, emission=ARM_GLOW, emission_strength=0.35),
        under=material('arm-under', UNDER, roughness=0.35, emission=ARM_GLOW, emission_strength=0.25),
        fingers=material('fingers', FINGERS, roughness=0.4, emission=ARM_GLOW, emission_strength=0.3),
        eyes=material('watcher-eyes', EYE, roughness=0.4, emission=EYE_GLOW, emission_strength=0.8),
        trim=trim_material(),
    )


POOL = 0.74
RIM_IN, RIM_TOP, RIM_OUT = 0.71, 0.81, 0.9
SURFACE = 0.012
SIDES = 12


def pool():
    ring = [V(POOL * math.cos(math.tau * (i + 0.5) / SIDES), POOL * math.sin(math.tau * (i + 0.5) / SIDES), SURFACE)
            for i in range(SIDES)]
    verts = ring + [V(0, 0, SURFACE)]
    faces = [(i, (i + 1) % SIDES, SIDES) for i in range(SIDES)]
    part('pool', verts, faces, M['water'], outward=V(0, 0, 1))
    rows = []
    for radius, z, k in ((RIM_IN, SURFACE - 0.004, 0.0), (RIM_TOP - 0.03, 0.06, 0.5), (RIM_TOP + 0.03, 0.055, 0.5),
                         (RIM_OUT, 0.002, 1.0)):
        rows.append([V(radius * (1 + 0.03 * k * math.sin(3.1 * i)) * math.cos(math.tau * i / SIDES),
                       radius * (1 + 0.03 * k * math.sin(3.1 * i)) * math.sin(math.tau * i / SIDES), z)
                     for i in range(SIDES)])
    verts, faces, _ = loft(rows)
    part('rim', verts, faces, M['team'], outward=V(0, 0, 1))
    for i, (a, size) in enumerate(((20, 0.06), (95, 0.05), (160, 0.065), (230, 0.055), (300, 0.06))):
        r = RIM_TOP + 0.01 * (i % 2)
        c = V(r * math.cos(math.radians(a)), r * math.sin(math.radians(a)), 0.05)
        lump(f'rim-stone-{i}', c, (size, size * 0.8, size * 0.55), M['trim'], seed=i + 3, rough=0.2, angles=(0, 0, a))


MASS = V(0, 0.02, 0.16)
MASS_RADII = (0.42, 0.4, 0.36)


def mass():
    blob = lump('mass', MASS, MASS_RADII, M['slime'], seed=7, rough=0.12, subdivisions=1)
    for v in blob.data.vertices:
        v.co.z = max(v.co.z, SURFACE + 0.004)
    for s in (-1, 1):
        c = V(s * 0.13, -0.355, 0.33)
        verts = [c + V(s * 0.045, -0.012, 0.012), c + V(-s * 0.04, 0.005, 0.02), c + V(0, -0.004, -0.03)]
        part(f'watcher-eye-{s}', verts, [(0, 1, 2)], M['eyes'], outward=V(s * 0.3, -1, 0.2))
    joint('body_base', V(0, 0.02, SURFACE))
    joint('body_top', V(0, 0.02, 0.5))


ARMS = [
    (0, 1.35, 0.5, 1.0, 1),
    (52, 1.7, 0.46, 0.6, -1),
    (128, 2.0, 0.42, -0.5, 1),
    (180, 1.85, 0.46, 0.8, -1),
    (232, 2.05, 0.42, -0.4, 1),
    (308, 1.6, 0.48, 0.7, -1),
]
LENGTHS = 4
POINTS = 11
JOINTS = (0, 3, 5, 8, 10)
BASE = (0.14, 0.24)


def radius_at(t):
    return 0.072 * (1 - t) ** 0.85 + 0.016


def radial(a):
    return V(math.sin(math.radians(a)), -math.cos(math.radians(a)), 0)


def across(a):
    return V(math.cos(math.radians(a)), math.sin(math.radians(a)), 0)


def arm_points(n):
    a, height, reach, hook, s = ARMS[n - 1]
    out, side = radial(a), across(a)
    points = []
    for i in range(POINTS):
        t = i / (POINTS - 1)
        r = BASE[0] + reach * math.sin(math.pi * 0.9 * t)
        z = BASE[1] + (height - BASE[1]) * t ** 0.92
        if t > 0.7:
            u = (t - 0.7) / 0.3
            r += hook * 0.2 * math.sin(u * math.pi / 2)
            z -= abs(hook) * 0.16 * u * u
        wiggle = 0.09 * s * math.sin(math.tau * t * 0.85)
        points.append(out * r + side * wiggle + V(0, 0, z))
    return points


def tip_of(n):
    points = arm_points(n)
    return points[-1] + 0.05 * (points[-1] - points[-2]).normalized()


def arm(n):
    points = arm_points(n)
    rings = path_rings(points, [radius_at(i / (POINTS - 1)) for i in range(POINTS)], 5, 90 * n, None)
    verts, faces, _ = loft(rings)
    face_mats = [1 if (f % 5) in (2, 3) else 0 for f in range(len(faces))]
    faces = wind(verts, faces, inside=nearest_on_polyline(points))
    last = (len(rings) - 1) * 5
    tip = tip_of(n)
    verts.append(tip)
    faces += wind(verts, [(last + i, last + (i + 1) % 5, len(verts) - 1) for i in range(5)], inside=points[-1])
    face_mats += [0] * 5
    owner = {}
    for i, ring in enumerate(rings):
        k = min(LENGTHS, 1 + sum(1 for j in JOINTS[1:-1] if i >= j))
        for p in ring:
            owner[tuple(round(c, 6) for c in p)] = k
    owner[tuple(round(c, 6) for c in tip)] = LENGTHS

    def follows(p):
        return f'tentacle_{n}_{owner.get(tuple(round(c, 6) for c in p), LENGTHS)}'

    with bone(f'tentacle_{n}_1', follows=follows):
        part(f'arm-{n}', verts, faces, [M['arm'], M['under']], face_mats)
    end, way = points[-1], (points[-1] - points[-2]).normalized()
    a = way.orthogonal().normalized()
    b = way.cross(a)
    fingers = []
    for k in range(3):
        t = math.tau * k / 3
        spread = math.cos(t) * a + math.sin(t) * b
        base_c = end + 0.01 * way
        base = [base_c + 0.018 * spread + 0.012 * way, base_c + 0.018 * spread.cross(way), base_c - 0.018 * spread.cross(way)]
        fingers.append((base, end + 0.1 * way + 0.07 * spread))
    with bone(f'tentacle_{n}_{LENGTHS}'):
        tufts(f'arm-fingers-{n}', fingers, M['fingers'])
    for k, j in enumerate(JOINTS):
        joint(f'tentacle_{n}_{k}', points[j] if j < len(points) - 1 else tip)


def bones():
    out = {'body': ('root', 'body_base', 'body_top')}
    for n in range(1, len(ARMS) + 1):
        for k in range(1, LENGTHS + 1):
            parent = 'body' if k == 1 else f'tentacle_{n}_{k - 1}'
            out[f'tentacle_{n}_{k}'] = (parent, f'tentacle_{n}_{k - 1}', f'tentacle_{n}_{k}')
    return out


def arm_turn(n, out, side):
    a = ARMS[n - 1][0]
    return Quaternion(across(a), math.radians(out)) @ Quaternion(-radial(a), math.radians(side))


def forward_turn(degrees):
    return Quaternion(V(1, 0, 0), math.radians(degrees))


def channels(bends, body=(0, 0, 0), at=(0, 0, 0), ahead=None):
    ch = {'body': V(*body), 'body_at': V(*at)}
    for n, lengths in bends.items():
        for k, (out, side) in enumerate(lengths, 1):
            q = arm_turn(n, out, side)
            if ahead and n in ahead:
                q = forward_turn(ahead[n][k - 1]) @ q
            ch[f'tentacle_{n}_{k}'] = degrees_of(q)
    return ch


def lowest_and_room(rig, ch, chain, wedge):
    motions = rig.solve(ch)
    co = []
    for b in chain:
        p = rig.points(b)
        m = motions[b]
        co.append((p - np.array(m.head)) @ np.array(m.turn.to_matrix()).T + np.array(m.at))
    co = np.concatenate(co)
    return float(co[:, 2].min()), float(crowding(co, wedge).max())


GROUND = 0.008
ROOM = 0.965


def kept(rig, pose, wedge=False):
    def fits(ch, chain):
        low, crowd = lowest_and_room(rig, ch, chain, wedge)
        return low >= GROUND and crowd <= ROOM

    def fitted(f):
        ch = pose(f)
        low = rig.lowest(ch, ['body'])
        if low < GROUND / 4:
            ch['body_at'] = Vector(ch['body_at']) + V(0, 0, GROUND / 4 - low)
        for n in range(1, len(ARMS) + 1):
            chain = [f'tentacle_{n}_{k}' for k in range(1, LENGTHS + 1)]
            for k, b in enumerate(chain):
                if fits(ch, chain[k:]):
                    continue
                own = turn_of(ch[b])
                lo, hi = 0.0, 1.0
                for _ in range(10):
                    mid = (lo + hi) / 2
                    ch[b] = degrees_of(Quaternion().slerp(own, mid))
                    if fits(ch, chain[k:]):
                        lo = mid
                    else:
                        hi = mid
                ch[b] = degrees_of(Quaternion().slerp(own, lo))
        return ch

    return fitted


def writhe(f, n_frames, cycles, amp, phase_of, run=0.12):
    bends = {}
    for n in range(1, len(ARMS) + 1):
        p = phase_of(n)
        bends[n] = [(amp[k] * wave(f, n_frames, cycles, p - run * k), 0.8 * amp[k] * wave(f, n_frames, cycles, p + 0.27 - run * k))
                    for k in range(LENGTHS)]
    return bends


def phase(n):
    return [0.0, 0.37, 0.71, 0.18, 0.55, 0.86][n - 1]


def idle(rig):
    n = round(2.4 * FPS)

    def pose(f):
        bends = writhe(f, n, 2, [3, 6, 8, 10], phase)
        return channels(bends, body=(1.5 * wave(f, n, 1, 0.2), 2 * wave(f, n, 1), 0),
                        at=(0, 0, 0.012 + 0.012 * wave(f, n, 2)))

    return Clip(n, kept(rig, pose), loop=True)


def move(rig):
    n = round(0.6 * FPS)

    def pose(f):
        bends = writhe(f, n, 1, [5, 8, 11, 14], phase, run=0.14)
        surge = wave(f, n, 1)
        ahead = {k: [-6 + 4 * surge, -6 + 2 * surge, -5, -4] for k in range(1, len(ARMS) + 1)}
        return channels(bends, body=(-3 + 3 * surge, 2 * wave(f, n, 1, 0.25), 0),
                        at=(0, 0.01 - 0.025 * surge, 0.018 + 0.016 * wave(f, n, 1, 0.25)), ahead=ahead)

    return Clip(n, kept(rig, pose), loop=True)


def rest_bends():
    return {n: [(0, 0)] * LENGTHS for n in range(1, len(ARMS) + 1)}


def keyed(keys, n, wedge=False, rig=None):
    def at_frame(f):
        if f <= keys[0][0]:
            k0 = k1 = keys[0]
            u = 0.0
        else:
            k0, k1 = keys[-1], keys[-1]
            u = 0.0
            for a, b in zip(keys, keys[1:]):
                if f <= b[0]:
                    k0, k1 = a, b
                    u = EASES[b[1]]((f - a[0]) / (b[0] - a[0]))
                    break
        bends, ahead = {}, {}
        for arm_n in range(1, len(ARMS) + 1):
            bends[arm_n] = [tuple(p + (q - p) * u for p, q in zip(x, y)) for x, y in zip(k0[2][arm_n], k1[2][arm_n])]
            ahead[arm_n] = [p + (q - p) * u for p, q in zip(k0[3].get(arm_n, [0] * LENGTHS), k1[3].get(arm_n, [0] * LENGTHS))]
        body = tuple(p + (q - p) * u for p, q in zip(k0[4], k1[4]))
        at = tuple(p + (q - p) * u for p, q in zip(k0[5], k1[5]))
        return channels(bends, body=body, at=at, ahead=ahead)

    return kept(rig, at_frame, wedge) if rig is not None else at_frame


def uniform(bend):
    return {n: [bend] * LENGTHS for n in range(1, len(ARMS) + 1)}


def attack(rig):
    n = round(0.6 * FPS)
    rest = rest_bends()
    drawn = dict(rest)
    drawn[1] = [(-14, 0), (-22, 0), (-24, 0), (-20, 0)]
    flung = dict(rest)
    flung[1] = [(18, 0), (28, 0), (24, 0), (14, 0)]
    follow = dict(rest)
    follow[1] = [(24, 0), (32, 0), (20, 0), (4, 0)]
    recoil = {k: [(-4, 0)] * LENGTHS for k in range(2, len(ARMS) + 1)}
    for k, v in recoil.items():
        flung[k] = v
        follow[k] = v
    keys = [
        (0, 'smooth', {**rest, 1: [(-6, 0), (-10, 0), (-8, 0), (-4, 0)]}, {}, (0, 0, 0), (0, 0, 0.012)),
        (2, 'smooth', drawn, {}, (-3, 0, 0), (0, 0.015, 0.016)),
        (3, 'in', flung, {}, (4, 0, 0), (0, -0.02, 0.012)),
        (6, 'out', follow, {}, (6, 0, 0), (0, -0.03, 0.006)),
        (12, 'smooth', {**rest, 1: [(2, 0), (6, 0), (9, 0), (6, 0)]}, {}, (1, 0, 0), (0, 0, 0.012)),
        (n, 'smooth', rest, {}, (0, 0, 0), (0, 0, 0.012)),
    ]
    return Clip(n, keyed(keys, n, wedge=True, rig=rig), marks={'strike': 3},
                muzzle=(f'tentacle_1_{LENGTHS}', tip_of(1)))


def raised(spread=10.0, lift=30.0, twist=0.0):
    out = {}
    for k in range(1, len(ARMS) + 1):
        hook = 1 if ARMS[k - 1][3] > 0 else -1
        w = twist * (1 if k % 2 else -1)
        out[k] = [(spread, 0.5 * w), (-8, -w), (-hook * lift / 3, w), (-hook * lift, 0)]
    return out


def cast(rig):
    h = rig.timing.release
    n = round(0.9 * FPS)
    rest = rest_bends()
    reared = raised(8, 24, 6)
    writhing = raised(10, 30, -8)
    back = {k: [-5, -5, -4, -3] for k in range(1, len(ARMS) + 1)}
    front = {1: [26, 30, 26, 18], 2: [24, 28, 24, 16], 6: [24, 28, 24, 16],
             3: [34, 36, 30, 20], 5: [34, 36, 30, 20], 4: [40, 40, 32, 22]}
    keys = [
        (0, 'smooth', rest, {}, (0, 0, 0), (0, 0, 0.012)),
        (h - 6, 'smooth', reared, back, (-4, 0, 0), (0, 0.02, 0.03)),
        (h - 2, 'smooth', writhing, back, (-6, 0, 0), (0, 0.03, 0.035)),
        (h, 'in', rest, front, (6, 0, 0), (0, -0.02, 0.012)),
        (h + 4, 'out', rest, {k: [v * 1.05 for v in vs] for k, vs in front.items()}, (5, 0, 0), (0, -0.02, 0.012)),
        (n, 'smooth', rest, {}, (0, 0, 0), (0, 0, 0.012)),
    ]
    return Clip(n, keyed(keys, n, wedge=True, rig=rig), marks={'height': h})


def stun(rig):
    n = round(1.2 * FPS)

    def pose(f):
        bends = writhe(f, n, 1, [3, 4, 5, 6], phase, run=0.1)
        droop = {k: [(o + d, s) for (o, s), d in zip(v, (6, -18, -28, -30))] for k, v in bends.items()}
        return channels(droop, body=(2 * wave(f, n, 1), 2 * wave(f, n, 1, 0.25), 0), at=(0, 0, 0.004))

    return Clip(n, kept(rig, pose), loop=True)


def death(rig):
    n = round(0.5 * FPS)
    rest = rest_bends()
    flail = {k: [(-6, 6 * (1 if k % 2 else -1)), (-10, -8 * (1 if k % 2 else -1)), (-12, 8), (-8, 0)] for k in range(1, len(ARMS) + 1)}
    fallen = {k: [(12, 6), (-50, -8), (-60, 10), (-50, 0)] for k in range(1, len(ARMS) + 1)}
    keys = [
        (0, 'smooth', rest, {}, (0, 0, 0), (0, 0, 0.012)),
        (3, 'out', flail, {}, (-4, 0, 0), (0, 0, 0.03)),
        (9, 'in', {k: [(o * 0.6, s) for o, s in v] for k, v in fallen.items()}, {}, (5, 2, 0), (0, 0, 0.03)),
        (n, 'out', fallen, {}, (8, 3, 0), (0, 0, 0.035)),
    ]
    return Clip(n, keyed(keys, n, rig=rig))


def victory(rig):
    n = round(0.8 * FPS)
    rest = rest_bends()
    keys = [
        (0, 'smooth', rest, {}, (0, 0, 0), (0, 0, 0.012)),
        (8, 'smooth', raised(6, 18, 10), {}, (-2, 0, 0), (0, 0, 0.04)),
        (16, 'smooth', raised(10, 30, -10), {}, (-3, 0, 0), (0, 0, 0.06)),
        (n, 'smooth', raised(10, 32, 6), {}, (-3, 0, 0), (0, 0, 0.06)),
    ]
    return Clip(n, keyed(keys, n, rig=rig))


CLIPS = {'idle': idle, 'move': move, 'attack': attack, 'cast': cast, 'stun': stun, 'death': death, 'victory': victory}


def build():
    reset()
    make_materials()
    with bone('root'):
        pool()
    with bone('body'):
        mass()
    for n in range(1, len(ARMS) + 1):
        arm(n)
    return Rig(kind='large-creature', bones=bones(), clips=CLIPS)


def main():
    finish('watcher', budget=LARGE_BUDGET, rig=build())


if __name__ == '__main__':
    main()
