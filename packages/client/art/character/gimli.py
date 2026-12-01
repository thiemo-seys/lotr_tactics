"""Gimli's idle and victory, "Spoiling for a fight" (../README.md, Idle and victory).

- idle: Feet wide and rocking into it, he cuts the air with his axe, punches his shield out at the
  foe, cuts again and stamps, his head nodding into every blow.
- victory: A finishing blow heaved from far back down across his front, a stamp on the fallen foe,
  then he turns to boast of the count, the axe shaken high and the shield arm thrown wide.

Chosen as option B of the roster study (../anim-study/roster/).
"""

from clips import Body, Keys, arc, fit, frames_for
from rig import Clip, V
from character.common import axe_up, bob, feet, shield_at


def blow(b, theta, at, elbow=(0.8, 0.3, -0.4), yaw=0.0):
    """The axe hand at `at`, the axe swung over the top to `theta` (arc()), turned by `yaw`."""
    aim, face = arc(theta, b.yaw(yaw))
    return b.arm(b.hand, at, b.rig.aim(b.hand, aim, face), elbow)


def looped(k, f, n, lag):
    """A looping clip's keyed channels at frame f, those in `lag` that many frames behind, wrapping
    round the loop so it still ends where it starts."""
    ch = k(f)
    for name, frames in lag.items():
        if name in ch:
            ch[name] = k.value(name, (f - frames) % n)
    return ch


