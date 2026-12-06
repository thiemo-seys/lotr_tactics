"""Shagrat's idle and victory, "Captain of the Tower" (../README.md, Idle and victory).

- idle: Hunched and restless, he rocks from foot to foot, his long blade arm swinging low, and twice a
  loop knocks the flat of the blade on the rim of his shield, glaring round him.
- victory: He hammers the blade on his shield three times, the shield shoved out at the fallen foe,
  then thrusts the blade up high and roars, the shield raised, and holds it.

Made for him when he joined the roster, in the manner of the roster study's picks (../anim-study/roster/).
"""

import math

from clips import Body, Keys, arc, fit, frames_for, wave
from rig import Clip, V
from character.common import axe_up, bump, feet, shield_at


def knocks(rig, hand='r', seconds=2.4):
    """Hunched, rocking from foot to foot, the blade arm swinging low by his knee; twice a loop the blade
    is brought across and its flat knocked on the shield's rim, the shield jarring, and the head swings to
    glare round him."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg

    def knock(f):
        """1 as the blade meets the shield, twice a loop, rising and falling over a fifth of it."""
        u = (f / n) % 0.5
        return math.sin(math.pi * u / 0.2) ** 2 if u < 0.2 else 0.0

    def pose(f):
        rock = wave(f, n, 1)
        k = knock(f)
        ch = feet(b, V(0.02, 0, 0.03 * leg * max(0.0, -rock) ** 2), V(-0.02, 0, 0.03 * leg * max(0.0, rock) ** 2))
        ch['hips_at'] = V(0.05 * leg * rock, 0, -0.06 * leg)
        ch['hips'] = V(2, -4.0 * rock, 4.0 * wave(f, n, 1, 0.2))
        ch['spine'] = V(4 + 3.0 * k, 3.0 * rock, b.yaw(6.0 * k) - 6.0 * wave(f, n, 1, 0.15))
        ch['head'] = V(-6 + 2.0 * k, -2.0 * rock, 20.0 * wave(f, n, 1, 0.35))
        swing = 0.06 * wave(f, n, 2, 0.25)
        at = b.wrist(hand, -0.32 * k, -0.12 * k + swing, 0.12 * k)
        aim, face = arc(-20 + 70 * k, b.yaw(-30 * k))
        ch.update(b.arm(hand, at, b.rig.aim(hand, aim, face), (0.9, 0.3, -0.4)))
        ch.update(shield_at(b, -0.05, -0.45 - 0.04 * k, -0.5 + 0.03 * k))
        return ch

    return Clip(n, pose, loop=True)


def hammers(rig, hand='r', seconds=2.4):
    """The blade beaten on the shield three times, the shield shoved out at the fallen foe with each,
    the body jarring; then the blade thrust up high as he rears back and roars, the shield raised, and
    held."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    held = shield_at(b, -0.05, -0.5, -0.4)
    shoved = shield_at(b, -0.05, -0.75, -0.3)
    cocked = b.arm(hand, b.near(0.25, -0.1, 0.45), b.rig.aim(hand, *arc(-30)), (0.9, 0.2, -0.3))
    beat = b.arm(hand, b.wrist(hand, -0.35, -0.2, 0.2), b.rig.aim(hand, *arc(70, b.yaw(-35))), (0.9, 0.3, -0.4))
    k = Keys(lag={'head': 1})
    k.key(0, **b.still())
    k.key(5, hips_at=V(0, 0, -0.06 * leg), spine=V(4, 0, b.yaw(6)), head=V(-4, 0, 0), **cocked, **held)
    for start in (5, 15, 25):
        k.key(start + 5, 'in', hips_at=V(0, -0.02 * leg, -0.09 * leg), spine=V(10, 0, b.yaw(-6)), head=V(-8, 0, 0),
              **beat, **shoved)
        k.key(start + 10, 'out', hips_at=V(0, 0, -0.06 * leg), spine=V(4, 0, b.yaw(6)), head=V(-4, 0, 0),
              **cocked, **held)
    k.key(44, 'out', hips_at=V(0, 0, 0.0), spine=V(-12, 0, 0), head=V(-26, 0, 0), **axe_up(b, 0.98, 0),
          **shield_at(b, 0.05, -0.45, -0.15), **feet(b))
    k.key(52, hips_at=V(0, 0, -0.03 * leg), spine=V(-8, 0, 0), head=V(-20, 0, 0), **axe_up(b, 0.9, 5))
    k.key(n, hips_at=V(0, 0, -0.02 * leg), spine=V(-10, 0, 0), head=V(-22, 0, 0), **axe_up(b, 0.95, 0))
    return Clip(n, k)


def fitted(idle, victory):
    clips = fit({'idle': idle, 'victory': victory}, between=True)
    return {'idle': clips['idle'], 'victory': clips['victory']}


# Its idle and victory, as its Rig takes them (rig.py, Rig.build()).
CLIPS = fitted(knocks, hammers)
