import math

from clips import arc


def bob(f, n, cycles=1, phase=0.0):
    return 0.5 - 0.5 * math.cos(math.tau * (cycles * f / n + phase))


def bump(f, start, end):
    if f <= start or f >= end:
        return 0.0
    return math.sin(math.pi * (f - start) / (end - start)) ** 2


def feet(b, lift_l=None, lift_r=None):
    ch = {}
    for s, off in (('l', lift_l), ('r', lift_r)):
        at = b.rest[f'foot_{s}_at']
        ch[f'foot_{s}_at'] = at + off if off is not None else at
    return ch


def axe_up(b, height=0.98, theta=0.0, out=0.08, ahead=-0.05):
    aim, _ = arc(theta)
    return b.arm(b.hand, b.near(out, ahead, height), b.rig.aim(b.hand, aim, b.out(1, 0, 0)), (0.9, 0.2, -0.3))


def shield_at(b, x, y, z, elbow=(0.9, 0.1, -0.4)):
    return b.arm(b.off, b.near(x, y, z, b.off), elbow=elbow)
