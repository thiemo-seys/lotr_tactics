"""Helpers the units' idles and victories share (../README.md, Idle and victory): a rise and fall
that loops, a smooth bump, feet moved from where they stand, a weapon thrust up and a shield
held out."""

import math

from clips import arc


def bob(f, n, cycles=1, phase=0.0):
    """0 to 1 and back over a loop, `cycles` times: 0 on frame 0 (with no phase), 1 halfway."""
    return 0.5 - 0.5 * math.cos(math.tau * (cycles * f / n + phase))


def bump(f, start, end):
    """0 outside frames start to end, rising smoothly to 1 halfway between and back."""
    if f <= start or f >= end:
        return 0.0
    return math.sin(math.pi * (f - start) / (end - start)) ** 2


def feet(b, lift_l=None, lift_r=None):
    """Both feet's channels: where they stand, or moved by an offset each."""
    ch = {}
    for s, off in (('l', lift_l), ('r', lift_r)):
        at = b.rest[f'foot_{s}_at']
        ch[f'foot_{s}_at'] = at + off if off is not None else at
    return ch


def axe_up(b, height=0.98, theta=0.0, out=0.08, ahead=-0.05):
    """The axe hand thrust up: the fist `height` arm's reach over the shoulder, the haft `theta`
    degrees from upright towards the front, the blade outwards."""
    aim, _ = arc(theta)
    return b.arm(b.hand, b.near(out, ahead, height), b.rig.aim(b.hand, aim, b.out(1, 0, 0)), (0.9, 0.2, -0.3))


def shield_at(b, x, y, z, elbow=(0.9, 0.1, -0.4)):
    """The shield hand at a point by its shoulder (Body.near()), the shield facing as it rests."""
    return b.arm(b.off, b.near(x, y, z, b.off), elbow=elbow)
