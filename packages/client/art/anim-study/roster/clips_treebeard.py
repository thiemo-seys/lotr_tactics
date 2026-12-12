import math

from clips import Body, Keys, fit, frames_for, swaying, wave
from rig import Clip, V
from study_clips import bob, feet


def boulder(b, x, y, z, elbow=(0.9, 0.2, -0.3)):
    return b.arm(b.hand, b.near(x, y, z), None, elbow)


def open_hand(b, x, y, z, elbow=(0.8, 0.1, -0.5)):
    return b.arm(b.off, b.near(x, y, z, b.off), None, elbow)


def by_rest(b, hand, x, y, z, elbow=None):
    return b.arm(hand, b.wrist(hand, x, y, z), None, elbow)


def berserker_idle(rig, hand='r', seconds=3.0):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    wide = 0.03

    def pose(f):
        dip = bob(f, n, 2)
        sway = wave(f, n, 1)
        c, s = math.cos(math.tau * f / n), math.sin(math.tau * f / n)
        ch = feet(b, V(wide, 0.0, 0), V(-wide, 0.0, 0))
        ch['hips_at'] = V(0.03 * leg * sway, 0, -0.08 * leg - 0.035 * leg * dip)
        ch['hips'] = V(3, -3 * sway, b.yaw(-5) + 4 * wave(f, n, 1, 0.1))
        ch['spine'] = V(9 + 4 * dip, 4 * sway, b.yaw(-6) - 5 * wave(f, n, 1, 0.2))
        ch['head'] = V(-10 - 3 * dip, -2 * sway, 16 * wave(f, n, 1, 0.3))
        ch.update(boulder(b, 0.25 + 0.04 * c, 0.12, 0.25 + 0.06 * s - 0.04 * dip))
        ch.update(open_hand(b, 0.2 + 0.04 * s, -0.6, -0.25 + 0.06 * dip))
        return ch

    return Clip(n, pose, loop=True)


def berserker_victory(rig, hand='r', seconds=3.0):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    lifted = boulder(b, 0.22, -0.2, 0.72, (0.8, 0.3, -0.5))
    pound = by_rest(b, hand, -0.1, -0.15, 0.12, (0.9, 0.2, -0.3))
    braced = by_rest(b, b.off, 0.15, -0.1, 0.1)
    k = Keys(lag={'head': 2})
    k.key(0, **b.still())
    k.key(12, hips_at=V(0, 0, -0.12 * leg), spine=V(16, 0, 0), head=V(2, 0, 0), **by_rest(b, hand, 0.0, -0.2, -0.05),
          **by_rest(b, b.off, 0.0, -0.2, -0.05))
    k.key(22, 'out', hips_at=V(0, 0, 0.0), spine=V(-12, 0, 0), head=V(-24, 0, 0),
          **boulder(b, 0.32, 0.0, 0.85, (0.7, 0.3, -0.6)), **open_hand(b, 0.35, 0.0, 0.8, (0.7, 0.3, -0.6)))
    for i, f in enumerate(range(27, 52, 5)):
        s = 1 if i % 2 else -1
        k.key(f, hips_at=V(0, 0, (-0.015 + 0.01 * s) * leg), spine=V(-12, 3 * s, 2 * s), head=V(-24, -3 * s, 5 * s))
    k.key(58, hips_at=V(0, 0, -0.03 * leg), spine=V(-4, 0, b.yaw(8)), head=V(-10, 0, 0), **lifted, **braced)
    k.key(64, 'in', hips_at=V(0, -0.02 * leg, -0.11 * leg), spine=V(14, 0, b.yaw(-4)), head=V(-6, 0, 0), **pound)
    k.key(70, 'out', hips_at=V(0, 0, -0.04 * leg), spine=V(-3, 0, b.yaw(8)), head=V(-10, 0, 0), **lifted)
    k.key(76, 'in', hips_at=V(0, -0.02 * leg, -0.12 * leg), spine=V(15, 0, b.yaw(-4)), head=V(-6, 0, 0), **pound)
    k.key(84, 'out', hips_at=V(0, 0, 0.0), spine=V(-10, 0, 0), head=V(-20, 0, 0),
          **boulder(b, 0.4, -0.05, 0.9), **by_rest(b, b.off, 0.1, -0.15, 0.15))
    k.key(n, hips_at=V(0, 0, -0.01 * leg), spine=V(-9, 0, 0), head=V(-18, 0, 0), **boulder(b, 0.4, -0.05, 0.88))
    return Clip(n, k)


