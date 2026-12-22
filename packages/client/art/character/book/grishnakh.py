import math

from clips import EASES, Body, Keys, fit, frames_for, into_book, level, made, placed
from mathutils import Matrix
from rig import Clip, V, aligning

from character.book.frodo import blade
from character.common import bob, bump, feet
from character.frodo import looped

CAPTIVES = ('merry', 'pippin')


def off_blade(b, theta, x, y, z, yaw=0.0, elbow=(0.9, 0.3, -0.4)):
    return blade(b, theta, b.near(x, y, z, b.off), elbow, yaw, hand=b.off)


def struggling(ch, f, n, starts, most=1.0):
    for name, start, side in zip(CAPTIVES, starts, (1, -1)):
        kick = bump(f, start * n, (start + 0.3) * n)
        beat = math.sin(math.tau * (f - start * n) / 7)
        ch[name] = V(most * kick * (4 + 5 * beat), 0, most * side * kick * 7 * beat)
    return ch


def gloating_idle(rig, hand='r', seconds=3.4):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    wide = feet(b, V(0.04, 0, 0), V(-0.04, 0, 0))
    knife = blade(b, 68, b.near(0.3, -0.45, -0.45), (0.9, 0.3, -0.4), yaw=8)
    dagger = off_blade(b, 66, 0.3, -0.45, -0.45, yaw=8)
    low = dict(hips_at=V(0, 0, -0.12 * leg), hips=V(4, 0, 0), spine=V(6, 0, 0), head=V(-8, 0, 0))
    k = Keys()
    k.key(0, **wide, **knife, **dagger, **low)
    k.key(14, hips_at=V(-0.06 * leg, 0, -0.14 * leg), spine=V(4, -5, b.yaw(-22)), head=V(-10, -10, b.yaw(-42)))
    k.key(20, **off_blade(b, 20, 0.35, -0.3, 0.3, yaw=14), head=V(-14, -14, b.yaw(-44)))
    k.key(27, 'in', **off_blade(b, 4, 0.45, -0.1, 0.45, yaw=10), head=V(-10, -8, b.yaw(-46)))
    k.key(33, 'out', **off_blade(b, 18, 0.38, -0.25, 0.32, yaw=14), head=V(-15, -14, b.yaw(-44)))
    k.key(44, 'out', **dagger, spine=V(9, 0, b.yaw(6)), head=V(-10, 0, b.yaw(10)), hips_at=V(0.03 * leg, 0, -0.2 * leg))
    k.key(49, 'out', spine=V(-3, 0, b.yaw(3)), hips_at=V(0.02 * leg, 0.02 * leg, 0.0), head=V(-8, 0, b.yaw(10)))
    k.key(54, 'in', spine=V(11, 0, 0), hips_at=V(0, 0, -0.2 * leg), head=V(-14, 0, b.yaw(6)))
    k.key(64, 'in', **blade(b, 80, b.near(0.05, -0.85, -0.2), (0.8, 0.3, -0.4), yaw=-14), spine=V(12, 0, b.yaw(12)),
          head=V(-16, 6, b.yaw(-8)), hips_at=V(0, -0.05 * leg, -0.16 * leg))
    k.key(74, **blade(b, 72, b.near(0.0, -0.75, -0.1), (0.8, 0.3, -0.4), yaw=-24), head=V(-20, -8, b.yaw(-4)), spine=V(9, 0, b.yaw(10)))
    k.key(n, **wide, **knife, **dagger, **low)

    def pose(f):
        ch = looped(k, f, n, {'head': 2})
        ch['hips_at'] = ch['hips_at'] + V(0, 0, 0.015 * leg * bob(f, n, 3))
        jolt = bump(f, 0.5 * n, 0.62 * n)
        ch = struggling(ch, f, n, (0.02, 0.6))
        for name in CAPTIVES:
            ch[name] = ch[name] + V(6 * jolt, 0, 0)
        return ch

    return Clip(n, pose, loop=True)


