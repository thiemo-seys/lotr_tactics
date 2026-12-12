import math

from clips import Body, Keys, frames_for, wave
from rig import Clip, V
from study_clips import axe_up, bob, bump, feet

WIDE = 0.4


def palm(b, x=-0.2, y=-0.75, z=-0.25, elbow=(0.9, 0.1, -0.5)):
    return b.arm(b.off, b.near(x, y, z, b.off), elbow=elbow)


def tossed(rig, ch, height, spin=0.0, hand='r'):
    if height <= 0:
        ch['stone'] = V(0, 0, 0)
        ch['stone_at'] = V(0, 0, 0)
        return ch
    m = rig.solve(ch)[f'hand_{hand}']
    ch['stone_at'] = m.turn.inverted() @ V(0, 0, height)
    ch['stone'] = V(spin, 0, 0)
    return ch


def flight(f, start, end, height):
    if f <= start or f >= end:
        return 0.0
    u = (f - start) / (end - start)
    return 4 * height * u * (1 - u)


def berserker_idle(rig, hand='r', seconds=1.6):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    wide = 0.03

    def pose(f):
        hop = bob(f, n, 4)
        ch = feet(b, V(wide, 0.0, 0), V(-wide, 0.0, 0))
        ch['hips_at'] = V(0.02 * leg * wave(f, n, 1), 0, -0.13 * leg + 0.05 * leg * hop)
        ch['hips'] = V(4, 0, b.yaw(-8) + 7.0 * wave(f, n, 1))
        ch['spine'] = V(10 - 3.0 * hop, 3.0 * wave(f, n, 1), b.yaw(-10) - 6.0 * wave(f, n, 1, 0.1))
        ch['head'] = V(-10 + 2.0 * hop, 0, b.yaw(12) + 16.0 * wave(f, n, 2, 0.2))
        c, s = math.cos(math.tau * 2 * f / n), math.sin(math.tau * 2 * f / n)
        ch.update(b.arm(hand, b.near(WIDE + 0.05 * c, 0.25 + 0.08 * s, 0.35 + 0.06 * c),
                        b.aim((0.3, 0.6, 0.75), (0.2, -0.4, 0.2)), (0.8, 0.4, -0.3)))
        ch.update(palm(b, -0.1 + 0.03 * s, -0.78, -0.05 + 0.04 * hop))
        return ch

    return Clip(n, pose, loop=True)


def berserker_victory(rig, hand='r', seconds=2.2):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    wide = {**axe_up(b, 0.6, -25, out=0.85), **palm(b, 0.8, 0.0, 0.5, elbow=(0.6, 0.4, -0.7))}
    held = palm(b, -0.4, -0.75, -0.3, elbow=(1.0, 0.0, -0.3))
    cocked = b.arm(hand, b.near(WIDE, -0.05, 0.4), b.aim((0.2, 0.5, 0.85), (0.0, -0.5, 0.2)), (0.9, 0.2, -0.3))
    smack = b.arm(hand, b.near(-0.35, -0.8, -0.12), b.aim((0.0, -0.6, 0.8), (0.0, 0.0, -1.0)), (0.9, 0.2, -0.3))
    k = Keys(lag={'head': 1})
    k.key(0, **b.still())
    k.key(8, hips_at=V(0, 0, -0.16 * leg), spine=V(18, 0, 0), head=V(4, 0, 0),
          **b.arm(hand, b.near(0.38, -0.4, -0.3), b.tip(0)), **palm(b, 0.05, -0.55, -0.6))
    k.key(14, 'out', hips_at=V(0, 0, 0.0), spine=V(-16, 0, 0), head=V(-26, 0, 0), **wide)
    for i, f in enumerate(range(17, 36, 3)):
        s = 1 if i % 2 else -1
        k.key(f, hips_at=V(0, 0, (-0.02 + 0.015 * s) * leg), spine=V(-16, 4 * s, 2 * s), head=V(-26, -3 * s, 6 * s))
    k.key(41, hips_at=V(0, 0, -0.07 * leg), spine=V(6, 0, b.yaw(-6)), head=V(-4, 0, 0), **cocked, **held)
    k.key(45, 'in', spine=V(12, 0, b.yaw(8)), **smack)
    k.key(50, 'out', spine=V(4, 0, b.yaw(-6)), **cocked)
    k.key(54, 'in', spine=V(12, 0, b.yaw(8)), **smack)
    k.key(60, 'out', hips_at=V(0, 0, 0), spine=V(-12, 0, 0), head=V(-22, 0, 0),
          **axe_up(b, 0.98, 0, out=WIDE), **palm(b, 0.3, -0.3, -0.35))
    k.key(n, hips_at=V(0, 0, -0.01 * leg), spine=V(-10, 0, 0), head=V(-18, 0, 0))
    return Clip(n, k)


