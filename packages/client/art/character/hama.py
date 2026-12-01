"""Háma's idle and victory, "Doorward" (../README.md, Idle and victory).

- idle: Barring the door behind his shield, the spear planted beside him, its butt knocked on the
  ground twice a loop, his head lifting in challenge after each.
- victory: Three knocks of the spear on the ground, a stamp and a shout on each, as the guard calls
  at the door; then the spear thrust high and the shield raised.

Chosen as option B of the roster study (../anim-study/roster/).
"""

import math

from clips import Body, Keys, Pole, fit, frames_for, wave
from rig import Clip, V
from character.common import bump, feet, shield_at


def spear_at(b, at, lean=0.0, out=0.0, elbow=(0.9, 0.3, -0.4)):
    """The spear hand at `at`, the shaft upright but for leaning `lean` degrees towards the front and
    `out` degrees out to his side (in when negative), the flat of its head across."""
    t, o = math.radians(lean), math.radians(out)
    axis = V(math.sin(o), -math.sin(t), math.cos(t) * math.cos(o))
    return b.arm(b.hand, at, b.aim(axis, (0, -1, 0)), elbow)


def doorward_idle(rig, hand='r', seconds=2.8):
    """Barring the door: feet set wide behind the shield, the spear planted beside him; twice a loop
    he lifts it and knocks its butt on the ground, his body dropping into the knock and his head
    lifting in challenge after it, chest heaving."""
    b = Body(rig, hand)
    p = Pole(rig, hand)
    n = frames_for(seconds)
    leg = b.leg

    def pose(f):
        u = (f % (n / 2)) / (n / 2)  # through each knock
        lift = math.sin(math.pi * (u - 0.08) / 0.22) if 0.08 < u < 0.3 else 0.0  # up and down onto the ground
        knock = bump(u, 0.2, 0.55)  # the body's drop into the knock
        breath = wave(f, n, 2, 0.3)
        ch = feet(b, V(0.05, -0.04, 0), V(-0.05, 0.03, 0))
        ch['hips_at'] = V(0, -0.02 * leg * knock, -0.1 * leg - 0.07 * leg * knock + 0.01 * leg * breath)
        ch['hips'] = V(3, 0, b.yaw(-4))
        ch['spine'] = V(6 + 10 * knock - 2 * breath, 0, b.yaw(-4) + 3 * wave(f, n, 1))
        ch['head'] = V(-4 - 16 * bump(u, 0.4, 0.9) + 6 * knock, 0, 12 * wave(f, n, 1, 0.2))
        ch['cape'] = V(2 + 4 * knock, 0, 0)
        ch.update(p.lifted(0.2 * lift))
        ch.update(shield_at(b, -0.08, -0.58 - 0.14 * knock, -0.38 + 0.05 * knock))
        return ch

    return Clip(n, pose, loop=True)


def knock_victory(rig, hand='r', seconds=2.6):
    """Three knocks of the spear's butt on the ground, each with a stamp of the left foot and a shout,
    head up, the shield before him; then a gather and the spear thrust high, the shield raised,
    head thrown back, and held."""
    b = Body(rig, hand)
    p = Pole(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    lift = V(0, -0.02, 0.18 * leg)
    guard = shield_at(b, -0.08, -0.6, -0.36)
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(0, **p.planted())
    k.key(4, **guard)
    for start in (4, 18, 32):
        k.key(start + 5, 'out', hips_at=V(-0.03 * leg, 0, -0.02 * leg), spine=V(-2, 0, 0), head=V(-4, 0, 0),
              cape=V(2, 0, 0), **feet(b, lift, None), **p.lifted(0.26))
        k.key(start + 9, 'in', hips_at=V(0, -0.01 * leg, -0.1 * leg), spine=V(10, 0, 0), head=V(-12, 0, 0),
              cape=V(10, 0, 0), **feet(b), **p.planted())
        k.key(start + 13, hips_at=V(0, 0, -0.06 * leg), spine=V(2, 0, 0), head=V(-18, 0, 0), cape=V(4, 0, 0))
    k.key(50, hips_at=V(0, 0, -0.1 * leg), spine=V(10, 0, 0), head=V(-2, 0, 0), cape=V(-2, 0, 0),
          **{**spear_at(b, b.near(0.3, -0.1, -0.05), 4, 4), f'hand_{hand}_world': 0.0})
    k.key(58, 'out', hips_at=V(0, 0, 0.01 * leg), spine=V(-14, 0, 0), head=V(-26, 0, 0), cape=V(16, 0, 0),
          **spear_at(b, b.near(0.3, -0.05, 0.98), 0, 4), **shield_at(b, 0.2, -0.3, 0.3, elbow=(0.7, 0.3, -0.6)))
    k.key(66, spine=V(-11, 0, 0), head=V(-20, 0, 0), cape=V(8, 0, 0), **spear_at(b, b.near(0.3, -0.05, 0.94), 0, 4))
    k.key(n, hips_at=V(0, 0, -0.01 * leg), spine=V(-11, 0, 0), head=V(-20, 0, 0), cape=V(4, 0, 0))
    return Clip(n, k)


# Its idle and victory, as its Rig takes them (rig.py, Rig.build()).
CLIPS = fit({'idle': doorward_idle, 'victory': knock_victory}, between=True)
