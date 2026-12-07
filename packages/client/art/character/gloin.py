"""Glóin's idle and victory, "Envoy of Erebor" (../README.md, Idle and victory).

- idle: Planted wide, his fist on his hip, he rocks back on his heels and forward onto his toes, chin
  up, swings the broad axe up onto his shoulder, taps it there twice, and brings it down before him to
  lean on it, with a jut of his forked beard.
- victory: The axe swung up and round onto his shoulder; then a great laugh, his head thrown back and
  his round belly shaking; then the axe thrust up high, his fist still on his hip and his chin up.

Made for him when he joined the roster with slice C, in the manner of the roster study's picks
(../anim-study/roster/). His left fist stays on his hip in both, as it does as he stands (resting()).
"""

from clips import Body, Keys, arc, fit, frames_for, resting
from rig import Clip, V
from character.common import axe_up, bob, feet
from character.gimli import looped


def axe_at(b, theta, at, elbow=(0.8, 0.3, -0.4), yaw=0.0):
    """The axe hand at `at` (Body.near()), the haft swung over the top to `theta` (arc())."""
    aim, face = arc(theta, b.yaw(yaw))
    return b.arm(b.hand, at, b.rig.aim(b.hand, aim, face), elbow)


def shouldered(b, lift=0.0):
    """The broad axe laid back over his right shoulder, the fist before it, `lift` raising it."""
    return axe_at(b, -48 + 10 * lift, b.near(0.14, -0.3, 0.2 + 0.08 * lift), (0.7, 0.2, -0.6), yaw=-6)


def envoy_idle(rig, hand='r', seconds=3.2):
    """Rocking heel to toe, chin up; the axe up onto his shoulder, tapped twice, then down before him
    to lean on, his beard jutting."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    wide = feet(b, V(0.03, 0.0, 0), V(-0.03, 0.0, 0))
    ready = axe_at(b, 12, b.near(0.06, -0.42, -0.08), (0.8, 0.3, -0.4))
    lean_on = axe_at(b, 18, b.near(0.0, -0.5, -0.3), (0.7, 0.4, -0.5), yaw=4)
    proud = dict(hips_at=V(0, 0, -0.05 * leg), hips=V(-2, 0, 0), spine=V(-4, 0, 0), head=V(-8, 0, 0), cape=V(2, 0, 0))
    k = Keys()
    k.key(0, **wide, **ready, **proud)
    # Up onto the shoulder.
    k.key(10, 'out', **shouldered(b, 0.4), spine=V(-6, 0, b.yaw(6)), head=V(-10, 0, b.yaw(-6)))
    k.key(14, **shouldered(b), spine=V(-5, 0, b.yaw(4)))
    # Tapped there twice, his chin up and the beard jutting.
    for f in (20, 30):
        k.key(f, 'out', **shouldered(b, 0.6), head=V(-14, 0, b.yaw(-8)))
        k.key(f + 4, 'in', **shouldered(b), head=V(-9, 0, b.yaw(-4)))
    # Down before him to lean on, then back up to the ready.
    k.key(48, **shouldered(b, 0.2), spine=V(-4, 0, b.yaw(2)))
    k.key(58, 'out', **lean_on, hips_at=V(0, -0.02 * leg, -0.08 * leg), spine=V(8, 0, b.yaw(-4)), head=V(-4, 0, 0),
          cape=V(5, 0, 0))
    k.key(78, **lean_on, spine=V(7, 0, b.yaw(-2)), head=V(-10, 0, b.yaw(10)))
    k.key(n, **wide, **ready, **proud)

    def pose(f):
        ch = looped(k, f, n, {'head': 2, 'cape': 3})
        rock = bob(f, n, 3)  # back on his heels and forward onto his toes
        ch['hips_at'] = ch['hips_at'] + V(0, 0.025 * leg * (rock - 0.5), 0.012 * leg * rock)
        ch['hips'] = ch['hips'] + V(-3 * (rock - 0.5), 0, 0)
        return ch

    return Clip(n, pose, loop=True)


def laugh_victory(rig, hand='r', seconds=2.6):
    """The axe swung up onto his shoulder; a great laugh, his head back and his belly shaking; then
    the axe thrust up high, his chin up."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(9, 'out', **shouldered(b, 0.3), hips_at=V(0, 0, -0.04 * leg), spine=V(-4, 0, b.yaw(8)), head=V(-6, 0, 0))
    k.key(13, **shouldered(b))
    # The laugh: thrown back, then shaking with it.
    k.key(20, 'out', hips_at=V(0, 0.02 * leg, -0.05 * leg), spine=V(-16, 0, 0), head=V(-24, 0, 0), cape=V(10, 0, 0))
    for i, f in enumerate(range(23, 44, 3)):
        s = 1 if i % 2 else -1
        k.key(f, hips_at=V(0, 0.02 * leg, (-0.05 + 0.012 * s) * leg), spine=V(-15 + 2 * s, 0, b.yaw(2 * s)),
              head=V(-22 - 3 * s, 0, 0))
    k.key(47, hips_at=V(0, 0.01 * leg, -0.04 * leg), spine=V(-8, 0, 0), head=V(-8, 0, 0), **shouldered(b, 0.2))
    # The axe thrust up high, chin up, held.
    k.key(56, 'out', **axe_up(b, 0.98, -4, out=0.12), hips_at=V(0, 0, 0.0), spine=V(-10, 0, b.yaw(4)),
          head=V(-16, 0, 0), cape=V(8, 0, 0))
    k.key(64, **axe_up(b, 0.94, -2, out=0.12), spine=V(-8, 0, b.yaw(3)), head=V(-13, 0, 0))
    k.key(n, **axe_up(b, 0.95, -3, out=0.12), spine=V(-9, 0, b.yaw(3)), head=V(-14, 0, 0), cape=V(4, 0, 0),
          hips_at=V(0, 0, -0.01 * leg))
    return Clip(n, k)


# Its idle and victory, as its Rig takes them (rig.py, Rig.build()).
CLIPS = resting(fit({'idle': envoy_idle, 'victory': laugh_victory}, between=True), held=('idle', 'victory'))