def toss_idle(rig, hand='r', seconds=2.4):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    hip = b.arm(b.off, b.wrist(b.off, 0.25, 0.2, 0.05), b.tip(30), (1.0, 0.3, 0.0))
    tosses = [(0.12 * n, 0.38 * n), (0.6 * n, 0.86 * n)]

    def pose(f):
        rock = wave(f, n, 2, 0.1)
        flick = sum(bump(f, a - 0.08 * n, a + 0.04 * n) for a, _ in tosses)
        catch = sum(bump(f, e - 0.02 * n, e + 0.1 * n) for _, e in tosses)
        up = sum(flight(f, a, e, 1.0) for a, e in tosses)
        ch = b.planted()
        ch['hips_at'] = V(0.02 * leg * wave(f, n, 1), 0.04 * leg * rock, -0.05 * leg - 0.03 * leg * catch)
        ch['hips'] = V(-3 * rock, 3.0 * wave(f, n, 1), b.yaw(-6))
        ch['spine'] = V(-6 - 3 * rock + 4 * catch, b.side * 4, b.yaw(-4) + 4 * wave(f, n, 1, 0.3))
        ch['head'] = V(-6 - 22 * up + 8 * catch, b.side * -8, b.yaw(8) + 18 * wave(f, n, 1, 0.6) * (1 - up))
        ch.update(b.arm(hand, b.near(WIDE + 0.05, -0.25, 0.05 + 0.25 * flick - 0.1 * catch),
                        b.aim((0.0, -0.2, 1.0), (1.0, 0.0, 0.0)), (0.9, 0.2, -0.4)))
        ch.update(hip)
        h = sum(flight(f, a, e, 0.3) for a, e in tosses)
        return tossed(rig, ch, h, 720 * sum((f - a) / (e - a) for a, e in tosses if a < f < e))

    return Clip(n, pose, loop=True)


def jig_victory(rig, hand='r', seconds=2.6):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    k = Keys(lag={'head': 1})
    k.key(0, **b.still())
    hop = 0.14 * leg
    for i, f in enumerate(range(5, 29, 6)):
        s = 1 if i % 2 else -1
        kick = V(-s * 0.02, -0.08, 0.14 * leg)
        k.key(f, 'out', hips_at=V(s * 0.04 * leg, 0, hop), hips=V(0, s * -6, s * 10), spine=V(-4, s * 8, -s * 8),
              head=V(-6, s * -10, s * 8), **feet(b, kick + V(0, 0, hop) if s < 0 else V(0, 0, hop),
                                                  kick + V(0, 0, hop) if s > 0 else V(0, 0, hop)),
              **b.arm(hand, b.near(WIDE, -0.3 + 0.2 * s, 0.1), b.aim((0.0, -0.2, 1.0), (1.0, 0.0, 0.0)), (0.9, 0.2, -0.4)),
              **b.arm(b.off, b.wrist(b.off, 0.3, -0.25 * s, 0.25), elbow=(1.0, 0.2, -0.2)))
        k.key(f + 3, 'in', hips_at=V(s * 0.04 * leg, 0, -0.06 * leg),
              **feet(b, kick if s < 0 else None, kick if s > 0 else None))
    k.key(33, hips_at=V(0, 0, -0.14 * leg), hips=V(0, 0, 0), spine=V(12, 0, 0), head=V(-2, 0, 0), **feet(b),
          **b.arm(hand, b.near(0.3, -0.45, -0.35), b.aim((0.0, -0.2, 1.0), (1.0, 0.0, 0.0)), (0.9, 0.2, -0.4)),
          **b.arm(b.off, b.wrist(b.off, 0.05, -0.05, 0.05)))
    k.key(38, 'out', hips_at=V(0, 0, 0.03 * leg), spine=V(-8, 0, 0), head=V(-24, 0, 0),
          **b.arm(hand, b.near(0.3, -0.25, 0.75), b.aim((0.0, 0.0, 1.0), (1.0, 0.0, 0.0)), (0.9, 0.2, -0.4)))
    k.key(46, hips_at=V(0, 0, -0.02 * leg), spine=V(-12, 0, 0), head=V(-34, 0, 0),
          **b.arm(hand, b.near(0.3, -0.25, 0.55), b.aim((0.0, 0.0, 1.0), (1.0, 0.0, 0.0)), (0.9, 0.2, -0.4)))
    k.key(52, 'out', hips_at=V(0, 0, -0.05 * leg), spine=V(-6, 0, 0), head=V(-20, 0, 0),
          **b.arm(hand, b.near(0.3, -0.25, 0.7), b.aim((0.0, 0.0, 1.0), (1.0, 0.0, 0.0)), (0.9, 0.2, -0.4)))
    tada = dict(hips_at=V(b.side * -0.03 * leg, 0, -0.03 * leg), hips=V(0, b.side * 4, b.yaw(-10)),
                spine=V(-10, b.side * -6, b.yaw(-6)), head=V(-10, b.side * 12, b.yaw(10)),
                **feet(b, V(0.0, 0.03, 0.06 * leg), None),
                **b.arm(hand, b.near(WIDE + 0.1, -0.2, 0.9), b.aim((0.15, 0.0, 1.0), (1.0, 0.0, 0.0)), (0.9, 0.2, -0.4)),
                **b.arm(b.off, b.near(0.85, -0.25, 0.15, b.off), b.tip(-20), (0.4, 0.4, -0.8)))
    k.key(60, 'out', **tada)
    k.key(n, **{**tada, 'head': V(-8, b.side * 14, b.yaw(12)), 'spine': V(-11, b.side * -6, b.yaw(-6))})

    def pose(f):
        ch = k(f)
        h = flight(f, 38, 52, 0.45)
        return tossed(rig, ch, h, 720 * (f - 38) / 14)

    return Clip(n, pose)


OPTIONS = {
    'a': {'idle': berserker_idle, 'victory': berserker_victory},
    'b': {'idle': toss_idle, 'victory': jig_victory},
}