def itching_idle(rig, hand='r', seconds=2.4):
    """Spoiling for a fight: feet wide, rocking into it, he cuts the air with the axe, punches the
    shield out at the foe, and cuts again, the head nodding into every blow."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    wide = feet(b, V(0.04, 0.0, 0), V(-0.04, 0.0, 0))
    guard = {**blow(b, -10, b.near(0.25, -0.35, 0.3), (0.9, 0.3, -0.4)), **shield_at(b, -0.12, -0.55, -0.4)}
    cocked = blow(b, -60, b.near(0.25, -0.05, 0.62), (0.9, 0.2, -0.3), yaw=-10)
    cut = blow(b, 112, b.near(-0.05, -0.8, -0.2), (0.6, 0.5, -0.5), yaw=-22)
    after = blow(b, 104, b.near(-0.02, -0.74, -0.12), (0.6, 0.5, -0.5), yaw=-20)
    k = Keys()
    rest = dict(hips_at=V(0, 0, -0.1 * leg), hips=V(2, 0, 0), spine=V(8, 0, 0), head=V(-6, 0, 0), cape=V(-2, 0, 0))
    k.key(0, **wide, **guard, **rest)
    for start in (0, 36):
        k.key(start + 6, **cocked, hips_at=V(0, 0.02 * leg, -0.07 * leg), hips=V(0, 0, b.yaw(6)),
              spine=V(-4, 0, b.yaw(16)), head=V(-12, 0, b.yaw(-10)), cape=V(4, 0, 0))
        k.key(start + 10, 'in', **cut, hips_at=V(0, -0.05 * leg, -0.16 * leg), hips=V(5, 0, b.yaw(-4)),
              spine=V(20, 0, b.yaw(-14)), head=V(2, 0, b.yaw(8)), cape=V(10, 0, 0))
        k.key(start + 13, 'out', **after, spine=V(17, 0, b.yaw(-12)), hips_at=V(0, -0.04 * leg, -0.15 * leg))
        k.key(start + 21, **guard, **rest)
    # Between the cuts, the shield punched out at the foe, the body behind it.
    k.key(25, **shield_at(b, -0.12, -0.45, -0.42), spine=V(4, 0, b.yaw(10)), hips=V(0, 0, b.yaw(4)))
    k.key(29, 'in', **shield_at(b, -0.02, -0.92, -0.32), hips_at=V(0, -0.05 * leg, -0.13 * leg),
          spine=V(14, 0, b.yaw(-16)), hips=V(4, 0, b.yaw(-8)), head=V(-2, 0, b.yaw(10)))
    k.key(33, 'out', **shield_at(b, -0.06, -0.85, -0.34))
    k.key(36, **shield_at(b, -0.12, -0.55, -0.4), **rest)
    # A stamp of the shield foot between the second cut and the loop's end.
    k.key(58, **wide, **rest)
    k.key(63, 'out', **feet(b, V(0.04, -0.02, 0.1 * leg), V(-0.04, 0.0, 0)), spine=V(4, 0, 0), head=V(-10, 0, 0))
    k.key(67, 'in', **wide, hips_at=V(0, 0, -0.13 * leg), spine=V(11, 0, 0), head=V(-3, 0, 0))
    k.key(n, **wide, **guard, **rest)

    def pose(f):
        ch = looped(k, f, n, {'head': 2, 'cape': 3})
        ch['hips_at'] = ch['hips_at'] + V(0, 0, 0.02 * leg * bob(f, n, 2))
        return ch

    return Clip(n, pose, loop=True)


def tally_victory(rig, hand='r', seconds=2.6):
    """A finishing blow: the axe heaved far back and brought down to the ground before him; a stamp
    on the fallen foe; then he turns to his left to boast of the count, the axe shaken high, the
    shield arm thrown wide, chin up."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    turned = b.yaw(-24)
    boast = dict(hips_at=V(0, -0.02 * leg, -0.02 * leg), hips=V(0, 0, turned / 2), spine=V(-10, 0, turned / 2),
                 head=V(-16, 0, turned / 3), cape=V(10, 0, 0))
    wide = shield_at(b, 0.62, -0.1, 0.05, elbow=(0.6, 0.4, -0.7))
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    # Heaved far back over the shoulder, the body coiled and turned, the shield out for balance.
    k.key(8, **blow(b, -70, b.near(0.08, 0.1, 0.72), (0.8, 0.2, -0.4), yaw=-10), hips_at=V(0, 0.02 * leg, -0.06 * leg),
          hips=V(-2, 0, b.yaw(8)), spine=V(-12, 0, b.yaw(20)), head=V(4, 0, b.yaw(-14)), cape=V(-6, 0, 0),
          **shield_at(b, -0.05, -0.62, -0.3))
    k.key(12, 'in', **blow(b, 20, b.near(-0.05, -0.25, 0.86), (0.8, 0.3, -0.2), yaw=-4), spine=V(-2, 0, b.yaw(6)),
          hips=V(0, 0, b.yaw(2)))
    # Down before him to the ground, the body thrown over it.
    k.key(15, 'in', **blow(b, 92, b.near(-0.05, -0.8, -0.3), (0.6, 0.5, -0.5), yaw=-35), hips_at=V(0, -0.04 * leg, -0.2 * leg),
          hips=V(6, 0, b.yaw(-8)), spine=V(22, 0, b.yaw(-16)), head=V(-10, 0, b.yaw(6)), cape=V(14, 0, 0),
          **shield_at(b, 0.2, 0.05, -0.55))
    k.key(18, 'out', **blow(b, 86, b.near(-0.05, -0.76, -0.25), (0.6, 0.5, -0.5), yaw=-35), hips_at=V(0, -0.04 * leg, -0.18 * leg),
          spine=V(20, 0, b.yaw(-15)))
    k.key(24, spine=V(18, 0, b.yaw(-13)))
    # The stamp on the fallen foe: the right foot up and down before him, the axe tugged free.
    k.key(24, **feet(b))
    k.key(29, 'out', **feet(b, None, V(0.02, -0.06, 0.14 * leg)), hips_at=V(0.03 * leg, -0.03 * leg, -0.06 * leg),
          spine=V(8, 0, b.yaw(-4)), head=V(4, 0, 0),
          **blow(b, 40, b.near(0.1, -0.45, 0.25), (0.8, 0.3, -0.4)))
    k.key(33, 'in', **feet(b, None, V(0.02, -0.08, 0)), hips_at=V(0, -0.04 * leg, -0.14 * leg), spine=V(16, 0, 0),
          head=V(-2, 0, 0), cape=V(8, 0, 0))
    k.key(36, 'out', hips_at=V(0, -0.03 * leg, -0.12 * leg), spine=V(14, 0, 0))
    # Turned to his left to boast of it: the axe up, shaken thrice, the shield arm thrown wide.
    k.key(44, 'out', **boast, **axe_up(b, 0.95, -6), **wide)
    for i, f in enumerate(range(48, 63, 4)):
        s = 1 if i % 2 else -1
        aim, _ = arc(-6, 0.0, 16 * s)
        k.key(f, **b.arm(hand, b.near(0.08 + 0.05 * s, -0.05, 0.9), b.rig.aim(hand, aim, b.out(1, 0, 0)), (0.9, 0.2, -0.3)),
              spine=V(-12, 3 * s, turned / 2), head=V(-20, -3 * s, turned / 3))
    k.key(66, **boast, **axe_up(b, 0.95, -4))
    k.key(n, **boast, **axe_up(b, 0.95, -4), **shield_at(b, 0.58, -0.12, 0.0, elbow=(0.6, 0.4, -0.7)))
    return Clip(n, k)


# Its idle and victory, as its Rig takes them (rig.py, Rig.build()).
CLIPS = fit({'idle': itching_idle, 'victory': tally_victory}, between=True)
