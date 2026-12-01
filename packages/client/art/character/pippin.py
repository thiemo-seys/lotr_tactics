"""Pippin's idle and victory, "Cheek" (../README.md, Idle and victory).

- idle: Rocking on his heels, a hand on his hip, tossing the stone up and catching it, his eyes
  following it.
- victory: A jig from foot to foot, the stone flung high and caught over his head, then a showman's
  ta-da, head on one side.

Chosen as option B of the roster study (../anim-study/roster/).
"""

from clips import Body, Keys, frames_for, wave
from rig import Clip, V
from character.common import bump, feet


WIDE = 0.4  # how far out from the shoulder the stone goes up, past his curls


def tossed(rig, ch, height, spin=0.0, hand='r'):
    """`ch` with the stone `height` above the fingers, straight up in the model's frame, turned
    `spin` degrees as it flies."""
    if height <= 0:
        ch['stone'] = V(0, 0, 0)
        ch['stone_at'] = V(0, 0, 0)
        return ch
    m = rig.solve(ch)[f'hand_{hand}']
    ch['stone_at'] = m.turn.inverted() @ V(0, 0, height)
    ch['stone'] = V(spin, 0, 0)
    return ch


def flight(f, start, end, height):
    """A stone's height over its flight from frame `start` to `end`: a parabola, `height` at the top."""
    if f <= start or f >= end:
        return 0.0
    u = (f - start) / (end - start)
    return 4 * height * u * (1 - u)


def toss_idle(rig, hand='r', seconds=2.4):
    """Cheek: rocking on his heels, a hand on his hip, the stone tossed up out by his shoulder and
    caught twice a loop, spinning, his eyes following it up and down, the other way between."""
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
    """Cheek: a jig, four hops from foot to foot, kicking out the other and swinging his arms; then the
    stone flung high and caught over his head; then a ta-da, the stone held up, the other arm flung
    out and a heel cocked, grinning with his head on one side, held."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    k = Keys(lag={'head': 1})
    k.key(0, **b.still())
    hop = 0.14 * leg
    for i, f in enumerate(range(5, 29, 6)):
        s = 1 if i % 2 else -1  # on his left foot when s is 1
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


# Its idle and victory, as its Rig takes them (rig.py, Rig.build()).
CLIPS = {'idle': toss_idle, 'victory': jig_victory}
