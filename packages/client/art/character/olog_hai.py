"""The Olog-hai's idle and victory, "Troll of Mordor" (../README.md, Idle and victory).

- idle: Hulking and slow, it breathes deep, its weight rolling from foot to foot, the shield held
  before it and the hammer hanging heavy at its side; once a loop it snorts, its head jerking up and
  round as it scents the field.
- victory: It crouches, gathering, the hammer lowered before it, then rears up to its full height
  and roars, the hammer thrust high over its head and pumped twice, the shield raised, and holds it.

Made for it when it joined the roster, in the manner of the roster study's picks (../anim-study/roster/).
"""

import math

from clips import Body, Keys, arc, fit, frames_for, wave
from rig import Clip, V
from character.common import bump, feet


def snorts(rig, hand='r', seconds=3.0):
    """Breathing slow and deep, the weight rolling from foot to foot, the shield held before it and the
    hammer hanging at its side, swinging a little; once a loop a snort, the head jerked up and round,
    the shoulders hunching."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg

    def pose(f):
        roll = wave(f, n, 1)
        breath = wave(f, n, 2, -0.1)
        snort = bump(f, 0.55 * n, 0.72 * n)
        ch = feet(b, V(0.03, 0, 0), V(-0.03, 0, 0))
        ch['hips_at'] = V(0.05 * leg * roll, 0, -0.05 * leg + 0.012 * leg * breath)
        ch['hips'] = V(1, -3.0 * roll, 3.0 * wave(f, n, 1, 0.2))
        ch['spine'] = V(3 - 3.0 * breath + 4.0 * snort, 3.0 * roll, b.yaw(-4.0 * wave(f, n, 1, 0.15)))
        ch['head'] = V(-3 + 2.0 * breath - 16.0 * snort, -2.0 * roll, b.yaw(12.0 * wave(f, n, 1, 0.3) - 18.0 * snort))
        swing = 0.04 * wave(f, n, 1, 0.25)
        ch.update(b.arm(hand, b.wrist(hand, 0.0, swing, 0.01 * breath), b.rig.aim(hand, *arc(4 + 6 * swing / 0.04))))
        ch.update(b.arm(b.off, b.wrist(b.off, 0.0, -0.02 * breath, 0.02 * snort)))
        return ch

    return Clip(n, pose, loop=True)


def raised(b, height, theta=0.0):
    """The hammer thrust up, its fist `height` arm's reach over the shoulder and a little before it, the
    haft `theta` degrees from upright towards the front, the elbow kept before it, not out to its side,
    so its long arm stays in its hex."""
    aim, _ = arc(theta)
    return b.arm(b.hand, b.near(0.0, -0.12, height), b.rig.aim(b.hand, aim, b.out(1, 0, 0)), (0.3, -0.4, -0.6))


def roars(rig, hand='r', seconds=2.6):
    """Crouching to gather, the hammer lowered before it; then rearing up to its full height as it roars,
    head thrown back, the hammer thrust high over its head and pumped twice, the shield raised beside it;
    held."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    lowered = b.arm(hand, b.wrist(hand, 0.06, -0.04, 0.0), b.rig.aim(hand, *arc(12)), (0.5, 0.3, -0.6))
    shield_up = b.arm(b.off, b.wrist(b.off, 0.1, 0.0, 0.35))
    k = Keys(lag={'head': 1})
    k.key(0, **b.still())
    k.key(9, 'out', hips_at=V(0, 0, -0.1 * leg), spine=V(6, 0, b.yaw(6)), head=V(8, 0, 0), **lowered,
          **b.arm(b.off, b.wrist(b.off, 0.0, -0.05, -0.05)))
    k.key(18, 'out', hips_at=V(0, 0, 0.01 * leg), spine=V(-12, 0, 0), head=V(-28, 0, 0), **raised(b, 0.95),
          **shield_up, **feet(b))
    for f in (25, 37):
        k.key(f, hips_at=V(0, 0, -0.04 * leg), spine=V(-6, 0, 0), head=V(-20, 0, 0), **raised(b, 0.78, 8))
        k.key(f + 6, 'out', hips_at=V(0, 0, 0.0), spine=V(-12, 0, 0), head=V(-28, 0, 0), **raised(b, 0.95))
    k.key(n, hips_at=V(0, 0, -0.02 * leg), spine=V(-10, 0, 0), head=V(-24, 0, 0), **raised(b, 0.93), **shield_up)
    return Clip(n, k)


def fitted(idle, victory):
    clips = fit({'idle': idle, 'victory': victory}, between=True)
    return {'idle': clips['idle'], 'victory': clips['victory']}


# Its idle and victory, as its Rig takes them (rig.py, Rig.build()).
CLIPS = fitted(snorts, roars)