def seized_victory(rig, hand='r', seconds=3.0):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    k = Keys(lag={'head': 1})
    k.key(0, **b.still())
    k.key(7, 'out', **feet(b, V(0.03, 0, 0), V(-0.03, 0, 0)), **blade(b, 10, b.near(0.45, -0.25, 0.45), yaw=-10),
          **off_blade(b, 10, 0.45, -0.25, 0.45, yaw=-10), hips_at=V(0, 0.03 * leg, -0.06 * leg), spine=V(-8, 0, 0), head=V(-4, 0, 0))
    k.key(12, 'in', **blade(b, 78, b.near(-0.25, -0.8, -0.2), yaw=-34), **off_blade(b, 72, -0.2, -0.7, -0.3, yaw=-34),
          hips_at=V(0, -0.06 * leg, -0.2 * leg), spine=V(16, 0, 0), head=V(-16, 0, 0))
    k.key(19, 'out', **blade(b, 60, b.near(0.75, -0.5, 0.0), yaw=30), **off_blade(b, 60, 0.75, -0.5, 0.0, yaw=30),
          hips_at=V(0, 0, -0.1 * leg), spine=V(2, 0, 0), head=V(-14, 0, 0))
    k.key(26, spine=V(4, 0, 0), head=V(-16, 8, b.yaw(8)))
    k.key(36, 'smooth', **blade(b, 175, b.near(0.45, 0.3, -0.6), (0.9, 0.5, 0.0)), **off_blade(b, 175, 0.45, 0.3, -0.6, elbow=(0.9, 0.5, 0.0)),
          hips_at=V(0, 0.02 * leg, -0.16 * leg), spine=V(10, 0, 0), head=V(-8, 0, b.yaw(-16)))
    k.key(42, hips_at=V(0, 0.02 * leg, -0.18 * leg))

    def pose(f):
        return struggling(k(f), f, n, (0.05, 0.12))

    held = into_book(rig, Clip(n, pose), 40, seconds=0.5, hold=0.95, ease='smooth')

    def laughing(f):
        ch = held.pose(f)
        if f > 58:
            u = min(1.0, (f - 58) / 6)
            shake = math.sin(math.tau * (f - 58) / 6) * math.exp(-(f - 58) / 22)
            ch['spine'] = V(*ch['spine']) + V(-5 * u + 4 * u * shake, 0, 0)
            ch['head'] = V(*ch['head']) + V(-14 * u + 6 * u * shake, 5 * u * shake, 0)
            ch['hips_at'] = V(*ch['hips_at']) + V(0, 0, 0.02 * leg * u * shake)
            for name, beat in zip(CAPTIVES, (0.0, 0.4)):
                ch[name] = V(*ch[name]) + V(5 * u * math.sin(math.tau * ((f - 58) / 8 + beat)), 0, 0)
        return ch

    return held.with_pose(level(rig, laughing))


DROPPED = {'merry': (V(-0.5, -0.05, 0.13), 14), 'pippin': (V(0.52, 0.02, 0.13), -12)}


def spilled(rig, ch, f, start, n):
    if f <= start:
        return ch
    u = (f - start) / (n - start)
    motions = rig.solve(ch)
    for name, (head, yaw) in DROPPED.items():
        slung = motions[name]
        down = (rig.joint(f'{name}_heels') - rig.joint(f'{name}_hood')).normalized()
        flat = Matrix.Rotation(math.radians(yaw), 3, 'Z') @ V(0, 1, 0.02)
        out = V(math.copysign(0.5, head.x), 0, 1).normalized()
        turn = aligning(down, V(0, 1, 0.25), flat, out)
        at = slung.at.lerp(head, u) + V(0, 0, 0.2 * 4 * u * (1 - u))
        placed(rig, ch, name, at, slung.turn.slerp(turn, EASES['smooth'](u)))
        low = rig.lowest(ch, [name])
        if low < 0:
            placed(rig, ch, name, at - V(0, 0, low), slung.turn.slerp(turn, EASES['smooth'](u)))
    return ch


def spilling_death(rig):
    clip = made(rig, 'death', ('knees', {'lay': 0.12}))
    return clip.with_pose(lambda f: spilled(rig, clip.pose(f), f, 3, clip.frames))


CLIPS = fit({'idle': gloating_idle, 'victory': seized_victory, 'death': spilling_death}, between=True)