def rage_idle(rig, hand='r', seconds=3.2):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg

    def pose(f):
        u = f / n
        inhale = wave(f, n, 1)
        lift = math.sin(math.pi * min(max((u - 0.5) / 0.22, 0.0), 1.0)) ** 2
        thump = math.exp(-((u - 0.74) / 0.04) ** 2)
        ch = feet(b, None, V(0, -0.04, 0.26 * leg * lift))
        ch['hips_at'] = V(0.06 * leg * lift, 0, -0.05 * leg + 0.025 * leg * inhale - 0.07 * leg * thump)
        ch['hips'] = V(0, 5 * lift, 3 * wave(f, n, 1, 0.3))
        ch['spine'] = V(8 - 9 * inhale + 9 * thump, -3 * lift, 4 * wave(f, n, 1, 0.3))
        ch['head'] = V(-10 + 4 * inhale - 4 * thump, 2 * lift, 22 * wave(f, n, 1, 0.15))
        ch.update(by_rest(b, hand, 0.05 * inhale + 0.1 * lift, -0.04, 0.14 * inhale - 0.1 * thump))
        ch.update(by_rest(b, b.off, 0.06 * inhale + 0.06 * lift, -0.06, 0.14 * inhale - 0.1 * thump))
        return ch

    return Clip(n, pose, loop=True)


def rage_victory(rig, hand='r', seconds=3.0):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    up = V(0, -0.04, 0.28 * leg)
    k = Keys(lag={'head': 2})
    k.key(0, **b.still())
    for start, foot in ((4, 'l'), (28, 'r')):
        s = 1 if foot == 'l' else -1
        k.key(start + 9, 'out', **feet(b, up if foot == 'l' else None, up if foot == 'r' else None),
              hips_at=V(-s * 0.045 * leg, 0, -0.01 * leg), hips=V(0, -s * 6, 0), spine=V(-4, s * 4, s * 6),
              head=V(-12, 0, -s * 6),
              **by_rest(b, hand, 0.12, -0.03 - 0.14 * s, 0.05), **by_rest(b, b.off, 0.1, -0.03 + 0.14 * s, 0.05))
        k.key(start + 15, 'in', **feet(b), hips_at=V(0, 0, -0.1 * leg), hips=V(0, 0, 0), spine=V(10, 0, 0),
              head=V(-4, 0, 0))
        k.key(start + 21, hips_at=V(0, 0, -0.05 * leg), spine=V(4, 0, 0), head=V(-8, 0, 0))
    k.key(54, hips_at=V(0, 0, -0.12 * leg), spine=V(14, 0, 0), head=V(4, 0, 0), **by_rest(b, hand, 0.0, -0.2, -0.05),
          **by_rest(b, b.off, 0.0, -0.2, -0.05))
    k.key(64, 'out', hips_at=V(0, 0, 0.02 * leg), spine=V(-13, 0, 0), head=V(-28, 0, 0),
          **boulder(b, 0.35, -0.1, 0.9, (0.7, 0.3, -0.6)), **open_hand(b, 0.35, -0.1, 0.88, (0.7, 0.3, -0.6)))
    k.key(74, hips_at=V(0, 0, 0.01 * leg), spine=V(-11, 0, 0), head=V(-25, 0, 0))
    k.key(n, hips_at=V(0, 0, 0.0), spine=V(-11, 0, 0), head=V(-24, 0, 0),
          **boulder(b, 0.36, -0.1, 0.88), **open_hand(b, 0.36, -0.1, 0.86))
    return Clip(n, k)


def ent(clips):
    return swaying(swaying(fit(clips, between=True), 'beard', share=0.6, lag=2, drag=0.5), 'leaves', lag=2, drag=0.5)


A = ent({'idle': berserker_idle, 'victory': berserker_victory})
B = ent({'idle': rage_idle, 'victory': rage_victory})

OPTIONS = {
    'a': {'idle': A['idle'], 'victory': A['victory']},
    'b': {'idle': B['idle'], 'victory': B['victory']},
}
