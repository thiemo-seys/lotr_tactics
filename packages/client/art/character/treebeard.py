"""Treebeard's idle and victory, "Slow rage" (../README.md, Idle and victory).

- idle: An Ent roused: slow, deep breaths that swell his trunk, a glowering lean over the field, and
  once a loop a root-foot lifted high and stamped down.
- victory: The march on Isengard: a great stamp with each foot, then a "Hoom" with his head thrown
  back and both arms raised like branches, the boulder high.

Chosen as option B of the roster study (../anim-study/roster/).
"""

import math

from clips import Body, Keys, fit, frames_for, swaying, wave
from rig import Clip, V
from character.common import feet


def boulder(b, x, y, z, elbow=(0.9, 0.2, -0.3)):
    """The boulder's hand at a point by its shoulder, (x outwards, y, z) shares of the arm's reach, the
    palm under it as it rests."""
    return b.arm(b.hand, b.near(x, y, z), None, elbow)


def open_hand(b, x, y, z, elbow=(0.8, 0.1, -0.5)):
    """The open left hand at a point by its shoulder, (x outwards, y, z) shares of the arm's reach."""
    return b.arm(b.off, b.near(x, y, z, b.off), None, elbow)


def by_rest(b, hand, x, y, z, elbow=None):
    """A hand moved from where it rests by (x outwards, y, z) shares of its arm's reach: low before
    his great trunk and beard, a hand is placed from its rest, which clears them."""
    return b.arm(hand, b.wrist(hand, x, y, z), None, elbow)


def rage_idle(rig, hand='r', seconds=3.2):
    """Roused: one slow, deep breath a loop that swells his trunk and lifts his arms, a ponderous lean
    forward as he glowers over the field, the head turning slowly; and once a loop his right root-foot
    lifted high and stamped down, the body jolting with it."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg

    def pose(f):
        u = f / n
        inhale = wave(f, n, 1)
        lift = math.sin(math.pi * min(max((u - 0.5) / 0.22, 0.0), 1.0)) ** 2  # the foot up and down
        thump = math.exp(-((u - 0.74) / 0.04) ** 2)  # the jolt as it lands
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
    """The march on Isengard: a root-foot lifted high and stamped down, then the other, the arms
    swinging and the body rocking over each; gathered low, then a great "Hoom", the head thrown back
    and both arms raised high like branches, the boulder up in one; held."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    up = V(0, -0.04, 0.28 * leg)
    k = Keys(lag={'head': 2})
    k.key(0, **b.still())
    for start, foot in ((4, 'l'), (28, 'r')):
        s = 1 if foot == 'l' else -1  # +X is his left: the weight goes over the other foot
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
    """Clips wrapped as units/treebeard.py wraps his."""
    return swaying(swaying(fit(clips, between=True), 'beard', share=0.6, lag=2, drag=0.5), 'leaves', lag=2, drag=0.5)


B = ent({'idle': rage_idle, 'victory': rage_victory})


# Its idle and victory, as its Rig takes them (rig.py, Rig.build()).
CLIPS = {'idle': B['idle'], 'victory': B['victory']}
